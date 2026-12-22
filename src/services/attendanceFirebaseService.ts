import { ref, get, onValue } from 'firebase/database';
import { rtdb } from './firebaseService';
import { ensureScorecardsRealtimeSync } from './scorecardsFirebaseService';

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

let atdListenersStarted = false;
let atdInitPromise: Promise<void> | null = null;

function notifyAtdUpdated(scope: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('aims:atd-rtdb-updated', { detail: { scope } }));
  }
}

export function ensureAttendanceRealtimeSync(): Promise<void> {
  if (!rtdb) return Promise.resolve();
  if (!atdListenersStarted) {
    atdListenersStarted = true;
    onValue(ref(rtdb, 'attendance/users'), (snap) => {
      atdUsersCache = snap.val() || {};
      writeLs(LS_ATD.USERS, atdUsersCache);
      notifyAtdUpdated('users');
    });
    onValue(ref(rtdb, 'attendance/live_today'), (snap) => {
      atdLiveTodayCache = snap.val() || {};
      writeLs(LS_ATD.LIVE_TODAY, atdLiveTodayCache);
      notifyAtdUpdated('live_today');
    });
    onValue(ref(rtdb, 'attendance/metadata'), (snap) => {
      atdMetadataCache = snap.val() || {};
      writeLs(LS_ATD.METADATA, atdMetadataCache);
      notifyAtdUpdated('metadata');
    });
  }

  if (Object.keys(atdUsersCache).length > 0 && Object.keys(atdMetadataCache).length > 0) {
    return Promise.resolve();
  }
  if (!atdInitPromise) {
    atdInitPromise = Promise.all([
      get(ref(rtdb, 'attendance/users')).then((s) => { atdUsersCache = s.val() || {}; writeLs(LS_ATD.USERS, atdUsersCache); }),
      get(ref(rtdb, 'attendance/live_today')).then((s) => { atdLiveTodayCache = s.val() || {}; writeLs(LS_ATD.LIVE_TODAY, atdLiveTodayCache); }),
      get(ref(rtdb, 'attendance/metadata')).then((s) => { atdMetadataCache = s.val() || {}; writeLs(LS_ATD.METADATA, atdMetadataCache); }),
    ]).then(() => {
      notifyAtdUpdated('all');
    }).catch(() => {});
  }
  return atdInitPromise;
}

async function getDailyMap(dateStr: string): Promise<Record<string, any>> {
  const cleanDate = dateStr || new Date().toISOString().split('T')[0];
  if (atdDailyCache[cleanDate]) return atdDailyCache[cleanDate];
  const cached = readLs<Record<string, any> | null>(LS_ATD.DAILY_PREFIX + cleanDate, null);
  if (cached && !rtdb) return cached;
  if (rtdb) {
    try {
      const snap = await get(ref(rtdb, `attendance/daily/${cleanDate}`));
      const val = snap.val() || {};
      atdDailyCache[cleanDate] = val;
      writeLs(LS_ATD.DAILY_PREFIX + cleanDate, val);
      return val;
    } catch {
      return cached || {};
    }
  }
  return cached || {};
}

function getActiveUsersList() {
  return Object.values(atdUsersCache || {}).filter(
    (u: any) => u && !String(u.employee_code || '').startsWith('Del_')
  );
}

