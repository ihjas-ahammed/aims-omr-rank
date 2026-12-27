import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ClipboardPaste, Download, Plus, Share2, Trash2 } from 'lucide-react';
import {
  CARD_H,
  CARD_SCALE,
  CARD_W,
  INSPIRE_BLUE,
  INSPIRE_FONT_REQUESTS,
  INSPIRE_FONT_STYLESHEET,
  renderInspireCard
} from './inspireRenderer';
import { blankSession, fileNameFor, loadSessions, parseSessions, saveSessions, type InspireSession } from './sessions';
import logoUrl from './inspire-logo.png';

const FONT_LINK_ID = 'inspire-timetable-fonts';

const FIELDS: { key: Exclude<keyof InspireSession, 'id'>; label: string; wide?: boolean; type?: string }[] = [
  { key: 'title', label: 'Title', wide: true },
  { key: 'date', label: 'Date', wide: true, type: 'date' },
  { key: 'className', label: 'Class' },
  { key: 'medium', label: 'Medium' },
  { key: 'subject', label: 'Subject' },
  { key: 'code', label: 'Teacher' },
  { key: 'chapter', label: 'Chapter' },
  { key: 'time', label: 'Time' }
];

export default function InspireTimetable({ onBack }: { onBack?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sessions, setSessions] = useState(loadSessions);
  const [activeId, setActiveId] = useState(() => sessions[0].id);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [fontsReady, setFontsReady] = useState(0);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const active = sessions.find((s) => s.id === activeId) ?? sessions[0];
  const pasted = pasteOpen ? parseSessions(pasteText) : [];

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Inspire timetable';
    let cancelled = false;
    const loadFonts = () =>
      Promise.all(INSPIRE_FONT_REQUESTS.map((f) => document.fonts.load(f, 'NIGHT 28'))).then(
        () => !cancelled && setFontsReady((n) => n + 1),
        () => undefined
      );

    let link = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.id = FONT_LINK_ID;
      link.rel = 'stylesheet';
      link.href = INSPIRE_FONT_STYLESHEET;
      document.head.appendChild(link);
    }
    // Canvas text falls back until the font is in, so draw again once the stylesheet has arrived.
    link.addEventListener('load', loadFonts);
    loadFonts();

    const img = new Image();
    img.onload = () => !cancelled && setLogo(img);
    img.src = logoUrl;

    return () => {
      cancelled = true;
      link?.removeEventListener('load', loadFonts);
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (canvasRef.current) renderInspireCard(canvasRef.current, active, logo);
  }, [active, logo, fontsReady]);

  const commit = (next: InspireSession[]) => {
    setSessions(next);
    saveSessions(next);
  };

  const add = (added: InspireSession[]) => {
    commit([...sessions, ...added]);
    setActiveId(added[0].id);
  };

  const edit = (key: keyof InspireSession, value: string) =>
    commit(sessions.map((s) => (s.id === active.id ? { ...s, [key]: value } : s)));

  const remove = () => {
    if (!window.confirm(`Delete ${active.subject || active.title}?`)) return;
    const next = sessions.filter((s) => s.id !== active.id);
    commit(next);
    setActiveId(next[0].id);
  };

  const download = useCallback(() => {
    const link = document.createElement('a');
    link.download = fileNameFor(active);
    link.href = canvasRef.current!.toDataURL('image/png');
    link.click();
  }, [active]);

  const share = () =>
    canvasRef.current?.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], fileNameFor(active), { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => undefined);
      else download();
    }, 'image/png');

  const quiet =
    'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-white border border-[#c9d3ec] text-sm font-semibold text-[#263e7e] hover:bg-[#eef2fb] disabled:opacity-40';
  const field =
    'w-full h-11 px-3 rounded-lg bg-white border border-[#c9d3ec] text-base text-slate-900 focus:outline-none focus:border-[#263e7e] focus:ring-2 focus:ring-[#263e7e]/20';

  return (
    <div className="min-h-screen bg-[#eef2fb] text-slate-900" style={{ fontFamily: "'Lexend', sans-serif" }}>
      <header className="sticky top-0 z-30" style={{ backgroundColor: INSPIRE_BLUE }}>
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-3">
          {onBack && (
            <button onClick={onBack} className="w-11 h-11 -ml-2 grid place-items-center rounded-lg text-white hover:bg-white/10" aria-label="Back">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <img src={logoUrl} alt="Inspire Academy" className="h-10 w-auto" />
          <h1 className="ml-auto text-white font-semibold">Timetable</h1>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] gap-8 items-start">
        <div className="space-y-5 order-2 md:order-1">
          <div className="space-y-2">
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => setActiveId(s.id)}
                aria-pressed={s.id === active.id}
                className={`w-full min-h-14 px-4 py-2 rounded-lg text-left flex items-center justify-between gap-3 border ${
                  s.id === active.id
                    ? 'bg-[#263e7e] border-[#263e7e] text-white'
                    : 'bg-white border-[#c9d3ec] text-[#263e7e] hover:bg-[#f6f8fd]'
                }`}
              >
                <span className="font-semibold truncate">{s.subject || 'New'}</span>
                <span className="text-sm text-right">
                  {[s.medium, s.date.split('-').reverse().slice(0, 2).join('/')].filter(Boolean).join(' · ')}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={() => add([blankSession(active)])} className={quiet}>
              <Plus className="w-4 h-4" /> New
            </button>
            <button onClick={() => setPasteOpen((o) => !o)} aria-expanded={pasteOpen} className={quiet}>
              <ClipboardPaste className="w-4 h-4" /> Paste message
            </button>
            <button onClick={remove} disabled={sessions.length < 2} className={`${quiet} ml-auto`} aria-label="Delete">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {pasteOpen && (
            <div className="space-y-2">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={8}
                aria-label="Message"
                className={`${field} h-auto py-2`}
              />
              <button
                onClick={() => {
                  add(pasted);
                  setPasteText('');
                  setPasteOpen(false);
                }}
                disabled={!pasted.length}
                className={quiet}
              >
                {pasted.length === 1 ? 'Add 1 card' : `Add ${pasted.length} cards`}
              </button>
            </div>
          )}

          <div className="grid grid-cols-[2fr_3fr] sm:grid-cols-2 gap-3">
            {FIELDS.map((f) => (
              <label key={f.key} className={f.wide ? 'col-span-2 sm:col-span-1' : ''}>
                <span className="block text-sm font-medium text-[#263e7e] mb-1">{f.label}</span>
                <input
                  type={f.type ?? 'text'}
                  value={active[f.key]}
                  onChange={(e) => edit(f.key, e.target.value)}
                  className={field}
                />
              </label>
            ))}
          </div>
        </div>

        <div className="order-1 md:order-2 md:sticky md:top-20 space-y-3">
          <canvas
            ref={canvasRef}
            width={CARD_W * CARD_SCALE}
            height={CARD_H * CARD_SCALE}
            role="img"
            aria-label={`${active.title}, ${active.subject}, ${active.medium}, ${active.time}`}
            className="w-full h-auto block rounded-lg"
          />
          <div className="flex gap-2">
            <button
              onClick={download}
              disabled={!logo}
              className="flex-1 inline-flex items-center justify-center gap-2 h-12 rounded-lg bg-[#263e7e] hover:bg-[#1d3166] text-white font-semibold disabled:opacity-40"
            >
              <Download className="w-4 h-4" /> Download PNG
            </button>
            <button onClick={share} disabled={!logo} className={`${quiet} h-12`}>
              <Share2 className="w-4 h-4" /> Share
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
