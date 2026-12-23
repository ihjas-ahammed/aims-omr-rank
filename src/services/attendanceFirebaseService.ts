import { ref, get, onValue } from 'firebase/database';
import { rtdb } from './firebaseService';
import { examDate, scorecardsApi } from './scorecardsFirebaseService';

const LS_ATD = {
  USERS: 'aims_atd_cache_users_v1',
  LIVE_TODAY: 'aims_atd_cache_live_today_v1',
  METADATA: 'aims_atd_cache_metadata_v1',
  DAILY_PREFIX: 'aims_atd_cache_daily_',
};

function readLs<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLs(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
}

let atdUsersCache: Record<string, any> = readLs(LS_ATD.USERS, {});
let atdLiveTodayCache: Record<string, any> = readLs(LS_ATD.LIVE_TODAY, {});
let atdMetadataCache: Record<string, any> = readLs(LS_ATD.METADATA, {});
const atdDailyCache: Record<string, Record<string, any>> = {};

function notifyAtdUpdated(scope: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('aims:atd-rtdb-updated', { detail: { scope } }));
  }
}

/** YYYY-MM-DD in local time. toISOString() is UTC, which is the day before until 05:30 in India. */
function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Each part of the data loads on its own, so the page shows a part as soon as it is there. A part
// with a saved copy is ready at once; the listener then replaces the copy and reports the change.
const watched: Record<string, Promise<void>> = {};

function watch(path: string, scope: string, hasCopy: boolean, store: (val: any) => void): Promise<void> {
  if (!rtdb) return Promise.resolve();
  if (!watched[path]) {
    watched[path] = new Promise<void>((resolve) => {
      if (hasCopy) resolve();
      // Without a connection the page still opens; the listener fills it in later.
      setTimeout(resolve, 10000);
      onValue(ref(rtdb!, path), (snap) => {
        store(snap.val() || {});
        resolve();
        notifyAtdUpdated(scope);
      }, () => resolve());
    });
  }
  return watched[path];
}

const watchUsers = () => watch('attendance/users', 'users', Object.keys(atdUsersCache).length > 0, (v) => {
  atdUsersCache = v;
  writeLs(LS_ATD.USERS, v);
});
const watchLiveToday = () => watch('attendance/live_today', 'live_today', Object.keys(atdLiveTodayCache).length > 0, (v) => {
  atdLiveTodayCache = v;
  writeLs(LS_ATD.LIVE_TODAY, v);
});
const watchMetadata = () => watch('attendance/metadata', 'metadata', Object.keys(atdMetadataCache).length > 0, (v) => {
  atdMetadataCache = v;
  writeLs(LS_ATD.METADATA, v);
});

export function ensureAttendanceRealtimeSync(): Promise<void> {
  return Promise.all([watchMetadata(), watchLiveToday(), watchUsers()]).then(() => undefined);
}

/** Saves one day and keeps only the newest seven, so the browser's storage does not fill up. */
function saveDaily(date: string, val: Record<string, any>): void {
  writeLs(LS_ATD.DAILY_PREFIX + date, val);
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(LS_ATD.DAILY_PREFIX)).sort().slice(0, -7)
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // storage is not available
  }
}

const dailyLoads: Record<string, Promise<Record<string, any>>> = {};

async function getDailyMap(dateStr: string): Promise<Record<string, any>> {
  const date = dateStr || localDate();
  if (date === localDate() && rtdb) {
    // Today changes with every punch, so it is watched, not read once.
    if (!atdDailyCache[date]) {
      const copy = readLs<Record<string, any> | null>(LS_ATD.DAILY_PREFIX + date, null);
      if (copy) atdDailyCache[date] = copy;
    }
    await watch(`attendance/daily/${date}`, 'daily', Boolean(atdDailyCache[date]), (v) => {
      atdDailyCache[date] = v;
      saveDaily(date, v);
    });
    return atdDailyCache[date] || {};
  }
  if (atdDailyCache[date]) return atdDailyCache[date];
  const copy = () => readLs<Record<string, any>>(LS_ATD.DAILY_PREFIX + date, {});
  if (!rtdb) return copy();
  if (!dailyLoads[date]) {
    dailyLoads[date] = get(ref(rtdb, `attendance/daily/${date}`)).then((snap) => {
      atdDailyCache[date] = snap.val() || {};
      saveDaily(date, atdDailyCache[date]);
      return atdDailyCache[date];
    }).catch(copy).finally(() => { delete dailyLoads[date]; });
  }
  return dailyLoads[date];
}

