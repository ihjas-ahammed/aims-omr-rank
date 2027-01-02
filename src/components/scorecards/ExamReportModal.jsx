import React from 'react';
import * as MaterialUI from '@mui/material';
import './examReport';
import { scorecardsApi as api } from '../../services/scorecardsFirebaseService';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
  window.api = api;
}

var { useState, useEffect, useMemo, useRef } = React;
var { 
    Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, 
    Select, MenuItem, TextField, Button, IconButton, Chip, Paper, 
    Divider, Tooltip, OutlinedInput, FormControl
} = MaterialUI;

function ExamReport({ 
    open, 
    onClose, 
    selectedFiles = [], 
    filesData = {}, 
    activeExam = 'latest', 
    examOptions = [] 
}) {
    // Group all available exam columns across files into Day Groups (combining variants like CS: PCM, NonMath: PCB, Regular: PCMB)
    const dayGroups = useMemo(() => window.AimsExamReport.dayGroups(selectedFiles, filesData, examOptions), [examOptions, selectedFiles, filesData]);

    // Initial day selection
    const defaultDayKey = useMemo(() => {
        if (dayGroups.length === 0) return '';
        if (activeExam && activeExam !== 'latest') {
            const p = window.parseColHeader ? window.parseColHeader(activeExam) : null;
            if (p) {
                const prefix = p.isImprovement ? '#' : (p.isCumulative ? '*' : '');
                const k = `${prefix}${p.date}`;
                const found = dayGroups.find(g => g.dayKey === k);
                if (found) return found.dayKey;
            }
        }
        return dayGroups[dayGroups.length - 1].dayKey;
    }, [activeExam, dayGroups]);

    const [selectedDayKey, setSelectedDayKey] = useState(defaultDayKey);
    const [filterTier, setFilterTier] = useState('all');
    const [searchTerm, setSearchTerm] = useState('');
    const [sortBy, setSortBy] = useState('rank'); // 'rank' | 'name' | 'score'

    useEffect(() => {
        if (open && dayGroups.length > 0) {
            if (activeExam && activeExam !== 'latest') {
                const p = window.parseColHeader ? window.parseColHeader(activeExam) : null;
                if (p) {
                    const prefix = p.isImprovement ? '#' : (p.isCumulative ? '*' : '');
                    const k = `${prefix}${p.date}`;
                    const found = dayGroups.find(g => g.dayKey === k);
                    if (found) {
                        setSelectedDayKey(found.dayKey);
                        setFilterTier('all');
                        setSearchTerm('');
                        return;
                    }
                }
            }
            setSelectedDayKey(dayGroups[dayGroups.length - 1].dayKey);
            setFilterTier('all');
            setSearchTerm('');
        }
    }, [open, activeExam, dayGroups]);

    // Active day object
    const currentDay = useMemo(() => {
        if (!selectedDayKey) return dayGroups[dayGroups.length - 1] || null;
        return dayGroups.find(g => g.dayKey === selectedDayKey) || dayGroups[dayGroups.length - 1] || null;
    }, [selectedDayKey, dayGroups]);

    // Extract student data across all selected files for all variants of this day
    const totals = useMemo(() => window.AimsExamReport.reportData(currentDay, selectedFiles, filesData), [currentDay, selectedFiles, filesData]);

    // The subjects and wrong questions come a moment later. When new marks arrive, the last report stays until the new one is there.
    const [loaded, setLoaded] = useState(null);
    const loads = useRef(0);
    const shown = `${currentDay?.dayKey}|${selectedFiles.join()}`;
    useEffect(() => {
        if (!open) return;
        const turn = ++loads.current;
        window.AimsExamReport.withQuestions(totals, window.api).then((report) => setLoaded((last) => (last && last.turn > turn ? last : { turn, shown, report })));
    }, [open, totals]);
    const ready = loaded?.shown === shown;
    const reportData = ready ? loaded.report : totals;

    // Filter and sort students for display
    const filteredStudents = useMemo(() => {
        const term = searchTerm.toLowerCase().trim();
        return reportData.students.filter(st => {
            if (term) {
                const nameMatch = st.name.toLowerCase().includes(term);
                const phoneMatch = (st.phone || '').includes(term);
                if (!nameMatch && !phoneMatch) return false;
            }
            if (filterTier === 'all') return true;
            if (filterTier === 'top') return st.tier === 'top';
            if (filterTier === 'average') return st.tier === 'average';
            if (filterTier === 'retest') return st.tier === 'retest';
            if (filterTier === 'pending') return st.tier === 'pending';
            return true;
        }).sort((a, b) => {
            if (sortBy === 'name') return a.name.localeCompare(b.name);
            if (sortBy === 'score') {
                if (a.hasScore && !b.hasScore) return -1;
                if (!a.hasScore && b.hasScore) return 1;
                return (b.scoreNum || 0) - (a.scoreNum || 0);
            }
            // default rank
            if (typeof a.rank === 'number' && typeof b.rank === 'number') return a.rank - b.rank;
            if (typeof a.rank === 'number') return -1;
            if (typeof b.rank === 'number') return 1;
            return a.name.localeCompare(b.name);
        });
    }, [reportData.students, filterTier, searchTerm, sortBy]);

    const [layout, setLayout] = useState(() => window.AimsExamReport.layout());
    const change = (value) => { const next = { ...layout, ...value }; setLayout(next); window.AimsExamReport.saveLayout(next); };

    const handlePrint = () => {
        const html = window.AimsExamReport.printHTML(reportData, filteredStudents);
        const safeTitle = window.AimsExamReport.fileName(reportData);
        const printWindow = window.open('', '_blank', 'width=1120,height=850');
        if (!printWindow) {
            alert('Pop-up blocked. Please allow pop-ups for this site to view the printable report.');
            return;
        }
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        try {
            printWindow.document.title = safeTitle;
        } catch (e) {}
    };

    const handleDownloadHTML = () => {
        const html = window.AimsExamReport.printHTML(reportData, filteredStudents);
        const safeTitle = window.AimsExamReport.fileName(reportData);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeTitle}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    if (!open) return null;

    return (
        <Dialog 
            open={open} 
            onClose={onClose} 
            maxWidth="xl" 
            fullWidth
            className="exam-report-dialog"
            PaperProps={{
                sx: {
                    borderRadius: '16px',
                    height: '92vh',
                    maxHeight: '94vh',
                    display: 'flex',
                    flexDirection: 'column',
                    bgcolor: '#f8fafc',
                    boxShadow: '0 20px 60px rgba(0,0,0,0.18)',
                    fontFamily: "'Plus Jakarta Sans', sans-serif"
                }
            }}
        >
            {/* Modal Header & Toolbar (No-Print in PDF) */}
            <DialogTitle className="no-print" sx={{ p: { xs: 1.5, lg: 2.5 }, pb: { xs: 1.25, lg: 2 }, bgcolor: '#ffffff', borderBottom: '1px solid rgba(0,0,0,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: { xs: 1, lg: 2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Box sx={{ width: 46, height: 46, borderRadius: '12px', bgcolor: 'rgba(99, 102, 241, 0.1)', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <span className="material-symbols-rounded" style={{ fontSize: 26 }}>assessment</span>
                    </Box>
                    <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
                            <Chip 
                                label={`BATCH ${reportData.displayClassName}`} 
                                size="small" 
                                sx={{ 
                                    height: 24, 
                                    fontSize: 12, 
                                    fontWeight: 900, 
                                    bgcolor: '#4f46e5', 
                                    color: '#ffffff',
                                    letterSpacing: '0.4px',
                                    px: 0.5
                                }} 
                            />
                            <Typography sx={{ fontSize: 20, fontWeight: 900, color: '#0f172a', letterSpacing: '-0.3px', lineHeight: 1.2 }}>
                                {reportData.examInfo?.fullSubjectName || window.getFullSubjectName(reportData.examInfo?.allSubjectsStr || '')}
                            </Typography>
                            {reportData.examInfo?.isImprovement && (
                                <Chip label="Improvement Exam" size="small" sx={{ height: 22, fontSize: 10.5, fontWeight: 800, bgcolor: 'rgba(99,102,241,0.12)', color: '#4338ca', border: '1px solid rgba(99,102,241,0.25)' }} />
                            )}
                            {reportData.examInfo?.isCumulative && (
                                <Chip label="Cumulative Exam" size="small" sx={{ height: 22, fontSize: 10.5, fontWeight: 800, bgcolor: 'rgba(217,119,6,0.12)', color: '#b45309', border: '1px solid rgba(217,119,6,0.25)' }} />
                            )}
                        </Box>
                        <Typography sx={{ fontSize: 12.5, color: '#64748b', mt: 0.4 }}>
                            Exam Date: <strong>{reportData.examInfo?.date || '—'}</strong> · Codes: <strong>{reportData.examInfo?.allSubjectsStr}</strong> · Max: <strong>{reportData.examInfo?.maxScoreDisplay} Marks</strong> · Evaluated: <strong>{reportData.scoredCount} / {reportData.totalStudents} Candidates</strong>
                        </Typography>
                    </Box>
                </Box>

                {/* Controls: Exam Selector, Export HTML & Print Button */}
                <Box className="aims-tools" sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, lg: 1.5 }, minWidth: 0, maxWidth: '100%' }}>
                    <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 260 }, flex: '0 1 auto' }}>
                        <Select
                            value={currentDay ? currentDay.dayKey : ''}
                            onChange={e => setSelectedDayKey(e.target.value)}
                            input={<OutlinedInput sx={{ height: 36, bgcolor: '#f8fafc', fontSize: 13, fontWeight: 700, borderRadius: '8px' }} />}
                        >
                            {dayGroups.map(dg => (
                                <MenuItem key={dg.dayKey} value={dg.dayKey} sx={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 1 }}>
                                    {dg.isImprovement && (
                                        <Chip label="IMP" size="small" sx={{ height: 18, fontSize: 9.5, fontWeight: 800, bgcolor: 'rgba(99,102,241,0.12)', color: '#4338ca' }} />
                                    )}
                                    {dg.isCumulative && (
                                        <Chip label="CUM" size="small" sx={{ height: 18, fontSize: 9.5, fontWeight: 800, bgcolor: 'rgba(217,119,6,0.12)', color: '#b45309' }} />
                                    )}
                                    <span>{dg.label}</span>
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <Select size="small" title="Columns" value={layout.columns} onChange={(e) => change({ columns: e.target.value })}
                        renderValue={(n) => <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><span className="material-symbols-rounded" style={{ fontSize: 18 }}>view_column</span>{n || 'Auto'}</Box>}
                        input={<OutlinedInput sx={{ height: 36, flexShrink: 0, bgcolor: '#f8fafc', fontSize: 13, fontWeight: 700, borderRadius: '8px', '& .MuiSelect-select': { pl: 1 } }} />}>
                        {[0, 2, 3, 4, 5, 6].map((n) => <MenuItem key={n} value={n} sx={{ fontSize: 13 }}>{n ? `${n} columns` : 'Auto'}</MenuItem>)}
                    </Select>
                    <Button title="Fill two pages"
                        variant={layout.twoPages ? 'contained' : 'outlined'}
                        aria-pressed={layout.twoPages}
                        onClick={() => change({ twoPages: !layout.twoPages })}
                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>auto_stories</span>}
                        sx={{ textTransform: 'none', fontWeight: 700, fontSize: 13, height: 36, borderRadius: '8px', flexShrink: 0, boxShadow: 'none', ...(layout.twoPages ? { bgcolor: '#4f46e5' } : { color: '#4f46e5', borderColor: 'rgba(79,70,229,0.4)' }) }}
                    >
                        2 pages
                    </Button>

                    <Button title="Export HTML"
                        disabled={!ready}
                        variant="outlined"
                        onClick={handleDownloadHTML}
                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>download</span>}
                        sx={{
                            color: '#4f46e5',
                            borderColor: 'rgba(79,70,229,0.4)',
                            '&:hover': { borderColor: '#4f46e5', bgcolor: 'rgba(79,70,229,0.04)' },
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: 13,
                            height: 36,
                            px: 1.8,
                            borderRadius: '8px'
                        }}
                    >
                        Export HTML
                    </Button>

                    <Button title="Print Report Cards"
                        disabled={!ready}
                        variant="contained"
                        onClick={handlePrint}
                        startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>print</span>}
                        sx={{
                            bgcolor: '#4f46e5',
                            '&:hover': { bgcolor: '#4338ca' },
                            textTransform: 'none',
                            fontWeight: 700,
                            fontSize: 13,
                            height: 36,
                            px: 2.2,
                            borderRadius: '8px',
                            boxShadow: '0 2px 8px rgba(79,70,229,0.3)'
                        }}
                    >
                        Print Report Cards
                    </Button>

                    <IconButton onClick={onClose} size="small" sx={{ color: '#64748b' }}>
                        <span className="material-symbols-rounded">close</span>
                    </IconButton>
                </Box>
            </DialogTitle>

            {/* Modal Body */}
            <DialogContent sx={{ p: { xs: 2, md: 3 }, overflowY: 'auto' }}>
                {/* 4 Top Overview Cards Row */}
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: { xs: 1, lg: 2 }, mb: { xs: 1.5, lg: 3 } }}>
                    {/* Tile 1: Batch & Exam Subject Details */}
                    <Paper elevation={0} sx={{ p: 2, borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', bgcolor: '#ffffff' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.8 }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 800, color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                BATCH & EXAM SUBJECT
                            </Typography>
                            <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#4f46e5' }}>event_note</span>
                        </Box>
                        <Typography sx={{ fontSize: 17, fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
                            Batch: {reportData.displayClassName}
                        </Typography>
                        <Typography sx={{ fontSize: 14.5, fontWeight: 800, color: '#1e1b4b', mt: 0.3, lineHeight: 1.2 }}>
                            {reportData.examInfo?.fullSubjectName || window.getFullSubjectName(reportData.examInfo?.allSubjectsStr || '')}
                        </Typography>
                        <Typography sx={{ fontSize: 11.5, color: '#64748b', mt: 0.5 }}>
                            {reportData.examInfo?.date} · Max: {reportData.examInfo?.maxScoreDisplay} Marks
                        </Typography>
                    </Paper>

                    {/* Tile 2: Class Average */}
                    <Paper elevation={0} sx={{ p: 2, borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', bgcolor: '#ffffff' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                                Class Average
                            </Typography>
                            <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#059669' }}>analytics</span>
                        </Box>
                        <Typography sx={{ fontSize: 20, fontWeight: 900, color: '#059669', lineHeight: 1.1 }}>
                            {reportData.classAvgPct.toFixed(1)}%
                        </Typography>
                        <Typography sx={{ fontSize: 11.5, color: '#64748b', mt: 0.5 }}>
                            Avg Score: {reportData.classAvgScore.toFixed(1)} Pts · {reportData.scoredCount} Evaluated
                        </Typography>
                    </Paper>

                    {/* Tile 3: Score Extremes (High & Low) */}
                    <Paper elevation={0} sx={{ p: 2, borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', bgcolor: '#ffffff' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#d97706', textTransform: 'uppercase' }}>
                                Highest & Lowest
                            </Typography>
                            <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#d97706' }}>emoji_events</span>
                        </Box>
                        <Typography sx={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                            Top: {reportData.highestStudent ? `${reportData.highestStudent.pct.toFixed(1)}% (${reportData.highestStudent.name})` : '—'}
                        </Typography>
                        <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#dc2626', mt: 0.4 }}>
                            Low: {reportData.lowestStudent ? `${reportData.lowestStudent.pct.toFixed(1)}% (${reportData.lowestStudent.name})` : '—'}
                        </Typography>
                    </Paper>

                    {/* Tile 4: Tiers Distribution */}
                    <Paper elevation={0} sx={{ p: 2, borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', bgcolor: '#ffffff' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' }}>
                                Result Breakdown
                            </Typography>
                            <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#7c3aed' }}>pie_chart</span>
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                            <Chip size="small" label={`Top (≥80%): ${reportData.above80Count}`} sx={{ height: 20, fontSize: 10, fontWeight: 800, bgcolor: 'rgba(16,185,129,0.12)', color: '#059669' }} />
                            <Chip size="small" label={`Avg: ${reportData.averageCount}`} sx={{ height: 20, fontSize: 10, fontWeight: 800, bgcolor: 'rgba(217,119,6,0.12)', color: '#b45309' }} />
                            <Chip size="small" label={`Retest: ${reportData.retestCount}`} sx={{ height: 20, fontSize: 10, fontWeight: 800, bgcolor: 'rgba(220,38,38,0.12)', color: '#dc2626' }} />
                            {reportData.absentCount > 0 && (
                                <Chip size="small" label={`Absent: ${reportData.absentCount}`} sx={{ height: 20, fontSize: 10, fontWeight: 800, bgcolor: '#f1f5f9', color: '#64748b' }} />
                            )}
                        </Box>
                    </Paper>
                </Box>

                {/* Subjects: average, how much of each question was right, the hardest question */}
                {reportData.analysis?.length > 0 && (
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: `repeat(${Math.min(reportData.analysis.length, 4)}, minmax(0, 1fr))` }, gap: { xs: 1, lg: 2 }, mb: { xs: 1.5, lg: 3 } }}>
                        {reportData.analysis.map((s) => {
                            const percent = (q) => Math.round(q.got / q.most * 100);
                            const shade = (pct) => (pct >= 80 ? '#047857' : pct >= 53 ? '#b45309' : '#dc2626');
                            return (
                                <Paper key={s.name} elevation={0} sx={{ p: 1.5, borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)', bgcolor: '#ffffff', minWidth: 0 }}>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.75 }}>
                                        <Typography sx={{ fontSize: 15, fontWeight: 900, color: '#0f172a' }}>{s.name}</Typography>
                                        <Typography sx={{ fontSize: 15, fontWeight: 900, color: shade(percent(s)) }}>{percent(s)}%</Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                        {s.questions.map((q) => {
                                            const hard = q === s.hardest && percent(q) < 80, color = shade(percent(q));
                                            return (
                                                <Box key={q.label} component="span" title={q.about} sx={{ fontSize: 11, fontWeight: 700, px: 0.75, py: 0.1, borderRadius: '5px', border: `1px solid ${color}`, color: hard ? '#ffffff' : color, bgcolor: hard ? color : 'transparent' }}>
                                                    <Box component="b" sx={{ mr: 0.5, color: hard ? '#ffffff' : '#0f172a' }}>{q.label}</Box>{percent(q)}%
                                                </Box>
                                            );
                                        })}
                                    </Box>
                                    {s.hardest && (
                                        <Typography noWrap title={s.hardest.about} sx={{ fontSize: 11.5, fontWeight: 600, color: '#475569', mt: 0.75 }}>
                                            <Box component="b" sx={{ color: '#dc2626', mr: 0.5 }}>{s.hardest.label}</Box>{s.hardest.about || `${s.hardest.lost} of ${s.hardest.tried} lost marks`}
                                        </Typography>
                                    )}
                                </Paper>
                            );
                        })}
                    </Box>
                )}

                {/* Filter and Search Bar */}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                        <Typography sx={{ fontSize: 14, fontWeight: 800, color: '#0f172a', mr: 1 }}>
                            Candidates ({filteredStudents.length} / {reportData.totalStudents})
                        </Typography>
                        <Button 
                            size="small" 
                            onClick={() => setFilterTier('all')} 
                            sx={{ 
                                fontSize: 12, fontWeight: 700, textTransform: 'none', borderRadius: '6px', py: 0.4, px: 1.2,
                                bgcolor: filterTier === 'all' ? 'rgba(79,70,229,0.12)' : 'transparent',
                                color: filterTier === 'all' ? '#4f46e5' : '#64748b',
                                border: `1px solid ${filterTier === 'all' ? 'rgba(79,70,229,0.3)' : 'rgba(0,0,0,0.08)'}`
                            }}
                        >
                            All · {reportData.totalStudents}
                        </Button>
                        <Button 
                            size="small" 
                            onClick={() => setFilterTier('top')} 
                            sx={{ 
                                fontSize: 12, fontWeight: 700, textTransform: 'none', borderRadius: '6px', py: 0.4, px: 1.2,
                                bgcolor: filterTier === 'top' ? 'rgba(16,185,129,0.12)' : 'transparent',
                                color: filterTier === 'top' ? '#059669' : '#64748b',
                                border: `1px solid ${filterTier === 'top' ? 'rgba(16,185,129,0.3)' : 'rgba(0,0,0,0.08)'}`
                            }}
                        >
                            Top (≥80%) · {reportData.above80Count}
                        </Button>
                        <Button 
                            size="small" 
                            onClick={() => setFilterTier('average')} 
                            sx={{ 
                                fontSize: 12, fontWeight: 700, textTransform: 'none', borderRadius: '6px', py: 0.4, px: 1.2,
                                bgcolor: filterTier === 'average' ? 'rgba(217,119,6,0.12)' : 'transparent',
                                color: filterTier === 'average' ? '#d97706' : '#64748b',
                                border: `1px solid ${filterTier === 'average' ? 'rgba(217,119,6,0.3)' : 'rgba(0,0,0,0.08)'}`
                            }}
                        >
                            Average (53–80%) · {reportData.averageCount}
                        </Button>
                        <Button 
                            size="small" 
                            onClick={() => setFilterTier('retest')} 
                            sx={{ 
                                fontSize: 12, fontWeight: 700, textTransform: 'none', borderRadius: '6px', py: 0.4, px: 1.2,
                                bgcolor: filterTier === 'retest' ? 'rgba(239,68,68,0.12)' : 'transparent',
                                color: filterTier === 'retest' ? '#dc2626' : '#64748b',
                                border: `1px solid ${filterTier === 'retest' ? 'rgba(239,68,68,0.3)' : 'rgba(0,0,0,0.08)'}`
                            }}
                        >
                            Retest (&lt;53%) · {reportData.retestCount}
                        </Button>
                        <Button 
                            size="small" 
                            onClick={() => setFilterTier('pending')} 
                            sx={{ 
                                fontSize: 12, fontWeight: 700, textTransform: 'none', borderRadius: '6px', py: 0.4, px: 1.2,
                                bgcolor: filterTier === 'pending' ? '#f1f5f9' : 'transparent',
                                color: filterTier === 'pending' ? '#475569' : '#64748b',
                                border: `1px solid ${filterTier === 'pending' ? '#cbd5e1' : 'rgba(0,0,0,0.08)'}`
                            }}
                        >
                            Absent · {reportData.absentCount}
                        </Button>
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', minWidth: 0 }}>
                        <TextField
                            size="small"
                            placeholder="Search candidate name…"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            InputProps={{
                                startAdornment: <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#94a3b8', marginRight: 6 }}>search</span>
                            }}
                            sx={{ width: 220, flexShrink: 1, minWidth: 0, '& .MuiOutlinedInput-root': { height: 32, fontSize: 12.5, bgcolor: '#ffffff' } }}
                        />
                        <Select
                            size="small"
                            value={sortBy}
                            onChange={e => setSortBy(e.target.value)}
                            input={<OutlinedInput sx={{ height: 32, fontSize: 12.5, bgcolor: '#ffffff' }} />}
                        >
                            <MenuItem value="rank" sx={{ fontSize: 12.5 }}>Sort by Rank</MenuItem>
                            <MenuItem value="name" sx={{ fontSize: 12.5 }}>Sort by Name</MenuItem>
                            <MenuItem value="score" sx={{ fontSize: 12.5 }}>Sort by Score</MenuItem>
                        </Select>
                    </Box>
                </Box>

                {/* Candidate Score Cards Grid */}
                {filteredStudents.length === 0 ? (
                    <Paper elevation={0} sx={{ p: 5, textAlign: 'center', bgcolor: '#ffffff', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.08)' }}>
                        <span className="material-symbols-rounded" style={{ fontSize: 40, color: '#94a3b8', display: 'block', margin: '0 auto 8px' }}>filter_alt_off</span>
                        <Typography sx={{ fontWeight: 700, fontSize: 15, color: '#0f172a' }}>No students found</Typography>
                        <Typography sx={{ fontSize: 13, color: '#64748b', mt: 0.5 }}>Try adjusting your tier filter or search keywords.</Typography>
                    </Paper>
                ) : (
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: { xs: 1, lg: 2 } }}>
                        {filteredStudents.map((st, idx) => {
                            const rankBg = st.rank === 1 ? '#f59e0b' : st.rank === 2 ? '#94a3b8' : st.rank === 3 ? '#d97706' : '#f1f5f9';
                            const rankColor = st.rank <= 3 ? '#ffffff' : '#475569';

                            const tierColor = st.tier === 'top' ? '#059669' : st.tier === 'average' ? '#d97706' : st.tier === 'retest' ? '#dc2626' : '#94a3b8';
                            const tierBg = st.tier === 'top' ? 'rgba(16,185,129,0.1)' : st.tier === 'average' ? 'rgba(217,119,6,0.1)' : st.tier === 'retest' ? 'rgba(239,68,68,0.1)' : '#f1f5f9';
                            const tierLabel = st.tier === 'top' ? 'Top Performer' : st.tier === 'average' ? 'Average' : st.tier === 'retest' ? 'Needs Retest' : 'Absent';

                            return (
                                <Paper
                                    key={`${st.file}::${st.rowIndex}`}
                                    elevation={0}
                                    className="exam-card-item"
                                    sx={{
                                        p: 2,
                                        borderRadius: '12px',
                                        border: '1px solid rgba(0,0,0,0.08)',
                                        bgcolor: '#ffffff',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        justifyContent: 'space-between',
                                        breakInside: 'avoid',
                                        pageBreakInside: 'avoid',
                                        transition: 'all 0.15s ease',
                                        '&:hover': {
                                            boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                                            borderColor: 'rgba(79,70,229,0.3)'
                                        }
                                    }}
                                >
                                    {/* Card Header: Rank Badge + Name + Class */}
                                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, mb: 1.5 }}>
                                        <Box sx={{
                                            width: 28, height: 28, borderRadius: '7px',
                                            bgcolor: rankBg, color: rankColor,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            fontSize: 12, fontWeight: 900, flexShrink: 0
                                        }}>
                                            {st.rank}
                                        </Box>
                                        <Box sx={{ minWidth: 0, flex: 1 }}>
                                            <Typography sx={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {st.name}
                                            </Typography>
                                            <Typography sx={{ fontSize: 11, color: '#64748b', fontWeight: 600, mt: 0.25 }}>
                                                {st.baseClass}{st.category && st.category !== 'MAIN' ? ' (' + st.category + ')' : ''} 
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {/* Middle: Subject description & Details */}
                                    <Box sx={{ mb: 1.5, p: 1, borderRadius: '8px', bgcolor: '#f8fafc', border: '1px solid rgba(0,0,0,0.04)' }}>
                                        {st.subjects ? st.subjects.map((s) => (
                                            <Box key={s.name} sx={{ display: 'grid', gridTemplateColumns: '68px 44px minmax(0, 1fr)', alignItems: 'center', fontSize: 11.5, lineHeight: 1.7 }}>
                                                <Box component="span" sx={{ fontWeight: 600, color: '#475569' }}>{s.name}</Box>
                                                <b>{Math.round(s.got * 10) / 10}/{s.most}</b>
                                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.4 }}>
                                                    {s.questions.filter((q) => q.mark < q.most).map((q) => (
                                                        <Box key={q.no} component="span" title={`${q.mark}/${q.most}`} sx={{ minWidth: 16, px: 0.4, textAlign: 'center', fontSize: 10.5, fontWeight: 800, lineHeight: '14px', borderRadius: '4px', border: '1px solid #dc2626', bgcolor: q.mark > 0 ? '#ffffff' : '#dc2626', color: q.mark > 0 ? '#b91c1c' : '#ffffff' }}>{q.no}</Box>
                                                    ))}
                                                </Box>
                                            </Box>
                                        )) : st.isImprovement ? (
                                            <Box>
                                                <Typography sx={{ fontSize: 10, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                                                    Improvement Subjects:
                                                </Typography>
                                                <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: '#4338ca', mt: 0.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {st.studentSubjects || 'Physics & Mathematics'}
                                                </Typography>
                                            </Box>
                                        ) : (
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', mr: 1 }}>
                                                    {window.getFullSubjectName(st.studentSubjects)}
                                                </Typography>
                                                <Typography sx={{ fontSize: 11, fontWeight: 800, color: '#0f172a', flexShrink: 0 }}>
                                                    Max: {st.studentMax}
                                                </Typography>
                                            </Box>
                                        )}
                                    </Box>

                                    {/* Score & Percentage Display */}
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
                                        <Box>
                                            <Typography sx={{ fontSize: 10, color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                                                Exam Score
                                            </Typography>
                                            <Typography sx={{ fontSize: 17, fontWeight: 900, color: st.hasScore ? '#0f172a' : '#94a3b8' }}>
                                                {st.hasScore ? `${st.scoreNum} / ${st.studentMax}` : 'ABSENT'}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ textAlign: 'right' }}>
                                            <Typography sx={{ fontSize: 18, fontWeight: 900, color: tierColor }}>
                                                {st.pct !== null ? `${st.pct.toFixed(1)}%` : '—'}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {/* Progress Bar */}
                                    <Box sx={{ width: '100%', height: 6, bgcolor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', mb: 1.25 }}>
                                        <Box sx={{
                                            width: `${st.pct !== null ? Math.min(100, Math.max(0, st.pct)) : 0}%`,
                                            height: '100%',
                                            bgcolor: tierColor,
                                            borderRadius: '3px'
                                        }} />
                                    </Box>

                                    {/* Bottom Tier Pill */}
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 1, borderTop: '1px dashed rgba(0,0,0,0.06)' }}>
                                        <Chip
                                            size="small"
                                            label={tierLabel}
                                            sx={{
                                                height: 20,
                                                fontSize: 10,
                                                fontWeight: 800,
                                                bgcolor: tierBg,
                                                color: tierColor
                                            }}
                                        />
                                        <Typography sx={{ fontSize: 10, color: '#94a3b8', fontFamily: "'JetBrains Mono', monospace" }}>
                                            #{st.rowIndex + 1}
                                        </Typography>
                                    </Box>
                                </Paper>
                            );
                        })}
                    </Box>
                )}
            </DialogContent>
        </Dialog>
    );
}

// ExamReportCore.js makes the report. On the server it is loaded here, in the web app it is already there.
window.ExamReportModal = function ExamReportModal(props) {
    const [ready, setReady] = useState(Boolean(window.AimsExamReport));
    useEffect(() => {
        if (!ready) window.loadLazyComponent('AimsExamReport', '/static/js/components/ExamReportCore.js').then(() => setReady(true)).catch((err) => console.error(err));
    }, []);
    return ready ? <ExamReport {...props} /> : null;
};

export default window.ExamReportModal;
