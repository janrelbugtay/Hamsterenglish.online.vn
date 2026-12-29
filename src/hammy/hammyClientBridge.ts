import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { db, isFirestoreQuotaExhausted, safeFirestoreWrite } from "../lib/firebase";
import { ViewState } from "../types";
import {
  getAllLocalUserGames,
  getGamePlayCount,
  persistUserGameToCloudAndCache,
} from "../utils/platformCache";
import {
  fetchClassSnapshotFromFirestore,
  fetchClassSnapshotFromServer,
  pickBestClassSnapshot,
  pushClassSnapshotToServerReliable,
  readClassSnapshotFromIDB,
  saveClassesToLocalStorage,
  scanAllLocalClassBackups,
  syncClassSnapshotToFirestore,
  writeClassSnapshotToIDB,
} from "../lib/classPersistence";
import { isDefaultMockClasses } from "../views/ClassRecord";
import { recordHammyAuditEntry } from "./hammyMemory";
import { HammyDepartment } from "./types";
import { STUDIO_GAMES } from "../data/studioGames";
import {
  applyStudioGamePublishState,
  isStudioGamePublished,
} from "../utils/gamePublishing";

export interface HammyBridgeContext {
  user: any;
  isAdmin: boolean;
  currentView: ViewState;
  publishedGames: Record<string, boolean>;
  onViewChange: (view: ViewState, data?: any) => void;
}

const completedCommitKeys = new Map<string, any>();

async function loadBestTeacherGames(user: any): Promise<any[]> {
  const local = getAllLocalUserGames(user) || [];
  const byId = new Map<string, any>();
  for (const g of local) {
    if (g?.id) byId.set(String(g.id), g);
  }

  // Merge server platform-cache games owned by user
  try {
    const resp = await fetch("/api/platform-cache");
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.games)) {
        for (const g of data.games) {
          if (!g?.id) continue;
          const owned =
            (user?.uid && g.userId === user.uid) ||
            (user?.email && g.creatorEmail?.toLowerCase() === user.email.toLowerCase());
          if (owned && !byId.has(String(g.id))) {
            byId.set(String(g.id), g);
          }
        }
      }
    }
  } catch {}

  // Merge Firestore games owned by user
  if (user?.uid && !isFirestoreQuotaExhausted()) {
    try {
      const snap = await getDocs(
        query(collection(db, "mysteryBoxGames"), where("userId", "==", user.uid))
      );
      snap.forEach((d) => {
        const data = d.data() as any;
        byId.set(d.id, { id: d.id, ...data });
      });
    } catch {}
  }

  return Array.from(byId.values()).sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime() || 0;
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime() || 0;
    return tb - ta;
  });
}

async function loadBestTeacherClasses(user: any): Promise<any[]> {
  if (!user?.uid) return [];
  const [idbSnap, localSnap, serverSnap, fsRes] = await Promise.all([
    readClassSnapshotFromIDB(user.uid).catch(() => null),
    Promise.resolve(scanAllLocalClassBackups(user.uid)),
    fetchClassSnapshotFromServer(user.uid, user.email || undefined).catch(() => null),
    fetchClassSnapshotFromFirestore(user.uid, 2500).catch(() => ({ snapshot: null })),
  ]);

  const best = pickBestClassSnapshot(
    [
      { source: "idb", snapshot: idbSnap },
      { source: "local", snapshot: localSnap },
      { source: "server", snapshot: serverSnap },
      { source: "firestore", snapshot: (fsRes as any)?.snapshot || null },
    ],
    isDefaultMockClasses
  );

  return Array.isArray(best?.snapshot?.classes) ? best.snapshot.classes : [];
}

async function loadTeacherHomework(user: any): Promise<any[]> {
  if (!user?.uid) return [];
  const results: any[] = [];
  try {
    const resp = await fetch(`/api/homework/teacher/${encodeURIComponent(user.uid)}`);
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.assignments)) return data.assignments;
    }
  } catch {}

  if (!isFirestoreQuotaExhausted()) {
    try {
      const snap = await getDocs(
        query(collection(db, "homework_assignments"), where("teacherId", "==", user.uid))
      );
      snap.forEach((d) => results.push({ id: d.id, ...d.data() }));
    } catch {}
  }
  return results;
}

