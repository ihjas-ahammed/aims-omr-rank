import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Beaker, LogOut } from 'lucide-react';
import Lab from './components/Lab';
import Login from './components/common/Login';

// Each page is downloaded when it is first opened, so the home page stays small.
const RankListPage = lazy(() => import('./components/RankListPage'));
const CourseProgress = lazy(() => import('./components/lab/course-progress/CourseProgress'));
const AdminTimetable = lazy(() => import('./components/lab/timetable/AdminTimetable'));
const ATRList = lazy(() => import('./components/lab/atr-list/ATRList'));
const FeeLogger = lazy(() => import('./components/lab/fee-logger/FeeLogger'));
const CloudSessions = lazy(() => import('./components/lab/cloud-sessions/CloudSessions'));
const ScoreAnalysisDashboard = lazy(() => import('./components/lab/score-analysis').then((m) => ({ default: m.ScoreAnalysisDashboard })));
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
const RiseUpForm = lazy(() => import('./components/lab/plusone/riseup/RiseUpForm'));
const RiseUpAdmin = lazy(() => import('./components/lab/plusone/riseup/RiseUpAdmin'));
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

export type ViewState = 'ranklist' | 'lab' | 'lab-exams' | 'exam-setup' | 'exam-results' | 'exam-take' | 'admin-online-exams' | 'admin-online-exam-detail' | 'online-exam-portal' | 'lab-course-progress' | 'lab-timetable' | 'lab-atr-list' | 'lab-fee-logger' | 'lab-cloud-sessions' | 'lab-score-analysis' | 'lab-aims-present' | 'aims-present-control' | 'aims-present-view' | 'improvement-form' | 'lab-improvement-responses' | 'lab-improvement-responses-public' | 'study-progress-form' | 'study-progress-admin' | 'compensation-form' | 'lab-compensation-responses' | 'lab-compensation-responses-public' | 'revaluation-form' | 'lab-revaluation-responses' | 'lab-revaluation-responses-public' | 'teacher-log-form' | 'teacher-log-admin' | 'sem5-progress-mathematics' | 'sem5-progress-physics' | 'class10-term1-form' | 'class10-term1-admin' | 'plusone-progress-form' | 'plusone-progress-admin' | 'plusone-october-form' | 'plusone-october-admin' | 'note-checking' | 'scorecards' | 'score-entry' | 'atd' | 'study-day-poster' | 'study-day-poster-biology' | 'study-day-poster-aims' | 'study-day-poster-cs' | 'fyug-timetable' | 'inspire-timetable' | 'plus-two-phy-poster' | 'improvement-score' | 'improvement-score-admin';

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
    case 'lab':
      return '/';
    case 'lab-timetable':
      return '/admin/timetable';
    case 'lab-course-progress':
      return '/course-progress';
    case 'lab-atr-list':
      return '/atr-list';
    case 'lab-fee-logger':
      return '/fee-logger';
    case 'lab-cloud-sessions':
      return '/cloud-sessions';
    case 'lab-score-analysis':
      return '/score-analysis';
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
    case 'plusone-october-form':
      return '/form/progress/plusone/october';
    case 'plusone-october-admin':
      return '/admin/progress/plusone/october';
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
    default:
      return '/';
  }
}

// An installed app can still remember one of these as its last page.
const REMOVED_VIEWS = ['home', 'detail', 'printableRanklist', 'lab-crop', 'lab-qp-maker', 'lab-descriptive'];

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
  if (path === '/form/progress/plusone/october') {
    return 'plusone-october-form';
  }
  if (path === '/admin/progress/plusone/october') {
    return 'plusone-october-admin';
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

  // 17. Exams Dashboard & Setup Routes
  if (path === '/exams' || path === '/lab-exams') {
    return 'lab-exams';
  }
  if (path === '/exam-setup') {
    return 'exam-setup';
  }

  // Rank List Routes
  if (path === '/ranklist' || path === '/printable' || path === '/detail') {
    return 'ranklist';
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
          if (REMOVED_VIEWS.includes(lastActivePortal)) return 'lab';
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

  const [onlineExamId, setOnlineExamId] = useState<string | null>(() => {
    return parseOnlineExamRoute(window.location.pathname, window.location.hash, window.location.search)?.examId ?? null;
  });

  // Synchronize latest active portal in local storage
  useEffect(() => {
    if (view) {
      try {
        localStorage.setItem('aims_last_active_portal', view);
      } catch (e) {}
    }
  }, [view]);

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
    view === 'plusone-october-form' ||
    view === 'plusone-october-admin' ||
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
    return <RiseUpForm />;
  }

  if (view === 'plusone-progress-admin') {
    return (
      <NoteCheckingGate title="Plus One progress" onBack={() => navigateToView('lab')}>
        <RiseUpAdmin onBack={() => navigateToView('lab')} onOctober={() => navigateToView('plusone-october-admin')} />
      </NoteCheckingGate>
    );
  }

  // The plan of October 2026, with its records
  if (view === 'plusone-october-form') {
    return <PlusOneStudyProgressForm onNavigateAdmin={() => navigateToView('plusone-october-admin')} />;
  }

  if (view === 'plusone-october-admin') {
    return <PlusOneStudyProgressAdmin onBack={() => navigateToView('plusone-progress-admin')} />;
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

        {view === 'lab-fee-logger' && (
          <FeeLogger onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-cloud-sessions' && (
          <CloudSessions onBack={() => navigateToView('lab')} />
        )}

        {view === 'lab-score-analysis' && (
          <ScoreAnalysisDashboard onBack={() => navigateToView('lab')} />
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
          <RankListPage onBack={() => navigateToView('lab')} />
        )}
      </main>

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
