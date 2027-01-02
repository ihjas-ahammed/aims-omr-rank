// Rise Up (Plus One): the students' records and the weekly practice sets, in the Realtime Database.
//   plusone_riseup/students/{admission number}   the record (StudentRecord in data/riseUp.ts)
//   plusone_riseup/meta/{bio|cs}_w{1..6}         opening day, marks, and the version of changed questions
//   plusone_riseup/sets/{bio|cs}_w{1..6}         the questions, only when the admin changed them
// Every tick is written at once on the device and sent as a small change, so that two devices of one
// student do not overwrite each other; changes made without internet are sent later.
import { get, onValue, ref, update } from 'firebase/database';
import { rtdb } from './firebaseService';
import { asStream, Attempt, PracticeResult, saturdayOf, Stream, StudentRecord } from '../data/riseUp';

const ROOT = 'plusone_riseup';
const LS = { record: 'riseup_record_', pending: 'riseup_pending_', active: 'riseup_active', accounts: 'riseup_accounts', meta: 'riseup_meta', set: 'riseup_set_', draft: 'riseup_draft_' };

const read = <T,>(key: string, empty: T): T => {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? empty; } catch { return empty; }
};
const write = (key: string, value: unknown) => {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* storage is full or blocked */ }
};
const late = <T,>(work: Promise<T>, ms = 15000): Promise<T> =>
  Promise.race([work, new Promise<T>((_, no) => setTimeout(() => no(new Error('No connection')), ms))]);

export type Patch = Record<string, unknown>;
export const cleanId = (raw: string) => (raw || '').replace(/\D/g, '').replace(/^0+/, '');

/** A copy of the record with the changes; null removes a value. */
export function applyPatch(rec: StudentRecord, patch: Patch): StudentRecord {
  const out: any = { ...rec };
  for (const [path, value] of Object.entries(patch)) {
    const keys = path.split('/');
    let at = out;
    for (const key of keys.slice(0, -1)) at = at[key] = { ...(at[key] || {}) };
    const last = keys[keys.length - 1];
    if (value === null || value === undefined) delete at[last];
    else at[last] = value;
  }
  return out;
}

// ---------- accounts on this device
export interface Account { id: string; name: string; batch: string }
export const accounts = () => read<Account[]>(LS.accounts, []);
export const activeId = () => read<string>(LS.active, '');
export const openAccount = (rec: StudentRecord) => {
  write(LS.active, rec.id);
  write(LS.record + rec.id, rec);
  write(LS.accounts, [{ id: rec.id, name: rec.name, batch: rec.batch }, ...accounts().filter((a) => a.id !== rec.id)]);
};
export const switchAccount = (id: string) => write(LS.active, id);
export const removeAccount = (id: string) => {
  write(LS.accounts, accounts().filter((a) => a.id !== id));
  write(LS.record + id, null);
  if (activeId() === id) write(LS.active, accounts()[0]?.id || null);
};
export const localRecord = (id: string) => read<StudentRecord | null>(LS.record + id, null);

// ---------- sending
const sending: Record<string, boolean> = {};
async function send(id: string) {
  const patch = read<Patch>(LS.pending + id, {});
  if (!rtdb || sending[id] || !Object.keys(patch).length) return;
  sending[id] = true;
  let ok = false;
  try {
    await late(update(ref(rtdb, `${ROOT}/students/${id}`), patch));
    const left = read<Patch>(LS.pending + id, {});
    for (const key of Object.keys(patch)) if (JSON.stringify(left[key]) === JSON.stringify(patch[key])) delete left[key];
    write(LS.pending + id, Object.keys(left).length ? left : null);
    ok = true;
  } catch { /* stays in the list; sent with the next change or when the connection is back */ } finally { sending[id] = false; }
  if (ok) send(id);
}

/** Saves changes of a record on this device and sends them. Returns the new record. */
export function change(rec: StudentRecord, patch: Patch): StudentRecord {
  const all = { ...patch, updatedAt: new Date().toISOString() };
  const next = applyPatch(rec, all);
  write(LS.record + rec.id, next);
  write(LS.pending + rec.id, { ...read<Patch>(LS.pending + rec.id, {}), ...all });
  send(rec.id);
  return next;
}

