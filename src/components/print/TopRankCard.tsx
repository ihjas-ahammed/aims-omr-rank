import React from 'react';
import { StudentResult } from '../../utils/studentResult';
import { Chapter } from '../../utils/topicParser';
import CosmicDotGrid from '../common/CosmicDotGrid';
import ChapterProgressBars from './ChapterProgressBars';
import CircularProgress from '../common/CircularProgress';

interface TopRankCardProps {
  student: StudentResult;
  rank: number;
  score: number;
  chapters: Chapter[];
  numQuestions: number;
  imageUrl?: string;
  fontSizeScale: number;
  dotCols: number;
  dotSize: number;
  dotGap: number;
}

export default function TopRankCard({ student, rank, score, chapters, numQuestions, imageUrl, fontSizeScale, dotCols, dotSize, dotGap }: TopRankCardProps) {
  let cardClasses = "flex flex-col items-center rounded-xl p-[0.8em] border shadow-md relative overflow-hidden break-inside-avoid ";
  let badgeClasses = "absolute -bottom-[0.5em] -right-[0.5em] w-[2.2em] h-[2.2em] rounded-full text-white flex items-center justify-center font-bold border-[0.15em] border-white z-20 text-[0.8em] shadow-sm ";
  let cardHeight = '18.5em';
  let cardWidth = '14em';

  if (rank === 1) {
    cardClasses += "bg-gradient-to-br from-yellow-100 via-amber-100 to-orange-100 border-yellow-200 text-slate-900 z-10 ";
    badgeClasses += "bg-yellow-600";
    cardHeight = '20em';
    cardWidth = '15em';
  } else if (rank === 2) {
    cardClasses += "bg-gradient-to-br from-slate-100 via-slate-200 to-slate-300 border-slate-300 text-slate-900 ";
    badgeClasses += "bg-slate-600";
    cardHeight = '18.5em';
    cardWidth = '14em';
  } else {
    cardClasses += "bg-gradient-to-br from-orange-100 via-orange-200 to-amber-100 border-orange-300 text-slate-900 ";
    badgeClasses += "bg-orange-600";
    cardHeight = '18.5em';
    cardWidth = '14em';
  }

  const pct = Math.max(0, Math.min(100, (score / (numQuestions * 4)) * 100));

  return (
    <div className={`${cardClasses}`} style={{ fontSize: `${fontSizeScale}px`, width: cardWidth, minHeight: cardHeight, height: cardHeight }}>
      <div className="relative mb-[0.5em] mt-[0.3em] w-[6em] h-[6em]">
        <CircularProgress 
          percentage={pct} 
          strokeWidth={6} 
          colorClass={rank === 1 ? 'text-yellow-600' : rank === 2 ? 'text-slate-500' : 'text-orange-500'}
        >
          <div className="w-full h-full rounded-full bg-white border-[0.15em] border-white shadow-sm flex items-center justify-center overflow-hidden">
            {imageUrl ? (
              <img src={imageUrl} alt={student.name} className="w-full h-full object-cover" />
            ) : (
              <div className="text-gray-500 font-bold text-[2em]">{student.name.charAt(0)}</div>
            )}
          </div>
        </CircularProgress>
        <div className={badgeClasses}>#{rank}</div>
      </div>
      
      <h3 className="text-[1.1em] font-bold text-center break-words leading-tight w-full px-[0.2em] text-gray-900 tracking-tight">{student.name}</h3>
      
      <div className="flex items-center justify-center gap-[0.6em] mt-[0.6em] mb-[0.6em] w-full">
        <span className="text-[0.7em] font-bold text-green-700 bg-green-50 px-[0.5em] py-[0.2em] rounded border border-green-200">C:{student.right}</span>
        <span className="text-[1.8em] font-black text-indigo-600 leading-none drop-shadow-sm">
          {score}<span className="text-[0.35em] ml-[0.1em] text-indigo-400 uppercase align-middle">pts</span>
        </span>
        <span className="text-[0.7em] font-bold text-red-700 bg-red-50 px-[0.5em] py-[0.2em] rounded border border-red-200">W:{student.wrong}</span>
      </div>
      
      <div className="mt-auto flex flex-row items-stretch w-full z-10 pt-[0.2em]">
        <div className={`border-r border-gray-100 pr-[0.3em] shrink-0 flex items-center justify-center ${chapters.some(c => c.questions.length > 0) ? 'w-1/3 max-w-[5.2em]' : 'w-full max-w-none border-r-0'}`}>
          <div className="w-full flex items-center justify-center">
            <CosmicDotGrid scores={student.scores} numQuestions={numQuestions} columns={dotCols} dotSize={`${dotSize}em`} gap={`${dotGap}em`} />
          </div>
        </div>
        {chapters.some(c => c.questions.length > 0) && (
          <div className="flex-1 pl-[0.3em] flex flex-col justify-center">
            <ChapterProgressBars chapters={chapters} student={student} compact={false} showPercent={false} showNames={false} />
          </div>
        )}
      </div>  
    </div>
  );
}