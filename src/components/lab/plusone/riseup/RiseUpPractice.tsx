import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Grid3X3, Loader2, Lock, RotateCcw, X } from 'lucide-react';
import { Attempt, showDate, StudentRecord, SUBJECT, today, WEEKS } from '../../../../data/riseUp';
import { draftOf, fits, keepDraft, loadSet, mark, Metas, openDay, practicePatch, Question, setKey } from '../../../../services/riseUpService';
import { CARD, NAVY, PRIMARY, QuestionText, Save, Sheet } from './parts';

const LETTERS = 'ABCD';
const bubble = (state: 'off' | 'on' | 'right' | 'wrong') =>
  `grid place-items-center rounded-full border-2 font-bold ${{
    off: 'border-slate-400 text-slate-600 bg-white',
    on: 'border-[#0b4a72] bg-[#0b4a72] text-white',
    right: 'border-[#4d7f10] bg-[#4d7f10] text-white',
    wrong: 'border-red-600 bg-red-600 text-white',
  }[state]}`;
const WIDE = '(min-width: 1024px)';
function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const m = matchMedia(WIDE), tell = () => setWide(m.matches); m.addEventListener('change', tell); return () => m.removeEventListener('change', tell); }, []);
  return wide;
}
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export function PracticeList({ rec, metas, open }: { rec: StudentRecord; metas: Metas; open: (week: number) => void }) {
  const now = today();
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {WEEKS.map((week) => {
        const key = setKey(rec.stream, week);
        const day = openDay(metas, key);
        const closed = day > now;
        const done = rec.practice?.[`w${week}`];
        return (
          <button
            key={week} type="button" disabled={closed} onClick={() => open(week)}
            className={`${CARD} px-4 h-20 flex items-center gap-3.5 text-left ${closed ? '' : 'active:bg-slate-50'}`}
          >
            <span className={`w-12 h-12 rounded-full grid place-items-center shrink-0 text-lg font-bold ${closed ? 'bg-slate-100 text-slate-500' : done ? 'bg-[#5a9216] text-white' : `${NAVY} text-white`}`}>
              {closed ? <Lock className="w-5 h-5" /> : week}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-900">Week {week}</span>
              <span className="block text-sm text-slate-500">{closed ? showDate(day, { weekday: 'short', day: 'numeric', month: 'short' }) : `${metas[key]?.n ?? 30} questions`}</span>
            </span>
            {done && <span className="text-right shrink-0"><span className="block text-xl font-bold tabular-nums text-slate-900">{done.got}</span><span className="block text-xs text-slate-500 tabular-nums">of {done.total}</span></span>}
          </button>
        );
      })}
    </div>
  );
}

