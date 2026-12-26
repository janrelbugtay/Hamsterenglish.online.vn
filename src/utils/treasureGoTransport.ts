import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, safeFirestoreWrite } from '../lib/firebase';
import {
  ActiveSpecialEvent,
  CHEST_RARITY_CONFIG,
  CLASSROOM_LOCATION_PRESETS,
  DEFAULT_TREASURE_SETTINGS,
  DEFAULT_TREASURE_TEAMS,
  EXPLORER_AVATARS,
  GIFT_TOY_CATALOG,
  GIFT_WRAP_DEFS,
  GiftQuestionServerResult,
  GiftThrowServerResult,
  GiftWrapId,
  STARTER_TREASURE_QUESTIONS,
  SharedGiftPresent,
  SharedGiftThrowEvent,
  SubmitAnswerServerResult,
  TREASURE_BOX_EVERY_N_PRESENTS,
  TREASURE_BOX_TOY_ID,
  TreasureActivityItem,
  TreasureBoxSurprise,
  TreasureBoxSurpriseType,
  TreasureChestRarity,
  TreasureNode,
  TreasurePlayerState,
  TreasureQuestion,
  TreasureRoomPublicState,
  TreasureSessionReport,
  TreasureSessionSettings,
  TreasureSpecialEventType,
  TreasureTeamSummary,
  resolveGiftToyDef,
} from './treasureGoTypes';

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const GIFT_AUTO_SPAWN_DELAY_MS = 18_000;
const GIFT_FIRST_SPAWN_DELAY_MS = 3_500;
const GIFT_MAX_CATCH_WINDOW_MS = 60_000;
const GIFT_WRAPPING_STEAL_WINDOW_MS = 2_300;
const GIFT_SOLO_WRAPPING_WINDOW_MS = 1_050;
const GIFT_STEAL_EXTEND_MS = 1_550;
const GIFT_POST_CATCH_DISPLAY_MS = 1_800;

