/* The exam report: one report for each batch and exam day, and the ZIP with the latest reports as PDF.
 *
 * Same file in both apps, keep them byte-identical:
 *   aims-desktop-apps/AUTO TEXT/main/static/js/components/ExamReportCore.js
 *   aims-omr-rank/src/components/scorecards/ExamReportCore.js
 * Used by ExamReportModal, the "Report ZIP" button of ScoreViewer and the phone entry page. It needs
 * neither React nor Material UI. AimsExamReport.libs gives the PDF and ZIP libraries; the web app has its own.
 */
(function () {

const parseScore = (text) => {
    const value = parseFloat(String(text === null || text === undefined ? '' : text).trim().replace('½', '.5').replace('¼', '.25').replace('¾', '.75'));
    return isNaN(value) ? null : value;
};

// As in ScoreViewer, which the phone entry page does not load.
function parseColHeader(header) {
    const raw = String(header || '').trim();
    const isImprovement = /^[#^]/.test(raw);
    const m = raw.replace(/^[*#^]\s*/, '').match(/(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+([A-Za-z\s]+?)\s+(\d+(?:\.\d+)?)\s*$/);
    if (!m) return null;
    const maxScore = parseFloat(m[3]);
    return { date: m[1], subjects: m[2].trim(), maxScore, isImprovement, isCumulative: raw.startsWith('*') || (!isImprovement && maxScore > 25) };
}

// Headers carry no year. The school year starts in April, so January comes after December.
function schoolDay(date) {
    const [day, month] = String(date).split('/').map(Number);
    return ((month + 8) % 12) * 31 + day;
}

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

function getFullSubjectName(str) {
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
}

function getExamReportOutputFileName(reportData) {
    const fullSubjectName = reportData.examInfo?.fullSubjectName || getFullSubjectName(reportData.examInfo?.allSubjectsStr || reportData.examInfo?.subjects || '');
    const batchName = reportData.displayClassName || 'Batch';
    const cleanBatch = String(batchName).replace(/[/\\?%*:|"<>]/g, '-').trim();
    const cleanSubject = String(fullSubjectName).replace(/[/\\?%*:|"<>]/g, '-').trim();
    const cleanDate = String(reportData.examInfo?.date || '').replace(/[/\\?%*:|"<>]/g, '-').trim();

    return `${cleanBatch} - ${cleanSubject}${cleanDate ? ' (' + cleanDate + ')' : ''} - Exam Report`;
}

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// How the report is printed: columns (0: the program chooses) and twoPages. Kept in this browser, also for the ZIP.
const LAYOUT = 'aims_exam_report_layout';
function layout() {
    try { return { columns: 0, twoPages: false, ...JSON.parse(localStorage.getItem(LAYOUT) || '{}') }; } catch (_) { return { columns: 0, twoPages: false }; }
}
function saveLayout(value) {
    try { localStorage.setItem(LAYOUT, JSON.stringify(value)); } catch (_) {}
}

// Runs inside the report: its text is also put into the printed page, so it may use nothing from outside.
// Makes long names fit, and with data-pages="2" finds the biggest letters with which everything is on two full pages.
function fitReport(doc) {
    const PAGE = 1058, GAP = 5;         // CSS pixels: the height of a page between the margins, the space between two rows
    const body = doc.body, root = doc.documentElement.style, grid = doc.querySelector('.cards-grid');
    const cards = [...grid.children], names = [...doc.querySelectorAll('.student-name')], chosen = Number(grid.dataset.columns);
    const before = body.style.cssText;
    body.style.cssText = 'width:741px;max-width:none;margin:0;padding:0';
    const fitNames = () => {
        names.forEach((el) => { el.style.fontSize = ''; });
        const sizes = names.map((el) => (el.scrollWidth > el.clientWidth ? el.clientWidth / (el.scrollWidth + 2) * parseFloat(getComputedStyle(el).fontSize) : 0));
        names.forEach((el, i) => { if (sizes[i]) el.style.fontSize = `${sizes[i].toFixed(2)}px`; });
        return Math.min(99, ...sizes.filter(Boolean));
    };
    const set = (columns, k, air) => {
        root.setProperty('--k', k); root.setProperty('--air', `${air}px`); root.setProperty('--a', Math.min(Math.max(k, 1), 1.25));
        grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    };
    grid.style.gridTemplateRows = '';
    cards.forEach((card) => { card.style.breakBefore = ''; card.classList.remove('page-start'); });

    if (grid.dataset.pages !== '2' || !cards.length) {
        set(chosen || 5, 1, 0);
        fitNames();
    } else {
        const tight = [...grid.querySelectorAll('.meta-row, .subj > span, .subj > b')];
        // The best row to start the second page with, or null when it does not fit on two pages
        const split = (columns, k, air) => {
            set(columns, k, air);
            if (fitNames() < 7.5 && k > 1) return null;
            if (k > 0.8 && tight.some((el) => el.scrollWidth > el.clientWidth + 1)) return null;
            const rows = cards.filter((_, i) => i % columns === 0).map((card) => card.getBoundingClientRect().height);
            const top = body.getBoundingClientRect().top, box = grid.getBoundingClientRect();
            const room = [PAGE - (box.top - top), PAGE - (doc.querySelector('.report-footer').getBoundingClientRect().bottom - box.bottom)];
            let best = null;
            for (let first = 1; first <= rows.length; first++) {
                const high = (list) => list.reduce((a, b) => a + b + GAP, -GAP), rest = rows.length - first;
                const spare = [(room[0] - high(rows.slice(0, first))) / first, rest ? (room[1] - high(rows.slice(first))) / rest : 0];
                if (spare[0] < 0 || spare[1] < 0 || (!rest && room[1] < 0)) continue;
                if (!best || Math.min(...spare) > Math.min(...best.spare)) best = { first, spare, rows };
            }
            return best;
        };
        const biggest = (low, high, fits) => { for (let i = 0; i < 8; i++) { const mid = (low + high) / 2; if (fits(mid)) low = mid; else high = mid; } return low; };
        const SMALL = 0.6;
        const found = (chosen ? [chosen] : [2, 3, 4, 5, 6]).map((columns) => ({ columns, k: split(columns, SMALL, 0) ? biggest(SMALL, 3, (k) => split(columns, k, 0)) : 0 }));
        const { columns, k } = found.reduce((a, b) => (b.k > a.k + 0.02 ? b : a));
        if (!k) {                       // too many students for two pages
            set(columns, SMALL, 0);
            fitNames();
        } else {
            const air = biggest(0, 6 * k, (n) => split(columns, k, n)), { first, spare, rows } = split(columns, k, air);
            grid.style.gridTemplateRows = rows.map((h, i) => `${(h + Math.min(spare[i < first ? 0 : 1], h * 0.5)).toFixed(2)}px`).join(' ');
            const start = cards[first * columns];
            if (start) { start.style.breakBefore = 'page'; start.classList.add('page-start'); }
        }
    }
    body.style.cssText = before;
}

function buildExamReportPrintHTML(reportData, students, { columns, twoPages } = layout()) {
    const isImp = reportData.examInfo?.isImprovement;
    const isCum = reportData.examInfo?.isCumulative;
    const titleType = isImp ? 'IMPROVEMENT PRACTICE EXAM SCORECARD REPORT' : (isCum ? 'CUMULATIVE EXAM PERFORMANCE REPORT' : 'DAILY EXAM PERFORMANCE EVALUATION REPORT');
    const fullSubjectName = reportData.examInfo?.fullSubjectName || getFullSubjectName(reportData.examInfo?.allSubjectsStr || reportData.examInfo?.subjects || '');
    const batchName = reportData.displayClassName || 'Batch';
    const outputFileName = getExamReportOutputFileName(reportData);

    const absentStudents = students.filter(st => !st.hasScore);
    const scoredStudents = students.filter(st => st.hasScore);

    const batches = new Set(students.map((st) => st.baseClass)).size;
    const group = (st) => [batches > 1 && st.baseClass, !['MAIN', 'NONCS'].includes(st.category) && st.category].filter(Boolean).map(escapeHtml).join(' · ');
    const absentListHtml = absentStudents.length === 0 ? '' : `
        <div class="absent-section">
            <div class="absent-title">Absent / Not Evaluated <span class="absent-count">${absentStudents.length}</span></div>
            <ol class="absent-list">
                ${absentStudents.map((st, i) => `<li>${i + 1}. <span class="absent-name" title="${escapeHtml(st.name)}">${escapeHtml(st.name)}</span><span class="absent-meta">${group(st)}</span></li>`).join('')}
            </ol>
        </div>`;

    const shade = (pct) => (pct >= 80 ? 'good' : pct >= 53 ? 'mid' : 'low');
    const cardsHtml = scoredStudents.map((st) => {
        // Each subject with its marks and the numbers of the questions that lost marks (filled: no mark at all)
        const lines = st.subjects ? st.subjects.map((s) => `
            <div class="subj"><span>${escapeHtml(s.name)}</span><b>${round(s.got)}/${round(s.most)}</b><div>${s.questions.filter((q) => q.mark < q.most).map((q) => `<i${q.mark > 0 ? ' class="part"' : ''}>${q.no}</i>`).join('')}</div></div>`).join('')
            : `<div class="subj-names">${escapeHtml(getFullSubjectName(st.studentSubjects || ''))}</div>`;
        return `
            <div class="student-card ${st.tier}">
                <div class="name-row">
                    <span class="rank-badge r${st.rank}">${st.rank}</span>
                    <span class="student-name" title="${escapeHtml(st.name)}">${escapeHtml(st.name)}</span>
                </div>
                <div class="meta-row">
                    <span class="student-meta">${group(st)}</span>
                    <span class="bar"><u style="width:${Math.min(100, Math.max(0, st.pct)).toFixed(0)}%"></u></span>
                    <span class="score">${round(st.scoreNum)}<small>/${st.studentMax}</small><em>${Math.round(st.pct)}%</em></span>
                </div>
                ${lines}
            </div>`;
    }).join('');

    // Each subject in the whole class: the average, how much of each question was right, and the hardest question
    const analysis = reportData.analysis || [];
    const analysisHtml = !analysis.length ? '' : `
    <div class="subjects-grid" style="grid-template-columns: repeat(${Math.min(analysis.length, 5)}, minmax(0, 1fr));">
        ${analysis.map((s) => { const pct = s.got / s.most * 100; return `
        <div class="subject-tile">
            <div class="st-top"><b>${escapeHtml(s.name)}</b><b class="${shade(pct)}">${Math.round(pct)}%</b></div>
            <div class="st-questions">${s.questions.map((q) => { const p = Math.round(q.got / q.most * 100); return `<span class="${shade(p)}${p < 80 && q === s.hardest ? ' hard' : ''}"><b>${q.label}</b>${p}%</span>`; }).join('')}</div>
            ${s.hardest ? `<div class="st-hard"><b>${s.hardest.label}</b> ${s.hardest.about ? escapeHtml(s.hardest.about) : `${s.hardest.lost} of ${s.hardest.tried} lost marks`}</div>` : ''}
        </div>`; }).join('')}
    </div>`;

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
        :root { --k: 1; --a: 1; --air: 0px; }
        body {
            margin: 0 auto;
            padding: 12px;
            max-width: 765px;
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
        .header-top-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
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
        .pill-daily { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; }
        .pill-imp { background: #eef2ff; color: #4338ca; border: 1px solid #c7d2fe; }
        .pill-cum { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
        .report-date-pill {
            font-size: 10px;
            color: #64748b;
            font-weight: 600;
        }

        /* Batch and subjects */
        .hero-header-box {
            background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
            border: 1.5px solid #cbd5e1;
            border-radius: 10px;
            padding: 7px 12px;
            margin-bottom: 6px;
        }
        .batch-headline {
            display: flex;
            align-items: baseline;
            gap: 10px;
            margin-bottom: 4px;
        }
        .batch-name-display {
            font-size: 24px;
            font-weight: 900;
            color: #4f46e5;
            letter-spacing: -0.5px;
            line-height: 1.1;
        }
        .subject-title-large {
            font-size: 19px;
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

        /* 4 Top Overview Tiles */
        .overview-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 6px;
            margin-bottom: 6px;
        }
        .overview-tile {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 8px;
            padding: 4px 9px;
            min-width: 0;
        }
        .tile-lbl {
            font-size: 9px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 0.3px;
        }
        .tile-val {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 6px;
            font-size: 12.5px;
            font-weight: 900;
            line-height: 1.3;
        }
        .tile-val b {
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .tile-val span { flex-shrink: 0; font-size: 9.5px; font-weight: 700; color: #64748b; }
        .tile-results { font-size: 11.5px; }
        .tile-results b { overflow: visible; }

        /* Subjects of the class */
        .good { color: #047857; }
        .mid { color: #b45309; }
        .low { color: #dc2626; }
        .subjects-grid {
            display: grid;
            gap: 6px;
            margin-bottom: 6px;
        }
        .subject-tile {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 5px 9px;
            min-width: 0;
        }
        .st-top {
            display: flex;
            justify-content: space-between;
            font-size: 12.5px;
            font-weight: 900;
            line-height: 1.2;
        }
        .st-questions {
            display: flex;
            flex-wrap: wrap;
            gap: 3px;
            margin: 3px 0;
        }
        .st-questions span {
            font-size: 8.5px;
            font-weight: 700;
            line-height: 1.3;
            padding: 1px 4px;
            border: 1px solid currentColor;
            border-radius: 4px;
            white-space: nowrap;
        }
        .st-questions b {
            color: #0f172a;
            font-weight: 900;
            margin-right: 3px;
        }
        .st-hard {
            font-size: 8.5px;
            font-weight: 600;
            color: #475569;
            line-height: 1.3;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .st-questions .hard { background: #dc2626; border-color: #dc2626; color: #ffffff; }
        .st-questions .hard b { color: #ffffff; }
        .st-hard b { color: #dc2626; font-weight: 900; margin-right: 2px; }

        /* Student Score Cards Grid */
        .cards-grid {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 5px;
        }
        .absent-section {
            margin-top: 8px;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .absent-title {
            font-size: calc(10px * var(--a));
            font-weight: 800;
            color: #475569;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            border-bottom: 1px solid #cbd5e1;
            padding-bottom: 3px;
            margin-bottom: 3px;
        }
        .absent-count {
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            padding: 0 7px;
            margin-left: 4px;
        }
        .absent-list {
            list-style: none;
            margin: 0;
            padding: 0;
            column-count: 5;
            column-gap: 14px;
            font-size: calc(9px * var(--a));
            color: #334155;
        }
        .absent-list li {
            break-inside: avoid;
            padding: 1px 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            font-weight: 600;
        }
        .absent-meta {
            color: #94a3b8;
            font-size: calc(7.5px * var(--a));
            margin-left: 4px;
        }
        .student-card {
            border: 1px solid #cbd5e1;
            border-left: 3px solid #94a3b8;
            border-radius: 6px;
            padding: calc(3px * var(--k)) calc(5px * var(--k));
            background: #ffffff;
            min-width: 0;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .student-card.top { border-left-color: #059669; }
        .student-card.average { border-left-color: #d97706; }
        .student-card.retest { border-left-color: #dc2626; }
        .name-row {
            display: flex;
            align-items: center;
            gap: 4px;
        }
        .rank-badge {
            min-width: calc(16px * var(--k));
            height: calc(13px * var(--k));
            padding: 0 2px;
            border-radius: 3px;
            font-size: calc(8.5px * var(--k));
            font-weight: 900;
            line-height: calc(13px * var(--k));
            text-align: center;
            flex-shrink: 0;
            background: #e2e8f0;
            color: #334155;
        }
        .rank-badge.r1 { background: #d97706; color: #ffffff; }
        .rank-badge.r2 { background: #64748b; color: #ffffff; }
        .rank-badge.r3 { background: #b45309; color: #ffffff; }
        .student-name {
            min-width: 0;
            font-size: calc(10.5px * var(--k));
            font-weight: 800;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            line-height: calc(14px * var(--k));
        }
        .meta-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: calc(5px * var(--k));
        }
        .student-meta {
            font-size: calc(8px * var(--k));
            color: #64748b;
            font-weight: 600;
            line-height: 1.3;
            white-space: nowrap;
        }
        .student-meta:empty { display: none; }
        .bar {
            flex: 1 1 0;
            min-width: calc(14px * var(--k));
            height: calc(4px * var(--k));
            border-radius: 9px;
            background: #e2e8f0;
            overflow: hidden;
        }
        .bar u { display: block; height: 100%; border-radius: 9px; background: #059669; }
        .average .bar u { background: #d97706; }
        .retest .bar u { background: #dc2626; }
        .score {
            flex-shrink: 0;
            font-size: calc(11.5px * var(--k));
            font-weight: 900;
            line-height: calc(15px * var(--k));
        }
        .score small { font-size: calc(8px * var(--k)); color: #64748b; font-weight: 700; }
        .score em { font-style: normal; font-size: calc(10px * var(--k)); margin-left: 4px; }
        .top .score em { color: #047857; }
        .average .score em { color: #b45309; }
        .retest .score em { background: #dc2626; color: #ffffff; border-radius: 3px; padding: 0 3px; }
        .subj {
            display: grid;
            grid-template-columns: calc(48px * var(--k)) calc(28px * var(--k)) minmax(0, 1fr);
            align-items: center;
            border-top: 1px solid #f1f5f9;
            font-size: calc(8.5px * var(--k));
            line-height: 1.2;
            padding: calc(1.5px * var(--k) + var(--air)) 0;
        }
        .subj span { font-weight: 600; color: #334155; white-space: nowrap; overflow: hidden; }
        .subj > b { font-weight: 900; }
        .subj div { display: flex; flex-wrap: wrap; gap: 2px; min-height: calc(11px * var(--k)); }
        .subj i {
            font-style: normal;
            font-size: calc(8px * var(--k));
            font-weight: 800;
            line-height: calc(9px * var(--k));
            min-width: calc(11px * var(--k));
            padding: 0 2px;
            text-align: center;
            border: 1px solid #dc2626;
            border-radius: 3px;
            background: #dc2626;
            color: #ffffff;
        }
        .key i {
            font-style: normal;
            font-size: 8px;
            font-weight: 800;
            line-height: 9px;
            min-width: 11px;
            padding: 0 2px;
            text-align: center;
            border: 1px solid #dc2626;
            border-radius: 3px;
            background: #dc2626;
            color: #ffffff;
        }
        .subj i.part, .key i.part { background: #ffffff; color: #b91c1c; }
        .key { display: inline-flex; align-items: center; gap: 4px; font-size: 9.5px; font-weight: 600; color: #64748b; margin-left: auto; white-space: nowrap; }
        .subj-names {
            border-top: 1px solid #f1f5f9;
            padding-top: 2px;
            font-size: calc(8.5px * var(--k));
            font-weight: 600;
            color: #475569;
        }

        /* Report Signature Footer */
        .report-footer {
            margin-top: 10px;
            padding-top: 8px;
            white-space: nowrap;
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

    <div class="header-top-row">
        <span class="aims-logo-badge">AIMS PLUS</span>
        <div class="header-top-meta">
            <span class="exam-type-pill ${isImp ? 'pill-imp' : (isCum ? 'pill-cum' : 'pill-daily')}">
                ${titleType}
            </span>
            <span class="report-date-pill">Report Date: ${new Date().toLocaleDateString('en-GB')}</span>
        </div>
    </div>

    <div class="hero-header-box">
        <div class="batch-headline">
            <span class="batch-name-display">${batchName}</span>
            <h1 class="subject-title-large">${fullSubjectName}</h1>
            ${analysis.length ? '<span class="key"><i>1</i> no mark <i class="part">1</i> part</span>' : ''}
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

    <div class="overview-grid">
        <div class="overview-tile">
            <div class="tile-lbl">Class Average</div>
            <div class="tile-val"><b class="${shade(reportData.classAvgPct)}">${reportData.classAvgPct.toFixed(1)}%</b><span>${reportData.classAvgScore.toFixed(1)} / ${reportData.examInfo?.maxScore}</span></div>
        </div>
        ${[['Highest', reportData.highestStudent, '#0f172a'], ['Lowest', reportData.lowestStudent, '#dc2626']].map(([label, st, color]) => `
        <div class="overview-tile">
            <div class="tile-lbl">${label}</div>
            <div class="tile-val"><b style="color:${color};font-size:${Math.min(12.5, 190 / (st ? st.name.length : 1)).toFixed(1)}px">${st ? escapeHtml(st.name) : '—'}</b><span>${st ? `${round(st.scoreNum)} / ${st.studentMax}` : ''}</span></div>
        </div>`).join('')}
        <div class="overview-tile">
            <div class="tile-lbl">Results</div>
            <div class="tile-val tile-results"><b style="color:#059669;">Top ${reportData.above80Count}</b><b style="color:#d97706;">Avg ${reportData.averageCount}</b><b style="color:#dc2626;">Retest ${reportData.retestCount}</b></div>
        </div>
    </div>

    ${analysisHtml}
    <div class="cards-grid" data-columns="${columns || 0}" data-pages="${twoPages ? 2 : 0}">
        ${cardsHtml}
    </div>
    ${absentListHtml}

    <div class="report-footer">
        <span>AIMS Smart Campus Academic Performance System</span>
        <span>Class Teacher / Subject Head: __________________</span>
        <span>Principal / Academic Director: __________________</span>
    </div>

    <script>
        const fitReport = ${fitReport};
        function downloadReportHTML() {
            const safeTitle = ${JSON.stringify(outputFileName)};
            const htmlContent = '<!DOCTYPE html>' + document.documentElement.outerHTML;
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
            Promise.race([document.fonts.ready, new Promise(function(done) { setTimeout(done, 4000); })]).then(function() {
                fitReport(document);
                setTimeout(function() { window.print(); }, 350);
            });
        };
    </script>
</body>
</html>`;
}

// All exam days of these files, the latest last. The papers of one day (CS: PCM, NonMath: PCB, others: PCMB) are one exam.
function dayGroups(selectedFiles, filesData, examOptions = []) {
    const headerSet = new Set(examOptions);
    for (const file of selectedFiles) {
        const data = filesData[file];
        if (data && data.headers) {
            data.headers.slice(3).forEach(h => {
                if (parseColHeader(h)) headerSet.add(h);
            });
        }
    }

    const map = new Map();
    Array.from(headerSet).forEach(h => {
        const p = parseColHeader(h);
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

    list.sort((a, b) => schoolDay(a.date) - schoolDay(b.date));

    return list;
}

// The students of these files with their marks of one day
function reportData(currentDay, selectedFiles, filesData) {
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
            const p = parseColHeader(h);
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
                const num = parseScore(rawVal);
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
}

// ---------- the marks of each question ----------

const questionMax = (q) => { const m = Number(q.marks ?? q.max_marks ?? q.score); return m > 0 ? m : 1; };
const round = (n) => String(Math.round(n * 10) / 10);

// The questions of set A, B, ... Same rule as parseSets in ScoreEntryCore.jsx.
function questionsOfSet(key, letter) {
    const sets = Object.entries(key.sets || {}).filter(([, v]) => v && Array.isArray(v.questions) && v.questions.length);
    for (const [i, [label, v]] of sets.entries()) {
        const m = label.match(/\b([A-Z])\b$/i) || label.match(/set\s*([A-Z0-9]+)/i);
        if ((m ? m[1] : String.fromCharCode(65 + i)).toUpperCase() === letter) return v.questions;
    }
    return !sets.length && letter === 'A' && Array.isArray(key.questions) ? key.questions : [];
}

// The text of a question without formulas; empty when it is mostly a formula.
function plainText(text) {
    const s = String(text || '').replace(/<svg[\s\S]*?<\/svg>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\*\*/g, '')
        .replace(/\\(?:mathrm|text|mathbf|vec|hat)\{([^{}]*)\}/g, '$1').replace(/\$([^$\\{}^]{1,24})\$/g, '$1').replace(/_(?=\d\b)/g, '').replace(/_{2,}/g, '…').replace(/\s+/g, ' ').trim();
    return /[\\${}^]/.test(s) ? '' : s;
}

// Adds to each student `subjects`: [{ name, got, most, questions: [{ no, mark, most }] }], and to the report `analysis`:
// [{ name, got, most, questions: [{ label, got, most, tried, lost, about }], hardest }]. `source` has getAnswerKeyJson and getQuestionMarks.
// A question has its number in the subject, as on the scorecard. Marks that do not add up to the total are left out, as there.
async function withQuestions(report, source) {
    if (!source || !source.getQuestionMarks || !source.getAnswerKeyJson) return report;
    const keys = {}, papers = {};
    try {
        const scored = report.students.filter((st) => st.hasScore);
        await Promise.all([...new Map(scored.map((st) => [`${st.headerUsed}::${st.baseClass}`, st]))].map(async ([exam, st]) => {
            keys[exam] = (await source.getAnswerKeyJson(st.headerUsed, st.baseClass))?.answer_key;
        }));
        await Promise.all([...new Map(scored.map((st) => [`${st.file}::${st.headerUsed}`, st]))].map(async ([paper, st]) => {
            if (!keys[`${st.headerUsed}::${st.baseClass}`]?.question_wise) return;
            papers[paper] = (await source.getQuestionMarks(st.file, st.headerUsed, false))?.students || {};
        }));
    } catch (err) {
        console.error('The marks of each question were not loaded:', err);
        return report;
    }

    const totals = new Map(), many = new Set(report.students.filter((s) => s.hasScore).map((s) => s.baseClass)).size > 1;
    const students = report.students.map((st) => {
        const saved = st.hasScore && papers[`${st.file}::${st.headerUsed}`]?.[st.name.trim().toUpperCase()];
        if (!saved || Math.abs(saved.marks.reduce((a, b) => a + b, 0) - st.scoreNum) >= 0.05) return st;
        const questions = questionsOfSet(keys[`${st.headerUsed}::${st.baseClass}`], saved.set);
        if (questions.length !== saved.marks.length) return st;
        const subjects = new Map();
        questions.forEach((q, i) => {
            const section = String(q.section || '').replace(/^section\s*/i, '').trim();
            const name = String(q.subject || '').trim() || (section ? `Section ${section}` : 'Questions'), id = name.toLowerCase();
            if (!subjects.has(id)) subjects.set(id, { name: /^math(ematic)?s?$/i.test(name) ? 'Maths' : /^computer science$/i.test(name) ? 'Computer' : name, got: 0, most: 0, questions: [] });
            const subject = subjects.get(id), mark = saved.marks[i], most = questionMax(q);
            subject.got += mark; subject.most += most;
            subject.questions.push({ no: subject.questions.length + 1, mark, most });

            if (!totals.has(id)) totals.set(id, { name: subject.name, got: 0, most: 0, questions: new Map() });
            const all = totals.get(id), no = subject.questions.length;
            const same = `${st.baseClass}|${no}|${String(q.question || saved.set).replace(/\W+/g, '').toLowerCase()}`;
            if (!all.questions.has(same)) all.questions.set(same, { batch: st.baseClass, no, sets: new Set(), got: 0, most: 0, tried: 0, lost: 0, about: plainText(q.question) || plainText(q.topic) });
            const one = all.questions.get(same);
            one.sets.add(saved.set); one.got += mark; one.most += most; one.tried += 1; one.lost += mark < most ? 1 : 0;
            all.got += mark; all.most += most;
        });
        return { ...st, subjects: [...subjects.values()] };
    });

    const analysis = [...totals.values()].map((subject) => {
        const list = [...subject.questions.values()];
        list.forEach((q) => {       // the letter of the set only where the sets ask something else
            const other = list.some((o) => o !== q && o.batch === q.batch && o.no === q.no);
            q.label = `${many ? `${q.batch}·` : ''}${q.no}${other ? [...q.sets].sort().join('') : ''}`;
        });
        const share = (q) => q.got / q.most;
        const hardest = list.filter((q) => q.lost).sort((a, b) => share(a) - share(b) || b.lost - a.lost)[0];
        const shown = many || list.length > 12 ? [...list].sort((a, b) => share(a) - share(b)).slice(0, many ? 6 : 12)     // too many for the space: the hardest ones
            : list.sort((a, b) => a.batch.localeCompare(b.batch) || a.no - b.no || a.label.localeCompare(b.label));
        return { name: subject.name, got: subject.got, most: subject.most, questions: shown, hardest };
    });
    return { ...report, students, analysis };
}

// Draws one report as an A4 PDF. A page ends between two rows of cards, never inside one.
const MARGIN = 7;       // mm, as in @page
const WIDTH = 741;      // CSS pixels between the margins

async function reportPdf(report, { html2canvas, jsPDF }) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${WIDTH}px;height:1100px;border:0`;
    // The page prints itself when it opens, so its scripts stay out.
    frame.srcdoc = buildExamReportPrintHTML(report, report.students).replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace('</head>', '<style>body { padding: 0 !important; } .no-print-bar { display: none !important; }</style></head>');
    try {
        await new Promise((resolve) => { frame.onload = resolve; document.body.appendChild(frame); });
        const doc = frame.contentDocument;
        await Promise.race([doc.fonts.ready, new Promise((resolve) => setTimeout(resolve, 5000))]);
        fitReport(doc);
        // Long subject names make the rows wider than the page. Then everything gets a little smaller, as in print.
        const width = Math.max(WIDTH, doc.documentElement.scrollWidth);
        frame.style.width = `${width}px`;
        const pageHeight = width * (297 - 2 * MARGIN) / (210 - 2 * MARGIN);
        const height = doc.body.scrollHeight;
        frame.style.height = `${height}px`;
        const rows = [...new Set([...doc.querySelectorAll('.student-card, .absent-section, .absent-list li, .report-footer')].map((el) => Math.floor(el.getBoundingClientRect().top)))].sort((a, b) => a - b);
        const start = doc.querySelector('.page-start'), cuts = [0];
        if (start) cuts.push(Math.floor(start.getBoundingClientRect().top));
        while (height - cuts[cuts.length - 1] > pageHeight) {
            const top = cuts[cuts.length - 1];
            cuts.push(rows.filter((y) => y > top && y <= top + pageHeight).pop() || Math.floor(top + pageHeight));
        }
        cuts.push(height);

        const scale = Math.min(2, Math.sqrt(16e6 / (width * height)));      // phones cannot draw more than 16 million pixels
        const drawn = await html2canvas(doc.body, { scale, width, height, windowWidth: width, windowHeight: height, backgroundColor: '#ffffff', logging: false });
        const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
        const mm = (210 - 2 * MARGIN) / width;
        for (let i = 0; i < cuts.length - 1; i++) {
            const size = cuts[i + 1] - cuts[i];
            const page = document.createElement('canvas');
            page.width = drawn.width;
            page.height = Math.round(size * scale);
            const pen = page.getContext('2d');
            pen.fillStyle = '#ffffff';
            pen.fillRect(0, 0, page.width, page.height);
            pen.drawImage(drawn, 0, -Math.round(cuts[i] * scale));
            if (i) pdf.addPage();
            pdf.addImage(page.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, MARGIN, width * mm, size * mm);
        }
        return pdf.output('blob');
    } finally {
        frame.remove();
    }
}

// The reports of the latest exam day that has marks, for one batch
function latestReports(files, filesData) {
    const days = dayGroups(files, filesData);
    for (let i = days.length - 1; i >= 0; i--) {
        const sameDate = days.filter((d) => schoolDay(d.date) === schoolDay(days[i].date));       // daily and cumulative on one day
        const reports = sameDate.map((d) => reportData(d, files, filesData)).filter((r) => r.scoredCount);
        if (reports.length) return reports;
    }
    return [];
}

// Downloads one ZIP with a PDF for each batch of `files`. Returns the text to show.
async function downloadLatest(files, getClassData, onStep = () => {}, source = window.api) {
    const batchOf = (file) => file.replace(/\.csv$/i, '').split('_')[0];
    const batches = [...new Set(files.map(batchOf))].sort();
    onStep('Reading the marks…');
    const filesData = {};
    const [libs] = await Promise.all([window.AimsExamReport.libs(), ...files.map(async (file) => {
        const data = await getClassData(file);
        if (!data || data.error || !data.headers) throw new Error(`The marks of ${file.replace(/\.csv$/i, '')} did not load.`);
        filesData[file] = { ...data, improvementMetadata: data.improvementMetadata || data.improvement_metadata };
    })]);

    const found = batches.map((batch) => ({ batch, reports: latestReports(files.filter((f) => batchOf(f) === batch), filesData) }));
    for (const { reports } of found) for (let i = 0; i < reports.length; i++) reports[i] = await withQuestions(reports[i], source);
    const reports = found.flatMap((f) => f.reports);
    if (!reports.length) throw new Error('There are no marks for a report yet.');
    const zip = new libs.JSZip();
    for (let i = 0; i < reports.length; i++) {
        onStep(reports.length > 1 ? `Making report ${i + 1} of ${reports.length}…` : 'Making the report…');
        const base = getExamReportOutputFileName(reports[i]);
        let name = `${base}.pdf`;
        for (let n = 2; zip.file(name); n++) name = `${base} ${n}.pdf`;
        zip.file(name, await reportPdf(reports[i], libs));
    }

    const dates = [...new Set(reports.map((r) => r.examInfo.date))].sort((a, b) => schoolDay(a) - schoolDay(b));
    const date = dates[dates.length - 1].replace(/\//g, '-');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await zip.generateAsync({ type: 'blob' }));
    link.download = `${batches.length > 3 ? 'All batches' : batches.length > 1 ? batches.join(', ') : reports[0].displayClassName} - Exam Report (${date}).zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);

    const empty = found.filter((f) => !f.reports.length).map((f) => f.batch);
    const saved = found.filter((f) => f.reports.length).map((f) => `${f.batch} ${f.reports[0].examInfo.date}`);
    return `Downloaded: ${saved.join(', ')}${empty.length ? `. No marks yet: ${empty.join(', ')}` : ''}`;
}

window.getFullSubjectName = getFullSubjectName;
window.AimsExamReport = {
    dayGroups, reportData, withQuestions, downloadLatest, layout, saveLayout,
    fileName: getExamReportOutputFileName,
    printHTML: buildExamReportPrintHTML,
    libs: async () => {
        await Promise.all(['html2canvas', 'jspdf', 'jszip'].map(window.loadLib));
        return { html2canvas: window.html2canvas.default || window.html2canvas, jsPDF: window.jspdf.jsPDF, JSZip: window.JSZip };
    }
};

})();
