import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, Check, CheckCheck, RefreshCw, Loader2, Printer, Download, Mic, MicOff, Star, Settings, X } from 'lucide-react';
import {
  AttendanceStudent, NoteProgressMap, NoteSummary, NOTE_BATCHES, NoteBatchConfig, LeaveVerifiedEntry,
  fetchAttendanceStudents, fetchNoteProgress, fetchAllNoteChapters, setChapterDone, setChapterPartial, setManyChaptersDone,
  fetchNoteConfig, setIdealStudent, fetchLeaveVerified, setLeaveVerified, fetchLeaveTeachers, setLeaveTeachers
} from '../../../services/noteCheckingService';
import { getSubjectsForBatch } from '../../../data/ncertSyllabusData';
import { matchChapter } from './voiceMatch';
import VoiceSettingsPanel from './VoiceSettingsPanel';
import { VoiceSettings, loadVoiceSettings, saveVoiceSettings } from './voiceSettings';
import NotePrintSheet, { PrintMode } from './NotePrintSheet';
import { TeacherPicker, TeacherTicks, missingTeachers, withTeacher } from './LeaveTeachers';
import {
  ALL, DoneItem, PartialGroup, Status, SubjectStat, batchName, batchesOf, dayKey, dayLabel, fmtRanges, missingStatus, shortDate, timeLabel
} from './noteUtils';
// The look and the name search of the phone score entry
import '../../scorecards/score-entry/reactGlobal';
import '../../scorecards/score-entry/ScoreEntryCore.jsx';
import '../../scorecards/score-entry/score-entry.css';
import './note-checking.css';

const names = (window as any).AimsNameSearch;
const LetterPicker = names.LetterPicker;

// The last class and way of searching, kept on this device.
const LS_BATCH = 'aims_notes_batch';
const LS_MODE = 'aims_notes_search_mode';
const readLs = (key: string, allowed: string[]) => {
  try {
    const value = localStorage.getItem(key) || '';
    return allowed.includes(value) ? value : '';
  } catch {
    return '';
  }
};
const writeLs = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch { /* storage blocked: only for this visit */ }
};

// The screen of the Android app (notes.html) has no speech recognition.
const CAN_LISTEN = 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window;

const SHORT: Record<string, string> = { Physics: 'Phy', Chemistry: 'Chem', Biology: 'Bio', Mathematics: 'Math' };

interface NoteCheckingProps {
  onBack?: () => void;
}

