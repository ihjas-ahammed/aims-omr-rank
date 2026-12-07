import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { calendarDateKey, EVENT_KIND_LABELS, type CalendarEvent, type SavedEvent } from './calendar';
import { EVENT_ICONS } from './calendarIcons';
import { SUBJECTS, type SubjectKey } from './fyugData';
import { deleteEvent, saveEvent } from './eventSync';

const field = 'w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-base text-white sm:text-sm';
const button = 'rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50';

function EventIcon({ kind }: { kind: CalendarEvent['kind'] }) {
  const icon = EVENT_ICONS[kind];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.viewBox}">${icon.svg}</svg>`;
  return <img alt="" className="h-7 w-7 rounded-md bg-slate-100 p-1" src={`data:image/svg+xml,${encodeURIComponent(svg)}`} />;
}

interface Props {
  events: SavedEvent[];
  ready: boolean;
  connected: boolean;
  failed: boolean;
}

export default function FyugEventEditor({ events, ready, connected, failed }: Props) {
  const [draft, setDraft] = useState<CalendarEvent | SavedEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const list = useRef<HTMLUListElement>(null);
  const firstUpcoming = useRef<HTMLLIElement>(null);
  const today = calendarDateKey(new Date());
  const upcomingIndex = events.findIndex((event) => event.date >= today);
  const nextId = events[upcomingIndex]?.id;
  const canWrite = ready && connected && !failed && !saving;

  const jumpToUpcoming = () => {
    if (list.current) list.current.scrollTop = firstUpcoming.current?.offsetTop ?? list.current.scrollHeight;
  };

  useLayoutEffect(() => {
    jumpToUpcoming();
  }, [nextId, ready]);

  const edit = (event: CalendarEvent | SavedEvent) => {
    setDraft(event);
    setMessage('');
  };

  const persist = async (event: FormEvent<HTMLFormElement> | null) => {
    event?.preventDefault();
    if (!draft || !canWrite) return;
    const id = 'id' in draft ? draft.id : undefined;
    const title = draft.event.trim();
    if (event && !title) {
      setMessage('Enter an event name.');
      return;
    }
    if (!event && (!id || !window.confirm(`Delete “${draft.event}” from all devices?`))) return;

    setSaving(true);
    setMessage('');
    try {
      if (event) {
        const note = draft.note?.trim();
        await saveEvent(id, {
          date: draft.date,
          event: title,
          kind: draft.kind,
          ...(draft.subject ? { subject: draft.subject } : {}),
          ...(note ? { note } : {})
        });
      } else if (id) {
        await deleteEvent(id);
      }
      setDraft(null);
      setMessage(event ? 'Event synced.' : 'Event deleted.');
    } catch {
      setMessage('Could not sync the change. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-lg md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-xs uppercase tracking-wider text-slate-400">Special events</h2>
        <button
          type="button"
          className={`${button} inline-flex items-center gap-1.5 bg-blue-600/20 text-blue-200 hover:bg-blue-600/30`}
          disabled={saving}
          onClick={() => edit({ date: today, event: '', kind: 'classes' })}
        >
          <Plus size={14} /> Add event
        </button>
      </div>

      <p className="my-2 min-h-4 text-xs text-slate-400" role="status">
        {failed ? 'Shared calendar unavailable.' :
          saving ? 'Syncing event…' :
          !ready ? 'Loading shared calendar…' :
          !connected ? 'Offline. Reconnect to save changes.' : message}
      </p>

      {draft && (
        <form key={'id' in draft ? draft.id : 'new'} aria-labelledby="fyug-event-form-heading" onSubmit={(event) => void persist(event)} className="mb-3 space-y-3 rounded-xl border border-blue-500/30 bg-slate-950/40 p-3">
          <h3 id="fyug-event-form-heading" className="text-sm font-semibold">{'id' in draft ? 'Edit event' : 'New event'}</h3>
          <fieldset disabled={saving} className="space-y-3">
            <label className="block space-y-1 text-xs text-slate-300">
              <span>Event name</span>
              <input className={field} autoFocus required maxLength={100} value={draft.event}
                onChange={(event) => setDraft({ ...draft, event: event.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0 space-y-1 text-xs text-slate-300">
                <span>Date</span>
                <input className={`${field} [color-scheme:dark]`} type="date" required min="1900-01-01" max="9999-12-31"
                  value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
              </label>
              <label className="min-w-0 space-y-1 text-xs text-slate-300">
                <span>Subject</span>
                <select className={field} value={draft.subject ?? ''}
                  onChange={(event) => setDraft({ ...draft, subject: (event.target.value || undefined) as SubjectKey | undefined })}>
                  <option value="">All courses</option>
                  {Object.entries(SUBJECTS).map(([key, subject]) => <option key={key} value={key}>{subject.name}</option>)}
                </select>
              </label>
            </div>
            <div className="space-y-1 text-xs text-slate-300">
              <label htmlFor="fyug-event-icon">Icon</label>
              <span className="flex items-center gap-2">
                <EventIcon kind={draft.kind} />
                <select id="fyug-event-icon" className={field} value={draft.kind}
                  onChange={(event) => setDraft({ ...draft, kind: event.target.value as CalendarEvent['kind'] })}>
                  {Object.entries(EVENT_KIND_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </span>
            </div>
            <label className="block space-y-1 text-xs text-slate-300">
              <span>Note (optional)</span>
              <input className={field} maxLength={100} value={draft.note ?? ''}
                onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={!canWrite} className={`${button} bg-blue-600 text-white`}>Save event</button>
              <button type="button" className={`${button} bg-slate-800 text-slate-200`} onClick={() => setDraft(null)}>Cancel</button>
              {'id' in draft && <button type="button" disabled={!canWrite} className={`${button} ml-auto text-red-300`}
                onClick={() => void persist(null)}>Delete</button>}
            </div>
          </fieldset>
        </form>
      )}

      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-400">{nextId ? (upcomingIndex > 0 ? 'Past events above' : '') : 'No upcoming events'}</span>
        {nextId && <button type="button" onClick={jumpToUpcoming} className="py-2 text-blue-300 hover:underline">Jump to upcoming</button>}
      </div>
      <ul ref={list} aria-label="Special events in date order"
        className="relative max-h-64 overflow-y-auto rounded-lg border border-slate-800 [overflow-anchor:none]">
        {events.map((event) => (
          <li key={event.id} ref={event.id === nextId ? firstUpcoming : undefined}
            className="border-b border-slate-800 last:border-b-0">
            {event.id === nextId && <p className="bg-emerald-500/10 px-2 py-1 text-xs font-bold text-emerald-300">Upcoming</p>}
            <button type="button" disabled={saving} onClick={() => edit(event)}
              className="flex w-full items-center gap-2 px-2 py-2 text-left text-xs hover:bg-slate-800"
              aria-label={`Edit ${event.event} on ${event.date}`}>
              <EventIcon kind={event.kind} />
              <span className="min-w-0 grow break-words">
                <span className="block font-semibold text-slate-100">{event.event}</span>
                <span className="block text-slate-400">
                  <time dateTime={event.date}>{new Date(event.date + 'T00:00:00').toLocaleDateString('en-GB', {
                    day: 'numeric', month: 'short', year: '2-digit'
                  })}</time>
                  {' · '}{event.subject ? SUBJECTS[event.subject].name : 'All courses'}
                  {event.note && ` · ${event.note}`}
                </span>
              </span>
              <Pencil size={13} className="shrink-0 text-slate-400" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
