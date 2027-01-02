// Rise Up (Plus One, 4 January to 30 March 2027): types and sums of the study plan.
// The plan itself is in riseUpPlan.ts, the built-in practice questions in riseUpQuestions.ts.
import { CHAPTERS, PLAN } from './riseUpPlan';

export type Stream = 'bio' | 'cs';
export const STREAMS: Stream[] = ['bio', 'cs'];
export const STREAM_NAME: Record<Stream, string> = { bio: 'Biology', cs: 'Computer Science' };
export const BATCHES = ['A1', 'A2', 'A3'];

export interface Chapter { t: string; s?: number; u?: string } // title, score in the scheme of work, lessons
export interface Item { id: string; c: string; p?: number; n?: string } // chapter "PHY_3", part, what the part holds
export interface Day {
  d: string;
  k: 'study' | 'mixed' | 'exam' | 'model' | 'final' | 'full' | 'public';
  i?: Item[]; // chapters to study
  r?: string[]; // chapters to recall
  t?: string; // subject of a full revision or a public exam
  h?: string; // time of a public exam
}

export interface Row { done?: string; min?: number; note?: boolean; qs?: boolean }
export interface Score { got?: number; total?: number; sub?: string }
export interface Attempt { a: Record<string, number>; got: number; right: number; wrong: number; total: number; at: string; sec?: number }
export interface PracticeResult extends Attempt { tries?: number; last?: Attempt }
export interface StudentRecord {
  id: string; // admission number; n_A1_NAME for a student who is not in the class list
  name: string;
  batch: string;
  stream: Stream;
  place?: string;
  goal?: string;
  passion?: string;
  createdAt?: string;
  updatedAt?: string;
  rows?: Record<string, Row>;
  recalls?: Record<string, Record<string, string>>; // PHY_3 -> r1 | r2 | r3 -> time
  level?: Record<string, 'E' | 'M' | 'H'>;
  exams?: Record<string, Score>; // w1 … w6, and m_0215 … for the model exams
  own?: Record<string, string>; // own plan of a day
  topics?: Record<string, string>; // important topics of a subject
  practice?: Record<string, PracticeResult>;
  active?: Record<string, boolean>; // days with work, for the streak
}

export const SUBJECT: Record<string, { name: string; tag: string; bar: string }> = {
  PHY: { name: 'Physics', tag: 'bg-blue-50 text-blue-800', bar: 'bg-blue-600' },
  CHE: { name: 'Chemistry', tag: 'bg-violet-50 text-violet-800', bar: 'bg-violet-600' },
  MAT: { name: 'Maths', tag: 'bg-amber-50 text-amber-900', bar: 'bg-amber-500' },
  BOT: { name: 'Botany', tag: 'bg-green-50 text-green-800', bar: 'bg-green-600' },
  ZOO: { name: 'Zoology', tag: 'bg-rose-50 text-rose-800', bar: 'bg-rose-600' },
  CS: { name: 'Computer Science', tag: 'bg-cyan-50 text-cyan-900', bar: 'bg-cyan-600' },
  ENG: { name: 'English', tag: 'bg-slate-100 text-slate-700', bar: 'bg-slate-500' },
  LANG: { name: 'Second Language', tag: 'bg-slate-100 text-slate-700', bar: 'bg-slate-400' },
};
const SUBJECTS: Record<Stream, string[]> = {
  bio: ['PHY', 'CHE', 'MAT', 'BOT', 'ZOO', 'ENG'],
  cs: ['PHY', 'CHE', 'MAT', 'CS', 'ENG'],
};
const OF_NAME: Record<string, string[]> = {
  Physics: ['PHY'], Chemistry: ['CHE'], Maths: ['MAT'], English: ['ENG'], Biology: ['BOT', 'ZOO'], 'Computer Science': ['CS'],
};

