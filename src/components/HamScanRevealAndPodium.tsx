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

// Shared Web Audio synthesizer for crisp classroom reward chimes, wrong tones, and podium fanfare
let sharedRevealAudioCtx: AudioContext | null = null;

function getRevealAudioCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedRevealAudioCtx) {
      sharedRevealAudioCtx = new AudioCtx();
    }
    if (sharedRevealAudioCtx.state === "suspended") {
      sharedRevealAudioCtx.resume().catch(() => {});
    }
    return sharedRevealAudioCtx;
  } catch {
    return null;
  }
}

function playRevealStudentSound(isCorrect: boolean, correctStreak: number) {
  const ctx = getRevealAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (isCorrect) {
      // Bright reward chime that climbs subtly with consecutive correct answers
      const pitchBoost = Math.pow(1.045, Math.min(correctStreak, 10));
      const f1 = 659.25 * pitchBoost; // E5+
      const f2 = 987.77 * pitchBoost; // B5+

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(f1, now);
      osc1.frequency.exponentialRampToValueAtTime(f2, now + 0.085);
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.25);

      // Soft sparkle overtone
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(f2 * 1.5, now + 0.04);
      gain2.gain.setValueAtTime(0.001, now + 0.04);
      gain2.gain.linearRampToValueAtTime(0.07, now + 0.06);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.23);
    } else {
      // Distinct, friendly low wrong buzz (two short descending tones)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(165, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      // Low-pass filter so wrong sound stays warm & non-harsh on classroom speakers
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(620, now);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    }
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

function playPodiumFanfareSound() {
  const ctx = getRevealAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.46);
    });
  } catch {}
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
  onSequenceComplete?: (hadCorrect: boolean) => void;
  hasNextQuestion: boolean;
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
}) => {
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const soundEnabledRef = useRef<boolean>(true);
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
        } else {
          streakRef.current = 0;
        }
        if (soundEnabledRef.current) {
          playRevealStudentSound(entry.isCorrect, streakRef.current);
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
            onClick={() => setSoundEnabled((s) => !s)}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
            title={soundEnabled ? "Mute reveal sound effects" : "Enable reveal sound effects"}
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
}

export const HamScanPodiumOverlay: React.FC<HamScanPodiumOverlayProps> = ({
  classNameLabel,
  students,
  questions,
  sessionResults,
  onContinue,
  onClose,
  hasNextQuestion,
}) => {
  useEffect(() => {
    playPodiumFanfareSound();
  }, []);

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
  const podiumOrder = [
    { slot: 2, entry: top3[1], heightClass: "h-36 sm:h-44", medalBg: "from-slate-300 to-slate-400 text-slate-900", ring: "border-slate-300/60" },
    { slot: 1, entry: top3[0], heightClass: "h-44 sm:h-52", medalBg: "from-amber-300 via-yellow-400 to-amber-500 text-slate-950", ring: "border-amber-300 shadow-[0_0_40px_rgba(251,191,36,0.45)]" },
    { slot: 3, entry: top3[2], heightClass: "h-32 sm:h-36", medalBg: "from-orange-300 to-amber-600 text-white", ring: "border-orange-300/60" },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white flex flex-col overflow-hidden">
      {/* Top Podium Bar */}
      <div className="px-5 sm:px-8 py-4 border-b border-white/10 bg-slate-950/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg">
            <Trophy size={22} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
              Class Podium · {classNameLabel}
            </h2>
            <p className="text-xs font-semibold text-indigo-200 tabular-nums">
              {totalScoredQuestions}{" "}
              {totalScoredQuestions === 1 ? "Question" : "Questions"} Scored · {students.length} Students
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <ChevronLeft size={16} />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-lg transition cursor-pointer"
          >
            <span>{hasNextQuestion ? "Continue Quiz" : "Finish"}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>

      {/* Main Scrollable Podium + Full Class Scores */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-8">
        {/* Top 3 Stage */}
        {top3.length > 0 && (
          <div className="max-w-4xl mx-auto grid grid-cols-3 items-end gap-3 sm:gap-5 pt-6">
            {podiumOrder.map(({ slot, entry, heightClass, medalBg, ring }) => {
              if (!entry) {
                return <div key={slot} />;
              }
              return (
                <motion.div
                  key={entry.student.id}
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{
                    duration: 0.45,
                    delay: slot === 1 ? 0.18 : slot === 2 ? 0.08 : 0.28,
                    ease: "easeOut",
                  }}
                  className="flex flex-col items-center"
                >
                  {slot === 1 && (
                    <motion.div
                      animate={{ y: [0, -6, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                      className="mb-2 text-amber-300"
                    >
                      <Crown size={34} />
                    </motion.div>
                  )}

                  <div className="text-center mb-2.5 px-1 max-w-full">
                    <div className="text-sm sm:text-lg font-black text-white leading-tight break-words">
                      {entry.student.name}
                    </div>
                    <div className="text-[11px] sm:text-xs font-bold text-indigo-200 mt-0.5 tabular-nums">
                      {entry.correctCount}/{entry.totalScoredQuestions} correct
                    </div>
                  </div>

                  <div
                    className={`w-full ${heightClass} rounded-t-3xl bg-white/10 backdrop-blur-md border-2 ${ring} p-3 sm:p-4 flex flex-col items-center justify-between`}
                  >
                    <span
                      className={`w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br ${medalBg} font-black text-base sm:text-xl flex items-center justify-center shadow-md`}
                    >
                      {slot}
                    </span>

                    <div className="text-center">
                      <div className="text-2xl sm:text-4xl font-black tracking-tight tabular-nums text-white">
                        {entry.percentage}%
                      </div>
                      <div className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center justify-center gap-1">
                        <Award size={12} />
                        <span>Score</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Full Class Scores Grid (All Students with Name + Percentage) */}
        <div className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-indigo-200">
              All Student Scores
            </h3>
            <span className="text-xs font-semibold text-indigo-300 tabular-nums">
              {rankedScores.filter((s) => s.percentage === 100).length} at 100%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {rankedScores.map((item, idx) => {
              const rank = idx + 1;
              const isPerfect = item.percentage === 100 && item.totalScoredQuestions > 0;
              const isStrong = item.percentage >= 70;
              return (
                <motion.div
                  key={item.student.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: Math.min(idx * 0.025, 0.45) }}
                  className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${
                    isPerfect
                      ? "bg-emerald-500/15 border-emerald-400/50"
                      : "bg-white/6 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`w-7 h-7 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${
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
                      <div className="text-sm font-extrabold text-white truncate">
                        {item.student.name}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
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
                        <span className="text-[11px] font-mono font-bold text-indigo-200 tabular-nums shrink-0">
                          {item.correctCount}/{item.totalScoredQuestions}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`px-3 py-1.5 rounded-xl font-mono text-sm font-black tabular-nums shrink-0 flex items-center gap-1 ${
                      isPerfect
                        ? "bg-emerald-500 text-slate-950"
                        : isStrong
                        ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                        : "bg-white/10 text-white"
                    }`}
                  >
                    {isPerfect && <Check size={13} />}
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
