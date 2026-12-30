import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  ensureServerQuotaChecked,
  isFirestoreQuotaError,
  markFirestoreQuotaExhausted,
  safeFirestoreWrite,
} from './firebase';
import { ViewState } from '../types';

import whatsMissingBanner from '../assets/images/flashcard_whats_missing_1797184503485.jpg';
import hamsterCombatBanner from '../assets/images/hamster_combat_card_1796549898053.jpg';
import memoryGridBanner from '../assets/images/memory_grid_banner_1796450348511.jpg';
import hamscanBanner from '../assets/images/hamscan_classroom_banner_1796363160201.jpg';
import londonSunsetBanner from '../assets/images/london_sunset_backdrop_1797190622761.jpg';
import rollerCoasterBanner from '../assets/images/roller_coaster_3d_banner_1796318211281.jpg';
import bubblePopBanner from '../assets/images/bubble_pop_3d_banner_1796147076803.jpg';
import sharkAttackBanner from '../assets/images/shark_attack_banner_1795638231567.jpg';

export type WhatsNewCategory = 'new-game' | 'improvement' | 'announcement';

export interface WhatsNewItem {
  id: string;
  title: string;
  summary: string;
  category: WhatsNewCategory;
  highlights: string[];
  imagePresetId?: string;
  imageUrl?: string;
  targetView?: ViewState;
  ctaLabel?: string;
  isPinned?: boolean;
  publishedAt: number;
  updatedAt: number;
  authorUid?: string;
  isBuiltIn?: boolean;
}

export interface WhatsNewDraftInput {
  id?: string;
  title: string;
  summary: string;
  category: WhatsNewCategory;
  highlights: string[];
  imagePresetId?: string;
  imageUrl?: string;
  targetView?: ViewState | '';
  ctaLabel?: string;
  isPinned?: boolean;
  publishedAt?: number;
}

export interface BannerPresetOption {
  id: string;
  label: string;
  src: string;
}

export const WHATS_NEW_BANNER_PRESETS: BannerPresetOption[] = [
  { id: 'whats-missing', label: "What's Missing", src: whatsMissingBanner },
  { id: 'hamster-combat', label: 'Hamster Combat', src: hamsterCombatBanner },
  { id: 'memory-grid', label: 'Memory Grid', src: memoryGridBanner },
  { id: 'hamscan', label: 'HamScan AR', src: hamscanBanner },
  { id: 'london-sunset', label: 'London Sunset', src: londonSunsetBanner },
  { id: 'roller-coaster', label: 'Roller Coaster 3D', src: rollerCoasterBanner },
  { id: 'bubble-pop', label: 'Bubble Pop 3D', src: bubblePopBanner },
  { id: 'shark-attack', label: 'Shark Attack', src: sharkAttackBanner },
];

export const WHATS_NEW_DESTINATION_OPTIONS: Array<{ value: ViewState | ''; label: string }> = [
  { value: '', label: 'No launch button' },
  { value: 'flashcards-match', label: "Flashcard Games (What's Missing / Memory Grid)" },
  { value: 'sumo', label: 'Hamster Combat 3D' },
  { value: 'push-wars', label: 'Push Wars 3D' },
  { value: 'phao-dat', label: 'Pháo Đất Challenge' },
  { value: 'nem-con', label: 'Ném Còn – Con Ball Throwing' },
  { value: 'family-house', label: 'Where Is Everyone in the House?' },
  { value: 'hamscan', label: 'HamScan Classroom AR' },
  { value: 'ai-3d-character-studio', label: 'AI 3D Character Studio' },
  { value: 'my-slides', label: 'My Slides' },
  { value: 'homework', label: 'Homework Hub' },
  { value: 'class-rewards', label: 'Class Rewards' },
  { value: 'roller-coaster-quiz', label: 'Roller Coaster 3D Quiz' },
  { value: 'bubble-pop', label: 'Bubble Pop 3D' },
  { value: 'mystery-box', label: 'Mystery Box' },
  { value: 'public-dashboard', label: 'Community Games' },
  { value: 'games', label: 'My Games Library' },
];

export const WHATS_NEW_CATEGORY_LABELS: Record<WhatsNewCategory, string> = {
  'new-game': 'New Game',
  improvement: 'Improvement',
  announcement: 'Announcement',
};

