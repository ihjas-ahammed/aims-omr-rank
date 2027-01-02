import React from 'react';
import * as MaterialUI from '@mui/material';
import { scorecardsApi as api } from '../../services/scorecardsFirebaseService';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
  window.api = api;
}
import './legacyGlobals.jsx';
import './CalibrationModal.jsx';
import './StatusBar.jsx';
import './StudentCard.jsx';
import './ExamReportModal.jsx';
import './SpecialReportModal.jsx';
import './HiddenStudentsDialog.jsx';
import './AnswerKeyJsonSection.jsx';

if (typeof window !== 'undefined' && window.api && window.api.getWhatsAppConfig) {
    window.api.getWhatsAppConfig().then(cfg => {
        if (cfg && cfg.whatsapp_mode) window._aims_default_whatsapp_mode = cfg.whatsapp_mode;
    }).catch(() => {});
}

window.parseScore = function parseScore(scoreStr) {
    if (scoreStr === null || scoreStr === undefined) return null;
    let s = String(scoreStr).trim();
    if (!s) return null;
    s = s.replace('½', '.5').replace('¼', '.25').replace('¾', '.75');
    const f = parseFloat(s);
    return isNaN(f) ? null : f;
}
const _colHeaderCache = new Map();
window.parseColHeader = function parseColHeader(colName) {
    if (!colName) return null;
    if (_colHeaderCache.has(colName)) return _colHeaderCache.get(colName);
    let clean = String(colName || '').trim();
    const isImprovement = clean.startsWith('#') || clean.startsWith('^');
    const isPrefixedCum = clean.startsWith('*');
    if (isPrefixedCum || isImprovement) {
        clean = clean.substring(1).trim();
    }
    const match = clean.match(/(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+([A-Za-z\s]+?)\s+(\d+(?:\.\d+)?)\s*$/);
    const maxScore = match ? parseFloat(match[3]) : 0;
    const isCumulative = isPrefixedCum || (!isImprovement && maxScore > 25);
    const result = match ? { date: match[1], subjects: match[2].trim(), maxScore, isCumulative, isImprovement } : null;
    _colHeaderCache.set(colName, result);
    return result;
}

window.compareExams = function compareExams(header1, header2) {
    const p1 = window.parseColHeader(header1);
    const p2 = window.parseColHeader(header2);
    if (!p1 && !p2) return 0;
    if (!p1) return -1;
    if (!p2) return 1;
    const d1 = window.parseDate(p1.date);
    const d2 = window.parseDate(p2.date);
    return d1 - d2;
}
function tierFor(pct, hasScore) {
    if (!hasScore) return { color: '#94a3b8', label: 'Pending' };
    if (pct >= 80) return { color: '#059669', label: pct >= 100 ? 'Perfect' : 'Excellent' };
    if (pct >= 53) return { color: '#D97706', label: 'Average' };
    return { color: '#DC2626', label: 'Retest' };
}

// Digit from the physical key (works while Shift is held, where e.key becomes '!', '@', …)
function digitFromKeyCode(e) {
    const m = /^(?:Digit|Numpad)(\d)$/.exec((e && e.code) || '');
    return m ? m[1] : null;
}

// The answer key in Adaptive+: **term** is a highlighted term, and a figure is an <svg> in `svg` or inside a text.
// The phone page has the same in ScoreEntryCore.jsx.
const ANSWER_SVG = /<svg[\s\S]*?<\/svg>/gi;
function AnswerText({ text }) {
    const value = (Array.isArray(text) ? text.join(', ') : String(text ?? '')).replace(ANSWER_SVG, '').trim();
    // MathJax rewrites what is inside, so another text needs a new span.
    return (
        <span key={value}>
            {value.split(/\*\*([\s\S]+?)\*\*/).map((part, i) => (
                i % 2 ? <mark key={i} style={{ padding: '0 2px', borderRadius: 3, background: '#ffe98a', color: 'inherit' }}>{part}</mark> : <React.Fragment key={i}>{part}</React.Fragment>
            ))}
        </span>
    );
}
function AnswerFigures({ q }) {
    const texts = [q.svg, q.question, q.options, q.answer, q.valuation_scheme].flat().map((x) => (x && typeof x === 'object' ? x.step || x.point : x));
    // As a picture, so nothing inside a figure can run. Written again by the browser, because a picture must be correct XML.
    return [...new Set(texts.flatMap((x) => String(x || '').match(ANSWER_SVG) || []))].map((svg, i) => (
        <img key={i} alt="Figure" style={{ width: '100%', maxWidth: 420, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 4 }}
            src={`data:image/svg+xml;utf8,${encodeURIComponent(new XMLSerializer().serializeToString(new DOMParser().parseFromString(svg, 'text/html').querySelector('svg')))}`} />
    ));
}

// Downloads a ZIP with the latest exam report (PDF) of every selected class
window.ReportZipButton = function ReportZipButton({ files, filesData }) {
    const { useState } = React;
    const { Button, CircularProgress } = MaterialUI;
    const [step, setStep] = useState('');
    const download = async () => {
        setStep('Reading the marks…');
        try {
            const core = window.AimsExamReport || await window.loadLazyComponent('AimsExamReport', '/static/js/components/ExamReportCore.js');
            const loaded = (file) => filesData[file] && !filesData[file].loading && !filesData[file].error;
            await core.downloadLatest(files, (file) => (loaded(file) ? filesData[file] : window.api.getCSVData(file)), setStep);
        } catch (err) {
            console.error(err);
            alert('The report ZIP was not made. ' + err.message);
        }
        setStep('');
    };
    return (
        <Button
            size="small"
            variant="outlined"
            onClick={download}
            disabled={Boolean(step) || !files.length}
            title="The latest exam report of every selected class, as PDF files in one ZIP"
            startIcon={step ? <CircularProgress size={15} color="inherit" /> : <span className="material-symbols-rounded" style={{ fontSize: 17 }}>folder_zip</span>}
            sx={{ textTransform: 'none', fontSize: 12.5, fontWeight: 700, height: 32, borderRadius: '6px', color: '#4f46e5', borderColor: '#4f46e5' }}
        >
            {step || 'Report ZIP'}
        </Button>
    );
};

// The switch for auto send, which runs on the main server. The web app has no switch, but its marks are sent too.
window.AutoSendSwitch = function AutoSendSwitch({ onSent }) {
    const { useState, useEffect } = React;
    const { Box, Button, Checkbox, FormControlLabel, Typography } = MaterialUI;
    const [state, setState] = useState(null);

    useEffect(() => {
        let ended = false;
        const load = () => window.api.getAutoSend().then(res => { if (!ended && res && res.success) setState(res); }).catch(() => {});
        const changed = (e) => { if (e.detail?.files?.includes('auto_send')) { load(); onSent(); } };
        load();
        window.addEventListener('aims:rtdb-updated', changed);
        return () => { ended = true; window.removeEventListener('aims:rtdb-updated', changed); };
    }, []);

    if (!state) return null;
    const toggle = async (on) => {
        const method = localStorage.getItem('quick_send_method') || window._aims_default_whatsapp_mode || 'desktop';
        setState({ ...state, on });
        try {
            const res = await window.api.setAutoSend(on, method);
            if (!res.success) throw new Error(res.error);
            setState(res);
        } catch (err) {
            setState(state);
            alert('Auto send was not changed: ' + err.message);
        }
    };
    const open = state.items.filter(i => i.status === 'waiting' || i.status === 'sending');
    const failed = state.items.filter(i => i.status === 'failed');
    const sent = state.items.filter(i => i.status === 'sent');
    const noNumber = state.items.filter(i => i.status === 'no_number');
    const now = open.find(i => i.status === 'sending') || open[0];
    const text = !state.on && !open.length ? '' : now
        ? `${now.status === 'sending' ? 'Sending' : now.note || 'Waiting'}: ${now.name}${open.length > 1 ? ` +${open.length - 1}` : ''}`
        : failed.length ? `Not sent: ${failed[failed.length - 1].name}` : sent.length ? `Sent: ${sent[sent.length - 1].name}` : 'Ready';
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }} title={failed.map(i => `${i.name}: ${i.note}`).join('\n') || 'Sends the scorecard when a mark is added on a phone or in the web app'}>
            <FormControlLabel
                control={<Checkbox checked={state.on} onChange={e => toggle(e.target.checked)} size="small" sx={{ p: 0.5 }} />}
                label={<Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }} title="Auto send from other devices"><span className="aims-wide">Auto send from other devices</span><span className="aims-compact material-symbols-rounded" style={{ fontSize: 18 }}>forward_to_inbox</span></Typography>}
                sx={{ ml: { xs: -0.5, lg: -1.375 }, mr: 0, userSelect: 'none' }}
            />
            {noNumber.length > 0 && (
                <Button size="small" variant="outlined" color="error" onClick={() => window.api.askNumbers(noNumber).then(onSent)} title={noNumber.map(i => i.name).join('\n')}
                    sx={{ fontSize: 12, fontWeight: 700, textTransform: 'none', py: 0.1, px: 1 }}>
                    {noNumber.length === 1 ? `Add number: ${noNumber[0].name}` : `Add ${noNumber.length} missing numbers`}
                </Button>
            )}
            {text && <Typography role="status" sx={{ fontSize: 12, fontWeight: 600, color: failed.length && !now ? '#b3261e' : 'text.secondary' }}>{text}</Typography>}
        </Box>
    );
};

