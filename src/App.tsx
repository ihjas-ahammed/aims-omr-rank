import React, { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { Upload, Camera, Settings, Plus, X, Beaker, LogOut } from 'lucide-react';
import { correctNamesBatch, OMRResult } from './services/geminiService';
import { saveImage, getImage, deleteImage } from './services/db';
import { rotateImageFile } from './utils/imageProcessing';
import { processOMRImages } from './utils/omrProcessor';

import Lab from './components/Lab';
import QueueItem, { ProcessedFile } from './components/QueueItem';
import QueueToolbar from './components/QueueToolbar';
import Login from './components/common/Login';

// Each page is downloaded when it is first opened, so the home page stays small.
const SettingsPanel = lazy(() => import('./components/SettingsPanel'));
const TopicMappingPanel = lazy(() => import('./components/lab/TopicMappingPanel'));
const RankList = lazy(() => import('./components/RankList'));
const StudentDetail = lazy(() => import('./components/StudentDetail'));
const PrintableRankList = lazy(() => import('./components/PrintableRankList'));
const ReviewModal = lazy(() => import('./components/ReviewModal'));
const AutoCropTool = lazy(() => import('./components/lab/AutoCropTool'));
const CourseProgress = lazy(() => import('./components/lab/course-progress/CourseProgress'));
const AdminTimetable = lazy(() => import('./components/lab/timetable/AdminTimetable'));
const ATRList = lazy(() => import('./components/lab/atr-list/ATRList'));
const QPMaker = lazy(() => import('./components/lab/qp-maker/QPMaker'));
const FeeLogger = lazy(() => import('./components/lab/fee-logger/FeeLogger'));
const CloudSessions = lazy(() => import('./components/lab/cloud-sessions/CloudSessions'));
const ScoreAnalysisDashboard = lazy(() => import('./components/lab/score-analysis').then((m) => ({ default: m.ScoreAnalysisDashboard })));
const DescriptiveDashboard = lazy(() => import('./components/lab/descriptive/DescriptiveDashboard'));
const ImprovementForm = lazy(() => import('./components/lab/improvement/ImprovementForm'));
const ImprovementAdmin = lazy(() => import('./components/lab/improvement/ImprovementAdmin'));
const StudyProgressForm = lazy(() => import('./components/lab/study-progress/StudyProgressForm'));
const StudyProgressAdmin = lazy(() => import('./components/lab/study-progress/StudyProgressAdmin'));
const CompensationForm = lazy(() => import('./components/lab/compensation/CompensationForm'));
const CompensationAdmin = lazy(() => import('./components/lab/compensation/CompensationAdmin'));
const RevaluationForm = lazy(() => import('./components/lab/revaluation/RevaluationForm'));
const RevaluationAdmin = lazy(() => import('./components/lab/revaluation/RevaluationAdmin'));
const TeacherLogForm = lazy(() => import('./components/lab/teacher-log/TeacherLogForm'));
const TeacherLogAdmin = lazy(() => import('./components/lab/teacher-log/TeacherLogAdmin'));
const Sem5StudyProgressForm = lazy(() => import('./components/lab/sem5-progress').then((m) => ({ default: m.Sem5StudyProgressForm })));
const Class10Term1Form = lazy(() => import('./components/lab/class10-term1').then((m) => ({ default: m.Class10Term1Form })));
const Class10Term1Admin = lazy(() => import('./components/lab/class10-term1').then((m) => ({ default: m.Class10Term1Admin })));
const PlusOneStudyProgressForm = lazy(() => import('./components/lab/plusone/PlusOneStudyProgressForm'));
const PlusOneStudyProgressAdmin = lazy(() => import('./components/lab/plusone/PlusOneStudyProgressAdmin'));
const NoteCheckingGate = lazy(() => import('./components/lab/note-checking/NoteCheckingGate'));
const ScorecardsPage = lazy(() => import('./components/scorecards/ScorecardsPage'));
const ScoreEntryPage = lazy(() => import('./components/scorecards/score-entry/ScoreEntryPage'));
const AttendancePage = lazy(() => import('./components/attendance/AttendancePage'));
const StudyDayPoster = lazy(() => import('./components/lab/study-day-poster/StudyDayPoster'));
const BiologyDayPoster = lazy(() => import('./components/lab/study-day-poster/biology/BiologyDayPoster'));
const AimsRevisionPoster = lazy(() => import('./components/lab/study-day-poster/aims/AimsRevisionPoster'));
const CsDayPoster = lazy(() => import('./components/lab/study-day-poster/cs/CsDayPoster'));
const InspireTimetable = lazy(() => import('./components/lab/timetable/inspire/InspireTimetable'));
const FyugTimetable = lazy(() => import('./components/lab/study-day-poster/fyug/FyugTimetable'));
const PlusTwoPhyPoster = lazy(() => import('./components/lab/study-day-poster/plus-two-phy/PlusTwoPhyPoster'));
const AimsPlusImprovementScore = lazy(() => import('./components/lab/improvement-score/AimsPlusImprovementScore'));
const AimsPlusImprovementScoreAdmin = lazy(() => import('./components/lab/improvement-score/AimsPlusImprovementScoreAdmin'));
const ExamDashboard = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.ExamDashboard })));
const ExamSetup = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.ExamSetup })));
const ExamTake = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.ExamTake })));
const ExamResults = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.ExamResults })));
const OnlineExamsAdmin = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.OnlineExamsAdmin })));
const OnlineExamEvaluationAdmin = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.OnlineExamEvaluationAdmin })));
const OnlineExamStudentPortal = lazy(() => import('./components/lab/online-exams').then((m) => ({ default: m.OnlineExamStudentPortal })));
const PresentDashboard = lazy(() => import('./components/lab/aims-present').then((m) => ({ default: m.PresentDashboard })));
const PresentControl = lazy(() => import('./components/lab/aims-present').then((m) => ({ default: m.PresentControl })));
const PresentView = lazy(() => import('./components/lab/aims-present').then((m) => ({ default: m.PresentView })));

const DEFAULT_ATTENDANCE = `ADIL MARZOOQUE\nADISANKAR\nADITHYA RAJ\nADWAID\nAHAMED IRFAN K\nAHAMED JUNAID\nAHLAM HASAN K\nAMAL CHANDRA N\nANJANA K\nANSHIA P\nANSILA KADOORAN\nAPARNA C\nARSHA FATHIMA M\nARSHIN PC\nASWATHY E\nATHUL VB\nAVANI PS\nAYISHA DIYA\nAZAL MHD\nDIYA AK\nDIYA FATHIMA KP\nDIYA MEHRIN K\nDIYA V\nFAHMA VP\nFAIZ AHMED AN\nFARHA P\nFATHIMA DILFA P\nFATHIMA FIZA M\nFATHIMA HIBA PP\nFATHIMA HUDA N\nFATHIMA LIYA A\nFATHIMA MINHA PE\nFATHIMA MISBHA VA\nFATHIMA NASHA\nFATHIMA NASHA CP\nFATHIMA RIFNA A\nFATHIMA SHAHNA PK\nFIDA THASNIM\nGOURI NANDA C\nHAMNA FATHIMA\nHANIYA FATHIMA P\nHANIYYA V\nHASNA SHARI VP\nHIBA FATHIMA KP\nHISHAM MHD\nKRISHNA PRIYA PC\nKRISTHI MUNADHA T\nLASIN ABDULLAH\nLISNA K\nLIYA FATHIMA A\nMAJID A\nMAZIN MHD\nMHD ADNAN K\nMHD AHANN TK\nMHD ANFAS TK\nMHD ASHFAQUE\nMHD DANISH\nMHD DIYAN\nMHD FAIROOZ\nMHD FARHAN K\nMHD FATHIN ALI\nMHD LIYAN P\nMHD MAJID RAMZAN TP\nMHD MUFLIH A\nMHD NAJADH\nMHD RAZAL T\nMHD RISHAN P\nMHD SABITH P\nMHD SABITH TK\nMHD SADHIL V\nMHD SHAFEEQ KK\nMHD SHAHABAS K\nMHD SINAN A\nMILHA RAZACK A\nMINHA PK\nMISHAL AHAMED\nNAIRA ABDUL LATHEEF\nNAJIH AHAMED\nNAJIYA NASRIN C\nNAJVA\nNAJVA FATHIMA C\nNASHA FATHIMA P\nNIDHA FATHIMA K\nNIDHA SHIRIN N\nNITHIN RAJ\nRAJEEBA K\nRANA FATHIMA K\nREHAN ABDUL RAHEEM\nREVATHY K\nRIDHA K\nRIFA CP\nRIFA P\nRINSHA JALIDHA P\nRINSHA SHERIN T\nRIYA SUNEER\nSHABANA JASMIN\nSILNA FATHIMA\nSITHARA BASHEER P\nSIYA TP\nTHANHA FATHIMA`;

const DEFAULT_ANSWER_KEY = `{
  "1": "B",
  "2": "A",
  "3": "A",
  "4": "B",
  "5": "C",
  "6": "A",
  "7": "A",
  "8": "B",
  "9": "C",
  "10": "D",
  "11": "A",
  "12": "C",
  "13": "B",
  "14": "A",
  "15": "C",
  "16": "A",
  "17": "*",
  "18": "B",
  "19": "A",
  "20": "C",
  "21": "A",
  "22": "A",
  "23": "A",
  "24": "B",
  "25": "A"
}`;

