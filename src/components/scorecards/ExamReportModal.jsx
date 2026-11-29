import React from 'react';
import * as MaterialUI from '@mui/material';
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

function formatSubjectList(arr) {
    if (!arr || arr.length === 0) return '';
    if (arr.length === 1) return arr[0];
    if (arr.length === 2) return `${arr[0]} & ${arr[1]}`;
    return `${arr.slice(0, -1).join(', ')} & ${arr[arr.length - 1]}`;
}

function resolveSingleSubject(token) {
    if (!token) return '';
    const t = String(token).trim().toUpperCase();
    const map = {
        'P': 'Physics',
        'PHY': 'Physics',
        'PHYSICS': 'Physics',
        'C': 'Chemistry',
        'CHEM': 'Chemistry',
        'CHEMISTRY': 'Chemistry',
        'M': 'Mathematics',
        'MATH': 'Mathematics',
        'MATHS': 'Mathematics',
        'MATHEMATICS': 'Mathematics',
        'B': 'Biology',
        'BIO': 'Biology',
        'BIOLOGY': 'Biology',
        'BOTANY': 'Botany',
        'BOT': 'Botany',
        'ZOOLOGY': 'Zoology',
        'ZOO': 'Zoology',
        'D': 'Computer Science',
        'CS': 'Computer Science',
        'COMP': 'Computer Science',
        'COMPUTER': 'Computer Science',
        'COMPUTER SCIENCE': 'Computer Science',
        'E': 'English',
        'ENG': 'English',
        'ENGLISH': 'English',
        'L': 'Language',
        'LANG': 'Language',
        'LANGUAGE': 'Language',
        'MALAYALAM': 'Malayalam',
        'HINDI': 'Hindi',
        'ARABIC': 'Arabic'
    };
    if (map[t]) return map[t];

    const charMap = {
        'P': 'Physics',
        'C': 'Chemistry',
        'M': 'Mathematics',
        'B': 'Biology',
        'D': 'Computer Science',
        'E': 'English',
        'L': 'Language'
    };

    if (/^[PCMBEDL]+$/.test(t)) {
        const subjs = [];
        for (let c of t) {
            const s = charMap[c];
            if (s && !subjs.includes(s)) subjs.push(s);
        }
        if (subjs.length > 0) return formatSubjectList(subjs);
    }
    return token;
}

window.getFullSubjectName = function getFullSubjectName(str) {
    if (!str) return 'General';
    const s = String(str).trim();
    if (s.includes('/')) {
        const parts = s.split('/').map(p => p.trim()).filter(Boolean);
        const all = [];
        parts.forEach(p => {
            const exp = resolveSingleSubject(p);
            exp.split(/[,&]/).map(x => x.trim()).filter(Boolean).forEach(sub => {
                if (!all.includes(sub)) all.push(sub);
            });
        });
        if (all.length > 0) return formatSubjectList(all);
    }
    return resolveSingleSubject(s);
};
const getFullSubjectName = window.getFullSubjectName;