export default function NoteChecking({ onBack }: NoteCheckingProps) {
  const [students, setStudents] = useState<AttendanceStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [batch, setBatch] = useState<string>(() => readLs(LS_BATCH, [...NOTE_BATCHES, ALL]));
  const [choosing, setChoosing] = useState(!batch);
  const [query, setQuery] = useState('');
  const [letters, setLetters] = useState(() => readLs(LS_MODE, ['letters']) === 'letters');
  const [path, setPath] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'name' | 'latest' | 'progress'>('name');
  const [progressDesc, setProgressDesc] = useState(true);
  const [selected, setSelected] = useState<AttendanceStudent | null>(null);
  const [progress, setProgress] = useState<NoteProgressMap>({});
  const [toast, setToast] = useState<{ student: AttendanceStudent; on: boolean } | null>(null);
  const [activeSubject, setActiveSubject] = useState('');
  const [profileView, setProfileView] = useState<'subject' | 'day'>('subject');
  const [allChapters, setAllChapters] = useState<Record<string, NoteProgressMap>>({});
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [printMode, setPrintMode] = useState<PrintMode | null>(null);
  // Partial check mode: tapping a chapter marks it partially checked (not complete) instead of done.
  const [partialMode, setPartialMode] = useState(false);
  const [listView, setListView] = useState<'students' | 'partial' | 'leave'>('students');
  const [config, setConfig] = useState<Record<string, NoteBatchConfig>>({});
  // Leave notes verified: one tick per student per day; `leaveByDay[day][enroll]`.
  const today = dayKey(new Date().toISOString());
  const [pickedDay, setLeaveDay] = useState('');       // '': today, also after midnight
  const leaveDay = pickedDay || today;
  const [leaveByDay, setLeaveByDay] = useState<Record<string, Record<string, LeaveVerifiedEntry>>>({});
  // The teachers that each class had: `teachersByDay[day][batch]`
  const [teachersByDay, setTeachersByDay] = useState<Record<string, Record<string, string[]>>>({});
  const [choosingTeachers, setChoosingTeachers] = useState(false);
  const [leaveFilter, setLeaveFilter] = useState('');  // 'pending', or a teacher whose notes are missing
  const loadedAt = useRef(0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const listScroll = useRef(0);
  const openRef = useRef('');            // the open student, for answers that arrive late
  const touched = useRef(false);         // a tick was made: the answer of the first read is old
  const nameTap = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const lastTap = useRef<{ id: string; t: number }>({ id: '', t: 0 });
  const [listening, setListening] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState('');
  const [voiceOk, setVoiceOk] = useState<'ok' | 'err' | ''>('');
  const [interim, setInterim] = useState('');
  const [hearing, setHearing] = useState(false);
  const recogRef = useRef<any>(null);
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(loadVoiceSettings);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;
  const updateVoiceSettings = (v: VoiceSettings) => {
    setVoiceSettings(v);
    saveVoiceSettings(v);
  };

  useEffect(() => {
    document.title = 'Note Checking • AIMS PLUS';
    load();
  }, []);

  const load = async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const [s, c, cfg, leave, teachers] = await Promise.all([
        fetchAttendanceStudents(forceRefresh),
        fetchAllNoteChapters(),
        fetchNoteConfig().catch(() => ({})),
        fetchLeaveVerified(leaveDay).catch(() => null),
        fetchLeaveTeachers(leaveDay).catch(() => null)
      ]);
      loadedAt.current = Date.now();
      setStudents(s);
      setAllChapters(c);
      setConfig(cfg);
      if (leave) setLeaveByDay(p => ({ ...p, [leaveDay]: leave }));
      if (teachers) setTeachersByDay(p => ({ ...p, [leaveDay]: teachers }));
    } catch (e: any) {
      setError(e?.message || 'Failed to load students');
    } finally {
      setLoading(false);
    }
  };

  const readDay = useRef(leaveDay);
  useEffect(() => {
    if (readDay.current === leaveDay) return;          // the first day comes with load()
    readDay.current = leaveDay;
    setLeaveFilter('');
    setChoosingTeachers(false);
    fetchLeaveVerified(leaveDay).then(m => setLeaveByDay(p => ({ ...p, [leaveDay]: m }))).catch(e => setError(e?.message || 'Failed to load leave notes'));
    fetchLeaveTeachers(leaveDay).then(m => setTeachersByDay(p => ({ ...p, [leaveDay]: m }))).catch(e => setError(e?.message || 'Failed to load teachers'));
  }, [leaveDay]);

  // The screen of the app stays open for days: read again when somebody comes back to it.
  const comeBack = useRef(() => {});
  comeBack.current = () => {
    if (document.hidden || selected || Date.now() - loadedAt.current < 5 * 60 * 1000) return;
    if (dayKey(new Date(loadedAt.current).toISOString()) !== dayKey(new Date().toISOString())) setLeaveDay('');
    load();
  };
  useEffect(() => {
    const back = () => comeBack.current();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  const leaveDayMap = leaveByDay[leaveDay] || {};
  const teachersOf = (b: string) => teachersByDay[leaveDay]?.[b] || [];
  // The leave tick of one student on the open day. Only this student goes back if saving fails.
  const saveLeave = async (st: AttendanceStudent, entry: LeaveVerifiedEntry | null) => {
    const before = leaveDayMap[st.enrollNumber] || null;
    const put = (value: LeaveVerifiedEntry | null) =>
      setLeaveByDay(p => {
        const d = { ...(p[leaveDay] || {}) };
        if (value) d[st.enrollNumber] = value;
        else delete d[st.enrollNumber];
        return { ...p, [leaveDay]: d };
      });
    put(entry);
    try {
      await setLeaveVerified(st, leaveDay, entry);
    } catch (e: any) {
      put(before);
      setToast(null);
      setError(`${st.name}: leave was not saved. ${e?.message || ''}`);
    }
  };
  const leaveEntry = (st: AttendanceStudent, teachers?: Record<string, string>): LeaveVerifiedEntry =>
    ({ at: new Date().toISOString(), name: st.name, batch: st.batch, ...(teachers && Object.keys(teachers).length ? { teachers } : {}) });
  const isVerified = (st: AttendanceStudent) =>
    !!leaveDayMap[st.enrollNumber] && missingTeachers(leaveDayMap[st.enrollNumber], teachersOf(st.batch)).length === 0;
  // All teachers of the day at once
  const setLeave = (st: AttendanceStudent, on: boolean) => {
    setToast({ student: st, on });
    const now = new Date().toISOString();
    return saveLeave(st, on ? leaveEntry(st, Object.fromEntries(teachersOf(st.batch).map(code => [code, now]))) : null);
  };
  const tapTeacher = (st: AttendanceStudent, code: string) => {
    const teachers = withTeacher(leaveDayMap[st.enrollNumber], teachersOf(st.batch), code);
    return saveLeave(st, teachers && leaveEntry(st, teachers));
  };
  const chooseTeachers = async (b: string, codes: string[]) => {
    const before = teachersOf(b);
    const put = (value: string[]) => setTeachersByDay(p => ({ ...p, [leaveDay]: { ...(p[leaveDay] || {}), [b]: value } }));
    put(codes);
    setChoosingTeachers(true);
    if (!codes.includes(leaveFilter) && leaveFilter !== 'pending') setLeaveFilter('');
    try {
      await setLeaveTeachers(leaveDay, b, codes);
    } catch (e: any) {
      put(before);
      setError(e?.message || 'Teachers were not saved');
    }
  };
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const leaveRows = useMemo(() => {
    const inBatch = students.filter(x => batchesOf(batch).includes(x.batch));
    const ok = inBatch.filter(x => leaveDayMap[x.enrollNumber]).sort((a, b) => a.name.localeCompare(b.name));
    const pending = inBatch.filter(x => !leaveDayMap[x.enrollNumber]);
    return { ok, pending };
  }, [students, batch, leaveDayMap]);

  const subjects = useMemo(() => (selected ? getSubjectsForBatch(selected.batch) : []), [selected]);
  const totalChapters = useMemo(() => subjects.reduce((n, s) => n + s.chapters.length, 0), [subjects]);

  const openStudent = async (s: AttendanceStudent) => {
    listScroll.current = query || path.length ? 0 : scrollRef.current?.scrollTop || 0;
    openRef.current = s.enrollNumber;
    setToast(null);
    setSelected(s);
    setProgress(allChapters[s.enrollNumber] || {});       // known from the list, then read again
    touched.current = false;
    setChoosingTeachers(false);
    setProfileView('subject');
    setActiveSubject(getSubjectsForBatch(s.batch)[0]?.id || '');
    try {
      const fresh = await fetchNoteProgress(s.enrollNumber);
      if (openRef.current === s.enrollNumber && !touched.current) setProgress(fresh);
    } catch (e: any) {
      setError(e?.message || 'Failed to load progress');
    }
  };

  // One tap on a name opens the student, two taps tick today's leave.
  const tapName = (st: AttendanceStudent, e: React.MouseEvent) => {
    const first = nameTap.current;
    if (first) clearTimeout(first.timer);
    nameTap.current = null;
    if (e.detail === 0) return openStudent(st);       // keyboard
    if (first?.id === st.enrollNumber) {
      navigator.vibrate?.(30);
      return setLeave(st, !isVerified(st));
    }
    nameTap.current = {
      id: st.enrollNumber,
      timer: setTimeout(() => {
        nameTap.current = null;
        openStudent(st);
      }, 280)
    };
  };
  useEffect(() => () => clearTimeout(nameTap.current?.timer), []);

  const closeStudent = () => {
    openRef.current = '';
    const { enrollNumber } = selected!;
    setAllChapters(all => ({ ...all, [enrollNumber]: progress }));
    setSelected(null);
    setQuery('');
    setPath([]);
    fetchAllNoteChapters().then(setAllChapters).catch(() => {});
  };

  const doneCount = Object.values(progress).filter(p => p.done).length;

  // Completed chapters grouped by the day they were ticked, newest day first.
  const doneByDay = useMemo(() => {
    const items: DoneItem[] = [];
    subjects.forEach(s =>
      s.chapters.forEach(c => {
        const p = progress[c.id];
        if (p?.done || p?.partial) items.push({ id: c.id, partial: !p.done, number: c.number, title: c.title, subject: s.name, at: p.at });
      })
    );
    items.sort((a, b) => b.at.localeCompare(a.at));
    const groups: { day: string; items: DoneItem[] }[] = [];
    items.forEach(it => {
      const k = dayKey(it.at);
      const g = groups[groups.length - 1];
      if (g && g.day === k) g.items.push(it);
      else groups.push({ day: k, items: [it] });
    });
    return groups;
  }, [subjects, progress]);

  const toggle = async (chapterId: string) => {
    if (!selected) return;
    touched.current = true;
    const next = !progress[chapterId]?.done;
    const prev = progress;
    setProgress({ ...progress, [chapterId]: { done: next, at: new Date().toISOString() } });
    try {
      await setChapterDone(selected, chapterId, next);
    } catch (e: any) {
      setProgress(prev);
      setError(e?.message || 'Failed to save');
    }
  };

  // Partial check: only for chapters that are not done; tapping again clears it.
  const togglePartial = async (chapterId: string) => {
    if (!selected || progress[chapterId]?.done) return;
    touched.current = true;
    const next = !progress[chapterId]?.partial;
    const prev = progress;
    setProgress({ ...progress, [chapterId]: { done: false, partial: next, at: new Date().toISOString() } });
    try {
      await setChapterPartial(selected, chapterId, next);
    } catch (e: any) {
      setProgress(prev);
      setError(e?.message || 'Failed to save');
    }
  };

  // Forces a chapter to partial (or clears it), whatever its current state.
  const applyPartial = async (chapterId: string, partial: boolean) => {
    if (!selected) return;
    touched.current = true;
    const prev = progress;
    setProgress(p => ({ ...p, [chapterId]: { done: false, partial, at: new Date().toISOString() } }));
    try {
      await setChapterPartial(selected, chapterId, partial);
    } catch (e: any) {
      setProgress(prev);
      setError(e?.message || 'Failed to save');
    }
  };

  // Single tap ticks (or partial in partial mode); a quick second tap on the same chapter makes it partial.
  const tapChapter = (chapterId: string) => {
    if (partialMode) return togglePartial(chapterId);
    const now = Date.now();
    const dbl = lastTap.current.id === chapterId && now - lastTap.current.t < 350;
    lastTap.current = dbl ? { id: '', t: 0 } : { id: chapterId, t: now };
    return dbl ? applyPartial(chapterId, true) : toggle(chapterId);
  };

  // Voice tick: say a chapter name of the open subject; add "partial" to mark it partially checked.
  const handleSpeech = async (alts: string[]) => {
    const text = alts[0];
    if (!selected) return;
    const sub = subjects.find(x => x.id === activeSubject);
    if (!sub) return;
    // The first of the engine's guesses that matches a chapter wins.
    const m = alts.map(a => matchChapter(a, sub.chapters)).find(x => x.chapterId) || matchChapter(text, sub.chapters);
    if (!m.chapterId) {
      setVoiceOk('err');
      navigator.vibrate?.([60, 40, 60]);
      setVoiceMsg(`“${text}” — ${m.reason === 'ambiguous' ? 'matches more than one chapter' : 'no match in ' + sub.name}`);
      return;
    }
    const ch = sub.chapters.find(c => c.id === m.chapterId)!;
    const cur = progressRef.current[ch.id];
    if (m.partial) {
      if (!cur?.done) await applyPartial(ch.id, true);
    } else if (!cur?.done) {
      touched.current = true;
      const prev = progressRef.current;
      setProgress(p => ({ ...p, [ch.id]: { done: true, at: new Date().toISOString() } }));
      try {
        await setChapterDone(selected, ch.id, true);
      } catch (e: any) {
        setProgress(prev);
        setError(e?.message || 'Failed to save');
      }
    }
    setVoiceOk('ok');
    navigator.vibrate?.(40);
    setVoiceMsg(`${m.partial ? '½ ' : '✓ '}${ch.number}. ${ch.title}${cur?.done ? ' (already done)' : ''}`);
  };

  const speechRef = useRef(handleSpeech);
  speechRef.current = handleSpeech;
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const stopListening = () => {
    recogRef.current?.stop();
    recogRef.current = null;
    setListening(false);
    setInterim('');
    setHearing(false);
  };
  const startListening = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setVoiceMsg('Voice input is not supported in this browser');
      return;
    }
    const r = new SR();
    r.continuous = true;
    r.interimResults = voiceSettingsRef.current.interim;
    const st = voiceSettingsRef.current;
    r.lang = st.lang;
    r.maxAlternatives = st.maxAlternatives;
    if (st.offlineStt) r.processLocally = true;
    r.onresult = (e: any) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const alts: string[] = [];
          for (let k = 0; k < e.results[i].length; k++) {
            if (k === 0 || e.results[i][k].confidence >= st.minConfidence) alts.push(e.results[i][k].transcript);
          }
          speechRef.current(alts);
        }
        else live += e.results[i][0].transcript;
      }
      setInterim(live);
    };
    r.onspeechstart = () => setHearing(true);
    r.onspeechend = () => setHearing(false);
    r.onerror = (e: any) => {
      if (e.error === 'language-not-supported' && voiceSettingsRef.current.offlineStt) {
        setVoiceMsg('The offline pack for this language is missing');
        stopListening();
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setVoiceMsg(`Voice error: ${e.error}`);
        if (e.error === 'not-allowed') stopListening();
      }
    };
    // Chrome ends the session after silence; restart while the button is on.
    r.onend = () => {
      if (recogRef.current === r) {
        try { r.start(); } catch { /* already running */ }
      }
    };
    recogRef.current = r;
    setVoiceMsg('');
    setVoiceOk('');
    setListening(true);
    r.start();
  };
  useEffect(() => () => recogRef.current?.stop(), []);
  useEffect(() => {
    if (!selected && recogRef.current) stopListening();
  }, [selected]);

  const toggleSubject = async (subjectId: string, done: boolean) => {
    if (!selected) return;
    const subject = subjects.find(s => s.id === subjectId);
    if (!subject) return;
    touched.current = true;
    const ids = subject.chapters.map(c => c.id);
    const prev = progress;
    const now = new Date().toISOString();
    const patch: NoteProgressMap = { ...progress };
    ids.forEach(id => (patch[id] = { done, at: now }));
    setProgress(patch);
    try {
      await setManyChaptersDone(selected, ids, done);
    } catch (e: any) {
      setProgress(prev);
      setError(e?.message || 'Failed to save');
    }
  };

  // Done-count and latest tick per student, derived from the one read of every student's ticks.
  const summaries = useMemo(() => {
    const out: Record<string, NoteSummary> = {};
    Object.entries(allChapters).forEach(([id, chap]) => {
      const done = Object.values(chap).filter(c => c?.done);
      out[id] = { count: done.length, lastTick: done.reduce<string | null>((m, c) => (!m || c.at > m ? c.at : m), null) };
    });
    return out;
  }, [allChapters]);

  // Chapters "expected" per batch and subject: done by more than half of the batch's students who have any tick
  // (students with no ticks yet are the unchecked majority and would make every chapter look unexpected).
  const expectedByBatch = useMemo(() => {
    const out: Record<string, Record<string, Set<string>>> = {};
    NOTE_BATCHES.forEach(b => {
      const checked = students.filter(s => s.batch === b && (summaries[s.enrollNumber]?.count || 0) > 0);
      const per: Record<string, Set<string>> = {};
      // An ideal (complete) student, when set, defines the expected chapters instead of the class majority.
      const ideal = config[b]?.idealEnroll ? allChapters[config[b].idealEnroll!] : undefined;
      getSubjectsForBatch(b).forEach(sub => {
        per[sub.id] = new Set(
          sub.chapters
            .filter(c =>
              ideal
                ? ideal[c.id]?.done
                : checked.filter(s => allChapters[s.enrollNumber]?.[c.id]?.done).length * 2 > checked.length
            )
            .map(c => c.id)
        );
      });
      out[b] = per;
    });
    return out;
  }, [students, summaries, allChapters, config]);

  const statsOf = useMemo(() => {
    const out: Record<string, SubjectStat[]> = {};
    students.forEach(s => {
      const chap = allChapters[s.enrollNumber] || {};
      out[s.enrollNumber] = getSubjectsForBatch(s.batch).map(sub => {
        const exp = expectedByBatch[s.batch]?.[sub.id] || new Set<string>();
        const missing = sub.chapters.filter(c => exp.has(c.id) && !chap[c.id]?.done).map(c => c.number);
        return {
          id: sub.id,
          name: sub.name,
          done: sub.chapters.filter(c => chap[c.id]?.done).length,
          total: sub.chapters.length,
          expected: exp.size,
          missing,
          status: missingStatus(missing.length, exp.size)
        };
      });
    });
    return out;
  }, [students, allChapters, expectedByBatch]);

  // Class average of ticked chapters per batch. Students with no ticks are left out of the average
  // (they are the majority and would drag it to ~0).
  const batchAvg = useMemo(() => {
    const acc: Record<string, { total: number; n: number }> = {};
    students.forEach(s => {
      const c = summaries[s.enrollNumber]?.count || 0;
      if (c <= 0) return;
      const a = (acc[s.batch] ||= { total: 0, n: 0 });
      a.total += c;
      a.n += 1;
    });
    return Object.fromEntries(Object.entries(acc).map(([b, v]) => [b, v.total / v.n])) as Record<string, number>;
  }, [students, summaries]);

  // green: at/above class average • yellow: below it • red: no ticks, or below a quarter of the average
  const statusFor = (count: number, studentBatch: string): Status => {
    const avg = batchAvg[studentBatch] || 0;
    if (count <= 0 || count < avg / 4) return 'red';
    if (count < avg) return 'yellow';
    return 'green';
  };

  // Overall colour: against the ideal student when one is set (share of expected chapters missing), else the class average.
  const overallStatus = (s: AttendanceStudent, count: number): Status => {
    if (!config[s.batch]?.idealEnroll) return statusFor(count, s.batch);
    const st = statsOf[s.enrollNumber] || [];
    return missingStatus(
      st.reduce((n, x) => n + x.missing.length, 0),
      st.reduce((n, x) => n + x.expected, 0)
    );
  };

  // The chosen class with its filters and order. This is also what is printed.
  const pool = useMemo(() => {
    let list = students
      .filter(s => batchesOf(batch).includes(s.batch))
      .map(s => ({ ...s, no: s.enrollNumber, starts: names.startsOf(s.name) }));
    const inSubject = (st: SubjectStat) => subjectFilter === 'all' || st.name === subjectFilter;
    if (incompleteOnly) list = list.filter(s => (statsOf[s.enrollNumber] || []).some(st => inSubject(st) && st.missing.length > 0));
    const progressOf = (s: AttendanceStudent) =>
      subjectFilter !== 'all'
        ? statsOf[s.enrollNumber]?.find(st => st.name === subjectFilter)?.done || 0
        : summaries[s.enrollNumber]?.count || 0;
    if (sortBy === 'latest') {
      list.sort((a, b) =>
        (summaries[b.enrollNumber]?.lastTick || '').localeCompare(summaries[a.enrollNumber]?.lastTick || '') || a.name.localeCompare(b.name));
    } else if (sortBy === 'progress') {
      list.sort((a, b) => (progressDesc ? -1 : 1) * (progressOf(a) - progressOf(b)) || a.name.localeCompare(b.name));
    }
    return list;
  }, [students, batch, sortBy, progressDesc, summaries, statsOf, subjectFilter, incompleteOnly]);

  // Typing searches every class: the chosen one first, then the others.
  const prefix = path[path.length - 1] || '';
  const typed = letters ? '' : query.trim();
  const [found, foundElsewhere] = useMemo((): [AttendanceStudent[], AttendanceStudent[]] => {
    if (letters) return [prefix ? names.byLetters(pool, prefix) : pool, []];
    if (!typed) return [pool, []];
    const hits: AttendanceStudent[] = names.byText(students.map(s => ({ ...s, no: s.enrollNumber })), typed);
    const here = (s: AttendanceStudent) => batchesOf(batch).includes(s.batch);
    return [hits.filter(here), hits.filter(s => !here(s))];
  }, [letters, prefix, typed, pool, students, batch]);

  // Students with partially checked chapters in the open batch, grouped by the day the partial check was made.
  const partialGroups = useMemo((): PartialGroup[] => {
    const lookup = new Map<string, { subject: string; order: number; number: number }>();
    batchesOf(batch).forEach(b => getSubjectsForBatch(b).forEach((sub, si) =>
      sub.chapters.forEach(c => lookup.set(c.id, { subject: sub.name, order: si, number: c.number }))
    ));
    const byDay = new Map<string, Map<string, { student: AttendanceStudent; items: { subject: string; order: number; number: number }[] }>>();
    students
      .filter(s => batchesOf(batch).includes(s.batch))
      .forEach(s => {
        Object.entries(allChapters[s.enrollNumber] || {}).forEach(([id, e]) => {
          const meta = lookup.get(id);
          if (!meta || !e?.partial || e.done) return;
          const day = dayKey(e.at);
          const m = byDay.get(day) || new Map();
          const entry = m.get(s.enrollNumber) || { student: s, items: [] };
          entry.items.push(meta);
          m.set(s.enrollNumber, entry);
          byDay.set(day, m);
        });
      });
    return [...byDay.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([day, m]) => ({
        day,
        students: [...m.values()]
          .sort((a, b) => a.student.name.localeCompare(b.student.name))
          .map(({ student, items }) => {
            const subs = new Map<string, { order: number; nums: number[] }>();
            items.forEach(it => {
              const g = subs.get(it.subject) || { order: it.order, nums: [] };
              g.nums.push(it.number);
              subs.set(it.subject, g);
            });
            return {
              student,
              parts: [...subs.entries()].sort((a, b) => a[1].order - b[1].order).map(([subject, g]) => ({ subject, nums: g.nums }))
            };
          })
      }));
  }, [students, allChapters, batch]);
  const partialStudentCount = new Set(partialGroups.flatMap(g => g.students.map(x => x.student.enrollNumber))).size;

  const print = (mode: PrintMode) => {
    setPrintMode(mode);
    // Give React a moment to render the print sheet, then open the browser print dialog (real A4 pages).
    setTimeout(() => {
      const inApp = 'AimsFiles' in window;             // there print() does not wait for the dialog
      if (inApp) window.addEventListener('afterprint', () => setPrintMode(null), { once: true });
      window.print();
      if (!inApp) setPrintMode(null);
    }, 200);
  };

  const subjectNames = useMemo(() => [...new Set(batchesOf(batch).flatMap(b => getSubjectsForBatch(b).map(s => s.name)))], [batch]);

  const downloadPdf = (mode: PrintMode) => {
    setPrintMode(mode);
    setPdfBusy(true);
    setTimeout(async () => {
      try {
        const { exportSheetToPdf } = await import('./pdfExport');
        const who = mode === 'student' ? selected?.name.replace(/\s+/g, '-') : batch === ALL ? 'all-batches' : batch;
        await exportSheetToPdf(
          sheetRef.current!,
          `Note-checking_${who}${mode === 'partial' ? '_partial' : mode === 'leave' ? '_leave-verified' : ''}_${mode === 'leave' ? leaveDay : new Date().toISOString().slice(0, 10)}.pdf`,
          mode === 'batch' ? 8 : 10
        );
      } catch (e: any) {
        setError(e?.message || 'Failed to create PDF');
      } finally {
        setPrintMode(null);
        setPdfBusy(false);
      }
    }, 300);
  };

  const toggleIdeal = async () => {
    if (!selected) return;
    const isIdeal = config[selected.batch]?.idealEnroll === selected.enrollNumber;
    const prev = config;
    setConfig({ ...config, [selected.batch]: isIdeal ? {} : { idealEnroll: selected.enrollNumber } });
    try {
      await setIdealStudent(selected.batch, isIdeal ? null : selected.enrollNumber);
    } catch (e: any) {
      setConfig(prev);
      setError(e?.message || 'Failed to save');
    }
  };

  // --- moving between the screens ---
  const chooseBatch = (b: string) => {
    setBatch(b);
    writeLs(LS_BATCH, b);
    setChoosing(false);
    setQuery('');
    setPath([]);
    setSubjectFilter('all');
    listScroll.current = 0;
  };
  const switchSearch = () => {
    writeLs(LS_MODE, letters ? 'type' : 'letters');
    setLetters(!letters);
    setQuery('');
    setPath([]);
    setListView('students');
  };
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = selected ? 0 : listScroll.current;
  }, [selected, choosing]);

  const errorLine = error && (
    <div className="se-error" role="alert">
      <span>{error}</span>
      <button type="button" onClick={() => setError('')}>Close</button>
    </div>
  );
  const spinner = <div className="nc-loading"><Loader2 className="animate-spin" size={24} aria-label="Loading" /></div>;

  const teacherPickers = (batches: string[]) => (
    <div className="nc-pickers">
      {batches.map(b => <TeacherPicker key={b} batch={b} day={leaveDay} value={teachersOf(b)} onChange={codes => chooseTeachers(b, codes)} />)}
      {batches.some(b => teachersOf(b).length > 0) && <button type="button" className="se-chip" onClick={() => setChoosingTeachers(false)}>Done</button>}
    </div>
  );

  // The PDF and print buttons of a screen
  const paperButtons = (mode: PrintMode, empty: boolean) => (
    <>
      <button type="button" className="se-icon-btn" aria-label="Download PDF" title="Download PDF" disabled={pdfBusy || loading || empty} onClick={() => downloadPdf(mode)}>
        {pdfBusy ? <Loader2 className="animate-spin" size={19} /> : <Download size={19} />}
      </button>
      <button type="button" className="se-icon-btn" aria-label="Print" title="Print" disabled={pdfBusy || loading || empty} onClick={() => print(mode)}><Printer size={19} /></button>
    </>
  );

  const sheet = printMode && (
    <NotePrintSheet
      {...{
        printMode, pdfBusy, sheetRef, batch, printList: pool, subjectFilter, incompleteOnly, statsOf, summaries, batchAvg, overallStatus,
        leaveDay, leaveDayMap, leaveRows, teachersOf, partialGroups, partialStudentCount, selected, subjects, progress, doneByDay, doneCount, totalChapters
      }}
    />
  );

  // --- which class ---
  if (choosing) {
    return (
      <div className="se-root nc-root">
        <div className="se-scroll">
          <header className="se-pick-head">
            {(batch || onBack) && (
              <button type="button" className="se-icon-btn" aria-label="Back" onClick={() => (batch ? setChoosing(false) : onBack?.())}><ArrowLeft size={20} /></button>
            )}
            <h1>Note Checking</h1>
          </header>
          {errorLine}
          <div className="se-classes nc-classes">
            {[...NOTE_BATCHES, ALL].map(b => {
              const count = students.filter(s => batchesOf(b).includes(s.batch)).length;
              return (
                <button key={b} type="button" aria-pressed={b === batch} onClick={() => chooseBatch(b)}>
                  {batchName(b)}
                  <small>{loading && !count ? '…' : count}</small>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // --- one student ---
  if (selected) {
    const onLeave = isVerified(selected);
    const teachers = teachersOf(selected.batch);
    const isIdeal = config[selected.batch]?.idealEnroll === selected.enrollNumber;
    const subject = subjects.find(s => s.id === activeSubject);
    const chapterRow = (c: { id: string; number: number; title: string }, about?: string, when?: string) => {
      const p = progress[c.id];
      const state = p?.done ? 'done' : p?.partial ? 'part' : 'none';
      return (
        <li key={c.id}>
          <button type="button" className={`nc-chapter is-${state}`} aria-pressed={state === 'done'} onClick={() => tapChapter(c.id)}>
            <i>{state === 'done' ? <Check size={16} strokeWidth={3} /> : state === 'part' ? '½' : ''}</i>
            <span className="se-no">{c.number}</span>
            <span className="nc-title">{c.title}{about && <small>{about}</small>}</span>
            {state !== 'none' && <span className="nc-when">{when || shortDate(p.at)}</span>}
          </button>
        </li>
      );
    };
    const allDone = !!subject?.chapters.every(c => progress[c.id]?.done);
    const expected = subject && expectedByBatch[selected.batch]?.[subject.id];
    const missing = subject && expected ? subject.chapters.filter(c => expected.has(c.id) && !progress[c.id]?.done).map(c => c.number) : [];
    return (
      <>
        <div className="se-root nc-root print:hidden">
          <header className="se-top">
            <div className="se-top-row">
              <button type="button" className="se-icon-btn" aria-label="Back to the list" onClick={closeStudent}><ArrowLeft size={20} /></button>
              <div className="nc-who">
                <h1>{selected.name}</h1>
                <p><span className="se-group">{selected.batch}</span>{doneCount}/{totalChapters}</p>
              </div>
              {paperButtons('student', false)}
            </div>
            <div className="se-bar"><i style={{ width: `${totalChapters ? (doneCount / totalChapters) * 100 : 0}%` }} /></div>
          </header>
          <div className="se-scroll" ref={scrollRef}>
            {errorLine}
            <div className="nc-tools">
              <button type="button" className="se-chip nc-leave" aria-pressed={onLeave} onClick={() => setLeave(selected, !onLeave)}>{onLeave && <Check size={14} strokeWidth={3} />}Leave{leaveDay !== today && ` ${shortDate(`${leaveDay}T00:00:00`)}`}</button>
              {teachers.length === 0 && !!teachersByDay[leaveDay] && <button type="button" className="se-chip" aria-pressed={choosingTeachers} onClick={() => setChoosingTeachers(!choosingTeachers)}>Teachers</button>}
              <button type="button" className="se-chip nc-half" aria-pressed={partialMode} onClick={() => setPartialMode(!partialMode)}>½ Partial</button>
              {CAN_LISTEN && <button type="button" className="se-chip nc-voice" aria-pressed={listening} onClick={listening ? stopListening : startListening}>{listening ? <MicOff size={15} /> : <Mic size={15} />}Voice</button>}
              {CAN_LISTEN && <button type="button" className="se-chip" aria-label="Voice settings" aria-pressed={showVoiceSettings} onClick={() => setShowVoiceSettings(v => !v)}><Settings size={16} /></button>}
              <button type="button" className="se-chip nc-ideal" aria-label={`Ideal student of ${selected.batch}`} title={`Ideal student of ${selected.batch}`} aria-pressed={isIdeal} onClick={toggleIdeal}><Star size={16} fill={isIdeal ? 'currentColor' : 'none'} /></button>
            </div>
            {teachers.length > 0 && !choosingTeachers && (
              <div className="nc-tools nc-teachers" role="group" aria-label="Teachers">
                <TeacherTicks entry={leaveDayMap[selected.enrollNumber]} teachers={teachers} onTap={code => tapTeacher(selected, code)} />
                <button type="button" className="nc-teacher" aria-label="Choose teachers" title="Choose teachers" onClick={() => setChoosingTeachers(true)}><Settings size={15} /></button>
              </div>
            )}
            {choosingTeachers && teacherPickers([selected.batch])}
            {showVoiceSettings && <VoiceSettingsPanel value={voiceSettings} onChange={updateVoiceSettings} />}
            {(listening || voiceMsg) && (
              <div className="nc-heard" role="status">
                {listening && <p><i className={hearing ? 'is-on' : ''} />{interim || (hearing ? 'Hearing…' : 'Listening…')}</p>}
                {voiceMsg && <p className={`is-${voiceOk || 'info'}`}>{voiceMsg}</p>}
              </div>
            )}
            <div className="se-seg se-filter" role="group" aria-label="Order of the chapters">
              <button type="button" aria-pressed={profileView === 'subject'} onClick={() => setProfileView('subject')}>Subjects</button>
              <button type="button" aria-pressed={profileView === 'day'} onClick={() => setProfileView('day')}>Days</button>
            </div>

            {profileView === 'day' ? (
              <>
                {doneByDay.length === 0 && <p className="nc-empty">No chapters ticked</p>}
                {doneByDay.map(g => (
                  <section key={g.day}>
                    <h2 className="nc-day">{dayLabel(g.day)}<b>{g.items.length}</b></h2>
                    <ul className="se-list">{g.items.map(it => chapterRow(it, it.subject, timeLabel(it.at)))}</ul>
                  </section>
                ))}
              </>
            ) : (
              <>
                <div className="nc-subjects">
                  {subjects.map(s => {
                    const done = s.chapters.filter(c => progress[c.id]?.done).length;
                    const half = s.chapters.filter(c => progress[c.id]?.partial && !progress[c.id]?.done).length;
                    return (
                      <button key={s.id} type="button" aria-pressed={activeSubject === s.id} onClick={() => setActiveSubject(s.id)}>
                        <b>{SHORT[s.name] || s.name}</b>
                        <small>{done}/{s.chapters.length}{half > 0 && ` · ½${half}`}</small>
                        <i style={{ width: `${(done / s.chapters.length) * 100}%` }} />
                      </button>
                    );
                  })}
                </div>
                {subject && (
                  <>
                    <div className="nc-subject-head">
                      <h2>{subject.name}</h2>
                      {!!expected?.size && (missing.length
                        ? <span className="nc-missing">Missing {fmtRanges(missing)}</span>
                        : <span className="nc-complete">Complete</span>)}
                      <button type="button" className="se-tick-all" aria-pressed={allDone} aria-label={allDone ? 'Untick all' : 'Tick all'} title={allDone ? 'Untick all' : 'Tick all'} onClick={() => toggleSubject(subject.id, !allDone)}><CheckCheck size={18} /></button>
                    </div>
                    <ul className="se-list">{subject.chapters.map(c => chapterRow(c))}</ul>
                  </>
                )}
              </>
            )}
          </div>
        </div>
        {sheet}
      </>
    );
  }

  // --- the list of a class ---
  const focusName = !typed && subjectFilter !== 'all' ? subjectFilter : '';
  const row = (s: AttendanceStudent, right: React.ReactNode, below?: React.ReactNode, elsewhere = false, after?: React.ReactNode) => (
    <li key={s.enrollNumber}>
      <button type="button" className="nc-row" onClick={e => tapName(s, e)}>
        <span className="se-no">{s.enrollNumber}</span>
        <span className="nc-main">
          <span className="nc-name">
            <span className="se-name">{s.name}</span>
            {leaveDayMap[s.enrollNumber] && <span className={`nc-on-leave${isVerified(s) ? '' : ' is-part'}`}>Leave</span>}
          </span>
          {below}
        </span>
        {(batch === ALL || elsewhere) && <span className="se-group">{s.batch}</span>}
        {right}
      </button>
      {after}
    </li>
  );
  const studentRow = (elsewhere: boolean) => (s: AttendanceStudent) => {
    const stats = statsOf[s.enrollNumber] || [];
    const sum = summaries[s.enrollNumber];
    const done = sum?.count || 0;
    const focus = stats.find(x => x.name === focusName);
    const [status, count, total] = focus
      ? [focus.status, focus.done, focus.total]
      : [overallStatus(s, done), done, stats.reduce((n, x) => n + x.total, 0)];
    return row(
      s,
      <span className="nc-count">
        <b className={`is-${status}`}>{count}/{total}</b>
        {sum?.lastTick && <small>{shortDate(sum.lastTick)}</small>}
      </span>,
      focus ? (
        focus.missing.length > 0 ? <span className="nc-missing">Missing {fmtRanges(focus.missing)}</span> : <span className="nc-complete">Complete</span>
      ) : (
        <span className="nc-stats">
          {stats.map(st => <span key={st.id} className={st.expected || st.done ? `is-${st.status}` : 'is-new'}>{SHORT[st.name] || st.name} {st.done}</span>)}
        </span>
      ),
      elsewhere
    );
  };
  const incompleteIn = (name: string) =>
    students.filter(s => batchesOf(batch).includes(s.batch) && (statsOf[s.enrollNumber] || []).some(x => (name === 'all' || x.name === name) && x.missing.length > 0)).length;
  const leaveMissing = (code: string) => leaveRows.ok.filter(s => missingTeachers(leaveDayMap[s.enrollNumber], teachersOf(s.batch)).includes(code));
  const leaveList = leaveFilter === 'pending' ? leaveRows.pending : leaveFilter ? leaveMissing(leaveFilter) : leaveRows.ok;
  const dayTeachers = [...new Set(batchesOf(batch).flatMap(teachersOf))];
  const paperMode: PrintMode = listView === 'students' ? 'batch' : listView;
  const nothing = listView === 'students' ? pool.length === 0 : listView === 'partial' ? partialGroups.length === 0 : leaveRows.ok.length === 0;

  return (
    <>
      <div className="se-root nc-root print:hidden">
        <header className="se-top">
          <div className="se-top-row">
            {onBack && <button type="button" className="se-icon-btn" aria-label="Back" onClick={onBack}><ArrowLeft size={20} /></button>}
            <button type="button" className="se-where" aria-label="Change class" onClick={() => setChoosing(true)}><b>{batchName(batch)}</b></button>
            <h1 className="nc-page">Note Checking</h1>
            {paperButtons(paperMode, nothing)}
            <button type="button" className="se-icon-btn" aria-label="Reload" title="Reload" onClick={() => load(true)}><RefreshCw className={loading ? 'animate-spin' : ''} size={19} /></button>
          </div>
          <div className="se-search">
            {letters ? (
              <div className="se-search-box is-button nc-letters">{prefix || 'ABC'}</div>
            ) : (
              <label className="se-search-box">
                <Search size={19} />
                <input
                  type="text" value={query} placeholder="Name or number" aria-label="Search student"
                  autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="go"
                  onChange={e => { setQuery(e.target.value); setListView('students'); if (scrollRef.current) scrollRef.current.scrollTop = 0; }}
                  onKeyDown={e => { const first = found[0] || foundElsewhere[0]; if (e.key === 'Enter' && typed && first) openStudent(first); }}
                />
                {query && <button type="button" aria-label="Clear search" onClick={() => setQuery('')}><X size={18} /></button>}
              </label>
            )}
            <button type="button" className="se-mode" aria-pressed={letters} aria-label="Pick names letter by letter" onClick={switchSearch}>ABC</button>
          </div>
        </header>

        <div className="se-scroll" ref={scrollRef}>
          {errorLine}
          <div className="se-seg se-filter" role="group" aria-label="Which list">
            {([['students', 'Students', pool.length], ['partial', 'Partial', partialStudentCount], ['leave', 'Leave', leaveRows.ok.length]] as const).map(([key, label, count]) => (
              <button key={key} type="button" aria-pressed={listView === key} onClick={() => { setListView(key); setQuery(''); setPath([]); }}>{label}{!loading && ` (${count})`}</button>
            ))}
          </div>

          {loading && students.length === 0 ? spinner : listView === 'leave' ? (
            <>
              <div className="nc-tools">
                <input type="date" aria-label="Day" value={leaveDay} max={today} onChange={e => e.target.value && setLeaveDay(e.target.value)} />
                {leaveDay !== today && <button type="button" className="se-chip" onClick={() => setLeaveDay('')}>Today</button>}
                <button type="button" className="se-chip" aria-pressed={leaveFilter === 'pending'} onClick={() => setLeaveFilter(leaveFilter === 'pending' ? '' : 'pending')}>Not marked ({leaveRows.pending.length})</button>
              </div>
              {dayTeachers.length > 0 && !choosingTeachers && (
                <div className="nc-tools nc-teachers" role="group" aria-label="Notes missing of">
                  {dayTeachers.map(code => (
                    <button key={code} type="button" className="nc-teacher is-filter" aria-pressed={leaveFilter === code} aria-label={`${code}, ${leaveMissing(code).length} missing`} onClick={() => setLeaveFilter(leaveFilter === code ? '' : code)}>
                      {code}{leaveMissing(code).length > 0 && <small>{leaveMissing(code).length}</small>}
                    </button>
                  ))}
                  <button type="button" className="nc-teacher" aria-label="Choose teachers" title="Choose teachers" onClick={() => setChoosingTeachers(true)}><Settings size={15} /></button>
                </div>
              )}
              {(dayTeachers.length === 0 || choosingTeachers) && !!teachersByDay[leaveDay] && teacherPickers(batchesOf(batch))}
              {leaveList.length === 0 && <p className="nc-empty">No students</p>}
              <ul className="se-list">
                {leaveList.map(s => row(s, leaveDayMap[s.enrollNumber] && <span className="nc-when">{timeLabel(leaveDayMap[s.enrollNumber].at)}</span>, undefined, false,
                  teachersOf(s.batch).length > 0 && <div className="nc-row-teachers"><TeacherTicks entry={leaveDayMap[s.enrollNumber]} teachers={teachersOf(s.batch)} onTap={code => tapTeacher(s, code)} /></div>))}
              </ul>
            </>
          ) : listView === 'partial' ? (
            <>
              {partialGroups.length === 0 && <p className="nc-empty">No partial checks</p>}
              {partialGroups.map(g => (
                <section key={g.day}>
                  <h2 className="nc-day">{dayLabel(g.day)}<b>{g.students.length}</b></h2>
                  <ul className="se-list">
                    {g.students.map(({ student, parts }) => row(student, null,
                      <span className="nc-stats">{parts.map(p => <span key={p.subject} className="is-yellow">{SHORT[p.subject] || p.subject} {fmtRanges(p.nums)}</span>)}</span>))}
                  </ul>
                </section>
              ))}
            </>
          ) : (
            <>
              {letters && pool.length > 0 && <LetterPicker students={pool} path={path} onPath={setPath} />}
              {!typed && !prefix && (
                <>
                  <div className="nc-filter-subjects" role="group" aria-label="Subject">
                    {['all', ...subjectNames].map(name => (
                      <button key={name} type="button" aria-pressed={subjectFilter === name} aria-label={`${name === 'all' ? 'All subjects' : name}, ${incompleteIn(name)} incomplete`} onClick={() => setSubjectFilter(name)}>
                        {name === 'all' ? 'All' : SHORT[name] || name}<small className={incompleteIn(name) ? '' : 'is-zero'}>{incompleteIn(name)}</small>
                      </button>
                    ))}
                  </div>
                  <div className="nc-tools">
                    <button type="button" className="se-chip nc-incomplete" aria-pressed={incompleteOnly} onClick={() => setIncompleteOnly(!incompleteOnly)}>Incomplete</button>
                    <div className="se-seg" role="group" aria-label="Order">
                      {([['name', 'Name'], ['latest', 'Latest'], ['progress', 'Progress']] as const).map(([key, label]) => (
                        <button key={key} type="button" aria-pressed={sortBy === key} onClick={() => { if (key === 'progress' && sortBy === key) setProgressDesc(d => !d); setSortBy(key); }}>
                          {label}{key === 'progress' && sortBy === key && (progressDesc ? ' ↓' : ' ↑')}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {found.length + foundElsewhere.length === 0 && <p className="nc-empty">No students</p>}
              <ul className="se-list">{found.map(studentRow(false))}</ul>
              {foundElsewhere.length > 0 && (
                <>
                  <h2 className="nc-day">Other classes</h2>
                  <ul className="se-list">{foundElsewhere.map(studentRow(true))}</ul>
                </>
              )}
            </>
          )}
        </div>

        {toast && (
          <div className="se-toast" role="status">
            <span>{toast.student.name}: {toast.on ? 'Leave' : 'Leave removed'}{leaveDay !== today && ` (${shortDate(`${leaveDay}T00:00:00`)})`}</span>
            <button type="button" onClick={() => { setLeave(toast.student, !toast.on); setToast(null); }}>Undo</button>
          </div>
        )}
      </div>
      {sheet}
    </>
  );
}