const DEFAULT_TOPIC_MAPPING = `Here is the classification of the questions by chapter and specific topic based on the NCERT Class 12 Physics syllabus:\n\n### **Chapter 4: Moving Charges and Magnetism**\n*   **Magnetic Force on a Charge:** Q1, Q2\n*   **Biot-Savart Law:** Q3\n*   **Magnetic Field due to a Straight Wire:** Q4\n*   **Magnetic Field due to a Circular Current Loop:** Q5\n*   **The Solenoid (Ampere’s Circuital Law):** Q6\n*   **Force between Two Parallel Currents:** Q7\n*   **Moving Coil Galvanometer (Conversion to Voltmeter):** Q8\n\n### **Chapter 5: Magnetism and Matter**\n*   **The Magnetic Dipole (Magnetic Moment):** Q9\n*   **The Bar Magnet (Axial and Equatorial Fields):** Q10\n*   **Magnetic Dipole in a Uniform Magnetic Field (Potential Energy):** Q11\n*   **Magnetic Properties of Materials (Curie’s Law & Transitions):** Q12, Q13\n\n### **Chapter 6: Electromagnetic Induction (EMI)**\n*   **Magnetic Flux:** Q14, Q15\n*   **Faraday’s and Lenz’s Law (Induced EMF & Charge):** Q16, Q17\n*   **Motional Electromotive Force:** Q18, Q19, Q20\n*   **Eddy Currents:** Q21\n*   **Mutual Induction:** Q22\n*   **AC Generator (Peak EMF):** Q23\n\n### **Chapter 7: Alternating Current**\n*   **AC Voltage Applied to a Series LR Circuit (Impedance & Inductance):** Q24\n*   **Transformers:** Q25`;

export type ViewState = 'home' | 'ranklist' | 'detail' | 'printableRanklist' | 'lab' | 'lab-crop' | 'lab-exams' | 'exam-setup' | 'exam-results' | 'exam-take' | 'admin-online-exams' | 'admin-online-exam-detail' | 'online-exam-portal' | 'lab-course-progress' | 'lab-timetable' | 'lab-atr-list' | 'lab-qp-maker' | 'lab-fee-logger' | 'lab-cloud-sessions' | 'lab-score-analysis' | 'lab-descriptive' | 'lab-aims-present' | 'aims-present-control' | 'aims-present-view' | 'improvement-form' | 'lab-improvement-responses' | 'lab-improvement-responses-public' | 'study-progress-form' | 'study-progress-admin' | 'compensation-form' | 'lab-compensation-responses' | 'lab-compensation-responses-public' | 'revaluation-form' | 'lab-revaluation-responses' | 'lab-revaluation-responses-public' | 'teacher-log-form' | 'teacher-log-admin' | 'sem5-progress-mathematics' | 'sem5-progress-physics' | 'class10-term1-form' | 'class10-term1-admin' | 'plusone-progress-form' | 'plusone-progress-admin' | 'note-checking' | 'scorecards' | 'score-entry' | 'atd' | 'study-day-poster' | 'study-day-poster-biology' | 'study-day-poster-aims' | 'study-day-poster-cs' | 'fyug-timetable' | 'inspire-timetable' | 'plus-two-phy-poster' | 'improvement-score' | 'improvement-score-admin';

// Parse /aims-present/<mode>/<id> from a pathname. Returns null if it isn't a presenter route.
function parsePresentRoute(pathname: string): { mode: 'control' | 'view' | 'dashboard'; id: string | null } | null {
  const m = pathname.match(/^\/aims-present(?:\/(control|view)\/([^/]+))?\/?$/);
  if (!m) return null;
  if (!m[1]) return { mode: 'dashboard', id: null };
  return { mode: m[1] as 'control' | 'view', id: decodeURIComponent(m[2]) };
}

// Parse /admin/exams, /admin/exam/#<id>, /form/exam/#<id>, /exam/<id>, ?examId=<id>
function parseOnlineExamRoute(pathname: string, hash: string, search: string): { mode: 'admin-list' | 'admin-detail' | 'student-form'; examId: string | null } | null {
  // 1. Admin Exams List: /admin/exams or /admin/online-exams
  if (pathname === '/admin/exams' || pathname === '/admin/online-exams') {
    return { mode: 'admin-list', examId: null };
  }

  // 2. Admin Exam Detail: /admin/exam, /admin/exam/#<id>, /admin/exam/<id>
  if (pathname === '/admin/exam' || pathname.startsWith('/admin/exam/')) {
    const segments = pathname.split('/').filter(Boolean);
    const pathId = segments[2] || null;
    const hashId = hash ? hash.replace(/^#/, '').trim() : null;
    const queryId = new URLSearchParams(search).get('id') || new URLSearchParams(search).get('examId');
    const examId = pathId || hashId || queryId;
    if (examId) {
      return { mode: 'admin-detail', examId: decodeURIComponent(examId) };
    }
    return { mode: 'admin-list', examId: null };
  }

  // 3. Student Exam Portal: /form/exam, /form/exam/#<id>, /form/exam/<id>, /exam/<id>, ?examId=<id>
  if (
    pathname === '/form/exam' || 
    pathname.startsWith('/form/exam/') || 
    pathname.startsWith('/exam/') ||
    pathname === '/exam'
  ) {
    const segments = pathname.split('/').filter(Boolean);
    const pathId = (pathname.startsWith('/form/exam/') ? segments[2] : segments[1]) || null;
    const hashId = hash ? hash.replace(/^#/, '').trim() : null;
    const queryId = new URLSearchParams(search).get('id') || new URLSearchParams(search).get('examId');
    const examId = pathId || hashId || queryId;
    return { mode: 'student-form', examId: examId ? decodeURIComponent(examId) : null };
  }

  const queryExamId = new URLSearchParams(search).get('examId');
  if (queryExamId) {
    return { mode: 'student-form', examId: decodeURIComponent(queryExamId) };
  }

  return null;
}

// Phones show the score entry page in place of the scorecards. "Open the full dashboard" there sets this for the browser tab.
const FULL_SCORECARDS_KEY = 'aims_full';
const isPhone = () => window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 600;

export function checkIsStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true ||
    document.referrer.includes('android-app://') ||
    new URLSearchParams(window.location.search).get('source') === 'pwa' ||
    new URLSearchParams(window.location.search).get('mode') === 'standalone'
  );
}

export function getPathForView(view: ViewState): string {
  switch (view) {
    case 'home':
      return '/omr';
    case 'lab':
      return '/';
    case 'lab-timetable':
      return '/admin/timetable';
    case 'lab-course-progress':
      return '/course-progress';
    case 'lab-atr-list':
      return '/atr-list';
    case 'lab-qp-maker':
      return '/qp-maker';
    case 'lab-fee-logger':
      return '/fee-logger';
    case 'lab-cloud-sessions':
      return '/cloud-sessions';
    case 'lab-score-analysis':
      return '/score-analysis';
    case 'lab-descriptive':
      return '/descriptive';
    case 'lab-crop':
      return '/crop';
    case 'lab-exams':
      return '/exams';
    case 'exam-setup':
      return '/exam-setup';
    case 'admin-online-exams':
      return '/admin/exams';
    case 'lab-aims-present':
      return '/aims-present';
    case 'teacher-log-form':
      return '/form/teacher';
    case 'teacher-log-admin':
      return '/admin/teacher';
    case 'study-progress-form':
      return '/form/studyprogress';
    case 'study-progress-admin':
      return '/admin/studyprogress';
    case 'improvement-form':
      return '/form/improvement';
    case 'lab-improvement-responses-public':
    case 'lab-improvement-responses':
      return '/admin/improvement';
    case 'compensation-form':
      return '/form/compensation';
    case 'lab-compensation-responses-public':
    case 'lab-compensation-responses':
      return '/admin/compensation';
    case 'revaluation-form':
      return '/form/revaluation';
    case 'lab-revaluation-responses-public':
    case 'lab-revaluation-responses':
      return '/admin/revaluation';
    case 'sem5-progress-mathematics':
      return '/form/progress/mathematics/5';
    case 'sem5-progress-physics':
      return '/form/progress/physics/5';
    case 'class10-term1-form':
      return '/form/class-10-term-1';
    case 'class10-term1-admin':
      return '/admin/class-10-term-1';
    case 'plusone-progress-form':
      return '/form/progress/plusone';
    case 'plusone-progress-admin':
      return '/admin/progress/plusone';
    case 'note-checking':
      return '/note-checking';
    case 'scorecards':
      return '/scorecards';
    case 'score-entry':
      return '/score-entry';
    case 'atd':
      return '/atd';
    case 'study-day-poster':
      return '/study-day-poster';
    case 'study-day-poster-biology':
      return '/study-day-poster/biology-2nd';
    case 'study-day-poster-aims':
      return '/study-day-poster/aims';
    case 'study-day-poster-cs':
      return '/study-day-poster/cs2';
    case 'fyug-timetable':
      return '/fyug-timetable';
    case 'inspire-timetable':
      return '/inspire-timetable';
    case 'plus-two-phy-poster':
      return '/study-day-posters/plus-two-phy3';
    case 'improvement-score':
      return '/improvement-score';
    case 'improvement-score-admin':
      return '/improvement-score/admin';
    case 'ranklist':
      return '/ranklist';
    case 'detail':
      return '/detail';
    case 'printableRanklist':
      return '/printable';
    default:
      return '/';
  }
}