function getExamReportOutputFileName(reportData) {
    const fullSubjectName = reportData.examInfo?.fullSubjectName || getFullSubjectName(reportData.examInfo?.allSubjectsStr || reportData.examInfo?.subjects || '');
    const batchName = reportData.displayClassName || 'Batch';
    const cleanBatch = String(batchName).replace(/[/\\?%*:|"<>]/g, '-').trim();
    const cleanSubject = String(fullSubjectName).replace(/[/\\?%*:|"<>]/g, '-').trim();
    const cleanDate = String(reportData.examInfo?.date || '').replace(/[/\\?%*:|"<>]/g, '-').trim();

    return `${cleanBatch} - ${cleanSubject}${cleanDate ? ' (' + cleanDate + ')' : ''} - Exam Report`;
}

function buildExamReportPrintHTML(reportData, students) {
    const isImp = reportData.examInfo?.isImprovement;
    const isCum = reportData.examInfo?.isCumulative;
    const titleType = isImp ? 'IMPROVEMENT PRACTICE EXAM SCORECARD REPORT' : (isCum ? 'CUMULATIVE EXAM PERFORMANCE REPORT' : 'DAILY EXAM PERFORMANCE EVALUATION REPORT');
    const fullSubjectName = reportData.examInfo?.fullSubjectName || getFullSubjectName(reportData.examInfo?.allSubjectsStr || reportData.examInfo?.subjects || '');
    const batchName = reportData.displayClassName || 'Batch';
    const outputFileName = getExamReportOutputFileName(reportData);

    const absentStudents = students.filter(st => !st.hasScore);
    const scoredStudents = students.filter(st => st.hasScore);

    const absentListHtml = absentStudents.length === 0 ? '' : `
        <div class="absent-section">
            <div class="absent-title">Absent / Not Evaluated <span class="absent-count">${absentStudents.length}</span></div>
            <ol class="absent-list">
                ${absentStudents.map(st => `<li><span class="absent-name" title="${st.name}">${st.name}</span>${st.baseClass ? `<span class="absent-meta">${st.baseClass}${st.category && st.category !== 'MAIN' ? ' · ' + st.category : ''}</span>` : ''}</li>`).join('')}
            </ol>
        </div>`;

    const cardsHtml = scoredStudents.map((st, idx) => {
        const isMedal = st.rank <= 3;
        const rankBg = st.rank === 1 ? 'linear-gradient(135deg, #f59e0b, #d97706)' 
                     : st.rank === 2 ? 'linear-gradient(135deg, #94a3b8, #64748b)' 
                     : st.rank === 3 ? 'linear-gradient(135deg, #d97706, #b45309)' 
                     : '#f1f5f9';
        const rankColor = isMedal ? '#ffffff' : '#334155';
        const rankShadow = isMedal ? 'box-shadow: 0 1px 3px rgba(0,0,0,0.18);' : '';

        const tierColor = st.tier === 'top' ? '#059669' : st.tier === 'average' ? '#d97706' : st.tier === 'retest' ? '#dc2626' : '#94a3b8';
        const tierBg = st.tier === 'top' ? '#ecfdf5' : st.tier === 'average' ? '#fffbeb' : st.tier === 'retest' ? '#fef2f2' : '#f1f5f9';
        const tierBorder = st.tier === 'top' ? '#a7f3d0' : st.tier === 'average' ? '#fde68a' : st.tier === 'retest' ? '#fecaca' : '#cbd5e1';
        const tierLabel = st.tier === 'top' ? 'Top Performer' : st.tier === 'average' ? 'Average' : st.tier === 'retest' ? 'Needs Retest' : 'Absent';

        const pctVal = st.pct !== null ? st.pct.toFixed(1) + '%' : '—';
        const progressWidth = st.pct !== null ? Math.min(100, Math.max(0, st.pct)) : 0;
        const cardSubject = getFullSubjectName(st.studentSubjects || '');

        const subjsInfo = st.isImprovement 
            ? `<div class="subjs-desc"><strong>Improvement:</strong> ${cardSubject || 'Physics & Mathematics'}</div>`
            : `<div class="subjs-desc"><span class="subj-name">${cardSubject}</span> <span class="subj-max">Max: ${st.studentMax}</span></div>`;

        return `
            <div class="student-card">
                <div class="card-header">
                    <div class="rank-badge" style="background:${rankBg}; color:${rankColor}; ${rankShadow}">${st.rank}</div>
                    <div class="name-box">
                        <div class="student-name" title="${st.name}">${st.name}</div>
                        <div class="student-meta">${st.baseClass}${st.category && st.category !== 'MAIN' ? ' · ' + st.category : ''} ${st.phone ? '· ' + st.phone : ''}</div>
                    </div>
                </div>

                <div class="card-details">
                    ${subjsInfo}
                </div>

                <div class="score-row">
                    <div class="score-left">
                        <div class="score-lbl">EXAM SCORE</div>
                        <div class="score-num" style="color: ${st.hasScore ? '#0f172a' : '#94a3b8'}">
                            ${st.hasScore ? `${st.scoreNum} <span class="max-txt">/ ${st.studentMax}</span>` : 'ABSENT'}
                        </div>
                    </div>
                    <div class="score-right">
                        <div class="pct-num" style="color:${tierColor};">${pctVal}</div>
                    </div>
                </div>

                <div class="progress-bar-bg">
                    <div class="progress-bar-fill" style="width:${progressWidth}%; background:${tierColor};"></div>
                </div>

                <div class="card-footer">
                    <span class="tier-pill" style="background:${tierBg}; color:${tierColor}; border:1px solid ${tierBorder};">
                        ${tierLabel}
                    </span>
                    <span class="roll-num">#${st.rowIndex + 1}</span>
                </div>
            </div>
        `;
    }).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>${outputFileName}</title>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap" rel="stylesheet">
    <style>
        @page {
            size: A4 portrait;
            margin: 7mm 7mm 9mm 7mm;
        }
        * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
        }
        body {
            margin: 0;
            padding: 12px;
            font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #ffffff;
            color: #0f172a;
            font-size: 11.5px;
            -webkit-font-smoothing: antialiased;
        }
        
        /* Floating No-Print Toolbar */
        .no-print-bar {
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: #0f172a;
            color: #fff;
            padding: 9px 18px;
            border-radius: 40px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.35);
            display: flex;
            gap: 16px;
            align-items: center;
            z-index: 9999;
            font-size: 12.5px;
            font-weight: 700;
        }
        .np-info {
            display: flex;
            flex-direction: column;
            line-height: 1.2;
        }
        .np-title {
            font-size: 12px;
            font-weight: 800;
            color: #ffffff;
        }
        .np-sub {
            font-size: 10px;
            color: #94a3b8;
            font-weight: 600;
        }
        .np-actions {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .np-btn {
            border: none;
            padding: 6px 14px;
            border-radius: 20px;
            cursor: pointer;
            font-weight: 800;
            font-size: 11.5px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            transition: all 0.15s ease;
        }
        .np-btn-sec {
            background: rgba(255, 255, 255, 0.15);
            color: #ffffff;
        }
        .np-btn-sec:hover {
            background: rgba(255, 255, 255, 0.25);
        }
        .np-btn-prim {
            background: #4f46e5;
            color: #ffffff;
        }
        .np-btn-prim:hover {
            background: #4338ca;
        }
        @media print {
            .no-print-bar {
                display: none !important;
            }
            body {
                padding: 0 !important;
            }
        }

        /* Report Header */
        .report-header {
            border-bottom: 2px solid #0f172a;
            padding-bottom: 10px;
            margin-bottom: 10px;
        }
        .header-top-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 8px;
        }
        .brand-left {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .aims-logo-badge {
            font-size: 13px;
            font-weight: 900;
            letter-spacing: 0.5px;
            color: #4f46e5;
            background: #eef2ff;
            border: 1px solid #c7d2fe;
            padding: 2px 7px;
            border-radius: 5px;
            line-height: 1.2;
        }
        .brand-subtitle {
            font-size: 10px;
            color: #64748b;
            font-weight: 600;
        }
        .header-top-meta {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .exam-type-pill {
            font-size: 9.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            padding: 2.5px 7px;
            border-radius: 5px;
        }
        .pill-daily {
            background: #f1f5f9;
            color: #334155;
            border: 1px solid #cbd5e1;
        }
        .pill-imp {
            background: #eef2ff;
            color: #4338ca;
            border: 1px solid #c7d2fe;
        }
        .pill-cum {
            background: #fef3c7;
            color: #b45309;
            border: 1px solid #fde68a;
        }
        .report-date-pill {
            font-size: 10px;
            color: #64748b;
            font-weight: 600;
        }

        /* Hero Header Box with Large Batch & Exam Subject */
        .hero-header-box {
            display: flex;
            justify-content: space-between;
            align-items: stretch;
            background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
            border: 1.5px solid #cbd5e1;
            border-radius: 10px;
            padding: 10px 14px;
            gap: 16px;
        }
        .hero-left-content {
            flex: 1;
            min-width: 0;
        }
        .batch-headline {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 2px;
        }
        .batch-kicker-badge {
            font-size: 10.5px;
            font-weight: 900;
            letter-spacing: 0.8px;
            color: #ffffff;
            background: #4f46e5;
            padding: 2px 7px;
            border-radius: 4px;
        }
        .batch-name-display {
            font-size: 26px;
            font-weight: 900;
            color: #0f172a;
            letter-spacing: -0.5px;
            line-height: 1.1;
        }
        .subject-headline {
            margin: 2px 0 6px 0;
        }
        .subject-title-large {
            font-size: 22px;
            font-weight: 900;
            color: #1e1b4b;
            letter-spacing: -0.4px;
            margin: 0;
            line-height: 1.2;
            word-break: break-word;
        }
        .header-details-strip {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            align-items: center;
        }
        .detail-badge {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            padding: 2px 7px;
            border-radius: 5px;
            font-size: 9.5px;
        }
        .badge-label {
            color: #64748b;
            font-weight: 600;
        }
        .badge-value {
            color: #0f172a;
            font-weight: 800;
        }
        .hero-right-stats {
            display: flex;
            gap: 8px;
            align-items: center;
            flex-shrink: 0;
        }
        .hero-stat-card {
            background: #ffffff;
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 6px 12px;
            text-align: center;
            min-width: 90px;
        }
        .h-stat-lbl {
            font-size: 8.5px;
            font-weight: 800;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }
        .h-stat-val {
            font-size: 19px;
            font-weight: 900;
            color: #059669;
            font-family: 'JetBrains Mono', monospace;
            line-height: 1.1;
            margin: 2px 0;
        }
        .h-stat-sub {
            font-size: 8.5px;
            color: #64748b;
            font-weight: 600;
        }

        /* 4 Top Overview Tiles */
        .overview-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 8px;
            margin-bottom: 12px;
        }
        .overview-tile {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 7px 10px;
        }
        .tile-lbl {
            font-size: 9px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }
        .tile-val {
            font-size: 14.5px;
            font-weight: 900;
            color: #0f172a;
            margin-top: 2px;
        }
        .tile-sub {
            font-size: 9.5px;
            color: #64748b;
            margin-top: 1px;
        }

        /* Student Score Cards Grid */
        .cards-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 6px;
        }
        .absent-section {
            margin-top: 10px;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .absent-title {
            font-size: 11px;
            font-weight: 800;
            color: #475569;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 3px;
            margin-bottom: 5px;
        }
        .absent-count {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            padding: 0 7px;
            margin-left: 4px;
        }
        .absent-list {
            list-style: decimal inside;
            margin: 0;
            padding: 0;
            column-count: 4;
            column-gap: 14px;
            font-size: 10.5px;
            color: #334155;
        }
        .absent-list li {
            break-inside: avoid;
            padding: 2px 0;
            border-bottom: 1px dotted #e2e8f0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            font-weight: 600;
        }
        .absent-meta {
            color: #94a3b8;
            font-size: 9px;
            margin-left: 4px;
        }
        .student-card {
            border: 1px solid #cbd5e1;
            border-radius: 7px;
            padding: 7px 8px;
            background: #ffffff;
            break-inside: avoid;
            page-break-inside: avoid;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
        }
        .card-header {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-bottom: 4px;
        }
        .rank-badge {
            width: 22px;
            height: 22px;
            border-radius: 6px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10.5px;
            font-weight: 900;
            flex-shrink: 0;
        }
        .name-box {
            min-width: 0;
            flex: 1;
        }
        .student-name {
            font-size: 11px;
            font-weight: 800;
            color: #0f172a;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: 1.2;
        }
        .student-meta {
            font-size: 8.5px;
            color: #64748b;
            font-weight: 600;
            line-height: 1.2;
        }
        .card-details {
            background: #f8fafc;
            border-radius: 4px;
            padding: 3px 5px;
            margin-bottom: 4px;
            border: 1px solid #f1f5f9;
        }
        .subjs-desc {
            font-size: 8.5px;
            color: #4338ca;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            display: flex;
            justify-content: space-between;
        }
        .subj-name {
            font-weight: 700;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .subj-max {
            color: #64748b;
            font-weight: 700;
            margin-left: 4px;
            flex-shrink: 0;
        }
        .score-row {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            margin-bottom: 3px;
        }
        .score-lbl {
            font-size: 7.5px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
        }
        .score-num {
            font-size: 13px;
            font-weight: 900;
            font-family: 'JetBrains Mono', monospace;
            line-height: 1.1;
        }
        .max-txt {
            font-size: 8.5px;
            color: #64748b;
            font-weight: 600;
        }
        .pct-num {
            font-size: 13.5px;
            font-weight: 900;
            font-family: 'JetBrains Mono', monospace;
            line-height: 1.1;
        }
        .progress-bar-bg {
            width: 100%;
            height: 3.5px;
            background: #e2e8f0;
            border-radius: 2px;
            overflow: hidden;
            margin-bottom: 4px;
        }
        .progress-bar-fill {
            height: 100%;
            border-radius: 2px;
        }
        .card-footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding-top: 3px;
            border-top: 1px dashed #e2e8f0;
        }
        .tier-pill {
            font-size: 7.5px;
            font-weight: 800;
            padding: 1.5px 4.5px;
            border-radius: 3px;
            text-transform: uppercase;
        }
        .roll-num {
            font-size: 8px;
            color: #94a3b8;
            font-family: 'JetBrains Mono', monospace;
        }

        /* Report Signature Footer */
        .report-footer {
            margin-top: 16px;
            padding-top: 10px;
            border-top: 1px solid #cbd5e1;
            display: flex;
            justify-content: space-between;
            font-size: 9.5px;
            color: #64748b;
            break-inside: avoid;
            page-break-inside: avoid;
        }
    </style>
</head>
<body>
    <div class="no-print-bar">
        <div class="np-info">
            <span class="np-title">AIMS Exam Report Preview</span>
            <span class="np-sub">${batchName} · ${fullSubjectName} (${students.length} Candidates)</span>
        </div>
        <div class="np-actions">
            <button class="np-btn np-btn-sec" onclick="downloadReportHTML()">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                Download HTML
            </button>
            <button class="np-btn np-btn-prim" onclick="window.print()">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                Print / Save PDF
            </button>
        </div>
    </div>

    <div class="report-header">
        <div class="header-top-row">
            <div class="brand-left">
                <span class="aims-logo-badge">AIMS PLUS</span>
                <span class="brand-subtitle">Smart Campus Core · Academic Evaluation System</span>
            </div>
            <div class="header-top-meta">
                <span class="exam-type-pill ${isImp ? 'pill-imp' : (isCum ? 'pill-cum' : 'pill-daily')}">
                    ${titleType}
                </span>
                <span class="report-date-pill">Report Date: ${new Date().toLocaleDateString('en-GB')}</span>
            </div>
        </div>

        <div class="hero-header-box">
            <div class="hero-left-content">
                <div class="batch-headline">
                    <span class="batch-kicker-badge">BATCH</span>
                    <span class="batch-name-display">${batchName}</span>
                </div>
                <div class="subject-headline">
                    <h1 class="subject-title-large">${fullSubjectName}</h1>
                </div>
                <div class="header-details-strip">
                    <div class="detail-badge">
                        <span class="badge-label">Exam Date:</span>
                        <span class="badge-value">${reportData.examInfo?.date || '—'}</span>
                    </div>
                    ${reportData.examInfo?.allSubjectsStr && reportData.examInfo?.allSubjectsStr !== fullSubjectName ? `
                    <div class="detail-badge">
                        <span class="badge-label">Subject Code${reportData.examInfo.allSubjectsStr.includes('/') ? 's' : ''}:</span>
                        <span class="badge-value">${reportData.examInfo.allSubjectsStr}</span>
                    </div>` : ''}
                    <div class="detail-badge">
                        <span class="badge-label">Max Score:</span>
                        <span class="badge-value">${reportData.examInfo?.maxScoreDisplay || reportData.examInfo?.maxScore || '—'} Marks</span>
                    </div>
                    <div class="detail-badge">
                        <span class="badge-label">Evaluated:</span>
                        <span class="badge-value">${reportData.scoredCount} / ${reportData.totalStudents} Candidates</span>
                    </div>
                </div>
            </div>

            <div class="hero-right-stats">
                <div class="hero-stat-card">
                    <div class="h-stat-lbl">Class Average</div>
                    <div class="h-stat-val">${reportData.classAvgPct.toFixed(1)}%</div>
                    <div class="h-stat-sub">Score: ${reportData.classAvgScore.toFixed(1)} / ${reportData.examInfo?.maxScore}</div>
                </div>
                <div class="hero-stat-card">
                    <div class="h-stat-lbl">Evaluated</div>
                    <div class="h-stat-val" style="color:#4f46e5;">${reportData.scoredCount}</div>
                    <div class="h-stat-sub">${reportData.absentCount > 0 ? reportData.absentCount + ' Absent' : 'All Present'}</div>
                </div>
            </div>
        </div>
    </div>

    <div class="overview-grid">
        <div class="overview-tile">
            <div class="tile-lbl">Class Average</div>
            <div class="tile-val" style="color:#059669;">${reportData.classAvgPct.toFixed(1)}%</div>
            <div class="tile-sub">Avg Score: ${reportData.classAvgScore.toFixed(1)} / ${reportData.examInfo?.maxScore}</div>
        </div>
        <div class="overview-tile">
            <div class="tile-lbl">Top Candidate</div>
            <div class="tile-val" style="color:#0f172a; font-size:12.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${reportData.highestStudent ? reportData.highestStudent.name : '—'}
            </div>
            <div class="tile-sub">${reportData.highestStudent ? reportData.highestStudent.pct.toFixed(1) + '% (' + reportData.highestStudent.scoreNum + ' Marks)' : '—'}</div>
        </div>
        <div class="overview-tile">
            <div class="tile-lbl">Lowest Candidate</div>
            <div class="tile-val" style="color:#dc2626; font-size:12.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${reportData.lowestStudent ? reportData.lowestStudent.name : '—'}
            </div>
            <div class="tile-sub">${reportData.lowestStudent ? reportData.lowestStudent.pct.toFixed(1) + '% (' + reportData.lowestStudent.scoreNum + ' Marks)' : '—'}</div>
        </div>
        <div class="overview-tile">
            <div class="tile-lbl">Result Distribution</div>
            <div class="tile-val" style="font-size:11.5px; font-weight:700;">
                <span style="color:#059669;">Top: ${reportData.above80Count}</span> · 
                <span style="color:#d97706;">Avg: ${reportData.averageCount}</span> · 
                <span style="color:#dc2626;">Retest: ${reportData.retestCount}</span>
            </div>
            <div class="tile-sub">${reportData.absentCount > 0 ? reportData.absentCount + ' Absent / Blank' : 'All Evaluated'}</div>
        </div>
    </div>

    <div class="cards-grid">
        ${cardsHtml}
    </div>
    ${absentListHtml}

    <div class="report-footer">
        <span>AIMS Smart Campus Academic Performance System</span>
        <span>Class Teacher / Subject Head: _________________________</span>
        <span>Principal / Academic Director: _________________________</span>
    </div>

    <script>
        function downloadReportHTML() {
            const safeTitle = ${JSON.stringify(outputFileName)};
            const htmlContent = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
            const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = safeTitle + '.html';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }

        window.onload = function() {
            try {
                document.title = ${JSON.stringify(outputFileName)};
            } catch (e) {}
            setTimeout(function() {
                window.print();
            }, 350);
        };
    </script>
</body>
</html>`;
}

window.ExamReportModal = function ExamReportModal({ 
    open, 
    onClose, 
    selectedFiles = [], 
    filesData = {}, 
    activeExam = 'latest', 
    examOptions = [] 
}) {
    // Group all available exam columns across files into Day Groups (combining variants like CS: PCM, NonMath: PCB, Regular: PCMB)
    const dayGroups = useMemo(() => {
        const headerSet = new Set(examOptions);
        for (const file of selectedFiles) {
            const data = filesData[file];
            if (data && data.headers) {
                data.headers.slice(3).forEach(h => {
                    if (window.parseColHeader && window.parseColHeader(h)) headerSet.add(h);
                });
            }
        }

        const map = new Map();
        Array.from(headerSet).forEach(h => {
            const p = window.parseColHeader ? window.parseColHeader(h) : null;
            if (!p) return;
            const prefix = p.isImprovement ? '#' : (p.isCumulative ? '*' : '');
            const dayKey = `${prefix}${p.date}`;
            if (!map.has(dayKey)) {
                map.set(dayKey, {
                    dayKey,
                    date: p.date,
                    isCumulative: p.isCumulative,
                    isImprovement: p.isImprovement,
                    headers: [],
                    variants: [],
                    maxScores: [],
                    subjectCodes: []
                });
            }
            const g = map.get(dayKey);
            if (!g.headers.includes(h)) {
                g.headers.push(h);
                g.variants.push(p);
                g.maxScores.push(p.maxScore);
                if (!g.subjectCodes.includes(p.subjects)) {
                    g.subjectCodes.push(p.subjects);
                }
            }
        });

        const list = Array.from(map.values()).map(g => {
            const exactMax = Math.max(...g.maxScores);
            g.variants.sort((a, b) => (b.maxScore || 0) - (a.maxScore || 0));
            const primaryVariant = g.variants[0];

            const allSubjectsStr = g.subjectCodes.join(' / ');
            const fullSubjectName = getFullSubjectName(allSubjectsStr || primaryVariant.subjects || '');

            let displayTitle = `${g.date} — ${fullSubjectName}`;
            let label = `${g.date} — ${primaryVariant.subjects} (${fullSubjectName})`;
            if (g.subjectCodes.length > 1) {
                const others = g.variants.slice(1).map(v => v.subjects).join(', ');
                label += ` [incl. ${others}]`;
            }
            label += ` [Max: ${g.maxScores.join('/')}]`;

            return {
                ...g,
                exactMax,
                primaryVariant,
                displayTitle,
                label,
                allSubjectsStr,
                fullSubjectName,
                maxScoreDisplay: g.maxScores.length > 1 ? g.maxScores.join(' / ') : String(exactMax)
            };
        });

        list.sort((a, b) => {
            const da = window.parseDate ? window.parseDate(a.date) : new Date(0);
            const db = window.parseDate ? window.parseDate(b.date) : new Date(0);
            return da.getTime() - db.getTime();
        });

        return list;
    }, [examOptions, selectedFiles, filesData]);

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
    const reportData = useMemo(() => {
        if (!currentDay) {
            return {
                students: [],
                examInfo: null,
                totalStudents: 0,
                scoredCount: 0,
                absentCount: 0,
                highestStudent: null,
                lowestStudent: null,
                classAvgPct: 0,
                classAvgScore: 0,
                above80Count: 0,
                averageCount: 0,
                retestCount: 0,
                displayClassName: 'All Selected'
            };
        }

        const isImp = currentDay.isImprovement;
        const isCum = currentDay.isCumulative;
        const examMax = currentDay.exactMax || 30;

        const rawStudents = [];
        const detectedClasses = new Set();

        for (const file of selectedFiles) {
            const data = filesData[file];
            if (!data || data.loading || !data.headers) continue;

            const cleanFileName = file.replace(/\.csv$/i, '');
            const parts = cleanFileName.split('_');
            const baseClass = parts[0];
            const category = parts.length > 1 ? parts.slice(1).join('_') : 'MAIN';
            detectedClasses.add(baseClass);

            const headers = data.headers;
            // Collect all column indices in this file that belong to the selected day
            const matchingCols = [];
            headers.forEach((h, colIdx) => {
                if (colIdx < 3) return;
                const p = window.parseColHeader ? window.parseColHeader(h) : null;
                if (!p) return;
                const prefix = p.isImprovement ? '#' : (p.isCumulative ? '*' : '');
                if (`${prefix}${p.date}` === currentDay.dayKey) {
                    matchingCols.push({ colIdx, header: h, parsed: p });
                }
            });

            if (matchingCols.length === 0) continue;

            const rows = data.rows || [];
            rows.forEach((row, rIdx) => {
                if (!row || row.length <= 1 || !row[1] || String(row[1]).trim() === '') return;
                // Exclude students who are not in biometric attendance user data from all reports
                if (data.in_attendance && data.in_attendance[rIdx] === false) return;
                const studentName = String(row[1]).trim();
                const phone = row[2] || '';

                // Find score from matching columns for this day
                let matchedScore = null;
                let matchedCol = null;

                for (const mc of matchingCols) {
                    const rawVal = row[mc.colIdx] !== undefined ? String(row[mc.colIdx]).trim() : '';
                    const num = window.parseScore ? window.parseScore(rawVal) : parseFloat(rawVal);
                    if (num !== null && !isNaN(num)) {
                        matchedScore = num;
                        matchedCol = mc;
                        break;
                    }
                }

                // If student is absent, fall back to best-matching column (e.g. CS column for CS file)
                const fallbackCol = matchingCols[0];
                const activeCol = matchedCol || fallbackCol;

                // Improvement metadata if applicable
                const studentImpMeta = isImp ? (data.improvementMetadata?.student_scores_meta?.[studentName] || null) : null;
                const examImpInfo = studentImpMeta ? (studentImpMeta[activeCol.header] || Object.values(studentImpMeta)[0] || null) : null;

                let studentMax = activeCol.parsed.maxScore || examMax;
                let studentSubjects = activeCol.parsed.subjects;
                let isRegistered = true;

                if (isImp) {
                    if (examImpInfo) {
                        isRegistered = examImpInfo.is_registered;
                        studentMax = examImpInfo.max_score !== undefined ? examImpInfo.max_score : 0;
                        studentSubjects = examImpInfo.subjects || activeCol.parsed.subjects;
                    } else {
                        isRegistered = false;
                        studentMax = 0;
                    }

                    if (!isRegistered || studentMax <= 0) {
                        return; // Exclude from improvement report
                    }
                }

                const hasScore = matchedScore !== null;
                const scoreNum = matchedScore;
                const pct = (hasScore && studentMax > 0) ? (scoreNum / studentMax) * 100 : null;

                let tier = 'pending';
                if (hasScore) {
                    if (pct >= 80) tier = 'top';
                    else if (pct >= 53) tier = 'average';
                    else tier = 'retest';
                }

                rawStudents.push({
                    file,
                    rowIndex: rIdx,
                    name: studentName,
                    phone,
                    baseClass,
                    category,
                    headerUsed: activeCol.header,
                    rawScore: hasScore ? String(matchedScore) : '',
                    scoreNum,
                    hasScore,
                    studentMax,
                    studentSubjects,
                    isImprovement: isImp,
                    pct,
                    tier
                });
            });
        }

        // Deduplicate students across selected files to prevent double-counting
        const studentIdentityMap = new Map();
        rawStudents.forEach(st => {
            const normName = st.name.toUpperCase().replace(/\(.*?\)/g, '').replace(/[^A-Z0-9]/g, '');
            const key = `${st.baseClass}__${normName}`;
            if (!studentIdentityMap.has(key)) {
                studentIdentityMap.set(key, st);
            } else {
                const existing = studentIdentityMap.get(key);
                // Prefer the record with a valid score
                if (!existing.hasScore && st.hasScore) {
                    studentIdentityMap.set(key, st);
                } else if (existing.hasScore && st.hasScore) {
                    // Both have scores: keep the higher score
                    if ((st.pct || 0) > (existing.pct || 0)) {
                        studentIdentityMap.set(key, st);
                    }
                }
            }
        });
        const processedStudents = Array.from(studentIdentityMap.values());

        // Sort students by performance (pct desc, then score desc, then name asc)
        processedStudents.sort((a, b) => {
            if (a.hasScore && !b.hasScore) return -1;
            if (!a.hasScore && b.hasScore) return 1;
            if (a.hasScore && b.hasScore) {
                if (b.pct !== a.pct) return b.pct - a.pct;
                return (b.scoreNum || 0) - (a.scoreNum || 0);
            }
            return a.name.localeCompare(b.name);
        });

        // Assign ranks (only to students who scored)
        let currentRank = 1;
        processedStudents.forEach((st, idx) => {
            if (st.hasScore) {
                if (idx > 0 && processedStudents[idx - 1].hasScore && processedStudents[idx - 1].pct === st.pct) {
                    st.rank = processedStudents[idx - 1].rank;
                } else {
                    st.rank = currentRank;
                }
                currentRank++;
            } else {
                st.rank = '—';
            }
        });

        // Compute metrics across evaluated candidates
        const scoredStudents = processedStudents.filter(s => s.hasScore);
        const scoredCount = scoredStudents.length;
        const absentCount = processedStudents.length - scoredCount;

        let totalPct = 0;
        let totalScore = 0;
        let highest = null;
        let lowest = null;
        let topCount = 0;
        let avgCount = 0;
        let retCount = 0;

        scoredStudents.forEach(s => {
            totalPct += s.pct;
            totalScore += s.scoreNum;
            if (!highest || s.pct > highest.pct) highest = s;
            if (!lowest || s.pct < lowest.pct) lowest = s;
            if (s.tier === 'top') topCount++;
            else if (s.tier === 'average') avgCount++;
            else if (s.tier === 'retest') retCount++;
        });

        const classAvgPct = scoredCount > 0 ? (totalPct / scoredCount) : 0;
        const classAvgScore = scoredCount > 0 ? (totalScore / scoredCount) : 0;

        const classList = Array.from(detectedClasses);
        let displayClassName = 'All Batches';
        if (selectedFiles.length === 1) {
            const singleClean = selectedFiles[0].replace(/\.csv$/i, '');
            const parts = singleClean.split('_');
            const bClass = parts[0];
            const cat = parts.length > 1 ? parts.slice(1).join(' ') : '';
            displayClassName = cat && cat !== 'MAIN' ? `${bClass} (${cat})` : bClass;
        } else if (classList.length === 1) {
            displayClassName = classList[0];
        } else if (classList.length > 0) {
            displayClassName = classList.join(', ');
        }

        const allSubjStr = currentDay.allSubjectsStr || currentDay.primaryVariant?.subjects || '';
        const fullSubjectName = currentDay.fullSubjectName || getFullSubjectName(allSubjStr);

        return {
            students: processedStudents,
            examInfo: {
                header: currentDay.primaryVariant?.subjects ? `${currentDay.date} ${currentDay.primaryVariant.subjects}` : currentDay.dayKey,
                displayTitle: currentDay.displayTitle,
                allSubjectsStr: currentDay.allSubjectsStr,
                fullSubjectName: fullSubjectName,
                maxScoreDisplay: currentDay.maxScoreDisplay,
                date: currentDay.date,
                subjects: currentDay.allSubjectsStr,
                maxScore: examMax,
                isImprovement: isImp,
                isCumulative: isCum
            },
            totalStudents: processedStudents.length,
            scoredCount,
            absentCount,
            highestStudent: highest,
            lowestStudent: lowest,
            classAvgPct,
            classAvgScore,
            above80Count: topCount,
            averageCount: avgCount,
            retestCount: retCount,
            displayClassName
        };
    }, [currentDay, selectedFiles, filesData]);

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

    const handlePrint = () => {
        const html = buildExamReportPrintHTML(reportData, filteredStudents);
        const safeTitle = getExamReportOutputFileName(reportData);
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
        const html = buildExamReportPrintHTML(reportData, filteredStudents);
        const safeTitle = getExamReportOutputFileName(reportData);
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
            <DialogTitle className="no-print" sx={{ p: 2.5, pb: 2, bgcolor: '#ffffff', borderBottom: '1px solid rgba(0,0,0,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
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
                                {reportData.examInfo?.fullSubjectName || getFullSubjectName(reportData.examInfo?.allSubjectsStr || '')}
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
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                    <FormControl size="small" sx={{ minWidth: 260 }}>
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

                    <Button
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

                    <Button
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
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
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
                            {reportData.examInfo?.fullSubjectName || getFullSubjectName(reportData.examInfo?.allSubjectsStr || '')}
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

                    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                        <TextField
                            size="small"
                            placeholder="Search candidate name…"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            InputProps={{
                                startAdornment: <span className="material-symbols-rounded" style={{ fontSize: 18, color: '#94a3b8', marginRight: 6 }}>search</span>
                            }}
                            sx={{ width: 220, '& .MuiOutlinedInput-root': { height: 32, fontSize: 12.5, bgcolor: '#ffffff' } }}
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
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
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
                                                {st.baseClass}{st.category && st.category !== 'MAIN' ? ' (' + st.category + ')' : ''} {st.phone ? `· ${st.phone}` : ''}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {/* Middle: Subject description & Details */}
                                    <Box sx={{ mb: 1.5, p: 1, borderRadius: '8px', bgcolor: '#f8fafc', border: '1px solid rgba(0,0,0,0.04)' }}>
                                        {st.isImprovement ? (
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
                                                    {getFullSubjectName(st.studentSubjects)}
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
};

export default window.ExamReportModal;