function OmrSheet({ list, a, shown, pick, go }: { list: Question[]; a: Record<string, number>; shown: boolean; pick: (q: Question, n: number) => void; go: (n: number) => void }) {
  return (
    <div className="columns-2 gap-4 [column-rule:1px_solid_#e2e8f0]">
      {list.map((q, n) => (
        <div key={q.id} className="break-inside-avoid flex items-center gap-1 py-[3px]">
          <button type="button" onClick={() => go(n)} className="w-7 h-7 text-xs font-bold text-slate-600 tabular-nums hover:text-[#0b4a72]" aria-label={`Go to question ${n + 1}`}>{n + 1}</button>
          {LETTERS.split('').map((letter, o) => {
            const mine = a[q.id] === o;
            const state = shown ? (q.a === o && mine ? 'right' : mine ? 'wrong' : 'off') : mine ? 'on' : 'off';
            return (
              <button
                key={letter} type="button" disabled={shown || !q.o[o]} aria-label={`Question ${n + 1}, ${letter}`} aria-pressed={mine} onClick={() => pick(q, o)}
                className={`w-7 h-7 text-[11px] ${bubble(state)} ${!q.o[o] ? 'invisible' : ''} ${shown && q.a === o && !mine ? '!border-[#4d7f10] !text-[#3c650c]' : ''}`}
              >{letter}</button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export default function RiseUpPractice({ rec, week, metas, save, close }: { rec: StudentRecord; week: number; metas: Metas; save: Save; close: () => void }) {
  const key = setKey(rec.stream, week);
  const meta = metas[key];
  const [list, setList] = useState<Question[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [a, setA] = useState<Record<string, number>>(() => draftOf(rec.id, key).a);
  const [again, setAgain] = useState(() => Object.keys(draftOf(rec.id, key).a).length > 0);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [at, setAt] = useState(0); // the question on the screen of a phone
  const wide = useWide();
  const sec = useRef(draftOf(rec.id, key).sec);
  const [, tick] = useState(0);
  const cards = useRef<Record<number, HTMLElement | null>>({});

  const load = () => { setFailed(false); loadSet(key, meta).then(setList).catch(() => setFailed(true)); };
  useEffect(load, [key, meta?.rev]);

  const result = rec.practice?.[`w${week}`];
  const attempt: Attempt | null = list && fits(list, result) ? (result!.last && fits(list, result!.last) ? result!.last : result!) : null;
  const shown = !!attempt && !again;
  const answers = shown ? attempt!.a : a;
  const count = list ? list.filter((q) => a[q.id] !== undefined).length : 0;
  const score = useMemo(() => (shown && list ? mark(list, answers, meta) : null), [shown, list, answers, meta]);

  useEffect(() => {
    if (!list || shown) return;
    const timer = setInterval(() => { if (document.hidden) return; sec.current++; tick((n) => n + 1); if (sec.current % 5 === 0) keepDraft(rec.id, key, { a, sec: sec.current }); }, 1000);
    return () => clearInterval(timer);
  }, [list, shown, a]);

  const pick = (q: Question, o: number) => {
    const next = { ...a };
    if (next[q.id] === o) delete next[q.id]; else next[q.id] = o;
    setA(next);
    keepDraft(rec.id, key, { a: next, sec: sec.current });
  };
  const go = (n: number) => { setSheet(false); setOnlyWrong(false); setAt(n); if (!wide && !shown) return; setTimeout(() => cards.current[n]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
  const submit = () => {
    if (!list || !count) return;
    if (count < list.length && !window.confirm(`${list.length - count} not answered. Submit?`)) return;
    const mine = Object.fromEntries(list.filter((q) => a[q.id] !== undefined).map((q) => [q.id, a[q.id]]));
    save(practicePatch(rec, week, list, mine, sec.current, meta));
    keepDraft(rec.id, key, null);
    setA({}); sec.current = 0; setAgain(false); setSheet(false); setAt(0);
    window.scrollTo({ top: 0 });
  };
  const restart = () => { setAt(0); setA({}); sec.current = 0; setAgain(true); setOnlyWrong(false); window.scrollTo({ top: 0 }); };

  const single = !wide && !shown; // a phone shows one question at a time, and all of them afterwards
  const last = !!list && at >= list.length - 1;
  const rows = (list || []).map((q, n) => ({ q, n })).filter(({ q, n }) => (single ? n === at : !onlyWrong || answers[q.id] !== q.a));

  return (
    <div className={`min-h-dvh text-slate-900 pb-28 lg:pb-10 touch-manipulation ${single ? 'bg-white' : 'bg-slate-100'}`}>
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-14 px-3 flex items-center gap-2">
          <button type="button" onClick={close} className="w-11 h-11 -ml-1 grid place-items-center rounded-full hover:bg-slate-100" aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-bold text-[#0b4a72] flex-1 truncate">Week {week}{single && list && <span className="ml-2 font-semibold text-slate-500 tabular-nums">{at + 1} / {list.length}</span>}</h1>
          {list && !shown && <span className="text-sm font-semibold tabular-nums">{clock(sec.current)}</span>}
          {shown && <button type="button" onClick={restart} className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-semibold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Try again</button>}
        </div>
        {list && !shown && <div role="progressbar" aria-label="Answered" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={count} className="h-1.5 bg-slate-100"><div className="h-full bg-[#8cc63f] origin-left transition-transform duration-200 motion-reduce:transition-none" style={{ transform: `scaleX(${count / list.length})` }} /></div>}
      </header>

      {!list && <div className="grid place-items-center py-32 text-slate-500">{failed
        ? <button type="button" onClick={load} className={`h-11 px-5 rounded-xl ${NAVY} text-white font-semibold`}>No connection. Try again</button>
        : <Loader2 className="w-7 h-7 animate-spin" aria-label="Loading" />}</div>}

      {list && (
        <div className="max-w-6xl mx-auto p-3 sm:p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_368px] lg:gap-4 lg:items-start">
          <main className="space-y-3 min-w-0">
            {score && (
              <section className={`${CARD} p-3.5 sm:p-5 flex items-center gap-x-3 sm:gap-x-6`}>
                <div className="whitespace-nowrap"><span className="text-3xl sm:text-4xl font-bold tabular-nums">{score.got}</span><span className="text-slate-500 font-semibold"> / {score.total}</span></div>
                <div className="flex flex-wrap gap-x-2.5 sm:gap-x-4 text-[13px] sm:text-sm font-semibold">
                  <span className="text-[#3c650c]">{score.right} right</span>
                  <span className="text-red-700">{score.wrong} wrong</span>
                  <span className="text-slate-500">{list.length - score.right - score.wrong} blank</span>
                </div>
                <button type="button" aria-pressed={onlyWrong} onClick={() => setOnlyWrong(!onlyWrong)} className={`ml-auto h-11 px-3 rounded-xl border text-sm font-semibold ${onlyWrong ? `${NAVY} text-white border-transparent` : 'border-slate-300 bg-white'}`}>Mistakes</button>
              </section>
            )}
            {rows.map(({ q, n }, i) => (
              <React.Fragment key={q.id}>
                {(i === 0 || rows[i - 1].q.s !== q.s) && SUBJECT[q.s] && <h2 className={`pt-1 px-1 text-sm font-bold text-[#0b4a72] ${single ? 'w-full max-w-2xl mx-auto' : ''}`}>{SUBJECT[q.s].name}</h2>}
                <section ref={(el) => { cards.current[n] = el; }} className={single ? 'px-1 w-full max-w-2xl mx-auto' : `${CARD} p-3.5 sm:p-4 scroll-mt-16`}>
                  <div className="flex gap-2.5">
                    {!single && <span className="font-bold text-[#0b4a72] tabular-nums w-6 shrink-0">{n + 1}</span>}
                    <div className={`min-w-0 flex-1 leading-relaxed ${single ? 'text-lg font-semibold' : 'font-medium'}`}><QuestionText text={q.q} /></div>
                  </div>
                  {q.img && <img src={q.img} alt="" className="mt-3 max-h-80 max-w-full rounded-lg border border-slate-200 mx-auto" />}
                  <div className={single ? 'mt-5 grid gap-2.5' : `mt-3 grid gap-2 sm:grid-cols-2 ${q.o.every((o) => o.length <= 11) ? 'grid-cols-2' : ''}`}>
                    {q.o.map((text, o) => {
                      if (!text) return null;
                      const mine = answers[q.id] === o;
                      const right = shown && q.a === o;
                      const state = shown ? (right ? 'right' : mine ? 'wrong' : 'off') : mine ? 'on' : 'off';
                      return (
                        <button
                          key={o} type="button" disabled={shown} aria-pressed={mine} onClick={() => pick(q, o)}
                          className={`${single ? 'min-h-[60px] px-3.5 text-base border-2 active:bg-slate-50' : 'min-h-12 px-2.5 text-[15px] border'} py-2 rounded-2xl flex items-center gap-3 text-left ${right ? 'bg-[#eef6e2] border-[#a9cf7c]' : shown && mine ? 'bg-red-50 border-red-300' : mine ? 'bg-[#e6eff6] border-[#0b4a72]' : 'border-slate-200'}`}
                        >
                          <span className={`w-8 h-8 text-sm shrink-0 ${bubble(state)}`}>{LETTERS[o]}</span>
                          <QuestionText text={text} className="min-w-0 flex-1 break-words" />
                          {right && mine && <Check className="w-5 h-5 text-[#4d7f10] shrink-0" aria-label="Right" />}
                          {shown && mine && !right && <X className="w-5 h-5 text-red-600 shrink-0" aria-label="Wrong" />}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </React.Fragment>
            ))}
            {!rows.length && <div className={`${CARD} p-10 text-center font-semibold text-slate-600`}>No mistakes</div>}
          </main>

          <aside className={`${CARD} p-4 hidden lg:block sticky top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto`}>
            <OmrSheet list={list} a={answers} shown={shown} pick={pick} go={go} />
            {!shown && <button type="button" disabled={!count} onClick={submit} className={`mt-4 w-full h-11 rounded-xl ${NAVY} text-white font-semibold disabled:opacity-40`}>Submit {count} / {list.length}</button>}
          </aside>

          <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 p-3 pb-[max(12px,env(safe-area-inset-bottom))] flex gap-2">
            <button type="button" onClick={() => setSheet(true)} className="h-12 px-4 rounded-xl bg-slate-100 font-semibold inline-flex items-center gap-2"><Grid3X3 className="w-5 h-5" />OMR</button>
            {shown ? <button type="button" onClick={close} className={`flex-1 ${PRIMARY}`}>Done</button> : <>
              <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)} className="w-12 h-12 rounded-xl bg-slate-100 grid place-items-center disabled:opacity-40" aria-label="Previous question"><ArrowLeft className="w-5 h-5" /></button>
              {last
                ? <button type="button" disabled={!count} onClick={submit} className={`flex-1 ${PRIMARY}`}>Submit {count} / {list.length}</button>
                : <button type="button" onClick={() => setAt(at + 1)} className={`flex-1 inline-flex items-center justify-center gap-2 ${PRIMARY}`}>Next<ArrowRight className="w-5 h-5" /></button>}
            </>}
          </div>
          {sheet && !wide && (
            <Sheet title="OMR" close={() => setSheet(false)}>
              <div className="max-w-md mx-auto"><OmrSheet list={list} a={answers} shown={shown} pick={pick} go={go} /></div>
              {!shown && <button type="button" disabled={!count} onClick={submit} className={`mt-4 w-full ${PRIMARY}`}>Submit {count} / {list.length}</button>}
            </Sheet>
          )}
        </div>
      )}
    </div>
  );
}