function resolveInitialView(): ViewState {
  const path = window.location.pathname;
  const hash = window.location.hash;
  const search = window.location.search;

  // 1. Check Semester 5 Study Progress Routes
  if (
    path === '/form/progress/mathematics/5' || 
    path === '/form/progress/mathematics/sem5' || 
    path === '/form/progress/math/5' || 
    path === '/form/progress/maths/5' || 
    path === '/progress/mathematics/5' || 
    path === '/progress/math/5' ||
    path === '/form/progress/mathematics' ||
    path === '/form/progress/math'
  ) {
    return 'sem5-progress-mathematics';
  }

  if (
    path === '/form/progress/physics/5' || 
    path === '/form/progress/physics/sem5' || 
    path === '/form/progress/phy/5' || 
    path === '/progress/physics/5' || 
    path === '/progress/phy/5' ||
    path === '/form/progress/physics' ||
    path === '/form/progress/phy'
  ) {
    return 'sem5-progress-physics';
  }

  // Check Class 10 Term 1 Routes
  if (
    path === '/form/class-10-term-1' || 
    path === '/form/class10-term-1' || 
    path === '/form/class-10-term1' || 
    path === '/form/class10-term1' ||
    path === '/class-10-term-1' ||
    path === '/class10-term-1' ||
    path === '/form/inspire-cheekkode' ||
    path === '/inspire-cheekkode'
  ) {
    return 'class10-term1-form';
  }

  if (
    path === '/admin/class-10-term-1' || 
    path === '/admin/class10-term-1' || 
    path === '/admin/class-10-term1' || 
    path === '/admin/class10-term1' ||
    path === '/admin/inspire-cheekkode' ||
    hash.includes('class10-term1-admin') ||
    hash.includes('inspire-cheekkode')
  ) {
    return 'class10-term1-admin';
  }

  // 2. Check Online Exam Routes
  const onlineExam = parseOnlineExamRoute(path, hash, search);
  if (onlineExam) {
    if (onlineExam.mode === 'admin-list') return 'admin-online-exams';
    if (onlineExam.mode === 'admin-detail') return 'admin-online-exam-detail';
    if (onlineExam.mode === 'student-form') return 'online-exam-portal';
  }

  // 3. Teacher Log Routes
  if (path === '/form/teacher' || path === '/teacher' || path === '/form/teacherlog' || path === '/form/teacherslog' || path === '/teacherlog') {
    if (hash.includes('admin')) {
      return 'teacher-log-admin';
    }
    return 'teacher-log-form';
  }
  if (path === '/admin/teacher' || path === '/admin/teacherslog' || path === '/admin/teacherlog' || path === '/admin/teacher-log' || hash.includes('teacher-admin')) {
    return 'teacher-log-admin';
  }

  // 4. Student Study Progress Routes
  if (path === '/form/studyprogress' || path === '/studyprogress') {
    if (hash.includes('admin')) {
      return 'study-progress-admin';
    }
    return 'study-progress-form';
  }
  if (path === '/admin/studyprogress' || hash.includes('studyprogress-admin')) {
    return 'study-progress-admin';
  }

  // 5. Improvement Routes
  if (path === '/form/improvement' || path === '/improvement' || path === '/improvement-study-progress' || path === '/improvement-progress' || path === '/form/improvement-progress') {
    return 'improvement-form';
  }
  if (path === '/admin/responses/3f9a7c' || path === '/admin/improvement' || path === '/admin/improvement/3f9a7c' || path === '/admin/improvement-progress') {
    return 'lab-improvement-responses-public';
  }

  if (path === '/note-checking' || path === '/note-checking/') {
    return 'note-checking';
  }

  if (path === '/scorecards' || path === '/scorecards/') {
    return 'scorecards';
  }

  if (path === '/score-entry' || path === '/score-entry/') {
    return 'score-entry';
  }

  if (path === '/atd' || path === '/atd/') {
    return 'atd';
  }

  if (
    path === '/study-day-posters/plus-two-phy3' ||
    path === '/study-day-posters/plus-two-phy3/' ||
    path === '/study-day-poster/plus-two-phy3' ||
    path === '/study-day-poster/plus-two-phy3/' ||
    path === '/study-day-posters/plus2-chem' ||
    path === '/study-day-posters/plus2-chem/' ||
    path === '/study-day-poster/plus2-chem' ||
    path === '/study-day-posters/plus2-bio' ||
    path === '/study-day-posters/plus2-bio/' ||
    path === '/study-day-poster/plus2-bio' ||
    path === '/study-day-poster/plus2-bio/'
  ) {
    return 'plus-two-phy-poster';
  }

  if (path === '/fyug-timetable' || path === '/fyug-timetable/' || path === '/fyug-timetable/topics' || path === '/fyug-timetable/topics/') {
    return 'fyug-timetable';
  }

  if (path === '/inspire-timetable' || path === '/inspire-timetable/') {
    return 'inspire-timetable';
  }

  if (
    path === '/improvement-score/admin' ||
    path === '/improvement-score/admin/' ||
    path === '/admin/improvement-score' ||
    path === '/admin/improvement-score/'
  ) {
    return 'improvement-score-admin';
  }

  if (path === '/improvement-score' || path === '/improvement-score/') {
    return 'improvement-score';
  }

  if (path === '/study-day-poster/cs2' || path === '/study-day-poster/cs2/') {
    return 'study-day-poster-cs';
  }

  if (path === '/study-day-poster/aims' || path === '/study-day-poster/aims/') {
    return 'study-day-poster-aims';
  }

  if (path === '/study-day-poster/biology-2nd' || path === '/study-day-poster/biology-2nd/') {
    return 'study-day-poster-biology';
  }

  if (path === '/study-day-poster' || path === '/study-day-poster/' || path === '/study-poster') {
    return 'study-day-poster';
  }

  // 5b. Plus One Study Progress Routes
  if (path === '/form/progress/plusone' || path === '/progress/plusone' || path === '/form/plusone' || path === '/plusone') {
    return 'plusone-progress-form';
  }
  if (path === '/admin/progress/plusone' || path === '/admin/plusone' || path === '/admin/progress/plus-one') {
    return 'plusone-progress-admin';
  }

  // 6. Compensation Routes
  if (path === '/form/compensation' || path === '/compensation') {
    return 'compensation-form';
  }
  if (path === '/admin/compensation' || path === '/admin/compensation/3f9a7c') {
    return 'lab-compensation-responses-public';
  }

  // 7. Revaluation Routes
  if (path === '/form/revaluation' || path === '/revaluation' || path === '/form/reval' || path === '/reval') {
    return 'revaluation-form';
  }
  if (path === '/admin/revaluation' || path === '/admin/revaluation/3f9a7c' || path === '/admin/reval' || path === '/revaluation-admin') {
    return 'lab-revaluation-responses-public';
  }

  // 7. Aims Present Routes
  const present = parsePresentRoute(path);
  if (present) {
    if (present.mode === 'control') return 'aims-present-control';
    if (present.mode === 'view') return 'aims-present-view';
    return 'lab-aims-present';
  }

  // 8. Timetable Routes (Canonical: /admin/timetable, Quick: /admin/timetable/quick)
  const rawPath = path || '';
  const normalizedPath = rawPath.toLowerCase().replace(/\/+$/, '') || '/';
  if (
    normalizedPath === '/admin/timetable/quick' ||
    normalizedPath === '/timetable/quick' ||
    normalizedPath.startsWith('/admin/timetable/quick') ||
    normalizedPath.startsWith('/timetable/quick')
  ) {
    if (rawPath !== '/admin/timetable/quick') {
      window.history.replaceState(null, '', '/admin/timetable/quick');
    }
    return 'lab-timetable';
  }

  if (
    normalizedPath === '/admin/timetable' || 
    normalizedPath === '/timetable' ||
    normalizedPath.startsWith('/admin/timetable') ||
    normalizedPath.startsWith('/timetable') ||
    normalizedPath === '/admin/time-table' ||
    normalizedPath === '/time-table'
  ) {
    if (rawPath !== '/admin/timetable') {
      window.history.replaceState(null, '', '/admin/timetable');
    }
    return 'lab-timetable';
  }

  // 9. Course Progress Routes
  if (path === '/course-progress' || path === '/courseprogress') {
    return 'lab-course-progress';
  }

  // 10. ATR List Routes
  if (path === '/atr-list' || path === '/atr' || path === '/admin/atr' || path === '/admin/atr-list') {
    return 'lab-atr-list';
  }

  // 11. QP Maker Routes
  if (path === '/qp-maker' || path === '/qp' || path === '/admin/qp' || path === '/question-paper') {
    return 'lab-qp-maker';
  }

  // 12. Fee Logger Routes
  if (path === '/fee-logger' || path === '/fees' || path === '/fee' || path === '/admin/fees') {
    return 'lab-fee-logger';
  }

  // 13. Cloud Data Sessions Routes
  if (path === '/cloud-sessions' || path === '/cloud' || path === '/sessions') {
    return 'lab-cloud-sessions';
  }

  // 14. Score Analysis Routes
  if (path === '/score-analysis' || path === '/scores' || path === '/score') {
    return 'lab-score-analysis';
  }

  // 15. Descriptive Exam Routes
  if (path === '/descriptive' || path === '/descriptive-evaluation' || path === '/descriptive-exam') {
    return 'lab-descriptive';
  }

  // 16. Auto Crop Tool Routes
  if (path === '/crop' || path === '/auto-crop' || path === '/lab-crop') {
    return 'lab-crop';
  }

  // 17. Exams Dashboard & Setup Routes
  if (path === '/exams' || path === '/lab-exams') {
    return 'lab-exams';
  }
  if (path === '/exam-setup') {
    return 'exam-setup';
  }

  // 18. OMR / Home & Ranklist Routes
  if (path === '/omr' || path === '/evaluator' || path === '/evaluation') {
    return 'home';
  }
  if (path === '/ranklist') {
    return 'ranklist';
  }
  if (path === '/detail') {
    return 'detail';
  }
  if (path === '/printable') {
    return 'printableRanklist';
  }

  // Explicit Lab route
  if (path === '/lab') {
    return 'lab';
  }

  // -------------------------------------------------------------
  // ROOT ROUTE ('/') & PWA APP HANDLING
  // Rules:
  // 1. NEVER auto redirect to study progress on regular browsers visiting '/'
  // 2. ONLY consider study progress if:
  //      - It is an installed standalone PWA app, AND
  //      - The root path is '/'
  // 3. BUT in the installed standalone app, ALWAYS redirect to the last opened page FIRST!
  //    Only if there is no last opened page recorded does it fallback to study progress.
  // -------------------------------------------------------------
  const isRootPath = path === '/' || path === '';

  if (isRootPath) {
    const isStandaloneApp = checkIsStandaloneApp();

    if (isStandaloneApp) {
      try {
        const lastActivePortal = localStorage.getItem('aims_last_active_portal');
        if (lastActivePortal && lastActivePortal !== 'lab') {
          const targetPath = getPathForView(lastActivePortal as ViewState);
          if (targetPath && targetPath !== '/') {
            window.history.replaceState(null, '', targetPath);
          }
          return lastActivePortal as ViewState;
        }

        // Only in installed standalone app with NO last active portal recorded:
        const hasStudyProgressProfile = !!localStorage.getItem('study_progress_student_profile');
        const hasImprovementProfile = !!localStorage.getItem('improvement_study_progress_active_profile');

        if (hasStudyProgressProfile) {
          window.history.replaceState(null, '', '/form/studyprogress');
          return 'study-progress-form';
        }
        if (hasImprovementProfile) {
          window.history.replaceState(null, '', '/form/improvement');
          return 'improvement-form';
        }
      } catch (e) {
        console.warn('Failed to parse last active portal in standalone app:', e);
      }
    }

    // Regular browser on root '/' or standalone app with no stored portal/profile:
    // ALWAYS stay on 'lab' - NEVER auto redirect to study progress!
    return 'lab';
  }

  // Unknown path: default to 'lab' (never auto-redirect to study progress)
  return 'lab';
}

