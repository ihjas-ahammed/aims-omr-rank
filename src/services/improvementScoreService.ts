import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { app, db } from './firebaseService';

export const IMPROVEMENT_SCORE_COLLECTION = 'improvementScores';

export const IMPROVEMENT_BATCHES = ['B1', 'B2', 'B3'] as const;
export type ImprovementScoreBatch = (typeof IMPROVEMENT_BATCHES)[number];

export const IMPROVEMENT_RESULT_TYPES = ['4A+', '5A+', 'Full A+', 'Other'] as const;
export type ImprovementResultType = (typeof IMPROVEMENT_RESULT_TYPES)[number];

export interface ImprovementScoreInput {
  studentName: string;
  batch: ImprovementScoreBatch;
  resultType: ImprovementResultType;
  oldTotalScore: number;
  newTotalScore: number;
}

export interface ImprovementScoreSubmitResult {
  id: string;
  updated: boolean;
}

export interface ImprovementScoreRecord {
  id: string;
  studentName: string;
  batch: string;
  resultType: ImprovementResultType | null;
  oldTotalScore: number;
  newTotalScore: number;
  timestampMs: number;
  timestampIso: string | null;
}

export function normalizeDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function normalizeStudentNameKey(name: string): string {
  return normalizeDisplayName(name).toLowerCase();
}

function hashKey(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function buildImprovementScoreDocId(studentName: string, batch: string): string {
  const normName = normalizeStudentNameKey(studentName);
  const normBatch = batch.trim().toUpperCase();
  const slug =
    normName
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'student';
  return `${normBatch.toLowerCase()}_${slug}_${hashKey(`${normBatch}::${normName}`)}`;
}

function parseResultType(raw: unknown): ImprovementResultType | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if ((IMPROVEMENT_RESULT_TYPES as readonly string[]).includes(trimmed)) {
    return trimmed as ImprovementResultType;
  }
  return null;
}

function parseTimestamp(raw: unknown): { ms: number; iso: string | null } {
  if (!raw) return { ms: 0, iso: null };
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (raw as { toDate: () => Date }).toDate();
    return { ms: d.getTime(), iso: d.toISOString() };
  }
  if (raw instanceof Date) {
    return { ms: raw.getTime(), iso: raw.toISOString() };
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return { ms: raw, iso: new Date(raw).toISOString() };
  }
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return { ms: parsed, iso: new Date(parsed).toISOString() };
    }
  }
  return { ms: 0, iso: null };
}

export function normalizeImprovementScoreDoc(
  snap: QueryDocumentSnapshot<DocumentData>
): ImprovementScoreRecord {
  const data = snap.data() || {};

  // Support both direct total fields and legacy subject-array documents so no data is ever lost.
  let oldTotal = Number(data.oldTotalScore);
  let newTotal = Number(data.newTotalScore);

  if (!Number.isFinite(oldTotal) && Array.isArray(data.subjects)) {
    oldTotal = data.subjects.reduce(
      (sum: number, s: any) => sum + (Number.isFinite(Number(s?.oldMark)) ? Number(s.oldMark) : 0),
      0
    );
  }
  if (!Number.isFinite(newTotal) && Array.isArray(data.subjects)) {
    newTotal = data.subjects.reduce(
      (sum: number, s: any) =>
        sum + (Number.isFinite(Number(s?.improvedMark)) ? Number(s.improvedMark) : 0),
      0
    );
  }

  const { ms, iso } = parseTimestamp(data.timestamp);

  return {
    id: snap.id,
    studentName: typeof data.studentName === 'string' ? data.studentName : '',
    batch: typeof data.batch === 'string' ? data.batch : '',
    resultType: parseResultType(data.resultType),
    oldTotalScore: Number.isFinite(oldTotal) ? oldTotal : 0,
    newTotalScore: Number.isFinite(newTotal) ? newTotal : 0,
    timestampMs: ms,
    timestampIso: iso,
  };
}

function readRestNumber(val: any): number {
  if (!val || typeof val !== 'object') return NaN;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return Number(val.stringValue);
  return NaN;
}

function fromRestValue(val: any): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const vals = val.arrayValue?.values;
    return Array.isArray(vals) ? vals.map(fromRestValue) : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      const converted = fromRestValue(v);
      if (converted !== undefined) out[k] = converted;
    }
    return out;
  }
  return undefined;
}

function extractRestRawFields(rawDoc: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const fields = rawDoc?.fields || {};
  for (const [k, v] of Object.entries(fields)) {
    const converted = fromRestValue(v);
    if (converted !== undefined) out[k] = converted;
  }
  return out;
}