export function normalizeTreasurePin(raw: unknown): string {
  return String(raw || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .trim()
    .slice(0, 6);
}

export function treasureRoomDocId(roomCode: string): string {
  return `treasure_go_${normalizeTreasurePin(roomCode)}`;
}

// Per-room discovered host API origin (for cross-origin static -> Cloud Run bridging)
const hostApiOriginByRoom = new Map<string, string>();

export function setTreasureHostApiOrigin(roomCode: string, origin?: string | null) {
  const clean = normalizeTreasurePin(roomCode);
  if (!clean) return;
  if (origin && /^https?:\/\//i.test(origin.trim())) {
    hostApiOriginByRoom.set(clean, origin.trim().replace(/\/+$/, ''));
  } else {
    hostApiOriginByRoom.delete(clean);
  }
}

export function getTreasureHostApiOrigin(roomCode: string): string {
  const clean = normalizeTreasurePin(roomCode);
  return (clean && hostApiOriginByRoom.get(clean)) || '';
}

function getCandidateApiBases(roomCode?: string): string[] {
  const bases: string[] = [];
  const discovered = roomCode ? getTreasureHostApiOrigin(roomCode) : '';
  const localOrigin =
    typeof window !== 'undefined' ? window.location.origin.replace(/\/+$/, '') : '';
  if (discovered && discovered !== localOrigin) {
    bases.push(discovered);
  }
  bases.push('');
  return bases;
}

export interface SafeApiResult<T = any> {
  ok: boolean;
  status: number;
  isJson: boolean;
  data: T | null;
  base: string;
}

/**
 * Fetches an Express `/api/treasure-go/*` route safely.
 * Rejects HTML SPA fallback responses (`index.html`) so static hosts like
 * `hamsterenglish.online` seamlessly fall back to Firestore realtime sync.
 */
export async function fetchTreasureGoApi<T = any>(
  roomCode: string,
  path: string,
  init?: RequestInit,
  timeoutMs = 2000
): Promise<SafeApiResult<T>> {
  const bases = getCandidateApiBases(roomCode);
  let last: SafeApiResult<T> = {
    ok: false,
    status: 0,
    isJson: false,
    data: null,
    base: '',
  };

  for (const base of bases) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}${path}`, {
        cache: 'no-store',
        ...init,
        signal: controller.signal,
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        last = { ok: false, status: res.status, isJson: false, data: null, base };
        continue;
      }
      const parsed = (await res.json().catch(() => null)) as T | null;
      if (parsed && typeof parsed === 'object') {
        last = { ok: res.ok, status: res.status, isJson: true, data: parsed, base };
        if (res.ok) {
          return last;
        }
      } else {
        last = { ok: false, status: res.status, isJson: false, data: null, base };
      }
    } catch {
      // Try next origin or fall through to Firestore bridge
    } finally {
      window.clearTimeout(timer);
    }
  }

  return last;
}

/**
 * Recursively removes `undefined` properties so Firestore writes never reject.
 */
export function sanitizeForFirestore<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input
      .filter((v) => v !== undefined)
      .map((v) => sanitizeForFirestore(v)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(input as Record<string, unknown>).forEach(([k, v]) => {
      if (v === undefined) return;
      out[k] = sanitizeForFirestore(v);
    });
    return out as T;
  }
  return input;
}

/**
 * Strips oversized inline base64 strings from questions/treasures so Firestore docs stay compact (<100KB).
 */
function compactPublicStateForFirestore(
  state: TreasureRoomPublicState
): TreasureRoomPublicState {
  const cleanImageUrl = (url?: string) => {
    if (!url) return undefined;
    if (url.startsWith('data:') && url.length > 2000) return undefined;
    return url;
  };

  return sanitizeForFirestore({
    ...state,
    activities: (state.activities || []).slice(0, 28),
    recentGiftThrows: (state.recentGiftThrows || []).slice(-12),
    publicQuestions: (state.publicQuestions || []).slice(0, 80).map((q) => ({
      ...q,
      imageUrl: cleanImageUrl(q.imageUrl),
    })),
    treasures: (state.treasures || []).slice(0, 40).map((t) => ({
      ...t,
      publicQuestion: t.publicQuestion
        ? {
            ...t.publicQuestion,
            imageUrl: cleanImageUrl(t.publicQuestion.imageUrl),
          }
        : undefined,
    })),
  });
}

export function computeLiveRemainingSec(
  state: TreasureRoomPublicState | null,
  now = Date.now()
): number {
  if (!state) return 0;
  const total = state.settings?.durationSec || DEFAULT_TREASURE_SETTINGS.durationSec;
  if (state.status === 'LOBBY') return total;
  if (state.status === 'ENDED') return 0;
  if (!state.startedAt) return state.remainingSec ?? total;
  const refNow = state.status === 'PAUSED' && state.pausedAt ? state.pausedAt : now;
  const elapsedMs = Math.max(0, refNow - state.startedAt - (state.accumulatedPauseMs || 0));
  return Math.max(0, Math.ceil((total * 1000 - elapsedMs) / 1000));
}

export async function publishTreasureRoomToFirestore(
  roomCode: string,
  state: TreasureRoomPublicState | null,
  options?: {
    closed?: boolean;
    sessionName?: string;
    hostApiOrigin?: string;
    firestoreMode?: boolean;
  }
): Promise<boolean> {
  const clean = normalizeTreasurePin(roomCode);
  if (!clean) return false;
  const closed = Boolean(options?.closed);
  const payload: Record<string, unknown> = {
    roomCode: clean,
    gameType: 'treasure-go',
    status: closed ? 'CLOSED' : state?.status || 'LOBBY',
    closed,
    hostClosed: closed,
    sessionName: String(
      options?.sessionName || state?.settings?.sessionName || 'Gift Hunt'
    ).slice(0, 80),
    updatedAt: Date.now(),
  };

  if (typeof options?.hostApiOrigin === 'string') {
    payload.hostApiOrigin = options.hostApiOrigin;
  }
  if (typeof options?.firestoreMode === 'boolean') {
    payload.firestoreMode = options.firestoreMode;
  }
  if (state && !closed) {
    payload.publicState = compactPublicStateForFirestore(state);
  }

  try {
    const res = await safeFirestoreWrite(async () => {
      await setDoc(doc(db, 'ttt_rooms', treasureRoomDocId(clean)), sanitizeForFirestore(payload), {
        merge: true,
      });
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export interface FirestoreRoomLookup {
  exists: boolean;
  closed: boolean;
  state: TreasureRoomPublicState | null;
  hostApiOrigin: string;
  firestoreMode: boolean;
  networkError?: boolean;
}

export async function fetchTreasureRoomFromFirestore(
  roomCode: string
): Promise<FirestoreRoomLookup> {
  const clean = normalizeTreasurePin(roomCode);
  if (clean.length < 6) {
    return { exists: false, closed: false, state: null, hostApiOrigin: '', firestoreMode: false };
  }
  try {
    const snap = await getDoc(doc(db, 'ttt_rooms', treasureRoomDocId(clean)));
    if (!snap.exists()) {
      return { exists: false, closed: false, state: null, hostApiOrigin: '', firestoreMode: false };
    }
    const data = snap.data() as Record<string, any>;
    const closed = Boolean(data.closed === true || data.hostClosed === true || data.status === 'CLOSED');
    const updatedAt = Number(data.updatedAt || 0);
    const expired = updatedAt > 0 && Date.now() - updatedAt > ROOM_TTL_MS;
    if (closed || expired) {
      return { exists: false, closed: true, state: null, hostApiOrigin: '', firestoreMode: false };
    }

    const hostApiOrigin =
      typeof data.hostApiOrigin === 'string' && /^https?:\/\//i.test(data.hostApiOrigin)
        ? data.hostApiOrigin
        : '';
    if (hostApiOrigin) {
      setTreasureHostApiOrigin(clean, hostApiOrigin);
    }

    const rawState = (data.publicState || null) as TreasureRoomPublicState | null;
    const state = rawState
      ? { ...rawState, remainingSec: computeLiveRemainingSec(rawState) }
      : null;

    return {
      exists: Boolean(data.roomCode === clean && (state || hostApiOrigin)),
      closed: false,
      state,
      hostApiOrigin,
      firestoreMode: Boolean(data.firestoreMode || !hostApiOrigin),
    };
  } catch {
    return {
      exists: false,
      closed: false,
      state: null,
      hostApiOrigin: '',
      firestoreMode: false,
      networkError: true,
    };
  }
}

export function subscribeTreasureRoomFromFirestore(
  roomCode: string,
  onState: (state: TreasureRoomPublicState, meta: { hostApiOrigin: string; firestoreMode: boolean }) => void,
  onClosed?: () => void
): () => void {
  const clean = normalizeTreasurePin(roomCode);
  if (clean.length < 6) return () => {};
  return onSnapshot(
    doc(db, 'ttt_rooms', treasureRoomDocId(clean)),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, any>;
      if (data.closed === true || data.hostClosed === true || data.status === 'CLOSED') {
        onClosed?.();
        return;
      }
      const hostApiOrigin =
        typeof data.hostApiOrigin === 'string' && /^https?:\/\//i.test(data.hostApiOrigin)
          ? data.hostApiOrigin
          : '';
      if (hostApiOrigin) {
        setTreasureHostApiOrigin(clean, hostApiOrigin);
      }
      if (data.publicState && typeof data.publicState === 'object') {
        const raw = data.publicState as TreasureRoomPublicState;
        onState(
          { ...raw, remainingSec: computeLiveRemainingSec(raw) },
          { hostApiOrigin, firestoreMode: Boolean(data.firestoreMode || !hostApiOrigin) }
        );
      }
    },
    () => {
      // Ignore transient snapshot reconnect glitches
    }
  );
}

export type TreasureStudentActionType =
  | 'join'
  | 'gift-spawn'
  | 'gift-question'
  | 'gift-throw'
  | 'answer'
  | 'rtc-offer';

export interface TreasureActionDoc {
  id: string;
  type: TreasureStudentActionType;
  playerId: string;
  payload: Record<string, any>;
  seq: number;
  createdAt: number;
  processed?: boolean;
  processedSeq?: number;
  result?: any;
}

export async function dispatchTreasureStudentAction<T = any>(
  roomCode: string,
  type: TreasureStudentActionType,
  playerId: string,
  payload: Record<string, any>,
  waitForResultMs = 0
): Promise<{ sent: boolean; result: T | null }> {
  const clean = normalizeTreasurePin(roomCode);
  if (clean.length < 6) return { sent: false, result: null };

  const now = Date.now();
  const actionDocId =
    type === 'join'
      ? `join_${playerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`
      : `${type}_${playerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}_${now.toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 6)}`;

  const actionRef = doc(db, 'ttt_rooms', treasureRoomDocId(clean), 'actions', actionDocId);

  const written = await safeFirestoreWrite(async () => {
    await setDoc(
      actionRef,
      sanitizeForFirestore({
        id: actionDocId,
        type,
        playerId,
        payload,
        seq: now,
        createdAt: now,
        processed: false,
      })
    );
  }).catch(() => false);

  if (!written) return { sent: false, result: null };
  if (waitForResultMs <= 0) return { sent: true, result: null };

  return new Promise((resolve) => {
    let settled = false;
    let unsub: (() => void) | null = null;
    const finish = (result: T | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (unsub) {
        try {
          unsub();
        } catch {}
      }
      resolve({ sent: true, result });
    };

    const timer = window.setTimeout(() => finish(null), waitForResultMs);
    unsub = onSnapshot(
      actionRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, any>;
        if (data.processed === true && Number(data.processedSeq || 0) >= now && data.result) {
          finish(data.result as T);
        }
      },
      () => finish(null)
    );
  });
}

export function subscribeTreasureHostActions(
  roomCode: string,
  onAction: (action: TreasureActionDoc) => void
): () => void {
  const clean = normalizeTreasurePin(roomCode);
  if (clean.length < 6) return () => {};
  const seenKeys = new Set<string>();

  return onSnapshot(
    collection(db, 'ttt_rooms', treasureRoomDocId(clean), 'actions'),
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type === 'removed') return;
        const data = change.doc.data() as Record<string, any>;
        if (!data || !data.type || !data.playerId) return;
        const seq = Number(data.seq || data.createdAt || 0);
        if (data.processed === true && Number(data.processedSeq || 0) >= seq) return;
        const key = `${change.doc.id}:${seq}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        onAction({
          id: change.doc.id,
          type: data.type as TreasureStudentActionType,
          playerId: String(data.playerId),
          payload: (data.payload && typeof data.payload === 'object' ? data.payload : {}) as Record<
            string,
            any
          >,
          seq,
          createdAt: Number(data.createdAt || seq),
          processed: Boolean(data.processed),
          processedSeq: Number(data.processedSeq || 0),
        });
      });
    },
    () => {}
  );
}

