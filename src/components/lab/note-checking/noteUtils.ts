import { AttendanceStudent, NOTE_BATCHES } from '../../../services/noteCheckingService';

// All batches together, chosen like a batch.
export const ALL = 'ALL';
export const batchesOf = (batch: string) => (batch === ALL ? NOTE_BATCHES : [batch]);
export const batchName = (batch: string) => (batch === ALL ? 'All' : batch);

export interface PartialGroup {
  day: string;
  students: { student: AttendanceStudent; parts: { subject: string; nums: number[] }[] }[];
}

export const gradeLabel = (batch: string) => (['A1', 'A2', 'A3'].includes(batch) ? 'Plus One' : 'Plus Two');

// Local calendar day (YYYY-MM-DD) of an ISO timestamp.
export const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const dayLabel = (key: string) =>
  new Date(`${key}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—';

export type Status = 'green' | 'yellow' | 'red';

// Print colours per status.
export const STATUS_PRINT: Record<Status, string> = {
  green: 'bg-green-200 text-green-900',
  yellow: 'bg-yellow-200 text-yellow-900',
  red: 'bg-red-200 text-red-900'
};
// Solid bar fills for the printed subject progress bars.
export const PRINT_BAR: Record<Status, string> = { green: '#16a34a', yellow: '#eab308', red: '#dc2626' };
export const STATUS_BAR: Record<Status, string> = {
  green: 'border-green-600',
  yellow: 'border-yellow-500',
  red: 'border-red-600'
};

// Consecutive chapter numbers collapse into ranges: [1,2,3,5] -> "1–3,5".
export const fmtRanges = (nums: number[]) => {
  const n = [...nums].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < n.length; ) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    parts.push(j - i >= 2 ? `${n[i]}–${n[j]}` : n.slice(i, j + 1).join(','));
    i = j + 1;
  }
  return parts.join(',');
};

// One student's standing in one subject. `missing` holds the chapter numbers that most of the batch has
// completed but this student has not; the status follows from how much of that expected set is missing.
export interface SubjectStat {
  id: string;
  name: string;
  done: number;
  total: number;
  expected: number;
  missing: number[];
  status: Status;
}

export const missingStatus = (missing: number, expected: number): Status =>
  missing === 0 ? 'green' : missing * 2 <= expected ? 'yellow' : 'red';

export interface DoneItem {
  id: string;
  partial?: boolean;
  number: number;
  title: string;
  subject: string;
  at: string;
}