function normalizeRestDoc(rawDoc: any): ImprovementScoreRecord {
  const fields = rawDoc?.fields || {};
  const id = typeof rawDoc?.name === 'string' ? rawDoc.name.split('/').pop() || '' : '';

  let oldTotal = readRestNumber(fields.oldTotalScore);
  let newTotal = readRestNumber(fields.newTotalScore);

  const legacyValues = fields.subjects?.arrayValue?.values;
  if (!Number.isFinite(oldTotal) && Array.isArray(legacyValues)) {
    oldTotal = legacyValues.reduce((sum: number, item: any) => {
      const m = readRestNumber(item?.mapValue?.fields?.oldMark);
      return sum + (Number.isFinite(m) ? m : 0);
    }, 0);
  }
  if (!Number.isFinite(newTotal) && Array.isArray(legacyValues)) {
    newTotal = legacyValues.reduce((sum: number, item: any) => {
      const m = readRestNumber(item?.mapValue?.fields?.improvedMark);
      return sum + (Number.isFinite(m) ? m : 0);
    }, 0);
  }

  const tsRaw = fields.timestamp?.timestampValue || rawDoc?.createTime || null;
  const { ms, iso } = parseTimestamp(tsRaw);

  return {
    id,
    studentName: typeof fields.studentName?.stringValue === 'string' ? fields.studentName.stringValue : '',
    batch: typeof fields.batch?.stringValue === 'string' ? fields.batch.stringValue : '',
    resultType: parseResultType(fields.resultType?.stringValue),
    oldTotalScore: Number.isFinite(oldTotal) ? oldTotal : 0,
    newTotalScore: Number.isFinite(newTotal) ? newTotal : 0,
    timestampMs: ms,
    timestampIso: iso,
  };
}

function sortRecordsDesc(records: ImprovementScoreRecord[]): ImprovementScoreRecord[] {
  return [...records].sort((a, b) => {
    if (b.timestampMs !== a.timestampMs) return b.timestampMs - a.timestampMs;
    return a.studentName.localeCompare(b.studentName);
  });
}

async function fetchRawRestDocs(): Promise<Array<{ id: string; record: ImprovementScoreRecord; rawData: Record<string, unknown> }>> {
  const projectId = app?.options?.projectId || 'aims-plus-evaluation';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${IMPROVEMENT_SCORE_COLLECTION}`;
  const allDocs: Array<{ id: string; record: ImprovementScoreRecord; rawData: Record<string, unknown> }> = [];
  let pageToken: string | undefined;

  do {
    const url = pageToken
      ? `${baseUrl}?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
      : `${baseUrl}?pageSize=300`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) {
        throw new Error(`Firestore REST fetch failed (${res.status})`);
      }
      const json = await res.json();
      if (Array.isArray(json.documents)) {
        for (const d of json.documents) {
          const record = normalizeRestDoc(d);
          allDocs.push({
            id: record.id,
            record,
            rawData: extractRestRawFields(d),
          });
        }
      }
      pageToken = json.nextPageToken;
    } finally {
      clearTimeout(timer);
    }
  } while (pageToken);

  return allDocs;
}

async function fetchImprovementScoresViaRest(): Promise<ImprovementScoreRecord[]> {
  const rawDocs = await fetchRawRestDocs();
  return sortRecordsDesc(rawDocs.map((d) => d.record));
}

interface RawMatchedDoc {
  id: string;
  timestampMs: number;
  rawData: Record<string, unknown>;
}

const OVERWRITTEN_KEYS = new Set([
  'studentName',
  'batch',
  'resultType',
  'oldTotalScore',
  'newTotalScore',
  'timestamp',
  'updatedAt',
]);