export async function markTreasureActionProcessed(
  roomCode: string,
  actionDocId: string,
  seq: number,
  result: Record<string, any>
): Promise<void> {
  const clean = normalizeTreasurePin(roomCode);
  if (clean.length < 6 || !actionDocId) return;
  // Strip `state` from the action reply doc — the full state is broadcast on the parent room doc!
  const { state: _omitState, ...compactResult } = result || {};
  await safeFirestoreWrite(async () => {
    await setDoc(
      doc(db, 'ttt_rooms', treasureRoomDocId(clean), 'actions', actionDocId),
      sanitizeForFirestore({
        processed: true,
        processedSeq: seq,
        processedAt: Date.now(),
        result: compactResult,
      }),
      { merge: true }
    );
  }).catch(() => {});
}

// ============================================================================
// BROWSER-SAFE LOCAL HOST ENGINE (Used seamlessly when Express API is absent)
// ============================================================================
function stripEmbeddedMediaForCompare(raw: string): string {
  return String(raw || '')
    .replace(/\[(?:img|audio|video):[^\]]*\]/gi, ' ')
    .replace(/data:(?:image|audio|video)\/[^\s]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeAnswerText(raw: string): string {
  return stripEmbeddedMediaForCompare(raw)
    .toLowerCase()
    .replace(/[.,!?;:'"`~()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function evaluateQuestionAnswerLocal(question: TreasureQuestion, rawAnswer: string): boolean {
  const userNorm = normalizeAnswerText(rawAnswer);
  if (!userNorm) return false;
  if (question.type === 'vocab-match' && question.pairs && question.pairs.length > 0) {
    try {
      const parsed = JSON.parse(rawAnswer);
      if (parsed && typeof parsed === 'object') {
        return question.pairs.every(
          (pair) =>
            normalizeAnswerText(String(parsed[pair.term] || '')) ===
            normalizeAnswerText(pair.definition)
        );
      }
    } catch {}
  }
  const accepted = [question.correctAnswer, ...(question.acceptedAnswers || [])].map(
    normalizeAnswerText
  );
  return accepted.includes(userNorm);
}

function stripAnswerFromQuestion(
  q: TreasureQuestion
): Omit<TreasureQuestion, 'correctAnswer' | 'acceptedAnswers'> {
  const { correctAnswer: _c, acceptedAnswers: _a, ...pub } = q;
  return pub;
}

function pickWeightedGiftToy() {
  const totalWeight = GIFT_TOY_CATALOG.reduce((sum, t) => sum + t.spawnWeight, 0);
  let roll = Math.random() * totalWeight;
  for (const toy of GIFT_TOY_CATALOG) {
    roll -= toy.spawnWeight;
    if (roll <= 0) return toy;
  }
  return GIFT_TOY_CATALOG[0];
}

function pickRarityForIndex(idx: number, total: number): TreasureChestRarity {
  if (idx === total - 1 && total >= 5) return 'legendary';
  const mod = idx % 10;
  if (mod === 9) return 'legendary';
  if (mod === 7 || mod === 8) return 'diamond';
  if (mod === 4 || mod === 5 || mod === 6) return 'golden';
  if (mod === 2 || mod === 3) return 'silver';
  return 'wooden';
}

function pickQuestionForRarity(
  rarity: TreasureChestRarity,
  questions: TreasureQuestion[],
  settings: TreasureSessionSettings,
  seedIndex: number
): TreasureQuestion {
  const pool = questions.length > 0 ? questions : STARTER_TREASURE_QUESTIONS;
  const rule = settings.rarityMapping?.[rarity] || {
    difficulty: CHEST_RARITY_CONFIG[rarity].defaultDifficulty,
    category: 'All',
  };
  let candidates = pool.filter((q) => {
    const diffMatch = rule.difficulty === 'Any' || q.difficulty === rule.difficulty;
    const catMatch = rule.category === 'All' || q.category === rule.category;
    return diffMatch && catMatch;
  });
  if (candidates.length === 0) candidates = pool;
  return candidates[seedIndex % candidates.length];
}

function generateLocalTreasures(
  count: number,
  questions: TreasureQuestion[],
  settings: TreasureSessionSettings
): Map<string, TreasureNode> {
  const safeCount = Math.max(3, Math.min(35, Math.floor(count || 15)));
  const map = new Map<string, TreasureNode>();
  for (let i = 0; i < safeCount; i++) {
    const preset = CLASSROOM_LOCATION_PRESETS[i % CLASSROOM_LOCATION_PRESETS.length];
    const ringCycle = Math.floor(i / CLASSROOM_LOCATION_PRESETS.length);
    const jitterAngle = (i * 37 + ringCycle * 53) % 360;
    const jitterDist = ringCycle === 0 ? 0 : 7 + (ringCycle % 3) * 4;
    const x = Math.max(
      10,
      Math.min(90, Math.round(preset.x + Math.cos((jitterAngle * Math.PI) / 180) * jitterDist))
    );
    const y = Math.max(
      10,
      Math.min(90, Math.round(preset.y + Math.sin((jitterAngle * Math.PI) / 180) * jitterDist))
    );
    const azimuthDeg = (preset.azimuthDeg + ringCycle * 26 + (settings.roomCalibrationOffsetDeg || 0) + 360) % 360;
    const rarity = pickRarityForIndex(i, safeCount);
    const rConf = CHEST_RARITY_CONFIG[rarity];
    const q = pickQuestionForRarity(rarity, questions, settings, i);
    const baseGold = Math.round((rConf.minGold + rConf.maxGold) / 2);
    const id = `chest-${i + 1}`;
    map.set(id, {
      id,
      label: ringCycle === 0 ? preset.label : `${preset.label} #${ringCycle + 1}`,
      rarity,
      difficulty: q.difficulty,
      rewardGold: baseGold,
      xpReward: rConf.xpReward,
      gemReward: rConf.gemReward,
      x,
      y,
      azimuthDeg,
      elevationDeg: preset.elevationDeg,
      distanceMeters: Number((preset.distanceMeters + ringCycle * 0.45).toFixed(1)),
      visible: true,
      maxAttempts: settings.maxAttemptsDefault || 2,
      multiTeamCollectible: Boolean(settings.multiTeamDefault),
      questionId: q.id,
      publicQuestion: stripAnswerFromQuestion(q),
      collectedByPlayerIds: [],
      collectedByTeamIds: [],
      status: 'available',
    });
  }
  return map;
}

export class TreasureGoLocalHostEngine {
  roomCode: string;
  hostId: string;
  status: 'LOBBY' | 'ACTIVE' | 'PAUSED' | 'ENDED' = 'LOBBY';
  createdAt = Date.now();
  startedAt: number | null = null;
  pausedAt: number | null = null;
  accumulatedPauseMs = 0;
  endedAt: number | null = null;
  settings: TreasureSessionSettings = { ...DEFAULT_TREASURE_SETTINGS };
  questions: TreasureQuestion[] = [...STARTER_TREASURE_QUESTIONS];
  treasures = new Map<string, TreasureNode>();
  players = new Map<string, TreasurePlayerState>();
  teamBonusGold = new Map<string, number>();
  activities: TreasureActivityItem[] = [];
  processedAttemptKeys = new Set<string>();
  bossHp = DEFAULT_TREASURE_SETTINGS.bossMaxHp;
  bossMaxHp = DEFAULT_TREASURE_SETTINGS.bossMaxHp;
  bossDefeated = false;
  activeEvent: ActiveSpecialEvent | null = null;
  sharedGiftPresent: SharedGiftPresent | null = null;
  recentGiftThrows: SharedGiftThrowEvent[] = [];
  nextGiftSpawnAt = 0;
  lastGiftCompassYaw = 180;
  lastGiftCompassPitch = 78;
  giftPresentsCollectedCount = 0;
  nextGiftIsTreasureBox = false;

  constructor(roomCode: string, hostId: string) {
    this.roomCode = normalizeTreasurePin(roomCode);
    this.hostId = hostId;
  }

  private addActivity(item: Omit<TreasureActivityItem, 'id' | 'timestamp'>) {
    this.activities.unshift({
      ...item,
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    });
    if (this.activities.length > 35) this.activities.length = 35;
  }

  private getActiveTeams() {
    const count = Math.max(1, Math.min(4, this.settings.teamCount || 4));
    return DEFAULT_TREASURE_TEAMS.slice(0, count);
  }

  private computeTeams(): TreasureTeamSummary[] {
    const activeTeams = this.getActiveTeams();
    const summaries = new Map<string, TreasureTeamSummary>();
    activeTeams.forEach((t) => {
      summaries.set(t.id, {
        id: t.id,
        name: t.name,
        colorHex: t.colorHex,
        emblem: t.emblem,
        totalGold: this.teamBonusGold.get(t.id) || 0,
        totalGems: 0,
        totalTreasures: 0,
        correctAnswers: 0,
        incorrectAnswers: 0,
        memberCount: 0,
        inventoryRarities: [],
      });
    });
    this.players.forEach((p) => {
      const target = summaries.get(p.teamId) || summaries.get(activeTeams[0].id);
      if (!target) return;
      target.totalGold += p.gold;
      target.totalGems += p.gems;
      target.totalTreasures += p.treasuresCollected;
      target.correctAnswers += p.correctAnswers;
      target.incorrectAnswers += p.incorrectAnswers;
      target.memberCount += 1;
      p.discoveredRarities.forEach((r) => {
        if (!target.inventoryRarities.includes(r)) target.inventoryRarities.push(r);
      });
    });
    return Array.from(summaries.values()).sort(
      (a, b) => b.totalGold - a.totalGold || b.totalTreasures - a.totalTreasures
    );
  }

  private rollAndApplyTreasureBoxSurprise(
    holder: TreasurePlayerState,
    now: number
  ): TreasureBoxSurprise {
    const pool: TreasureBoxSurpriseType[] = ['plus_1000', 'plus_500', 'x2', 'x3', 'swap'];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const oldGold = holder.gold;

    if (picked === 'plus_1000') {
      holder.gold += 1000;
      return {
        type: 'plus_1000',
        label: '+1,000 Coins',
        coinsDelta: 1000,
        newTotalGold: holder.gold,
      };
    }
    if (picked === 'plus_500') {
      holder.gold += 500;
      return {
        type: 'plus_500',
        label: '+500 Coins',
        coinsDelta: 500,
        newTotalGold: holder.gold,
      };
    }
    if (picked === 'x2') {
      const delta = oldGold > 0 ? oldGold : 200;
      holder.gold = oldGold > 0 ? oldGold * 2 : 200;
      return {
        type: 'x2',
        label: '×2 Coins',
        coinsDelta: delta,
        newTotalGold: holder.gold,
      };
    }
    if (picked === 'x3') {
      const delta = oldGold > 0 ? oldGold * 2 : 300;
      holder.gold = oldGold > 0 ? oldGold * 3 : 300;
      return {
        type: 'x3',
        label: '×3 Coins',
        coinsDelta: delta,
        newTotalGold: holder.gold,
      };
    }

    const rivals = Array.from(this.players.values())
      .filter((p) => p.id !== holder.id && p.gold > oldGold)
      .sort((a, b) => b.gold - a.gold);

    if (rivals.length > 0) {
      const target = rivals[0];
      const targetGold = target.gold;
      holder.gold = targetGold;
      target.gold = oldGold;
      target.lastSeenAt = now;
      return {
        type: 'swap',
        label: `Swapped with ${target.displayName}!`,
        coinsDelta: targetGold - oldGold,
        newTotalGold: holder.gold,
        swappedWithPlayerName: target.displayName,
        swappedWithPlayerId: target.id,
      };
    }

    holder.gold += 750;
    return {
      type: 'swap',
      label: 'Swap Bonus · +750',
      coinsDelta: 750,
      newTotalGold: holder.gold,
    };
  }

  private spawnSharedGift(
    now: number,
    anchorYawDeg?: number,
    anchorPitchDeg?: number,
    spawnedByPlayerId?: string
  ) {
    const spawnAsTreasureBox = this.nextGiftIsTreasureBox;
    const yaw =
      typeof anchorYawDeg === 'number' && Number.isFinite(anchorYawDeg)
        ? (anchorYawDeg + 360) % 360
        : (this.lastGiftCompassYaw + 70 + Math.random() * 220) % 360;
    const pitch =
      typeof anchorPitchDeg === 'number' && Number.isFinite(anchorPitchDeg)
        ? Math.max(45, Math.min(115, anchorPitchDeg))
        : 74 + Math.random() * 14;
    this.lastGiftCompassYaw = yaw;
    this.lastGiftCompassPitch = pitch;

    if (spawnAsTreasureBox) {
      this.nextGiftIsTreasureBox = false;
      this.sharedGiftPresent = {
        id: `gift-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        toyId: TREASURE_BOX_TOY_ID,
        coinValue: 0,
        isTreasureBox: true,
        anchorYawDeg: yaw,
        anchorPitchDeg: pitch,
        spawnedAt: now,
        expiresAt: now + GIFT_MAX_CATCH_WINDOW_MS,
        status: 'active',
        wrapHits: 0,
        requiredWraps: 1,
        spawnedByPlayerId: spawnedByPlayerId || undefined,
      };
      this.addActivity({
        kind: 'discovery',
        message: 'A Treasure Box appeared!',
      });
      return;
    }

    const toy = pickWeightedGiftToy();
    const coinValue = Math.round(
      toy.minCoins + Math.random() * (toy.maxCoins - toy.minCoins)
    );
    this.sharedGiftPresent = {
      id: `gift-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      toyId: toy.id,
      coinValue,
      anchorYawDeg: yaw,
      anchorPitchDeg: pitch,
      spawnedAt: now,
      expiresAt: now + GIFT_MAX_CATCH_WINDOW_MS,
      status: 'active',
      wrapHits: 0,
      requiredWraps: toy.requiresExpensiveWrap ? 2 : 1,
      spawnedByPlayerId: spawnedByPlayerId || undefined,
    };
    this.addActivity({
      kind: 'discovery',
      message: `A ${toy.rarityLabel} ${toy.name} (${coinValue} Coins) appeared in the classroom!`,
    });
  }

  private finalizeWrappedGift(now: number): boolean {
    const present = this.sharedGiftPresent;
    if (!present || present.status !== 'wrapping') return false;
    if (now < (present.wrappingUntil || 0)) return false;

    const holderId = present.wrappingByPlayerId || '';
    const holder = this.players.get(holderId);
    const toyDef = resolveGiftToyDef(present.toyId, present.isTreasureBox);
    const wrapDef =
      GIFT_WRAP_DEFS.find((w) => w.id === present.wrappingWithWrapId) || GIFT_WRAP_DEFS[2];

    present.status = 'caught';
    present.caughtByPlayerId = holder?.id || holderId;
    present.caughtByPlayerName =
      holder?.displayName || present.wrappingByPlayerName || 'Explorer';
    present.caughtWithWrapId = wrapDef.id;
    present.caughtAt = now;

    if (present.isTreasureBox) {
      if (holder) {
        const surprise = this.rollAndApplyTreasureBoxSurprise(holder, now);
        present.treasureBoxSurprise = surprise;
        holder.xp += 120;
        holder.gems += 12;
        holder.lastSeenAt = now;
        if (!holder.discoveredRarities.includes('legendary')) {
          holder.discoveredRarities.push('legendary');
        }
        this.addActivity({
          kind: 'correct',
          message: `${holder.displayName} opened a Treasure Box: ${surprise.label}!`,
          teamId: holder.teamId,
          playerName: holder.displayName,
          goldDelta: surprise.coinsDelta,
          rarity: 'legendary',
        });
      }
      return true;
    }

    const goldRushMult = this.activeEvent?.type === 'GOLD_RUSH' ? 2 : 1;
    const totalCoinsEarned = Math.round(
      present.coinValue * (this.settings.goldMultiplier || 1) * goldRushMult
    );

    if (holder) {
      holder.gold += totalCoinsEarned;
      holder.treasuresCollected += 1;
      holder.xp += Math.max(20, Math.round(totalCoinsEarned * 0.35));
      holder.gems += toyDef.rarity === 'legendary' ? 10 : toyDef.rarity === 'epic' ? 5 : 2;
      holder.lastSeenAt = now;

      const mappedRarity: TreasureChestRarity =
        toyDef.rarity === 'legendary'
          ? 'legendary'
          : toyDef.rarity === 'epic'
          ? 'diamond'
          : toyDef.rarity === 'rare'
          ? 'golden'
          : 'wooden';
      if (!holder.discoveredRarities.includes(mappedRarity)) {
        holder.discoveredRarities.push(mappedRarity);
      }

      const msg = present.stolenFromPlayerName
        ? `${holder.displayName} STOLE a ${toyDef.rarityLabel} ${toyDef.name} from ${present.stolenFromPlayerName} (+${totalCoinsEarned} Coins)!`
        : `${holder.displayName} wrapped a ${toyDef.rarityLabel} ${toyDef.name} with ${wrapDef.name} (+${totalCoinsEarned} Coins)!`;

      this.addActivity({
        kind: 'correct',
        message: msg,
        teamId: holder.teamId,
        playerName: holder.displayName,
        goldDelta: totalCoinsEarned,
        rarity: mappedRarity,
      });
    }

    this.giftPresentsCollectedCount = (this.giftPresentsCollectedCount || 0) + 1;
    if (this.giftPresentsCollectedCount % TREASURE_BOX_EVERY_N_PRESENTS === 0) {
      this.nextGiftIsTreasureBox = true;
    }

    return true;
  }

  initOrUpdate(payload: {
    hostId?: string;
    settings?: Partial<TreasureSessionSettings>;
    questions?: TreasureQuestion[];
    treasures?: TreasureNode[];
    regenerateTreasures?: boolean;
  }): TreasureRoomPublicState {
    if (payload.hostId) this.hostId = payload.hostId;
    if (payload.settings) {
      this.settings = {
        ...this.settings,
        ...payload.settings,
        rarityMapping: {
          ...this.settings.rarityMapping,
          ...(payload.settings.rarityMapping || {}),
        },
      };
      if (this.status === 'LOBBY') {
        this.bossMaxHp = this.settings.bossMaxHp || DEFAULT_TREASURE_SETTINGS.bossMaxHp;
        this.bossHp = this.bossMaxHp;
      }
    }
    let questionsUpdated = false;
    if (Array.isArray(payload.questions) && payload.questions.length > 0) {
      this.questions = payload.questions;
      questionsUpdated = true;
    }
    if (Array.isArray(payload.treasures)) {
      const next = new Map<string, TreasureNode>();
      payload.treasures.forEach((t, idx) => {
        const q =
          this.questions.find((item) => item.id === t.questionId) ||
          pickQuestionForRarity(t.rarity, this.questions, this.settings, idx);
        next.set(t.id, {
          ...t,
          questionId: q.id,
          publicQuestion: stripAnswerFromQuestion(q),
        });
      });
      this.treasures = next;
      this.settings.totalTreasures = next.size;
    } else if (
      payload.regenerateTreasures ||
      this.treasures.size === 0 ||
      (questionsUpdated && this.status === 'LOBBY')
    ) {
      this.treasures = generateLocalTreasures(
        this.settings.totalTreasures,
        this.questions,
        this.settings
      );
    }
    return this.getPublicState();
  }

  joinOrUpdatePlayer(payload: {
    playerId?: string;
    displayName?: string;
    avatarId?: string;
    preferredTeamId?: string;
    connected?: boolean;
  }): { exists: boolean; state: TreasureRoomPublicState; player: TreasurePlayerState } {
    const now = Date.now();
    const id = String(payload.playerId || `p-${now.toString(36)}`).trim();
    const cleanName = String(payload.displayName || 'Explorer').trim().slice(0, 22) || 'Explorer';
    const existing = this.players.get(id);

    if (existing) {
      existing.displayName = cleanName;
      if (payload.avatarId) existing.avatarId = payload.avatarId;
      if (payload.preferredTeamId && this.getActiveTeams().some((t) => t.id === payload.preferredTeamId)) {
        existing.teamId = payload.preferredTeamId;
      }
      existing.connected = payload.connected !== false;
      existing.lastSeenAt = now;
      return { exists: true, state: this.getPublicState(), player: existing };
    }

    const activeTeams = this.getActiveTeams();
    let chosenTeam = activeTeams[0].id;
    if (payload.preferredTeamId && activeTeams.some((t) => t.id === payload.preferredTeamId)) {
      chosenTeam = payload.preferredTeamId;
    } else {
      const counts = new Map<string, number>();
      activeTeams.forEach((t) => counts.set(t.id, 0));
      this.players.forEach((p) => counts.set(p.teamId, (counts.get(p.teamId) || 0) + 1));
      let minCount = Infinity;
      activeTeams.forEach((t) => {
        const c = counts.get(t.id) || 0;
        if (c < minCount) {
          minCount = c;
          chosenTeam = t.id;
        }
      });
    }

    const player: TreasurePlayerState = {
      id,
      displayName: cleanName,
      avatarId: payload.avatarId || EXPLORER_AVATARS[this.players.size % EXPLORER_AVATARS.length].id,
      teamId: chosenTeam,
      gold: 0,
      gems: 0,
      xp: 0,
      treasuresCollected: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      streak: 0,
      badges: [],
      discoveredRarities: [],
      attemptsByTreasure: {},
      connected: true,
      joinedAt: now,
      lastSeenAt: now,
    };
    this.players.set(id, player);
    this.addActivity({
      kind: 'join',
      message: `${player.displayName} joined the expedition!`,
      teamId: player.teamId,
      playerName: player.displayName,
    });
    return { exists: true, state: this.getPublicState(), player };
  }

  performControl(
    action: string,
    extra?: { eventType?: TreasureSpecialEventType; playerId?: string; teamId?: string }
  ): { exists: boolean; state: TreasureRoomPublicState; report?: TreasureSessionReport } {
    const now = Date.now();
    if (action === 'start') {
      this.status = 'ACTIVE';
      this.startedAt = now;
      this.pausedAt = null;
      this.accumulatedPauseMs = 0;
      this.endedAt = null;
      this.sharedGiftPresent = null;
      this.recentGiftThrows = [];
      this.nextGiftSpawnAt =
        this.settings.huntMode === 'gift-hunt' ? now + GIFT_FIRST_SPAWN_DELAY_MS : 0;
      this.giftPresentsCollectedCount = 0;
      this.nextGiftIsTreasureBox = false;
      this.addActivity({
        kind: 'event',
        message:
          this.settings.huntMode === 'gift-hunt'
            ? 'Gift Hunt started! Scan your surroundings to spot shared presents!'
            : 'Treasure Hunt started!',
      });
    } else if (action === 'pause' && this.status === 'ACTIVE') {
      this.status = 'PAUSED';
      this.pausedAt = now;
    } else if (action === 'resume' && this.status === 'PAUSED') {
      if (this.pausedAt) {
        this.accumulatedPauseMs += Math.max(0, now - this.pausedAt);
      }
      this.pausedAt = null;
      this.status = 'ACTIVE';
    } else if (action === 'end') {
      this.status = 'ENDED';
      this.endedAt = now;
      return { exists: true, state: this.getPublicState(), report: this.buildReport() };
    } else if (action === 'reset') {
      this.status = 'LOBBY';
      this.startedAt = null;
      this.pausedAt = null;
      this.accumulatedPauseMs = 0;
      this.endedAt = null;
      this.sharedGiftPresent = null;
      this.recentGiftThrows = [];
      this.giftPresentsCollectedCount = 0;
      this.nextGiftIsTreasureBox = false;
      this.activeEvent = null;
      this.players.forEach((p) => {
        p.gold = 0;
        p.gems = 0;
        p.xp = 0;
        p.treasuresCollected = 0;
        p.correctAnswers = 0;
        p.incorrectAnswers = 0;
        p.streak = 0;
        p.badges = [];
        p.discoveredRarities = [];
        p.attemptsByTreasure = {};
      });
      this.treasures = generateLocalTreasures(
        this.settings.totalTreasures,
        this.questions,
        this.settings
      );
    } else if (action === 'remove-player' && extra?.playerId) {
      this.players.delete(extra.playerId);
    } else if (action === 'assign-team' && extra?.playerId && extra?.teamId) {
      const p = this.players.get(extra.playerId);
      if (p) p.teamId = extra.teamId;
    } else if (action === 'auto-balance-teams' || action === 'shuffle-teams') {
      const teams = this.getActiveTeams();
      const arr = Array.from(this.players.values());
      if (action === 'shuffle-teams') arr.sort(() => Math.random() - 0.5);
      arr.forEach((p, idx) => {
        p.teamId = teams[idx % teams.length].id;
      });
    } else if (action === 'trigger-event' && extra?.eventType) {
      if (extra.eventType === 'GOLD_RUSH') {
        this.activeEvent = {
          type: 'GOLD_RUSH',
          title: '2X GOLD RUSH!',
          subtitle: 'All rewards are doubled for 45 seconds!',
          startedAt: now,
          expiresAt: now + 45_000,
        };
      }
    }
    return { exists: true, state: this.getPublicState() };
  }

  triggerGiftSpawn(payload: {
    playerId?: string;
    anchorYawDeg?: number;
    anchorPitchDeg?: number;
  }) {
    const now = Date.now();
    if (this.status !== 'ACTIVE') return { ok: false, state: this.getPublicState() };
    this.tick(now);
    if (!this.sharedGiftPresent) {
      this.spawnSharedGift(now, payload.anchorYawDeg, payload.anchorPitchDeg, payload.playerId);
    }
    return { ok: true, present: this.sharedGiftPresent, state: this.getPublicState() };
  }

  submitGiftQuestion(payload: {
    playerId?: string;
    questionId?: string;
    answer?: string;
  }): GiftQuestionServerResult {
    const now = Date.now();
    if (this.status !== 'ACTIVE') {
      return { ok: false, error: 'Session is not currently active.' };
    }
    const player = this.players.get(String(payload.playerId || '').trim());
    if (!player) return { ok: false, error: 'Player profile not found in this session.' };

    const pool = this.questions.length > 0 ? this.questions : STARTER_TREASURE_QUESTIONS;
    const question =
      pool.find((q) => q.id === String(payload.questionId || '').trim()) || pool[0];
    player.lastSeenAt = now;

    const isCorrect = evaluateQuestionAnswerLocal(question, String(payload.answer || ''));
    if (!isCorrect) {
      player.incorrectAnswers += 1;
      player.streak = 0;
      return {
        ok: true,
        correct: false,
        correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
        explanation: question.explanation,
        state: this.getPublicState(),
      };
    }

    player.correctAnswers += 1;
    player.streak += 1;
    player.xp += 15;
    return {
      ok: true,
      correct: true,
      correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
      explanation: question.explanation,
      state: this.getPublicState(),
    };
  }

  recordGiftThrow(payload: {
    playerId?: string;
    presentId?: string;
    wrapId?: GiftWrapId;
  }): GiftThrowServerResult {
    const now = Date.now();
    if (this.status !== 'ACTIVE') {
      return { ok: false, error: 'Session is not currently active.' };
    }
    const player = this.players.get(String(payload.playerId || '').trim());
    if (!player) return { ok: false, error: 'Player profile not found in this session.' };

    const present = this.sharedGiftPresent;
    if (!present || (payload.presentId && present.id !== payload.presentId)) {
      return {
        ok: false,
        error: 'This present has already disappeared!',
        state: this.getPublicState(),
      };
    }
    if (present.status === 'caught') {
      return {
        ok: false,
        alreadyCaughtBy: present.caughtByPlayerName || 'another player',
        error: `${present.caughtByPlayerName || 'Another player'} already wrapped this present!`,
        state: this.getPublicState(),
      };
    }

    const toyDef = resolveGiftToyDef(present.toyId, present.isTreasureBox);
    const wrapDef = GIFT_WRAP_DEFS.find((w) => w.id === payload.wrapId) || GIFT_WRAP_DEFS[2];
    const avatarEmoji = EXPLORER_AVATARS.find((a) => a.id === player.avatarId)?.emoji || '🧭';
    const goldRushMult = this.activeEvent?.type === 'GOLD_RUSH' ? 2 : 1;
    const totalCoinsEarned = present.isTreasureBox
      ? 0
      : Math.round(
          present.coinValue * (this.settings.goldMultiplier || 1) * goldRushMult
        );

    // CONTESTED STEAL PATH: Another player throws a wrap while someone is wrapping -> STEAL IT!
    if (present.status === 'wrapping') {
      if (present.wrappingByPlayerId === player.id) {
        return {
          ok: true,
          outcome: 'wrapping',
          wrappingUntil: present.wrappingUntil,
          coinsEarned: totalCoinsEarned,
          toyName: toyDef.name,
          wrapId: wrapDef.id,
          state: this.getPublicState(),
        };
      }

      const stolenFromName = present.wrappingByPlayerName || 'another player';
      present.wrappingByPlayerId = player.id;
      present.wrappingByPlayerName = player.displayName;
      present.wrappingWithWrapId = wrapDef.id;
      present.stolenFromPlayerName = stolenFromName;
      present.stealCount = (present.stealCount || 0) + 1;
      present.wrappingUntil = now + GIFT_STEAL_EXTEND_MS;
      player.lastSeenAt = now;

      const stealEvent: SharedGiftThrowEvent = {
        throwId: `throw-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        presentId: present.id,
        playerId: player.id,
        playerName: player.displayName,
        playerAvatarEmoji: avatarEmoji,
        wrapId: wrapDef.id,
        outcome: 'stolen',
        stolenFromPlayerName: stolenFromName,
        coinsEarned: totalCoinsEarned,
        ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
        createdAt: now,
      };
      this.recentGiftThrows = [...this.recentGiftThrows.slice(-11), stealEvent];

      return {
        ok: true,
        outcome: 'stolen',
        stolenFromPlayerName: stolenFromName,
        wrappingUntil: present.wrappingUntil,
        coinsEarned: totalCoinsEarned,
        toyName: toyDef.name,
        wrapId: wrapDef.id,
        ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
        throwEvent: stealEvent,
        state: this.getPublicState(),
      };
    }

    const requiredWraps = present.isTreasureBox
      ? 1
      : present.requiredWraps ?? (toyDef.requiresExpensiveWrap ? 2 : 1);
    const wrapPower = wrapDef.tier === 'expensive' ? 2 : 1;
    const nextHits = (present.wrapHits || 0) + wrapPower;
    present.wrapHits = nextHits;
    present.requiredWraps = requiredWraps;

    if (nextHits < requiredWraps) {
      const hitEvent: SharedGiftThrowEvent = {
        throwId: `throw-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        presentId: present.id,
        playerId: player.id,
        playerName: player.displayName,
        playerAvatarEmoji: avatarEmoji,
        wrapId: wrapDef.id,
        outcome: 'hit',
        wrapHits: nextHits,
        requiredWraps,
        createdAt: now,
      };
      this.recentGiftThrows = [...this.recentGiftThrows.slice(-11), hitEvent];
      player.lastSeenAt = now;
      return {
        ok: true,
        outcome: 'hit',
        wrapHits: nextHits,
        requiredWraps,
        toyName: toyDef.name,
        wrapId: wrapDef.id,
        throwEvent: hitEvent,
        state: this.getPublicState(),
      };
    }

    const activeHumans = Array.from(this.players.values()).filter((p) => !p.isBot).length;
    const wrapWindowMs = present.isTreasureBox
      ? 950
      : activeHumans > 1
      ? GIFT_WRAPPING_STEAL_WINDOW_MS
      : GIFT_SOLO_WRAPPING_WINDOW_MS;

    present.status = 'wrapping';
    present.wrappingByPlayerId = player.id;
    present.wrappingByPlayerName = player.displayName;
    present.wrappingWithWrapId = wrapDef.id;
    present.wrappingUntil = now + wrapWindowMs;
    present.stolenFromPlayerName = undefined;
    present.stealCount = 0;
    player.lastSeenAt = now;

    const wrapEvent: SharedGiftThrowEvent = {
      throwId: `throw-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      presentId: present.id,
      playerId: player.id,
      playerName: player.displayName,
      playerAvatarEmoji: avatarEmoji,
      wrapId: wrapDef.id,
      outcome: 'wrapping',
      coinsEarned: totalCoinsEarned,
      ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
      createdAt: now,
    };
    this.recentGiftThrows = [...this.recentGiftThrows.slice(-11), wrapEvent];

    return {
      ok: true,
      outcome: 'wrapping',
      wrappingUntil: present.wrappingUntil,
      coinsEarned: totalCoinsEarned,
      toyName: toyDef.name,
      wrapId: wrapDef.id,
      ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
      throwEvent: wrapEvent,
      state: this.getPublicState(),
    };
  }

  submitAnswer(payload: {
    playerId?: string;
    treasureId?: string;
    answer?: string;
    attemptKey?: string;
  }): SubmitAnswerServerResult {
    const now = Date.now();
    if (this.status !== 'ACTIVE') {
      return { ok: false, error: 'Session is not currently active.' };
    }
    const player = this.players.get(String(payload.playerId || '').trim());
    const node = this.treasures.get(String(payload.treasureId || '').trim());
    if (!player || !node) {
      return { ok: false, error: 'Treasure or explorer not found.' };
    }
    const question =
      this.questions.find((q) => q.id === node.questionId) || STARTER_TREASURE_QUESTIONS[0];
    const isCorrect = evaluateQuestionAnswerLocal(question, String(payload.answer || ''));
    player.attemptsByTreasure[node.id] = (player.attemptsByTreasure[node.id] || 0) + 1;
    player.lastSeenAt = now;

    if (!isCorrect) {
      player.incorrectAnswers += 1;
      player.streak = 0;
      return {
        ok: true,
        correct: false,
        correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
        explanation: question.explanation,
        state: this.getPublicState(),
      };
    }

    const goldEarned = Math.round(node.rewardGold * (this.settings.goldMultiplier || 1));
    player.gold += goldEarned;
    player.gems += node.gemReward;
    player.xp += node.xpReward;
    player.treasuresCollected += 1;
    player.correctAnswers += 1;
    player.streak += 1;
    if (!node.collectedByPlayerIds.includes(player.id)) {
      node.collectedByPlayerIds.push(player.id);
    }
    if (!node.collectedByTeamIds.includes(player.teamId)) {
      node.collectedByTeamIds.push(player.teamId);
    }
    if (!node.multiTeamCollectible) {
      node.status = 'collected';
    }
    this.addActivity({
      kind: 'correct',
      message: `${player.displayName} unlocked ${node.label} (+${goldEarned} Gold)!`,
      teamId: player.teamId,
      playerName: player.displayName,
      goldDelta: goldEarned,
      rarity: node.rarity,
    });
    return {
      ok: true,
      correct: true,
      goldEarned,
      gemsEarned: node.gemReward,
      xpEarned: node.xpReward,
      correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
      explanation: question.explanation,
      state: this.getPublicState(),
    };
  }

  tick(now = Date.now()): { changed: boolean; endedNow: boolean } {
    let changed = false;
    let endedNow = false;
    if (this.status !== 'ACTIVE') return { changed: false, endedNow: false };

    if (this.activeEvent && now >= this.activeEvent.expiresAt) {
      this.activeEvent = null;
      changed = true;
    }

    const rem = computeLiveRemainingSec(this.getPublicState(), now);
    if (rem <= 0) {
      this.status = 'ENDED';
      this.endedAt = now;
      changed = true;
      endedNow = true;
      return { changed, endedNow };
    }

    if (this.settings.huntMode === 'gift-hunt') {
      if (this.sharedGiftPresent) {
        if (this.sharedGiftPresent.status === 'wrapping') {
          if (this.finalizeWrappedGift(now)) {
            changed = true;
          }
        } else if (
          this.sharedGiftPresent.status === 'active' &&
          now >= this.sharedGiftPresent.expiresAt
        ) {
          this.sharedGiftPresent = null;
          this.nextGiftSpawnAt = now + GIFT_AUTO_SPAWN_DELAY_MS;
          changed = true;
        } else if (
          this.sharedGiftPresent.status === 'caught' &&
          now >= (this.sharedGiftPresent.caughtAt || now) + GIFT_POST_CATCH_DISPLAY_MS
        ) {
          this.sharedGiftPresent = null;
          this.nextGiftSpawnAt = now + GIFT_AUTO_SPAWN_DELAY_MS;
          changed = true;
        }
      } else {
        if (!this.nextGiftSpawnAt) {
          this.nextGiftSpawnAt = now + GIFT_FIRST_SPAWN_DELAY_MS;
        } else if (now >= this.nextGiftSpawnAt) {
          this.spawnSharedGift(now);
          changed = true;
        }
      }
    }

    return { changed, endedNow };
  }

  getPublicState(): TreasureRoomPublicState {
    const now = Date.now();
    const base: TreasureRoomPublicState = {
      roomCode: this.roomCode,
      hostId: this.hostId,
      status: this.status,
      createdAt: this.createdAt,
      startedAt: this.startedAt,
      pausedAt: this.pausedAt,
      accumulatedPauseMs: this.accumulatedPauseMs,
      endedAt: this.endedAt,
      remainingSec: this.settings.durationSec,
      settings: this.settings,
      teams: this.computeTeams(),
      players: Array.from(this.players.values()).sort(
        (a, b) => b.gold - a.gold || b.treasuresCollected - a.treasuresCollected
      ),
      treasures: Array.from(this.treasures.values()),
      publicQuestions: this.questions.map(stripAnswerFromQuestion),
      activities: this.activities,
      bossHp: this.bossHp,
      bossMaxHp: this.bossMaxHp,
      bossDefeated: this.bossDefeated,
      activeEvent: this.activeEvent,
      sharedGiftPresent: this.sharedGiftPresent,
      recentGiftThrows: this.recentGiftThrows,
    };
    base.remainingSec = computeLiveRemainingSec(base, now);
    return base;
  }

  buildReport(): TreasureSessionReport {
    const state = this.getPublicState();
    const players = state.players;
    const totalCorrect = players.reduce((s, p) => s + p.correctAnswers, 0);
    const totalIncorrect = players.reduce((s, p) => s + p.incorrectAnswers, 0);
    const teamsById = new Map(state.teams.map((t) => [t.id, t]));
    const winningTeam = state.teams[0];
    const bestPlayer = players[0];
    const mostAccurateTeam =
      [...state.teams].sort((a, b) => {
        const accA = a.correctAnswers / Math.max(1, a.correctAnswers + a.incorrectAnswers);
        const accB = b.correctAnswers / Math.max(1, b.correctAnswers + b.incorrectAnswers);
        return accB - accA;
      })[0] || winningTeam;
    const mostTreasuresTeam =
      [...state.teams].sort((a, b) => b.totalTreasures - a.totalTreasures)[0] || winningTeam;
    const durationPlayedSec = this.startedAt
      ? Math.max(
          1,
          Math.round(
            ((this.endedAt || Date.now()) - this.startedAt - (this.accumulatedPauseMs || 0)) / 1000
          )
        )
      : this.settings.durationSec;

    return {
      sessionId: `${this.roomCode}-${this.createdAt}`,
      roomCode: this.roomCode,
      sessionName: this.settings.sessionName,
      mode: this.settings.mode,
      completedAt: Date.now(),
      durationPlayedSec,
      winningTeamName: winningTeam?.name || 'Explorers',
      winningTeamColor: winningTeam?.colorHex || '#F59E0B',
      totalGoldCollected: players.reduce((s, p) => s + p.gold, 0),
      totalTreasuresDiscovered: players.reduce((s, p) => s + p.treasuresCollected, 0),
      totalCorrectAnswers: totalCorrect,
      totalIncorrectAnswers: totalIncorrect,
      bossDefeated: this.bossDefeated,
      bestExplorerName: bestPlayer?.displayName || 'Explorer',
      bestExplorerGold: bestPlayer?.gold || 0,
      mostAccurateTeamName: mostAccurateTeam?.name || 'Explorers',
      mostTreasuresTeamName: mostTreasuresTeam?.name || 'Explorers',
      teams: state.teams,
      players: players.map((p) => {
        const totalAtt = p.correctAnswers + p.incorrectAnswers;
        return {
          id: p.id,
          displayName: p.displayName,
          teamName: teamsById.get(p.teamId)?.name || 'Explorers',
          gold: p.gold,
          gems: p.gems,
          xp: p.xp,
          treasuresCollected: p.treasuresCollected,
          correctAnswers: p.correctAnswers,
          incorrectAnswers: p.incorrectAnswers,
          accuracyPct: totalAtt > 0 ? Math.round((p.correctAnswers / totalAtt) * 100) : 100,
          badges: p.badges,
        };
      }),
      settingsSnapshot: { ...this.settings },
    };
  }
}