/** The record, live. `null` means that it is not in the database (any more). */
export function watchRecord(id: string, tell: (rec: StudentRecord | null) => void) {
  if (!rtdb) return () => {};
  const again = () => send(id);
  window.addEventListener('online', again);
  const timer = setInterval(again, 30000);
  again();
  const stop = onValue(ref(rtdb, `${ROOT}/students/${id}`), (snap) => {
    const pending = read<Patch>(LS.pending + id, {});
    const value = snap.val();
    if (!value?.name && !pending.name) { write(LS.pending + id, null); tell(null); return; }
    const rec = applyPatch({ ...value, id }, pending);
    write(LS.record + id, rec);
    tell(rec);
  }, () => {});
  return () => { stop(); clearInterval(timer); window.removeEventListener('online', again); };
}

export async function findRecord(id: string): Promise<StudentRecord | null> {
  if (!rtdb) return null;
  const value = (await late(get(ref(rtdb, `${ROOT}/students/${id}`)))).val();
  return value?.name ? { ...value, id } : null;
}

// ---------- sign in by batch and name
export interface Person { id: string; name: string; batch: string }
let people: Promise<Person[]> | null = null;
/** Students of the batches, from the attendance list. */
export function classList(batches: string[]): Promise<Person[]> {
  if (!rtdb) return Promise.reject(new Error('No connection'));
  people ||= late(get(ref(rtdb, 'attendance/users')), 20000).then((snap) => (Object.entries(snap.val() || {}) as [string, any][])
    .filter(([, u]) => u && u.name && u.enabled !== 0)
    .map(([key, u]) => ({ id: cleanId(String(u.enroll_number || key)), name: String(u.name).trim().toUpperCase(), batch: String(u.department || '').trim().toUpperCase() })));
  people.catch(() => { people = null; });
  return people.then((all) => all.filter((p) => p.id && batches.includes(p.batch)));
}

const words = (name: string) => name.toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter(Boolean);
// MUHAMMED, MOHAMED and MUHAMMAD sound the same: no doubled letters, one letter for similar vowels, no H.
const sound = (name: string) => words(name).join('').replace(/PH/g, 'F').replace(/H/g, '').replace(/[OU]+/g, 'U').replace(/[EIY]+/g, 'I').replace(/(.)\1+/g, '$1');
const pairs = (t: string) => Array.from({ length: Math.max(0, t.length - 1) }, (_, n) => t.slice(n, n + 2));
const alike = (a: string, b: string) => {
  const x = pairs(sound(a)), y = pairs(sound(b));
  const left = [...y];
  const same = x.filter((p) => { const at = left.indexOf(p); if (at < 0) return false; left.splice(at, 1); return true; }).length;
  return x.length + y.length ? (2 * same) / (x.length + y.length) : 0;
};
/** Names that begin like the typed words; when there are none, the ones that sound most like it. */
export function findNames(list: Person[], typed: string): { found: Person[]; exact: boolean } {
  const parts = words(typed);
  if (parts.join('').length < 2) return { found: [], exact: true };
  const hits = list.filter((p) => { const w = words(p.name); return parts.every((t) => w.some((x) => x.startsWith(t))); });
  if (hits.length) return { found: hits.sort((a, b) => Number(words(b.name)[0].startsWith(parts[0])) - Number(words(a.name)[0].startsWith(parts[0])) || a.name.localeCompare(b.name)), exact: true };
  const near = list.map((p) => ({ p, k: alike(p.name, typed) })).filter((x) => x.k >= 0.45).sort((a, b) => b.k - a.k).slice(0, 4);
  return { found: near.map((x) => x.p), exact: false };
}
/** A student who is not in the class list yet. */
export const unlisted = (name: string, batch: string): Person => ({ id: `n_${batch}_${words(name).join('_')}`, name: words(name).join(' '), batch });

