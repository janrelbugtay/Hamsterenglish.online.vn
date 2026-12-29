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
      cardBg: "bg-slate-50 border-slate-300",
      medalBg: "from-slate-300 to-slate-500 text-white",
      scoreColor: "text-slate-800",
    },
    {
      slot: 1,
      entry: top3[0],
      cardBg: "bg-amber-50/90 border-amber-400 shadow-[0_6px_22px_rgba(245,158,11,0.18)]",
      medalBg: "from-amber-400 via-yellow-400 to-amber-500 text-slate-950",
      scoreColor: "text-amber-600",
    },
    {
      slot: 3,
      entry: top3[2],
      cardBg: "bg-orange-50/75 border-orange-300",
      medalBg: "from-orange-400 to-amber-600 text-white",
      scoreColor: "text-orange-700",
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

  return (
    <div className="fixed inset-0 z-50 h-screen bg-white text-slate-900 flex flex-col overflow-hidden">
      {/* Crisp White Top Podium Bar */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm shrink-0">
            <Trophy size={20} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 leading-tight">
              Class Podium · {classNameLabel}
            </h2>
            <p className="text-xs font-bold text-slate-500 tabular-nums">
              {totalScoredQuestions}{" "}
              {totalScoredQuestions === 1 ? "Question" : "Questions"} Scored · {students.length} Students ·{" "}
              <span className="text-emerald-600">
                {rankedScores.filter((s) => s.percentage === 100 && s.totalScoredQuestions > 0).length} at 100%
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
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

      {/* Full-Viewport White Stage: Compact Top 3 Champions + Auto-Fitted Full-Screen Student Grid */}
      <div className="flex-1 min-h-0 px-3 sm:px-5 py-2.5 flex flex-col gap-2.5 overflow-y-auto sm:overflow-hidden bg-slate-50/40">
        {/* Compact Top 3 Champions Bar */}
        {top3.length > 0 && (
          <div className="w-full max-w-[1760px] mx-auto grid grid-cols-3 items-stretch gap-2.5 sm:gap-4 shrink-0">
            {podiumOrder.map(({ slot, entry, cardBg, medalBg, scoreColor }) => {
              if (!entry) {
                return <div key={slot} />;
              }
              return (
                <motion.div
                  key={entry.student.id}
                  initial={{ y: 16, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{
                    duration: 0.35,
                    delay: slot === 1 ? 0.12 : slot === 2 ? 0.05 : 0.18,
                    ease: "easeOut",
                  }}
                  className={`rounded-2xl border-2 ${cardBg} px-3 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 min-w-0`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      {slot === 1 && (
                        <Crown
                          size={16}
                          className="text-amber-500 absolute -top-3.5 left-1/2 -translate-x-1/2"
                        />
                      )}
                      <span
                        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br ${medalBg} font-black text-base sm:text-xl flex items-center justify-center shadow-sm`}
                      >
                        {slot}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm sm:text-lg lg:text-xl font-black text-slate-900 leading-tight truncate">
                        {entry.student.name}
                      </div>
                      <div className="text-[11px] sm:text-xs font-bold text-slate-500 tabular-nums flex items-center gap-1">
                        <Award size={12} className="text-amber-500 shrink-0" />
                        <span>
                          {entry.correctCount}/{entry.totalScoredQuestions} correct
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={`text-xl sm:text-3xl font-black tracking-tight tabular-nums shrink-0 ${scoreColor}`}>
                    {entry.percentage}%
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* All Students Grid — Auto-Stretches Across Remaining Viewport Height So Every Name Is Big & Visible */}
        <div className="w-full max-w-[1760px] mx-auto flex-1 min-h-0 flex flex-col">
          <div className={`grid ${gridColsClass} auto-rows-fr gap-2 sm:gap-2.5 flex-1 min-h-0`}>
            {rankedScores.map((item, idx) => {
              const rank = idx + 1;
              const isPerfect = item.percentage === 100 && item.totalScoredQuestions > 0;
              const isStrong = item.percentage >= 70;
              return (
                <motion.div
                  key={item.student.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx * 0.012, 0.25) }}
                  title={`${item.student.name} — ${item.correctCount}/${item.totalScoredQuestions} (${item.percentage}%)`}
                  className={`rounded-2xl border-2 ${cardPadClass} flex items-center justify-between gap-2 min-w-0 h-full shadow-2xs ${
                    isPerfect
                      ? "bg-emerald-50 border-emerald-400"
                      : isStrong
                      ? "bg-white border-sky-200"
                      : "bg-white border-slate-200"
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
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {rank}
                    </span>
                    <div
                      className={`${nameTextClass} font-black text-slate-900 leading-tight break-words line-clamp-2 min-w-0 flex-1`}
                    >
                      {item.student.name}
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-center shrink-0 leading-none">
                    <div
                      className={`px-2 sm:px-2.5 py-1 rounded-xl font-mono ${scoreTextClass} font-black tabular-nums flex items-center gap-0.5 ${
                        isPerfect
                          ? "bg-emerald-600 text-white"
                          : isStrong
                          ? "bg-sky-100 text-sky-800 border border-sky-200"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {isPerfect && <Check size={13} className="stroke-[3]" />}
                      <span>{item.percentage}%</span>
                    </div>
                    <span className="text-[10px] sm:text-xs font-mono font-bold text-slate-400 tabular-nums mt-0.5">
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