window.CompactStudentCard = function CompactStudentCard({ student, isSent, isSelected, onToggleSelect, onExpand, onQuickScoreSave, inputRef, onScoreEnter, onSendTriggered, enterSends, onQuickAssignImp, onQuickEditSubjects, onToggleSent, isActivePaper, onSelectActivePaper, adaptiveMode, onActivity, gradingPanel }) {
    const { useState, useEffect } = React;
    const { Box, Typography, TextField, Chip, IconButton, Checkbox } = MaterialUI;
    const [draft, setDraft] = useState(student.latestScore || '');
    const [saving, setSaving] = useState(false);
    useEffect(() => { setDraft(student.latestScore || ''); }, [student.latestScore, student.file, student.rowIndex]);

    const parsed = student.latestHeader ? parseColHeader(student.latestHeader) : null;
    const isImp = parsed?.isImprovement;
    const studentMaxScore = (isImp && student.improvementMeta && student.improvementMeta.max_score !== undefined)
        ? student.improvementMeta.max_score
        : (parsed ? parsed.maxScore : 0);
    const studentSubjects = (isImp && student.improvementMeta && student.improvementMeta.subjects)
        ? student.improvementMeta.subjects
        : (parsed ? parsed.subjects : '');

    const maxScore = studentMaxScore;
    const scoreNum = parseScore(draft);
    const hasScore = scoreNum !== null;
    const pct = (hasScore && maxScore > 0) ? (scoreNum / maxScore) * 100 : 0;
    const tier = tierFor(pct, hasScore);

    const shouldSendAfterSaveRef = React.useRef(false);

    // Reflect this card's status from the shared serial send queue so the button
    // still shows sending / sent / failed, while the actual send is serialized
    // globally (only one scorecard goes out at a time).
    const sendKey = `${student.file}::${student.rowIndex}::${student.latestIdx}`;
    const queueState = window.useSendQueue ? window.useSendQueue() : { items: [] };
    const myItem = queueState.items.find(it => it.key === sendKey) || null;
    const sendingStatus = !myItem ? null
        : (myItem.status === 'success' ? 'success'
            : myItem.status === 'error' ? 'error'
                : (myItem.status === 'queued' || myItem.status === 'sending' || myItem.status === 'waiting_calibration') ? 'sending'
                    : null);

    const sent = Boolean(isSent || (myItem && myItem.status === 'success'));
    const isUnsentAndEntered = hasScore && !sent;

    const handleSendClickDirect = async (scoreVal) => {
        if (saving || sendingStatus === 'sending') return;
        const s = scoreVal.trim();
        const scoreNum = parseScore(s);
        if (scoreNum === null) {
            alert("No score entered to send.");
            return;
        }
        if (!parsed) {
            alert("No valid exam column detected.");
            return;
        }

        if (onSendTriggered) {
            onSendTriggered();
        }

        const savedMethod = localStorage.getItem('quick_send_method');
        const method = savedMethod || window._aims_default_whatsapp_mode || 'desktop';
        const use_adb = method === 'adb' || method === 'adb_business';
        const adb_app = method === 'adb_business' ? 'com.whatsapp.w4b' : 'com.whatsapp';

        const payload = {
            filename: student.file,
            student: student.name,
            col_index: student.latestIdx,
            date_str: parsed.date,
            subjects: studentSubjects || parsed.subjects,
            max_score: studentMaxScore || parsed.maxScore,
            resume_index: student.rowIndex + 1,
            limit_rows: 1,
            use_adb: use_adb,
            adb_app: adb_app,
            whatsapp_mode: use_adb ? 'adb' : 'desktop',
            use_sms: false,
            resend_mode: 'all',
        };

        window.sendQueue.enqueue({
            key: sendKey,
            label: student.name,
            subLabel: `${parsed.date} ${studentSubjects || parsed.subjects}`,
            payload,
        });
    };

    const handleSendClick = (e) => {
        e.stopPropagation();
        handleSendClickDirect(draft);
    };

    const [copyingStatus, setCopyingStatus] = useState(null); // 'copying' | 'copied' | 'error' | null

    const handleCopyScorecard = async (e) => {
        e.stopPropagation();
        if (copyingStatus === 'copying') return;
        const s = draft.trim();
        const scoreNum = parseScore(s);
        if (scoreNum === null) {
            alert("No score entered to copy.");
            return;
        }
        if (!parsed) {
            alert("No valid exam column detected.");
            return;
        }

        setCopyingStatus('copying');
        try {
            const payload = {
                filename: student.file,
                student: student.name,
                col_index: student.latestIdx,
                row_index: student.rowIndex,
                max_score: studentMaxScore || parsed.maxScore,
                subjects: studentSubjects || parsed.subjects,
            };
            const res = await window.api.copyScorecard(payload);
            if (res && res.success) {
                setCopyingStatus('copied');
                setTimeout(() => setCopyingStatus(null), 2000);
            } else {
                throw new Error(res?.error || "Failed to copy scorecard");
            }
        } catch (err) {
            console.error("Copy scorecard error:", err);
            setCopyingStatus('error');
            setTimeout(() => setCopyingStatus(null), 2500);
        }
    };

    const commit = async () => {
        const v = draft.trim();
        if (v === (student.latestScore || '').trim()) {
            if (shouldSendAfterSaveRef.current) {
                shouldSendAfterSaveRef.current = false;
                handleSendClickDirect(v);
            }
            return;
        }
        const scoreNum = parseScore(v);
        if (scoreNum !== null && maxScore > 0 && scoreNum > maxScore) {
            alert(`Error: Score (${scoreNum}) cannot be greater than max score (${maxScore}) for ${student.name}`);
            setDraft(student.latestScore || '');
            shouldSendAfterSaveRef.current = false;
            return;
        }
        setSaving(true);
        try { 
            await onQuickScoreSave(v); 
            if (shouldSendAfterSaveRef.current) {
                shouldSendAfterSaveRef.current = false;
                handleSendClickDirect(v);
            }
        } catch (err) {
            shouldSendAfterSaveRef.current = false;
            alert("Failed to save score: " + err.message);
        } finally { 
            setSaving(false); 
        }
    };

    const dateLabel = parsed ? parsed.date : (student.latestHeader || '—');
    const subjects = studentSubjects || (parsed ? parsed.subjects : '');

    const hasNoPhone = !student.phone || !String(student.phone).trim() || String(student.phone).trim() === '0';
    const isMissingAttendance = student.inAttendance === false;

    return (
        <Box
            id={`student-card-${student.file.replace(/[^a-zA-Z0-9_-]/g, '_')}-${student.rowIndex}`}
            onClick={(e) => {
                if (adaptiveMode && onSelectActivePaper) {
                    onSelectActivePaper();
                } else {
                    onExpand();
                }
            }}
            sx={{
                bgcolor: isActivePaper ? 'rgba(56, 189, 248, 0.05)' : (isSelected ? '#f0f7ff' : 'background.paper'), borderRadius: '10px',
                border: isActivePaper
                    ? '2.5px solid #38bdf8'
                    : (isSelected 
                        ? '2px solid #2563c4'
                        : (isMissingAttendance 
                            ? '2px solid #ef4444' 
                            : (isUnsentAndEntered ? '2px solid #eab308' : '1px solid rgba(0,0,0,0.08)'))),
                borderLeft: isActivePaper
                    ? '5px solid #38bdf8'
                    : (isSelected
                        ? '4.5px solid #2563c4'
                        : (isMissingAttendance 
                            ? '4px solid #dc2626' 
                            : (isUnsentAndEntered ? '4.5px solid #f59e0b' : `3px solid ${tier.color}`))),
                p: { xs: 1.25, sm: 1.5 }, cursor: 'pointer',
                minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', overflow: 'hidden',
                display: 'flex', flexDirection: 'column', gap: 1,
                boxShadow: isActivePaper
                    ? '0 0 0 2px rgba(56, 189, 248, 0.4), 0 6px 18px rgba(56, 189, 248, 0.2)'
                    : (isSelected
                        ? '0 0 0 1px #2563c4, 0 3px 10px rgba(37, 99, 196, 0.16)'
                        : (isMissingAttendance 
                            ? '0 0 0 1px rgba(239, 68, 68, 0.25)' 
                            : (isUnsentAndEntered ? '0 0 0 1px rgba(234, 179, 8, 0.4), 0 2px 8px rgba(234, 179, 8, 0.12)' : undefined))),
                transition: 'all 0.12s ease',
                '&:hover': {
                    boxShadow: isActivePaper
                        ? '0 0 0 3px #38bdf8, 0 8px 24px rgba(56, 189, 248, 0.3)'
                        : (isSelected
                            ? '0 0 0 1px #2563c4, 0 4px 14px rgba(37, 99, 196, 0.24)'
                            : (isMissingAttendance 
                                ? '0 4px 14px rgba(239, 68, 68, 0.3)' 
                                : (isUnsentAndEntered ? '0 4px 14px rgba(234, 179, 8, 0.3)' : '0 4px 14px rgba(0,0,0,0.08)'))),
                    borderColor: isActivePaper ? '#0284c7' : (isSelected ? '#1d4ed8' : (isMissingAttendance ? '#dc2626' : (isUnsentAndEntered ? '#d97706' : 'rgba(0,0,0,0.18)')))
                },
            }}
        >
            <Typography
                title={hasNoPhone ? "No phone number provided" : undefined}
                sx={{
                    alignSelf: 'flex-start',
                    maxWidth: '100%',
                    boxSizing: 'border-box',
                    fontWeight: 700,
                    fontSize: student.name.length > 30 ? 12 : 14,
                    lineHeight: 1.2,
                    overflowWrap: 'anywhere',
                    ...(hasNoPhone ? {
                        border: '1.5px solid #dc2626',
                        borderRadius: '4px',
                        px: 0.75,
                        py: 0.2,
                        bgcolor: 'rgba(220, 38, 38, 0.05)',
                        color: '#b91c1c'
                    } : {})
                }}
            >
                {student.name}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ minWidth: 0, flex: 1, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Checkbox
                        size="small"
                        checked={Boolean(isSelected)}
                        onClick={e => e.stopPropagation()}
                        onChange={e => {
                            e.stopPropagation();
                            if (onToggleSelect) onToggleSelect();
                        }}
                        sx={{
                            p: 0.25,
                            color: 'rgba(0,0,0,0.22)',
                            '&.Mui-checked': { color: '#2563c4' }
                        }}
                    />
                    <Box sx={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                    <Typography component="div" sx={{ fontSize: 10.5, color: 'text.secondary', fontFamily: 'monospace', letterSpacing: '0.04em', mt: 0.25, alignSelf: 'stretch', display: 'flex', alignItems: 'center', flexWrap: 'wrap', overflowWrap: 'anywhere', gap: 0.5 }}>
                        {isMissingAttendance && (
                            <Chip
                                size="small"
                                label="Not in Attendance"
                                title="Student is not enrolled in the biometric attendance system (excluded from reports)"
                                sx={{ height: 16, fontSize: 8.5, fontWeight: 800, bgcolor: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', border: '1px solid rgba(239, 68, 68, 0.35)', px: 0.2 }}
                            />
                        )}
                        {(hasScore || sent) && (
                            sent ? (
                                <Chip
                                    size="small"
                                    label={
                                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                                            <span>SENT</span>
                                            <span className="material-symbols-rounded" style={{ fontSize: 11 }}>check</span>
                                        </Box>
                                    }
                                    onClick={e => {
                                        e.stopPropagation();
                                        if (onToggleSent) onToggleSent(student);
                                    }}
                                    title="Marked as Sent. Click to toggle to UNSENT (if failed or needs resend)"
                                    sx={{
                                        height: 18,
                                        fontSize: 9,
                                        fontWeight: 800,
                                        bgcolor: 'rgba(16, 185, 129, 0.12)',
                                        color: '#047857',
                                        border: '1px solid rgba(16, 185, 129, 0.35)',
                                        px: 0.3,
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease',
                                        '&:hover': {
                                            bgcolor: 'rgba(239, 68, 68, 0.15)',
                                            color: '#dc2626',
                                            borderColor: 'rgba(239, 68, 68, 0.45)',
                                        }
                                    }}
                                />
                            ) : (
                                <Chip
                                    size="small"
                                    label={
                                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                                            <span>UNSENT</span>
                                            <span className="material-symbols-rounded" style={{ fontSize: 11 }}>close</span>
                                        </Box>
                                    }
                                    onClick={e => {
                                        e.stopPropagation();
                                        if (onToggleSent) onToggleSent(student);
                                    }}
                                    title="Scorecard Unsent. Click to toggle to SENT (if sent manually)"
                                    sx={{
                                        height: 18,
                                        fontSize: 9,
                                        fontWeight: 800,
                                        bgcolor: 'rgba(234, 179, 8, 0.18)',
                                        color: '#b45309',
                                        border: '1px solid rgba(234, 179, 8, 0.5)',
                                        px: 0.3,
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease',
                                        '&:hover': {
                                            bgcolor: 'rgba(16, 185, 129, 0.22)',
                                            color: '#047857',
                                            borderColor: 'rgba(16, 185, 129, 0.5)',
                                        }
                                    }}
                                />
                            )
                        )}
                        {isImp && (
                            <Chip size="small" label="IMP" sx={{ height: 16, fontSize: 9, fontWeight: 800, bgcolor: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', border: '1px solid rgba(99, 102, 241, 0.25)', px: 0 }} />
                        )}
                        <span>
                            {student.file.replace(/\.csv$/i, '')}
                            {!isImp && subjects && ` · ${dateLabel} ${subjects}`}
                            {student.attendanceMatch?.enroll_number && <> · <span className="aims-wide">Ad No. </span>{student.attendanceMatch.enroll_number}</>}
                        </span>
                        {isImp && (
                            (student.improvementMeta && student.improvementMeta.is_registered && maxScore > 0) ? (
                                <Chip
                                    size="small"
                                    label={`${studentSubjects || 'Registered'} (Max: ${maxScore})`}
                                    onClick={e => {
                                        e.stopPropagation();
                                        if (onQuickEditSubjects) onQuickEditSubjects(student, e.currentTarget);
                                    }}
                                    title="Click to quickly edit improvement subjects"
                                    sx={{
                                        height: 18,
                                        fontSize: 9.5,
                                        fontWeight: 700,
                                        bgcolor: 'rgba(99, 102, 241, 0.1)',
                                        color: '#4338ca',
                                        border: '1px solid rgba(99, 102, 241, 0.3)',
                                        cursor: 'pointer',
                                        '&:hover': { bgcolor: 'rgba(99, 102, 241, 0.2)', borderColor: '#4f46e5' }
                                    }}
                                />
                            ) : (
                                <Chip
                                    size="small"
                                    label="+ Assign Subjects"
                                    onClick={e => {
                                        e.stopPropagation();
                                        if (onQuickEditSubjects) onQuickEditSubjects(student, e.currentTarget);
                                        else if (onQuickAssignImp) onQuickAssignImp(student);
                                    }}
                                    title="Click to quickly assign improvement subjects"
                                    sx={{
                                        height: 18,
                                        fontSize: 9.5,
                                        fontWeight: 800,
                                        bgcolor: '#fef2f2',
                                        color: '#dc2626',
                                        border: '1px solid rgba(220, 38, 38, 0.3)',
                                        cursor: 'pointer',
                                        '&:hover': { bgcolor: '#fee2e2', borderColor: '#dc2626' }
                                    }}
                                />
                            )
                        )}
                        {!isImp && student.allImprovementMeta && Object.keys(student.allImprovementMeta).length > 0 && (() => {
                            const anyMeta = Object.values(student.allImprovementMeta)[0];
                            const regSubjs = anyMeta?.subjects_list || [];
                            if (regSubjs.length > 0) {
                                return (
                                    <Chip
                                        size="small"
                                        label={`IMP: ${regSubjs.join(', ')}`}
                                        onClick={e => {
                                            e.stopPropagation();
                                            if (onQuickEditSubjects) onQuickEditSubjects(student, e.currentTarget);
                                        }}
                                        title="Click to quickly edit improvement subjects for this student"
                                        sx={{
                                            height: 17,
                                            fontSize: 9,
                                            fontWeight: 700,
                                            bgcolor: 'rgba(99, 102, 241, 0.08)',
                                            color: '#6366f1',
                                            border: '1px solid rgba(99, 102, 241, 0.25)',
                                            cursor: 'pointer',
                                            '&:hover': { bgcolor: 'rgba(99, 102, 241, 0.18)', borderColor: '#4f46e5' }
                                        }}
                                    />
                                );
                            }
                            return null;
                        })()}
                    </Typography>
                </Box>
            </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0, gap: 0.75 }}>
                    {isActivePaper && (
                        <Chip
                            size="small"
                            icon={<span className="material-symbols-rounded" style={{ fontSize: 13, color: '#0f172a', marginLeft: '4px' }}>bolt</span>}
                            label="GRADING"
                            sx={{
                                height: 22,
                                fontSize: 9.5,
                                fontWeight: 800,
                                bgcolor: '#38bdf8',
                                color: '#0f172a',
                                border: '1px solid #0284c7'
                            }}
                        />
                    )}
                    <Chip
                        size="small"
                        label={hasScore ? `${Math.round(pct)}%` : '—'}
                        sx={{
                            height: 22, fontSize: 11, fontWeight: 700,
                            bgcolor: hasScore ? `${tier.color}1a` : 'rgba(0,0,0,0.04)',
                            color: hasScore ? tier.color : 'text.secondary',
                            border: `1px solid ${tier.color}33`,
                            '& .MuiChip-label': { px: 1 },
                        }}
                    />
                </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} onClick={e => e.stopPropagation()}>
                <TextField
                    size="small"
                    value={draft}
                    inputRef={inputRef}
                    onChange={e => {
                        setDraft(e.target.value);
                        if (onActivity) onActivity();
                    }}
                    onBlur={commit}
                    onKeyDown={e => {
                        if (onActivity) onActivity();
                        if (e.key === 'Enter') {
                            const val = draft.trim();
                            const scoreNum = parseScore(val);
                            if (scoreNum !== null && maxScore > 0 && scoreNum > maxScore) {
                                alert(`Error: Score (${scoreNum}) cannot be greater than max score (${maxScore})`);
                                setDraft(student.latestScore || '');
                                e.preventDefault();
                                return;
                            }
                            if (enterSends) {
                                shouldSendAfterSaveRef.current = true;
                                e.preventDefault();
                                e.target.blur();
                            } else {
                                e.preventDefault();
                                e.target.blur();
                                if (onScoreEnter) {
                                    onScoreEnter();
                                }
                            }
                        }
                    }}
                    placeholder={maxScore ? `/ ${maxScore}` : 'score'}
                    inputProps={{ inputMode: 'decimal', style: { fontSize: 13, padding: '4px 8px', textAlign: 'center', fontWeight: 600 } }}
                    sx={{ width: 70, '& .MuiOutlinedInput-root': { height: 28, bgcolor: 'rgba(0,0,0,0.02)' } }}
                />
                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                    {maxScore ? `/ ${maxScore}` : ''}
                </Typography>
                
                {hasScore && !saving && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, ml: 1 }}>
                        <IconButton
                            size="small"
                            onClick={handleCopyScorecard}
                            disabled={copyingStatus === 'copying'}
                            sx={{
                                p: 0.5,
                                color: copyingStatus === 'copied' ? '#1d8f6e' : copyingStatus === 'error' ? '#c62828' : '#475569',
                                bgcolor: copyingStatus === 'copied' ? 'rgba(29,143,110,0.1)' : copyingStatus === 'error' ? 'rgba(198,40,40,0.1)' : 'rgba(0,0,0,0.04)',
                                '&:hover': {
                                    bgcolor: copyingStatus === 'copied' ? 'rgba(29,143,110,0.18)' : copyingStatus === 'error' ? 'rgba(198,40,40,0.18)' : 'rgba(0,0,0,0.08)',
                                }
                            }}
                            title={copyingStatus === 'copied' ? 'Scorecard copied to clipboard!' : 'Copy latest scorecard to clipboard'}
                        >
                            {copyingStatus === 'copying' ? (
                                <Box sx={{ width: 14, height: 14, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', '@keyframes spin': { '100%': { transform: 'rotate(360deg)' } } }} />
                            ) : copyingStatus === 'copied' ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            ) : copyingStatus === 'error' ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                                </svg>
                            )}
                        </IconButton>
                        <IconButton
                            size="small"
                            onClick={handleSendClick}
                            disabled={sendingStatus === 'sending'}
                            sx={{
                                p: 0.5,
                                color: (sent || sendingStatus === 'success') ? '#1d8f6e' : sendingStatus === 'error' ? '#c62828' : '#2563c4',
                                bgcolor: (sent || sendingStatus === 'success') ? 'rgba(29,143,110,0.1)' : sendingStatus === 'error' ? 'rgba(198,40,40,0.1)' : 'rgba(37,99,196,0.06)',
                                '&:hover': {
                                    bgcolor: (sent || sendingStatus === 'success') ? 'rgba(29,143,110,0.18)' : sendingStatus === 'error' ? 'rgba(198,40,40,0.18)' : 'rgba(37,99,196,0.14)',
                                }
                            }}
                            title={sent ? "Scorecard sent (click to send again)" : "Send scorecard now"}
                        >
                            {sendingStatus === 'sending' ? (
                                <Box sx={{ width: 14, height: 14, border: '2px solid currentColor', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', '@keyframes spin': { '100%': { transform: 'rotate(360deg)' } } }} />
                            ) : (sent || sendingStatus === 'success') ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            ) : sendingStatus === 'error' ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
                            )}
                        </IconButton>
                    </Box>
                )}

                <Box sx={{ flex: 1 }} />
                {saving && <Typography sx={{ fontSize: 10, color: 'text.secondary', fontStyle: 'italic' }}>saving…</Typography>}
                {!saving && sendingStatus === 'sending' && <Typography sx={{ fontSize: 10, color: '#2563c4', fontStyle: 'italic', fontWeight: 600 }}>sending…</Typography>}
                {!saving && sendingStatus !== 'sending' && tier.label && <Typography sx={{ fontSize: 10, fontWeight: 700, color: tier.color, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{tier.label}</Typography>}
            </Box>
            {isActivePaper && gradingPanel && (
                <Box onClick={e => e.stopPropagation()} sx={{ cursor: 'default' }}>
                    {gradingPanel}
                </Box>
            )}
        </Box>
    );
};

function findLatestExamIdx(headers) {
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
}

function buildRetestPrintHTML(retests) {
    const today = new Date().toLocaleDateString('en-GB');
    const rowsHtml = retests.map((r, i) => `
        <tr>
            <td>${i + 1}</td>
            <td>${r.classLabel}</td>
            <td>${r.name}</td>
            <td>${r.phone || ''}</td>
            <td>${r.dateLabel}</td>
            <td style="text-align:right;">${r.scoreText}</td>
            <td style="text-align:right;">${r.maxScore}</td>
            <td style="text-align:right;font-weight:700;color:#DC2626;">${Math.round(r.pct)}%</td>
        </tr>
    `).join('');
    return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Retest List</title>
<style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Outfit', -apple-system, Segoe UI, Roboto, Arial, sans-serif; color: #111; margin: 0; padding: 0; }
    .hd { display: flex; align-items: baseline; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 10px; }
    .hd h1 { font-size: 20px; margin: 0; letter-spacing: -0.01em; }
    .hd .meta { font-size: 11px; color: #555; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { padding: 5px 7px; border-bottom: 1px solid #ddd; text-align: left; }
    th { background: #f4f4f4; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #444; border-bottom: 2px solid #aaa; }
    tr:nth-child(even) td { background: #fafafa; }
    .footer { margin-top: 10px; font-size: 10px; color: #666; font-family: monospace; text-align: right; }
    @media print { .noprint { display: none; } }
    .noprint { padding: 8px 12px; text-align: right; background: #f9f9f9; border-bottom: 1px solid #ddd; }
    .noprint button { padding: 5px 14px; font-size: 13px; cursor: pointer; }
</style>
</head><body>
<div class="noprint"><button onclick="window.print()">Print</button></div>
<div class="hd">
    <h1>Retest List · ${retests.length} student${retests.length === 1 ? '' : 's'}</h1>
    <div class="meta">Printed ${today}</div>
</div>
<table>
    <thead><tr>
        <th>#</th><th>Class</th><th>Name</th><th>Phone</th><th>Exam</th>
        <th style="text-align:right;">Score</th><th style="text-align:right;">Max</th><th style="text-align:right;">%</th>
    </tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="8" style="text-align:center;padding:20px;color:#888;">No retests found.</td></tr>'}</tbody>
</table>
<div class="footer">AIMS PLUS · Retest Roster</div>
</body></html>`;
}

// Miniature floating speed widget — docked bottom-right, stacked above the Send Queue panel.
// SendQueue publishes its height in the CSS var --aims-sendqueue-h so the two never overlap.
window.MiniSpeedDock = function MiniSpeedDock({
    dockRef, realtimePph, epm, avgEntries = 4.0, timerDisplay, timerStatus,
    sessionCompletedPapers, totalStudents, paceHistory = [], peakPph, sessionPph,
    sessionHistory = [], handleResetSpeed, handleExportSessionCSV, setSessionHistory
}) {
    const { useState } = React;
    const { Box, Typography, Button, IconButton } = MaterialUI;
    const [expanded, setExpanded] = useState(() => localStorage.getItem('aims_speed_dock_expanded') === 'true');
    const [showHist, setShowHist] = useState(false);
    const toggle = () => setExpanded(v => {
        const next = !v;
        try { localStorage.setItem('aims_speed_dock_expanded', next ? 'true' : 'false'); } catch (_) {}
        return next;
    });
    const grading = timerStatus === 'Grading...';

    // Tiny sparkline
    const W = 200, H = 28;
    const hist = paceHistory.length > 0 ? paceHistory : [0];
    const maxScale = Math.max(40, Math.max(0, ...hist) * 1.25);
    const pts = hist.map((v, i) => `${hist.length > 1 ? (i / (hist.length - 1)) * W : W},${(H - 2 - (Math.min(v, maxScale) / maxScale) * (H - 4)).toFixed(1)}`);

    const stat = (value, label, color) => (
        <Box sx={{ textAlign: 'center', minWidth: 0 }}>
            <Typography sx={{ fontSize: 13, fontWeight: 800, color, fontFamily: 'monospace', lineHeight: 1.1 }}>{value}</Typography>
            <Typography sx={{ fontSize: 8.5, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</Typography>
        </Box>
    );
    const smallBtn = { fontSize: 10, fontWeight: 700, textTransform: 'none', minWidth: 0, px: 0.75, py: 0.1, borderRadius: '5px' };

    return (
        <Box
            ref={dockRef}
            tabIndex={-1}
            sx={{
                position: 'fixed', right: 20, zIndex: 1390,
                bottom: 'calc(20px + var(--aims-sendqueue-h, 0px))',
                width: expanded ? 240 : 'auto', maxWidth: 'calc(100vw - 40px)',
                bgcolor: '#ffffff', border: '1px solid rgba(0,0,0,0.1)', borderRadius: '12px',
                boxShadow: '0 8px 28px rgba(0,0,0,0.16)', overflow: 'hidden', outline: 'none',
                transition: 'bottom 0.15s ease',
            }}
        >
            {/* Header pill — always visible */}
            <Box onClick={toggle} title={expanded ? 'Collapse speed widget' : 'Expand speed widget'}
                sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.25, py: 0.6, cursor: 'pointer', bgcolor: '#f8fafc', userSelect: 'none' }}>
                <Box sx={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, bgcolor: grading ? '#16a34a' : '#f59e0b', boxShadow: grading ? '0 0 0 3px rgba(22,163,74,0.2)' : 'none' }} />
                <Typography sx={{ fontSize: 12, fontWeight: 800, color: '#0284c7', fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{realtimePph} p/h</Typography>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#2563c4', whiteSpace: 'nowrap' }}>{sessionCompletedPapers}/{totalStudents}</Typography>
                <Typography sx={{ fontSize: 11, color: '#475569', fontFamily: 'monospace', whiteSpace: 'nowrap', flex: 1 }}>{timerDisplay}</Typography>
                <span className="material-symbols-rounded" style={{ fontSize: 16, color: '#64748b', transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>expand_less</span>
            </Box>

            {expanded && (
                <Box sx={{ px: 1.25, pb: 1, pt: 0.75, borderTop: '1px solid #e2e8f0' }}>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.5, mb: 0.5 }}>
                        {stat(epm, 'ent/min', '#d97706')}
                        {stat(peakPph, 'peak', '#0f172a')}
                        {stat(sessionPph, 'avg p/h', '#2563c4')}
                        {stat(avgEntries.toFixed(1), 'mk/ppr', '#059669')}
                    </Box>
                    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height: H, display: 'block' }}>
                        <polyline points={pts.join(' ')} fill="none" stroke="#0284c7" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
                    </svg>
                    <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, alignItems: 'center' }}>
                        <Typography sx={{ fontSize: 9.5, fontWeight: 700, flex: 1, color: grading ? '#16a34a' : (timerStatus && timerStatus.includes('Paused') ? '#d97706' : '#94a3b8') }}>{timerStatus}</Typography>
                        <Button size="small" onClick={() => setShowHist(v => !v)} sx={{ ...smallBtn, color: showHist ? '#0284c7' : '#64748b', bgcolor: showHist ? '#e0f2fe' : '#f1f5f9' }}>History ({sessionHistory.length})</Button>
                        <Button size="small" onClick={handleResetSpeed} sx={{ ...smallBtn, color: '#64748b', bgcolor: '#f1f5f9', '&:hover': { bgcolor: '#fee2e2', color: '#dc2626' } }}>Reset</Button>
                    </Box>
                    {showHist && (
                        <Box sx={{ mt: 0.75 }}>
                            <Box sx={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                                {sessionHistory.length === 0 ? (
                                    <Typography sx={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>No papers yet</Typography>
                                ) : sessionHistory.map((item, idx) => (
                                    <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', gap: 0.5, fontSize: 10.5, px: 0.5, py: 0.25, border: '1px solid #f1f5f9', borderRadius: '5px' }}>
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#0f172a' }} title={`[${(item.scores || []).join(', ')}] ${item.timestamp || ''}`}>{item.studentName}</span>
                                        <strong style={{ color: item.total === 'A' ? '#dc2626' : '#16a34a' }}>{item.total}</strong>
                                    </Box>
                                ))}
                            </Box>
                            {sessionHistory.length > 0 && (
                                <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, justifyContent: 'flex-end' }}>
                                    <Button size="small" onClick={handleExportSessionCSV} sx={{ ...smallBtn, color: '#0284c7', bgcolor: '#e0f2fe' }}>Export CSV</Button>
                                    <Button size="small" onClick={() => setSessionHistory([])} sx={{ ...smallBtn, color: '#dc2626', bgcolor: '#fee2e2' }}>Clear</Button>
                                </Box>
                            )}
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
};

window.SpeedometerHeader = function SpeedometerHeader({
    isCompact = false,
    realtimePph,
    avgEntries = 4.0,
    epm,
    timerDisplay,
    timerStatus,
    sessionCompletedPapers,
    totalStudents,
    handleResetSpeed,
    showSessionHistory,
    setShowSessionHistory,
    sessionHistory = [],
    handleExportSessionCSV,
    setSessionHistory,
    paceHistory = [],
    peakPph,
    sessionPph,
    showHistoryInline = false
}) {
    const { Box, Typography, Button } = MaterialUI;
    const gradId = isCompact ? "livePphGradCompact" : "livePphGrad";

    return (
        <React.Fragment>
            {/* Live Speed Indicator Header */}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: isCompact ? 'repeat(2, 1fr)' : '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                    gap: isCompact ? 1 : 1.5,
                    mb: isCompact ? 1.5 : 2.5
                }}
            >
                {/* 1. Papers / Hour */}
                <Box sx={{
                    bgcolor: '#f8fafc',
                    border: '1.5px solid #bae6fd',
                    borderRadius: isCompact ? '10px' : '14px',
                    p: isCompact ? 1 : 1.5,
                    py: isCompact ? 0.75 : 1.5,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(2, 132, 199, 0.08)'
                }}>
                    <Typography sx={{ fontSize: isCompact ? '1.35rem' : '1.85rem', fontWeight: 800, color: '#0284c7', lineHeight: 1.1, fontFamily: 'monospace' }}>
                        {realtimePph}
                    </Typography>
                    <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#0369a1', mt: isCompact ? 0.2 : 0.4 }}>
                        Papers / Hour
                    </Typography>
                    <Typography sx={{ fontSize: isCompact ? '0.60rem' : '0.65rem', color: '#64748b', mt: 0.1 }}>
                        realtime (~{avgEntries.toFixed(1)} marks/p)
                    </Typography>
                </Box>

                {/* 2. Entries / Min */}
                <Box sx={{
                    bgcolor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: isCompact ? '10px' : '14px',
                    p: isCompact ? 1 : 1.5,
                    py: isCompact ? 0.75 : 1.5,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                }}>
                    <Typography sx={{ fontSize: isCompact ? '1.35rem' : '1.85rem', fontWeight: 800, color: '#d97706', lineHeight: 1.1, fontFamily: 'monospace' }}>
                        {epm}
                    </Typography>
                    <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569', mt: isCompact ? 0.2 : 0.4 }}>
                        Entries / Min
                    </Typography>
                    <Typography sx={{ fontSize: isCompact ? '0.60rem' : '0.65rem', color: '#94a3b8', mt: 0.1 }}>
                        rolling (60s)
                    </Typography>
                </Box>

                {/* 3. Active Time */}
                <Box sx={{
                    bgcolor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: isCompact ? '10px' : '14px',
                    p: isCompact ? 1 : 1.5,
                    py: isCompact ? 0.75 : 1.5,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                }}>
                    <Typography sx={{ fontSize: isCompact ? '1.35rem' : '1.85rem', fontWeight: 800, color: '#1e293b', lineHeight: 1.1, fontFamily: 'monospace' }}>
                        {timerDisplay}
                    </Typography>
                    <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569', mt: isCompact ? 0.2 : 0.4 }}>
                        Active Time
                    </Typography>
                    <Typography sx={{
                        fontSize: isCompact ? '0.60rem' : '0.65rem',
                        fontWeight: 700,
                        color: timerStatus === 'Grading...' ? '#16a34a' : (timerStatus && timerStatus.includes('Paused') ? '#d97706' : '#94a3b8'),
                        mt: 0.1
                    }}>
                        {timerStatus}
                    </Typography>
                </Box>

                {/* 4. Graded in Session */}
                <Box sx={{
                    bgcolor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: isCompact ? '10px' : '14px',
                    p: isCompact ? 1 : 1.5,
                    py: isCompact ? 0.75 : 1.5,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: isCompact ? 0.3 : 0.75,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                }}>
                    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.5 }}>
                        <Typography sx={{ fontSize: isCompact ? '1.35rem' : '1.85rem', fontWeight: 800, color: '#2563c4', lineHeight: 1.1, fontFamily: 'monospace' }}>
                            {sessionCompletedPapers}
                        </Typography>
                        <Typography sx={{ fontSize: isCompact ? '0.75rem' : '0.85rem', color: '#94a3b8', fontWeight: 600 }}>
                            / {totalStudents}
                        </Typography>
                    </Box>
                    <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569' }}>
                        Graded in Session
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.6, mt: isCompact ? 0.1 : 0.25 }}>
                        <Button
                            size="small"
                            onClick={handleResetSpeed}
                            sx={{
                                fontSize: isCompact ? 9 : 10,
                                fontWeight: 700,
                                color: '#64748b',
                                bgcolor: '#f1f5f9',
                                py: isCompact ? 0.1 : 0.2,
                                px: isCompact ? 0.6 : 0.8,
                                minWidth: 0,
                                textTransform: 'none',
                                borderRadius: '5px',
                                '&:hover': { bgcolor: '#fee2e2', color: '#dc2626' }
                            }}
                        >
                            Reset Speed
                        </Button>
                        <Button
                            size="small"
                            onClick={() => setShowSessionHistory(prev => !prev)}
                            sx={{
                                fontSize: isCompact ? 9 : 10,
                                fontWeight: 700,
                                color: showSessionHistory ? '#0284c7' : '#64748b',
                                bgcolor: showSessionHistory ? '#e0f2fe' : '#f1f5f9',
                                py: isCompact ? 0.1 : 0.2,
                                px: isCompact ? 0.6 : 0.8,
                                minWidth: 0,
                                textTransform: 'none',
                                borderRadius: '5px',
                                '&:hover': { bgcolor: '#e0f2fe', color: '#0284c7' }
                            }}
                        >
                            History ({sessionHistory.length})
                        </Button>
                    </Box>
                </Box>
            </Box>

            {/* Realtime Valuation Velocity Graph */}
            <Box
                sx={{
                    bgcolor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: isCompact ? '10px' : '14px',
                    p: isCompact ? { xs: 1, sm: 1.25 } : { xs: 1.5, sm: 2 },
                    mb: isCompact ? (showHistoryInline && showSessionHistory && sessionHistory.length > 0 ? 1.5 : 0) : 2.5,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: isCompact ? 0.6 : 1, flexWrap: 'wrap', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                        <Box sx={{
                            width: isCompact ? 7 : 8, height: isCompact ? 7 : 8, borderRadius: '50%',
                            bgcolor: timerStatus === 'Grading...' ? '#16a34a' : '#f59e0b',
                            boxShadow: timerStatus === 'Grading...' ? '0 0 0 3px rgba(22, 163, 74, 0.2)' : 'none'
                        }} />
                        <Typography sx={{ fontSize: isCompact ? '0.70rem' : '0.78rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#1e293b' }}>
                            Realtime Valuation Velocity
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: isCompact ? 1 : 1.5, flexWrap: 'wrap' }}>
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: isCompact ? 0.8 : 1, py: isCompact ? 0.1 : 0.2, bgcolor: '#e0f2fe', borderRadius: '6px' }}>
                            <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 700, color: '#0369a1' }}>
                                Live: <strong>{realtimePph}</strong> p/h
                            </Typography>
                        </Box>
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: isCompact ? 0.8 : 1, py: isCompact ? 0.1 : 0.2, bgcolor: '#f1f5f9', borderRadius: '6px' }}>
                            <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 600, color: '#475569' }}>
                                Peak: <strong style={{ color: '#0f172a' }}>{peakPph}</strong> p/h
                            </Typography>
                        </Box>
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: isCompact ? 0.8 : 1, py: isCompact ? 0.1 : 0.2, bgcolor: '#f1f5f9', borderRadius: '6px' }}>
                            <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 600, color: '#475569' }}>
                                Avg: <strong style={{ color: '#059669' }}>{avgEntries.toFixed(1)}</strong> marks/paper
                            </Typography>
                        </Box>
                        {sessionCompletedPapers > 0 && (
                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: isCompact ? 0.8 : 1, py: isCompact ? 0.1 : 0.2, bgcolor: '#f1f5f9', borderRadius: '6px' }}>
                                <Typography sx={{ fontSize: isCompact ? '0.66rem' : '0.72rem', fontWeight: 600, color: '#475569' }}>
                                    Session Avg: <strong style={{ color: '#2563c4' }}>{sessionPph}</strong> p/h
                                </Typography>
                            </Box>
                        )}
                    </Box>
                </Box>

                {/* Responsive SVG Chart */}
                {(() => {
                    const W = 500;
                    const H = isCompact ? 44 : 76;
                    const padBottom = isCompact ? 6 : 10;
                    const padTop = isCompact ? 6 : 8;
                    const usableH = H - padBottom - padTop;
                    const hist = paceHistory.length > 0 ? paceHistory : [0];
                    const peak = Math.max(0, ...hist);
                    const maxScale = Math.max(40, Math.ceil(peak * 1.25 / 20) * 20);
                    const n = hist.length;

                    const pts = hist.map((val, i) => {
                        const x = n > 1 ? (i / (n - 1)) * W : W;
                        const y = (H - padBottom) - (Math.min(val, maxScale) / maxScale) * usableH;
                        return { x, y, val };
                    });

                    const pathD = pts.reduce((acc, pt, i) => {
                        if (i === 0) return `M ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                        const prev = pts[i - 1];
                        const cx = (prev.x + pt.x) / 2;
                        return `${acc} C ${cx.toFixed(1)},${prev.y.toFixed(1)} ${cx.toFixed(1)},${pt.y.toFixed(1)} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                    }, '');

                    const areaD = `${pathD} L ${W},${H - padBottom} L 0,${H - padBottom} Z`;
                    const lastPt = pts[pts.length - 1] || { x: W, y: H - padBottom, val: 0 };
                    const midVal = Math.round(maxScale / 2);
                    const yMid = (H - padBottom) - 0.5 * usableH;

                    return (
                        <Box sx={{ width: '100%', height: H, position: 'relative' }}>
                            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: '100%', overflow: 'visible' }}>
                                <defs>
                                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#0284c7" stopOpacity="0.25" />
                                        <stop offset="100%" stopColor="#0284c7" stopOpacity="0.01" />
                                    </linearGradient>
                                </defs>
                                {/* Reference Grid lines */}
                                <line x1="0" y1={padTop} x2={W} y2={padTop} stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
                                <text x={W - 4} y={padTop + (isCompact ? 6 : 8)} fill="#94a3b8" fontSize={isCompact ? "7.5" : "8.5"} fontFamily="monospace" textAnchor="end">{maxScale}</text>

                                <line x1="0" y1={yMid} x2={W} y2={yMid} stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
                                <text x={W - 4} y={yMid - (isCompact ? 2 : 3)} fill="#94a3b8" fontSize={isCompact ? "7.5" : "8.5"} fontFamily="monospace" textAnchor="end">{midVal}</text>

                                <line x1="0" y1={H - padBottom} x2={W} y2={H - padBottom} stroke="#e2e8f0" strokeWidth="1" />

                                {/* Filled Area */}
                                <path d={areaD} fill={`url(#${gradId})`} />

                                {/* Main Curve */}
                                <path d={pathD} fill="none" stroke="#0284c7" strokeWidth={isCompact ? "2" : "2.5"} strokeLinecap="round" strokeLinejoin="round" />

                                {/* Active Pulse Point */}
                                <circle cx={lastPt.x} cy={lastPt.y} r={isCompact ? 3 : 4} fill="#0284c7" stroke="#ffffff" strokeWidth={isCompact ? 1.5 : 2} />
                                <circle cx={lastPt.x} cy={lastPt.y} r={isCompact ? 6 : 8} fill="none" stroke="#0284c7" strokeWidth={isCompact ? 1.2 : 1.5} opacity="0.4">
                                    <animate attributeName="r" values={isCompact ? "3;8;3" : "4;10;4"} dur="2s" repeatCount="indefinite" />
                                    <animate attributeName="opacity" values="0.7;0.1;0.7" dur="2s" repeatCount="indefinite" />
                                </circle>
                            </svg>
                        </Box>
                    );
                })()}
            </Box>

            {/* Collapsible Session History (inline for compact mode) */}
            {showHistoryInline && showSessionHistory && sessionHistory.length > 0 && (
                <Box sx={{ mt: 1.5, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', p: 1.5 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                            Session Grading History ({sessionHistory.length} papers)
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                            <Button
                                size="small"
                                onClick={handleExportSessionCSV}
                                sx={{ fontSize: 10.5, fontWeight: 700, color: '#0284c7', bgcolor: '#e0f2fe', textTransform: 'none', py: 0.2, px: 0.8, '&:hover': { bgcolor: '#bae6fd' } }}
                            >
                                Export CSV
                            </Button>
                            <Button
                                size="small"
                                onClick={() => setSessionHistory([])}
                                sx={{ fontSize: 10.5, fontWeight: 700, color: '#dc2626', bgcolor: '#fee2e2', textTransform: 'none', py: 0.2, px: 0.8, '&:hover': { bgcolor: '#fecaca' } }}
                            >
                                Clear
                            </Button>
                        </Box>
                    </Box>
                    <Box sx={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.6 }}>
                        {sessionHistory.map((item, idx) => (
                            <Box
                                key={idx}
                                sx={{
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                    p: 0.8, bgcolor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '0.8rem'
                                }}
                            >
                                <Box>
                                    <strong style={{ color: '#0f172a' }}>Paper #{item.paperNum} · {item.studentName}</strong>
                                    <span style={{ color: '#64748b', marginLeft: 6, fontSize: '0.75rem' }}>[{item.scores.join(', ')}]</span>
                                    <span style={{ color: '#94a3b8', marginLeft: 6, fontSize: '0.72rem' }}>{item.timestamp}</span>
                                </Box>
                                <Typography sx={{ fontWeight: 800, color: item.total === 'A' ? '#dc2626' : '#16a34a', fontSize: '0.9rem' }}>
                                    {item.total}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Box>
            )}
        </React.Fragment>
    );
};

window.ScoreViewer = function ScoreViewer({ files, onRefreshFiles }) {
    const { useState, useEffect, useMemo, useRef, useCallback } = React;
    const { 
        Alert, Box, Typography, Select, MenuItem, TextField, Button, Checkbox, 
        ListItemText, OutlinedInput, Dialog, DialogTitle, DialogContent, 
        DialogActions, IconButton, Chip, FormControl, FormControlLabel, Table, TableBody, 
        TableCell, TableContainer, TableHead, TableRow, Paper, CircularProgress, Popover 
    } = MaterialUI;

    const halfScreen = MaterialUI.useMediaQuery('(max-width:1199.95px)', { noSsr: true });
    const [selectedFiles, setSelectedFiles] = useState([]);
    const [filesData, setFilesData] = useState({});
    const [searchTerm, setSearchTerm] = useState('');
    const [expanded, setExpanded] = useState(null);
    const [filterTier, setFilterTier] = useState('all');
    const [viewExam, setViewExam] = useState('latest');
    const [enterSends, setEnterSends] = useState(() => localStorage.getItem('enter_sends_scorecard') === 'true');
    const [showAllImpStudents, setShowAllImpStudents] = useState(false);
    const queueState = window.useSendQueue ? window.useSendQueue() : { items: [] };
    const [sentStatusMap, setSentStatusMap] = useState({});
    const [loadingSentStatus, setLoadingSentStatus] = useState(false);
    const [selectedKeys, setSelectedKeys] = useState(() => new Set());
    const processedSuccessIdsRef = useRef(new Set());
    const sessionSentKeysRef = useRef(new Set());
    const initRef = useRef(false);
    const firstScoreInputRef = useRef(null);
    const searchInputRef = useRef(null);
    const allowSearchAutoFocusRef = useRef(false);

    const focusSearch = () => {
        if (searchInputRef.current) {
            searchInputRef.current.focus();
            searchInputRef.current.select && searchInputRef.current.select();
        }
    };

    // --- Adaptive Valuation Mode & Speedometer states ---
    const [adaptiveMode, setAdaptiveMode] = useState(() => localStorage.getItem('aims_adaptive_valuation_mode') === 'true' || localStorage.getItem('aims_adaptive_plus_mode') === 'true');
    const [showSpeed, setShowSpeed] = useState(() => localStorage.getItem('aims_show_speed_mode') === 'true');
    const cockpitRef = useRef(null);
    const [activeStudentKey, setActiveStudentKey] = useState(null);
    const [currentScores, setCurrentScores] = useState([]);
    // Shift-compose: hold Shift and type digits (e.g. 1,6) → adds 16 as one mark on Shift release
    const [composeBuffer, setComposeBuffer] = useState('');
    const composeRef = useRef('');
    const appendCompose = (d) => { composeRef.current += d; setComposeBuffer(composeRef.current); };
    // Exams with question-wise valuation keep the marks of every question that is marked in Adaptive+.
    const [questionWiseExams, setQuestionWiseExams] = useState([]);
    const [questionMarks, setQuestionMarks] = useState({ exam: '', names: {} });
    const savedQuestionsRef = useRef(() => null);
    const waitForSavedRef = useRef('');     // the opened student whose saved marks are still loading
    // Adaptive+ Question-by-Question & Set state
    const [apAnswerKeyData, setApAnswerKeyData] = useState(null);
    const [apLoading, setApLoading] = useState(false);
    const [apSetKey, setApSetKey] = useState('A');
    const [apQuestionIdx, setApQuestionIdx] = useState(0);
    const [apQuestionScores, setApQuestionScores] = useState({});
    const shiftUsedForComposeRef = useRef(false);
    const lastShiftTapRef = useRef(0);
    const altUsedAsModifierRef = useRef(false);
    const currentScoresRef = useRef([]);
    const qnoJumpBufferRef = useRef('');
    const qnoJumpTimerRef = useRef(null);
    const [qnoJumpBuffer, setQnoJumpBuffer] = useState('');
    const apPanelRef = useRef(null);
    const [isBumping, setIsBumping] = useState(false);
    const [entryTimestamps, setEntryTimestamps] = useState([]);
    const [paceHistory, setPaceHistory] = useState(() => Array(25).fill(0));
    const [sessionActiveSecs, setSessionActiveSecs] = useState(0);
    const [sessionCompletedPapers, setSessionCompletedPapers] = useState(0);
    const [timerStatus, setTimerStatus] = useState('Ready');
    const [sessionHistory, setSessionHistory] = useState([]);
    const [showSessionHistory, setShowSessionHistory] = useState(false);
    const lastActivityTimeRef = useRef(null);
    const isRunningRef = useRef(false);

    const registerActivity = useCallback(() => {
        lastActivityTimeRef.current = Date.now();
        isRunningRef.current = true;
        setTimerStatus('Grading...');
    }, []);

    // --- New Class / Student / Exam states ---
    const [createClassOpen, setCreateClassOpen] = useState(false);
    const [newClassName, setNewClassName] = useState('');
    const [creatingClass, setCreatingClass] = useState(false);

    const [addStudentOpen, setAddStudentOpen] = useState(false);
    const [addStudentName, setAddStudentName] = useState('');
    const [addStudentPhones, setAddStudentPhones] = useState(['']);
    const [addStudentClass, setAddStudentClass] = useState('');
    const [addingStudent, setAddingStudent] = useState(false);

    const CANONICAL_IMP_SUBJECTS = [
        { code: 'P', name: 'Physics' },
        { code: 'C', name: 'Chemistry' },
        { code: 'M', name: 'Mathematics' },
        { code: 'B', name: 'Biology' },
        { code: 'D', name: 'Computer Science' },
        { code: 'E', name: 'English' },
        { code: 'L', name: 'Language' }
    ];

    const [addExamOpen, setAddExamOpen] = useState(false);
    const [examDate, setExamDate] = useState('');
    const [examSubjects, setExamSubjects] = useState('');
    const [examMaxScore, setExamMaxScore] = useState('15');
    const [examClass, setExamClass] = useState([]);
    const [examType, setExamType] = useState('DAILY EXAMS');
    const [addingExam, setAddingExam] = useState(false);
    const [answerKeyJsonText, setAnswerKeyJsonText] = useState('');
    const [editAnswerKeyJsonText, setEditAnswerKeyJsonText] = useState('');
    const [editAkLoading, setEditAkLoading] = useState(false);

    const answerKeyParseResult = useMemo(() => {
        return window.parseAnswerKeyJsonInput
            ? window.parseAnswerKeyJsonInput(answerKeyJsonText)
            : { valid: false, error: '', parsed: null, meta: null };
    }, [answerKeyJsonText]);

    const editAkParseResult = useMemo(() => {
        return window.parseAnswerKeyJsonInput
            ? window.parseAnswerKeyJsonInput(editAnswerKeyJsonText)
            : { valid: false, error: '', parsed: null, meta: null };
    }, [editAnswerKeyJsonText]);

    const handleAnswerKeyJsonChange = (text, res) => {
        setAnswerKeyJsonText(text);
        if (res && res.valid && res.meta) {
            if (res.meta.subjects) setExamSubjects(res.meta.subjects);
            if (res.meta.maxScore) setExamMaxScore(res.meta.maxScore);
            if (res.meta.examType) setExamType(res.meta.examType);
            if (res.meta.date) setExamDate(res.meta.date);
            if (res.meta.examType === 'IMPROVEMENT DAILY EXAMS' && res.meta.subjectMaxScores) {
                const nextScores = { ...impSubjectScores };
                const matchedSubs = [];
                CANONICAL_IMP_SUBJECTS.forEach(s => {
                    const val = res.meta.subjectMaxScores[s.name] ?? res.meta.subjectMaxScores[s.code];
                    if (val !== undefined && val !== null && val !== '') {
                        nextScores[s.name] = String(val);
                        matchedSubs.push(s.name);
                    }
                });
                if (matchedSubs.length > 0) {
                    setSelectedImpSubjects(matchedSubs);
                    setImpSubjectScores(nextScores);
                }
            }
        }
    };

    const handleEditAnswerKeyJsonChange = (text, res) => {
        setEditAnswerKeyJsonText(text);
        if (res && res.valid && res.meta) {
            if (res.meta.subjects && !editExamSubjects.trim()) setEditExamSubjects(res.meta.subjects);
            if (res.meta.maxScore && !editExamMaxScore.trim()) setEditExamMaxScore(res.meta.maxScore);
        }
    };
    const [impSubjectScores, setImpSubjectScores] = useState({
        'Physics': '5',
        'Chemistry': '5',
        'Mathematics': '5',
        'Biology': '5',
        'Computer Science': '5',
        'English': '5',
        'Language': '5'
    });
    const [selectedImpSubjects, setSelectedImpSubjects] = useState(['Physics', 'Chemistry', 'Mathematics', 'Biology']);

    const [editExamOpen, setEditExamOpen] = useState(false);
    const [editExamDate, setEditExamDate] = useState('');
    const [editExamSubjects, setEditExamSubjects] = useState('');
    const [editExamMaxScore, setEditExamMaxScore] = useState('');
    const [editExamType, setEditExamType] = useState('DAILY EXAMS');
    const [updatingExam, setUpdatingExam] = useState(false);
    const [editImpSubjectScores, setEditImpSubjectScores] = useState({
        'Physics': '5',
        'Chemistry': '5',
        'Mathematics': '5',
        'Biology': '5',
        'Computer Science': '5',
        'English': '5',
        'Language': '5'
    });
    const [editSelectedImpSubjects, setEditSelectedImpSubjects] = useState([]);

    const updateImpSubjectSelection = (subjName, checked) => {
        const nextSelected = checked 
            ? (selectedImpSubjects.includes(subjName) ? selectedImpSubjects : [...selectedImpSubjects, subjName])
            : selectedImpSubjects.filter(s => s !== subjName);
        setSelectedImpSubjects(nextSelected);
        
        const subStr = CANONICAL_IMP_SUBJECTS.filter(s => nextSelected.includes(s.name)).map(s => s.code).join('');
        setExamSubjects(subStr || '');
        const total = nextSelected.reduce((sum, s) => sum + (parseFloat(impSubjectScores[s]) || 0), 0);
        setExamMaxScore(String(total));
    };

    const updateImpSubjectScore = (subjName, scoreVal) => {
        const nextScores = { ...impSubjectScores, [subjName]: scoreVal };
        setImpSubjectScores(nextScores);
        const total = selectedImpSubjects.reduce((sum, s) => sum + (parseFloat(nextScores[s]) || 0), 0);
        setExamMaxScore(String(total));
    };

    const updateEditImpSubjectSelection = (subjName, checked) => {
        const nextSelected = checked 
            ? (editSelectedImpSubjects.includes(subjName) ? editSelectedImpSubjects : [...editSelectedImpSubjects, subjName])
            : editSelectedImpSubjects.filter(s => s !== subjName);
        setEditSelectedImpSubjects(nextSelected);
        
        const subStr = CANONICAL_IMP_SUBJECTS.filter(s => nextSelected.includes(s.name)).map(s => s.code).join('');
        setEditExamSubjects(subStr || '');
        const total = nextSelected.reduce((sum, s) => sum + (parseFloat(editImpSubjectScores[s]) || 0), 0);
        setEditExamMaxScore(String(total));
    };

    const updateEditImpSubjectScore = (subjName, scoreVal) => {
        const nextScores = { ...editImpSubjectScores, [subjName]: scoreVal };
        setEditImpSubjectScores(nextScores);
        const total = editSelectedImpSubjects.reduce((sum, s) => sum + (parseFloat(nextScores[s]) || 0), 0);
        setEditExamMaxScore(String(total));
    };

    // --- Exam Report Modal state ---
    const [examReportOpen, setExamReportOpen] = useState(false);
    const [examReportModalReady, setExamReportModalReady] = useState(() => Boolean(window.ExamReportModal));
    const [specialReportOpen, setSpecialReportOpen] = useState(false);
    const [hiddenStudentsOpen, setHiddenStudentsOpen] = useState(false);
    const [specialReportModalReady, setSpecialReportModalReady] = useState(() => Boolean(window.SpecialReportModal));

    // --- Manage Improvement Subjects states ---
    const [manageImpOpen, setManageImpOpen] = useState(false);
    const [impClassFilter, setImpClassFilter] = useState('All');
    const [impViewFilter, setImpViewFilter] = useState('all'); // 'all' | 'registered' | 'unregistered'
    const [impSearchTerm, setImpSearchTerm] = useState('');
    const [impStudentsList, setImpStudentsList] = useState([]);
    const [impLoading, setImpLoading] = useState(false);
    const [impSavingStudent, setImpSavingStudent] = useState(null);
    const [newImpName, setNewImpName] = useState('');
    const [newImpClass, setNewImpClass] = useState('B1');
    const [newImpSubjs, setNewImpSubjs] = useState(['Physics', 'Chemistry', 'Mathematics']);

    // Extract all students from currently loaded CSV files (class roster)
    const allClassRosterStudents = useMemo(() => {
        const map = new Map();
        for (const [file, data] of Object.entries(filesData)) {
            if (!data || data.loading || !data.rows) continue;
            const baseClass = file.split('.')[0].split('_')[0];
            data.rows.forEach(row => {
                if (row && row.length > 1 && row[1] && String(row[1]).trim()) {
                    const sname = String(row[1]).trim();
                    const key = `${baseClass}::${sname.toUpperCase()}`;
                    if (!map.has(key)) {
                        map.set(key, {
                            clean_name: sname,
                            name: sname,
                            class: baseClass,
                            phone: row[2] || '',
                            file
                        });
                    }
                }
            });
        }
        return Array.from(map.values());
    }, [filesData]);

    const currentClassRoster = useMemo(() => {
        if (impClassFilter === 'All') return allClassRosterStudents;
        return allClassRosterStudents.filter(s => s.class === impClassFilter);
    }, [allClassRosterStudents, impClassFilter]);

    const impStudentsLookup = useMemo(() => {
        const m = new Map();
        impStudentsList.forEach(s => {
            m.set(`${s.class}::${s.clean_name.toUpperCase()}`, s);
        });
        return m;
    }, [impStudentsList]);

    const unregisteredClassStudents = useMemo(() => {
        return currentClassRoster.filter(s => {
            const registered = impStudentsLookup.get(`${s.class}::${s.clean_name.toUpperCase()}`);
            return !registered || !registered.subjects || registered.subjects.length === 0;
        });
    }, [currentClassRoster, impStudentsLookup]);

    const fetchImpStudents = async (cls = impClassFilter) => {
        setImpLoading(true);
        try {
            const res = await api.getImprovementStudents(cls === 'All' ? '' : cls);
            if (res.success && res.students) {
                setImpStudentsList(res.students);
            }
        } catch (e) {
            console.error("Failed to fetch improvement students", e);
        } finally {
            setImpLoading(false);
        }
    };

    // --- Quick Edit Improvement Subjects Popover state ---
    const [quickEditAnchor, setQuickEditAnchor] = useState(null);
    const [quickEditStudent, setQuickEditStudent] = useState(null);
    const [quickEditSubjs, setQuickEditSubjs] = useState([]);
    const [quickEditLoading, setQuickEditLoading] = useState(false);

    const handleQuickEditSubjects = (student, anchorEl) => {
        setQuickEditStudent(student);
        setQuickEditAnchor(anchorEl);
        
        const baseClass = student.file
            ? student.file.split('.')[0].split('_')[0]
            : (student.class || 'B1');
        const sName = (student.name || student.clean_name || '').toUpperCase();
        
        const reg = impStudentsLookup.get(`${baseClass}::${sName}`);
        let initial = [];
        if (reg && reg.subjects !== undefined) {
            initial = reg.subjects;
        } else if (student.improvementMeta?.subjects_list) {
            initial = student.improvementMeta.subjects_list;
        } else if (student.allImprovementMeta) {
            for (const hMeta of Object.values(student.allImprovementMeta)) {
                if (hMeta && hMeta.subjects_list && hMeta.subjects_list.length > 0) {
                    initial = hMeta.subjects_list;
                    break;
                }
            }
        }
        setQuickEditSubjs([...initial]);
        if (impStudentsList.length === 0) {
            fetchImpStudents('All');
        }
    };

    const handleCloseQuickEdit = () => {
        setQuickEditAnchor(null);
        setQuickEditStudent(null);
    };

    const handleToggleQuickEditSubject = async (subjName) => {
        if (!quickEditStudent) return;
        const baseClass = quickEditStudent.file
            ? quickEditStudent.file.split('.')[0].split('_')[0]
            : (quickEditStudent.class || 'B1');
        const sName = quickEditStudent.name || quickEditStudent.clean_name || '';
        const reg = impStudentsLookup.get(`${baseClass}::${sName.toUpperCase()}`);
        const adNo = reg?.ad_no || quickEditStudent.ad_no || '';

        const curSubjs = quickEditSubjs;
        const nextSubjs = curSubjs.includes(subjName)
            ? curSubjs.filter(s => s !== subjName)
            : [...curSubjs, subjName];

        // 1. Instant optimistic UI update for the popover
        setQuickEditSubjs(nextSubjs);
        setQuickEditLoading(true);

        // 2. Optimistic update for impStudentsList
        const sClean = sName.trim().toUpperCase();
        setImpStudentsList(prev => {
            const exists = prev.some(s => s.clean_name.toUpperCase() === sClean && s.class === baseClass);
            if (exists) {
                return prev.map(s => {
                    if (s.clean_name.toUpperCase() === sClean && s.class === baseClass) {
                        return { ...s, subjects: nextSubjs, ad_no: adNo || s.ad_no };
                    }
                    return s;
                });
            } else {
                return [...prev, {
                    clean_name: sName,
                    class: baseClass,
                    subjects: nextSubjs,
                    ad_no: adNo || ''
                }];
            }
        });

        // 3. Persist to API
        try {
            const res = await api.updateImprovementStudent({
                name: sName,
                class: baseClass,
                subjects: nextSubjs,
                ad_no: adNo
            });
            if (res.success) {
                if (res.students) {
                    setImpStudentsList(res.students);
                }
                // Refresh CSV data so cards recompute max scores
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
            } else {
                alert(res.error || "Failed to update student subjects");
            }
        } catch (e) {
            console.error("Error updating subjects: ", e);
        } finally {
            setQuickEditLoading(false);
        }
    };

    const handleSetAllQuickEditSubjects = async (subjsToSet) => {
        if (!quickEditStudent) return;
        const baseClass = quickEditStudent.file
            ? quickEditStudent.file.split('.')[0].split('_')[0]
            : (quickEditStudent.class || 'B1');
        const sName = quickEditStudent.name || quickEditStudent.clean_name || '';
        const reg = impStudentsLookup.get(`${baseClass}::${sName.toUpperCase()}`);
        const adNo = reg?.ad_no || quickEditStudent.ad_no || '';

        setQuickEditSubjs(subjsToSet);
        setQuickEditLoading(true);

        const sClean = sName.trim().toUpperCase();
        setImpStudentsList(prev => {
            const exists = prev.some(s => s.clean_name.toUpperCase() === sClean && s.class === baseClass);
            if (exists) {
                return prev.map(s => {
                    if (s.clean_name.toUpperCase() === sClean && s.class === baseClass) {
                        return { ...s, subjects: subjsToSet, ad_no: adNo || s.ad_no };
                    }
                    return s;
                });
            } else {
                return [...prev, {
                    clean_name: sName,
                    class: baseClass,
                    subjects: subjsToSet,
                    ad_no: adNo || ''
                }];
            }
        });

        try {
            const res = await api.updateImprovementStudent({
                name: sName,
                class: baseClass,
                subjects: subjsToSet,
                ad_no: adNo
            });
            if (res.success) {
                if (res.students) {
                    setImpStudentsList(res.students);
                }
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
            } else {
                alert(res.error || "Failed to update student subjects");
            }
        } catch (e) {
            console.error("Error updating subjects: ", e);
        } finally {
            setQuickEditLoading(false);
        }
    };

    const parseFileInfo = React.useCallback((filename) => {
        const clean = filename.replace(/\.csv$/i, '');
        const parts = clean.split('_');
        const baseClass = parts[0];
        const category = parts.length > 1 ? parts.slice(1).join('_') : 'MAIN';
        return { filename, clean, baseClass, category };
    }, []);

    // Derive all available unique classes
    const allClasses = useMemo(() => {
        const set = new Set();
        files.forEach(f => {
            const info = parseFileInfo(f);
            if (info.baseClass) set.add(info.baseClass);
        });
        const list = Array.from(set);
        const preferredOrder = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3'];
        list.sort((a, b) => {
            const idxA = preferredOrder.indexOf(a);
            const idxB = preferredOrder.indexOf(b);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.localeCompare(b);
        });
        return list;
    }, [files, parseFileInfo]);

    const impAvailableClasses = useMemo(() => {
        return (allClasses || []).filter(c => c !== 'A1' && c !== 'A2' && c !== 'A3');
    }, [allClasses]);

    const handleOpenManageImp = () => {
        const defaultCls = (selectedClasses.length > 0 && selectedClasses[0] !== 'A1' && selectedClasses[0] !== 'A2' && selectedClasses[0] !== 'A3')
            ? selectedClasses[0]
            : 'All';
        setImpClassFilter(defaultCls);
        setNewImpClass(defaultCls === 'All' ? (impAvailableClasses[0] || 'B1') : defaultCls);
        setImpSearchTerm('');
        setImpViewFilter('all');
        setManageImpOpen(true);
        fetchImpStudents(defaultCls);
    };

    const handleQuickAssignImp = (student) => {
        const baseClass = student.file ? student.file.split('.')[0].split('_')[0] : (student.class || 'B1');
        setImpClassFilter(baseClass);
        setNewImpClass(baseClass);
        setNewImpName(student.name);
        setNewImpSubjs(['Physics', 'Chemistry', 'Mathematics']);
        setImpSearchTerm(student.name);
        setImpViewFilter('all');
        setManageImpOpen(true);
        fetchImpStudents(baseClass);
    };

    const handleToggleStudentImpSubject = async (student, subjName) => {
        const currentSubjs = student.subjects || [];
        const nextSubjs = currentSubjs.includes(subjName)
            ? currentSubjs.filter(s => s !== subjName)
            : [...currentSubjs, subjName];
        
        setImpSavingStudent(student.clean_name);
        try {
            const res = await api.updateImprovementStudent({
                name: student.clean_name,
                class: student.class,
                subjects: nextSubjs,
                ad_no: student.ad_no
            });
            if (res.success) {
                setImpStudentsList(prev => {
                    const exists = prev.some(s => s.clean_name === student.clean_name && s.class === student.class);
                    if (exists) {
                        return prev.map(s => {
                            if (s.clean_name === student.clean_name && s.class === student.class) {
                                return { ...s, subjects: nextSubjs };
                            }
                            return s;
                        });
                    } else {
                        return [...prev, {
                            clean_name: student.clean_name,
                            class: student.class,
                            subjects: nextSubjs,
                            ad_no: student.ad_no || ''
                        }];
                    }
                });
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
            }
        } catch (e) {
            alert("Failed to update student subjects: " + e.message);
        } finally {
            setImpSavingStudent(null);
        }
    };

    const handleAddNewImpStudent = async () => {
        if (!newImpName.trim()) return;
        setImpSavingStudent('__NEW__');
        try {
            const res = await api.updateImprovementStudent({
                name: newImpName.trim().toUpperCase(),
                class: newImpClass,
                subjects: newImpSubjs,
                ad_no: ''
            });
            if (res.success) {
                setNewImpName('');
                fetchImpStudents(impClassFilter);
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
            } else {
                alert(res.error || "Failed to add student to improvement");
            }
        } catch (e) {
            alert("Error adding student: " + e.message);
        } finally {
            setImpSavingStudent(null);
        }
    };

    const handleDeleteImpStudent = async (student) => {
        if (!confirm(`Are you sure you want to remove ${student.clean_name} from the improvement list?`)) return;
        setImpSavingStudent(student.clean_name);
        try {
            const res = await api.deleteImprovementStudent({
                name: student.clean_name,
                class: student.class
            });
            if (res.success) {
                setImpStudentsList(prev => prev.filter(s => !(s.clean_name === student.clean_name && s.class === student.class)));
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
            }
        } catch (e) {
            alert("Error deleting student: " + e.message);
        } finally {
            setImpSavingStudent(null);
        }
    };

    // --- Export Contacts as VCF states ---
    const [exportVcfOpen, setExportVcfOpen] = useState(false);
    const [vcfSelectedFiles, setVcfSelectedFiles] = useState([]);
    const [vcfPreviewData, setVcfPreviewData] = useState(null);
    const [vcfLoading, setVcfLoading] = useState(false);
    const [vcfSearch, setVcfSearch] = useState('');

    useEffect(() => {
        if (!exportVcfOpen) return;
        const targetFiles = vcfSelectedFiles.length > 0 ? vcfSelectedFiles : (selectedFiles.length > 0 ? selectedFiles : files);
        setVcfLoading(true);
        api.getContactsPreview(targetFiles).then(res => {
            setVcfPreviewData(res);
            setVcfLoading(false);
        }).catch(err => {
            console.error("Failed to load contacts preview", err);
            setVcfLoading(false);
        });
    }, [exportVcfOpen, vcfSelectedFiles]);

    const handleOpenExportVcf = () => {
        const initial = selectedFiles.length > 0 ? [...selectedFiles] : (files.length > 0 ? [...files] : []);
        setVcfSelectedFiles(initial);
        setVcfSearch('');
        setExportVcfOpen(true);
    };

    const handleDownloadVcf = () => {
        const targetFiles = vcfSelectedFiles.length > 0 ? vcfSelectedFiles : (selectedFiles.length > 0 ? selectedFiles : files);
        const url = api.exportContactsVcfUrl(targetFiles);
        const a = document.createElement('a');
        a.href = url;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    // Helper to parse filename into baseClass and category
    // Derive all available categories
    const allCategories = useMemo(() => {
        const set = new Set(['ALL']);
        files.forEach(f => {
            const info = parseFileInfo(f);
            if (info.category && info.category !== 'MAIN') {
                set.add(info.category);
            }
        });
        const list = Array.from(set);
        const preferredOrder = ['ALL', 'BOYS', 'GIRLS', 'CS', 'NONCS', 'NONBIOCS', 'NONMATH'];
        list.sort((a, b) => {
            const idxA = preferredOrder.indexOf(a);
            const idxB = preferredOrder.indexOf(b);
            if (idxA !== -1 && idxB !== -1) return idxA - idxB;
            if (idxA !== -1) return -1;
            if (idxB !== -1) return 1;
            return a.localeCompare(b);
        });
        return list;
    }, [files, parseFileInfo]);

    const [selectedClasses, setSelectedClasses] = useState(() => {
        return window.AIMSState ? window.AIMSState.getSelectedClasses() : [];
    });
    const [selectedCategories, setSelectedCategories] = useState(['ALL']);

    useEffect(() => {
        if (!initRef.current && allClasses.length > 0) {
            initRef.current = true;
            const saved = window.AIMSState ? window.AIMSState.getSelectedClasses() : [];
            const validSaved = saved.filter(c => allClasses.includes(c));
            if (validSaved.length > 0) {
                setSelectedClasses(validSaved);
            } else {
                setSelectedClasses([...allClasses]);
                if (window.AIMSState) window.AIMSState.setSelectedClasses(allClasses);
            }
            setSelectedCategories(['ALL']);
        }
    }, [allClasses]);

    useEffect(() => {
        const handler = (e) => {
            if (e.detail && e.detail.className && allClasses.includes(e.detail.className)) {
                setSelectedClasses([e.detail.className]);
            }
        };
        window.addEventListener('aims:class-changed', handler);
        return () => window.removeEventListener('aims:class-changed', handler);
    }, [allClasses]);

    // Carefully resolve files maintaining deterministic class & category sequence
    const resolvedFiles = useMemo(() => {
        if (!selectedClasses || selectedClasses.length === 0) return [];
        
        const isAllCat = !selectedCategories || selectedCategories.length === 0 || selectedCategories.includes('ALL');
        const result = [];

        // Sort selectedClasses according to allClasses sequence
        const orderedClasses = [...selectedClasses].sort((a, b) => {
            const idxA = allClasses.indexOf(a);
            const idxB = allClasses.indexOf(b);
            return (idxA !== -1 ? idxA : 999) - (idxB !== -1 ? idxB : 999);
        });

        const categoryOrder = ['MAIN', 'BOYS', 'GIRLS', 'CS', 'NONCS', 'NONBIOCS', 'NONMATH'];

        for (const cls of orderedClasses) {
            const classFiles = files.map(f => parseFileInfo(f)).filter(info => info.baseClass === cls);
            
            // Sort category files in sequence
            classFiles.sort((a, b) => {
                const idxA = categoryOrder.indexOf(a.category);
                const idxB = categoryOrder.indexOf(b.category);
                if (idxA !== -1 && idxB !== -1) return idxA - idxB;
                if (idxA !== -1) return -1;
                if (idxB !== -1) return 1;
                return a.category.localeCompare(b.category);
            });

            for (const info of classFiles) {
                if (isAllCat || selectedCategories.includes(info.category) || (info.category === 'MAIN' && (isAllCat || selectedCategories.includes('MAIN')))) {
                    result.push(info.filename);
                }
            }
        }
        return result;
    }, [selectedClasses, selectedCategories, files, allClasses, parseFileInfo]);

    useEffect(() => {
        setSelectedFiles(resolvedFiles);
    }, [resolvedFiles]);

    const handleCategoryChange = (e) => {
        const val = typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value;
        if (val.length === 0) {
            setSelectedCategories(['ALL']);
            return;
        }
        if (val.includes('ALL') && !selectedCategories.includes('ALL')) {
            setSelectedCategories(['ALL']);
        } else if (val.includes('ALL') && val.length > 1) {
            setSelectedCategories(val.filter(c => c !== 'ALL'));
        } else {
            setSelectedCategories(val);
        }
    };

    const handleClassChange = (e) => {
        const val = typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value;
        let newClasses = [];
        if (val.includes('ALL_CLASSES')) {
            if (selectedClasses.length === allClasses.length) {
                newClasses = [];
            } else {
                newClasses = [...allClasses];
            }
        } else {
            newClasses = val;
        }
        setSelectedClasses(newClasses);
        if (window.AIMSState) {
            window.AIMSState.setSelectedClasses(newClasses);
        }
    };

    useEffect(() => {
        const toLoad = selectedFiles.filter(f => !filesData[f]);
        if (toLoad.length === 0) return;
        setFilesData(prev => {
            const next = { ...prev };
            toLoad.forEach(f => { next[f] = { loading: true, headers: [], rows: [] }; });
            return next;
        });
        toLoad.forEach(file => {
            api.getCSVData(file).then(res => {
                setFilesData(prev => ({
                    ...prev,
                    [file]: {
                        loading: false,
                        headers: res.headers || [],
                        rows: res.rows || [],
                        in_attendance: res.in_attendance || [],
                        attendance_matches: res.attendance_matches || [],
                        improvementMetadata: res.improvement_metadata || { configs: {}, student_scores_meta: {} }
                    }
                }));
            }).catch(() => {
                setFilesData(prev => ({ ...prev, [file]: { loading: false, headers: [], rows: [], improvementMetadata: { configs: {}, student_scores_meta: {} }, error: true } }));
            });
        });
    }, [selectedFiles]);

    // Reload the open classes when another device changes them.
    useEffect(() => {
        let timer = null;
        const changed = new Set();
        const reload = (e) => {
            // The server names the changed files. Without names, reload every open class.
            (e.detail?.files || selectedFiles).forEach(f => changed.add(f));
            const files = selectedFiles.filter(f => changed.has(f));
            if (!files.length) return;
            clearTimeout(timer);
            timer = setTimeout(() => files.forEach(file => {
                changed.delete(file);
                api.getCSVData(file).then(res => {
                    if (!res || !res.headers) return;
                    setFilesData(prev => {
                        const old = prev[file];
                        if (!old || old.loading || JSON.stringify([old.headers, old.rows, old.in_attendance]) === JSON.stringify([res.headers, res.rows, res.in_attendance])) return prev;
                        return {
                            ...prev,
                            [file]: {
                                ...old,
                                headers: res.headers,
                                rows: res.rows || [],
                                in_attendance: res.in_attendance || [],
                                attendance_matches: res.attendance_matches || [],
                                improvementMetadata: res.improvement_metadata || old.improvementMetadata
                            }
                        };
                    });
                }).catch(() => {});
            }), 400);
        };
        window.addEventListener('aims:rtdb-updated', reload);
        return () => { clearTimeout(timer); window.removeEventListener('aims:rtdb-updated', reload); };
    }, [selectedFiles]);

    const loadingCount = selectedFiles.filter(f => filesData[f] && filesData[f].loading).length;

    // Distinct exam columns across the selected files, sorted in date order, for the date selector.
    const examOptions = useMemo(() => {
        const seen = new Set();
        const opts = [];
        for (const file of selectedFiles) {
            const data = filesData[file];
            if (!data || data.loading) continue;
            data.headers.slice(3).forEach(h => {
                if (window.parseColHeader(h) && !seen.has(h)) { seen.add(h); opts.push(h); }
            });
        }
        opts.sort(window.compareExams);
        return opts;
    }, [selectedFiles, filesData]);

    const allStudents = useMemo(() => {
        const result = [];
        for (const file of selectedFiles) {
            const data = filesData[file];
            if (!data || data.loading) continue;
            const headers = data.headers;
            // 'latest' shows each file's most recent exam; otherwise show the chosen exam column (if this file has it).
            const examIdx = viewExam === 'latest' ? findLatestExamIdx(headers) : headers.indexOf(viewExam);
            const examHeader = examIdx >= 0 ? headers[examIdx] : '';
            data.rows.forEach((row, idx) => {
                if (row.length > 1 && row[1] && String(row[1]).trim() !== '') {
                    const studentName = String(row[1]).trim();
                    const impMeta = data.improvementMetadata?.student_scores_meta?.[studentName] || {};
                    const examImpInfo = impMeta[examHeader] || null;
                    const isInAttendance = (data.in_attendance && data.in_attendance[idx] !== undefined)
                        ? Boolean(data.in_attendance[idx])
                        : true;
                    result.push({
                        file,
                        rowIndex: idx,
                        name: studentName,
                        phone: row[2] || '',
                        inAttendance: isInAttendance,
                        attendanceMatch: (data.attendance_matches && data.attendance_matches[idx]) || null,
                        latestIdx: examIdx,
                        latestHeader: examHeader,
                        latestScore: examIdx >= 0 ? (row[examIdx] || '') : '',
                        row,
                        headers,
                        improvementMeta: examImpInfo,
                        allImprovementMeta: impMeta,
                    });
                }
            });
        }
        return result;
    }, [selectedFiles, filesData, viewExam]);

    const isCurrentExamImprovement = useMemo(() => {
        if (viewExam && viewExam !== 'latest') {
            const p = window.parseColHeader(viewExam);
            return p?.isImprovement || false;
        }
        return allStudents.some(s => window.parseColHeader(s.latestHeader)?.isImprovement);
    }, [viewExam, allStudents]);

    const effectiveExamHeader = useMemo(() => {
        if (viewExam && viewExam !== 'latest') return viewExam;
        const fromStudents = allStudents.find(s => s.latestHeader && s.latestHeader.trim())?.latestHeader;
        if (fromStudents) return fromStudents;
        if (examOptions.length > 0) return examOptions[examOptions.length - 1];
        return '';
    }, [viewExam, allStudents, examOptions]);

    // The server names the changed files, Firebase names the changed part.
    useEffect(() => {
        const load = () => api.getQuestionWiseExams().then(res => { if (res?.success) setQuestionWiseExams(res.exams); }).catch(() => {});
        const changed = (e) => {
            const { files, scope } = e.detail || {};
            if (files ? files.some(f => f.endsWith('answer_keys.db')) : ['all', 'answer_keys'].includes(scope)) load();
        };
        load();
        window.addEventListener('aims:rtdb-updated', changed);
        window.addEventListener('aims:exams-updated', load);
        return () => { window.removeEventListener('aims:rtdb-updated', changed); window.removeEventListener('aims:exams-updated', load); };
    }, []);

    const activeExamDate = useMemo(() => {
        if (!effectiveExamHeader) return '';
        const parsed = window.parseColHeader ? window.parseColHeader(effectiveExamHeader) : null;
        return parsed?.date || '';
    }, [effectiveExamHeader]);

    const refreshSentStatus = async (dateToFetch) => {
        const d = dateToFetch !== undefined ? dateToFetch : activeExamDate;
        if (!d) return; // the exam is not known yet
        try {
            setLoadingSentStatus(true);
            const res = await window.api.getSentStatus(d);
            if (res && res.success && res.sent) {
                setSentStatusMap(res.sent);
            }
        } catch (err) {
            console.error("Failed to fetch sent status:", err);
        } finally {
            setLoadingSentStatus(false);
        }
    };

    const refreshSentStatusRef = useRef(null);
    refreshSentStatusRef.current = refreshSentStatus;
    useEffect(() => {
        refreshSentStatus(activeExamDate);
    }, [activeExamDate]);

    useEffect(() => {
        let hasNew = false;
        queueState.items.forEach(it => {
            if (it.status === 'success' && !processedSuccessIdsRef.current.has(it.id)) {
                processedSuccessIdsRef.current.add(it.id);
                if (it.key) sessionSentKeysRef.current.add(it.key);
                hasNew = true;
            }
        });
        if (hasNew) {
            refreshSentStatus(activeExamDate);
        }
    }, [queueState.items, activeExamDate]);

    useEffect(() => {
        const handleScorecardSent = (e) => {
            const detail = e.detail || {};
            const key = detail.key;
            if (key) {
                sessionSentKeysRef.current.add(key);
            }
            const payload = detail.payload || {};
            const fname = (payload.filename || '').toLowerCase();
            const baseName = fname.replace(/\.csv$/i, '');
            const d = (payload.date_str || activeExamDate || '').trim();
            const studentName = (detail.label || '').trim().toUpperCase();

            // Optimistically inject into sentStatusMap so UI updates instantly
            setSentStatusMap(prev => {
                const next = { ...prev };
                const variants = new Set([d]);
                if (d.includes('/')) {
                    const parts = d.split('/');
                    variants.add(parts.slice(0, 2).join('/'));
                    try {
                        const dNum = parseInt(parts[0], 10);
                        const mNum = parseInt(parts[1], 10);
                        variants.add(`${dNum}/${mNum}`);
                        variants.add(`${String(dNum).padStart(2, '0')}/${String(mNum).padStart(2, '0')}`);
                    } catch (_) {}
                }
                const val = { score: 'sent', sent_at: new Date().toISOString() };
                variants.forEach(dv => {
                    if (fname && studentName) next[`${fname}::${studentName}::${dv}`] = val;
                    if (baseName && studentName) next[`${baseName}::${studentName}::${dv}`] = val;
                });
                return next;
            });

            refreshSentStatus(activeExamDate);
        };

        window.addEventListener('aims:scorecard-sent', handleScorecardSent);
        return () => window.removeEventListener('aims:scorecard-sent', handleScorecardSent);
    }, [activeExamDate]);

    const isStudentSent = (student) => {
        if (!student) return false;
        const sendKey = `${student.file}::${student.rowIndex}::${student.latestIdx}`;
        const sendKeyBase = `${student.file}::${student.rowIndex}`;

        // Check active queue state
        const qItem = queueState.items.find(it =>
            it.key === sendKey || it.key === sendKeyBase || (it.key && it.key.startsWith(`${sendKeyBase}::`))
        );
        if (qItem && qItem.status === 'success') return true;

        // Check session sent set
        if (sessionSentKeysRef.current.has(sendKey) || sessionSentKeysRef.current.has(sendKeyBase)) {
            return true;
        }

        if (!sentStatusMap || Object.keys(sentStatusMap).length === 0) return false;

        const parsed = student.latestHeader ? parseColHeader(student.latestHeader) : null;
        const dateStr = (parsed?.date || activeExamDate || '').trim();
        if (!dateStr) return false;

        const fileFull = (student.file || '').toLowerCase();
        const fileBase = fileFull.replace(/\.csv$/i, '');
        const sName = (student.name || '').trim().toUpperCase();

        const datesToCheck = new Set([dateStr]);
        if (dateStr.includes('/')) {
            const parts = dateStr.split('/');
            datesToCheck.add(parts.slice(0, 2).join('/'));
            try {
                const dNum = parseInt(parts[0], 10);
                const mNum = parseInt(parts[1], 10);
                datesToCheck.add(`${dNum}/${mNum}`);
                datesToCheck.add(`${String(dNum).padStart(2, '0')}/${String(mNum).padStart(2, '0')}`);
                if (parts.length >= 3) {
                    datesToCheck.add(`${String(dNum).padStart(2, '0')}/${String(mNum).padStart(2, '0')}/${parts[2]}`);
                    datesToCheck.add(`${dNum}/${mNum}/${parts[2]}`);
                }
            } catch (_) {}
        }

        for (const d of datesToCheck) {
            if (sentStatusMap[`${fileFull}::${sName}::${d}`]) return true;
            if (sentStatusMap[`${fileBase}::${sName}::${d}`]) return true;
        }

        const rawPhones = String(student.phone || '').split(/[,/]/);
        for (const rawP of rawPhones) {
            const digits = rawP.replace(/\D/g, '');
            if (!digits) continue;
            for (const d of datesToCheck) {
                if (sentStatusMap[`${digits}::${d}`]) return true;
                if (digits.length >= 10 && sentStatusMap[`${digits.slice(-10)}::${d}`]) return true;
            }
        }
        return false;
    };

    const handleToggleSent = async (student) => {
        if (!student) return;
        const parsed = parseColHeader(student.latestHeader);
        const dateStr = (parsed?.date || activeExamDate || '').trim();
        const currentlySent = isStudentSent(student);
        const targetStatus = !currentlySent;

        const sendKey = `${student.file}::${student.rowIndex}::${student.latestIdx}`;
        const sendKeyBase = `${student.file}::${student.rowIndex}`;

        if (!targetStatus) {
            sessionSentKeysRef.current.delete(sendKey);
            sessionSentKeysRef.current.delete(sendKeyBase);
        } else {
            sessionSentKeysRef.current.add(sendKey);
            sessionSentKeysRef.current.add(sendKeyBase);
        }

        // Also update in-memory queue status if an item exists in this session
        const qItem = queueState.items.find(it =>
            it.key === sendKey || it.key === sendKeyBase || (it.key && it.key.startsWith(`${sendKeyBase}::`))
        );
        if (qItem) {
            qItem.status = targetStatus ? 'success' : 'idle';
        }

        try {
            const res = await window.api.toggleSentStatus({
                phone: student.phone || '',
                name: student.name || '',
                class_name: student.file || '',
                date: dateStr,
                score: student.latestScore || '',
                status: targetStatus
            });
            if (res && res.success && res.sent) {
                setSentStatusMap(res.sent);
            } else {
                refreshSentStatus(activeExamDate);
            }
        } catch (err) {
            console.error("Failed to toggle sent status:", err);
            alert("Failed to toggle sent status: " + err.message);
            refreshSentStatus(activeExamDate);
        }
    };

    const activeExamStudents = useMemo(() => {
        if (!isCurrentExamImprovement) return allStudents;
        if (showAllImpStudents || searchTerm.trim() !== '') return allStudents;
        // When viewing an improvement exam, show students who improve that exam's subjects or have scores entered
        return allStudents.filter(s => {
            const isReg = s.improvementMeta?.is_registered;
            const maxSc = s.improvementMeta?.max_score;
            const hasScore = s.latestScore && String(s.latestScore).trim() !== '';
            return (isReg && maxSc > 0) || hasScore;
        });
    }, [allStudents, isCurrentExamImprovement, showAllImpStudents, searchTerm]);

    const filteredStudents = useMemo(() => {
        const term = searchTerm.toLowerCase();
        return activeExamStudents.filter(s => {
            if (term && !s.name.toLowerCase().includes(term) && !(s.phone || '').includes(searchTerm)) return false;

            if (filterTier === 'all') return true;
            const parsed = parseColHeader(s.latestHeader);
            const isImp = parsed?.isImprovement;
            const maxScore = (isImp && s.improvementMeta?.max_score !== undefined)
                ? s.improvementMeta.max_score
                : (parsed ? parsed.maxScore : 0);
            const sc = parseScore(s.latestScore);
            const hasScore = sc !== null;
            if (filterTier === 'pending') return !hasScore;
            if (filterTier === 'unsent') return hasScore && !isStudentSent(s);
            if (!hasScore) return false;
            const pct = maxScore > 0 ? (sc / maxScore) * 100 : 0;
            if (filterTier === 'retest') return pct < 53;
            if (filterTier === 'average') return pct >= 53 && pct < 80;
            if (filterTier === 'excellent') return pct >= 80;
            return true;
        });
    }, [activeExamStudents, searchTerm, filterTier, sentStatusMap, queueState.items, activeExamDate]);

    const counts = useMemo(() => {
        const c = { all: activeExamStudents.length, retest: 0, average: 0, excellent: 0, pending: 0, unsent: 0 };
        for (const s of activeExamStudents) {
            const parsed = parseColHeader(s.latestHeader);
            const isImp = parsed?.isImprovement;
            const maxScore = (isImp && s.improvementMeta?.max_score !== undefined)
                ? s.improvementMeta.max_score
                : (parsed ? parsed.maxScore : 0);
            const sc = parseScore(s.latestScore);
            if (sc === null) { c.pending++; continue; }
            if (!isStudentSent(s)) c.unsent++;
            const pct = maxScore > 0 ? (sc / maxScore) * 100 : 0;
            if (pct < 53) c.retest++;
            else if (pct < 80) c.average++;
            else c.excellent++;
        }
        return c;
    }, [activeExamStudents, sentStatusMap, queueState.items, activeExamDate]);

    const progressMetrics = useMemo(() => {
        const total = activeExamStudents.length;
        let entered = 0;
        let sent = 0;

        for (const s of activeExamStudents) {
            const sc = parseScore(s.latestScore);
            if (sc !== null) {
                entered++;
                if (isStudentSent(s)) {
                    sent++;
                }
            }
        }

        const enteredPct = total > 0 ? Math.round((entered / total) * 100) : 0;
        const sentPct = entered > 0 ? Math.round((sent / entered) * 100) : 0;
        const unsent = Math.max(0, entered - sent);

        return {
            total,
            entered,
            enteredPct,
            sent,
            sentPct,
            unsent
        };
    }, [activeExamStudents, sentStatusMap, queueState.items, activeExamDate]);

    // --- Multiselect Helpers ---
    const handleToggleSelect = useCallback((key) => {
        setSelectedKeys(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    }, []);

    const handleSelectAll = useCallback(() => {
        if (selectedKeys.size === filteredStudents.length && filteredStudents.length > 0) {
            setSelectedKeys(new Set());
        } else {
            setSelectedKeys(new Set(filteredStudents.map(s => `${s.file}::${s.rowIndex}`)));
        }
    }, [filteredStudents, selectedKeys.size]);

    const handleSelectAllUnsent = useCallback(() => {
        const unsentKeys = filteredStudents
            .filter(s => !isStudentSent(s) && parseScore(s.latestScore) !== null)
            .map(s => `${s.file}::${s.rowIndex}`);
        setSelectedKeys(new Set(unsentKeys));
    }, [filteredStudents, isStudentSent]);

    const handleClearSelection = useCallback(() => {
        setSelectedKeys(new Set());
    }, []);

    const selectedSendableCount = useMemo(() => {
        if (selectedKeys.size === 0) return 0;
        return allStudents.filter(s => selectedKeys.has(`${s.file}::${s.rowIndex}`) && parseScore(s.latestScore) !== null).length;
    }, [selectedKeys, allStudents]);

    const handleSendSelected = useCallback(async () => {
        if (selectedKeys.size === 0) return;
        const selectedList = allStudents.filter(s => selectedKeys.has(`${s.file}::${s.rowIndex}`));
        const sendable = selectedList.filter(s => {
            const sc = parseScore(s.latestScore);
            return sc !== null && s.latestIdx >= 3 && s.latestHeader;
        });

        if (sendable.length === 0) {
            alert("None of the selected students have entered scores to send.");
            return;
        }

        const savedMethod = localStorage.getItem('quick_send_method');
        const method = savedMethod || window._aims_default_whatsapp_mode || 'desktop';
        const use_adb = method === 'adb' || method === 'adb_business';
        const adb_app = method === 'adb_business' ? 'com.whatsapp.w4b' : 'com.whatsapp';

        let queuedCount = 0;
        for (const s of sendable) {
            const parsed = parseColHeader(s.latestHeader);
            if (!parsed) continue;
            const isImp = parsed?.isImprovement;
            const studentMaxScore = (isImp && s.improvementMeta?.max_score !== undefined)
                ? s.improvementMeta.max_score
                : parsed.maxScore;
            const studentSubjects = (isImp && s.improvementMeta?.subjects)
                ? s.improvementMeta.subjects
                : parsed.subjects;

            const sendKey = `${s.file}::${s.rowIndex}::${s.latestIdx}`;
            const payload = {
                filename: s.file,
                student: s.name,
                col_index: s.latestIdx,
                date_str: parsed.date,
                subjects: studentSubjects || parsed.subjects,
                max_score: studentMaxScore || parsed.maxScore,
                resume_index: s.rowIndex + 1,
                limit_rows: 1,
                use_adb: use_adb,
                adb_app: adb_app,
                whatsapp_mode: use_adb ? 'adb' : 'desktop',
                use_sms: false,
                resend_mode: 'all',
            };

            window.sendQueue.enqueue({
                key: sendKey,
                label: s.name,
                subLabel: `${parsed.date} ${studentSubjects || parsed.subjects}`,
                payload,
            });
            queuedCount++;
        }

        setSelectedKeys(new Set());
    }, [selectedKeys, allStudents]);

    // --- Action Handlers ---
    const handleCreateClass = async () => {
        if (!newClassName.trim()) return;
        setCreatingClass(true);
        try {
            const res = await api.createClass(newClassName);
            if (res.success) {
                setCreateClassOpen(false);
                if (onRefreshFiles) await onRefreshFiles();
                setSelectedFiles(prev => [...prev, res.filename]);
            } else {
                alert(res.error || "Failed to create class");
            }
        } finally {
            setCreatingClass(false);
        }
    };

    const handleAddStudent = async () => {
        if (!addStudentName.trim() || !addStudentClass) return;
        setAddingStudent(true);
        const joinedPhones = addStudentPhones.map(p => p.trim()).filter(Boolean).join(',');
        try {
            const res = await api.addStudent(addStudentClass, addStudentName, joinedPhones);
            if (res.success) {
                setAddStudentOpen(false);
                setFilesData(prev => {
                    const classData = prev[addStudentClass] || { headers: ["Sl No", "NAME", "PARENT'S NO (WHATSAPP)"], rows: [] };
                    const newRow = [String(classData.rows.length + 1), addStudentName, joinedPhones];
                    while (newRow.length < classData.headers.length) newRow.push('');
                    return {
                        ...prev,
                        [addStudentClass]: {
                            ...classData,
                            rows: [...classData.rows, newRow]
                        }
                    };
                });
            } else {
                alert(res.error || "Failed to add student");
            }
        } finally {
            setAddingStudent(false);
        }
    };

    const handleAddExam = async () => {
        if (!examDate.trim() || !examSubjects.trim() || !examClass || examClass.length === 0) return;
        if (!answerKeyParseResult.valid || !answerKeyParseResult.parsed) {
            alert(answerKeyParseResult.error || 'Please paste a valid Answer Key JSON first.');
            return;
        }
        setAddingExam(true);
        try {
            let subjectMaxScores = null;
            if (examType === 'IMPROVEMENT DAILY EXAMS') {
                subjectMaxScores = {};
                selectedImpSubjects.forEach(s => {
                    subjectMaxScores[s] = parseFloat(impSubjectScores[s]) || 0;
                });
            }
            const results = await api.addExamColumn(
                examClass,
                examDate,
                examSubjects,
                examMaxScore,
                examType,
                subjectMaxScores,
                answerKeyParseResult.parsed
            );
            const failed = results.filter(r => !r.success);
            if (failed.length === 0) {
                setAddExamOpen(false);
                setAnswerKeyJsonText('');
                onRefreshFiles && onRefreshFiles();
                window.dispatchEvent(new CustomEvent('aims:exams-updated', { detail: { action: 'add', files: examClass, date: examDate, subjects: examSubjects } }));
                // Reload affected files to get fresh headers and improvement metadata
                examClass.forEach(file => {
                    api.getCSVData(file).then(res => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: res.headers || [],
                                rows: res.rows || [],
                                improvementMetadata: res.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
            } else {
                const errors = failed.map(f => `${f.file}: ${f.error || 'Failed'}`).join('\n');
                alert("Failed to add exam column for some classes:\n" + errors);
            }
        } finally {
            setAddingExam(false);
        }
    };

    const handleEditExam = async () => {
        if (!editExamDate.trim() || !editExamSubjects.trim()) return;
        setUpdatingExam(true);
        try {
            let subjectMaxScores = null;
            if (editExamType === 'IMPROVEMENT DAILY EXAMS') {
                subjectMaxScores = {};
                editSelectedImpSubjects.forEach(s => {
                    subjectMaxScores[s] = parseFloat(editImpSubjectScores[s]) || 0;
                });
            }
            const res = await api.updateExamHeader({
                files: selectedFiles,
                old_header: effectiveExamHeader,
                date: editExamDate,
                subjects: editExamSubjects,
                max_score: editExamMaxScore,
                exam_type: editExamType,
                subject_max_scores: subjectMaxScores,
                answer_key_json: editAkParseResult.valid ? editAkParseResult.parsed : undefined
            });
            if (res.success) {
                if (editAkParseResult.valid && !res.has_answer_key_json) {
                    alert("Exam header updated, but the Answer Key JSON was NOT saved because the running backend server hasn't been restarted yet. Please restart the server and save again.");
                }
                setEditExamOpen(false);
                onRefreshFiles && onRefreshFiles();
                window.dispatchEvent(new CustomEvent('aims:exams-updated', { detail: { action: 'edit', old_header: effectiveExamHeader, new_header: res.new_header } }));
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
                if (viewExam !== 'latest') {
                    setViewExam(res.new_header);
                }
            } else {
                alert(res.error || "Failed to update exam info");
            }
        } finally {
            setUpdatingExam(false);
        }
    };

    const handleDeleteExam = async () => {
        if (!effectiveExamHeader) return;
        if (!confirm(`Are you sure you want to delete this exam: "${effectiveExamHeader}"? This will permanently delete it from all selected classes in both local files and Firestore.`)) {
            return;
        }
        setUpdatingExam(true);
        try {
            const res = await api.deleteExam({
                files: selectedFiles,
                header: effectiveExamHeader
            });
            if (res.success) {
                if (editAkParseResult.valid && !res.has_answer_key_json) {
                    alert("Exam header updated, but the Answer Key JSON was NOT saved because the running backend server hasn't been restarted yet. Please restart the server and save again.");
                }
                setEditExamOpen(false);
                onRefreshFiles && onRefreshFiles();
                window.dispatchEvent(new CustomEvent('aims:exams-updated', { detail: { action: 'delete', header: effectiveExamHeader } }));
                selectedFiles.forEach(file => {
                    api.getCSVData(file).then(r => {
                        setFilesData(prev => ({
                            ...prev,
                            [file]: {
                                loading: false,
                                headers: r.headers || [],
                                rows: r.rows || [],
                                improvementMetadata: r.improvement_metadata || { configs: {}, student_scores_meta: {} }
                            }
                        }));
                    });
                });
                setViewExam('latest');
            } else {
                alert(res.error || "Failed to delete exam");
            }
        } finally {
            setUpdatingExam(false);
        }
    };

    const handleQuickScoreSave = async (student, newScore, isFromAdaptive = false, questions = undefined) => {
        const trimmed = (newScore || '').trim();
        const hasValidScore = trimmed !== '';
        if (!isFromAdaptive && hasValidScore) {
            registerActivity();
            const now = Date.now();
            setEntryTimestamps(prev => [...prev, now]);
            setSessionCompletedPapers(prev => prev + 1);
            setSessionHistory(prev => [
                {
                    paperNum: prev.length + 1,
                    studentName: student.name,
                    file: student.file.replace(/\.csv$/i, ''),
                    scores: [trimmed],
                    total: trimmed,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                },
                ...prev
            ]);
        }
        const newRow = [...student.row];
        while (newRow.length <= student.latestIdx) newRow.push('');
        newRow[student.latestIdx] = newScore;
        const res = await api.updateCSVRow({
            file: student.file, row_index: student.rowIndex, row: newRow,
            old_row: student.row, headers: filesData[student.file].headers, questions
        });
        if (res && (res.error || res.success === false)) {
            alert(`The mark for ${student.name} was not saved. ${res.error || ''}`);
            return;
        }
        setFilesData(prev => ({
            ...prev,
            [student.file]: {
                ...prev[student.file],
                rows: prev[student.file].rows.map((r, i) => i === student.rowIndex ? newRow : r),
            },
        }));
    };

    const handleFullRowSave = (file, rowIndex, newRow) => {
        setFilesData(prev => ({
            ...prev,
            [file]: { ...prev[file], rows: prev[file].rows.map((r, i) => i === rowIndex ? newRow : r) },
        }));
    };

    const printRetests = () => {
        const retests = [];
        for (const s of allStudents) {
            if (s.latestIdx < 0) continue;
            const parsed = parseColHeader(s.latestHeader);
            if (!parsed) continue;
            const sc = parseScore(s.latestScore);
            if (sc === null) continue;
            const pct = parsed.maxScore > 0 ? (sc / parsed.maxScore) * 100 : 0;
            if (pct < 53) {
                retests.push({
                    classLabel: s.file.replace(/\.csv$/i, ''),
                    name: s.name,
                    phone: s.phone,
                    dateLabel: `${parsed.date} ${parsed.subjects}`,
                    scoreText: String(s.latestScore).trim(),
                    maxScore: parsed.maxScore,
                    pct,
                });
            }
        }
        retests.sort((a, b) => a.classLabel.localeCompare(b.classLabel) || a.pct - b.pct);
        const html = buildRetestPrintHTML(retests);
        const w = window.open('', '_blank', 'width=900,height=700');
        if (!w) { alert('Pop-up blocked — please allow pop-ups for this site.'); return; }
        w.document.open(); w.document.write(html); w.document.close();
    };

    const printMissing = async () => {
        const report = window.open('', '_blank', 'width=900,height=700');
        if (!report) {
            alert('Please allow pop-ups to open the missing scores report.');
            return;
        }
        report.document.title = 'Missing Exam Scores';
        report.document.body.textContent = 'Loading exam-day attendance and scores…';

        try {
            const batches = [...new Set(selectedFiles.map(file => parseFileInfo(file).baseClass))];
            const scoreFiles = await Promise.all(selectedFiles.map(file => api.getCSVData(file)));
            if (report.closed) return;
            const batchData = new Map(batches.map(batch => [batch, { known: new Set(), exams: new Map() }]));

            selectedFiles.forEach((file, index) => {
                const { headers, rows, attendance_matches: matches, improvement_metadata: metadata, error } = scoreFiles[index];
                if (error) throw new Error(error);
                const batch = batchData.get(parseFileInfo(file).baseClass);
                const examIndex = viewExam === 'latest' ? findLatestExamIdx(headers) : headers.indexOf(viewExam);
                const exam = examIndex >= 3 ? headers[examIndex] : '';
                const parsed = parseColHeader(exam);
                if (parsed && !batch.exams.has(exam)) {
                    const day = parseDate(parsed.date);
                    const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
                        .map(part => String(part).padStart(2, '0')).join('-');
                    batch.exams.set(exam, { date, isImprovement: parsed.isImprovement, entered: new Set(), eligible: new Set() });
                }
                const examData = batch.exams.get(exam);
                rows.forEach((row, rowIndex) => {
                    const enroll = String(matches[rowIndex]?.enroll_number ?? '').trim();
                    if (!enroll) return;
                    batch.known.add(enroll);
                    if (!examData) return;
                    if (parseScore(row[examIndex]) !== null) examData.entered.add(enroll);
                    const improvement = metadata?.student_scores_meta?.[String(row[1] ?? '').trim()]?.[exam];
                    if (!examData.isImprovement || (improvement?.is_registered && improvement.max_score > 0)) {
                        examData.eligible.add(enroll);
                    }
                });
            });

            const dates = [...new Set([...batchData.values()].flatMap(batch => [...batch.exams.values()].map(exam => exam.date)))];
            const attendanceByDate = new Map(await Promise.all(dates.map(async date => {
                const sheet = await api.getAttendanceSheet(date, batches);
                if (!sheet.success || sheet.date !== date || !Array.isArray(sheet.attendance)) {
                    throw new Error(`Could not load attendance for ${date}.`);
                }
                return [date, sheet.attendance.filter(student => Number(student.punch_count) > 0)];
            })));
            if (report.closed) return;

            const wholeBatch = selectedCategories.length === 0 || selectedCategories.includes('ALL');
            const missing = [];
            for (const [batch, data] of batchData) {
                for (const [exam, examData] of data.exams) {
                    for (const student of attendanceByDate.get(examData.date)) {
                        const enroll = String(student.enroll_number ?? '').trim();
                        if (student.department !== batch || !enroll || examData.entered.has(enroll)) continue;
                        if (examData.eligible.has(enroll) || (wholeBatch && !examData.isImprovement && !data.known.has(enroll))) {
                            missing.push([batch, enroll, student.name, exam]);
                        }
                    }
                }
            }
            missing.sort((a, b) => a[0].localeCompare(b[0]) || a[2].localeCompare(b[2]) || a[1].localeCompare(b[1], undefined, { numeric: true }));

            const doc = report.document;
            doc.body.innerHTML = `<style>
                @page { size: A4; margin: 12mm; }
                body { font: 13px system-ui, sans-serif; color: #111; }
                table { width: 100%; border-collapse: collapse; }
                th, td { padding: 6px 8px; border-bottom: 1px solid #ddd; text-align: left; }
                th { background: #f4f4f4; }
                tr { break-inside: avoid; }
                @media print { button { display: none; } }
            </style>
            <button type="button">Print</button>
            <h1>Missing Exam Scores</h1>
            <p></p>
            <table><thead><tr><th>#</th><th>Class</th><th>Admission No.</th><th>Student</th><th>Exam</th></tr></thead></table>`;
            doc.querySelector('button').onclick = () => report.print();
            doc.querySelector('p').textContent = dates.length > 0
                ? `${missing.length} missing score${missing.length === 1 ? '' : 's'} for students present on the exam date · ${batches.join(', ')}`
                : 'No exam column found for the selected classes.';
            const tbody = doc.querySelector('table').createTBody();
            missing.forEach((student, index) => {
                const row = tbody.insertRow();
                [index + 1, ...student].forEach(value => { row.insertCell().textContent = value; });
            });
        } catch (error) {
            if (!report.closed) report.document.body.textContent = `Could not load missing scores. ${error.message}`;
        }
    };

    const tierBtnSx = (active, color) => ({
        textTransform: 'none', fontSize: 12, fontWeight: 700, py: 0.4, px: { xs: 0.9, lg: 1.5 }, minWidth: 0,
        borderRadius: '6px',
        bgcolor: active ? `${color}1a` : 'transparent',
        color: active ? color : 'text.secondary',
        border: `1px solid ${active ? `${color}66` : 'rgba(0,0,0,0.1)'}`,
        '&:hover': { bgcolor: `${color}14` },
    });

    // --- Adaptive Valuation Mode logic & calculations ---
    const activeStudent = useMemo(() => {
        if (!filteredStudents || filteredStudents.length === 0) return null;
        if (activeStudentKey) {
            const found = filteredStudents.find(s => `${s.file}::${s.rowIndex}` === activeStudentKey);
            if (found) return found;
        }
        const firstPending = filteredStudents.find(s => !s.latestScore || String(s.latestScore).trim() === '');
        return firstPending || filteredStudents[0];
    }, [filteredStudents, activeStudentKey]);

    // Each class can have another exam, so this follows the exam of the student being marked.
    const examOf = (s) => `${s.latestHeader}::${s.file.replace(/\.csv$/i, '').split('_')[0].toUpperCase()}`;
    const gradedExam = examOf(activeStudent || { latestHeader: effectiveExamHeader, file: selectedFiles[0] || '' });
    const [gradedHeader, gradedBase] = gradedExam.split('::');
    const gradedFile = activeStudent ? activeStudent.file : '';
    const questionWise = questionWiseExams.includes(gradedExam);

    useEffect(() => {
        if (!questionWise || !gradedFile) return undefined;
        const exam = `${gradedFile}|${gradedHeader}`;
        let ended = false;
        const load = () => api.getQuestionMarks(gradedFile, gradedHeader)
            .then(res => { if (!ended && res?.success) setQuestionMarks({ exam, names: res.students }); }).catch(() => {});
        const changed = (e) => {
            const { files, scope } = e.detail || {};
            if (files ? files.includes('question_marks.json') : scope === 'question_marks') load();
        };
        load();
        window.addEventListener('aims:rtdb-updated', changed);
        return () => { ended = true; window.removeEventListener('aims:rtdb-updated', changed); };
    }, [questionWise, gradedHeader, gradedFile]);

    const activeStudentIndex = useMemo(() => {
        if (!activeStudent || !filteredStudents) return -1;
        return filteredStudents.findIndex(s => `${s.file}::${s.rowIndex}` === `${activeStudent.file}::${activeStudent.rowIndex}`);
    }, [filteredStudents, activeStudent]);

    const activeMaxScore = useMemo(() => {
        if (!activeStudent) return 0;
        const parsed = activeStudent.latestHeader ? parseColHeader(activeStudent.latestHeader) : null;
        const isImp = parsed?.isImprovement;
        return (isImp && activeStudent.improvementMeta && activeStudent.improvementMeta.max_score !== undefined)
            ? activeStudent.improvementMeta.max_score
            : (parsed ? parsed.maxScore : 0);
    }, [activeStudent]);

    const currentTotal = useMemo(() => {
        if (currentScores.length === 0) return 0;
        const s = currentScores.reduce((sum, v) => sum + v, 0);
        return Math.round(s * 10) / 10;
    }, [currentScores]);

    const currentPct = useMemo(() => {
        if (activeMaxScore <= 0) return 0;
        return (currentTotal / activeMaxScore) * 100;
    }, [currentTotal, activeMaxScore]);

    const currentTier = useMemo(() => {
        return tierFor(currentPct, currentScores.length > 0);
    }, [currentPct, currentScores.length]);

    // Marks restored into the cockpit when re-opening an already-graded paper.
    // Used to avoid re-saving (and double-counting speed stats) if nothing changed.
    const restoredScoresRef = useRef(null);

    const getRestoredScores = useCallback((student) => {
        if (!student) return [];
        const raw = student.latestScore !== undefined && student.latestScore !== null ? String(student.latestScore).trim() : '';
        if (raw === '') return [];
        const total = parseFloat(raw);
        if (isNaN(total)) return []; // Absent ('A') or non-numeric — nothing to restore
        // Prefer the per-mark breakdown from this session if it still adds up to the stored total
        const fileLabel = student.file.replace(/\.csv$/i, '');
        const hist = sessionHistory.find(h => h.studentName === student.name && h.file === fileLabel);
        if (hist && Array.isArray(hist.scores)) {
            const nums = hist.scores.map(v => parseFloat(v));
            if (nums.length > 0 && nums.every(n => !isNaN(n))) {
                const sum = Math.round(nums.reduce((a, b) => a + b, 0) * 10) / 10;
                if (sum === Math.round(total * 10) / 10) return nums;
            }
        }
        return [total];
    }, [sessionHistory]);

    const selectStudentForGrading = useCallback((student) => {
        if (!student) return;
        setActiveStudentKey(`${student.file}::${student.rowIndex}`);
        const saved = savedQuestionsRef.current(student);
        waitForSavedRef.current = saved ? '' : `${student.file}::${student.rowIndex}`;
        if (saved) {
            restoredScoresRef.current = saved.marks;
            currentScoresRef.current = saved.marks;
            setApSetKey(saved.set);
            setCurrentScores(saved.marks);
            setApQuestionScores({ ...saved.marks });
            setApQuestionIdx(0);
            return;
        }
        const restored = getRestoredScores(student);
        restoredScoresRef.current = restored.length > 0 ? restored : null;
        setCurrentScores(restored);
        setApQuestionScores({});
        setApQuestionIdx(0);
    }, [getRestoredScores]);

    // --- Adaptive+ Answer Key JSON loading & helpers ---
    const apSets = useMemo(() => {
        const ak = apAnswerKeyData?.answer_key;
        if (!ak || typeof ak !== 'object' || apAnswerKeyData.exam !== gradedExam) return [];
        if (ak.sets && typeof ak.sets === 'object' && !Array.isArray(ak.sets)) {
            const entries = Object.entries(ak.sets).filter(([, v]) => v && Array.isArray(v.questions) && v.questions.length > 0);
            if (entries.length > 0) {
                return entries.map(([label, val], idx) => {
                    const m = label.match(/\b([A-Z])\b$/i) || label.match(/set\s*([A-Z0-9]+)/i);
                    const key = (m ? m[1] : String.fromCharCode(65 + idx)).toUpperCase();
                    return { key, label, questions: val.questions };
                });
            }
        }
        if (Array.isArray(ak.questions) && ak.questions.length > 0) {
            return [{ key: 'A', label: 'Set A', questions: ak.questions }];
        }
        return [];
    }, [apAnswerKeyData, gradedExam]);

    const apActiveSet = useMemo(() => {
        if (apSets.length === 0) return null;
        return apSets.find(s => s.key === apSetKey) || apSets[0];
    }, [apSets, apSetKey]);

    const apActiveQuestions = useMemo(() => apActiveSet ? apActiveSet.questions : [], [apActiveSet]);

    const getQuestionMaxMarks = useCallback((q) => {
        if (!q || typeof q !== 'object') return 1;
        const m = q.marks ?? q.max_marks ?? q.score;
        if (m !== undefined && m !== null && String(m).trim() !== '' && !isNaN(Number(m))) {
            return Number(m);
        }
        return 1;
    }, []);

    // Group consecutive 1-mark questions of one section together into a single scoring step
    const apSteps = useMemo(() => {
        if (!apActiveQuestions || apActiveQuestions.length === 0) return [];
        // A new subject or section letter starts a section, which has its own question numbers.
        const sections = [];
        const sectionOf = apActiveQuestions.map((q, qi) => {
            const id = `${q?.section || ''}|${q?.subject || ''}`;
            if (!sections.length || sections[sections.length - 1].id !== id) {
                sections.push({ id, first: qi, title: [q?.section, q?.subject].filter(Boolean).join(' · ') });
            }
            return sections.length - 1;
        });
        const numberOf = (qi) => apActiveQuestions[qi].q_no || String(qi - sections[sectionOf[qi]].first + 1);
        const steps = [];
        let i = 0;
        while (i < apActiveQuestions.length) {
            const q = apActiveQuestions[i];
            const m = getQuestionMaxMarks(q);
            if (m === 1 && !questionWise) {
                const start = i;
                while (i < apActiveQuestions.length && sectionOf[i] === sectionOf[start] && getQuestionMaxMarks(apActiveQuestions[i]) === 1) {
                    i++;
                }
                const groupQs = apActiveQuestions.slice(start, i);
                if (groupQs.length >= 2) {
                    const firstLabel = numberOf(start);
                    const lastLabel = numberOf(i - 1);
                    steps.push({
                        isGroup: true,
                        label: `Q${firstLabel}–Q${lastLabel}`,
                        questions: groupQs,
                        startNum: start + 1,
                        endNum: i,
                        maxMarks: groupQs.length
                    });
                } else {
                    steps.push({
                        isGroup: false,
                        label: `Q${numberOf(start)}`,
                        questions: [q],
                        startNum: start + 1,
                        endNum: start + 1,
                        maxMarks: 1
                    });
                }
            } else {
                steps.push({
                    isGroup: false,
                    label: `Q${numberOf(i)}`,
                    questions: [q],
                    startNum: i + 1,
                    endNum: i + 1,
                    maxMarks: m
                });
                i++;
            }
        }
        steps.forEach(st => {
            st.section = sectionOf[st.startNum - 1];
            st.sectionTitle = sections.length > 1 ? sections[st.section].title : '';
        });
        return steps;
    }, [apActiveQuestions, getQuestionMaxMarks, questionWise]);

    // The saved marks of every question, as long as they still add up to the student's total.
    savedQuestionsRef.current = (student) => {
        if (!questionWise || questionMarks.exam !== `${student.file}|${student.latestHeader}`) return null;
        const saved = questionMarks.names[student.name.trim().toUpperCase()];
        const set = saved && apSets.find(s => s.key === saved.set);
        if (!set || set.questions.length !== saved.marks.length) return null;
        const total = saved.marks.reduce((sum, m) => sum + m, 0);
        return Math.abs(total - parseFloat(student.latestScore)) < 0.05 ? saved : null;
    };

    const findStepIndexByQNum = useCallback((qNum) => {
        if (!apSteps.length) return 0;
        // With several sections, a typed number means that question in the section being marked.
        if (apSteps[apSteps.length - 1].section > 0) {
            const here = apSteps[Math.min(apQuestionIdx, apSteps.length - 1)].section;
            const inSection = apSteps.findIndex(st => st.section === here
                && st.questions.some((q, k) => (parseInt(q.q_no, 10) || (st.startNum + k - apSteps.find(s => s.section === here).startNum + 1)) === qNum));
            if (inSection !== -1) return inSection;
        }
        const found = apSteps.findIndex(st => qNum >= st.startNum && qNum <= st.endNum);
        if (found !== -1) return found;
        return Math.min(apSteps.length - 1, Math.max(0, qNum - 1));
    }, [apSteps, apQuestionIdx]);

    const avgEntries = useMemo(() => {
        if (sessionHistory.length > 0) {
            const total = sessionHistory.reduce((sum, p) => sum + (p.scores?.length || 1), 0);
            return Math.max(1, total / sessionHistory.length);
        }
        if (currentScores.length > 0) return Math.max(1, currentScores.length);
        return 4.0;
    }, [sessionHistory, currentScores.length]);

    // Unified Adaptive Mode: automatically uses Adaptive+ when an Answer Key JSON is present
    const adaptivePlusMode = adaptiveMode && apSteps.length > 0;

    // Keep Speedometer & Adaptive+ Answer Key JSON synced
    useEffect(() => {
        if (!adaptiveMode || !gradedHeader) {
            if (!adaptiveMode) setApAnswerKeyData(null);
            return;
        }
        let cancelled = false;
        setApLoading(true);
        api.getAnswerKeyJson(gradedHeader, gradedBase).then(res => {
            if (cancelled) return;
            if (res?.success && res.answer_key) {
                setApAnswerKeyData({ ...res, exam: gradedExam });
                setApQuestionIdx(0);
                setApQuestionScores({});
                if (res.answer_key.sets && typeof res.answer_key.sets === 'object') {
                    const firstKey = Object.keys(res.answer_key.sets)[0] || 'A';
                    const m = firstKey.match(/\b([A-Z])\b$/i) || firstKey.match(/set\s*([A-Z0-9]+)/i);
                    setApSetKey((m ? m[1] : 'A').toUpperCase());
                } else {
                    setApSetKey('A');
                }
            } else {
                setApAnswerKeyData(null);
            }
        }).catch(() => {
            if (!cancelled) setApAnswerKeyData(null);
        }).finally(() => {
            if (!cancelled) setApLoading(false);
        });
        return () => { cancelled = true; };
    }, [adaptiveMode, gradedExam]);

    // The marks of the questions can arrive after the student was opened.
    useEffect(() => {
        if (activeStudent && waitForSavedRef.current === `${activeStudent.file}::${activeStudent.rowIndex}` && currentScores.length <= 1 && Object.keys(apQuestionScores).length === 0 && savedQuestionsRef.current(activeStudent)) {
            selectStudentForGrading(activeStudent);
        }
    }, [apSets, questionMarks, activeStudentKey]);

    useEffect(() => {
        if (!adaptiveMode && !adaptivePlusMode && !showSpeed) return;

        const interval = setInterval(() => {
            const now = Date.now();

            if (isRunningRef.current && lastActivityTimeRef.current && (now - lastActivityTimeRef.current > 90000)) {
                isRunningRef.current = false;
                setTimerStatus('Paused (Idle)');
            }

            if (isRunningRef.current) {
                setSessionActiveSecs(prev => prev + 1);
                setTimerStatus('Grading...');
            }

            const oneMinAgo = now - 60000;
            let currentLivePph = 0;
            setEntryTimestamps(prev => {
                const filtered = prev.filter(t => t >= oneMinAgo);
                const currentEpm = filtered.length;
                if (currentEpm > 0 && avgEntries > 0) {
                    currentLivePph = (currentEpm * 60) / avgEntries;
                }
                return filtered;
            });

            setPaceHistory(prev => [...prev.slice(1), Math.round(currentLivePph * 10) / 10]);
        }, 1000);

        return () => clearInterval(interval);
    }, [adaptiveMode, adaptivePlusMode, showSpeed, avgEntries]);

    const timerDisplay = useMemo(() => {
        const hrs = Math.floor(sessionActiveSecs / 3600);
        const mins = Math.floor((sessionActiveSecs % 3600) / 60);
        const secs = sessionActiveSecs % 60;
        if (hrs > 0) {
            return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }, [sessionActiveSecs]);

    const epm = useMemo(() => {
        const oneMinAgo = Date.now() - 60000;
        return entryTimestamps.filter(t => t >= oneMinAgo).length;
    }, [entryTimestamps]);

    // Realtime Papers Per Hour based on live entries/min and average entries per paper
    const realtimePph = useMemo(() => {
        if (epm > 0 && avgEntries > 0) {
            return ((epm * 60) / avgEntries).toFixed(1);
        }
        return "0.0";
    }, [epm, avgEntries]);

    const sessionPph = useMemo(() => {
        if (sessionActiveSecs >= 10 && sessionCompletedPapers > 0) {
            return (sessionCompletedPapers / (sessionActiveSecs / 3600)).toFixed(1);
        }
        return "0.0";
    }, [sessionActiveSecs, sessionCompletedPapers]);

    const peakPph = useMemo(() => {
        const mx = Math.max(0, ...paceHistory);
        return mx > 0 ? mx.toFixed(1) : "0.0";
    }, [paceHistory]);

    const handleAddScore = useCallback((score) => {
        registerActivity();
        const now = Date.now();
        setEntryTimestamps(prev => {
            const updated = [...prev.filter(t => t >= now - 60000), now];
            const currentEpm = updated.length;
            const currentLivePph = avgEntries > 0 ? (currentEpm * 60) / avgEntries : 0;
            setPaceHistory(ph => [...ph.slice(1), Math.round(currentLivePph * 10) / 10]);
            return updated;
        });
        setCurrentScores(prev => [...prev, score]);
        setIsBumping(true);
        setTimeout(() => setIsBumping(false), 90);
    }, [registerActivity, avgEntries]);

    const scoreCurrentQuestionAndAdvance = useCallback((scoreVal, targetIdxOverride = null) => {
        if (!apSteps.length) return;
        const idx = targetIdxOverride !== null ? targetIdxOverride : apQuestionIdx;
        if (idx < 0 || idx >= apSteps.length) return;
        registerActivity();
        const now = Date.now();
        setEntryTimestamps(prev => {
            const updated = [...prev.filter(t => t >= now - 60000), now];
            const currentEpm = updated.length;
            const currentLivePph = avgEntries > 0 ? (currentEpm * 60) / avgEntries : 0;
            setPaceHistory(ph => [...ph.slice(1), Math.round(currentLivePph * 10) / 10]);
            return updated;
        });
        setApQuestionScores(prev => {
            const nextMap = { ...prev, [idx]: scoreVal };
            const ordered = [];
            for (let i = 0; i < apSteps.length; i++) {
                if (nextMap[i] !== undefined) ordered.push(nextMap[i]);
            }
            restoredScoresRef.current = null;
            currentScoresRef.current = ordered;
            setCurrentScores(ordered);
            return nextMap;
        });
        setApQuestionIdx((idx + 1) % apSteps.length);
        setIsBumping(true);
        setTimeout(() => setIsBumping(false), 90);
    }, [apSteps, apQuestionIdx, registerActivity, avgEntries]);

    const handleUndoScore = useCallback(() => {
        registerActivity();
        if (adaptivePlusMode && apSteps.length > 0) {
            const targetIdx = apQuestionIdx > 0 ? apQuestionIdx - 1 : 0;
            setApQuestionScores(prev => {
                const nextMap = { ...prev };
                delete nextMap[targetIdx];
                const ordered = [];
                for (let i = 0; i < apSteps.length; i++) {
                    if (nextMap[i] !== undefined) ordered.push(nextMap[i]);
                }
                currentScoresRef.current = ordered;
                setCurrentScores(ordered);
                return nextMap;
            });
            setApQuestionIdx(targetIdx);
        } else {
            setCurrentScores(prev => (prev.length > 0 ? prev.slice(0, -1) : prev));
            setEntryTimestamps(prev => (prev.length > 0 ? prev.slice(0, -1) : prev));
        }
        setIsBumping(true);
        setTimeout(() => setIsBumping(false), 90);
    }, [registerActivity, adaptivePlusMode, apSteps, apQuestionIdx]);

    const handleRemoveScoreAtIndex = useCallback((idxToRemove) => {
        registerActivity();
        setCurrentScores(prev => prev.filter((_, idx) => idx !== idxToRemove));
        setIsBumping(true);
        setTimeout(() => setIsBumping(false), 90);
    }, [registerActivity]);

    const handleResetCurrentScores = useCallback(() => {
        setCurrentScores([]);
        setApQuestionScores({});
        setApQuestionIdx(0);
    }, []);

    const handleResetSpeed = useCallback(() => {
        setSessionActiveSecs(0);
        setSessionCompletedPapers(0);
        setEntryTimestamps([]);
        setPaceHistory(Array(25).fill(0));
        isRunningRef.current = false;
        setTimerStatus('Ready');
        setSessionHistory([]);
    }, []);

    const handleExportSessionCSV = useCallback(() => {
        if (sessionHistory.length === 0) {
            alert("No papers completed in this session yet.");
            return;
        }
        let csv = "Paper Number,Student Name,Class,Total,Marks Breakdown,Time\n";
        sessionHistory.forEach((p) => {
            csv += `${p.paperNum},"${p.studentName || ''}","${p.file || ''}",${p.total},"${(p.scores || []).join('-')}",${p.timestamp || ''}\n`;
        });
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.setAttribute("href", url);
        a.setAttribute("download", `valuation_session_${new Date().toISOString().slice(0, 10)}.csv`);
        a.click();
    }, [sessionHistory]);

    const navigateStudentInGrid = useCallback((direction) => {
        if (!filteredStudents || filteredStudents.length === 0 || !activeStudent) return;
        const currentIndex = filteredStudents.findIndex(
            s => `${s.file}::${s.rowIndex}` === `${activeStudent.file}::${activeStudent.rowIndex}`
        );
        if (currentIndex === -1) return;

        let targetIndex = currentIndex;

        if (direction === 'left') {
            if (currentIndex > 0) targetIndex = currentIndex - 1;
        } else if (direction === 'right') {
            if (currentIndex < filteredStudents.length - 1) targetIndex = currentIndex + 1;
        } else if (direction === 'up' || direction === 'down') {
            const cleanFile = activeStudent.file.replace(/[^a-zA-Z0-9_-]/g, '_');
            const currentCard = document.getElementById(`student-card-${cleanFile}-${activeStudent.rowIndex}`);
            
            let cols = 1;
            if (currentCard && currentCard.parentElement) {
                const cards = Array.from(currentCard.parentElement.children).filter(c => c.id && c.id.startsWith('student-card-'));
                if (cards.length > 1) {
                    const firstTop = cards[0].offsetTop;
                    const cardsInRow = cards.filter(c => Math.abs(c.offsetTop - firstTop) < 12).length;
                    if (cardsInRow > 0) cols = cardsInRow;
                }
            }

            if (direction === 'up') {
                targetIndex = Math.max(0, currentIndex - cols);
            } else if (direction === 'down') {
                targetIndex = Math.min(filteredStudents.length - 1, currentIndex + cols);
            }
        }

        if (targetIndex !== currentIndex && targetIndex >= 0 && targetIndex < filteredStudents.length) {
            const nextStudent = filteredStudents[targetIndex];
            selectStudentForGrading(nextStudent);
            const cleanTargetFile = nextStudent.file.replace(/[^a-zA-Z0-9_-]/g, '_');
            const el = document.getElementById(`student-card-${cleanTargetFile}-${nextStudent.rowIndex}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [filteredStudents, activeStudent, selectStudentForGrading]);

    const advanceToNextStudent = useCallback(() => {
        navigateStudentInGrid('right');
    }, [navigateStudentInGrid]);

    const goToPrevStudent = useCallback(() => {
        navigateStudentInGrid('left');
    }, [navigateStudentInGrid]);

    const jumpToNextPending = useCallback(() => {
        if (!filteredStudents || filteredStudents.length === 0 || !activeStudent) return;
        const currentIndex = filteredStudents.findIndex(
            s => `${s.file}::${s.rowIndex}` === `${activeStudent.file}::${activeStudent.rowIndex}`
        );
        let nextPending = filteredStudents.slice(currentIndex + 1).find(
            s => !s.latestScore || String(s.latestScore).trim() === ''
        );
        if (!nextPending) {
            nextPending = filteredStudents.find(
                s => !s.latestScore || String(s.latestScore).trim() === ''
            );
        }
        if (nextPending) {
            selectStudentForGrading(nextPending);
            const cleanFile = nextPending.file.replace(/[^a-zA-Z0-9_-]/g, '_');
            const el = document.getElementById(`student-card-${cleanFile}-${nextPending.rowIndex}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
            alert("All students in this list have scores entered!");
        }
    }, [filteredStudents, activeStudent, selectStudentForGrading]);

    const handleSaveScore = useCallback(async () => {
        if (!activeStudent) return;

        // Re-opened an already graded paper and changed nothing — just go back to search
        const restored = restoredScoresRef.current;
        if (restored && restored.length === currentScores.length && restored.every((v, i) => v === currentScores[i])) {
            restoredScoresRef.current = null;
            setCurrentScores([]);
            focusSearch();
            return;
        }
        restoredScoresRef.current = null;

        let finalScore;
        const activeScoresList = (currentScores.length > 0) ? currentScores : currentScoresRef.current;
        if (activeScoresList.length > 0) {
            const sum = activeScoresList.reduce((acc, score) => acc + score, 0);
            finalScore = Math.round(sum * 10) / 10;
        } else if (activeStudent.latestScore !== undefined && activeStudent.latestScore !== null && String(activeStudent.latestScore).trim() !== '') {
            focusSearch();
            return;
        } else {
            alert("Please add at least one mark (1-6) or click Absent before saving.");
            return;
        }

        if (activeMaxScore > 0 && finalScore > activeMaxScore) {
            alert(`Error: Score (${finalScore}) cannot be greater than max score (${activeMaxScore}) for ${activeStudent.name}`);
            return;
        }

        // Every question gets a mark. One that was not marked counts 0, as in the total.
        const marks = apSteps.map((_, i) => apQuestionScores[i] ?? 0);
        const questions = questionWise && adaptivePlusMode && Object.keys(apQuestionScores).length > 0
            && Math.abs(marks.reduce((sum, m) => sum + m, 0) - finalScore) < 0.05
            ? { header: gradedHeader, set: apActiveSet.key, marks } : undefined;

        registerActivity();
        const searchValAtSaveStart = searchInputRef.current ? searchInputRef.current.value : '';
        try {
            await handleQuickScoreSave(activeStudent, String(finalScore), true, questions);

            if (enterSends && window.sendQueue) {
                const sendKey = `${activeStudent.file}::${activeStudent.rowIndex}::${activeStudent.latestIdx}`;
                const parsed = activeStudent.latestHeader ? parseColHeader(activeStudent.latestHeader) : null;
                const isImp = parsed?.isImprovement;
                const studentSubjects = (isImp && activeStudent.improvementMeta && activeStudent.improvementMeta.subjects)
                    ? activeStudent.improvementMeta.subjects
                    : (parsed ? parsed.subjects : '');
                const savedMethod = localStorage.getItem('quick_send_method');
                const method = savedMethod || window._aims_default_whatsapp_mode || 'desktop';
                const use_adb = method === 'adb' || method === 'adb_business';
                const adb_app = method === 'adb_business' ? 'com.whatsapp.w4b' : 'com.whatsapp';

                const payload = {
                    filename: activeStudent.file,
                    student: activeStudent.name,
                    col_index: activeStudent.latestIdx,
                    date_str: parsed ? parsed.date : '',
                    subjects: studentSubjects || (parsed ? parsed.subjects : ''),
                    max_score: activeMaxScore || (parsed ? parsed.maxScore : 0),
                    resume_index: activeStudent.rowIndex + 1,
                    limit_rows: 1,
                    use_adb: use_adb,
                    adb_app: adb_app,
                    whatsapp_mode: use_adb ? 'adb' : 'desktop',
                    use_sms: false,
                    resend_mode: 'all',
                };

                window.sendQueue.enqueue({
                    key: sendKey,
                    label: activeStudent.name,
                    subLabel: `${parsed ? parsed.date : ''} ${payload.subjects}`,
                    payload,
                });
            }

            setSessionHistory(prev => [
                {
                    paperNum: sessionCompletedPapers + 1,
                    studentName: activeStudent.name,
                    file: activeStudent.file.replace(/\.csv$/i, ''),
                    scores: [...currentScores],
                    total: finalScore,
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                },
                ...prev
            ]);
            setSessionCompletedPapers(prev => prev + 1);
            waitForSavedRef.current = '';
            currentScoresRef.current = [];
            setCurrentScores([]);
            setApQuestionScores({});
            setApQuestionIdx(0);

            // Focus on searchbar only if user hasn't already started typing a new search while saving
            const currentSearchVal = searchInputRef.current ? searchInputRef.current.value : '';
            if (currentSearchVal === searchValAtSaveStart) {
                focusSearch();
            }
        } catch (err) {
            alert("Failed to save score: " + (err.message || err.toString()));
        }
    }, [activeStudent, currentScores, activeMaxScore, registerActivity, handleQuickScoreSave, enterSends, sessionCompletedPapers, focusSearch,
        questionWise, adaptivePlusMode, apSteps, apQuestionScores, apActiveSet, gradedHeader]);

    const handleMarkAbsent = useCallback(async () => {
        if (!activeStudent) return;
        registerActivity();
        try {
            await handleQuickScoreSave(activeStudent, 'A', true);
            setSessionHistory(prev => [
                {
                    paperNum: sessionCompletedPapers + 1,
                    studentName: activeStudent.name,
                    file: activeStudent.file.replace(/\.csv$/i, ''),
                    scores: ['Absent'],
                    total: 'A',
                    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                },
                ...prev
            ]);
            setSessionCompletedPapers(prev => prev + 1);
            currentScoresRef.current = [];
            setCurrentScores([]);
            setApQuestionScores({});
            setApQuestionIdx(0);
            focusSearch();
        } catch (err) {
            alert("Failed to mark absent: " + (err.message || err.toString()));
        }
    }, [activeStudent, registerActivity, handleQuickScoreSave, sessionCompletedPapers, focusSearch]);

    useEffect(() => {
        if (!adaptiveMode && !adaptivePlusMode) return;

        const handleKeyDown = (e) => {
            // Track Alt key for standalone Alt = Save in Adaptive+
            if (adaptivePlusMode && e.key === 'Alt') {
                e.preventDefault();
                altUsedAsModifierRef.current = false;
                return;
            }
            if (adaptivePlusMode && e.altKey && e.key !== 'Alt') {
                altUsedAsModifierRef.current = true;
            }

            // Adaptive+ global Ctrl shortcuts (work even when focused on search bar!)
            if (adaptivePlusMode && e.ctrlKey && !e.altKey && !e.metaKey) {
                const lower = e.key.toLowerCase();
                // Ctrl + Set Letter (e.g. Ctrl+B -> Set B; Ctrl+A only if not selecting text in an input)
                const matchingSet = apSets.find(s => s.key.toLowerCase() === lower);
                const activeEl = document.activeElement;
                const isTextInput = activeEl && (activeEl.tagName.toLowerCase() === 'input' || activeEl.tagName.toLowerCase() === 'textarea');
                if (matchingSet && !(lower === 'a' && isTextInput && activeEl.value)) {
                    e.preventDefault();
                    setApSetKey(matchingSet.key);
                    if (apQuestionIdx >= matchingSet.questions.length) {
                        setApQuestionIdx(0);
                    }
                    return;
                }
                // Ctrl + Enter -> quick save immediately
                if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveScore();
                    return;
                }
            }

            if (e._aimsSearchHandled) return; // already handled by the search box
            const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
            if (activeTag === 'input' || activeTag === 'textarea' || document.activeElement?.isContentEditable) {
                return;
            }

            const shiftDigit = e.shiftKey ? digitFromKeyCode(e) : null;
            if (shiftDigit !== null) {
                e.preventDefault();
                shiftUsedForComposeRef.current = true;
                appendCompose(shiftDigit);
                return;
            }
            if (adaptivePlusMode && e.shiftKey && (e.key === '.' || e.key === '>' || e.code === 'Period' || e.code === 'NumpadDecimal')) {
                e.preventDefault();
                shiftUsedForComposeRef.current = true;
                if (!composeRef.current.includes('.')) appendCompose('.');
                return;
            }

            if (adaptivePlusMode && apSteps.length > 0) {
                // Plain digits (no Shift/Ctrl/Alt):
                // - On a 1-mark question group, numbers 1..maxMarks enter the score directly without Shift
                // - Otherwise (or if > maxMarks), jump to Question # (2 digits if pressed within 500ms)
                // Supports both main number keys and Numpad keys (even when NumLock is OFF)
                const apPlainDigit = (!e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey)
                    ? (/^[0-9]$/.test(e.key) ? e.key : digitFromKeyCode(e))
                    : null;
                if (apPlainDigit !== null) {
                    e.preventDefault();
                    if (qnoJumpTimerRef.current) clearTimeout(qnoJumpTimerRef.current);
                    const nextBuf = qnoJumpBufferRef.current + apPlainDigit;
                    const num = parseInt(nextBuf, 10);
                    const stepIdx = apQuestionIdx < apSteps.length ? apQuestionIdx : 0;
                    const curStep = apSteps[stepIdx];

                    if (curStep && curStep.isGroup && !isNaN(num) && num >= 1 && num <= curStep.maxMarks) {
                        if (num * 10 > curStep.maxMarks) {
                            qnoJumpBufferRef.current = '';
                            setQnoJumpBuffer('');
                            qnoJumpTimerRef.current = null;
                            scoreCurrentQuestionAndAdvance(num, stepIdx);
                        } else {
                            qnoJumpBufferRef.current = nextBuf;
                            setQnoJumpBuffer(nextBuf);
                            qnoJumpTimerRef.current = setTimeout(() => {
                                qnoJumpBufferRef.current = '';
                                setQnoJumpBuffer('');
                                qnoJumpTimerRef.current = null;
                                scoreCurrentQuestionAndAdvance(num, stepIdx);
                            }, 500);
                        }
                        return;
                    }

                    qnoJumpBufferRef.current = nextBuf;
                    setQnoJumpBuffer(nextBuf);
                    if (!isNaN(num) && num >= 1) {
                        setApQuestionIdx(findStepIndexByQNum(num));
                    }
                    qnoJumpTimerRef.current = setTimeout(() => {
                        qnoJumpBufferRef.current = '';
                        setQnoJumpBuffer('');
                        qnoJumpTimerRef.current = null;
                    }, 500);
                    return;
                }
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (qnoJumpTimerRef.current) {
                        clearTimeout(qnoJumpTimerRef.current);
                        qnoJumpTimerRef.current = null;
                    }
                    qnoJumpBufferRef.current = '';
                    setQnoJumpBuffer('');
                    const stepIdx = apQuestionIdx < apSteps.length ? apQuestionIdx : 0;
                    scoreCurrentQuestionAndAdvance(apSteps[stepIdx].maxMarks, stepIdx);
                    return;
                } else if (e.key === 'Tab') {
                    e.preventDefault();
                    scoreCurrentQuestionAndAdvance(0);
                    return;
                } else if (e.key === 'Backspace') {
                    e.preventDefault();
                    handleUndoScore();
                    return;
                } else if (e.key === 'Escape') {
                    e.preventDefault();
                    handleResetCurrentScores();
                    return;
                }
            }

            const plainDigit = (!e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey)
                ? (/^[0-9]$/.test(e.key) ? e.key : digitFromKeyCode(e))
                : null;
            if (plainDigit !== null && ['1', '2', '3', '4', '5', '6'].includes(plainDigit)) {
                e.preventDefault();
                handleAddScore(Number(plainDigit));
            } else if (plainDigit === '0') {
                e.preventDefault();
                handleAddScore(0);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveScore();
            } else if (e.key === 'Backspace') {
                e.preventDefault();
                handleUndoScore();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                handleResetCurrentScores();
            } else if (!adaptivePlusMode && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                handleMarkAbsent();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                navigateStudentInGrid('left');
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                navigateStudentInGrid('right');
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                navigateStudentInGrid('up');
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                navigateStudentInGrid('down');
            }
        };

        const handleKeyUp = (e) => {
            if (adaptivePlusMode && e.key === 'Alt') {
                e.preventDefault();
                if (!altUsedAsModifierRef.current) {
                    handleSaveScore();
                }
                altUsedAsModifierRef.current = false;
                return;
            }
            if (e.key !== 'Shift') return;

            if (composeRef.current !== '') {
                const val = Number(composeRef.current);
                composeRef.current = '';
                setComposeBuffer('');
                shiftUsedForComposeRef.current = false;
                lastShiftTapRef.current = 0;
                if (!isNaN(val)) {
                    if (adaptivePlusMode && apActiveQuestions.length > 0) {
                        scoreCurrentQuestionAndAdvance(val);
                    } else {
                        handleAddScore(val);
                    }
                }
                return;
            }

            // Double-tap Shift => 0 for current question in Adaptive+
            if (adaptivePlusMode && apActiveQuestions.length > 0 && !shiftUsedForComposeRef.current) {
                const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
                if (activeTag !== 'input' && activeTag !== 'textarea') {
                    const now = Date.now();
                    if (now - lastShiftTapRef.current <= 380) {
                        lastShiftTapRef.current = 0;
                        scoreCurrentQuestionAndAdvance(0);
                    } else {
                        lastShiftTapRef.current = now;
                    }
                }
            }
            shiftUsedForComposeRef.current = false;
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [adaptiveMode, adaptivePlusMode, apSets, apSteps, apActiveQuestions, apQuestionIdx, findStepIndexByQNum, scoreCurrentQuestionAndAdvance, handleAddScore, handleSaveScore, handleUndoScore, handleResetCurrentScores, handleMarkAbsent, navigateStudentInGrid]);

    // Keep the active (grading) card in view whenever it changes
    useEffect(() => {
        if ((!adaptiveMode && !adaptivePlusMode) || !activeStudent) return;
        const cleanFile = activeStudent.file.replace(/[^a-zA-Z0-9_-]/g, '_');
        const el = document.getElementById(`student-card-${cleanFile}-${activeStudent.rowIndex}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [adaptiveMode, adaptivePlusMode, activeStudent && activeStudent.file, activeStudent && activeStudent.rowIndex]);

    // Auto-scroll down so the full Adaptive+ Answer Key panel is visible
    useEffect(() => {
        if (!adaptivePlusMode || !activeStudent) return;
        const t = setTimeout(() => {
            const panel = apPanelRef.current;
            if (!panel) return;
            panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            const rect = panel.getBoundingClientRect();
            const vh = window.innerHeight || document.documentElement.clientHeight;
            if (rect.bottom > vh - 12) {
                window.scrollBy({ top: rect.bottom - vh + 16, behavior: 'smooth' });
            }
        }, 80);
        return () => clearTimeout(t);
    }, [adaptivePlusMode, activeStudent && activeStudent.file, activeStudent && activeStudent.rowIndex, apQuestionIdx, apSetKey]);

    // Auto-focus grading cockpit in Adaptive+ after a brief typing pause when search narrows to a single unscored student
    useEffect(() => {
        if (!adaptivePlusMode || !allowSearchAutoFocusRef.current) return;
        if (searchTerm.trim() === '' || !filteredStudents || filteredStudents.length !== 1) return;
        if (!searchInputRef.current || document.activeElement !== searchInputRef.current) return;

        const target = filteredStudents[0];
        const hasExistingScore = target.latestScore !== undefined && target.latestScore !== null && String(target.latestScore).trim() !== '';
        if (hasExistingScore) {
            allowSearchAutoFocusRef.current = false;
            return;
        }

        const t = setTimeout(() => {
            if (!allowSearchAutoFocusRef.current) return;
            if (!searchInputRef.current || document.activeElement !== searchInputRef.current) return;
            allowSearchAutoFocusRef.current = false;

            const targetKey = `${target.file}::${target.rowIndex}`;
            if (activeStudentKey !== targetKey) {
                selectStudentForGrading(target);
            }
            searchInputRef.current.blur();
            const focusTarget = apPanelRef.current || cockpitRef.current;
            if (focusTarget) {
                focusTarget.focus({ preventScroll: true });
            }
        }, 180);
        return () => clearTimeout(t);
    }, [searchTerm, filteredStudents, adaptivePlusMode, activeStudentKey, selectStudentForGrading]);

    // Typeset MathJax inside the Adaptive+ Question Panel whenever question/set/student changes
    useEffect(() => {
        if (!adaptivePlusMode || !apPanelRef.current) return;
        const el = apPanelRef.current;
        const doTypeset = () => {
            if (window.MathJax && window.MathJax.typesetPromise) {
                try {
                    if (window.MathJax.typesetClear) window.MathJax.typesetClear([el]);
                    window.MathJax.typesetPromise([el]).catch(() => {});
                } catch (e) {}
            }
        };
        if (window.MathJax?.startup?.promise) {
            window.MathJax.startup.promise.then(doTypeset);
        } else {
            doTypeset();
        }
        const t = setTimeout(doTypeset, 80);
        return () => clearTimeout(t);
    }, [adaptivePlusMode, apQuestionIdx, apSetKey, apAnswerKeyData, activeStudent && activeStudent.file, activeStudent && activeStudent.rowIndex]);

    // Miniature grading panel rendered inside the active student's card (Adaptive Mode)
    const miniBtnSx = {
        minWidth: 0, height: 26, px: 0, fontSize: 12, fontWeight: 800, lineHeight: 1,
        borderRadius: '6px', border: '1px solid #cbd5e1', bgcolor: '#ffffff', color: '#0f172a',
        '&:hover': { bgcolor: '#0284c7', color: '#ffffff', borderColor: '#0284c7' },
    };
    const miniGradingPanel = activeStudent ? (
        <Box sx={{ mt: 0.25, pt: 0.75, borderTop: '1px dashed #bae6fd', display: 'flex', flexDirection: 'column', gap: 0.6 }}>
            {/* Running total + mark chips */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <IconButton size="small" onClick={goToPrevStudent} disabled={activeStudentIndex <= 0} title="Previous student (←)"
                    sx={{ p: 0.25, border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 16 }}>chevron_left</span>
                </IconButton>
                <Typography sx={{
                    fontSize: 20, fontWeight: 900, lineHeight: 1, fontFamily: "'Montserrat', sans-serif",
                    color: currentTotal > activeMaxScore && activeMaxScore > 0 ? '#dc2626' : '#0284c7',
                    transform: isBumping ? 'scale(1.15)' : 'scale(1)', transition: 'transform 0.08s ease', userSelect: 'none'
                }}>
                    {currentTotal}
                </Typography>
                {activeMaxScore > 0 && <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>/ {activeMaxScore}</Typography>}
                <Box sx={{ flex: 1, minWidth: 0, display: 'flex', gap: 0.4, flexWrap: 'wrap', alignItems: 'center' }}>
                    {currentScores.length === 0 && !composeBuffer ? (
                        <Typography sx={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>0–6 · Shift+digits for bigger</Typography>
                    ) : currentScores.map((v, idx) => (
                        <Box key={idx} component="span" onClick={() => handleRemoveScoreAtIndex(idx)} title="Click to remove"
                            sx={{ px: 0.6, fontSize: 11, fontWeight: 800, borderRadius: '4px', border: '1px solid #cbd5e1', bgcolor: '#f8fafc', cursor: 'pointer', '&:hover': { borderColor: '#ef4444', color: '#ef4444' } }}>
                            {v}
                        </Box>
                    ))}
                    {composeBuffer && (
                        <Box component="span" title="Release Shift to add"
                            sx={{ px: 0.6, fontSize: 11, fontWeight: 800, borderRadius: '4px', border: '1px dashed #0284c7', color: '#0284c7', bgcolor: '#e0f2fe' }}>
                            +{composeBuffer}…
                        </Box>
                    )}
                </Box>
                <IconButton size="small" onClick={advanceToNextStudent} disabled={activeStudentIndex >= filteredStudents.length - 1} title="Next student (→)"
                    sx={{ p: 0.25, border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 16 }}>chevron_right</span>
                </IconButton>
            </Box>
            {/* Number pad */}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 0.4 }}>
                {[0.5, 1, 2, 3, 4, 5, 6, 0].map(num => (
                    <Button key={num} onClick={() => handleAddScore(num)}
                        sx={{ ...miniBtnSx, ...(num === 0 ? { bgcolor: '#f8fafc', color: '#64748b' } : {}) }}>
                        {num === 0.5 ? '½' : num}
                    </Button>
                ))}
            </Box>
            {/* Actions */}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'auto auto auto 1fr', gap: 0.4 }}>
                <Button onClick={handleUndoScore} disabled={currentScores.length === 0} title="Undo (Backspace)"
                    sx={{ ...miniBtnSx, px: 0.75, fontSize: 10.5, fontWeight: 700, color: '#334155' }}>Undo</Button>
                <Button onClick={handleMarkAbsent} title="Mark absent (A)"
                    sx={{ ...miniBtnSx, px: 0.75, fontSize: 10.5, fontWeight: 700, color: '#e11d48', borderColor: '#fecdd3', '&:hover': { bgcolor: '#e11d48', color: '#fff', borderColor: '#e11d48' } }}>Absent</Button>
                <Button onClick={jumpToNextPending} title="Jump to next ungraded"
                    sx={{ ...miniBtnSx, px: 0.75, fontSize: 10.5, fontWeight: 700, color: '#b45309', borderColor: '#fde68a', '&:hover': { bgcolor: '#fde68a', color: '#b45309', borderColor: '#fde68a' }, display: 'inline-flex', alignItems: 'center', gap: 0.25 }}>
                    Next <span className="material-symbols-rounded" style={{ fontSize: 13 }}>bolt</span>
                </Button>
                <Button onClick={handleSaveScore} title="Save (Enter)"
                    sx={{ ...miniBtnSx, fontSize: 11, color: '#ffffff', bgcolor: '#16a34a', borderColor: '#16a34a', '&:hover': { bgcolor: '#15803d', color: '#fff', borderColor: '#15803d' } }}>
                    Save ↵
                </Button>
            </Box>
        </Box>
    ) : null;

    // Adaptive+ Question Panel rendered immediately next to the active student's card
    const apCurrentStep = (apSteps && apQuestionIdx < apSteps.length) ? apSteps[apQuestionIdx] : null;
    const apCurrentQ = apCurrentStep && !apCurrentStep.isGroup ? apCurrentStep.questions[0] : null;
    const apCurrentQMax = apCurrentStep ? apCurrentStep.maxMarks : 0;
    const adaptivePlusPanel = (adaptivePlusMode && activeStudent) ? (
        <Box
            key="adaptive-plus-panel"
            ref={apPanelRef}
            tabIndex={-1}
            sx={{
                outline: 'none',
                minWidth: 0,
                maxWidth: '100%',
                overflowX: 'hidden',
                '& mjx-container': {
                    maxWidth: '100% !important',
                    overflowX: 'auto',
                    overflowY: 'hidden',
                    verticalAlign: 'middle',
                },
                '& mjx-container[display="true"]': {
                    display: 'block',
                    margin: '4px 0',
                },
                bgcolor: '#faf5ff',
                borderRadius: '10px',
                border: '2px solid #7c3aed',
                borderLeft: '5px solid #7c3aed',
                p: 1.5,
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                boxShadow: '0 0 0 2px rgba(124, 58, 237, 0.2), 0 6px 18px rgba(124, 58, 237, 0.14)'
            }}
        >
            {/* Header: Adaptive+ badge, Set Switcher (Ctrl+B), Total & Save */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 0.75 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
                    <Chip
                        icon={<span className="material-symbols-rounded" style={{ fontSize: 14, color: '#fff', marginLeft: '4px' }}>bolt</span>}
                        label={questionWise ? 'Adaptive+ · Question-wise' : 'Adaptive+'}
                        size="small"
                        sx={{ height: 22, fontSize: 11, fontWeight: 800, bgcolor: '#7c3aed', color: '#fff' }}
                    />
                    {apSets.map(s => (
                        <Chip
                            key={s.key}
                            label={`${s.label}${s.key !== 'A' ? ` (Ctrl+${s.key})` : ''}`}
                            size="small"
                            onClick={() => { setApSetKey(s.key); if (apQuestionIdx >= s.questions.length) setApQuestionIdx(0); }}
                            sx={{
                                height: 22,
                                fontSize: 10.5,
                                fontWeight: 800,
                                cursor: 'pointer',
                                bgcolor: apSetKey === s.key ? '#2563c4' : '#ffffff',
                                color: apSetKey === s.key ? '#ffffff' : '#475569',
                                border: '1px solid',
                                borderColor: apSetKey === s.key ? '#2563c4' : '#cbd5e1'
                            }}
                        />
                    ))}
                    {qnoJumpBuffer && (
                        <Chip label={`Jump → Q${qnoJumpBuffer}`} size="small" sx={{ height: 22, fontSize: 10.5, fontWeight: 800, bgcolor: '#fef3c7', color: '#b45309' }} />
                    )}
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Typography sx={{ fontSize: 15, fontWeight: 900, color: '#6d28d9' }}>
                        {currentTotal}{activeMaxScore > 0 ? ` / ${activeMaxScore}` : ''}
                    </Typography>
                    <Button
                        size="small"
                        variant="contained"
                        onClick={handleSaveScore}
                        sx={{ height: 24, px: 1, fontSize: 11, fontWeight: 800, textTransform: 'none', bgcolor: '#16a34a', '&:hover': { bgcolor: '#15803d' }, boxShadow: 'none' }}
                    >
                        Save (Alt)
                    </Button>
                </Box>
            </Box>

            {apLoading ? (
                <Typography sx={{ fontSize: 12, color: 'text.secondary', py: 2 }}>Loading Answer Key JSON from DB…</Typography>
            ) : apSteps.length === 0 ? (
                <Alert severity="info" sx={{ py: 0.5, fontSize: 11.5 }}>
                    No Answer Key JSON found for this exam. Use <strong>Edit Exam Info</strong> to generate or paste one.
                </Alert>
            ) : (
                <>
                    {/* Question Progress Pills (clickable to jump) */}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {apSteps.map((st, sIdx) => {
                            const scored = apQuestionScores[sIdx];
                            const maxM = st.maxMarks;
                            const isCurrent = sIdx === apQuestionIdx;
                            let bg = '#ffffff';
                            let fg = '#475569';
                            let bdr = '#cbd5e1';
                            if (scored !== undefined) {
                                if (scored === 0) { bg = '#fee2e2'; fg = '#b91c1c'; bdr = '#fca5a5'; }
                                else if (scored >= maxM) { bg = '#dcfce7'; fg = '#15803d'; bdr = '#86efac'; }
                                else { bg = '#fef3c7'; fg = '#b45309'; bdr = '#fcd34d'; }
                            }
                            if (isCurrent) { bdr = '#7c3aed'; }
                            const startsSection = st.sectionTitle && (sIdx === 0 || apSteps[sIdx - 1].section !== st.section);
                            return (
                                <React.Fragment key={sIdx}>
                                {startsSection && (
                                    <Box sx={{ width: '100%', fontSize: 11, fontWeight: 800, color: '#0f172a', mt: sIdx === 0 ? 0 : 0.5 }}>
                                        {st.sectionTitle}
                                    </Box>
                                )}
                                <Box
                                    onClick={() => setApQuestionIdx(sIdx)}
                                    sx={{
                                        px: 0.75,
                                        py: 0.25,
                                        borderRadius: '5px',
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        bgcolor: bg,
                                        color: fg,
                                        border: isCurrent ? '2px solid #7c3aed' : `1px solid ${bdr}`,
                                        boxShadow: isCurrent ? '0 0 0 2px rgba(124,58,237,0.2)' : 'none'
                                    }}
                                >
                                    {st.label}{scored !== undefined ? `: ${scored}` : ''}
                                </Box>
                                </React.Fragment>
                            );
                        })}
                    </Box>

                    {/* Active Question(s) Details OR Ready-to-Save Banner */}
                    {apCurrentStep && apCurrentStep.isGroup ? (
                        <Box key={`ap-group-${apSetKey}-${apQuestionIdx}`} sx={{ p: 1.25, bgcolor: '#ffffff', borderRadius: '8px', border: '1px solid rgba(124,58,237,0.2)', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                                <Typography sx={{ fontSize: 12, fontWeight: 800, color: '#6d28d9' }}>
                                    {apCurrentStep.sectionTitle ? `${apCurrentStep.sectionTitle} · ` : ''}{apCurrentStep.label} (1-Mark Group · {apCurrentStep.questions.length} Qs)
                                </Typography>
                                <Chip
                                    label={`Max: ${apCurrentQMax} mks (Enter ↵)`}
                                    size="small"
                                    onClick={() => scoreCurrentQuestionAndAdvance(apCurrentQMax)}
                                    sx={{ height: 22, fontSize: 11, fontWeight: 800, bgcolor: '#16a34a', color: '#fff', cursor: 'pointer' }}
                                />
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 0.5 }}>
                                {apCurrentStep.questions.map((gq, gIdx) => (
                                    <Box
                                        key={`${apSetKey}-${apQuestionIdx}-${gIdx}`}
                                        sx={{
                                            px: 0.75,
                                            py: 0.4,
                                            borderRadius: '6px',
                                            bgcolor: 'rgba(22,163,74,0.07)',
                                            border: '1px solid rgba(22,163,74,0.22)',
                                            fontSize: 11.5,
                                            color: '#14532d',
                                            lineHeight: 1.35,
                                            display: 'flex',
                                            alignItems: 'baseline',
                                            gap: 0.5
                                        }}
                                    >
                                        <Box component="span" sx={{ fontWeight: 900, color: '#15803d', flexShrink: 0 }}>
                                            Q{gq.q_no || (parseInt(apCurrentStep.label.slice(1), 10) + gIdx)}
                                        </Box>
                                        <Box component="span" sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>
                                            <AnswerText text={gq.answer || '—'} />
                                        </Box>
                                    </Box>
                                ))}
                            </Box>
                        </Box>
                    ) : apCurrentQ ? (
                        <Box key={`ap-q-${apSetKey}-${apQuestionIdx}`} sx={{ p: 1.25, bgcolor: '#ffffff', borderRadius: '8px', border: '1px solid rgba(124,58,237,0.2)', display: 'flex', flexDirection: 'column', gap: 0.6 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 0.75 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
                                    <Typography sx={{ fontSize: 12, fontWeight: 800, color: '#6d28d9' }}>
                                        {apCurrentStep.sectionTitle ? `${apCurrentStep.sectionTitle} · ` : ''}{apCurrentStep.label} ({apQuestionIdx + 1}/{apSteps.length})
                                    </Typography>
                                    {apCurrentQ.topic && (
                                        <Chip label={apCurrentQ.topic} size="small" sx={{ height: 19, fontSize: 10, fontWeight: 700, bgcolor: 'rgba(124,58,237,0.08)', color: '#6d28d9' }} />
                                    )}
                                </Box>
                                <Chip
                                    label={`Max: ${apCurrentQMax} mk${apCurrentQMax === 1 ? '' : 's'} (Enter ↵)`}
                                    size="small"
                                    onClick={() => scoreCurrentQuestionAndAdvance(apCurrentQMax)}
                                    sx={{ height: 22, fontSize: 11, fontWeight: 800, bgcolor: '#16a34a', color: '#fff', cursor: 'pointer' }}
                                />
                            </Box>
                            <Typography sx={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', lineHeight: 1.4, minWidth: 0, maxWidth: '100%', overflowX: 'auto', overflowWrap: 'anywhere' }}>
                                <AnswerText text={apCurrentQ.question} />
                            </Typography>
                            {apCurrentQ.answer && (
                                <Typography sx={{ fontSize: 11.5, color: '#15803d', fontWeight: 700, bgcolor: 'rgba(22,163,74,0.08)', px: 0.9, py: 0.45, borderRadius: '5px', minWidth: 0, maxWidth: '100%', overflowX: 'auto', overflowWrap: 'anywhere' }}>
                                    Ans: <AnswerText text={apCurrentQ.answer} />
                                </Typography>
                            )}
                            <AnswerFigures q={apCurrentQ} />
                            {Array.isArray(apCurrentQ.valuation_scheme) && apCurrentQ.valuation_scheme.length > 0 && (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, pt: 0.25, minWidth: 0, maxWidth: '100%' }}>
                                    {apCurrentQ.valuation_scheme.map((st, sIdx) => (
                                        <Chip
                                            key={sIdx}
                                            size="small"
                                            label={<><AnswerText text={st.step || st.point || 'Step'} />: {st.marks ?? ''}</>}
                                            sx={{
                                                height: 'auto',
                                                minHeight: 20,
                                                maxWidth: '100%',
                                                fontSize: 10,
                                                fontWeight: 600,
                                                bgcolor: '#f1f5f9',
                                                color: '#334155',
                                                '& .MuiChip-label': { whiteSpace: 'normal', overflowWrap: 'anywhere', py: 0.25 }
                                            }}
                                        />
                                    ))}
                                </Box>
                            )}
                            {typeof apCurrentQ.valuation_scheme === 'string' && apCurrentQ.valuation_scheme.trim() && (
                                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                                    Scheme: <AnswerText text={apCurrentQ.valuation_scheme} />
                                </Typography>
                            )}
                        </Box>
                    ) : null}
                </>
            )}
        </Box>
    ) : null;

    const expandedStudent = expanded && filesData[expanded.file] && !filesData[expanded.file].loading
        ? {
            data: filesData[expanded.file],
            row: filesData[expanded.file].rows[expanded.rowIndex],
            inAttendance: (filesData[expanded.file].in_attendance && filesData[expanded.file].in_attendance[expanded.rowIndex] !== undefined)
                ? Boolean(filesData[expanded.file].in_attendance[expanded.rowIndex])
                : true,
            attendanceMatch: (filesData[expanded.file].attendance_matches && filesData[expanded.file].attendance_matches[expanded.rowIndex]) || null
        }
        : null;

    const winInputSx = { '& .MuiOutlinedInput-root': { bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px', color: 'text.primary', fontSize: 13, '& fieldset': { border: '1px solid rgba(0,0,0,0.1)', borderRadius: '6px' }, '&:hover fieldset': { border: '1px solid rgba(0,0,0,0.2)' }, '&.Mui-focused fieldset': { border: '2px solid #2563c4' } }, '& .MuiInputLabel-root': { fontSize: 12, color: 'text.secondary', '&.Mui-focused': { color: '#2563c4' } } };

    const tierButtons = (
        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
            <Button size="small" onClick={() => setFilterTier('all')} sx={tierBtnSx(filterTier === 'all', '#475569')}>All · {counts.all}</Button>
            <Button size="small" onClick={() => setFilterTier('retest')} sx={tierBtnSx(filterTier === 'retest', '#DC2626')}>Retest · {counts.retest}</Button>
            <Button size="small" onClick={() => setFilterTier('average')} sx={tierBtnSx(filterTier === 'average', '#D97706')}>Average · {counts.average}</Button>
            <Button size="small" onClick={() => setFilterTier('excellent')} sx={tierBtnSx(filterTier === 'excellent', '#059669')}>Excellent · {counts.excellent}</Button>
            <Button size="small" onClick={() => setFilterTier('pending')} sx={tierBtnSx(filterTier === 'pending', '#94a3b8')}>Pending · {counts.pending}</Button>
            {counts.unsent > 0 && (
                <Button
                    size="small"
                    onClick={() => setFilterTier(filterTier === 'unsent' ? 'all' : 'unsent')}
                    sx={{
                        ...tierBtnSx(filterTier === 'unsent', '#d97706'),
                        fontWeight: 800,
                        border: filterTier === 'unsent' ? '1.5px solid #d97706' : '1px solid rgba(217,119,6,0.3)',
                        bgcolor: filterTier === 'unsent' ? 'rgba(217,119,6,0.18)' : 'rgba(217,119,6,0.06)',
                        color: '#b45309',
                    }}
                >
                    Unsent · {counts.unsent}
                </Button>
            )}
        </Box>
    );

    return (
        <Box>
            {/* Top Dashboard Progress Overview */}
            {selectedFiles.length > 0 && activeExamStudents.length > 0 && (
                <Box
                    sx={{
                        bgcolor: '#ffffff',
                        border: '1px solid rgba(0, 0, 0, 0.08)',
                        borderRadius: '10px',
                        p: { xs: 1, lg: 2 },
                        mb: { xs: 1, lg: 2.5 },
                        display: { xs: 'flex', lg: 'block' }, alignItems: 'center', gap: 1.5,
                        boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: { xs: 0, lg: 1.5 }, flexWrap: 'wrap', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <span className="material-symbols-rounded aims-wide" style={{ fontSize: 20, color: '#2563eb' }}>analytics</span>
                            <Typography className="aims-wide" sx={{ fontSize: 13, fontWeight: 800, color: 'text.primary', letterSpacing: '-0.01em' }}>
                                Exam Progress Overview
                            </Typography>
                            {effectiveExamHeader && (
                                <Chip
                                    size="small"
                                    label={effectiveExamHeader}
                                    sx={{
                                        height: 22,
                                        fontSize: 11,
                                        fontWeight: 700,
                                        bgcolor: 'rgba(37,99,235,0.08)',
                                        color: '#2563eb',
                                        border: '1px solid rgba(37,99,235,0.2)',
                                        borderRadius: '5px',
                                    }}
                                />
                            )}
                        </Box>
                        <Box className="aims-wide" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            {loadingSentStatus && (
                                <Typography sx={{ fontSize: 11, color: 'text.secondary', display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                    <CircularProgress size={12} thickness={5} /> Syncing sent status…
                                </Typography>
                            )}
                        </Box>
                    </Box>

                    <Box sx={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 0.75, sm: 2 } }}>
                        {/* Progress Bar 1: Entered / Total */}
                        <Box sx={{ bgcolor: { lg: 'rgba(248, 250, 252, 0.85)' }, p: { xs: 0, lg: 1.5 }, borderRadius: '8px', border: { lg: '1px solid rgba(0,0,0,0.05)' } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: { xs: 0.25, lg: 0.75 } }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 17, color: '#2563eb' }}>edit_document</span>
                                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.primary' }}>
                                        Scores Entered
                                    </Typography>
                                </Box>
                                <Typography sx={{ fontSize: 13, fontWeight: 800, color: '#1d4ed8' }}>
                                    {progressMetrics.entered} / {progressMetrics.total} · {progressMetrics.enteredPct}%
                                </Typography>
                            </Box>
                            <Box sx={{ width: '100%', height: { xs: 5, lg: 9 }, bgcolor: '#e2e8f0', borderRadius: '5px', overflow: 'hidden', mb: { xs: 0, lg: 0.75 } }}>
                                <Box
                                    sx={{
                                        width: `${progressMetrics.enteredPct}%`,
                                        height: '100%',
                                        background: 'linear-gradient(90deg, #3b82f6, #2563eb)',
                                        borderRadius: '5px',
                                        transition: 'width 0.4s ease',
                                    }}
                                />
                            </Box>
                            <Box className="aims-wide" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                                    {progressMetrics.entered} of {progressMetrics.total} students recorded
                                </Typography>
                                <Typography sx={{ fontSize: 11, fontWeight: 600, color: progressMetrics.total - progressMetrics.entered > 0 ? '#b45309' : '#059669' }}>
                                    {progressMetrics.total - progressMetrics.entered > 0 
                                        ? `${progressMetrics.total - progressMetrics.entered} pending` 
                                        : 'All scores entered!'}
                                </Typography>
                            </Box>
                        </Box>

                        {/* Progress Bar 2: Sent / Entered */}
                        <Box sx={{ bgcolor: { lg: 'rgba(248, 250, 252, 0.85)' }, p: { xs: 0, lg: 1.5 }, borderRadius: '8px', border: { lg: '1px solid rgba(0,0,0,0.05)' } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: { xs: 0.25, lg: 0.75 } }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 17, color: '#059669' }}>mark_email_read</span>
                                    <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.primary' }}>
                                        Scorecards Sent
                                    </Typography>
                                </Box>
                                <Typography sx={{ fontSize: 13, fontWeight: 800, color: '#047857' }}>
                                    {progressMetrics.sent} / {progressMetrics.entered} · {progressMetrics.sentPct}%
                                </Typography>
                            </Box>
                            <Box sx={{ width: '100%', height: { xs: 5, lg: 9 }, bgcolor: '#e2e8f0', borderRadius: '5px', overflow: 'hidden', mb: { xs: 0, lg: 0.75 } }}>
                                <Box
                                    sx={{
                                        width: `${progressMetrics.sentPct}%`,
                                        height: '100%',
                                        background: 'linear-gradient(90deg, #10b981, #059669)',
                                        borderRadius: '5px',
                                        transition: 'width 0.4s ease',
                                    }}
                                />
                            </Box>
                            <Box className="aims-wide" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                                    {progressMetrics.sent} sent out of {progressMetrics.entered} entered
                                </Typography>
                                {progressMetrics.unsent > 0 ? (
                                    <Box
                                        onClick={() => setFilterTier(filterTier === 'unsent' ? 'all' : 'unsent')}
                                        sx={{
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 0.5,
                                            px: 0.75,
                                            py: 0.15,
                                            borderRadius: '4px',
                                            bgcolor: filterTier === 'unsent' ? '#f59e0b' : 'rgba(234, 179, 8, 0.15)',
                                            color: filterTier === 'unsent' ? '#ffffff' : '#b45309',
                                            border: '1px solid rgba(234, 179, 8, 0.4)',
                                            fontSize: 11,
                                            fontWeight: 700,
                                            transition: 'all 0.15s ease',
                                            '&:hover': { bgcolor: filterTier === 'unsent' ? '#d97706' : 'rgba(234, 179, 8, 0.25)' }
                                        }}
                                        title="Click to view unsent scorecards"
                                    >
                                        <span>{progressMetrics.unsent} unsent</span>
                                        <span style={{ fontSize: 10, display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                                            <span className="material-symbols-rounded" style={{ fontSize: 12 }}>bolt</span>
                                            {filterTier === 'unsent' ? 'Viewing' : 'View'}
                                        </span>
                                    </Box>
                                ) : (
                                    <Typography sx={{ fontSize: 11, fontWeight: 600, color: progressMetrics.entered > 0 ? '#059669' : 'text.secondary' }}>
                                        {progressMetrics.entered > 0 ? 'All sent!' : 'No scores entered yet'}
                                    </Typography>
                                )}
                            </Box>
                        </Box>
                    </Box>
                </Box>
            )}

            <Box sx={{ display: { xs: 'block', sm: 'flex', lg: 'block' }, alignItems: 'center', gap: 1, mb: { sm: 1, lg: 0 }, '& > :first-of-type': { flex: 1, minWidth: 0, mb: { sm: 0, lg: 3 } } }}>
            <window.SettingsGroup>
                <Box sx={{ p: { xs: 0.75, lg: 2 }, display: 'flex', gap: { xs: 0.75, lg: 2 }, alignItems: 'center', '& > *': { minWidth: 0 } }}>
                    <Box sx={{ flex: 1 }}>
                        <Typography className="aims-wide" sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em', mb: 0.75 }}>
                            Class ({selectedClasses.length} Selected)
                        </Typography>
                        <Select
                            multiple
                            size="small"
                            value={selectedClasses}
                            onChange={handleClassChange}
                            input={<OutlinedInput sx={{ height: 36, bgcolor: 'rgba(0,0,0,0.02)' }} />}
                            renderValue={sel => {
                                if (sel.length === 0) return 'Select Class';
                                if (sel.length === allClasses.length) return 'All Classes (' + sel.join(', ') + ')';
                                return sel.join(', ');
                            }}
                            sx={{ width: '100%', fontSize: 13 }}
                        >
                            <MenuItem value="ALL_CLASSES" sx={{ fontSize: 13, fontWeight: 700, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
                                <Checkbox checked={selectedClasses.length === allClasses.length && allClasses.length > 0} indeterminate={selectedClasses.length > 0 && selectedClasses.length < allClasses.length} size="small" />
                                <ListItemText primary="Select All Classes" primaryTypographyProps={{ fontSize: 13, fontWeight: 700 }} />
                            </MenuItem>
                            {allClasses.map(c => (
                                <MenuItem key={c} value={c} sx={{ fontSize: 13 }}>
                                    <Checkbox checked={selectedClasses.indexOf(c) > -1} size="small" />
                                    <ListItemText primary={c} primaryTypographyProps={{ fontSize: 13 }} />
                                </MenuItem>
                            ))}
                        </Select>
                    </Box>

                    <Box sx={{ flex: 1 }}>
                        <Typography className="aims-wide" sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em', mb: 0.75 }}>
                            Category ({selectedCategories.includes('ALL') ? 'ALL' : selectedCategories.join(', ')})
                        </Typography>
                        <Select
                            multiple
                            size="small"
                            value={selectedCategories}
                            onChange={handleCategoryChange}
                            input={<OutlinedInput sx={{ height: 36, bgcolor: 'rgba(0,0,0,0.02)' }} />}
                            renderValue={sel => {
                                if (sel.includes('ALL') || sel.length === 0) return 'ALL (All Categories)';
                                return sel.join(', ');
                            }}
                            sx={{ width: '100%', fontSize: 13 }}
                        >
                            {allCategories.map(cat => (
                                <MenuItem key={cat} value={cat} sx={{ fontSize: 13 }}>
                                    <Checkbox checked={selectedCategories.indexOf(cat) > -1} size="small" />
                                    <ListItemText primary={cat === 'ALL' ? 'ALL (Default - All Categories)' : cat} primaryTypographyProps={{ fontSize: 13, fontWeight: cat === 'ALL' ? 700 : 400 }} />
                                </MenuItem>
                            ))}
                        </Select>
                    </Box>
                </Box>

                <Box className={selectedFiles.length ? 'aims-wide' : ''} sx={{ px: 2, pb: 1.5, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography sx={{ fontSize: 11.5, color: 'text.secondary', fontWeight: 600 }}>
                        Active Files ({selectedFiles.length}):
                    </Typography>
                    {selectedFiles.map(f => (
                        <Chip key={f} label={f} size="small" sx={{ fontSize: 11, height: 22, bgcolor: 'rgba(37,99,196,0.08)', color: '#2563c4', fontFamily: 'monospace' }} />
                    ))}
                    {selectedFiles.length === 0 && (
                        <Typography sx={{ fontSize: 11.5, color: '#dc2626', fontWeight: 600 }}>
                            No files match the selected Class and Category combination.
                        </Typography>
                    )}
                </Box>
            </window.SettingsGroup>

            {/* Quick Action Management Bar */}
            <Box className="aims-tools" sx={{ display: 'flex', gap: { xs: 0.75, lg: 1.25 }, flexWrap: { xs: 'wrap', sm: 'nowrap', lg: 'wrap' }, mb: { xs: 1, sm: 0, lg: 3.5 }, pb: { xs: 0, lg: 2.5 }, borderBottom: { lg: '1px solid rgba(0,0,0,0.08)' } }}>
                <Button title="Create Class"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>domain_add</span>} 
                    size="small" 
                    variant="outlined" 
                    onClick={() => { setNewClassName(''); setCreateClassOpen(true); }}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '6px', fontSize: 12.5 }}
                >
                    Create Class
                </Button>
                <Button title="Add Student"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>person_add</span>} 
                    size="small" 
                    variant="outlined" 
                    disabled={selectedFiles.length === 0}
                    onClick={() => { 
                        setAddStudentName(''); 
                        setAddStudentPhones(['']); 
                        setAddStudentClass(selectedFiles[0] || '');
                        setAddStudentOpen(true); 
                    }}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '6px', fontSize: 12.5 }}
                >
                    Add Student
                </Button>
                <Button title="Add Exam"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>post_add</span>} 
                    size="small" 
                    variant="outlined" 
                    disabled={selectedFiles.length === 0}
                    onClick={() => { 
                        setExamDate('');
                        setExamSubjects('');
                        setExamMaxScore('15');
                        setExamClass(selectedFiles);
                        setExamType('DAILY EXAMS');
                        setAnswerKeyJsonText('');
                        setAddExamOpen(true);
                    }}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '6px', fontSize: 12.5 }}
                >
                    Add Exam
                </Button>
                <Button title="Improvement Subjects" 
                    size="small" 
                    variant="outlined" 
                    onClick={handleOpenManageImp}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18, color: '#6366f1' }}>edit_note</span>}
                    sx={{ 
                        textTransform: 'none', 
                        fontWeight: 700, 
                        borderRadius: '6px', 
                        fontSize: 12.5,
                        color: '#6366f1',
                        borderColor: 'rgba(99, 102, 241, 0.4)',
                        '&:hover': { borderColor: '#6366f1', bgcolor: 'rgba(99, 102, 241, 0.05)' }
                    }}
                >
                    Improvement Subjects
                </Button>
                <Button title="Export Contacts (VCF)" 
                    size="small" 
                    variant="outlined" 
                    onClick={handleOpenExportVcf}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18, color: '#1d8f6e' }}>contact_phone</span>}
                    sx={{ 
                        textTransform: 'none', 
                        fontWeight: 700, 
                        borderRadius: '6px', 
                        fontSize: 12.5,
                        color: '#1d8f6e',
                        borderColor: 'rgba(29, 143, 110, 0.4)',
                        '&:hover': { borderColor: '#1d8f6e', bgcolor: 'rgba(29, 143, 110, 0.05)' }
                    }}
                >
                    Export Contacts (VCF)
                </Button>
                <Button title="Hidden Students" 
                    size="small" 
                    variant="outlined" 
                    onClick={async () => {
                        try {
                            if (!window.HiddenStudentsDialog) await window.loadLazyComponent('HiddenStudentsDialog', '/static/js/components/HiddenStudentsDialog.js');
                            setHiddenStudentsOpen(true);
                        } catch (err) {
                            alert('Could not open the hidden students: ' + err.message);
                        }
                    }}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>visibility_off</span>}
                    sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '6px', fontSize: 12.5 }}
                >
                    Hidden Students
                </Button>
            </Box>
            </Box>

            <Box className="aims-tools" sx={{ display: 'flex', gap: { xs: 0.75, sm: 0.5, md: 0.75, lg: 1.5 }, alignItems: 'center', flexWrap: 'wrap', mb: { xs: 1, lg: 2 } }}>
                <TextField
                    placeholder="Search name or phone…"
                    size="small"
                    value={searchTerm}
                    inputRef={searchInputRef}
                    onChange={e => {
                        allowSearchAutoFocusRef.current = true;
                        setSearchTerm(e.target.value);
                    }}
                    onKeyDown={e => {
                        // Keys typed in the search box must never be re-handled by the global
                        // adaptive keyboard listener (it would run again after we blur → double marks).
                        if (e.nativeEvent) e.nativeEvent._aimsSearchHandled = true;
                        // Adaptive mode: typing a mark digit (0-6) in the search box jumps straight
                        // to grading — picks the first match (or the current paper) and adds the mark.
                        // Skipped when the search is pure digits so phone-number search still works.
                        const shiftDigit = e.shiftKey ? digitFromKeyCode(e) : null;
                        if ((adaptiveMode || adaptivePlusMode) && (shiftDigit !== null || (!adaptivePlusMode && !e.shiftKey && /^[0-6]$/.test(e.key))) && !e.ctrlKey && !e.altKey && !e.metaKey
                            && (searchTerm.trim() === '' || /[a-z]/i.test(searchTerm))) {
                            e.preventDefault();
                            let target = activeStudent;
                            if (searchTerm.trim() !== '' && filteredStudents && filteredStudents.length > 0) {
                                target = filteredStudents[0];
                            }
                            if (!target) return;
                            const sameAsActive = activeStudent && `${target.file}::${target.rowIndex}` === `${activeStudent.file}::${activeStudent.rowIndex}`;
                            if (!sameAsActive) {
                                setActiveStudentKey(`${target.file}::${target.rowIndex}`);
                                setCurrentScores([]);
                                setApQuestionScores({});
                                setApQuestionIdx(0);
                                waitForSavedRef.current = '';
                                restoredScoresRef.current = null;
                            }
                            if (shiftDigit !== null) {
                                shiftUsedForComposeRef.current = true;
                                appendCompose(shiftDigit); // committed on Shift release
                            } else if (adaptivePlusMode && apActiveQuestions.length > 0) {
                                scoreCurrentQuestionAndAdvance(Number(e.key));
                            } else {
                                handleAddScore(Number(e.key));
                            }
                            if (searchInputRef.current) searchInputRef.current.blur();
                            if (cockpitRef.current) {
                                cockpitRef.current.focus({ preventScroll: true });
                            }
                            return;
                        }
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            if (adaptiveMode || adaptivePlusMode) {
                                let target = activeStudent;
                                if (filteredStudents && filteredStudents.length > 0) {
                                    if (searchTerm.trim() !== '') {
                                        // Pick first student matching search
                                        target = filteredStudents[0];
                                    } else {
                                        const isCurrentInFiltered = activeStudent && filteredStudents.some(
                                            s => `${s.file}::${s.rowIndex}` === `${activeStudent.file}::${activeStudent.rowIndex}`
                                        );
                                        target = isCurrentInFiltered ? activeStudent : filteredStudents[0];
                                    }
                                }
                                let qIdxToScore = apQuestionIdx;
                                if (target) {
                                    const sameAsActive = activeStudent && `${target.file}::${target.rowIndex}` === `${activeStudent.file}::${activeStudent.rowIndex}`;
                                    // Keep in-progress marks on the current paper; otherwise restore saved marks
                                    if (!sameAsActive || currentScores.length === 0) {
                                        selectStudentForGrading(target);
                                        qIdxToScore = 0;
                                    }
                                }

                                // In Adaptive+, Enter from search bar immediately scores step 1 (full marks) & advances!
                                if (adaptivePlusMode && apSteps.length > 0) {
                                    const stepIdx = qIdxToScore < apSteps.length ? qIdxToScore : 0;
                                    scoreCurrentQuestionAndAdvance(apSteps[stepIdx].maxMarks, stepIdx);
                                }

                                if (searchInputRef.current) {
                                    searchInputRef.current.blur();
                                }
                                if (cockpitRef.current) {
                                    cockpitRef.current.focus({ preventScroll: true });
                                }
                                setTimeout(() => {
                                    if (cockpitRef.current) {
                                        cockpitRef.current.focus({ preventScroll: true });
                                    }
                                }, 30);
                            } else if (firstScoreInputRef.current) {
                                firstScoreInputRef.current.focus();
                                firstScoreInputRef.current.select && firstScoreInputRef.current.select();
                            }
                        } else if (adaptiveMode && e.key === 'ArrowDown') {
                            e.preventDefault();
                            navigateStudentInGrid('down');
                            if (searchInputRef.current) searchInputRef.current.blur();
                            if (cockpitRef.current) {
                                cockpitRef.current.focus({ preventScroll: true });
                            }
                        } else if (adaptiveMode && e.key === 'ArrowUp') {
                            e.preventDefault();
                            navigateStudentInGrid('up');
                            if (searchInputRef.current) searchInputRef.current.blur();
                            if (cockpitRef.current) {
                                cockpitRef.current.focus({ preventScroll: true });
                            }
                        } else if (e.key === 'Tab' && !e.shiftKey && firstScoreInputRef.current) {
                            // Tab from the search box jumps straight to the first card's score input.
                            e.preventDefault();
                            firstScoreInputRef.current.focus();
                            firstScoreInputRef.current.select && firstScoreInputRef.current.select();
                        }
                    }}
                    sx={{ ...winInputSx, minWidth: { xs: '100%', sm: 100, lg: 220 }, flex: { xs: '1 1 100%', sm: '1 1 100px', lg: '0 1 240px' }, '& .MuiOutlinedInput-root': { ...winInputSx['& .MuiOutlinedInput-root'], height: 32 } }}
                />
                <Select
                    size="small"
                    value={examOptions.includes(viewExam) ? viewExam : 'latest'}
                    onChange={e => setViewExam(e.target.value)}
                    input={<OutlinedInput sx={{ height: 32, bgcolor: 'rgba(0,0,0,0.02)' }} />}
                    sx={{ minWidth: { xs: 0, sm: 120, lg: 150 }, flex: { xs: '1 1 140px', sm: '0 0 auto' }, fontSize: 13 }}
                >
                    <MenuItem value="latest" sx={{ fontSize: 13 }}>Latest exam</MenuItem>
                    {examOptions.map(h => {
                        const parsed = window.parseColHeader(h);
                        const isImp = parsed?.isImprovement;
                        return (
                            <MenuItem key={h} value={h} sx={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 1 }}>
                                {isImp && (
                                    <Chip size="small" label="IMP" sx={{ height: 18, fontSize: 9.5, fontWeight: 800, bgcolor: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', border: '1px solid rgba(99, 102, 241, 0.25)' }} />
                                )}
                                <span>{h}</span>
                            </MenuItem>
                        );
                    })}
                </Select>
                {effectiveExamHeader && (
                    <Button title="Edit Exam Info"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>edit</span>}
                        size="small"
                        variant="outlined"
                        onClick={async () => {
                            const parsed = parseColHeader(effectiveExamHeader);
                            if (parsed) {
                                setEditExamDate(parsed.date);
                                setEditExamSubjects(parsed.subjects);
                                setEditExamMaxScore(String(parsed.maxScore));
                                const eType = parsed.isImprovement ? 'IMPROVEMENT DAILY EXAMS' : (parsed.isCumulative ? 'CUMULATIVE EXAMS' : 'DAILY EXAMS');
                                setEditExamType(eType);
                                if (parsed.isImprovement) {
                                    try {
                                        const res = await api.getImprovementConfig();
                                        if (res.success && res.configs && res.configs[effectiveExamHeader]) {
                                            const cfg = res.configs[effectiveExamHeader];
                                            setEditImpSubjectScores(prev => ({ ...prev, ...cfg }));
                                            setEditSelectedImpSubjects(Object.keys(cfg));
                                        } else {
                                            const subjs = [];
                                            for (const c of parsed.subjects.toUpperCase()) {
                                                const found = CANONICAL_IMP_SUBJECTS.find(s => s.code === c);
                                                if (found && !subjs.includes(found.name)) subjs.push(found.name);
                                            }
                                            setEditSelectedImpSubjects(subjs.length > 0 ? subjs : ['Physics', 'Chemistry', 'Mathematics', 'Biology']);
                                        }
                                    } catch (e) {
                                        console.error(e);
                                    }
                                }
                                setEditExamOpen(true);
                                setEditAnswerKeyJsonText('');
                                setEditAkLoading(true);
                                const firstClass = (selectedFiles[0] || '').replace('.csv', '').split('_')[0];
                                api.getAnswerKeyJson(effectiveExamHeader, firstClass).then(akRes => {
                                    if (akRes?.success && akRes.answer_key) {
                                        setEditAnswerKeyJsonText(JSON.stringify(akRes.answer_key, null, 2));
                                    }
                                }).catch(() => {}).finally(() => setEditAkLoading(false));
                            }
                        }}
                        sx={{ textTransform: 'none', fontWeight: 600, height: 32, borderRadius: '6px', fontSize: 12.5 }}
                    >
                        Edit Exam Info
                    </Button>
                )}
                {!halfScreen && tierButtons}
                {isCurrentExamImprovement && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, bgcolor: '#f1f5f9', p: 0.35, borderRadius: '6px' }}>
                        <Button
                            size="small"
                            onClick={() => setShowAllImpStudents(false)}
                            sx={{
                                fontSize: 11, fontWeight: 700, textTransform: 'none', py: 0.25, px: 1, minWidth: 0,
                                bgcolor: !showAllImpStudents ? '#ffffff' : 'transparent',
                                color: !showAllImpStudents ? '#4338ca' : '#64748b',
                                boxShadow: !showAllImpStudents ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                borderRadius: '4px'
                            }}
                        >
                            Taking Exam ({allStudents.filter(s => (s.improvementMeta?.is_registered && s.improvementMeta?.max_score > 0) || (s.latestScore && String(s.latestScore).trim() !== '')).length})
                        </Button>
                        <Button
                            size="small"
                            onClick={() => setShowAllImpStudents(true)}
                            sx={{
                                fontSize: 11, fontWeight: 700, textTransform: 'none', py: 0.25, px: 1, minWidth: 0,
                                bgcolor: showAllImpStudents ? '#ffffff' : 'transparent',
                                color: showAllImpStudents ? '#4338ca' : '#64748b',
                                boxShadow: showAllImpStudents ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                borderRadius: '4px'
                            }}
                        >
                            All Class Students ({allStudents.length})
                        </Button>
                    </Box>
                )}
                <Box sx={{ flex: 1, display: { xs: 'none', lg: 'block' } }} />
                <FormControlLabel
                    control={
                        <Checkbox
                            checked={enterSends}
                            onChange={e => {
                                setEnterSends(e.target.checked);
                                localStorage.setItem('enter_sends_scorecard', e.target.checked ? 'true' : 'false');
                            }}
                            size="small"
                            sx={{ color: '#2563c4', '&.Mui-checked': { color: '#2563c4' }, p: 0.5 }}
                        />
                    }
                    label={<Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }} title="Enter sends scorecard"><span className="aims-wide">Enter sends scorecard</span><span className="aims-compact material-symbols-rounded" style={{ fontSize: 18 }}>keyboard_return</span></Typography>}
                    sx={{ ml: { xs: -0.5, lg: -1.375 }, mr: { xs: 0, lg: 1 }, userSelect: 'none' }}
                />
                {window.api.getAutoSend && <window.AutoSendSwitch onSent={() => refreshSentStatusRef.current()} />}
                <Button
                    size="small"
                    variant="outlined"
                    href="/score-entry"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>smartphone</span>}
                    title="Fast score entry for phones"
                    sx={{ textTransform: 'none', fontSize: 12.5, fontWeight: 700, height: 32, borderRadius: '6px' }}
                >
                    Phone Entry
                </Button>
                <Button
                    size="small"
                    title={adaptivePlusMode ? 'Adaptive+' : 'Adaptive Mode'}
                    variant={adaptiveMode ? "contained" : "outlined"}
                    onClick={() => setAdaptiveMode(prev => {
                        const next = !prev;
                        localStorage.setItem('aims_adaptive_valuation_mode', next ? 'true' : 'false');
                        localStorage.removeItem('aims_adaptive_plus_mode');
                        return next;
                    })}
                    startIcon={
                        <span className="material-symbols-rounded" style={{ fontSize: 18, color: adaptiveMode ? '#fff' : '#f59e0b' }}>
                            {adaptivePlusMode ? 'bolt' : 'keyboard'}
                        </span>
                    }
                    sx={{
                        textTransform: 'none',
                        fontSize: 12.5,
                        fontWeight: 700,
                        height: 32,
                        borderRadius: '6px',
                        bgcolor: adaptivePlusMode ? '#7c3aed' : (adaptiveMode ? '#f59e0b' : 'transparent'),
                        color: adaptiveMode ? '#ffffff' : '#b45309',
                        borderColor: adaptivePlusMode ? '#7c3aed' : '#f59e0b',
                        boxShadow: adaptivePlusMode ? '0 2px 8px rgba(124, 58, 237, 0.35)' : (adaptiveMode ? '0 2px 8px rgba(245, 158, 11, 0.35)' : 'none'),
                        '&:hover': {
                            bgcolor: adaptivePlusMode ? '#6d28d9' : (adaptiveMode ? '#d97706' : 'rgba(245, 158, 11, 0.08)'),
                            borderColor: adaptivePlusMode ? '#6d28d9' : '#d97706'
                        }
                    }}
                >
                    {adaptivePlusMode ? 'Adaptive+ ON' : `Adaptive Mode ${adaptiveMode ? 'ON' : 'OFF'}`}
                </Button>
                <Button
                    size="small"
                    variant={showSpeed ? "contained" : "outlined"}
                    onClick={() => setShowSpeed(prev => {
                        const next = !prev;
                        localStorage.setItem('aims_show_speed_mode', next ? 'true' : 'false');
                        return next;
                    })}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18, color: showSpeed ? '#fff' : '#0284c7' }}>speed</span>}
                    title={adaptiveMode ? "Adaptive mode is currently ON (speedometer included)" : (showSpeed ? "Hide Speed Header" : "Show Speed Header")}
                    sx={{
                        textTransform: 'none',
                        fontSize: 12.5,
                        fontWeight: 700,
                        height: 32,
                        borderRadius: '6px',
                        bgcolor: showSpeed ? '#0284c7' : 'transparent',
                        color: showSpeed ? '#ffffff' : '#0284c7',
                        borderColor: '#0284c7',
                        boxShadow: showSpeed ? '0 2px 8px rgba(2, 132, 199, 0.35)' : 'none',
                        '&:hover': {
                            bgcolor: showSpeed ? '#0369a1' : 'rgba(2, 132, 199, 0.08)',
                            borderColor: '#0369a1'
                        }
                    }}
                >
                    Show Speed {showSpeed ? 'ON' : 'OFF'}
                </Button>
                <Button title="Exam Report"
                    size="small"
                    variant="contained"
                    onClick={() => {
                        if (!window.ExamReportModal && window.loadLazyComponent) {
                            window.loadLazyComponent('ExamReportModal', '/static/js/components/ExamReportModal.js?v=2.21')
                                .then(() => {
                                    setExamReportModalReady(true);
                                    setExamReportOpen(true);
                                })
                                .catch(err => {
                                    console.error('Failed to load ExamReportModal:', err);
                                    setExamReportOpen(true);
                                });
                        } else {
                            setExamReportModalReady(true);
                            setExamReportOpen(true);
                        }
                    }}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 17 }}>assessment</span>}
                    sx={{
                        textTransform: 'none', fontSize: 12.5, fontWeight: 700,
                        bgcolor: '#4f46e5', color: '#fff',
                        '&:hover': { bgcolor: '#4338ca' },
                        height: 32,
                        borderRadius: '6px',
                        boxShadow: '0 1px 4px rgba(79,70,229,0.25)'
                    }}
                >
                    Exam Report
                </Button>
                <window.ReportZipButton files={selectedFiles} filesData={filesData} />
                <Button title="Special Report"
                    size="small"
                    variant="contained"
                    onClick={() => {
                        setSpecialReportModalReady(true);
                        setSpecialReportOpen(true);
                    }}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 17 }}>summarize</span>}
                    sx={{
                        textTransform: 'none', fontSize: 12.5, fontWeight: 700,
                        bgcolor: '#0f766e', color: '#fff',
                        '&:hover': { bgcolor: '#115e59' },
                        height: 32,
                        borderRadius: '6px',
                        boxShadow: '0 1px 4px rgba(15,118,110,0.25)'
                    }}
                >
                    Special Report
                </Button>
                <Button title="Print Retests"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>print</span>}
                    size="small"
                    variant="contained"
                    onClick={printRetests}
                    disabled={counts.retest === 0}
                    sx={{
                        textTransform: 'none', fontSize: 13, fontWeight: 700,
                        bgcolor: '#DC2626', color: '#fff',
                        '&:hover': { bgcolor: '#991B1B' },
                        '&.Mui-disabled': { bgcolor: 'rgba(220,38,38,0.3)', color: '#fff' },
                    }}
                >
                    Print Retests <span className="aims-n">{counts.retest}</span>
                </Button>
                <Button title="Print Missing"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>person_off</span>}
                    size="small"
                    variant="contained"
                    onClick={printMissing}
                    disabled={selectedFiles.length === 0}
                    sx={{ fontSize: 12.5, fontWeight: 700, height: 32, borderRadius: '6px' }}
                >
                    PRINT MISSING
                </Button>
            </Box>

            {/* Miniature speed widget — floats bottom-right above the Send Queue */}
            {(adaptiveMode || adaptivePlusMode || showSpeed) && (
                <window.MiniSpeedDock
                    dockRef={cockpitRef}
                    realtimePph={realtimePph}
                    epm={epm}
                    avgEntries={avgEntries}
                    timerDisplay={timerDisplay}
                    timerStatus={timerStatus}
                    sessionCompletedPapers={sessionCompletedPapers}
                    totalStudents={filteredStudents.length}
                    paceHistory={paceHistory}
                    peakPph={peakPph}
                    sessionPph={sessionPph}
                    sessionHistory={sessionHistory}
                    handleResetSpeed={handleResetSpeed}
                    handleExportSessionCSV={handleExportSessionCSV}
                    setSessionHistory={setSessionHistory}
                />
            )}

            {/* Multiselect Batch Action Bar */}
            {(filteredStudents.length > 0 || halfScreen) && (
                <Box
                    sx={{
                        mb: { xs: 1, lg: 2 },
                        p: { xs: 0.75, lg: 1.2 },
                        px: { xs: 1, lg: 2 },
                        bgcolor: selectedKeys.size > 0 ? '#eff6ff' : 'background.paper',
                        border: selectedKeys.size > 0 ? '1.5px solid #3b82f6' : '1px solid rgba(0,0,0,0.08)',
                        borderRadius: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: { xs: 0.75, lg: 1.5 },
                        boxShadow: selectedKeys.size > 0 ? '0 2px 10px rgba(59,130,246,0.12)' : '0 1px 3px rgba(0,0,0,0.03)',
                        transition: 'all 0.15s ease'
                    }}
                >
                    {halfScreen && tierButtons}
                    <Box className="aims-tools" sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, lg: 1.5 }, flexWrap: 'wrap' }}>
                        <Box
                            onClick={handleSelectAll}
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.75,
                                cursor: 'pointer',
                                userSelect: 'none'
                            }}
                        >
                            <Checkbox
                                size="small"
                                checked={filteredStudents.length > 0 && selectedKeys.size === filteredStudents.length}
                                indeterminate={selectedKeys.size > 0 && selectedKeys.size < filteredStudents.length}
                                sx={{ p: 0, color: 'text.secondary', '&.Mui-checked': { color: '#2563c4' } }}
                            />
                            <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.primary' }}>
                                Select All ({filteredStudents.length})
                            </Typography>
                        </Box>

                        <Button title="Select Unsent"
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 17 }}>mark_email_unread</span>}
                            size="small"
                            variant="outlined"
                            onClick={handleSelectAllUnsent}
                            disabled={counts.unsent === 0}
                            sx={{
                                textTransform: 'none',
                                fontSize: 12,
                                fontWeight: 700,
                                height: 28,
                                borderColor: '#eab308',
                                color: '#b45309',
                                bgcolor: 'rgba(234,179,8,0.06)',
                                '&:hover': { borderColor: '#ca8a04', bgcolor: 'rgba(234,179,8,0.12)' }
                            }}
                        >
                            Select Unsent <span className="aims-n">{counts.unsent}</span>
                        </Button>

                        {selectedKeys.size > 0 && (
                            <Chip
                                size="small"
                                label={`${selectedKeys.size} selected`}
                                sx={{
                                    height: 24,
                                    fontSize: 11,
                                    fontWeight: 800,
                                    bgcolor: '#2563c4',
                                    color: '#fff'
                                }}
                            />
                        )}
                    </Box>

                    {selectedKeys.size > 0 && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto' }}>
                            <Button
                                size="small"
                                variant="contained"
                                onClick={handleSendSelected}
                                disabled={selectedSendableCount === 0}
                                startIcon={<span className="material-symbols-rounded" style={{ fontSize: 17 }}>send</span>}
                                sx={{
                                    textTransform: 'none',
                                    fontSize: 12.5,
                                    fontWeight: 800,
                                    height: 32,
                                    bgcolor: '#16a34a',
                                    color: '#fff',
                                    '&:hover': { bgcolor: '#15803d' },
                                    boxShadow: '0 2px 6px rgba(22,163,74,0.3)'
                                }}
                            >
                                Send Selected ({selectedSendableCount})
                            </Button>
                            <Button
                                size="small"
                                variant="text"
                                onClick={handleClearSelection}
                                sx={{
                                    textTransform: 'none',
                                    fontSize: 12,
                                    fontWeight: 600,
                                    color: 'text.secondary'
                                }}
                            >
                                Clear
                            </Button>
                        </Box>
                    )}
                </Box>
            )}

            {loadingCount > 0 && (
                <Box sx={{ mb: 2, p: 1.5, bgcolor: 'rgba(37,99,196,0.06)', border: '1px solid rgba(37,99,196,0.18)', borderRadius: '6px' }}>
                    <Typography sx={{ fontSize: 12, color: '#2563c4', fontWeight: 600 }}>Loading {loadingCount} file{loadingCount === 1 ? '' : 's'}…</Typography>
                </Box>
            )}

            {filteredStudents.length === 0 && loadingCount === 0 ? (
                <Box sx={{ p: 5, textAlign: 'center', bgcolor: 'background.paper', borderRadius: '8px', border: '1px dashed rgba(0,0,0,0.12)' }}>
                    <Typography sx={{ color: 'text.secondary', fontSize: 14 }}>
                        {selectedFiles.length === 0 ? 'Select at least one CSV to begin.' : 'No students match the current filter.'}
                    </Typography>
                </Box>
            ) : (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(auto-fill, minmax(250px, 1fr))', lg: 'repeat(auto-fill, minmax(280px, 1fr))' }, gap: { xs: 1, lg: 1.5 }, width: '100%', minWidth: 0 }}>
                    {filteredStudents.map((s, i) => {
                        const isThisActive = (adaptiveMode || adaptivePlusMode) && activeStudent && (`${activeStudent.file}::${activeStudent.rowIndex}` === `${s.file}::${s.rowIndex}`);
                        return (
                            <React.Fragment key={`${s.file}-${s.rowIndex}`}>
                                <window.CompactStudentCard
                                    student={s}
                                    isSent={isStudentSent(s)}
                                    isSelected={selectedKeys.has(`${s.file}::${s.rowIndex}`)}
                                    onToggleSelect={() => handleToggleSelect(`${s.file}::${s.rowIndex}`)}
                                    onToggleSent={handleToggleSent}
                                    inputRef={i === 0 ? firstScoreInputRef : undefined}
                                    onScoreEnter={focusSearch}
                                    onSendTriggered={focusSearch}
                                    enterSends={enterSends}
                                    onQuickAssignImp={handleQuickAssignImp}
                                    onQuickEditSubjects={handleQuickEditSubjects}
                                    onExpand={() => setExpanded({ file: s.file, rowIndex: s.rowIndex })}
                                    onQuickScoreSave={v => handleQuickScoreSave(s, v)}
                                    isActivePaper={isThisActive}
                                    onSelectActivePaper={() => selectStudentForGrading(s)}
                                    gradingPanel={(adaptiveMode || adaptivePlusMode) ? miniGradingPanel : null}
                                    adaptiveMode={adaptiveMode}
                                    onActivity={registerActivity}
                                />
                                {isThisActive && adaptivePlusMode && adaptivePlusPanel}
                            </React.Fragment>
                        );
                    })}
                </Box>
            )}

            <Dialog
                open={!!expanded}
                onClose={() => setExpanded(null)}
                maxWidth="sm"
                fullWidth
                PaperProps={{ sx: { bgcolor: '#ffffff', borderRadius: '12px', m: { xs: 1, sm: 3 }, width: { xs: 'calc(100% - 16px)', sm: '100%' } } }}
            >
                {expandedStudent && (
                    <>
                        <DialogTitle sx={{ bgcolor: '#f9f8f6', borderBottom: '1px solid rgba(0,0,0,0.08)', py: { xs: 1.5, sm: 2 }, px: { xs: 2, sm: 3 }, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <Box>
                                {(() => {
                                    const expandedPhone = expandedStudent.row[2] || expandedStudent.phone || '';
                                    const hasNoPhone = !expandedPhone || !String(expandedPhone).trim() || String(expandedPhone).trim() === '0';
                                    const att = expandedStudent.attendanceMatch;
                                    return (
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                            <Typography
                                                title={hasNoPhone ? "No phone number provided" : undefined}
                                                sx={{
                                                    fontSize: 16,
                                                    fontWeight: 800,
                                                    display: 'inline-block',
                                                    ...(hasNoPhone ? {
                                                        border: '1.5px solid #dc2626',
                                                        borderRadius: '6px',
                                                        px: 1,
                                                        py: 0.25,
                                                        bgcolor: 'rgba(220, 38, 38, 0.05)',
                                                        color: '#b91c1c'
                                                    } : {})
                                                }}
                                            >
                                                {expandedStudent.row[1]}
                                            </Typography>
                                            {expandedStudent.inAttendance === false && (
                                                <Chip
                                                    size="small"
                                                    label="Not in Attendance"
                                                    title="Student is not found in the biometric attendance system (excluded from reports)"
                                                    sx={{ height: 18, fontSize: 9.5, fontWeight: 800, bgcolor: '#fee2e2', color: '#dc2626', border: '1px solid #f87171' }}
                                                />
                                            )}
                                            {att && att.matched && (
                                                att.exact_name ? (
                                                    <Chip
                                                        size="small"
                                                        label={
                                                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.35 }}>
                                                                <span>Smart DB: Synced</span>
                                                                <span className="material-symbols-rounded" style={{ fontSize: 12 }}>check</span>
                                                            </Box>
                                                        }
                                                        sx={{ height: 18, fontSize: 9.5, fontWeight: 800, bgcolor: '#dcfce7', color: '#15803d', border: '1px solid #86efac' }}
                                                    />
                                                ) : (
                                                    <Chip
                                                        size="small"
                                                        label={`Smart DB: ${att.db_name}`}
                                                        title="Name differs from attendance database. Click below to sync."
                                                        sx={{ height: 18, fontSize: 9.5, fontWeight: 800, bgcolor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}
                                                    />
                                                )
                                            )}
                                        </Box>
                                    );
                                })()}
                                <Typography sx={{ fontSize: 11, color: 'text.secondary', fontFamily: 'monospace', mt: 0.25 }}>{expanded.file.replace(/\.csv$/i, '')}</Typography>
                            </Box>
                            <Button size="small" onClick={() => setExpanded(null)} sx={{ minWidth: 0, color: 'text.secondary' }}>
                                <span className="material-symbols-rounded" style={{ fontSize: 18 }}>close</span>
                            </Button>
                        </DialogTitle>
                        <DialogContent sx={{ p: 3 }}>
                            <window.StudentCard
                                headers={expandedStudent.data.headers}
                                row={expandedStudent.row}
                                rowIndex={expanded.rowIndex}
                                filename={expanded.file}
                                allFiles={files}
                                attendanceMatch={expandedStudent.attendanceMatch}
                                onAttendanceUpdated={(idx, updatedMatch) => {
                                    setFilesData(prev => {
                                        const cur = prev[expanded.file];
                                        if (!cur) return prev;
                                        const nextAtt = [...(cur.attendance_matches || [])];
                                        nextAtt[idx] = updatedMatch;
                                        const nextInAtt = [...(cur.in_attendance || [])];
                                        nextInAtt[idx] = Boolean(updatedMatch?.matched);
                                        return {
                                            ...prev,
                                            [expanded.file]: {
                                                ...cur,
                                                attendance_matches: nextAtt,
                                                in_attendance: nextInAtt
                                            }
                                        };
                                    });
                                }}
                                onSave={(idx, newRow) => { handleFullRowSave(expanded.file, idx, newRow); }}
                                onDelete={() => {
                                    setExpanded(null);
                                    setFilesData(prev => ({
                                        ...prev,
                                        [expanded.file]: {
                                            ...prev[expanded.file],
                                            rows: prev[expanded.file].rows.filter((_, idx) => idx !== expanded.rowIndex).map((r, i) => {
                                                const updated = [...r];
                                                updated[0] = String(i + 1);
                                                return updated;
                                            })
                                        }
                                    }));
                                }}
                                onMove={async (targetFile) => {
                                    setExpanded(null);
                                    if (onRefreshFiles) await onRefreshFiles();
                                    setFilesData(prev => {
                                        const next = { ...prev };
                                        if (expanded && next[expanded.file]) {
                                            next[expanded.file] = {
                                                ...next[expanded.file],
                                                rows: next[expanded.file].rows.filter((_, idx) => idx !== expanded.rowIndex).map((r, i) => {
                                                    const updated = [...r];
                                                    updated[0] = String(i + 1);
                                                    return updated;
                                                })
                                            };
                                        }
                                        if (next[targetFile]) {
                                            delete next[targetFile];
                                        }
                                        return next;
                                    });
                                    setSelectedFiles(prev => prev.includes(targetFile) ? prev : [...prev, targetFile]);
                                }}
                                winInputSx={winInputSx}
                            />
                        </DialogContent>
                    </>
                )}
            </Dialog>

            {/* Create Class Dialog */}
            <Dialog open={createClassOpen} onClose={() => setCreateClassOpen(false)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: '12px' } }}>
                <DialogTitle sx={{ fontWeight: 800, fontSize: 16, pb: 1 }}>Create New Class</DialogTitle>
                <DialogContent>
                    <TextField
                        autoFocus
                        label="Class CSV Name (e.g. B2_GIRLS)"
                        fullWidth
                        size="small"
                        value={newClassName}
                        onChange={e => setNewClassName(e.target.value)}
                        sx={{ ...winInputSx, mt: 1.5 }}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setCreateClassOpen(false)} sx={{ color: 'text.secondary', textTransform: 'none', fontWeight: 600 }}>Cancel</Button>
                    <Button onClick={handleCreateClass} variant="contained" disabled={creatingClass || !newClassName.trim()} sx={{ bgcolor: '#2563c4', textTransform: 'none', fontWeight: 700 }}>
                        {creatingClass ? "Creating..." : "Create"}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Add Student Dialog */}
            <Dialog open={addStudentOpen} onClose={() => setAddStudentOpen(false)} fullWidth maxWidth="xs" PaperProps={{ sx: { borderRadius: '12px' } }}>
                <DialogTitle sx={{ fontWeight: 800, fontSize: 16, pb: 1 }}>Add New Student</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1.5 }}>
                    <Box>
                        <Typography sx={{ fontSize: 11, fontWeight: 700, mb: 0.5, color: 'text.secondary', textTransform: 'uppercase' }}>Target Class</Typography>
                        <Select
                            fullWidth
                            size="small"
                            value={addStudentClass}
                            onChange={e => setAddStudentClass(e.target.value)}
                            input={<OutlinedInput sx={{ bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px' }} />}
                            sx={{ fontSize: 13 }}
                        >
                            {selectedFiles.map(f => (
                                <MenuItem key={f} value={f} sx={{ fontSize: 13 }}>{f}</MenuItem>
                            ))}
                        </Select>
                    </Box>
                    <TextField
                        label="Student Name"
                        fullWidth
                        size="small"
                        value={addStudentName}
                        onChange={e => setAddStudentName(e.target.value)}
                        sx={winInputSx}
                    />
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '1px' }}>Contacts</Typography>
                        {addStudentPhones.map((phone, idx) => (
                            <Box key={idx} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <TextField
                                    label={`Contact ${idx + 1}`}
                                    fullWidth
                                    size="small"
                                    value={phone}
                                    onChange={e => {
                                        const newPhones = [...addStudentPhones];
                                        newPhones[idx] = e.target.value;
                                        setAddStudentPhones(newPhones);
                                    }}
                                    sx={winInputSx}
                                />
                                {addStudentPhones.length > 1 && (
                                    <IconButton size="small" color="error" onClick={() => {
                                        setAddStudentPhones(addStudentPhones.filter((_, i) => i !== idx));
                                    }}>
                                        <span className="material-symbols-rounded" style={{ fontSize: 16 }}>close</span>
                                    </IconButton>
                                )}
                            </Box>
                        ))}
                        <Button size="small" variant="outlined" onClick={() => setAddStudentPhones([...addStudentPhones, ''])} sx={{ alignSelf: 'flex-start', textTransform: 'none', fontWeight: 600 }}>
                            + Add Contact
                        </Button>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setAddStudentOpen(false)} sx={{ color: 'text.secondary', textTransform: 'none', fontWeight: 600 }}>Cancel</Button>
                    <Button onClick={handleAddStudent} variant="contained" disabled={addingStudent || !addStudentName.trim() || !addStudentClass} sx={{ bgcolor: '#2563c4', textTransform: 'none', fontWeight: 700 }}>
                        {addingStudent ? "Adding..." : "Add Student"}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Add Exam Dialog */}
            <Dialog open={addExamOpen} onClose={() => setAddExamOpen(false)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: '12px' } }}>
                <DialogTitle sx={{ fontWeight: 800, fontSize: 16, pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <span>Add New Exam Column</span>
                </DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1.5 }}>
                    <window.AnswerKeyJsonSection
                        value={answerKeyJsonText}
                        onChange={handleAnswerKeyJsonChange}
                        required={true}
                    />

                    <Box>
                        <Typography sx={{ fontSize: 11, fontWeight: 700, mb: 0.5, color: 'text.secondary', textTransform: 'uppercase' }}>Target Class</Typography>
                        <Select
                            multiple
                            fullWidth
                            size="small"
                            value={examClass}
                            onChange={(e) => setExamClass(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                            input={<OutlinedInput sx={{ bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px' }} />}
                            renderValue={(selected) => selected.join(', ')}
                            sx={{ fontSize: 13 }}
                        >
                            {selectedFiles.map(f => (
                                <MenuItem key={f} value={f} sx={{ fontSize: 13 }}>
                                    <Checkbox checked={examClass.indexOf(f) > -1} size="small" />
                                    <ListItemText primary={f} primaryTypographyProps={{ fontSize: 13 }} />
                                </MenuItem>
                            ))}
                        </Select>
                    </Box>
                    <Box>
                        <Typography sx={{ fontSize: 11, fontWeight: 700, mb: 0.5, color: 'text.secondary', textTransform: 'uppercase' }}>Exam Type</Typography>
                        <Select
                            fullWidth
                            size="small"
                            value={examType}
                            onChange={e => {
                                const newType = e.target.value;
                                setExamType(newType);
                                if (newType === 'IMPROVEMENT DAILY EXAMS') {
                                    const subStr = CANONICAL_IMP_SUBJECTS.filter(s => selectedImpSubjects.includes(s.name)).map(s => s.code).join('');
                                    setExamSubjects(subStr || 'PCMB');
                                    const total = selectedImpSubjects.reduce((sum, s) => sum + (parseFloat(impSubjectScores[s]) || 0), 0);
                                    setExamMaxScore(String(total));
                                }
                            }}
                            input={<OutlinedInput sx={{ bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px' }} />}
                            sx={{ fontSize: 13 }}
                        >
                            <MenuItem value="DAILY EXAMS" sx={{ fontSize: 13 }}>DAILY EXAMS</MenuItem>
                            <MenuItem value="CUMULATIVE EXAMS" sx={{ fontSize: 13 }}>CUMULATIVE EXAMS</MenuItem>
                            <MenuItem value="IMPROVEMENT DAILY EXAMS" sx={{ fontSize: 13 }}>IMPROVEMENT DAILY EXAMS</MenuItem>
                        </Select>
                    </Box>
                    <TextField
                        label="Exam Date (e.g. 30/05)"
                        fullWidth
                        size="small"
                        value={examDate}
                        onChange={e => setExamDate(e.target.value)}
                        sx={winInputSx}
                    />

                    {examType === 'IMPROVEMENT DAILY EXAMS' ? (
                        <Box sx={{ p: 1.5, bgcolor: 'rgba(99, 102, 241, 0.04)', border: '1px solid rgba(99, 102, 241, 0.15)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    Subjects & Individual Max Marks
                                </Typography>
                                <Chip label={`Total Max: ${examMaxScore}`} size="small" sx={{ height: 22, fontSize: 11, fontWeight: 800, bgcolor: '#4f46e5', color: '#fff' }} />
                            </Box>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {CANONICAL_IMP_SUBJECTS.map(subj => {
                                    const isChecked = selectedImpSubjects.includes(subj.name);
                                    return (
                                        <Box key={subj.name} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: isChecked ? 'rgba(255,255,255,0.8)' : 'transparent', px: 1, py: 0.25, borderRadius: '6px', border: isChecked ? '1px solid rgba(99, 102, 241, 0.2)' : '1px solid transparent' }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                <Checkbox
                                                    size="small"
                                                    checked={isChecked}
                                                    onChange={e => updateImpSubjectSelection(subj.name, e.target.checked)}
                                                    sx={{ p: 0.5, color: '#6366f1', '&.Mui-checked': { color: '#4f46e5' } }}
                                                />
                                                <Typography sx={{ fontSize: 12.5, fontWeight: isChecked ? 700 : 500, color: isChecked ? 'text.primary' : 'text.secondary' }}>
                                                    {subj.name} ({subj.code})
                                                </Typography>
                                            </Box>
                                            {isChecked && (
                                                <TextField
                                                    size="small"
                                                    label="Max Marks"
                                                    type="number"
                                                    value={impSubjectScores[subj.name] || ''}
                                                    onChange={e => updateImpSubjectScore(subj.name, e.target.value)}
                                                    sx={{ width: 85, '& .MuiOutlinedInput-root': { height: 28, fontSize: 12, bgcolor: '#fff' } }}
                                                />
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>
                    ) : (
                        <>
                            <TextField
                                label="Exam Subject (e.g. PHY)"
                                fullWidth
                                size="small"
                                value={examSubjects}
                                onChange={e => setExamSubjects(e.target.value)}
                                sx={winInputSx}
                            />
                            <TextField
                                label="Max Score"
                                type="number"
                                fullWidth
                                size="small"
                                value={examMaxScore}
                                onChange={e => setExamMaxScore(e.target.value)}
                                sx={winInputSx}
                            />
                        </>
                    )}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setAddExamOpen(false)} sx={{ color: 'text.secondary', textTransform: 'none', fontWeight: 600 }}>Cancel</Button>
                    <Button
                        onClick={handleAddExam}
                        variant="contained"
                        disabled={addingExam || !answerKeyParseResult.valid || !examDate.trim() || !examSubjects.trim() || examClass.length === 0}
                        sx={{ bgcolor: '#2563c4', textTransform: 'none', fontWeight: 700 }}
                    >
                        {addingExam ? "Adding..." : "Add Exam Column"}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Edit Exam Dialog */}
            <Dialog open={editExamOpen} onClose={() => setEditExamOpen(false)} fullWidth maxWidth="sm" PaperProps={{ sx: { borderRadius: '12px' } }}>
                <DialogTitle sx={{ fontWeight: 800, fontSize: 16, pb: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <span>Edit Exam Info</span>
                    {effectiveExamHeader && (
                        <Chip 
                            label={viewExam === 'latest' ? `Latest: ${effectiveExamHeader}` : effectiveExamHeader} 
                            size="small" 
                            sx={{ fontSize: 11, fontWeight: 700, bgcolor: 'rgba(37,99,196,0.1)', color: '#2563c4' }} 
                        />
                    )}
                </DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1.5 }}>
                    <Box>
                        <Typography sx={{ fontSize: 11, fontWeight: 700, mb: 0.5, color: 'text.secondary', textTransform: 'uppercase' }}>Exam Type</Typography>
                        <Select
                            fullWidth
                            size="small"
                            value={editExamType}
                            onChange={e => {
                                const newType = e.target.value;
                                setEditExamType(newType);
                                if (newType === 'IMPROVEMENT DAILY EXAMS') {
                                    const subStr = CANONICAL_IMP_SUBJECTS.filter(s => editSelectedImpSubjects.includes(s.name)).map(s => s.code).join('');
                                    setEditExamSubjects(subStr || 'PCMB');
                                    const total = editSelectedImpSubjects.reduce((sum, s) => sum + (parseFloat(editImpSubjectScores[s]) || 0), 0);
                                    setEditExamMaxScore(String(total));
                                }
                            }}
                            input={<OutlinedInput sx={{ bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px' }} />}
                            sx={{ fontSize: 13 }}
                        >
                            <MenuItem value="DAILY EXAMS" sx={{ fontSize: 13 }}>DAILY EXAMS</MenuItem>
                            <MenuItem value="CUMULATIVE EXAMS" sx={{ fontSize: 13 }}>CUMULATIVE EXAMS</MenuItem>
                            <MenuItem value="IMPROVEMENT DAILY EXAMS" sx={{ fontSize: 13 }}>IMPROVEMENT DAILY EXAMS</MenuItem>
                        </Select>
                    </Box>
                    <TextField
                        label="Exam Date (e.g. 30/05)"
                        fullWidth
                        size="small"
                        value={editExamDate}
                        onChange={e => setEditExamDate(e.target.value)}
                        sx={winInputSx}
                    />

                    {editExamType === 'IMPROVEMENT DAILY EXAMS' ? (
                        <Box sx={{ p: 1.5, bgcolor: 'rgba(99, 102, 241, 0.04)', border: '1px solid rgba(99, 102, 241, 0.15)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: 1 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                    Subjects & Individual Max Marks
                                </Typography>
                                <Chip label={`Total Max: ${editExamMaxScore}`} size="small" sx={{ height: 22, fontSize: 11, fontWeight: 800, bgcolor: '#4f46e5', color: '#fff' }} />
                            </Box>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {CANONICAL_IMP_SUBJECTS.map(subj => {
                                    const isChecked = editSelectedImpSubjects.includes(subj.name);
                                    return (
                                        <Box key={subj.name} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', bgcolor: isChecked ? 'rgba(255,255,255,0.8)' : 'transparent', px: 1, py: 0.25, borderRadius: '6px', border: isChecked ? '1px solid rgba(99, 102, 241, 0.2)' : '1px solid transparent' }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                <Checkbox
                                                    size="small"
                                                    checked={isChecked}
                                                    onChange={e => updateEditImpSubjectSelection(subj.name, e.target.checked)}
                                                    sx={{ p: 0.5, color: '#6366f1', '&.Mui-checked': { color: '#4f46e5' } }}
                                                />
                                                <Typography sx={{ fontSize: 12.5, fontWeight: isChecked ? 700 : 500, color: isChecked ? 'text.primary' : 'text.secondary' }}>
                                                    {subj.name} ({subj.code})
                                                </Typography>
                                            </Box>
                                            {isChecked && (
                                                <TextField
                                                    size="small"
                                                    label="Max Marks"
                                                    type="number"
                                                    value={editImpSubjectScores[subj.name] || ''}
                                                    onChange={e => updateEditImpSubjectScore(subj.name, e.target.value)}
                                                    sx={{ width: 85, '& .MuiOutlinedInput-root': { height: 28, fontSize: 12, bgcolor: '#fff' } }}
                                                />
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>
                    ) : (
                        <>
                            <TextField
                                label="Exam Subject (e.g. PHY)"
                                fullWidth
                                size="small"
                                value={editExamSubjects}
                                onChange={e => setEditExamSubjects(e.target.value)}
                                sx={winInputSx}
                            />
                            <TextField
                                label="Max Score"
                                type="number"
                                fullWidth
                                size="small"
                                value={editExamMaxScore}
                                onChange={e => setEditExamMaxScore(e.target.value)}
                                sx={winInputSx}
                            />
                        </>
                    )}
                    <window.AnswerKeyJsonSection
                        value={editAnswerKeyJsonText}
                        onChange={handleEditAnswerKeyJsonChange}
                        required={false}
                        loadingExisting={editAkLoading}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button 
                        onClick={handleDeleteExam} 
                        variant="text" 
                        color="error" 
                        disabled={updatingExam}
                        sx={{ textTransform: 'none', fontWeight: 600 }}
                    >
                        {updatingExam ? "Deleting..." : "Delete Exam"}
                    </Button>
                    <Box sx={{ flex: 1 }} />
                    <Button onClick={() => setEditExamOpen(false)} sx={{ color: 'text.secondary', textTransform: 'none', fontWeight: 600 }}>Cancel</Button>
                    <Button onClick={handleEditExam} variant="contained" disabled={updatingExam || !editExamDate.trim() || !editExamSubjects.trim() || (Boolean(editAnswerKeyJsonText.trim()) && !editAkParseResult.valid)} sx={{ bgcolor: '#2563c4', textTransform: 'none', fontWeight: 700 }}>
                        {updatingExam ? "Saving..." : "Save Changes"}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Export Contacts as VCF Dialog */}
            <Dialog 
                open={exportVcfOpen} 
                onClose={() => setExportVcfOpen(false)} 
                fullWidth 
                maxWidth="md" 
                PaperProps={{ sx: { borderRadius: '12px', bgcolor: '#ffffff' } }}
            >
                <DialogTitle sx={{ bgcolor: '#f9f8f6', borderBottom: '1px solid rgba(0,0,0,0.08)', py: 2, px: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box sx={{ width: 34, height: 34, borderRadius: '8px', bgcolor: 'rgba(29, 143, 110, 0.1)', color: '#1d8f6e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span className="material-symbols-rounded" style={{ fontSize: 20 }}>contact_phone</span>
                        </Box>
                        <Box>
                            <Typography sx={{ fontSize: 16, fontWeight: 800, color: 'text.primary', lineHeight: 1.2 }}>
                                Export Contacts as VCF
                            </Typography>
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary', mt: 0.3 }}>
                                Standard vCard file formatted with name format <strong>CLASS NAME</strong>
                            </Typography>
                        </Box>
                    </Box>
                    <IconButton size="small" onClick={() => setExportVcfOpen(false)} sx={{ color: 'text.secondary' }}>
                        <span className="material-symbols-rounded" style={{ fontSize: 18 }}>close</span>
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                    {/* Format Information Callout */}
                    <Box sx={{ p: 2, borderRadius: '8px', bgcolor: '#edf8f4', border: '1px solid rgba(29, 143, 110, 0.25)', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#1d8f6e' }}>badge</span>
                            <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: '#1d8f6e' }}>
                                Contact Name Format: <code style={{ background: 'rgba(29,143,110,0.15)', padding: '2px 6px', borderRadius: 4, fontFamily: 'monospace' }}>CLASS NAME</code>
                            </Typography>
                        </Box>
                        <Typography sx={{ fontSize: 11.5, color: '#2c3e50', pl: 3.25 }}>
                            Each contact card is formatted using the base class name (e.g., <strong>A1 ABSHARUL HASAN K</strong>, <strong>B1 AMEER HAFIS V</strong>, <strong>B2 ADINA KP</strong>, <strong>B3 AHAMMED P</strong> without <code>_BOYS</code>, <code>_GIRLS</code>, or <code>_CS</code> suffixes). Includes all parent WhatsApp numbers.
                        </Typography>
                    </Box>

                    {/* Classes Selection & Filters */}
                    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2, alignItems: { xs: 'stretch', md: 'flex-end' } }}>
                        <Box sx={{ flex: 1 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
                                <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Select Classes / Files ({vcfSelectedFiles.length} of {files.length} selected)
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                    <Button 
                                        size="small" 
                                        onClick={() => setVcfSelectedFiles([...files])}
                                        sx={{ fontSize: 11, py: 0, px: 0.75, minWidth: 0, textTransform: 'none', fontWeight: 600, color: '#2563c4' }}
                                    >
                                        Select All
                                    </Button>
                                    <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>|</Typography>
                                    <Button 
                                        size="small" 
                                        onClick={() => setVcfSelectedFiles(selectedFiles.length > 0 ? [...selectedFiles] : [...files])}
                                        sx={{ fontSize: 11, py: 0, px: 0.75, minWidth: 0, textTransform: 'none', fontWeight: 600, color: '#2563c4' }}
                                    >
                                        Active View Only
                                    </Button>
                                    <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>|</Typography>
                                    <Button 
                                        size="small" 
                                        onClick={() => setVcfSelectedFiles([])}
                                        sx={{ fontSize: 11, py: 0, px: 0.75, minWidth: 0, textTransform: 'none', fontWeight: 600, color: 'text.secondary' }}
                                    >
                                        Clear
                                    </Button>
                                </Box>
                            </Box>
                            <Select
                                multiple
                                fullWidth
                                size="small"
                                value={vcfSelectedFiles}
                                onChange={(e) => setVcfSelectedFiles(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                                input={<OutlinedInput sx={{ height: 38, bgcolor: 'rgba(0,0,0,0.02)', borderRadius: '6px' }} />}
                                renderValue={(selected) => {
                                    if (selected.length === 0) return 'No files selected';
                                    if (selected.length === files.length) return `All Classes (${files.length} files)`;
                                    return selected.map(f => f.replace(/\.csv$/i, '')).join(', ');
                                }}
                                sx={{ fontSize: 13 }}
                            >
                                {files.map(f => (
                                    <MenuItem key={f} value={f} sx={{ fontSize: 13 }}>
                                        <Checkbox checked={vcfSelectedFiles.indexOf(f) > -1} size="small" />
                                        <ListItemText primary={f.replace(/\.csv$/i, '')} secondary={f} primaryTypographyProps={{ fontSize: 13, fontWeight: 600 }} secondaryTypographyProps={{ fontSize: 11 }} />
                                    </MenuItem>
                                ))}
                            </Select>
                        </Box>
                        <Box sx={{ width: { xs: '100%', md: 240 } }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em', mb: 0.75 }}>
                                Filter Preview
                            </Typography>
                            <TextField
                                placeholder="Search name or phone..."
                                size="small"
                                fullWidth
                                value={vcfSearch}
                                onChange={e => setVcfSearch(e.target.value)}
                                sx={{ ...winInputSx, '& .MuiOutlinedInput-root': { ...winInputSx['& .MuiOutlinedInput-root'], height: 38 } }}
                            />
                        </Box>
                    </Box>

                    {/* Summary Statistics */}
                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap', p: 1.5, bgcolor: '#f9f8f6', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.06)' }}>
                        <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', mr: 1 }}>Summary:</Typography>
                        <Chip 
                            size="small" 
                            label={`Total Contacts: ${vcfPreviewData ? vcfPreviewData.total_contacts : 0}`} 
                            sx={{ fontSize: 12, fontWeight: 700, bgcolor: 'rgba(37,99,196,0.1)', color: '#2563c4' }} 
                        />
                        <Chip 
                            size="small" 
                            label={`With Phone: ${vcfPreviewData ? vcfPreviewData.total_with_phone : 0}`} 
                            sx={{ fontSize: 12, fontWeight: 700, bgcolor: 'rgba(29,143,110,0.1)', color: '#1d8f6e' }} 
                        />
                        <Chip 
                            size="small" 
                            label={`Classes: ${vcfPreviewData ? vcfPreviewData.classes_count : 0}`} 
                            sx={{ fontSize: 12, fontWeight: 600, bgcolor: 'rgba(0,0,0,0.06)', color: 'text.primary' }} 
                        />
                        {vcfLoading && (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto' }}>
                                <CircularProgress size={16} />
                                <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>Loading contacts...</Typography>
                            </Box>
                        )}
                    </Box>

                    {/* Live Contact Preview List */}
                    <Box>
                        <Typography sx={{ fontSize: 11.5, fontWeight: 700, color: 'text.secondary', mb: 1, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Preview Contacts List:
                        </Typography>
                        <Paper variant="outlined" sx={{ maxHeight: 280, overflowY: 'auto', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.08)' }}>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f4f2ee', color: 'text.secondary', width: 45 }}>#</TableCell>
                                        <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f4f2ee', color: 'text.secondary' }}>Contact Name (CLASS NAME)</TableCell>
                                        <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f4f2ee', color: 'text.secondary', width: 110 }}>Class</TableCell>
                                        <TableCell sx={{ fontWeight: 700, fontSize: 11, bgcolor: '#f4f2ee', color: 'text.secondary' }}>Phone Numbers</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {(() => {
                                        if (vcfLoading) {
                                            return (
                                                <TableRow>
                                                    <TableCell colSpan={4} sx={{ textAlign: 'center', py: 4 }}>
                                                        <CircularProgress size={24} />
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        }
                                        const list = (vcfPreviewData?.contacts || []).filter(c => {
                                            if (!vcfSearch.trim()) return true;
                                            const q = vcfSearch.toLowerCase();
                                            return c.formatted_name.toLowerCase().includes(q) || 
                                                   c.name.toLowerCase().includes(q) || 
                                                   (c.base_class || '').toLowerCase().includes(q) ||
                                                   c.class.toLowerCase().includes(q) ||
                                                   (c.phones || []).some(p => p.includes(q)) ||
                                                   (c.raw_phone || '').includes(q);
                                        });

                                        if (list.length === 0) {
                                            return (
                                                <TableRow>
                                                    <TableCell colSpan={4} sx={{ textAlign: 'center', py: 4, color: 'text.secondary', fontSize: 13 }}>
                                                        {vcfSelectedFiles.length === 0 ? 'No files selected. Please select at least one class.' : 'No contacts match the filter.'}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        }

                                        return list.map((c, idx) => (
                                            <TableRow key={`${c.file}-${c.name}-${idx}`} sx={{ '&:hover': { bgcolor: 'rgba(0,0,0,0.02)' } }}>
                                                <TableCell sx={{ fontSize: 11.5, color: 'text.secondary', py: 0.75 }}>{idx + 1}</TableCell>
                                                <TableCell sx={{ fontSize: 12.5, fontWeight: 700, color: 'text.primary', py: 0.75 }}>
                                                    {c.formatted_name}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: 11.5, py: 0.75 }}>
                                                    <Typography component="span" sx={{ fontWeight: 700, fontSize: 12, color: '#2563c4' }}>
                                                        {c.base_class || c.class}
                                                    </Typography>
                                                    {c.class && c.base_class && c.class !== c.base_class && (
                                                        <Typography component="span" sx={{ fontSize: 10, color: 'text.disabled', ml: 0.5, fontFamily: 'monospace' }}>
                                                            ({c.class})
                                                        </Typography>
                                                    )}
                                                </TableCell>
                                                <TableCell sx={{ py: 0.75 }}>
                                                    {c.phones && c.phones.length > 0 ? (
                                                        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                                                            {c.phones.map((ph, pIdx) => (
                                                                <Chip 
                                                                    key={pIdx} 
                                                                    label={ph} 
                                                                    size="small" 
                                                                    sx={{ fontSize: 11, height: 20, bgcolor: 'rgba(29, 143, 110, 0.08)', color: '#1d8f6e', fontFamily: 'monospace' }} 
                                                                />
                                                            ))}
                                                        </Box>
                                                    ) : (
                                                        <Typography sx={{ fontSize: 11, color: '#dc2626', fontStyle: 'italic' }}>
                                                            No phone
                                                        </Typography>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ));
                                    })()}
                                </TableBody>
                            </Table>
                        </Paper>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5, pt: 1.5, borderTop: '1px solid rgba(0,0,0,0.08)', bgcolor: '#f9f8f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                        {vcfPreviewData?.total_contacts || 0} contact card{(vcfPreviewData?.total_contacts === 1 ? '' : 's')} ready to export
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <Button 
                            onClick={() => setExportVcfOpen(false)} 
                            sx={{ color: 'text.secondary', textTransform: 'none', fontWeight: 600 }}
                        >
                            Cancel
                        </Button>
                        <Button 
                            onClick={handleDownloadVcf} 
                            variant="contained" 
                            disabled={vcfLoading || vcfSelectedFiles.length === 0 || !vcfPreviewData || vcfPreviewData.total_contacts === 0} 
                            startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>download</span>}
                            sx={{ 
                                bgcolor: '#1d8f6e', 
                                '&:hover': { bgcolor: '#166e54' }, 
                                textTransform: 'none', 
                                fontWeight: 700,
                                px: 2.5
                            }}
                        >
                            Download VCF (.vcf)
                        </Button>
                    </Box>
                </DialogActions>
            </Dialog>

            {/* Manage Improvement Subjects Dialog */}
            <Dialog 
                open={manageImpOpen} 
                onClose={() => setManageImpOpen(false)} 
                maxWidth="md" 
                fullWidth
                PaperProps={{ sx: { bgcolor: '#ffffff', borderRadius: '12px', maxHeight: '90vh' } }}
            >
                <DialogTitle sx={{ bgcolor: '#f9f8f6', borderBottom: '1px solid rgba(0,0,0,0.08)', py: 2, px: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                        <span className="material-symbols-rounded" style={{ color: '#6366f1', fontSize: 24 }}>edit_note</span>
                        <Box>
                            <Typography sx={{ fontSize: 16, fontWeight: 800, color: 'text.primary' }}>
                                Manage Student Improvement Subjects
                            </Typography>
                        </Box>
                    </Box>
                    <Button size="small" onClick={() => setManageImpOpen(false)} sx={{ minWidth: 0, color: 'text.secondary' }}>
                        <span className="material-symbols-rounded" style={{ fontSize: 18 }}>close</span>
                    </Button>
                </DialogTitle>

                <DialogContent sx={{ p: 2.5 }}>
                    {/* Add New Student to Improvement Section */}
                    <Paper sx={{ p: 2, mb: 2.5, bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                            <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: '#4338ca', display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                <span className="material-symbols-rounded" style={{ fontSize: 18 }}>person_add</span>
                                Add / Assign Student to Improvement Roster
                            </Typography>
                            {unregisteredClassStudents.length > 0 && (
                                <Chip 
                                    label={`${unregisteredClassStudents.length} not in the list`} 
                                    size="small" 
                                    sx={{ height: 20, fontSize: 10, fontWeight: 700, bgcolor: '#fef2f2', color: '#dc2626', border: '1px solid rgba(220,38,38,0.2)' }} 
                                />
                            )}
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                            {unregisteredClassStudents.length > 0 && (
                                <FormControl size="small" sx={{ minWidth: 220, flex: 1 }}>
                                    <Select
                                        value=""
                                        displayEmpty
                                        onChange={e => {
                                            const val = e.target.value;
                                            if (val) {
                                                const found = unregisteredClassStudents.find(s => s.clean_name === val);
                                                if (found) {
                                                    setNewImpName(found.clean_name);
                                                    setNewImpClass(found.class);
                                                }
                                            }
                                        }}
                                        input={<OutlinedInput sx={{ bgcolor: '#ffffff', height: 36, fontSize: 12.5 }} />}
                                    >
                                        <MenuItem value="" disabled sx={{ fontSize: 12.5, color: '#94a3b8' }}>
                                            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                                <span className="material-symbols-rounded" style={{ fontSize: 15 }}>bolt</span>
                                                <span>Pick unregistered student from {impClassFilter === 'All' ? 'class' : impClassFilter} roster…</span>
                                            </Box>
                                        </MenuItem>
                                        {unregisteredClassStudents.map(s => (
                                            <MenuItem key={`${s.class}-${s.clean_name}`} value={s.clean_name} sx={{ fontSize: 12.5 }}>
                                                <strong>{s.class}</strong> · {s.clean_name}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            )}
                            <TextField
                                size="small"
                                placeholder="Or type Student Name (e.g. AMNA P)"
                                value={newImpName}
                                onChange={e => setNewImpName(e.target.value)}
                                sx={{ minWidth: 200, flex: 1, '& .MuiOutlinedInput-root': { bgcolor: '#ffffff', height: 36, fontSize: 12.5 } }}
                            />
                            <Select
                                size="small"
                                value={newImpClass}
                                onChange={e => setNewImpClass(e.target.value)}
                                sx={{ minWidth: 90, bgcolor: '#ffffff', height: 36, fontSize: 12.5 }}
                            >
                                {(impAvailableClasses.length > 0 ? impAvailableClasses : ['B1', 'B2', 'B3']).map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                            </Select>
                            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                {CANONICAL_IMP_SUBJECTS.map(subj => {
                                    const isSel = newImpSubjs.includes(subj.name);
                                    return (
                                        <Chip
                                            key={subj.code}
                                            label={`${subj.code} · ${subj.name}`}
                                            size="small"
                                            onClick={() => {
                                                setNewImpSubjs(prev => prev.includes(subj.name) ? prev.filter(s => s !== subj.name) : [...prev, subj.name]);
                                            }}
                                            sx={{
                                                fontSize: 11,
                                                height: 26,
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                bgcolor: isSel ? '#6366f1' : 'rgba(0,0,0,0.04)',
                                                color: isSel ? '#ffffff' : 'text.secondary',
                                                '&:hover': { bgcolor: isSel ? '#4f46e5' : 'rgba(0,0,0,0.08)' }
                                            }}
                                        />
                                    );
                                })}
                            </Box>
                            <Button
                                variant="contained"
                                size="small"
                                onClick={handleAddNewImpStudent}
                                disabled={!newImpName.trim() || impSavingStudent === '__NEW__'}
                                sx={{ bgcolor: '#6366f1', '&:hover': { bgcolor: '#4f46e5' }, textTransform: 'none', fontWeight: 700, height: 36, px: 2 }}
                            >
                                {impSavingStudent === '__NEW__' ? 'Adding...' : '+ Add to List'}
                            </Button>
                        </Box>
                    </Paper>

                    {/* Filter, View Switch & Search Bar */}
                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', mb: 2, flexWrap: 'wrap', justifyContent: 'space-between' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>Class:</Typography>
                                <Select
                                    size="small"
                                    value={impClassFilter}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setImpClassFilter(val);
                                        setNewImpClass(val === 'All' ? (impAvailableClasses[0] || 'B1') : val);
                                        fetchImpStudents(val);
                                    }}
                                    sx={{ minWidth: 110, height: 32, fontSize: 12, bgcolor: '#ffffff' }}
                                >
                                    <MenuItem value="All">All Classes</MenuItem>
                                    {(impAvailableClasses.length > 0 ? impAvailableClasses : ['B1', 'B2', 'B3']).map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                                </Select>
                            </Box>

                            <Box sx={{ display: 'flex', gap: 0.5, bgcolor: '#f1f5f9', p: 0.5, borderRadius: '6px' }}>
                                <Button
                                    size="small"
                                    onClick={() => setImpViewFilter('all')}
                                    sx={{
                                        fontSize: 11.5, fontWeight: 700, textTransform: 'none', py: 0.25, px: 1, minWidth: 0,
                                        bgcolor: impViewFilter === 'all' ? '#ffffff' : 'transparent',
                                        color: impViewFilter === 'all' ? '#4338ca' : '#64748b',
                                        boxShadow: impViewFilter === 'all' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                    }}
                                >
                                    All Class Students ({currentClassRoster.length})
                                </Button>
                                <Button
                                    size="small"
                                    onClick={() => setImpViewFilter('registered')}
                                    sx={{
                                        fontSize: 11.5, fontWeight: 700, textTransform: 'none', py: 0.25, px: 1, minWidth: 0,
                                        bgcolor: impViewFilter === 'registered' ? '#ffffff' : 'transparent',
                                        color: impViewFilter === 'registered' ? '#059669' : '#64748b',
                                        boxShadow: impViewFilter === 'registered' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                    }}
                                >
                                    Registered ({impStudentsList.filter(s => impClassFilter === 'All' || s.class === impClassFilter).length})
                                </Button>
                                <Button
                                    size="small"
                                    onClick={() => setImpViewFilter('unregistered')}
                                    sx={{
                                        fontSize: 11.5, fontWeight: 700, textTransform: 'none', py: 0.25, px: 1, minWidth: 0,
                                        bgcolor: impViewFilter === 'unregistered' ? '#ffffff' : 'transparent',
                                        color: impViewFilter === 'unregistered' ? '#dc2626' : '#64748b',
                                        boxShadow: impViewFilter === 'unregistered' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                    }}
                                >
                                    Unregistered ({unregisteredClassStudents.length})
                                </Button>
                            </Box>
                        </Box>

                        <TextField
                            size="small"
                            placeholder="Search student by name..."
                            value={impSearchTerm}
                            onChange={e => setImpSearchTerm(e.target.value)}
                            sx={{ minWidth: 200, '& .MuiOutlinedInput-root': { height: 32, fontSize: 12.5, bgcolor: '#ffffff' } }}
                        />
                    </Box>

                    {/* Students Subject Matrix Table */}
                    <Paper sx={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                        <Table size="small">
                            <TableHead sx={{ bgcolor: '#f1f5f9' }}>
                                <TableRow>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, width: 35 }}>#</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, width: 60 }}>Class</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, minWidth: 160 }}>Student Name</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, textAlign: 'center' }}>Physics</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, textAlign: 'center' }}>Chemistry</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, textAlign: 'center' }}>Mathematics</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, textAlign: 'center' }}>Biology</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, textAlign: 'center' }}>CS</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, textAlign: 'center' }}>English</TableCell>
                                    <TableCell sx={{ fontWeight: 800, fontSize: 11, width: 50, textAlign: 'center' }}>Action</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {impLoading ? (
                                    <TableRow>
                                        <TableCell colSpan={10} sx={{ textAlign: 'center', py: 4, color: 'text.secondary', fontSize: 12 }}>
                                            Loading improvement students roster...
                                        </TableCell>
                                    </TableRow>
                                ) : (() => {
                                    const term = impSearchTerm.toLowerCase().trim();
                                    
                                    // Build display list based on impViewFilter
                                    let sourceList = [];
                                    if (impViewFilter === 'registered') {
                                        sourceList = impStudentsList
                                            .filter(s => impClassFilter === 'All' || s.class === impClassFilter)
                                            .map(s => ({ ...s, is_unregistered: false }));
                                    } else if (impViewFilter === 'unregistered') {
                                        sourceList = unregisteredClassStudents.map(s => ({
                                            clean_name: s.clean_name,
                                            class: s.class,
                                            subjects: [],
                                            ad_no: '',
                                            is_unregistered: true
                                        }));
                                    } else {
                                        // 'all': combine roster + any extra improvement students
                                        const seen = new Set();
                                        currentClassRoster.forEach(st => {
                                            const reg = impStudentsLookup.get(`${st.class}::${st.clean_name.toUpperCase()}`);
                                            seen.add(`${st.class}::${st.clean_name.toUpperCase()}`);
                                            sourceList.push({
                                                clean_name: st.clean_name,
                                                class: st.class,
                                                subjects: reg ? (reg.subjects || []) : [],
                                                ad_no: reg ? reg.ad_no : '',
                                                is_unregistered: !reg || !reg.subjects || reg.subjects.length === 0
                                            });
                                        });
                                        // Include any extra students in impStudentsList not in CSV
                                        impStudentsList.forEach(s => {
                                            if ((impClassFilter === 'All' || s.class === impClassFilter) && !seen.has(`${s.class}::${s.clean_name.toUpperCase()}`)) {
                                                sourceList.push({ ...s, is_unregistered: false });
                                            }
                                        });
                                    }

                                    const filtered = sourceList.filter(s => !term || s.clean_name.toLowerCase().includes(term));

                                    if (filtered.length === 0) {
                                        return (
                                            <TableRow>
                                                <TableCell colSpan={10} sx={{ textAlign: 'center', py: 4, color: 'text.secondary', fontSize: 12 }}>
                                                    No students match the current filter.
                                                </TableCell>
                                            </TableRow>
                                        );
                                    }

                                    return filtered.map((s, idx) => {
                                        const subjs = s.subjects || [];
                                        const isSaving = impSavingStudent === s.clean_name;
                                        return (
                                            <TableRow key={`${s.class}-${s.clean_name}-${idx}`} sx={{ '&:hover': { bgcolor: '#f8fafc' }, opacity: isSaving ? 0.5 : 1 }}>
                                                <TableCell sx={{ fontSize: 11, color: 'text.secondary' }}>{idx + 1}</TableCell>
                                                <TableCell sx={{ fontSize: 11, fontWeight: 700, color: '#4338ca' }}>{s.class}</TableCell>
                                                <TableCell sx={{ fontSize: 12, fontWeight: 700, color: 'text.primary' }}>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                                        <span>{s.clean_name}</span>
                                                        {s.ad_no && <Typography component="span" sx={{ fontSize: 10, color: 'text.disabled' }}>({s.ad_no})</Typography>}
                                                        {s.is_unregistered && (
                                                            <Chip label="Unregistered" size="small" sx={{ height: 16, fontSize: 8.5, fontWeight: 800, bgcolor: '#fef2f2', color: '#dc2626' }} />
                                                        )}
                                                    </Box>
                                                    <Box sx={{ display: 'flex', gap: 0.4, flexWrap: 'wrap', mt: 0.4 }}>
                                                        {subjs.length === 0 ? (
                                                            <Typography sx={{ fontSize: 10, color: 'text.disabled', fontStyle: 'italic' }}>No subjects selected</Typography>
                                                        ) : (
                                                            subjs.map(subj => (
                                                                <Chip
                                                                    key={subj}
                                                                    label={subj}
                                                                    size="small"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleToggleStudentImpSubject(s, subj);
                                                                    }}
                                                                    title={`Click to remove ${subj}`}
                                                                    sx={{
                                                                        height: 18,
                                                                        fontSize: 9.5,
                                                                        fontWeight: 700,
                                                                        bgcolor: 'rgba(99, 102, 241, 0.1)',
                                                                        color: '#4338ca',
                                                                        border: '1px solid rgba(99, 102, 241, 0.25)',
                                                                        cursor: 'pointer',
                                                                        '&:hover': { bgcolor: '#fee2e2', color: '#dc2626', borderColor: '#fca5a5' }
                                                                    }}
                                                                />
                                                            ))
                                                        )}
                                                    </Box>
                                                </TableCell>
                                                {['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Computer Science', 'English'].map(subj => {
                                                    const checked = subjs.includes(subj);
                                                    return (
                                                        <TableCell key={subj} sx={{ textAlign: 'center', p: 0.25 }}>
                                                            <Checkbox
                                                                size="small"
                                                                checked={checked}
                                                                onChange={() => handleToggleStudentImpSubject(s, subj)}
                                                                sx={{ color: '#6366f1', '&.Mui-checked': { color: '#6366f1' }, p: 0.25 }}
                                                            />
                                                        </TableCell>
                                                    );
                                                })}
                                                <TableCell sx={{ textAlign: 'center', p: 0.5 }}>
                                                    {!s.is_unregistered && (
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleDeleteImpStudent(s)}
                                                            sx={{ color: '#dc2626', p: 0.5 }}
                                                            title="Remove from improvement"
                                                        >
                                                            <span className="material-symbols-rounded" style={{ fontSize: 16 }}>delete</span>
                                                        </IconButton>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    });
                                })()}
                            </TableBody>
                        </Table>
                    </Paper>
                </DialogContent>

                <DialogActions sx={{ px: 3, pb: 2, pt: 1, borderTop: '1px solid rgba(0,0,0,0.08)', bgcolor: '#f9f8f6' }}>
                    <Button onClick={() => setManageImpOpen(false)} sx={{ textTransform: 'none', fontWeight: 700 }}>
                        Done
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Quick Edit Improvement Subjects Popover */}
            <Popover
                open={Boolean(quickEditAnchor)}
                anchorEl={quickEditAnchor}
                onClose={handleCloseQuickEdit}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                PaperProps={{
                    sx: {
                        p: 2,
                        width: 320,
                        borderRadius: '12px',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                        border: '1px solid #e2e8f0',
                        bgcolor: '#ffffff'
                    }
                }}
            >
                {quickEditStudent && (() => {
                    const baseClass = quickEditStudent.file
                        ? quickEditStudent.file.split('.')[0].split('_')[0]
                        : (quickEditStudent.class || 'B1');
                    const sName = quickEditStudent.name || quickEditStudent.clean_name || '';
                    const reg = impStudentsLookup.get(`${baseClass}::${sName.toUpperCase()}`);
                    const adNo = reg?.ad_no || quickEditStudent.ad_no || '';
                    const curSubjs = quickEditSubjs;

                    return (
                        <Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5, pb: 1, borderBottom: '1px solid #f1f5f9' }}>
                                <Box>
                                    <Typography sx={{ fontSize: 13.5, fontWeight: 800, color: '#1e293b', lineHeight: 1.2 }}>
                                        {sName}
                                    </Typography>
                                    <Typography sx={{ fontSize: 10.5, color: 'text.secondary', mt: 0.25, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <Chip label={baseClass} size="small" sx={{ height: 16, fontSize: 9, fontWeight: 800, bgcolor: '#e0e7ff', color: '#4338ca' }} />
                                        {adNo && <span>· Ad: {adNo}</span>}
                                        {quickEditLoading && <Typography component="span" sx={{ fontSize: 10, color: '#6366f1', fontStyle: 'italic', ml: 0.5 }}>Saving...</Typography>}
                                    </Typography>
                                </Box>
                                <IconButton size="small" onClick={handleCloseQuickEdit} sx={{ p: 0.25, color: '#94a3b8' }}>
                                    <span className="material-symbols-rounded" style={{ fontSize: 16 }}>close</span>
                                </IconButton>
                            </Box>

                            <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b', mb: 1, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                Improvement Subjects (Click to toggle)
                            </Typography>

                            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0.75, mb: 1.5 }}>
                                {CANONICAL_IMP_SUBJECTS.map(subj => {
                                    const isSel = curSubjs.includes(subj.name);
                                    return (
                                        <Box
                                            key={subj.name}
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => handleToggleQuickEditSubject(subj.name)}
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 0.75,
                                                p: '7px 10px',
                                                borderRadius: '8px',
                                                cursor: 'pointer',
                                                userSelect: 'none',
                                                transition: 'all 0.12s ease',
                                                bgcolor: isSel ? 'rgba(99, 102, 241, 0.14)' : '#f8fafc',
                                                border: isSel ? '1.5px solid #6366f1' : '1px solid #e2e8f0',
                                                color: isSel ? '#4338ca' : '#475569',
                                                '&:hover': {
                                                    bgcolor: isSel ? 'rgba(99, 102, 241, 0.22)' : '#f1f5f9',
                                                    borderColor: isSel ? '#4f46e5' : '#cbd5e1',
                                                },
                                                '&:active': {
                                                    transform: 'scale(0.97)'
                                                }
                                            }}
                                        >
                                            <Box
                                                sx={{
                                                    width: 18,
                                                    height: 18,
                                                    borderRadius: '4px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontSize: 10,
                                                    fontWeight: 900,
                                                    bgcolor: isSel ? '#6366f1' : '#e2e8f0',
                                                    color: isSel ? '#ffffff' : '#64748b',
                                                }}
                                            >
                                                {subj.code}
                                            </Box>
                                            <Typography sx={{ fontSize: 11.5, fontWeight: isSel ? 700 : 500, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {subj.name}
                                            </Typography>
                                            {isSel && (
                                                <span className="material-symbols-rounded" style={{ fontSize: 14, color: '#6366f1' }}>check</span>
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>

                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 1, borderTop: '1px solid #f1f5f9' }}>
                                <Box sx={{ display: 'flex', gap: 0.5 }}>
                                    <Button
                                        size="small"
                                        onClick={() => handleSetAllQuickEditSubjects(['Physics', 'Chemistry', 'Mathematics'])}
                                        sx={{ fontSize: 10, py: 0.2, px: 0.75, minWidth: 0, textTransform: 'none', color: '#64748b' }}
                                    >
                                        PCM
                                    </Button>
                                    <Button
                                        size="small"
                                        onClick={() => handleSetAllQuickEditSubjects(['Physics', 'Chemistry', 'Mathematics', 'Biology'])}
                                        sx={{ fontSize: 10, py: 0.2, px: 0.75, minWidth: 0, textTransform: 'none', color: '#64748b' }}
                                    >
                                        PCMB
                                    </Button>
                                    <Button
                                        size="small"
                                        onClick={() => handleSetAllQuickEditSubjects([])}
                                        sx={{ fontSize: 10, py: 0.2, px: 0.75, minWidth: 0, textTransform: 'none', color: '#dc2626' }}
                                    >
                                        Clear
                                    </Button>
                                </Box>
                                <Button
                                    size="small"
                                    variant="contained"
                                    onClick={handleCloseQuickEdit}
                                    sx={{ fontSize: 11, py: 0.4, px: 1.5, minWidth: 0, textTransform: 'none', fontWeight: 700, bgcolor: '#4f46e5', '&:hover': { bgcolor: '#4338ca' } }}
                                >
                                    Done
                                </Button>
                            </Box>
                        </Box>
                    );
                })()}
            </Popover>

            {/* Single Exam Report Modal (Card-based single day exam performance report & print) */}
            {(Boolean(window.ExamReportModal) || examReportModalReady) && window.ExamReportModal && (
                <window.ExamReportModal
                    open={examReportOpen}
                    onClose={() => setExamReportOpen(false)}
                    selectedFiles={selectedFiles}
                    filesData={filesData}
                    activeExam={viewExam}
                    examOptions={examOptions}
                />
            )}

            {window.HiddenStudentsDialog && <window.HiddenStudentsDialog open={hiddenStudentsOpen} onClose={() => setHiddenStudentsOpen(false)} />}
            {(Boolean(window.SpecialReportModal) || specialReportModalReady) && window.SpecialReportModal && (
                <window.SpecialReportModal
                    open={specialReportOpen}
                    onClose={() => setSpecialReportOpen(false)}
                    selectedFiles={selectedFiles}
                    filesData={filesData}
                    allExams={examOptions}
                />
            )}

        </Box>
    );
};


export default window.ScoreViewer;
