import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import { Check, Clock, FileText, ListChecks, PenLine } from 'lucide-react';
import { codeOf, Day, Item, lessonsOf, recallSlot, Row, showMinutes, StudentRecord, SUBJECT, subjectOf, titleOf } from '../../../../data/riseUp';
import { formulaOf, partsOfText, plainOf } from '../../../../data/riseUpMath';
import type { Patch } from '../../../../services/riseUpService';

export type Save = (patch: Patch) => void;
export const NAVY = 'bg-[#0b4a72]';
export const CARD = 'bg-white rounded-[20px]';
/** The head of every table. */
export const THEAD = `${NAVY} text-white text-[12.5px] font-semibold`;
/** The colour of a result: green from 75 %, amber from 50 %, red below. */
export const heat = (percent: number | null) => (percent === null ? 'text-slate-400' : percent >= 75 ? 'bg-[#dcefc4] text-[#2f5107]' : percent >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-800');
export const subjectHex = (chapter: string) => SUBJECT[subjectOf(chapter)]?.hex || '#475569';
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

/** Changes the page with a soft change-over: what has the same `viewTransitionName` before and after glides to its new place. */
export function morph(change: () => void) {
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) change();
  else doc.startViewTransition(() => flushSync(change));
}

/** A box that grows and shrinks softly with what is in it. */
export function Grow({ children }: { children: React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const watch = new ResizeObserver(() => setHeight(inner.current?.offsetHeight));
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return <div style={{ height }} className="overflow-hidden rounded-[inherit] transition-[height] duration-[250ms] ease-out motion-reduce:transition-none"><div ref={inner}>{children}</div></div>;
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

/** Subject and number of a chapter as a small coloured tag. */
export const Code = ({ chapter, className = '' }: { chapter: string; className?: string }) => (
  <span style={{ background: subjectHex(chapter) }} className={`inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-bold text-white tabular-nums whitespace-nowrap ${className}`}>{chapter === 'LANG' ? 'LANG' : codeOf(chapter)}</span>
);
/** The same as a tile at the start of a row. */
export const Tile = ({ chapter, children, done }: { chapter?: string; children?: React.ReactNode; done?: boolean }) => {
  const [subject, n] = (chapter || '').split('_');
  return (
    <span style={chapter ? { background: subjectHex(chapter) } : undefined} className={`w-11 h-11 rounded-[13px] shrink-0 grid place-items-center content-center text-white transition-opacity ${chapter ? '' : NAVY} ${done ? 'opacity-45' : ''}`}>
      {chapter ? <><span className={`font-bold leading-none ${n ? 'text-[10px] opacity-90' : 'text-[11px]'}`}>{subject}</span>{n && <span className="ru-fig mt-[3px] text-[17px] leading-none font-bold">{n}</span>}</> : children}
    </span>
  );
};

/** The round tick of a task, or the small square one of a recall. */
export const Box = ({ on, big }: { on: boolean; big?: boolean }) => (
  <span className={`shrink-0 grid place-items-center border-2 transition-colors duration-200 ${big ? 'w-7 h-7 rounded-full' : 'w-[18px] h-[18px] rounded-[5px]'} ${on ? 'bg-[#5a9216] border-[#5a9216] text-white' : 'bg-white border-slate-400'}`}>
    {on && <Check className={`${big ? 'w-4 h-4' : 'w-3 h-3'} animate-[ru-tick_.3s_cubic-bezier(.2,.9,.25,1.4)] motion-reduce:animate-none`} strokeWidth={3.5} />}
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
export function Task({ id, title, code, tile, small, rec, save, when, extra, children }: {
  id: string; title: string; code?: string; tile?: React.ReactNode; small?: string; rec: StudentRecord; save: Save; when?: string; extra?: React.ReactNode; children?: React.ReactNode;
}) {
  const row = rec.rows?.[id];
  const on = !!row?.done;
  const [more, setMore] = useState(false);
  const facts = [Number(row?.min) ? showMinutes(Number(row!.min)) : '', row?.note ? 'Note' : '', row?.qs ? 'Questions' : ''].filter(Boolean).join(' · ');
  const line = [small, when].filter(Boolean).join(' · ');
  return (
    <div className="pl-3 pr-1">
      <div className="flex items-center min-h-[64px]">
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex-1 min-w-0 min-h-12 py-2 flex items-center gap-3 text-left">
          <Tile chapter={code} done={on}>{tile ?? <ListChecks className="w-5 h-5" />}</Tile>
          <span className="min-w-0 flex-1">
            <span className={`block text-[15px] leading-snug font-semibold ${on ? 'text-slate-500' : 'text-slate-900'}`}>{title}</span>
            {(line || facts) && <span className="block text-[12.5px] leading-snug text-slate-500 mt-0.5">{line}{line && facts ? ' · ' : ''}{facts && <span className="font-semibold text-[#3c650c]">{facts}</span>}</span>}
          </span>
        </button>
        {extra}
        <button type="button" aria-pressed={on} aria-label={`${title}: completed`} onClick={() => { save({ [`rows/${id}/done`]: on ? null : new Date().toISOString() }); if (!on) setMore(true); }} className="w-12 h-12 grid place-items-center shrink-0 rounded-full active:bg-slate-100"><Box on={on} big /></button>
      </div>
      {children}
      {more && <div className="pl-14 pb-3 animate-[ru-rise_.2s_ease-out] motion-reduce:animate-none"><RowTools id={id} row={row} save={save} name={title} /></div>}
    </div>
  );
}

export const ItemRow = ({ item, rec, save, when }: { item: Item; rec: StudentRecord; save: Save; when?: string }) => (
  <Task id={item.id} title={titleOf(item.c)} code={item.c} small={item.n ? `Part ${item.p}: ${item.n}` : lessonsOf(item.c)} rec={rec} save={save} when={when} />
);

/** One recall box of a day: in the colour of the subject, filled when it is done. */
export function Recall({ day, chapter, rec, save }: { day: Day; chapter: string; rec: StudentRecord; save: Save }) {
  const slot = recallSlot(rec.stream, day.d, chapter);
  const on = !!rec.recalls?.[chapter]?.[slot];
  const hex = subjectHex(chapter);
  return (
    <button
      type="button" aria-pressed={on} title={titleOf(chapter)} onClick={() => save({ [`recalls/${chapter}/${slot}`]: on ? null : new Date().toISOString() })}
      style={on ? { background: hex, color: '#fff' } : { background: `${hex}17`, color: hex }}
      className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-[13px] font-bold tabular-nums transition-[background-color,color,transform] duration-200 active:scale-95"
    >
      {on && <Check className="w-3.5 h-3.5 animate-[ru-tick_.3s_cubic-bezier(.2,.9,.25,1.4)] motion-reduce:animate-none" strokeWidth={3.5} />}{codeOf(chapter)}
    </button>
  );
}

// ---------- formulas: MathJax is loaded by index.html. On a slow network the normal text stays until it is there.
type MathJaxPage = { startup?: { promise?: Promise<unknown>; document: { clear(): void; updateDocument(): void } }; tex2chtml(tex: string, how: object): HTMLElement; tex2chtmlPromise(tex: string, how: object): Promise<HTMLElement> };
const mathJax = () => (window as unknown as { MathJax: MathJaxPage }).MathJax;
const showStyles = () => { const d = mathJax().startup!.document; d.clear(); d.updateDocument(); };
let drawn = false, waiting: Promise<void> | null = null;
/** Done when MathJax and its letters are here: without the letters a formula would be an empty space. */
const mathReady = () => (waiting ??= new Promise<void>((ok) => {
  let pause = 250;
  const look = async () => {
    const start = mathJax()?.startup?.promise;
    try {
      if (!start) throw new Error('not here yet');
      await start;
      mathJax().tex2chtml('x^2=\\mathrm{a}\\dfrac{1}{2}', {});
      showStyles();
      const faces = ['16px MJXZERO', '16px MJXTEX', 'italic 16px MJXTEX-I'];
      const here = await Promise.all(faces.map((f) => document.fonts.load(f)));
      if (here.some((f) => !f.length)) throw new Error('letters missing');
      drawn = true; ok();
    } catch { pause = Math.min(4000, pause * 1.5); setTimeout(look, pause); }
  };
  look();
}));

/** A text with formulas between two $. The normal text is shown until all of its formulas are drawn, and read aloud always. */
function MathText({ text }: { text: string }) {
  const [ready, setReady] = useState(drawn);
  const [bad, setBad] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const plain = plainOf(text);
  useEffect(() => { if (ready) return; let here = true; mathReady().then(() => here && setReady(true)); return () => { here = false; }; }, [ready]);
  useLayoutEffect(() => {
    const target = box.current;
    if (!ready || !target) return;
    try {
      const px = parseFloat(getComputedStyle(target).fontSize) || 16;
      target.replaceChildren(...partsOfText(text).map((part, n) => {
        if (n % 2 === 0) return document.createTextNode(part);
        const node = mathJax().tex2chtml(part, { display: false, em: px, ex: px * 0.5, containerWidth: 10000 });
        if (node.querySelector('mjx-merror')) throw new Error('not a formula');
        node.querySelector('mjx-assistive-mml')?.remove();
        node.removeAttribute('tabindex');
        return node;
      }));
      showStyles();
      setBad(false);
    } catch { setBad(true); }
  }, [ready, text]);
  return ready && !bad ? <><span ref={box} aria-hidden="true" className="ru-math" /><span className="sr-only">{plain}</span></> : <>{plain}</>;
}

/** Text of a question: what stands between two ` is program code. `question` finds the formulas of a built-in question. */
export function QuestionText({ text, question, className = '' }: { text: string; question?: string; className?: string }) {
  const math = text.includes('`') ? undefined : formulaOf(question ?? text, text);
  return (
    <span className={`ru-text whitespace-pre-line ${className}`}>
      {math ? <MathText key={math} text={math} /> : text.split('`').map((part, n) => n % 2 === 0 ? part : part.includes('\n')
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
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} className="transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none" />}
      </svg>
      <span className={`ru-fig font-bold ${size < 50 ? 'text-xs' : 'text-sm'}`}>{value}%</span>
    </span>
  );
}
