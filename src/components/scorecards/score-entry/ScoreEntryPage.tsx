import React from 'react';
import './reactGlobal';
import './ScoreEntryCore.jsx';
import './score-entry.css';
import { examReport } from '../examReport';
import { scorecardsApi, watchAutoSend } from '../../../services/scorecardsFirebaseService';

// Storage adapter: Firebase Realtime Database.
const api = {
  getFiles: async () => (await scorecardsApi.getFiles()).files,
  getClassData: (file: string) => scorecardsApi.getCSVData(file),
  getAnswerKey: async (header: string, baseClass: string) => {
    const res: any = await scorecardsApi.getAnswerKeyJson(header, baseClass);
    return res.success ? res.answer_key : null;
  },
  getAbsent: (file: string, header: string) => scorecardsApi.getAbsent(file, header),
  getQuestionMarks: async (file: string, header: string) => (await scorecardsApi.getQuestionMarks(file, header)).students,
  writeCell: scorecardsApi.writeCell,
  watchAutoSend,
  downloadReports: (files: string[], onStep: (step: string) => void) => examReport.downloadLatest(files, scorecardsApi.getCSVData, onStep, scorecardsApi),
  savePhone: (file: string, name: string, phone: string) => scorecardsApi.writeCell(file, -1, 2, phone, { name, header: 'phone' }),
  subscribe: (changed: (what?: string) => void) => {
    const tell = (e: Event) => changed((e as CustomEvent).detail?.scope);
    window.addEventListener('aims:rtdb-updated', tell);
    return () => window.removeEventListener('aims:rtdb-updated', tell);
  },
};

export default function ScoreEntryPage({ onExit, onFull }: { onExit?: () => void; onFull?: () => void }) {
  const Screen = (window as any).AimsScoreEntry;
  return <Screen api={api} onExit={onExit} onFull={onFull} />;
}