export const BUILT_IN_WHATS_NEW_UPDATES: WhatsNewItem[] = [
  {
    id: 'builtin-whats-missing-smartboard-2026',
    title: "What's Missing? Smartboard Edition",
    summary:
      'Play our refreshed London Sunset vocabulary memory game with auto-sizing flashcards, a smooth glowing timer line, and live display toggles.',
    category: 'new-game',
    highlights: [
      'Cards automatically resize to fill any classroom display for 2 to 12 cards',
      'Live Display switcher next to sound: Words, Pictures, or Both',
      'Upgraded horizontal timer line with 10s–60s pop-up and synced countdown music',
      'One-tap right-side card flip reveal with instant Team 1 / Team 2 scoring',
    ],
    imagePresetId: 'whats-missing',
    targetView: 'flashcards-match',
    ctaLabel: 'Try It',
    isPinned: true,
    publishedAt: Date.UTC(2026, 11, 14, 7, 0, 0),
    updatedAt: Date.UTC(2026, 11, 14, 7, 0, 0),
    isBuiltIn: true,
  },
  {
    id: 'builtin-hamster-english-3d-2026',
    title: 'Hamster English 3D Character & Combat Pack',
    summary:
      'Hamster English arrives with 49 full-body animations across the 3D Character Library, Hamster Combat battles, and classroom mascots.',
    category: 'new-game',
    highlights: [
      'Playable fighter in single-player and multiplayer Hamster Combat arenas',
      'Dance, cheer, celebrate, and emote clips available in 3D Character Studio',
      'Toggleable bottom-left classroom mascot with one-click X / + controls',
    ],
    imagePresetId: 'hamster-combat',
    targetView: 'sumo',
    ctaLabel: 'Play Combat',
    isPinned: false,
    publishedAt: Date.UTC(2026, 11, 12, 10, 0, 0),
    updatedAt: Date.UTC(2026, 11, 12, 10, 0, 0),
    isBuiltIn: true,
  },
  {
    id: 'builtin-flashcard-suite-upgrade-2026',
    title: 'Unified Smart Board Flashcard Games',
    summary:
      'Memory Grid styling, team selection, customizable game timers, and question counts now power your entire flashcard arcade.',
    category: 'improvement',
    highlights: [
      'Switch seamlessly between Classic Flip, Memory Grid, Reveal & Guess, and Speed Match',
      'Tap any card during study time for instant English audio pronunciation',
      'Customize teams, rounds, and study timers directly from the game header',
    ],
    imagePresetId: 'memory-grid',
    targetView: 'flashcards-match',
    ctaLabel: 'Open Arcade',
    isPinned: false,
    publishedAt: Date.UTC(2026, 11, 9, 9, 0, 0),
    updatedAt: Date.UTC(2026, 11, 9, 9, 0, 0),
    isBuiltIn: true,
  },
  {
    id: 'builtin-hamscan-classroom-2026',
    title: 'HamScan Paper-Card Classroom Polling',
    summary:
      'Run zero-device interactive ESL quizzes by scanning student answer cards with your classroom webcam or mobile camera.',
    category: 'announcement',
    highlights: [
      'No student tablets required—scan printed A/B/C/D cards in seconds',
      'Real-time class accuracy breakdown and automatic Class Rewards points',
      'Pairs with any custom deck or AI-generated lesson quiz',
    ],
    imagePresetId: 'hamscan',
    targetView: 'hamscan',
    ctaLabel: 'Open HamScan',
    isPinned: false,
    publishedAt: Date.UTC(2026, 11, 5, 8, 30, 0),
    updatedAt: Date.UTC(2026, 11, 5, 8, 30, 0),
    isBuiltIn: true,
  },
];

const APP_UPDATES_COLLECTION = 'appUpdates';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function resolveBannerImageSrc(item: Pick<WhatsNewItem, 'imagePresetId' | 'imageUrl'>): string {
  const custom = (item.imageUrl || '').trim();
  if (custom && (/^https:\/\//i.test(custom) || custom.startsWith('/assets/'))) {
    return custom;
  }
  if (item.imagePresetId) {
    const preset = WHATS_NEW_BANNER_PRESETS.find((p) => p.id === item.imagePresetId);
    if (preset) return preset.src;
  }
  return whatsMissingBanner;
}

export function isValidCustomImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  return /^https:\/\/[^\s]+$/i.test(trimmed) || /^\/assets\/[^\s]+$/.test(trimmed);
}

