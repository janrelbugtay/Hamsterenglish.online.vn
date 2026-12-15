import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import { auth, db, isFirestoreQuotaError, safeFirestoreWrite } from './firebase';
import {
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
  validateFirestoreConnectionOnce,
} from './classPersistence';
import {
  findMatchById,
  isBracketPairingHealthy,
  makeTournamentClassKey,
  TournamentBracketState,
} from '../utils/sumoTournament';

const LOCAL_STORAGE_PREFIX = 'hamster_sumo_tournaments_v1_';
const MAX_BRACKET_JSON_CHARS = 190000;

export interface SavedTournamentEntry {
  classKey: string;
  classId?: string;
  className: string;
  bracket: TournamentBracketState;
  participantCount: number;
  completedPlayableCount: number;
  totalPlayableCount: number;
  championName?: string;
  nextMatchSummary?: string;
  createdAt: number;
  updatedAt: number;
}

interface FirestoreSumoTournamentDoc {
  classKey: string;
  classId?: string;
  className: string;
  userId: string;
  bracketJson: string;
  participantCount: number;
  completedPlayableCount: number;
  totalPlayableCount: number;
  championName?: string;
  nextMatchSummary?: string;
  createdAt: number;
  updatedAt: number;
}

const lastWrittenHashByKey = new Map<string, string>();

function getStorageKey(userId?: string | null): string {
  return `${LOCAL_STORAGE_PREFIX}${userId || 'guest'}`;
}

function isValidBracketState(obj: unknown): obj is TournamentBracketState {
  if (!obj || typeof obj !== 'object') return false;
  const b = obj as Partial<TournamentBracketState>;
  return (
    typeof b.id === 'string' &&
    typeof b.className === 'string' &&
    Array.isArray(b.participants) &&
    Array.isArray(b.rounds) &&
    typeof b.totalRounds === 'number' &&
    typeof b.totalPlayableCount === 'number' &&
    typeof b.completedPlayableCount === 'number' &&
    isBracketPairingHealthy(b as TournamentBracketState)
  );
}

function buildNextMatchSummary(bracket: TournamentBracketState): string | undefined {
  if (bracket.champion) return undefined;
  const active = findMatchById(bracket, bracket.activeMatchId);
  if (!active?.playerA || !active?.playerB) return undefined;
  return `${active.playerA.name} vs ${active.playerB.name}`.slice(0, 200);
}

export function buildSavedTournamentEntry(
  bracket: TournamentBracketState
): SavedTournamentEntry {
  const now = Date.now();
  const classKey =
    bracket.classKey && /^[a-zA-Z0-9_-]{1,128}$/.test(bracket.classKey)
      ? bracket.classKey
      : makeTournamentClassKey(bracket.classId, bracket.className);
  const className = (bracket.className || 'Class Tournament').trim().slice(0, 120);
  const normalizedBracket: TournamentBracketState = {
    ...bracket,
    classKey,
    className,
    updatedAt: typeof bracket.updatedAt === 'number' ? bracket.updatedAt : now,
  };
  const nextMatchSummary = buildNextMatchSummary(normalizedBracket);
  const championName = normalizedBracket.champion?.name
    ? normalizedBracket.champion.name.trim().slice(0, 120)
    : undefined;

  return {
    classKey,
    ...(normalizedBracket.classId
      ? { classId: normalizedBracket.classId.slice(0, 128) }
      : {}),
    className,
    bracket: normalizedBracket,
    participantCount: Math.max(2, Math.min(64, normalizedBracket.participants.length)),
    completedPlayableCount: Math.max(
      0,
      Math.min(128, normalizedBracket.completedPlayableCount)
    ),
    totalPlayableCount: Math.max(1, Math.min(128, normalizedBracket.totalPlayableCount)),
    ...(championName ? { championName } : {}),
    ...(nextMatchSummary ? { nextMatchSummary } : {}),
    createdAt:
      typeof normalizedBracket.createdAt === 'number' ? normalizedBracket.createdAt : now,
    updatedAt:
      typeof normalizedBracket.updatedAt === 'number' ? normalizedBracket.updatedAt : now,
  };
}

