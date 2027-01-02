import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clock, FileText, PenLine } from 'lucide-react';
import { codeOf, Day, Item, lessonsOf, recallSlot, Row, showMinutes, StudentRecord, SUBJECT, subjectOf, titleOf } from '../../../../data/riseUp';
import type { Patch } from '../../../../services/riseUpService';

export type Save = (patch: Patch) => void;
export const NAVY = 'bg-[#0b4a72]';
export const CARD = 'bg-white rounded-2xl';
// 16 px: with smaller text an iPhone zooms into the field
export const INPUT = 'w-full h-12 px-3.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus:outline-none focus:border-[#0b4a72] focus:ring-2 focus:ring-[#0b4a72]/15';
export const PRIMARY = `${NAVY} text-white font-semibold rounded-xl h-12 px-5 active:brightness-90 disabled:opacity-40`;

// ---------- the back button of the phone closes the newest sheet or page first
// The browser history gets one step for each open one. A sheet that makes place for another one changes nothing there.
const open: (() => void)[] = [];
const step = () => Number(window.history.state?.riseUp) || 0;
let moving = false, timer = 0;
function settle() {
  if (moving) return;
  while (step() < open.length) window.history.pushState({ riseUp: step() + 1 }, '');
  if (step() > open.length) { moving = true; window.history.go(open.length - step()); }
}
const later = () => { window.clearTimeout(timer); timer = window.setTimeout(settle); };
if (typeof window !== 'undefined') window.addEventListener('popstate', () => {
  if (moving) moving = false; else while (open.length > step()) open.pop()!();
  later();
});
export function useBack(on: boolean, close: () => void) {
  const now = useRef(close);
  now.current = close;
  useEffect(() => {
    later(); // also takes away a step that was left by a reload
    if (!on) return;
    const mine = () => now.current();
    open.push(mine);
    return () => { const at = open.indexOf(mine); if (at >= 0) open.splice(at, 1); later(); };
  }, [on]);
}

/** A sheet from below on the phone, a window in the middle on a wide screen. Pull the handle down to close it. */
export function Sheet({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const [pull, setPull] = useState(0);
  const from = useRef<number | null>(null);
  useBack(true, close);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', esc);
    return () => { document.body.style.overflow = scroll; window.removeEventListener('keydown', esc); };
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end md:items-center md:justify-center animate-[ru-fade_.2s_ease-out] motion-reduce:animate-none" onClick={close}>
      <div
        role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={pull ? { transform: `translateY(${pull}px)` } : undefined}
        className="bg-white w-full md:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl px-4 pb-[max(20px,env(safe-area-inset-bottom))] animate-[ru-up_.25s_ease-out] motion-reduce:animate-none md:animate-none"
      >
        <div
          className="sticky top-0 bg-white pt-2.5 pb-2 z-10 touch-none cursor-grab md:cursor-auto"
          onPointerDown={(e) => { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (from.current !== null) setPull(Math.max(0, e.clientY - from.current)); }}
          onPointerUp={() => { if (pull > 70) close(); else setPull(0); from.current = null; }}
          onPointerCancel={() => { setPull(0); from.current = null; }}
        >
          <div className="w-9 h-1 rounded-full bg-slate-300 mx-auto mb-3 md:invisible" />
          <h2 className="text-lg font-bold leading-snug">{title}</h2>
        </div>
        {children}
        <button type="button" onClick={close} className="sr-only focus:not-sr-only">Close</button>
      </div>
    </div>
  );
}

