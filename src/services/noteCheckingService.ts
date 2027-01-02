import { rtdb, getTeacherMappingsData, getTimetablesDataset } from './firebaseService';
import { ref, get, set, update } from 'firebase/database';

export interface AttendanceStudent {
  enrollNumber: string;
  name: string;
  batch: string;
}

export interface NoteChapterEntry {
  done: boolean;
  at: string;
  // Chapter notes checked but not complete (e.g. submitted late after leave). Never set together with `done`.
  partial?: boolean;
}

export type NoteProgressMap = Record<string, NoteChapterEntry>;

export const NOTE_BATCHES = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3'];

const PROGRESS_ROOT = 'note_checking';

let cachedStudents: AttendanceStudent[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 1000; // 1-minute cache to avoid re-downloading student rosters on re-renders

export async function fetchAttendanceStudents(forceRefresh = false): Promise<AttendanceStudent[]> {
  if (!rtdb) throw new Error('Firebase is not configured');

  if (!forceRefresh && cachedStudents && Date.now() - cacheTimestamp < CACHE_TTL_MS) {
    return cachedStudents;
  }

  const map = new Map<string, AttendanceStudent>();

  // 1. Primary source: attendance/by_student (contains registered students with name, department, enroll_number)
  try {
    let raw: any = null;
    try {
      const snap = await get(ref(rtdb, 'attendance/by_student'));
      raw = snap.val();
    } catch (sdkErr) {
      console.warn('RTDB SDK get(attendance/by_student) failed, trying REST fallback:', sdkErr);
    }

    if (!raw) {
      try {
        const res = await fetch(
          'https://aims-plus-evaluation-default-rtdb.asia-southeast1.firebasedatabase.app/attendance/by_student.json'
        );
        if (res.ok) {
          raw = await res.json();
        }
      } catch (restErr) {
        console.warn('REST fallback for attendance/by_student failed:', restErr);
      }
    }

    if (raw && typeof raw === 'object') {
      Object.entries(raw).forEach(([key, val]: [string, any]) => {
        if (!val) return;
        const name = String(val.name || '').trim();
        const batch = String(val.department || '').trim().toUpperCase();
        const enrollNumber = String(val.enroll_number || key).trim();
        if (name && NOTE_BATCHES.includes(batch) && enrollNumber) {
          map.set(enrollNumber, {
            enrollNumber,
            name: name.toUpperCase(),
            batch
          });
        }
      });
    }
  } catch (err) {
    console.warn('Failed to fetch from attendance/by_student:', err);
  }

  // 2. Fallback / supplement: attendance/users (in case users node contains student names)
  try {
    const snap = await get(ref(rtdb, 'attendance/users'));
    const raw = snap.val();
    if (raw) {
      const list: any[] = Array.isArray(raw) ? raw : Object.values(raw);
      list.forEach(u => {
        if (!u || u.enabled === 0) return;
        const name = String(u.name || '').trim();
        const batch = String(u.department || '').trim().toUpperCase();
        const enrollNumber = String(u.enroll_number || '').trim();
        if (name && NOTE_BATCHES.includes(batch) && enrollNumber && !map.has(enrollNumber)) {
          map.set(enrollNumber, {
            enrollNumber,
            name: name.toUpperCase(),
            batch
          });
        }
      });
    }
  } catch (err) {
    console.warn('Failed to fetch from attendance/users:', err);
  }

  // 3. Fallback / supplement: existing records under note_checking
  try {
    let raw: any = null;
    try {
      const snap = await get(ref(rtdb, PROGRESS_ROOT));
      raw = snap.val();
    } catch (sdkErr) {
      console.warn('RTDB SDK get(note_checking) failed, trying REST fallback:', sdkErr);
    }

    if (!raw) {
      try {
        const res = await fetch(
          `https://aims-plus-evaluation-default-rtdb.asia-southeast1.firebasedatabase.app/${PROGRESS_ROOT}.json`
        );
        if (res.ok) {
          raw = await res.json();
        }
      } catch (restErr) {
        console.warn('REST fallback for note_checking failed:', restErr);
      }
    }

    if (raw && typeof raw === 'object') {
      Object.entries(raw).forEach(([id, val]: [string, any]) => {
        if (!val) return;
        const name = String(val.name || '').trim();
        const batch = String(val.batch || '').trim().toUpperCase();
        if (name && NOTE_BATCHES.includes(batch) && !map.has(id)) {
          map.set(id, {
            enrollNumber: id,
            name: name.toUpperCase(),
            batch
          });
        }
      });
    }
  } catch (err) {
    console.warn('Failed to fetch from note_checking:', err);
  }

  const result = Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  cachedStudents = result;
  cacheTimestamp = Date.now();
  return result;
}

export async function fetchNoteProgress(enrollNumber: string): Promise<NoteProgressMap> {
  if (!rtdb) return {};
  const snap = await get(ref(rtdb, `${PROGRESS_ROOT}/${enrollNumber}/chapters`));
  return (snap.val() as NoteProgressMap) || {};
}

export interface NoteSummary {
  count: number;
  lastTick: string | null; // ISO time of the most recent completed chapter
}

// Done-count and latest tick per student, for the list badges and sorting.
export async function fetchAllNoteSummaries(): Promise<Record<string, NoteSummary>> {
  if (!rtdb) return {};
  let raw: any = null;
  try {
    const snap = await get(ref(rtdb, PROGRESS_ROOT));
    raw = snap.val();
  } catch (sdkErr) {
    console.warn('RTDB SDK get(note_checking) failed, trying REST fallback:', sdkErr);
  }

  if (!raw) {
    try {
      const res = await fetch(
        `https://aims-plus-evaluation-default-rtdb.asia-southeast1.firebasedatabase.app/${PROGRESS_ROOT}.json`
      );
      if (res.ok) {
        raw = await res.json();
      }
    } catch (restErr) {
      console.warn('REST fallback for note_checking summaries failed:', restErr);
    }
  }

  raw = raw || {};
  const out: Record<string, NoteSummary> = {};
  Object.keys(raw).forEach(id => {
    const done = Object.values<any>(raw[id]?.chapters || {}).filter(c => c?.done);
    const lastTick = done.reduce<string | null>((m, c) => (!m || c.at > m ? c.at : m), null);
    out[id] = { count: done.length, lastTick };
  });
  return out;
}

// Every student's chapter ticks, keyed by enroll number (for the batch print matrix).
export async function fetchAllNoteChapters(): Promise<Record<string, NoteProgressMap>> {
  if (!rtdb) return {};
  let raw: any = null;
  try {
    const snap = await get(ref(rtdb, PROGRESS_ROOT));
    raw = snap.val();
  } catch (sdkErr) {
    console.warn('RTDB SDK get(note_checking) failed, trying REST fallback:', sdkErr);
  }

  if (!raw) {
    try {
      const res = await fetch(
        `https://aims-plus-evaluation-default-rtdb.asia-southeast1.firebasedatabase.app/${PROGRESS_ROOT}.json`
      );
      if (res.ok) {
        raw = await res.json();
      }
    } catch (restErr) {
      console.warn('REST fallback for note_checking chapters failed:', restErr);
    }
  }

  raw = raw || {};
  const out: Record<string, NoteProgressMap> = {};
  Object.keys(raw).forEach(id => {
    out[id] = raw[id]?.chapters || {};
  });
  return out;
}

export async function setChapterDone(
  student: AttendanceStudent,
  chapterId: string,
  done: boolean
): Promise<void> {
  if (!rtdb) throw new Error('Firebase is not configured');
  const now = new Date().toISOString();
  const base = `${PROGRESS_ROOT}/${student.enrollNumber}`;
  await update(ref(rtdb), {
    [`${base}/name`]: student.name,
    [`${base}/batch`]: student.batch,
    [`${base}/updatedAt`]: now,
    [`${base}/chapters/${chapterId}`]: { done, at: now }
  });
}

// Marks (or clears) a chapter as partially checked. A partial chapter is not done, so it still counts as incomplete.
export async function setChapterPartial(
  student: AttendanceStudent,
  chapterId: string,
  partial: boolean
): Promise<void> {
  if (!rtdb) throw new Error('Firebase is not configured');
  const now = new Date().toISOString();
  const base = `${PROGRESS_ROOT}/${student.enrollNumber}`;
  await update(ref(rtdb), {
    [`${base}/name`]: student.name,
    [`${base}/batch`]: student.batch,
    [`${base}/updatedAt`]: now,
    [`${base}/chapters/${chapterId}`]: partial ? { done: false, partial: true, at: now } : { done: false, at: now }
  });
}

export async function setManyChaptersDone(
  student: AttendanceStudent,
  chapterIds: string[],
  done: boolean
): Promise<void> {
  if (!rtdb) throw new Error('Firebase is not configured');
  const now = new Date().toISOString();
  const base = `${PROGRESS_ROOT}/${student.enrollNumber}`;
  const patch: Record<string, unknown> = {
    [`${base}/name`]: student.name,
    [`${base}/batch`]: student.batch,
    [`${base}/updatedAt`]: now
  };
  chapterIds.forEach(id => {
    patch[`${base}/chapters/${id}`] = { done, at: now };
  });
  await update(ref(rtdb), patch);
}

// Per-batch settings live outside `note_checking` so they never show up as students.
const CONFIG_ROOT = 'note_checking_config';

export interface NoteBatchConfig {
  idealEnroll?: string;
}

export async function fetchNoteConfig(): Promise<Record<string, NoteBatchConfig>> {
  if (!rtdb) return {};
  const snap = await get(ref(rtdb, CONFIG_ROOT));
  return (snap.val() as Record<string, NoteBatchConfig>) || {};
}

// The ideal student is a complete student of the batch; their ticks define the chapters the class should have done.
export async function setIdealStudent(batch: string, enrollNumber: string | null): Promise<void> {
  if (!rtdb) throw new Error('Firebase is not configured');
  await set(ref(rtdb, `${CONFIG_ROOT}/${batch}`), enrollNumber ? { idealEnroll: enrollNumber } : null);
}

// "Leave notes verified": one tick per student per calendar day, stored by day so a day's list is a single small read.
const LEAVE_ROOT = 'note_leave_verified';

export interface LeaveVerifiedEntry {
  at: string;
  name: string;
  batch: string;
  // Teacher code -> time of the tick. Missing: the notes of all teachers were seen.
  teachers?: Record<string, string>;
}

export async function fetchLeaveVerified(day: string): Promise<Record<string, LeaveVerifiedEntry>> {
  if (!rtdb) return {};
  const snap = await get(ref(rtdb, `${LEAVE_ROOT}/${day}`));
  return (snap.val() as Record<string, LeaveVerifiedEntry>) || {};
}

export async function setLeaveVerified(student: AttendanceStudent, day: string, entry: LeaveVerifiedEntry | null): Promise<void> {
  if (!rtdb) throw new Error('Firebase is not configured');
  await set(ref(rtdb, `${LEAVE_ROOT}/${day}/${student.enrollNumber}`), entry);
}

// The teachers that a class had on a day: note_leave_teachers/{day}/{batch} = ["ARJ", "MF"]
const TEACHERS_ROOT = 'note_leave_teachers';

export async function fetchLeaveTeachers(day: string): Promise<Record<string, string[]>> {
  if (!rtdb) return {};
  const snap = await get(ref(rtdb, `${TEACHERS_ROOT}/${day}`));
  return Object.fromEntries(Object.entries(snap.val() || {}).map(([batch, codes]) => [batch, Object.values(codes as Record<string, string>)]));
}

export async function setLeaveTeachers(day: string, batch: string, codes: string[]): Promise<void> {
  if (!rtdb) throw new Error('Firebase is not configured');
  await set(ref(rtdb, `${TEACHERS_ROOT}/${day}/${batch}`), codes.length ? codes : null);
}

export interface TeacherCodes {
  byDay: Record<string, string[]>;      // "2026-12-26|A1", from the timetable
  byBatch: Record<string, string[]>;    // from the teacher log and all timetables
  all: string[];
}

// A code is also a key in Firebase, which allows no . # $ / [ ]
export const cleanCode = (text: unknown) => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

let teacherCodes: Promise<TeacherCodes> | null = null;

export function fetchTeacherCodes(): Promise<TeacherCodes> {
  teacherCodes ||= (async () => {
    // Firestore can take very long on a bad line. The teacher log alone is enough to go on.
    const soon = <T,>(answer: Promise<T>, otherwise: T) =>
      Promise.race([answer.catch(() => otherwise), new Promise<T>(done => setTimeout(done, 4000, otherwise))]);
    const [logs, timetables, mappings] = await Promise.all([
      rtdb ? get(ref(rtdb, 'teacher_logs')).then(s => s.val() || {}).catch(() => ({})) : {},
      soon(getTimetablesDataset(), { days: [] as any[] }),
      soon(getTeacherMappingsData(), {} as Record<string, string>)
    ]);
    const byDay: Record<string, string[]> = {};
    const byBatch: Record<string, string[]> = {};
    const add = (to: Record<string, string[]>, key: string, text: unknown) => {
      String(text || '').split(/[^A-Za-z0-9]+/).map(cleanCode).filter(Boolean).forEach(code => {
        if (!(to[key] ||= []).includes(code)) to[key].push(code);
      });
    };
    Object.values<any>(logs).forEach(log => {
      add(byBatch, log.batch, log.lastTeacher);
      Object.values<any>(log.subtopics || {}).forEach(s => s?.completed && add(byBatch, log.batch, s.teacherName));
    });
    timetables.days.forEach(d => (d?.classes || []).forEach((c: any) => (c?.subjects || []).forEach((s: any) => {
      add(byDay, `${d.isoDate}|${c.class_name}`, s?.teacher_code);
      add(byBatch, c.class_name, s?.teacher_code);
    })));
    return { byDay, byBatch, all: [...new Set([...Object.keys(mappings).map(cleanCode), ...Object.values(byBatch).flat()])].sort() };
  })();
  return teacherCodes;
}