export function readLocalSavedTournaments(
  userId?: string | null
): Record<string, SavedTournamentEntry> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const valid: Record<string, SavedTournamentEntry> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value === 'object' && isValidBracketState((value as any).bracket)) {
        const entry = buildSavedTournamentEntry({
          ...(value as SavedTournamentEntry).bracket,
          classKey: key,
          updatedAt:
            typeof (value as any).updatedAt === 'number'
              ? (value as any).updatedAt
              : (value as SavedTournamentEntry).bracket.updatedAt,
        });
        valid[entry.classKey] = entry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writeLocalSavedTournaments(
  userId: string | null | undefined,
  map: Record<string, SavedTournamentEntry>
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(map));
  } catch {
    // Storage quota wrapper in firebase.ts handles fallback gracefully
  }
}

export function findSavedTournamentForClass(
  savedMap: Record<string, SavedTournamentEntry>,
  classId?: string | null,
  className?: string | null
): SavedTournamentEntry | null {
  const primaryKey = makeTournamentClassKey(classId, className);
  if (savedMap[primaryKey]) return savedMap[primaryKey];

  if (classId) {
    const byClassId = Object.values(savedMap).find((e) => e.classId === classId);
    if (byClassId) return byClassId;
  }

  if (className) {
    const lower = className.trim().toLowerCase();
    const byName = Object.values(savedMap).find(
      (e) => !e.classId && e.className.trim().toLowerCase() === lower
    );
    if (byName) return byName;
  }

  return null;
}

function getBracketContentSignature(bracket: TournamentBracketState): string {
  return JSON.stringify({
    id: bracket.id,
    activeMatchId: bracket.activeMatchId,
    completed: bracket.completedPlayableCount,
    rounds: bracket.rounds,
    matchHistory: bracket.matchHistory || [],
    champion: bracket.champion?.id || null,
  });
}

/**
 * Loads all auto-saved Hamster Combat class tournaments for the active user.
 * Reads instantly from local cache, then merges any newer cloud snapshots from Firestore.
 */
export async function loadSavedTournaments(
  userId?: string | null
): Promise<Record<string, SavedTournamentEntry>> {
  const localMap = readLocalSavedTournaments(userId);
  const uid = userId || auth.currentUser?.uid || null;

  if (!uid || auth.currentUser?.uid !== uid) {
    return localMap;
  }

  validateFirestoreConnectionOnce().catch(() => {});

  const colPath = `sumoTournaments/${uid}/classes`;
  try {
    const q = query(collection(db, 'sumoTournaments', uid, 'classes'), limit(50));
    const snap = await getDocs(q);
    const merged: Record<string, SavedTournamentEntry> = { ...localMap };

    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<FirestoreSumoTournamentDoc>;
      if (!data || typeof data.bracketJson !== 'string') return;
      try {
        const parsedBracket = JSON.parse(data.bracketJson);
        if (!isValidBracketState(parsedBracket)) return;
        const remoteEntry = buildSavedTournamentEntry({
          ...parsedBracket,
          classKey: docSnap.id,
          classId:
            typeof data.classId === 'string' ? data.classId : parsedBracket.classId,
          className:
            typeof data.className === 'string'
              ? data.className
              : parsedBracket.className,
          updatedAt:
            typeof data.updatedAt === 'number'
              ? data.updatedAt
              : parsedBracket.updatedAt || Date.now(),
        });

        lastWrittenHashByKey.set(
          `${uid}:${remoteEntry.classKey}`,
          getBracketContentSignature(remoteEntry.bracket)
        );

        const existing = merged[remoteEntry.classKey];
        if (!existing || remoteEntry.updatedAt >= existing.updatedAt) {
          merged[remoteEntry.classKey] = remoteEntry;
        }
      } catch {
        // Skip malformed document gracefully
      }
    });

    writeLocalSavedTournaments(uid, merged);
    return merged;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      return localMap;
    }
    if (isPermissionDeniedError(error)) {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
    return localMap;
  }
}

