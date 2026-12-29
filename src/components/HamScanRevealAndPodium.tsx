import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import Confetti from "react-confetti";
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  Crown,
  FastForward,
  Sparkles,
  Trophy,
  UserCheck,
  UserX,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  AnswerChoice,
  HamScanQuestion,
  HamScanStudent,
  QuestionSessionResult,
  ScannedResponse,
} from "../utils/hamscanEngine";
import {
  StudentFaceSnapshot,
  getStudentInitials,
} from "../utils/hamscanFaceCapture";
import {
  playPodiumVictoryFanfareSound,
  playRevealCompleteSound,
  playRevealCorrectSound,
  playRevealWrongSound,
} from "../utils/hamscanAudio";

const CELEBRATION_COLORS = [
  "#F59E0B",
  "#FACC15",
  "#10B981",
  "#34D399",
  "#3B82F6",
  "#06B6D4",
  "#F43F5E",
  "#A855F7",
  "#FB923C",
];

function useViewportSize() {
  const [size, setSize] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 720,
  }));
  useEffect(() => {
    const onResize = () => {
      setSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

/* ============================================================================
 * 1. FULL-SCREEN SEQUENTIAL REVEAL ANSWER OVERLAY (First Student -> Last Student)
 * ============================================================================ */
interface HamScanRevealOverlayProps {
  classNameLabel: string;
  questionIndex: number;
  totalQuestions: number;
  question: HamScanQuestion;
  students: HamScanStudent[];
  getStudentResponse: (stu: HamScanStudent) => ScannedResponse | undefined;
  onShowPodium: () => void;
  onContinue: () => void;
  onClose: () => void;
  onSequenceComplete?: (hadCorrect: boolean, allCorrect?: boolean) => void;
  hasNextQuestion: boolean;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
}

export const HamScanRevealOverlay: React.FC<HamScanRevealOverlayProps> = ({
  classNameLabel,
  questionIndex,
  totalQuestions,
  question,
  students,
  getStudentResponse,
  onShowPodium,
  onContinue,
  onClose,
  onSequenceComplete,
  hasNextQuestion,
  soundEnabled: soundEnabledProp,
  onToggleSound,
}) => {
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [localSoundEnabled, setLocalSoundEnabled] = useState<boolean>(true);
  const soundEnabled = soundEnabledProp !== undefined ? soundEnabledProp : localSoundEnabled;
  const toggleSound = () => {
    if (onToggleSound) onToggleSound();
    else setLocalSoundEnabled((s) => !s);
  };
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const completedRef = useRef<boolean>(false);
  const streakRef = useRef<number>(0);

  const correctLetter = String(question.correctAnswer || "").trim().toUpperCase() as AnswerChoice;

  // Snapshot student answers at reveal time in exact roster order (first -> last)
  const orderedEntries = useMemo(() => {
    return students.map((stu) => {
      const resp = getStudentResponse(stu);
      const answer = resp ? (String(resp.answer || "").trim().toUpperCase() as AnswerChoice) : null;
      const isCorrect = Boolean(answer && answer === correctLetter);
      return {
        student: stu,
        answer,
        isCorrect,
      };
    });
  }, [students, getStudentResponse, correctLetter]);

  const scannedTotal = useMemo(
    () => orderedEntries.filter((e) => e.answer !== null).length,
    [orderedEntries]
  );

  const isAllCorrect = useMemo(() => {
    const answered = orderedEntries.filter((e) => e.answer !== null);
    return answered.length > 0 && answered.every((e) => e.isCorrect);
  }, [orderedEntries]);

  // Sequential reveal timer: steps smoothly from first student (0) to last student (N-1)
  useEffect(() => {
    setRevealedCount(0);
    setActiveIndex(-1);
    completedRef.current = false;
    streakRef.current = 0;

    if (orderedEntries.length === 0) return;

    let cancelled = false;
    let timerId: number | null = null;
    const scannedStepMs = scannedTotal > 22 ? 220 : scannedTotal > 12 ? 270 : 340;
    const unscannedStepMs = 45;

    const stepTo = (idx: number) => {
      if (cancelled) return;
      if (idx >= orderedEntries.length) {
        setActiveIndex(-1);
        setRevealedCount(orderedEntries.length);
        if (!completedRef.current) {
          completedRef.current = true;
          const anyCorrect = orderedEntries.some((e) => e.isCorrect);
          const answered = orderedEntries.filter((e) => e.answer !== null);
          const allCorrect = answered.length > 0 && answered.every((e) => e.isCorrect);
          playRevealCompleteSound(anyCorrect, soundEnabledRef.current, allCorrect);
          onSequenceComplete?.(anyCorrect, allCorrect);
        }
        return;
      }

      const entry = orderedEntries[idx];
      setActiveIndex(idx);
      setRevealedCount(idx + 1);

      if (entry.answer !== null) {
        if (entry.isCorrect) {
          streakRef.current += 1;
          playRevealCorrectSound(streakRef.current, soundEnabledRef.current);
        } else {
          streakRef.current = 0;
          playRevealWrongSound(soundEnabledRef.current);
        }
      }

      const delay = entry.answer !== null ? scannedStepMs : unscannedStepMs;
      timerId = window.setTimeout(() => stepTo(idx + 1), delay);
    };

    timerId = window.setTimeout(() => stepTo(0), 220);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [question.id, orderedEntries.length, scannedTotal]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRevealAllInstant = () => {
    setRevealedCount(orderedEntries.length);
    setActiveIndex(-1);
    if (!completedRef.current) {
      completedRef.current = true;
      const anyCorrect = orderedEntries.some((e) => e.isCorrect);
      const answered = orderedEntries.filter((e) => e.answer !== null);
      const allCorrect = answered.length > 0 && answered.every((e) => e.isCorrect);
      playRevealCompleteSound(anyCorrect, soundEnabledRef.current, allCorrect);
      onSequenceComplete?.(anyCorrect, allCorrect);
    }
  };

  const isAnimating = revealedCount < orderedEntries.length;

  const { liveCorrect, liveWrong } = useMemo(() => {
    let c = 0;
    let w = 0;
    for (let i = 0; i < Math.min(revealedCount, orderedEntries.length); i++) {
      const e = orderedEntries[i];
      if (e.answer !== null) {
        if (e.isCorrect) c++;
        else w++;
      }
    }
    return { liveCorrect: c, liveWrong: w };
  }, [revealedCount, orderedEntries]);

  const stuCount = orderedEntries.length;
  const gridColsClass =
    stuCount <= 8
      ? "grid-cols-1 sm:grid-cols-2"
      : stuCount <= 16
      ? "grid-cols-2 lg:grid-cols-3"
      : stuCount <= 32
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
      : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

  const correctOptionText = question.options?.[correctLetter] || "";

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      {/* Top Reveal Header */}
      <div className="bg-white border-b border-slate-200 px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-2xs shrink-0">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <span className="px-3 py-1 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-extrabold uppercase tracking-wider shrink-0">
            {classNameLabel} · Q{questionIndex + 1}/{totalQuestions}
          </span>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0">
            <Sparkles size={15} />
            <span className="text-xs font-extrabold uppercase tracking-wider">Correct Answer:</span>
            <span className="font-mono text-base font-black px-2 py-0.5 rounded-lg bg-white text-emerald-700 leading-none">
              {correctLetter}
            </span>
            {correctOptionText && !correctOptionText.startsWith("http") && !correctOptionText.startsWith("data:") && (
              <span className="text-xs font-bold text-emerald-50 max-w-[220px] truncate hidden md:inline">
                {correctOptionText}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono font-extrabold tabular-nums">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
              ✓ {liveCorrect}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
              ✗ {liveWrong}
            </span>
            {!isAnimating && isAllCorrect && (
              <motion.span
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="px-3 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-300 border border-amber-500 text-slate-950 font-sans font-black text-xs inline-flex items-center gap-1 shadow-sm"
              >
                <Sparkles size={13} />
                <span>100% ALL CORRECT!</span>
              </motion.span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
            title={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          {isAnimating && (
            <button
              type="button"
              onClick={handleRevealAllInstant}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <FastForward size={14} />
              <span>Reveal All</span>
            </button>
          )}

          <button
            type="button"
            onClick={onShowPodium}
            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Trophy size={16} />
            <span>Show Podium</span>
          </button>

          <button
            type="button"
            onClick={onContinue}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <span>{hasNextQuestion ? "Continue" : "Done"}</span>
            <ArrowRight size={16} />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition cursor-pointer"
            title="Return to question view"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Full-Screen Student Grid (Matches Full-Screen Class Roster Layout with Answer Letters + Sequential Reward Glow) */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div className={`grid ${gridColsClass} gap-3 sm:gap-4 max-w-[1680px] mx-auto`}>
          {orderedEntries.map((entry, idx) => {
            const isRevealed = idx < revealedCount;
            const isActiveNow = idx === activeIndex;
            const hasAnswer = entry.answer !== null;

            let cardClasses = "bg-white border-slate-200 text-slate-800";
            let badgeClasses = "bg-slate-100 text-slate-400 border-slate-200";

            if (isRevealed) {
              if (!hasAnswer) {
                cardClasses = "bg-slate-100/70 border-slate-200/80 text-slate-400";
                badgeClasses = "bg-slate-200/70 text-slate-400 border-slate-200";
              } else if (entry.isCorrect) {
                cardClasses = isActiveNow
                  ? "bg-gradient-to-r from-emerald-100 via-green-50 to-emerald-100 border-emerald-500 text-emerald-950 ring-4 ring-emerald-400/60 shadow-[0_0_34px_rgba(16,185,129,0.75)] z-10"
                  : "bg-emerald-50/95 border-emerald-400 text-emerald-950 shadow-[0_0_16px_rgba(16,185,129,0.28)]";
                badgeClasses =
                  "bg-emerald-600 text-white border-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.55)]";
              } else {
                cardClasses = isActiveNow
                  ? "bg-gradient-to-r from-rose-100 via-red-50 to-rose-100 border-rose-500 text-rose-950 ring-4 ring-rose-400/60 shadow-[0_0_32px_rgba(244,63,94,0.72)] z-10"
                  : "bg-rose-50/95 border-rose-400 text-rose-950 shadow-[0_0_14px_rgba(244,63,94,0.24)]";
                badgeClasses =
                  "bg-rose-600 text-white border-rose-500 shadow-[0_0_14px_rgba(244,63,94,0.5)]";
              }
            } else if (hasAnswer) {
              // Waiting to be revealed in sequence: yellow scanned glow
              cardClasses = "bg-amber-50/85 border-amber-300 text-slate-900";
              badgeClasses = "bg-amber-400 text-slate-950 border-amber-500";
            }

            const animateProp =
              isActiveNow && hasAnswer
                ? entry.isCorrect
                  ? { scale: [1, 1.06, 1.01] }
                  : { x: [0, -6, 6, -3, 0], scale: [1, 1.03, 1] }
                : { scale: 1, x: 0 };

            return (
              <motion.div
                key={entry.student.id}
                animate={animateProp}
                transition={{ duration: 0.34, ease: "easeOut" }}
                className={`relative overflow-hidden rounded-2xl border-2 px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 transition-colors duration-200 ${cardClasses}`}
              >
                {/* Reward-style Shimmer Sweep when Actively Highlighted */}
                {isActiveNow && hasAnswer && (
                  <motion.div
                    initial={{ x: "-110%" }}
                    animate={{ x: "130%" }}
                    transition={{ duration: 0.48, ease: "easeOut" }}
                    className={`pointer-events-none absolute inset-y-0 w-1/2 skew-x-[-20deg] ${
                      entry.isCorrect
                        ? "bg-gradient-to-r from-transparent via-emerald-300/65 to-transparent"
                        : "bg-gradient-to-r from-transparent via-rose-300/60 to-transparent"
                    }`}
                  />
                )}

                <div className="min-w-0 flex-1 relative z-10">
                  <div className="text-sm sm:text-base font-extrabold tracking-tight leading-snug break-words">
                    {entry.student.name}
                  </div>
                </div>

                {/* Right Pill: Answer LETTER (replaces card number in full-screen reveal) */}
                <div className="relative z-10 flex items-center gap-1.5 shrink-0">
                  <span
                    className={`min-w-[44px] h-9 px-3 rounded-xl border font-mono text-base font-black inline-flex items-center justify-center gap-1 transition-all duration-200 ${badgeClasses}`}
                  >
                    {isRevealed ? (
                      hasAnswer ? (
                        <>
                          <span>{entry.answer}</span>
                          <span className="text-xs">{entry.isCorrect ? "✓" : "✗"}</span>
                        </>
                      ) : (
                        <span>—</span>
                      )
                    ) : hasAnswer ? (
                      <span>{entry.answer}</span>
                    ) : (
                      <span>—</span>
                    )}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. FULL-SCREEN PODIUM & STUDENT PERCENTAGE SCORES OVERLAY
 * ============================================================================ */
export interface StudentPodiumScore {
  student: HamScanStudent;
  correctCount: number;
  answeredCount: number;
  totalScoredQuestions: number;
  percentage: number;
}

interface HamScanPodiumOverlayProps {
  classNameLabel: string;
  students: HamScanStudent[];
  questions: HamScanQuestion[];
  sessionResults: Record<string, QuestionSessionResult>;
  faceSnapshots?: Record<string, StudentFaceSnapshot>;
  onContinue: () => void;
  onClose: () => void;
  hasNextQuestion: boolean;
  isQuizEnded?: boolean;
  soundEnabled?: boolean;
}

export const HamScanPodiumOverlay: React.FC<HamScanPodiumOverlayProps> = ({
  classNameLabel,
  students,
  questions,
  sessionResults,
  faceSnapshots,
  onContinue,
  onClose,
  hasNextQuestion,
  isQuizEnded = false,
  soundEnabled = true,
}) => {
  const [showFaces, setShowFaces] = useState<boolean>(true);
  const [failedFaceUrls, setFailedFaceUrls] = useState<Record<string, boolean>>({});
  const viewport = useViewportSize();
  const [celebrationRunId, setCelebrationRunId] = useState<number>(1);
  const [isConfettiRecycling, setIsConfettiRecycling] = useState<boolean>(true);
  const confettiRecycleTimerRef = useRef<number | null>(null);

  const faceByCardNumber = useMemo(() => {
    const map = new Map<number, StudentFaceSnapshot>();
    if (!faceSnapshots) return map;
    Object.values(faceSnapshots).forEach((snap) => {
      const hasImage = Boolean(snap?.dataUrl || snap?.facePhotoUrl);
      if (snap && typeof snap.cardNumber === "number" && hasImage) {
        const existing = map.get(snap.cardNumber);
        if (
          !existing ||
          (snap.quality || 0) >= (existing.quality || 0) ||
          (Boolean(snap.facePhotoUrl) && !existing.facePhotoUrl)
        ) {
          map.set(snap.cardNumber, snap);
        }
      }
    });
    return map;
  }, [faceSnapshots]);

  const resolveRawFaceUrl = useCallback(
    (stu: HamScanStudent): string | null => {
      const snap = faceSnapshots?.[stu.id] || faceByCardNumber.get(stu.cardNumber);
      // Prefer instant live in-memory dataUrl during same session, then saved persistent URL
      const candidates = [snap?.dataUrl, snap?.facePhotoUrl, stu.facePhotoUrl];
      for (let i = 0; i < candidates.length; i++) {
        const url = candidates[i];
        if (typeof url === "string" && url.trim() && !failedFaceUrls[url]) {
          return url;
        }
      }
      return null;
    },
    [faceSnapshots, faceByCardNumber, failedFaceUrls]
  );

  const capturedFacesCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < students.length; i++) {
      if (resolveRawFaceUrl(students[i])) count++;
    }
    return count;
  }, [students, resolveRawFaceUrl]);

  const getStudentFaceUrl = (stu: HamScanStudent): string | null => {
    if (!showFaces) return null;
    return resolveRawFaceUrl(stu);
  };

  const handleFaceImageError = (failedUrl: string) => {
    if (!failedUrl) return;
    setFailedFaceUrls((prev) => (prev[failedUrl] ? prev : { ...prev, [failedUrl]: true }));
  };

  const { rankedScores, totalScoredQuestions, perfectCount, isAllPerfect100 } = useMemo(() => {
    // Include every question that has been revealed or has at least 1 recorded response
    const scoredQs = questions.filter((q) => {
      const res = sessionResults[q.id];
      if (!res) return false;
      return res.revealed || Object.keys(res.responses || {}).length > 0;
    });

    const denominator = scoredQs.length;

    const list: StudentPodiumScore[] = students.map((stu) => {
      let correctCount = 0;
      let answeredCount = 0;
      for (let i = 0; i < scoredQs.length; i++) {
        const q = scoredQs[i];
        const resMap = sessionResults[q.id]?.responses || {};
        const resp =
          resMap[stu.id] ||
          Object.values(resMap).find((r) => r.cardNumber === stu.cardNumber);
        if (resp) {
          answeredCount++;
          if (
            String(resp.answer || "").trim().toUpperCase() ===
            String(q.correctAnswer || "").trim().toUpperCase()
          ) {
            correctCount++;
          }
        }
      }
      const percentage = denominator > 0 ? Math.round((correctCount / denominator) * 100) : 0;
      return {
        student: stu,
        correctCount,
        answeredCount,
        totalScoredQuestions: denominator,
        percentage,
      };
    });

    list.sort((a, b) => {
      if (b.percentage !== a.percentage) return b.percentage - a.percentage;
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      if (b.answeredCount !== a.answeredCount) return b.answeredCount - a.answeredCount;
      return a.student.cardNumber - b.student.cardNumber;
    });

    const perfect =
      denominator > 0
        ? list.filter((s) => s.percentage === 100).length
        : 0;
    const answeredList = list.filter((s) => s.answeredCount > 0);
    const allPerfect =
      denominator > 0 &&
      answeredList.length > 0 &&
      answeredList.every((s) => s.percentage === 100);

    return {
      rankedScores: list,
      totalScoredQuestions: denominator,
      perfectCount: perfect,
      isAllPerfect100: allPerfect,
    };
  }, [students, questions, sessionResults]);

  const triggerPodiumCelebration = useCallback(
    (playSound = true) => {
      if (playSound) {
        playPodiumVictoryFanfareSound(soundEnabled, isAllPerfect100);
      }
      setCelebrationRunId((id) => id + 1);
      setIsConfettiRecycling(true);
      if (confettiRecycleTimerRef.current) {
        window.clearTimeout(confettiRecycleTimerRef.current);
      }
      const burstMs = isAllPerfect100 ? 6800 : 2800;
      confettiRecycleTimerRef.current = window.setTimeout(() => {
        setIsConfettiRecycling(false);
      }, burstMs);
    },
    [soundEnabled, isAllPerfect100]
  );

  // Trigger iconic "TA-DA!" sound + celebration confetti burst on podium open
  useEffect(() => {
    playPodiumVictoryFanfareSound(soundEnabled, isAllPerfect100);
    setIsConfettiRecycling(true);
    const burstMs = isAllPerfect100 ? 6800 : 2800;
    confettiRecycleTimerRef.current = window.setTimeout(() => {
      setIsConfettiRecycling(false);
    }, burstMs);
    return () => {
      if (confettiRecycleTimerRef.current) {
        window.clearTimeout(confettiRecycleTimerRef.current);
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const top3 = rankedScores.slice(0, 3);
  const totalStu = rankedScores.length;
  const podiumOrder = [
    {
      slot: 2,
      entry: top3[1],
      pedestalHeight: totalStu > 24 ? "h-10 sm:h-12" : "h-14 sm:h-18",
      pedestalStyle:
        "bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 border-slate-400 text-slate-900 shadow-[0_4px_14px_rgba(100,116,139,0.2)]",
      badgeStyle: "bg-white/90 text-slate-800 border border-slate-300",
      avatarSizeClass: totalStu > 24 ? "w-9 h-9 sm:w-11 sm:h-11 text-xs sm:text-sm" : "w-11 h-11 sm:w-14 sm:h-14 text-sm sm:text-base",
      avatarRingClass: "border-slate-300 ring-2 ring-slate-200/80 bg-slate-100 text-slate-700",
    },
    {
      slot: 1,
      entry: top3[0],
      pedestalHeight: totalStu > 24 ? "h-14 sm:h-16" : "h-20 sm:h-24",
      pedestalStyle:
        "bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-500 border-amber-500 text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.35)]",
      badgeStyle: "bg-white/95 text-amber-700 border border-amber-300",
      avatarSizeClass: totalStu > 24 ? "w-11 h-11 sm:w-13 sm:h-13 text-sm sm:text-base" : "w-14 h-14 sm:w-16 sm:h-16 text-base sm:text-lg",
      avatarRingClass: "border-amber-400 ring-4 ring-amber-200/80 bg-amber-50 text-amber-800 shadow-[0_6px_18px_rgba(245,158,11,0.32)]",
    },
    {
      slot: 3,
      entry: top3[2],
      pedestalHeight: totalStu > 24 ? "h-9 sm:h-10" : "h-11 sm:h-14",
      pedestalStyle:
        "bg-gradient-to-b from-orange-300 via-amber-500 to-orange-600 border-orange-500 text-white shadow-[0_4px_14px_rgba(234,88,12,0.22)]",
      badgeStyle: "bg-white/95 text-orange-700 border border-orange-300",
      avatarSizeClass: totalStu > 24 ? "w-9 h-9 sm:w-11 sm:h-11 text-xs sm:text-sm" : "w-11 h-11 sm:w-14 sm:h-14 text-sm sm:text-base",
      avatarRingClass: "border-orange-400 ring-2 ring-orange-200/80 bg-orange-50 text-orange-800",
    },
  ];

  // Smart column count & large typography sized so ALL students fit on one screen with maximum name legibility
  const gridColsClass =
    totalStu <= 6
      ? "grid-cols-2"
      : totalStu <= 12
      ? "grid-cols-2 md:grid-cols-3"
      : totalStu <= 20
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
      : totalStu <= 32
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
      : totalStu <= 42
      ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5"
      : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6";

  const nameTextClass =
    totalStu <= 6
      ? "text-2xl sm:text-3xl lg:text-4xl"
      : totalStu <= 12
      ? "text-xl sm:text-2xl lg:text-3xl"
      : totalStu <= 20
      ? "text-lg sm:text-xl lg:text-2xl"
      : totalStu <= 32
      ? "text-base sm:text-lg lg:text-xl"
      : totalStu <= 42
      ? "text-sm sm:text-base lg:text-lg"
      : "text-xs sm:text-sm lg:text-base";

  const scoreTextClass =
    totalStu <= 12
      ? "text-xl sm:text-2xl"
      : totalStu <= 24
      ? "text-base sm:text-xl"
      : totalStu <= 36
      ? "text-sm sm:text-lg"
      : "text-xs sm:text-base";

  const rankBadgeClass =
    totalStu <= 12
      ? "w-9 h-9 text-base"
      : totalStu <= 24
      ? "w-8 h-8 text-sm"
      : "w-7 h-7 text-xs";

  const cardPadClass =
    totalStu <= 12
      ? "px-4 py-3"
      : totalStu <= 24
      ? "px-3.5 py-2"
      : totalStu <= 36
      ? "px-3 py-1.5"
      : "px-2.5 py-1";

  const cardAvatarClass =
    totalStu <= 12
      ? "w-11 h-11 text-sm"
      : totalStu <= 24
      ? "w-9 h-9 text-xs"
      : totalStu <= 36
      ? "w-8 h-8 text-[11px]"
      : "w-7 h-7 text-[10px]";

  return (
    <div className="fixed inset-0 z-50 h-screen bg-white text-slate-900 flex flex-col overflow-hidden">
      {/* Celebratory Multi-Wave Confetti Overlay (Extra Grand Dual Cannons on 100% All Correct!) */}
      <div className="fixed inset-0 z-[75] pointer-events-none overflow-hidden">
        <Confetti
          key={`main_${celebrationRunId}`}
          width={viewport.w}
          height={viewport.h}
          recycle={isConfettiRecycling}
          numberOfPieces={isAllPerfect100 ? 680 : 280}
          gravity={isAllPerfect100 ? 0.16 : 0.22}
          initialVelocityY={isAllPerfect100 ? { min: -4, max: 14 } : { min: 2, max: 10 }}
          colors={CELEBRATION_COLORS}
        />
        {isAllPerfect100 && (
          <>
            <Confetti
              key={`cannon_l_${celebrationRunId}`}
              width={viewport.w}
              height={viewport.h}
              recycle={isConfettiRecycling}
              numberOfPieces={170}
              gravity={0.2}
              colors={CELEBRATION_COLORS}
              confettiSource={{ x: 0, y: viewport.h * 0.72, w: 12, h: 12 }}
              initialVelocityX={{ min: 5, max: 18 }}
              initialVelocityY={{ min: -19, max: -7 }}
            />
            <Confetti
              key={`cannon_r_${celebrationRunId}`}
              width={viewport.w}
              height={viewport.h}
              recycle={isConfettiRecycling}
              numberOfPieces={170}
              gravity={0.2}
              colors={CELEBRATION_COLORS}
              confettiSource={{ x: Math.max(0, viewport.w - 12), y: viewport.h * 0.72, w: 12, h: 12 }}
              initialVelocityX={{ min: -18, max: -5 }}
              initialVelocityY={{ min: -19, max: -7 }}
            />
          </>
        )}
      </div>

      {/* Crisp White Top Podium Bar */}
      <div className="px-4 sm:px-6 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm shrink-0">
            <Trophy size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 leading-tight">
                Class Podium · {classNameLabel}
              </h2>
              {isAllPerfect100 && (
                <motion.span
                  initial={{ scale: 0.75, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-300 border border-amber-500 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 shadow-xs"
                >
                  <Sparkles size={12} />
                  <span>100% ALL CORRECT!</span>
                </motion.span>
              )}
            </div>
            <p className="text-xs font-bold text-slate-500 tabular-nums">
              {totalScoredQuestions}{" "}
              {totalScoredQuestions === 1 ? "Question" : "Questions"} Scored · {students.length} Students ·{" "}
              <span className="text-emerald-600">{perfectCount} at 100%</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => triggerPodiumCelebration(true)}
            className={`px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
              isAllPerfect100
                ? "bg-amber-400 hover:bg-amber-300 border-amber-500 text-slate-950 shadow-xs"
                : "bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800"
            }`}
            title="Play Ta-Da fanfare and confetti celebration again"
          >
            <Sparkles size={15} />
            <span className="hidden sm:inline">Celebrate</span>
          </button>
          <button
            type="button"
            onClick={() => setShowFaces((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer ${
              showFaces
                ? "bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700"
                : "bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-600"
            }`}
            title={
              showFaces
                ? "Hide captured student faces on podium and score cards"
                : "Show captured student faces on podium and score cards"
            }
          >
            {showFaces ? <UserCheck size={15} /> : <UserX size={15} />}
            <span>
              {showFaces
                ? capturedFacesCount > 0
                  ? `Faces (${capturedFacesCount})`
                  : "Faces On"
                : "Faces Hidden"}
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <ChevronLeft size={16} />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <span>
              {isQuizEnded ? "Done · Setup" : hasNextQuestion ? "Continue Quiz" : "Finish"}
            </span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Full-Viewport White Stage: Stepped 1st/2nd/3rd Podium Stage + Auto-Fitted Full-Screen Student Grid */}
      <div className="flex-1 min-h-0 px-3 sm:px-5 py-2 flex flex-col gap-2.5 overflow-y-auto sm:overflow-hidden bg-white">
        {/* Stepped 3-Tier Podium Stage (2nd Left, 1st Tallest Center, 3rd Right) */}
        {top3.length > 0 && (
          <div className="w-full max-w-4xl mx-auto grid grid-cols-3 items-end gap-3 sm:gap-5 shrink-0 pt-2">
            {podiumOrder.map(
              ({
                slot,
                entry,
                pedestalHeight,
                pedestalStyle,
                badgeStyle,
                avatarSizeClass,
                avatarRingClass,
              }) => {
                if (!entry) {
                  return <div key={slot} />;
                }
                const isPass = entry.percentage >= 50;
                const faceUrl = getStudentFaceUrl(entry.student);
                const initials = getStudentInitials(entry.student.name);

                return (
                  <motion.div
                    key={entry.student.id}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{
                      duration: 0.38,
                      delay: slot === 1 ? 0.14 : slot === 2 ? 0.06 : 0.2,
                      ease: "easeOut",
                    }}
                    className="flex flex-col items-center min-w-0"
                  >
                    {/* Crowned Winner Face Portrait (or Clean Medal Initials Avatar) */}
                    <div className="relative mb-1.5 flex items-center justify-center">
                      {slot === 1 && (
                        <motion.div
                          animate={{ y: [0, -3, 0] }}
                          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                          className="absolute -top-4 left-1/2 -translate-x-1/2 text-amber-500 drop-shadow-xs z-10 pointer-events-none"
                        >
                          <Crown size={20} className="fill-amber-400" />
                        </motion.div>
                      )}
                      {faceUrl ? (
                        <img
                          src={faceUrl}
                          alt={entry.student.name}
                          referrerPolicy="no-referrer"
                          onError={() => handleFaceImageError(faceUrl)}
                          className={`${avatarSizeClass} rounded-full object-cover object-top border-[3px] ${avatarRingClass} shrink-0`}
                        />
                      ) : (
                        <div
                          className={`${avatarSizeClass} rounded-full border-[3px] ${avatarRingClass} font-black tracking-tight flex items-center justify-center select-none shrink-0`}
                        >
                          {initials}
                        </div>
                      )}
                    </div>

                    {/* Winner Name Above Pedestal */}
                    <div className="text-center mb-1 px-1 max-w-full">
                      <div
                        className={`text-sm sm:text-base lg:text-lg font-black leading-tight truncate max-w-full ${
                          isPass ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {entry.student.name}
                      </div>
                      <div className="text-[10px] sm:text-xs font-bold text-slate-500 tabular-nums flex items-center justify-center gap-1">
                        <Award size={11} className="text-amber-500 shrink-0" />
                        <span>
                          {entry.correctCount}/{entry.totalScoredQuestions} correct
                        </span>
                      </div>
                    </div>

                    {/* Stepped Podium Pedestal */}
                    <div
                      className={`w-full ${pedestalHeight} rounded-t-2xl border-2 border-b-0 ${pedestalStyle} px-3 flex items-center justify-center gap-2.5 sm:gap-3`}
                    >
                      <span
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-xl font-black text-sm sm:text-lg flex items-center justify-center shadow-xs shrink-0 ${badgeStyle}`}
                      >
                        {slot}
                      </span>
                      <span className="text-xl sm:text-3xl font-black tracking-tight tabular-nums leading-none">
                        {entry.percentage}%
                      </span>
                    </div>
                  </motion.div>
                );
              }
            )}
          </div>
        )}

        {/* All Students Grid — Red Below 50%, Green at 50% & Above */}
        <div className="w-full max-w-[1760px] mx-auto flex-1 min-h-0 flex flex-col border-t border-slate-200 pt-2">
          <div className={`grid ${gridColsClass} auto-rows-fr gap-1.5 sm:gap-2 flex-1 min-h-0`}>
            {rankedScores.map((item, idx) => {
              const rank = idx + 1;
              const isPerfect = item.percentage === 100 && item.totalScoredQuestions > 0;
              const isBelow50 = item.percentage < 50;
              const faceUrl = getStudentFaceUrl(item.student);
              const showCardAvatar = showFaces && (Boolean(faceUrl) || capturedFacesCount > 0);
              const initials = getStudentInitials(item.student.name);

              return (
                <motion.div
                  key={item.student.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.012, 0.25) }}
                  title={`${item.student.name} — ${item.correctCount}/${item.totalScoredQuestions} (${item.percentage}%)`}
                  className={`rounded-2xl border-2 ${cardPadClass} flex items-center justify-between gap-2 min-w-0 h-full shadow-2xs ${
                    isBelow50
                      ? "bg-rose-50/75 border-rose-300"
                      : isPerfect
                      ? "bg-emerald-50 border-emerald-500"
                      : "bg-emerald-50/55 border-emerald-300"
                  }`}
                >
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                    <span
                      className={`${rankBadgeClass} rounded-lg font-mono font-black flex items-center justify-center shrink-0 tabular-nums ${
                        rank === 1
                          ? "bg-amber-400 text-slate-950 shadow-2xs"
                          : rank === 2
                          ? "bg-slate-300 text-slate-900"
                          : rank === 3
                          ? "bg-orange-400 text-white"
                          : isBelow50
                          ? "bg-rose-100 text-rose-700"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {rank}
                    </span>

                    {showCardAvatar &&
                      (faceUrl ? (
                        <img
                          src={faceUrl}
                          alt={item.student.name}
                          referrerPolicy="no-referrer"
                          onError={() => handleFaceImageError(faceUrl)}
                          className={`${cardAvatarClass} rounded-full object-cover object-top border-2 shrink-0 shadow-2xs ${
                            isBelow50
                              ? "border-rose-400"
                              : isPerfect
                              ? "border-emerald-500"
                              : "border-emerald-400"
                          }`}
                        />
                      ) : (
                        <span
                          className={`${cardAvatarClass} rounded-full border-2 font-black tracking-tight flex items-center justify-center shrink-0 select-none ${
                            isBelow50
                              ? "bg-rose-100/90 border-rose-300 text-rose-700"
                              : "bg-emerald-100/90 border-emerald-300 text-emerald-800"
                          }`}
                        >
                          {initials}
                        </span>
                      ))}

                    <div
                      className={`${nameTextClass} font-black leading-tight break-words line-clamp-2 min-w-0 flex-1 ${
                        isBelow50 ? "text-rose-700" : "text-emerald-800"
                      }`}
                    >
                      {item.student.name}
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-center shrink-0 leading-none">
                    <div
                      className={`px-2 sm:px-2.5 py-1 rounded-xl font-mono ${scoreTextClass} font-black tabular-nums flex items-center gap-0.5 ${
                        isBelow50
                          ? "bg-rose-600 text-white"
                          : isPerfect
                          ? "bg-emerald-600 text-white"
                          : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                      }`}
                    >
                      {isPerfect && <Check size={13} className="stroke-[3]" />}
                      <span>{item.percentage}%</span>
                    </div>
                    <span
                      className={`text-[10px] sm:text-xs font-mono font-bold tabular-nums mt-0.5 ${
                        isBelow50 ? "text-rose-500" : "text-emerald-600"
                      }`}
                    >
                      {item.correctCount}/{item.totalScoredQuestions}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
