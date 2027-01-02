// Rise Up, the student's side: the booklet "Final Touch Up" (4 January to 30 March 2027) as a page.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { BarChart3, BookOpen, CalendarDays, ChevronDown, Flame, ListChecks, Loader2, LogOut, Pencil, Sun, UserPlus, X } from 'lucide-react';
import {
  asStream, BATCHES, chapterDone, chaptersOf, Day, daysBetween, daysOfWeek, minutesOf, modelKey, percentOf, planOf, publicExams, rowOfDay, Score,
  showDate, showMinutes, START, Stats, statsOf, Stream, STREAM_NAME, STREAMS, StudentRecord, SUBJECT, subjectsOf, sundayOf, today, weakFirst, weekDone, weekOf, WEEKS,
} from '../../../../data/riseUp';
import {
  accounts, activeId, change, cleanId, cleanPhone, findInClassList, findRecord, localRecord, Metas, openAccount, openDay, Patch, removeAccount, setKey,
  switchAccount, watchMetas, watchRecord,
} from '../../../../services/riseUpService';
import { Box, CARD, Code, INPUT, ItemRow, NAVY, Recalls, Ring, RowTools, Save } from './parts';
import RiseUpPractice, { PracticeList } from './RiseUpPractice';

const TABS = [
  { id: 'today', name: 'Today', icon: Sun },
  { id: 'plan', name: 'Plan', icon: CalendarDays },
  { id: 'chapters', name: 'Chapters', icon: BookOpen },
  { id: 'practice', name: 'Practice', icon: ListChecks },
  { id: 'progress', name: 'Progress', icon: BarChart3 },
] as const;
type Tab = (typeof TABS)[number]['id'];

// ---------------------------------------------------------------- sign in and profile
type Draft = { id: string; phone: string; name: string; batch: string; stream: Stream | ''; place: string; goal: string; passion: string };
const EMPTY: Draft = { id: '', phone: '', name: '', batch: '', stream: '', place: '', goal: '', passion: '' };

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block"><span className="block text-sm font-semibold text-slate-700 mb-1.5">{label}</span>{children}</label>
);
function Choice<T extends string>({ label, value, options, pick }: { label: string; value: string; options: [T, string][]; pick: (v: T) => void }) {
  return (
    <div>
      <span className="block text-sm font-semibold text-slate-700 mb-1.5">{label}</span>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([v, name]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => pick(v)} className={`h-11 rounded-xl border text-sm font-semibold ${value === v ? `${NAVY} border-transparent text-white` : 'bg-white border-slate-300 text-slate-700'}`}>{name}</button>
        ))}
      </div>
    </div>
  );
}