function normalizeRemoteUpdate(raw: any): WhatsNewItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const title = String(raw.title || '').trim();
  const summary = String(raw.summary || '').trim();
  const category = String(raw.category || '') as WhatsNewCategory;
  if (!VALID_ID_RE.test(id) || !title || !summary) return null;
  if (!['new-game', 'improvement', 'announcement'].includes(category)) return null;

  const highlights = Array.isArray(raw.highlights)
    ? raw.highlights
        .map((h: unknown) => String(h || '').trim().slice(0, 160))
        .filter(Boolean)
        .slice(0, 6)
    : [];

  return {
    id,
    title: title.slice(0, 120),
    summary: summary.slice(0, 320),
    category,
    highlights,
    imagePresetId: raw.imagePresetId ? String(raw.imagePresetId).slice(0, 64) : undefined,
    imageUrl: raw.imageUrl && isValidCustomImageUrl(String(raw.imageUrl)) ? String(raw.imageUrl).trim() : undefined,
    targetView: raw.targetView ? (String(raw.targetView).slice(0, 64) as ViewState) : undefined,
    ctaLabel: raw.ctaLabel ? String(raw.ctaLabel).slice(0, 32) : undefined,
    isPinned: Boolean(raw.isPinned),
    publishedAt: Number(raw.publishedAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Number(raw.publishedAt) || Date.now(),
    authorUid: raw.authorUid ? String(raw.authorUid).slice(0, 128) : undefined,
    isBuiltIn: false,
  };
}

export function mergeAndSortUpdates(liveUpdates: WhatsNewItem[]): WhatsNewItem[] {
  const byId = new Map<string, WhatsNewItem>();
  BUILT_IN_WHATS_NEW_UPDATES.forEach((item) => byId.set(item.id, item));
  liveUpdates.forEach((item) => byId.set(item.id, { ...item, isBuiltIn: false }));

  return Array.from(byId.values()).sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    return b.publishedAt - a.publishedAt;
  });
}

export async function fetchWhatsNewUpdates(): Promise<WhatsNewItem[]> {
  const collected = new Map<string, WhatsNewItem>();

  // 1. Load server fallback cache (fast local Express read, works even during Firestore quota cooldown)
  try {
    const resp = await fetch('/api/whats-new');
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.updates)) {
        data.updates.forEach((raw: any) => {
          const item = normalizeRemoteUpdate(raw);
          if (item) collected.set(item.id, item);
        });
      }
    }
  } catch {
    // Non-blocking fallback
  }

  // 2. Load bounded one-time query from Firestore `appUpdates` if quota is available
  try {
    const quotaExhausted = await ensureServerQuotaChecked();
    if (!quotaExhausted) {
      const q = query(
        collection(db, APP_UPDATES_COLLECTION),
        orderBy('publishedAt', 'desc'),
        limit(25)
      );
      const snap = await getDocs(q);
      snap.forEach((docSnap) => {
        const item = normalizeRemoteUpdate({ id: docSnap.id, ...docSnap.data() });
        if (item) collected.set(item.id, item);
      });
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      markFirestoreQuotaExhausted(err);
    } else {
      logFirestoreError(err, OperationType.LIST, APP_UPDATES_COLLECTION);
    }
  }

  return mergeAndSortUpdates(Array.from(collected.values()));
}

