import React from 'react';
import * as MaterialUI from '@mui/material';
import { scorecardsApi as api } from '../../services/scorecardsFirebaseService';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
  window.api = api;
}

window.StudentCard = function StudentCard({ headers, row, rowIndex, filename, attendanceMatch, onAttendanceUpdated, onSave, onDelete, onMove, allFiles = [], winInputSx }) {
    const { useState, useEffect, useMemo } = React;
    const { Box, Typography, TextField, Button, IconButton, Select, MenuItem, OutlinedInput, Chip, Dialog, DialogTitle, DialogContent, DialogActions, CircularProgress } = MaterialUI;
    const [draft, setDraft] = useState([...row]);
    const [contacts, setContacts] = useState(['']);
    const [targetFile, setTargetFile] = useState('');
    const [moving, setMoving] = useState(false);

    // Attendance Smart DB Matching state
    const [attMatch, setAttMatch] = useState(attendanceMatch || null);
    const [matchingLoading, setMatchingLoading] = useState(false);
    const [linkDialogOpen, setLinkDialogOpen] = useState(false);
    const [candidates, setCandidates] = useState([]);
    const [candidatesLoading, setCandidatesLoading] = useState(false);
    const [candidateSearch, setCandidateSearch] = useState('');
    const [selectedCandidate, setSelectedCandidate] = useState(null);

    useEffect(() => {
        setAttMatch(attendanceMatch || null);
    }, [attendanceMatch]);

    // New class/type move states
    const [moveMode, setMoveMode] = useState('existing'); // 'existing' | 'new_type'
    const [baseClass, setBaseClass] = useState(() => (filename || '').replace(/\.csv$/i, '').split('_')[0] || 'A1');
    const [selectedType, setSelectedType] = useState('NONMATH');
    const [customType, setCustomType] = useState('');

    const availableBaseClasses = React.useMemo(() => {
        const set = new Set();
        allFiles.forEach(f => {
            const clean = f.replace(/\.csv$/i, '');
            const b = clean.split('_')[0];
            if (b) set.add(b);
        });
        if (set.size === 0) set.add('A1');
        return Array.from(set).sort();
    }, [allFiles]);

    const effectiveTarget = React.useMemo(() => {
        if (moveMode === 'existing') return targetFile;
        const finalType = (selectedType === 'CUSTOM' ? customType.trim().toUpperCase() : selectedType);
        if (!finalType) return '';
        return finalType === 'MAIN' ? `${baseClass}.csv` : `${baseClass}_${finalType}.csv`;
    }, [moveMode, targetFile, baseClass, selectedType, customType]);

    const handleExecuteMove = async () => {
        const dest = moveMode === 'existing' ? targetFile : effectiveTarget;
        if (!dest) {
            alert("Please select or specify a destination class/type.");
            return;
        }
        if (dest === filename) {
            alert("Destination class must be different from current class.");
            return;
        }
        if (window.confirm(`Are you sure you want to move ${row[1]} to ${dest}?`)) {
            setMoving(true);
            try {
                const res = await api.moveStudent(filename, dest, rowIndex);
                if (res.success) {
                    if (onMove) onMove(dest);
                } else {
                    alert(res.error || "Failed to move student");
                }
            } catch (err) {
                alert("Error moving student: " + err.message);
            } finally {
                setMoving(false);
            }
        }
    };

    const [status, setStatus] = useState({ loading: false, progress: 0, text: '', done: false, isError: false, taskId: null });
    const [sendMethod, setSendMethod] = useState(() => localStorage.getItem('quick_send_method') || window._aims_default_whatsapp_mode || 'desktop');
    const [calibrationImage, setCalibrationImage] = useState(null);
    const pollIntervalRef = React.useRef(null);

    useEffect(() => {
        if (!localStorage.getItem('quick_send_method') && window.api && window.api.getWhatsAppConfig) {
            window.api.getWhatsAppConfig().then(cfg => {
                if (cfg && cfg.whatsapp_mode) {
                    setSendMethod(cfg.whatsapp_mode);
                }
            }).catch(() => {});
        }
        return () => {
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
            }
        };
    }, []);

    // Find the latest parsed exam column index
    const latestExamIdx = (() => {
        let latestIdx = -1;
        let latestDate = null;
        for (let i = 3; i < headers.length; i++) {
            const parsed = window.parseColHeader(headers[i]);
            if (parsed) {
                const dateObj = window.parseDate(parsed.date);
                if (latestDate === null || dateObj > latestDate) {
                    latestDate = dateObj;
                    latestIdx = i;
                }
            }
        }
        return latestIdx;
    })();

    const parsedExam = latestExamIdx >= 3 ? window.parseColHeader(headers[latestExamIdx]) : null;

    const triggerQuickSend = async (type) => {
        if (isDirty) {
            alert("Please save changes to the student profile before sending!");
            return;
        }
        if (latestExamIdx < 3 || !parsedExam) {
            alert("No valid exam columns found in this class.");
            return;
        }

        setStatus({ loading: true, progress: 0, text: 'Starting...', done: false, isError: false, taskId: null });
        setCalibrationImage(null);

        const use_adb = sendMethod === 'adb' || sendMethod === 'adb_business';
        const adb_app = sendMethod === 'adb_business' ? 'com.whatsapp.w4b' : 'com.whatsapp';

        const payload = {
            filename: filename,
            col_index: latestExamIdx,
            date_str: parsedExam.date,
            subjects: parsedExam.subjects,
            max_score: parsedExam.maxScore,
            resume_index: rowIndex + 1,
            limit_rows: 1,
            use_adb: use_adb,
            adb_app: adb_app,
            whatsapp_mode: use_adb ? 'adb' : 'desktop',
            use_sms: false,
            resend_mode: 'all',
        };

        if (type === 'current') {
            payload.student = draft[1];
            payload.resume_index = rowIndex + 1;
            payload.limit_rows = 1;
            payload.resend_mode = 'all'; // Force send current student
        } else if (type === 'all') {
            payload.resume_index = 1;
            payload.resend_mode = 'all';
        } else if (type === 'unsent') {
            payload.resume_index = 1;
            payload.resend_mode = 'new_only';
        }

        try {
            const res = await api.startAutomation(payload);
            if (res.task_id) {
                setStatus(prev => ({ ...prev, taskId: res.task_id }));
                
                if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
                
                pollIntervalRef.current = setInterval(async () => {
                    try {
                        const task = await api.pollTask(res.task_id);
                        const done = task.status === 'completed' || task.status === 'error' || task.status === 'cancelled';

                        if (task.status === 'waiting_calibration' && task.result?.image) {
                            setCalibrationImage(task.result.image);
                        } else {
                            setCalibrationImage(null);
                        }

                        setStatus({
                            loading: !done,
                            progress: task.progress || 0,
                            text: task.status === 'waiting_calibration' ? 'Waiting for calibration...' : (task.message || task.status),
                            done,
                            isError: task.status === 'error',
                            taskId: res.task_id
                        });

                        if (done) {
                            clearInterval(pollIntervalRef.current);
                            pollIntervalRef.current = null;
                            if (task.status === 'error') {
                                alert("Sending failed: " + (task.error || "Unknown error"));
                            }
                        }
                    } catch (err) {
                        console.error("Polling error:", err);
                    }
                }, 1000);
            } else {
                setStatus({ loading: false, progress: 0, text: 'Failed to start task', done: true, isError: true, taskId: null });
                alert(res.error || "Failed to start automation task");
            }
        } catch (e) {
            setStatus({ loading: false, progress: 0, text: e.message || 'Error', done: true, isError: true, taskId: null });
            alert("Error: " + e.message);
        }
    };

    const cancelAutomation = async () => {
        if (status.taskId) {
            await api.cancelAutomation(status.taskId);
            if (pollIntervalRef.current) {
                clearInterval(pollIntervalRef.current);
                pollIntervalRef.current = null;
            }
            setStatus(prev => ({ ...prev, loading: false, done: true, text: 'Task cancelled' }));
            setCalibrationImage(null);
        }
    };

    const skipCurrent = async () => {
        if (status.taskId) {
            await api.skipAutomation(status.taskId);
        }
    };

    useEffect(() => {
        setDraft([...row]);
        const parts = (row[2] || '').split(',').map(c => c.trim()).filter(Boolean);
        setContacts(parts.length > 0 ? parts : ['']);
    }, [row, filename]);

    const isDirty = JSON.stringify(draft) !== JSON.stringify(row);

    const handleFieldChange = (index, value) => {
        const updated = [...draft];
        updated[index] = value;
        setDraft(updated);
    };

    const handleContactChange = (index, value) => {
        const newContacts = [...contacts];
        newContacts[index] = value;
        setContacts(newContacts);
        const joined = newContacts.map(c => c.trim()).filter(Boolean).join(',');
        handleFieldChange(2, joined);
    };

    const addContactField = () => {
        setContacts([...contacts, '']);
    };

    const removeContactField = (index) => {
        const newContacts = contacts.filter((_, i) => i !== index);
        const updated = newContacts.length > 0 ? newContacts : [''];
        setContacts(updated);
        const joined = updated.map(c => c.trim()).filter(Boolean).join(',');
        handleFieldChange(2, joined);
    };

    const monthlyExams = useMemo(() => {
        const groups = {};
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

        headers.slice(3).forEach((h, i) => {
            const colIdx = i + 3;
            const parsed = window.parseColHeader ? window.parseColHeader(h) : null;
            let key = 'other';
            let title = 'Other / General Exams';
            let timestamp = 0;

            if (parsed && parsed.date) {
                const d = window.parseDate ? window.parseDate(parsed.date) : new Date(0);
                const m = d.getMonth();
                const y = d.getFullYear() || 2026;
                key = `${y}-${String(m + 1).padStart(2, '0')}`;
                const mName = monthNames[m] || 'Month';
                title = `${mName} ${y}`;
                timestamp = d.getTime();
            }

            if (!groups[key]) {
                groups[key] = {
                    key,
                    title,
                    timestamp,
                    exams: []
                };
            }
            groups[key].exams.push({ header: h, colIdx, parsed });
        });

        return Object.values(groups).sort((a, b) => b.timestamp - a.timestamp);
    }, [headers]);

    const [expandedMonths, setExpandedMonths] = useState(() => {
        const initial = {};
        if (monthlyExams.length > 0) {
            initial[monthlyExams[0].key] = true;
        }
        return initial;
    });

    useEffect(() => {
        if (monthlyExams.length > 0) {
            setExpandedMonths(prev => {
                if (Object.keys(prev).length === 0) {
                    return { [monthlyExams[0].key]: true };
                }
                return prev;
            });
        }
    }, [monthlyExams]);

    const toggleMonth = (key) => {
        setExpandedMonths(prev => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    const expandAllMonths = () => {
        const next = {};
        monthlyExams.forEach(g => { next[g.key] = true; });
        setExpandedMonths(next);
    };

    const collapseAllMonths = () => {
        setExpandedMonths({});
    };

    const handleMatchSync = async (mode, targetNameOverride, enrollOverride) => {
        const enroll = enrollOverride || attMatch?.enroll_number;
        const targetName = (targetNameOverride || (mode === 'update_db' ? draft[1] : attMatch?.db_name) || '').trim();
        if (!targetName) {
            alert("Name cannot be empty.");
            return;
        }

        const confirmMsg = mode === 'update_db'
            ? `Sync Attendance DB:\nUpdate student name in Smart DB to "${targetName}" for Roll #${enroll}?\n\n(Scores, contacts, and biometric records will NOT be modified)`
            : `Sync Scorecard CSV:\nUpdate student name in Scorecard CSV to "${targetName}"?\n\n(Scores, contacts, and roll numbers will NOT be modified)`;

        if (!window.confirm(confirmMsg)) return;

        setMatchingLoading(true);
        try {
            const res = await window.api.matchAttendanceNames({
                mode,
                target_name: targetName,
                enroll_number: enroll,
                filename,
                row_index: rowIndex,
                old_scorecard_name: draft[1],
                old_db_name: attMatch?.db_name
            });

            if (res && res.success) {
                if (mode === 'update_csv' || mode === 'both') {
                    const updatedDraft = [...draft];
                    updatedDraft[1] = targetName;
                    setDraft(updatedDraft);
                    if (onSave) onSave(rowIndex, updatedDraft);
                }
                const updatedMatch = {
                    ...(attMatch || {}),
                    matched: true,
                    exact_name: true,
                    db_name: targetName,
                    enroll_number: enroll
                };
                setAttMatch(updatedMatch);
                if (onAttendanceUpdated) onAttendanceUpdated(rowIndex, updatedMatch);
                setLinkDialogOpen(false);
                alert(`✓ Names successfully matched!\nBoth Scorecard and Smart DB are aligned to "${targetName}".\nAll scores, contacts, and biometric records are preserved.`);
            } else {
                alert("Failed to match names: " + (res?.error || "Unknown error"));
            }
        } catch (err) {
            alert("Error matching names: " + err.message);
        } finally {
            setMatchingLoading(false);
        }
    };

    const openLinkDialog = async () => {
        setLinkDialogOpen(true);
        setCandidatesLoading(true);
        setSelectedCandidate(null);
        try {
            const res = await window.api.getAttendanceCandidates(baseClass, '');
            if (res && res.success) {
                setCandidates(res.candidates || []);
            }
        } catch (e) {
            console.error('Failed to load candidates:', e);
        } finally {
            setCandidatesLoading(false);
        }
    };

    const handleSearchCandidates = async (term) => {
        setCandidateSearch(term);
        setCandidatesLoading(true);
        try {
            const res = await window.api.getAttendanceCandidates(baseClass, term);
            if (res && res.success) {
                setCandidates(res.candidates || []);
            }
        } catch (e) {
            console.error('Failed to search candidates:', e);
        } finally {
            setCandidatesLoading(false);
        }
    };

    const handleSave = async () => {
        // Validate scores against max score
        for (let i = 3; i < headers.length; i++) {
            const val = draft[i];
            if (val && String(val).trim()) {
                const scoreNum = window.parseScore(val);
                const parsed = window.parseColHeader(headers[i]);
                if (scoreNum !== null && parsed && parsed.maxScore > 0 && scoreNum > parsed.maxScore) {
                    alert(`Error: Score for ${headers[i]} (${scoreNum}) cannot be greater than max score (${parsed.maxScore})`);
                    return;
                }
            }
        }

        // If Name changed, we also rename the student globally
        if (draft[1].trim() !== row[1].trim()) {
            await api.renameStudent(row[1], draft[1], filename);
        } else {
            const res = await api.updateCSVRow({ file: filename, row_index: rowIndex, row: draft, old_row: row, headers });
            if (res && (res.error || res.success === false)) {
                alert(`Not saved. ${res.error || ''}`);
                return;
            }
        }
        onSave(rowIndex, draft);
    };

    const printMarkStatement = () => {
        const studentName = draft[1] || '';
        const studentPhone = draft[2] || '';
        const rollNo = row[0] || '';
        const classLabel = filename.replace(/\.csv$/i, '');
        
        const examRows = [];
        let totalMax = 0;
        let totalObtained = 0;
        let examsAttended = 0;
        let retestsCount = 0;
        let excellentCount = 0;
        let perfectCount = 0;
        let pendingCount = 0;
        
        for (let i = 3; i < headers.length; i++) {
            const header = headers[i];
            const parsed = window.parseColHeader(header);
            if (!parsed) continue;
            
            const scoreStr = draft[i];
            const scoreNum = window.parseScore(scoreStr);
            const hasScore = scoreNum !== null;
            
            let pct = 0;
            let tier = { color: '#94a3b8', label: 'Pending', cssClass: 'badge-pending' };
            
            if (hasScore) {
                examsAttended++;
                totalObtained += scoreNum;
                totalMax += parsed.maxScore;
                
                pct = parsed.maxScore > 0 ? (scoreNum / parsed.maxScore) * 100 : 0;
                
                if (pct >= 80) {
                    if (pct >= 100) {
                        tier = { color: '#059669', label: 'Perfect', cssClass: 'badge-excellent' };
                        perfectCount++;
                        excellentCount++;
                    } else {
                        tier = { color: '#059669', label: 'Excellent', cssClass: 'badge-excellent' };
                        excellentCount++;
                    }
                } else if (pct >= 53) {
                    tier = { color: '#D97706', label: 'Average', cssClass: 'badge-average' };
                } else {
                    tier = { color: '#DC2626', label: 'Retest', cssClass: 'badge-retest' };
                    retestsCount++;
                }
            } else {
                pendingCount++;
            }
            
            examRows.push({
                date: parsed.date,
                subjects: parsed.subjects,
                maxScore: parsed.maxScore,
                isCumulative: parsed.isCumulative,
                scoreText: hasScore ? String(scoreStr).trim() : '—',
                pct: hasScore ? Math.round(pct) : null,
                tier
            });
        }
        
        const avgPercentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
        const totalExams = examRows.length;
        const today = new Date().toLocaleDateString('en-GB');
        
        const rowsHtml = examRows.map((r, i) => `
            <tr>
                <td>${i + 1}</td>
                <td>${r.date}</td>
                <td><strong style="text-transform: uppercase; color: #1e293b;">${r.subjects}</strong></td>
                <td>${r.isCumulative ? '<span style="color: #7c3aed; font-weight: 600; font-size: 10px; background: #f3eeff; padding: 2px 6px; border-radius: 4px; border: 1px solid #d8c5ff;">Cumulative</span>' : '<span style="color: #6b6356; font-weight: 500; font-size: 10px; background: #f9f8f6; padding: 2px 6px; border-radius: 4px; border: 1px solid #e8e4dc;">Daily</span>'}</td>
                <td class="score-cell">${r.scoreText} / ${r.maxScore}</td>
                <td class="pct-cell" style="color: ${r.pct !== null ? r.tier.color : '#64748b'};">${r.pct !== null ? `${r.pct}%` : '—'}</td>
                <td><span class="badge ${r.tier.cssClass}">${r.tier.label}</span></td>
            </tr>
        `).join('');
        
        const html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Score Report - ${studentName}</title>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
        @page { size: A4; margin: 15mm; }
        * { box-sizing: border-box; }
        body { font-family: 'Plus Jakarta Sans', -apple-system, sans-serif; color: #1e293b; margin: 0; padding: 0; background: #fff; line-height: 1.5; }
        .noprint { display: flex; justify-content: flex-end; padding: 12px 20px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; margin-bottom: 20px; }
        .noprint button { padding: 8px 20px; font-size: 14px; font-weight: 700; background: #2563c4; color: white; border: none; border-radius: 6px; cursor: pointer; transition: background 0.15s; }
        .noprint button:hover { background: #1d4ed8; }
        
        .report-card { max-width: 800px; margin: 0 auto; padding: 0 10px; }
        
        .header-container { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2563c4; padding-bottom: 16px; margin-bottom: 24px; }
        .header-title h1 { font-size: 26px; font-weight: 800; margin: 0; color: #0f172a; letter-spacing: -0.5px; }
        .header-title .sub { font-size: 12px; font-weight: 700; color: #2563c4; text-transform: uppercase; letter-spacing: 0.12em; margin-top: 4px; }
        .logo-placeholder { font-size: 16px; font-weight: 800; color: #2563c4; display: flex; align-items: center; gap: 8px; }
        
        .info-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 28px; background: #f8fafc; padding: 20px; border-radius: 10px; border: 1px solid #e2e8f0; }
        .info-item { display: flex; flex-direction: column; gap: 4px; }
        .info-label { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
        .info-value { font-size: 14px; font-weight: 700; color: #1e293b; }
        
        table { width: 100%; border-collapse: collapse; margin-bottom: 32px; font-size: 12.5px; }
        th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
        th { background: #f1f5f9; font-weight: 700; color: #334155; border-bottom: 2px solid #cbd5e1; text-transform: uppercase; font-size: 10.5px; letter-spacing: 0.05em; }
        tr:nth-child(even) td { background: #fafafa; }
        
        .score-cell { font-weight: 700; font-family: monospace; font-size: 13.5px; color: #0f172a; }
        .pct-cell { font-weight: 700; font-size: 13px; }
        
        .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; border: 1px solid; }
        .badge-excellent { background: rgba(5, 150, 105, 0.08); color: #059669; border-color: rgba(5, 150, 105, 0.2); }
        .badge-average { background: rgba(217, 119, 6, 0.08); color: #d97706; border-color: rgba(217, 119, 6, 0.2); }
        .badge-retest { background: rgba(220, 38, 38, 0.08); color: #dc2626; border-color: rgba(220, 38, 38, 0.2); }
        .badge-pending { background: rgba(148, 163, 184, 0.08); color: #64748b; border-color: rgba(148, 163, 184, 0.2); }
        
        .summary-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 40px; }
        .summary-card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; text-align: center; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.02); }
        .summary-num { font-size: 24px; font-weight: 800; color: #0f172a; margin-bottom: 4px; }
        .summary-label { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
        
        .footer-section { display: flex; justify-content: space-between; margin-top: 60px; padding-top: 20px; border-top: 1px solid #e2e8f0; }
        .footer-info { font-size: 11px; color: #94a3b8; }
        .signature-block { width: 200px; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 8px; color: #64748b; font-weight: 600; font-size: 12px; margin-top: 20px; }
        
        @media print {
            .noprint { display: none; }
            body { color: #000; background: #fff; }
            .report-card { padding: 0; }
            .info-grid { background: #fff !important; border: 1px solid #cbd5e1; }
            .summary-card { border: 1px solid #cbd5e1; background: #fff !important; }
        }
    </style>
</head>
<body>
    <div class="noprint">
        <button onclick="window.print()">Print Statement</button>
    </div>
    <div class="report-card">
        <div class="header-container">
            <div class="header-title">
                <h1>Student Score Details</h1>
                <div class="sub">Academic Performance Report</div>
            </div>
            <div class="logo-placeholder">
                <img src="/static/assets/logo.jpeg" alt="AIMS Plus" style="height: 38px; object-fit: contain;" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
                <span style="display:none; font-weight:800; font-size:18px;">AIMS <span style="color:#2563c4;">PLUS</span></span>
            </div>
        </div>
        
        <div class="info-grid">
            <div class="info-item">
                <span class="info-label">Student Name</span>
                <span class="info-value">${studentName}</span>
            </div>
            <div class="info-item">
                <span class="info-label">Class / Division</span>
                <span class="info-value">${classLabel}</span>
            </div>
            <div class="info-item">
                <span class="info-label">Roll No / Sl</span>
                <span class="info-value">${rollNo}</span>
            </div>
            <div class="info-item">
                <span class="info-label">Parent Contact</span>
                <span class="info-value">${studentPhone || '—'}</span>
            </div>
        </div>
        
        <div style="margin-bottom: 12px; font-weight: 800; font-size: 14px; color: #0f172a; text-transform: uppercase; letter-spacing: 0.05em;">Exam Performance Log</div>
        <table>
            <thead>
                <tr>
                    <th style="width: 50px;">#</th>
                    <th>Date</th>
                    <th>Subject / Portion</th>
                    <th>Exam Type</th>
                    <th>Score</th>
                    <th>Percentage</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml || '<tr><td colspan="7" style="text-align: center; padding: 20px; color: #94a3b8;">No exam columns available.</td></tr>'}
            </tbody>
        </table>
        
        <div style="margin-bottom: 12px; font-weight: 800; font-size: 14px; color: #0f172a; text-transform: uppercase; letter-spacing: 0.05em;">Performance Summary</div>
        <div class="summary-cards">
            <div class="summary-card" style="border-left: 4px solid #2563c4;">
                <div class="summary-num">${examsAttended} / ${totalExams}</div>
                <div class="summary-label">Exams Attended</div>
            </div>
            <div class="summary-card" style="border-left: 4px solid #059669;">
                <div class="summary-num" style="color: #059669;">${totalExams > 0 ? avgPercentage : 0}%</div>
                <div class="summary-label">Average Score</div>
            </div>
            <div class="summary-card" style="border-left: 4px solid #d97706;">
                <div class="summary-num" style="color: #d97706;">${excellentCount}</div>
                <div class="summary-label">Excellent (≥80%)</div>
            </div>
            <div class="summary-card" style="border-left: 4px solid #dc2626;">
                <div class="summary-num" style="color: #dc2626;">${retestsCount}</div>
                <div class="summary-label">Retests (<53%)</div>
            </div>
        </div>
        
        <div class="footer-section">
            <div class="footer-info">
                <div>AIMS • Scorecard Management System</div>
                <div>Report generated on ${today}</div>
            </div>
            <div style="display: flex; gap: 40px;">
                <div class="signature-block">Teacher's Signature</div>
                <div class="signature-block">Parent's Signature</div>
            </div>
        </div>
    </div>
</body>
</html>`;
        
        const w = window.open('', '_blank', 'width=900,height=800');
        if (!w) { alert('Pop-up blocked — please allow pop-ups for this site.'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    };

    const hasNoPhone = !draft[2] || !String(draft[2]).trim() || String(draft[2]).trim() === '0';

    return (
        <Box sx={{ bgcolor: 'background.paper', borderRadius: '8px', p: 2.5, border: '1px solid rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography sx={{ fontWeight: 700, fontSize: 16 }}>Student Profile</Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', fontFamily: 'monospace' }}>Sl No: {row[0]}</Typography>
            </Box>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                <TextField
                    label="Scorecard Student Name (CSV)"
                    size="small"
                    value={draft[1] || ''}
                    onChange={e => handleFieldChange(1, e.target.value)}
                    title={hasNoPhone ? "No phone number provided" : undefined}
                    sx={{
                        ...winInputSx,
                        ...(hasNoPhone ? {
                            '& .MuiOutlinedInput-root': {
                                '& fieldset': {
                                    borderColor: '#dc2626 !important',
                                    borderWidth: '1.5px !important'
                                },
                                bgcolor: 'rgba(220, 38, 38, 0.03)'
                            }
                        } : {})
                    }}
                />

                {/* Smart DB Info & Name Sync Card */}
                {attMatch && attMatch.matched ? (
                    (() => {
                        const sName = (draft[1] || '').trim().toUpperCase();
                        const dbName = (attMatch.db_name || '').trim().toUpperCase();
                        const isIdentical = sName === dbName;

                        if (isIdentical) {
                            return (
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', p: 1.2, px: 1.5 }}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <span className="material-symbols-rounded" style={{ color: '#16a34a', fontSize: 18 }}>verified</span>
                                        <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#15803d' }}>
                                            Attendance (Smart DB): {attMatch.db_name} (Roll #{attMatch.enroll_number || '—'})
                                        </Typography>
                                    </Box>
                                    <Chip size="small" label="Synced ✓" sx={{ height: 20, fontSize: 10, fontWeight: 700, bgcolor: '#dcfce7', color: '#15803d' }} />
                                </Box>
                            );
                        } else {
                            return (
                                <Box sx={{ bgcolor: '#fffbeb', border: '1.5px solid #f59e0b', borderRadius: '8px', p: 1.5 }}>
                                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                                        <span className="material-symbols-rounded" style={{ color: '#d97706', fontSize: 22, mt: 0.2 }}>sync_problem</span>
                                        <Box sx={{ flex: 1 }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.8 }}>
                                                <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: '#b45309' }}>
                                                    Name Mismatch with Smart DB
                                                </Typography>
                                                <Chip size="small" label="Name Mismatch ⚠️" sx={{ height: 20, fontSize: 10, fontWeight: 800, bgcolor: '#fef3c7', color: '#b45309' }} />
                                            </Box>
                                            <Box sx={{ bgcolor: '#ffffff', p: 1, px: 1.5, borderRadius: '6px', border: '1px solid #fde68a', mb: 1.2, fontSize: 12 }}>
                                                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                                    <span style={{ color: '#64748b' }}>Scorecard Name:</span>
                                                    <strong style={{ color: '#0f172a' }}>{draft[1]}</strong>
                                                </Box>
                                                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                                    <span style={{ color: '#64748b' }}>Attendance (Smart DB) Name:</span>
                                                    <strong style={{ color: '#0f172a' }}>{attMatch.db_name} (Roll #{attMatch.enroll_number || '—'})</strong>
                                                </Box>
                                            </Box>
                                            <Typography sx={{ fontSize: 11, color: '#78350f', mb: 1 }}>
                                                Choose which name to sync. Scores, contacts, and biometric data are 100% preserved:
                                            </Typography>
                                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                                <Button
                                                    size="small"
                                                    variant="contained"
                                                    disabled={matchingLoading}
                                                    onClick={() => handleMatchSync('update_db')}
                                                    sx={{
                                                        fontSize: 11, fontWeight: 700, textTransform: 'none',
                                                        bgcolor: '#d97706', color: '#fff', '&:hover': { bgcolor: '#b45309' }
                                                    }}
                                                >
                                                    {matchingLoading ? 'Syncing...' : `Use Scorecard Name in Smart DB ("${draft[1]}")`}
                                                </Button>
                                                <Button
                                                    size="small"
                                                    variant="outlined"
                                                    disabled={matchingLoading}
                                                    onClick={() => handleMatchSync('update_csv')}
                                                    sx={{
                                                        fontSize: 11, fontWeight: 700, textTransform: 'none',
                                                        borderColor: '#d97706', color: '#b45309', '&:hover': { borderColor: '#b45309', bgcolor: 'rgba(217,119,6,0.08)' }
                                                    }}
                                                >
                                                    {matchingLoading ? 'Syncing...' : `Use Smart DB Name in Scorecard ("${attMatch.db_name}")`}
                                                </Button>
                                            </Box>
                                        </Box>
                                    </Box>
                                </Box>
                            );
                        }
                    })()
                ) : (
                    <Box sx={{ bgcolor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', p: 1.2, px: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <span className="material-symbols-rounded" style={{ color: '#dc2626', fontSize: 18 }}>person_off</span>
                            <Box>
                                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#dc2626' }}>
                                    Not in Attendance Smart DB
                                </Typography>
                                <Typography sx={{ fontSize: 11, color: '#7f1d1d' }}>
                                    No matching biometric user found for this student.
                                </Typography>
                            </Box>
                        </Box>
                        <Button
                            size="small"
                            variant="outlined"
                            onClick={openLinkDialog}
                            sx={{
                                fontSize: 11, fontWeight: 700, textTransform: 'none',
                                borderColor: '#dc2626', color: '#dc2626', '&:hover': { borderColor: '#b91c1c', bgcolor: 'rgba(220,38,38,0.06)' }
                            }}
                        >
                            Link to Smart DB...
                        </Button>
                    </Box>
                )}
            </Box>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '1px' }}>Contacts</Typography>
                    {hasNoPhone && (
                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#dc2626' }}>
                            ⚠️ No phone number provided
                        </Typography>
                    )}
                </Box>
                {contacts.map((contact, idx) => (
                    <Box key={idx} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <TextField 
                            label={`Contact ${idx + 1}`} 
                            size="small" 
                            value={contact} 
                            onChange={e => handleContactChange(idx, e.target.value)} 
                            sx={{ ...winInputSx, flex: 1 }} 
                        />
                        {contacts.length > 1 && (
                            <IconButton size="small" color="error" onClick={() => removeContactField(idx)}>
                                ✕
                            </IconButton>
                        )}
                    </Box>
                ))}
                <Button size="small" variant="outlined" onClick={addContactField} sx={{ alignSelf: 'flex-start', textTransform: 'none', fontWeight: 600 }}>
                    + Add Contact
                </Button>
            </Box>

            {/* Monthly Expandable Scores View */}
            <Box sx={{ bgcolor: 'rgba(0,0,0,0.02)', p: 2, borderRadius: '8px', mt: 1, border: '1px solid rgba(0,0,0,0.06)' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                        Scores by Month ({headers.slice(3).length} total exams)
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Button size="small" variant="text" onClick={expandAllMonths} sx={{ fontSize: 11, p: 0, minWidth: 0, color: '#2563c4', textTransform: 'none', fontWeight: 700 }}>
                            Expand All
                        </Button>
                        <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>•</Typography>
                        <Button size="small" variant="text" onClick={collapseAllMonths} sx={{ fontSize: 11, p: 0, minWidth: 0, color: 'text.secondary', textTransform: 'none', fontWeight: 700 }}>
                            Collapse All
                        </Button>
                    </Box>
                </Box>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                    {monthlyExams.map(group => {
                        const isExpanded = Boolean(expandedMonths[group.key]);
                        const totalInMonth = group.exams.length;
                        const enteredInMonth = group.exams.filter(e => draft[e.colIdx] && String(draft[e.colIdx]).trim() !== '').length;
                        const allEntered = enteredInMonth === totalInMonth && totalInMonth > 0;

                        return (
                            <Box
                                key={group.key}
                                sx={{
                                    borderRadius: '8px',
                                    border: isExpanded ? '1px solid #bfdbfe' : '1px solid rgba(0,0,0,0.08)',
                                    bgcolor: isExpanded ? '#ffffff' : 'rgba(255,255,255,0.75)',
                                    overflow: 'hidden',
                                    boxShadow: isExpanded ? '0 2px 8px rgba(37,99,196,0.06)' : 'none',
                                    transition: 'all 0.15s ease'
                                }}
                            >
                                <Box
                                    onClick={() => toggleMonth(group.key)}
                                    sx={{
                                        p: 1.2, px: 1.6,
                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                        cursor: 'pointer',
                                        bgcolor: isExpanded ? 'rgba(37,99,196,0.04)' : 'transparent',
                                        '&:hover': { bgcolor: 'rgba(37,99,196,0.08)' }
                                    }}
                                >
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <span className="material-symbols-rounded" style={{ fontSize: 18, color: isExpanded ? '#2563c4' : '#64748b' }}>
                                            {isExpanded ? 'expand_more' : 'chevron_right'}
                                        </span>
                                        <Typography sx={{ fontSize: 13, fontWeight: 700, color: isExpanded ? '#1e40af' : '#334155' }}>
                                            {group.title}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <Chip
                                            size="small"
                                            label={`${totalInMonth} exam${totalInMonth === 1 ? '' : 's'}`}
                                            sx={{ height: 20, fontSize: 10, fontWeight: 600, bgcolor: 'rgba(0,0,0,0.05)', color: 'text.secondary' }}
                                        />
                                        <Chip
                                            size="small"
                                            label={`${enteredInMonth}/${totalInMonth} entered`}
                                            sx={{
                                                height: 20, fontSize: 10, fontWeight: 700,
                                                bgcolor: allEntered ? '#dcfce7' : (enteredInMonth > 0 ? '#fef3c7' : 'rgba(0,0,0,0.05)'),
                                                color: allEntered ? '#15803d' : (enteredInMonth > 0 ? '#b45309' : 'text.secondary')
                                            }}
                                        />
                                    </Box>
                                </Box>

                                {isExpanded && (
                                    <Box sx={{ p: 1.6, pt: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                                        {group.exams.map(exam => (
                                            <TextField
                                                key={exam.colIdx}
                                                label={exam.header}
                                                size="small"
                                                value={draft[exam.colIdx] || ''}
                                                onChange={e => handleFieldChange(exam.colIdx, e.target.value)}
                                                sx={winInputSx}
                                                placeholder={exam.parsed ? `Max: ${exam.parsed.maxScore}` : ''}
                                            />
                                        ))}
                                    </Box>
                                )}
                            </Box>
                        );
                    })}
                </Box>
            </Box>

            {latestExamIdx >= 3 && parsedExam && (
                <Box sx={{ bgcolor: 'rgba(37,99,196,0.02)', p: 2, borderRadius: '8px', mt: 1, border: '1px solid rgba(37,99,196,0.08)' }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#2563c4', textTransform: 'uppercase', letterSpacing: '1px', mb: 1.5 }}>
                        Quick Send Latest Scorecard ({parsedExam.subjects} · {parsedExam.date})
                    </Typography>
                    
                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mb: 2 }}>
                        <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>Method:</Typography>
                        <Select
                            size="small"
                            value={sendMethod}
                            onChange={e => {
                                setSendMethod(e.target.value);
                                localStorage.setItem('quick_send_method', e.target.value);
                            }}
                            input={<OutlinedInput sx={{ bgcolor: 'background.paper', borderRadius: '6px' }} />}
                            sx={{ flex: 1, fontSize: 13, height: 32 }}
                        >
                            <MenuItem value="desktop" sx={{ fontSize: 13 }}>WhatsApp Desktop</MenuItem>
                            <MenuItem value="adb" sx={{ fontSize: 13 }}>ADB WhatsApp</MenuItem>
                            <MenuItem value="adb_business" sx={{ fontSize: 13 }}>ADB WhatsApp Business</MenuItem>
                        </Select>
                    </Box>

                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1 }}>
                        <Button
                            variant="contained"
                            size="small"
                            disabled={status.loading || isDirty}
                            onClick={() => triggerQuickSend('current')}
                            sx={{ bgcolor: '#2563c4', color: '#fff', '&:hover': { bgcolor: '#1a4b9c' }, fontSize: 11, fontWeight: 700, height: 32 }}
                        >
                            Send Current
                        </Button>
                        <Button
                            variant="outlined"
                            size="small"
                            disabled={status.loading || isDirty}
                            onClick={() => triggerQuickSend('all')}
                            sx={{ borderColor: '#2563c4', color: '#2563c4', '&:hover': { borderColor: '#1a4b9c', bgcolor: 'rgba(37,99,196,0.04)' }, fontSize: 11, fontWeight: 700, height: 32 }}
                        >
                            Send All
                        </Button>
                        <Button
                            variant="outlined"
                            size="small"
                            disabled={status.loading || isDirty}
                            onClick={() => triggerQuickSend('unsent')}
                            sx={{ borderColor: '#1d8f6e', color: '#1d8f6e', '&:hover': { borderColor: '#156b52', bgcolor: 'rgba(29,143,110,0.04)' }, fontSize: 11, fontWeight: 700, height: 32 }}
                        >
                            Send Unsent
                        </Button>
                    </Box>

                    {isDirty && (
                        <Typography sx={{ fontSize: 11, color: 'error.main', mt: 1, fontStyle: 'italic' }}>
                            * Save changes to enable quick send
                        </Typography>
                    )}

                    {status.loading && (
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1.5, gap: 1 }}>
                            <Button 
                                variant="outlined" 
                                size="small" 
                                color="error" 
                                onClick={cancelAutomation}
                                sx={{ height: 28, fontSize: 10.5 }}
                            >
                                Cancel
                            </Button>
                            <Button 
                                variant="outlined" 
                                size="small" 
                                color="warning" 
                                onClick={skipCurrent}
                                sx={{ height: 28, fontSize: 10.5 }}
                            >
                                Skip
                            </Button>
                        </Box>
                    )}

                    <window.StatusBar status={status} accentColor="#2563c4" />
                </Box>
            )}

            {calibrationImage && (
                <window.CalibrationModal 
                    image={calibrationImage} 
                    onCoordinateSelected={async (coords) => { 
                        await api.calibrateAutomation(status.taskId, coords); 
                        setCalibrationImage(null); 
                    }} 
                />
            )}

            {/* Move Student Section */}
            <Box sx={{ borderTop: '1px solid rgba(0,0,0,0.08)', pt: 2, mt: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        Move Student
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5, bgcolor: 'rgba(0,0,0,0.04)', p: 0.5, borderRadius: '6px' }}>
                        <Button
                            size="small"
                            variant={moveMode === 'existing' ? 'contained' : 'text'}
                            onClick={() => setMoveMode('existing')}
                            sx={{
                                fontSize: 10.5, py: 0.25, px: 1, minWidth: 0, textTransform: 'none', fontWeight: 700,
                                bgcolor: moveMode === 'existing' ? '#2563c4' : 'transparent',
                                color: moveMode === 'existing' ? '#fff' : 'text.secondary',
                                '&:hover': { bgcolor: moveMode === 'existing' ? '#1a4b9c' : 'rgba(0,0,0,0.06)' }
                            }}
                        >
                            Existing Class
                        </Button>
                        <Button
                            size="small"
                            variant={moveMode === 'new_type' ? 'contained' : 'text'}
                            onClick={() => {
                                setMoveMode('new_type');
                                setBaseClass(filename.replace(/\.csv$/i, '').split('_')[0] || 'A1');
                            }}
                            sx={{
                                fontSize: 10.5, py: 0.25, px: 1, minWidth: 0, textTransform: 'none', fontWeight: 700,
                                bgcolor: moveMode === 'new_type' ? '#2563c4' : 'transparent',
                                color: moveMode === 'new_type' ? '#fff' : 'text.secondary',
                                '&:hover': { bgcolor: moveMode === 'new_type' ? '#1a4b9c' : 'rgba(0,0,0,0.06)' }
                            }}
                        >
                            + New Class / Type
                        </Button>
                    </Box>
                </Box>

                {moveMode === 'existing' ? (
                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                        <Select
                            size="small"
                            value={targetFile}
                            onChange={e => setTargetFile(e.target.value)}
                            displayEmpty
                            input={<OutlinedInput sx={{ bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px' }} />}
                            sx={{ flex: 1, fontSize: 13 }}
                        >
                            <MenuItem value="" disabled sx={{ fontSize: 13 }}>Select destination class...</MenuItem>
                            {allFiles.filter(f => f !== filename).map(f => (
                                <MenuItem key={f} value={f} sx={{ fontSize: 13 }}>{f}</MenuItem>
                            ))}
                        </Select>
                        <Button
                            variant="outlined"
                            size="small"
                            disabled={!targetFile || moving}
                            onClick={handleExecuteMove}
                            sx={{ textTransform: 'none', fontWeight: 700, height: 36 }}
                        >
                            {moving ? "Moving..." : "Move"}
                        </Button>
                    </Box>
                ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, bgcolor: 'rgba(37,99,196,0.02)', p: 1.5, borderRadius: '8px', border: '1px solid rgba(37,99,196,0.1)' }}>
                        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                            <Box>
                                <Typography sx={{ fontSize: 10, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', mb: 0.5 }}>Base Class</Typography>
                                <Select
                                    size="small"
                                    value={baseClass}
                                    onChange={e => setBaseClass(e.target.value)}
                                    input={<OutlinedInput sx={{ bgcolor: 'background.paper', borderRadius: '6px' }} />}
                                    sx={{ width: '100%', fontSize: 12, height: 32 }}
                                >
                                    {availableBaseClasses.map(b => (
                                        <MenuItem key={b} value={b} sx={{ fontSize: 12 }}>{b}</MenuItem>
                                    ))}
                                </Select>
                            </Box>
                            <Box>
                                <Typography sx={{ fontSize: 10, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', mb: 0.5 }}>Type / Category</Typography>
                                <Select
                                    size="small"
                                    value={selectedType}
                                    onChange={e => setSelectedType(e.target.value)}
                                    input={<OutlinedInput sx={{ bgcolor: 'background.paper', borderRadius: '6px' }} />}
                                    sx={{ width: '100%', fontSize: 12, height: 32 }}
                                >
                                    <MenuItem value="NONMATH" sx={{ fontSize: 12 }}>NONMATH (No Math)</MenuItem>
                                    <MenuItem value="NONCS" sx={{ fontSize: 12 }}>NONCS (Bio & Math)</MenuItem>
                                    <MenuItem value="CS" sx={{ fontSize: 12 }}>CS (No Biology)</MenuItem>
                                    <MenuItem value="NONBIOCS" sx={{ fontSize: 12 }}>NONBIOCS (Math only)</MenuItem>
                                    <MenuItem value="BOYS" sx={{ fontSize: 12 }}>BOYS</MenuItem>
                                    <MenuItem value="GIRLS" sx={{ fontSize: 12 }}>GIRLS</MenuItem>
                                    <MenuItem value="MAIN" sx={{ fontSize: 12 }}>MAIN (Regular)</MenuItem>
                                    <MenuItem value="CUSTOM" sx={{ fontSize: 12 }}>+ Custom Type...</MenuItem>
                                </Select>
                            </Box>
                        </Box>

                        {selectedType === 'CUSTOM' && (
                            <TextField
                                size="small"
                                label="Custom Type Name (e.g. SPECIAL)"
                                value={customType}
                                onChange={e => setCustomType(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toUpperCase())}
                                sx={{ ...winInputSx, '& .MuiOutlinedInput-root': { bgcolor: 'background.paper', height: 32 } }}
                            />
                        )}

                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 0.5, gap: 1 }}>
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                                <Typography sx={{ fontSize: 11, fontWeight: 600, color: '#2563c4' }}>
                                    Target: <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{effectiveTarget || '—'}</span>
                                </Typography>
                                {effectiveTarget && (
                                    <Typography sx={{ fontSize: 10, color: 'text.secondary' }}>
                                        {selectedType === 'NONMATH' ? 'Math will be removed and scores/max scaled proportionally.' :
                                         selectedType === 'CS' ? 'Biology will be removed and scores/max scaled proportionally.' :
                                         'Class and database record will be created automatically.'}
                                    </Typography>
                                )}
                            </Box>
                            <Button
                                variant="contained"
                                size="small"
                                disabled={!effectiveTarget || effectiveTarget === filename || moving}
                                onClick={handleExecuteMove}
                                sx={{ bgcolor: '#2563c4', color: '#fff', '&:hover': { bgcolor: '#1a4b9c' }, textTransform: 'none', fontWeight: 700, height: 32, px: 2, flexShrink: 0 }}
                            >
                                {moving ? "Moving..." : "Move to Type"}
                            </Button>
                        </Box>
                    </Box>
                )}
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 2, pt: 2, borderTop: '1px solid rgba(0,0,0,0.08)', gap: 1.5, flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button 
                        onClick={async () => {
                            if (window.confirm(`Are you sure you want to delete ${row[1]}?`)) {
                                const res = await api.deleteStudent(filename, rowIndex);
                                if (res.success && onDelete) onDelete(rowIndex);
                            }
                        }} 
                        variant="outlined" 
                        color="error"
                        size="small"
                        sx={{ textTransform: 'none', fontWeight: 700 }}
                    >
                        Delete Student
                    </Button>
                    <Button 
                        onClick={printMarkStatement} 
                        variant="outlined" 
                        color="primary"
                        size="small"
                        startIcon={<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M6 9V2h12v7"></path><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><path d="M6 14h12v8H6z"></path></svg>}
                        sx={{ textTransform: 'none', fontWeight: 700 }}
                    >
                        Print Mark Statement
                    </Button>
                </Box>
                {isDirty && (
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button onClick={() => setDraft([...row])} sx={{ color: 'text.secondary', '&:hover': { bgcolor: 'rgba(0,0,0,0.04)' } }}>Cancel</Button>
                        <Button onClick={handleSave} variant="contained" sx={{ bgcolor: '#2563c4', color: '#fff', '&:hover': { bgcolor: '#1a4b9c' } }}>Save</Button>
                    </Box>
                )}
            </Box>
            {/* Link Student to Smart DB Dialog */}
            <Dialog
                open={linkDialogOpen}
                onClose={() => setLinkDialogOpen(false)}
                maxWidth="sm"
                fullWidth
                PaperProps={{ sx: { borderRadius: '12px', p: 1 } }}
            >
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
                    <Box>
                        <Typography sx={{ fontWeight: 800, fontSize: 16 }}>Link Student to Smart DB</Typography>
                        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                            Select the biometric user record from batch {baseClass}
                        </Typography>
                    </Box>
                    <IconButton size="small" onClick={() => setLinkDialogOpen(false)}>✕</IconButton>
                </DialogTitle>
                <DialogContent sx={{ pt: 1 }}>
                    <TextField
                        size="small"
                        fullWidth
                        placeholder="Search student by name or roll number..."
                        value={candidateSearch}
                        onChange={e => handleSearchCandidates(e.target.value)}
                        sx={{ mb: 2, ...winInputSx }}
                    />

                    {candidatesLoading ? (
                        <Box sx={{ p: 3, textAlign: 'center' }}>
                            <CircularProgress size={24} />
                        </Box>
                    ) : candidates.length === 0 ? (
                        <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary', bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '8px' }}>
                            <Typography sx={{ fontSize: 13 }}>No Smart DB users found in {baseClass}.</Typography>
                        </Box>
                    ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: '280px', overflowY: 'auto' }}>
                            {candidates.map(c => {
                                const isSel = selectedCandidate?.enroll === c.enroll;
                                return (
                                    <Box
                                        key={c.enroll}
                                        onClick={() => setSelectedCandidate(c)}
                                        sx={{
                                            p: 1.2, px: 1.6, borderRadius: '8px',
                                            border: isSel ? '2px solid #2563c4' : '1px solid rgba(0,0,0,0.08)',
                                            bgcolor: isSel ? '#eff6ff' : 'background.paper',
                                            cursor: 'pointer',
                                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                            '&:hover': { bgcolor: isSel ? '#eff6ff' : 'rgba(0,0,0,0.03)' }
                                        }}
                                    >
                                        <Box>
                                            <Typography sx={{ fontSize: 13, fontWeight: 700, color: isSel ? '#1d4ed8' : 'text.primary' }}>
                                                {c.name}
                                            </Typography>
                                            <Typography sx={{ fontSize: 11, color: 'text.secondary', fontFamily: 'monospace' }}>
                                                Roll #{c.enroll} • {c.dept || baseClass} {c.contact ? `• ${c.contact}` : ''}
                                            </Typography>
                                        </Box>
                                        {isSel && (
                                            <Chip size="small" label="Selected" sx={{ height: 20, fontSize: 10, fontWeight: 700, bgcolor: '#2563c4', color: '#fff' }} />
                                        )}
                                    </Box>
                                );
                            })}
                        </Box>
                    )}

                    {selectedCandidate && (
                        <Box sx={{ mt: 2, p: 1.5, bgcolor: '#f8fafc', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                            <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#334155', mb: 1 }}>
                                Linking <strong>"{draft[1]}"</strong> with Smart DB <strong>"{selectedCandidate.name}"</strong> (Roll #{selectedCandidate.enroll}):
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                <Button
                                    size="small"
                                    variant="contained"
                                    disabled={matchingLoading}
                                    onClick={() => handleMatchSync('update_db', draft[1], selectedCandidate.enroll)}
                                    sx={{ fontSize: 11, fontWeight: 700, textTransform: 'none', bgcolor: '#2563c4', color: '#fff' }}
                                >
                                    Link & Keep Scorecard Name ("{draft[1]}")
                                </Button>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    disabled={matchingLoading}
                                    onClick={() => handleMatchSync('update_csv', selectedCandidate.name, selectedCandidate.enroll)}
                                    sx={{ fontSize: 11, fontWeight: 700, textTransform: 'none', borderColor: '#2563c4', color: '#2563c4' }}
                                >
                                    Link & Use Smart DB Name ("{selectedCandidate.name}")
                                </Button>
                            </Box>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setLinkDialogOpen(false)} sx={{ color: 'text.secondary', textTransform: 'none' }}>
                        Cancel
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
export default window.StudentCard;
