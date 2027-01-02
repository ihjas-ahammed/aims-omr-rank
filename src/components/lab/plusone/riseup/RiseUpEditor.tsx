// The weekly practice sets: the admin changes questions, key, opening day and marks here.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, Copy, ImagePlus, Loader2, Plus, RotateCcw, Save as SaveIcon, Trash2, X } from 'lucide-react';
import { saturdayOf, showDate, Stream, STREAM_NAME, STREAMS, StudentRecord, SUBJECT, subjectsOf, WEEKS } from '../../../../data/riseUp';
import { hasFormula } from '../../../../data/riseUpMath';
import { builtInSet, fits, loadSet, marksOf, Metas, openDay, parseQuestions, Question, saveSet, setKey } from '../../../../services/riseUpService';
import { CARD, INPUT, NAVY, QuestionText } from './parts';

const LETTERS = 'ABCD';
const BUTTON = 'h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold inline-flex items-center gap-1.5 hover:border-slate-500 disabled:opacity-40';
const ICON = 'w-9 h-9 grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-30';
const AREA = 'w-full px-3 py-2 rounded-xl border border-slate-300 text-[15px] leading-relaxed focus:outline-none focus:border-[#0b4a72]';
const newId = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const faulty = (q: Question) => (!q.q.trim() && !q.img) || q.o.filter((o) => o.trim()).length < 2 || q.a < 0 || !q.o[q.a]?.trim();

/** A picture as JPEG, at most 1000 pixels wide. */
const shrink = (file: File) => new Promise<string>((ok, no) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onerror = () => no(new Error('This file is not a picture'));
  img.onload = () => {
    const k = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.82));
  };
  img.src = url;
});