export async function saveAdminWhatsNewUpdate(
  draft: WhatsNewDraftInput
): Promise<{ ok: boolean; item?: WhatsNewItem; error?: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    return { ok: false, error: 'Please sign in with your Admin Google account to post updates.' };
  }

  const title = draft.title.trim().slice(0, 120);
  const summary = draft.summary.trim().slice(0, 320);
  if (!title) return { ok: false, error: 'Title is required.' };
  if (!summary) return { ok: false, error: 'Summary is required.' };

  const customUrl = (draft.imageUrl || '').trim();
  if (customUrl && !isValidCustomImageUrl(customUrl)) {
    return {
      ok: false,
      error: 'Preview image URL must start with https:// (or choose a built-in banner).',
    };
  }

  const isEdit = Boolean(draft.id && VALID_ID_RE.test(draft.id));
  const id = isEdit
    ? String(draft.id)
    : `upd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const now = Date.now();
  const highlights = draft.highlights
    .map((h) => h.trim().slice(0, 160))
    .filter(Boolean)
    .slice(0, 6);

  const payload: Record<string, any> = {
    id,
    title,
    summary,
    category: draft.category,
    highlights,
    isPinned: Boolean(draft.isPinned),
    publishedAt: draft.publishedAt && draft.publishedAt > 0 ? draft.publishedAt : now,
    updatedAt: now,
    authorUid: currentUser.uid,
  };

  if (draft.imagePresetId) {
    payload.imagePresetId = draft.imagePresetId.trim().slice(0, 64);
  }
  if (customUrl) {
    payload.imageUrl = customUrl.slice(0, 500);
  }
  if (draft.targetView) {
    payload.targetView = String(draft.targetView).trim().slice(0, 64);
  }
  if (draft.ctaLabel && draft.ctaLabel.trim()) {
    payload.ctaLabel = draft.ctaLabel.trim().slice(0, 32);
  }

  let firestoreSaved = false;
  let serverSaved = false;
  let lastError = '';

  // 1. Write to Firestore with strict blueprint-conforming payload
  const docPath = `${APP_UPDATES_COLLECTION}/${id}`;
  const fsRes = await safeFirestoreWrite(async () => {
    await setDoc(doc(db, APP_UPDATES_COLLECTION, id), payload, { merge: false });
  });
  if (fsRes.ok) {
    firestoreSaved = true;
  } else if (!fsRes.quotaExhausted && fsRes.error) {
    logFirestoreError(fsRes.error, isEdit ? OperationType.UPDATE : OperationType.CREATE, docPath);
    lastError = 'Could not save to cloud database.';
  }

  // 2. Mirror to server cache using verified Firebase ID token
  try {
    const idToken = await currentUser.getIdToken();
    const resp = await fetch('/api/whats-new', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    if (resp.ok) {
      serverSaved = true;
    } else if (!firestoreSaved) {
      const errData = await resp.json().catch(() => null);
      lastError = errData?.error || lastError || 'Failed to save update.';
    }
  } catch {
    // Server mirror optional if Firestore succeeded
  }

  if (!firestoreSaved && !serverSaved) {
    return { ok: false, error: lastError || 'Failed to publish update. Please try again.' };
  }

  const normalized = normalizeRemoteUpdate(payload);
  return { ok: true, item: normalized || undefined };
}

export async function deleteAdminWhatsNewUpdate(
  updateId: string
): Promise<{ ok: boolean; error?: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.isAnonymous) {
    return { ok: false, error: 'Admin sign-in is required to delete updates.' };
  }
  if (!VALID_ID_RE.test(updateId)) {
    return { ok: false, error: 'Invalid update ID.' };
  }

  let firestoreDeleted = false;
  let serverDeleted = false;

  const docPath = `${APP_UPDATES_COLLECTION}/${updateId}`;
  const fsRes = await safeFirestoreWrite(async () => {
    await deleteDoc(doc(db, APP_UPDATES_COLLECTION, updateId));
  });
  if (fsRes.ok) {
    firestoreDeleted = true;
  } else if (!fsRes.quotaExhausted && fsRes.error) {
    logFirestoreError(fsRes.error, OperationType.DELETE, docPath);
  }

  try {
    const idToken = await currentUser.getIdToken();
    const resp = await fetch(`/api/whats-new/${encodeURIComponent(updateId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (resp.ok) {
      serverDeleted = true;
    }
  } catch {
    // Ignore if Firestore succeeded
  }

  if (!firestoreDeleted && !serverDeleted) {
    return { ok: false, error: 'Could not delete update. Please check your admin permissions.' };
  }

  return { ok: true };
}

// Per-user localStorage unread read-ID tracking (zero Firestore write cost per open)
function getReadStorageKey(uid?: string | null): string {
  return `hamster_whats_new_read_v1_${uid ? uid.slice(0, 64) : 'guest'}`;
}

export function loadReadUpdateIds(uid?: string | null): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(getReadStorageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.map(String));
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

export function saveReadUpdateIds(uid: string | null | undefined, ids: Iterable<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const deduped = Array.from(new Set(Array.from(ids).map(String))).slice(-100);
    window.localStorage.setItem(getReadStorageKey(uid), JSON.stringify(deduped));
  } catch {
    // Ignore storage write errors
  }
}
