import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
} from 'firebase/firestore';
import { db, safeFirestoreWrite } from '../lib/firebase';
import {
  MagicBallCard,
  MagicBallRoomPublicState,
  MagicBallSettings,
} from './magicBallTypes';
import {
  controlMagicBallRoom,
  createOrResetMagicBallRoom,
  joinMagicBallPlayer,
  removeMagicBallPlayer,
  serializeMagicBallRoom,
  submitMagicBallAnswer,
  tickAllMagicBallRooms,
} from '../../server/magicBallEngine';

export type MagicBallTransportMode = 'express' | 'firestore';

interface HostFirestoreSession {
  code: string;
  gameType: 'listen-up' | 'magic-ball';
  title: string;
  lastPublishedHash: string;
  processedActionIds: Set<string>;
}

const activeHostSessions = new Map<string, HostFirestoreSession>();

function roomDocRef(code: string) {
  return doc(db, 'ttt_rooms', `magic_ball_${code.trim().toUpperCase()}`);
}

function roomActionsCol(code: string) {
  return collection(db, 'ttt_rooms', `magic_ball_${code.trim().toUpperCase()}`, 'actions');
}

function buildPublishHash(state: MagicBallRoomPublicState): string {
  // Exclude volatile clock fields so identical states (or smooth local countdowns) do not trigger redundant Firestore writes
  const {
    serverNow: _ignoredNow,
    roundTimerSecondsLeft: _ignoredRoundTimer,
    listeningTimerRemainingSec: _ignoredListeningTimer,
    ...stable
  } = state;
  return JSON.stringify(stable);
}

export async function publishMagicBallFirestoreState(
  code: string,
  options?: { force?: boolean; active?: boolean }
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const session = activeHostSessions.get(cleanCode);
  const publicState = serializeMagicBallRoom(cleanCode, false);
  if (!publicState) return;

  const hash = buildPublishHash(publicState);
  if (!options?.force && session && session.lastPublishedHash === hash && options?.active !== false) {
    return;
  }
  if (session) {
    session.lastPublishedHash = hash;
  }

  const isActive = options?.active ?? !publicState.closed;

  await safeFirestoreWrite(() =>
    setDoc(
      roomDocRef(cleanCode),
      {
        roomCode: cleanCode,
        gameType: session?.gameType || (publicState.gameMode === 'listening' ? 'listen-up' : 'magic-ball'),
        title: session?.title || publicState.title,
        active: isActive,
        firestoreMode: true,
        publicStateJson: JSON.stringify(publicState),
        updatedAt: Date.now(),
      },
      { merge: true }
    )
  ).catch(() => {});
}

export async function createHostFirestoreMagicBallRoom(params: {
  code: string;
  title: string;
  gameType: 'listen-up' | 'magic-ball';
  cards: MagicBallCard[];
  settings: Partial<MagicBallSettings>;
}): Promise<MagicBallRoomPublicState> {
  const cleanCode = params.code.trim().toUpperCase();
  const hostState = createOrResetMagicBallRoom(cleanCode, {
    title: params.title,
    cards: params.cards,
    settings: params.settings,
  });

  activeHostSessions.set(cleanCode, {
    code: cleanCode,
    gameType: params.gameType,
    title: params.title,
    lastPublishedHash: '',
    processedActionIds: new Set<string>(),
  });

  await publishMagicBallFirestoreState(cleanCode, { force: true, active: true });
  return hostState;
}

export async function dispatchHostFirestoreControl(
  code: string,
  action: string,
  payload?: Record<string, any>
): Promise<MagicBallRoomPublicState | null> {
  const cleanCode = code.trim().toUpperCase();
  const nextState = controlMagicBallRoom(cleanCode, action, payload);
  if (!nextState) return null;
  await publishMagicBallFirestoreState(cleanCode, {
    force: true,
    active: action !== 'close_room' && !nextState.closed,
  });
  return nextState;
}

export async function kickHostFirestorePlayer(
  code: string,
  playerId: string
): Promise<MagicBallRoomPublicState | null> {
  const cleanCode = code.trim().toUpperCase();
  removeMagicBallPlayer(cleanCode, playerId);
  const nextState = serializeMagicBallRoom(cleanCode, true);
  if (nextState) {
    await publishMagicBallFirestoreState(cleanCode, { force: true });
  }
  return nextState;
}

/**
 * Subscribes the Host browser to incoming student join/answer actions in Firestore
 * and ticks the local authoritative engine (countdowns, timers, bots) while publishing
 * only meaningful state changes to conserve Firestore quota.
 */
