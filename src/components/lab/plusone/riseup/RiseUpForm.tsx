// Rise Up, the student's side: the booklet "Final Touch Up" (4 January to 30 March 2027) as a page.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { ArrowRight, BarChart3, BookOpen, CalendarDays, Check, ChevronRight, Flame, ListChecks, Loader2, LogOut, Pencil, Sun, UserPlus, X } from 'lucide-react';
import {
  asStream, BATCHES, chapterDone, chaptersOf, Day, dayDone, daysBetween, daysOfWeek, minutesOf, modelKey, partsOf, percentOf, planOf, publicExams, rowOfDay, Score,
  showDate, showMinutes, START, Stats, statsOf, Stream, STREAM_NAME, STREAMS, StudentRecord, SUBJECT, subjectsOf, sundayOf, titleOf, today, weakFirst, weekAround, weekDone, weekOf, WEEKS,
} from '../../../../data/riseUp';
import {
  accounts, activeId, change, classList, findNames, localRecord, Metas, openDay, Person, removeAccount, setKey, signIn, switchAccount, unlisted, watchMetas, watchRecord,
} from '../../../../services/riseUpService';
import { Box, CARD, Code, Grow, heat, INPUT, ItemRow, morph, NAVY, PRIMARY, Recall, Save, Sheet, Task, THEAD, useBack } from './parts';
import RiseUpPractice, { PracticeList } from './RiseUpPractice';

