import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { auth, db, isFirestoreQuotaExhausted, safeFirestoreWrite } from "../lib/firebase";

export type FeedbackCategory = "feature" | "new-game" | "bug" | "question" | "general";
export type FeedbackStatus = "open" | "replied" | "resolved";

export interface FeedbackMessage {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: "user" | "admin";
  category?: FeedbackCategory;
  text: string;
  createdAt: number;
}

export interface FeedbackThread {
  userId: string;
  userName: string;
  userEmail: string;
  userPhoto?: string;
  category: FeedbackCategory;
  status: FeedbackStatus;
  lastMessagePreview: string;
  lastSenderRole: "user" | "admin";
  unreadForAdmin: number;
  unreadForUser: number;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
}

function sanitizeId(raw: string): string {
  const cleaned = String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const cur = auth.currentUser;
  if (!cur) return {};
  try {
    const token = await cur.getIdToken();
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

/**
 * Subscribe to the signed-in user's own suggestion thread metadata in real time.
 */
export function subscribeUserFeedbackThread(
  uid: string,
  onUpdate: (thread: FeedbackThread | null) => void
): () => void {
  if (!uid) {
    onUpdate(null);
    return () => {};
  }

  let unsubFs: (() => void) | null = null;
  if (!isFirestoreQuotaExhausted()) {
    unsubFs = onSnapshot(
      doc(db, "developerFeedbackThreads", sanitizeId(uid)),
      (snap) => {
        if (snap.exists()) {
          onUpdate(snap.data() as FeedbackThread);
        } else {
          onUpdate(null);
        }
      },
      () => {
        // Fallback to server mirror below
      }
    );
  }

  // Also check server mirror once so quota-exhausted sessions stay synced
  getAuthHeader()
    .then((headers) => {
      if (!headers.Authorization) return;
      return fetch("/api/developer-feedback/threads", { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.threads) && data.threads[0]) {
            const t = data.threads[0];
            onUpdate({
              userId: t.userId,
              userName: t.userName,
              userEmail: t.userEmail,
              userPhoto: t.userPhoto,
              category: t.category,
              status: t.status,
              lastMessagePreview: t.lastMessagePreview,
              lastSenderRole: t.lastSenderRole,
              unreadForAdmin: Number(t.unreadForAdmin) || 0,
              unreadForUser: Number(t.unreadForUser) || 0,
              messageCount: Number(t.messageCount) || 1,
              createdAt: Number(t.createdAt) || Date.now(),
              updatedAt: Number(t.updatedAt) || Date.now(),
            });
          }
        });
    })
    .catch(() => {});

  return () => {
    if (unsubFs) unsubFs();
  };
}

/**
 * Admin Teacher Jan: subscribe to ALL user suggestion threads sorted by newest activity.
 */
export function subscribeAllFeedbackThreadsForAdmin(
  onUpdate: (threads: FeedbackThread[]) => void
): () => void {
  const mapById = new Map<string, FeedbackThread>();

  const emit = () => {
    const sorted = Array.from(mapById.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    onUpdate(sorted);
  };

  let unsubFs: (() => void) | null = null;
  if (!isFirestoreQuotaExhausted()) {
    const q = query(
      collection(db, "developerFeedbackThreads"),
      orderBy("updatedAt", "desc"),
      limit(60)
    );
    unsubFs = onSnapshot(
      q,
      (snap) => {
        snap.forEach((d) => {
          const data = d.data() as FeedbackThread;
          mapById.set(d.id, data);
        });
        emit();
      },
      () => {
        // Fallback handled by server mirror
      }
    );
  }

  // Merge server mirror as backup
  getAuthHeader()
    .then((headers) => {
      if (!headers.Authorization) return;
      return fetch("/api/developer-feedback/threads", { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.threads)) {
            for (const t of data.threads) {
              const existing = mapById.get(t.userId);
              if (!existing || (Number(t.updatedAt) || 0) >= existing.updatedAt) {
                mapById.set(t.userId, t);
              }
            }
            emit();
          }
        });
    })
    .catch(() => {});

  return () => {
    if (unsubFs) unsubFs();
  };
}

/**
 * Subscribe to real-time messages inside a specific thread (user's own thread or admin-selected thread).
 */
