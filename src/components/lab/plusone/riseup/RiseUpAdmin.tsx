// Rise Up, the admin's side: who is at which point of the plan, and the weekly practice sets.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, Check, Download, Flame, History, Link2, Loader2, Search, Trash2, X } from 'lucide-react';
import {
  BATCHES, chapterDone, chaptersOf, minutesOf, percentOf, publicExams, showDate, showMinutes, Stats, statsOf, STREAM_NAME, STREAMS, StudentRecord, SUBJECT, subjectsOf, sundayOf, today, weekDone, WEEKS,
} from '../../../../data/riseUp';
import { classList, deleteStudent, editStudent, Metas, Person, watchMetas, watchStudents } from '../../../../services/riseUpService';
import { CARD, heat, INPUT, NAVY, Ring, THEAD } from './parts';
import RiseUpEditor from './RiseUpEditor';

type Line = { rec: StudentRecord; stats: Stats };
const SORTS = [['late', 'Most pending'], ['percent', 'Most done'], ['name', 'Name'], ['time', 'Latest']] as const;
/** The admission number, or nothing for a student who is not in the class list. */
const number = (id: string) => (/^\d+$/.test(id) ? `${id}, ` : '');
const ago = (iso?: string) => {
  if (!iso) return '–';
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return min < 1 ? 'now' : min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} d`;
};

async function exportExcel(lines: Line[]) {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([import('exceljs'), import('file-saver')]);
  const book = new ExcelJS.Workbook();
  const sheet = (name: string, head: string[], rows: (string | number | null)[][]) => {
    const s = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
    s.addRow(head).font = { bold: true };
    rows.forEach((r) => s.addRow(r));
    s.columns.forEach((c, n) => { c.width = n === 1 ? 30 : 13; });
  };
  const who = ({ rec }: Line) => [Number(rec.id) || null, rec.name, rec.batch, STREAM_NAME[rec.stream]];
  const HEAD = ['Ad.No.', 'Name', 'Batch', 'Subject'];
  sheet('Progress', [...HEAD, 'Chapters', 'Of', '%', 'Pending', 'Recalls', 'Recalls due', 'Streak', 'Minutes', 'Last change'],
    lines.map((l) => [...who(l), l.stats.done, l.stats.chapters, l.stats.percent, l.stats.late.length, l.stats.recalls, l.stats.recallsDue, l.stats.streak, l.stats.minutes, l.rec.updatedAt ? new Date(l.rec.updatedAt).toLocaleString('en-GB') : '']));
  sheet('Practice', [...HEAD, ...WEEKS.flatMap((w) => [`W${w}`, `W${w} of`, `W${w} tries`])],
    lines.map((l) => [...who(l), ...WEEKS.flatMap((w) => { const p = l.rec.practice?.[`w${w}`]; return p ? [p.got, p.total, p.tries || 1] : [null, null, null]; })]));
  sheet('Weekly exam', [...HEAD, ...WEEKS.flatMap((w) => [`W${w}`, `W${w} of`])],
    lines.map((l) => [...who(l), ...WEEKS.flatMap((w) => { const e = l.rec.exams?.[`w${w}`]; return [e?.got ?? null, e?.total ?? null]; })]));
  saveAs(new Blob([await book.xlsx.writeBuffer()]), `Rise_Up_${today()}.xlsx`);
}

const Mark = ({ percent, text, className = 'px-2 h-7' }: { percent: number | null; text: string; className?: string }) => <span className={`inline-grid place-items-center rounded-lg font-semibold ${className} ${heat(percent)}`}>{text}</span>;

function Student({ line, close }: { line: Line; close: () => void }) {
  const { rec, stats } = line;
  const [d, setD] = useState({ name: rec.name, batch: rec.batch, stream: rec.stream });
  const [note, setNote] = useState('');
  const changed = d.name !== rec.name || d.batch !== rec.batch || d.stream !== rec.stream;
  const save = async () => {
    const name = d.name.trim().toUpperCase();
    if (!name) return setNote('Enter the name');
    try { await editStudent(rec.id, { ...d, name }); setD({ ...d, name }); setNote('Saved'); } catch { setNote('Not saved. No connection'); }
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${rec.name} with all progress?`)) return;
    try { await deleteStudent(rec.id); close(); } catch { setNote('Not deleted. No connection'); }
  };
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, []);
  const select = `${INPUT} !h-10 !px-2`;
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end animate-[ru-fade_.2s_ease-out] motion-reduce:animate-none" onClick={close}>
      <div role="dialog" aria-label={rec.name} className="bg-[#edf1f5] w-full max-w-2xl animate-[ru-next_.25s_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none h-full overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className={`bg-white border-b border-slate-200 p-4 flex items-center gap-4 sticky top-0 z-10`}>
          <Ring value={stats.percent} size={56} />
          <div className="min-w-0 flex-1"><h2 className="font-bold text-lg truncate">{rec.name}</h2><div className="text-sm text-slate-600">{number(rec.id)}{rec.batch}, {STREAM_NAME[rec.stream]}</div></div>
          <button type="button" onClick={close} className="w-10 h-10 grid place-items-center rounded-lg hover:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-3 sm:p-4 space-y-3">
          <section className={`${CARD} overflow-hidden`}>
            <table className="w-full text-sm tabular-nums">
              <thead className={THEAD}><tr className="h-10"><th className="text-left pl-4">Week</th><th>Chapters</th><th>Practice</th><th>Tries</th><th className="pr-4">Exam</th></tr></thead>
              <tbody className="divide-y divide-slate-100 text-center">{WEEKS.map((w) => { const c = weekDone(rec, w), p = rec.practice?.[`w${w}`], e = rec.exams?.[`w${w}`]; return <tr key={w}><td className="text-left pl-4 h-11 whitespace-nowrap"><span className="ru-fig inline-block w-5 text-lg font-bold">{w}</span><span className="text-slate-500">{showDate(sundayOf(w))}</span></td><td>{c.done}/{c.all}</td><td><Mark percent={p ? (p.got / p.total) * 100 : null} text={p ? `${p.got}/${p.total}` : '–'} /></td><td>{p ? `${p.tries || 1}${p.last ? ` (${p.last.got})` : ''}` : '–'}</td><td className="pr-4"><Mark percent={percentOf(e)} text={percentOf(e) === null ? '–' : `${e!.got}/${e!.total}`} /></td></tr>; })}</tbody>
            </table>
          </section>
          <section className={`${CARD} p-4 space-y-3`}>
            {subjectsOf(rec.stream).map((s) => (
              <div key={s} className="sm:flex sm:items-center sm:gap-3">
                <div className="sm:w-36 text-sm font-semibold mb-1 sm:mb-0">{SUBJECT[s].name}<span className="block text-xs font-normal text-slate-500">{showMinutes(minutesOf(rec, s))}</span></div>
                <div className="flex flex-wrap gap-1 flex-1">
                  {chaptersOf(s).map((ch, n) => { const id = `${s}_${n + 1}`, done = chapterDone(rec, id), r = Object.keys(rec.recalls?.[id] || {}).length; return <span key={id} title={ch.t} style={done ? { background: SUBJECT[s].hex, color: '#fff' } : { background: `${SUBJECT[s].hex}14`, color: SUBJECT[s].hex }} className={`w-9 h-10 rounded-lg grid place-items-center content-center text-sm font-bold tabular-nums leading-none ${rec.level?.[id] === 'H' ? 'ring-2 ring-red-500' : ''}`}>{n + 1}<span className="text-[9px] leading-none h-2 mt-0.5" aria-label={`${r} recalls`}>{'•'.repeat(r)}</span></span>; })}
                </div>
              </div>
            ))}
          </section>
          {Object.entries(rec.exams || {}).some(([k]) => k[0] === 'm') && <section className={`${CARD} p-4 text-sm`}><h3 className="font-bold mb-2">Model exam</h3>{Object.entries(rec.exams!).filter(([k]) => k[0] === 'm').sort().map(([k, e]) => <div key={k} className="flex gap-3 py-1"><span className="w-16 text-slate-500">{showDate(`2027-${k.slice(2, 4)}-${k.slice(4)}`)}</span><span className="flex-1 font-semibold">{e.sub || '–'}</span><span className="tabular-nums">{percentOf(e) === null ? '–' : `${e.got}/${e.total}`}</span></div>)}</section>}
          {(rec.place || rec.goal || rec.passion) && <section className={`${CARD} p-4 text-sm space-y-1`}>{([['Place', rec.place], ['Goal', rec.goal], ['Passion', rec.passion]] as const).map(([k, v]) => v && <div key={k}><span className="font-semibold">{k}: </span>{v}</div>)}</section>}
          <section className={`${CARD} p-4 grid grid-cols-2 gap-2`}>
            <input aria-label="Name" className={`${INPUT} !h-10 col-span-2`} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
            <select aria-label="Batch" className={select} value={d.batch} onChange={(e) => setD({ ...d, batch: e.target.value })}>{BATCHES.map((b) => <option key={b}>{b}</option>)}</select>
            <select aria-label="Subject" className={select} value={d.stream} onChange={(e) => setD({ ...d, stream: e.target.value as any })}>{STREAMS.map((s) => <option key={s} value={s}>{STREAM_NAME[s]}</option>)}</select>
            <div className="col-span-2 flex items-center gap-2"><button type="button" onClick={remove} className="h-10 px-3 rounded-xl text-red-700 font-semibold text-sm inline-flex items-center gap-1.5 hover:bg-red-50"><Trash2 className="w-4 h-4" />Delete</button><span role="status" className="text-sm font-semibold text-slate-600 ml-auto">{note}</span><button type="button" disabled={!changed} onClick={save} className={`h-10 px-5 rounded-xl ${NAVY} text-white font-semibold text-sm disabled:opacity-40`}>Save</button></div>
          </section>
        </div>
      </div>
    </div>
  );
}

