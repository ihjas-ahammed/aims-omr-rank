// Rise Up, the student's side: the booklet "Final Touch Up" (4 January to 30 March 2027) as a page.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, BarChart3, BookOpen, CalendarDays, ChevronRight, Flame, ListChecks, Loader2, LogOut, Pencil, Sun, UserPlus, X } from 'lucide-react';
import {
  asStream, BATCHES, chapterDone, chaptersOf, Day, dayDone, daysBetween, daysOfWeek, minutesOf, modelKey, partsOf, percentOf, planOf, publicExams, rowOfDay, Score,
  showDate, showMinutes, START, Stats, statsOf, Stream, STREAM_NAME, STREAMS, StudentRecord, SUBJECT, subjectsOf, sundayOf, titleOf, today, weakFirst, weekAround, weekDone, weekOf, WEEKS,
} from '../../../../data/riseUp';
import {
  accounts, activeId, change, classList, findNames, localRecord, Metas, openDay, Person, removeAccount, setKey, signIn, switchAccount, unlisted, watchMetas, watchRecord,
} from '../../../../services/riseUpService';
import { Box, CARD, Code, INPUT, ItemRow, NAVY, PRIMARY, Recall, Ring, Save, Sheet, Task, useBack } from './parts';
import RiseUpPractice, { PracticeList } from './RiseUpPractice';

const TABS = [
  { id: 'today', name: 'Today', icon: Sun },
  { id: 'plan', name: 'Plan', icon: CalendarDays },
  { id: 'chapters', name: 'Chapters', icon: BookOpen },
  { id: 'practice', name: 'Practice', icon: ListChecks },
  { id: 'progress', name: 'Progress', icon: BarChart3 },
] as const;
type Tab = (typeof TABS)[number]['id'];
const STREAM_ICON: Record<Stream, string> = { bio: 'BIO', cs: 'CS' };

/** Name and batch that the October plan saved on this phone. */
function octoberProfile() {
  try {
    const p = JSON.parse(localStorage.getItem('plusone_study_progress_active_profile') || '{}');
    return { name: String(p.name || '').toUpperCase(), batch: BATCHES.includes(p.batch) ? String(p.batch) : '' };
  } catch { return { name: '', batch: '' }; }
}