export const attendanceFirebaseApi = {
  async getAttendanceStatus() {
    await ensureAttendanceRealtimeSync();
    const meta = atdMetadataCache || {};
    return {
      success: true,
      connected: meta.device_status === 'online',
      device_status: meta.device_status || 'online',
      current_ip: meta.device_ip || '192.168.1.201',
      device_model: meta.device_model || 'ZKTeco',
      device_serial: meta.device_serial || '',
      firmware: meta.firmware || '',
      last_sync: meta.last_sync || meta.cloud_synced_at || '',
      total_logs: meta.total_logs || 0,
      total_users: meta.total_users || getActiveUsersList().length,
    };
  },

  async getAttendanceStats(department = '') {
    await ensureAttendanceRealtimeSync();
    const lt = atdLiveTodayCache || {};
    const meta = atdMetadataCache || {};
    const users = getActiveUsersList().filter(
      (u: any) => !department || String(u.department || '').toUpperCase() === department.toUpperCase()
    );
    const recent = Array.isArray(lt.recent_punches) ? lt.recent_punches : [];
    const filteredRecent = (department
      ? recent.filter((p: any) => String(p.department || '').toUpperCase() === department.toUpperCase())
      : recent
    ).map((p: any) => {
      const userObj = atdUsersCache[String(p.enroll_number || '')];
      const resolvedName = p.user_name || p.name || userObj?.name || '';
      return {
        ...p,
        user_name: resolvedName,
        name: resolvedName,
        date: p.date || lt.date || (p.timestamp ? String(p.timestamp).split(' ')[0] : ''),
        department: p.department || userObj?.department || 'General',
      };
    });
    return {
      success: true,
      stats: {
        total_users: department ? users.length : (lt.total_users || users.length),
        today_present: lt.total_present || 0,
        today_punches: filteredRecent.length,
        total_logs: meta.total_logs || 0,
        recent_punches: filteredRecent,
        date: lt.date || new Date().toISOString().split('T')[0],
      },
    };
  },

  async getAttendanceDepartments() {
    await ensureAttendanceRealtimeSync();
    const lt = atdLiveTodayCache || {};
    const todayStr = new Date().toISOString().split('T')[0];
    const dailyMap = lt.date === todayStr ? await getDailyMap(todayStr) : {};
    const users = getActiveUsersList();
    const byDept = new Map<string, { department: string; total_users: number; present_today: number }>();

    for (const u of users) {
      const dept = String(u.department || 'General').trim() || 'General';
      if (!byDept.has(dept)) {
        byDept.set(dept, { department: dept, total_users: 0, present_today: 0 });
      }
      const entry = byDept.get(dept)!;
      entry.total_users += 1;
      const enroll = String(u.enroll_number || '');
      if (dailyMap[enroll] && String(dailyMap[enroll].status || '').toLowerCase() === 'present') {
        entry.present_today += 1;
      }
    }

    // Fallback to live_today.departments if dailyMap not yet populated
    if (lt.departments && typeof lt.departments === 'object') {
      for (const [dept, val] of Object.entries<any>(lt.departments)) {
        if (byDept.has(dept) && byDept.get(dept)!.present_today === 0) {
          byDept.get(dept)!.present_today = typeof val === 'number' ? val : (val?.present || 0);
        }
      }
    }

    const list = Array.from(byDept.values()).sort((a, b) => a.department.localeCompare(b.department));
    return { success: true, departments: list };
  },

  async getAttendanceSheet(date = '', departments: string[] = [], excludeGeneral = true) {
    await ensureAttendanceRealtimeSync();
    const targetDate = date || new Date().toISOString().split('T')[0];
    const dailyMap = await getDailyMap(targetDate);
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
    await ensureAttendanceRealtimeSync();
    const dateFrom = params.date_from || new Date().toISOString().split('T')[0];
    const dateTo = params.date_to || dateFrom;
    const dept = String(params.department || '').trim().toUpperCase();
    const search = String(params.search || '').trim().toLowerCase();
    const page = Number(params.page || 1);
    const perPage = Number(params.per_page || 50);

    // Collect daily maps for dates between dateFrom and dateTo (up to 14 days for fast client query)
    const dates: string[] = [];
    const start = new Date(dateFrom + 'T00:00:00');
    const end = new Date(dateTo + 'T00:00:00');
    for (let d = new Date(start); d <= end && dates.length < 14; d.setDate(d.getDate() + 1)) {
      dates.push(d.toISOString().split('T')[0]);
    }
    if (dates.length === 0) dates.push(dateFrom);

    const logs: any[] = [];
    for (const dStr of dates) {
      const dailyMap = await getDailyMap(dStr);
      for (const rec of Object.values<any>(dailyMap)) {
        if (!rec || typeof rec !== 'object') continue;
        const rDept = String(rec.department || 'General').toUpperCase();
        if (dept && rDept !== dept) continue;
        const rName = String(rec.name || '').toLowerCase();
        const rEnroll = String(rec.enroll_number || '').toLowerCase();
        if (search && !rName.includes(search) && !rEnroll.includes(search)) continue;
        const punches = Array.isArray(rec.punches) && rec.punches.length > 0 ? rec.punches : [rec.first_punch || ''];
        for (const t of punches) {
          if (!t) continue;
          logs.push({
            enroll_number: rec.enroll_number,
            user_name: rec.name,
            name: rec.name,
            department: rec.department || 'General',
            date: dStr,
            time: t,
            timestamp: `${dStr} ${t}`,
            verify_mode: 1,
            in_out_mode: 0,
          });
        }
      }
    }

    logs.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    const total = logs.length;
    const startIdx = (page - 1) * perPage;
    return { success: true, logs: logs.slice(startIdx, startIdx + perPage), total };
  },

  async getAttendanceUsers(params: any = {}) {
    await ensureAttendanceRealtimeSync();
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

  async getAttendanceExamAbsentees(date = '', departments: string[] = []) {
    await Promise.all([ensureAttendanceRealtimeSync(), ensureScorecardsRealtimeSync()]);
    const targetDate = date || new Date().toISOString().split('T')[0];
    const sheet = await this.getAttendanceSheet(targetDate, departments, true);
    const present = (sheet.attendance || []).filter((s: any) => s.status === 'Present');
    const [, mm, dd] = targetDate.split('-');
    const dateKey = `${dd}-${mm}`;

    const rawStudents = JSON.parse(localStorage.getItem('aims_sc_cache_students_v1') || '{}');
    const dailyExamsSet = new Set<string>();
    const scoredNames = new Set<string>();

    for (const sData of Object.values<any>(rawStudents || {})) {
      if (!sData || typeof sData !== 'object') continue;
      const results = sData.exam_results || {};
      for (const [docId, info] of Object.entries<any>(results)) {
        if (docId.startsWith(dateKey) && info && info.score !== undefined && info.score !== null && info.score !== '') {
          dailyExamsSet.add(String(info.subject || docId));
          scoredNames.add(String(sData.name || '').trim().toUpperCase());
        }
      }
    }

    const absentees = present.filter((p: any) => !scoredNames.has(String(p.name || '').trim().toUpperCase()));
    return {
      success: true,
      date: targetDate,
      daily_exams: Array.from(dailyExamsSet),
      total_biometric_present: present.length,
      total_with_score: present.length - absentees.length,
      total_exam_absent: absentees.length,
      absentees,
    };
  },

  async getAttendanceCloudStatus() {
    await ensureAttendanceRealtimeSync();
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
  async syncAttendanceDevice() {
    return { success: false, message: 'Direct ZKTeco hardware sync runs on the local AIMS Attendance server.' };
  },
  async scanAttendanceDevice() {
    return { success: false, devices: [], message: 'Network scan requires the local AIMS Attendance server.' };
  },
  async setAttendanceDeviceIp() {
    return { success: false, message: 'Device IP config requires the local AIMS Attendance server.' };
  },
  async syncAttendanceEmployees() {
    return { success: false, message: 'SmartOffice MDB sync runs on the local AIMS Attendance server.' };
  },
  async importAttendanceOldData() {
    return { success: false, message: 'Historical MDB import runs on the local AIMS Attendance server.' };
  },
  async startAttendanceLifetimeCloudSync() {
    return { success: true, message: 'Lifetime logs are already synced in Firebase RTDB.' };
  },
  async pullAttendanceLifetimeFromCloud() {
    return this.pullAttendanceFromCloud();
  },
};
