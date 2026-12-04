import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { saveAs } from 'file-saver';
import aimsPlusLogo from '../study-day-poster/biology/aims-plus-logo.png';
import {
  IMPROVEMENT_BATCHES,
  IMPROVEMENT_RESULT_TYPES,
  deleteImprovementScore,
  fetchImprovementScores,
  subscribeImprovementScores,
  type ImprovementResultType,
  type ImprovementScoreRecord,
} from '../../../services/improvementScoreService';

const RESULT_TYPE_BADGE_CLASSES: Record<ImprovementResultType, string> = {
  'Full A+': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  '5A+': 'bg-amber-50 text-amber-700 border-amber-200',
  '4A+': 'bg-sky-50 text-sky-700 border-sky-200',
  Other: 'bg-slate-100 text-slate-700 border-slate-200',
};

const CACHE_KEY = 'aims_improvement_scores_cache_v2';

function readCachedScores(): ImprovementScoreRecord[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedScores(records: ImprovementScoreRecord[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

interface AimsPlusImprovementScoreAdminProps {
  onBack?: () => void;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Pending / Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default function AimsPlusImprovementScoreAdmin({ onBack }: AimsPlusImprovementScoreAdminProps) {
  const [records, setRecords] = useState<ImprovementScoreRecord[]>(() => readCachedScores());
  const [loading, setLoading] = useState(() => readCachedScores().length === 0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [resultFilter, setResultFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'name' | 'improvement'>('newest');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedFormLink, setCopiedFormLink] = useState(false);

  const formUrl = `${window.location.origin}/improvement-score`;

  useEffect(() => {
    let active = true;

    // Fast one-shot fetch so data appears immediately without waiting for onSnapshot WebChannel handshake.
    fetchImprovementScores()
      .then((data) => {
        if (!active) return;
        setRecords(data);
        writeCachedScores(data);
        setLoading(false);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Error fetching improvementScores:', err);
        setError(err?.message || 'Failed to load improvement score submissions.');
        setLoading(false);
      });

    const unsubscribe = subscribeImprovementScores(
      (data) => {
        if (!active) return;
        setRecords(data);
        writeCachedScores(data);
        setLoading(false);
        setError(null);
      },
      (err) => {
        if (!active) return;
        console.error('Error subscribing to improvementScores:', err);
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const data = await fetchImprovementScores();
      setRecords(data);
      writeCachedScores(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to refresh submissions.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyFormLink = async () => {
    try {
      await navigator.clipboard.writeText(formUrl);
      setCopiedFormLink(true);
      setTimeout(() => setCopiedFormLink(false), 2000);
    } catch {
      window.prompt('Copy form URL:', formUrl);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      await deleteImprovementScore(id);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to delete submission.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((rec) => {
      if (batchFilter !== 'ALL' && rec.batch !== batchFilter) return false;
      if (resultFilter === 'MISSING' && rec.resultType) return false;
      if (resultFilter !== 'ALL' && resultFilter !== 'MISSING' && rec.resultType !== resultFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.studentName.toLowerCase().includes(q) ||
        rec.batch.toLowerCase().includes(q) ||
        (rec.resultType || '').toLowerCase().includes(q) ||
        String(rec.oldTotalScore).includes(q) ||
        String(rec.newTotalScore).includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return b.timestampMs - a.timestampMs;
      if (sortBy === 'oldest') return a.timestampMs - b.timestampMs;
      if (sortBy === 'name') return a.studentName.localeCompare(b.studentName);
      return b.newTotalScore - b.oldTotalScore - (a.newTotalScore - a.oldTotalScore);
    });
  }, [records, searchQuery, batchFilter, resultFilter, sortBy]);

  const stats = useMemo(() => {
    const batchCounts: Record<string, number> = { B1: 0, B2: 0, B3: 0 };
    let sumOld = 0;
    let sumNew = 0;

    for (const rec of records) {
      if (rec.batch in batchCounts) batchCounts[rec.batch] += 1;
      sumOld += rec.oldTotalScore;
      sumNew += rec.newTotalScore;
    }

    const count = records.length;
    const avgOld = count > 0 ? sumOld / count : 0;
    const avgNew = count > 0 ? sumNew / count : 0;
    return {
      totalSubmissions: count,
      batchCounts,
      avgOld,
      avgNew,
      avgImprovement: avgNew - avgOld,
    };
  }, [records]);

  const handleExportCsv = () => {
    if (filteredRecords.length === 0) return;
    const headers = [
      'No.',
      'Student Name',
      'Batch',
      'Result',
      'Old Total Score',
      'New Total Score',
      'Improvement',
      'Submitted At',
      'Submission ID',
    ];
    const rows: string[] = [headers.map(escapeCsvCell).join(',')];

    filteredRecords.forEach((rec, idx) => {
      rows.push(
        [
          idx + 1,
          rec.studentName,
          rec.batch,
          rec.resultType || '—',
          rec.oldTotalScore,
          rec.newTotalScore,
          rec.newTotalScore - rec.oldTotalScore,
          rec.timestampIso || '',
          rec.id,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, `AIMS_Plus_Improvement_Scores_${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const handleExportExcel = async () => {
    if (filteredRecords.length === 0) return;
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Improvement Scores');

    sheet.addRow([
      'No.',
      'Student Name',
      'Batch',
      'Result',
      'Old Total Score',
      'New Total Score',
      'Improvement',
      'Submitted At',
    ]);
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };

    filteredRecords.forEach((rec, idx) => {
      sheet.addRow([
        idx + 1,
        rec.studentName,
        rec.batch,
        rec.resultType || '—',
        rec.oldTotalScore,
        rec.newTotalScore,
        rec.newTotalScore - rec.oldTotalScore,
        formatTimestamp(rec.timestampIso),
      ]);
    });

    sheet.columns = [
      { width: 6 },
      { width: 28 },
      { width: 10 },
      { width: 12 },
      { width: 16 },
      { width: 16 },
      { width: 14 },
      { width: 24 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    saveAs(blob, `AIMS_Plus_Improvement_Scores_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50/40 via-slate-50 to-blue-50/40 py-4 px-3 sm:py-6 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
        {/* Header Card */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer shrink-0"
                  aria-label="Back"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <img
                src={aimsPlusLogo}
                alt="AIMS Plus Logo"
                className="h-10 sm:h-11 w-auto object-contain shrink-0"
              />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] text-indigo-600 font-bold uppercase tracking-wider block">
                Improvement Score Admin
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-snug">
                Aims Plus Improvement Score
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleCopyFormLink}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              {copiedFormLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedFormLink ? 'Copied' : 'Copy Link'}</span>
            </button>

            <a
              href="/improvement-score"
              target="_blank"
              rel="noopener noreferrer"
              className="col-span-2 sm:col-span-1 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Form</span>
            </a>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredRecords.length === 0}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRecords.length === 0}
              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Stats */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
              <span>Total Submissions</span>
              <Users className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black text-slate-900">{stats.totalSubmissions}</div>
          </div>

          <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs">
            <div className="text-xs font-semibold text-slate-500 mb-2">By Batch</div>
            <div className="grid grid-cols-3 gap-1 text-[11px] sm:text-xs font-bold text-center">
              {IMPROVEMENT_BATCHES.map((b) => (
                <span
                  key={b}
                  className="px-1.5 py-1 rounded-lg bg-slate-100 text-slate-700 whitespace-nowrap"
                >
                  {b}: <span className="text-indigo-700">{stats.batchCounts[b] || 0}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
              <span>Avg Old → New</span>
              <Award className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-lg font-black text-slate-900">
              {stats.avgOld.toFixed(1)} → <span className="text-indigo-700">{stats.avgNew.toFixed(1)}</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1">
              <span>Avg Improvement</span>
              <TrendingUp className="w-4 h-4 text-emerald-600" />
            </div>
            <div
              className={`text-2xl font-black ${
                stats.avgImprovement >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {stats.avgImprovement >= 0 ? '+' : ''}
              {stats.avgImprovement.toFixed(1)}
            </div>
          </div>
        </section>

        {/* Filters */}
        <section className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student name, batch, or score..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
            />
          </div>

          <div className="grid grid-cols-3 sm:flex gap-2 sm:gap-3">
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              aria-label="Filter by batch"
              className="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="ALL">All Batches</option>
              {IMPROVEMENT_BATCHES.map((b) => (
                <option key={b} value={b}>
                  Batch {b}
                </option>
              ))}
            </select>

            <select
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              aria-label="Filter by result"
              className="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="ALL">All Results</option>
              {IMPROVEMENT_RESULT_TYPES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="MISSING">No Result (v1)</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort submissions"
              className="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name (A-Z)</option>
              <option value="improvement">Highest Gain</option>
            </select>
          </div>
        </section>

        {/* Records List */}
        {loading ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200/80 text-center text-slate-500 text-sm">
            Loading improvement score submissions...
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200/80 text-center space-y-2">
            <p className="text-slate-700 font-bold">No submissions found</p>
            <p className="text-xs text-slate-400">
              {records.length === 0
                ? 'Submissions from /improvement-score will appear here in real time.'
                : `Showing 0 of ${records.length} total submissions.`}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>
                Showing {filteredRecords.length} of {records.length} submission
                {records.length === 1 ? '' : 's'}
              </span>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
                Firestore: improvementScores
              </span>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredRecords.map((rec, idx) => {
                const delta = rec.newTotalScore - rec.oldTotalScore;
                const deltaBadge =
                  delta > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : delta < 0
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';

                return (
                  <div key={rec.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-400">#{idx + 1}</span>
                          <span className="font-bold text-slate-900 text-sm break-words">
                            {rec.studentName || '(Unnamed)'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-100">
                            {rec.batch || 'N/A'}
                          </span>
                          {rec.resultType ? (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${RESULT_TYPE_BADGE_CLASSES[rec.resultType]}`}
                            >
                              {rec.resultType}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-400 text-[11px] font-bold border border-slate-200">
                              —
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {formatTimestamp(rec.timestampIso)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2 py-0.5 rounded-md border text-xs font-bold ${deltaBadge}`}>
                          {delta > 0 ? `+${formatScore(delta)}` : formatScore(delta)}
                        </span>
                        {confirmDeleteId === rec.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(rec.id)}
                              disabled={deletingId === rec.id}
                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                            >
                              {deletingId === rec.id ? '...' : 'Yes'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                            aria-label={`Delete submission for ${rec.studentName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-500">Old Score</span>
                        <span className="text-sm font-bold text-slate-700">
                          {formatScore(rec.oldTotalScore)}
                        </span>
                      </div>
                      <div className="bg-indigo-50/60 rounded-xl px-3 py-2 border border-indigo-100 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-indigo-600">New Score</span>
                        <span className="text-sm font-black text-indigo-700">
                          {formatScore(rec.newTotalScore)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Batch</th>
                    <th className="py-3 px-4">Result</th>
                    <th className="py-3 px-4 text-right">Old Total</th>
                    <th className="py-3 px-4 text-right">New Total</th>
                    <th className="py-3 px-4 text-right">Change</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRecords.map((rec, idx) => {
                    const delta = rec.newTotalScore - rec.oldTotalScore;
                    const deltaBadge =
                      delta > 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : delta < 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200';

                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4 text-xs text-slate-400 font-semibold">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {rec.studentName || '(Unnamed)'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                            {rec.batch || 'N/A'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {rec.resultType ? (
                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${RESULT_TYPE_BADGE_CLASSES[rec.resultType]}`}
                            >
                              {rec.resultType}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-semibold">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-semibold text-slate-600">
                          {formatScore(rec.oldTotalScore)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-black text-indigo-700">
                          {formatScore(rec.newTotalScore)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-xs font-bold ${deltaBadge}`}
                          >
                            {delta > 0 ? `+${formatScore(delta)}` : formatScore(delta)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          {formatTimestamp(rec.timestampIso)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDelete(rec.id)}
                                disabled={deletingId === rec.id}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {deletingId === rec.id ? '...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              aria-label={`Delete submission for ${rec.studentName}`}
                              title="Delete submission"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