export function subscribeHostFirestoreMagicBallRoom(
  code: string,
  onHostState: (state: MagicBallRoomPublicState) => void
): () => void {
  const cleanCode = code.trim().toUpperCase();
  let stopped = false;

  const ensureSession = (): HostFirestoreSession => {
    let s = activeHostSessions.get(cleanCode);
    if (!s) {
      s = {
        code: cleanCode,
        gameType: 'listen-up',
        title: 'ListenUp!',
        lastPublishedHash: '',
        processedActionIds: new Set<string>(),
      };
      activeHostSessions.set(cleanCode, s);
    }
    return s;
  };

  const unsubActions = onSnapshot(
    query(roomActionsCol(cleanCode), limit(150)),
    (snapshot) => {
      if (stopped) return;
      const session = ensureSession();
      let mutated = false;

      snapshot.docChanges().forEach((change) => {
        if (change.type !== 'added' && change.type !== 'modified') return;
        const actionId = change.doc.id;
        if (session.processedActionIds.has(actionId)) return;
        session.processedActionIds.add(actionId);

        const data = change.doc.data() as any;
        if (!data || typeof data !== 'object') return;

        if (data.type === 'join') {
          const joined = joinMagicBallPlayer(cleanCode, {
            playerId: typeof data.playerId === 'string' ? data.playerId : undefined,
            name: typeof data.name === 'string' ? data.name : 'Player',
            avatar: typeof data.avatar === 'string' ? data.avatar : undefined,
            teamId: typeof data.teamId === 'string' ? data.teamId : undefined,
          });
          if (joined) mutated = true;
        } else if (data.type === 'answer') {
          const answered = submitMagicBallAnswer(
            cleanCode,
            String(data.playerId || ''),
            String(data.optionId || 'listening'),
            typeof data.typedText === 'string' ? data.typedText : undefined
          );
          if (answered) mutated = true;
        }
      });

      if (mutated) {
        const latestHost = serializeMagicBallRoom(cleanCode, true);
        if (latestHost && !stopped) {
          onHostState(latestHost);
          void publishMagicBallFirestoreState(cleanCode);
        }
      }
    },
    () => {
      // Ignore transient listener errors; Host local state remains active
    }
  );

  // Local 400ms authoritative tick for countdowns, round timers, and bot responses
  const tickTimer = window.setInterval(() => {
    if (stopped) return;
    try {
      const changedCodes = tickAllMagicBallRooms();
      if (changedCodes.includes(cleanCode)) {
        const latestHost = serializeMagicBallRoom(cleanCode, true);
        if (latestHost && !stopped) {
          onHostState(latestHost);
          void publishMagicBallFirestoreState(cleanCode);
        }
      }
    } catch {}
  }, 400);

  return () => {
    stopped = true;
    window.clearInterval(tickTimer);
    try {
      unsubActions();
    } catch {}
  };
}

// ============================================================================
// STUDENT SIDE FIRESTORE RELAY HELPERS
// ============================================================================

export async function fetchStudentFirestoreRoomPreview(
  code: string
): Promise<{ exists: boolean; state: MagicBallRoomPublicState | null; firestoreMode: boolean }> {
  const cleanCode = code.trim().toUpperCase();
  if (cleanCode.length < 4) return { exists: false, state: null, firestoreMode: false };
  try {
    const snap = await getDoc(roomDocRef(cleanCode));
    if (!snap.exists()) return { exists: false, state: null, firestoreMode: false };
    const data = snap.data() as any;
    if (!data || data.active === false) {
      return { exists: false, state: null, firestoreMode: Boolean(data?.firestoreMode) };
    }
    if (typeof data.publicStateJson === 'string' && data.publicStateJson.trim()) {
      const parsed = JSON.parse(data.publicStateJson) as MagicBallRoomPublicState;
      if (parsed && !parsed.closed) {
        return { exists: true, state: parsed, firestoreMode: Boolean(data.firestoreMode) };
      }
    }
    return { exists: Boolean(data.active), state: null, firestoreMode: Boolean(data.firestoreMode) };
  } catch {
    return { exists: false, state: null, firestoreMode: false };
  }
}

export async function joinStudentFirestoreRoom(params: {
  code: string;
  name: string;
  avatar: string;
  teamId?: string;
}): Promise<{ playerId: string; state: MagicBallRoomPublicState }> {
  const cleanCode = params.code.trim().toUpperCase();
  const preview = await fetchStudentFirestoreRoomPreview(cleanCode);
  if (!preview.exists || !preview.state) {
    throw new Error('Room not found. Check the PIN and try again.');
  }

  const playerId = `mbp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const actionId = `join_${playerId}`;

  await safeFirestoreWrite(() =>
    setDoc(doc(roomActionsCol(cleanCode), actionId), {
      type: 'join',
      playerId,
      name: params.name.trim().slice(0, 20) || 'Player',
      avatar: params.avatar,
      teamId: params.teamId || '',
      createdAt: Date.now(),
    })
  );

  // Optimistically include self in initial state until Host publishes merged snapshot (~200ms)
  const optimisticPlayers = preview.state.players.some((p) => p.id === playerId)
    ? preview.state.players
    : [
        ...preview.state.players,
        {
          id: playerId,
          name: params.name.trim().slice(0, 20) || 'Player',
          avatar: params.avatar,
          teamId: params.teamId || null,
          score: 0,
          correctCount: 0,
          answeredCount: 0,
          connected: true,
          isBot: false,
          hasAnsweredCurrentRound: false,
          joinedAt: Date.now(),
        },
      ];

  return {
    playerId,
    state: {
      ...preview.state,
      players: optimisticPlayers,
    },
  };
}

export function subscribeStudentFirestoreRoom(
  code: string,
  onState: (state: MagicBallRoomPublicState) => void
): () => void {
  const cleanCode = code.trim().toUpperCase();
  const unsub = onSnapshot(
    roomDocRef(cleanCode),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as any;
      if (typeof data?.publicStateJson === 'string' && data.publicStateJson.trim()) {
        try {
          const parsed = JSON.parse(data.publicStateJson) as MagicBallRoomPublicState;
          if (parsed) onState(parsed);
        } catch {}
      }
    },
    () => {
      // Ignore transient disconnect
    }
  );
  return unsub;
}

export async function submitStudentFirestoreAnswer(params: {
  code: string;
  playerId: string;
  optionId: string;
  typedText?: string;
  roundIndex: number;
}): Promise<void> {
  const cleanCode = params.code.trim().toUpperCase();
  const actionId = `ans_r${params.roundIndex}_${params.playerId}_${Date.now()}`;
  await safeFirestoreWrite(() =>
    setDoc(doc(roomActionsCol(cleanCode), actionId), {
      type: 'answer',
      playerId: params.playerId,
      optionId: params.optionId,
      typedText: typeof params.typedText === 'string' ? params.typedText : '',
      roundIndex: params.roundIndex,
      createdAt: Date.now(),
    })
  );
}