// ---------------------------------------------------------------- sign in: batch and name, nothing to fill in or save
function SignIn({ done, cancel }: { done: (rec: StudentRecord) => void; cancel?: () => void }) {
  const [before] = useState(octoberProfile);
  const [batch, setBatch] = useState(() => localStorage.getItem('riseup_batch') || before.batch);
  const [name, setName] = useState(cancel ? '' : before.name);
  const [list, setList] = useState<Person[] | null>(null);
  const [fresh, setFresh] = useState<Person | null>(null); // first time: only the subject is missing
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const load = () => { setError(''); classList(BATCHES).then(setList).catch(() => setError('No connection')); };
  useEffect(load, []);
  useBack(!!fresh, () => setFresh(null));

  const mine = useMemo(() => (list || []).filter((p) => p.batch === batch), [list, batch]);
  const { found, exact } = useMemo(() => findNames(mine, name), [mine, name]);
  const typed = name.replace(/[^a-z]/gi, '').length;
  const enter = async (person: Person, stream?: Stream) => {
    setBusy(stream || person.id); setError('');
    try {
      const rec = await signIn(person, stream);
      if (rec) done(rec); else setFresh(person);
    } catch { setError('No connection'); } finally { setBusy(''); }
  };
  const pickBatch = (b: string) => { setBatch(b); try { localStorage.setItem('riseup_batch', b); } catch { /* not kept */ } field.current?.focus(); };
  const row = 'w-full min-h-[52px] px-3.5 flex items-center gap-3 text-left font-semibold text-[15px] active:bg-slate-100';

  return (
    <div className="min-h-dvh bg-white text-slate-900 md:bg-slate-100 md:grid md:place-items-center">
      <div className="w-full max-w-md mx-auto px-4 pt-4 pb-6 md:bg-white md:rounded-3xl md:p-6">
        <div className="flex items-center gap-3 mb-5">
          <img src="/aims_plus_logo.png" alt="AIMS PLUS" className="h-8 w-auto" />
          <h1 className="text-lg font-bold text-[#0b4a72]">Rise Up</h1>
          {cancel && <button type="button" onClick={cancel} className="ml-auto w-11 h-11 grid place-items-center rounded-full active:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>}
        </div>
        {!fresh ? <>
          <div role="group" aria-label="Batch" className="grid grid-cols-3 p-1 rounded-xl bg-slate-100 mb-3">
            {BATCHES.map((b) => <button key={b} type="button" aria-pressed={batch === b} onClick={() => pickBatch(b)} className={`h-11 rounded-lg font-bold ${batch === b ? `${NAVY} text-white` : 'text-slate-700'}`}>{b}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (found.length === 1 && exact) enter(found[0]); }}>
            <input ref={field} aria-label="Name" placeholder="Name" autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" value={name} disabled={!batch} onChange={(e) => setName(e.target.value)} className={`${INPUT} uppercase placeholder:normal-case disabled:bg-slate-50`} />
          </form>
          {batch && typed >= 2 && (
            <div className="mt-2 rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {!list && !error && <div className="h-[52px] grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-slate-500" aria-label="Loading" /></div>}
              {found.slice(0, 6).map((p) => <button key={p.id} type="button" disabled={!!busy} onClick={() => enter(p)} className={row}><span className="flex-1 min-w-0 truncate">{p.name}</span>{busy === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}</button>)}
              {list && !exact && typed >= 4 && <button type="button" disabled={!!busy} onClick={() => enter(unlisted(name, batch))} className={`${row} text-[#0b4a72]`}><UserPlus className="w-4 h-4" /><span className="flex-1 min-w-0 truncate">New: {unlisted(name, batch).name}</span></button>}
              {list && !exact && !found.length && typed < 4 && <div className={`${row} text-slate-500`}>Not found</div>}
            </div>
          )}
        </> : <>
          <div className="flex items-baseline gap-2 mb-3"><span className="font-bold truncate">{fresh.name}</span><span className="text-slate-500 text-sm">{fresh.batch}</span><button type="button" onClick={() => setFresh(null)} className="ml-auto h-11 px-2 -my-3 text-sm font-semibold text-[#0b4a72]">Change</button></div>
          <div className="grid grid-cols-2 gap-3">
            {STREAMS.map((s) => <button key={s} type="button" disabled={!!busy} onClick={() => enter(fresh, s)} className="h-24 rounded-2xl border-2 border-slate-200 active:border-[#0b4a72] active:bg-[#e6eff4] hover:border-[#0b4a72] flex flex-col items-center justify-center gap-1.5 font-bold text-[15px]">{busy === s ? <Loader2 className="w-6 h-6 animate-spin" /> : <span className="text-xl text-[#0b4a72] leading-none">{STREAM_ICON[s]}</span>}{STREAM_NAME[s]}</button>)}
          </div>
        </>}
        {error && <div role="alert" className="mt-3 flex items-center gap-3 text-sm font-semibold text-red-700">{error}<button type="button" onClick={load} className="h-11 px-3 text-[#0b4a72]">Try again</button></div>}
      </div>
    </div>
  );
}

function Profile({ rec, save, close }: { rec: StudentRecord; save: Save; close: () => void }) {
  const [d, setD] = useState({ stream: rec.stream, place: rec.place || '', goal: rec.goal || '', passion: rec.passion || '' });
  const finish = (e: React.FormEvent) => { e.preventDefault(); save({ stream: d.stream, place: d.place.trim() || null, goal: d.goal.trim() || null, passion: d.passion.trim() || null }); close(); };
  return (
    <Sheet title={rec.name} close={close}>
      <form onSubmit={finish} className="space-y-3">
        <div role="group" aria-label="Subject" className="grid grid-cols-2 p-1 rounded-xl bg-slate-100">{STREAMS.map((s) => <button key={s} type="button" aria-pressed={d.stream === s} onClick={() => setD({ ...d, stream: s })} className={`h-11 rounded-lg text-sm font-semibold ${d.stream === s ? `${NAVY} text-white` : 'text-slate-700'}`}>{STREAM_NAME[s]}</button>)}</div>
        {(['place', 'goal', 'passion'] as const).map((k) => <label key={k} className="block"><span className="block text-sm font-semibold text-slate-600 mb-1 capitalize">{k}</span><input className={INPUT} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>)}
        <button type="submit" className={`${PRIMARY} w-full`}>Save</button>
      </form>
    </Sheet>
  );
}

// ---------------------------------------------------------------- one day of the plan
/** A text that is saved when the field is left or after a pause. */
function Note({ value, save, label, rows = 2 }: { value: string; save: (v: string) => void; label: string; rows?: number }) {
  const [text, setText] = useState(value);
  const mine = useRef(value);
  useEffect(() => { if (value !== mine.current) { mine.current = value; setText(value); } }, [value]);
  const keep = (v: string) => { if (v !== mine.current) { mine.current = v; save(v); } };
  useEffect(() => { const t = setTimeout(() => keep(text), 1200); return () => clearTimeout(t); }, [text]);
  return <textarea rows={rows} placeholder={label} aria-label={label} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => keep(text)} className="block w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base leading-relaxed placeholder:text-slate-500 focus:outline-none focus:border-[#0b4a72]" />;
}

