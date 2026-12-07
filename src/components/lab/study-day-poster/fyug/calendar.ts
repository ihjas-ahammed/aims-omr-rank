import type { SubjectKey } from './fyugData';

// Source: "Academic Calendar for Continuous Internal Assessment" — Department of Physics,
// Sullamussalam Science College, BSc Physics (Honours) Sixth Semester. All 36 entries.

export type EventKind = 'classes' | 'lab' | 'assignment' | 'openbook' | 'exam' | 'seminar';

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  classes: 'Flag',
  lab: 'Flask',
  assignment: 'Clipboard',
  openbook: 'Open book',
  exam: 'Exam paper',
  seminar: 'Presentation'
};

export interface CalendarEvent {
  date: string; // YYYY-MM-DD
  subject?: SubjectKey; // omitted for college-wide events ("All Courses" / classes conclude)
  event: string;
  note?: string;
  kind: EventKind;
}

const ev = (
  date: string,
  subject: SubjectKey | undefined,
  event: string,
  kind: EventKind,
  note?: string
): CalendarEvent => ({ date, subject, event, kind, note });

const CALENDAR: CalendarEvent[] = [
  // November 2026
  ev('2026-11-09', undefined, 'Classes Commence', 'classes', 'All Courses'),
  ev('2026-11-26', 'thermo', 'Lab Exercise', 'lab'),
  // December 2026
  ev('2026-12-01', 'thermo', 'Practical Examination', 'lab'),
  ev('2026-12-02', 'thermo', 'Practical Examination', 'lab'),
  ev('2026-12-08', 'electronics', 'Assignment-1 Submission', 'assignment'),
  ev('2026-12-11', 'nano', 'Assignment-1 Submission', 'assignment'),
  ev('2026-12-14', 'nuclear', 'Open Book Assessment-1', 'openbook'),
  ev('2026-12-16', 'electrical', 'Assignment-1 Submission', 'assignment'),
  ev('2026-12-17', 'opto', 'Assignment-1 Submission', 'assignment'),
  ev('2026-12-28', 'thermo', 'Open Book Assessment-1', 'openbook'),
  ev('2026-12-30', 'electronics', 'Lab Exercise', 'lab'),
  // January 2027
  ev('2027-01-04', 'electronics', 'Practical Examination', 'lab'),
  ev('2027-01-05', 'electronics', 'Practical Examination', 'lab'),
  ev('2027-01-08', 'nano', 'Assignment-2 Submission', 'assignment'),
  ev('2027-01-11', 'opto', 'Assignment-2 Submission', 'assignment'),
  ev('2027-01-15', 'nuclear', 'Open Book Assessment-2', 'openbook'),
  ev('2027-01-19', 'thermo', 'Midsemester Examination', 'exam', 'Internal Test'),
  ev('2027-01-20', 'electronics', 'Midsemester Examination', 'exam', 'Internal Test'),
  ev('2027-01-21', 'nuclear', 'Midsemester Examination', 'exam', 'Internal Test'),
  ev('2027-01-22', 'nano', 'Midsemester Examination', 'exam', 'Internal Test'),
  ev('2027-01-25', 'opto', 'Midsemester Examination', 'exam', 'Internal Test'),
  ev('2027-01-27', 'electrical', 'Midsemester Examination', 'exam', 'Internal Test'),
  // February 2027
  ev('2027-02-01', 'thermo', 'Open Book Assessment-2', 'openbook'),
  ev('2027-02-04', 'electronics', 'Assignment-2 Submission', 'assignment'),
  ev('2027-02-05', 'nano', 'Assignment-3 Submission', 'assignment'),
  ev('2027-02-08', 'nuclear', 'Mini-Project / Seminar', 'seminar', 'Open-Ended Module'),
  ev('2027-02-09', 'nano', 'Mini-Project / Seminar', 'seminar', 'Open-Ended Module'),
  ev('2027-02-10', 'opto', 'Mini-Project / Seminar', 'seminar', 'Open-Ended Module'),
  ev('2027-02-11', 'electrical', 'Mini-Project / Seminar', 'seminar', 'Open-Ended Module'),
  ev('2027-02-12', 'nuclear', 'Open Book Assessment-3', 'openbook'),
  ev('2027-02-12', 'opto', 'Assignment-3 Submission', 'assignment'),
  ev('2027-02-15', 'nano', 'Assignment-4 Submission', 'assignment'),
  ev('2027-02-16', 'electrical', 'Assignment-2 Submission', 'assignment'),
  ev('2027-02-17', 'opto', 'Assignment-4 Submission', 'assignment'),
  ev('2027-02-19', 'nuclear', 'Open Book Assessment-4', 'openbook'),
  ev('2027-02-19', undefined, 'Classes Conclude On', 'classes')
];

export const calendarDateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type SavedEvent = CalendarEvent & { id: string };
export type EventOverrides = Record<string, CalendarEvent | { deleted: true }>;

export const DEFAULT_EVENTS = Object.fromEntries(
  CALENDAR.map((event) => [`default-${event.date}-${event.subject ?? 'all'}`, event])
);

export function resolveEvents(overrides: EventOverrides): SavedEvent[] {
  return Object.entries({ ...DEFAULT_EVENTS, ...overrides })
    .flatMap(([id, event]) => ('deleted' in event ? [] : [{ ...event, id }]))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

// Use the selected poster date for its footer.
export function eventsForPoster(date: Date, calendar: CalendarEvent[]) {
  const key = calendarDateKey(date);
  const firstDate = calendar.find((event) => event.date >= key)?.date;
  const nextDate = calendar.find((event) => firstDate && event.date > firstDate)?.date;
  return {
    events: calendar.filter((event) => event.date === firstDate),
    then: calendar.filter((event) => event.date === nextDate),
    isNext: firstDate !== key
  };
}

// Whole days from one date to a later YYYY-MM-DD key (1 = the next day).
export const daysUntil = (from: Date, key: string): number => {
  const to = new Date(key + 'T00:00:00');
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((to.getTime() - start.getTime()) / 86400000);
};
