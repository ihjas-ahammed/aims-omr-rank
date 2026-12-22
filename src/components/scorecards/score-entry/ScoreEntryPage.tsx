import React from 'react';
import './reactGlobal';
import './ScoreEntryCore.jsx';
import './score-entry.css';
import { scorecardsApi } from '../../../services/scorecardsFirebaseService';

// Storage adapter: Firebase Realtime Database.
const api = {
  getFiles: async () => (await scorecardsApi.getFiles()).files,
  getClassData: (file: string) => scorecardsApi.getCSVData(file),
  getAnswerKey: async (header: string, baseClass: string) => {
    const res: any = await scorecardsApi.getAnswerKeyJson(header, baseClass);
    return res.success ? res.answer_key : null;
  },
  writeCell: (file: string, row: number, col: number, value: string) =>
    scorecardsApi.updateCSVRow(file, row, col, value),
  subscribe: (changed: () => void) => {
    window.addEventListener('aims:rtdb-updated', changed);
    return () => window.removeEventListener('aims:rtdb-updated', changed);
  },
};

export default function ScoreEntryPage({ onExit }: { onExit: () => void }) {
  const Screen = (window as any).AimsScoreEntry;
  return <Screen api={api} onExit={onExit} />;
}
