import fs from "fs";
import path from "path";
import type { Express, Request, Response } from "express";
import { extractBearerToken, verifyFirebaseIdToken } from "./firebaseAuth";

export type FeedbackCategory = "feature" | "new-game" | "bug" | "question" | "general";
export type FeedbackStatus = "open" | "replied" | "resolved";

export interface StoredFeedbackMessage {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  senderRole: "user" | "admin";
  category?: FeedbackCategory;
  text: string;
  createdAt: number;
}

export interface StoredFeedbackThread {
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
  messages: StoredFeedbackMessage[];
}

const FEEDBACK_FILE = path.resolve(process.cwd(), ".developer-feedback.json");
let memoryStore: Record<string, StoredFeedbackThread> | null = null;

function loadStore(): Record<string, StoredFeedbackThread> {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(FEEDBACK_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FEEDBACK_FILE, "utf-8"));
      if (parsed && typeof parsed === "object") {
        memoryStore = parsed;
        return memoryStore!;
      }
    }
  } catch {}
  memoryStore = {};
  return memoryStore;
}

function saveStore(store: Record<string, StoredFeedbackThread>) {
  memoryStore = store;
  try {
    fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch {}
}

function cleanCategory(val: unknown): FeedbackCategory {
  const allowed: FeedbackCategory[] = ["feature", "new-game", "bug", "question", "general"];
  return allowed.includes(val as FeedbackCategory) ? (val as FeedbackCategory) : "feature";
}

function cleanStatus(val: unknown): FeedbackStatus {
  const allowed: FeedbackStatus[] = ["open", "replied", "resolved"];
  return allowed.includes(val as FeedbackStatus) ? (val as FeedbackStatus) : "open";
}

/**
 * Authenticated server mirror for Talk to Teacher Jan / Developer Suggestions.
 * Ensures messages remain deliverable even if Firestore daily quota is reached.
 */
export function registerDeveloperFeedbackRoutes(app: Express) {
  // Get threads (Admin gets all threads; regular user gets ONLY their own thread)
  app.get("/api/developer-feedback/threads", async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token) return res.status(401).json({ ok: false, error: "Sign in required." });
      const user = await verifyFirebaseIdToken(token);
      const store = loadStore();

      if (user.isAdmin) {
        const list = Object.values(store).sort((a, b) => b.updatedAt - a.updatedAt);
        return res.json({ ok: true, threads: list });
      }
      const own = store[user.uid];
      return res.json({ ok: true, threads: own ? [own] : [] });
    } catch (err: any) {
      return res.status(401).json({ ok: false, error: err?.message || "Unauthorized." });
    }
  });

  // Send a message (User sends to own thread; Admin replies to any targetThreadId)
  app.post("/api/developer-feedback/message", async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token) return res.status(401).json({ ok: false, error: "Sign in required." });
      const user = await verifyFirebaseIdToken(token);

      const text = String(req.body?.text || "").trim().slice(0, 1500);
      if (!text) return res.status(400).json({ ok: false, error: "Message text is required." });

      const requestedThreadId = String(req.body?.threadId || user.uid).trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(requestedThreadId)) {
        return res.status(400).json({ ok: false, error: "Invalid thread ID." });
      }

      if (!user.isAdmin && requestedThreadId !== user.uid) {
        return res.status(403).json({ ok: false, error: "Cannot post to another user's thread." });
      }

      const senderRole: "user" | "admin" =
        user.isAdmin && req.body?.asAdmin !== false && requestedThreadId !== user.uid
          ? "admin"
          : user.isAdmin && req.body?.asAdmin === true
          ? "admin"
          : "user";

      const store = loadStore();
      const now = Number(req.body?.createdAt) || Date.now();
      const messageId =
        typeof req.body?.messageId === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.messageId)
          ? req.body.messageId
          : `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;

      const category = cleanCategory(req.body?.category);
      const existing = store[requestedThreadId];

      const newMsg: StoredFeedbackMessage = {
        id: messageId,
        threadId: requestedThreadId,
        senderUid: user.uid,
        senderName:
          senderRole === "admin"
            ? "Teacher Jan"
            : String(req.body?.senderName || user.name || user.email || "Teacher").slice(0, 100),
        senderRole,
        category,
        text,
        createdAt: now,
      };

      const prevMsgs = existing?.messages || [];
      const alreadyExists = prevMsgs.some((m) => m.id === messageId);
      const nextMsgs = alreadyExists ? prevMsgs : [...prevMsgs, newMsg].slice(-200);

      const updated: StoredFeedbackThread = {
        userId: requestedThreadId,
        userName:
          senderRole === "user"
            ? String(req.body?.senderName || user.name || existing?.userName || "Teacher").slice(0, 100)
            : existing?.userName || "Teacher",
        userEmail:
          senderRole === "user"
            ? String(user.email || existing?.userEmail || "").slice(0, 160)
            : existing?.userEmail || "",
        userPhoto:
          senderRole === "user" && typeof req.body?.userPhoto === "string"
            ? req.body.userPhoto.slice(0, 500)
            : existing?.userPhoto,
        category: senderRole === "user" ? category : existing?.category || "feature",
        status: senderRole === "admin" ? "replied" : "open",
        lastMessagePreview: text.slice(0, 300),
        lastSenderRole: senderRole,
        unreadForAdmin:
          senderRole === "user" ? Math.min(999, (existing?.unreadForAdmin || 0) + (alreadyExists ? 0 : 1)) : 0,
        unreadForUser:
          senderRole === "admin" ? Math.min(999, (existing?.unreadForUser || 0) + (alreadyExists ? 0 : 1)) : 0,
        messageCount: nextMsgs.length,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        messages: nextMsgs,
      };

      store[requestedThreadId] = updated;
      saveStore(store);
      return res.json({ ok: true, thread: updated, message: newMsg });
    } catch (err: any) {
      return res.status(401).json({ ok: false, error: err?.message || "Failed to send message." });
    }
  });

  // Mark thread read or update status (open/replied/resolved)
  app.post("/api/developer-feedback/mark", async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token) return res.status(401).json({ ok: false, error: "Sign in required." });
      const user = await verifyFirebaseIdToken(token);
      const threadId = String(req.body?.threadId || user.uid).trim();
      if (!user.isAdmin && threadId !== user.uid) {
        return res.status(403).json({ ok: false, error: "Forbidden." });
      }
      const store = loadStore();
      const existing = store[threadId];
      if (!existing) return res.json({ ok: true, thread: null });

      if (user.isAdmin && req.body?.markAdminRead) {
        existing.unreadForAdmin = 0;
      }
      if (!user.isAdmin && req.body?.markUserRead) {
        existing.unreadForUser = 0;
      }
      if (user.isAdmin && req.body?.status) {
        existing.status = cleanStatus(req.body.status);
      }
      store[threadId] = existing;
      saveStore(store);
      return res.json({ ok: true, thread: existing });
    } catch (err: any) {
      return res.status(401).json({ ok: false, error: err?.message || "Failed to update thread." });
    }
  });
}