const PICK = 'h-11 px-3 rounded-xl bg-white text-sm font-semibold shrink-0';
const GRID = 'md:grid md:grid-cols-[minmax(0,1fr)_112px_72px_52px_48px_204px_36px] md:gap-2.5 lg:grid-cols-[minmax(0,1fr)_150px_84px_84px_64px_264px_56px] lg:gap-3 md:items-center md:text-center';
const scoreOf = (rec: StudentRecord, w: number) => { const p = rec.practice?.[`w${w}`]; return p ? (p.got / p.total) * 100 : null; };
const practiceText = (rec: StudentRecord, w: number) => { const p = rec.practice?.[`w${w}`]; return p ? String(p.got) : '–'; };

export default function RiseUpAdmin({ onBack, onOctober }: { onBack: () => void; onOctober: () => void }) {
  const [tab, setTab] = useState<'students' | 'practice'>('students');
  const [students, setStudents] = useState<StudentRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [metas, setMetas] = useState<Metas>({});
  const [people, setPeople] = useState<Person[]>([]);
  const [batch, setBatch] = useState('');
  const [stream, setStream] = useState('');
  const [find, setFind] = useState('');
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>('late');
  const [away, setAway] = useState(false); // students who have not joined
  const [openId, setOpenId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    document.title = 'Plus One progress • AIMS PLUS';
    const a = watchStudents((all) => { setStudents(all); setFailed(false); }, () => setFailed(true)), b = watchMetas(setMetas);
    classList(BATCHES).then(setPeople).catch(() => {});
    return () => { a(); b(); };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => window.removeEventListener('beforeunload', stay);
  }, [dirty]);

  const lines = useMemo<Line[]>(() => (students || []).map((rec) => ({ rec, stats: statsOf(rec) })), [students]);
  const word = find.trim().toUpperCase();
  const hit = (p: { id: string; name: string; batch: string }) => (!batch || p.batch === batch) && (!word || p.name.includes(word) || p.id.includes(word));
  const shown = useMemo(() => lines.filter(({ rec }) => hit(rec) && (!stream || rec.stream === stream)).sort((a, b) => ({
    late: b.stats.late.length - a.stats.late.length, percent: b.stats.percent - a.stats.percent, name: 0, time: (b.rec.updatedAt || '').localeCompare(a.rec.updatedAt || ''),
  }[sort] || a.rec.name.localeCompare(b.rec.name))), [lines, batch, stream, word, sort]);
  const missing = useMemo(() => { const have = new Set((students || []).map((s) => s.id)); return people.filter((p) => !have.has(p.id) && hit(p)).sort((a, b) => a.batch.localeCompare(b.batch) || a.name.localeCompare(b.name)); }, [people, students, batch, word]);
  const opened = lines.find((l) => l.rec.id === openId);
  const mean = shown.length ? Math.round(shown.reduce((n, l) => n + l.stats.percent, 0) / shown.length) : 0;
  const active = shown.filter((l) => l.rec.active?.[today()]).length;
  const copy = async () => { try { await navigator.clipboard.writeText(`${window.location.origin}/form/progress/plusone`); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Link', `${window.location.origin}/form/progress/plusone`); } };
  const go = (t: typeof tab) => { if (!dirty || window.confirm('Leave without saving?')) { setDirty(false); setTab(t); } };
  const TOP = 'w-10 h-10 grid place-items-center rounded-lg text-slate-700 hover:bg-slate-100';
  const nextExam = publicExams('bio').find((e) => e.d >= today());

  return (
    <div className="ru min-h-screen bg-[#edf1f5] text-slate-900 pb-10">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-2 sm:px-4 h-14 flex items-center gap-1">
          <button type="button" onClick={() => { if (!dirty || window.confirm('Leave without saving?')) onBack(); }} className={TOP} aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-lg font-bold text-[#0b4a72] mr-2 hidden sm:block">Rise Up</h1>
          {(['students', 'practice'] as const).map((t) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)} className={`h-14 px-3 text-sm font-semibold border-b-[3px] ${tab === t ? 'border-[#8cc63f] text-[#0b4a72]' : 'border-transparent text-slate-600'}`}>{t === 'students' ? 'Students' : 'Practice'}</button>)}
          <div className="ml-auto flex">
            <button type="button" onClick={copy} className={TOP} aria-label="Copy the link for students" title="Copy the link for students">{copied ? <Check className="w-5 h-5 text-[#5a9216]" /> : <Link2 className="w-5 h-5" />}</button>
            <button type="button" onClick={() => exportExcel(shown)} disabled={!shown.length} className={`${TOP} disabled:opacity-40`} aria-label="Excel file" title="Excel file"><Download className="w-5 h-5" /></button>
            <button type="button" onClick={() => { if (!dirty || window.confirm('Leave without saving?')) onOctober(); }} className={TOP} aria-label="October 2026" title="October 2026"><History className="w-5 h-5" /></button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-3 sm:p-4">
        {tab === 'practice' && <RiseUpEditor metas={metas} students={students || []} onDirty={setDirty} />}
        {tab === 'students' && <>
          <dl className={`${NAVY} text-white rounded-[20px] mb-3 px-4 py-3.5 sm:px-6 sm:py-4 grid grid-cols-[repeat(4,auto)] justify-between sm:grid-cols-4`}>
            {([[String(shown.length), 'Students'], [`${mean}%`, 'Mean'], [String(active), 'Today'], nextExam ? [showDate(nextExam.d), nextExam.t!] : ['–', 'Exam']] as [string, string][]).map(([v, k]) => <div key={k} className="flex flex-col-reverse"><dt className="text-[12.5px] sm:text-sm text-white/80">{k}</dt><dd className="ru-fig text-[22px] sm:text-3xl leading-tight font-bold">{v}</dd></div>)}
          </dl>
          <div className="md:flex md:gap-2 mb-3 space-y-2 md:space-y-0">
            <label className="relative block md:flex-1"><Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-500" /><input aria-label="Search" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} className={`${INPUT} !h-11 !pl-10 !border-transparent`} /></label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 md:mx-0 md:px-0">
            <select aria-label="Batch" value={batch} onChange={(e) => setBatch(e.target.value)} className={PICK}><option value="">All batches</option>{BATCHES.map((b) => <option key={b}>{b}</option>)}</select>
            {!away && <select aria-label="Subject" value={stream} onChange={(e) => setStream(e.target.value)} className={PICK}><option value="">All subjects</option>{STREAMS.map((s) => <option key={s} value={s}>{STREAM_NAME[s]}</option>)}</select>}
            {!away && <select aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as any)} className={`${PICK} md:hidden`}>{SORTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>}
            <button type="button" aria-pressed={away} onClick={() => setAway(!away)} className={`${PICK} ${away ? '!bg-[#0b4a72] text-white' : ''}`}>Not joined <span className="tabular-nums opacity-75">{missing.length}</span></button>
            </div>
          </div>

          {!students && <div className="grid place-items-center py-24 text-slate-500 font-semibold">{failed ? 'No connection' : <Loader2 className="w-7 h-7 animate-spin" />}</div>}
          {students && away && <div className={`${CARD} p-2 sm:columns-2 lg:columns-3`}>{missing.map((p) => <div key={p.id} className="break-inside-avoid px-2 py-1.5 flex gap-3 text-sm"><span className="w-10 text-slate-500 tabular-nums">{p.id}</span><span className="flex-1 font-semibold truncate">{p.name}</span><span className="text-slate-500">{p.batch}</span></div>)}</div>}
          {students && !away && (shown.length ? (
            <div className={`${CARD} overflow-hidden`}>
              <div className={`hidden ${GRID} ${THEAD} h-11 px-4`}>
                {([['name', 'Name'], ['percent', 'Chapters'], ['late', 'Pending'], ['', 'Recalls'], ['', 'Streak'], ['', 'Practice'], ['time', 'Last']] as const).map(([by, name], n) => by
                  ? <button key={name} type="button" aria-pressed={sort === by} onClick={() => setSort(by)} className={`h-11 inline-flex items-center gap-1 hover:text-white ${n ? 'justify-center' : ''} ${sort === by ? '' : 'text-white/80'}`}>{name}{sort === by && <ArrowDown className={`w-3.5 h-3.5 ${by === 'name' ? 'rotate-180' : ''}`} />}</button>
                  : name === 'Practice' ? <span key={name} className="grid grid-cols-6 gap-1 text-white/80">{WEEKS.map((w) => <span key={w}>W{w}</span>)}</span> : <span key={name} className="text-white/80">{name}</span>)}
              </div>
              <div className="divide-y divide-slate-100">
                {shown.map(({ rec, stats }) => (
                  <button key={rec.id} type="button" onClick={() => setOpenId(rec.id)} className={`w-full text-left px-3 md:px-4 py-2.5 md:py-2 hover:bg-[#f3f7fa] text-sm tabular-nums ${GRID}`}>
                    <span className="hidden md:block text-left min-w-0"><span className="block font-semibold text-[15px] leading-snug truncate">{rec.name}</span><span className="block text-xs text-slate-500">{number(rec.id)}{rec.batch}, {rec.stream === 'cs' ? 'CS' : 'Bio'}</span></span>
                    <span className="hidden md:flex items-center gap-2"><span className="h-2 flex-1 rounded-full bg-slate-200 overflow-hidden"><span className="block h-full bg-[#5a9216] rounded-full" style={{ width: `${stats.percent}%` }} /></span><span className="w-11 text-right font-semibold">{stats.done}/{stats.chapters}</span></span>
                    <span className="hidden md:block"><span className={`inline-grid place-items-center h-7 min-w-9 px-2 rounded-lg font-bold ${stats.late.length ? 'bg-red-100 text-red-800' : 'text-slate-400'}`}>{stats.late.length}</span></span>
                    <span className="hidden md:block">{stats.recalls}/{stats.recallsDue}</span>
                    <span className="hidden md:inline-flex items-center justify-center gap-1 font-semibold"><Flame className={`w-4 h-4 ${stats.streak ? 'text-orange-600 fill-orange-500' : 'text-slate-300'}`} />{stats.streak}</span>
                    <span className="hidden md:grid grid-cols-6 gap-1">{WEEKS.map((w) => <span key={w}><Mark percent={scoreOf(rec, w)} text={practiceText(rec, w)} className="w-full h-8" /></span>)}</span>
                    <span className="hidden md:block text-xs text-slate-500">{ago(rec.updatedAt)}</span>
                    <span className="md:hidden flex items-center gap-3">
                      <Ring value={stats.percent} size={46} color="#5a9216" />
                      <span className="min-w-0 flex-1"><span className="block font-semibold text-[15px] leading-snug truncate">{rec.name}</span><span className="block text-[12.5px] text-slate-500">{number(rec.id)}{rec.batch}, {rec.stream === 'cs' ? 'CS' : 'Bio'}</span>
                        <span className="mt-1 flex items-center gap-2.5 text-[12.5px] text-slate-600"><span>{stats.recalls}/{stats.recallsDue} recalls</span><span className="inline-flex items-center gap-0.5"><Flame className={`w-3.5 h-3.5 ${stats.streak ? 'text-orange-600 fill-orange-500' : 'text-slate-400'}`} />{stats.streak}</span><span className="text-slate-500">{ago(rec.updatedAt)}</span></span></span>
                      <span className="shrink-0 flex flex-col items-end gap-1.5">{stats.late.length > 0 && <span className="h-6 px-2 rounded-lg bg-red-100 text-red-800 text-xs font-bold grid place-items-center">{stats.late.length} pending</span>}<span className="flex gap-1">{WEEKS.filter((w) => scoreOf(rec, w) !== null).slice(-3).map((w) => <span key={w}><Mark percent={scoreOf(rec, w)} text={`W${w} ${practiceText(rec, w)}`} className="h-6 px-1.5 text-xs" /></span>)}</span></span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : <div className={`${CARD} py-16 text-center font-semibold text-slate-500`}>No students</div>)}
        </>}
      </main>
      {opened && <Student key={opened.rec.id} line={opened} close={() => setOpenId(null)} />}
    </div>
  );
}