const TABS = [
  { id: 'today', name: 'Today', icon: Sun },
  { id: 'plan', name: 'Plan', icon: CalendarDays },
  { id: 'chapters', name: 'Chapters', icon: BookOpen },
  { id: 'practice', name: 'Practice', icon: ListChecks },
  { id: 'progress', name: 'Progress', icon: BarChart3 },
] as const;
type Tab = (typeof TABS)[number]['id'];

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
  const [typing, setTyping] = useState(false);
  const [ask, setAsk] = useState(0); // a new student needs a batch: the switch shakes
  const field = useRef<HTMLInputElement>(null);
  const load = () => { setError(''); classList(BATCHES).then(setList).catch(() => setError('No connection')); };
  useEffect(load, []);
  useBack(!!fresh, () => setFresh(null));

  const mine = useMemo(() => (list || []).filter((p) => !batch || p.batch === batch), [list, batch]);
  const { found, exact } = useMemo(() => findNames(mine, name), [mine, name]);
  const typed = name.replace(/[^a-z]/gi, '').length;
  const at = BATCHES.indexOf(batch);
  const enter = async (person: Person, stream?: Stream) => {
    setBusy(stream || person.id); setError('');
    try {
      const rec = await signIn(person, stream);
      morph(() => { if (rec) done(rec); else setFresh(person); setBusy(''); });
    } catch { setError('No connection'); setBusy(''); }
  };
  const pickBatch = (b: string) => { setBatch(b); setAsk(0); try { localStorage.setItem('riseup_batch', b); } catch { /* not kept */ } field.current?.focus(); };
  const row = 'w-full min-h-[52px] px-2 rounded-xl flex items-center gap-3 text-left font-semibold text-[15px] active:bg-slate-100 md:hover:bg-slate-50 animate-[ru-rise_.28s_cubic-bezier(.2,.8,.2,1)_backwards] motion-reduce:animate-none';
  const face = (id: string, label: React.ReactNode, me = busy === id) => (
    <span className="relative w-9 h-9 shrink-0" aria-hidden="true">
      <span style={me ? { viewTransitionName: 'ru-me' } : undefined} className={`w-9 h-9 rounded-full grid place-items-center font-bold transition-colors ${me ? `${NAVY} text-white` : 'bg-[#e6eff4] text-[#0b4a72]'}`}>{label}</span>
      {id && busy === id && <span className="absolute -inset-1 rounded-full border-2 border-[#8cc63f] border-t-transparent animate-spin" />}
    </span>
  );

  return (
    <div className={`ru relative min-h-dvh overflow-hidden ${NAVY} text-slate-900 touch-manipulation`}>
      <div className="absolute inset-x-0 bottom-0 h-[46dvh] max-w-3xl mx-auto px-5 flex items-end gap-3 sm:gap-5" aria-hidden="true">
        {[22, 34, 47, 60, 78, 100].map((h, n) => <span key={h} style={{ height: `${h}%`, animationDelay: `${n * 70}ms` }} className={`flex-1 rounded-t-xl origin-bottom animate-[ru-grow_.7s_cubic-bezier(.2,.9,.25,1.1)_backwards] motion-reduce:animate-none ${n === 5 ? 'bg-[#8cc63f]' : 'bg-white/10'}`} />)}
      </div>
      <div className={`relative w-full max-w-md mx-auto px-3 pb-6 md:pt-[26dvh] transition-[padding] duration-300 ease-out motion-reduce:transition-none ${!fresh && (typing || typed > 1) ? 'pt-3' : 'pt-[24dvh]'}`}>
        <div className="bg-white rounded-[22px] shadow-xl shadow-black/20 animate-[ru-pop_.4s_cubic-bezier(.2,.9,.25,1.1)] motion-reduce:animate-none">
          <Grow>
            <div className="p-3">
              <div className="h-9 pl-1 mb-2 flex items-center gap-3">
                <img src="/aims_plus_logo.png" alt="AIMS PLUS" style={{ viewTransitionName: 'ru-logo' }} className="h-7 w-auto" />
                <h1 className="ml-auto mr-1 text-lg font-bold text-[#0b4a72]">Rise Up</h1>
                {cancel && <button type="button" onClick={cancel} className="-mr-1 w-11 h-11 grid place-items-center rounded-full active:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>}
              </div>
              {!fresh ? <>
                <form onSubmit={(e) => { e.preventDefault(); if (found.length === 1 && exact) enter(found[0]); }} className="h-[52px] p-1 rounded-2xl bg-slate-100 flex items-center ring-2 ring-transparent focus-within:ring-[#0b4a72] transition-shadow">
                  <div key={ask} role="group" aria-label="Batch" className={`relative h-11 shrink-0 grid grid-cols-3 rounded-xl bg-white ${ask ? 'animate-[ru-shake_.35s_ease-in-out] motion-reduce:animate-none' : ''}`}>
                    {at >= 0 && <span aria-hidden="true" style={{ transform: `translateX(${at * 100}%)` }} className={`absolute inset-y-0 left-0 w-11 rounded-xl ${NAVY} transition-transform duration-300 ease-[cubic-bezier(.2,.9,.25,1.15)] motion-reduce:transition-none`} />}
                    {/* the field keeps the keyboard while the batch is changed */}
                    {BATCHES.map((b) => <button key={b} type="button" aria-pressed={batch === b} onMouseDown={(e) => e.preventDefault()} onClick={() => pickBatch(b)} className={`relative w-11 h-11 rounded-xl text-[15px] font-bold transition-colors duration-200 ${batch === b ? 'text-white' : 'text-slate-700'}`}>{b}</button>)}
                  </div>
                  <input ref={field} aria-label="Name" placeholder="Name" autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go" value={name} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onChange={(e) => setName(e.target.value)} className="flex-1 min-w-0 h-11 pl-3 bg-transparent text-base font-semibold uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-500 focus:outline-none" />
                  {name && <button type="button" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { setName(''); field.current?.focus(); }} className="w-9 h-11 shrink-0 grid place-items-center text-slate-500"><X className="w-4 h-4" /></button>}
                </form>
                {typed >= 2 && (list || !error) && (
                  <div className="pt-2">
                    {!list && <div className="h-[52px] grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-slate-500" aria-label="Loading" /></div>}
                    {found.slice(0, 5).map((p, n) => <button key={p.id} type="button" disabled={!!busy} onClick={() => enter(p)} style={{ animationDelay: `${n * 35}ms` }} className={row}>{face(p.id, p.name[0])}<span className="flex-1 min-w-0 truncate">{p.name}</span>{!batch && <span className="text-sm text-slate-500">{p.batch}</span>}<ChevronRight className="w-4 h-4 mr-1 text-slate-400" /></button>)}
                    {list && !exact && typed >= 4 && <button type="button" disabled={!!busy} onClick={() => (batch ? enter(unlisted(name, batch)) : setAsk(ask + 1))} className={`${row} text-[#0b4a72]`}>{face(unlisted(name, batch).id, <UserPlus className="w-4 h-4" />)}<span className="flex-1 min-w-0 truncate">New: {unlisted(name, batch).name}</span></button>}
                    {list && !found.length && (exact || typed < 4) && <div className={`${row} text-slate-500`}>Not found</div>}
                  </div>
                )}
              </> : (
                <div className="animate-[ru-next_.3s_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none">
                  <div className="h-[52px] px-2 flex items-center gap-3">{face('', fresh.name[0], true)}<span className="font-bold truncate">{fresh.name}</span><span className="text-slate-500 text-sm">{fresh.batch}</span><button type="button" onClick={() => setFresh(null)} className="ml-auto h-11 px-2 -mr-1 text-sm font-semibold text-[#0b4a72]">Change</button></div>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {STREAMS.map((s, n) => <button key={s} type="button" disabled={!!busy} onClick={() => enter(fresh, s)} style={{ animationDelay: `${80 + n * 50}ms` }} className={`h-14 rounded-2xl font-bold text-[15px] flex items-center justify-center gap-2 transition-[background-color,color,transform] active:scale-[.97] animate-[ru-rise_.28s_cubic-bezier(.2,.8,.2,1)_backwards] motion-reduce:animate-none ${busy === s ? `${NAVY} text-white` : 'bg-[#e6eff4] text-[#0b4a72]'}`}>{busy === s && <Loader2 className="w-4 h-4 animate-spin" />}{STREAM_NAME[s]}</button>)}
                  </div>
                </div>
              )}
              {error && <div role="alert" className="mt-2 pl-2 flex items-center justify-between text-sm font-semibold text-red-700">{error}<button type="button" onClick={load} className="h-11 px-2 text-[#0b4a72]">Try again</button></div>}
            </div>
          </Grow>
        </div>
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
      className="w-11 h-11 text-center text-base rounded-xl bg-transparent font-bold tabular-nums text-slate-900 placeholder:font-normal placeholder:text-slate-500 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0b4a72]"
    />
  );
  return <span className="inline-flex items-center rounded-xl bg-[#e9eff4] text-slate-500">{field('got', 'obtained')}<span>/</span>{field('total', 'total')}</span>;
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
    <section className={head ? 'flex gap-2' : ''}>
      {head && (
        <h3 className="w-12 shrink-0 pt-3 text-center">
          <span className={`block text-[12.5px] leading-none font-semibold ${isToday ? 'text-[#0b4a72]' : 'text-slate-500'}`}>{showDate(day.d, { weekday: 'short' })}</span>
          <span className={`mt-1.5 mx-auto w-11 h-11 rounded-full grid place-items-center text-xl font-bold ${isToday ? `${NAVY} text-white` : all > 0 && done === all ? 'bg-[#dcefc4] text-[#2f5107]' : 'text-slate-900'}`}>{Number(day.d.slice(8))}</span>
          {all > 0 && <span className="block mt-1 text-xs font-semibold text-slate-500 tabular-nums">{done}/{all}</span>}
        </h3>
      )}
      <div className={`${CARD} overflow-hidden flex-1 min-w-0`}>
      {day.k === 'public' && <div className={`${NAVY} text-white px-4 py-4`}><div className="ru-fig font-bold text-xl">{day.t}</div><div className="text-sm text-white/85">{day.h}</div></div>}
      {day.k === 'exam' && <div className={`${NAVY} text-white pl-4 pr-2 h-[60px] flex items-center justify-between gap-3`}><span className="ru-fig text-lg font-bold">Weekly exam</span><ScoreInput id={`w${week}`} score={rec.exams?.[`w${week}`]} save={save} name={`Weekly exam ${week}`} /></div>}
      <div className="divide-y divide-slate-100">{(day.i || []).map((item) => <ItemRow key={item.id} item={item} rec={rec} save={save} />)}</div>
      {title && (
        <Task
          id={rowId} title={title} rec={rec} save={save}
          extra={day.k !== 'mixed' ? undefined : result
            ? <button type="button" onClick={() => practice(week)} className={`h-10 px-3.5 rounded-xl text-sm font-bold tabular-nums ${heat((result.got / result.total) * 100)}`}>{result.got} / {result.total}</button>
            : <button type="button" disabled={!open} onClick={() => practice(week)} className="h-10 px-4 rounded-xl bg-[#8cc63f] text-[#12330a] text-sm font-bold active:brightness-95 disabled:bg-slate-100 disabled:text-slate-500">Start</button>}
        >
          {day.k === 'model' && (
            <div className="flex items-center gap-2 pl-14 pr-2 pb-3">
              <select aria-label="Subject of the model exam" value={rec.exams?.[modelKey(day)]?.sub || ''} onChange={(e) => save({ [`exams/${modelKey(day)}/sub`]: e.target.value || null })} className="h-11 min-w-0 flex-1 px-2 rounded-lg border border-slate-300 bg-white text-base">
                <option value="">Subject</option>
                {publicExams(rec.stream).map((e) => <option key={e.t}>{e.t}</option>)}
              </select>
              <ScoreInput id={modelKey(day)} score={rec.exams?.[modelKey(day)]} save={save} name={`Model exam ${showDate(day.d)}`} />
            </div>
          )}
          {weak.length > 0 && <div className="flex flex-wrap gap-1.5 pl-14 pb-3">{weak.map((c) => <Code key={c} chapter={c} className={rec.level?.[c] === 'H' ? 'ring-1 ring-red-500' : ''} />)}</div>}
          {(day.k === 'model' || day.k === 'final') && <div className="pl-14 pr-2 pb-3"><Note label="My plan" rows={1} value={rec.own?.[rowId] || ''} save={(v) => save({ [`own/${rowId}`]: v.trim() || null })} /></div>}
        </Task>
      )}
      {!!day.r?.length && <div className="px-3 pt-2.5 pb-3 border-t border-slate-100"><div className="text-[12.5px] font-semibold text-slate-500 mb-2">Recall</div><div className="flex flex-wrap gap-2">{day.r.map((c) => <Recall key={c} day={day} chapter={c} rec={rec} save={save} />)}</div></div>}
      </div>
    </section>
  );
}