export default function RiseUpEditor({ metas, students, onDirty }: { metas: Metas; students: StudentRecord[]; onDirty: (dirty: boolean) => void }) {
  const [stream, setStream] = useState<Stream>('bio');
  const [week, setWeek] = useState(1);
  const key = setKey(stream, week);
  const meta = metas[key];
  const [list, setList] = useState<Question[] | null>(null);
  const [own, setOwn] = useState(false); // false: the built-in questions
  const [open, setOpen] = useState('');
  const [plus, setPlus] = useState('1');
  const [minus, setMinus] = useState('0');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const picture = useRef<HTMLInputElement>(null);
  const load = useRef(0);

  const mark = (d: boolean) => { setDirty(d); onDirty(d); };
  const fill = () => {
    const turn = ++load.current;
    setList(null); setEdit(null); setMessage(null); mark(false);
    setOwn(!!meta?.rev); setOpen(openDay(metas, key)); setPlus(String(marksOf(meta).plus)); setMinus(String(marksOf(meta).minus));
    loadSet(key, meta).then((q) => { if (turn === load.current) setList(q); }).catch(() => { if (turn === load.current) setMessage({ ok: false, text: 'No connection. Questions not loaded' }); });
  };
  const at = useRef('');
  useEffect(() => { const now = `${key}|${meta?.rev || 0}|${meta?.open || ''}|${meta?.plus ?? ''}|${meta?.minus ?? ''}`; if (at.current === now || (dirty && at.current.startsWith(`${key}|`))) return; at.current = now; fill(); }, [key, meta]);
  useEffect(() => () => onDirty(false), []);

  const leave = (go: () => void) => { if (!dirty || window.confirm('Leave without saving?')) go(); };
  const put = (next: Question[]) => { setList(next); setOwn(true); mark(true); setMessage(null); };
  const set = (id: string, part: Partial<Question>) => put(list!.map((q) => (q.id === id ? { ...q, ...part } : q)));
  const move = (n: number, by: number) => { const next = [...list!]; const [q] = next.splice(n, 1); next.splice(n + by, 0, q); put(next); };
  const add = () => { const q: Question = { id: newId(), s: list!.at(-1)?.s || 'PHY', q: '', o: ['', '', '', ''], a: -1 }; put([...list!, q]); setEdit(q.id); setTimeout(() => document.getElementById(`e-${q.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); };

  const save = async () => {
    const bad = list!.findIndex(faulty);
    if (bad >= 0) { setEdit(list![bad].id); setMessage({ ok: false, text: `Question ${bad + 1} is not complete` }); setTimeout(() => document.getElementById(`e-${list![bad].id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); return; }
    if (!list!.length) return setMessage({ ok: false, text: 'No questions' });
    const p = parseFloat(plus), m = Math.abs(parseFloat(minus) || 0);
    if (!(p > 0)) return setMessage({ ok: false, text: 'Enter the marks' });
    setBusy(true); setMessage(null);
    try {
      await saveSet(key, { rev: own ? meta?.rev : undefined, open: open && open !== saturdayOf(week) ? open : undefined, plus: p === 1 ? undefined : p, minus: m || undefined }, own ? list : null, students);
      at.current = ''; mark(false); setEdit(null); setMessage({ ok: true, text: 'Saved' });
    } catch { setMessage({ ok: false, text: 'Not saved. No connection' }); } finally { setBusy(false); }
  };

  const results = useMemo(() => students.filter((s) => s.stream === stream && list && fits(list, s.practice?.[`w${week}`])).map((s) => s.practice![`w${week}`]), [students, stream, week, list]);
  const read = useMemo(() => (paste ? parseQuestions(paste) : []), [paste]);
  const other = STREAMS.find((s) => s !== stream)!;

  const takeOther = async () => {
    const from = setKey(other, week);
    if (!window.confirm(`Replace these questions with week ${week} of ${STREAM_NAME[other]}?`)) return;
    try { put(await loadSet(from, metas[from])); } catch { setMessage({ ok: false, text: 'No connection' }); }
  };
  const builtIn = async () => { if (!window.confirm('Go back to the first questions of this week?')) return; setList(await builtInSet(key)); setOwn(false); setEdit(null); mark(true); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex rounded-xl border border-slate-300 overflow-hidden">
          {STREAMS.map((s) => <button key={s} type="button" aria-pressed={stream === s} onClick={() => leave(() => setStream(s))} className={`h-10 px-3.5 text-sm font-semibold ${stream === s ? `${NAVY} text-white` : 'bg-white text-slate-700'}`}>{STREAM_NAME[s]}</button>)}
        </div>
        <div className="flex gap-1">
          {WEEKS.map((w) => <button key={w} type="button" aria-label={`Week ${w}`} aria-pressed={week === w} onClick={() => leave(() => setWeek(w))} className={`w-10 h-10 rounded-xl border text-sm font-bold ${week === w ? `${NAVY} text-white border-transparent` : 'bg-white border-slate-300 text-slate-700'}`}>{w}</button>)}
        </div>
      </div>

      <div className={`${CARD} p-3 flex flex-wrap items-end gap-3`}>
        <label className="text-xs font-semibold text-slate-600">Opens<input type="date" value={open} onChange={(e) => { setOpen(e.target.value); mark(true); }} className={`${INPUT} !h-10 mt-1 block !w-40`} /></label>
        <label className="text-xs font-semibold text-slate-600">Right<input inputMode="decimal" value={plus} onChange={(e) => { setPlus(e.target.value); mark(true); }} className={`${INPUT} !h-10 mt-1 block !w-16 text-center`} /></label>
        <label className="text-xs font-semibold text-slate-600">Wrong −<input inputMode="decimal" value={minus} onChange={(e) => { setMinus(e.target.value); mark(true); }} className={`${INPUT} !h-10 mt-1 block !w-16 text-center`} /></label>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <button type="button" className={BUTTON} disabled={!list} onClick={() => setPaste('')}><ClipboardPaste className="w-4 h-4" />Paste</button>
          <button type="button" className={BUTTON} disabled={!list} onClick={takeOther}><Copy className="w-4 h-4" />From {STREAM_NAME[other]}</button>
          <button type="button" className={BUTTON} disabled={!list || !own} onClick={builtIn}><RotateCcw className="w-4 h-4" />First questions</button>
        </div>
      </div>

      {!list && !message && <div className="grid place-items-center py-24 text-slate-500"><Loader2 className="w-7 h-7 animate-spin" /></div>}
      {list?.map((q, n) => {
        const given = results.filter((r) => r.a?.[q.id] !== undefined).length;
        const right = results.filter((r) => r.a?.[q.id] === q.a).length;
        const on = edit === q.id;
        return (
          <section key={q.id} id={`e-${q.id}`} className={`bg-white border rounded-[20px] p-3 sm:p-4 ${faulty(q) && !on ? 'border-red-400' : on ? 'border-[#0b4a72]' : 'border-transparent'}`}>
            <div className="flex items-center gap-1 mb-2">
              <span className="ru-fig text-lg font-bold text-[#0b4a72] w-7">{n + 1}</span>
              <select aria-label={`Subject of question ${n + 1}`} value={q.s} onChange={(e) => set(q.id, { s: e.target.value })} className="h-8 px-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold">
                <option value="">–</option>{[...new Set([...subjectsOf(stream), ...(q.s ? [q.s] : [])])].map((s) => <option key={s} value={s}>{SUBJECT[s]?.name || s}</option>)}
              </select>
              {results.length > 0 && <span className="ml-2 text-xs font-semibold text-slate-600 tabular-nums">{right}/{results.length} right{given < results.length ? `, ${results.length - given} blank` : ''}</span>}
              <div className="ml-auto flex">
                <button type="button" className={ICON} disabled={n === 0} onClick={() => move(n, -1)} aria-label="Move up"><ArrowUp className="w-4 h-4" /></button>
                <button type="button" className={ICON} disabled={n === list.length - 1} onClick={() => move(n, 1)} aria-label="Move down"><ArrowDown className="w-4 h-4" /></button>
                <button type="button" className={`${ICON} !text-red-700`} onClick={() => { if (window.confirm(`Delete question ${n + 1}?`)) put(list.filter((x) => x.id !== q.id)); }} aria-label={`Delete question ${n + 1}`}><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            {on ? (
              <div className="space-y-2.5">
                <textarea autoFocus rows={Math.max(2, q.q.split('\n').length)} value={q.q} onChange={(e) => set(q.id, { q: e.target.value })} aria-label="Question" placeholder="Question" className={AREA} />
                {[q.q, ...q.o].some(hasFormula) && <div className="rounded-xl bg-[#f3f6f9] px-3 py-2 leading-relaxed"><QuestionText text={q.q} /><div className="mt-1 grid gap-x-4 gap-y-1 grid-cols-2 text-sm">{q.o.map((o, x) => o && <span key={x}>{LETTERS[x]}. <QuestionText text={o} /></span>)}</div></div>}
                {q.img && <div className="relative w-fit"><img src={q.img} alt="" className="max-h-56 max-w-full rounded-lg border border-slate-200" /><button type="button" onClick={() => set(q.id, { img: undefined })} className="absolute top-1 right-1 w-8 h-8 grid place-items-center rounded-full bg-white border border-slate-300" aria-label="Remove picture"><X className="w-4 h-4" /></button></div>}
                <div className="grid gap-2 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((o) => (
                    <div key={o} className="flex items-center gap-2">
                      <button type="button" aria-label={`${LETTERS[o]} is the answer`} aria-pressed={q.a === o} onClick={() => set(q.id, { a: o })} className={`w-9 h-9 shrink-0 rounded-full border-2 font-bold text-sm ${q.a === o ? 'bg-[#4d7f10] border-[#4d7f10] text-white' : 'border-slate-400 text-slate-600'}`}>{LETTERS[o]}</button>
                      <input value={q.o[o] || ''} aria-label={`Option ${LETTERS[o]}`} onChange={(e) => set(q.id, { o: [0, 1, 2, 3].map((x) => (x === o ? e.target.value : q.o[x] || '')) })} className={INPUT} />
                    </div>
                  ))}
                </div>
                <div className="flex gap-2"><button type="button" className={BUTTON} onClick={() => picture.current?.click()}><ImagePlus className="w-4 h-4" />Picture</button><button type="button" className={`${BUTTON} ml-auto`} onClick={() => setEdit(null)}>Close</button></div>
              </div>
            ) : (
              <button type="button" onClick={() => setEdit(q.id)} className="block w-full text-left">
                <span className="block font-medium leading-relaxed"><QuestionText text={q.q || '–'} /></span>
                {q.img && <img src={q.img} alt="" className="mt-2 max-h-40 max-w-full rounded-lg border border-slate-200" />}
                <span className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2 text-sm">
                  {q.o.map((o, x) => o && <span key={x} className={x === q.a ? 'font-bold text-[#3c650c]' : 'text-slate-600'}>{LETTERS[x]}. <QuestionText text={o} question={q.q} /></span>)}
                </span>
              </button>
            )}
          </section>
        );
      })}
      {list && <button type="button" onClick={add} className="w-full h-12 rounded-2xl border-2 border-dashed border-slate-300 text-slate-700 font-semibold inline-flex items-center justify-center gap-2 hover:border-slate-500"><Plus className="w-5 h-5" />Question</button>}
      <input ref={picture} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f || !edit) return; try { set(edit, { img: await shrink(f) }); } catch (x: any) { setMessage({ ok: false, text: x.message }); } }} />

      {(dirty || message) && (
        <div className="sticky bottom-3 z-20 flex justify-center">
          <div className="bg-white border border-slate-300 shadow-xl rounded-2xl p-2 pl-4 flex items-center gap-3">
            <span role="status" className={`text-sm font-semibold ${message ? (message.ok ? 'text-[#3c650c]' : 'text-red-700') : 'text-slate-700'}`}>{message?.text || `Week ${week}, ${list?.length ?? 0} questions`}</span>
            {dirty && <button type="button" onClick={() => { if (window.confirm('Undo all changes?')) { at.current = ''; fill(); } }} className={BUTTON}>Undo</button>}
            {dirty && <button type="button" disabled={busy || !list} onClick={save} className={`h-10 px-4 rounded-xl ${NAVY} text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <SaveIcon className="w-4 h-4" />}Save</button>}
            {!dirty && message && <button type="button" onClick={() => setMessage(null)} className={ICON} aria-label="Close"><X className="w-4 h-4" /></button>}
          </div>
        </div>
      )}

      {paste !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 grid place-items-center p-3" onClick={() => setPaste(null)}>
          <div role="dialog" aria-label="Paste questions" className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center"><h2 className="font-bold flex-1">Paste questions</h2><button type="button" onClick={() => setPaste(null)} className={ICON} aria-label="Close"><X className="w-5 h-5" /></button></div>
            <textarea autoFocus rows={14} value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Questions" placeholder={'1. Question\nA) …\nB) …\nC) …\nD) …\nAns: B'} className={`${AREA} font-mono !text-sm`} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-700 mr-auto">{read.length} questions{read.some(faulty) ? <span className="text-red-700">, {read.filter(faulty).length} not complete</span> : null}</span>
              <button type="button" disabled={!read.length} className={BUTTON} onClick={() => { put([...list!, ...read]); setPaste(null); }}>Add</button>
              <button type="button" disabled={!read.length} onClick={() => { put(read); setPaste(null); }} className={`h-10 px-4 rounded-xl ${NAVY} text-white text-sm font-semibold disabled:opacity-40`}>Replace all</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
