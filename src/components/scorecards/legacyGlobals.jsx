import React from 'react';
import * as MaterialUI from '@mui/material';
import { examDate, scorecardsApi as api } from '../../services/scorecardsFirebaseService';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
  window.api = api;
  // Defined in static/js/api.js on the server
  window.parseDate = (dateStr) => {
    if (!dateStr) return new Date(0);
    const [day, month, year] = String(dateStr).trim().split('/').map(Number);
    return year ? new Date(year < 100 ? year + 2000 : year, month - 1, day) : examDate(day, month);
  };
}
const { Box, Typography } = MaterialUI;

window.SettingsGroup = function SettingsGroup({ children }) {
    return (
        <Box sx={{ border: '1px solid rgba(0,0,0,0.08)', borderRadius: '8px', mb: { xs: 1.25, lg: 3 }, bgcolor: '#ffffff', overflow: 'hidden' }}>
            {React.Children.map(children, (child, index) => {
                if (!React.isValidElement(child)) return child;
                const isLast = index === React.Children.count(children) - 1;
                return React.cloneElement(child, { isLast });
            })}
        </Box>
    );
};

window.SettingsRow = function SettingsRow({ icon, title, subtitle, control, isLast, onClick }) {
    return (
        <Box onClick={onClick} sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between', gap: 2, p: 2.25, minHeight: 68, borderBottom: isLast ? 'none' : '1px solid rgba(0,0,0,0.08)', cursor: onClick ? 'pointer' : 'default', '&:hover': onClick ? { bgcolor: 'rgba(0,0,0,0.02)' } : {} }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, width: { xs: '100%', md: 'auto' } }}>
                {icon && <Box sx={{ color: 'text.secondary', display: 'flex', flexShrink: 0 }}>{icon}</Box>}
                <Box>
                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'text.primary', lineHeight: 1.3 }}>{title}</Typography>
                    {subtitle && <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.4, lineHeight: 1.3 }}>{subtitle}</Typography>}
                </Box>
            </Box>
            {control && <Box sx={{ flexShrink: 0, width: { xs: '100%', md: 'auto' } }}>{control}</Box>}
        </Box>
    );
};

// Global Persistent App State Manager
window.AIMSState = {
    getSelectedClass() {
        try {
            return localStorage.getItem('aims_selected_class') || '';
        } catch (e) { return ''; }
    },
    setSelectedClass(cls) {
        try {
            if (cls && typeof cls === 'string') {
                localStorage.setItem('aims_selected_class', cls);
                window.dispatchEvent(new CustomEvent('aims:class-changed', { detail: { className: cls } }));
            }
        } catch (e) {}
    },
    getSelectedClasses() {
        try {
            const raw = localStorage.getItem('aims_selected_classes');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
            const single = localStorage.getItem('aims_selected_class');
            if (single && single !== 'All') return [single];
            return [];
        } catch (e) { return []; }
    },
    setSelectedClasses(classes) {
        try {
            if (Array.isArray(classes)) {
                localStorage.setItem('aims_selected_classes', JSON.stringify(classes));
                if (classes.length === 1 && classes[0]) {
                    localStorage.setItem('aims_selected_class', classes[0]);
                } else if (classes.length > 1) {
                    localStorage.setItem('aims_selected_class', classes[0]);
                }
                window.dispatchEvent(new CustomEvent('aims:classes-changed', { detail: { classes } }));
            }
        } catch (e) {}
    },
    getSelectedFile() {
        try {
            return localStorage.getItem('aims_selected_file') || '';
        } catch (e) { return ''; }
    },
    setSelectedFile(file) {
        try {
            if (file && typeof file === 'string') {
                localStorage.setItem('aims_selected_file', file);
                const baseClass = file.split('.')[0].split('_')[0];
                if (baseClass) {
                    this.setSelectedClass(baseClass);
                }
                window.dispatchEvent(new CustomEvent('aims:file-changed', { detail: { file } }));
            }
        } catch (e) {}
    },
    getActiveTab() {
        try {
            const val = localStorage.getItem('aims_active_tab');
            return val !== null ? parseInt(val, 10) : 0;
        } catch (e) { return 0; }
    },
    setActiveTab(tab) {
        try {
            localStorage.setItem('aims_active_tab', String(tab));
        } catch (e) {}
    }
};

