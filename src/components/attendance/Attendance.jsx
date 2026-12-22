import React from 'react';
import * as MaterialUI from '@mui/material';
import { attendanceFirebaseApi as api } from '../../services/attendanceFirebaseService';
import '../scorecards/legacyGlobals.jsx';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
}

// AIMS Biometric Attendance Client - Full React Component
var { useState, useEffect, useRef, useMemo } = React;
var { 
    Box, Typography, Button, IconButton, TextField, Select, MenuItem, FormControl, 
    InputLabel, Chip, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress, 
    Tabs, Tab, Paper, Table, TableHead, TableBody, TableRow, TableCell, TablePagination, 
    Switch, FormControlLabel, Tooltip, Alert, LinearProgress, Grid, Divider, Badge
} = MaterialUI;

window.Attendance = function Attendance() {
    // --- Navigation Sub-Tabs ---
    const [subTab, setSubTab] = useState(0); // 0: Overview, 1: Attendance Sheet, 2: Logs, 3: Users, 4: Cloud Sync, 5: Backups & Settings
    
    // --- Global State ---
    const [loading, setLoading] = useState(false);
    const [statusData, setStatusData] = useState(null);
    const [stats, setStats] = useState(null);
    const [departments, setDepartments] = useState([]);
    const [syncingDevice, setSyncingDevice] = useState(false);
    const [syncingCloud, setSyncingCloud] = useState(false);
    const [pullingCloud, setPullingCloud] = useState(false);
    const [pullingLifetime, setPullingLifetime] = useState(false);
    const [alertMsg, setAlertMsg] = useState(null); // { type: 'success'|'error'|'info', text: '' }

    // --- Modals ---
    const [scanModalOpen, setScanModalOpen] = useState(false);
    const [ipModalOpen, setIpModalOpen] = useState(false);
    const [printModalOpen, setPrintModalOpen] = useState(false);
    const [printDate, setPrintDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [printClasses, setPrintClasses] = useState([]);
    const [printOrientation, setPrintOrientation] = useState('portrait');
    const [printColumns, setPrintColumns] = useState(3);
    const [printStatusFilter, setPrintStatusFilter] = useState('all'); // 'all' | 'present_only' | 'absent_only' | 'unified_az'
    const [printSheetData, setPrintSheetData] = useState(null);
    const [printSheetLoading, setPrintSheetLoading] = useState(false);
    const [copyModalOpen, setCopyModalOpen] = useState(false);
    const [copyTargetDept, setCopyTargetDept] = useState('All');
    const [copyFilterStatus, setCopyFilterStatus] = useState('All'); // 'All', 'Present', 'Absent'
    const [copyIncludeNumbers, setCopyIncludeNumbers] = useState(true);
    const [copyUppercase, setCopyUppercase] = useState(true);
    const [customIp, setCustomIp] = useState('192.168.1.201');
    const [scanningNetwork, setScanningNetwork] = useState(false);
    const [discoveredDevices, setDiscoveredDevices] = useState([]);

    // --- Sub-Tab 1: Attendance Sheet State ---
    const todayStr = new Date().toISOString().split('T')[0];
    const [sheetDate, setSheetDate] = useState(todayStr);
    const [sheetDept, setSheetDept] = useState(() => {
        return (window.AIMSState && window.AIMSState.getSelectedClass()) || 'All';
    });
    const [excludeGeneral, setExcludeGeneral] = useState(true);
    const [sheetData, setSheetData] = useState(null);
    const [sheetLoading, setSheetLoading] = useState(false);
    const [sheetSearch, setSheetSearch] = useState('');
    const [sheetStatusFilter, setSheetStatusFilter] = useState('All'); // 'All', 'Present', 'Absent'
    const [sheetViewMode, setSheetViewMode] = useState('sheet'); // 'sheet' | 'exam_absent'
    const [sheetSort, setSheetSort] = useState('name'); // 'name' | 'earliest' | 'latest' (first punch)
    const [genderView, setGenderView] = useState('all'); // 'all' | 'girls_first' | 'boys_first' | 'girls' | 'boys' | 'unset'
    const [examAbsenceData, setExamAbsenceData] = useState(null);
    const [examAbsenceLoading, setExamAbsenceLoading] = useState(false);
    const [printExamAbsenceOpen, setPrintExamAbsenceOpen] = useState(false);

    useEffect(() => {
        const handler = (e) => {
            if (e.detail && e.detail.className) {
                setSheetDept(e.detail.className);
            }
        };
        window.addEventListener('aims:class-changed', handler);
        return () => window.removeEventListener('aims:class-changed', handler);
    }, []);

    // --- Sub-Tab 2: Punch Logs State ---
    const [logs, setLogs] = useState([]);
    const [logsTotal, setLogsTotal] = useState(0);
    const [logsPage, setLogsPage] = useState(0);
    const [logsPerPage, setLogsPerPage] = useState(50);
    const [logsDateFrom, setLogsDateFrom] = useState(todayStr);
    const [logsDateTo, setLogsDateTo] = useState(todayStr);
    const [logsDept, setLogsDept] = useState('');
    const [logsSearch, setLogsSearch] = useState('');
    const [logsLoading, setLogsLoading] = useState(false);

    // --- Sub-Tab 3: Enrolled Users State ---
    const [users, setUsers] = useState([]);
    const [usersTotal, setUsersTotal] = useState(0);
    const [usersPage, setUsersPage] = useState(0);
    const [usersPerPage, setUsersPerPage] = useState(50);
    const [usersSearch, setUsersSearch] = useState('');
    const [usersDept, setUsersDept] = useState('');
    const [usersPrivilege, setUsersPrivilege] = useState('');
    const [usersLoading, setUsersLoading] = useState(false);

    // --- Sub-Tab 4: Cloud Sync & Backups ---
    const [cloudStatus, setCloudStatus] = useState(null);
    const [backups, setBackups] = useState([]);
    const [syncHistory, setSyncHistory] = useState([]);

    // --- Initial Load ---
    const fetchGlobalData = async () => {
        try {
            const [stRes, statsRes, deptRes, cloudRes] = await Promise.all([
                api.getAttendanceStatus(),
                api.getAttendanceStats(),
                api.getAttendanceDepartments(),
                api.getAttendanceCloudStatus()
            ]);
            if (stRes.success) {
                setStatusData(stRes);
                if (stRes.current_ip) setCustomIp(stRes.current_ip);
            }
            if (statsRes.success) setStats(statsRes.stats);
            if (deptRes.success) setDepartments(deptRes.departments || []);
            if (cloudRes.success) setCloudStatus(cloudRes);
        } catch (e) {
            console.error('Error fetching attendance overview:', e);
        }
    };

    const livePollRef = useRef({});
    livePollRef.current = {
        subTab, sheetViewMode, sheetDate, sheetDept, excludeGeneral,
        logsDateFrom, logsDateTo, logsDept, logsSearch, logsPage, logsPerPage
    };

    useEffect(() => {
        fetchGlobalData();
        const interval = setInterval(() => {
            fetchGlobalData();
            const cur = livePollRef.current;
            if (cur.subTab === 0 || (cur.subTab === 1 && cur.sheetViewMode === 'sheet')) {
                fetchSheet(true);
            } else if (cur.subTab === 2) {
                fetchLogs(true);
            }
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    // --- Fetch Attendance Sheet ---
    const fetchSheet = async (silent = false) => {
        if (!silent) setSheetLoading(true);
        try {
            const cur = livePollRef.current;
            const dDate = cur.sheetDate || sheetDate;
            const dDept = cur.sheetDept !== undefined ? cur.sheetDept : sheetDept;
            const dExcl = cur.excludeGeneral !== undefined ? cur.excludeGeneral : excludeGeneral;
            const depts = (dDept && dDept !== 'All') ? [dDept] : [];
            const res = await api.getAttendanceSheet(dDate, depts, dExcl);
            if (res.success) {
                setSheetData(res);
            }
        } catch (e) {
            if (!silent) console.error('Error loading attendance sheet:', e);
        } finally {
            if (!silent) setSheetLoading(false);
        }
    };

    // --- Fetch Print Modal Classwise Sheet (AIMS-ATTANDENCE Style) ---
    const fetchPrintSheet = async (targetDate, targetClasses) => {
        if (!targetClasses || targetClasses.length === 0) {
            setPrintSheetData(null);
            return;
        }
        setPrintSheetLoading(true);
        try {
            const includeGeneral = targetClasses.includes('General');
            const res = await api.getAttendanceSheet(targetDate, targetClasses, !includeGeneral);
            if (res.success) {
                setPrintSheetData(res);
            }
        } catch (e) {
            console.error('Error loading print attendance sheet:', e);
        } finally {
            setPrintSheetLoading(false);
        }
    };

    const openClasswisePrintModal = (deptOverride = null) => {
        const activeDepts = (departments || []).filter(d => d.department !== 'General').map(d => d.department);
        let initClasses = [];
        if (deptOverride && deptOverride !== 'All') {
            initClasses = [deptOverride];
        } else if (sheetDept && sheetDept !== 'All') {
            initClasses = [sheetDept];
        } else {
            initClasses = activeDepts.length > 0 ? activeDepts : (sheetData?.classes || []).map(c => c.department);
        }
        const targetDate = sheetDate || todayStr;
        setPrintDate(targetDate);
        setPrintClasses(initClasses);
        setPrintOrientation('portrait');
        setPrintModalOpen(true);
        fetchPrintSheet(targetDate, initClasses);
    };

    useEffect(() => {
        if (printModalOpen) {
            fetchPrintSheet(printDate, printClasses);
        }
    }, [printDate, printClasses, printModalOpen]);

    // --- Fetch Exam Absentees (Present on Biometric, Missing Exam Score) ---
    const fetchExamAbsentees = async () => {
        setExamAbsenceLoading(true);
        try {
            const depts = (sheetDept && sheetDept !== 'All') ? [sheetDept] : [];
            const res = await api.getAttendanceExamAbsentees(sheetDate, depts);
            if (res.success) {
                setExamAbsenceData(res);
            }
        } catch (e) {
            console.error('Error loading exam absentees:', e);
        } finally {
            setExamAbsenceLoading(false);
        }
    };

    useEffect(() => {
        if (subTab === 1) {
            if (sheetViewMode === 'exam_absent') {
                fetchExamAbsentees();
            } else {
                fetchSheet();
            }
        } else if (subTab === 0) {
            fetchSheet();
        }
    }, [sheetDate, sheetDept, excludeGeneral, subTab, sheetViewMode]);

    // --- Fetch Logs ---
    const fetchLogs = async (silent = false) => {
        if (!silent) setLogsLoading(true);
        try {
            const cur = livePollRef.current;
            const res = await api.getAttendanceLogs({
                date_from: cur.logsDateFrom ?? logsDateFrom,
                date_to: cur.logsDateTo ?? logsDateTo,
                department: cur.logsDept ?? logsDept,
                search: cur.logsSearch ?? logsSearch,
                page: (cur.logsPage ?? logsPage) + 1,
                per_page: cur.logsPerPage ?? logsPerPage
            });
            if (res.success) {
                setLogs(res.logs || []);
                setLogsTotal(res.total || 0);
            }
        } catch (e) {
            if (!silent) console.error('Error fetching logs:', e);
        } finally {
            if (!silent) setLogsLoading(false);
        }
    };

    useEffect(() => {
        if (subTab === 2) {
            fetchLogs();
        }
    }, [subTab, logsPage, logsPerPage, logsDateFrom, logsDateTo, logsDept]);

    // --- Fetch Users ---
    const fetchUsers = async () => {
        setUsersLoading(true);
        try {
            const res = await api.getAttendanceUsers({
                search: usersSearch,
                department: usersDept,
                privilege: usersPrivilege || undefined,
                page: usersPage + 1,
                per_page: usersPerPage
            });
            if (res.success) {
                setUsers(res.users || []);
                setUsersTotal(res.total || 0);
            }
        } catch (e) {
            console.error('Error fetching users:', e);
        } finally {
            setUsersLoading(false);
        }
    };

    useEffect(() => {
        if (subTab === 3) {
            fetchUsers();
        }
    }, [subTab, usersPage, usersPerPage, usersDept, usersPrivilege]);

    // --- Fetch Backups & History ---
    const fetchBackupsAndHistory = async () => {
        try {
            const [bRes, hRes, cRes] = await Promise.all([
                api.getAttendanceBackups(),
                api.getAttendanceSyncHistory(),
                api.getAttendanceCloudStatus()
            ]);
            if (bRes.success) setBackups(bRes.backups || []);
            if (hRes.success) setSyncHistory(hRes.history || []);
            if (cRes.success) setCloudStatus(cRes);
        } catch (e) {
            console.error('Error fetching backups/history:', e);
        }
    };

    useEffect(() => {
        if (subTab === 4 || subTab === 5) {
            fetchBackupsAndHistory();
        }
    }, [subTab]);

    // --- Actions ---
    const handleSyncDevice = async () => {
        setSyncingDevice(true);
        setAlertMsg(null);
        try {
            const res = await api.syncAttendanceDevice();
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message });
                fetchGlobalData();
                fetchSheet();
            } else {
                setAlertMsg({ type: 'error', text: res.error || 'Sync failed.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Error connecting to device: ' + e.toString() });
        } finally {
            setSyncingDevice(false);
        }
    };

    const handleSyncCloud = async () => {
        setSyncingCloud(true);
        setAlertMsg(null);
        try {
            const res = await api.triggerAttendanceCloudSync();
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message });
                fetchGlobalData();
            } else {
                setAlertMsg({ type: 'error', text: res.message || 'Cloud sync failed.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Cloud sync error: ' + e.toString() });
        } finally {
            setSyncingCloud(false);
        }
    };

    const handleLifetimeSync = async () => {
        if (!window.confirm('Start full lifetime cloud sync? This will push all 31,000+ historical logs to Firebase in the background.')) return;
        try {
            const res = await api.startAttendanceLifetimeCloudSync();
            setAlertMsg({ type: 'info', text: res.message });
            fetchBackupsAndHistory();
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Lifetime sync error: ' + e.toString() });
        }
    };

    const handlePullCloud = async () => {
        setPullingCloud(true);
        setAlertMsg(null);
        try {
            const res = await api.pullAttendanceFromCloud();
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message || 'Successfully synced latest data from Cloud.' });
                fetchGlobalData();
                fetchSheet();
                if (subTab === 2) fetchLogs();
                if (subTab === 3) fetchUsers();
            } else {
                setAlertMsg({ type: 'error', text: res.error || 'Failed to load data from Cloud.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Cloud load error: ' + e.toString() });
        } finally {
            setPullingCloud(false);
        }
    };

    const handlePullLifetimeCloud = async () => {
        if (!window.confirm('Download full lifetime attendance archive (all months, 31,500+ logs) from Firebase Cloud to local database? This runs safely in the background.')) return;
        setPullingLifetime(true);
        try {
            const res = await api.pullAttendanceLifetimeFromCloud();
            setAlertMsg({ type: 'info', text: res.message || 'Lifetime cloud download started in background.' });
            setTimeout(() => {
                fetchGlobalData();
                fetchSheet();
                if (subTab === 2) fetchLogs();
                if (subTab === 3) fetchUsers();
            }, 3000);
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Lifetime cloud pull error: ' + e.toString() });
        } finally {
            setPullingLifetime(false);
        }
    };

    // --- Copy Names as Text Helpers ---
    const copyToClipboard = (text, successMsg = 'Copied to clipboard!') => {
        if (!text) {
            setAlertMsg({ type: 'info', text: 'Nothing to copy.' });
            return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                setAlertMsg({ type: 'success', text: successMsg });
            }).catch(() => {
                fallbackCopy(text, successMsg);
            });
        } else {
            fallbackCopy(text, successMsg);
        }
    };

    const fallbackCopy = (text, successMsg) => {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        try {
            document.execCommand('copy');
            setAlertMsg({ type: 'success', text: successMsg });
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Failed to copy text: ' + e.toString() });
        }
        document.body.removeChild(textarea);
    };

    const formatStudentListText = (studentList, options = {}) => {
        if (!studentList || studentList.length === 0) return '';
        const { uppercase = true, numbered = true } = options;
        return studentList.map((st, idx) => {
            let name = (st.name || st.display_name || st.user_name || '').trim();
            if (uppercase) name = name.toUpperCase();
            if (numbered) return `${idx + 1}. ${name}`;
            return name;
        }).join('\n');
    };

    const handleQuickCopyClass = (c, filter = 'All') => {
        let list = [];
        let label = '';
        if (filter === 'Present') {
            list = c.present_students || (c.all_students || []).filter(s => s.status === 'Present' || s.is_present === 1);
            label = `${c.name || c.department} Present (${list.length})`;
        } else if (filter === 'Absent') {
            list = c.absent_students || (c.all_students || []).filter(s => s.status === 'Absent' || s.is_present === 0);
            label = `${c.name || c.department} Absent (${list.length})`;
        } else {
            list = c.all_students || [];
            label = `${c.name || c.department} All (${list.length})`;
        }
        if (!list || list.length === 0) {
            setAlertMsg({ type: 'info', text: `No ${filter !== 'All' ? filter.toLowerCase() : ''} students found in ${c.name || c.department} to copy.` });
            return;
        }
        const text = formatStudentListText(list, { uppercase: true, numbered: true });
        copyToClipboard(text, `Copied ${list.length} names (${label}) as text!`);
    };

    const handleCopyCurrentSheet = (filter = null) => {
        const f = filter || sheetStatusFilter;
        let rows = filteredSheetRows;
        if (filter && filter !== 'All') {
            rows = (sheetData?.attendance || []).filter(r => (filter === 'Present' ? (r.status === 'Present' || r.is_present === 1) : (r.status === 'Absent' || r.is_present === 0)));
        }
        if (!rows || rows.length === 0) {
            setAlertMsg({ type: 'info', text: 'No student names in current selection to copy.' });
            return;
        }
        const text = formatStudentListText(rows, { uppercase: true, numbered: true });
        const label = `${sheetDept === 'All' ? 'All Classes' : sheetDept} ${f !== 'All' ? f : ''} (${rows.length})`;
        copyToClipboard(text, `Copied ${rows.length} student names (${label.trim()}) as text!`);
    };

    const handleScanNetwork = async () => {
        setScanningNetwork(true);
        setDiscoveredDevices([]);
        try {
            const res = await api.scanAttendanceDevice();
            if (res.success) {
                setDiscoveredDevices(res.discovered_devices || []);
                setAlertMsg({ type: 'success', text: res.message });
                fetchGlobalData();
            } else {
                setAlertMsg({ type: 'error', text: res.message });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Scan error: ' + e.toString() });
        } finally {
            setScanningNetwork(false);
        }
    };

    const handleSetIp = async () => {
        if (!customIp.trim()) return;
        setLoading(true);
        try {
            const res = await api.setAttendanceDeviceIp(customIp.trim());
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message });
                setIpModalOpen(false);
                fetchGlobalData();
            } else {
                setAlertMsg({ type: 'error', text: res.error || 'Failed to connect to IP.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Error: ' + e.toString() });
        } finally {
            setLoading(false);
        }
    };

    const handleSyncProfiles = async () => {
        setLoading(true);
        try {
            const res = await api.syncAttendanceEmployees();
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message });
                fetchGlobalData();
                fetchUsers();
            } else {
                setAlertMsg({ type: 'error', text: res.error || 'Profile sync failed.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Error: ' + e.toString() });
        } finally {
            setLoading(false);
        }
    };

    const handleImportOldData = async () => {
        if (!window.confirm('Import historical SmartOffice logs from SmartOffice.mdb?')) return;
        setLoading(true);
        try {
            const res = await api.importAttendanceOldData();
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message });
                fetchGlobalData();
                fetchSheet();
            } else {
                setAlertMsg({ type: 'error', text: res.error || 'Import failed.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Error: ' + e.toString() });
        } finally {
            setLoading(false);
        }
    };

    const handleCreateBackup = async () => {
        setLoading(true);
        try {
            const res = await api.createAttendanceBackup();
            if (res.success) {
                setAlertMsg({ type: 'success', text: res.message });
                fetchBackupsAndHistory();
            } else {
                setAlertMsg({ type: 'error', text: res.error || 'Backup creation failed.' });
            }
        } catch (e) {
            setAlertMsg({ type: 'error', text: 'Error: ' + e.toString() });
        } finally {
            setLoading(false);
        }
    };

    const isOnline = statusData?.connected;
    const activeIp = statusData?.current_ip || '192.168.1.201';
    const activePort = statusData?.current_port || 4370;

    // --- Boys / girls and sort order: used by the sheet, Copy as Text and the print preview ---
    const isHere = r => r.is_present == 1 || r.status === 'P' || r.status === 'Present';
    const GENDER_GROUPS = [['F', 'Girls'], ['M', 'Boys'], ['', 'Not set']];
    const arrangeStudents = (list, orderOnly = false) => {
        const only = { girls: 'F', boys: 'M', unset: '' }[genderView];
        const rank = { girls_first: ['F', 'M', ''], boys_first: ['M', 'F', ''] }[genderView];
        const punch = r => (isHere(r) && (r.first_in || r.in_time)) || '';
        return (list || [])
            .filter(r => orderOnly || only === undefined || (r.gender || '') === only)
            .map((r, i) => [r, i])
            .sort(([a, i], [b, j]) => {
                if (rank && a.gender !== b.gender) return rank.indexOf(a.gender || '') - rank.indexOf(b.gender || '');
                if (sheetSort !== 'name' && punch(a) !== punch(b)) {
                    // Students without a punch come last in both directions.
                    if (!punch(a) || !punch(b)) return punch(a) ? -1 : 1;
                    return (punch(a) < punch(b) ? -1 : 1) * (sheetSort === 'latest' ? -1 : 1);
                }
                return i - j;
            })
            .map(([r]) => r);
    };
    const splitGenders = list => genderView.endsWith('_first')
        ? GENDER_GROUPS.map(([g, label]) => ({ label, items: list.filter(r => (r.gender || '') === g) })).filter(g => g.items.length)
            .sort((a, b) => list.indexOf(a.items[0]) - list.indexOf(b.items[0]))
        : [{ label: { girls: 'Girls', boys: 'Boys', unset: 'Boy / girl not set' }[genderView] || '', items: list }];

    const saveGender = async (row, gender) => {
        const change = (g, sure) => setSheetData(d => {
            const fix = list => (list || []).map(r => r.enroll_number === row.enroll_number ? { ...r, gender: g, gender_sure: sure } : r);
            return d && {
                ...d, attendance: fix(d.attendance),
                classes: (d.classes || []).map(c => ({ ...c, all_students: fix(c.all_students), present_students: fix(c.present_students), absent_students: fix(c.absent_students) }))
            };
        });
        change(gender, gender !== '');
        try {
            const res = await api.setAttendanceGender(row.enroll_number, gender);
            if (!res.success) throw new Error(res.error || 'Not saved');
            fetchSheet(true);
        } catch (e) {
            change(row.gender, row.gender_sure);
            setAlertMsg({ type: 'error', text: `Boy/girl was not saved for ${row.name}. ${e.message}` });
        }
    };

    const sortControls = (rows = sheetData?.attendance || []) => {
        const count = g => rows.filter(r => (r.gender || '') === g).length;
        return (
            <>
                <FormControl size="small" sx={{ minWidth: { xs: 'calc(50% - 6px)', sm: 165 } }}>
                    <InputLabel>Sort by</InputLabel>
                    <Select value={sheetSort} label="Sort by" SelectDisplayProps={{ 'aria-label': 'Sort by' }} onChange={e => setSheetSort(e.target.value)}>
                        <MenuItem value="name">Name (A–Z)</MenuItem>
                        <MenuItem value="earliest">Punch time, earliest first</MenuItem>
                        <MenuItem value="latest">Punch time, latest first</MenuItem>
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: { xs: 'calc(50% - 6px)', sm: 150 } }}>
                    <InputLabel>Boys / Girls</InputLabel>
                    <Select value={genderView} label="Boys / Girls" SelectDisplayProps={{ 'aria-label': 'Boys / Girls' }} onChange={e => setGenderView(e.target.value)}>
                        <MenuItem value="all">Together</MenuItem>
                        <MenuItem value="girls_first">Girls first</MenuItem>
                        <MenuItem value="boys_first">Boys first</MenuItem>
                        <MenuItem value="girls">Girls only ({count('F')})</MenuItem>
                        <MenuItem value="boys">Boys only ({count('M')})</MenuItem>
                        <MenuItem value="unset">Not set ({count('')})</MenuItem>
                    </Select>
                </FormControl>
            </>
        );
    };

    const genderCell = r => {
        const look = { M: ['Boy', '#1d4ed8', '#dbeafe'], F: ['Girl', '#a21caf', '#fae8ff'] };
        // The web app shows the group; it is set on the attendance server's page.
        if (!api.setAttendanceGender) return r.gender ? <span style={{ color: look[r.gender][1], fontWeight: 700, fontSize: 12 }}>{look[r.gender][0]}{r.gender_sure ? '' : '?'}</span> : '—';
        return (
            <Box role="group" aria-label={`Boy or girl: ${r.name}`} sx={{ display: 'inline-flex', gap: 0.5 }}>
                {['M', 'F'].map(g => {
                    const [label, color, bg] = look[g];
                    const on = r.gender === g;
                    return (
                        <Box
                            key={g} component="button" type="button" aria-pressed={on && Boolean(r.gender_sure)}
                            title={on && !r.gender_sure ? `${label}? Suggested from the name. Tap to confirm.` : label}
                            onClick={() => saveGender(r, on && r.gender_sure ? '' : g)}
                            sx={{
                                font: 'inherit', fontSize: 11, fontWeight: 700, minWidth: 42, height: 24, px: 0.75, borderRadius: '6px', cursor: 'pointer',
                                border: `1px ${on && !r.gender_sure ? 'dashed' : 'solid'} ${on ? color : 'rgba(0,0,0,0.14)'}`,
                                bgcolor: on && r.gender_sure ? bg : '#fff', color: on ? color : '#8a8175'
                            }}
                        >
                            {label}{on && !r.gender_sure ? '?' : ''}
                        </Box>
                    );
                })}
            </Box>
        );
    };

    // Filtered Sheet Rows
    const filteredSheetRows = useMemo(() => {
        if (!sheetData) return [];
        let rows = sheetData.attendance;
        if (!rows && sheetData.classes) {
            rows = [];
            sheetData.classes.forEach(c => {
                if (c.all_students) rows.push(...c.all_students);
            });
        }
        if (!rows || !Array.isArray(rows)) return [];
        return arrangeStudents(rows.filter(row => {
            if (sheetStatusFilter === 'Present' && !isHere(row)) return false;
            if (sheetStatusFilter === 'Absent' && isHere(row)) return false;
            if (sheetSearch) {
                const q = sheetSearch.toLowerCase();
                const nameMatch = (row.name || row.display_name || '').toLowerCase().includes(q);
                const enrollMatch = (row.enroll_number || '').toLowerCase().includes(q);
                if (!nameMatch && !enrollMatch) return false;
            }
            return true;
        }));
    }, [sheetData, sheetStatusFilter, sheetSearch, sheetSort, genderView]);

    // Filtered Exam Absentees (Present in Biometric, Missing Score in Exam)
    const filteredExamAbsentees = useMemo(() => {
        if (!examAbsenceData || !examAbsenceData.absentees) return [];
        return examAbsenceData.absentees.filter(row => {
            if (sheetSearch) {
                const q = sheetSearch.toLowerCase();
                const nameMatch = (row.name || '').toLowerCase().includes(q);
                const enrollMatch = (row.enroll_number || '').toLowerCase().includes(q);
                const deptMatch = (row.department || '').toLowerCase().includes(q);
                if (!nameMatch && !enrollMatch && !deptMatch) return false;
            }
            return true;
        });
    }, [examAbsenceData, sheetSearch]);

    // Copy Text Preview Data
    const previewStudents = useMemo(() => {
        if (!sheetData) return [];
        let list = [];
        if (copyTargetDept === 'All') {
            list = sheetData.attendance || [];
            if (!list.length && sheetData.classes) {
                list = [];
                sheetData.classes.forEach(c => {
                    if (c.all_students) list.push(...c.all_students);
                });
            }
        } else {
            const c = (sheetData.classes || []).find(cls => cls.department === copyTargetDept);
            if (c) {
                list = c.all_students || [];
            } else {
                list = (sheetData.attendance || []).filter(s => s.department === copyTargetDept);
            }
        }

        if (copyFilterStatus === 'Present') {
            list = list.filter(s => s.status === 'Present' || s.is_present === 1);
        } else if (copyFilterStatus === 'Absent') {
            list = list.filter(s => s.status === 'Absent' || s.is_present === 0);
        }
        return arrangeStudents(list);
    }, [sheetData, copyTargetDept, copyFilterStatus, sheetSort, genderView]);

    const generatedCopyText = useMemo(() => {
        return formatStudentListText(previewStudents, {
            uppercase: copyUppercase,
            numbered: copyIncludeNumbers
        });
    }, [previewStudents, copyUppercase, copyIncludeNumbers]);

    // --- Fast Synchronous Portal Print Engine (Works in Chrome, Edge, & WebView2; Zero React/MUI Layout Lag) ---
    const triggerFastPrint = (bodyHtml, orientation = 'portrait', extraCss = '') => {
        const pageOrient = orientation === 'landscape' ? 'landscape' : 'portrait';
        let styleEl = document.getElementById('aims-print-portal-style');
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'aims-print-portal-style';
            document.head.appendChild(styleEl);
        }
        styleEl.textContent = `
          #aims-print-portal { display: none; }
          @media print {
            @page { size: A4 ${pageOrient}; margin: 5mm 6mm; }
            body.printing-attendance > *:not(#aims-print-portal) {
              display: none !important;
            }
            body.printing-attendance #aims-print-portal {
              display: block !important;
              width: 100% !important;
              background: #ffffff !important;
              color: #000000 !important;
              font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              font-size: 7.5pt;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #aims-print-portal .print-sheet-header {
              display: flex; justify-content: space-between; align-items: center;
              border-bottom: 1.5px solid #0f172a; padding-bottom: 0.35rem; margin-bottom: 0.55rem;
              page-break-after: avoid; break-after: avoid;
            }
            #aims-print-portal .print-institution { font-size: 1.05rem; font-weight: 800; letter-spacing: -0.3px; text-transform: uppercase; color: #0f172a; line-height: 1.1; }
            #aims-print-portal .print-report-title { font-size: 0.78rem; font-weight: 700; color: #475569; }
            #aims-print-portal .print-meta-summary { display: flex; gap: 0.75rem; font-size: 0.76rem; font-weight: 600; color: #334155; }
            #aims-print-portal .print-class-block {
              border: 1px solid #475569; border-radius: 3px; margin-bottom: 2.5mm;
              page-break-inside: auto; break-inside: auto; overflow: hidden;
            }
            #aims-print-portal .print-class-header {
              background: #ffffff; color: #000000; border-bottom: 1px solid #475569;
              padding: 1.5mm 2.5mm; display: flex; justify-content: space-between; align-items: center;
              font-weight: 700; font-size: 7.5pt; page-break-after: avoid; break-after: avoid;
            }
            #aims-print-portal .print-class-stats { font-size: 7.2pt; font-weight: 600; color: #0f172a; }
            #aims-print-portal .print-subgroup-header {
              display: flex; align-items: center; padding: 0.8mm 1.5mm; font-size: 7pt; font-weight: 800;
              letter-spacing: 0.5px; text-transform: uppercase; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0;
              background: #f1f5f9; page-break-after: avoid; break-after: avoid;
              -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
            }
            #aims-print-portal .print-subgroup-header.present { color: #15803d; background: #f0fdf4; border-color: #bbf7d0; }
            #aims-print-portal .print-subgroup-header.absent { color: #b91c1c; background: #fef2f2; border-color: #fecaca; margin-top: 1mm; }
            #aims-print-portal .print-three-col-grid {
              display: grid; grid-template-columns: repeat(var(--print-columns, 3), 1fr);
              gap: 1.5mm; padding: 1.2mm; background: #ffffff; width: 100%; align-items: start;
            }
            #aims-print-portal .print-column { display: flex; flex-direction: column; gap: 0.8mm; min-width: 0; }
            #aims-print-portal .print-student-item {
              display: flex; align-items: center; justify-content: space-between;
              padding: 0.5mm 1mm; border-radius: 2px; font-size: 6.8pt;
              border-bottom: 1px solid #cbd5e1; background: transparent; gap: 0.3rem;
              line-height: 1.15; overflow: hidden; page-break-inside: avoid; break-inside: avoid;
            }
            #aims-print-portal .print-student-item.present { border-left: 2.2px solid #16a34a; }
            #aims-print-portal .print-student-item.absent { border-left: 2.2px solid #dc2626; background: #fff8f8; }
            #aims-print-portal .print-student-id { font-weight: 700; font-family: monospace; font-size: 7pt; color: #475569; min-width: 24px; flex-shrink: 0; }
            #aims-print-portal .print-student-name { flex: 1; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #0f172a; }
            #aims-print-portal .print-student-status { font-size: 6.5pt; font-weight: 800; padding: 0.04rem 0.25rem; border-radius: 3px; flex-shrink: 0; min-width: 14px; text-align: center; line-height: 1.2; }
            #aims-print-portal .print-student-status.status-p { background: #dcfce7; color: #15803d; border: 1px solid #86efac; }
            #aims-print-portal .print-student-status.status-a { background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; }
            #aims-print-portal .no-print { display: none !important; }
            #aims-print-portal table.normal-print-table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
            #aims-print-portal table.normal-print-table th, #aims-print-portal table.normal-print-table td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
            #aims-print-portal table.normal-print-table th { background: #f1f5f9; font-weight: 800; }
            ${extraCss}
          }
        `;

        let portal = document.getElementById('aims-print-portal');
        if (!portal) {
            portal = document.createElement('div');
            portal.id = 'aims-print-portal';
            document.body.appendChild(portal);
        }
        portal.style.setProperty('--print-columns', String(printColumns || 3));
        portal.innerHTML = bodyHtml;

        document.body.classList.add('printing-attendance');
        const cleanup = () => {
            document.body.classList.remove('printing-attendance');
            if (portal) portal.innerHTML = '';
            window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
        setTimeout(cleanup, 3000);
    };

    const escapePrintHtml = (str) => {
        if (str === undefined || str === null) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    };

    const sortStudentsAZ = (a, b) => {
        const nameA = (a.display_name || a.name || '').trim().toLowerCase();
        const nameB = (b.display_name || b.name || '').trim().toLowerCase();
        if (nameA < nameB) return -1;
        if (nameA > nameB) return 1;
        return (parseInt(a.enroll_number, 10) || 0) - (parseInt(b.enroll_number, 10) || 0);
    };

    const chunkIntoColumns = (items, numCols = 3) => {
        if (!items || items.length === 0) return [];
        const cols = [];
        let start = 0;
        for (let i = 0; i < numCols; i++) {
            const remainingItems = items.length - start;
            const remainingCols = numCols - i;
            const count = Math.ceil(remainingItems / remainingCols);
            cols.push(items.slice(start, start + count));
            start += count;
        }
        return cols;
    };

    const renderSubgroupHtmlString = (title, students, statusType, numCols) => {
        if (!students || students.length === 0) {
            if (statusType === 'absent') {
                return `<div class="print-subgroup-header absent" style="background:#f0fdf4; border-color:#bbf7d0; color:#15803d"><span>ABSENT (0) — None (100% Attendance)</span></div>`;
            }
            if (statusType === 'present') {
                return `<div class="print-subgroup-header present" style="background:#fef2f2; border-color:#fecaca; color:#b91c1c"><span>PRESENT (0) — No Attendance Punches</span></div>`;
            }
            return '';
        }
        const columns = chunkIntoColumns(students, numCols);
        const headerClass = statusType === 'present' ? 'present' : (statusType === 'absent' ? 'absent' : '');
        return `
          <div class="print-subgroup-header ${headerClass}">
            <span>${escapePrintHtml(title.toUpperCase())} (${students.length})</span>
          </div>
          <div class="print-three-col-grid" style="--print-columns:${numCols}">
            ${columns.map(col => `
              <div class="print-column">
                ${col.map(s => {
                    const isPresent = s.is_present == 1 || s.status === 'P' || s.status === 'Present';
                    return `
                      <div class="print-student-item ${isPresent ? 'present' : 'absent'}">
                        <span class="print-student-id">#${escapePrintHtml(s.enroll_number)}</span>
                        <span class="print-student-name">${escapePrintHtml(s.display_name || s.name)}</span>
                        <span class="print-student-status ${isPresent ? 'status-p' : 'status-a'}">${isPresent ? 'P' : 'A'}</span>
                      </div>
                    `;
                }).join('')}
              </div>
            `).join('')}
          </div>
        `;
    };

    const groupsHtml = (title, students, statusType, numCols) => splitGenders(students)
        .map(g => renderSubgroupHtmlString(g.label ? `${title} · ${g.label}` : title, g.items, statusType, numCols)).join('');

    const handlePrintClasswise = () => {
        const data = printSheetData || sheetData;
        if (!data) return;
        const numCols = Math.min(6, Math.max(1, parseInt(printColumns, 10) || 3));
        let html = `
          <div class="print-sheet-header">
            <div>
              <div class="print-institution">AIMS LEARNING / AIMS PLUS</div>
              <div class="print-report-title">Daily Attendance Report — <strong>${escapePrintHtml(data.formatted_date || printDate)}</strong></div>
            </div>
            <div class="print-meta-summary">
              <div>Enrolled: <strong>${data.total_students || 0}</strong></div>
              <div>Present: <strong style="color:#15803d">${data.total_present || 0}</strong> (${data.overall_percentage || 0}%)</div>
              <div>Absent: <strong style="color:#b91c1c">${data.total_absent || 0}</strong></div>
            </div>
          </div>
        `;
        (data.classes || []).forEach(c => {
            const presentList = arrangeStudents((c.present_students || []).slice().sort(sortStudentsAZ));
            const absentList = arrangeStudents((c.absent_students || []).slice().sort(sortStudentsAZ));
            html += `
              <div class="print-class-block">
                <div class="print-class-header">
                  <div>CLASS ${escapePrintHtml((c.department || '').toUpperCase())}</div>
                  <div class="print-class-stats">
                    Present: <strong>${c.present_count}</strong> / Absent: <strong>${c.absent_count}</strong> (Total: ${c.total}) — <strong>${c.present_percentage}%</strong>
                  </div>
                </div>
            `;
            if (printStatusFilter === 'present_only') {
                html += groupsHtml('Present', presentList, 'present', numCols);
            } else if (printStatusFilter === 'absent_only') {
                html += groupsHtml('Absent', absentList, 'absent', numCols);
            } else if (printStatusFilter === 'unified_az') {
                const unified = arrangeStudents((c.all_students || [...presentList, ...absentList]).slice().sort(sortStudentsAZ));
                html += groupsHtml(sheetSort === 'name' ? 'All Students (A-Z)' : 'All Students (punch time)', unified, 'unified', numCols);
            } else {
                html += groupsHtml('Present', presentList, 'present', numCols);
                html += groupsHtml('Absent', absentList, 'absent', numCols);
            }
            html += `</div>`;
        });
        triggerFastPrint(html, printOrientation);
    };

    const handlePrintNormal = () => {
        const data = printSheetData || sheetData;
        let rows = [];
        if (data?.attendance) {
            rows = data.attendance;
        } else if (data?.classes) {
            data.classes.forEach(c => {
                (c.all_students || [...(c.present_students || []), ...(c.absent_students || [])]).forEach(s => {
                    rows.push({
                        enroll_number: s.enroll_number,
                        name: s.display_name || s.name,
                        department: s.department || c.department,
                        gender: s.gender,
                        status: (s.is_present == 1 || s.status === 'P' || s.status === 'Present') ? 'Present' : 'Absent',
                        first_in: s.first_in || s.in_time || '—',
                        last_out: s.last_out || s.out_time || '—'
                    });
                });
            });
        }
        rows = arrangeStudents(rows).map(r => ({ ...r, status: isHere(r) ? 'Present' : 'Absent' }));
        if (printStatusFilter === 'present_only') {
            rows = rows.filter(r => r.status === 'Present');
        } else if (printStatusFilter === 'absent_only') {
            rows = rows.filter(r => r.status !== 'Present');
        }
        const batchLabel = printClasses.length === 0 ? 'All Batches' : printClasses.join(', ');
        const html = `
          <div style="text-align:center; padding-bottom:10px; margin-bottom:10px; border-bottom:2px solid #1a1714;">
            <div style="font-size:18px; font-weight:900; letter-spacing:-0.5px;">AIMS</div>
            <div style="font-size:12px; font-weight:700; color:#059669; margin-top:2px;">DAILY BIOMETRIC ATTENDANCE REPORT</div>
            <div style="display:flex; justify-content:space-between; margin-top:8px; font-size:11px; font-weight:600;">
              <span><strong>Date:</strong> ${escapePrintHtml(data?.formatted_date || printDate)}</span>
              <span><strong>Batch:</strong> ${escapePrintHtml(batchLabel)}</span>
              <span><strong>Present:</strong> ${data?.total_present || 0} / ${data?.total_students || rows.length}</span>
            </div>
          </div>
          <table class="normal-print-table">
            <thead>
              <tr>
                <th>#</th><th>ID</th><th>Student Name</th><th>Batch</th><th style="text-align:center">Status</th><th>First IN</th><th>Last OUT</th><th style="width:90px">Signature</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td style="font-family:monospace; font-weight:700;">${escapePrintHtml(r.enroll_number)}</td>
                  <td style="font-weight:700;">${escapePrintHtml(r.name)}</td>
                  <td>${escapePrintHtml(r.department)}</td>
                  <td style="text-align:center; font-weight:800; color:${r.status === 'Present' ? '#047857' : '#b91c1c'};">${escapePrintHtml(r.status)}</td>
                  <td style="font-family:monospace;">${escapePrintHtml(r.first_in || '—')}</td>
                  <td style="font-family:monospace;">${escapePrintHtml(r.last_out || '—')}</td>
                  <td></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
        triggerFastPrint(html, printOrientation, '@page { margin: 10mm; }');
    };

    const copyClassNamesFromPrint = (c, filter = 'all') => {
        const pList = (c.present_students || []).slice().sort(sortStudentsAZ);
        const aList = (c.absent_students || []).slice().sort(sortStudentsAZ);
        const deptUpper = (c.department || '').toUpperCase();
        let text = '';
        let count = 0;
        if (filter === 'present') {
            count = pList.length;
            text = `CLASS ${deptUpper} - PRESENT (${count}):\n` +
                pList.map((s, idx) => `${idx + 1}. ${(s.display_name || s.name || '').trim().toUpperCase()}`).join('\n');
        } else if (filter === 'absent') {
            count = aList.length;
            text = `CLASS ${deptUpper} - ABSENT (${count}):\n` +
                aList.map((s, idx) => `${idx + 1}. ${(s.display_name || s.name || '').trim().toUpperCase()}`).join('\n');
        } else {
            count = pList.length + aList.length;
            text = `CLASS ${deptUpper} - PRESENT (${pList.length}):\n` +
                (pList.length > 0 ? pList.map((s, idx) => `${idx + 1}. ${(s.display_name || s.name || '').trim().toUpperCase()}`).join('\n') : 'None') +
                `\n\nCLASS ${deptUpper} - ABSENT (${aList.length}):\n` +
                (aList.length > 0 ? aList.map((s, idx) => `${idx + 1}. ${(s.display_name || s.name || '').trim().toUpperCase()}`).join('\n') : 'None');
        }
        copyToClipboard(text, `Copied ${count} names (Class ${c.department})!`);
    };

    const handlePrintExamAbsenceFast = () => {
        const area = document.getElementById('printable-exam-absence-area');
        if (area) {
            triggerFastPrint(area.innerHTML, 'portrait', '@page { margin: 10mm; } table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }');
        }
    };

    return (
        <Box sx={{ width: '100%', pb: 6 }}>
            {/* --- Top Header Action Bar --- */}
            <Box sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: { xs: 1.5, sm: 2 },
                p: { xs: 1.75, sm: 2.5 },
                mb: 3,
                bgcolor: '#ffffff',
                borderRadius: '12px',
                border: '1px solid rgba(0,0,0,0.08)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 }, flexWrap: 'wrap', width: { xs: '100%', md: 'auto' }, justifyContent: { xs: 'space-between', sm: 'flex-start' } }}>
                    {/* Device Status Pill */}
                    <Box 
                        onClick={() => setScanModalOpen(true)}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            px: { xs: 1.25, sm: 1.5 },
                            py: 0.7,
                            borderRadius: '8px',
                            cursor: 'pointer',
                            bgcolor: isOnline ? '#ecfdf5' : '#eff6ff',
                            border: `1px solid ${isOnline ? '#a7f3d0' : '#bfdbfe'}`,
                            transition: 'all 0.15s ease',
                            maxWidth: '100%',
                            '&:hover': { opacity: 0.9 }
                        }}
                        title={isOnline ? "Physical Biometric Machine Connected" : "Remote Device Mode (Loading via Cloud Database)"}
                    >
                        <Box sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            flexShrink: 0,
                            bgcolor: isOnline ? '#10b981' : '#3b82f6',
                            boxShadow: isOnline ? '0 0 8px #10b981' : '0 0 8px #3b82f6'
                        }} />
                        <Typography sx={{ fontSize: { xs: 12, sm: 13 }, fontWeight: 700, color: isOnline ? '#065f46' : '#1e40af', fontFamily: "'JetBrains Mono', monospace", overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {isOnline ? `${activeIp}:${activePort}` : 'Remote Mode (Cloud)'}
                        </Typography>
                        <Chip 
                            label={isOnline ? 'Online' : 'Cloud Fallback'} 
                            size="small" 
                            sx={{ 
                                height: 20, 
                                fontSize: 10.5, 
                                fontWeight: 700,
                                bgcolor: isOnline ? '#d1fae5' : '#dbeafe',
                                color: isOnline ? '#047857' : '#1d4ed8'
                            }} 
                        />
                    </Box>

                    {/* Cloud Sync Status Pill */}
                    <Box 
                        onClick={handlePullCloud}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.75,
                            px: { xs: 1.25, sm: 1.5 },
                            py: 0.7,
                            borderRadius: '8px',
                            cursor: 'pointer',
                            bgcolor: '#f0f9ff',
                            border: '1px solid #bae6fd',
                            transition: 'all 0.15s ease',
                            '&:hover': { opacity: 0.9 }
                        }}
                        title="Click to pull latest attendance from Firebase Cloud Database"
                    >
                        <span className="material-symbols-rounded" style={{ fontSize: 16, color: '#0284c7' }}>cloud_done</span>
                        <Typography sx={{ fontSize: { xs: 12, sm: 13 }, fontWeight: 700, color: '#0369a1' }}>
                            Firebase Cloud: {cloudStatus?.connected !== false ? 'Live' : 'Ready'}
                        </Typography>
                    </Box>
                </Box>

                <Box sx={{
                    display: { xs: 'grid', sm: 'flex' },
                    gridTemplateColumns: { xs: '1fr 1fr', sm: 'none' },
                    alignItems: 'stretch',
                    gap: { xs: 1, sm: 1.25 },
                    flexWrap: 'wrap',
                    width: { xs: '100%', md: 'auto' },
                }}>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 17 }}>print</span>}
                        onClick={() => openClasswisePrintModal()}
                        sx={{ 
                            borderColor: 'rgba(0,0,0,0.15)', 
                            color: '#1a1714',
                            whiteSpace: 'nowrap',
                            fontSize: { xs: 11.5, sm: 13 },
                            py: 0.75,
                            '&:hover': { bgcolor: '#f4f2ee', borderColor: 'rgba(0,0,0,0.25)' }
                        }}
                    >
                        Print Sheet
                    </Button>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 17 }}>radar</span>}
                        onClick={() => setScanModalOpen(true)}
                        sx={{ 
                            borderColor: 'rgba(0,0,0,0.15)', 
                            color: '#1a1714',
                            whiteSpace: 'nowrap',
                            fontSize: { xs: 11.5, sm: 13 },
                            py: 0.75,
                            '&:hover': { bgcolor: '#f4f2ee', borderColor: 'rgba(0,0,0,0.25)' }
                        }}
                    >
                        Scan IP
                    </Button>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={pullingCloud ? <CircularProgress size={16} color="inherit" /> : <span className="material-symbols-rounded" style={{ fontSize: 17, color: '#0284c7' }}>cloud_download</span>}
                        onClick={handlePullCloud}
                        disabled={pullingCloud}
                        sx={{ 
                            borderColor: '#bae6fd', 
                            color: '#0369a1',
                            bgcolor: '#f0f9ff',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            fontSize: { xs: 11.5, sm: 13 },
                            py: 0.75,
                            '&:hover': { bgcolor: '#e0f2fe', borderColor: '#7dd3fc' }
                        }}
                    >
                        {pullingCloud ? 'Pulling...' : 'Pull Cloud'}
                    </Button>
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={syncingDevice ? <CircularProgress size={16} color="inherit" /> : <span className="material-symbols-rounded" style={{ fontSize: 17 }}>sync</span>}
                        onClick={handleSyncDevice}
                        disabled={syncingDevice}
                        sx={{
                            bgcolor: isOnline ? '#059669' : '#2563eb',
                            color: '#ffffff',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            fontSize: { xs: 11.5, sm: 13 },
                            py: 0.75,
                            '&:hover': { bgcolor: isOnline ? '#047857' : '#1d4ed8' }
                        }}
                    >
                        {syncingDevice ? 'Syncing...' : (isOnline ? 'Sync Device' : 'Sync Cloud Mode')}
                    </Button>
                </Box>
            </Box>

            {/* Remote / Offline Mode Alert Banner */}
            {!isOnline && (
                <Alert 
                    severity="info" 
                    icon={<span className="material-symbols-rounded" style={{ color: '#2563eb', fontSize: 22 }}>cloud_sync</span>}
                    sx={{
                        mb: 3,
                        borderRadius: '10px',
                        bgcolor: '#eff6ff',
                        color: '#1e40af',
                        border: '1px solid #bfdbfe',
                        '& .MuiAlert-message': { width: '100%' }
                    }}
                >
                    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', gap: 1.5, width: '100%' }}>
                        <Box sx={{ fontSize: { xs: 12.5, sm: 13.5 }, lineHeight: 1.45 }}>
                            <strong>Remote Device Mode Active:</strong> Physical biometric machine ({activeIp}:{activePort}) is not reachable on this local network. Attendance data, user profiles, and daily sheets are safely loaded from <strong>Firebase Realtime Cloud Database</strong>.
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
                            <Button 
                                variant="outlined" 
                                color="primary" 
                                size="small" 
                                onClick={handlePullCloud} 
                                disabled={pullingCloud}
                                sx={{ fontWeight: 700, bgcolor: '#ffffff' }}
                            >
                                {pullingCloud ? 'Pulling...' : 'Pull Latest from Cloud'}
                            </Button>
                            <Button 
                                color="inherit" 
                                size="small" 
                                onClick={() => setScanModalOpen(true)} 
                                sx={{ fontWeight: 700 }}
                            >
                                Scan Network
                            </Button>
                        </Box>
                    </Box>
                </Alert>
            )}

            {/* Notification Alert Message */}
            {alertMsg && (
                <Alert 
                    severity={alertMsg.type === 'error' ? 'error' : alertMsg.type === 'info' ? 'info' : 'success'} 
                    onClose={() => setAlertMsg(null)}
                    sx={{ mb: 3, borderRadius: '8px' }}
                >
                    {alertMsg.text}
                </Alert>
            )}

            {/* --- Navigation Tabs --- */}
            <Paper sx={{ mb: 3, borderRadius: '10px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                <Tabs 
                    value={subTab} 
                    onChange={(e, val) => setSubTab(val)}
                    variant="scrollable"
                    scrollButtons="auto"
                    allowScrollButtonsMobile
                    sx={{
                        bgcolor: '#ffffff',
                        borderBottom: '1px solid rgba(0,0,0,0.06)',
                        '& .MuiTab-root': {
                            minHeight: { xs: 44, sm: 48 },
                            px: { xs: 1.5, sm: 2 },
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: { xs: 13, sm: 14 },
                            color: '#6b6356',
                            '&.Mui-selected': { color: '#059669' }
                        },
                        '& .MuiTabs-indicator': { backgroundColor: '#059669', height: 3 }
                    }}
                >
                    <Tab icon={<span className="material-symbols-rounded" style={{ fontSize: 19 }}>dashboard</span>} iconPosition="start" label="Overview" />
                    <Tab icon={<span className="material-symbols-rounded" style={{ fontSize: 19 }}>fact_check</span>} iconPosition="start" label="Attendance Sheet" />
                    <Tab icon={<span className="material-symbols-rounded" style={{ fontSize: 19 }}>format_list_bulleted</span>} iconPosition="start" label="Punch Logs" />
                    <Tab icon={<span className="material-symbols-rounded" style={{ fontSize: 19 }}>groups</span>} iconPosition="start" label="Enrolled Users" />
                    <Tab icon={<span className="material-symbols-rounded" style={{ fontSize: 19 }}>cloud_done</span>} iconPosition="start" label="Cloud Sync" />
                    <Tab icon={<span className="material-symbols-rounded" style={{ fontSize: 19 }}>backup</span>} iconPosition="start" label="Backups & Audit" />
                </Tabs>
            </Paper>

            {/* TAB 0: OVERVIEW */}
            {subTab === 0 && (
                <Box>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: { xs: 1.25, sm: 2 }, mb: 3 }}>
                        <Box sx={{ p: { xs: 1.75, sm: 2.5 }, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, gap: 0.5 }}>
                                <Typography sx={{ fontSize: { xs: 10.5, sm: 12 }, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    Today's Punches
                                </Typography>
                                <Box sx={{ width: { xs: 28, sm: 34 }, height: { xs: 28, sm: 34 }, borderRadius: '8px', bgcolor: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669', flexShrink: 0 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 18 }}>touch_app</span>
                                </Box>
                            </Box>
                            <Typography sx={{ fontSize: { xs: 22, sm: 28 }, fontWeight: 800, color: '#1a1714', lineHeight: 1.1 }}>
                                {stats ? stats.today_punches.toLocaleString() : '...'}
                            </Typography>
                            <Typography sx={{ fontSize: { xs: 11, sm: 12 }, color: 'text.secondary', mt: 0.5 }}>
                                Date: {stats?.today_date || todayStr}
                            </Typography>
                        </Box>

                        <Box sx={{ p: { xs: 1.75, sm: 2.5 }, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, gap: 0.5 }}>
                                <Typography sx={{ fontSize: { xs: 10.5, sm: 12 }, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    Present Today
                                </Typography>
                                <Box sx={{ width: { xs: 28, sm: 34 }, height: { xs: 28, sm: 34 }, borderRadius: '8px', bgcolor: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7', flexShrink: 0 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 18 }}>person_check</span>
                                </Box>
                            </Box>
                            <Typography sx={{ fontSize: { xs: 22, sm: 28 }, fontWeight: 800, color: '#0369a1', lineHeight: 1.1 }}>
                                {stats ? stats.today_present.toLocaleString() : '...'}
                            </Typography>
                            <Typography sx={{ fontSize: { xs: 11, sm: 12 }, color: 'text.secondary', mt: 0.5 }}>
                                Active students & staff
                            </Typography>
                        </Box>

                        <Box sx={{ p: { xs: 1.75, sm: 2.5 }, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, gap: 0.5 }}>
                                <Typography sx={{ fontSize: { xs: 10.5, sm: 12 }, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    Total Students
                                </Typography>
                                <Box sx={{ width: { xs: 28, sm: 34 }, height: { xs: 28, sm: 34 }, borderRadius: '8px', bgcolor: '#fdf4ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a855f7', flexShrink: 0 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 18 }}>badge</span>
                                </Box>
                            </Box>
                            <Typography sx={{ fontSize: { xs: 22, sm: 28 }, fontWeight: 800, color: '#1a1714', lineHeight: 1.1 }}>
                                {stats ? stats.total_users.toLocaleString() : '...'}
                            </Typography>
                            <Typography sx={{ fontSize: { xs: 11, sm: 12 }, color: 'text.secondary', mt: 0.5 }}>
                                Active across classes
                            </Typography>
                        </Box>

                        <Box sx={{ p: { xs: 1.75, sm: 2.5 }, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, gap: 0.5 }}>
                                <Typography sx={{ fontSize: { xs: 10.5, sm: 12 }, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    Total Logs
                                </Typography>
                                <Box sx={{ width: { xs: 28, sm: 34 }, height: { xs: 28, sm: 34 }, borderRadius: '8px', bgcolor: '#fffbeb', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706', flexShrink: 0 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 18 }}>storage</span>
                                </Box>
                            </Box>
                            <Typography sx={{ fontSize: { xs: 22, sm: 28 }, fontWeight: 800, color: '#1a1714', lineHeight: 1.1 }}>
                                {stats ? stats.total_logs.toLocaleString() : '...'}
                            </Typography>
                            <Typography sx={{ fontSize: { xs: 11, sm: 12 }, color: 'text.secondary', mt: 0.5 }}>
                                SQLite local archive
                            </Typography>
                        </Box>
                    </Box>

                    {/* Department / Batch Attendance Grid */}
                    <Box sx={{ p: { xs: 1.75, sm: 3 }, mb: 3, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                            <Typography sx={{ fontSize: { xs: 15, sm: 16 }, fontWeight: 800, color: '#1a1714' }}>
                                Batch-wise Attendance Today
                            </Typography>
                            <Button size="small" onClick={() => setSubTab(1)} sx={{ fontWeight: 700, color: '#059669' }}>
                                View Detailed Sheet →
                            </Button>
                        </Box>

                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(5, 1fr)' }, gap: { xs: 1.25, sm: 2 } }}>
                            {(departments || []).filter(d => d.department !== 'General').map(d => {
                                const rate = d.total_users > 0 ? Math.round((d.present_today / d.total_users) * 100) : 0;
                                return (
                                    <Box 
                                        key={d.department}
                                        onClick={() => { setSheetDept(d.department); setSubTab(1); }}
                                        sx={{
                                            p: 2,
                                            borderRadius: '10px',
                                            bgcolor: '#faf9f6',
                                            border: '1px solid rgba(0,0,0,0.06)',
                                            cursor: 'pointer',
                                            transition: 'all 0.15s ease',
                                            '&:hover': { bgcolor: '#ffffff', borderColor: '#059669', transform: 'translateY(-2px)' }
                                        }}
                                    >
                                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                                            <Typography sx={{ fontSize: 15, fontWeight: 800, color: '#1a1714' }}>
                                                {d.department}
                                            </Typography>
                                            <Chip 
                                                label={`${rate}%`} 
                                                size="small" 
                                                sx={{ 
                                                    height: 20, 
                                                    fontSize: 10, 
                                                    fontWeight: 800,
                                                    bgcolor: rate > 60 ? '#ecfdf5' : '#fef2f2',
                                                    color: rate > 60 ? '#059669' : '#dc2626'
                                                }} 
                                            />
                                        </Box>
                                        <Typography sx={{ fontSize: 20, fontWeight: 800, color: '#059669' }}>
                                            {d.present_today} <span style={{ fontSize: 13, fontWeight: 500, color: '#6b6356' }}>/ {d.total_users}</span>
                                        </Typography>
                                        <LinearProgress 
                                            variant="determinate" 
                                            value={rate} 
                                            sx={{ 
                                                mt: 1, 
                                                height: 4, 
                                                borderRadius: 2,
                                                bgcolor: 'rgba(0,0,0,0.06)',
                                                '& .MuiLinearProgress-bar': { bgcolor: rate > 60 ? '#059669' : '#f59e0b' }
                                            }} 
                                        />
                                    </Box>
                                );
                            })}
                        </Box>
                    </Box>

                    {/* Live Stream & Quick Actions Two-Column Layout */}
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, gap: 3 }}>
                        <Box sx={{ p: 3, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 20, color: '#059669' }}>schedule</span>
                                    <Typography sx={{ fontSize: 16, fontWeight: 800, color: '#1a1714' }}>
                                        Live Punch Feed
                                    </Typography>
                                </Box>
                                <Button size="small" onClick={() => setSubTab(2)} sx={{ fontWeight: 700 }}>
                                    View All Logs ({stats?.total_logs || 0}) →
                                </Button>
                            </Box>

                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                {(!stats?.recent_punches || stats.recent_punches.length === 0) ? (
                                    <Typography sx={{ py: 3, textAlign: 'center', color: 'text.secondary', fontSize: 13 }}>
                                        No punch logs recorded for today yet.
                                    </Typography>
                                ) : (
                                    stats.recent_punches.slice(0, 10).map((p, idx) => (
                                        <Box 
                                            key={p.id || idx}
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                p: 1.5,
                                                borderRadius: '8px',
                                                bgcolor: '#faf9f6',
                                                border: '1px solid rgba(0,0,0,0.05)'
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                                <Box sx={{
                                                    width: 36,
                                                    height: 36,
                                                    borderRadius: '50%',
                                                    bgcolor: '#e0f2fe',
                                                    color: '#0369a1',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontWeight: 800,
                                                    fontSize: 13
                                                }}>
                                                    {(p.user_name || 'U').charAt(0).toUpperCase()}
                                                </Box>
                                                <Box>
                                                    <Typography sx={{ fontSize: 14, fontWeight: 700, color: '#1a1714' }}>
                                                        {p.user_name || `Enroll #${p.enroll_number}`}
                                                    </Typography>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.2 }}>
                                                        <Chip label={p.department || 'General'} size="small" sx={{ height: 18, fontSize: 10, fontWeight: 700 }} />
                                                        <Typography sx={{ fontSize: 11, color: 'text.secondary', fontFamily: "'JetBrains Mono', monospace" }}>
                                                            ID: {p.enroll_number}
                                                        </Typography>
                                                    </Box>
                                                </Box>
                                            </Box>
                                            <Box sx={{ textAlign: 'right' }}>
                                                <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#059669', fontFamily: "'JetBrains Mono', monospace" }}>
                                                    {p.time}
                                                </Typography>
                                                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                                                    {p.date}
                                                </Typography>
                                            </Box>
                                        </Box>
                                    ))
                                )}
                            </Box>
                        </Box>

                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                            <Box sx={{ p: 2.5, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                                <Typography sx={{ fontSize: 15, fontWeight: 800, color: '#1a1714', mb: 2 }}>
                                    Hardware Details
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, fontSize: 13 }}>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Model:</Typography>
                                        <Typography sx={{ fontWeight: 700, fontSize: 13 }}>{statusData?.device?.model || 'ZKTeco x2008'}</Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Serial Number:</Typography>
                                        <Typography sx={{ fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{statusData?.device?.serial_number || 'JNP2240400084'}</Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Firmware:</Typography>
                                        <Typography sx={{ fontWeight: 600, fontSize: 12 }}>{statusData?.device?.firmware_version || 'Ver 6.60'}</Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>Device Time:</Typography>
                                        <Typography sx={{ fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{statusData?.device?.device_time || '...'}</Typography>
                                    </Box>
                                </Box>
                                <Divider sx={{ my: 2 }} />
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                    <Button fullWidth size="small" variant="outlined" onClick={() => setIpModalOpen(true)}>
                                        Change IP
                                    </Button>
                                    <Button fullWidth size="small" variant="outlined" onClick={handleScanNetwork} disabled={scanningNetwork}>
                                        {scanningNetwork ? 'Scanning...' : 'Re-Scan'}
                                    </Button>
                                </Box>
                            </Box>

                            <Box sx={{ p: 2.5, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                                <Typography sx={{ fontSize: 15, fontWeight: 800, color: '#1a1714', mb: 2 }}>
                                    Integrations & Maintenance
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                    <Button 
                                        fullWidth 
                                        variant="outlined" 
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>sync_alt</span>}
                                        onClick={handleSyncProfiles}
                                        disabled={loading}
                                        sx={{ justifyContent: 'flex-start', py: 1 }}
                                    >
                                        Sync SmartOffice Profiles
                                    </Button>
                                    <Button 
                                        fullWidth 
                                        variant="outlined" 
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>history</span>}
                                        onClick={handleImportOldData}
                                        disabled={loading}
                                        sx={{ justifyContent: 'flex-start', py: 1 }}
                                    >
                                        Import SmartOffice MDB History
                                    </Button>
                                    <Button 
                                        fullWidth 
                                        variant="outlined" 
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>save</span>}
                                        onClick={handleCreateBackup}
                                        disabled={loading}
                                        sx={{ justifyContent: 'flex-start', py: 1 }}
                                    >
                                        Create Backup Snapshot
                                    </Button>
                                </Box>
                            </Box>
                        </Box>
                    </Box>
                </Box>
            )}

            {/* TAB 1: ATTENDANCE SHEET */}
            {subTab === 1 && (
                <Box>
                    {/* Mode Selector Header */}
                    <Box sx={{ 
                        p: 1.5, 
                        mb: 2.5, 
                        bgcolor: '#ffffff', 
                        borderRadius: '12px', 
                        border: '1px solid rgba(0,0,0,0.08)',
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 1.5
                    }}>
                        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: 'stretch', gap: 1, width: { xs: '100%', md: 'auto' } }}>
                            <Button
                                variant={sheetViewMode === 'sheet' ? 'contained' : 'outlined'}
                                size="small"
                                onClick={() => setSheetViewMode('sheet')}
                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>fact_check</span>}
                                sx={{
                                    borderRadius: '8px',
                                    fontWeight: 700,
                                    textTransform: 'none',
                                    bgcolor: sheetViewMode === 'sheet' ? '#059669' : 'transparent',
                                    borderColor: sheetViewMode === 'sheet' ? '#059669' : 'rgba(0,0,0,0.15)',
                                    color: sheetViewMode === 'sheet' ? '#ffffff' : 'text.primary',
                                    '&:hover': { bgcolor: sheetViewMode === 'sheet' ? '#047857' : 'rgba(0,0,0,0.04)' }
                                }}
                            >
                                Standard Attendance Sheet
                            </Button>
                            <Button
                                variant={sheetViewMode === 'exam_absent' ? 'contained' : 'outlined'}
                                size="small"
                                onClick={() => setSheetViewMode('exam_absent')}
                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>assignment_late</span>}
                                sx={{
                                    borderRadius: '8px',
                                    fontWeight: 700,
                                    textTransform: 'none',
                                    bgcolor: sheetViewMode === 'exam_absent' ? '#d97706' : 'transparent',
                                    borderColor: sheetViewMode === 'exam_absent' ? '#d97706' : 'rgba(0,0,0,0.15)',
                                    color: sheetViewMode === 'exam_absent' ? '#ffffff' : 'text.primary',
                                    '&:hover': { bgcolor: sheetViewMode === 'exam_absent' ? '#b45309' : 'rgba(0,0,0,0.04)' }
                                }}
                            >
                                Exam Absence List
                                {examAbsenceData && examAbsenceData.total_exam_absent > 0 && (
                                    <Chip 
                                        label={examAbsenceData.total_exam_absent} 
                                        size="small" 
                                        sx={{ 
                                            ml: 1, 
                                            height: 18, 
                                            fontSize: 10, 
                                            fontWeight: 800, 
                                            bgcolor: sheetViewMode === 'exam_absent' ? '#ffffff' : '#fef3c7',
                                            color: sheetViewMode === 'exam_absent' ? '#b45309' : '#92400e'
                                        }} 
                                    />
                                )}
                            </Button>
                        </Box>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600 }}>
                            {sheetViewMode === 'exam_absent' ? 'Cross-verifying biometric check-ins with exam score entries' : 'Daily biometric presence records'}
                        </Typography>
                    </Box>

                    {/* Filter Controls Bar */}
                    <Box sx={{ 
                        p: { xs: 1.75, sm: 2.5 }, 
                        mb: 3, 
                        bgcolor: '#ffffff', 
                        borderRadius: '12px', 
                        border: '1px solid rgba(0,0,0,0.08)',
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 2
                    }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', width: { xs: '100%', lg: 'auto' } }}>
                            <TextField
                                label="Date"
                                type="date"
                                size="small"
                                value={sheetDate}
                                onChange={e => setSheetDate(e.target.value)}
                                InputLabelProps={{ shrink: true }}
                                sx={{ width: { xs: 'calc(100% - 92px)', sm: 170 } }}
                            />
                            <Button 
                                size="small" 
                                variant={sheetDate === todayStr ? "contained" : "outlined"}
                                onClick={() => setSheetDate(todayStr)}
                                sx={{ height: 40, minWidth: 80, bgcolor: sheetDate === todayStr ? (sheetViewMode === 'exam_absent' ? '#d97706' : '#059669') : 'transparent' }}
                            >
                                Today
                            </Button>

                            <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 150 } }}>
                                <InputLabel>Batch / Class</InputLabel>
                                <Select
                                    value={sheetDept}
                                    label="Batch / Class"
                                    onChange={e => {
                                        const val = e.target.value;
                                        setSheetDept(val);
                                        if (window.AIMSState && val && val !== 'All') {
                                            window.AIMSState.setSelectedClass(val);
                                        }
                                    }}
                                >
                                    <MenuItem value="All">All Batches</MenuItem>
                                    {(departments || []).map(d => (
                                        <MenuItem key={d.department} value={d.department}>{d.department}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>

                            <TextField
                                placeholder="Search student or ID..."
                                size="small"
                                value={sheetSearch}
                                onChange={e => setSheetSearch(e.target.value)}
                                sx={{ width: { xs: '100%', sm: 220 } }}
                            />

                            {sheetViewMode === 'sheet' && sortControls()}

                            {sheetViewMode === 'sheet' && (
                                <FormControlLabel
                                    control={
                                        <Switch 
                                            checked={excludeGeneral} 
                                            onChange={e => setExcludeGeneral(e.target.checked)} 
                                            color="primary" 
                                        />
                                    }
                                    label={<Typography sx={{ fontSize: 13, fontWeight: 600 }}>Exclude Staff/General</Typography>}
                                />
                            )}
                        </Box>

                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', width: { xs: '100%', lg: 'auto' } }}>
                            {sheetViewMode === 'sheet' ? (
                                <>
                                    <Chip 
                                        label="All" 
                                        clickable 
                                        color={sheetStatusFilter === 'All' ? 'primary' : 'default'} 
                                        onClick={() => setSheetStatusFilter('All')} 
                                    />
                                    <Chip 
                                        label="Present" 
                                        clickable 
                                        color={sheetStatusFilter === 'Present' ? 'success' : 'default'} 
                                        onClick={() => setSheetStatusFilter('Present')} 
                                    />
                                    <Chip 
                                        label="Absent" 
                                        clickable 
                                        color={sheetStatusFilter === 'Absent' ? 'error' : 'default'} 
                                        onClick={() => setSheetStatusFilter('Absent')} 
                                    />
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18, color: '#0284c7' }}>content_copy</span>}
                                        onClick={() => {
                                            setCopyTargetDept(sheetDept);
                                            setCopyFilterStatus(sheetStatusFilter);
                                            setCopyModalOpen(true);
                                        }}
                                        sx={{ 
                                            borderColor: '#bae6fd', 
                                            color: '#0369a1',
                                            bgcolor: '#f0f9ff',
                                            fontWeight: 700,
                                            ml: 0.5,
                                            '&:hover': { bgcolor: '#e0f2fe', borderColor: '#7dd3fc' }
                                        }}
                                    >
                                        Copy as Text
                                    </Button>
                                    <Button
                                        variant="contained"
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>print</span>}
                                        onClick={() => openClasswisePrintModal()}
                                        sx={{ bgcolor: '#059669', ml: 0.5, '&:hover': { bgcolor: '#047857' } }}
                                    >
                                        Print Sheet
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button
                                        variant="outlined"
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>refresh</span>}
                                        onClick={fetchExamAbsentees}
                                        disabled={examAbsenceLoading}
                                    >
                                        Refresh
                                    </Button>
                                    <Button
                                        variant="contained"
                                        size="small"
                                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>print</span>}
                                        onClick={() => setPrintExamAbsenceOpen(true)}
                                        sx={{ bgcolor: '#d97706', ml: 1, '&:hover': { bgcolor: '#b45309' } }}
                                    >
                                        Print Exam Absence List
                                    </Button>
                                </>
                            )}
                        </Box>
                    </Box>

                    {/* VIEW MODE 1: STANDARD ATTENDANCE SHEET */}
                    {sheetViewMode === 'sheet' && (
                        <>
                            {sheetData && (
                                <Box sx={{ 
                                    p: { xs: 1.5, sm: 2 }, 
                                    mb: 3, 
                                    bgcolor: '#ffffff', 
                                    borderRadius: '10px', 
                                    border: '1px solid rgba(0,0,0,0.08)',
                                    display: { xs: 'grid', sm: 'flex' },
                                    gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'none' },
                                    alignItems: 'center',
                                    justifyContent: 'space-around',
                                    flexWrap: 'wrap',
                                    gap: { xs: 1.5, sm: 2 }
                                }}>
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>
                                            Total Students
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#1a1714' }}>
                                            {sheetData.total_students || 0}
                                        </Typography>
                                    </Box>
                                    <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                                            Present
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#059669' }}>
                                            {sheetData.total_present || 0}
                                        </Typography>
                                    </Box>
                                    <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#dc2626', textTransform: 'uppercase' }}>
                                            Absent
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#dc2626' }}>
                                            {sheetData.total_absent || 0}
                                        </Typography>
                                    </Box>
                                    <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>
                                            Attendance Rate
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#0284c7' }}>
                                            {sheetData.total_students > 0 ? Math.round((sheetData.total_present / sheetData.total_students) * 100) : 0}%
                                        </Typography>
                                    </Box>
                                </Box>
                            )}

                            {/* PER-CLASS ATTENDANCE & QUICK COPY SECTION */}
                            {sheetData?.classes && sheetData.classes.length > 0 && (
                                <Box sx={{ p: 2.5, mb: 3, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 1 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <span className="material-symbols-rounded" style={{ fontSize: 20, color: '#059669' }}>groups</span>
                                            <Typography sx={{ fontSize: 15, fontWeight: 800, color: '#1a1714' }}>
                                                Class-wise Attendance & Copy as Text
                                            </Typography>
                                        </Box>
                                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                            Click <strong>All / Present / Absent</strong> to copy numbered names (e.g. <code>1. IHJAS AHAMMED</code>)
                                        </Typography>
                                    </Box>

                                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2 }}>
                                        {sheetData.classes.map(c => {
                                            const presentCount = c.present_count || 0;
                                            const totalCount = c.total || 0;
                                            const absentCount = c.absent_count || Math.max(0, totalCount - presentCount);
                                            const rate = totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0;
                                            const isSelected = sheetDept === c.department;

                                            return (
                                                <Box 
                                                    key={c.department}
                                                    sx={{ 
                                                        p: 2, 
                                                        borderRadius: '10px', 
                                                        bgcolor: isSelected ? '#f0fdf4' : '#faf9f6', 
                                                        border: `1px solid ${isSelected ? '#86efac' : 'rgba(0,0,0,0.06)'}`,
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        justifyContent: 'space-between',
                                                        gap: 1.5,
                                                        transition: 'all 0.15s ease'
                                                    }}
                                                >
                                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                                        <Box>
                                                            <Typography 
                                                                onClick={() => setSheetDept(c.department)}
                                                                sx={{ fontSize: 15, fontWeight: 800, color: '#1a1714', cursor: 'pointer', '&:hover': { color: '#059669' } }}
                                                                title="Click to filter sheet by this class"
                                                            >
                                                                {c.name || `Class ${c.department}`}
                                                            </Typography>
                                                            <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.2 }}>
                                                                <strong>{presentCount}</strong> / {totalCount} Present ({rate}%)
                                                            </Typography>
                                                        </Box>
                                                        <Chip 
                                                            label={`${rate}%`} 
                                                            size="small" 
                                                            sx={{ 
                                                                height: 20, 
                                                                fontSize: 10, 
                                                                fontWeight: 800, 
                                                                bgcolor: rate >= 60 ? '#d1fae5' : '#fee2e2', 
                                                                color: rate >= 60 ? '#047857' : '#b91c1c' 
                                                            }} 
                                                        />
                                                    </Box>

                                                    {/* Quick Copy Buttons for this Class */}
                                                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                                                        <Tooltip title={`Copy all ${totalCount} names in ${c.department} as 1. NAME \\n 2. NAME`}>
                                                            <Button
                                                                size="small"
                                                                variant="outlined"
                                                                onClick={() => handleQuickCopyClass(c, 'All')}
                                                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 14 }}>content_copy</span>}
                                                                sx={{ 
                                                                    fontSize: 11, 
                                                                    py: 0.3, 
                                                                    px: 1, 
                                                                    height: 26, 
                                                                    minWidth: 0,
                                                                    borderColor: 'rgba(0,0,0,0.15)',
                                                                    color: '#334155',
                                                                    bgcolor: '#ffffff',
                                                                    '&:hover': { bgcolor: '#f1f5f9' }
                                                                }}
                                                            >
                                                                All ({totalCount})
                                                            </Button>
                                                        </Tooltip>
                                                        <Tooltip title={`Copy ${presentCount} present student names in ${c.department}`}>
                                                            <Button
                                                                size="small"
                                                                variant="outlined"
                                                                onClick={() => handleQuickCopyClass(c, 'Present')}
                                                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 14, color: '#059669' }}>check</span>}
                                                                sx={{ 
                                                                    fontSize: 11, 
                                                                    py: 0.3, 
                                                                    px: 1, 
                                                                    height: 26, 
                                                                    minWidth: 0,
                                                                    borderColor: '#a7f3d0',
                                                                    color: '#065f46',
                                                                    bgcolor: '#ecfdf5',
                                                                    '&:hover': { bgcolor: '#d1fae5' }
                                                                }}
                                                            >
                                                                Present ({presentCount})
                                                            </Button>
                                                        </Tooltip>
                                                        <Tooltip title={`Copy ${absentCount} absent student names in ${c.department}`}>
                                                            <Button
                                                                size="small"
                                                                variant="outlined"
                                                                onClick={() => handleQuickCopyClass(c, 'Absent')}
                                                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 14, color: '#dc2626' }}>close</span>}
                                                                sx={{ 
                                                                    fontSize: 11, 
                                                                    py: 0.3, 
                                                                    px: 1, 
                                                                    height: 26, 
                                                                    minWidth: 0,
                                                                    borderColor: '#fecaca',
                                                                    color: '#991b1b',
                                                                    bgcolor: '#fef2f2',
                                                                    '&:hover': { bgcolor: '#fee2e2' }
                                                                }}
                                                            >
                                                                Absent ({absentCount})
                                                            </Button>
                                                        </Tooltip>
                                                    </Box>
                                                </Box>
                                            );
                                        })}
                                    </Box>
                                </Box>
                            )}

                            <Paper sx={{ borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                                {sheetLoading ? (
                                    <Box sx={{ p: 5, textAlign: 'center' }}>
                                        <CircularProgress size={32} sx={{ color: '#059669' }} />
                                        <Typography sx={{ mt: 1.5, fontSize: 13, color: 'text.secondary' }}>Loading class attendance records...</Typography>
                                    </Box>
                                ) : (
                                    <Box sx={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                        <Table size="small" sx={{ minWidth: 640 }}>
                                        <TableHead sx={{ bgcolor: '#faf9f6', '& th': { whiteSpace: 'nowrap' } }}>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 800, width: 60 }}>Sl No</TableCell>
                                                <TableCell sx={{ fontWeight: 800, width: 100 }}>Enroll #</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Student / Staff Name</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Batch / Dept</TableCell>
                                                <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Status</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>First IN</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Last OUT</TableCell>
                                                <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Punches</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Boy / Girl</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {filteredSheetRows.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={9} sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                                                        No attendance records found for this date/batch selection.
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                splitGenders(filteredSheetRows).map((group, gi, groups) => [
                                                    groups.length > 1 && (
                                                        <TableRow key={`group-${group.label}`} sx={{ bgcolor: '#f1efe9' }}>
                                                            <TableCell colSpan={9} sx={{ fontWeight: 800, fontSize: 13, py: 0.75 }}>
                                                                {group.label} ({group.items.length}): {group.items.filter(isHere).length} present, {group.items.filter(r => !isHere(r)).length} absent
                                                            </TableCell>
                                                        </TableRow>
                                                    ),
                                                    ...group.items.map((r, idx) => {
                                                    const isPresent = isHere(r);
                                                    return (
                                                        <TableRow 
                                                            key={r.enroll_number || idx}
                                                            sx={{ 
                                                                '&:hover': { bgcolor: 'rgba(0,0,0,0.02)' },
                                                                bgcolor: isPresent ? 'transparent' : 'rgba(239, 68, 68, 0.03)'
                                                            }}
                                                        >
                                                            <TableCell sx={{ color: 'text.secondary', fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                                                                {idx + 1}
                                                            </TableCell>
                                                            <TableCell sx={{ fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }}>
                                                                {r.enroll_number}
                                                            </TableCell>
                                                            <TableCell sx={{ fontWeight: 700, fontSize: 14, color: '#1a1714' }}>
                                                                {r.name}
                                                            </TableCell>
                                                            <TableCell>
                                                                <Chip label={r.department || 'General'} size="small" sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
                                                            </TableCell>
                                                            <TableCell sx={{ textAlign: 'center' }}>
                                                                <Chip 
                                                                    label={isPresent ? 'P' : 'A'}
                                                                    title={isPresent ? 'Present' : 'Absent'}
                                                                    size="small"
                                                                    sx={{
                                                                        height: 22,
                                                                        fontWeight: 800,
                                                                        fontSize: 11,
                                                                        bgcolor: isPresent ? '#16a34a' : '#dc2626',
                                                                        color: '#ffffff',
                                                                        minWidth: 34,
                                                                        border: 0
                                                                    }}
                                                                />
                                                            </TableCell>
                                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, color: isPresent ? '#059669' : 'text.disabled' }}>
                                                                {r.first_in || '—'}
                                                            </TableCell>
                                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, color: isPresent ? '#0369a1' : 'text.disabled' }}>
                                                                {r.last_out || '—'}
                                                            </TableCell>
                                                            <TableCell sx={{ textAlign: 'center', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                                                                {r.punch_count > 0 ? r.punch_count : 0}
                                                            </TableCell>
                                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{genderCell(r)}</TableCell>
                                                        </TableRow>
                                                    );
                                                })])
                                            )}
                                        </TableBody>
                                    </Table>
                                    </Box>
                                )}
                            </Paper>
                        </>
                    )}

                    {/* VIEW MODE 2: EXAM ABSENCE LIST (PRESENT ON BIOMETRIC, MISSING EXAM SCORE) */}
                    {sheetViewMode === 'exam_absent' && (
                        <>
                            {/* Summary & Logic Alert */}
                            <Alert severity="warning" sx={{ mb: 3, borderRadius: '10px', fontSize: 13, '& .MuiAlert-message': { width: '100%' } }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 700, mb: 0.5 }}>
                                    Exam Absence & Discrepancy Verification
                                </Typography>
                                <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
                                    Lists students who physically checked in via biometric attendance on <strong>{sheetDate}</strong>, but have <strong>no exam score entered</strong> (or marked absent/blank) in the score records. Dropped students (not present in biometric database) are automatically ignored.
                                </Typography>
                            </Alert>

                            {examAbsenceData && (
                                <Box sx={{ 
                                    p: { xs: 1.5, sm: 2 }, 
                                    mb: 3, 
                                    bgcolor: '#ffffff', 
                                    borderRadius: '10px', 
                                    border: '1px solid rgba(0,0,0,0.08)',
                                    display: { xs: 'grid', sm: 'flex' },
                                    gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'none' },
                                    alignItems: 'center',
                                    justifyContent: 'space-around',
                                    flexWrap: 'wrap',
                                    gap: { xs: 1.5, sm: 2 }
                                }}>
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                                            Biometric Present
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#059669' }}>
                                            {examAbsenceData.total_biometric_present || 0}
                                        </Typography>
                                    </Box>
                                    <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#0284c7', textTransform: 'uppercase' }}>
                                            Scores Recorded
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#0284c7' }}>
                                            {examAbsenceData.total_with_score || 0}
                                        </Typography>
                                    </Box>
                                    <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#dc2626', textTransform: 'uppercase' }}>
                                            Exam Absentees / Missing
                                        </Typography>
                                        <Typography sx={{ fontSize: { xs: 20, sm: 22 }, fontWeight: 800, color: '#dc2626' }}>
                                            {examAbsenceData.total_exam_absent || 0}
                                        </Typography>
                                    </Box>
                                    <Divider orientation="vertical" flexItem sx={{ display: { xs: 'none', sm: 'block' } }} />
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>
                                            Detected Exams
                                        </Typography>
                                        <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center', mt: 0.5, flexWrap: 'wrap' }}>
                                            {(examAbsenceData.daily_exams || []).length === 0 ? (
                                                <Typography sx={{ fontSize: 12, color: 'text.secondary', fontStyle: 'italic' }}>No exams found for this date</Typography>
                                            ) : (
                                                (examAbsenceData.daily_exams || []).map(ex => (
                                                    <Chip key={ex} label={ex} size="small" sx={{ height: 20, fontSize: 10, fontWeight: 700, bgcolor: '#f1f5f9' }} />
                                                ))
                                            )}
                                        </Box>
                                    </Box>
                                </Box>
                            )}

                            <Paper sx={{ borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                                {examAbsenceLoading ? (
                                    <Box sx={{ p: 5, textAlign: 'center' }}>
                                        <CircularProgress size={32} sx={{ color: '#d97706' }} />
                                        <Typography sx={{ mt: 1.5, fontSize: 13, color: 'text.secondary' }}>Comparing biometric check-ins with exam score databases...</Typography>
                                    </Box>
                                ) : (
                                    <Box sx={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                        <Table size="small" sx={{ minWidth: 680 }}>
                                        <TableHead sx={{ bgcolor: '#faf9f6', '& th': { whiteSpace: 'nowrap' } }}>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 800, width: 50 }}>#</TableCell>
                                                <TableCell sx={{ fontWeight: 800, width: 90 }}>Enroll #</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Student Name</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Batch</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Biometric In Time</TableCell>
                                                <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Punches</TableCell>
                                                <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Exam Status</TableCell>
                                                <TableCell sx={{ fontWeight: 800 }}>Discrepancy Details</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {filteredExamAbsentees.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={8} sx={{ textAlign: 'center', py: 5 }}>
                                                        <span className="material-symbols-rounded" style={{ fontSize: 36, color: '#059669', display: 'block', margin: '0 auto 8px' }}>check_circle</span>
                                                        <Typography sx={{ fontWeight: 700, fontSize: 14, color: '#1a1714' }}>
                                                            No Exam Absentees Detected
                                                        </Typography>
                                                        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>
                                                            All students present on the biometric device have valid exam scores entered for this date.
                                                        </Typography>
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                filteredExamAbsentees.map((r, idx) => (
                                                    <TableRow 
                                                        key={r.enroll_number || idx}
                                                        sx={{ 
                                                            '&:hover': { bgcolor: 'rgba(0,0,0,0.02)' },
                                                            bgcolor: 'rgba(245, 158, 11, 0.03)'
                                                        }}
                                                    >
                                                        <TableCell sx={{ color: 'text.secondary', fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                                                            {idx + 1}
                                                        </TableCell>
                                                        <TableCell sx={{ fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", fontSize: 13 }}>
                                                            {r.enroll_number}
                                                        </TableCell>
                                                        <TableCell sx={{ fontWeight: 700, fontSize: 13.5, color: '#1a1714' }}>
                                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                                                <span>{r.name}</span>
                                                                {r.subjects && (
                                                                    <Chip 
                                                                        label={r.subjects} 
                                                                        size="small" 
                                                                        sx={{ height: 18, fontSize: 9.5, fontWeight: 700, bgcolor: 'rgba(99, 102, 241, 0.1)', color: '#4338ca', border: '1px solid rgba(99, 102, 241, 0.2)' }} 
                                                                    />
                                                                )}
                                                            </Box>
                                                        </TableCell>
                                                        <TableCell>
                                                            <Chip label={r.department || 'General'} size="small" sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
                                                        </TableCell>
                                                        <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, color: '#059669' }}>
                                                            {r.first_in || '—'}
                                                        </TableCell>
                                                        <TableCell sx={{ textAlign: 'center', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                                                            {r.punch_count || 1}
                                                        </TableCell>
                                                        <TableCell sx={{ textAlign: 'center' }}>
                                                            <Chip 
                                                                label={r.exam_status || 'Absent in Exam'} 
                                                                size="small"
                                                                sx={{
                                                                    height: 22,
                                                                    fontWeight: 800,
                                                                    fontSize: 10.5,
                                                                    bgcolor: '#fef2f2',
                                                                    color: '#b91c1c',
                                                                    border: '1px solid #fecaca'
                                                                }}
                                                            />
                                                        </TableCell>
                                                        <TableCell sx={{ fontSize: 12.5, color: '#475569' }}>
                                                            {r.reason}
                                                        </TableCell>
                                                    </TableRow>
                                                ))
                                            )}
                                        </TableBody>
                                    </Table>
                                    </Box>
                                )}
                            </Paper>
                        </>
                    )}
                </Box>
            )}

            {/* TAB 2: PUNCH LOGS */}
            {subTab === 2 && (
                <Box>
                    <Box sx={{ 
                        p: { xs: 1.75, sm: 2.5 }, 
                        mb: 3, 
                        bgcolor: '#ffffff', 
                        borderRadius: '12px', 
                        border: '1px solid rgba(0,0,0,0.08)',
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 2
                    }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', width: { xs: '100%', lg: 'auto' } }}>
                            <TextField
                                label="From Date"
                                type="date"
                                size="small"
                                value={logsDateFrom}
                                onChange={e => { setLogsDateFrom(e.target.value); setLogsPage(0); }}
                                InputLabelProps={{ shrink: true }}
                                sx={{ width: { xs: 'calc(50% - 6px)', sm: 155 } }}
                            />
                            <TextField
                                label="To Date"
                                type="date"
                                size="small"
                                value={logsDateTo}
                                onChange={e => { setLogsDateTo(e.target.value); setLogsPage(0); }}
                                InputLabelProps={{ shrink: true }}
                                sx={{ width: { xs: 'calc(50% - 6px)', sm: 155 } }}
                            />
                            <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 140 } }}>
                                <InputLabel>Batch / Dept</InputLabel>
                                <Select
                                    value={logsDept}
                                    label="Batch / Dept"
                                    onChange={e => { setLogsDept(e.target.value); setLogsPage(0); }}
                                >
                                    <MenuItem value="">All Departments</MenuItem>
                                    {(departments || []).map(d => (
                                        <MenuItem key={d.department} value={d.department}>{d.department}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                            <TextField
                                placeholder="Search name or ID..."
                                size="small"
                                value={logsSearch}
                                onChange={e => setLogsSearch(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') { setLogsPage(0); fetchLogs(); } }}
                                sx={{ width: { xs: 'calc(100% - 88px)', sm: 220 } }}
                            />
                            <Button variant="contained" size="small" onClick={() => { setLogsPage(0); fetchLogs(); }} sx={{ bgcolor: '#059669', height: 40, minWidth: 76 }}>
                                Filter
                            </Button>
                        </Box>

                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', width: { xs: '100%', lg: 'auto' } }}>
                            <Button 
                                variant="outlined" 
                                size="small"
                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>download</span>}
                                href={`/api/attendance/logs/export?format=csv&date_from=${logsDateFrom}&date_to=${logsDateTo}&department=${logsDept}`}
                                target="_blank"
                            >
                                Export CSV
                            </Button>
                            <Button 
                                variant="outlined" 
                                size="small"
                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>data_object</span>}
                                href={`/api/attendance/logs/export?format=json&date_from=${logsDateFrom}&date_to=${logsDateTo}&department=${logsDept}`}
                                target="_blank"
                            >
                                Export JSON
                            </Button>
                        </Box>
                    </Box>

                    <Paper sx={{ borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                        {logsLoading ? (
                            <Box sx={{ p: 5, textAlign: 'center' }}>
                                <CircularProgress size={32} sx={{ color: '#059669' }} />
                                <Typography sx={{ mt: 1.5, fontSize: 13, color: 'text.secondary' }}>Loading punch logs...</Typography>
                            </Box>
                        ) : (
                            <Box sx={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                            <Table size="small" sx={{ minWidth: 620 }}>
                                <TableHead sx={{ bgcolor: '#faf9f6', '& th': { whiteSpace: 'nowrap' } }}>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 800 }}>Date</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Time</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Enroll #</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Name</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Department</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Verify Mode</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {logs.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={7} sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                                                No punch logs found matching these filters.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        logs.map((l, idx) => (
                                            <TableRow key={l.id || idx} sx={{ '&:hover': { bgcolor: 'rgba(0,0,0,0.02)' } }}>
                                                <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, whiteSpace: 'nowrap' }}>{l.date}</TableCell>
                                                <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: '#059669', fontSize: 13, whiteSpace: 'nowrap' }}>{l.time}</TableCell>
                                                <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>{l.enroll_number}</TableCell>
                                                <TableCell sx={{ fontWeight: 700, color: '#1a1714' }}>{l.user_name || '—'}</TableCell>
                                                <TableCell><Chip label={l.department || 'General'} size="small" sx={{ height: 20, fontSize: 11 }} /></TableCell>
                                                <TableCell>
                                                    <Chip 
                                                        label={l.verify_mode === 1 ? 'Fingerprint' : l.verify_mode === 2 ? 'Password' : l.verify_mode === 3 ? 'Card' : 'Auto'} 
                                                        size="small" 
                                                        sx={{ height: 18, fontSize: 10, bgcolor: '#f4f2ee' }} 
                                                    />
                                                </TableCell>
                                                <TableCell>
                                                    <Chip 
                                                        label={l.in_out_mode === 0 ? 'IN' : l.in_out_mode === 1 ? 'OUT' : 'Check'} 
                                                        size="small" 
                                                        sx={{ 
                                                            height: 18, 
                                                            fontSize: 10, 
                                                            fontWeight: 800,
                                                            bgcolor: l.in_out_mode === 0 ? '#d1fae5' : '#fee2e2',
                                                            color: l.in_out_mode === 0 ? '#047857' : '#b91c1c'
                                                        }} 
                                                    />
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                            </Box>
                        )}
                        <TablePagination
                            component="div"
                            count={logsTotal}
                            page={logsPage}
                            onPageChange={(e, newPage) => setLogsPage(newPage)}
                            rowsPerPage={logsPerPage}
                            onRowsPerPageChange={e => { setLogsPerPage(parseInt(e.target.value, 10)); setLogsPage(0); }}
                            rowsPerPageOptions={[25, 50, 100, 200]}
                        />
                    </Paper>
                </Box>
            )}

            {/* TAB 3: ENROLLED DIRECTORY */}
            {subTab === 3 && (
                <Box>
                    <Box sx={{ 
                        p: { xs: 1.75, sm: 2.5 }, 
                        mb: 3, 
                        bgcolor: '#ffffff', 
                        borderRadius: '12px', 
                        border: '1px solid rgba(0,0,0,0.08)',
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 2
                    }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', width: { xs: '100%', lg: 'auto' } }}>
                            <FormControl size="small" sx={{ minWidth: { xs: 'calc(50% - 6px)', sm: 150 } }}>
                                <InputLabel>Department</InputLabel>
                                <Select
                                    value={usersDept}
                                    label="Department"
                                    onChange={e => { setUsersDept(e.target.value); setUsersPage(0); }}
                                >
                                    <MenuItem value="">All Departments</MenuItem>
                                    {(departments || []).map(d => (
                                        <MenuItem key={d.department} value={d.department}>{d.department}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                            <FormControl size="small" sx={{ minWidth: { xs: 'calc(50% - 6px)', sm: 130 } }}>
                                <InputLabel>Role</InputLabel>
                                <Select
                                    value={usersPrivilege}
                                    label="Role"
                                    onChange={e => { setUsersPrivilege(e.target.value); setUsersPage(0); }}
                                >
                                    <MenuItem value="">All Roles</MenuItem>
                                    <MenuItem value="0">Standard User</MenuItem>
                                    <MenuItem value="3">Admin</MenuItem>
                                </Select>
                            </FormControl>
                            <TextField
                                placeholder="Search user or ID..."
                                size="small"
                                value={usersSearch}
                                onChange={e => setUsersSearch(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') { setUsersPage(0); fetchUsers(); } }}
                                sx={{ width: { xs: 'calc(100% - 92px)', sm: 220 } }}
                            />
                            <Button variant="contained" size="small" onClick={() => { setUsersPage(0); fetchUsers(); }} sx={{ bgcolor: '#059669', height: 40, minWidth: 80 }}>
                                Search
                            </Button>
                        </Box>

                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>sync</span>}
                            onClick={handleSyncProfiles}
                            disabled={loading}
                        >
                            Sync Profiles
                        </Button>
                    </Box>

                    <Paper sx={{ borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                        {usersLoading ? (
                            <Box sx={{ p: 5, textAlign: 'center' }}>
                                <CircularProgress size={32} sx={{ color: '#059669' }} />
                                <Typography sx={{ mt: 1.5, fontSize: 13, color: 'text.secondary' }}>Loading enrolled users...</Typography>
                            </Box>
                        ) : (
                            <Box sx={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                            <Table size="small" sx={{ minWidth: 640 }}>
                                <TableHead sx={{ bgcolor: '#faf9f6', '& th': { whiteSpace: 'nowrap' } }}>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 800 }}>Enroll #</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Name</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Department / Batch</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Designation</TableCell>
                                        <TableCell sx={{ fontWeight: 800 }}>Card / RFID #</TableCell>
                                        <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Role</TableCell>
                                        <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Total Punches</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {users.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={7} sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
                                                No users enrolled matching this search.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        users.map((u, idx) => (
                                            <TableRow key={u.enroll_number || idx} sx={{ '&:hover': { bgcolor: 'rgba(0,0,0,0.02)' } }}>
                                                <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                                                    {u.enroll_number}
                                                </TableCell>
                                                <TableCell sx={{ fontWeight: 700, color: '#1a1714' }}>
                                                    {u.name || '—'}
                                                </TableCell>
                                                <TableCell>
                                                    <Chip label={u.department || 'General'} size="small" sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
                                                </TableCell>
                                                <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>
                                                    {u.designation || '—'}
                                                </TableCell>
                                                <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>
                                                    {u.card_number || '—'}
                                                </TableCell>
                                                <TableCell sx={{ textAlign: 'center' }}>
                                                    <Chip 
                                                        label={u.privilege === 3 ? 'Admin' : 'User'} 
                                                        size="small" 
                                                        sx={{ 
                                                            height: 18, 
                                                            fontSize: 10, 
                                                            fontWeight: 700,
                                                            bgcolor: u.privilege === 3 ? '#fef3c7' : '#f3f4f6',
                                                            color: u.privilege === 3 ? '#b45309' : '#374151'
                                                        }} 
                                                    />
                                                </TableCell>
                                                <TableCell sx={{ textAlign: 'center', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>
                                                    {u.total_punches || 0}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                            </Box>
                        )}
                        <TablePagination
                            component="div"
                            count={usersTotal}
                            page={usersPage}
                            onPageChange={(e, newPage) => setUsersPage(newPage)}
                            rowsPerPage={usersPerPage}
                            onRowsPerPageChange={e => { setUsersPerPage(parseInt(e.target.value, 10)); setUsersPage(0); }}
                            rowsPerPageOptions={[25, 50, 100]}
                        />
                    </Paper>
                </Box>
            )}

            {/* TAB 4: REALTIME CLOUD SYNC */}
            {subTab === 4 && (
                <Box>
                    {/* Cloud Engine Status Card */}
                    <Box sx={{ p: 3, mb: 3, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
                            <Box sx={{ width: 44, height: 44, borderRadius: '10px', bgcolor: '#f0f9ff', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <span className="material-symbols-rounded" style={{ fontSize: 28 }}>cloud_sync</span>
                            </Box>
                            <Box>
                                <Typography sx={{ fontSize: 17, fontWeight: 800, color: '#1a1714' }}>
                                    Firebase Realtime Cloud Database Engine
                                </Typography>
                                <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                                    Live bi-directional synchronization between local attendance devices and cloud database
                                </Typography>
                            </Box>
                        </Box>

                        <Divider sx={{ my: 2 }} />

                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr 1fr' }, gap: 2 }}>
                            <Box sx={{ p: 2, bgcolor: '#faf9f6', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.05)' }}>
                                <Typography sx={{ color: 'text.secondary', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>Cloud Database</Typography>
                                <Typography sx={{ fontWeight: 700, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", mt: 0.5, color: '#0369a1' }}>
                                    aims-plus-evaluation
                                </Typography>
                            </Box>
                            <Box sx={{ p: 2, bgcolor: '#faf9f6', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.05)' }}>
                                <Typography sx={{ color: 'text.secondary', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>Connection</Typography>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#10b981' }} />
                                    <Typography sx={{ fontWeight: 700, fontSize: 13, color: '#065f46' }}>Connected & Active</Typography>
                                </Box>
                            </Box>
                            <Box sx={{ p: 2, bgcolor: '#faf9f6', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.05)' }}>
                                <Typography sx={{ color: 'text.secondary', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>Last Cloud Sync</Typography>
                                <Typography sx={{ fontWeight: 700, fontSize: 13, mt: 0.5 }}>
                                    {cloudStatus?.last_sync_time || 'Active'}
                                </Typography>
                            </Box>
                            <Box sx={{ p: 2, bgcolor: '#faf9f6', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.05)' }}>
                                <Typography sx={{ color: 'text.secondary', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>Device Mode</Typography>
                                <Typography sx={{ fontWeight: 700, fontSize: 13, mt: 0.5, color: isOnline ? '#059669' : '#2563eb' }}>
                                    {isOnline ? 'Hardware Direct' : 'Remote Mode (Cloud)'}
                                </Typography>
                            </Box>
                        </Box>
                    </Box>

                    {/* Dual Action Cards: Pull vs Push */}
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3, mb: 3 }}>
                        {/* CARD 1: PULL / DOWNLOAD (SAFE FOR REMOTE MACHINES) */}
                        <Box sx={{ p: 3, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                            <Box>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                                    <span className="material-symbols-rounded" style={{ color: '#2563eb', fontSize: 22 }}>cloud_download</span>
                                    <Typography sx={{ fontSize: 15, fontWeight: 800, color: '#1e40af' }}>
                                        Pull from Cloud (Remote Mode & Recovery)
                                    </Typography>
                                </Box>
                                <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
                                    Downloads student/staff profiles, today's punches, and monthly logs from Firebase Realtime Database into your local attendance database.
                                </Typography>
                                <Alert severity="info" sx={{ mb: 2.5, fontSize: 12, borderRadius: '8px', bgcolor: '#eff6ff', color: '#1e40af' }}>
                                    <strong>Anti-Corruption Guarantee:</strong> Pulling from Cloud is completely non-destructive and safely merges records without duplicates.
                                </Alert>
                            </Box>

                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                <Button
                                    variant="contained"
                                    startIcon={pullingCloud ? <CircularProgress size={18} color="inherit" /> : <span className="material-symbols-rounded">download</span>}
                                    onClick={handlePullCloud}
                                    disabled={pullingCloud}
                                    sx={{ bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' }, fontWeight: 700, py: 1.2 }}
                                >
                                    {pullingCloud ? 'Pulling from Cloud...' : 'Pull Latest Attendance & Users'}
                                </Button>
                                <Button
                                    variant="outlined"
                                    startIcon={pullingLifetime ? <CircularProgress size={18} color="inherit" /> : <span className="material-symbols-rounded">inventory_2</span>}
                                    onClick={handlePullLifetimeCloud}
                                    disabled={pullingLifetime}
                                    sx={{ borderColor: '#93c5fd', color: '#1d4ed8', fontWeight: 700 }}
                                >
                                    {pullingLifetime ? 'Downloading...' : 'Download Full Lifetime Archive (All Months)'}
                                </Button>
                            </Box>
                        </Box>

                        {/* CARD 2: PUSH / UPLOAD (HOST MACHINE DIRECT SYNC) */}
                        <Box sx={{ p: 3, bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                            <Box>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                                    <span className="material-symbols-rounded" style={{ color: '#059669', fontSize: 22 }}>cloud_upload</span>
                                    <Typography sx={{ fontSize: 15, fontWeight: 800, color: '#065f46' }}>
                                        Push to Cloud (Host Machine Upload)
                                    </Typography>
                                </Box>
                                <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
                                    Pushes punches and user rosters from the local database connected to the biometric machine up to Firebase Realtime Database.
                                </Typography>
                                <Alert severity="success" sx={{ mb: 2.5, fontSize: 12, borderRadius: '8px', bgcolor: '#f0fdf4', color: '#166534' }}>
                                    <strong>Write Safeguards Active:</strong> Empty or corrupted local databases are automatically blocked from overwriting live cloud data.
                                </Alert>
                            </Box>

                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                <Button
                                    variant="contained"
                                    startIcon={syncingCloud ? <CircularProgress size={18} color="inherit" /> : <span className="material-symbols-rounded">bolt</span>}
                                    onClick={handleSyncCloud}
                                    disabled={syncingCloud}
                                    sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, fontWeight: 700, py: 1.2 }}
                                >
                                    {syncingCloud ? 'Syncing...' : 'Trigger Incremental Live Push'}
                                </Button>
                                <Button
                                    variant="outlined"
                                    startIcon={<span className="material-symbols-rounded">history_edu</span>}
                                    onClick={handleLifetimeSync}
                                    sx={{ borderColor: '#a7f3d0', color: '#047857', fontWeight: 700 }}
                                >
                                    Push Full Lifetime Archive to Cloud
                                </Button>
                            </Box>
                        </Box>
                    </Box>
                </Box>
            )}

            {/* TAB 5: BACKUPS & AUDIT */}
            {subTab === 5 && (
                <Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1.5 }}>
                        <Typography sx={{ fontSize: 16, fontWeight: 800, color: '#1a1714' }}>
                            Automated Snapshot Backups
                        </Typography>
                        <Button 
                            variant="contained" 
                            size="small"
                            startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>add</span>}
                            onClick={handleCreateBackup}
                            disabled={loading}
                            sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' } }}
                        >
                            Create Backup Now
                        </Button>
                    </Box>

                    <Paper sx={{ mb: 4, borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                        <Box sx={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                        <Table size="small" sx={{ minWidth: 560 }}>
                            <TableHead sx={{ bgcolor: '#faf9f6' }}>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 800 }}>Filename</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Size</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Created At</TableCell>
                                    <TableCell sx={{ fontWeight: 800, textAlign: 'center' }}>Action</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {backups.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} sx={{ textAlign: { xs: 'left', sm: 'center' }, py: 3, color: 'text.secondary' }}>
                                            No backup snapshots found. Click "Create Backup Now" to generate one.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    backups.map((b, idx) => (
                                        <TableRow key={b.filename || idx} sx={{ '&:hover': { bgcolor: 'rgba(0,0,0,0.02)' } }}>
                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 600, fontSize: 13 }}>
                                                {b.filename}
                                            </TableCell>
                                            <TableCell><Chip label={b.type} size="small" sx={{ height: 20, fontSize: 11 }} /></TableCell>
                                            <TableCell sx={{ fontSize: 13 }}>{b.size}</TableCell>
                                            <TableCell sx={{ fontSize: 13, color: 'text.secondary' }}>{b.created_at}</TableCell>
                                            <TableCell sx={{ textAlign: 'center' }}>
                                                <Button 
                                                    size="small" 
                                                    href={`/api/attendance/backups/download/${b.filename}`}
                                                    target="_blank"
                                                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 16 }}>download</span>}
                                                >
                                                    Download
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                        </Box>
                    </Paper>

                    {/* Sync Audit History */}
                    <Typography sx={{ fontSize: 16, fontWeight: 800, color: '#1a1714', mb: 2 }}>
                        Hardware Sync History (Audit Log)
                    </Typography>
                    <Paper sx={{ borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                        <Box sx={{ width: '100%', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                        <Table size="small" sx={{ minWidth: 620 }}>
                            <TableHead sx={{ bgcolor: '#faf9f6' }}>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 800 }}>Timestamp</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Trigger</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Status</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Users Synced</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Logs Synced</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>New Added</TableCell>
                                    <TableCell sx={{ fontWeight: 800 }}>Duration</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {syncHistory.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} sx={{ textAlign: { xs: 'left', sm: 'center' }, py: 3, color: 'text.secondary' }}>
                                            No sync attempts recorded yet.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    syncHistory.map((h, idx) => (
                                        <TableRow key={h.id || idx}>
                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{h.timestamp}</TableCell>
                                            <TableCell><Chip label={h.trigger_type || 'auto'} size="small" sx={{ height: 18, fontSize: 10 }} /></TableCell>
                                            <TableCell>
                                                <Chip 
                                                    label={h.status} 
                                                    size="small" 
                                                    sx={{ 
                                                        height: 18, 
                                                        fontSize: 10, 
                                                        fontWeight: 800,
                                                        bgcolor: h.status === 'success' ? '#d1fae5' : '#fee2e2',
                                                        color: h.status === 'success' ? '#047857' : '#b91c1c'
                                                    }} 
                                                />
                                            </TableCell>
                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace" }}>{h.users_synced}</TableCell>
                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace" }}>{h.logs_synced}</TableCell>
                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, color: '#059669' }}>+{h.new_logs_added}</TableCell>
                                            <TableCell sx={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{h.duration_ms} ms</TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                        </Box>
                    </Paper>
                </Box>
            )}

            {/* MODALS */}
            {/* 1. Network Auto-Scan Modal */}
            <Dialog open={scanModalOpen} onClose={() => setScanModalOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <span className="material-symbols-rounded" style={{ color: '#059669' }}>radar</span>
                    Biometric Network Auto-Discovery
                </DialogTitle>
                <DialogContent>
                    <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 2 }}>
                        Scans all local subnets (192.168.1.x, 192.168.0.x) on port 4370 to discover the biometric machine automatically.
                    </Typography>

                    {scanningNetwork && (
                        <Box sx={{ my: 3, textAlign: 'center' }}>
                            <CircularProgress size={36} sx={{ color: '#059669', mb: 1 }} />
                            <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Scanning 254+ IP addresses across subnets...</Typography>
                        </Box>
                    )}

                    {discoveredDevices.length > 0 && (
                        <Box sx={{ mt: 2 }}>
                            <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 1 }}>Discovered Devices:</Typography>
                            {discoveredDevices.map(d => (
                                <Box key={d.ip} sx={{ p: 2, bgcolor: '#ecfdf5', borderRadius: '8px', border: '1px solid #a7f3d0', mb: 1 }}>
                                    <Typography sx={{ fontWeight: 800, color: '#065f46' }}>
                                        {d.ip}:{d.port} ({d.model})
                                    </Typography>
                                    <Typography sx={{ fontSize: 12, color: '#047857' }}>
                                        Serial: {d.serial_number} | Logs: {d.log_count} | Users: {d.user_count}
                                    </Typography>
                                </Box>
                            ))}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5 }}>
                    <Button onClick={() => setScanModalOpen(false)}>Close</Button>
                    <Button 
                        variant="contained" 
                        onClick={handleScanNetwork} 
                        disabled={scanningNetwork}
                        sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' } }}
                    >
                        {scanningNetwork ? 'Scanning...' : 'Start Network Scan'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* 2. Manual IP Configuration Modal */}
            <Dialog open={ipModalOpen} onClose={() => setIpModalOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 800 }}>Configure Device IP</DialogTitle>
                <DialogContent>
                    <TextField
                        fullWidth
                        label="Device IP Address"
                        value={customIp}
                        onChange={e => setCustomIp(e.target.value)}
                        placeholder="192.168.1.201"
                        sx={{ mt: 1.5 }}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5 }}>
                    <Button onClick={() => setIpModalOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleSetIp} disabled={loading} sx={{ bgcolor: '#059669' }}>
                        Save & Connect
                    </Button>
                </DialogActions>
            </Dialog>

            {/* 3. Print Attendance Sheet Modal (AIMS-ATTANDENCE Classwise 3-Column Layout + Print Normal) */}
            <Dialog
                open={printModalOpen}
                onClose={() => setPrintModalOpen(false)}
                maxWidth="lg"
                fullWidth
                PaperProps={{
                    sx: {
                        m: { xs: 1, sm: 3 },
                        width: { xs: 'calc(100% - 16px)', sm: '100%' },
                        maxHeight: { xs: 'calc(100% - 16px)', sm: 'calc(100% - 64px)' },
                        borderRadius: { xs: '10px', sm: '12px' }
                    }
                }}
            >
                <style>{`
                  .att-print-preview-card {
                    background: #ffffff;
                    color: #0f172a;
                    border: 1px solid #e2e8f0;
                    border-radius: 8px;
                    padding: 1rem 1.25rem;
                    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
                  }
                  @media (max-width: 600px) {
                    .att-print-preview-card { padding: 0.65rem; }
                    .att-print-preview-card .print-sheet-header { flex-direction: column; align-items: flex-start; gap: 0.35rem; }
                    .att-print-preview-card .print-three-col-grid { grid-template-columns: 1fr !important; }
                  }
                  .print-sheet-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    border-bottom: 1.5px solid #0f172a;
                    padding-bottom: 0.35rem;
                    margin-bottom: 0.55rem;
                  }
                  .print-institution { font-size: 1.05rem; font-weight: 800; letter-spacing: -0.3px; text-transform: uppercase; color: #0f172a; line-height: 1.1; }
                  .print-report-title { font-size: 0.78rem; font-weight: 700; color: #475569; }
                  .print-meta-summary { display: flex; gap: 0.75rem; font-size: 0.76rem; font-weight: 600; color: #334155; flex-wrap: wrap; }
                  .print-class-block { margin-bottom: 0.5rem; border: 1px solid #cbd5e1; border-radius: 4px; overflow: hidden; }
                  .print-class-header {
                    background: #ffffff;
                    color: #000000;
                    border-bottom: 1px solid #cbd5e1;
                    padding: 0.25rem 0.6rem;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-weight: 700;
                    font-size: 0.78rem;
                    gap: 0.5rem;
                    flex-wrap: wrap;
                  }
                  .print-class-stats { font-size: 0.73rem; font-weight: 600; color: #0f172a; display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap; }
                  .print-three-col-grid {
                    display: grid;
                    grid-template-columns: repeat(var(--print-columns, 3), 1fr);
                    gap: 6px;
                    padding: 0.3rem 0.5rem;
                    background: #f8fafc;
                    width: 100%;
                    align-items: start;
                  }
                  .print-subgroup-header {
                    display: flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.22rem 0.55rem;
                    font-size: 0.72rem;
                    font-weight: 800;
                    letter-spacing: 0.5px;
                    text-transform: uppercase;
                    border-top: 1px solid #e2e8f0;
                    border-bottom: 1px solid #e2e8f0;
                    background: #f1f5f9;
                  }
                  .print-subgroup-header.present { color: #15803d; background: #f0fdf4; border-color: #bbf7d0; }
                  .print-subgroup-header.absent { color: #b91c1c; background: #fef2f2; border-color: #fecaca; margin-top: 0.35rem; }
                  .print-column { display: flex; flex-direction: column; gap: 2.5px; min-width: 0; }
                  .print-student-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.15rem 0.3rem;
                    border-radius: 3px;
                    font-size: 0.68rem;
                    border-bottom: 1px solid #e2e8f0;
                    background: #ffffff;
                    gap: 0.3rem;
                    line-height: 1.15;
                    overflow: hidden;
                  }
                  .print-student-item.present { border-left: 2.8px solid #10b981; }
                  .print-student-item.absent { border-left: 2.8px solid #ef4444; background: #fff8f8; }
                  .print-student-id { font-weight: 700; font-family: monospace; font-size: 0.68rem; color: #475569; min-width: 26px; flex-shrink: 0; }
                  .print-student-name { flex: 1; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #0f172a; }
                  .print-student-status { font-size: 0.65rem; font-weight: 800; padding: 0.05rem 0.35rem; border-radius: 3px; white-space: nowrap; flex-shrink: 0; min-width: 18px; text-align: center; line-height: 1.2; }
                  .print-student-status.status-p { background: #dcfce7; color: #15803d; border: 1px solid #86efac; }
                  .print-student-status.status-a { background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; }
                `}</style>
                <DialogTitle sx={{ fontWeight: 800, display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.25, p: { xs: 1.5, sm: 2.5 }, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                            <span className="material-symbols-rounded" style={{ color: '#8b5cf6', flexShrink: 0 }}>print</span>
                            <Typography component="span" sx={{ fontWeight: 800, fontSize: { xs: 15, sm: 18 }, lineHeight: 1.2 }}>
                                Classwise Attendance Preview
                            </Typography>
                        </Box>
                        <IconButton size="small" onClick={() => setPrintModalOpen(false)} sx={{ display: { xs: 'inline-flex', sm: 'none' } }}>
                            <span className="material-symbols-rounded">close</span>
                        </IconButton>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Button
                            variant="contained"
                            size="small"
                            startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>print</span>}
                            onClick={handlePrintClasswise}
                            disabled={printSheetLoading || !printSheetData}
                            sx={{ flex: { xs: '1 1 0', sm: '0 0 auto' }, bgcolor: '#7c3aed', fontWeight: 700, whiteSpace: 'nowrap', '&:hover': { bgcolor: '#6d28d9' } }}
                        >
                            Print Now
                        </Button>
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>table_rows</span>}
                            onClick={handlePrintNormal}
                            disabled={printSheetLoading || !(printSheetData || sheetData)}
                            sx={{ flex: { xs: '1 1 0', sm: '0 0 auto' }, borderColor: '#059669', color: '#059669', fontWeight: 700, whiteSpace: 'nowrap', '&:hover': { bgcolor: '#ecfdf5', borderColor: '#047857' } }}
                        >
                            PRINT NORMAL
                        </Button>
                        <IconButton size="small" onClick={() => setPrintModalOpen(false)} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                            <span className="material-symbols-rounded">close</span>
                        </IconButton>
                    </Box>
                </DialogTitle>
                <DialogContent sx={{ p: { xs: 1.25, sm: 2.5 }, bgcolor: '#f8fafc' }}>
                    {/* Print Toolbar Filters (AIMS-ATTANDENCE style) */}
                    <Box sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 1.25,
                        p: { xs: 1.25, sm: 1.5 },
                        mb: 2,
                        bgcolor: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0'
                    }}>
                        <TextField
                            type="date"
                            size="small"
                            label="Date"
                            value={printDate}
                            onChange={e => setPrintDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            sx={{ width: { xs: '100%', sm: 150 } }}
                        />

                        <FormControl size="small" sx={{ minWidth: { xs: 'calc(65% - 6px)', sm: 120 } }}>
                            <InputLabel>Paper</InputLabel>
                            <Select value={printOrientation} label="Paper" onChange={e => setPrintOrientation(e.target.value)}>
                                <MenuItem value="portrait">Portrait</MenuItem>
                                <MenuItem value="landscape">Landscape</MenuItem>
                            </Select>
                        </FormControl>

                        <TextField
                            type="number"
                            size="small"
                            label="Cols"
                            value={printColumns}
                            onChange={e => {
                                const v = Math.min(6, Math.max(1, parseInt(e.target.value, 10) || 1));
                                setPrintColumns(v);
                            }}
                            inputProps={{ min: 1, max: 6 }}
                            sx={{ width: { xs: 'calc(35% - 6px)', sm: 75 } }}
                        />

                        <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 210 } }}>
                            <InputLabel>Show</InputLabel>
                            <Select value={printStatusFilter} label="Show" onChange={e => setPrintStatusFilter(e.target.value)}>
                                <MenuItem value="all">Classify: Present &amp; Absent Separate</MenuItem>
                                <MenuItem value="present_only">Present Only (P)</MenuItem>
                                <MenuItem value="absent_only">Absentees Only (A)</MenuItem>
                                <MenuItem value="unified_az">All Students Unified (A-Z)</MenuItem>
                            </Select>
                        </FormControl>
                        {sortControls(printSheetData?.attendance || [])}

                        {/* Quick Class Multi-Select Pills */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap', ml: { xs: 0, md: 'auto' }, width: { xs: '100%', md: 'auto' } }}>
                            {(() => {
                                const activeDepts = (departments || []).filter(d => d.department !== 'General').map(d => d.department);
                                const isAllActive = activeDepts.length > 0 && activeDepts.every(d => printClasses.includes(d));
                                return (
                                    <>
                                        <Chip
                                            label="All"
                                            size="small"
                                            onClick={() => setPrintClasses(activeDepts)}
                                            color={isAllActive ? 'primary' : 'default'}
                                            variant={isAllActive ? 'filled' : 'outlined'}
                                            sx={{ fontWeight: 700, cursor: 'pointer' }}
                                        />
                                        {(departments || []).map(d => {
                                            const selected = printClasses.includes(d.department);
                                            return (
                                                <Chip
                                                    key={d.department}
                                                    label={d.department}
                                                    size="small"
                                                    onClick={(e) => {
                                                        if (e.ctrlKey || e.metaKey || e.shiftKey) {
                                                            setPrintClasses(prev => prev.includes(d.department)
                                                                ? prev.filter(x => x !== d.department)
                                                                : [...prev, d.department]);
                                                        } else {
                                                            setPrintClasses([d.department]);
                                                        }
                                                    }}
                                                    onDelete={selected && printClasses.length > 1 ? () => setPrintClasses(prev => prev.filter(x => x !== d.department)) : undefined}
                                                    color={selected ? 'primary' : 'default'}
                                                    variant={selected ? 'filled' : 'outlined'}
                                                    sx={{ fontWeight: 700, cursor: 'pointer' }}
                                                    title="Click to select class (Ctrl+Click to multi-select)"
                                                />
                                            );
                                        })}
                                    </>
                                );
                            })()}
                        </Box>
                    </Box>

                    {/* Classwise 3-Column Printable Sheet Preview */}
                    <Box className="att-print-preview-card" style={{ '--print-columns': printColumns }}>
                        {printSheetLoading ? (
                            <Box sx={{ textAlign: 'center', py: 5, color: '#64748b' }}>
                                <CircularProgress size={28} sx={{ mb: 1 }} />
                                <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
                                    Generating Classwise {printColumns}-Column Sheet for {printClasses.join(', ') || 'Selected'} ({printDate})...
                                </Typography>
                            </Box>
                        ) : !printClasses || printClasses.length === 0 ? (
                            <Box sx={{ textAlign: 'center', py: 5, color: '#64748b' }}>
                                <Typography sx={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>No Classes Selected</Typography>
                                <Typography sx={{ fontSize: 12, mt: 0.5 }}>Select one or more classes above to generate the attendance sheet.</Typography>
                            </Box>
                        ) : !printSheetData ? (
                            <Box sx={{ textAlign: 'center', py: 5, color: '#64748b' }}>
                                <Typography sx={{ fontSize: 13 }}>No attendance data loaded.</Typography>
                            </Box>
                        ) : (
                            <>
                                <div className="print-sheet-header">
                                    <div>
                                        <div className="print-institution">AIMS LEARNING / AIMS PLUS</div>
                                        <div className="print-report-title">
                                            Daily Attendance Report — <strong>{printSheetData.formatted_date || printDate}</strong>
                                        </div>
                                    </div>
                                    <div className="print-meta-summary">
                                        <div>Enrolled: <strong>{printSheetData.total_students || 0}</strong></div>
                                        <div>Present: <strong style={{ color: '#15803d' }}>{printSheetData.total_present || 0}</strong> ({printSheetData.overall_percentage || 0}%)</div>
                                        <div>Absent: <strong style={{ color: '#b91c1c' }}>{printSheetData.total_absent || 0}</strong></div>
                                    </div>
                                </div>

                                {(!printSheetData.classes || printSheetData.classes.length === 0) ? (
                                    <Typography sx={{ textAlign: 'center', py: 3, color: '#64748b', fontSize: 13 }}>
                                        No active records found for the selected classes.
                                    </Typography>
                                ) : (
                                    printSheetData.classes.map((c) => {
                                        const presentList = arrangeStudents((c.present_students || []).slice().sort(sortStudentsAZ));
                                        const absentList = arrangeStudents((c.absent_students || []).slice().sort(sortStudentsAZ));
                                        const unifiedList = arrangeStudents((c.all_students || [...presentList, ...absentList]).slice().sort(sortStudentsAZ));

                                        const renderSubgroup = (title, students, statusType) => {
                                            if (!students || students.length === 0) {
                                                if (statusType === 'absent') {
                                                    return (
                                                        <div className="print-subgroup-header absent" style={{ background: '#f0fdf4', borderColor: '#bbf7d0', color: '#15803d' }}>
                                                            <span>ABSENT (0) — None (100% Attendance)</span>
                                                        </div>
                                                    );
                                                }
                                                if (statusType === 'present') {
                                                    return (
                                                        <div className="print-subgroup-header present" style={{ background: '#fef2f2', borderColor: '#fecaca', color: '#b91c1c' }}>
                                                            <span>PRESENT (0) — No Attendance Punches</span>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }
                                            const cols = chunkIntoColumns(students, printColumns);
                                            return (
                                                <React.Fragment key={statusType}>
                                                    <div className={`print-subgroup-header ${statusType}`}>
                                                        <span>{title.toUpperCase()} ({students.length})</span>
                                                    </div>
                                                    <div className="print-three-col-grid" style={{ '--print-columns': printColumns }}>
                                                        {cols.map((col, colIdx) => (
                                                            <div className="print-column" key={colIdx}>
                                                                {col.map((s, sIdx) => {
                                                                    const isP = s.is_present == 1 || s.status === 'P' || s.status === 'Present';
                                                                    return (
                                                                        <div className={`print-student-item ${isP ? 'present' : 'absent'}`} key={s.enroll_number || sIdx}>
                                                                            <span className="print-student-id">#{s.enroll_number}</span>
                                                                            <span className="print-student-name" title={s.display_name || s.name}>{s.display_name || s.name}</span>
                                                                            <span className={`print-student-status ${isP ? 'status-p' : 'status-a'}`}>{isP ? 'P' : 'A'}</span>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        ))}
                                                    </div>
                                                </React.Fragment>
                                            );
                                        };

                                        const renderGroups = (title, students, statusType) => splitGenders(students).map(g => (
                                            <React.Fragment key={statusType + g.label}>
                                                {renderSubgroup(g.label ? `${title} · ${g.label}` : title, g.items, statusType)}
                                            </React.Fragment>
                                        ));

                                        return (
                                            <div className="print-class-block" key={c.department}>
                                                <div className="print-class-header">
                                                    <div>CLASS {(c.department || '').toUpperCase()}</div>
                                                    <div className="print-class-stats">
                                                        <span>
                                                            Present: <strong>{c.present_count}</strong> / Absent: <strong>{c.absent_count}</strong> (Total: {c.total}) — <strong>{c.present_percentage}%</strong>
                                                        </span>
                                                        <Box className="no-print" sx={{ display: 'inline-flex', gap: 0.5 }}>
                                                            <Button size="small" variant="outlined" onClick={() => copyClassNamesFromPrint(c, 'all')} sx={{ py: 0.1, px: 0.8, minWidth: 0, fontSize: 10, fontWeight: 700 }}>Copy All</Button>
                                                            <Button size="small" variant="outlined" onClick={() => copyClassNamesFromPrint(c, 'present')} sx={{ py: 0.1, px: 0.8, minWidth: 0, fontSize: 10, fontWeight: 700, color: '#15803d', borderColor: '#86efac' }}>Copy Present</Button>
                                                            <Button size="small" variant="outlined" onClick={() => copyClassNamesFromPrint(c, 'absent')} sx={{ py: 0.1, px: 0.8, minWidth: 0, fontSize: 10, fontWeight: 700, color: '#b91c1c', borderColor: '#fca5a5' }}>Copy Absent</Button>
                                                        </Box>
                                                    </div>
                                                </div>
                                                {printStatusFilter === 'present_only' && renderGroups('Present', presentList, 'present')}
                                                {printStatusFilter === 'absent_only' && renderGroups('Absent', absentList, 'absent')}
                                                {printStatusFilter === 'unified_az' && renderGroups(sheetSort === 'name' ? 'All Students (A-Z)' : 'All Students (punch time)', unifiedList, 'unified')}
                                                {printStatusFilter === 'all' && (
                                                    <>
                                                        {renderGroups('Present', presentList, 'present')}
                                                        {renderGroups('Absent', absentList, 'absent')}
                                                    </>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </>
                        )}
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 11, color: '#64748b' }}>
                        Tip: Ctrl+Click class chips to combine multiple classes, or click PRINT NORMAL for tabular format.
                    </Typography>
                    <Button onClick={() => setPrintModalOpen(false)}>Close</Button>
                </DialogActions>
            </Dialog>

            {/* 4. Print Exam Absence & Discrepancy Report Modal */}
            <Dialog open={printExamAbsenceOpen} onClose={() => setPrintExamAbsenceOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Print Exam Absence Report</span>
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>print</span>}
                        onClick={handlePrintExamAbsenceFast}
                        sx={{ bgcolor: '#d97706', '&:hover': { bgcolor: '#b45309' } }}
                    >
                        Print Now
                    </Button>
                </DialogTitle>
                <DialogContent sx={{ p: 3 }}>
                    <Box id="printable-exam-absence-area" sx={{ 
                        p: 3, 
                        bgcolor: '#ffffff', 
                        border: '1px solid #e2e8f0', 
                        borderRadius: '8px',
                        fontFamily: "'Plus Jakarta Sans', sans-serif"
                    }}>
                        <Box sx={{ textAlign: 'center', pb: 2, mb: 2, borderBottom: '2px solid #1a1714' }}>
                            <Typography sx={{ fontSize: 22, fontWeight: 900, letterSpacing: '-0.5px' }}>
                                AIMS
                            </Typography>
                            <Typography sx={{ fontSize: 14, fontWeight: 800, color: '#d97706', mt: 0.2 }}>
                                DAILY EXAM ABSENTEE & DISCREPANCY VERIFICATION REPORT
                            </Typography>
                            <Typography sx={{ fontSize: 11, color: '#64748b', mt: 0.2 }}>
                                Students recorded PRESENT on Biometric System with Missing / Absent Exam Scores
                            </Typography>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1.5, fontSize: 12, fontWeight: 600, bgcolor: '#f8fafc', p: 1, borderRadius: '6px' }}>
                                <span><strong>Date:</strong> {examAbsenceData?.formatted_date || sheetDate}</span>
                                <span><strong>Batch:</strong> {sheetDept === 'All' ? 'All Batches' : sheetDept}</span>
                                <span><strong>Exams:</strong> {(examAbsenceData?.daily_exams || []).join(', ') || 'None'}</span>
                                <span><strong>Absentees:</strong> {filteredExamAbsentees.length} / {examAbsenceData?.total_biometric_present || 0} Present</span>
                            </Box>
                        </Box>

                        <Table size="small" sx={{ border: '1px solid #cbd5e1' }}>
                            <TableHead sx={{ bgcolor: '#f1f5f9' }}>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1', width: 40 }}>#</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1', width: 70 }}>ID</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1' }}>Student Name</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1', width: 70 }}>Batch</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1' }}>Check-In Time</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1', textAlign: 'center' }}>Exam Status</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, border: '1px solid #cbd5e1', width: 140 }}>Teacher Remark / Sign</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {filteredExamAbsentees.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} sx={{ textAlign: 'center', py: 3, fontSize: 12, border: '1px solid #cbd5e1' }}>
                                            No exam absentees. All biometric present students have valid exam scores entered!
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    filteredExamAbsentees.map((r, idx) => (
                                        <TableRow key={r.enroll_number || idx}>
                                            <TableCell sx={{ fontSize: 10, border: '1px solid #cbd5e1' }}>{idx + 1}</TableCell>
                                            <TableCell sx={{ fontSize: 10, fontWeight: 700, border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>{r.enroll_number}</TableCell>
                                            <TableCell sx={{ fontSize: 11, fontWeight: 700, border: '1px solid #cbd5e1' }}>
                                                {r.name}
                                                {r.subjects && (
                                                    <span style={{ fontSize: 9, color: '#4338ca', fontWeight: 600, display: 'block' }}>
                                                        Improvement: {r.subjects}
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell sx={{ fontSize: 10, border: '1px solid #cbd5e1' }}>{r.department}</TableCell>
                                            <TableCell sx={{ fontSize: 10, border: '1px solid #cbd5e1', fontFamily: 'monospace', color: '#047857' }}>
                                                {r.first_in || '—'} ({r.punch_count} punches)
                                            </TableCell>
                                            <TableCell sx={{ fontSize: 10, fontWeight: 800, textAlign: 'center', border: '1px solid #cbd5e1', color: '#b91c1c' }}>
                                                {r.exam_status || 'Absent / Blank'}
                                            </TableCell>
                                            <TableCell sx={{ border: '1px solid #cbd5e1' }}></TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>

                        <Box sx={{ mt: 3, pt: 2, display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748b' }}>
                            <span>Generated via AIMS Smart Campus System</span>
                            <span>Invigilator Signature: _______________________</span>
                        </Box>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5 }}>
                    <Button onClick={() => setPrintExamAbsenceOpen(false)}>Close</Button>
                </DialogActions>
            </Dialog>

            {/* 5. Copy Attendance as Text Modal */}
            <Dialog open={copyModalOpen} onClose={() => setCopyModalOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 800, display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <span className="material-symbols-rounded" style={{ color: '#0284c7' }}>content_copy</span>
                        <span>Copy Attendance as Text</span>
                    </Box>
                    <IconButton size="small" onClick={() => setCopyModalOpen(false)}>
                        <span className="material-symbols-rounded">close</span>
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ p: 2.5 }}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {/* Class and Filter Selectors */}
                        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                            {sortControls()}
                            <FormControl size="small" sx={{ minWidth: 170 }}>
                                <InputLabel>Select Class / Batch</InputLabel>
                                <Select
                                    value={copyTargetDept}
                                    label="Select Class / Batch"
                                    onChange={e => setCopyTargetDept(e.target.value)}
                                >
                                    <MenuItem value="All">All Classes ({sheetData?.total_students || 0})</MenuItem>
                                    {(sheetData?.classes || departments || []).map(d => (
                                        <MenuItem key={d.department} value={d.department}>
                                            {d.name || `Class ${d.department}`} ({d.total || d.total_users || 0})
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>

                            <Box sx={{ display: 'flex', gap: 0.75 }}>
                                <Chip 
                                    label="All" 
                                    clickable 
                                    color={copyFilterStatus === 'All' ? 'primary' : 'default'}
                                    onClick={() => setCopyFilterStatus('All')} 
                                />
                                <Chip 
                                    label="Present" 
                                    clickable 
                                    color={copyFilterStatus === 'Present' ? 'success' : 'default'}
                                    onClick={() => setCopyFilterStatus('Present')} 
                                />
                                <Chip 
                                    label="Absent" 
                                    clickable 
                                    color={copyFilterStatus === 'Absent' ? 'error' : 'default'}
                                    onClick={() => setCopyFilterStatus('Absent')} 
                                />
                            </Box>
                        </Box>

                        {/* Formatting Options */}
                        <Box sx={{ display: 'flex', gap: 3, alignItems: 'center', bgcolor: '#f8fafc', p: 1.25, borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <FormControlLabel
                                control={
                                    <Switch 
                                        checked={copyIncludeNumbers} 
                                        onChange={e => setCopyIncludeNumbers(e.target.checked)} 
                                        size="small"
                                        color="primary"
                                    />
                                }
                                label={<Typography sx={{ fontSize: 13, fontWeight: 600 }}>Numbered (1. Name)</Typography>}
                            />
                            <FormControlLabel
                                control={
                                    <Switch 
                                        checked={copyUppercase} 
                                        onChange={e => setCopyUppercase(e.target.checked)} 
                                        size="small"
                                        color="primary"
                                    />
                                }
                                label={<Typography sx={{ fontSize: 13, fontWeight: 600 }}>UPPERCASE</Typography>}
                            />
                        </Box>

                        {/* Live Textarea Preview */}
                        <Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>
                                    Preview ({previewStudents.length} names):
                                </Typography>
                                <Typography sx={{ fontSize: 11, color: '#0284c7', fontWeight: 600 }}>
                                    Target: {copyTargetDept === 'All' ? 'All Classes' : `Class ${copyTargetDept}`} • {copyFilterStatus}
                                </Typography>
                            </Box>
                            <TextField
                                multiline
                                rows={8}
                                fullWidth
                                value={generatedCopyText || 'No student names for this selection.'}
                                InputProps={{ readOnly: true }}
                                sx={{
                                    bgcolor: '#faf9f6',
                                    '& .MuiInputBase-input': {
                                        fontFamily: "'JetBrains Mono', monospace",
                                        fontSize: 12.5,
                                        lineHeight: 1.6
                                    }
                                }}
                            />
                        </Box>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>
                        Copies directly to clipboard ready for WhatsApp / Telegram.
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button onClick={() => setCopyModalOpen(false)}>Close</Button>
                        <Button 
                            variant="contained" 
                            startIcon={<span className="material-symbols-rounded">content_copy</span>}
                            onClick={() => copyToClipboard(generatedCopyText, `Copied ${previewStudents.length} student names to clipboard!`)}
                            disabled={!generatedCopyText}
                            sx={{ bgcolor: '#0284c7', '&:hover': { bgcolor: '#0369a1' }, fontWeight: 700 }}
                        >
                            Copy to Clipboard
                        </Button>
                    </Box>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default window.Attendance;
