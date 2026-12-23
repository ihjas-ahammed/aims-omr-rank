import { ref, get, onValue, update, set, remove } from 'firebase/database';
import { GoogleGenAI } from '@google/genai';
import { rtdb } from './firebaseService';

// LocalStorage cache keys for instant startup & offline-first speed
const LS_KEYS = {
  STUDENTS: 'aims_sc_cache_students_v1',
  ATT_USERS: 'aims_sc_cache_att_users_v1',
  ANSWER_KEYS: 'aims_sc_cache_answer_keys_v1',
  EXAM_COLUMNS: 'aims_sc_cache_exam_columns_v1',
  SENT_STATUS: 'aims_sc_cache_sent_v1',
  IMP_STUDENTS: 'aims_sc_cache_imp_students_v1',
  IMP_CONFIG: 'aims_sc_cache_imp_config_v1',
  MISSING: 'aims_sc_cache_missing_v1',
};

export function escapeRtdbKey(key: string): string {
  return String(key || '')
    .replace(/\./g, '_dot_')
    .replace(/\$/g, '_dollar_')
    .replace(/#/g, '_hash_')
    .replace(/\[/g, '_ob_')
    .replace(/\]/g, '_cb_')
    .replace(/\//g, '_slash_');
}

export function unescapeRtdbKey(key: string): string {
  return String(key || '')
    .replace(/_dot_/g, '.')
    .replace(/_dollar_/g, '$')
    .replace(/_hash_/g, '#')
    .replace(/_ob_/g, '[')
    .replace(/_cb_/g, ']')
    .replace(/_slash_/g, '/');
}

function readLsJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLsJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore quota errors
  }
}

// In-memory mirrors initialized immediately from localStorage
let studentsCache: Record<string, any> = readLsJson(LS_KEYS.STUDENTS, {});
let attUsersCache: Record<string, any> = readLsJson(LS_KEYS.ATT_USERS, {});
let answerKeysCache: Record<string, any> = readLsJson(LS_KEYS.ANSWER_KEYS, {});
let examColumnsCache: Record<string, string[]> = readLsJson(LS_KEYS.EXAM_COLUMNS, {});
let sentStatusCache: Record<string, boolean> = readLsJson(LS_KEYS.SENT_STATUS, {});
let impStudentsCache: Record<string, any> = readLsJson(LS_KEYS.IMP_STUDENTS, {});
let impConfigCache: Record<string, any> = readLsJson(LS_KEYS.IMP_CONFIG, {});
let missingCache: Record<string, string[]> = readLsJson(LS_KEYS.MISSING, {});

let listenersStarted = false;
let initialReadyPromise: Promise<void> | null = null;

function notifyRtdbUpdated(scope: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('aims:rtdb-updated', { detail: { scope } }));
  }
}

export function ensureScorecardsRealtimeSync(): Promise<void> {
  if (!rtdb) return Promise.resolve();
  if (!listenersStarted) {
    listenersStarted = true;
    const subscribe = (path: string, lsKey: string, setter: (v: any) => void, scope: string) => {
      onValue(ref(rtdb!, path), (snap) => {
        const val = snap.val() || {};
        setter(val);
        writeLsJson(lsKey, val);
        notifyRtdbUpdated(scope);
      });
    };
    subscribe('students', LS_KEYS.STUDENTS, (v) => { studentsCache = v; }, 'students');
    subscribe('attendance/users', LS_KEYS.ATT_USERS, (v) => { attUsersCache = v; }, 'attendance');
    subscribe('exam_answer_keys', LS_KEYS.ANSWER_KEYS, (v) => { answerKeysCache = v; }, 'answer_keys');
    subscribe('exam_columns', LS_KEYS.EXAM_COLUMNS, (v) => { examColumnsCache = v; }, 'exam_columns');
    subscribe('scorecard_sent_status', LS_KEYS.SENT_STATUS, (v) => { sentStatusCache = v; }, 'sent_status');
    subscribe('improvement_students', LS_KEYS.IMP_STUDENTS, (v) => { impStudentsCache = v; }, 'imp_students');
    subscribe('improvement_config', LS_KEYS.IMP_CONFIG, (v) => { impConfigCache = v; }, 'imp_config');
    subscribe('missing_attendance', LS_KEYS.MISSING, (v) => { missingCache = v; }, 'attendance');
  }

  if (Object.keys(studentsCache).length > 0) {
    return Promise.resolve();
  }
  if (!initialReadyPromise) {
    initialReadyPromise = Promise.all([
      get(ref(rtdb, 'students')).then((s) => { studentsCache = s.val() || {}; writeLsJson(LS_KEYS.STUDENTS, studentsCache); }),
      get(ref(rtdb, 'attendance/users')).then((s) => { attUsersCache = s.val() || {}; writeLsJson(LS_KEYS.ATT_USERS, attUsersCache); }),
      get(ref(rtdb, 'exam_answer_keys')).then((s) => { answerKeysCache = s.val() || {}; writeLsJson(LS_KEYS.ANSWER_KEYS, answerKeysCache); }),
      get(ref(rtdb, 'exam_columns')).then((s) => { examColumnsCache = s.val() || {}; writeLsJson(LS_KEYS.EXAM_COLUMNS, examColumnsCache); }),
      get(ref(rtdb, 'scorecard_sent_status')).then((s) => { sentStatusCache = s.val() || {}; writeLsJson(LS_KEYS.SENT_STATUS, sentStatusCache); }),
      get(ref(rtdb, 'improvement_students')).then((s) => { impStudentsCache = s.val() || {}; writeLsJson(LS_KEYS.IMP_STUDENTS, impStudentsCache); }),
      get(ref(rtdb, 'improvement_config')).then((s) => { impConfigCache = s.val() || {}; writeLsJson(LS_KEYS.IMP_CONFIG, impConfigCache); }),
      get(ref(rtdb, 'missing_attendance')).then((s) => { missingCache = s.val() || {}; writeLsJson(LS_KEYS.MISSING, missingCache); }),
    ]).then(() => {
      notifyRtdbUpdated('all');
    }).catch(() => {});
  }
  return initialReadyPromise;
}

// ---- Header & doc_id helpers matching AUTO TEXT / main/sync.py ----

