import React from 'react';
import { AttendanceStudent, LeaveVerifiedEntry, NoteProgressMap, NoteSummary } from '../../../services/noteCheckingService';
import { missingTeachers } from './LeaveTeachers';
import { getSubjectsForBatch, NCERTSubject } from '../../../data/ncertSyllabusData';
import {
  ALL, DoneItem, PartialGroup, PRINT_BAR, STATUS_BAR, STATUS_PRINT, Status, SubjectStat,
  batchesOf, dayLabel, fmtRanges, gradeLabel, shortDate, timeLabel
} from './noteUtils';

// Portrait A4 with a fixed number of students per page, one single-line row each.
const PRINT_ROWS_PER_PAGE = 50;

export type PrintMode = 'student' | 'batch' | 'partial' | 'leave';

interface NotePrintSheetProps {
  printMode: PrintMode;
  pdfBusy: boolean;
  sheetRef: React.RefObject<HTMLDivElement | null>;
  batch: string;
  // the batch list as filtered on the screen
  printList: AttendanceStudent[];
  subjectFilter: string;
  incompleteOnly: boolean;
  statsOf: Record<string, SubjectStat[]>;
  summaries: Record<string, NoteSummary>;
  batchAvg: Record<string, number>;
  overallStatus: (s: AttendanceStudent, count: number) => Status;
  // leave notes
  leaveDay: string;
  leaveDayMap: Record<string, LeaveVerifiedEntry>;
  leaveRows: { ok: AttendanceStudent[]; pending: AttendanceStudent[] };
  teachersOf: (batch: string) => string[];
  // partial checks
  partialGroups: PartialGroup[];
  partialStudentCount: number;
  // one student
  selected: AttendanceStudent | null;
  subjects: NCERTSubject[];
  progress: NoteProgressMap;
  doneByDay: { day: string; items: DoneItem[] }[];
  doneCount: number;
  totalChapters: number;
}

