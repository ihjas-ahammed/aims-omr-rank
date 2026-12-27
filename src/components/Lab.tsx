import React, { useMemo, useState } from 'react';
import {
  BarChart2, BookOpen, CalendarDays, Calculator, CheckSquare, ClipboardList, CloudUpload, Crop, FileCheck, FileSignature,
  FileText, Fingerprint, GraduationCap, HandCoins, Image as ImageIcon, IdCard, ListOrdered, MonitorPlay, Moon, Presentation,
  Receipt, RefreshCw, Search, Smartphone, TrendingUp, Zap, type LucideIcon,
} from 'lucide-react';
import type { ViewState } from '../App';

interface Page {
  title: string;
  about: string;
  icon: LucideIcon;
  view: ViewState;
  path?: string;
  admin?: ViewState;
  words?: string;
}

// Every page of the app. Add new pages here so they can be found from the home page.
const GROUPS: { name: string; pages: Page[] }[] = [
  {
    name: 'Marks and attendance',
    pages: [
      { title: 'Phone score entry', about: 'Pick a class and exam, tick marks, save, next', icon: Smartphone, view: 'score-entry', words: 'marks adaptive mobile' },
      { title: 'Scorecards', about: 'Marks, exams, answer keys and reports by class', icon: IdCard, view: 'scorecards', words: 'dashboard students' },
      { title: 'Attendance', about: 'Daily attendance from the biometric devices', icon: Fingerprint, view: 'atd', words: 'atd present absent' },
      { title: 'Score analysis', about: 'Charts and printed records from score sheets', icon: BarChart2, view: 'lab-score-analysis', words: 'csv' },
      { title: 'ATR list', about: 'Rankings and hat-tricks from exam Excel files', icon: ListOrdered, view: 'lab-atr-list', words: 'rank' },
      { title: 'Improvement scores', about: 'Improvement exam scores', icon: TrendingUp, view: 'improvement-score', admin: 'improvement-score-admin' },
    ],
  },
  {
    name: 'Exams',
    pages: [
      { title: 'OMR grading', about: 'Grade OMR sheets and make rank lists', icon: FileCheck, view: 'home', words: 'evaluate sheet rank' },
      { title: 'Descriptive evaluation', about: 'Grade handwritten answer sheets', icon: FileSignature, view: 'lab-descriptive', words: 'answer sheet' },
      { title: 'Online exams', about: 'Run exams and grade uploaded answers', icon: MonitorPlay, view: 'admin-online-exams', words: 'mcq' },
      { title: 'Practice exams', about: 'Set up exams and see their results', icon: ClipboardList, view: 'lab-exams', words: 'test' },
      { title: 'Question paper maker', about: 'Build question papers and export them', icon: FileText, view: 'lab-qp-maker', words: 'qp' },
      { title: 'Auto crop', about: 'Straighten and crop photos of sheets', icon: Crop, view: 'lab-crop', words: 'image scan' },
    ],
  },
  {
    name: 'Study progress',
    pages: [
      { title: 'Note checking', about: 'Tick chapters whose notes are complete', icon: CheckSquare, view: 'note-checking' },
      { title: 'Course progress', about: 'Chapters taught, discussed and revised', icon: BookOpen, view: 'lab-course-progress', words: 'tcr' },
      { title: "Teacher's log", about: 'Chapters taught in each batch', icon: ClipboardList, view: 'teacher-log-form', admin: 'teacher-log-admin' },
      { title: 'Student progress', about: 'Chapter log that students fill in', icon: ClipboardList, view: 'study-progress-form', admin: 'study-progress-admin' },
      { title: 'Plus One progress', about: 'Study planner for A1 and A2', icon: GraduationCap, view: 'plusone-progress-form', admin: 'plusone-progress-admin', words: '+1 class 11' },
      { title: 'Improvement progress', about: 'Improvement students and their subjects', icon: Moon, view: 'improvement-form', admin: 'lab-improvement-responses' },
      { title: 'Class 10 Term 1 marks', about: 'Marks form for INSPIRE Cheekkode', icon: GraduationCap, view: 'class10-term1-form', admin: 'class10-term1-admin', words: 'sslc' },
      { title: 'Semester 5 Maths', about: 'BSc Mathematics tracker', icon: Calculator, view: 'sem5-progress-mathematics', words: 'fyugp university' },
      { title: 'Semester 5 Physics', about: 'BSc Physics tracker', icon: Zap, view: 'sem5-progress-physics', words: 'fyugp university' },
    ],
  },
  {
    name: 'Office',
    pages: [
      { title: 'Timetable', about: 'Daily batch timetable and its poster', icon: CalendarDays, view: 'lab-timetable' },
      { title: 'Fee logger', about: 'Record fees or scan a ledger', icon: Receipt, view: 'lab-fee-logger', words: 'payment' },
      { title: 'Revaluation', about: 'Revaluation requests for B1, B2 and B3', icon: RefreshCw, view: 'revaluation-form', admin: 'lab-revaluation-responses' },
      { title: 'Compensation', about: 'Compensation requests', icon: HandCoins, view: 'compensation-form', admin: 'lab-compensation-responses' },
      { title: 'Presenter', about: 'Control slides on another screen', icon: Presentation, view: 'lab-aims-present', words: 'aims present' },
      { title: 'Cloud backup', about: 'Copy this device’s settings to the cloud', icon: CloudUpload, view: 'lab-cloud-sessions', words: 'sessions restore' },
    ],
  },
  {
    name: 'Posters',
    pages: [
      { title: 'Study day', about: 'Daily chapter poster', icon: ImageIcon, view: 'study-day-poster' },
      { title: 'AIMS revision', about: 'Revision day poster', icon: ImageIcon, view: 'study-day-poster-aims' },
      { title: 'Biology', about: 'Biology study day poster', icon: ImageIcon, view: 'study-day-poster-biology' },
      { title: 'Computer Science', about: 'CS study day poster', icon: ImageIcon, view: 'study-day-poster-cs' },
      { title: 'Plus Two Physics', about: 'Study day poster', icon: ImageIcon, view: 'plus-two-phy-poster', words: '+2' },
      { title: 'Plus Two Chemistry', about: 'Study day poster', icon: ImageIcon, view: 'plus-two-phy-poster', path: '/study-day-posters/plus2-chem', words: '+2' },
      { title: 'Plus Two Biology', about: 'Study day poster', icon: ImageIcon, view: 'plus-two-phy-poster', path: '/study-day-posters/plus2-bio', words: '+2' },
      { title: 'Inspire timetable', about: 'Class and night camp cards for Inspire Academy', icon: CalendarDays, view: 'inspire-timetable', words: 'night camp cheekode cheekkode' },
      { title: 'FYUG timetable', about: 'University exam timetable', icon: CalendarDays, view: 'fyug-timetable' },
    ],
  },
];