/** Opens the record of a student. Without a record and without a subject the answer is null: ask for the subject. */
export async function signIn(person: Person, stream?: Stream): Promise<StudentRecord | null> {
  const found = await findRecord(person.id);
  if (!found && !stream) return null;
  let rec: StudentRecord;
  if (!found) rec = change({ id: person.id } as StudentRecord, { name: person.name, batch: person.batch, stream, createdAt: new Date().toISOString() });
  else {
    openAccount(found);
    rec = found.batch !== person.batch || found.name !== person.name ? change(found, { name: person.name, batch: person.batch }) : found;
  }
  openAccount(rec);
  return rec;
}

// ---------- practice sets
export interface Question { id: string; s: string; q: string; o: string[]; a: number; img?: string }
export interface SetMeta { rev?: number; open?: string; plus?: number; minus?: number; n?: number }
export type Metas = Record<string, SetMeta>;
export const setKey = (stream: Stream, week: number) => `${stream}_w${week}`;
export const openDay = (metas: Metas, key: string) => metas[key]?.open || saturdayOf(Number(key.slice(-1)));
export const marksOf = (meta?: SetMeta) => ({ plus: Number(meta?.plus ?? 1), minus: Number(meta?.minus ?? 0) });

export function watchMetas(tell: (metas: Metas) => void) {
  tell(read<Metas>(LS.meta, {}));
  if (!rtdb) return () => {};
  return onValue(ref(rtdb, `${ROOT}/meta`), (snap) => { const all = snap.val() || {}; write(LS.meta, all); tell(all); }, () => {});
}

export async function builtInSet(key: string): Promise<Question[]> {
  const { BANK, SETS } = await import('../data/riseUpQuestions');
  return (SETS[key] || []).map((id) => ({ id, s: id.split('_')[0], ...BANK[id], o: [...BANK[id].o] }));
}

export async function loadSet(key: string, meta?: SetMeta): Promise<Question[]> {
  if (!meta?.rev) return builtInSet(key);
  const kept = read<{ rev: number; list: Question[] } | null>(LS.set + key, null);
  if (kept?.rev === meta.rev) return kept.list;
  if (!rtdb) throw new Error('No connection');
  const value = (await late(get(ref(rtdb, `${ROOT}/sets/${key}`)), 30000)).val();
  const list: Question[] = (Array.isArray(value) ? value : Object.values(value || {})).filter(Boolean) as Question[];
  write(LS.set + key, { rev: meta.rev, list });
  return list;
}

export function mark(list: Question[], a: Record<string, number>, meta?: SetMeta) {
  const { plus, minus } = marksOf(meta);
  let right = 0, wrong = 0;
  for (const q of list) if (a[q.id] !== undefined && a[q.id] !== null) { if (a[q.id] === q.a) right++; else wrong++; }
  return { right, wrong, total: list.length * plus, got: Math.round((right * plus - wrong * minus) * 100) / 100 };
}

/** An attempt belongs to a set while at least one of its questions is still there. */
export const fits = (list: Question[], attempt?: Attempt | null) => !!attempt && list.some((q) => attempt.a?.[q.id] !== undefined);

/** The first attempt is the score; a later one is kept beside it. */
export function practicePatch(rec: StudentRecord, week: number, list: Question[], a: Record<string, number>, sec: number, meta?: SetMeta): Patch {
  const attempt: Attempt = { a, ...mark(list, a, meta), at: new Date().toISOString(), sec };
  const old = rec.practice?.[`w${week}`];
  const value: PracticeResult = old && fits(list, old) ? { ...old, tries: (old.tries || 1) + 1, last: attempt } : { ...attempt, tries: 1 };
  return { [`practice/w${week}`]: value };
}

export const draftOf = (id: string, key: string) => read<{ a: Record<string, number>; sec: number }>(`${LS.draft}${id}_${key}`, { a: {}, sec: 0 });
export const keepDraft = (id: string, key: string, value: { a: Record<string, number>; sec: number } | null) => write(`${LS.draft}${id}_${key}`, value);

// ---------- admin
export function watchStudents(tell: (all: StudentRecord[]) => void, failed: () => void) {
  if (!rtdb) { failed(); return () => {}; }
  return onValue(ref(rtdb, `${ROOT}/students`), (snap) => {
    const all = snap.val() || {};
    tell(Object.entries<any>(all).filter(([, v]) => v?.name).map(([id, v]) => ({ ...v, id, stream: asStream(v.stream) })));
  }, failed);
}