const More = ({ all, shown, open }: { all: number; shown: number; open: () => void }) =>
  all > shown ? <button type="button" onClick={open} className="w-full h-12 text-sm font-semibold text-[#0b4a72] active:bg-slate-50">Show all {all}</button> : null;
const Heading = ({ children, n }: { children: React.ReactNode; n?: number }) => <h2 className="mb-2 px-1 text-lg font-bold flex items-center gap-2">{children}{n !== undefined && <span className="h-6 min-w-6 px-1.5 rounded-full bg-red-100 text-red-800 text-[13px] grid place-items-center">{n}</span>}</h2>;

// ---------------------------------------------------------------- tabs
/** The week as seven bars that rise with the work of the day. What is left of a past day is red. */
function WeekStrip({ days, rec, picked, pick }: { days: Day[]; rec: StudentRecord; picked: string; pick: (d: string) => void }) {
  const now = today();
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((day, n) => {
        const { done, all } = dayDone(rec, day);
        const on = day.d === picked, late = day.d < now && done < all;
        return (
          <button key={day.d} type="button" aria-pressed={on} aria-label={`${showDate(day.d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${done} of ${all} done`} onClick={() => pick(day.d)} className={`py-2 rounded-2xl flex flex-col items-center gap-2 transition-colors duration-200 ${on ? 'bg-white' : 'active:bg-white/10'}`}>
            <span className={`relative w-7 h-14 rounded-lg overflow-hidden ${on ? (late ? 'bg-red-200' : 'bg-[#d3dfe8]') : late ? 'bg-[#ee8f84]' : 'bg-white/20'}`}>
              <span style={{ transform: `scaleY(${all ? done / all : 0})`, transitionDelay: `${n * 30}ms` }} className="absolute inset-0 bg-[#8cc63f] origin-bottom transition-transform duration-500 ease-out motion-reduce:transition-none" />
            </span>
            <span className={`flex flex-col items-center leading-none ${on ? 'text-[#0b4a72]' : 'text-white'}`}><span className="ru-fig text-[17px] leading-none font-bold">{Number(day.d.slice(8))}</span><span className={`mt-1 text-[11.5px] leading-none ${day.d === now ? 'font-bold' : on ? 'text-slate-600' : 'text-white/80'}`}>{showDate(day.d, { weekday: 'short' })}</span></span>
          </button>
        );
      })}
    </div>
  );
}