// The sheet for paper and PDF: real A4 pages with normal page breaks.
export default function NotePrintSheet({
  printMode, pdfBusy, sheetRef, batch, printList, subjectFilter, incompleteOnly, statsOf, summaries, batchAvg, overallStatus,
  leaveDay, leaveDayMap, leaveRows, teachersOf, partialGroups, partialStudentCount, selected, subjects, progress, doneByDay, doneCount, totalChapters
}: NotePrintSheetProps) {
  const printedOn = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const batches = batchesOf(batch).filter(b => printList.some(s => s.batch === b));
  return (
    <div
      ref={sheetRef}
      className={`${pdfBusy ? '' : 'hidden print:block'} bg-white text-black box-border`}
      style={
        {
          printColorAdjust: 'exact',
          WebkitPrintColorAdjust: 'exact',
          ...(pdfBusy
            ? { position: 'fixed', top: 0, left: -10000, width: `${210 - 2 * (printMode === 'batch' ? 8 : 10)}mm` }
            : {})
        } as React.CSSProperties
      }
    >
      <style>{`@media print {
        @page { size: A4 portrait; margin: ${printMode === 'batch' ? '8mm' : '10mm'}; }
        html, body { background: #fff !important; }
        .np-avoid { break-inside: avoid; page-break-inside: avoid; }
        thead { display: table-header-group; }
      }`}</style>

      <div className={`flex items-end justify-between border-black ${printMode === 'batch' ? 'border-b-2 pb-1.5 mb-2' : 'border-b-4 pb-3 mb-4'}`}>
        <div>
          <div className={`font-bold tracking-[0.25em] text-gray-600 ${printMode === 'batch' ? 'text-[10px]' : 'text-[13px]'}`}>AIMS PLUS</div>
          <h1 className={`font-extrabold leading-tight ${printMode === 'batch' ? 'text-[20px]' : 'text-[30px]'}`}>
            Note Checking{printMode === 'partial' ? ' — Partial checks' : printMode === 'leave' ? ' — Leave notes verified' : ''}
          </h1>
        </div>
        <div className="text-right text-[13px] text-gray-600">
          {printMode === 'student' && selected
            ? `${selected.batch} • ${gradeLabel(selected.batch)}`
            : batch === ALL ? 'All batches' : `Batch ${batch} • ${gradeLabel(batch)}`}
          <br />
          Printed {printedOn}
        </div>
      </div>

      {printMode === 'leave' && (
        <>
          <p className="text-[12px] text-gray-700 mb-3">
            Leave notes verified on <b>{dayLabel(leaveDay)}</b> • {leaveRows.ok.length} of {leaveRows.ok.length + leaveRows.pending.length} students.
          </p>
          {leaveRows.ok.map((st, i) => {
            const missing = missingTeachers(leaveDayMap[st.enrollNumber], teachersOf(st.batch));
            return (
            <div key={st.enrollNumber} className="np-avoid flex items-baseline gap-3 text-[13px] px-2 py-[3px] border-b border-gray-200">
              <span className="w-6 text-gray-500">{i + 1}</span>
              <b className="flex-1">{st.name}{batch === ALL && <span className="ml-2 font-normal text-gray-600">{st.batch}</span>}</b>
              {missing.length > 0 && <span className="font-bold text-red-700">Missing {missing.join(', ')}</span>}
              <span className="text-gray-600">{timeLabel(leaveDayMap[st.enrollNumber].at)}</span>
            </div>
            );
          })}
        </>
      )}

      {printMode === 'partial' && (
        <>
          <p className="text-[12px] text-gray-700 mb-3">
            {partialStudentCount} student
            {partialStudentCount === 1 ? '' : 's'}.
          </p>
          {partialGroups.map(g => (
            <div key={g.day} className="mb-4">
              <div className="np-avoid text-[13px] font-bold bg-gray-200 px-2 py-[3px]">
                {dayLabel(g.day)} • {g.students.length}
              </div>
              {g.students.map(({ student, parts }, i) => (
                <div key={student.enrollNumber} className="np-avoid flex items-baseline gap-3 text-[13px] px-2 py-[3px] border-b border-gray-200">
                  <span className="w-6 text-gray-500">{i + 1}</span>
                  <b className="flex-1">{student.name}{batch === ALL && <span className="ml-2 font-normal text-gray-600">{student.batch}</span>}</b>
                  <span className="text-right">
                    {parts.map(p => (
                      <span key={p.subject} className="ml-3">
                        {p.subject} <b>{fmtRanges(p.nums)}</b>
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {printMode === 'student' && selected && (
        <>
          <div className={`np-avoid flex items-center justify-between rounded-lg border-2 border-black px-5 py-4 mb-6 ${STATUS_PRINT[overallStatus(selected, doneCount)]}`}>
            <div>
              <div className="text-[26px] font-extrabold">{selected.name}</div>
              <div className="text-[12px]">
                Batch {selected.batch} class average: {(batchAvg[selected.batch] || 0).toFixed(1)} chapters
              </div>
            </div>
            <div className="text-right">
              <div className="text-[34px] font-extrabold leading-none">
                {doneCount}/{totalChapters}
              </div>
              <div className="text-[12px]">chapters completed</div>
            </div>
          </div>

          <h2 className="text-[15px] font-extrabold uppercase tracking-wider mb-3">Chapter-wise</h2>
          <div className="grid grid-cols-2 gap-x-8 gap-y-5 mb-7">
            {subjects.map(s => {
              const d = s.chapters.filter(c => progress[c.id]?.done).length;
              return (
                <div key={s.id} className="np-avoid">
                  <div className="flex justify-between border-b-2 border-black pb-1 mb-1 text-[14px] font-extrabold">
                    <span>{s.name}</span>
                    <span>
                      {d}/{s.chapters.length}
                    </span>
                  </div>
                  {s.chapters.map((c, ci) => {
                    const p = progress[c.id];
                    return (
                      <div
                        key={c.id}
                        className={`flex items-center gap-2 px-1 py-[4px] text-[13px] leading-snug ${ci % 2 ? 'bg-gray-100' : ''}`}
                      >
                        <span
                          className={`inline-flex shrink-0 items-center justify-center w-[18px] h-[18px] border-2 border-black text-[13px] leading-none ${
                            p?.done ? 'bg-black text-white font-bold' : 'bg-white'
                          }`}
                        >
                          {p?.done ? '✓' : ''}
                        </span>
                        <span className="flex-1">
                          <span className="text-gray-500">{c.number}.</span> {c.title}
                        </span>
                        {p?.done && <span className="text-[11px] text-gray-600 whitespace-nowrap">{shortDate(p.at)}</span>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <h2 className="text-[15px] font-extrabold uppercase tracking-wider mb-2">Completed by day (latest first)</h2>
          {doneByDay.length === 0 && <p className="text-[13px] text-gray-600">None yet.</p>}
          {doneByDay.map(g => (
            <div key={g.day} className="mb-3">
              <div className="np-avoid text-[13px] font-bold bg-gray-200 px-2 py-[3px]">
                {dayLabel(g.day)} • {g.items.length}
              </div>
              {g.items.map(it => (
                <div key={it.id} className="np-avoid text-[13px] px-2 py-[3px] border-b border-gray-200">
                  <b>{it.subject}</b> — {it.number}. {it.title}
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {printMode === 'batch' &&
        batches.map((b, bi) => {
          const bSubjects = getSubjectsForBatch(b);
          const sf = subjectFilter;
          const inc = incompleteOnly;
          const bPrintSubjects = sf === 'all' ? bSubjects : bSubjects.filter(x => x.name === sf);
          const list = printList.filter(x => x.batch === b);
          return (
            <React.Fragment key={b}>
        <>
          {batches.length > 1 && (
            <div className={`np-avoid text-[13px] font-extrabold bg-gray-200 px-2 py-[3px] mb-1 ${bi > 0 ? 'np-force-break' : ''}`}>
              Batch {b} • {gradeLabel(b)}
            </div>
          )}
          <p className="text-[10px] leading-tight text-gray-700 mb-2">
            <b>{list.length} students</b>
            {sf !== 'all' || inc
              ? ` (${inc ? 'incomplete only' : 'list'}${
                  sf !== 'all' ? ` • ${sf}` : ''
                })`
              : ''}
            {' • '}class avg <b>{(batchAvg[b] || 0).toFixed(1)}</b>
          </p>
          {Array.from({ length: Math.ceil(list.length / PRINT_ROWS_PER_PAGE) }, (_, page) => {
            const rows = list.slice(page * PRINT_ROWS_PER_PAGE, (page + 1) * PRINT_ROWS_PER_PAGE);
            const totalCh = bSubjects.reduce((n, x) => n + x.chapters.length, 0);
            return (
              <table
                key={page}
                className={`w-full border-collapse text-[10px] ${page > 0 ? 'np-force-break' : ''}`}
                style={{
                  tableLayout: 'fixed',
                  breakAfter: page < Math.ceil(list.length / PRINT_ROWS_PER_PAGE) - 1 || bi < batches.length - 1 ? 'page' : 'auto'
                }}
              >
                <colgroup>
                  <col style={{ width: 24 }} />
                  <col style={{ width: 140 }} />
                  {bPrintSubjects.map(sub => (
                    <col key={sub.id} />
                  ))}
                  <col style={{ width: 40 }} />
                  <col style={{ width: 38 }} />
                </colgroup>
                <thead>
                  <tr className="bg-black text-white text-left" style={{ height: 18 }}>
                    <th className="pl-1.5">#</th>
                    <th>Student</th>
                    {bPrintSubjects.map(sub => (
                      <th key={sub.id} className="px-1.5">
                        {sub.name} <span className="font-normal opacity-70">· missing</span>
                      </th>
                    ))}
                    <th className="text-center">Done</th>
                    <th>Last</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s, i) => {
                    const sum = summaries[s.enrollNumber];
                    const count = sum?.count || 0;
                    const status = overallStatus(s, count);
                    const stats = (statsOf[s.enrollNumber] || []).filter(
                      st => sf === 'all' || st.name === sf
                    );
                    const only = sf !== 'all' ? stats[0] : undefined;
                    return (
                      <tr
                        key={s.enrollNumber}
                        className={`border-b border-gray-300 ${i % 2 ? 'bg-gray-50' : ''}`}
                        style={{ height: 18 }}
                      >
                        <td className={`pl-1 text-gray-600 border-l-[5px] ${STATUS_BAR[status]}`}>
                          {page * PRINT_ROWS_PER_PAGE + i + 1}
                        </td>
                        <td className="pr-1 font-bold overflow-hidden whitespace-nowrap text-ellipsis">{s.name}</td>
                        {stats.map(st => (
                          <td key={st.id} className="px-1.5 overflow-hidden">
                            <div className="flex items-center gap-1 whitespace-nowrap" style={{ height: 16 }}>
                              <span className="inline-block shrink-0 border border-black bg-white" style={{ width: 30, height: 7 }}>
                                <span
                                  className="block h-full"
                                  style={{
                                    width: `${st.total ? (st.done / st.total) * 100 : 0}%`,
                                    background: PRINT_BAR[st.status]
                                  }}
                                />
                              </span>
                              <span className="shrink-0 text-[9px] text-gray-600">
                                {st.done}/{st.total}
                              </span>
                              {st.missing.length > 0 ? (
                                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis font-extrabold text-red-700">
                                  {fmtRanges(st.missing)}
                                </span>
                              ) : (
                                <span className="font-extrabold text-green-700">✓</span>
                              )}
                            </div>
                          </td>
                        ))}
                        <td className={`text-center font-extrabold whitespace-nowrap ${STATUS_PRINT[only ? only.status : status]}`}>
                          {only ? `${only.done}/${only.total}` : `${count}/${totalCh}`}
                        </td>
                        <td className="whitespace-nowrap text-gray-600 text-[9px]">{shortDate(sum?.lastTick || null)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            );
          })}
        </>
            </React.Fragment>
          );
        })}
    </div>
  );
}
