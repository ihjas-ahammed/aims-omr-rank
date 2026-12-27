export interface InspireSession {
  id: string;
  title: string;
  date: string; // yyyy-mm-dd, '' when not known
  className: string; // "X th"
  medium: string; // "Malayalam Medium"
  subject: string;
  code: string; // teacher code without brackets
  chapter: string; // "1", "1 & 2"
  time: string; // "5.30 pm – 8.30 pm"
}

export const DEFAULT_SESSIONS: InspireSession[] = [
  {
    id: 'night-camp-2026-12-28-malayalam-maths',
    title: 'NIGHT CAMP',
    date: '2026-12-28',
    className: 'X th',
    medium: 'Malayalam Medium',
    subject: 'MATHS',
    code: 'SHF',
    chapter: '1',
    time: '5.30 pm – 8.30 pm'
  },
  {
    id: 'night-camp-2026-12-28-english-chemistry',
    title: 'NIGHT CAMP',
    date: '2026-12-28',
    className: 'X th',
    medium: 'English Medium',
    subject: 'CHEMISTRY',
    code: 'SHM',
    chapter: '1 & 2',
    time: '5.30 pm – 8.30 pm'
  }
];

const newId = () => `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const blankSession = (from?: InspireSession): InspireSession => ({
  id: newId(),
  title: from?.title ?? 'NIGHT CAMP',
  date: from?.date ?? '',
  className: from?.className ?? 'X th',
  medium: from?.medium ?? '',
  subject: '',
  code: '',
  chapter: '',
  time: from?.time ?? ''
});

const WHATSAPP_HEAD = /^\s*\[[^\]]*\]\s*[^:\n]{1,40}:\s*/;
const TITLE_LINE = /camp|time\s*table/i;
const DATE = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})\b/;
const TIME = /\d\s*(?:am|pm)\b/i;
const CLASS = /^((?:[ivx]+|\d{1,2})\s*(?:th|st|nd|rd)?)\b\s*(.*medium.*)$/i;

const tidyRange = (s: string) => s.trim().replace(/\s*(?:-|–|—|\bto\b)\s*/gi, ' – ');
const tidyList = (s: string) =>
  s
    .trim()
    .replace(/\s*(?:&|\band\b)\s*/gi, ' & ')
    .replace(/\s*,\s*/g, ', ');

/** Turns the timetable messages, as they are written in WhatsApp, into sessions. */
export function parseSessions(text: string): InspireSession[] {
  const out: InspireSession[] = [];
  let cur: InspireSession | null = null;

  for (const raw of text.split(/\r?\n/)) {
    if (WHATSAPP_HEAD.test(raw)) cur = null;
    const line = raw.replace(WHATSAPP_HEAD, '').replace(/[*_]/g, '').trim();
    if (!line) continue;

    // A title after a filled card starts the next one.
    if (!cur || (TITLE_LINE.test(line) && (cur.subject || cur.time))) {
      cur = { ...blankSession(), title: '', className: '', medium: '' };
      out.push(cur);
    }

    const date = DATE.exec(line);
    const cls = CLASS.exec(line);
    const chapter = /^ch(?:apter|\.)?s?\s*[-–:.]*\s*(.+)$/i.exec(line);
    if (date) {
      const year = date[3].length === 2 ? `20${date[3]}` : date[3];
      cur.date = `${year}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}`;
    } else if (TIME.test(line)) {
      cur.time = tidyRange(line);
    } else if (TITLE_LINE.test(line)) {
      cur.title = line.replace(/time\s*table/i, '').trim().toUpperCase() || 'TIME TABLE';
    } else if (cls) {
      cur.className = cls[1].trim();
      cur.medium = cls[2].trim();
    } else if (chapter && /\d/.test(chapter[1])) {
      cur.chapter = tidyList(chapter[1]);
    } else if (!cur.subject) {
      const m = /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(line);
      cur.subject = (m?.[1] ?? line).trim().toUpperCase();
      cur.code = (m?.[2] ?? '').trim();
    }
  }

  const found = out.filter((s) => s.subject);
  // Messages sent together are for the same day; often only one of them has the date.
  const shared = found.find((s) => s.date)?.date ?? '';
  return found.map((s) => ({ ...s, title: s.title || 'TIME TABLE', date: s.date || shared }));
}

const KEY = 'inspire-timetables-v1';

export function loadSessions(): InspireSession[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {
    /* unreadable copy: start from the built-in cards */
  }
  return DEFAULT_SESSIONS;
}

export function saveSessions(sessions: InspireSession[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sessions));
  } catch {
    /* private mode or full storage: the cards still work until the page closes */
  }
}

export const fileNameFor = (s: InspireSession) =>
  ['inspire', s.title, s.date.split('-').reverse().join('-'), s.medium.replace(/\s*medium/i, ''), s.subject]
    .filter(Boolean)
    .join('-')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-') + '.png';