const WRAP = 'max-w-6xl mx-auto px-3 sm:px-4';
const ENTER = 'animate-[ru-rise_.28s_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none';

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
  const left = exam ? daysBetween(now, exam.d) : 0;
  const facts: [string, string, string][] = [
    [`${stats.done}`, `/${stats.chapters}`, 'Chapters'], [`${stats.recalls}`, stats.recallsDue ? `/${stats.recallsDue}` : '', 'Recalls'],
    ...(exam ? [[left ? `${left}` : 'Today', left ? (left === 1 ? ' day' : ' days') : '', exam.t!] as [string, string, string]] : []),
  ];
  return (
    <>
      <div className={`${NAVY} text-white rounded-b-[28px] md:rounded-none`}>
        <div className={`${WRAP} pt-4 pb-4 md:py-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,460px)] md:gap-8 md:items-center`}>
          <div>
            <h1 className="px-1 text-[28px] md:text-4xl leading-none font-bold">{day.d === now ? 'Today' : now < START && day.d === START ? 'Starts on Monday' : showDate(day.d, { weekday: 'long' })}</h1>
            <div className="px-1 mt-1.5 text-[15px] text-white/80">{showDate(day.d, { day: 'numeric', month: 'long' })}</div>
            <dl className="hidden md:flex gap-10 mt-6 px-1">{facts.map(([a, b, name]) => <div key={name} className="flex flex-col-reverse"><dt className="text-sm text-white/80">{name}</dt><dd className="ru-fig text-3xl font-bold">{a}<span className="text-lg font-semibold text-white/80">{b}</span></dd></div>)}</dl>
          </div>
          <div className="mt-3 md:mt-0"><WeekStrip days={days} rec={rec} picked={day.d} pick={setPicked} /></div>
          <dl className="md:hidden mt-3 pt-3 border-t border-white/20 flex justify-between px-1">{facts.map(([a, b, name]) => <div key={name} className="flex flex-col-reverse"><dt className="text-[12.5px] text-white/80">{name}</dt><dd className="ru-fig text-[22px] leading-tight font-bold">{a}<span className="text-sm font-semibold text-white/80">{b}</span></dd></div>)}</dl>
        </div>
      </div>
      {/* a phone shows day, practice, pending, recalls; a wide screen has practice and recalls on the right */}
      <div className={`${WRAP} pt-3 sm:pt-5 flex flex-col gap-5 ${ready || stats.lateRecalls.length ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start' : ''}`}>
        <div className="contents lg:block lg:space-y-5 min-w-0">
          <div key={day.d} className={`order-1 min-w-0 ${ENTER}`}><DayCard day={day} rec={rec} save={save} metas={metas} practice={practice} head={false} /></div>
          {stats.late.length > 0 && <div className="order-3"><Heading n={stats.late.length}>Pending</Heading><div className={`${CARD} divide-y divide-slate-100 overflow-hidden`}>{late.map(({ day: d, item }) => <ItemRow key={item.id} item={item} rec={rec} save={save} when={showDate(d.d)} />)}<More all={stats.late.length} shown={late.length} open={() => setAllLate(true)} /></div></div>}
        </div>
        <aside className="contents lg:block lg:space-y-5">
          {ready && (
            <button type="button" onClick={() => practice(ready)} className="order-2 w-full h-[68px] rounded-[20px] bg-[#8cc63f] text-[#12330a] pl-4 pr-3 flex items-center gap-3 text-left active:brightness-95">
              <span className="flex-1"><span className="ru-fig block text-lg leading-tight font-bold">Week {ready} practice</span><span className="block text-[13px]">{metas[setKey(rec.stream, ready)]?.n ?? 30} questions</span></span><span className="w-10 h-10 rounded-full bg-[#12330a] text-white grid place-items-center"><ArrowRight className="w-5 h-5" /></span>
            </button>
          )}
          {stats.lateRecalls.length > 0 && <div className="order-4"><Heading n={stats.lateRecalls.length}>Recalls left</Heading><div className={`${CARD} overflow-hidden`}><div className="p-3 flex flex-wrap gap-2">{lateRecalls.map(({ day: d, chapter }) => <Recall key={d.d + chapter} day={d} chapter={chapter} rec={rec} save={save} />)}</div><More all={stats.lateRecalls.length} shown={lateRecalls.length} open={() => setAllRecalls(true)} /></div></div>}
        </aside>
      </div>
    </>
  );
}