async function loadSlideDecks(): Promise<any[]> {
  const results: any[] = [];
  if (!isFirestoreQuotaExhausted()) {
    try {
      const snap = await getDocs(collection(db, "mySlides"));
      snap.forEach((d) => results.push({ id: d.id, ...d.data() }));
    } catch {}
  }
  return results;
}

/**
 * Builds a lightweight live context snapshot passed to the Hammy Orchestrator
 * so Hammy understands the teacher's current workspace immediately.
 */
export async function buildPlatformContextSnapshot(ctx: HammyBridgeContext) {
  const [games, classes] = await Promise.all([
    loadBestTeacherGames(ctx.user).catch(() => []),
    loadBestTeacherClasses(ctx.user).catch(() => []),
  ]);

  return {
    myGamesCount: games.length,
    sampleGames: games.slice(0, 10).map((g) => ({
      id: String(g.id),
      title: String(g.title || g.name || g.topic || "Untitled Game"),
      gameType: String(g.gameType || "mystery-box"),
      topic: String(g.topic || ""),
      questionsCount: Array.isArray(g.customQuestions)
        ? g.customQuestions.length
        : Array.isArray(g.questions)
        ? g.questions.length
        : 0,
    })),
    classes: classes.slice(0, 8).map((c: any) => ({
      id: String(c.id),
      name: String(c.name || "Untitled Class"),
      studentCount: Array.isArray(c.students) ? c.students.length : 0,
      students: Array.isArray(c.students)
        ? c.students.slice(0, 15).map((s: any) => ({
            name: String(s.name || "Student"),
            dollars: Number(s.dollars ?? s.points ?? 0),
          }))
        : [],
    })),
    publishedGames: ctx.isAdmin ? ctx.publishedGames : undefined,
  };
}

/**
 * Executes an authorized Hammy tool on the client using the user's authenticated
 * Firebase session and existing HamsterEnglish persistence services.
 */
