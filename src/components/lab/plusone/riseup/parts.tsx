import React from 'react';
import { Check, Clock, FileText, PenLine } from 'lucide-react';
import { codeOf, Day, Item, lessonsOf, recallSlot, Row, showMinutes, StudentRecord, SUBJECT, subjectOf, titleOf } from '../../../../data/riseUp';
import type { Patch } from '../../../../services/riseUpService';

export type Save = (patch: Patch) => void;
export const NAVY = 'bg-[#0b4a72]';
export const CARD = 'bg-white border border-slate-200 rounded-2xl';
export const INPUT = 'w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[15px] text-slate-900 focus:outline-none focus:border-[#0b4a72] focus:ring-2 focus:ring-[#0b4a72]/15';

export const Code = ({ chapter, className = '' }: { chapter: string; className?: string }) => (
  <span className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums whitespace-nowrap ${SUBJECT[subjectOf(chapter)]?.tag || 'bg-slate-100 text-slate-700'} ${className}`}>
    {chapter === 'LANG' ? 'LANG' : codeOf(chapter)}
  </span>
);

export const Box = ({ on, big }: { on: boolean; big?: boolean }) => (
  <span className={`shrink-0 grid place-items-center rounded-md border-2 ${big ? 'w-6 h-6' : 'w-[18px] h-[18px] rounded-[5px]'} ${on ? 'bg-[#5a9216] border-[#5a9216] text-white' : 'bg-white border-slate-400'}`}>
    {on && <Check className={big ? 'w-4 h-4' : 'w-3 h-3'} strokeWidth={3.5} />}
  </span>
);

const TIMES = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300];
const PILL = 'h-9 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap';
const pill = (on: boolean) => `${PILL} ${on ? 'bg-[#e8f3da] border-[#a9cf7c] text-[#3c650c]' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'}`;

/** Time, short note and questions of one row of the plan. */
export function RowTools({ id, row, save, name }: { id: string; row?: Row; save: Save; name: string }) {
  const min = Number(row?.min) || 0;
  return (
    <div className="flex flex-wrap gap-1.5">
      <label className={`${pill(min > 0)} relative cursor-pointer`}>
        <Clock className="w-3.5 h-3.5" />
        {min ? showMinutes(min) : 'Time'}
        <select
          aria-label={`Time for ${name}`} value={min || ''} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          onChange={(e) => save({ [`rows/${id}/min`]: Number(e.target.value) || null })}
        >
          <option value="">–</option>
          {TIMES.map((t) => <option key={t} value={t}>{showMinutes(t)}</option>)}
        </select>
      </label>
      <button type="button" aria-pressed={!!row?.note} className={pill(!!row?.note)} onClick={() => save({ [`rows/${id}/note`]: row?.note ? null : true })}>
        <FileText className="w-3.5 h-3.5" />Short note
      </button>
      <button type="button" aria-pressed={!!row?.qs} className={pill(!!row?.qs)} onClick={() => save({ [`rows/${id}/qs`]: row?.qs ? null : true })}>
        <PenLine className="w-3.5 h-3.5" />Questions
      </button>
    </div>
  );
}

/** One chapter of a day; with `when` (its day) as a short line for the Pending list. */
export function ItemRow({ item, rec, save, when }: { item: Item; rec: StudentRecord; save: Save; when?: string }) {
  const row = rec.rows?.[item.id];
  const on = !!row?.done;
  const name = titleOf(item.c);
  const small = item.n || lessonsOf(item.c);
  return (
    <div className={when ? 'px-3 py-1.5' : 'px-3 py-2.5'}>
      <button type="button" aria-pressed={on} onClick={() => save({ [`rows/${item.id}/done`]: on ? null : new Date().toISOString() })} className="w-full min-h-10 flex items-center gap-3 text-left">
        <Box on={on} big />
        <span className="min-w-0 flex-1">
          <span className={`block text-[15px] leading-snug font-semibold ${on ? 'text-slate-500' : 'text-slate-900'}`}>
            <Code chapter={item.c} className="mr-1.5 align-[1px]" />{name}
          </span>
          {small && <span className="block text-xs text-slate-500 mt-0.5">{item.p ? `Part ${item.p}: ` : ''}{small}</span>}
        </span>
        {when && <span className="shrink-0 text-xs font-semibold text-slate-500">{when}</span>}
      </button>
      {!when && <div className="mt-2 pl-9"><RowTools id={item.id} row={row} save={save} name={name} /></div>}
    </div>
  );
}

/** The recall boxes of a day. */
export function Recalls({ day, rec, save, chapters }: { day: Day; rec: StudentRecord; save: Save; chapters?: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(chapters || day.r || []).map((c) => {
        const slot = recallSlot(rec.stream, day.d, c);
        const on = !!rec.recalls?.[c]?.[slot];
        return (
          <button
            key={c} type="button" aria-pressed={on} title={titleOf(c)}
            onClick={() => save({ [`recalls/${c}/${slot}`]: on ? null : new Date().toISOString() })}
            className={`h-9 pl-2 pr-2.5 rounded-lg border inline-flex items-center gap-1.5 text-[13px] font-semibold ${on ? 'bg-white border-[#a9cf7c] text-slate-500' : 'bg-white border-slate-300 text-slate-800'}`}
          >
            <Box on={on} />{codeOf(c)}
          </button>
        );
      })}
    </div>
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
  const r = size / 2 - 5, c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid place-items-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={6} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} />}
      </svg>
      <span className="text-sm font-bold tabular-nums">{value}%</span>
    </span>
  );
}