/** A choice at the top of a page. The line below it shows what is done. */
const Chip = ({ on, done = 0, hex = '#0b4a72', pick, children }: { on: boolean; done?: number; hex?: string; pick: () => void; children: React.ReactNode; key?: React.Key }) => (
  <button
    type="button" aria-pressed={on} onClick={(e) => { pick(); e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }}
    style={{ background: on ? hex : done ? `linear-gradient(90deg, #8cc63f ${done * 100}%, #dfe6ec ${done * 100}%) bottom / 100% 4px no-repeat, #fff` : '#fff' }}
    className={`h-11 px-4 rounded-[14px] text-[15px] font-semibold whitespace-nowrap active:scale-[.97] transition-transform ${on ? 'text-white' : 'text-slate-800'}`}
  >{children}</button>
);
const Chips = ({ children }: { children: React.ReactNode }) => <div className="sticky top-14 z-20 bg-[#edf1f5] flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:-mx-4 sm:px-4 py-2.5 mb-1">{children}</div>;

function Plan({ rec, save, metas, practice }: { rec: StudentRecord; save: Save; metas: Metas; practice: (week: number) => void }) {
  const plan = planOf(rec.stream);
  const now = today();
  const [part, setPart] = useState<string>(() => (now > sundayOf(6) ? (now >= '2027-03-01' ? 'march' : 'self') : `w${weekOf(now)}`));
  const days = part === 'self' ? plan.filter((d) => d.d > sundayOf(6) && d.d < '2027-03-01') : part === 'march' ? plan.filter((d) => d.d >= '2027-03-01') : daysOfWeek(rec.stream, Number(part[1]));
  return (
    <div>
      <Chips>
        {WEEKS.map((w) => { const c = weekDone(rec, w); return <Chip key={w} on={part === `w${w}`} done={c.done / c.all} pick={() => setPart(`w${w}`)}>Week {w}</Chip>; })}
        <Chip on={part === 'self'} pick={() => setPart('self')}>February</Chip><Chip on={part === 'march'} pick={() => setPart('march')}>March</Chip>
      </Chips>
      <div key={part} className={`grid gap-3 lg:grid-cols-2 lg:gap-x-6 items-start ${ENTER}`}>{days.map((day) => <DayCard key={day.d} day={day} rec={rec} save={save} metas={metas} practice={practice} />)}</div>
    </div>
  );
}