window.AIMS_VALUATION_PROMPT = `You are an expert academic examiner. Analyze the attached Question Paper PDF(s) and produce a complete Answer Key & Valuation Scheme in strictly valid raw JSON (no markdown fences, no extra text).

RULES:
1. Extract the exam metadata accurately:
   - "exam_type": Use "CUMULATIVE EXAMS" if it is a Cumulative Exam OR Model Exam; use "IMPROVEMENT DAILY EXAMS" if it is an Improvement Exam; otherwise use "DAILY EXAMS".
   - "subjects": Short uppercase subject code(s) separated by spaces if multiple (e.g. "PHY", "CHEM", "MATH", "BIO", "BOT", "ZOO", "CS", "ENG", "PHY CHEM", "PCMB").
   - "max_score": Total maximum marks of ONE paper/set as a number (e.g. 15, 60, 80).
   - "date": Exam date in DD/MM format if printed on the paper, otherwise "".
   - "subject_max_scores": Optional object mapping full subject names ("Physics", "Chemistry", "Mathematics", "Biology", "Computer Science", "English", "Language") to their max marks if multi-subject.
2. MULTIPLE SETS SUPPORT:
   - If ONLY ONE paper/set is attached, put its questions in top-level "questions": [ ... ].
   - If MULTIPLE PDFs or MULTIPLE SETS (e.g. Set A, Set B, Set C) are attached, put each set under top-level "sets": { "Set A": { "questions": [ ... ] }, "Set B": { "questions": [ ... ] } } (preserve each set's own question order, options, and answers).
3. Extract EVERY question in full so the PDF does not need to be stored separately:
   - "section": Section letter printed on the paper (e.g. "A"), or "" if it has no sections.
   - "q_no": Question number/label exactly as printed (e.g. "1", "2a"). If numbering restarts in each subject section, restart it too; never continue it across sections. Keep each section's questions together, in printed order.
   - "subject": Full subject name for this question.
   - "question": Full question text (use standard MathJax LaTeX $...$ for inline math/science/chemical formulas and $$...$$ for display equations; properly escape backslashes in JSON like \\frac).
   - "type": "mcq" | "short_answer" | "long_answer" | "numerical" | "true_false" | "fill_blank".
   - "options": Array of option strings if MCQ (use MathJax $...$ where needed), else [].
   - "answer": Exact correct option or final answer (use MathJax LaTeX $...$ for formulas/units/expressions).
   - "marks": Numeric max marks for this question.
   - "valuation_scheme": Step-by-step marking breakdown / key points for awarding marks (array of {"step": "...", "marks": number} or concise rubric string; use MathJax LaTeX $...$ inside every "step" for formulas/equations/symbols).
   - "topic": Chapter or topic name.
   - Use the wording and the terms of the latest NCERT textbooks (Class 11 and 12) in "answer" and in every "step".
   - Highlight the terms that earn the marks with **double asterisks** in "answer" and "step" (a few words each, never whole sentences), so that a teacher can check an answer quickly.
   - "svg": Only if the answer needs a diagram or graph: one complete <svg> element as a string, with a viewBox about 360 wide, labels of at least 12 units, single quotes for its attributes, no scripts and no external files. Otherwise leave it out.

OUTPUT SCHEMA (strict JSON only):
{
  "exam_type": "DAILY EXAMS",
  "subjects": "PHY",
  "max_score": 15,
  "date": "",
  "subject_max_scores": {},
  "sets": {
    "Set A": {
      "questions": [
        {
          "section": "A",
          "q_no": "1",
          "subject": "Physics",
          "question": "State Ohm's law.",
          "type": "short_answer",
          "options": [],
          "answer": "At constant temperature, current is directly proportional to potential difference (V = IR).",
          "marks": 2,
          "valuation_scheme": [
            { "step": "Statement of proportionality at constant temperature", "marks": 1 },
            { "step": "Mathematical expression V = IR", "marks": 1 }
          ],
          "topic": "Current Electricity"
        }
      ]
    }
  }
}`;

