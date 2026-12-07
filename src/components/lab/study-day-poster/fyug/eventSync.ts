import { onValue, push, ref, set } from 'firebase/database';
import { rtdb } from '../../../../services/firebaseService';
import { DEFAULT_EVENTS, type CalendarEvent, type EventOverrides } from './calendar';

const EVENT_PATH = 'fyug_special_events';

export function subscribeToEvents(
  onEvents: (events: EventOverrides) => void,
  onConnection: (connected: boolean) => void,
  onError: () => void
) {
  if (!rtdb) {
    onError();
    return;
  }
  const stopEvents = onValue(ref(rtdb, EVENT_PATH), (snapshot) => onEvents(snapshot.val() ?? {}), onError);
  const stopConnection = onValue(ref(rtdb, '.info/connected'), (snapshot) => onConnection(snapshot.val() === true));
  return () => {
    stopEvents();
    stopConnection();
  };
}

export async function saveEvent(id: string | undefined, event: CalendarEvent) {
  if (!rtdb) throw new Error('Event sync is unavailable');
  const target = id ? ref(rtdb, `${EVENT_PATH}/${id}`) : push(ref(rtdb, EVENT_PATH));
  await set(target, event);
}

export async function deleteEvent(id: string) {
  if (!rtdb) throw new Error('Event sync is unavailable');
  await set(ref(rtdb, `${EVENT_PATH}/${id}`), id in DEFAULT_EVENTS ? { deleted: true } : null);
}