const LEVELS = [['E', 'Easy', 'bg-[#4d7f10]', 'text-[#3c650c]'], ['M', 'Medium', 'bg-amber-700', 'text-amber-800'], ['H', 'Hard', 'bg-red-700', 'text-red-700']] as const;
function Levels({ id, rec, save, tall }: { id: string; rec: StudentRecord; save: Save; tall?: boolean }) {
  return (
    <div role="group" aria-label="Level" className="flex rounded-xl bg-slate-100 p-1">
      {LEVELS.map(([v, name, color]) => <button key={v} type="button" aria-pressed={rec.level?.[id] === v} onClick={() => save({ [`level/${id}`]: rec.level?.[id] === v ? null : v })} className={`${tall ? 'h-11 flex-1 text-sm' : 'h-9 flex-1 text-[12.5px]'} rounded-lg font-semibold ${rec.level?.[id] === v ? `${color} text-white` : 'text-slate-600'}`}>{name}</button>)}
    </div>
  );
}
function ChapterSheet({ id, rec, save, close }: { id: string; rec: StudentRecord; save: Save; close: () => void }) {
  return (
    <Sheet title={titleOf(id)} close={close}>
      <div className="space-y-4">
        <div className="-mx-3 divide-y divide-slate-100">{partsOf(rec.stream, id).map((item) => <Task key={item.id} id={item.id} title={item.p ? `Part ${item.p}` : 'Completed'} small={item.n} code={item.c} rec={rec} save={save} />)}</div>
        <Levels id={id} rec={rec} save={save} tall />
        <div role="group" aria-label="Recalls" className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((r) => { const on = !!rec.recalls?.[id]?.[`r${r}`]; return <button key={r} type="button" aria-pressed={on} onClick={() => save({ [`recalls/${id}/r${r}`]: on ? null : new Date().toISOString() })} className={`h-12 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold ${on ? 'bg-[#e3f0d3] text-[#3c650c]' : 'bg-slate-100 text-slate-700'}`}><Box on={on} />Recall {r}</button>; })}
        </div>
      </div>
    </Sheet>
  );
}
const Recalled = ({ id, rec }: { id: string; rec: StudentRecord }) => <span className="flex gap-1" aria-label={`${Object.keys(rec.recalls?.[id] || {}).length} of 3 recalls`}>{[1, 2, 3].map((r) => <span key={r} className={`w-2.5 h-2.5 rounded-full ${rec.recalls?.[id]?.[`r${r}`] ? 'bg-[#5a9216]' : 'bg-slate-200'}`} />)}</span>;

function Chapters({ rec, save }: { rec: StudentRecord; save: Save }) {
  const subjects = subjectsOf(rec.stream);
  const [subject, setSubject] = useState(subjects[0]);
  const [openId, setOpenId] = useState('');
  const doneOf = (s: string) => chaptersOf(s).map((_, n) => chapterDone(rec, `${s}_${n + 1}`));
  const list = chaptersOf(subject), ticks = doneOf(subject), { name, hex } = SUBJECT[subject], marks = list.some((c) => c.s !== undefined);
  return (
    <div>
      <Chips>{subjects.map((s) => { const d = doneOf(s); return <Chip key={s} on={subject === s} hex={SUBJECT[s].hex} done={d.filter(Boolean).length / d.length} pick={() => setSubject(s)}>{SUBJECT[s].name}</Chip>; })}</Chips>
      <div key={subject} className={`lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 lg:items-start space-y-5 lg:space-y-0 ${ENTER}`}>
        <div className={`${CARD} overflow-hidden`}>
          <div style={{ background: hex }} className="px-4 pt-3.5 pb-4 text-white">
            <div className="flex items-baseline justify-between"><h2 className="text-[22px] leading-tight font-bold">{name}</h2><span className="ru-fig text-[22px] font-bold">{ticks.filter(Boolean).length}<span className="text-sm font-semibold">/{list.length}</span></span></div>
            <div className="mt-2.5 flex gap-1" aria-hidden="true">{ticks.map((on, n) => <span key={n} className={`h-2 flex-1 rounded-full ${on ? 'bg-white' : 'bg-white/30'}`} />)}</div>
          </div>
          <div className="flex items-center h-9 pl-3 pr-3 sm:pr-4 bg-[#f3f6f9] text-[12.5px] font-semibold text-slate-600">
            <span className="w-9 mr-3 text-center">No.</span><span className="flex-1">Chapter</span>{marks && <span className="w-12 text-center">Marks</span>}<span className="w-[46px] ml-2 text-center sm:hidden">Recall</span><span className="hidden sm:block w-[196px] ml-3 text-center">Level</span><span className="hidden sm:block w-[108px] ml-2 text-center">Recall</span>
          </div>
          <div className="divide-y divide-slate-100">
            {list.map((c, n) => {
              const id = `${subject}_${n + 1}`, level = LEVELS.find(([v]) => v === rec.level?.[id]);
              return (
                <div key={id} className="flex items-center pl-3 pr-3 sm:pr-4">
                  <button type="button" onClick={() => setOpenId(id)} className="flex-1 min-w-0 min-h-[56px] py-2 flex items-center text-left">
                    <span style={ticks[n] ? { background: hex, color: '#fff' } : { background: `${hex}17`, color: hex }} className="ru-fig w-9 h-9 mr-3 rounded-[11px] grid place-items-center text-base font-bold shrink-0">{ticks[n] ? <Check className="w-[18px] h-[18px]" strokeWidth={3} /> : n + 1}</span>
                    <span className="min-w-0 flex-1"><span className="block font-semibold text-[15px] leading-snug">{c.t}</span>{(c.u || level) && <span className="block text-[12.5px] leading-snug text-slate-500">{c.u}{level && <span className={`sm:hidden font-semibold ${level[3]}`}>{c.u ? ' · ' : ''}{level[1]}</span>}</span>}</span>
                    {marks && <span className="ru-fig w-12 text-center text-[17px] font-bold text-slate-700">{c.s ?? ''}</span>}
                    <span className="sm:hidden w-[46px] ml-2 grid place-items-center"><Recalled id={id} rec={rec} /></span>
                  </button>
                  <div className="hidden sm:block w-[196px] ml-3"><Levels id={id} rec={rec} save={save} /></div>
                  <div className="hidden sm:flex w-[108px] ml-2">{[1, 2, 3].map((r) => { const on = !!rec.recalls?.[id]?.[`r${r}`]; return <button key={r} type="button" aria-pressed={on} aria-label={`Recall ${r} of ${c.t}`} onClick={() => save({ [`recalls/${id}/r${r}`]: on ? null : new Date().toISOString() })} className="w-9 h-11 grid place-items-center"><Box on={on} /></button>; })}</div>
                </div>
              );
            })}
          </div>
        </div>
        <section><Heading>Important topics</Heading><Note label={name} rows={6} value={rec.topics?.[subject] || ''} save={(v) => save({ [`topics/${subject}`]: v.trim() ? v : null })} /></section>
      </div>
      {openId && <ChapterSheet id={openId} rec={rec} save={save} close={() => setOpenId('')} />}
    </div>
  );
}