/**
 * Automatically persists a class tournament's pairings, fighters, progress, and match history
 * both to localStorage (immediate) and Firestore (cross-device sync).
 */
export async function saveClassTournament(
  bracket: TournamentBracketState,
  userId?: string | null,
  options?: { forceCloud?: boolean }
): Promise<SavedTournamentEntry> {
  const entry = buildSavedTournamentEntry({
    ...bracket,
    updatedAt: Date.now(),
  });
  const uid = userId || auth.currentUser?.uid || null;

  // 1. Instant local save so nothing is ever lost on refresh or tab close
  const localMap = readLocalSavedTournaments(uid);
  localMap[entry.classKey] = entry;
  writeLocalSavedTournaments(uid, localMap);

  // 2. Cloud sync to Firestore when signed in
  if (!uid || auth.currentUser?.uid !== uid) {
    return entry;
  }

  const bracketJson = JSON.stringify(entry.bracket);
  if (bracketJson.length > MAX_BRACKET_JSON_CHARS) {
    return entry;
  }

  // Deduplicate identical consecutive cloud writes to conserve Firestore write quota
  // unless the user explicitly clicked the Save button.
  const dedupeKey = `${uid}:${entry.classKey}`;
  const contentSig = getBracketContentSignature(entry.bracket);
  if (!options?.forceCloud && lastWrittenHashByKey.get(dedupeKey) === contentSig) {
    return entry;
  }

  const payload: FirestoreSumoTournamentDoc = {
    classKey: entry.classKey,
    ...(entry.classId ? { classId: entry.classId } : {}),
    className: entry.className,
    userId: uid,
    bracketJson,
    participantCount: entry.participantCount,
    completedPlayableCount: entry.completedPlayableCount,
    totalPlayableCount: entry.totalPlayableCount,
    ...(entry.championName ? { championName: entry.championName } : {}),
    ...(entry.nextMatchSummary ? { nextMatchSummary: entry.nextMatchSummary } : {}),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };

  const docPath = `sumoTournaments/${uid}/classes/${entry.classKey}`;
  const writeResult = await safeFirestoreWrite(() =>
    setDoc(doc(db, 'sumoTournaments', uid, 'classes', entry.classKey), payload)
  );

  if (writeResult.ok) {
    lastWrittenHashByKey.set(dedupeKey, contentSig);
  } else if (writeResult.error && isPermissionDeniedError(writeResult.error)) {
    handleFirestoreError(writeResult.error, OperationType.WRITE, docPath);
  }

  return entry;
}

/**
 * Deletes a saved tournament pairing for a specific class (local + cloud).
 */
export async function deleteClassTournament(
  classKey: string,
  userId?: string | null
): Promise<void> {
  const uid = userId || auth.currentUser?.uid || null;

  const localMap = readLocalSavedTournaments(uid);
  if (localMap[classKey]) {
    delete localMap[classKey];
    writeLocalSavedTournaments(uid, localMap);
  }

  lastWrittenHashByKey.delete(`${uid || 'guest'}:${classKey}`);

  if (!uid || auth.currentUser?.uid !== uid) return;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(classKey)) return;

  const docPath = `sumoTournaments/${uid}/classes/${classKey}`;
  const delResult = await safeFirestoreWrite(() =>
    deleteDoc(doc(db, 'sumoTournaments', uid, 'classes', classKey))
  );
  if (!delResult.ok && delResult.error && isPermissionDeniedError(delResult.error)) {
    handleFirestoreError(delResult.error, OperationType.DELETE, docPath);
  }
}