function ScoreInput({ id, score, save, name }: { id: string; score?: Score; save: Save; name: string }) {
  const field = (key: 'got' | 'total', label: string) => (
    <input
      key={`${key}${score?.[key] ?? ''}`} defaultValue={score?.[key] ?? ''} inputMode="decimal" placeholder="–" aria-label={`${name}: ${label}`}
      onBlur={(e) => { const v = parseFloat(e.target.value); const next = Number.isFinite(v) && v >= 0 ? v : null; if (next !== (score?.[key] ?? null)) save({ [`exams/${id}/${key}`]: next }); }}
      className="w-[52px] h-11 text-center text-base rounded-lg border border-slate-300 bg-white font-semibold tabular-nums text-slate-900 focus:outline-none focus:border-[#0b4a72]"
    />
  );
  return <span className="inline-flex items-center gap-1">{field('got', 'obtained')}<span>/</span>{field('total', 'total')}</span>;
}

function DayCard({ day, rec, save, metas, practice, head = true }: { day: Day; rec: StudentRecord; save: Save; metas: Metas; practice: (week: number) => void; head?: boolean }) {
  const now = today();
  const rowId = rowOfDay(day);
  const week = weekOf(day.d);
  const weak = day.k === 'full' ? weakFirst(day, rec) : [];
  const isToday = day.d === now;
  const open = openDay(metas, setKey(rec.stream, week)) <= now;
  const result = rec.practice?.[`w${week}`];
  const { done, all } = dayDone(rec, day);
  const title = { mixed: 'Mixed practice', model: 'Model exam', final: 'Final recall', full: `Full revision: ${day.t}`, study: '', exam: '', public: '' }[day.k];
  return (
    <section className={`${CARD} overflow-hidden ${head && isToday ? 'ring-2 ring-[#0b4a72]' : ''}`}>
      {head && (
        <h3 className="px-4 pt-3 flex items-baseline gap-2">
          <span className="font-bold text-[#0b4a72]">{showDate(day.d)}</span>
          <span className="text-sm text-slate-500">{showDate(day.d, { weekday: 'long' })}</span>
          {all > 0 && <span className={`ml-auto text-xs font-semibold tabular-nums ${done === all ? 'text-[#3c650c]' : 'text-slate-500'}`}>{done}/{all}</span>}
        </h3>
      )}
      {day.k === 'public' && <div className={`m-3 rounded-xl ${NAVY} text-white px-4 py-3`}><div className="font-bold text-lg">{day.t}</div><div className="text-sm text-white/85">{day.h}</div></div>}
      {day.k === 'exam' && <div className={`m-3 mb-1 rounded-xl ${NAVY} text-white pl-4 pr-2 h-14 flex items-center justify-between gap-3`}><span className="font-bold">Weekly exam</span><ScoreInput id={`w${week}`} score={rec.exams?.[`w${week}`]} save={save} name={`Weekly exam ${week}`} /></div>}
      <div className="divide-y divide-slate-100">{(day.i || []).map((item) => <ItemRow key={item.id} item={item} rec={rec} save={save} />)}</div>
      {title && (
        <Task
          id={rowId} title={title} rec={rec} save={save}
          extra={day.k !== 'mixed' ? undefined : result
            ? <button type="button" onClick={() => practice(week)} className="h-11 px-4 rounded-full bg-slate-100 text-sm font-bold tabular-nums">{result.got} / {result.total}</button>
            : <button type="button" disabled={!open} onClick={() => practice(week)} className={`h-11 px-5 rounded-full ${NAVY} text-white text-sm font-semibold disabled:opacity-40`}>Start</button>}
        >
          {day.k === 'model' && (
            <div className="flex items-center gap-2 pl-[52px] pr-2 pb-3">
              <select aria-label="Subject of the model exam" value={rec.exams?.[modelKey(day)]?.sub || ''} onChange={(e) => save({ [`exams/${modelKey(day)}/sub`]: e.target.value || null })} className="h-11 min-w-0 flex-1 px-2 rounded-lg border border-slate-300 bg-white text-base">
                <option value="">Subject</option>
                {publicExams(rec.stream).map((e) => <option key={e.t}>{e.t}</option>)}
              </select>
              <ScoreInput id={modelKey(day)} score={rec.exams?.[modelKey(day)]} save={save} name={`Model exam ${showDate(day.d)}`} />
            </div>
          )}
          {weak.length > 0 && <div className="flex flex-wrap gap-1.5 pl-[52px] pb-3">{weak.map((c) => <Code key={c} chapter={c} className={rec.level?.[c] === 'H' ? 'ring-1 ring-red-500' : ''} />)}</div>}
          {(day.k === 'model' || day.k === 'final') && <div className="pl-[52px] pr-2 pb-3"><Note label="My plan" rows={1} value={rec.own?.[rowId] || ''} save={(v) => save({ [`own/${rowId}`]: v.trim() || null })} /></div>}
        </Task>
      )}
      {!!day.r?.length && <div className="px-4 pt-2 pb-4"><div className="text-xs font-semibold text-slate-500 mb-2">Recall</div><div className="flex flex-wrap gap-2">{day.r.map((c) => <Recall key={c} day={day} chapter={c} rec={rec} save={save} />)}</div></div>}
    </section>
  );
}