export const Code = ({ chapter, className = '' }: { chapter: string; className?: string }) => (
  <span className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-bold tabular-nums whitespace-nowrap ${SUBJECT[subjectOf(chapter)]?.tag || 'bg-slate-100 text-slate-700'} ${className}`}>
    {chapter === 'LANG' ? 'LANG' : codeOf(chapter)}
  </span>
);

/** The round tick of a task, or the small square one of a recall. */
export const Box = ({ on, big }: { on: boolean; big?: boolean }) => (
  <span className={`shrink-0 grid place-items-center border-2 transition-colors ${big ? 'w-[26px] h-[26px] rounded-full' : 'w-[18px] h-[18px] rounded-[5px]'} ${on ? 'bg-[#5a9216] border-[#5a9216] text-white' : 'bg-white border-slate-400'}`}>
    {on && <Check className={big ? 'w-4 h-4' : 'w-3 h-3'} strokeWidth={3.5} />}
  </span>
);

const TIMES = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300];
const pill = (on: boolean) => `h-10 px-3 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${on ? 'bg-[#e3f0d3] text-[#3c650c]' : 'bg-slate-100 text-slate-700 active:bg-slate-200'}`;

/** Time, short note and questions of one row of the plan. */
export function RowTools({ id, row, save, name }: { id: string; row?: Row; save: Save; name: string }) {
  const min = Number(row?.min) || 0;
  return (
    <div className="flex flex-wrap gap-2">
      <label className={`${pill(min > 0)} relative cursor-pointer`}>
        <Clock className="w-4 h-4" />
        {min ? showMinutes(min) : 'Time'}
        <select
          aria-label={`Time for ${name}`} value={min || ''} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base"
          onChange={(e) => save({ [`rows/${id}/min`]: Number(e.target.value) || null })}
        >
          <option value="">–</option>
          {TIMES.map((t) => <option key={t} value={t}>{showMinutes(t)}</option>)}
        </select>
      </label>
      <button type="button" aria-pressed={!!row?.note} className={pill(!!row?.note)} onClick={() => save({ [`rows/${id}/note`]: row?.note ? null : true })}><FileText className="w-4 h-4" />Note</button>
      <button type="button" aria-pressed={!!row?.qs} className={pill(!!row?.qs)} onClick={() => save({ [`rows/${id}/qs`]: row?.qs ? null : true })}><PenLine className="w-4 h-4" />Questions</button>
    </div>
  );
}

/** One line to tick. A tap on the text opens time, note and questions; they also open when it is ticked. */
export function Task({ id, title, code, small, rec, save, when, extra, children }: {
  id: string; title: string; code?: string; small?: string; rec: StudentRecord; save: Save; when?: string; extra?: React.ReactNode; children?: React.ReactNode;
}) {
  const row = rec.rows?.[id];
  const on = !!row?.done;
  const [more, setMore] = useState(false);
  const facts = [Number(row?.min) ? showMinutes(Number(row!.min)) : '', row?.note ? 'Note' : '', row?.qs ? 'Questions' : ''].filter(Boolean).join(' · ');
  return (
    <div className="pl-1.5 pr-2">
      <div className="flex items-center min-h-14">
        <button type="button" aria-pressed={on} aria-label={`${title}: completed`} onClick={() => { save({ [`rows/${id}/done`]: on ? null : new Date().toISOString() }); if (!on) setMore(true); }} className="w-12 h-12 grid place-items-center shrink-0 rounded-full active:bg-slate-100"><Box on={on} big /></button>
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex-1 min-w-0 min-h-12 py-2 pl-1 flex items-center gap-2 text-left">
          <span className="min-w-0 flex-1">
            <span className={`block text-[15px] leading-snug font-semibold ${on ? 'text-slate-500' : 'text-slate-900'}`}>{code && <Code chapter={code} className="mr-1.5 align-[1px]" />}{title}</span>
            {(small || facts) && <span className="block text-xs leading-snug text-slate-500 mt-0.5">{small}{small && facts ? ' · ' : ''}{facts && <span className="font-semibold text-[#3c650c]">{facts}</span>}</span>}
          </span>
          {when && <span className="shrink-0 text-xs text-slate-500">{when}</span>}
          {!extra && <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${more ? 'rotate-180' : ''}`} />}
        </button>
        {extra}
      </div>
      {children}
      {more && <div className="pl-[52px] pb-3"><RowTools id={id} row={row} save={save} name={title} /></div>}
    </div>
  );
}

export const ItemRow = ({ item, rec, save, when }: { item: Item; rec: StudentRecord; save: Save; when?: string }) => (
  <Task id={item.id} title={titleOf(item.c)} code={item.c} small={item.n ? `Part ${item.p}: ${item.n}` : lessonsOf(item.c)} rec={rec} save={save} when={when} />
);

/** One recall box of a day. */
export function Recall({ day, chapter, rec, save }: { day: Day; chapter: string; rec: StudentRecord; save: Save }) {
  const slot = recallSlot(rec.stream, day.d, chapter);
  const on = !!rec.recalls?.[chapter]?.[slot];
  return (
    <button
      type="button" aria-pressed={on} title={titleOf(chapter)} onClick={() => save({ [`recalls/${chapter}/${slot}`]: on ? null : new Date().toISOString() })}
      className={`h-10 pl-2.5 pr-3 rounded-full inline-flex items-center gap-2 text-[13px] font-semibold tabular-nums ${on ? 'bg-[#e3f0d3] text-[#3c650c]' : 'bg-slate-100 text-slate-800 active:bg-slate-200'}`}
    >
      <Box on={on} />{codeOf(chapter)}
    </button>
  );
}

/** Text of a question: what stands between two ` is program code. */
export function QuestionText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={`whitespace-pre-line ${className}`}>
      {text.split('`').map((part, n) => n % 2 === 0 ? part : part.includes('\n')
        ? <code key={n} className="block whitespace-pre overflow-x-auto font-mono text-[13px] leading-relaxed bg-slate-100 rounded-lg px-3 py-2 my-1.5">{part}</code>
        : <code key={n} className="font-mono text-[0.92em] bg-slate-100 rounded px-1 py-0.5">{part}</code>)}
    </span>
  );
}

export function Ring({ value, size = 64, color = '#8cc63f' }: { value: number; size?: number; color?: string }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid place-items-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={5} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} />}
      </svg>
      <span className="text-[13px] font-bold tabular-nums">{value}%</span>
    </span>
  );
}