const isGeneral = (dept: unknown) => (String(dept || '').trim() || 'General').toLowerCase() === 'general';
const punchTimes = (rec: any): string[] =>
  (Array.isArray(rec?.punches) && rec.punches.length > 0 ? rec.punches : [rec?.first_punch]).filter(Boolean);

function getActiveUsersList() {
  return Object.values(atdUsersCache || {}).filter(
    (u: any) => u && !String(u.employee_code || '').startsWith('Del_')
  );
}

export const attendanceFirebaseApi = {
  async getAttendanceStatus() {
    await watchMetadata();
    const meta = atdMetadataCache || {};
    return {
      success: true,
      connected: meta.device_status === 'online',
      device_status: meta.device_status || 'online',
      current_ip: meta.device_ip || '192.168.1.201',
      device: { model: meta.device_model, serial_number: meta.device_serial, firmware_version: meta.firmware },
      device_model: meta.device_model || 'ZKTeco',
      device_serial: meta.device_serial || '',
      firmware: meta.firmware || '',
      last_sync: meta.last_sync || meta.cloud_synced_at || '',
      total_logs: meta.total_logs || 0,
      total_users: meta.total_users || 0,
    };
  },

  /** Counts like the server (database.py get_dashboard_stats): General is left out unless it is asked for. */
  async getAttendanceStats(department = '') {
    const [, , , dailyMap] = await Promise.all([watchUsers(), watchLiveToday(), watchMetadata(), getDailyMap(localDate())]);
    const today = localDate();
    const lt = atdLiveTodayCache || {};
    const wanted = (dept: unknown) => (department
      ? String(dept || '').toUpperCase() === department.toUpperCase()
      : !isGeneral(dept));
    const users = getActiveUsersList().filter((u: any) => wanted(u.department));
    const punches = users.map((u: any) => punchTimes(dailyMap[String(u.enroll_number || '')]).length);
    const recent = (Array.isArray(lt.recent_punches) ? lt.recent_punches : []).map((p: any) => {
      const user = atdUsersCache[String(p.enroll_number || '')];
      const name = user?.name || p.user_name || p.name || '';
      return {
        ...p,
        user_name: name,
        name,
        date: p.date || lt.date || (p.timestamp ? String(p.timestamp).split(' ')[0] : ''),
        department: user?.department || p.department || 'General',
      };
    }).filter((p: any) => wanted(p.department));
    return {
      success: true,
      stats: {
        total_users: users.length,
        today_present: punches.filter((n) => n > 0).length,
        today_punches: punches.reduce((sum, n) => sum + n, 0),
        total_logs: atdMetadataCache?.total_logs || 0,
        recent_punches: recent.slice(0, 10),
        today_date: today,
      },
    };
  },

  async getAttendanceDepartments() {
    const [, dailyMap] = await Promise.all([watchUsers(), getDailyMap(localDate())]);
    const byDept = new Map<string, { department: string; total_users: number; present_today: number }>();
    for (const u of getActiveUsersList()) {
      if (isGeneral(u.department)) continue;
      const dept = String(u.department).trim();
      const entry = byDept.get(dept) || { department: dept, total_users: 0, present_today: 0 };
      entry.total_users += 1;
      if (punchTimes(dailyMap[String(u.enroll_number || '')]).length > 0) entry.present_today += 1;
      byDept.set(dept, entry);
    }
    return { success: true, departments: Array.from(byDept.values()).sort((a, b) => a.department.localeCompare(b.department)) };
  },

  async getAttendanceSheet(date = '', departments: string[] = [], excludeGeneral = true) {
    const targetDate = date || localDate();
    const [, dailyMap] = await Promise.all([watchUsers(), getDailyMap(targetDate)]); // both load at the same time
    const deptFilter = new Set(departments.map((d) => d.toUpperCase()));

    const users = getActiveUsersList().filter((u: any) => {
      const d = String(u.department || 'General').trim();
      if (excludeGeneral && d.toLowerCase() === 'general' && !deptFilter.has('GENERAL')) return false;
      if (deptFilter.size > 0 && !deptFilter.has(d.toUpperCase())) return false;
      return true;
    });

    const attendance: any[] = [];
    const classesMap = new Map<string, {
      department: string;
      name: string;
      all_students: any[];
      present_students: any[];
      absent_students: any[];
      present: number;
      absent: number;
      present_count: number;
      absent_count: number;
      total: number;
      present_percentage: number;
    }>();
    let totalPresent = 0;

    for (const u of users) {
      const enroll = String(u.enroll_number || '');
      const dept = String(u.department || 'General').trim() || 'General';
      const rec = dailyMap[enroll];
      const isPresent = Boolean(rec && String(rec.status || 'Present').toLowerCase() === 'present');
      if (isPresent) totalPresent += 1;
      const firstIn = rec?.first_in || rec?.first_punch || rec?.in_time || '';
      const lastOut = rec?.last_out || rec?.last_punch || rec?.out_time || '';
      const pCount = rec?.punch_count ?? rec?.punches_count ?? (Array.isArray(rec?.punches) ? rec.punches.length : 0);
      const row = {
        enroll_number: enroll,
        name: u.name || rec?.name || '',
        display_name: u.name || rec?.name || '',
        department: dept,
        designation: u.designation || '',
        contact: u.contact || '',
        gender: u.gender || '',
        gender_sure: Boolean(u.gender_sure),
        status: isPresent ? 'Present' : 'Absent',
        is_present: isPresent ? 1 : 0,
        first_punch: firstIn,
        last_punch: lastOut,
        first_in: firstIn,
        last_out: lastOut,
        in_time: firstIn,
        out_time: lastOut,
        punches: rec?.punches || [],
        punches_count: pCount,
        punch_count: pCount,
      };
      attendance.push(row);
      if (!classesMap.has(dept)) {
        classesMap.set(dept, {
          department: dept,
          name: `Class ${dept}`,
          all_students: [],
          present_students: [],
          absent_students: [],
          present: 0,
          absent: 0,
          present_count: 0,
          absent_count: 0,
          total: 0,
          present_percentage: 0,
        });
      }
      const cls = classesMap.get(dept)!;
      cls.all_students.push(row);
      cls.total += 1;
      if (isPresent) {
        cls.present += 1;
        cls.present_count += 1;
        cls.present_students.push(row);
      } else {
        cls.absent += 1;
        cls.absent_count += 1;
        cls.absent_students.push(row);
      }
    }

    attendance.sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
    const classes = Array.from(classesMap.values())
      .map((c) => ({
        ...c,
        present_percentage: c.total > 0 ? Number(((c.present_count / c.total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => a.department.localeCompare(b.department));

    const totalStudents = attendance.length;
    const totalAbsent = totalStudents - totalPresent;
    const overallPct = totalStudents > 0 ? Number(((totalPresent / totalStudents) * 100).toFixed(1)) : 0;
    let formattedDate = targetDate;
    try {
      const dObj = new Date(targetDate + 'T00:00:00');
      if (!isNaN(dObj.getTime())) {
        formattedDate = dObj.toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
      }
    } catch (_) {}

    return {
      success: true,
      date: targetDate,
      formatted_date: formattedDate,
      attendance,
      classes,
      total_students: totalStudents,
      total_present: totalPresent,
      total_absent: totalAbsent,
      overall_percentage: overallPct,
    };
  },

  async getAttendanceLogs(params: any = {}) {
    const dateFrom = params.date_from || localDate();
    const dateTo = params.date_to || dateFrom;
    const dept = String(params.department || '').trim().toUpperCase();
    const search = String(params.search || '').trim().toLowerCase();
    const page = Number(params.page || 1);
    const perPage = Number(params.per_page || 50);

    // Each day is one read, so a long range shows its newest 31 days (first_date tells the page).
    const dates: string[] = [];
    const first = new Date(dateFrom + 'T00:00:00');
    const d = new Date(dateTo + 'T00:00:00');
    for (; d >= first && dates.length < 31; d.setDate(d.getDate() - 1)) dates.push(localDate(d));
    const cutOff = d >= first;

    let done = 0;
    const [days] = await Promise.all([
      Promise.all(dates.map(async (day) => {
        const map = await getDailyMap(day);
        done += 1;
        params.onProgress?.(done, dates.length);
        return [day, map] as const;
      })),
      watchUsers(),
    ]);

    const logs: any[] = [];
    for (const [day, map] of days) {
      for (const [key, rec] of Object.entries<any>(map)) {
        if (!rec || typeof rec !== 'object') continue;
        const enroll = String(rec.enroll_number || key);
        const user = atdUsersCache[enroll];
        const name = user?.name || rec.name || '';
        const department = user?.department || rec.department || 'General';
        if (dept && department.toUpperCase() !== dept) continue;
        if (search && ![enroll, name, department].some((v) => String(v).toLowerCase().includes(search))) continue;
        for (const t of punchTimes(rec)) {
          logs.push({
            id: `${day} ${t} ${enroll}`,
            enroll_number: enroll,
            user_name: name,
            name,
            department,
            date: day,
            time: t,
            timestamp: `${day} ${t}`,
            verify_mode: 1,
            in_out_mode: 0,
          });
        }
      }
    }

    logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    const startIdx = (page - 1) * perPage;
    return {
      success: true,
      logs: logs.slice(startIdx, startIdx + perPage),
      total: logs.length,
      first_date: cutOff ? dates[dates.length - 1] : '',
    };
  },

  async getAttendanceUsers(params: any = {}) {
    await watchUsers();
    const search = String(params.search || '').trim().toLowerCase();
    const dept = String(params.department || '').trim().toUpperCase();
    const privilege = params.privilege;
    const page = Number(params.page || 1);
    const perPage = Number(params.per_page || 50);

    let list = getActiveUsersList().filter((u: any) => {
      if (dept && String(u.department || '').toUpperCase() !== dept) return false;
      if (privilege !== undefined && privilege !== '' && String(u.privilege) !== String(privilege)) return false;
      if (search) {
        const n = String(u.name || '').toLowerCase();
        const e = String(u.enroll_number || '').toLowerCase();
        if (!n.includes(search) && !e.includes(search)) return false;
      }
      return true;
    });

    list.sort((a: any, b: any) => String(a.department || '').localeCompare(String(b.department || '')) || String(a.name || '').localeCompare(String(b.name || '')));
    const total = list.length;
    const startIdx = (page - 1) * perPage;
    return { success: true, users: list.slice(startIdx, startIdx + perPage), total };
  },

  /** The same rules as the server (database.py get_exam_absence_report): an exam counts once a mark is entered in that class file. */
  async getAttendanceExamAbsentees(date = '', departments: string[] = []) {
    const targetDate = date || localDate();
    const [sheet, { files }, improvement] = await Promise.all([
      this.getAttendanceSheet(targetDate, departments, true),
      scorecardsApi.getFiles(),
      scorecardsApi.getImprovementStudents(),
    ]);
    const [year, month, day] = targetDate.split('-').map(Number);
    const tables = await Promise.all(files.map(async (file) => ({
      file, base: file.replace(/\.csv$/i, '').split('_')[0].toUpperCase(), ...(await scorecardsApi.getCSVData(file)),
    })));
    const isMark = (v: string) => Boolean(v) && !['-', 'A', 'AB', 'ABSENT', 'N/A', 'NA'].includes(v.toUpperCase());
    const takes = (name: string, base: string, header: string) => {
      if (!/^[#^]/.test(header)) return true;
      const student: any = improvement.students.find((x: any) => String(x.class || '').toUpperCase() === base
        && String(x.clean_name || '').toUpperCase() === name.trim().toUpperCase());
      const letters = header.split(' ')[1] || '';
      return (student?.subjects || []).some((x: string) => x.toUpperCase() !== 'CS' && letters.includes(x[0].toUpperCase()));
    };

    const exams = new Set<string>();
    const deptExams: Record<string, Set<string>> = {};
    // Attendance number -> every exam of the day in the student's files: header -> what is in the cell
    const roster: Record<string, Map<string, string>> = {};
    for (const { base, headers, rows, attendance_matches } of tables) {
      const cols = headers.map((h, i) => [h, i] as const).filter(([h, i]) => {
        const m = i > 2 && h.match(/^[*#^]*\s*(\d{1,2})\/(\d{1,2})/);
        return m && Number(m[1]) === day && Number(m[2]) === month
          && examDate(day, month).getFullYear() === year && rows.some((row) => isMark(row[i]));
      });
      for (const [h] of cols) {
        exams.add(h);
        (deptExams[base] ||= new Set()).add(h);
      }
      rows.forEach((row, n) => {
        const enroll = attendance_matches[n]?.enroll;
        if (!enroll) return;
        const cells = (roster[enroll] ||= new Map());
        for (const [h, i] of cols) if ((isMark(row[i]) || takes(row[1], base, h)) && !isMark(cells.get(h) || '')) cells.set(h, row[i]);
      });
    }

    const present = sheet.attendance.filter((s: any) => s.is_present);
    const absentees: any[] = [];
    let scored = 0;
    for (const s of present) {
      const dept = deptExams[String(s.department).toUpperCase()];
      if (!dept) continue;
      const cells = roster[s.enroll_number];
      if (cells && cells.size === 0) continue; // no exam in this student's section
      const blank = cells ? [...cells].filter(([, v]) => !isMark(v)) : [];
      if (cells && blank.length === 0) {
        scored += 1;
        continue;
      }
      absentees.push({
        ...s,
        exams: blank.map(([h]) => h),
        exam_status: !cells ? 'No Score Entry' : blank.some(([, v]) => v) ? 'Marked Absent (AB)' : 'Blank / Unentered',
        reason: cells
          ? `Present on biometric, score absent for ${blank.map(([h]) => h).join(', ')}`
          : 'Present on biometric, but no exam score entry found',
      });
    }
    return {
      success: true,
      date: targetDate,
      daily_exams: Array.from(exams),
      total_biometric_present: exams.size > 0 ? scored + absentees.length : present.length,
      total_with_score: scored,
      total_exam_absent: absentees.length,
      absentees,
      // The subjects each student takes in improvement exams are saved only on the server.
      note: improvement.students.length === 0 && [...exams].some((h) => /^[#^]/.test(h))
        ? 'Improvement exam: missing students are listed only on the attendance server.' : '',
    };
  },

  async getAttendanceCloudStatus() {
    await watchMetadata();
    const meta = atdMetadataCache || {};
    return {
      success: true,
      enabled: true,
      connected: true,
      database_url: 'https://aims-plus-evaluation-default-rtdb.asia-southeast1.firebasedatabase.app',
      last_sync_time: meta.cloud_synced_at || meta.last_sync || '',
      last_sync_status: 'success',
      lifetime_synced: true,
      total_synced_logs: meta.total_logs || 0,
      is_syncing: false,
      last_error: null,
    };
  },

  async pullAttendanceFromCloud() {
    if (!rtdb) return { success: false, message: 'Firebase not initialized' };
    const [u, l, m] = await Promise.all([
      get(ref(rtdb, 'attendance/users')),
      get(ref(rtdb, 'attendance/live_today')),
      get(ref(rtdb, 'attendance/metadata')),
    ]);
    atdUsersCache = u.val() || {};
    atdLiveTodayCache = l.val() || {};
    atdMetadataCache = m.val() || {};
    writeLs(LS_ATD.USERS, atdUsersCache);
    writeLs(LS_ATD.LIVE_TODAY, atdLiveTodayCache);
    writeLs(LS_ATD.METADATA, atdMetadataCache);
    notifyAtdUpdated('all');
    return { success: true, message: 'Pulled latest attendance data from Firebase RTDB.' };
  },

  async triggerAttendanceCloudSync() {
    return this.pullAttendanceFromCloud();
  },

  async getAttendanceBackups() {
    return { success: true, backups: [] };
  },
  async getAttendanceSyncHistory() {
    return { success: true, history: [] };
  },
  async createAttendanceBackup() {
    return { success: false, message: '', error: 'Backups are made on the local AIMS Attendance server.' };
  },
  async syncAttendanceDevice() {
    return { success: false, message: 'Direct ZKTeco hardware sync runs on the local AIMS Attendance server.', error: 'Direct ZKTeco hardware sync runs on the local AIMS Attendance server.' };
  },
  async scanAttendanceDevice() {
    return { success: false, devices: [], message: 'Network scan requires the local AIMS Attendance server.', error: 'Network scan requires the local AIMS Attendance server.' };
  },
  async setAttendanceDeviceIp() {
    return { success: false, message: 'Device IP config requires the local AIMS Attendance server.', error: 'Device IP config requires the local AIMS Attendance server.' };
  },
  async syncAttendanceEmployees() {
    return { success: false, message: 'SmartOffice MDB sync runs on the local AIMS Attendance server.', error: 'SmartOffice MDB sync runs on the local AIMS Attendance server.' };
  },
  async importAttendanceOldData() {
    return { success: false, message: 'Historical MDB import runs on the local AIMS Attendance server.', error: 'Historical MDB import runs on the local AIMS Attendance server.' };
  },
  async startAttendanceLifetimeCloudSync() {
    return { success: true, message: 'Lifetime logs are already synced in Firebase RTDB.' };
  },
  async pullAttendanceLifetimeFromCloud() {
    return this.pullAttendanceFromCloud();
  },
};
