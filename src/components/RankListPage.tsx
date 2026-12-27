import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FileSpreadsheet, Plus, Trash2, Trophy, X } from 'lucide-react';
import RankList from './RankList';
import PrintableRankList from './PrintableRankList';
import StudentDetail from './StudentDetail';
import { deleteImage } from '../services/db';
import { StudentResult } from '../utils/studentResult';

interface Row {
  id: string;
  fileName: string;
  status: string;
  result: StudentResult;
}

type Screen = 'students' | 'ranks' | 'print' | 'detail';

// The keys start with omr_ because results saved in browsers before the OMR tool was removed are still used here.
function load<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch (e) {
    return fallback;
  }
}

const loadRows = (day: number) => load<Row[]>(`omr_files_${day}`, []).filter((f) => f.result);
const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
const score = (r: StudentResult) => r.right * 4 - r.wrong;

// First sheet of an Excel or CSV file: name, right, wrong, then one column per question with 1, -1 or 0.
async function readResults(file: File): Promise<{ rows: Row[]; questions: number }> {
  const XLSX = await import('xlsx');
  const book = /\.csv$/i.test(file.name)
    ? XLSX.read(await file.text(), { type: 'string' })
    : XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const table = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1 }) as unknown[][];
  const questions = Math.max(0, (table[0]?.length || 0) - 3);
  const number = (cell: unknown) => parseInt(String(cell ?? ''), 10) || 0;
  const rows = table.slice(1).filter((row) => row.length >= 3 && String(row[0] ?? '').trim()).map((row, i) => {
    const name = String(row[0]).trim();
    const scores: Record<string, number> = {};
    for (let q = 1; q <= questions; q++) scores[`q${q}`] = number(row[2 + q]);
    return {
      id: `imported-${Date.now()}-${i}`,
      fileName: `Imported: ${name}`,
      status: 'success',
      result: { name, right: number(row[1]), wrong: number(row[2]), scores },
    };
  });
  return { rows, questions };
}

