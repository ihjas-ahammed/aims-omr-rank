import React, { useEffect, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { LeaveVerifiedEntry, TeacherCodes, cleanCode, fetchTeacherCodes } from '../../../services/noteCheckingService';

/** The teachers of a day whose notes a student has not shown. A tick from before the teachers were chosen counts for all of them. */
export const missingTeachers = (entry: LeaveVerifiedEntry | undefined, teachers: string[]) =>
  !entry ? teachers : entry.teachers ? teachers.filter(code => !entry.teachers![code]) : [];

/** The entry with one teacher ticked or unticked. null: nothing is ticked any more. */
export const withTeacher = (entry: LeaveVerifiedEntry | undefined, teachers: string[], code: string): Record<string, string> | null => {
  const missing = missingTeachers(entry, teachers);
  const now = new Date().toISOString();
  const next = Object.fromEntries(
    teachers.filter(c => missing.includes(c) === (c === code)).map(c => [c, entry?.teachers?.[c] || (c === code ? now : entry?.at) || now])
  );
  return Object.keys(next).length ? next : null;
};

/** One button for each teacher of the day: ticked when the notes are there. */
export function TeacherTicks({ entry, teachers, onTap }: { entry?: LeaveVerifiedEntry; teachers: string[]; onTap: (code: string) => void }) {
  const missing = missingTeachers(entry, teachers);
  return (
    <>
      {teachers.map(code => (
        <button key={code} type="button" className="nc-teacher" aria-pressed={!missing.includes(code)} onClick={() => onTap(code)}>
          {!missing.includes(code) && <Check size={13} strokeWidth={3} />}{code}
        </button>
      ))}
    </>
  );
}

/** Which teachers had this class on this day. Those of the timetable and of the class come first. */
export function TeacherPicker({ batch, day, value, onChange }: { batch: string; day: string; value: string[]; onChange: (codes: string[]) => void }) {
  const [known, setKnown] = useState<TeacherCodes>({ byDay: {}, byBatch: {}, all: [] });
  const [more, setMore] = useState(false);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    let open = true;
    fetchTeacherCodes().then(k => open && setKnown(k)).catch(() => {});
    return () => { open = false; };
  }, []);
  const first = [...new Set([...(known.byDay[`${day}|${batch}`] || []), ...(known.byBatch[batch] || []), ...value])];
  const shown = more || !first.length ? [...new Set([...first, ...known.all])] : first;
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const code = cleanCode(typed);
    if (code && !value.includes(code)) onChange([...value, code]);
    setTyped('');
  };
  return (
    <form className="nc-picker" aria-label={`Teachers of ${batch}`} onSubmit={add}>
      <b>{batch}</b>
      <div>
        {shown.map(code => (
          <button key={code} type="button" className="nc-teacher" aria-pressed={value.includes(code)}
            onClick={() => onChange(value.includes(code) ? value.filter(c => c !== code) : [...value, code])}>{code}</button>
        ))}
        {!more && first.length > 0 && <button type="button" className="nc-teacher" aria-label="More teachers" onClick={() => setMore(true)}><ChevronDown size={15} /></button>}
        {(more || !first.length) && <input value={typed} onChange={e => setTyped(e.target.value)} placeholder="Code" aria-label="Another teacher" autoCapitalize="characters" autoComplete="off" maxLength={8} enterKeyHint="done" />}
      </div>
    </form>
  );
}