function parseHeaderParts(header: string) {
  const hStr = String(header || '').trim();
  const isImp = hStr.startsWith('#') || hStr.startsWith('^');
  const isPrefixedCum = hStr.startsWith('*');
  const clean = hStr.replace(/^[*#^]+/, '').trim();
  const m = clean.match(/^(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\s+(.+?)\s+(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const subject = m[3].trim();
  const maxScore = parseFloat(m[4]);
  const isCum = isPrefixedCum || (!isImp && maxScore > 25);
  return { day, month, subject, maxScore, isCum, isImp };
}

// The date of an exam. Headers have only day and month, and the school year runs from April to March.
// A date more than 30 days ahead is from the year before. The same rule as exam_year in AUTO TEXT/main/utils.py.
export function examDate(day: number, month: number): Date {
  const now = new Date();
  const year = now.getFullYear() - (now.getMonth() < 3 ? 1 : 0) + (month < 4 ? 1 : 0);
  const date = new Date(year, month - 1, day);
  return date.getTime() - now.getTime() > 30 * 24 * 60 * 60 * 1000 ? new Date(year - 1, month - 1, day) : date;
}

const isoDate = (p: { day: number; month: number }) =>
  `${examDate(p.day, p.month).getFullYear()}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T00:00:00Z`;

// The key of an exam in Firebase. 2026 is part of the name in every month, not the year of the exam.
function headerToDocId(header: string): string | null {
  const p = parseHeaderParts(header);
  if (!p) return null;
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  if (p.isImp) return `${dd}-${mm}-2026_IMP_${p.subject}`;
  if (p.isCum) return `${dd}-${mm}-2026_CUM_${p.subject}`;
  return `${dd}-${mm}-2026_${p.subject}`;
}

function docIdToHeader(docId: string, scoreInfo: any): string {
  const unesc = unescapeRtdbKey(docId);
  const parts = unesc.split('_');
  const dateParts = (parts[0] || '').split('-');
  const dd = dateParts[0] ? String(parseInt(dateParts[0], 10)).padStart(2, '0') : '01';
  const mm = dateParts[1] ? String(parseInt(dateParts[1], 10)).padStart(2, '0') : '01';
  const isImp = Boolean(scoreInfo?.is_improvement) || unesc.includes('_IMP_') || scoreInfo?.exam_type === 'IMPROVEMENT DAILY EXAMS';
  const maxSc = Number(scoreInfo?.max_score ?? 15);
  const isCum = !isImp && (unesc.includes('_CUM_') || scoreInfo?.exam_type === 'CUMULATIVE EXAMS' || maxSc > 25);
  const subj = String(scoreInfo?.subject_string || scoreInfo?.subject || parts[parts.length - 1] || 'EXAM').trim();
  const maxStr = Number.isInteger(maxSc) ? String(maxSc) : String(maxSc);
  const prefix = isImp ? '#' : (isCum ? '*' : '');
  return `${prefix}${dd}/${mm} ${subj} ${maxStr}`;
}

function compareHeaderChrono(h1: string, h2: string): number {
  const p1 = parseHeaderParts(h1);
  const p2 = parseHeaderParts(h2);
  if (!p1 && !p2) return h1.localeCompare(h2);
  if (!p1) return -1;
  if (!p2) return 1;
  const d1 = examDate(p1.day, p1.month).getTime();
  const d2 = examDate(p2.day, p2.month).getTime();
  if (d1 !== d2) return d1 - d2;
  return h1.localeCompare(h2);
}

function normalizeClassFromKey(escKey: string, studentObj: any): string {
  if (studentObj?.class) return String(studentObj.class).trim().toUpperCase();
  const key = unescapeRtdbKey(escKey);
  if (key.includes('::')) return key.split('::').pop()!.trim().toUpperCase();
  return 'UNKNOWN';
}

function formatScoreCell(val: any): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'string') {
    const s = val.trim();
    if (s.toUpperCase() === 'A' || s === '-1') return 'A';
    return s;
  }
  if (typeof val === 'number') {
    if (val === -1) return 'A';
    return Number.isInteger(val) ? String(val) : String(Math.round(val * 10) / 10);
  }
  return String(val);
}

// ---- Attendance Smart DB Matching (mirrors main/services/attendance_matcher.py) ----

function normalizeName(name: string): string {
  if (!name) return '';
  let s = String(name).replace(/\(.*?\)/g, '').toUpperCase().trim();
  s = s.replace(/\b(MHD|MOHD|MD|MOHAMMED|MUHAMMAD|MOHED|MUAMMED)\b/g, 'MUHAMMED');
  s = s.replace(/\b(FATHIMATH|FATJHIMA|FATHIMIA)\b/g, 'FATHIMA');
  s = s.replace(/\b(AHMED)\b/g, 'AHAMMED');
  s = s.replace(/\b(SHIRIN)\b/g, 'SHERIN');
  s = s.replace(/\b(AYSHA)\b/g, 'AYISHA');
  return s.replace(/[^A-Z0-9]/g, '');
}

function cleanStr(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getBaseBatch(fileOrClass: string): string {
  const base = String(fileOrClass || '').replace(/\.csv$/i, '').toUpperCase();
  for (const b of ['A1', 'A2', 'B1', 'B2', 'B3']) {
    if (base.startsWith(b)) return b;
  }
  return base;
}

function buildAttendanceUsersList() {
  return Object.values(attUsersCache || {})
    .filter((u: any) => u && String(u.employee_code || '') && !String(u.employee_code || '').startsWith('Del_'))
    .map((u: any) => ({
      enroll: String(u.enroll_number || ''),
      name: String(u.name || ''),
      dept: String(u.department || ''),
      contact: String(u.contact || ''),
      enabled: Boolean(u.enabled ?? 1),
      clean_name: cleanStr(u.name || ''),
      norm_name: normalizeName(u.name || ''),
    }));
}

function matchStudentInAttendance(name: string, batch: string, usersList: ReturnType<typeof buildAttendanceUsersList>) {
  const targetNorm = normalizeName(name);
  const targetClean = cleanStr(name);
  const baseBatch = getBaseBatch(batch);

  const pool = usersList.filter((u) => !baseBatch || !u.dept || u.dept.toUpperCase() === baseBatch || u.dept === 'General');
  const searchPool = pool.length > 0 ? pool : usersList;

  for (const u of searchPool) {
    if (u.name.trim().toLowerCase() === name.trim().toLowerCase()) {
      return { matched: true, exact_name: true, db_name: u.name, enroll: u.enroll, dept: u.dept };
    }
  }
  for (const u of searchPool) {
    if (u.norm_name && targetNorm && (u.norm_name === targetNorm || u.clean_name === targetClean)) {
      return { matched: true, exact_name: false, db_name: u.name, enroll: u.enroll, dept: u.dept };
    }
  }
  return { matched: false, exact_name: false };
}

// The server names the students who are not in attendance: it also compares phone numbers, which stay on that computer.
function isMissingInAttendance(name: string, file: string): boolean {
  const names = missingCache[file.replace(/\.csv$/i, '').toUpperCase()] || [];
  return Object.values(names).includes(name.trim().toUpperCase());
}

// Build virtual CSV structure for a given class file (e.g. "B2.csv")
function buildClassTable(file: string) {
  const className = file.replace(/\.csv$/i, '').toUpperCase();
  const classStudents: Array<{ key: string; escKey: string; data: any }> = [];

  for (const [escKey, sData] of Object.entries(studentsCache || {})) {
    if (!sData || typeof sData !== 'object') continue;
    const sClass = normalizeClassFromKey(escKey, sData);
    if (sClass === className) {
      classStudents.push({ key: unescapeRtdbKey(escKey), escKey, data: sData });
    }
  }

  classStudents.sort((a, b) => String(a.data.name || '').localeCompare(String(b.data.name || '')));

  // Collect all exam headers across students + explicitly registered exam_columns
  const docIdToHeaderMap = new Map<string, string>();
  const headerSet = new Set<string>();

  const extraCols = examColumnsCache?.[className] || [];
  for (const colH of extraCols) {
    if (colH && colH.trim()) {
      headerSet.add(colH.trim());
      const dId = headerToDocId(colH.trim());
      if (dId) docIdToHeaderMap.set(dId, colH.trim());
    }
  }

  for (const st of classStudents) {
    const results = st.data.exam_results || {};
    for (const [escDocId, info] of Object.entries<any>(results)) {
      if (!info || typeof info !== 'object') continue;
      const docId = unescapeRtdbKey(escDocId);
      const h = docIdToHeader(docId, info);
      headerSet.add(h);
      docIdToHeaderMap.set(docId, h);
    }
  }

  const examHeaders = Array.from(headerSet).sort(compareHeaderChrono);
  const headers = ['Sl No', 'Name', 'Parents No', ...examHeaders];

  const attUsers = buildAttendanceUsersList();
  const attendance_matches: Record<number, any> = {};
  const in_attendance: Record<number, boolean> = {};

  const rows: string[][] = classStudents.map((st, idx) => {
    const row: string[] = [
      String(idx + 1),
      String(st.data.name || ''),
      String(st.data.whatsapp || st.data.phone || ''),
    ];
    const results = st.data.exam_results || {};
    // Map header -> score value
    const scoreByHeader = new Map<string, string>();
    for (const [escDocId, info] of Object.entries<any>(results)) {
      if (!info || typeof info !== 'object') continue;
      const docId = unescapeRtdbKey(escDocId);
      const h = docIdToHeaderMap.get(docId) || docIdToHeader(docId, info);
      scoreByHeader.set(h, formatScoreCell(info.score));
    }
    for (const h of examHeaders) {
      row.push(scoreByHeader.get(h) ?? '');
    }

    const match = matchStudentInAttendance(String(st.data.name || ''), className, attUsers);
    attendance_matches[idx] = match;
    in_attendance[idx] = !isMissingInAttendance(String(st.data.name || ''), className);
    return row;
  });

  return { headers, rows, attendance_matches, in_attendance, classStudents };
}

// One node that only the open exam needs, kept live until another one is opened.
type Watch = { path: string; ready: Promise<void>; value: Record<string, any>; stop: () => void };
const watches: Record<string, Watch> = {};
function watchNode(slot: 'attendance' | 'question_marks', path: string): Watch {
  if (watches[slot]?.path === path) return watches[slot];
  watches[slot]?.stop();
  const watch: Watch = { path, ready: Promise.resolve(), value: {}, stop: () => {} };
  watch.ready = new Promise((resolve, reject) => {
    let first = true;
    watch.stop = onValue(ref(rtdb!, path), (snap) => {
      watch.value = snap.val() || {};
      if (!first) notifyRtdbUpdated(slot);
      first = false;
      resolve();
    }, (error) => {
      if (watches[slot] === watch) delete watches[slot];   // ask again next time
      reject(error);
    });
  });
  watches[slot] = watch;
  return watch;
}

// The auto send of the main server. It writes the node at every change and once a minute, so an old one means that PC is off.
export function watchAutoSend(show: (status: any) => void): () => void {
  if (!rtdb) return () => {};
  let status: any = null;
  const tell = () => show(status && { ...status, offline: Date.now() - (status.at || 0) > 3 * 60000 });
  const stop = onValue(ref(rtdb, 'auto_send'), (snap) => { status = snap.val(); tell(); }, () => {});
  const timer = setInterval(tell, 30000);
  return () => { stop(); clearInterval(timer); };
}

// The marks of each question: question_marks/{exam}/{NAME::CLASS} = {set, marks, at}. The newest save wins.
type Questions = { set: string; marks: number[] };
const questionKey = (name: string, file: string) => escapeRtdbKey(`${String(name).trim().toUpperCase()}::${file.replace(/\.csv$/i, '').toUpperCase()}`);

// They follow a renamed or moved student, and a renamed exam.
async function copyQuestionMarks(copy: (exam: string, papers: Record<string, any>) => Record<string, any>, exam = '') {
  if (!rtdb) return;
  const node = (await get(ref(rtdb, exam ? `question_marks/${exam}` : 'question_marks'))).val() || {};
  const updates: Record<string, any> = {};
  for (const [key, papers] of Object.entries<any>(exam ? { [exam]: node } : node)) {
    for (const [path, record] of Object.entries<any>(copy(key, papers || {}))) updates[`question_marks/${path}`] = { ...record, at: Date.now() };
  }
  if (Object.keys(updates).length > 0) await update(ref(rtdb), updates);
}
const followStudent = (oldKey: string, newKey: string) =>
  copyQuestionMarks((exam, papers) => (oldKey !== newKey && papers[oldKey] ? { [`${exam}/${newKey}`]: papers[oldKey] } : {}));

// Every student of 'students' or 'hidden_students' with the newest mark.
function studentList(node: Record<string, any>) {
  return Object.entries<any>(node || {}).filter(([, s]) => s && typeof s === 'object').map(([escKey, s]) => {
    const results = Object.entries<any>(s.exam_results || {}).filter(([, info]) => info && typeof info === 'object');
    const date = (doc: string) => unescapeRtdbKey(doc).split('_')[0].split('-').reverse().join('-');
    const last = results.reduce<[string, any] | null>((a, b) => (a && date(a[0]) >= date(b[0]) ? a : b), null);
    return {
      file: `${normalizeClassFromKey(escKey, s)}.csv`,
      name: String(s.name || unescapeRtdbKey(escKey).split('::')[0]).trim(),
      phone: String(s.whatsapp || s.phone || ''),
      exam: last ? docIdToHeader(last[0], last[1]) : '',
      score: last ? formatScoreCell(last[1].score) : '',
      escKey,
    };
  }).sort((a, b) => a.file.localeCompare(b.file) || a.name.localeCompare(b.name));
}

type ClassStudent = { key: string; escKey: string; data: any };

function findStudent(students: ClassStudent[], rowIndex: number, name?: string): ClassStudent | undefined {
  const same = (st?: ClassStudent) => Boolean(st) && String(st!.data.name || '').trim().toUpperCase() === String(name || '').trim().toUpperCase();
  if (!name || same(students[rowIndex])) return students[rowIndex];
  return students.find(same);
}

// Answer keys belong to the batch: B3_CS and B3_NONCS both use B3.
function answerKeyClass(file: string): string {
  return String(file || '').replace(/\.csv$/i, '').split('_')[0].toUpperCase();
}

// Saves only the given cells, so marks entered elsewhere at the same time are kept.
async function saveCells(st: ClassStudent, cells: Record<string, string>, questions?: Questions & { header: string }) {
  const updates: Record<string, any> = {};
  const exam = questions ? headerToDocId(questions.header) : null;
  if (questions && exam) {
    updates[`question_marks/${escapeRtdbKey(exam)}/${questionKey(st.data.name, normalizeClassFromKey(st.escKey, st.data))}`] = { set: questions.set, marks: questions.marks, at: Date.now() };
  }
  if (!st.data.exam_results) st.data.exam_results = {};
  for (const [header, value] of Object.entries(cells)) {
    const text = String(value ?? '').trim();
    if (header === 'phone') {
      st.data.whatsapp = text;
      updates[`students/${st.escKey}/whatsapp`] = text;
      continue;
    }
    const p = parseHeaderParts(header);
    const docId = headerToDocId(header);
    if (!p || !docId) return { success: false, error: `Invalid exam header: ${header}` };
    const escDocId = escapeRtdbKey(docId);
    const score = text.toUpperCase() === 'A' ? -1 : Number(text);
    if (text !== '' && Number.isNaN(score)) return { success: false, error: `${text} is not a mark` };
    const saved = text === '' ? null : {
      score,
      max_score: p.maxScore,
      subject: p.subject,
      subject_string: p.subject,
      date: isoDate(p),
      exam_type: p.isImp ? 'IMPROVEMENT DAILY EXAMS' : p.isCum ? 'CUMULATIVE EXAMS' : 'DAILY EXAMS',
      is_improvement: p.isImp,
    };
    if (saved) st.data.exam_results[escDocId] = saved;
    else delete st.data.exam_results[escDocId];
    updates[`students/${st.escKey}/exam_results/${escDocId}`] = saved;
  }
  writeLsJson(LS_KEYS.STUDENTS, studentsCache);
  if (rtdb && Object.keys(updates).length > 0) await update(ref(rtdb), updates);
  return { status: 'success', success: true };
}

export const scorecardsApi = {
  invalidateCache() {
    // localStorage + onValue handles cache live
  },

  async getFiles() {
    await ensureScorecardsRealtimeSync();
    const classes = new Set<string>();
    for (const [escKey, sData] of Object.entries(studentsCache || {})) {
      if (!sData || typeof sData !== 'object') continue;
      const c = normalizeClassFromKey(escKey, sData);
      if (c && c !== 'UNKNOWN') classes.add(`${c}.csv`);
    }
    for (const c of Object.keys(examColumnsCache || {})) {
      if (c) classes.add(`${c.toUpperCase()}.csv`);
    }
    return { files: Array.from(classes).sort() };
  },

  async getCSVData(file: string) {
    await ensureScorecardsRealtimeSync();
    const { headers, rows, attendance_matches, in_attendance } = buildClassTable(file);
    return { headers, rows, attendance_matches, in_attendance };
  },

  // One cell, for the phone entry screen. The row can move, so the student is matched by name.
  async writeCell(file: string, rowIndex: number, colIndex: number, value: string, expected?: { name?: string; header?: string }, questions?: Questions) {
    await ensureScorecardsRealtimeSync();
    const table = buildClassTable(file);
    const st = findStudent(table.classStudents, rowIndex, expected?.name);
    if (!st) return { error: 'Student row not found' };
    const header = expected?.header || table.headers[colIndex];
    return saveCells(st, { [header]: value }, questions && { ...questions, header });
  },

  async updateCSVRow(data: { file: string; row_index: number; row: string[]; old_row?: string[]; headers?: string[]; questions?: Questions & { header: string } }) {
    await ensureScorecardsRealtimeSync();
    const table = buildClassTable(data.file);
    const headers = data.headers || table.headers;
    const before = data.old_row || table.rows[data.row_index] || [];
    const st = findStudent(table.classStudents, data.row_index, before[1]);
    if (!st) return { success: false, error: 'This student is no longer in the class. Reload the page.' };
    const cells: Record<string, string> = {};
    data.row.forEach((value, i) => {
      if (i > 1 && i < headers.length && String(value ?? '') !== String(before[i] ?? '')) cells[i === 2 ? 'phone' : headers[i]] = value;
    });
    return saveCells(st, cells, data.questions);
  },

  async addExamColumn(fileOrFiles: string | string[], date: string, subjectText: string, maxText: string | number, type: string, _subjectMax: any, answerKey: any) {
    await ensureScorecardsRealtimeSync();
    const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
    const dateStr = String(date || '').trim();
    const subjects = String(subjectText || '').trim().toUpperCase();
    const maxScore = String(maxText || '').trim();
    const examType = String(type || 'DAILY EXAMS').toUpperCase();

    const prefix = examType.includes('IMPROVEMENT')
      ? '#'
      : examType.includes('CUMULATIVE') || examType.includes('MODEL')
        ? '*'
        : '';
    const header = `${prefix}${dateStr} ${subjects} ${maxScore}`.trim();

    const updates: Record<string, any> = {};
    for (const f of files) {
      const cls = f.replace(/\.csv$/i, '').toUpperCase();
      const existing = Array.isArray(examColumnsCache[cls]) ? [...examColumnsCache[cls]] : [];
      if (!existing.includes(header)) {
        existing.push(header);
        examColumnsCache[cls] = existing;
        updates[`exam_columns/${cls}`] = existing;
      }
    }
    writeLsJson(LS_KEYS.EXAM_COLUMNS, examColumnsCache);
    if (rtdb && Object.keys(updates).length > 0) {
      await update(ref(rtdb), updates);
    }
    if (answerKey) {
      for (const base of new Set(files.map((f) => answerKeyClass(f)))) {
        await this.saveAnswerKeyJson({ exam_header: header, base_class: base, answer_key: answerKey, date_str: dateStr, subjects, max_score: maxScore, exam_type: examType });
      }
    }
    return files.map((file) => ({ file, success: true, column: header }));
  },

  async updateExamHeader(data: any) {
    await ensureScorecardsRealtimeSync();
    const type = String(data.exam_type || '').toUpperCase();
    const prefix = type.includes('IMPROVEMENT') ? '#' : /CUMULATIVE|MODEL/.test(type) ? '*' : '';
    const newHeader = `${prefix}${String(data.date).trim()} ${String(data.subjects).trim().toUpperCase()} ${String(data.max_score).trim()}`;
    // Every class can have another exam, so only the classes with this one are changed.
    const files: string[] = (data.files || []).filter((f: string) =>
      (examColumnsCache?.[f.replace(/\.csv$/i, '').toUpperCase()] || []).includes(data.old_header));
    for (const file of files) {
      const res: any = await this.renameExam(file, data.old_header, newHeader);
      if (res.error) return { success: false, error: res.error };
    }
    const oldExam = escapeRtdbKey(headerToDocId(data.old_header) || '');
    const newExam = escapeRtdbKey(headerToDocId(newHeader) || '');
    if (oldExam && newExam && oldExam !== newExam) {
      const endings = files.map((f) => questionKey('', f));
      await copyQuestionMarks((_, papers) => Object.fromEntries(Object.entries(papers)
        .filter(([key]) => endings.some((end: string) => key.endsWith(end))).map(([key, record]) => [`${newExam}/${key}`, record])), oldExam);
    }
    for (const base of new Set<string>(files.map((f) => answerKeyClass(f)))) {
      const old = answerKeysCache?.[escapeRtdbKey(`${data.old_header}::${base}`)];
      const answerKey = data.answer_key_json || old?.answer_key;
      if (answerKey) {
        await this.saveAnswerKeyJson({ exam_header: newHeader, base_class: base, answer_key: answerKey, date_str: data.date, subjects: data.subjects, max_score: data.max_score, exam_type: type || 'DAILY EXAMS' });
      }
      if (old && newHeader !== data.old_header) await this.deleteAnswerKey(data.old_header, base);
    }
    return { success: true, new_header: newHeader, has_answer_key_json: Boolean(data.answer_key_json) };
  },

  async deleteAnswerKey(header: string, base: string) {
    const key = escapeRtdbKey(`${header}::${base}`);
    delete answerKeysCache[key];
    writeLsJson(LS_KEYS.ANSWER_KEYS, answerKeysCache);
    if (rtdb) await remove(ref(rtdb, `exam_answer_keys/${key}`));
  },

  async renameExam(file: string, oldHeader: string, newHeader: string) {
    await ensureScorecardsRealtimeSync();
    const cls = file.replace(/\.csv$/i, '').toUpperCase();
    const oldDocId = headerToDocId(oldHeader);
    const newDocId = headerToDocId(newHeader);
    const newParts = parseHeaderParts(newHeader);
    if (!newDocId || !newParts) return { error: 'Invalid new header format' };

    const escOld = oldDocId ? escapeRtdbKey(oldDocId) : '';
    const escNew = escapeRtdbKey(newDocId);
    const updates: Record<string, any> = {};

    if (newHeader === oldHeader) return { success: true };
    const cols = Array.isArray(examColumnsCache[cls]) ? [...examColumnsCache[cls]] : [];
    const idx = cols.indexOf(oldHeader);
    if (idx !== -1) {
      cols[idx] = newHeader;
      examColumnsCache[cls] = cols;
      updates[`exam_columns/${cls}`] = cols;
    }

    for (const [escKey, sData] of Object.entries(studentsCache || {})) {
      if (!sData || normalizeClassFromKey(escKey, sData) !== cls) continue;
      const results = sData.exam_results || {};
      if (escOld && results[escOld]) {
        const moved = {
          ...results[escOld],
          max_score: newParts.maxScore,
          subject: newParts.subject,
          subject_string: newParts.subject,
          is_improvement: newParts.isImp,
          exam_type: newParts.isImp ? 'IMPROVEMENT DAILY EXAMS' : (newParts.isCum ? 'CUMULATIVE EXAMS' : 'DAILY EXAMS'),
          date: isoDate(newParts),
        };
        delete results[escOld];
        results[escNew] = moved;
        if (escOld !== escNew) updates[`students/${escKey}/exam_results/${escOld}`] = null;
        updates[`students/${escKey}/exam_results/${escNew}`] = moved;
      }
    }

    writeLsJson(LS_KEYS.STUDENTS, studentsCache);
    writeLsJson(LS_KEYS.EXAM_COLUMNS, examColumnsCache);
    if (rtdb && Object.keys(updates).length > 0) {
      await update(ref(rtdb), updates);
    }
    return { status: 'success', success: true };
  },

  async deleteExam(data: { files?: string[]; header: string }) {
    await ensureScorecardsRealtimeSync();
    const files = Array.isArray(data.files) ? data.files : [];
    const docId = headerToDocId(data.header);
    const escDocId = docId ? escapeRtdbKey(docId) : '';
    const updates: Record<string, any> = {};

    for (const f of files) {
      const cls = f.replace(/\.csv$/i, '').toUpperCase();
      if (Array.isArray(examColumnsCache[cls])) {
        examColumnsCache[cls] = examColumnsCache[cls].filter((h) => h !== data.header);
        updates[`exam_columns/${cls}`] = examColumnsCache[cls];
      }
      if (escDocId) {
        for (const [escKey, sData] of Object.entries(studentsCache || {})) {
          if (!sData || normalizeClassFromKey(escKey, sData) !== cls) continue;
          if (sData.exam_results && sData.exam_results[escDocId]) {
            delete sData.exam_results[escDocId];
            updates[`students/${escKey}/exam_results/${escDocId}`] = null;
          }
        }
      }
    }

    writeLsJson(LS_KEYS.STUDENTS, studentsCache);
    writeLsJson(LS_KEYS.EXAM_COLUMNS, examColumnsCache);
    if (rtdb && Object.keys(updates).length > 0) {
      await update(ref(rtdb), updates);
    }
    return { status: 'success', success: true };
  },

  async addStudent(file: string, name: string, phones: string[]) {
    await ensureScorecardsRealtimeSync();
    const cls = file.replace(/\.csv$/i, '').toUpperCase();
    const cleanName = String(name || '').trim();
    const phoneStr = (Array.isArray(phones) ? phones : [phones]).filter(Boolean).join(', ');
    const key = `${cleanName}::${cls}`;
    const escKey = escapeRtdbKey(key);
    const studentObj = {
      name: cleanName,
      class: cls,
      data_key: cls,
      whatsapp: phoneStr,
      group: 'UNASSIGNED',
      exam_results: {},
    };
    studentsCache[escKey] = studentObj;
    writeLsJson(LS_KEYS.STUDENTS, studentsCache);
    if (rtdb) {
      await set(ref(rtdb, `students/${escKey}`), studentObj);
    }
    return { status: 'success', success: true };
  },

  async renameStudent(oldName: string, newName: string, file: string) {
    const data = { file, old_name: oldName, new_name: newName };
    await ensureScorecardsRealtimeSync();
    const cls = data.file.replace(/\.csv$/i, '').toUpperCase();
    const { classStudents } = buildClassTable(data.file);
    const oldEscKey = findStudent(classStudents, -1, data.old_name)?.escKey || '';
    const newEscKey = escapeRtdbKey(`${data.new_name.trim()}::${cls}`);
    const existing = studentsCache[oldEscKey];
    if (!existing) return { error: 'Student not found' };

    const updated = { ...existing, name: data.new_name.trim(), class: cls, data_key: cls };
    const updates: Record<string, any> = {};
    if (oldEscKey !== newEscKey) {
      delete studentsCache[oldEscKey];
      updates[`students/${oldEscKey}`] = null;
    }
    studentsCache[newEscKey] = updated;
    updates[`students/${newEscKey}`] = updated;
    await followStudent(questionKey(existing.name || data.old_name, file), questionKey(data.new_name, file));

    writeLsJson(LS_KEYS.STUDENTS, studentsCache);
    if (rtdb) await update(ref(rtdb), updates);
    return { status: 'success', success: true };
  },

  // Names that did not punch on the day of the exam. null: no attendance for that day.
  // A student without an own attendance ID is never called absent.
  async getAbsent(file: string, header: string): Promise<string[] | null> {
    await ensureScorecardsRealtimeSync();
    const p = parseHeaderParts(header);
    if (!p || !rtdb) return null;
    const now = new Date();
    const year = now.getFullYear() - (new Date(now.getFullYear(), p.month - 1, p.day) > now ? 1 : 0);
    const watch = watchNode('attendance', `attendance/daily/${year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`);
    await watch.ready;
    const present = new Set(Object.values<any>(watch.value).filter((r) => r && String(r.status || '').toLowerCase() === 'present').map((r) => String(r.enroll_number)));
    const users = buildAttendanceUsersList();
    const named = buildClassTable(file).classStudents.map((s) => String(s.data.name || '').trim()).filter(Boolean)
      .map((name) => ({ name, match: matchStudentInAttendance(name, file, users) as any }));
    const ids = named.map((s) => s.match.enroll).filter(Boolean);
    if (!ids.some((id) => present.has(id))) return null;
    return named.filter(({ name, match }) => match.matched && !present.has(match.enroll)
      && (ids.filter((id) => id === match.enroll).length === 1 || normalizeName(name) === normalizeName(match.db_name))).map((s) => s.name);
  },

  async getHiddenStudents() {
    await ensureScorecardsRealtimeSync();
    const hidden = rtdb ? (await get(ref(rtdb, 'hidden_students'))).val() || {} : {};
    return { success: true, hidden: studentList(hidden), missing: studentList(studentsCache).filter((s) => isMissingInAttendance(s.name, s.file)) };
  },

  // Moves students with all their marks between students and hidden_students, so no list has them.
  async setStudentsHidden(students: Array<{ file: string; name: string }>, hide: boolean) {
    if (!rtdb) return { success: false, error: 'Not connected to Firebase' };
    const [shown, hidden] = (await Promise.all(['students', 'hidden_students'].map((n) => get(ref(rtdb!, n))))).map((s) => s.val() || {});
    const wanted = new Set(students.map((s) => `${s.name.trim()}::${s.file}`.toUpperCase()));
    const updates: Record<string, any> = {};
    for (const s of studentList(hide ? shown : hidden)) {
      if (!wanted.has(`${s.name}::${s.file}`.toUpperCase())) continue;
      const [a, b] = [hidden[s.escKey] || {}, shown[s.escKey] || {}];
      const student = { ...a, ...b, exam_results: { ...a.exam_results, ...b.exam_results } };
      updates[`students/${s.escKey}`] = hide ? null : student;
      updates[`hidden_students/${s.escKey}`] = hide ? student : null;
    }
    if (Object.keys(updates).length > 0) await update(ref(rtdb), updates);
    return this.getHiddenStudents();
  },

  async deleteStudent(file: string, rowIndex: number) {
    await ensureScorecardsRealtimeSync();
    const { classStudents } = buildClassTable(file);
    const st = classStudents[rowIndex];
    if (!st) return { error: 'Student not found' };
    delete studentsCache[st.escKey];
    writeLsJson(LS_KEYS.STUDENTS, studentsCache);
    if (rtdb) await remove(ref(rtdb, `students/${st.escKey}`));
    return { status: 'success', success: true };
  },

  async moveStudent(sourceFile: string, targetFile: string, rowIndex: number) {
    await ensureScorecardsRealtimeSync();
    const { classStudents } = buildClassTable(sourceFile);
    const st = classStudents[rowIndex];
    if (!st) return { error: 'Student not found' };
    const targetCls = targetFile.replace(/\.csv$/i, '').toUpperCase();
    const newEscKey = escapeRtdbKey(`${st.data.name}::${targetCls}`);
    const moved = { ...st.data, class: targetCls, data_key: targetCls };
    await followStudent(questionKey(st.data.name, sourceFile), questionKey(st.data.name, targetFile));
    delete studentsCache[st.escKey];
    studentsCache[newEscKey] = moved;
    writeLsJson(LS_KEYS.STUDENTS, studentsCache);
    if (rtdb) {
      await update(ref(rtdb), {
        [`students/${st.escKey}`]: null,
        [`students/${newEscKey}`]: moved,
      });
    }
    return { status: 'success', success: true };
  },

  async createClass(name: string) {
    await ensureScorecardsRealtimeSync();
    const cls = String(name || '').trim().toUpperCase().replace(/\.CSV$/i, '');
    if (!cls) return { error: 'Class name required' };
    if (!examColumnsCache[cls]) examColumnsCache[cls] = [];
    writeLsJson(LS_KEYS.EXAM_COLUMNS, examColumnsCache);
    if (rtdb) await set(ref(rtdb, `exam_columns/${cls}`), examColumnsCache[cls]);
    return { status: 'success', file: `${cls}.csv` };
  },

  async getSentStatus() {
    await ensureScorecardsRealtimeSync();
    return { sent: sentStatusCache || {} };
  },

  async toggleSentStatus(data: { file: string; rowIndex: number; colIndex: number; name?: string; header?: string; sent: boolean }) {
    await ensureScorecardsRealtimeSync();
    const k = escapeRtdbKey(`${data.file}::${data.rowIndex}::${data.colIndex}`);
    if (data.sent) {
      sentStatusCache[k] = true;
    } else {
      delete sentStatusCache[k];
    }
    writeLsJson(LS_KEYS.SENT_STATUS, sentStatusCache);
    if (rtdb) {
      await update(ref(rtdb, 'scorecard_sent_status'), { [k]: data.sent ? true : null });
    }
    return { status: 'success', sent: data.sent };
  },

  async getAnswerKeyJson(examHeader: string, baseClass = '') {
    await ensureScorecardsRealtimeSync();
    const cleanHeader = String(examHeader || '').trim();
    const cleanClass = String(baseClass || '').trim().toUpperCase();
    const exactKey = escapeRtdbKey(`${cleanHeader}::${cleanClass}`);
    let found = answerKeysCache?.[exactKey];
    if (!found) {
      found = Object.values(answerKeysCache || {}).find(
        (v: any) => v && v.exam_header === cleanHeader && (!cleanClass || !v.base_class || v.base_class === cleanClass)
      ) || Object.values(answerKeysCache || {}).find((v: any) => v && v.exam_header === cleanHeader);
    }
    if (!found) return { success: false, found: false };
    return { success: true, found: true, ...found };
  },

  // 'header::CLASS' of the exams whose marks are saved for each question.
  async getQuestionWiseExams() {
    await ensureScorecardsRealtimeSync();
    return { success: true, exams: Object.values<any>(answerKeysCache || {}).filter((k) => k?.answer_key?.question_wise).map((k) => `${k.exam_header}::${k.base_class}`) };
  },

  // {NAME: {set, marks}} of one class and exam.
  async getQuestionMarks(file: string, header: string): Promise<{ success: boolean; students: Record<string, Questions> }> {
    const exam = headerToDocId(header);
    if (!exam || !rtdb) return { success: false, students: {} };
    const watch = watchNode('question_marks', `question_marks/${escapeRtdbKey(exam)}`);
    await watch.ready;
    const ending = questionKey('', file);
    return { success: true, students: Object.fromEntries(Object.entries<any>(watch.value).filter(([key, r]) => key.endsWith(ending) && Array.isArray(r?.marks))
      .map(([key, r]) => [unescapeRtdbKey(key.slice(0, -ending.length)), { set: r.set, marks: r.marks }])) };
  },

  async saveAnswerKeyJson(payload: any) {
    await ensureScorecardsRealtimeSync();
    const examHeader = String(payload.exam_header || '').trim();
    const baseClass = String(payload.base_class || '').trim().toUpperCase();
    let ak = typeof payload.answer_key === 'string' ? JSON.parse(payload.answer_key) : payload.answer_key;
    let qCount = 0;
    if (ak?.sets && typeof ak.sets === 'object') {
      const firstSet: any = Object.values(ak.sets)[0];
      qCount = Array.isArray(firstSet?.questions) ? firstSet.questions.length : 0;
    } else if (Array.isArray(ak?.questions)) {
      qCount = ak.questions.length;
    }
    if (ak && ak.question_wise === undefined) {   // on for a new exam; when another key is pasted, the setting stays
      const old = answerKeysCache[escapeRtdbKey(`${examHeader}::${baseClass}`)]?.answer_key;
      if (old ? old.question_wise : qCount) ak = { ...ak, question_wise: true };
    }
    const nowIso = new Date().toISOString();
    const record = {
      exam_header: examHeader,
      base_class: baseClass,
      date_str: payload.date_str || ak?.date || '',
      subjects: payload.subjects || ak?.subjects || '',
      max_score: String(payload.max_score || ak?.max_score || ''),
      exam_type: payload.exam_type || ak?.exam_type || 'DAILY EXAMS',
      question_count: qCount,
      answer_key: ak,
      updated_at: nowIso,
    };
    const rtdbKey = escapeRtdbKey(`${examHeader}::${baseClass}`);
    answerKeysCache[rtdbKey] = record;
    writeLsJson(LS_KEYS.ANSWER_KEYS, answerKeysCache);
    if (rtdb) {
      await update(ref(rtdb, `exam_answer_keys/${rtdbKey}`), record);
    }
    return { success: true, question_count: qCount };
  },

  async generateAnswerKeyJson({ files = [] }: { files?: File[] | null }) {
    const apiKey =
      (typeof process !== 'undefined' && (process as any).env?.GEMINI_API_KEY) ||
      import.meta.env.VITE_GEMINI_API_KEY ||
      localStorage.getItem('aims_gemini_api_key') ||
      '';
    if (!apiKey) {
      throw new Error('Gemini API key not configured. Set localStorage aims_gemini_api_key or VITE_GEMINI_API_KEY.');
    }
    const prompt = String((window as any).AIMS_VALUATION_PROMPT || '');
    const parts: any[] = [{ text: prompt }];
    for (const file of files || []) {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      parts.push({
        inlineData: {
          mimeType: file.type || 'application/pdf',
          data: btoa(bin),
        },
      });
    }
    const ai = new GoogleGenAI({ apiKey });
    const resp = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [{ role: 'user', parts }],
    });
    const text = (resp.text || '').replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    return { success: true, answer_key: JSON.parse(text) };
  },

  async matchAttendanceNames(file: string, students: Array<{ rowIndex: number; name: string; phone?: string }>) {
    await ensureScorecardsRealtimeSync();
    const attUsers = buildAttendanceUsersList();
    const matches: Record<number, any> = {};
    for (const st of students || []) {
      matches[st.rowIndex] = matchStudentInAttendance(st.name, file, attUsers);
    }
    return { matches };
  },

  async getAttendanceCandidates(file: string, name: string) {
    await ensureScorecardsRealtimeSync();
    const baseBatch = getBaseBatch(file);
    const q = cleanStr(name);
    const candidates = buildAttendanceUsersList()
      .filter((u) => !baseBatch || !u.dept || u.dept.toUpperCase() === baseBatch || u.dept === 'General')
      .map((u) => ({
        enroll: u.enroll,
        name: u.name,
        dept: u.dept,
        contact: u.contact,
        score: u.clean_name.includes(q) || q.includes(u.clean_name) ? 0.9 : 0.4,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 25);
    return { candidates };
  },

  async getAttendanceSheet(_date = '', departments: string[] = []) {
    await ensureScorecardsRealtimeSync();
    const users = buildAttendanceUsersList().filter(
      (u) => departments.length === 0 || departments.includes(u.dept.toUpperCase())
    );
    return { users, records: [] };
  },

  async getImprovementStudents(className = '') {
    await ensureScorecardsRealtimeSync();
    const list = Object.values(impStudentsCache || {}).filter(
      (s: any) => !className || String(s.class || '').toUpperCase() === className.toUpperCase()
    );
    return { students: list };
  },

  async updateImprovementStudent(data: any) {
    await ensureScorecardsRealtimeSync();
    const k = escapeRtdbKey(`${data.clean_name || data.name}::${data.class || ''}`);
    impStudentsCache[k] = data;
    writeLsJson(LS_KEYS.IMP_STUDENTS, impStudentsCache);
    if (rtdb) await set(ref(rtdb, `improvement_students/${k}`), data);
    return { status: 'success', success: true };
  },

  async deleteImprovementStudent(data: any) {
    await ensureScorecardsRealtimeSync();
    const k = escapeRtdbKey(`${data.clean_name || data.name}::${data.class || ''}`);
    delete impStudentsCache[k];
    writeLsJson(LS_KEYS.IMP_STUDENTS, impStudentsCache);
    if (rtdb) await remove(ref(rtdb, `improvement_students/${k}`));
    return { status: 'success', success: true };
  },

  async getImprovementConfig() {
    await ensureScorecardsRealtimeSync();
    return impConfigCache || { header: '', scores: {} };
  },

  async getWhatsAppConfig() {
    return { whatsapp_mode: 'web' };
  },

  async getContactsPreview(file: string) {
    const { rows } = buildClassTable(file);
    return {
      contacts: rows.map((r) => ({ name: r[1], phone: r[2] })).filter((c) => c.name),
    };
  },

  exportContactsVcfUrl(file: string) {
    const { rows } = buildClassTable(file);
    const cls = file.replace(/\.csv$/i, '').toUpperCase();
    const vcf = rows
      .filter((r) => r[1] && r[2])
      .map((r) => `BEGIN:VCARD\nVERSION:3.0\nFN:${cls} ${r[1]}\nTEL;TYPE=CELL:${r[2].split(',')[0].trim()}\nEND:VCARD`)
      .join('\n');
    return 'data:text/vcard;charset=utf-8,' + encodeURIComponent(vcf);
  },

  // Desktop WhatsApp/copy helpers adapted gracefully for web hosting
  async copyScorecard(data: any) {
    const text = `${data.name || ''} (${data.class || ''}) — ${data.header || ''}: ${data.score ?? ''}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {}
    return { status: 'success' };
  },

  async startAutomation() {
    return { status: 'unavailable', message: 'WhatsApp desktop automation runs on the local AUTO TEXT desktop app.' };
  },
  async pollTask() { return { status: 'idle' }; },
  async cancelAutomation() { return { status: 'cancelled' }; },
  async skipAutomation() { return { status: 'skipped' }; },
  async calibrateAutomation() { return { status: 'unavailable' }; },
};