const adminUpdate = (patch: Patch) => {
  if (!rtdb) return Promise.reject(new Error('No connection'));
  return late(update(ref(rtdb, ROOT), patch), 60000);
};
export const editStudent = (id: string, patch: Patch) =>
  adminUpdate(Object.fromEntries(Object.entries({ ...patch, updatedAt: new Date().toISOString() }).map(([k, v]) => [`students/${id}/${k}`, v])));
export const deleteStudent = (id: string) => adminUpdate({ [`students/${id}`]: null });

/**
 * Saves a practice set. `list` is null when the questions are the built-in ones. Students who have done
 * the set already are marked again with the new key.
 */
export async function saveSet(key: string, meta: SetMeta, list: Question[] | null, students: StudentRecord[]) {
  const shown = list || (await builtInSet(key));
  const next: SetMeta = { ...meta, n: shown.length };
  if (list) next.rev = Date.now();
  else delete next.rev;
  const patch: Patch = {
    [`meta/${key}`]: Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== '')),
    [`sets/${key}`]: list && list.map((q) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ''))),
  };
  const [stream, week] = key.split('_');
  for (const s of students) {
    const result = s.practice?.[week];
    if (s.stream !== stream || !result) continue;
    for (const [attempt, at] of [[result, ''], [result.last, '/last']] as [Attempt | undefined, string][]) {
      if (!attempt || !fits(shown, attempt)) continue;
      const m = mark(shown, attempt.a, next);
      for (const f of ['got', 'right', 'wrong', 'total'] as const) if (attempt[f] !== m[f]) patch[`students/${s.id}/practice/${week}${at}/${f}`] = m[f];
    }
  }
  await adminUpdate(patch);
}

// ---------- questions from pasted text
const OPTION = /(?:^|\s)[([]?([A-Da-d])[).\]]\s+/g;
/** Reads "1. question / A) … B) … C) … D) … / Ans: B", with the options on one line or on four, or a key at the end. */
export function parseQuestions(text: string): Question[] {
  const out: Question[] = [];
  const key: Record<number, number> = {};
  const numbers: number[] = [];
  let now: Question | null = null;
  const stamp = Date.now().toString(36);
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const pairs = [...line.matchAll(/(\d+)\s*[-.:)=]?\s*[([]?([A-Da-d])\b[)\]]?/g)];
    if (pairs.length >= 3 && line.replace(/(\d+)\s*[-.:)=]?\s*[([]?([A-Da-d])\b[)\]]?/g, '').replace(/[\s,;|]|answers?|key|:/gi, '') === '') {
      for (const p of pairs) key[Number(p[1])] = p[2].toUpperCase().charCodeAt(0) - 65;
      continue;
    }
    const ans = line.match(/^(?:correct\s+)?(?:ans(?:wer)?|key)\s*[:.\-–=]?\s*[([]?([A-Da-d])\b/i);
    if (ans && now) { now.a = ans[1].toUpperCase().charCodeAt(0) - 65; continue; }
    const marks = [...line.matchAll(OPTION)];
    const first = marks[0];
    if (now && first && first.index === 0 && first[1].toUpperCase().charCodeAt(0) - 65 === now.o.length) {
      marks.forEach((m, n) => now!.o.push(line.slice(m.index! + m[0].length, marks[n + 1]?.index).trim()));
      continue;
    }
    const start = line.match(/^(?:Q(?:uestion)?\.?\s*)?(\d{1,3})\s*[.)]\s*(.+)$/i);
    if (start && (!now || now.o.length >= 2)) {
      now = { id: `q${stamp}_${out.length + 1}`, s: '', q: start[2], o: [], a: -1 };
      numbers.push(Number(start[1]));
      out.push(now);
      continue;
    }
    if (now) { if (now.o.length) now.o[now.o.length - 1] += ` ${line}`; else now.q += `\n${line}`; }
  }
  out.forEach((q, n) => {
    if (q.a < 0 && key[numbers[n]] !== undefined) q.a = key[numbers[n]];
    while (q.o.length < 4) q.o.push('');
    q.o = q.o.slice(0, 4);
  });
  return out;
}