async function findMatchingExistingDocs(
  targetNameKey: string,
  targetBatchKey: string,
  deterministicId: string
): Promise<RawMatchedDoc[]> {
  if (!db) return [];

  const sdkLookup = getDocs(collection(db, IMPROVEMENT_SCORE_COLLECTION)).then((snapshot) =>
    snapshot.docs
      .map((snap) => ({
        id: snap.id,
        record: normalizeImprovementScoreDoc(snap),
        rawData: (snap.data() || {}) as Record<string, unknown>,
      }))
      .filter(
        (d) =>
          normalizeStudentNameKey(d.record.studentName) === targetNameKey &&
          d.record.batch.trim().toUpperCase() === targetBatchKey
      )
      .map((d) => ({ id: d.id, timestampMs: d.record.timestampMs, rawData: d.rawData }))
  );

  const restLookup = fetchRawRestDocs().then((docs) =>
    docs
      .filter(
        (d) =>
          normalizeStudentNameKey(d.record.studentName) === targetNameKey &&
          d.record.batch.trim().toUpperCase() === targetBatchKey
      )
      .map((d) => ({ id: d.id, timestampMs: d.record.timestampMs, rawData: d.rawData }))
  );

  const matchedMap = new Map<string, RawMatchedDoc>();

  try {
    const found = await Promise.any([sdkLookup, restLookup]);
    for (const item of found) {
      matchedMap.set(item.id, item);
    }
  } catch {
    // Both collection lookups failed; fall back to direct deterministic ID check below.
  }

  if (!matchedMap.has(deterministicId)) {
    try {
      const detSnap = await getDoc(doc(db, IMPROVEMENT_SCORE_COLLECTION, deterministicId));
      if (detSnap.exists()) {
        const data = (detSnap.data() || {}) as Record<string, unknown>;
        const { ms } = parseTimestamp(data.timestamp);
        matchedMap.set(deterministicId, {
          id: deterministicId,
          timestampMs: ms,
          rawData: data,
        });
      }
    } catch {
      // Ignore direct check failure
    }
  }

  return [...matchedMap.values()].sort((a, b) => b.timestampMs - a.timestampMs);
}

export async function submitImprovementScore(
  input: ImprovementScoreInput
): Promise<ImprovementScoreSubmitResult> {
  if (!db) {
    throw new Error('Firebase is not configured. Unable to save submission.');
  }

  const trimmedName = normalizeDisplayName(input.studentName);
  const targetNameKey = normalizeStudentNameKey(trimmedName);
  const targetBatchKey = input.batch.trim().toUpperCase();
  const deterministicId = buildImprovementScoreDocId(trimmedName, input.batch);

  const existingDocs = await findMatchingExistingDocs(
    targetNameKey,
    targetBatchKey,
    deterministicId
  );

  // Preserve any existing fields (such as legacy `subjects`) across updates/merges.
  const preservedFields: Record<string, unknown> = {};
  for (let i = existingDocs.length - 1; i >= 0; i--) {
    for (const [key, val] of Object.entries(existingDocs[i].rawData)) {
      if (!OVERWRITTEN_KEYS.has(key) && val !== undefined) {
        preservedFields[key] = val;
      }
    }
  }

  const payload: Record<string, unknown> = {
    ...preservedFields,
    studentName: trimmedName,
    batch: input.batch,
    resultType: input.resultType,
    oldTotalScore: input.oldTotalScore,
    newTotalScore: input.newTotalScore,
    timestamp: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const targetRef = doc(db, IMPROVEMENT_SCORE_COLLECTION, deterministicId);
  const legacyDuplicateIds = existingDocs
    .map((d) => d.id)
    .filter((id) => id !== deterministicId);

  if (legacyDuplicateIds.length > 0) {
    const batchOp = writeBatch(db);
    batchOp.set(targetRef, payload, { merge: true });
    for (const oldId of legacyDuplicateIds) {
      batchOp.delete(doc(db, IMPROVEMENT_SCORE_COLLECTION, oldId));
    }
    await batchOp.commit();
  } else {
    await setDoc(targetRef, payload, { merge: true });
  }

  return {
    id: deterministicId,
    updated: existingDocs.length > 0,
  };
}

export async function fetchImprovementScores(): Promise<ImprovementScoreRecord[]> {
  if (!db) {
    return fetchImprovementScoresViaRest();
  }
  // Race SDK getDocs against direct Firestore REST fetch so WebChannel stalls never freeze loading.
  const sdkPromise = getDocs(collection(db, IMPROVEMENT_SCORE_COLLECTION)).then((snapshot) =>
    sortRecordsDesc(snapshot.docs.map(normalizeImprovementScoreDoc))
  );
  const restPromise = fetchImprovementScoresViaRest();
  return Promise.any([sdkPromise, restPromise]);
}

export function subscribeImprovementScores(
  onData: (records: ImprovementScoreRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  if (!db) {
    onError(new Error('Firebase is not configured. Unable to subscribe to submissions.'));
    return () => {};
  }
  return onSnapshot(
    collection(db, IMPROVEMENT_SCORE_COLLECTION),
    (snapshot) => {
      if (snapshot.metadata.fromCache && snapshot.empty) return;
      onData(sortRecordsDesc(snapshot.docs.map(normalizeImprovementScoreDoc)));
    },
    (err) => {
      onError(err);
    }
  );
}

export async function deleteImprovementScore(id: string): Promise<void> {
  if (!db) {
    throw new Error('Firebase is not configured. Unable to delete submission.');
  }
  await deleteDoc(doc(db, IMPROVEMENT_SCORE_COLLECTION, id));
}
