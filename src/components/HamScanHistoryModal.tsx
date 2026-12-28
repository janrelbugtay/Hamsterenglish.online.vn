import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Clock,
  History,
  Trash2,
  X,
  CheckCircle2,
  XCircle,
  Users,
  BookOpen,
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { AnswerChoice } from "../utils/hamscanEngine";

export interface HamScanHistoryQuestionCol {
  id: string;
  index: number;
  text: string;
  correctAnswer: AnswerChoice;
}

export interface HamScanHistoryStudentRow {
  studentId: string;
  studentName: string;
  cardNumber: number;
  answers: Record<string, AnswerChoice | null>;
}

export interface HamScanQuizHistorySession {
  id: string;
  classId: string;
  className: string;
  quizTitle: string;
  createdAt: number;
  updatedAt: number;
  questions: HamScanHistoryQuestionCol[];
  students: HamScanHistoryStudentRow[];
}

const LOCAL_HISTORY_KEY = "hamscan_quiz_history_v1";
const MAX_LOCAL_SESSIONS = 60;

function readLocalHistoryAll(): HamScanQuizHistorySession[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HamScanQuizHistorySession[]) : [];
  } catch {
    return [];
  }
}

function writeLocalHistoryAll(sessions: HamScanQuizHistorySession[]) {
  try {
    const sorted = [...sessions]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_LOCAL_SESSIONS);
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveHamScanQuizHistorySession(
  uid: string | null | undefined,
  session: HamScanQuizHistorySession
): Promise<void> {
  if (!session.id || !session.classId || session.questions.length === 0) return;

  // Compact & sanitize payload before persisting
  const sanitized: HamScanQuizHistorySession = {
    id: session.id.slice(0, 120),
    classId: String(session.classId).slice(0, 120),
    className: String(session.className || "Class").slice(0, 120),
    quizTitle: String(session.quizTitle || "Live Quiz").slice(0, 160),
    createdAt: Number(session.createdAt) || Date.now(),
    updatedAt: Number(session.updatedAt) || Date.now(),
    questions: session.questions.slice(0, 120).map((q, idx) => ({
      id: String(q.id).slice(0, 120),
      index: Number.isFinite(q.index) ? q.index : idx,
      text: String(q.text || `Question ${idx + 1}`).slice(0, 240),
      correctAnswer: q.correctAnswer,
    })),
    students: session.students.slice(0, 100).map((s) => ({
      studentId: String(s.studentId).slice(0, 120),
      studentName: String(s.studentName || "Student").slice(0, 120),
      cardNumber: Number(s.cardNumber) || 0,
      answers: s.answers || {},
    })),
  };

  // 1. Always save locally for instant availability & offline resilience
  const local = readLocalHistoryAll();
  const idx = local.findIndex((s) => s.id === sanitized.id);
  if (idx >= 0) {
    local[idx] = sanitized;
  } else {
    local.unshift(sanitized);
  }
  writeLocalHistoryAll(local);

  // 2. Persist to user-scoped Firestore subcollection when signed in
  if (uid) {
    try {
      const ref = doc(db, "users", uid, "hamscanQuizHistory", sanitized.id);
      await setDoc(ref, sanitized, { merge: true });
    } catch (err) {
      console.warn("HamScan history Firestore save failed:", err);
    }
  }
}

export async function loadHamScanClassHistory(
  uid: string | null | undefined,
  classId: string,
  className?: string
): Promise<HamScanQuizHistorySession[]> {
  const matchesClass = (s: HamScanQuizHistorySession) =>
    String(s.classId) === String(classId) ||
    (className && s.className && s.className.trim().toLowerCase() === className.trim().toLowerCase());

  const merged = new Map<string, HamScanQuizHistorySession>();

  // 1. Local cache first
  for (const s of readLocalHistoryAll()) {
    if (matchesClass(s)) {
      merged.set(s.id, s);
    }
  }

  // 2. Firestore user-scoped history
  if (uid) {
    try {
      const colRef = collection(db, "users", uid, "hamscanQuizHistory");
      const q = query(
        colRef,
        where("classId", "==", String(classId)),
        orderBy("updatedAt", "desc"),
        limit(40)
      );
      let snap;
      try {
        snap = await getDocs(q);
      } catch {
        // Fallback if composite index isn't built yet: fetch latest 50 user sessions and filter client-side
        snap = await getDocs(query(colRef, limit(50)));
      }
      snap.forEach((docSnap) => {
        const data = docSnap.data() as HamScanQuizHistorySession;
        if (!data || !data.id) return;
        if (!matchesClass(data)) return;
        const existing = merged.get(data.id);
        if (!existing || (data.updatedAt || 0) >= (existing.updatedAt || 0)) {
          merged.set(data.id, data);
        }
      });
    } catch (err) {
      console.warn("HamScan history Firestore load failed:", err);
    }
  }

  return Array.from(merged.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function deleteHamScanQuizHistorySession(
  uid: string | null | undefined,
  sessionId: string
): Promise<void> {
  const local = readLocalHistoryAll().filter((s) => s.id !== sessionId);
  writeLocalHistoryAll(local);

  if (uid) {
    try {
      await deleteDoc(doc(db, "users", uid, "hamscanQuizHistory", sessionId));
    } catch (err) {
      console.warn("HamScan history Firestore delete failed:", err);
    }
  }
}

interface HamScanHistoryModalProps {
  classId: string;
  className: string;
  uid: string | null | undefined;
  onClose: () => void;
}

export const HamScanHistoryModal: React.FC<HamScanHistoryModalProps> = ({
  classId,
  className,
  uid,
  onClose,
}) => {
  const [sessions, setSessions] = useState<HamScanQuizHistorySession[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [previewQuestionId, setPreviewQuestionId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadHamScanClassHistory(uid, classId, className).then((list) => {
      if (cancelled) return;
      setSessions(list);
      setSelectedSessionId((prev) =>
        prev && list.some((s) => s.id === prev) ? prev : list[0]?.id || ""
      );
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [uid, classId, className]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null,
    [sessions, selectedSessionId]
  );

  const previewQuestion = useMemo(() => {
    if (!activeSession || !previewQuestionId) return null;
    return activeSession.questions.find((q) => q.id === previewQuestionId) || null;
  }, [activeSession, previewQuestionId]);

  const handleDeleteSession = async (sessionId: string) => {
    setDeletingId(sessionId);
    await deleteHamScanQuizHistorySession(uid, sessionId);
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId);
      if (selectedSessionId === sessionId) {
        setSelectedSessionId(next[0]?.id || "");
        setPreviewQuestionId(null);
      }
      return next;
    });
    setDeletingId(null);
  };

  const sessionStats = useMemo(() => {
    if (!activeSession) return { avgPct: 0, totalCorrect: 0, totalAnswered: 0 };
    let totalCorrect = 0;
    let totalAnswered = 0;
    const totalQ = activeSession.questions.length;
    let pctSum = 0;

    for (const stu of activeSession.students) {
      let stuCorrect = 0;
      for (const q of activeSession.questions) {
        const ans = stu.answers?.[q.id];
        if (ans) {
          totalAnswered++;
          if (String(ans).toUpperCase() === String(q.correctAnswer).toUpperCase()) {
            stuCorrect++;
            totalCorrect++;
          }
        }
      }
      pctSum += totalQ > 0 ? (stuCorrect / totalQ) * 100 : 0;
    }

    const avgPct =
      activeSession.students.length > 0 ? Math.round(pctSum / activeSession.students.length) : 0;
    return { avgPct, totalCorrect, totalAnswered };
  }, [activeSession]);

  const formatSessionDate = (ts: number) => {
    try {
      const d = new Date(ts);
      return d.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "";
    }
  };

  const formatSessionTime = (ts: number) => {
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-[1440px] h-[90vh] flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <History size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-900 tracking-tight truncate">
                {className} · Quiz History
              </h2>
              <p className="text-xs font-medium text-slate-500">
                {sessions.length} saved {sessions.length === 1 ? "session" : "sessions"} · Green = Correct, Red = Wrong
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition cursor-pointer"
            title="Close History"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm font-semibold text-slate-500">
            Loading quiz history...
          </div>
        ) : sessions.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
            <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-400 flex items-center justify-center">
              <History size={32} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900">
              No Quiz History Yet for {className}
            </h3>
            <p className="text-sm text-slate-500 max-w-md">
              Run a Live Quiz with this class and reveal answers. Student answers and scores are saved here automatically in a full table.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Session Selector Strip */}
            <div className="px-5 sm:px-6 py-3 border-b border-slate-200 bg-white flex items-center gap-2 overflow-x-auto shrink-0">
              {sessions.map((sess) => {
                const isSelected = activeSession?.id === sess.id;
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => {
                      setSelectedSessionId(sess.id);
                      setPreviewQuestionId(null);
                    }}
                    className={`px-3.5 py-2 rounded-xl border text-left transition cursor-pointer shrink-0 max-w-[260px] ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40"
                    }`}
                  >
                    <div className="text-xs font-extrabold truncate">{sess.quizTitle}</div>
                    <div
                      className={`text-[11px] font-medium flex items-center gap-1.5 mt-0.5 ${
                        isSelected ? "text-indigo-100" : "text-slate-500"
                      }`}
                    >
                      <Calendar size={11} />
                      <span>{formatSessionDate(sess.updatedAt || sess.createdAt)}</span>
                      <span>·</span>
                      <span>{sess.questions.length} Qs</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeSession && (
              <>
                {/* Active Session Summary Strip */}
                <div className="px-5 sm:px-6 py-3 bg-slate-50/60 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200 text-slate-900">
                      <BookOpen size={13} className="text-indigo-600" />
                      <span>{activeSession.quizTitle}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Clock size={13} />
                      <span>
                        {formatSessionDate(activeSession.updatedAt)} ·{" "}
                        {formatSessionTime(activeSession.updatedAt)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <Users size={13} />
                      <span>{activeSession.students.length} students</span>
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono">
                      Class Avg: {sessionStats.avgPct}%
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="hidden sm:flex items-center gap-3 text-xs font-bold">
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 size={14} /> Correct
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-700">
                        <XCircle size={14} /> Wrong
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={deletingId === activeSession.id}
                      onClick={() => handleDeleteSession(activeSession.id)}
                      className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      title="Delete this quiz history record"
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Optional Question Preview Strip when clicking any Q column */}
                {previewQuestion && (
                  <div className="px-5 sm:px-6 py-2.5 bg-indigo-50 border-b border-indigo-200 flex items-center justify-between gap-3 shrink-0">
                    <div className="text-xs sm:text-sm font-bold text-indigo-950 min-w-0">
                      <span className="font-mono font-black text-indigo-700 mr-2">
                        Q{previewQuestion.index + 1}:
                      </span>
                      <span>{previewQuestion.text}</span>
                      <span className="ml-2.5 inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-600 text-white font-mono text-xs font-black">
                        Correct: {previewQuestion.correctAnswer}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewQuestionId(null)}
                      className="p-1 rounded-lg hover:bg-indigo-100 text-indigo-700 cursor-pointer shrink-0"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Matrix History Table: Students (Rows) x Questions (Columns) */}
                <div className="flex-1 overflow-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-20 bg-slate-100 border-b border-slate-200">
                      <tr>
                        <th className="sticky left-0 z-30 bg-slate-100 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-slate-600 border-r border-slate-200 min-w-[210px] shadow-[2px_0_6px_rgba(15,23,42,0.05)]">
                          Student Name
                        </th>
                        {activeSession.questions.map((q, qIdx) => {
                          const isPreviewing = previewQuestionId === q.id;
                          return (
                            <th
                              key={q.id}
                              onClick={() =>
                                setPreviewQuestionId((prev) => (prev === q.id ? null : q.id))
                              }
                              title={`Q${qIdx + 1}: ${q.text} (Correct: ${q.correctAnswer}) — Click to preview`}
                              className={`px-2.5 py-2.5 text-center border-r border-slate-200/80 min-w-[66px] cursor-pointer select-none transition ${
                                isPreviewing
                                  ? "bg-indigo-100 text-indigo-950"
                                  : "hover:bg-slate-200/70 text-slate-700"
                              }`}
                            >
                              <div className="text-xs font-black font-mono">Q{qIdx + 1}</div>
                              <div className="text-[10px] font-bold text-emerald-700 font-mono mt-0.5">
                                {q.correctAnswer}
                              </div>
                            </th>
                          );
                        })}
                        <th className="sticky right-0 z-30 bg-slate-100 px-4 py-3 text-right text-xs font-extrabold uppercase tracking-wider text-slate-600 border-l border-slate-200 min-w-[104px] shadow-[-2px_0_6px_rgba(15,23,42,0.05)]">
                          Score
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {activeSession.students.map((stu, stuIdx) => {
                        let stuCorrect = 0;
                        const totalQ = activeSession.questions.length;
                        for (const q of activeSession.questions) {
                          const ans = stu.answers?.[q.id];
                          if (
                            ans &&
                            String(ans).toUpperCase() === String(q.correctAnswer).toUpperCase()
                          ) {
                            stuCorrect++;
                          }
                        }
                        const pct = totalQ > 0 ? Math.round((stuCorrect / totalQ) * 100) : 0;

                        return (
                          <tr
                            key={`${stu.studentId}_${stuIdx}`}
                            className="hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-slate-200 shadow-[2px_0_6px_rgba(15,23,42,0.04)]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs sm:text-sm font-bold text-slate-900 truncate max-w-[190px]">
                                  {stu.studentName}
                                </span>
                                {stu.cardNumber > 0 && (
                                  <span className="text-[10px] font-mono font-bold text-slate-400 shrink-0">
                                    #{stu.cardNumber}
                                  </span>
                                )}
                              </div>
                            </td>

                            {activeSession.questions.map((q) => {
                              const rawAns = stu.answers?.[q.id];
                              const ans = rawAns ? String(rawAns).trim().toUpperCase() : null;
                              const isCorrect =
                                ans !== null && ans === String(q.correctAnswer).trim().toUpperCase();

                              return (
                                <td
                                  key={q.id}
                                  className="px-1.5 py-2 text-center border-r border-slate-100"
                                >
                                  {ans ? (
                                    <span
                                      className={`inline-flex items-center justify-center w-9 h-8 rounded-lg border font-mono text-xs sm:text-sm font-black ${
                                        isCorrect
                                          ? "bg-emerald-100 border-emerald-300 text-emerald-800"
                                          : "bg-rose-100 border-rose-300 text-rose-800"
                                      }`}
                                      title={
                                        isCorrect
                                          ? `${stu.studentName}: ${ans} (Correct)`
                                          : `${stu.studentName}: ${ans} (Wrong — Correct: ${q.correctAnswer})`
                                      }
                                    >
                                      {ans}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center justify-center w-9 h-8 rounded-lg bg-slate-50 text-slate-300 font-mono text-xs font-bold">
                                      —
                                    </span>
                                  )}
                                </td>
                              );
                            })}

                            <td className="sticky right-0 z-10 bg-white px-4 py-2.5 text-right border-l border-slate-200 shadow-[-2px_0_6px_rgba(15,23,42,0.04)]">
                              <div className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                                <span className="text-[11px] font-bold text-slate-500">
                                  {stuCorrect}/{totalQ}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-lg text-xs font-black ${
                                    pct === 100
                                      ? "bg-emerald-600 text-white"
                                      : pct >= 70
                                      ? "bg-emerald-100 text-emerald-800"
                                      : pct >= 40
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-rose-100 text-rose-800"
                                  }`}
                                >
                                  {pct}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>

                    {/* Footer Accuracy Summary Row per Question */}
                    <tfoot className="sticky bottom-0 z-20 bg-slate-100 border-t-2 border-slate-200">
                      <tr>
                        <td className="sticky left-0 z-30 bg-slate-100 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600 border-r border-slate-200">
                          Question Accuracy
                        </td>
                        {activeSession.questions.map((q) => {
                          let qCorrect = 0;
                          const denom = activeSession.students.length;
                          for (const stu of activeSession.students) {
                            const ans = stu.answers?.[q.id];
                            if (
                              ans &&
                              String(ans).toUpperCase() === String(q.correctAnswer).toUpperCase()
                            ) {
                              qCorrect++;
                            }
                          }
                          const qPct = denom > 0 ? Math.round((qCorrect / denom) * 100) : 0;
                          return (
                            <td
                              key={q.id}
                              className="px-2 py-2.5 text-center font-mono text-[11px] font-extrabold text-slate-700 border-r border-slate-200/80 tabular-nums"
                            >
                              {qPct}%
                            </td>
                          );
                        })}
                        <td className="sticky right-0 z-30 bg-slate-100 px-4 py-2.5 text-right font-mono text-xs font-black text-indigo-700 border-l border-slate-200 tabular-nums">
                          {sessionStats.avgPct}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
