import React from 'react';
import * as MaterialUI from '@mui/material';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
}

window.SpecialReportModal = function SpecialReportModal({ open, onClose, filesData, allExams, selectedFiles }) {
    const { useState, useEffect, useMemo } = React;
    const {
        Dialog, DialogTitle, DialogContent, DialogActions,
        Box, Typography, Button, Checkbox, TextField, Chip,
        Select, MenuItem, FormControl, InputLabel, IconButton, Divider
    } = MaterialUI;

    const [reportTitle, setReportTitle] = useState('AIMS PLUS · EXAM PERFORMANCE REPORT');
    const [examSearch, setExamSearch] = useState('');
    const [selectedHeaders, setSelectedHeaders] = useState([]);
    const [renames, setRenames] = useState({});
    const [mergePick, setMergePick] = useState([]);
    const [mergeName, setMergeName] = useState('');
    const [mergeMode, setMergeMode] = useState('latest'); // 'latest' | 'sum' | 'avg'
    const [merges, setMerges] = useState([]); // [{ id, label, headers, mode }]
    const [minExams, setMinExams] = useState(1);
    const [topCount, setTopCount] = useState(5);

    // Initialize with latest up to 6 exams when opened
    useEffect(() => {
        if (!open) return;
        const list = Array.isArray(allExams) ? allExams : [];
        if (selectedHeaders.length === 0 && list.length > 0) {
            const latest = list.slice(-6);
            setSelectedHeaders(latest);
            setMinExams(latest.length >= 3 ? 2 : 1);
        }
    }, [open, allExams]);

    const mergedHeaderSet = useMemo(() => {
        const s = new Set();
        merges.forEach(m => m.headers.forEach(h => s.add(h)));
        return s;
    }, [merges]);

    const visibleExams = useMemo(() => {
        const q = examSearch.trim().toLowerCase();
        const list = [...(allExams || [])].reverse(); // newest first
        return q ? list.filter(h => h.toLowerCase().includes(q)) : list;
    }, [allExams, examSearch]);

    const toggleExam = (h) => {
        setSelectedHeaders(prev => {
            if (prev.includes(h)) {
                setMergePick(mp => mp.filter(x => x !== h));
                return prev.filter(x => x !== h);
            }
            return [...prev, h];
        });
    };

    const toggleMergePick = (h) => {
        setMergePick(prev => prev.includes(h) ? prev.filter(x => x !== h) : [...prev, h]);
    };

    const handleMergeSelected = () => {
        if (mergePick.length < 2) return;
        const label = mergeName.trim() || mergePick.map(h => renames[h] || h).join(' + ');
        setMerges(prev => [
            ...prev,
            { id: Date.now() + '_' + Math.random().toString(36).slice(2, 6), label, headers: [...mergePick], mode: mergeMode }
        ]);
        setMergePick([]);
        setMergeName('');
    };

    const handleUnmerge = (id) => {
        setMerges(prev => prev.filter(m => m.id !== id));
    };

    // Build effective logical exam columns (unmerged selected exams + merged groups)
    const logicalExams = useMemo(() => {
        const items = [];
        selectedHeaders.forEach(h => {
            if (!mergedHeaderSet.has(h)) {
                items.push({
                    id: h,
                    label: (renames[h] || '').trim() || h,
                    headers: [h],
                    mode: 'single',
                });
            }
        });
        merges.forEach(m => {
            items.push({
                id: m.id,
                label: m.label,
                headers: m.headers,
                mode: m.mode,
            });
        });
        return items;
    }, [selectedHeaders, mergedHeaderSet, renames, merges]);

    const escHtml = (s) => String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const fmtNum = (v) => {
        if (v === null || v === undefined || isNaN(v)) return '—';
        return Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : v.toFixed(1);
    };

    const handleGenerateReport = () => {
        if (logicalExams.length === 0) {
            alert('Please select at least one exam.');
            return;
        }

        // Collect all students grouped by base class (A1, A2, B1, B2, B3, ...)
        const classMap = new Map();
        const filesToUse = (selectedFiles && selectedFiles.length > 0) ? selectedFiles : Object.keys(filesData || {});
        filesToUse.forEach(file => {
            const fd = filesData && filesData[file];
            if (!fd || fd.loading || !Array.isArray(fd.headers) || !Array.isArray(fd.rows)) return;
            const clean = file.replace(/\.csv$/i, '').toUpperCase();
            const base = clean.split('_')[0];
            if (!classMap.has(base)) classMap.set(base, []);
            const bucket = classMap.get(base);

            const headers = fd.headers;
            fd.rows.forEach((row) => {
                const name = (row[1] || '').trim();
                if (!name) return;
                const examScores = {};
                logicalExams.forEach(le => {
                    const vals = [];
                    le.headers.forEach(h => {
                        const cIdx = headers.indexOf(h);
                        if (cIdx >= 3 && cIdx < row.length) {
                            const raw = String(row[cIdx] || '').trim();
                            if (raw && raw.toUpperCase() !== 'A') {
                                const sc = window.parseScore ? window.parseScore(raw) : parseFloat(raw);
                                const parsed = window.parseColHeader ? window.parseColHeader(h) : null;
                                const mx = parsed && parsed.maxScore ? parsed.maxScore : 0;
                                if (sc !== null && !isNaN(sc)) {
                                    vals.push({ sc, mx, h });
                                }
                            }
                        }
                    });
                    if (vals.length > 0) {
                        if (le.mode === 'sum') {
                            examScores[le.id] = {
                                sc: vals.reduce((a, b) => a + b.sc, 0),
                                mx: vals.reduce((a, b) => a + b.mx, 0),
                            };
                        } else if (le.mode === 'avg') {
                            examScores[le.id] = {
                                sc: vals.reduce((a, b) => a + b.sc, 0) / vals.length,
                                mx: vals.reduce((a, b) => a + b.mx, 0) / vals.length,
                            };
                        } else {
                            // 'single' or 'latest': take last non-empty in chronological order
                            const last = vals[vals.length - 1];
                            examScores[le.id] = { sc: last.sc, mx: last.mx };
                        }
                    }
                });
                bucket.push({ name, subClass: clean, examScores });
            });
        });

        const baseClasses = Array.from(classMap.keys()).sort();
        if (baseClasses.length === 0) {
            alert('No loaded class data found.');
            return;
        }

        // Split classes across 2 pages: Plus One (A*) on Page 1, Plus Two (B*) on Page 2 (or 50/50 split)
        const p1Classes = baseClasses.filter(c => c.startsWith('A'));
        const p2Classes = baseClasses.filter(c => !c.startsWith('A'));
        const pages = [];
        if (p1Classes.length > 0 && p2Classes.length > 0) {
            pages.push({ title: `${reportTitle} · PLUS ONE (${p1Classes.join(', ')})`, classes: p1Classes });
            pages.push({ title: `${reportTitle} · PLUS TWO (${p2Classes.join(', ')})`, classes: p2Classes });
        } else {
            const mid = Math.ceil(baseClasses.length / 2);
            pages.push({ title: reportTitle, classes: baseClasses.slice(0, mid) });
            if (baseClasses.slice(mid).length > 0) {
                pages.push({ title: reportTitle, classes: baseClasses.slice(mid) });
            }
        }

        const buildClassCard = (cls) => {
            const sts = classMap.get(cls) || [];
            // Compute per-exam stats
            let tableRows = '';
            logicalExams.forEach(le => {
                const vals = [];
                let maxSc = 0;
                sts.forEach(st => {
                    const rec = st.examScores[le.id];
                    if (rec) {
                        vals.push(rec.sc);
                        if (rec.mx > 0) maxSc = rec.mx;
                    }
                });
                const n = vals.length;
                const avg = n > 0 ? vals.reduce((a, b) => a + b, 0) / n : null;
                const pct = (avg !== null && maxSc > 0) ? (avg / maxSc * 100) : null;
                const top = n > 0 ? Math.max(...vals) : null;
                const min = n > 0 ? Math.min(...vals) : null;
                tableRows += `
                  <tr>
                    <td class="ex-name">${escHtml(le.label)}</td>
                    <td class="num">${n}</td>
                    <td class="num"><b>${fmtNum(avg)}</b>${maxSc > 0 ? '/' + fmtNum(maxSc) : ''}</td>
                    <td class="num pct">${pct !== null ? pct.toFixed(1) + '%' : '—'}</td>
                    <td class="num hi">${fmtNum(top)}</td>
                    <td class="num lo">${fmtNum(min)}</td>
                  </tr>`;
            });

            // Rank students
            const reqMin = Math.min(minExams, logicalExams.length);
            const ranked = [];
            sts.forEach(st => {
                let tot = 0;
                let mx = 0;
                let cnt = 0;
                const chips = [];
                logicalExams.forEach(le => {
                    const rec = st.examScores[le.id];
                    if (rec) {
                        tot += rec.sc;
                        mx += rec.mx;
                        cnt += 1;
                        chips.push(`${le.label.split('(')[0].trim()}: ${fmtNum(rec.sc)}`);
                    }
                });
                if (cnt >= reqMin && mx > 0) {
                    ranked.push({
                        name: st.name,
                        tot,
                        mx,
                        pct: (tot / mx) * 100,
                        cnt,
                        sub: chips.slice(0, 4).join(' · ') + (chips.length > 4 ? ` (+${chips.length - 4})` : '')
                    });
                }
            });

            ranked.sort((a, b) => (b.pct - a.pct) || (b.tot - a.tot) || a.name.localeCompare(b.name));
            const topList = ranked.slice(0, topCount);
            const botList = ranked.slice(-topCount).sort((a, b) => (a.pct - b.pct) || (a.tot - b.tot) || a.name.localeCompare(b.name));
            const overallAvg = ranked.length > 0 ? (ranked.reduce((a, b) => a + b.pct, 0) / ranked.length) : 0;

            const renderList = (items, isTop) => items.map((it, i) => `
              <div class="st-row">
                <span class="rk ${isTop ? 'b-top' : 'b-bot'}">${i + 1}</span>
                <div class="st-info">
                  <div class="st-name">${escHtml(it.name)}</div>
                  <div class="st-sub">${escHtml(it.sub)} (${it.cnt} exams)</div>
                </div>
                <div class="st-score">
                  <span class="sc-main">${fmtNum(it.tot)}/${fmtNum(it.mx)}</span>
                  <span class="sc-pct ${isTop ? 'b-top-t' : 'b-bot-t'}">${it.pct.toFixed(1)}%</span>
                </div>
              </div>`).join('') || '<div class="st-sub" style="padding:6px 0;">No ranked students</div>';

            return `
              <section class="cls-card">
                <div class="cls-head">
                  <div>
                    <span class="cls-badge ${cls.startsWith('B') ? 'p2-b' : ''}">${escHtml(cls)}</span>
                    <span class="cls-sub">${sts.length} Students · ${ranked.length} Ranked (≥${reqMin} exam${reqMin > 1 ? 's' : ''})</span>
                  </div>
                  <div class="cls-avg-pill">Overall Class Avg: <b>${overallAvg.toFixed(1)}%</b></div>
                </div>
                <div class="p1-grid">
                  <div class="tbl-wrap">
                    <table>
                      <thead><tr><th>Exam</th><th>Att</th><th>Avg</th><th>Avg %</th><th>Top</th><th>Min</th></tr></thead>
                      <tbody>${tableRows}</tbody>
                    </table>
                  </div>
                  <div class="tb-col">
                    <div class="tb-box">
                      <div class="tb-title top-t">Top ${topCount} Performers</div>
                      ${renderList(topList, true)}
                    </div>
                    <div class="tb-box">
                      <div class="tb-title bot-t">Bottom ${topCount} (Needs Support)</div>
                      ${renderList(botList, false)}
                    </div>
                  </div>
                </div>
              </section>`;
        };

        const nowStr = new Date().toLocaleString([], { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        const subLine = logicalExams.map(le => le.label).join(' · ');

        const pagesHtml = pages.map((pg, idx) => `
          <div class="page ${idx < pages.length - 1 ? 'page-break' : ''}">
            <div class="banner ${idx > 0 ? 'p2' : ''}">
              <div>
                <div class="b-title">${escHtml(pg.title)}</div>
                <div class="b-sub">${escHtml(subLine)}</div>
              </div>
              <div class="b-meta">Page ${idx + 1} of ${pages.length}<br/>Generated ${escHtml(nowStr)}</div>
            </div>
            ${pg.classes.map(buildClassCard).join('')}
          </div>`).join('');

        const fullHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<title>${escHtml(reportTitle)}</title>
<style>
  @page { size: A4 portrait; margin: 7mm 8mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0f172a; background: #fff; font-size: 10px; line-height: 1.25; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 100%; height: 281mm; display: flex; flex-direction: column; gap: 6px; overflow: hidden; }
  .page-break { page-break-after: always; break-after: page; }
  .banner { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color: #fff; border-radius: 8px; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; }
  .banner.p2 { background: linear-gradient(135deg, #0f172a 0%, #312e81 100%); }
  .b-title { font-size: 13.5px; font-weight: 900; letter-spacing: 0.02em; }
  .b-sub { font-size: 9px; color: #cbd5e1; margin-top: 2px; max-width: 540px; }
  .b-meta { text-align: right; font-size: 8.8px; color: #e2e8f0; flex-shrink: 0; }
  .cls-card { border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 6px 8px; background: #f8fafc; display: flex; flex-direction: column; gap: 5px; flex: 1; min-height: 0; }
  .cls-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
  .cls-badge { display: inline-block; background: #1d4ed8; color: #fff; font-weight: 900; font-size: 11.5px; padding: 1px 8px; border-radius: 5px; margin-right: 6px; }
  .cls-badge.p2-b { background: #6d28d9; }
  .cls-sub { font-size: 9px; font-weight: 600; color: #475569; }
  .cls-avg-pill { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; padding: 2px 8px; border-radius: 99px; font-size: 9.5px; font-weight: 700; }
  .p1-grid { display: grid; grid-template-columns: 1.05fr 1fr; gap: 7px; flex: 1; min-height: 0; }
  .tbl-wrap { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; }
  table { width: 100%; border-collapse: collapse; font-size: 9px; }
  th { background: #f1f5f9; color: #334155; font-weight: 800; text-align: left; padding: 3.5px 5px; border-bottom: 1px solid #cbd5e1; }
  th:not(:first-child), td.num { text-align: right; font-variant-numeric: tabular-nums; }
  td { padding: 3.5px 5px; border-bottom: 1px solid #f1f5f9; }
  tr:last-child td { border-bottom: none; }
  .ex-name { font-weight: 700; color: #1e293b; }
  .pct { font-weight: 800; color: #1d4ed8; }
  .hi { color: #059669; font-weight: 800; }
  .lo { color: #dc2626; font-weight: 800; }
  .tb-col { display: flex; flex-direction: column; gap: 4px; min-height: 0; }
  .tb-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 3.5px 6px; display: flex; flex-direction: column; gap: 1.5px; flex: 1; }
  .tb-title { font-size: 9px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.04em; padding-bottom: 2px; border-bottom: 1px solid #f1f5f9; }
  .top-t { color: #047857; }
  .bot-t { color: #b91c1c; }
  .st-row { display: flex; align-items: center; gap: 5px; padding: 1px 0; border-bottom: 1px dashed #f1f5f9; }
  .st-row:last-child { border-bottom: none; }
  .rk { width: 13px; height: 13px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 900; flex-shrink: 0; }
  .b-top { background: #dcfce7; color: #15803d; }
  .b-bot { background: #fee2e2; color: #b91c1c; }
  .st-info { flex: 1; min-width: 0; }
  .st-name { font-size: 8.8px; font-weight: 700; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .st-sub { font-size: 7.6px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .st-score { text-align: right; flex-shrink: 0; font-variant-numeric: tabular-nums; }
  .sc-main { font-size: 8.6px; font-weight: 700; color: #334155; display: block; }
  .sc-pct { font-size: 8px; font-weight: 900; }
  .b-top-t { color: #059669; }
  .b-bot-t { color: #dc2626; }
</style>
</head>
<body>${pagesHtml}<script>setTimeout(()=>window.print(),300);</script></body>
</html>`;

        const w = window.open('', '_blank', 'width=960,height=780');
        if (!w) { alert('Please allow pop-ups to generate the PDF report.'); return; }
        w.document.open();
        w.document.write(fullHtml);
        w.document.close();
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth PaperProps={{ sx: { borderRadius: '12px' } }}>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1, borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <span className="material-symbols-rounded" style={{ color: '#0f766e', fontSize: 22 }}>summarize</span>
                    <Typography sx={{ fontWeight: 800, fontSize: 16 }}>Create Special Report (2-Page PDF)</Typography>
                </Box>
                <IconButton size="small" onClick={onClose}>
                    <span className="material-symbols-rounded" style={{ fontSize: 18 }}>close</span>
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', pt: 0.5 }}>
                    <TextField
                        size="small"
                        label="Report Title"
                        value={reportTitle}
                        onChange={e => setReportTitle(e.target.value)}
                        sx={{ flex: '1 1 280px' }}
                    />
                    <FormControl size="small" sx={{ width: 150 }}>
                        <InputLabel>Min Exams Ranked</InputLabel>
                        <Select value={minExams} label="Min Exams Ranked" onChange={e => setMinExams(Number(e.target.value))}>
                            {[1, 2, 3, 4, 5].map(n => <MenuItem key={n} value={n}>≥ {n} exam{n > 1 ? 's' : ''}</MenuItem>)}
                        </Select>
                    </FormControl>
                    <FormControl size="small" sx={{ width: 130 }}>
                        <InputLabel>Top / Bottom</InputLabel>
                        <Select value={topCount} label="Top / Bottom" onChange={e => setTopCount(Number(e.target.value))}>
                            {[3, 5, 8, 10].map(n => <MenuItem key={n} value={n}>Top &amp; Bottom {n}</MenuItem>)}
                        </Select>
                    </FormControl>
                </Box>

                {/* Merge Selected Exams Bar */}
                <Box sx={{ p: 1.25, borderRadius: '8px', bgcolor: '#f0fdfa', border: '1px solid #99f6e4', display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 800, color: '#0f766e' }}>
                        Merge Exams ({mergePick.length} picked):
                    </Typography>
                    <TextField
                        size="small"
                        placeholder="Merged name (e.g. Physics Cum)"
                        value={mergeName}
                        onChange={e => setMergeName(e.target.value)}
                        sx={{ flex: '1 1 180px', bgcolor: '#fff' }}
                    />
                    <FormControl size="small" sx={{ width: 140, bgcolor: '#fff' }}>
                        <Select value={mergeMode} onChange={e => setMergeMode(e.target.value)}>
                            <MenuItem value="latest">Take Latest Score</MenuItem>
                            <MenuItem value="sum">Sum Scores</MenuItem>
                            <MenuItem value="avg">Average Scores</MenuItem>
                        </Select>
                    </FormControl>
                    <Button
                        size="small"
                        variant="contained"
                        disabled={mergePick.length < 2}
                        onClick={handleMergeSelected}
                        sx={{ textTransform: 'none', fontWeight: 700, bgcolor: '#0f766e', '&:hover': { bgcolor: '#115e59' } }}
                    >
                        Merge Selected
                    </Button>
                </Box>

                {merges.length > 0 && (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                        {merges.map(m => (
                            <Chip
                                key={m.id}
                                label={`${m.label} (${m.mode}: ${m.headers.join(' + ')})`}
                                onDelete={() => handleUnmerge(m.id)}
                                size="small"
                                sx={{ bgcolor: '#ede9fe', color: '#5b21b6', fontWeight: 700, fontSize: 11 }}
                            />
                        ))}
                    </Box>
                )}

                <Divider />

                {/* Exam Selection & Rename List */}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                    <TextField
                        size="small"
                        placeholder="Filter exams…"
                        value={examSearch}
                        onChange={e => setExamSearch(e.target.value)}
                        sx={{ width: 240 }}
                    />
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>
                        {logicalExams.length} exam{logicalExams.length === 1 ? '' : 's'} in report · Check 2+ on right to merge
                    </Typography>
                </Box>

                <Box sx={{ maxHeight: 300, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px', p: 0.75, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                    {visibleExams.map(h => {
                        const isSel = selectedHeaders.includes(h);
                        const isMerged = mergedHeaderSet.has(h);
                        const isPick = mergePick.includes(h);
                        return (
                            <Box
                                key={h}
                                sx={{
                                    display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.4,
                                    borderRadius: '6px',
                                    bgcolor: isSel ? '#f8fafc' : 'transparent',
                                    border: isSel ? '1px solid #cbd5e1' : '1px solid transparent'
                                }}
                            >
                                <Checkbox size="small" checked={isSel} onChange={() => toggleExam(h)} sx={{ p: 0.25 }} />
                                <Typography sx={{ fontSize: 12.5, fontWeight: 700, minWidth: 135, color: isMerged ? '#7c3aed' : '#0f172a' }}>
                                    {h}
                                </Typography>
                                {isSel && !isMerged && (
                                    <TextField
                                        size="small"
                                        placeholder="Rename in report (optional)"
                                        value={renames[h] || ''}
                                        onChange={e => setRenames(prev => ({ ...prev, [h]: e.target.value }))}
                                        sx={{ flex: 1, '& .MuiInputBase-input': { py: 0.4, fontSize: 12 } }}
                                    />
                                )}
                                {isMerged && (
                                    <Typography sx={{ flex: 1, fontSize: 11, color: '#7c3aed', fontStyle: 'italic' }}>
                                        Included in merged group
                                    </Typography>
                                )}
                                {isSel && !isMerged && (
                                    <Button
                                        size="small"
                                        variant={isPick ? 'contained' : 'outlined'}
                                        onClick={() => toggleMergePick(h)}
                                        sx={{ textTransform: 'none', fontSize: 11, py: 0.2, minWidth: 74 }}
                                    >
                                        {isPick ? 'Picked' : 'Merge +'}
                                    </Button>
                                )}
                            </Box>
                        );
                    })}
                </Box>
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 1.5, borderTop: '1px solid rgba(0,0,0,0.08)' }}>
                <Button onClick={onClose} sx={{ textTransform: 'none', fontWeight: 700 }}>Cancel</Button>
                <Button
                    variant="contained"
                    onClick={handleGenerateReport}
                    startIcon={<span className="material-symbols-rounded" style={{ fontSize: 18 }}>picture_as_pdf</span>}
                    sx={{ textTransform: 'none', fontWeight: 800, bgcolor: '#0f766e', '&:hover': { bgcolor: '#115e59' } }}
                >
                    Generate &amp; Save PDF ({logicalExams.length} Exams)
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default window.SpecialReportModal;