window.parseAnswerKeyJsonInput = function parseAnswerKeyJsonInput(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) {
        return { valid: false, error: '', parsed: null, meta: null };
    }
    let cleaned = trimmed;
    if (cleaned.startsWith('```')) {
        const firstNl = cleaned.indexOf('\n');
        cleaned = firstNl !== -1 ? cleaned.slice(firstNl + 1).trim() : cleaned.replace(/^`+/, '').trim();
    }
    if (cleaned.endsWith('```')) {
        cleaned = cleaned.slice(0, -3).trim();
    }
    try {
        const parsed = JSON.parse(cleaned);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { valid: false, error: 'Answer key must be a JSON object.', parsed: null, meta: null };
        }
        let questions = Array.isArray(parsed.questions) ? parsed.questions : [];
        const setNames = [];
        if (parsed.sets && typeof parsed.sets === 'object' && !Array.isArray(parsed.sets)) {
            Object.entries(parsed.sets).forEach(([sName, sVal]) => {
                if (sVal && typeof sVal === 'object' && Array.isArray(sVal.questions) && sVal.questions.length > 0) {
                    setNames.push(sName);
                    if (questions.length === 0) questions = sVal.questions;
                }
            });
        }
        if (questions.length === 0) {
            return { valid: false, error: 'JSON must include a non-empty "questions" array or "sets" object.', parsed: null, meta: null };
        }
        const rawSubjects = parsed.subjects ?? parsed.subject ?? parsed.subject_name ?? '';
        const subjects = Array.isArray(rawSubjects)
            ? rawSubjects.map(s => String(s).trim()).filter(Boolean).join(' ')
            : String(rawSubjects || '').trim();

        let rawMax = parsed.max_score ?? parsed.total_marks ?? parsed.total_score ?? parsed.maxScore;
        if (rawMax === undefined || rawMax === null || rawMax === '') {
            let sum = 0;
            let hasMarks = false;
            questions.forEach(q => {
                if (q && typeof q === 'object') {
                    const m = q.marks ?? q.max_marks ?? q.score;
                    if (m !== undefined && m !== null && String(m).trim() !== '' && !Number.isNaN(Number(m))) {
                        sum += Number(m);
                        hasMarks = true;
                    }
                }
            });
            if (hasMarks) rawMax = sum;
        }
        const maxScore = (rawMax !== undefined && rawMax !== null && rawMax !== '')
            ? (Number.isInteger(Number(rawMax)) ? String(Number(rawMax)) : String(Number(Number(rawMax).toFixed(2))))
            : '';

        const rawType = String(parsed.exam_type || parsed.type || parsed.category || '').trim().toUpperCase();
        let examType = 'DAILY EXAMS';
        let isModelAlias = false;
        if (rawType.includes('IMPROVEMENT') || rawType === 'IMP') {
            examType = 'IMPROVEMENT DAILY EXAMS';
        } else if (rawType.includes('MODEL') || rawType.includes('CUMULATIVE') || rawType === 'CUM') {
            examType = 'CUMULATIVE EXAMS';
            isModelAlias = rawType.includes('MODEL');
        }

        const date = String(parsed.date || parsed.exam_date || '').trim();
        const subjectMaxScores = (parsed.subject_max_scores && typeof parsed.subject_max_scores === 'object' && !Array.isArray(parsed.subject_max_scores))
            ? parsed.subject_max_scores
            : null;

        return {
            valid: true,
            error: '',
            parsed,
            meta: {
                subjects,
                maxScore,
                examType,
                isModelAlias,
                date,
                subjectMaxScores,
                questionCount: questions.length,
                setCount: setNames.length > 0 ? setNames.length : 1,
                setNames
            }
        };
    } catch (e) {
        return { valid: false, error: `Invalid JSON: ${e.message}`, parsed: null, meta: null };
    }
};

// Immediate background prefetching of critical initial datasets on startup
try {
    if (typeof window !== 'undefined') {
        setTimeout(() => {
            window.api?.getFiles?.().catch(() => {});
            window.api?.getModels?.().catch(() => {});
            window.api?.getExamsList?.().catch(() => {});
            window.api?.getQpTemplates?.().catch(() => {});
        }, 0);
    }
} catch (e) {}
export const AIMSState = window.AIMSState;