export async function executeHammyClientTool(
  toolName: string,
  department: HammyDepartment,
  args: Record<string, any>,
  idempotencyKey: string,
  ctx: HammyBridgeContext,
  wasApproved = false
): Promise<{ ok: boolean; result?: any; error?: string; summary: string }> {
  // Prevent duplicate execution for commits
  if (idempotencyKey && completedCommitKeys.has(idempotencyKey)) {
    return completedCommitKeys.get(idempotencyKey);
  }

  const uid = ctx.user?.uid || "";

  try {
    if (toolName === "navigate_to_view") {
      const targetView = String(args.view || "home") as ViewState;
      let gamePayload: any = undefined;
      if (args.gameId) {
        const games = await loadBestTeacherGames(ctx.user);
        gamePayload = games.find((g) => String(g.id) === String(args.gameId));
      }
      ctx.onViewChange(targetView, gamePayload);
      const summary = `Navigated to ${targetView}${gamePayload ? ` with "${gamePayload.title || gamePayload.name}"` : ""}`;
      await recordHammyAuditEntry(uid, {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        toolName,
        department,
        summary,
        status: "executed",
        createdAt: Date.now(),
      });
      return { ok: true, result: { navigatedTo: targetView, loadedGame: gamePayload?.title || null }, summary };
    }

    if (toolName === "list_my_games") {
      const games = await loadBestTeacherGames(ctx.user);
      const q = String(args.query || "").toLowerCase();
      const gt = String(args.gameType || "").toLowerCase();
      const limitNum = Number(args.limit) || 12;

      const filtered = games
        .filter((g) => {
          if (gt && String(g.gameType || "").toLowerCase() !== gt) return false;
          if (!q) return true;
          const hay = `${g.title || ""} ${g.name || ""} ${g.topic || ""} ${g.className || ""} ${g.gameType || ""}`.toLowerCase();
          return hay.includes(q);
        })
        .slice(0, limitNum)
        .map((g) => ({
          id: String(g.id),
          title: String(g.title || g.name || "Untitled Game"),
          topic: String(g.topic || ""),
          gameType: String(g.gameType || "mystery-box"),
          className: String(g.className || ""),
          questionCount: Array.isArray(g.customQuestions)
            ? g.customQuestions.length
            : Array.isArray(g.questions)
            ? g.questions.length
            : 0,
          isPublic: Boolean(g.isPublic),
          plays: getGamePlayCount(g),
        }));

      return {
        ok: true,
        result: { totalFound: filtered.length, totalLibraryCount: games.length, games: filtered },
        summary: `Found ${filtered.length} matching games (out of ${games.length} total)`,
      };
    }

    if (toolName === "list_my_classes") {
      const classes = await loadBestTeacherClasses(ctx.user);
      const filterName = String(args.className || "").toLowerCase();
      const filtered = classes
        .filter((c: any) => !filterName || String(c.name || "").toLowerCase().includes(filterName))
        .map((c: any) => {
          const students = Array.isArray(c.students) ? c.students : [];
          const sortedStudents = [...students]
            .sort((a: any, b: any) => Number(b.dollars ?? b.points ?? 0) - Number(a.dollars ?? a.points ?? 0))
            .map((s: any) => ({
              id: s.id,
              name: String(s.name || "Student"),
              dollars: Number(s.dollars ?? s.points ?? 0),
            }));
          return {
            id: c.id,
            name: String(c.name || "Class"),
            studentCount: sortedStudents.length,
            totalDollars: sortedStudents.reduce((acc, s) => acc + s.dollars, 0),
            students: sortedStudents,
          };
        });

      return {
        ok: true,
        result: { classCount: filtered.length, classes: filtered },
        summary: `Loaded ${filtered.length} class${filtered.length === 1 ? "" : "es"}`,
      };
    }

    if (toolName === "list_my_homework") {
      const assignments = await loadTeacherHomework(ctx.user);
      const q = String(args.query || "").toLowerCase();
      const filtered = assignments
        .filter((a: any) => {
          if (!q) return true;
          return `${a.title || ""} ${a.gameTitle || ""} ${a.className || ""}`.toLowerCase().includes(q);
        })
        .slice(0, 15)
        .map((a: any) => ({
          id: a.id,
          title: a.title || a.gameTitle || "Homework",
          pin: a.pin || a.code || "",
          className: a.className || "",
          dueDate: a.dueDate || "",
          submissionsCount: Array.isArray(a.submissions) ? a.submissions.length : Number(a.submissionCount || 0),
        }));

      return {
        ok: true,
        result: { assignmentCount: filtered.length, assignments: filtered },
        summary: `Loaded ${filtered.length} homework assignment${filtered.length === 1 ? "" : "s"}`,
      };
    }

    if (toolName === "list_my_slides") {
      const decks = await loadSlideDecks();
      const q = String(args.query || "").toLowerCase();
      const filtered = decks
        .filter((d: any) => {
          if (!q) return true;
          return `${d.title || ""} ${d.topic || ""} ${d.grade || ""} ${d.unit || ""}`.toLowerCase().includes(q);
        })
        .slice(0, 15)
        .map((d: any) => ({
          id: d.id,
          title: d.title || "Slide Deck",
          grade: d.grade || d.level || "",
          slideCount: Array.isArray(d.slides) ? d.slides.length : 0,
        }));

      return {
        ok: true,
        result: { deckCount: filtered.length, decks: filtered },
        summary: `Loaded ${filtered.length} slide deck${filtered.length === 1 ? "" : "s"}`,
      };
    }

    if (toolName === "get_platform_analytics") {
      const [games, classes, homework] = await Promise.all([
        loadBestTeacherGames(ctx.user),
        loadBestTeacherClasses(ctx.user),
        loadTeacherHomework(ctx.user),
      ]);

      const gamesWithPlays = games.map((g) => ({
        title: String(g.title || g.name || "Untitled"),
        gameType: String(g.gameType || "mystery-box"),
        plays: getGamePlayCount(g),
      }));
      gamesWithPlays.sort((a, b) => b.plays - a.plays);

      const totalStudents = classes.reduce(
        (sum: number, c: any) => sum + (Array.isArray(c.students) ? c.students.length : 0),
        0
      );
      const totalDollars = classes.reduce(
        (sum: number, c: any) =>
          sum +
          (Array.isArray(c.students)
            ? c.students.reduce((s: number, st: any) => s + Number(st.dollars ?? st.points ?? 0), 0)
            : 0),
        0
      );

      return {
        ok: true,
        result: {
          focus: args.focus || "overview",
          totalGames: games.length,
          topGames: gamesWithPlays.slice(0, 5),
          totalClasses: classes.length,
          totalStudents,
          totalClassDollars: totalDollars,
          totalHomeworkAssignments: homework.length,
        },
        summary: `Analyzed ${games.length} games, ${classes.length} classes, and ${homework.length} homework sets`,
      };
    }

    if (toolName === "create_game_in_library") {
      const customQuestions = (Array.isArray(args.questions) ? args.questions : []).map((q: any, idx: number) => ({
        id: idx + 1,
        text: String(q.text || q.prompt || `Question ${idx + 1}`),
        prompt: String(q.text || q.prompt || `Question ${idx + 1}`),
        options: Array.isArray(q.options) ? q.options : ["True", "False"],
        answerIndex: Number(q.answerIndex) || 0,
        correctAnswer: q.correctAnswer || (Array.isArray(q.options) ? q.options[Number(q.answerIndex) || 0] : ""),
        hint: q.hint || undefined,
        type: q.type || "multiple-choice",
      }));

      const payload = {
        name: String(args.title || "Hammy Quiz"),
        title: String(args.title || "Hammy Quiz"),
        topic: String(args.topic || args.title || "ESL Practice"),
        className: String(args.className || "All Levels"),
        gameType: String(args.gameType || "mystery-box"),
        originalGameType: String(args.gameType || "mystery-box"),
        customQuestions,
        questions: customQuestions,
        isPublic: Boolean(args.isPublic),
        userId: ctx.user?.uid,
        creatorName: ctx.user?.displayName || ctx.user?.email?.split("@")[0] || "Teacher",
        creatorEmail: ctx.user?.email || "",
        createdByHammy: true,
      };

      const persisted = await persistUserGameToCloudAndCache(payload, ctx.user, db);
      const savedId = (persisted as any)?.id || (persisted as any)?.game?.id || `game-${Date.now()}`;

      if (args.launchAfterSave) {
        ctx.onViewChange(payload.gameType as ViewState, { ...payload, id: savedId });
      }

      const summary = `Saved "${payload.title}" (${customQuestions.length} questions) to My Games`;
      await recordHammyAuditEntry(uid, {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        toolName,
        department,
        summary,
        status: wasApproved ? "approved" : "executed",
        createdAt: Date.now(),
      });

      const outcome = {
        ok: true,
        result: {
          id: savedId,
          title: payload.title,
          gameType: payload.gameType,
          questionCount: customQuestions.length,
          launched: Boolean(args.launchAfterSave),
        },
        summary,
      };
      if (idempotencyKey) completedCommitKeys.set(idempotencyKey, outcome);
      return outcome;
    }

    if (toolName === "award_class_dollars") {
      if (!ctx.user?.uid) {
        return { ok: false, error: "Sign in required to update Class Dollars.", summary: "Not signed in" };
      }
      const classes = await loadBestTeacherClasses(ctx.user);
      const targetClassName = String(args.className || "").trim().toLowerCase();
      const classIdx = classes.findIndex(
        (c: any) =>
          String(c.name || "").trim().toLowerCase() === targetClassName ||
          String(c.name || "").trim().toLowerCase().includes(targetClassName)
      );

      if (classIdx === -1) {
        return {
          ok: false,
          error: `Could not find class "${args.className}" in Class Rewards.`,
          summary: `Class "${args.className}" not found`,
        };
      }

      const amount = Number(args.amount) || 0;
      const updatedClasses = classes.map((c: any, idx: number) => {
        if (idx !== classIdx) return c;
        const students = Array.isArray(c.students) ? c.students : [];
        if (args.targetScope === "whole-class" || !args.studentName) {
          return {
            ...c,
            students: students.map((s: any) => ({
              ...s,
              dollars: Math.max(0, Number(s.dollars ?? s.points ?? 0) + amount),
            })),
          };
        }
        const needle = String(args.studentName).trim().toLowerCase();
        return {
          ...c,
          students: students.map((s: any) => {
            const sName = String(s.name || "").trim().toLowerCase();
            if (sName === needle || sName.includes(needle)) {
              return {
                ...s,
                dollars: Math.max(0, Number(s.dollars ?? s.points ?? 0) + amount),
              };
            }
            return s;
          }),
        };
      });

      // Verify student matched when targeting a single student
      const targetCls = updatedClasses[classIdx];
      let affectedCount = 0;
      if (args.targetScope === "whole-class" || !args.studentName) {
        affectedCount = Array.isArray(targetCls.students) ? targetCls.students.length : 0;
      } else {
        const needle = String(args.studentName).trim().toLowerCase();
        affectedCount = (Array.isArray(targetCls.students) ? targetCls.students : []).filter((s: any) =>
          String(s.name || "").trim().toLowerCase().includes(needle)
        ).length;
        if (affectedCount === 0) {
          return {
            ok: false,
            error: `Student "${args.studentName}" was not found in class "${targetCls.name}".`,
            summary: `Student "${args.studentName}" not found`,
          };
        }
      }

      const nowTs = Date.now();
      const snapshot = {
        userId: ctx.user.uid,
        email: ctx.user.email || undefined,
        classes: updatedClasses,
        updatedAt: nowTs,
      };

      saveClassesToLocalStorage(updatedClasses, ctx.user.uid, nowTs);
      await Promise.allSettled([
        writeClassSnapshotToIDB(ctx.user.uid, snapshot),
        pushClassSnapshotToServerReliable(ctx.user.uid, snapshot),
        syncClassSnapshotToFirestore(ctx.user.uid, { classes: updatedClasses, updatedAt: nowTs }),
      ]);

      try {
        window.dispatchEvent(new CustomEvent("hamster-class-data-updated", { detail: { updatedAt: nowTs } }));
      } catch {}

      const sign = amount > 0 ? `+${amount}` : `${amount}`;
      const summary =
        args.targetScope === "whole-class" || !args.studentName
          ? `Applied ${sign} Class Dollars to all ${affectedCount} students in ${targetCls.name}`
          : `Applied ${sign} Class Dollars to ${args.studentName} in ${targetCls.name}`;

      await recordHammyAuditEntry(uid, {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        toolName,
        department,
        summary,
        status: wasApproved ? "approved" : "executed",
        createdAt: Date.now(),
      });

      const outcome = {
        ok: true,
        result: { className: targetCls.name, affectedStudents: affectedCount, amount },
        summary,
      };
      if (idempotencyKey) completedCommitKeys.set(idempotencyKey, outcome);
      return outcome;
    }

    if (toolName === "admin_get_website_status") {
      if (!ctx.isAdmin) {
        return { ok: false, error: "Admin permission required.", summary: "Permission denied" };
      }
      const published = STUDIO_GAMES.filter((g) =>
        isStudioGamePublished(g.id, ctx.publishedGames)
      ).map((g) => g.id);
      const hidden = STUDIO_GAMES.filter(
        (g) => !isStudioGamePublished(g.id, ctx.publishedGames)
      ).map((g) => g.id);
      return {
        ok: true,
        result: { publishedCount: published.length, hiddenCount: hidden.length, published, hidden },
        summary: `${published.length} published apps · ${hidden.length} hidden (admin-only)`,
      };
    }

    if (toolName === "admin_toggle_app_visibility") {
      if (!ctx.isAdmin) {
        return { ok: false, error: "Admin permission required.", summary: "Permission denied" };
      }
      const appId = String(args.appId || "").trim();
      const published = Boolean(args.published);
      const updatedMap = applyStudioGamePublishState(ctx.publishedGames, appId, published);

      const writeRes = await safeFirestoreWrite(() =>
        setDoc(
          doc(db, "settings", "general"),
          { publishedGamesV2: updatedMap },
          { merge: true }
        )
      );

      if (!writeRes.ok) {
        return {
          ok: false,
          error: "Could not update settings/general in Firestore (check connection or quota).",
          summary: `Failed to update visibility for ${appId}`,
        };
      }

      const summary = `${published ? "Published" : "Hid"} "${appId}" in settings/general`;
      await recordHammyAuditEntry(uid, {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        toolName,
        department,
        summary,
        status: wasApproved ? "approved" : "executed",
        createdAt: Date.now(),
      });

      const outcome = {
        ok: true,
        result: { appId, published },
        summary,
      };
      if (idempotencyKey) completedCommitKeys.set(idempotencyKey, outcome);
      return outcome;
    }

    return { ok: false, error: `Unsupported client tool: ${toolName}`, summary: `Unknown tool ${toolName}` };
  } catch (err: any) {
    const errMsg = err?.message || "Action failed unexpectedly.";
    await recordHammyAuditEntry(uid, {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      toolName,
      department,
      summary: `${toolName}: ${errMsg}`,
      status: "failed",
      createdAt: Date.now(),
    });
    return { ok: false, error: errMsg, summary: errMsg };
  }
}