export default function RankListPage({ onBack }: { onBack: () => void }) {
  const [screen, setScreen] = useState<Screen>('students');
  const [days, setDays] = useState<number[]>(() => load('omr_days', [1]));
  const [day, setDay] = useState<number>(() => load('omr_currentDay', 1));
  const [rows, setRows] = useState<Row[]>(() => loadRows(load('omr_currentDay', 1)));
  const [questionsByDay, setQuestionsByDay] = useState<Record<number, number>>(() => load('omr_numQuestionsByDay', {}));
  const [topicsByDay, setTopicsByDay] = useState<Record<number, string>>(() => load('omr_topicMappingByDay', {}));
  const [parsedTopicsByDay, setParsedTopicsByDay] = useState<Record<number, any>>(() => load('omr_parsedTopicMappingByDay', {}));
  const [student, setStudent] = useState<StudentResult | null>(null);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => save('omr_days', days), [days]);
  useEffect(() => save('omr_currentDay', day), [day]);
  useEffect(() => save('omr_numQuestionsByDay', questionsByDay), [questionsByDay]);
  useEffect(() => save('omr_topicMappingByDay', topicsByDay), [topicsByDay]);
  useEffect(() => save('omr_parsedTopicMappingByDay', parsedTopicsByDay), [parsedTopicsByDay]);

  const numQuestions = questionsByDay[day] || 25;
  const topicMapping = topicsByDay[day] || '';
  const parsedTopicMapping = parsedTopicsByDay[day] || undefined;
  const ranked = useMemo(() => rows.map((r) => r.result).sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name)), [rows]);

  const change = (next: Row[]) => {
    rows.filter((r) => !next.includes(r)).forEach((r) => deleteImage(r.id).catch(() => {}));
    setRows(next);
    save(`omr_files_${day}`, next);
  };

  const openDay = (next: number) => {
    setDay(next);
    setRows(loadRows(next));
    setError('');
  };

  const addDay = () => {
    const next = Math.max(...days, 0) + 1;
    setDays([...days, next]);
    openDay(next);
  };

  const deleteDay = (gone: number) => {
    if (!window.confirm(`Delete Day ${gone} and its ${loadRows(gone).length} students?`)) return;
    loadRows(gone).forEach((r) => deleteImage(r.id).catch(() => {}));
    localStorage.removeItem(`omr_files_${gone}`);
    const left = days.filter((d) => d !== gone);
    setDays(left);
    if (gone === day) openDay(left[0]);
  };

  const importFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      const { rows: added, questions } = await readResults(file);
      if (added.length === 0) {
        setError(`No students found in ${file.name}. The columns must be: name, right, wrong, then the questions.`);
        return;
      }
      if (questions > 0) setQuestionsByDay((prev) => ({ ...prev, [day]: questions }));
      change([...rows, ...added]);
    } catch (e) {
      console.error('Import failed:', e);
      setError(`${file.name} could not be read. Choose an Excel or CSV file.`);
    }
  };

  const lists = { files: rows, topicMapping, parsedTopicMapping, numQuestions };

  if (screen === 'ranks') {
    return (
      <RankList
        {...lists}
        onBack={() => setScreen('students')}
        onStudentClick={(s) => { setStudent(s); setScreen('detail'); }}
        onPrintableClick={() => setScreen('print')}
      />
    );
  }

  if (screen === 'print') return <PrintableRankList {...lists} onBack={() => setScreen('ranks')} />;

  if (screen === 'detail' && student) {
    const at = ranked.indexOf(student);
    return (
      <StudentDetail
        student={student}
        topicMapping={topicMapping}
        parsedTopicMapping={parsedTopicMapping}
        onBack={() => setScreen('ranks')}
        onNext={() => setStudent(ranked[at + 1])}
        onPrev={() => setStudent(ranked[at - 1])}
        hasNext={at >= 0 && at < ranked.length - 1}
        hasPrev={at > 0}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button onClick={onBack} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-gray-200">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h2 className="text-2xl font-bold">Rank list</h2>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button onClick={() => fileInput.current?.click()} className="flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-300 bg-white px-4 font-medium hover:bg-gray-50 sm:flex-none">
            <FileSpreadsheet className="h-5 w-5 text-green-700" /> Import Excel
          </button>
          <button onClick={() => setScreen('ranks')} disabled={rows.length === 0} className="flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-purple-700 px-4 font-medium text-white hover:bg-purple-800 disabled:opacity-40 sm:flex-none">
            <Trophy className="h-5 w-5" /> View ranks
          </button>
          <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={importFile} />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {days.map((d) => (
          <div key={d} className={`flex h-11 shrink-0 items-center rounded-lg border ${d === day ? 'border-purple-700 bg-purple-700 text-white' : 'border-gray-300 bg-white text-gray-700'}`}>
            <button onClick={() => openDay(d)} aria-pressed={d === day} className="h-full px-4 text-sm font-medium">Day {d}</button>
            {days.length > 1 && (
              <button onClick={() => deleteDay(d)} aria-label={`Delete Day ${d}`} className="flex h-full w-9 items-center justify-center opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
        <button onClick={addDay} className="flex h-11 shrink-0 items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
          <Plus className="h-4 w-4" /> Add day
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex min-h-13 items-center justify-between border-b border-gray-200 px-4">
          <h3 className="font-semibold">{rows.length === 1 ? '1 student' : `${rows.length} students`}</h3>
          {rows.length > 0 && (
            <button onClick={() => window.confirm(`Remove all ${rows.length} students of Day ${day}?`) && change([])} className="h-11 text-sm font-medium text-red-700 hover:underline">
              Remove all
            </button>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-12 text-center text-gray-600">No students yet</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-gray-600">
              <tr className="border-b border-gray-200">
                <th className="py-2 pl-4 font-medium">Name</th>
                <th className="px-2 py-2 text-right font-medium">Right</th>
                <th className="px-2 py-2 text-right font-medium">Wrong</th>
                <th className="px-2 py-2 text-right font-medium">Score</th>
                <th className="w-11"><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 tabular-nums">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1 pl-4 font-medium">{r.result.name}</td>
                  <td className="px-2 text-right">{r.result.right}</td>
                  <td className="px-2 text-right">{r.result.wrong}</td>
                  <td className="px-2 text-right font-semibold">{score(r.result)}</td>
                  <td>
                    <button onClick={() => change(rows.filter((x) => x !== r))} aria-label={`Remove ${r.result.name}`} className="flex h-11 w-11 items-center justify-center text-gray-500 hover:text-red-700">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
        <label className="flex items-center justify-between gap-4">
          <span className="font-semibold">Questions</span>
          <input
            type="number" min={1} max={200} value={numQuestions}
            onChange={(e) => setQuestionsByDay({ ...questionsByDay, [day]: Math.max(1, Number(e.target.value) || 1) })}
            className="h-11 w-24 rounded-lg border border-gray-300 px-3 text-right"
          />
        </label>
        <label className="block">
          <span className="font-semibold">Questions of each topic</span>
          <textarea
            value={topicMapping} rows={6}
            onChange={(e) => {
              setTopicsByDay({ ...topicsByDay, [day]: e.target.value });
              setParsedTopicsByDay({ ...parsedTopicsByDay, [day]: null });
            }}
            placeholder={'### Chapter 1\n* Topic 1: Q1, Q2\n* Topic 2: Q3'}
            className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm"
          />
        </label>
      </section>
    </div>
  );
}