function SignIn({ edit, done, cancel }: { edit?: StudentRecord; done: (rec: StudentRecord) => void; cancel?: () => void }) {
  const [step, setStep] = useState<'id' | 'profile'>(edit ? 'profile' : 'id');
  const [d, setD] = useState<Draft>(edit ? { ...EMPTY, ...edit } : EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const put = (part: Partial<Draft>) => { setD((old) => ({ ...old, ...part })); setError(''); };

  const next = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = cleanId(d.id), phone = cleanPhone(d.phone);
    if (!id) return setError('Enter the admission number');
    if (phone.length < 10) return setError('Enter a phone number with 10 digits');
    setBusy(true);
    try {
      const found = await findRecord(id);
      if (found) {
        if (cleanPhone(found.phone) !== phone) return setError('This phone number does not match');
        openAccount(found);
        return done(found);
      }
      const known = await findInClassList(id);
      put({ id, phone, name: known?.name || d.name, batch: known && BATCHES.includes(known.batch) ? known.batch : d.batch });
      setStep('profile');
    } catch { setError('No connection. Try again'); } finally { setBusy(false); }
  };

  const finish = (e: React.FormEvent) => {
    e.preventDefault();
    const phone = cleanPhone(d.phone), name = d.name.trim().toUpperCase();
    if (!name) return setError('Enter the name');
    if (!d.batch) return setError('Choose the batch');
    if (!d.stream) return setError('Choose the subject');
    if (phone.length < 10) return setError('Enter a phone number with 10 digits');
    const values: Patch = { name, batch: d.batch, stream: d.stream, phone };
    for (const key of ['place', 'goal', 'passion'] as const) values[key] = d[key].trim() || null;
    const base = edit || ({ id: d.id } as StudentRecord);
    if (!edit) values.createdAt = new Date().toISOString();
    const rec = change(base, values);
    openAccount(rec);
    done(rec);
  };

  return (
    <div className="min-h-screen bg-slate-100 grid place-items-center p-4">
      <form onSubmit={step === 'id' ? next : finish} className={`${CARD} w-full max-w-md p-6 space-y-4`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <img src="/aims_plus_logo.png" alt="AIMS PLUS" className="h-9 w-auto" />
            <h1 className="mt-3 text-2xl font-bold text-[#0b4a72]">{edit ? 'Profile' : 'Rise Up'}</h1>
          </div>
          {cancel && <button type="button" onClick={cancel} className="w-10 h-10 grid place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Close"><X className="w-5 h-5" /></button>}
        </div>
        {step === 'id' && <>
          <Field label="Admission number"><input className={INPUT} inputMode="numeric" autoComplete="off" value={d.id} onChange={(e) => put({ id: e.target.value })} autoFocus /></Field>
          <Field label="Phone number"><input className={INPUT} type="tel" inputMode="tel" autoComplete="tel" value={d.phone} onChange={(e) => put({ phone: e.target.value })} /></Field>
        </>}
        {step === 'profile' && <>
          <Field label="Name"><input className={`${INPUT} uppercase`} value={d.name} onChange={(e) => put({ name: e.target.value })} /></Field>
          <Choice label="Batch" value={d.batch} options={BATCHES.map((b) => [b, b])} pick={(batch) => put({ batch })} />
          <Choice label="Subject" value={d.stream} options={STREAMS.map((s) => [s, STREAM_NAME[s]])} pick={(stream) => put({ stream })} />
          {edit && <Field label="Phone number"><input className={INPUT} type="tel" value={d.phone} onChange={(e) => put({ phone: e.target.value })} /></Field>}
          <Field label="Place"><input className={INPUT} value={d.place} onChange={(e) => put({ place: e.target.value })} /></Field>
          <Field label="Goal"><input className={INPUT} value={d.goal} onChange={(e) => put({ goal: e.target.value })} /></Field>
          <Field label="Passion"><input className={INPUT} value={d.passion} onChange={(e) => put({ passion: e.target.value })} /></Field>
        </>}
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className={`w-full h-12 rounded-xl ${NAVY} text-white font-bold inline-flex items-center justify-center gap-2`}>
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}{step === 'id' ? 'Continue' : edit ? 'Save' : 'Start'}
        </button>
      </form>
    </div>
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
  return <textarea rows={rows} placeholder={label} aria-label={label} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => keep(text)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-[15px] leading-relaxed placeholder:text-slate-500 focus:outline-none focus:border-[#0b4a72]" />;
}

function ScoreInput({ id, score, save, name }: { id: string; score?: Score; save: Save; name: string }) {
  const field = (key: 'got' | 'total', label: string) => (
    <input
      key={`${key}${score?.[key] ?? ''}`} defaultValue={score?.[key] ?? ''} inputMode="decimal" placeholder="–" aria-label={`${name}: ${label}`}
      onBlur={(e) => { const v = parseFloat(e.target.value); const next = Number.isFinite(v) && v >= 0 ? v : null; if (next !== (score?.[key] ?? null)) save({ [`exams/${id}/${key}`]: next }); }}
      className="w-14 h-9 text-center rounded-lg border border-slate-300 bg-white font-semibold tabular-nums text-slate-900 focus:outline-none focus:border-[#0b4a72]"
    />
  );
  return <span className="inline-flex items-center gap-1.5">{field('got', 'obtained')}<span>/</span>{field('total', 'total')}</span>;
}

function DayCard({ day, rec, save, metas, practice, head = true }: { day: Day; rec: StudentRecord; save: Save; metas: Metas; practice: (week: number) => void; head?: boolean }) {
  const now = today();
  const rowId = rowOfDay(day);
  const row = rec.rows?.[rowId];
  const week = weekOf(day.d);
  const weak = day.k === 'full' ? weakFirst(day, rec) : [];
  const isToday = day.d === now;
  const open = openDay(metas, setKey(rec.stream, week)) <= now;
  const result = rec.practice?.[`w${week}`];
  const title = { mixed: 'Mixed practice', model: 'Model exam', final: 'Final recall', full: `Full revision: ${day.t}`, study: '', exam: '', public: '' }[day.k];
  return (
    <section className={`bg-white border rounded-2xl overflow-hidden ${isToday ? 'border-[#0b4a72] ring-2 ring-[#0b4a72]/15' : 'border-slate-200'}`}>
      {head && (
        <h3 className="px-3 pt-3 pb-1 flex items-baseline gap-2">
          <span className="font-bold text-[#0b4a72]">{showDate(day.d)}</span>
          <span className="text-sm text-slate-500">{showDate(day.d, { weekday: 'long' })}</span>
          {isToday && <span className={`ml-auto ${NAVY} text-white text-[11px] font-bold rounded-full px-2 py-0.5`}>Today</span>}
        </h3>
      )}
      {day.k === 'public' && (
        <div className={`m-3 rounded-xl ${NAVY} text-white px-4 py-3`}><div className="font-bold text-lg">{day.t}</div><div className="text-sm text-white/85">{day.h}</div></div>
      )}
      {day.k === 'exam' && (
        <div className={`mx-3 mt-2 rounded-xl ${NAVY} text-white px-3 py-2.5 flex items-center justify-between gap-3`}><span className="font-bold">Weekly exam</span><ScoreInput id={`w${week}`} score={rec.exams?.[`w${week}`]} save={save} name={`Weekly exam ${week}`} /></div>
      )}
      <div className="divide-y divide-slate-100">
        {(day.i || []).map((item) => <ItemRow key={item.id} item={item} rec={rec} save={save} />)}
      </div>
      {title && (
        <div className="px-3 py-2.5 space-y-2.5">
          <div className="flex items-center gap-3">
            <button type="button" aria-pressed={!!row?.done} onClick={() => save({ [`rows/${rowId}/done`]: row?.done ? null : new Date().toISOString() })} className="min-h-10 flex-1 flex items-center gap-3 text-left font-semibold text-[15px]"><Box on={!!row?.done} big />{title}</button>
            {day.k === 'mixed' && (result
              ? <button type="button" onClick={() => practice(week)} className="h-9 px-3 rounded-lg border border-slate-300 text-sm font-bold tabular-nums">{result.got} / {result.total}</button>
              : <button type="button" disabled={!open} onClick={() => practice(week)} className={`h-9 px-3 rounded-lg ${NAVY} text-white text-sm font-semibold disabled:opacity-40`}>OMR</button>)}
          </div>
          {day.k === 'model' && (
            <div className="flex items-center gap-2">
              <select aria-label="Subject of the model exam" value={rec.exams?.[modelKey(day)]?.sub || ''} onChange={(e) => save({ [`exams/${modelKey(day)}/sub`]: e.target.value || null })} className="h-9 min-w-0 flex-1 px-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold">
                <option value="">Subject</option>
                {publicExams(rec.stream).map((e) => <option key={e.t}>{e.t}</option>)}
              </select>
              <ScoreInput id={modelKey(day)} score={rec.exams?.[modelKey(day)]} save={save} name={`Model exam ${showDate(day.d)}`} />
            </div>
          )}
          {weak.length > 0 && <div className="flex flex-wrap gap-1.5">{weak.map((c) => <span key={c} className="inline-flex items-center gap-1"><Code chapter={c} className={rec.level?.[c] === 'H' ? 'ring-1 ring-red-400' : ''} /></span>)}</div>}
          <RowTools id={rowId} row={row} save={save} name={title} />
          {(day.k === 'model' || day.k === 'final') && <Note label="My plan" rows={1} value={rec.own?.[rowId] || ''} save={(v) => save({ [`own/${rowId}`]: v.trim() || null })} />}
        </div>
      )}
      {!!day.r?.length && <div className="bg-[#e6eff4] px-3 py-2.5 flex items-start gap-3"><span className="text-[11px] font-bold text-[#0b4a72] pt-2.5">RECALL</span><Recalls day={day} rec={rec} save={save} /></div>}
    </section>
  );
}

// ---------------------------------------------------------------- tabs
function Today({ rec, save, stats, metas, practice }: { rec: StudentRecord; save: Save; stats: Stats; metas: Metas; practice: (week: number) => void }) {
  const now = today();
  const plan = planOf(rec.stream);
  const day = plan.find((d) => d.d >= now);
  const exam = publicExams(rec.stream).find((d) => d.d >= now);
  const ready = WEEKS.find((w) => openDay(metas, setKey(rec.stream, w)) <= now && !rec.practice?.[`w${w}`]);
  const lateDays = [...new Set(stats.lateRecalls.map((r) => r.day))];
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 lg:items-start space-y-4 lg:space-y-0">
      <div className="space-y-4 min-w-0">
        {day && (
          <div>
            <h2 className="mb-2 px-1 text-lg font-bold">{day.d === now ? 'Today' : day.d === START ? `Starts ${showDate(day.d, { weekday: 'long', day: 'numeric', month: 'long' })}` : showDate(day.d, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <DayCard day={day} rec={rec} save={save} metas={metas} practice={practice} head={false} />
          </div>
        )}
        {stats.late.length > 0 && (
          <div>
            <h2 className="mb-2 px-1 text-lg font-bold">Pending <span className="text-red-700 tabular-nums">{stats.late.length}</span></h2>
            <div className={`${CARD} divide-y divide-slate-100`}>{stats.late.map(({ day: d, item }) => <ItemRow key={item.id} item={item} rec={rec} save={save} when={showDate(d.d)} />)}</div>
          </div>
        )}
        {lateDays.length > 0 && (
          <div>
            <h2 className="mb-2 px-1 text-lg font-bold">Recalls left <span className="text-red-700 tabular-nums">{stats.lateRecalls.length}</span></h2>
            <div className={`${CARD} divide-y divide-slate-100`}>
              {lateDays.map((d) => <div key={d.d} className="px-3 py-2.5 flex items-start gap-3"><span className="w-12 shrink-0 pt-2 text-xs font-semibold text-slate-500">{showDate(d.d)}</span><Recalls day={d} rec={rec} save={save} chapters={stats.lateRecalls.filter((r) => r.day === d).map((r) => r.chapter)} /></div>)}
            </div>
          </div>
        )}
      </div>
      <aside className="space-y-4">
        {ready && (
          <button type="button" onClick={() => practice(ready)} className={`${CARD} w-full p-4 flex items-center gap-3 text-left hover:border-[#0b4a72]`}>
            <span className="w-11 h-11 rounded-xl bg-[#e8f3da] text-[#3c650c] grid place-items-center"><ListChecks className="w-5 h-5" /></span>
            <span className="flex-1 font-bold">Week {ready} practice</span>
            <span className="text-sm text-slate-500">{metas[setKey(rec.stream, ready)]?.n ?? 30} questions</span>
          </button>
        )}
        {exam && (
          <div className={`${CARD} p-4 flex items-center gap-4`}>
            <div className="text-center"><div className="text-3xl font-bold text-[#0b4a72] tabular-nums leading-none">{daysBetween(now, exam.d)}</div><div className="text-xs text-slate-500 mt-1">days</div></div>
            <div className="min-w-0"><div className="font-bold">{exam.t}</div><div className="text-sm text-slate-500">{showDate(exam.d, { weekday: 'short', day: 'numeric', month: 'short' })}, {exam.h}</div></div>
          </div>
        )}
      </aside>
    </div>
  );
}

function Plan({ rec, save, metas, practice }: { rec: StudentRecord; save: Save; metas: Metas; practice: (week: number) => void }) {
  const plan = planOf(rec.stream);
  const now = today();
  const [part, setPart] = useState<string>(() => (now > sundayOf(6) ? (now >= '2027-03-01' ? 'march' : 'self') : `w${weekOf(now)}`));
  const days = part === 'self' ? plan.filter((d) => d.d > sundayOf(6) && d.d < '2027-03-01') : part === 'march' ? plan.filter((d) => d.d >= '2027-03-01') : daysOfWeek(rec.stream, Number(part[1]));
  const chips: [string, string][] = [...WEEKS.map((w): [string, string] => [`w${w}`, `Week ${w}`]), ['self', 'February'], ['march', 'March']];
  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 mb-3">
        {chips.map(([id, name]) => {
          const w = id[0] === 'w' ? weekDone(rec, Number(id[1])) : null;
          const full = !!w && w.done === w.all;
          return <button key={id} type="button" aria-pressed={part === id} onClick={() => setPart(id)} className={`h-10 px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap border ${part === id ? `${NAVY} text-white border-transparent` : full ? 'bg-[#e8f3da] border-[#a9cf7c] text-[#3c650c]' : 'bg-white border-slate-200 text-slate-700'}`}>{name}{w && w.done > 0 && !full ? <span className="ml-1.5 opacity-75 tabular-nums">{w.done}/{w.all}</span> : null}</button>;
        })}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 items-start">
        {days.map((day) => <DayCard key={day.d} day={day} rec={rec} save={save} metas={metas} practice={practice} />)}
      </div>
    </div>
  );
}

const LEVELS = [['E', 'Easy', 'bg-[#4d7f10]'], ['M', 'Medium', 'bg-amber-600'], ['H', 'Hard', 'bg-red-700']] as const;
function Chapters({ rec, save }: { rec: StudentRecord; save: Save }) {
  const subjects = subjectsOf(rec.stream);
  const [subject, setSubject] = useState(subjects[0]);
  const list = chaptersOf(subject);
  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 mb-3">
        {subjects.map((s) => {
          const done = chaptersOf(s).filter((_, n) => chapterDone(rec, `${s}_${n + 1}`)).length;
          return <button key={s} type="button" aria-pressed={subject === s} onClick={() => setSubject(s)} className={`h-10 px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap border ${subject === s ? `${NAVY} text-white border-transparent` : 'bg-white border-slate-200 text-slate-700'}`}>{SUBJECT[s].name}<span className="ml-1.5 opacity-75 tabular-nums">{done}/{chaptersOf(s).length}</span></button>;
        })}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5 lg:items-start space-y-4 lg:space-y-0">
        <div className={`${CARD} divide-y divide-slate-100`}>
          {list.map((ch, n) => {
            const id = `${subject}_${n + 1}`;
            const done = chapterDone(rec, id);
            return (
              <div key={id} className="px-3 sm:px-4 py-3 sm:flex sm:items-center sm:gap-4">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className={`w-7 h-7 rounded-lg grid place-items-center text-sm font-bold tabular-nums shrink-0 ${done ? 'bg-[#5a9216] text-white' : 'bg-slate-100 text-slate-700'}`}>{n + 1}</span>
                  <div className="min-w-0 flex-1"><div className="font-semibold text-[15px] leading-snug pt-0.5">{ch.t}</div>{ch.u && <div className="text-xs text-slate-500 mt-0.5">{ch.u}</div>}</div>
                  {ch.s !== undefined && <span className="text-sm font-bold text-slate-500 tabular-nums pt-1" title="Score">{ch.s}</span>}
                </div>
                <div className="flex items-center justify-between gap-3 mt-2.5 sm:mt-0 pl-10 sm:pl-0">
                  <div className="flex rounded-lg border border-slate-300 overflow-hidden">
                    {LEVELS.map(([v, name, color]) => <button key={v} type="button" aria-pressed={rec.level?.[id] === v} onClick={() => save({ [`level/${id}`]: rec.level?.[id] === v ? null : v })} className={`h-9 px-2.5 text-xs font-semibold border-l first:border-l-0 border-slate-200 ${rec.level?.[id] === v ? `${color} text-white` : 'bg-white text-slate-600'}`}>{name}</button>)}
                  </div>
                  <div className="flex">
                    {[1, 2, 3].map((r) => {
                      const on = !!rec.recalls?.[id]?.[`r${r}`];
                      return <button key={r} type="button" aria-pressed={on} aria-label={`Recall ${r} of ${ch.t}`} onClick={() => save({ [`recalls/${id}/r${r}`]: on ? null : new Date().toISOString() })} className="w-8 h-9 grid place-items-center"><Box on={on} /></button>;
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <section className={`${CARD} p-4`}>
          <h2 className="font-bold mb-2">Important topics</h2>
          <Note key={subject} label={SUBJECT[subject].name} rows={8} value={rec.topics?.[subject] || ''} save={(v) => save({ [`topics/${subject}`]: v.trim() ? v : null })} />
        </section>
      </div>
    </div>
  );
}

function Progress({ rec, save, stats, edit, leave }: { rec: StudentRecord; save: Save; stats: Stats; edit: () => void; leave: () => void }) {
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
                return <tr key={w}><td className="pl-4 pr-2 py-2 font-semibold whitespace-nowrap">{showDate(sundayOf(w))}</td><td className="px-2 text-center">{c.done}/{c.all}</td><td className="px-2 text-center">{p ? `${p.got}/${p.total}` : '–'}</td><td className="px-1 py-1.5 text-center whitespace-nowrap"><ScoreInput id={`w${w}`} score={rec.exams?.[`w${w}`]} save={save} name={`Weekly exam ${w}`} /></td><td className="pl-2 pr-4 text-right font-bold">{pc === null ? '–' : pc}</td></tr>;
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
        <section className={`${CARD} p-4`}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1"><div className="font-bold truncate">{rec.name}</div><div className="text-sm text-slate-500">{rec.id}, {rec.batch}, {STREAM_NAME[rec.stream]}</div></div>
            <button type="button" onClick={edit} className="w-10 h-10 grid place-items-center rounded-lg border border-slate-300" aria-label="Edit profile"><Pencil className="w-4 h-4" /></button>
            <button type="button" onClick={leave} className="w-10 h-10 grid place-items-center rounded-lg border border-slate-300 text-red-700" aria-label="Log out"><LogOut className="w-4 h-4" /></button>
          </div>
          {(rec.goal || rec.passion) && <dl className="mt-3 text-sm space-y-1">{rec.goal && <div><dt className="inline font-semibold">Goal: </dt><dd className="inline">{rec.goal}</dd></div>}{rec.passion && <div><dt className="inline font-semibold">Passion: </dt><dd className="inline">{rec.passion}</dd></div>}</dl>}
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

  if (!rec || adding) return <SignIn done={(r) => { setRec({ ...r, stream: asStream(r.stream) }); setAdding(false); setTab('today'); }} cancel={adding ? () => setAdding(false) : undefined} />;
  if (edit) return <SignIn edit={rec} done={(r) => { setRec(r); setEdit(false); }} cancel={() => setEdit(false)} />;
  if (week) return <RiseUpPractice key={`${rec.id}${week}`} rec={rec} week={week} metas={metas} save={save} close={() => setWeek(null)} />;

  const leave = () => { if (window.confirm(`Log out ${rec.name}?`)) { removeAccount(rec.id); setRec(localRecord(activeId())); } };
  const practice = (w: number) => { setWeek(w); window.scrollTo({ top: 0 }); };
  const s = stats!;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-24 md:pb-10">
      <header className={`${NAVY} text-white`}>
        <div className="max-w-6xl mx-auto px-3 sm:px-4 pt-3 pb-4">
          <div className="flex items-center gap-3">
            <span className="bg-white rounded-lg px-2 py-1 shrink-0"><img src="/aims_plus_logo.png" alt="AIMS PLUS" className="h-6 w-auto" /></span>
            <span className="font-bold tracking-wide hidden sm:block">RISE UP</span>
            <div className="relative ml-auto min-w-0">
              <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} className="h-10 max-w-full pl-3 pr-2 rounded-xl bg-white/10 hover:bg-white/20 inline-flex items-center gap-1.5 font-semibold text-sm"><span className="truncate">{rec.name}</span><ChevronDown className="w-4 h-4 shrink-0" /></button>
              {menu && <>
                <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                <div className="absolute right-0 mt-2 w-64 z-50 bg-white text-slate-900 rounded-xl shadow-xl border border-slate-200 py-1">
                  {accounts().filter((a) => a.id !== rec.id).map((a) => <button key={a.id} type="button" onClick={() => { switchAccount(a.id); setRec(localRecord(a.id)); setMenu(false); }} className="w-full px-4 py-2.5 text-left text-sm font-semibold hover:bg-slate-50 truncate">{a.name} <span className="text-slate-500">{a.batch}</span></button>)}
                  <button type="button" onClick={() => { setAdding(true); setMenu(false); }} className="w-full px-4 py-2.5 text-left text-sm hover:bg-slate-50 inline-flex items-center gap-2"><UserPlus className="w-4 h-4" />Add account</button>
                  <button type="button" onClick={() => { setEdit(true); setMenu(false); }} className="w-full px-4 py-2.5 text-left text-sm hover:bg-slate-50 inline-flex items-center gap-2"><Pencil className="w-4 h-4" />Edit profile</button>
                  <button type="button" onClick={() => { setMenu(false); leave(); }} className="w-full px-4 py-2.5 text-left text-sm text-red-700 hover:bg-slate-50 inline-flex items-center gap-2"><LogOut className="w-4 h-4" />Log out</button>
                </div>
              </>}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <Ring value={s.percent} />
            <div className="grid grid-cols-3 gap-3 flex-1 max-w-md">
              <div><div className="text-xl font-bold tabular-nums leading-tight">{s.done}<span className="text-sm font-semibold text-white/75">/{s.chapters}</span></div><div className="text-xs text-white/85">Chapters</div></div>
              <div><div className="text-xl font-bold tabular-nums leading-tight">{s.recalls}<span className="text-sm font-semibold text-white/75">/{s.recallsDue}</span></div><div className="text-xs text-white/85">Recalls</div></div>
              <div><div className="text-xl font-bold tabular-nums leading-tight inline-flex items-center gap-1"><Flame className="w-4 h-4 text-[#a8dc5c]" />{s.streak}</div><div className="text-xs text-white/85">Day streak</div></div>
            </div>
          </div>
        </div>
        <nav className="hidden md:block border-t border-white/15">
          <div className="max-w-6xl mx-auto px-4 flex gap-1">
            {TABS.map(({ id: t, name, icon: Icon }) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)} className={`h-12 px-4 inline-flex items-center gap-2 text-sm font-semibold border-b-[3px] ${tab === t ? 'border-[#8cc63f] text-white' : 'border-transparent text-white/80 hover:text-white'}`}><Icon className="w-4 h-4" />{name}</button>)}
          </div>
        </nav>
      </header>

      <main className="max-w-6xl mx-auto p-3 sm:p-4">
        {tab === 'today' && <Today rec={rec} save={save} stats={s} metas={metas} practice={practice} />}
        {tab === 'plan' && <Plan rec={rec} save={save} metas={metas} practice={practice} />}
        {tab === 'chapters' && <Chapters key={rec.stream} rec={rec} save={save} />}
        {tab === 'practice' && <PracticeList rec={rec} metas={metas} open={practice} />}
        {tab === 'progress' && <Progress rec={rec} save={save} stats={s} edit={() => setEdit(true)} leave={leave} />}
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ id: t, name, icon: Icon }) => <button key={t} type="button" aria-current={tab === t ? 'page' : undefined} onClick={() => { setTab(t); window.scrollTo({ top: 0 }); }} className={`h-16 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${tab === t ? 'text-[#0b4a72]' : 'text-slate-500'}`}><Icon className="w-5 h-5" strokeWidth={tab === t ? 2.5 : 2} />{name}</button>)}
      </nav>
    </div>
  );
}