export function subscribeThreadMessages(
  threadId: string,
  onUpdate: (messages: FeedbackMessage[]) => void
): () => void {
  const cleanId = sanitizeId(threadId);
  if (!cleanId) {
    onUpdate([]);
    return () => {};
  }

  const byId = new Map<string, FeedbackMessage>();
  const emit = () => {
    const sorted = Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
    onUpdate(sorted);
  };

  let unsubFs: (() => void) | null = null;
  if (!isFirestoreQuotaExhausted()) {
    const q = query(
      collection(db, "developerFeedbackThreads", cleanId, "messages"),
      orderBy("createdAt", "asc"),
      limit(150)
    );
    unsubFs = onSnapshot(
      q,
      (snap) => {
        snap.forEach((d) => {
          byId.set(d.id, d.data() as FeedbackMessage);
        });
        emit();
      },
      () => {
        // Fallback handled by server mirror
      }
    );
  }

  // Pull server mirror once in case Firestore was offline/quota-limited
  getAuthHeader()
    .then((headers) => {
      if (!headers.Authorization) return;
      return fetch("/api/developer-feedback/threads", { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.ok && Array.isArray(data.threads)) {
            const match = data.threads.find((t: any) => t.userId === cleanId);
            if (match && Array.isArray(match.messages)) {
              for (const m of match.messages) {
                if (m?.id && !byId.has(m.id)) {
                  byId.set(m.id, m);
                }
              }
              emit();
            }
          }
        });
    })
    .catch(() => {});

  return () => {
    if (unsubFs) unsubFs();
  };
}

/**
 * Send a suggestion/message as a regular user to Teacher Jan.
 */
