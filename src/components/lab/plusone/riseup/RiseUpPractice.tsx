import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Grid3X3, Loader2, Lock, RotateCcw, X } from 'lucide-react';
import { Attempt, showDate, StudentRecord, SUBJECT, today, WEEKS } from '../../../../data/riseUp';
import { draftOf, fits, keepDraft, loadSet, mark, Metas, openDay, practicePatch, Question, setKey } from '../../../../services/riseUpService';
import { CARD, NAVY, QuestionText, Save } from './parts';

const LETTERS = 'ABCD';
const bubble = (state: 'off' | 'on' | 'right' | 'wrong') =>
  `grid place-items-center rounded-full border-2 font-bold ${{
    off: 'border-slate-400 text-slate-600 bg-white',
    on: 'border-[#0b4a72] bg-[#0b4a72] text-white',
    right: 'border-[#4d7f10] bg-[#4d7f10] text-white',
    wrong: 'border-red-600 bg-red-600 text-white',
  }[state]}`;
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
            className={`${CARD} p-4 flex items-center gap-4 text-left ${closed ? '' : 'hover:border-[#0b4a72]'}`}
          >
            <span className={`w-14 h-14 rounded-xl grid place-items-center shrink-0 ${closed ? 'bg-slate-100 text-slate-500' : `${NAVY} text-white`}`}>
              {closed ? <Lock className="w-5 h-5" /> : <span className="text-center leading-none"><span className="block text-[10px] font-semibold mb-1">WEEK</span><span className="text-xl font-bold">{week}</span></span>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-slate-900">{closed ? `Week ${week}` : 'Mixed practice'}</span>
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
  const go = (n: number) => { setSheet(false); setOnlyWrong(false); setTimeout(() => cards.current[n]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };
  const submit = () => {
    if (!list || !count) return;
    if (count < list.length && !window.confirm(`${list.length - count} not answered. Submit?`)) return;
    const mine = Object.fromEntries(list.filter((q) => a[q.id] !== undefined).map((q) => [q.id, a[q.id]]));
    save(practicePatch(rec, week, list, mine, sec.current, meta));
    keepDraft(rec.id, key, null);
    setA({}); sec.current = 0; setAgain(false); setSheet(false);
    window.scrollTo({ top: 0 });
  };
  const restart = () => { setA({}); sec.current = 0; setAgain(true); setOnlyWrong(false); window.scrollTo({ top: 0 }); };

  const rows = (list || []).map((q, n) => ({ q, n })).filter(({ q }) => !onlyWrong || answers[q.id] !== q.a);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-24 lg:pb-10">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-14 px-3 flex items-center gap-2">
          <button type="button" onClick={close} className="w-10 h-10 grid place-items-center rounded-lg hover:bg-slate-100" aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-bold text-[#0b4a72] flex-1 truncate">Week {week} practice</h1>
          {list && !shown && <span className="text-sm font-semibold tabular-nums">{clock(sec.current)}</span>}
          {shown && <button type="button" onClick={restart} className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-sm font-semibold inline-flex items-center gap-1.5"><RotateCcw className="w-4 h-4" />Try again</button>}
        </div>
      </header>

      {!list && <div className="grid place-items-center py-32 text-slate-500">{failed
        ? <button type="button" onClick={load} className={`h-11 px-5 rounded-xl ${NAVY} text-white font-semibold`}>No connection. Try again</button>
        : <Loader2 className="w-7 h-7 animate-spin" aria-label="Loading" />}</div>}

      {list && (
        <div className="max-w-6xl mx-auto p-3 sm:p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_368px] lg:gap-4 lg:items-start">
          <main className="space-y-3 min-w-0">
            {score && (
              <section className={`${CARD} p-4 sm:p-5 flex flex-wrap items-center gap-x-6 gap-y-3`}>
                <div><span className="text-4xl font-bold tabular-nums">{score.got}</span><span className="text-slate-500 font-semibold"> / {score.total}</span></div>
                <div className="flex gap-4 text-sm font-semibold">
                  <span className="text-[#3c650c]">{score.right} right</span>
                  <span className="text-red-700">{score.wrong} wrong</span>
                  <span className="text-slate-500">{list.length - score.right - score.wrong} blank</span>
                </div>
                <button type="button" aria-pressed={onlyWrong} onClick={() => setOnlyWrong(!onlyWrong)} className={`ml-auto h-9 px-3 rounded-lg border text-sm font-semibold ${onlyWrong ? `${NAVY} text-white border-transparent` : 'border-slate-300 bg-white'}`}>Mistakes</button>
              </section>
            )}
            {rows.map(({ q, n }, at) => (
              <React.Fragment key={q.id}>
                {(at === 0 || rows[at - 1].q.s !== q.s) && SUBJECT[q.s] && <h2 className="pt-2 px-1 text-sm font-bold text-[#0b4a72]">{SUBJECT[q.s].name}</h2>}
                <section ref={(el) => { cards.current[n] = el; }} className={`${CARD} p-3.5 sm:p-4 scroll-mt-16`}>
                  <div className="flex gap-2.5">
                    <span className="font-bold text-[#0b4a72] tabular-nums w-6 shrink-0">{n + 1}</span>
                    <div className="min-w-0 flex-1 font-medium leading-relaxed"><QuestionText text={q.q} /></div>
                  </div>
                  {q.img && <img src={q.img} alt="" className="mt-3 max-h-80 max-w-full rounded-lg border border-slate-200 mx-auto" />}
                  <div className={`mt-3 grid gap-2 sm:grid-cols-2 ${q.o.every((o) => o.length <= 11) ? 'grid-cols-2' : ''}`}>
                    {q.o.map((text, o) => {
                      if (!text) return null;
                      const mine = answers[q.id] === o;
                      const right = shown && q.a === o;
                      const state = shown ? (right ? 'right' : mine ? 'wrong' : 'off') : mine ? 'on' : 'off';
                      return (
                        <button
                          key={o} type="button" disabled={shown} aria-pressed={mine} onClick={() => pick(q, o)}
                          className={`min-h-12 px-2.5 py-2 rounded-xl border flex items-center gap-3 text-left text-[15px] ${right ? 'bg-[#eef6e2] border-[#a9cf7c]' : shown && mine ? 'bg-red-50 border-red-300' : mine ? 'bg-[#e6eff6] border-[#0b4a72]' : 'border-slate-200'}`}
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
            <button type="button" onClick={() => setSheet(true)} className="h-11 px-4 rounded-xl border border-slate-300 font-semibold inline-flex items-center gap-2"><Grid3X3 className="w-4 h-4" />OMR</button>
            {shown
              ? <button type="button" onClick={close} className={`flex-1 h-11 rounded-xl ${NAVY} text-white font-semibold`}>Done</button>
              : <button type="button" disabled={!count} onClick={submit} className={`flex-1 h-11 rounded-xl ${NAVY} text-white font-semibold disabled:opacity-40`}>Submit {count} / {list.length}</button>}
          </div>
          {sheet && (
            <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/50 flex items-end" onClick={() => setSheet(false)}>
              <div role="dialog" aria-label="OMR sheet" className="bg-white w-full max-h-[85vh] overflow-y-auto rounded-t-3xl p-4 pb-8" onClick={(e) => e.stopPropagation()}>
                <div className="flex justify-end"><button type="button" onClick={() => setSheet(false)} className="w-10 h-10 grid place-items-center" aria-label="Close"><X className="w-5 h-5" /></button></div>
                <div className="max-w-md mx-auto"><OmrSheet list={list} a={answers} shown={shown} pick={pick} go={go} /></div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
