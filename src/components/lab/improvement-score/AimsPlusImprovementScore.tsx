import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  RefreshCw,
  Send,
  TrendingUp,
  User,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import aimsPlusLogo from '../study-day-poster/biology/aims-plus-logo.png';
import {
  IMPROVEMENT_BATCHES,
  IMPROVEMENT_RESULT_TYPES,
  submitImprovementScore,
  type ImprovementResultType,
  type ImprovementScoreBatch,
} from '../../../services/improvementScoreService';

interface AimsPlusImprovementScoreProps {
  onBack?: () => void;
}

const RESULT_TYPE_BADGE_CLASSES: Record<ImprovementResultType, string> = {
  'Full A+': 'bg-emerald-50 text-emerald-700',
  '5A+': 'bg-amber-50 text-amber-700',
  '4A+': 'bg-sky-50 text-sky-700',
  Other: 'bg-slate-100 text-slate-700',
};

export default function AimsPlusImprovementScore({ onBack }: AimsPlusImprovementScoreProps) {
  const [studentName, setStudentName] = useState('');
  const [batch, setBatch] = useState<ImprovementScoreBatch>('B1');
  const [resultType, setResultType] = useState<ImprovementResultType | ''>('');
  const [oldTotalScore, setOldTotalScore] = useState('');
  const [newTotalScore, setNewTotalScore] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<{
    id: string;
    updated: boolean;
    studentName: string;
    batch: ImprovementScoreBatch;
    resultType: ImprovementResultType;
    oldTotalScore: number;
    newTotalScore: number;
  } | null>(null);

  const parsedOld = oldTotalScore.trim() === '' ? NaN : Number(oldTotalScore);
  const parsedNew = newTotalScore.trim() === '' ? NaN : Number(newTotalScore);
  const hasPreviewDelta = !Number.isNaN(parsedOld) && !Number.isNaN(parsedNew);
  const previewDelta = hasPreviewDelta ? parsedNew - parsedOld : 0;

  const formatScore = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const trimmedName = studentName.trim();
    if (!trimmedName) {
      nextErrors.studentName = 'Please enter your full name.';
    }
    if (!resultType) {
      nextErrors.resultType = 'Please select your overall result (4A+, 5A+, Full A+, or Other).';
    }
    if (oldTotalScore.trim() === '' || Number.isNaN(parsedOld) || parsedOld < 0) {
      nextErrors.oldTotalScore = 'Please enter a valid old total score (0 or above).';
    }
    if (newTotalScore.trim() === '' || Number.isNaN(parsedNew) || parsedNew < 0) {
      nextErrors.newTotalScore = 'Please enter a valid new total score (0 or above).';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setErrors({});

    const selectedResultType = resultType as ImprovementResultType;

    try {
      const { id, updated } = await submitImprovementScore({
        studentName: trimmedName,
        batch,
        resultType: selectedResultType,
        oldTotalScore: parsedOld,
        newTotalScore: parsedNew,
      });

      setSubmittedRecord({
        id,
        updated,
        studentName: trimmedName,
        batch,
        resultType: selectedResultType,
        oldTotalScore: parsedOld,
        newTotalScore: parsedNew,
      });

      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
      });
    } catch (err: any) {
      console.error('Error submitting improvement score:', err);
      setErrors({
        submit: err?.message || 'Failed to submit your improvement score. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setStudentName('');
    setBatch('B1');
    setResultType('');
    setOldTotalScore('');
    setNewTotalScore('');
    setErrors({});
    setSubmittedRecord(null);
  };

  if (submittedRecord) {
    const delta = submittedRecord.newTotalScore - submittedRecord.oldTotalScore;
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50/50 via-slate-50 to-blue-50/40 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-slate-100 overflow-hidden p-6 sm:p-8 text-center space-y-6">
          <div className="flex items-center justify-center">
            <img
              src={aimsPlusLogo}
              alt="AIMS Plus Logo"
              className="h-12 w-auto object-contain"
            />
          </div>

          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div>
            <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-full mb-2">
              {submittedRecord.updated ? 'Existing Record Updated' : 'Score Submitted'}
            </span>
            <h2 className="text-2xl font-black text-slate-900">
              {submittedRecord.updated ? 'Improvement Score Updated!' : 'Improvement Score Saved!'}
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Thank you, <strong className="text-slate-800">{submittedRecord.studentName}</strong>. Your score for{' '}
              <span className="font-bold text-indigo-600">Batch {submittedRecord.batch}</span> has been{' '}
              {submittedRecord.updated ? 'updated' : 'recorded'}.
            </p>
          </div>

          <div className="bg-slate-50 rounded-2xl p-5 border border-slate-200/80 text-left space-y-4">
            <div className="flex justify-between items-center gap-2 text-xs pb-2.5 border-b border-slate-200 text-slate-500 font-medium">
              <span>
                Student: <strong className="text-slate-800">{submittedRecord.studentName}</strong>
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-md font-bold">
                  Batch {submittedRecord.batch}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-md font-bold ${RESULT_TYPE_BADGE_CLASSES[submittedRecord.resultType]}`}
                >
                  {submittedRecord.resultType}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/70 text-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Old Total Score
                </span>
                <span className="text-2xl font-black text-slate-800 mt-1 block">
                  {formatScore(submittedRecord.oldTotalScore)}
                </span>
              </div>
              <div className="bg-white p-3.5 rounded-2xl border border-indigo-200/80 text-center">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-500 block">
                  New Total Score
                </span>
                <span className="text-2xl font-black text-indigo-700 mt-1 block">
                  {formatScore(submittedRecord.newTotalScore)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-slate-200/70 text-sm">
              <span className="font-semibold text-slate-600">Improvement</span>
              <span
                className={`font-black ${
                  delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-rose-600' : 'text-slate-600'
                }`}
              >
                {delta > 0 ? `+${formatScore(delta)}` : formatScore(delta)} marks
              </span>
            </div>

            {submittedRecord.id && (
              <div className="text-[11px] text-slate-400 text-center font-mono">
                Ref ID: {submittedRecord.id}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-sm shadow-md shadow-indigo-100 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Submit Another Score</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50/40 via-slate-50 to-blue-50/40 py-8 px-4 sm:px-6">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Header Branding Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-36 h-36 bg-gradient-to-br from-indigo-500/10 to-purple-500/5 rounded-bl-full pointer-events-none" />

              <img
                src={aimsPlusLogo}
                alt="AIMS Plus Logo"
                className="h-11 sm:h-12 w-auto object-contain mb-4"
              />

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Aims Plus Improvement Score
          </h1>
          <p className="text-slate-600 text-sm mt-2 leading-relaxed">
            Enter your name, choose your batch (<strong className="text-slate-800">B1, B2, or B3</strong>) and overall result (<strong className="text-slate-800">4A+, 5A+, Full A+, or Other</strong>), and enter your old and new total scores.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {errors.submit && (
            <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errors.submit}</span>
            </div>
          )}

          {/* Student Info Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/80 space-y-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <User className="w-4 h-4 text-indigo-600" />
              Student Information
            </h2>

            <div>
              <label
                htmlFor="student-name-input"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Student Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="student-name-input"
                type="text"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  if (errors.studentName) {
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.studentName;
                      return next;
                    });
                  }
                }}
                placeholder="Enter student's full name"
                className={`w-full px-4 py-3 bg-slate-50/70 border rounded-2xl text-slate-900 text-sm font-medium placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all ${
                  errors.studentName ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                }`}
              />
              {errors.studentName && (
                <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {errors.studentName}
                </p>
              )}
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Select Batch <span className="text-rose-500">*</span>
              </span>
              <div className="grid grid-cols-3 gap-3">
                {IMPROVEMENT_BATCHES.map((b) => {
                  const active = batch === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBatch(b)}
                      className={`py-3 px-2 sm:px-4 rounded-2xl font-bold text-xs sm:text-sm whitespace-nowrap border transition-all cursor-pointer ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-100'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Batch {b}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Overall Result <span className="text-rose-500">*</span>
              </span>
              <div
                role="radiogroup"
                aria-label="Overall Result"
                className="grid grid-cols-3 gap-3"
              >
                {IMPROVEMENT_RESULT_TYPES.map((option) => {
                  const active = resultType === option;
                  return (
                    <label
                      key={option}
                      className={`flex items-center justify-center gap-2 py-3 px-2 sm:px-4 rounded-2xl font-bold text-xs sm:text-sm whitespace-nowrap border transition-all cursor-pointer select-none ${
                        option === 'Other' ? 'col-span-3' : ''
                      } ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-100'
                          : errors.resultType
                          ? 'bg-rose-50/30 border-rose-400 text-slate-700 hover:bg-rose-50/60'
                          : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="radio"
                        name="resultType"
                        value={option}
                        checked={active}
                        onChange={() => {
                          setResultType(option);
                          if (errors.resultType) {
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.resultType;
                              return next;
                            });
                          }
                        }}
                        className="sr-only"
                      />
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-white bg-white/20' : 'border-slate-400 bg-white'
                        }`}
                      >
                        {active && <span className="w-2 h-2 rounded-full bg-white" />}
                      </span>
                      <span>{option}</span>
                    </label>
                  );
                })}
              </div>
              {errors.resultType && (
                <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {errors.resultType}
                </p>
              )}
            </div>
          </div>

          {/* Total Scores Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-slate-200/80 space-y-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
              <Award className="w-4 h-4 text-indigo-600" />
              Total Score Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="old-total-score"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  Old Total Score <span className="text-rose-500">*</span>
                </label>
                <input
                  id="old-total-score"
                  type="number"
                  min={0}
                  step="any"
                  value={oldTotalScore}
                  onChange={(e) => {
                    setOldTotalScore(e.target.value);
                    if (errors.oldTotalScore) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.oldTotalScore;
                        return next;
                      });
                    }
                  }}
                  placeholder="e.g. 420"
                  className={`w-full px-4 py-3 bg-slate-50/70 border rounded-2xl text-slate-900 text-base font-bold placeholder:text-slate-400 placeholder:font-normal focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all ${
                    errors.oldTotalScore ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                  }`}
                />
                {errors.oldTotalScore && (
                  <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {errors.oldTotalScore}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="new-total-score"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
                >
                  New Total Score <span className="text-rose-500">*</span>
                </label>
                <input
                  id="new-total-score"
                  type="number"
                  min={0}
                  step="any"
                  value={newTotalScore}
                  onChange={(e) => {
                    setNewTotalScore(e.target.value);
                    if (errors.newTotalScore) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.newTotalScore;
                        return next;
                      });
                    }
                  }}
                  placeholder="e.g. 485"
                  className={`w-full px-4 py-3 bg-slate-50/70 border rounded-2xl text-slate-900 text-base font-bold placeholder:text-slate-400 placeholder:font-normal focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all ${
                    errors.newTotalScore ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
                  }`}
                />
                {errors.newTotalScore && (
                  <p className="text-xs text-rose-500 font-medium mt-1.5 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {errors.newTotalScore}
                  </p>
                )}
              </div>
            </div>

            {hasPreviewDelta && (
              <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-slate-50 border border-slate-200/80 text-sm">
                <span className="text-slate-600 font-medium flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                  Calculated Improvement
                </span>
                <span
                  className={`font-black px-2.5 py-0.5 rounded-lg text-xs ${
                    previewDelta > 0
                      ? 'bg-emerald-100 text-emerald-700'
                      : previewDelta < 0
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {previewDelta > 0 ? `+${formatScore(previewDelta)}` : formatScore(previewDelta)} marks
                </span>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 px-6 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-2xl font-bold text-base shadow-lg shadow-indigo-100 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting Score...' : 'Submit Improvement Score'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