const More = ({ all, shown, open }: { all: number; shown: number; open: () => void }) =>
  all > shown ? <button type="button" onClick={open} className="w-full h-12 text-sm font-semibold text-[#0b4a72] active:bg-slate-50">Show all {all}</button> : null;
const Heading = ({ children, n }: { children: React.ReactNode; n?: number }) => <h2 className="mb-2 px-1 text-[17px] font-bold">{children}{n !== undefined && <span className="ml-2 text-red-700 tabular-nums">{n}</span>}</h2>;

// ---------------------------------------------------------------- tabs
function WeekStrip({ days, rec, picked, pick }: { days: Day[]; rec: StudentRecord; picked: string; pick: (d: string) => void }) {
  const now = today();
  return (
    <div className="grid grid-cols-7">
      {days.map((day) => {
        const { done, all } = dayDone(rec, day);
        const on = day.d === picked, full = all > 0 && done === all, late = day.d < now && done < all;
        return (
          <button key={day.d} type="button" aria-pressed={on} aria-label={`${showDate(day.d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${done} of ${all} done`} onClick={() => pick(day.d)} className="h-[68px] flex flex-col items-center justify-center gap-1">
            <span className="text-[11px] font-semibold text-slate-500">{showDate(day.d, { weekday: 'short' })}</span>
            <span className={`w-9 h-9 rounded-full grid place-items-center text-[15px] font-bold tabular-nums ${on ? `${NAVY} text-white` : day.d === now ? 'text-[#0b4a72] ring-2 ring-[#0b4a72]' : full ? 'bg-[#e3f0d3] text-[#3c650c]' : 'text-slate-800'}`}>{Number(day.d.slice(8))}</span>
            <span className={`w-1.5 h-1.5 rounded-full ${full ? 'bg-[#5a9216]' : late ? 'bg-red-600' : done ? 'bg-amber-500' : 'bg-transparent'}`} />
          </button>
        );
      })}
    </div>
  );
}

function Today({ rec, save, stats, metas, practice }: { rec: StudentRecord; save: Save; stats: Stats; metas: Metas; practice: (week: number) => void }) {
  const now = today();
  const days = weekAround(rec.stream, now);
  const [picked, setPicked] = useState(() => days.find((d) => d.d >= now)?.d || days[days.length - 1].d);
  const [allLate, setAllLate] = useState(false);
  const [allRecalls, setAllRecalls] = useState(false);
  const day = days.find((d) => d.d === picked) || days[0];
  const exam = publicExams(rec.stream).find((d) => d.d >= now);
  const ready = WEEKS.find((w) => openDay(metas, setKey(rec.stream, w)) <= now && !rec.practice?.[`w${w}`]);
  const late = allLate ? stats.late : stats.late.slice(0, 4);
  const lateRecalls = allRecalls ? stats.lateRecalls : stats.lateRecalls.slice(0, 8);
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5 lg:items-start space-y-5 lg:space-y-0">
      <div className="space-y-5 min-w-0">
        <div>
          <h1 className="px-1 text-[22px] leading-tight font-bold">{day.d === now ? 'Today' : now < START && day.d === START ? 'Starts on Monday' : showDate(day.d, { weekday: 'long' })}<span className="ml-2 text-[15px] font-semibold text-slate-500">{showDate(day.d, { day: 'numeric', month: 'long' })}</span></h1>
          <div className={`${CARD} mt-2 mb-3 px-1`}><WeekStrip days={days} rec={rec} picked={day.d} pick={setPicked} /></div>
          <DayCard key={day.d} day={day} rec={rec} save={save} metas={metas} practice={practice} head={false} />
        </div>
      </div>
      <aside className="space-y-5">
        <div className={`${CARD} p-3 flex items-center gap-3`}>
          <Ring value={stats.percent} size={56} />
          <div className="flex-1 min-w-0"><div className="font-bold tabular-nums">{stats.done} of {stats.chapters} chapters</div><div className="text-sm text-slate-500 tabular-nums">{stats.recalls} of {stats.recallsDue} recalls</div></div>
          {exam && <div className="text-right pr-1"><div className="text-xl font-bold text-[#0b4a72] tabular-nums leading-tight">{daysBetween(now, exam.d)}<span className="text-xs font-semibold"> {daysBetween(now, exam.d) === 1 ? 'day' : 'days'}</span></div><div className="text-xs text-slate-500">{exam.t}</div></div>}
        </div>
        {ready && (
          <button type="button" onClick={() => practice(ready)} className="w-full h-16 rounded-2xl bg-[#e3f0d3] text-[#2f5107] px-4 flex items-center gap-3 text-left active:brightness-95">
            <ListChecks className="w-6 h-6" /><span className="flex-1 font-bold">Week {ready} practice</span><span className="text-sm">{metas[setKey(rec.stream, ready)]?.n ?? 30} questions</span><ArrowRight className="w-5 h-5" />
          </button>
        )}
        {stats.late.length > 0 && <div><Heading n={stats.late.length}>Pending</Heading><div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>{late.map(({ day: d, item }) => <ItemRow key={item.id} item={item} rec={rec} save={save} when={showDate(d.d)} />)}<More all={stats.late.length} shown={late.length} open={() => setAllLate(true)} /></div></div>}
        {stats.lateRecalls.length > 0 && <div><Heading n={stats.lateRecalls.length}>Recalls left</Heading><div className={`${CARD} overflow-hidden`}><div className="p-3 flex flex-wrap gap-2">{lateRecalls.map(({ day: d, chapter }) => <Recall key={d.d + chapter} day={d} chapter={chapter} rec={rec} save={save} />)}</div><More all={stats.lateRecalls.length} shown={lateRecalls.length} open={() => setAllRecalls(true)} /></div></div>}
      </aside>
    </div>
  );
}