function Progress({ rec, save, stats }: { rec: StudentRecord; save: Save; stats: Stats }) {
  const now = today();
  const subjects = subjectsOf(rec.stream);
  const most = Math.max(1, ...subjects.map((s) => minutesOf(rec, s)));
  const exams = publicExams(rec.stream), next = exams.find((e) => e.d >= now);
  const cell = (percent: number | null, text: string) => <span className={`inline-grid place-items-center h-8 min-w-11 px-1.5 rounded-lg font-bold ${heat(percent)}`}>{text}</span>;
  return (
    <div className={`pt-3 sm:pt-4 grid gap-4 lg:grid-cols-2 items-start ${ENTER}`}>
      <section className={`${CARD} overflow-hidden`}>
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">Weekly progress</caption>
          <thead className={THEAD}><tr className="h-11"><th className="pl-4 text-left">Week</th><th className="px-1">Chapters</th><th className="px-1">Practice</th><th className="px-1">Exam</th><th className="pl-1 pr-3">%</th></tr></thead>
          <tbody className="divide-y divide-slate-100 text-center">
            {WEEKS.map((w) => {
              const c = weekDone(rec, w), p = rec.practice?.[`w${w}`], pc = percentOf(rec.exams?.[`w${w}`]);
              return (
                <tr key={w} className={now <= sundayOf(w) && (w === 1 || now > sundayOf(w - 1)) ? 'bg-[#eef4f8]' : ''}>
                  <td className="pl-4 py-2 text-left whitespace-nowrap"><span className="ru-fig text-lg leading-tight font-bold block">{w}</span><span className="block text-xs text-slate-500">{showDate(sundayOf(w))}</span></td>
                  <td className="px-1"><span className="font-semibold">{c.done}<span className="text-slate-500 font-normal">/{c.all}</span></span><span className="block w-12 h-1.5 mt-1 mx-auto rounded-full bg-slate-200 overflow-hidden"><span className="block h-full bg-[#5a9216]" style={{ width: `${(c.done / c.all) * 100}%` }} /></span></td>
                  <td className="px-1">{p ? cell((p.got / p.total) * 100, `${p.got}`) : cell(null, '–')}</td>
                  <td className="px-1 whitespace-nowrap"><ScoreInput id={`w${w}`} score={rec.exams?.[`w${w}`]} save={save} name={`Weekly exam ${w}`} /></td>
                  <td className="pl-1 pr-3">{cell(pc, pc === null ? '–' : `${pc}`)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <div className="space-y-4">
        <section className={`${CARD} p-4`}>
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-bold">Study time</h2><span className="ru-fig text-[22px] font-bold">{showMinutes(stats.minutes)}</span></div>
          <div style={{ gridTemplateColumns: `repeat(${subjects.length}, minmax(0, 1fr))` }} className="mt-3 grid gap-2 text-center">
            {subjects.map((s, n) => { const m = minutesOf(rec, s); return (
              <div key={s}>
                <div className={`${stats.minutes ? 'h-32' : 'h-4'} flex flex-col justify-end items-center`}><span className="mb-1 text-xs font-semibold tabular-nums text-slate-600 whitespace-nowrap">{m ? showMinutes(m) : ''}</span><span style={{ height: `${Math.max(4, (m / most) * 100)}px`, background: m ? SUBJECT[s].hex : '#dbe3ea', animationDelay: `${n * 50}ms` }} className="w-full max-w-14 rounded-t-lg rounded-b-sm origin-bottom animate-[ru-grow_.5s_cubic-bezier(.2,.9,.25,1)_backwards] motion-reduce:animate-none" /></div>
                <div className="mt-1.5 text-[12.5px] font-semibold text-slate-700" title={SUBJECT[s].name}>{s}</div>
              </div>
            ); })}
          </div>
        </section>
        <section className={`${CARD} overflow-hidden`}>
          <h2 className={`${THEAD} h-11 px-4 flex items-center !text-base`}>Public exam</h2>
          <div className="divide-y divide-slate-100">
            {exams.map((e) => { const n = daysBetween(now, e.d); return (
              <div key={e.d} className={`pl-2 pr-4 py-2 flex items-center gap-3 ${n < 0 ? 'opacity-60' : ''} ${e === next ? 'bg-[#eef4f8]' : ''}`}>
                <span className="w-12 text-center leading-none"><span className="ru-fig block text-[22px] leading-none font-bold text-[#0b4a72]">{Number(e.d.slice(8))}</span><span className="block mt-1 text-xs text-slate-500">{showDate(e.d, { month: 'short' })}</span></span>
                <span className="flex-1 min-w-0"><span className="block font-semibold text-[15px]">{e.t}</span><span className="block text-[12.5px] text-slate-500">{e.h}</span></span>
                {n >= 0 && <span className="text-right leading-none"><span className="ru-fig text-xl font-bold">{n || 'Today'}</span>{n > 0 && <span className="text-[12.5px] text-slate-500"> {n === 1 ? 'day' : 'days'}</span>}</span>}
              </div>
            ); })}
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
    <div className="ru min-h-dvh bg-[#edf1f5] text-slate-900 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-10 touch-manipulation">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-3">
          <img src="/aims_plus_logo.png" alt="AIMS PLUS" style={{ viewTransitionName: 'ru-logo' }} className="h-7 w-auto shrink-0" />
          <nav className="hidden md:flex h-full ml-2">{TABS.map(({ id: t, name, icon: Icon }) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)} className={`h-full px-3 lg:px-4 inline-flex items-center gap-2 text-sm font-semibold border-b-[3px] ${tab === t ? 'border-[#8cc63f] text-[#0b4a72]' : 'border-transparent text-slate-600 hover:text-[#0b4a72]'}`}><Icon className="w-4 h-4" />{name}</button>)}</nav>
          <span className="ml-auto h-9 px-3 rounded-full bg-amber-50 text-amber-900 inline-flex items-center gap-1 font-bold tabular-nums" aria-label={`${s.streak} day streak`}><Flame className={`w-4 h-4 ${s.streak ? 'text-orange-600 fill-orange-500' : 'text-slate-400'}`} />{s.streak}</span>
          <button type="button" onClick={() => setMenu(true)} aria-label={`Account: ${rec.name}`} className="w-11 h-11 -mr-1 grid place-items-center rounded-full"><span style={{ viewTransitionName: 'ru-me' }} className={`w-9 h-9 rounded-full ${NAVY} text-white grid place-items-center font-bold`}>{rec.name[0]}</span></button>
        </div>
      </header>

      <main key={tab}>
        {tab === 'today' ? <Today key={`${rec.id}${now}${rec.stream}`} rec={rec} save={save} stats={s} metas={metas} practice={practice} /> : (
          <div className={WRAP}>
            {tab === 'plan' && <Plan rec={rec} save={save} metas={metas} practice={practice} />}
            {tab === 'chapters' && <Chapters key={rec.stream} rec={rec} save={save} />}
            {tab === 'practice' && <div className={`pt-3 sm:pt-4 ${ENTER}`}><PracticeList rec={rec} metas={metas} open={practice} /></div>}
            {tab === 'progress' && <Progress rec={rec} save={save} stats={s} />}
          </div>
        )}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
        <span aria-hidden="true" style={{ transform: `translateX(${TABS.findIndex((t) => t.id === tab) * 100}%)` }} className="absolute left-0 top-[7px] w-1/5 grid place-items-center transition-transform duration-300 ease-[cubic-bezier(.2,.9,.25,1.1)] motion-reduce:transition-none"><span className={`w-14 h-8 rounded-full ${NAVY}`} /></span>
        {TABS.map(({ id: t, name, icon: Icon }) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)} className={`relative h-16 pt-[7px] flex flex-col items-center gap-1 text-[12px] leading-none font-semibold ${tab === t ? 'text-[#0b4a72]' : 'text-slate-600'}`}><span className={`w-14 h-8 grid place-items-center transition-colors duration-200 ${tab === t ? 'text-white' : ''}`}><Icon className="w-[22px] h-[22px]" /></span>{name}</button>)}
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
