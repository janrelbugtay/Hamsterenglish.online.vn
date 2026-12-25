import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import { db, isFirestoreQuotaExhausted, safeFirestoreWrite } from "../lib/firebase";
import {
  HammyAuditEntry,
  HammyConversation,
  HammyPreferences,
  HammyTaskContext,
} from "./types";

const CONV_STORAGE_PREFIX = "hammy_ai_convs_v1_";
const PREF_STORAGE_PREFIX = "hammy_ai_prefs_v1_";
const TASK_STORAGE_PREFIX = "hammy_ai_task_ctx_v1_";
const AUDIT_STORAGE_PREFIX = "hammy_ai_audit_v1_";

export const DEFAULT_HAMMY_PREFERENCES: HammyPreferences = {
  language: "auto",
  defaultLevel: "Cambridge Movers (A1-A2)",
  favoriteEngine: "sumo",
  autoSpeakReplies: false,
  liveVoiceName: "Puck",
};

function sanitizeForStorage<T>(value: T): T {
  // Strip undefined & oversized data URLs so Firestore/localStorage stays lightweight
  return JSON.parse(
    JSON.stringify(value, (key, val) => {
      if (key === "dataBase64") return undefined;
      if (key === "previewUrl" && typeof val === "string" && val.length > 4000) return undefined;
      return val;
    })
  );
}

// ============================================================================
// PREFERENCES
// ============================================================================

export function loadLocalPreferences(uid: string): HammyPreferences {
  try {
    const raw = localStorage.getItem(`${PREF_STORAGE_PREFIX}${uid}`);
    if (raw) {
      return { ...DEFAULT_HAMMY_PREFERENCES, ...JSON.parse(raw) };
    }
  } catch {}
  return { ...DEFAULT_HAMMY_PREFERENCES };
}

export async function loadHammyPreferences(uid: string): Promise<HammyPreferences> {
  const local = loadLocalPreferences(uid);
  if (!uid || isFirestoreQuotaExhausted()) return local;
  try {
    const snap = await getDoc(doc(db, "users", uid, "hammyMeta", "preferences"));
    if (snap.exists()) {
      const merged = { ...DEFAULT_HAMMY_PREFERENCES, ...local, ...(snap.data() as any) };
      try {
        localStorage.setItem(`${PREF_STORAGE_PREFIX}${uid}`, JSON.stringify(merged));
      } catch {}
      return merged;
    }
  } catch {}
  return local;
}

export async function saveHammyPreferences(uid: string, prefs: HammyPreferences): Promise<void> {
  if (!uid) return;
  try {
    localStorage.setItem(`${PREF_STORAGE_PREFIX}${uid}`, JSON.stringify(prefs));
  } catch {}
  if (isFirestoreQuotaExhausted()) return;
  await safeFirestoreWrite(() =>
    setDoc(
      doc(db, "users", uid, "hammyMeta", "preferences"),
      { ...prefs, updatedAt: Date.now() },
      { merge: true }
    )
  );
}

// ============================================================================
// ACTIVE TASK CONTEXT
// ============================================================================

export function loadLocalTaskContext(uid: string): HammyTaskContext {
  try {
    const raw = localStorage.getItem(`${TASK_STORAGE_PREFIX}${uid}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

export function saveLocalTaskContext(uid: string, ctx: HammyTaskContext): void {
  if (!uid) return;
  try {
    localStorage.setItem(`${TASK_STORAGE_PREFIX}${uid}`, JSON.stringify(sanitizeForStorage(ctx)));
  } catch {}
}

// ============================================================================
// CONVERSATIONS
// ============================================================================

export function loadLocalConversations(uid: string): HammyConversation[] {
  try {
    const raw = localStorage.getItem(`${CONV_STORAGE_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function saveLocalConversations(uid: string, convs: HammyConversation[]): void {
  try {
    const trimmed = convs.slice(0, 20).map((c) => ({
      ...c,
      messages: c.messages.slice(-40),
    }));
    localStorage.setItem(`${CONV_STORAGE_PREFIX}${uid}`, JSON.stringify(sanitizeForStorage(trimmed)));
  } catch {}
}

export async function loadHammyConversations(uid: string): Promise<HammyConversation[]> {
  const local = loadLocalConversations(uid);
  if (!uid || isFirestoreQuotaExhausted()) return local;

  try {
    const snap = await getDocs(
      query(collection(db, "users", uid, "hammyConversations"), orderBy("updatedAt", "desc"), limit(15))
    );
    const remote: HammyConversation[] = [];
    snap.forEach((d) => {
      const data = d.data() as any;
      if (data && Array.isArray(data.messages)) {
        remote.push({
          id: d.id,
          title: String(data.title || "Conversation"),
          createdAt: Number(data.createdAt) || Date.now(),
          updatedAt: Number(data.updatedAt) || Date.now(),
          messages: data.messages,
        });
      }
    });

    const byId = new Map<string, HammyConversation>();
    for (const c of [...local, ...remote]) {
      const existing = byId.get(c.id);
      if (!existing || c.updatedAt >= existing.updatedAt) {
        byId.set(c.id, c);
      }
    }
    const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20);
    saveLocalConversations(uid, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function saveHammyConversation(uid: string, conv: HammyConversation): Promise<void> {
  if (!uid) return;
  const current = loadLocalConversations(uid);
  const idx = current.findIndex((c) => c.id === conv.id);
  const cleanConv = sanitizeForStorage({
    ...conv,
    messages: conv.messages.slice(-40),
  });
  if (idx >= 0) {
    current[idx] = cleanConv;
  } else {
    current.unshift(cleanConv);
  }
  current.sort((a, b) => b.updatedAt - a.updatedAt);
  saveLocalConversations(uid, current);

  if (isFirestoreQuotaExhausted()) return;
  await safeFirestoreWrite(() =>
    setDoc(doc(db, "users", uid, "hammyConversations", conv.id), cleanConv, { merge: true })
  );
}

export async function deleteHammyConversation(uid: string, convId: string): Promise<void> {
  if (!uid || !convId) return;
  const remaining = loadLocalConversations(uid).filter((c) => c.id !== convId);
  saveLocalConversations(uid, remaining);
  if (isFirestoreQuotaExhausted()) return;
  await safeFirestoreWrite(() => deleteDoc(doc(db, "users", uid, "hammyConversations", convId)));
}

// ============================================================================
// AUDIT LOG
// ============================================================================

export function loadLocalAuditLog(uid: string): HammyAuditEntry[] {
  try {
    const raw = localStorage.getItem(`${AUDIT_STORAGE_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export async function recordHammyAuditEntry(uid: string, entry: HammyAuditEntry): Promise<void> {
  if (!uid) return;
  const list = loadLocalAuditLog(uid);
  list.unshift(entry);
  try {
    localStorage.setItem(`${AUDIT_STORAGE_PREFIX}${uid}`, JSON.stringify(list.slice(0, 60)));
  } catch {}

  if (isFirestoreQuotaExhausted()) return;
  await safeFirestoreWrite(() =>
    setDoc(doc(db, "users", uid, "hammyAudit", entry.id), entry)
  );
}