function AppPages() {
  const [presentId, setPresentId] = useState<string | null>(() => parsePresentRoute(window.location.pathname)?.id ?? null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => {
    return localStorage.getItem('aims_admin_logged_in') === 'true';
  });
  const [view, setView] = useState<ViewState>(() => resolveInitialView());
  const [fullScorecards, setFullScorecards] = useState(() => !isPhone() || Boolean(sessionStorage.getItem(FULL_SCORECARDS_KEY)));

  const [apiKeys, setApiKeys] = useState<string[]>(() => {
    const saved = localStorage.getItem('omr_apiKeysList');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    const oldSaved = localStorage.getItem('omr_apiKeys');
    if (oldSaved) return oldSaved.split(',').map(k => k.trim()).filter(Boolean);
    return [''];
  });
  const [liteModel, setLiteModel] = useState<string>(() => localStorage.getItem('omr_liteModel') || 'gemini-3.1-flash-lite-preview');
  const [proModel, setProModel] = useState<string>(() => localStorage.getItem('omr_proModel') || 'gemini-3.1-pro-preview');
  const [availableModels, setAvailableModels] = useState<string[]>(['gemini-3.1-flash-lite-preview', 'gemini-3.1-flash-preview', 'gemini-3.1-pro-preview', 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemma-2-2b-it', 'gemma-2-9b-it', 'gemma-2-27b-it']);
  const [imageResolution, setImageResolution] = useState<number>(() => parseInt(localStorage.getItem('omr_imageResolution') || '1024', 10));
  const [sampling, setSampling] = useState<number>(() => {
    const saved = localStorage.getItem('omr_sampling');
    return saved ? parseInt(saved, 10) : 2;
  });
  const [concurrency, setConcurrency] = useState<number>(() => {
    const saved = localStorage.getItem('omr_concurrency');
    return saved ? parseInt(saved, 10) : 1;
  });
  const [requestsPerKey, setRequestsPerKey] = useState<number>(() => {
    const saved = localStorage.getItem('omr_requestsPerKey');
    return saved ? parseInt(saved, 10) : 1;
  });
  const [numQuestionsByDay, setNumQuestionsByDay] = useState<Record<number, number>>(() => {
    const saved = localStorage.getItem('omr_numQuestionsByDay');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    const oldSaved = localStorage.getItem('omr_numQuestions');
    return { 1: oldSaved ? parseInt(oldSaved, 10) : 25 };
  });
  const [numOptionsByDay, setNumOptionsByDay] = useState<Record<number, number>>(() => {
    const saved = localStorage.getItem('omr_numOptionsByDay');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    const oldSaved = localStorage.getItem('omr_numOptions');
    return { 1: oldSaved ? parseInt(oldSaved, 10) : 4 };
  });
  const [autoCropEnabled, setAutoCropEnabled] = useState<boolean>(() => {
    return localStorage.getItem('omr_autoCrop') === 'true';
  });
  const [experimentalSplit, setExperimentalSplit] = useState<boolean>(() => {
    return localStorage.getItem('omr_experimentalSplit') === 'true';
  });
  const [experimentalSplitPrompt, setExperimentalSplitPrompt] = useState<string>(() => {
    return localStorage.getItem('omr_experimentalSplitPrompt') || '';
  });

  const [attendanceSheet, setAttendanceSheet] = useState<string>(() => localStorage.getItem('omr_attendance') || DEFAULT_ATTENDANCE);
  const [answerKeyByDay, setAnswerKeyByDay] = useState<Record<number, string>>(() => {
    const saved = localStorage.getItem('omr_answerKeyByDay');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    const oldSaved = localStorage.getItem('omr_answerKey');
    return { 1: oldSaved || DEFAULT_ANSWER_KEY };
  });
  const [topicMapping, setTopicMapping] = useState<string>(() => localStorage.getItem('omr_topicMapping') || DEFAULT_TOPIC_MAPPING);
  const [parsedTopicMapping, setParsedTopicMapping] = useState<any>(() => {
    const saved = localStorage.getItem('omr_parsedTopicMapping');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return null;
  });
  const [topicMappingByDay, setTopicMappingByDay] = useState<Record<number, string>>(() => {
    const saved = localStorage.getItem('omr_topicMappingByDay');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return { 1: DEFAULT_TOPIC_MAPPING };
  });
  const [parsedTopicMappingByDay, setParsedTopicMappingByDay] = useState<Record<number, any>>(() => {
    const saved = localStorage.getItem('omr_parsedTopicMappingByDay');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) {}
    }
    return { 1: null };
  });

  const [showSettings, setShowSettings] = useState(false);
  const [correctNamesOnExport, setCorrectNamesOnExport] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<OMRResult | null>(null);
  
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);

  useEffect(() => {
    const handleHashAndPathChange = () => {
      const nextView = resolveInitialView();
      const present = parsePresentRoute(window.location.pathname);
      if (present?.id) {
        setPresentId(present.id);
      }
      const examRoute = parseOnlineExamRoute(window.location.pathname, window.location.hash, window.location.search);
      if (examRoute?.examId) {
        setOnlineExamId(examRoute.examId);
      }
      setView(nextView);
    };
    window.addEventListener('hashchange', handleHashAndPathChange);
    window.addEventListener('popstate', handleHashAndPathChange);
    return () => {
      window.removeEventListener('hashchange', handleHashAndPathChange);
      window.removeEventListener('popstate', handleHashAndPathChange);
    };
  }, []);

  const [days, setDays] = useState<number[]>(() => {
    const saved = localStorage.getItem('omr_days');
    return saved ? JSON.parse(saved) : [1];
  });
  const [currentDay, setCurrentDay] = useState<number>(() => {
    const saved = localStorage.getItem('omr_currentDay');
    return saved ? parseInt(saved, 10) : 1;
  });

  const numQuestions = numQuestionsByDay[currentDay] || 25;
  const numOptions = numOptionsByDay[currentDay] || 4;
  const answerKey = answerKeyByDay[currentDay] || DEFAULT_ANSWER_KEY;

  const setNumQuestions = (val: number) => {
    setNumQuestionsByDay(prev => ({ ...prev, [currentDay]: val }));
  };
  const setNumOptions = (val: number) => {
    setNumOptionsByDay(prev => ({ ...prev, [currentDay]: val }));
  };
  const setAnswerKey = (val: string) => {
    setAnswerKeyByDay(prev => ({ ...prev, [currentDay]: val }));
  };
  const [filesByDay, setFilesByDay] = useState<Record<number, ProcessedFile[]>>(() => {
    const savedDays = localStorage.getItem('omr_days');
    const daysList = savedDays ? JSON.parse(savedDays) : [1];
    const initial: Record<number, ProcessedFile[]> = {};
    
    daysList.forEach((day: number) => {
      const saved = localStorage.getItem(`omr_files_${day}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as ProcessedFile[];
          initial[day] = parsed.map(f => f.status === 'processing' ? { ...f, status: 'pending', attempt: 0, stageName: undefined } : f);
        } catch (e) {
          initial[day] = [];
        }
      } else if (day === 1) {
        const oldSaved = localStorage.getItem('omr_files');
        if (oldSaved) {
          try {
            const parsed = JSON.parse(oldSaved) as ProcessedFile[];
            initial[day] = parsed.map(f => f.status === 'processing' ? { ...f, status: 'pending', attempt: 0, stageName: undefined } : f);
          } catch (e) {
            initial[day] = [];
          }
        } else {
          initial[day] = [];
        }
      } else {
        initial[day] = [];
      }
    });
    return initial;
  });

  const files = filesByDay[currentDay] || [];
  const setFiles = (updater: React.SetStateAction<ProcessedFile[]>) => {
    setFilesByDay(prev => {
      const currentFiles = prev[currentDay] || [];
      const newFiles = typeof updater === 'function' ? updater(currentFiles) : updater;
      return { ...prev, [currentDay]: newFiles };
    });
  };

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [onlineExamId, setOnlineExamId] = useState<string | null>(() => {
    return parseOnlineExamRoute(window.location.pathname, window.location.hash, window.location.search)?.examId ?? null;
  });

  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(new Set());
  const [reviewFileId, setReviewFileId] = useState<string | null>(null);
  
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'score' | 'verification_confidence' | 'name_confidence'>('default');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(new Set());
  const [isRotating, setIsRotating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const averageTimeRef = useRef<number>(8000);

  // Synchronize latest active portal in local storage
  useEffect(() => {
    if (view) {
      try {
        localStorage.setItem('aims_last_active_portal', view);
      } catch (e) {}
    }
  }, [view]);

  useEffect(() => { localStorage.setItem('omr_apiKeysList', JSON.stringify(apiKeys)); }, [apiKeys]);
  useEffect(() => { localStorage.setItem('omr_liteModel', liteModel); }, [liteModel]);
  useEffect(() => { localStorage.setItem('omr_proModel', proModel); }, [proModel]);
  useEffect(() => { localStorage.setItem('omr_imageResolution', imageResolution.toString()); }, [imageResolution]);
  useEffect(() => { localStorage.setItem('omr_sampling', sampling.toString()); }, [sampling]);
  useEffect(() => { localStorage.setItem('omr_concurrency', concurrency.toString()); }, [concurrency]);
  useEffect(() => { localStorage.setItem('omr_requestsPerKey', requestsPerKey.toString()); }, [requestsPerKey]);
  useEffect(() => { localStorage.setItem('omr_numQuestionsByDay', JSON.stringify(numQuestionsByDay)); }, [numQuestionsByDay]);
  useEffect(() => { localStorage.setItem('omr_numOptionsByDay', JSON.stringify(numOptionsByDay)); }, [numOptionsByDay]);
  useEffect(() => { localStorage.setItem('omr_autoCrop', autoCropEnabled.toString()); }, [autoCropEnabled]);
  useEffect(() => { localStorage.setItem('omr_experimentalSplit', experimentalSplit.toString()); }, [experimentalSplit]);
  useEffect(() => { localStorage.setItem('omr_experimentalSplitPrompt', experimentalSplitPrompt); }, [experimentalSplitPrompt]);
  useEffect(() => { localStorage.setItem('omr_attendance', attendanceSheet); }, [attendanceSheet]);
  useEffect(() => { localStorage.setItem('omr_answerKeyByDay', JSON.stringify(answerKeyByDay)); }, [answerKeyByDay]);
  useEffect(() => { localStorage.setItem('omr_topicMapping', topicMapping); }, [topicMapping]);
  useEffect(() => {
    if (parsedTopicMapping) {
      localStorage.setItem('omr_parsedTopicMapping', JSON.stringify(parsedTopicMapping));
    }
  }, [parsedTopicMapping]);
  useEffect(() => { localStorage.setItem('omr_topicMappingByDay', JSON.stringify(topicMappingByDay)); }, [topicMappingByDay]);
  useEffect(() => { localStorage.setItem('omr_parsedTopicMappingByDay', JSON.stringify(parsedTopicMappingByDay)); }, [parsedTopicMappingByDay]);
  useEffect(() => { localStorage.setItem('omr_days', JSON.stringify(days)); }, [days]);
  useEffect(() => { localStorage.setItem('omr_currentDay', currentDay.toString()); }, [currentDay]);

  useEffect(() => {
    const missingPreviewFiles = files.filter(f => !f.previewUrl && !failedImageIds.has(f.id));
    
    if (missingPreviewFiles.length > 0) {
      const loadMissingImages = async () => {
        const loadedData = await Promise.all(
          missingPreviewFiles.map(async (f) => {
            try {
              const file = await getImage(f.id);
              if (file) {
                return { id: f.id, file, previewUrl: URL.createObjectURL(file) };
              }
            } catch (e) {
              console.error('Failed to load image from DB', e);
            }
            return { id: f.id, failed: true };
          })
        );

        const newFailedIds = loadedData.filter(l => l.failed).map(l => l.id);
        if (newFailedIds.length > 0) {
          setFailedImageIds(prev => new Set([...prev, ...newFailedIds]));
        }

        setFiles(prev => prev.map(f => {
          const loaded = loadedData.find(l => l.id === f.id);
          if (loaded && loaded.previewUrl) {
            return { ...f, file: loaded.file, previewUrl: loaded.previewUrl };
          }
          return f;
        }));
      };
      
      loadMissingImages();
    }
  }, [files, failedImageIds]);

  useEffect(() => {
    Object.entries(filesByDay).forEach(([day, filesList]) => {
      const filesToSave = filesList.map(f => ({
        ...f,
        file: undefined, 
        previewUrl: undefined 
      }));
      localStorage.setItem(`omr_files_${day}`, JSON.stringify(filesToSave));
    });
  }, [filesByDay]);

  const addDay = () => {
    const newDay = Math.max(...days, 0) + 1;
    setDays(prev => [...prev, newDay]);
    setFilesByDay(prev => ({ ...prev, [newDay]: [] }));
    setCurrentDay(newDay);
  };

  const deleteDay = (dayToDelete: number) => {
    if (days.length <= 1) return;
    if (!window.confirm(`Are you sure you want to delete Day ${dayToDelete}? This will remove all files for this day.`)) return;
    
    const filesToDelete = filesByDay[dayToDelete] || [];
    filesToDelete.forEach(f => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      deleteImage(f.id);
    });
    
    setDays(prev => prev.filter(d => d !== dayToDelete));
    setFilesByDay(prev => {
      const next = { ...prev };
      delete next[dayToDelete];
      return next;
    });
    localStorage.removeItem(`omr_files_${dayToDelete}`);
    
    if (currentDay === dayToDelete) {
      setCurrentDay(days.find(d => d !== dayToDelete) || 1);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      const newFiles = Array.from(event.target.files).map(file => ({
        id: Math.random().toString(36).substring(7),
        fileName: file.name,
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'pending' as const,
      }));
      
      for (const f of newFiles) {
        await saveImage(f.id, f.file);
      }
      
      setFiles(prev => [...prev, ...newFiles]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const removeFile = async (id: string) => {
    await deleteImage(id);
    setFiles(prev => prev.filter(f => f.id !== id));
    setSelectedFileIds(prev => {
      const newSet = new Set(prev);
      newSet.delete(id);
      return newSet;
    });
  };

  const clearAllFiles = async () => {
    if (window.confirm(`Are you sure you want to clear all files and results for Day ${currentDay}?`)) {
      const filesToDelete = filesByDay[currentDay] || [];
      for (const f of filesToDelete) {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
        await deleteImage(f.id);
      }
      setFiles([]);
      setSelectedFileIds(new Set());
    }
  };

  const handleUpdateFileImage = async (id: string, newFile: File) => {
    await saveImage(id, newFile);
    const newPreviewUrl = URL.createObjectURL(newFile);
    setFiles(prev => prev.map(f => f.id === id ? { ...f, file: newFile, previewUrl: newPreviewUrl } : f));
  };

  const rotateSelected = async () => {
    if (selectedFileIds.size === 0 || isRotating) return;
    setIsRotating(true);
    
    try {
      for (const id of selectedFileIds) {
        const currentFiles = filesByDay[currentDay] || [];
        const fileIndex = currentFiles.findIndex(f => f.id === id);
        if (fileIndex === -1) continue;
        
        let fileObj = currentFiles[fileIndex].file;
        if (!fileObj) {
          fileObj = await getImage(id);
        }
        
        if (fileObj) {
          const rotatedFile = await rotateImageFile(fileObj, 90);
          await saveImage(id, rotatedFile);
          const newPreviewUrl = URL.createObjectURL(rotatedFile);
          
          setFiles(prev => prev.map(f => {
            if (f.id === id) {
              if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
              return { ...f, file: rotatedFile, previewUrl: newPreviewUrl };
            }
            return f;
          }));
        }
      }
      setSelectedFileIds(new Set());
    } catch (e) {
      console.error("Failed to rotate selected files", e);
      alert("Failed to rotate some images.");
    } finally {
      setIsRotating(false);
    }
  };

  const processFiles = async () => {
    if (isProcessing) return;
    setIsProcessing(true);

    try {
      await processOMRImages({
        files,
        filesByDay,
        currentDay,
        apiKeys,
        liteModel,
        proModel,
        imageResolution,
        sampling,
        concurrency,
        requestsPerKey,
        numQuestions,
        numOptions,
        autoCropEnabled,
        experimentalSplit,
        experimentalSplitPrompt,
        answerKey,
        setFiles,
        setProgress,
        averageTimeRef
      });
    } catch (e: any) {
      console.error("Pipeline failed", e);
      alert(`Processing failed: ${e.message}`);
    }

    setIsProcessing(false);
  };

  const retryAllFailed = () => {
    setFiles(prev => prev.map(f => f.status === 'error' ? { ...f, status: 'pending', error: undefined } : f));
  };

  const retryFile = (id: string) => {
    setFiles(prev => prev.map(f => f.id === id ? { ...f, status: 'pending', error: undefined } : f));
  };

  const recheckAll = () => {
    setFiles(prev => prev.map(f => f.status === 'success' ? { ...f, status: 'pending', error: undefined, result: undefined } : f));
  };

  const recheckFile = (id: string) => {
    setFiles(prev => prev.map(f => f.id === id ? { ...f, status: 'pending', error: undefined, result: undefined } : f));
  };

  const fixNames = async () => {
    const successfulFiles = files.filter(f => f.status === 'success' && f.result);
    if (successfulFiles.length === 0) return;
    if (!attendanceSheet.trim()) {
      alert('Please enter the attendance sheet first.');
      return;
    }

    setIsProcessing(true);
    try {
      const uniqueNames = Array.from(new Set(successfulFiles.map(f => f.result!.name)));
      const keys = apiKeys.filter(k => k.trim());
      const nameMap = await correctNamesBatch(uniqueNames, attendanceSheet, keys, proModel);
      
      setFiles(prev => prev.map(f => {
        if (f.status === 'success' && f.result && nameMap[f.result.name]) {
          return {
            ...f,
            result: {
              ...f.result,
              name: nameMap[f.result.name].correctedName,
              nameConfidence: nameMap[f.result.name].confidence
            }
          };
        }
        return f;
      }));
    } catch (error) {
      console.error("Failed to fix names:", error);
      alert("Failed to fix names. Check console for details.");
    } finally {
      setIsProcessing(false);
    }
  };

  const exportCSV = async () => {
    const successfulFiles = files.filter(f => f.status === 'success' && f.result);
    if (successfulFiles.length === 0) return;

    let finalFiles = [...successfulFiles];

    if (correctNamesOnExport && attendanceSheet.trim()) {
      setIsExporting(true);
      try {
        const uniqueNames = Array.from(new Set(successfulFiles.map(f => f.result!.name)));
        const keys = apiKeys.filter(k => k.trim());
        const nameMap = await correctNamesBatch(uniqueNames, attendanceSheet, keys, proModel);
        
        setFiles(prev => prev.map(f => {
          if (f.status === 'success' && f.result && nameMap[f.result.name]) {
            return {
              ...f,
              result: {
                ...f.result,
                name: nameMap[f.result.name].correctedName,
                nameConfidence: nameMap[f.result.name].confidence
              }
            };
          }
          return f;
        }));

        finalFiles = finalFiles.map(f => {
          if (f.result && nameMap[f.result.name]) {
            return {
              ...f,
              result: {
                ...f.result,
                name: nameMap[f.result.name].correctedName,
                nameConfidence: nameMap[f.result.name].confidence
              }
            };
          }
          return f;
        });
      } catch (error: any) {
        alert('Failed to correct names: ' + error.message);
        setIsExporting(false);
        return; 
      }
      setIsExporting(false);
    }

    let csv = 'NAME,RIGHT,WRONG,';
    for (let i = 1; i <= numQuestions; i++) csv += `Q${i},`;
    csv = csv.slice(0, -1) + '\n';

    finalFiles.forEach(f => {
      const r = f.result!;
      let row = `"${r.name.replace(/"/g, '""')}",${r.right},${r.wrong},`;
      for (let i = 1; i <= numQuestions; i++) {
        row += `${r.scores[`q${i}`] ?? 0},`;
      }
      csv += row.slice(0, -1) + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'omr_results.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportCSV = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isXlsx = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

    if (isXlsx) {
      importFromXlsx(file);
    } else {
      importFromCsv(file);
    }

    if (csvInputRef.current) {
      csvInputRef.current.value = '';
    }
  };

  const importFromXlsx = async (file: File) => {
    try {
      const XLSX = await import('xlsx');
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];

      const importedFiles: ProcessedFile[] = [];

      for (let i = 1; i < jsonData.length; i++) {
        const row = jsonData[i];
        if (!row || row.length < 3) continue;

        const name = String(row[0] || '').trim();
        const right = parseInt(row[1], 10) || 0;
        const wrong = parseInt(row[2], 10) || 0;

        const scores: Record<string, number> = {};
        if (row.length >= 4) {
          for (let q = 1; q <= numQuestions; q++) {
            scores[`q${q}`] = parseInt(row[3 + q - 1], 10) || 0;
          }
        }

        importedFiles.push({
          id: `imported-${Date.now()}-${i}`,
          file: new File([], file.name),
          fileName: `Imported: ${name}`,
          status: 'success',
          result: { name, right, wrong, scores, confidence: 100 }
        });
      }

      setFiles(prev => [...prev, ...importedFiles]);
    } catch (error) {
      console.error('Failed to import xlsx:', error);
      alert('Failed to import xlsx file. Please ensure it is a valid Excel file.');
    }
  };

  const importFromCsv = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n').map(l => l.trim()).filter(l => l);
      if (lines.length < 2) return;

      const importedFiles: ProcessedFile[] = [];

      for (let i = 1; i < lines.length; i++) {
        let cells = [];
        let inQuotes = false;
        let currentCell = '';
        for (let char of lines[i]) {
          if (char === '"') {
            inQuotes = !inQuotes;
          } else if (char === ',' && !inQuotes) {
            cells.push(currentCell.trim());
            currentCell = '';
          } else {
            currentCell += char;
          }
        }
        cells.push(currentCell.trim());

        if (cells.length < 3) continue;

        const name = cells[0].replace(/^"|"$/g, '').replace(/""/g, '"');
        const right = parseInt(cells[1], 10) || 0;
        const wrong = parseInt(cells[2], 10) || 0;

        const scores: Record<string, number> = {};
        if (cells.length >= 4) {
          for (let q = 1; q <= numQuestions; q++) {
            const scoreIdx = 3 + q - 1;
            scores[`q${q}`] = parseInt(cells[scoreIdx] || '0', 10) || 0;
          }
        }

        importedFiles.push({
          id: `imported-${Date.now()}-${i}`,
          file: new File([], 'imported.csv'),
          fileName: `Imported: ${name}`,
          status: 'success',
          result: {
            name,
            right,
            wrong,
            scores,
            confidence: 100
          }
        });
      }

      setFiles(prev => [...prev, ...importedFiles]);
    };
    reader.readAsText(file);
  };

  const reviewableFiles = files.filter(f => f.result);
  const currentReviewIndex = reviewableFiles.findIndex(f => f.id === reviewFileId);
  const hasNextReview = currentReviewIndex >= 0 && currentReviewIndex < reviewableFiles.length - 1;
  const hasPrevReview = currentReviewIndex > 0;

  const handleNextReview = () => {
    if (hasNextReview) setReviewFileId(reviewableFiles[currentReviewIndex + 1].id);
  };

  const handlePrevReview = () => {
    if (hasPrevReview) setReviewFileId(reviewableFiles[currentReviewIndex - 1].id);
  };

  const handleUpdateResultName = (id: string, newName: string) => {
    setFiles(prev => prev.map(f => {
      if (f.id === id && f.result) {
        return { ...f, result: { ...f.result, name: newName } };
      }
      return f;
    }));
  };

  const handleUpdateResultScore = (id: string, qNum: number, newScore: number) => {
    setFiles(prev => prev.map(f => {
      if (f.id === id && f.result) {
        const newScores = { ...f.result.scores, [`q${qNum}`]: newScore };
        
        let right = 0;
        let wrong = 0;
        Object.values(newScores).forEach(score => {
          if (score === 1) right++;
          if (score === -1) wrong++;
        });

        return { 
          ...f, 
          result: { 
            ...f.result, 
            scores: newScores,
            right,
            wrong
          } 
        };
      }
      return f;
    }));
  };

  const filteredFiles = files.filter(f => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return f.fileName.toLowerCase().includes(q) || (f.result?.name.toLowerCase().includes(q) ?? false);
  });

  const isAllSelected = filteredFiles.length > 0 && selectedFileIds.size === filteredFiles.length;

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedFileIds(new Set(filteredFiles.map(f => f.id)));
    } else {
      setSelectedFileIds(new Set());
    }
  };

  const handleToggleSelect = (id: string, checked: boolean) => {
    const newSet = new Set(selectedFileIds);
    if (checked) newSet.add(id);
    else newSet.delete(id);
    setSelectedFileIds(newSet);
  };

  const successfulResults = files.filter(f => f.status === 'success' && f.result).map(f => f.result!);
  const sortedResults = [...successfulResults].sort((a, b) => ((b.right * 4) - b.wrong) - ((a.right * 4) - a.wrong));
  const currentDetailIndex = selectedStudent ? sortedResults.findIndex(r => r.name === selectedStudent.name) : -1;
  const hasNextDetail = currentDetailIndex >= 0 && currentDetailIndex < sortedResults.length - 1;
  const hasPrevDetail = currentDetailIndex > 0;

  const handleDetailNext = () => {
    if (hasNextDetail) setSelectedStudent(sortedResults[currentDetailIndex + 1]);
  };
  const handleDetailPrev = () => {
    if (hasPrevDetail) setSelectedStudent(sortedResults[currentDetailIndex - 1]);
  };

  const navigateToView = (nextView: ViewState, customPath?: string) => {
    const targetPath = customPath || getPathForView(nextView);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setView(nextView);
  };

  const isPublicView = 
    view === 'class10-term1-form' ||
    view === 'class10-term1-admin' ||
    view === 'sem5-progress-mathematics' ||
    view === 'sem5-progress-physics' ||
    view === 'teacher-log-form' || 
    view === 'teacher-log-admin' || 
    view === 'improvement-form' || 
    view === 'compensation-form' ||
    (view as string) === 'lab-compensation-responses' ||
    (view as string) === 'lab-compensation-responses-public' ||
    view === 'revaluation-form' ||
    (view as string) === 'lab-revaluation-responses' ||
    (view as string) === 'lab-revaluation-responses-public' ||
    (view as string) === 'study-progress-form' || 
    (view as string) === 'study-progress-admin' || 
    view === 'online-exam-portal' ||
    view === 'exam-take' ||
    view === 'admin-online-exams' ||
    view === 'admin-online-exam-detail' ||
    view === 'lab-timetable' ||
    view === 'lab-course-progress' ||
    view === 'aims-present-view' || 
    view === 'aims-present-control' ||
    (view as string) === 'lab-improvement-responses' ||
    (view as string) === 'lab-improvement-responses-public' ||
    view === 'plusone-progress-form' ||
    view === 'plusone-progress-admin' ||
    view === 'note-checking' ||
    view === 'scorecards' ||
    view === 'score-entry' ||
    view === 'atd' ||
    view === 'study-day-poster' ||
    view === 'study-day-poster-biology' ||
    view === 'study-day-poster-aims' ||
    view === 'study-day-poster-cs' ||
    view === 'fyug-timetable' ||
    view === 'inspire-timetable' ||
    view === 'plus-two-phy-poster' ||
    view === 'improvement-score' ||
    view === 'improvement-score-admin';

  if (view === 'note-checking') {
    return <NoteCheckingGate onBack={() => navigateToView('lab')} />;
  }

  if (view === 'scorecards' && fullScorecards) {
    return <ScorecardsPage />;
  }

  if (view === 'score-entry' || view === 'scorecards') {
    const phone = isPhone();
    const openScorecards = () => {
      sessionStorage.setItem(FULL_SCORECARDS_KEY, '1');
      setFullScorecards(true);
      navigateToView('scorecards');
    };
    return (
      <NoteCheckingGate title="Score Entry" onBack={() => navigateToView(phone ? 'lab' : 'scorecards')}>
        <ScoreEntryPage {...(phone ? { onFull: openScorecards } : { onExit: openScorecards })} />
      </NoteCheckingGate>
    );
  }

  if (view === 'atd') {
    return <AttendancePage />;
  }

  if (view === 'improvement-score-admin') {
    return <AimsPlusImprovementScoreAdmin onBack={() => navigateToView('lab')} />;
  }

  if (view === 'improvement-score') {
    return <AimsPlusImprovementScore />;
  }

  if (view === 'plus-two-phy-poster') {
    return <PlusTwoPhyPoster onBack={() => navigateToView('lab')} />;
  }

  if (view === 'inspire-timetable') {
    return <InspireTimetable onBack={() => navigateToView('lab')} />;
  }

  if (view === 'fyug-timetable') {
    return <FyugTimetable onBack={() => navigateToView('lab')} />;
  }

  if (view === 'study-day-poster-cs') {
    return <CsDayPoster onBack={() => navigateToView('lab')} />;
  }

  if (view === 'study-day-poster-aims') {
    return <AimsRevisionPoster onBack={() => navigateToView('lab')} />;
  }

  if (view === 'study-day-poster-biology') {
    return <BiologyDayPoster onBack={() => navigateToView('lab')} />;
  }

  if (view === 'study-day-poster') {
    return <StudyDayPoster onBack={() => navigateToView('lab')} />;
  }

  if (view === 'plusone-progress-form') {
    return (
      <PlusOneStudyProgressForm 
        onNavigateAdmin={() => {
          window.history.pushState({}, '', '/admin/progress/plusone');
          setView('plusone-progress-admin');
        }}
      />
    );
  }

  if (view === 'plusone-progress-admin') {
    return (
      <PlusOneStudyProgressAdmin 
        onBack={() => {
          window.history.pushState({}, '', '/form/progress/plusone');
          setView('plusone-progress-form');
        }}
      />
    );
  }

  if (view === 'class10-term1-form') {
    return <Class10Term1Form />;
  }

  if (view === 'class10-term1-admin') {
    return (
      <Class10Term1Admin 
        onBack={() => {
          window.history.pushState({}, '', '/form/class-10-term-1');
          setView('class10-term1-form');
        }}
      />
    );
  }

  if (view === 'sem5-progress-mathematics') {
    return <Sem5StudyProgressForm subject="mathematics" />;
  }

  if (view === 'sem5-progress-physics') {
    return <Sem5StudyProgressForm subject="physics" />;
  }

  if (view === 'aims-present-view') {
    const finalPresentId = presentId || parsePresentRoute(window.location.pathname)?.id || '';
    return <PresentView presentationId={finalPresentId} />;
  }

  if (view === 'aims-present-control') {
    const finalPresentId = presentId || parsePresentRoute(window.location.pathname)?.id || '';
    return (
      <PresentControl
        presentationId={finalPresentId}
        onBack={() => {
          navigateToView('lab-aims-present');
        }}
      />
    );
  }

  if (view === 'lab-timetable') {
    return (
      <AdminTimetable 
        onBack={() => {
          navigateToView('lab');
        }} 
      />
    );
  }

  if (view === 'online-exam-portal' || view === 'exam-take') {
    const finalExamId = onlineExamId || new URLSearchParams(window.location.search).get('examId') || new URLSearchParams(window.location.search).get('id') || '';
    return <OnlineExamStudentPortal examId={finalExamId} />;
  }

  if (view === 'admin-online-exam-detail') {
    const finalExamId = onlineExamId || new URLSearchParams(window.location.search).get('examId') || new URLSearchParams(window.location.search).get('id') || '';
    return (
      <OnlineExamEvaluationAdmin 
        examId={finalExamId} 
        onBack={() => {
          window.location.hash = '';
          setOnlineExamId(null);
          navigateToView('admin-online-exams');
        }} 
      />
    );
  }

  if (view === 'admin-online-exams') {
    return (
      <OnlineExamsAdmin 
        onBack={() => {
          navigateToView('lab');
        }}
        onNavigateToEvaluation={(examId) => {
          window.history.pushState({}, '', `/admin/exam/#${examId}`);
          setOnlineExamId(examId);
          setView('admin-online-exam-detail');
        }}
      />
    );
  }

  if (view === 'improvement-form') {
    return <ImprovementForm />;
  }

  if ((view as string) === 'lab-improvement-responses-public') {
    return (
      <div className="min-h-screen bg-slate-50 p-2 sm:p-4">
        <ImprovementAdmin hideBack={true} />
      </div>
    );
  }

  if (view === 'compensation-form') {
    return <CompensationForm />;
  }

  if ((view as string) === 'lab-compensation-responses-public') {
    return (
      <div className="min-h-screen bg-slate-50 p-2 sm:p-4">
        <CompensationAdmin hideBack={true} />
      </div>
    );
  }

  if (view === 'revaluation-form') {
    return <RevaluationForm />;
  }

  if ((view as string) === 'lab-revaluation-responses-public') {
    return (
      <div className="min-h-screen bg-slate-50 p-2 sm:p-4">
        <RevaluationAdmin hideBack={true} />
      </div>
    );
  }

  if ((view as string) === 'study-progress-form') {
    return (
      <StudyProgressForm 
        onNavigateAdmin={() => {
          window.location.hash = 'admin?key=aims2019';
          setView('study-progress-admin');
        }} 
      />
    );
  }

  if ((view as string) === 'study-progress-admin') {
    return (
      <StudyProgressAdmin 
        onBack={() => {
          window.history.pushState({}, '', '/form/studyprogress');
          window.location.hash = '';
          setView('study-progress-form');
        }} 
      />
    );
  }

  if ((view as string) === 'teacher-log-form') {
    return (
      <TeacherLogForm 
        onNavigateAdmin={() => {
          window.history.pushState({}, '', '/admin/teacher');
          setView('teacher-log-admin');
        }}
      />
    );
  }

  if ((view as string) === 'teacher-log-admin') {
    return (
      <TeacherLogAdmin 
        onBack={() => {
          window.history.pushState({}, '', '/form/teacher');
          setView('teacher-log-form');
        }}
      />
    );
  }

  if (!isPublicView && !isAdminLoggedIn) {
    return <Login onLoginSuccess={() => setIsAdminLoggedIn(true)} />;
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans print:bg-white">
      <header className="bg-white shadow-sm border-b border-gray-200 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigateToView('lab')}>
            <Beaker className="w-6 h-6 text-purple-600" />
            <h1 className="text-xl font-semibold tracking-tight">AIMS Lab</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigateToView('lab')}
              className={`flex items-center gap-2 p-2 rounded-md transition-colors ${view === 'lab' || view.startsWith('lab-') || view.startsWith('exam') ? 'text-purple-600 bg-purple-50' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'}`}
            >
              <Beaker className="w-5 h-5" />
              <span className="hidden sm:inline font-medium">Home</span>
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors"
              title="Settings"
            >
              <Settings className="w-5 h-5" />
            </button>
            {isAdminLoggedIn && (
              <button
                onClick={() => {
                  if (window.confirm('Are you sure you want to sign out?')) {
                    localStorage.removeItem('aims_admin_logged_in');
                    setIsAdminLoggedIn(false);
                    navigateToView('lab');
                  }
                }}
                className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-full transition-colors"
                title="Sign Out"
              >
                <LogOut className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 print:p-0 print:m-0 print:max-w-none print:space-y-0">
        
        {view === 'home' && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 print:hidden scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent">
            {days.map(day => (
              <div key={day} className="flex items-center shrink-0">
                <button
                  onClick={() => setCurrentDay(day)}
                  className={`px-4 py-2 rounded-l-md font-medium text-sm transition-colors ${currentDay === day ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'}`}
                >
                  Day {day}
                </button>
                {days.length > 1 && (
                  <button
                    onClick={() => deleteDay(day)}
                    className={`px-2 py-2 rounded-r-md border-y border-r text-sm transition-colors ${currentDay === day ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800' : 'bg-white text-gray-400 border-gray-200 hover:bg-red-50 hover:text-red-500'}`}
                    title="Delete Day"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            <button
              onClick={addDay}
              className="flex items-center gap-1 px-3 py-2 bg-white border border-gray-200 text-gray-600 rounded-md hover:bg-gray-50 transition-colors text-sm font-medium shrink-0"
            >
              <Plus className="w-4 h-4" /> Add Day
            </button>
          </div>
        )}

        {showSettings && (
          <SettingsPanel
            apiKeys={apiKeys}
            setApiKeys={setApiKeys}
            liteModel={liteModel}
            setLiteModel={setLiteModel}
            proModel={proModel}
            setProModel={setProModel}
            availableModels={availableModels}
            setAvailableModels={setAvailableModels}
            imageResolution={imageResolution}
            setImageResolution={setImageResolution}
            sampling={sampling}
            setSampling={setSampling}
            concurrency={concurrency}
            setConcurrency={setConcurrency}
            requestsPerKey={requestsPerKey}
            setRequestsPerKey={setRequestsPerKey}
            numQuestions={numQuestions}
            setNumQuestions={setNumQuestions}
            numOptions={numOptions}
            setNumOptions={setNumOptions}
            autoCropEnabled={autoCropEnabled}
            setAutoCropEnabled={setAutoCropEnabled}
            answerKey={answerKey}
            setAnswerKey={setAnswerKey}
            attendanceSheet={attendanceSheet}
            setAttendanceSheet={setAttendanceSheet}
            experimentalSplit={experimentalSplit}
            setExperimentalSplit={setExperimentalSplit}
            experimentalSplitPrompt={experimentalSplitPrompt}
            setExperimentalSplitPrompt={setExperimentalSplitPrompt}
          />
        )}

        {view === 'lab' && (
          <Lab onNavigate={navigateToView} pathFor={getPathForView} />
        )}

        {view === 'lab-aims-present' && (
          <PresentDashboard
            onBack={() => navigateToView('lab')}
            onOpenControl={(id) => {
              window.history.pushState({}, '', `/aims-present/control/${id}`);
              setPresentId(id);
              setView('aims-present-control');
            }}
          />
        )}

        {view === 'lab-crop' && (
          <AutoCropTool apiKeys={apiKeys} liteModel={liteModel} onBack={() => navigateToView('lab')} />
        )}
        
        {view === 'lab-exams' && (
          <ExamDashboard 
            onNavigate={(v, id) => { 
              if (id) setSelectedExamId(id); 
              navigateToView(v); 
            }} 
            onBack={() => navigateToView('lab')} 
          />
        )}
        
        {view === 'exam-setup' && (
          <ExamSetup onNavigate={(v) => navigateToView(v)} />
        )}

        {view === 'exam-results' && selectedExamId && (
          <ExamResults examId={selectedExamId} onBack={() => navigateToView('lab-exams')} />
        )}

        {view === 'lab-course-progress' && (
          <CourseProgress onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-atr-list' && (
          <ATRList onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-qp-maker' && (
          <QPMaker onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-fee-logger' && (
          <FeeLogger 
            onBack={() => navigateToView('lab')} 
            apiKeys={apiKeys} 
            model={proModel} 
            concurrency={concurrency}
            requestsPerKey={requestsPerKey}
          />
        )}

        {view === 'lab-cloud-sessions' && (
          <CloudSessions onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-score-analysis' && (
          <ScoreAnalysisDashboard onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-descriptive' && (
          <DescriptiveDashboard onBack={() => navigateToView('lab')} />
        )}

        {((view as string) === 'lab-improvement-responses' || (view as string) === 'lab-improvement-responses-public') && (
          <ImprovementAdmin 
            onBack={() => navigateToView('lab')} 
            hideBack={(view as string) === 'lab-improvement-responses-public'}
          />
        )}

        {((view as string) === 'lab-compensation-responses' || (view as string) === 'lab-compensation-responses-public') && (
          <CompensationAdmin 
            onBack={() => navigateToView('lab')} 
            hideBack={(view as string) === 'lab-compensation-responses-public'}
          />
        )}

        {((view as string) === 'lab-revaluation-responses' || (view as string) === 'lab-revaluation-responses-public') && (
          <RevaluationAdmin 
            onBack={() => navigateToView('lab')} 
            hideBack={(view as string) === 'lab-revaluation-responses-public'}
          />
        )}

        {(view as string) === 'revaluation-form' && (
          <RevaluationForm />
        )}

        {(view as string) === 'compensation-form' && (
          <CompensationForm />
        )}

        {(view as string) === 'improvement-form' && (
          <ImprovementForm />
        )}

        {(view as string) === 'plusone-progress-admin' && (
          <PlusOneStudyProgressAdmin 
            onBack={() => navigateToView('lab')} 
          />
        )}

        {(view as string) === 'plusone-progress-form' && (
          <PlusOneStudyProgressForm 
            onNavigateAdmin={() => navigateToView('plusone-progress-admin')}
          />
        )}

        {(view as string) === 'study-progress-form' && (
          <StudyProgressForm 
            onNavigateAdmin={() => {
              window.location.hash = 'admin';
              navigateToView('study-progress-admin');
            }}
          />
        )}

        {(view as string) === 'study-progress-admin' && (
          <StudyProgressAdmin 
            onBack={() => {
              window.location.hash = '';
              navigateToView('study-progress-form');
            }}
          />
        )}

        {view === 'ranklist' && (
          <RankList
            files={files}
            topicMapping={topicMappingByDay[currentDay] || ''}
            parsedTopicMapping={parsedTopicMappingByDay[currentDay]}
            numQuestions={numQuestions}
            onBack={() => navigateToView('home')} 
            onStudentClick={(student) => {
              setSelectedStudent(student);
              navigateToView('detail');
            }}
            onPrintableClick={() => navigateToView('printableRanklist')}
          />
        )}

        {view === 'printableRanklist' && (
          <PrintableRankList
            files={files}
            topicMapping={topicMappingByDay[currentDay] || ''}
            parsedTopicMapping={parsedTopicMappingByDay[currentDay]}
            numQuestions={numQuestions}
            onBack={() => navigateToView('ranklist')}
          />
        )}

        {view === 'detail' && selectedStudent && (
          <StudentDetail
            student={selectedStudent}
            topicMapping={topicMappingByDay[currentDay] || ''}
            parsedTopicMapping={parsedTopicMappingByDay[currentDay]}
            onBack={() => navigateToView('ranklist')} 
            onNext={handleDetailNext}
            onPrev={handleDetailPrev}
            hasNext={hasNextDetail}
            hasPrev={hasPrevDetail}
          />
        )}

        {view === 'home' && (
          <>
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-gray-300 rounded-xl p-8 flex flex-col items-center justify-center text-gray-500 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <Upload className="w-8 h-8 mb-3" />
                <span className="font-medium">Upload OMR Images</span>
                <span className="text-sm mt-1">Supports bulk upload</span>
                <input 
                  type="file" 
                  multiple 
                  accept="image/*" 
                  className="hidden" 
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                />
              </div>
              
              <div 
                onClick={() => cameraInputRef.current?.click()}
                className="border-2 border-dashed border-gray-300 rounded-xl p-8 flex flex-col items-center justify-center text-gray-500 hover:border-blue-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
              >
                <Camera className="w-8 h-8 mb-3" />
                <span className="font-medium">Take Picture</span>
                <span className="text-sm mt-1">Use device camera</span>
                <input 
                  type="file" 
                  accept="image/*" 
                  capture="environment"
                  className="hidden" 
                  ref={cameraInputRef}
                  onChange={handleFileUpload}
                />
              </div>
            </section>

            <section className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <QueueToolbar
                filesLength={files.length}
                hasErrors={files.some(f => f.status === 'error')}
                hasSuccess={files.some(f => f.status === 'success')}
                isProcessing={isProcessing}
                isExporting={isExporting}
                isRotating={isRotating}
                autoCropEnabled={autoCropEnabled}
                setAutoCropEnabled={setAutoCropEnabled}
                correctNamesOnExport={correctNamesOnExport}
                setCorrectNamesOnExport={setCorrectNamesOnExport}
                onClearAll={clearAllFiles}
                onRetryFailed={retryAllFailed}
                onRecheckAll={recheckAll}
                onProcess={processFiles}
                onFixNames={fixNames}
                onExportCSV={exportCSV}
                onImportCSVClick={() => csvInputRef.current?.click()}
                onViewRankList={() => navigateToView('ranklist')}
                allSuccess={files.length > 0 && files.every(f => f.status === 'success')}
                selectedCount={selectedFileIds.size}
                isAllSelected={isAllSelected}
                onSelectAll={handleSelectAll}
                onRotateSelected={rotateSelected}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                ref={csvInputRef}
                onChange={handleImportCSV}
              />

              <TopicMappingPanel
                apiKeys={apiKeys}
                proModel={proModel}
                liteModel={liteModel}
                topicMapping={topicMappingByDay[currentDay] || ''}
                setTopicMapping={(val) => setTopicMappingByDay(prev => ({ ...prev, [currentDay]: val }))}
                parsedTopicMapping={parsedTopicMappingByDay[currentDay]}
                setParsedTopicMapping={(val) => setParsedTopicMappingByDay(prev => ({ ...prev, [currentDay]: val }))}
                dayLabel={days.length > 1 ? String(currentDay) : undefined}
              />

              {files.length > 0 && (
                <div className="bg-gray-50 px-4 py-2 border-b border-gray-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-gray-600 font-medium">Sort by:</span>
                    <select 
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="border-gray-300 rounded-md text-sm focus:ring-blue-500 focus:border-blue-500 py-1"
                    >
                      <option value="default">Default (Upload Order)</option>
                      <option value="name">Name</option>
                      <option value="score">Score</option>
                      <option value="verification_confidence">Verification Confidence</option>
                      <option value="name_confidence">Name Confidence</option>
                    </select>
                    {sortBy !== 'default' && (
                      <button 
                        onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                        className="p-1.5 bg-gray-200 hover:bg-gray-300 rounded text-gray-700 transition-colors"
                        title={sortOrder === 'asc' ? "Ascending" : "Descending"}
                      >
                        {sortOrder === 'asc' ? '↑' : '↓'}
                      </button>
                    )}
                  </div>
                </div>
              )}
              
              {isProcessing && progress.total > 0 && (
                <div className="w-full bg-gray-200 h-1.5 overflow-hidden">
                  <div 
                    className="bg-blue-600 h-1.5 transition-all duration-300 ease-out" 
                    style={{ width: `${(progress.current / progress.total) * 100}%` }}
                  ></div>
                </div>
              )}
              
              <div className="divide-y divide-gray-200 max-h-[600px] overflow-y-auto">
                {filteredFiles.length > 0 ? (
                  [...filteredFiles].sort((a, b) => {
                    if (sortBy === 'default') return 0;
                    
                    if (a.status !== 'success' && b.status === 'success') return 1;
                    if (a.status === 'success' && b.status !== 'success') return -1;
                    if (a.status !== 'success' && b.status !== 'success') return 0;
                    
                    const resA = a.result!;
                    const resB = b.result!;
                    
                    let comparison = 0;
                    switch (sortBy) {
                      case 'name':
                        comparison = resA.name.localeCompare(resB.name);
                        break;
                      case 'score':
                        const scoreA = (resA.right * 4) - resA.wrong;
                        const scoreB = (resB.right * 4) - resB.wrong;
                        comparison = scoreA - scoreB;
                        break;
                      case 'verification_confidence':
                        const confA = resA.confidence ?? 0;
                        const confB = resB.confidence ?? 0;
                        comparison = confA - confB;
                        break;
                      case 'name_confidence':
                        const nameConfA = resA.nameConfidence ?? 0;
                        const nameConfB = resB.nameConfidence ?? 0;
                        comparison = nameConfA - nameConfB;
                        break;
                    }
                    
                    return sortOrder === 'asc' ? comparison : -comparison;
                  }).map((file) => (
                    <QueueItem
                      key={file.id}
                      file={file}
                      numQuestions={numQuestions}
                      isProcessing={isProcessing}
                      averageTime={averageTimeRef.current}
                      isSelected={selectedFileIds.has(file.id)}
                      onToggleSelect={handleToggleSelect}
                      onRemove={removeFile}
                      onRetry={retryFile}
                      onRecheck={recheckFile}
                      onClick={() => {
                        if (file.status === 'success') {
                          setReviewFileId(file.id);
                        }
                      }}
                    />
                  ))
                ) : (
                  <div className="p-12 text-center text-gray-500">
                    {files.length === 0 ? "No images in queue. Upload some to get started." : "No files matched your search."}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {reviewFileId && (
        <ReviewModal
          fileId={reviewFileId}
          fileName={files.find(f => f.id === reviewFileId)?.fileName || ''}
          previewUrl={files.find(f => f.id === reviewFileId)?.previewUrl}
          splitPreviews={files.find(f => f.id === reviewFileId)?.splitPreviews}
          result={files.find(f => f.id === reviewFileId)?.result}
          answerKey={answerKey}
          numQuestions={numQuestions}
          onClose={() => setReviewFileId(null)}
          onRetry={(id) => {
            recheckFile(id);
          }}
          isProcessing={isProcessing}
          onNext={handleNextReview}
          onPrev={handlePrevReview}
          hasNext={hasNextReview}
          hasPrev={hasPrevReview}
          onUpdateName={handleUpdateResultName}
          onUpdateScore={handleUpdateResultScore}
          onUpdateImage={handleUpdateFileImage}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<p role="status" className="p-10 text-center text-gray-600">Loading…</p>}>
      <AppPages />
    </Suspense>
  );
}