const Chip = ({ on, full, pick, children }: { on: boolean; full?: boolean; pick: () => void; children: React.ReactNode; key?: React.Key }) => (
  <button type="button" aria-pressed={on} onClick={(e) => { pick(); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }} className={`h-10 px-4 rounded-full text-sm font-semibold whitespace-nowrap ${on ? `${NAVY} text-white` : full ? 'bg-[#e3f0d3] text-[#3c650c]' : 'bg-white text-slate-700 active:bg-slate-200'}`}>{children}</button>
);
const Chips = ({ children }: { children: React.ReactNode }) => <div className="sticky top-14 z-20 bg-slate-100 flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:-mx-4 sm:px-4 py-2 -mt-3 mb-2">{children}</div>;

function Plan({ rec, save, metas, practice }: { rec: StudentRecord; save: Save; metas: Metas; practice: (week: number) => void }) {
  const plan = planOf(rec.stream);
  const now = today();
  const [part, setPart] = useState<string>(() => (now > sundayOf(6) ? (now >= '2027-03-01' ? 'march' : 'self') : `w${weekOf(now)}`));
  const days = part === 'self' ? plan.filter((d) => d.d > sundayOf(6) && d.d < '2027-03-01') : part === 'march' ? plan.filter((d) => d.d >= '2027-03-01') : daysOfWeek(rec.stream, Number(part[1]));
  return (
    <div>
      <Chips>
        {WEEKS.map((w) => { const c = weekDone(rec, w), full = c.done === c.all; return <Chip key={w} on={part === `w${w}`} full={full} pick={() => setPart(`w${w}`)}>Week {w}{c.done > 0 && !full && <span className="ml-1.5 opacity-75 tabular-nums">{c.done}/{c.all}</span>}</Chip>; })}
        <Chip on={part === 'self'} pick={() => setPart('self')}>February</Chip><Chip on={part === 'march'} pick={() => setPart('march')}>March</Chip>
      </Chips>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 items-start">{days.map((day) => <DayCard key={day.d} day={day} rec={rec} save={save} metas={metas} practice={practice} />)}</div>
    </div>
  );
}