export const asStream = (s: unknown): Stream => (s === 'cs' ? 'cs' : 'bio');
export const subjectsOf = (stream: Stream) => SUBJECTS[stream];
export const chaptersOf = (subject: string) => CHAPTERS[subject] || [];
export const subjectOf = (chapter: string) => chapter.split('_')[0];
export const codeOf = (chapter: string) => chapter.replace('_', ' ');
export const titleOf = (chapter: string) => {
  if (chapter === 'LANG') return 'Second language revision';
  const [subject, n] = chapter.split('_');
  return CHAPTERS[subject]?.[Number(n) - 1]?.t || chapter;
};
export const lessonsOf = (chapter: string) => {
  const [subject, n] = chapter.split('_');
  return CHAPTERS[subject]?.[Number(n) - 1]?.u;
};

// ---------- dates
export const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => isoOf(new Date());
const dateOf = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const daysBetween = (from: string, to: string) => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / 86400000);
export const showDate = (iso: string, style: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  dateOf(iso).toLocaleDateString('en-GB', style);

// ---------- the plan
export const planOf = (stream: Stream) => PLAN[stream];
export const START = PLAN.bio[0].d;
export const WEEKS = [1, 2, 3, 4, 5, 6];
export const daysOfWeek = (stream: Stream, week: number) => PLAN[stream].slice((week - 1) * 7, week * 7);
/** The seven days around a date; before the start the first week, after the end the last one. */
export const weekAround = (stream: Stream, iso: string) => {
  const at = Math.floor(daysBetween(START, iso) / 7) * 7;
  const from = Math.min(Math.max(0, at), Math.floor((PLAN[stream].length - 1) / 7) * 7);
  return PLAN[stream].slice(from, from + 7);
};
export const weekOf = (iso: string) => Math.min(6, Math.max(1, Math.floor(daysBetween(START, iso) / 7) + 1));
export const saturdayOf = (week: number) => PLAN.bio[(week - 1) * 7 + 5].d;
export const sundayOf = (week: number) => PLAN.bio[(week - 1) * 7 + 6].d;
export const publicExams = (stream: Stream) => PLAN[stream].filter((day) => day.k === 'public');
/** The row with time, note and questions of a day without chapters of its own. */
export const rowOfDay = (day: Day) => `day_${day.d.slice(5).replace('-', '')}`;
export const modelKey = (day: Day) => `m_${day.d.slice(5).replace('-', '')}`;

/** The chapters of a full revision day, the hard ones first. */
export const weakFirst = (day: Day, rec: StudentRecord) => {
  const order = { H: 0, M: 1, E: 3 };
  return (OF_NAME[day.t || ''] || [])
    .flatMap((s) => chaptersOf(s).map((_, n) => `${s}_${n + 1}`))
    .map((c, n) => ({ c, n, w: rec.level?.[c] ? order[rec.level[c]] : 2 }))
    .sort((a, b) => a.w - b.w || a.n - b.n)
    .map(({ c }) => c);
};

// Which of the three recalls a box in the plan is: the first one of a chapter in the plan is r1, and so on.
const slots: Partial<Record<Stream, Record<string, string>>> = {};
export const recallSlot = (stream: Stream, day: string, chapter: string) => {
  if (!slots[stream]) {
    const seen: Record<string, number> = {};
    const found: Record<string, string> = {};
    for (const d of PLAN[stream]) for (const c of d.r || []) found[`${d.d}|${c}`] = `r${(seen[c] = (seen[c] || 0) + 1)}`;
    slots[stream] = found;
  }
  return slots[stream]![`${day}|${chapter}`];
};

const itemsOfChapter: Partial<Record<Stream, Record<string, Item[]>>> = {};
export const partsOf = (stream: Stream, chapter: string) => {
  if (!itemsOfChapter[stream]) {
    const all: Record<string, Item[]> = {};
    for (const d of PLAN[stream]) for (const i of d.i || []) (all[i.c] ||= []).push(i);
    itemsOfChapter[stream] = all;
  }
  return itemsOfChapter[stream]![chapter] || [];
};
export const chapterDone = (rec: StudentRecord, chapter: string) => {
  const parts = partsOf(asStream(rec.stream), chapter);
  return parts.length > 0 && parts.every((i) => rec.rows?.[i.id]?.done);
};

// ---------- sums
export interface Stats {
  chapters: number; done: number; percent: number;
  late: { day: Day; item: Item }[];
  lateRecalls: { day: Day; chapter: string; slot: string }[];
  recalls: number; recallsDue: number;
  streak: number; minutes: number;
  todayDone: number; todayAll: number;
}

export function statsOf(rec: StudentRecord, now = today()): Stats {
  const stream = asStream(rec.stream);
  const all = subjectsOf(stream).flatMap((s) => chaptersOf(s).map((_, n) => `${s}_${n + 1}`));
  const done = all.filter((c) => chapterDone(rec, c)).length;
  const late: Stats['late'] = [];
  const lateRecalls: Stats['lateRecalls'] = [];
  let recallsDue = 0, recalls = 0, todayDone = 0, todayAll = 0;
  for (const day of PLAN[stream]) {
    for (const item of day.i || []) {
      const ok = !!rec.rows?.[item.id]?.done;
      if (day.d < now && !ok) late.push({ day, item });
      if (day.d === now) { todayAll++; if (ok) todayDone++; }
    }
    for (const chapter of day.r || []) {
      const slot = recallSlot(stream, day.d, chapter);
      const ok = !!rec.recalls?.[chapter]?.[slot];
      if (ok && day.d <= now) recalls++;
      if (day.d <= now) recallsDue++;
      if (day.d < now && !ok) lateRecalls.push({ day, chapter, slot });
      if (day.d === now) { todayAll++; if (ok) todayDone++; }
    }
  }
  return {
    chapters: all.length, done, percent: Math.round((done / all.length) * 100), late, lateRecalls, recalls, recallsDue,
    streak: streakOf(rec, now), minutes: Object.values(rec.rows || {}).reduce((n, r) => n + (Number(r?.min) || 0), 0), todayDone, todayAll,
  };
}

/** How far one day is: all of its chapters, recalls and its own row. */
export function dayDone(rec: StudentRecord, day: Day) {
  const stream = asStream(rec.stream);
  const marks = [
    ...(day.i || []).map((i) => !!rec.rows?.[i.id]?.done),
    ...(day.r || []).map((c) => !!rec.recalls?.[c]?.[recallSlot(stream, day.d, c)]),
    ...(['mixed', 'model', 'final', 'full'].includes(day.k) ? [!!rec.rows?.[rowOfDay(day)]?.done] : []),
  ];
  return { done: marks.filter(Boolean).length, all: marks.length };
}

/** Days in a row with work. Today counts when there is work already; without it the row is not broken yet. */
export function streakOf(rec: StudentRecord, now = today()) {
  const day = dateOf(now);
  if (!rec.active?.[now]) day.setDate(day.getDate() - 1);
  let n = 0;
  while (rec.active?.[isoOf(day)]) { n++; day.setDate(day.getDate() - 1); }
  return n;
}

/** Chapters (or parts) finished in a week, and how many the week has. */
export const weekDone = (rec: StudentRecord, week: number) => {
  const items = daysOfWeek(asStream(rec.stream), week).flatMap((d) => d.i || []);
  return { done: items.filter((i) => rec.rows?.[i.id]?.done).length, all: items.length };
};
export const minutesOf = (rec: StudentRecord, subject: string) =>
  Object.entries(rec.rows || {}).reduce((n, [id, r]) => n + (subjectOf(id) === subject ? Number(r?.min) || 0 : 0), 0);
export const showMinutes = (min: number) => {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} m` : ''}` : `${m} m`;
};
export const percentOf = (s?: { got?: number; total?: number }) =>
  s && s.total && s.got !== undefined && s.got !== null ? Math.round((s.got / s.total) * 100) : null;
