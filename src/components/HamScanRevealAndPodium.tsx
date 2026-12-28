import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  Crown,
  FastForward,
  Sparkles,
  Trophy,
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
  playPodiumVictoryFanfareSound,
  playRevealCompleteSound,
  playRevealCorrectSound,
  playRevealWrongSound,
} from "../utils/hamscanAudio";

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
  onSequenceComplete?: (hadCorrect: boolean) => void;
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
          playRevealCompleteSound(anyCorrect, soundEnabledRef.current);
          onSequenceComplete?.(anyCorrect);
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
      onSequenceComplete?.(orderedEntries.some((e) => e.isCorrect));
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
  onContinue,
  onClose,
  hasNextQuestion,
  isQuizEnded = false,
  soundEnabled = true,
}) => {
  useEffect(() => {
    playPodiumVictoryFanfareSound(soundEnabled);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { rankedScores, totalScoredQuestions } = useMemo(() => {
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

    return { rankedScores: list, totalScoredQuestions: denominator };
  }, [students, questions, sessionResults]);

  const top3 = rankedScores.slice(0, 3);
  const totalStu = rankedScores.length;
  const podiumOrder = [
    {
      slot: 2,
      entry: top3[1],
      heightClass: totalStu > 20 ? "h-20 sm:h-24" : "h-28 sm:h-32",
      medalBg: "from-slate-300 to-slate-400 text-slate-900",
      ring: "border-slate-300/60",
    },
    {
      slot: 1,
      entry: top3[0],
      heightClass: totalStu > 20 ? "h-24 sm:h-28" : "h-32 sm:h-40",
      medalBg: "from-amber-300 via-yellow-400 to-amber-500 text-slate-950",
      ring: "border-amber-300 shadow-[0_0_32px_rgba(251,191,36,0.45)]",
    },
    {
      slot: 3,
      entry: top3[2],
      heightClass: totalStu > 20 ? "h-16 sm:h-20" : "h-24 sm:h-28",
      medalBg: "from-orange-300 to-amber-600 text-white",
      ring: "border-orange-300/60",
    },
  ];

  // Dynamically pick dense grid columns so ALL students (up to 40+) fit on one screen simultaneously
  const allStudentsGridCols =
    totalStu <= 8
      ? "grid-cols-2 md:grid-cols-4"
      : totalStu <= 15
      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
      : totalStu <= 24
      ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6"
      : totalStu <= 36
      ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
      : "grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7";

  const isUltraDense = totalStu > 24;

  return (
    <div className="fixed inset-0 z-50 h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white flex flex-col overflow-hidden">
      {/* Compact Top Podium Bar */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-white/10 bg-slate-950/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
            <Trophy size={18} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight">
              Class Podium · {classNameLabel}
            </h2>
            <p className="text-[11px] font-semibold text-indigo-200 tabular-nums">
              {totalScoredQuestions}{" "}
              {totalScoredQuestions === 1 ? "Question" : "Questions"} Scored · {students.length} Students
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <ChevronLeft size={15} />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-lg transition cursor-pointer"
          >
            <span>
              {isQuizEnded ? "Done · Setup" : hasNextQuestion ? "Continue Quiz" : "Finish"}
            </span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* Single-Screen Fit Podium + All Student Scores */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3 flex flex-col justify-between gap-3">
        {/* Compact Top 3 Stage */}
        {top3.length > 0 && (
          <div className="w-full max-w-4xl mx-auto grid grid-cols-3 items-end gap-3 sm:gap-4 shrink-0 pt-1">
            {podiumOrder.map(({ slot, entry, heightClass, medalBg, ring }) => {
              if (!entry) {
                return <div key={slot} />;
              }
              return (
                <motion.div
                  key={entry.student.id}
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{
                    duration: 0.4,
                    delay: slot === 1 ? 0.14 : slot === 2 ? 0.06 : 0.22,
                    ease: "easeOut",
                  }}
                  className="flex flex-col items-center min-w-0"
                >
                  {slot === 1 && (
                    <motion.div
                      animate={{ y: [0, -4, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                      className="mb-0.5 text-amber-300"
                    >
                      <Crown size={24} />
                    </motion.div>
                  )}

                  <div className="text-center mb-1.5 px-1 max-w-full">
                    <div className="text-xs sm:text-sm font-black text-white leading-tight truncate max-w-full">
                      {entry.student.name}
                    </div>
                    <div className="text-[10px] sm:text-[11px] font-bold text-indigo-200 tabular-nums">
                      {entry.correctCount}/{entry.totalScoredQuestions} correct
                    </div>
                  </div>

                  <div
                    className={`w-full ${heightClass} rounded-t-2xl bg-white/10 backdrop-blur-md border-2 ${ring} px-3 py-2 flex flex-row items-center justify-center gap-3`}
                  >
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br ${medalBg} font-black text-sm sm:text-base flex items-center justify-center shadow-md shrink-0`}
                    >
                      {slot}
                    </span>

                    <div className="text-left leading-none">
                      <div className="text-xl sm:text-3xl font-black tracking-tight tabular-nums text-white">
                        {entry.percentage}%
                      </div>
                      <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-0.5 mt-0.5">
                        <Award size={10} />
                        <span>Score</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* All Students Grid Fitted On-Screen */}
        <div className="w-full max-w-[1680px] mx-auto flex-1 min-h-0 flex flex-col gap-2">
          <div className="flex items-center justify-between px-1 shrink-0">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-200">
              All Student Scores ({rankedScores.length})
            </h3>
            <span className="text-xs font-semibold text-indigo-300 tabular-nums">
              {rankedScores.filter((s) => s.percentage === 100 && s.totalScoredQuestions > 0).length} at 100%
            </span>
          </div>

          <div className={`grid ${allStudentsGridCols} gap-1.5 sm:gap-2 flex-1 content-start`}>
            {rankedScores.map((item, idx) => {
              const rank = idx + 1;
              const isPerfect = item.percentage === 100 && item.totalScoredQuestions > 0;
              const isStrong = item.percentage >= 70;
              return (
                <motion.div
                  key={item.student.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.015, 0.3) }}
                  title={`${item.student.name} — ${item.correctCount}/${item.totalScoredQuestions} (${item.percentage}%)`}
                  className={`rounded-xl border ${
                    isUltraDense ? "px-2.5 py-1.5" : "px-3 py-2"
                  } flex items-center justify-between gap-2 min-w-0 ${
                    isPerfect
                      ? "bg-emerald-500/15 border-emerald-400/50"
                      : "bg-white/6 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`w-6 h-6 rounded-md font-mono text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                        rank === 1
                          ? "bg-amber-400 text-slate-950"
                          : rank === 2
                          ? "bg-slate-300 text-slate-950"
                          : rank === 3
                          ? "bg-orange-400 text-slate-950"
                          : "bg-white/10 text-indigo-200"
                      }`}
                    >
                      {rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`${
                          isUltraDense ? "text-[11px] sm:text-xs" : "text-xs sm:text-sm"
                        } font-extrabold text-white truncate leading-tight`}
                      >
                        {item.student.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <div className="flex-1 h-1 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isPerfect
                                ? "bg-emerald-400"
                                : isStrong
                                ? "bg-sky-400"
                                : "bg-amber-400"
                            }`}
                            style={{ width: `${item.percentage}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono font-bold text-indigo-200 tabular-nums shrink-0">
                          {item.correctCount}/{item.totalScoredQuestions}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`px-2 py-1 rounded-lg font-mono text-xs font-black tabular-nums shrink-0 flex items-center gap-0.5 ${
                      isPerfect
                        ? "bg-emerald-500 text-slate-950"
                        : isStrong
                        ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                        : "bg-white/10 text-white"
                    }`}
                  >
                    {isPerfect && <Check size={11} />}
                    <span>{item.percentage}%</span>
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