const LEVELS = [['E', 'Easy', 'bg-[#4d7f10]'], ['M', 'Medium', 'bg-amber-600'], ['H', 'Hard', 'bg-red-700']] as const;
function Levels({ id, rec, save, tall }: { id: string; rec: StudentRecord; save: Save; tall?: boolean }) {
  return (
    <div role="group" aria-label="Level" className="flex rounded-xl bg-slate-100 p-1">
      {LEVELS.map(([v, name, color]) => <button key={v} type="button" aria-pressed={rec.level?.[id] === v} onClick={() => save({ [`level/${id}`]: rec.level?.[id] === v ? null : v })} className={`${tall ? 'h-11 flex-1 text-sm' : 'h-8 px-2.5 text-xs'} rounded-lg font-semibold ${rec.level?.[id] === v ? `${color} text-white` : 'text-slate-600'}`}>{name}</button>)}
    </div>
  );
}
function ChapterSheet({ id, rec, save, close }: { id: string; rec: StudentRecord; save: Save; close: () => void }) {
  return (
    <Sheet title={titleOf(id)} close={close}>
      <div className="space-y-4">
        <div className="-mx-3 divide-y divide-slate-100">{partsOf(rec.stream, id).map((item) => <Task key={item.id} id={item.id} title={item.p ? `Part ${item.p}` : 'Completed'} small={item.n} rec={rec} save={save} />)}</div>
        <Levels id={id} rec={rec} save={save} tall />
        <div role="group" aria-label="Recalls" className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((r) => { const on = !!rec.recalls?.[id]?.[`r${r}`]; return <button key={r} type="button" aria-pressed={on} onClick={() => save({ [`recalls/${id}/r${r}`]: on ? null : new Date().toISOString() })} className={`h-12 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold ${on ? 'bg-[#e3f0d3] text-[#3c650c]' : 'bg-slate-100 text-slate-700'}`}><Box on={on} />Recall {r}</button>; })}
        </div>
      </div>
    </Sheet>
  );
}
function Chapters({ rec, save }: { rec: StudentRecord; save: Save }) {
  const subjects = subjectsOf(rec.stream);
  const [subject, setSubject] = useState(subjects[0]);
  const [openId, setOpenId] = useState('');
  return (
    <div>
      <Chips>{subjects.map((s) => { const done = chaptersOf(s).filter((_, n) => chapterDone(rec, `${s}_${n + 1}`)).length; return <Chip key={s} on={subject === s} pick={() => setSubject(s)}>{SUBJECT[s].name}<span className="ml-1.5 opacity-75 tabular-nums">{done}/{chaptersOf(s).length}</span></Chip>; })}</Chips>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-5 lg:items-start space-y-5 lg:space-y-0">
        <div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>
          {chaptersOf(subject).map((c, n) => {
            const id = `${subject}_${n + 1}`, done = chapterDone(rec, id), level = LEVELS.find(([v]) => v === rec.level?.[id]);
            return (
              <div key={id} className="flex items-center sm:pr-4">
                <button type="button" onClick={() => setOpenId(id)} className="flex-1 min-w-0 min-h-14 px-3 py-2 flex items-center gap-3 text-left active:bg-slate-50">
                  <span className={`w-8 h-8 rounded-full grid place-items-center text-sm font-bold tabular-nums shrink-0 ${done ? 'bg-[#5a9216] text-white' : 'bg-slate-100 text-slate-700'}`}>{n + 1}</span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold text-[15px] leading-snug">{c.t}</span>{c.u && <span className="block text-xs text-slate-500">{c.u}</span>}
                    <span className="sm:hidden mt-1 flex items-center gap-1.5">{level && <span className={`px-2 rounded-full text-[11px] leading-[18px] font-semibold text-white ${level[2]}`}>{level[1]}</span>}{[1, 2, 3].map((r) => <span key={r} className={`w-4 h-1.5 rounded-full ${rec.recalls?.[id]?.[`r${r}`] ? 'bg-[#5a9216]' : 'bg-slate-200'}`} />)}</span>
                  </span>
                  {c.s !== undefined && <span className="text-xs text-slate-500 tabular-nums">{c.s} marks</span>}
                  <ChevronRight className="w-4 h-4 text-slate-400 sm:hidden" />
                </button>
                <div className="hidden sm:flex items-center gap-2 shrink-0"><Levels id={id} rec={rec} save={save} />{[1, 2, 3].map((r) => { const on = !!rec.recalls?.[id]?.[`r${r}`]; return <button key={r} type="button" aria-pressed={on} aria-label={`Recall ${r} of ${c.t}`} onClick={() => save({ [`recalls/${id}/r${r}`]: on ? null : new Date().toISOString() })} className="w-7 h-10 grid place-items-center"><Box on={on} /></button>; })}</div>
              </div>
            );
          })}
        </div>
        <section><Heading>Important topics</Heading><Note key={subject} label={SUBJECT[subject].name} rows={6} value={rec.topics?.[subject] || ''} save={(v) => save({ [`topics/${subject}`]: v.trim() ? v : null })} /></section>
      </div>
      {openId && <ChapterSheet id={openId} rec={rec} save={save} close={() => setOpenId('')} />}
    </div>
  );
}