export async function sendUserSuggestionMessage(params: {
  user: any;
  text: string;
  category: FeedbackCategory;
  existingThread: FeedbackThread | null;
}): Promise<{ ok: boolean; error?: string }> {
  const uid = sanitizeId(params.user?.uid || "");
  const cleanText = params.text.trim().slice(0, 1500);
  if (!uid || !cleanText) {
    return { ok: false, error: "Please write a message first." };
  }

  const now = Date.now();
  const messageId = `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const senderName = String(
    params.user?.displayName || params.user?.email?.split("@")[0] || "Teacher"
  )
    .trim()
    .slice(0, 100);
  const userEmail = String(params.user?.email || "").trim().slice(0, 160);
  const userPhoto =
    typeof params.user?.photoURL === "string" && params.user.photoURL.length <= 500
      ? params.user.photoURL
      : undefined;

  const messageDoc: Record<string, any> = {
    id: messageId,
    threadId: uid,
    senderUid: params.user.uid,
    senderName,
    senderRole: "user",
    category: params.category,
    text: cleanText,
    createdAt: now,
  };

  const threadDoc: Record<string, any> = {
    userId: uid,
    userName: senderName,
    userEmail,
    ...(userPhoto ? { userPhoto } : {}),
    category: params.category,
    status: "open",
    lastMessagePreview: cleanText.slice(0, 300),
    lastSenderRole: "user",
    unreadForAdmin: Math.min(999, (params.existingThread?.unreadForAdmin || 0) + 1),
    unreadForUser: 0,
    messageCount: Math.min(5000, (params.existingThread?.messageCount || 0) + 1),
    createdAt: params.existingThread?.createdAt || now,
    updatedAt: now,
  };

  let fsOk = false;
  if (!isFirestoreQuotaExhausted()) {
    const [tRes, mRes] = await Promise.all([
      safeFirestoreWrite(() =>
        setDoc(doc(db, "developerFeedbackThreads", uid), threadDoc, { merge: false })
      ),
      safeFirestoreWrite(() =>
        setDoc(doc(db, "developerFeedbackThreads", uid, "messages", messageId), messageDoc)
      ),
    ]);
    fsOk = tRes.ok && mRes.ok;
  }

  // Always mirror to server backup so Teacher Jan never misses a message
  let serverOk = false;
  try {
    const headers = await getAuthHeader();
    if (headers.Authorization) {
      const resp = await fetch("/api/developer-feedback/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          threadId: uid,
          messageId,
          text: cleanText,
          category: params.category,
          senderName,
          userPhoto,
          createdAt: now,
          asAdmin: false,
        }),
      });
      serverOk = resp.ok;
    }
  } catch {}

  if (!fsOk && !serverOk) {
    return { ok: false, error: "Could not send message right now. Please try again." };
  }
  return { ok: true };
}

/**
 * Send a direct reply as Admin Teacher Jan to a user's suggestion thread.
 */
export async function sendAdminReplyMessage(params: {
  adminUser: any;
  thread: FeedbackThread;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const threadId = sanitizeId(params.thread.userId);
  const cleanText = params.text.trim().slice(0, 1500);
  if (!threadId || !cleanText || !params.adminUser?.uid) {
    return { ok: false, error: "Reply text is required." };
  }

  const now = Date.now();
  const messageId = `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const messageDoc: Record<string, any> = {
    id: messageId,
    threadId,
    senderUid: params.adminUser.uid,
    senderName: "Teacher Jan",
    senderRole: "admin",
    category: params.thread.category,
    text: cleanText,
    createdAt: now,
  };

  const updatedThread: Record<string, any> = {
    userId: threadId,
    userName: params.thread.userName.slice(0, 100),
    userEmail: (params.thread.userEmail || "").slice(0, 160),
    ...(params.thread.userPhoto ? { userPhoto: params.thread.userPhoto.slice(0, 500) } : {}),
    category: params.thread.category || "feature",
    status: "replied",
    lastMessagePreview: cleanText.slice(0, 300),
    lastSenderRole: "admin",
    unreadForAdmin: 0,
    unreadForUser: Math.min(999, (params.thread.unreadForUser || 0) + 1),
    messageCount: Math.min(5000, (params.thread.messageCount || 1) + 1),
    createdAt: params.thread.createdAt || now,
    updatedAt: now,
  };

  let fsOk = false;
  if (!isFirestoreQuotaExhausted()) {
    const [tRes, mRes] = await Promise.all([
      safeFirestoreWrite(() =>
        setDoc(doc(db, "developerFeedbackThreads", threadId), updatedThread, { merge: false })
      ),
      safeFirestoreWrite(() =>
        setDoc(doc(db, "developerFeedbackThreads", threadId, "messages", messageId), messageDoc)
      ),
    ]);
    fsOk = tRes.ok && mRes.ok;
  }

  let serverOk = false;
  try {
    const headers = await getAuthHeader();
    if (headers.Authorization) {
      const resp = await fetch("/api/developer-feedback/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          threadId,
          messageId,
          text: cleanText,
          category: params.thread.category,
          createdAt: now,
          asAdmin: true,
        }),
      });
      serverOk = resp.ok;
    }
  } catch {}

  if (!fsOk && !serverOk) {
    return { ok: false, error: "Could not send reply right now." };
  }
  return { ok: true };
}

/**
 * Mark unread counter cleared or update thread status (resolved/open).
 */
export async function markFeedbackThreadState(params: {
  thread: FeedbackThread;
  isAdmin: boolean;
  status?: FeedbackStatus;
}): Promise<void> {
  const threadId = sanitizeId(params.thread.userId);
  if (!threadId) return;

  const nextUnreadAdmin = params.isAdmin ? 0 : params.thread.unreadForAdmin;
  const nextUnreadUser = !params.isAdmin ? 0 : params.thread.unreadForUser;
  const nextStatus = params.status || params.thread.status;

  if (
    nextUnreadAdmin === params.thread.unreadForAdmin &&
    nextUnreadUser === params.thread.unreadForUser &&
    nextStatus === params.thread.status
  ) {
    return;
  }

  if (!isFirestoreQuotaExhausted()) {
    await safeFirestoreWrite(() =>
      updateDoc(doc(db, "developerFeedbackThreads", threadId), {
        unreadForAdmin: nextUnreadAdmin,
        unreadForUser: nextUnreadUser,
        status: nextStatus,
      })
    );
  }

  try {
    const headers = await getAuthHeader();
    if (headers.Authorization) {
      await fetch("/api/developer-feedback/mark", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          threadId,
          markAdminRead: params.isAdmin,
          markUserRead: !params.isAdmin,
          status: params.status,
        }),
      });
    }
  } catch {}
}