interface LabProps {
  onNavigate: (view: ViewState, path?: string) => void;
  pathFor: (view: ViewState) => string;
}

export default function Lab({ onNavigate, pathFor }: LabProps) {
  const [search, setSearch] = useState('');
  const groups = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return GROUPS.map((group) => ({
      ...group,
      pages: group.pages.filter((p) => {
        const text = `${p.title} ${p.about} ${p.words || ''} ${group.name} ${p.admin ? 'responses admin' : ''}`.toLowerCase();
        return words.every((w) => text.includes(w));
      }),
    })).filter((group) => group.pages.length > 0);
  }, [search]);

  // Real links, so a page can also be opened in a new tab or copied.
  const link = (view: ViewState, path = pathFor(view)) => ({
    href: path,
    onClick: (e: React.MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      onNavigate(view, path);
      window.scrollTo(0, 0);
    },
  });

  return (
    <div className="mx-auto max-w-6xl">
      <label className="relative block">
        <span className="sr-only">Find a page</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500" />
        <input
          type="search" value={search} placeholder="Find a page"
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            const first = groups[0]?.pages[0];
            if (e.key === 'Enter' && search.trim() && first) onNavigate(first.view, first.path);
          }}
          className="h-13 w-full rounded-xl border border-gray-300 bg-white pl-12 pr-4 text-base outline-none focus:border-purple-600 focus:ring-2 focus:ring-purple-200"
        />
      </label>

      {groups.length === 0 && <p className="py-12 text-center text-gray-600">No page matches “{search}”.</p>}

      {groups.map((group) => (
        <section key={group.name} className="mt-8" aria-label={group.name}>
          <h2 className="mb-3 text-lg font-bold text-gray-900">{group.name}</h2>
          <ul className="grid gap-px overflow-hidden rounded-xl border border-gray-200 bg-white sm:grid-cols-2 lg:grid-cols-3">
            {group.pages.map((p) => (
              <li key={p.title} className="flex items-stretch bg-white outline outline-1 outline-gray-200">
                <a {...link(p.view, p.path)} className="flex min-h-18 min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-purple-50 focus-visible:bg-purple-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-600">
                  <p.icon className="h-6 w-6 shrink-0 text-purple-700" strokeWidth={1.8} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-gray-900">{p.title}</span>
                    <span className="block text-sm leading-snug text-gray-600">{p.about}</span>
                  </span>
                </a>
                {p.admin && (
                  <a {...link(p.admin)} aria-label={`${p.title} responses`} className="flex shrink-0 items-center border-l border-gray-200 px-3 text-sm font-semibold text-purple-700 hover:bg-purple-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-purple-600">
                    Admin
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