function Progress({ rec, save, stats }: { rec: StudentRecord; save: Save; stats: Stats }) {
  const now = today();
  const subjects = subjectsOf(rec.stream);
  const most = Math.max(1, ...subjects.map((s) => minutesOf(rec, s)));
  return (
    <div className="grid gap-4 lg:grid-cols-2 items-start">
      <section className={`${CARD} overflow-hidden`}>
        <h2 className="font-bold px-4 pt-4 pb-2">Weekly progress</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-xs text-[#0b4a72] border-b border-slate-200"><th className="pl-4 pr-2 py-2">Date</th><th className="px-2 text-center">Chapters</th><th className="px-2 text-center">Practice</th><th className="px-2 text-center">Exam</th><th className="pl-2 pr-4 text-right">%</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {WEEKS.map((w) => {
                const c = weekDone(rec, w), p = rec.practice?.[`w${w}`], pc = percentOf(rec.exams?.[`w${w}`]);
                return <tr key={w}><td className="pl-4 pr-2 py-2 font-semibold whitespace-nowrap">{showDate(sundayOf(w))}</td><td className="px-2 text-center">{c.done}/{c.all}</td><td className="px-2 text-center">{p ? `${p.got}/${p.total}` : '–'}</td><td className="px-1 py-1 text-center whitespace-nowrap"><ScoreInput id={`w${w}`} score={rec.exams?.[`w${w}`]} save={save} name={`Weekly exam ${w}`} /></td><td className="pl-2 pr-4 text-right font-bold">{pc === null ? '–' : pc}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="space-y-4">
        <section className={`${CARD} p-4`}>
          <div className="flex justify-between mb-3"><h2 className="font-bold">Study time</h2><span className="font-bold tabular-nums">{showMinutes(stats.minutes)}</span></div>
          <div className="space-y-2.5">
            {subjects.map((s) => { const m = minutesOf(rec, s); return <div key={s} className="grid grid-cols-[92px_1fr_72px] items-center gap-3 text-sm"><span className="font-medium truncate">{SUBJECT[s].name}</span><span className="h-2.5 rounded-full bg-slate-100 overflow-hidden"><span className={`block h-full rounded-full ${SUBJECT[s].bar}`} style={{ width: `${(m / most) * 100}%` }} /></span><span className="text-right tabular-nums text-slate-600">{showMinutes(m)}</span></div>; })}
          </div>
        </section>
        <section className={`${CARD} p-4`}>
          <h2 className="font-bold mb-1">Public exam</h2>
          <div className="divide-y divide-slate-100">
            {publicExams(rec.stream).map((e) => { const n = daysBetween(now, e.d); return <div key={e.d} className={`py-2 flex items-center gap-3 text-sm ${n < 0 ? 'text-slate-500' : ''}`}><span className="w-14 font-bold text-[#0b4a72]">{showDate(e.d)}</span><span className="flex-1 min-w-0"><span className="block font-semibold">{e.t}</span><span className="block text-xs text-slate-500">{e.h}</span></span>{n >= 0 && <span className="tabular-nums text-slate-600">{n ? `${n} days` : 'Today'}</span>}</div>; })}
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the page
export default function RiseUpForm() {
  const [rec, setRec] = useState<StudentRecord | null>(() => localRecord(activeId()));
  const [tab, setTab] = useState<Tab>('today');
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [metas, setMetas] = useState<Metas>({});
  const [week, setWeek] = useState<number | null>(null);
  const [now, setNow] = useState(today);
  useBack(tab !== 'today', () => setTab('today'));
  useBack(!!week, () => setWeek(null));
  useBack(adding, () => setAdding(false));
  const latest = useRef(rec);
  latest.current = rec;

  useEffect(() => { document.title = 'Rise Up • AIMS PLUS'; return watchMetas(setMetas); }, []);
  useEffect(() => { const t = setInterval(() => setNow(today()), 60000); return () => clearInterval(t); }, []);
  const id = rec?.id;
  useEffect(() => {
    if (!id) return;
    return watchRecord(id, (next) => {
      if (next) setRec({ ...next, stream: asStream(next.stream) });
      else { removeAccount(id); setRec(localRecord(activeId())); }
    });
  }, [id]);

  const stats = useMemo(() => (rec ? statsOf(rec, now) : null), [rec, now]);

  const save: Save = (patch) => {
    const old = latest.current;
    if (!old) return;
    const work = Object.entries(patch).some(([k, v]) => v && /^(rows|recalls|practice)\//.test(k));
    const next = change(old, work && !old.active?.[today()] ? { ...patch, [`active/${today()}`]: true } : patch);
    latest.current = next;
    setRec(next);
    const before = statsOf(old), after = statsOf(next);
    if (after.todayAll && after.todayDone === after.todayAll && before.todayDone < before.todayAll && !matchMedia('(prefers-reduced-motion: reduce)').matches) confetti({ particleCount: 70, spread: 70, origin: { y: 0.7 }, colors: ['#0b4a72', '#8cc63f', '#ffffff'] });
  };

  if (!rec || adding) return <SignIn done={(r) => { setRec({ ...r, stream: asStream(r.stream) }); setAdding(false); setTab('today'); window.scrollTo({ top: 0 }); }} cancel={adding ? () => setAdding(false) : undefined} />;
  if (week) return <RiseUpPractice key={`${rec.id}${week}`} rec={rec} week={week} metas={metas} save={save} close={() => setWeek(null)} />;

  const leave = () => { if (window.confirm(`Log out ${rec.name}?`)) { removeAccount(rec.id); setMenu(false); setRec(localRecord(activeId())); } };
  const practice = (w: number) => { setWeek(w); window.scrollTo({ top: 0 }); };
  const go = (t: Tab) => { setTab(t); window.scrollTo({ top: 0 }); };
  const s = stats!;
  const line = 'w-full h-[52px] px-1 flex items-center gap-3 text-left font-semibold active:bg-slate-50';

  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-10 touch-manipulation">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-3">
          <img src="/aims_plus_logo.png" alt="AIMS PLUS" className="h-7 w-auto shrink-0" />
          <nav className="hidden md:flex h-full ml-2">{TABS.map(({ id: t, name, icon: Icon }) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)} className={`h-full px-3 lg:px-4 inline-flex items-center gap-2 text-sm font-semibold border-b-[3px] ${tab === t ? 'border-[#8cc63f] text-[#0b4a72]' : 'border-transparent text-slate-600 hover:text-[#0b4a72]'}`}><Icon className="w-4 h-4" />{name}</button>)}</nav>
          <span className="ml-auto h-9 px-3 rounded-full bg-amber-50 text-amber-900 inline-flex items-center gap-1 font-bold tabular-nums" aria-label={`${s.streak} day streak`}><Flame className={`w-4 h-4 ${s.streak ? 'text-orange-600 fill-orange-500' : 'text-slate-400'}`} />{s.streak}</span>
          <button type="button" onClick={() => setMenu(true)} aria-label={`Account: ${rec.name}`} className="w-11 h-11 -mr-1 grid place-items-center rounded-full"><span className={`w-9 h-9 rounded-full ${NAVY} text-white grid place-items-center font-bold`}>{rec.name[0]}</span></button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4">
        {tab === 'today' && <Today key={`${rec.id}${now}${rec.stream}`} rec={rec} save={save} stats={s} metas={metas} practice={practice} />}
        {tab === 'plan' && <Plan rec={rec} save={save} metas={metas} practice={practice} />}
        {tab === 'chapters' && <Chapters key={rec.stream} rec={rec} save={save} />}
        {tab === 'practice' && <PracticeList rec={rec} metas={metas} open={practice} />}
        {tab === 'progress' && <Progress rec={rec} save={save} stats={s} />}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ id: t, name, icon: Icon }) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)} className={`h-[68px] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${tab === t ? 'text-[#0b4a72]' : 'text-slate-600'}`}><span className={`w-14 h-8 rounded-full grid place-items-center transition-colors ${tab === t ? 'bg-[#d8e6f0]' : ''}`}><Icon className="w-[22px] h-[22px]" strokeWidth={tab === t ? 2.5 : 2} /></span>{name}</button>)}
      </nav>

      {menu && (
        <Sheet title={rec.name} close={() => setMenu(false)}>
          <div className="text-sm text-slate-500 mb-2">{[rec.batch, STREAM_NAME[rec.stream], rec.goal].filter(Boolean).join(', ')}</div>
          <div className="divide-y divide-slate-100">
            {accounts().filter((a) => a.id !== rec.id).map((a) => <button key={a.id} type="button" onClick={() => { switchAccount(a.id); setRec(localRecord(a.id)); setMenu(false); }} className={line}><span className="w-8 h-8 rounded-full bg-slate-200 grid place-items-center text-sm font-bold">{a.name[0]}</span><span className="truncate flex-1">{a.name}</span><span className="text-sm text-slate-500">{a.batch}</span></button>)}
            <button type="button" onClick={() => { setMenu(false); setEdit(true); }} className={line}><Pencil className="w-5 h-5 mx-1.5" />Profile</button>
            <button type="button" onClick={() => { setMenu(false); setAdding(true); }} className={line}><UserPlus className="w-5 h-5 mx-1.5" />Add account</button>
            <button type="button" onClick={leave} className={`${line} text-red-700`}><LogOut className="w-5 h-5 mx-1.5" />Log out</button>
          </div>
        </Sheet>
      )}
      {edit && <Profile rec={rec} save={save} close={() => setEdit(false)} />}
    </div>
  );
}
