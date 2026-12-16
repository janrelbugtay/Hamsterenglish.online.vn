import React, { useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  RefreshCw,
  Volume2,
  VolumeX,
  Eye,
  BookOpen,
} from 'lucide-react';
import { parseOptionContent } from '../utils/mediaAndPresets';
import { isGifMediaUrl } from '../utils/gamePreviewMedia';
import { FullscreenButton } from './FullscreenButton';

export interface UnifiedStudyQuestion {
  id?: string | number;
  text?: string;
  question?: string;
  options?: string[];
  rawOptions?: string[];
  optionImages?: (string | null | undefined)[];
  answerIndex?: number;
  correct?: number;
  correctAnswerText?: string;
  image?: string | null;
  imageUrl?: string | null;
  mediaUrl?: string | null;
  gifUrl?: string | null;
  gif?: string | null;
  questionFormat?: string;
  anagramWord?: string;
  scrambledLetters?: string[];
  targetSentence?: string;
  scrambledWords?: string[];
  explanation?: string;
}

export interface UnifiedStudyModeProps {
  questions: UnifiedStudyQuestion[];
  onClose: () => void;
  backLabel?: string;
  title?: string;
  itemLabel?: string;
  initialIndex?: number;
  containerId?: string;
  zIndexClass?: string;
  showScore?: boolean;
  onPlaySound?: (kind: 'correct' | 'wrong' | 'nav') => void;
}

interface NormalizedStudyOption {
  index: number;
  letter: string;
  text: string;
  imageUrl: string | null;
  isGif: boolean;
}

interface NormalizedStudyItem {
  id: string | number;
  text: string;
  imageUrl: string | null;
  isGif: boolean;
  options: NormalizedStudyOption[];
  answerIndex: number;
  correctAnswerText: string;
  isSingleAnswer: boolean;
  questionFormat?: string;
  anagramWord?: string;
  scrambledLetters?: string[];
  targetSentence?: string;
  scrambledWords?: string[];
  explanation?: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function stripLeadingOptionPrefix(raw: string): string {
  return raw.replace(/^\s*[A-H][).:\-]\s+/i, '').trim();
}

function normalizeStudyItems(rawQuestions: UnifiedStudyQuestion[]): NormalizedStudyItem[] {
  if (!Array.isArray(rawQuestions)) return [];

  return rawQuestions
    .filter((q) => q && typeof q === 'object')
    .map((q, idx) => {
      const rawPrompt = String(q.text ?? q.question ?? '').trim();
      const parsedPrompt = parseOptionContent(rawPrompt);

      const directImg = [q.gifUrl, q.gif, q.image, q.imageUrl, q.mediaUrl, parsedPrompt.imageUrl].find(
        (v) => typeof v === 'string' && v.trim().length > 0
      );
      const imageUrl = directImg ? directImg.trim() : null;
      const text = (parsedPrompt.text || (parsedPrompt.imageUrl ? '' : rawPrompt)).trim();

      const sourceOpts: string[] =
        Array.isArray(q.rawOptions) && q.rawOptions.length > 0
          ? q.rawOptions
          : Array.isArray(q.options)
          ? q.options
          : [];

      const optImages = Array.isArray(q.optionImages) ? q.optionImages : [];
      const rawAnswerIdx =
        typeof q.answerIndex === 'number'
          ? q.answerIndex
          : typeof q.correct === 'number'
          ? q.correct
          : 0;

      const parsedOptions: NormalizedStudyOption[] = [];
      let mappedAnswerIdx = 0;

      sourceOpts.forEach((rawOpt, optIdx) => {
        const str = typeof rawOpt === 'string' ? rawOpt.trim() : '';
        const explicitImg = typeof optImages[optIdx] === 'string' ? optImages[optIdx]!.trim() : '';
        const parsed = parseOptionContent(str);
        const cleanOptText = parsed.text ? stripLeadingOptionPrefix(parsed.text) : '';
        const finalImg = parsed.imageUrl || explicitImg || null;

        if (!cleanOptText && !finalImg) return;

        if (optIdx === rawAnswerIdx) {
          mappedAnswerIdx = parsedOptions.length;
        }

        parsedOptions.push({
          index: parsedOptions.length,
          letter: OPTION_LETTERS[parsedOptions.length] || String(parsedOptions.length + 1),
          text: cleanOptText,
          imageUrl: finalImg,
          isGif: finalImg ? isGifMediaUrl(finalImg) : false,
        });
      });

      const safeAnswerIdx =
        parsedOptions.length > 0 ? Math.min(Math.max(0, mappedAnswerIdx), parsedOptions.length - 1) : 0;

      const isSingleAnswer = parsedOptions.length <= 1;
      const correctAnswerText =
        parsedOptions[safeAnswerIdx]?.text ||
        (typeof q.correctAnswerText === 'string' ? q.correctAnswerText.trim() : '') ||
        '';

      return {
        id: q.id ?? idx + 1,
        text,
        imageUrl,
        isGif: imageUrl ? isGifMediaUrl(imageUrl) : false,
        options: parsedOptions,
        answerIndex: safeAnswerIdx,
        correctAnswerText,
        isSingleAnswer,
        questionFormat: q.questionFormat,
        anagramWord: q.anagramWord,
        scrambledLetters: q.scrambledLetters,
        targetSentence: q.targetSentence,
        scrambledWords: q.scrambledWords,
        explanation: q.explanation,
      };
    })
    .filter((item) => Boolean(item.text || item.imageUrl || item.options.length > 0));
}

/**
 * Automatically sizes text as large as possible within its bounding box
 * without ever clipping, overflowing, or overlapping sibling elements.
 */
interface AutoFitTextProps {
  text: string;
  minPx: number;
  maxPx: number;
  className?: string;
  align?: 'center' | 'left';
  lineHeight?: number;
  noTranslate?: boolean;
}

const AutoFitText: React.FC<AutoFitTextProps> = ({
  text,
  minPx,
  maxPx,
  className = '',
  align = 'center',
  lineHeight = 1.18,
  noTranslate = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(maxPx);

  const recomputeFontSize = useCallback(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const availW = container.clientWidth;
    const availH = container.clientHeight;
    if (availW <= 8 || availH <= 8) return;

    let low = minPx;
    let high = maxPx;
    let best = minPx;

    // Binary search for the largest integer pixel size that fits cleanly
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      textEl.style.fontSize = `${mid}px`;
      textEl.style.lineHeight = `${lineHeight}`;

      const fitsHeight = textEl.scrollHeight <= availH + 2;
      const fitsWidth = textEl.scrollWidth <= availW + 2;

      if (fitsHeight && fitsWidth) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    textEl.style.fontSize = `${best}px`;
    textEl.style.lineHeight = `${lineHeight}`;
    setFontSize(best);
  }, [text, minPx, maxPx, lineHeight]);

  useLayoutEffect(() => {
    recomputeFontSize();
  }, [recomputeFontSize]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      recomputeFontSize();
    });
    observer.observe(container);
    window.addEventListener('resize', recomputeFontSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recomputeFontSize);
    };
  }, [recomputeFontSize]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full min-w-0 min-h-0 flex items-center overflow-hidden ${
        align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
      }`}
    >
      <div
        ref={textRef}
        data-no-translate={noTranslate ? 'true' : undefined}
        style={{
          fontSize: `${fontSize}px`,
          lineHeight,
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
        }}
        className={`w-full max-w-full ${className}`}
      >
        {text}
      </div>
    </div>
  );
};

// Lightweight Web Audio feedback fallback when caller does not supply a custom sound handler
let sharedStudyAudioCtx: AudioContext | null = null;
function playDefaultStudySound(kind: 'correct' | 'wrong' | 'nav') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedStudyAudioCtx) sharedStudyAudioCtx = new AudioCtx();
    if (sharedStudyAudioCtx.state === 'suspended') {
      sharedStudyAudioCtx.resume().catch(() => {});
    }
    const ctx = sharedStudyAudioCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'correct') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (kind === 'wrong') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(175, now + 0.22);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  } catch {
    // Audio playback optional
  }
}

export const UnifiedStudyMode: React.FC<UnifiedStudyModeProps> = ({
  questions,
  onClose,
  backLabel = 'Back',
  title = 'Study Mode',
  itemLabel = 'Question',
  initialIndex = 0,
  containerId = 'unified-study-fullscreen-container',
  zIndexClass = 'z-[125]',
  showScore = true,
  onPlaySound,
}) => {
  const items = useMemo(() => normalizeStudyItems(questions), [questions]);
  const total = items.length;

  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, total - 1))
  );
  const [history, setHistory] = useState<Record<number, { selected: number; isCorrect: boolean }>>({});
  const [placedIndices, setPlacedIndices] = useState<number[]>([]);
  const [singleAnswerRevealed, setSingleAnswerRevealed] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const activeDotRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Clamp index if question list shrinks
  useEffect(() => {
    if (total > 0 && currentIndex >= total) {
      setCurrentIndex(total - 1);
    }
  }, [total, currentIndex]);

  // Smoothly keep the active question dot centered in the bottom nav strip
  useEffect(() => {
    activeDotRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [currentIndex]);

  // Cancel speech synthesis when exiting Study Mode
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, total - 1));
  const currentQ = items[safeIndex] || null;
  const currentAnswerRecord = history[safeIndex] ?? null;
  const selectedOption = currentAnswerRecord ? currentAnswerRecord.selected : null;

  const triggerSound = useCallback(
    (kind: 'correct' | 'wrong' | 'nav') => {
      if (isMuted) return;
      if (onPlaySound) {
        onPlaySound(kind);
      } else {
        playDefaultStudySound(kind);
      }
    },
    [isMuted, onPlaySound]
  );

  const speakCurrentQuestion = useCallback(
    (force = false) => {
      if (!currentQ || (isMuted && !force)) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const toSpeak = currentQ.text || currentQ.correctAnswerText;
      if (!toSpeak) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(toSpeak.replace(/_+/g, ' blank '));
        utter.lang = 'en-US';
        utter.rate = 0.96;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS failures
      }
    },
    [currentQ, isMuted]
  );

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (total <= 0) return;
      const clamped = Math.min(Math.max(0, nextIdx), total - 1);
      if (clamped === safeIndex) return;
      triggerSound('nav');
      setCurrentIndex(clamped);
      setPlacedIndices([]);
      setSingleAnswerRevealed(false);
    },
    [total, safeIndex, triggerSound]
  );

  const handlePrev = useCallback(() => {
    if (safeIndex > 0) {
      goToIndex(safeIndex - 1);
    }
  }, [safeIndex, goToIndex]);

  const handleNext = useCallback(() => {
    if (safeIndex < total - 1) {
      goToIndex(safeIndex + 1);
    } else {
      onClose();
    }
  }, [safeIndex, total, goToIndex, onClose]);

  const handleSelectOption = useCallback(
    (optIdx: number) => {
      if (!currentQ || currentQ.isSingleAnswer || selectedOption !== null) return;
      if (optIdx < 0 || optIdx >= currentQ.options.length) return;
      const isCorrect = optIdx === currentQ.answerIndex;
      triggerSound(isCorrect ? 'correct' : 'wrong');
      setHistory((prev) => ({
        ...prev,
        [safeIndex]: { selected: optIdx, isCorrect },
      }));
    },
    [currentQ, selectedOption, safeIndex, triggerSound]
  );

  const handleRetry = useCallback(() => {
    setPlacedIndices([]);
    setHistory((prev) => {
      const next = { ...prev };
      delete next[safeIndex];
      return next;
    });
  }, [safeIndex]);

  const isAnagram =
    currentQ?.questionFormat === 'anagram' &&
    Array.isArray(currentQ.scrambledLetters) &&
    currentQ.scrambledLetters.length > 0;
  const isArrange =
    currentQ?.questionFormat === 'arrange-words' &&
    Array.isArray(currentQ.scrambledWords) &&
    currentQ.scrambledWords.length > 0;
  const builderTokens: string[] = isAnagram
    ? currentQ?.scrambledLetters || []
    : isArrange
    ? currentQ?.scrambledWords || []
    : [];

  const handleToggleBuilderTile = (tileIdx: number) => {
    if (!currentQ || selectedOption !== null) return;
    setPlacedIndices((prev) => {
      const next = prev.includes(tileIdx)
        ? prev.filter((i) => i !== tileIdx)
        : [...prev, tileIdx];

      if (next.length === builderTokens.length && builderTokens.length > 0) {
        const builtStr = next
          .map((i) => builderTokens[i])
          .join(isAnagram ? '' : ' ')
          .trim();
        const targetStr = (
          isAnagram
            ? (currentQ.anagramWord || currentQ.correctAnswerText || '').replace(/\s+/g, '')
            : currentQ.targetSentence || currentQ.correctAnswerText || ''
        ).trim();
        const isMatch = builtStr.toLowerCase() === targetStr.toLowerCase();
        const chosenOpt = isMatch
          ? currentQ.answerIndex
          : (currentQ.answerIndex + 1) % Math.max(2, currentQ.options.length);
        triggerSound(isMatch ? 'correct' : 'wrong');
        setHistory((h) => ({
          ...h,
          [safeIndex]: { selected: chosenOpt, isCorrect: isMatch },
        }));
      }
      return next;
    });
  };

  // Unified Keyboard Navigation: Left/Right arrows for Previous/Next, A-D / 1-4 to answer, R to read aloud, Esc to exit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (safeIndex < total - 1) {
          goToIndex(safeIndex + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (safeIndex > 0) {
          goToIndex(safeIndex - 1);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        speakCurrentQuestion(true);
      } else if (
        currentQ &&
        !currentQ.isSingleAnswer &&
        !isAnagram &&
        !isArrange &&
        selectedOption === null &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const keyMap: Record<string, number> = {
          '1': 0, a: 0, A: 0,
          '2': 1, b: 1, B: 1,
          '3': 2, c: 2, C: 2,
          '4': 3, d: 3, D: 3,
        };
        const mapped = keyMap[e.key];
        if (mapped !== undefined && mapped < currentQ.options.length) {
          e.preventDefault();
          handleSelectOption(mapped);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    safeIndex,
    total,
    goToIndex,
    onClose,
    speakCurrentQuestion,
    currentQ,
    isAnagram,
    isArrange,
    selectedOption,
    handleSelectOption,
  ]);

  const totalAnswered = Object.keys(history).length;
  const correctCount = Object.values(history).filter((h) => h.isCorrect).length;
  const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
  const allSingleAnswer = items.length > 0 && items.every((it) => it.isSingleAnswer);

  // Dynamic sizing parameters based on viewport width and current question content
  const isCompactViewport = viewportWidth < 768;
  const hasQuestionImg = Boolean(currentQ?.imageUrl);
  const hasQuestionText = Boolean(currentQ?.text);
  const optCount = currentQ?.options.length ?? 0;
  const anyOptionHasImage = Boolean(currentQ?.options.some((o) => Boolean(o.imageUrl)));
  const hasBuilder = isAnagram || isArrange;

  // Smart question font ceiling — huge when text-only, balanced when paired with media or builder
  const questionMaxPx = useMemo(() => {
    if (!currentQ) return 56;
    if (currentQ.isSingleAnswer) {
      return isCompactViewport ? 48 : hasQuestionImg ? 64 : 88;
    }
    if (hasBuilder) {
      return isCompactViewport ? 32 : 46;
    }
    if (hasQuestionImg) {
      return isCompactViewport ? 36 : 56;
    }
    return isCompactViewport ? 44 : optCount <= 2 ? 78 : 68;
  }, [currentQ, isCompactViewport, hasQuestionImg, hasBuilder, optCount]);

  // Smart option font ceiling — huge for 2-option screens, spacious for 4-option 2x2 grids
  const optionMaxPx = useMemo(() => {
    if (anyOptionHasImage) {
      return isCompactViewport ? 24 : optCount <= 2 ? 36 : 28;
    }
    if (optCount <= 2) {
      return isCompactViewport ? 32 : 48;
    }
    if (optCount <= 4) {
      return isCompactViewport ? 26 : 38;
    }
    return isCompactViewport ? 22 : 30;
  }, [anyOptionHasImage, isCompactViewport, optCount]);

  // Smart responsive grid classes for options so they fill the viewport cleanly without scrolling
  const optionsGridClass = useMemo(() => {
    if (optCount <= 2) {
      return 'grid-cols-1 sm:grid-cols-2 grid-rows-2 sm:grid-rows-1';
    }
    if (optCount <= 4) {
      return 'grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2';
    }
    return 'grid-cols-2 lg:grid-cols-3 grid-rows-3 lg:grid-rows-2';
  }, [optCount]);

  const progressPct = total > 0 ? ((safeIndex + 1) / total) * 100 : 0;

  return (
    <div
      id={containerId}
      className={`fixed inset-0 ${zIndexClass} h-[100dvh] w-screen flex flex-col bg-gradient-to-br from-[#131136] via-[#211554] to-[#0f1029] text-white select-none overflow-hidden`}
    >
      {/* Top Progress Bar */}
      <div className="w-full h-1.5 bg-white/10 shrink-0">
        <div
          className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Unified Compact Header */}
      <header className="px-4 sm:px-6 py-2.5 sm:py-3 bg-slate-950/35 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-3.5 py-2 bg-white/12 hover:bg-white/22 border border-white/15 rounded-xl font-bold text-sm text-white transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>

          <div className="hidden sm:flex items-center gap-1.5 text-amber-300 font-bold text-sm truncate">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">{title}</span>
          </div>
        </div>

        {/* Center Question Counter */}
        <div className="font-extrabold text-base sm:text-lg text-white tabular-nums whitespace-nowrap">
          {itemLabel}{' '}
          <span className="text-amber-300 font-black text-lg sm:text-xl">
            {total > 0 ? safeIndex + 1 : 0}
          </span>{' '}
          <span className="text-white/50">/</span> {total}
        </div>

        {/* Right Controls: Clean inline Score + Audio + Fullscreen */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {showScore && !allSingleAnswer && (
            <div className="hidden md:flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white/75 tabular-nums">
              <span className="text-emerald-300 font-bold">Score</span>
              <span className="font-black text-white">
                {correctCount}/{totalAnswered}
              </span>
              <span className="text-white/40" aria-hidden="true">·</span>
              <span className="text-emerald-300 font-bold">{accuracy}%</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const nextMuted = !isMuted;
              setIsMuted(nextMuted);
              if (!nextMuted) {
                speakCurrentQuestion(true);
              } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 bg-white/12 hover:bg-white/22 border border-white/15 text-white rounded-xl flex items-center justify-center transition-colors cursor-pointer"
            title={isMuted ? 'Unmute & Read Aloud (R)' : 'Mute Audio (R to Read Aloud)'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <FullscreenButton
            targetId={containerId}
            className="!w-9 !h-9 sm:!w-10 sm:!h-10 !p-0 flex items-center justify-center !rounded-xl !bg-white/12 hover:!bg-white/22 border border-white/15 !text-white"
          />
        </div>
      </header>

      {/* Main Viewport-Filling Stage (Zero Overflow, Auto-Scaled Typography & Media) */}
      <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-3 sm:py-5 flex flex-col justify-between gap-3 sm:gap-5 overflow-hidden">
        {currentQ ? (
          <>
            {/* Question Zone — Dynamically fills upper space & auto-scales image/GIF + text */}
            <section
              className={`w-full min-h-0 flex flex-col items-center justify-center gap-2 sm:gap-3 ${
                currentQ.isSingleAnswer
                  ? 'flex-1'
                  : anyOptionHasImage
                  ? 'flex-[0.85]'
                  : optCount <= 2
                  ? 'flex-[1.25]'
                  : 'flex-[0.95]'
              }`}
            >
              <div className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-amber-300/90 shrink-0 tabular-nums">
                {itemLabel} {safeIndex + 1}
              </div>

              <div
                className={`w-full flex-1 min-h-0 flex items-center justify-center gap-4 sm:gap-6 lg:gap-10 ${
                  hasQuestionImg && hasQuestionText ? 'flex-col md:flex-row' : 'flex-col'
                }`}
              >
                {hasQuestionImg && currentQ.imageUrl && (
                  <div
                    className={`relative flex items-center justify-center min-h-0 min-w-0 overflow-hidden ${
                      hasQuestionText
                        ? 'h-[45%] md:h-full w-full md:w-[42%] max-w-[460px]'
                        : 'h-full w-full max-w-[780px]'
                    }`}
                  >
                    <img
                      src={currentQ.imageUrl}
                      alt={currentQ.text || `${itemLabel} ${safeIndex + 1}`}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full w-auto h-auto object-contain rounded-2xl bg-white/10 p-1.5 sm:p-2 border border-white/20 shadow-xl"
                    />
                    {currentQ.isGif && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-extrabold tracking-wider uppercase">
                        GIF
                      </span>
                    )}
                  </div>
                )}

                {hasQuestionText && (
                  <div
                    className={`min-h-0 min-w-0 w-full ${
                      hasQuestionImg
                        ? 'flex-1 h-[55%] md:h-full'
                        : 'h-full max-w-6xl'
                    }`}
                  >
                    <AutoFitText
                      text={currentQ.text}
                      minPx={18}
                      maxPx={questionMaxPx}
                      align={hasQuestionImg && !isCompactViewport ? 'left' : 'center'}
                      lineHeight={1.16}
                      className="font-black text-white tracking-tight drop-shadow-sm"
                    />
                  </div>
                )}
              </div>

              {/* Single-Answer Optional Reveal */}
              {currentQ.isSingleAnswer && currentQ.correctAnswerText && currentQ.correctAnswerText !== currentQ.text && (
                <div className="shrink-0 pt-1">
                  {singleAnswerRevealed ? (
                    <div
                      data-no-translate="true"
                      className="px-6 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-black text-xl sm:text-2xl text-center"
                    >
                      {currentQ.correctAnswerText}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSingleAnswerRevealed(true)}
                      className="px-5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-amber-300" />
                      <span>Reveal Answer</span>
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Optional Interactive Anagram / Arrange-Words Tile Builder */}
            {hasBuilder && (
              <section className="w-full max-w-4xl mx-auto shrink-0 bg-white/8 border border-white/15 rounded-2xl p-3 sm:p-4 flex flex-col items-center gap-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  {isAnagram
                    ? 'Click letter tiles in order to spell the word'
                    : 'Click word tiles in order to build the sentence'}
                </div>

                <div className="min-h-11 w-full rounded-xl bg-slate-950/55 border border-dashed border-white/25 px-3 py-2 flex flex-wrap items-center justify-center gap-1.5">
                  {placedIndices.length === 0 ? (
                    <span className="text-white/40 text-xs sm:text-sm font-semibold">
                      Tap tiles below...
                    </span>
                  ) : (
                    placedIndices.map((tileIdx, orderIdx) => (
                      <button
                        key={`placed_${tileIdx}_${orderIdx}`}
                        type="button"
                        onClick={() => handleToggleBuilderTile(tileIdx)}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-black text-sm sm:text-base shadow-sm cursor-pointer hover:bg-amber-300 transition-transform active:scale-95"
                      >
                        {builderTokens[tileIdx]}
                      </button>
                    ))
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {builderTokens.map((token, tileIdx) => {
                    const isUsed = placedIndices.includes(tileIdx);
                    return (
                      <button
                        key={`pool_${token}_${tileIdx}`}
                        type="button"
                        disabled={isUsed || selectedOption !== null}
                        onClick={() => handleToggleBuilderTile(tileIdx)}
                        className={`px-3.5 py-1.5 rounded-lg font-black text-sm sm:text-base border transition-all cursor-pointer ${
                          isUsed
                            ? 'opacity-20 bg-white/5 border-white/10 text-white scale-95'
                            : 'bg-white text-slate-900 border-indigo-200 hover:-translate-y-0.5 shadow-sm'
                        }`}
                      >
                        {token}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Options Grid — Dynamically fills remaining viewport cleanly with auto-scaled text & media */}
            {!currentQ.isSingleAnswer && optCount > 0 && (
              <section
                className={`w-full min-h-0 flex flex-col justify-center ${
                  anyOptionHasImage
                    ? 'flex-[1.25]'
                    : optCount <= 2
                    ? 'flex-[0.85] max-h-[260px]'
                    : 'flex-[1.15]'
                }`}
              >
                <div className={`w-full h-full min-h-0 grid gap-3 sm:gap-4 lg:gap-5 ${optionsGridClass}`}>
                  {currentQ.options.map((opt) => {
                    const isSelected = selectedOption === opt.index;
                    const isCorrectAnswer = opt.index === currentQ.answerIndex;
                    const hasAnswered = selectedOption !== null;
                    const isImageOnly = Boolean(opt.imageUrl) && !opt.text;

                    let cardStyle =
                      'bg-white/10 hover:bg-white/18 border-white/20 text-white hover:border-amber-400/90';

                    if (hasAnswered) {
                      if (isCorrectAnswer) {
                        cardStyle =
                          'bg-emerald-500/90 border-emerald-300 text-white shadow-[0_0_28px_rgba(16,185,129,0.45)] z-10';
                      } else if (isSelected && !isCorrectAnswer) {
                        cardStyle = 'bg-rose-500/90 border-rose-300 text-white';
                      } else {
                        cardStyle = 'bg-white/5 border-white/10 text-white/40 opacity-45';
                      }
                    }

                    return (
                      <button
                        key={opt.index}
                        type="button"
                        onClick={() => handleSelectOption(opt.index)}
                        disabled={hasAnswered}
                        className={`relative w-full h-full min-h-0 min-w-0 px-4 sm:px-6 py-3 sm:py-4 rounded-2xl border-2 transition-all duration-200 flex items-center gap-3 sm:gap-4 text-left overflow-hidden cursor-pointer disabled:cursor-default ${cardStyle}`}
                      >
                        {/* Option Letter Badge */}
                        <span
                          className={`w-9 h-9 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center font-black text-base sm:text-xl shrink-0 ${
                            hasAnswered && isCorrectAnswer
                              ? 'bg-white text-emerald-600'
                              : hasAnswered && isSelected && !isCorrectAnswer
                              ? 'bg-white text-rose-600'
                              : 'bg-white/15 text-white'
                          }`}
                        >
                          {opt.letter}
                        </span>

                        {/* Option Content: Auto-Scaled Image/GIF + Auto-Fitted Text */}
                        <div className="flex-1 h-full min-h-0 min-w-0 flex items-center gap-3 sm:gap-4 overflow-hidden">
                          {opt.imageUrl && (
                            <div
                              className={`relative flex items-center justify-center min-h-0 overflow-hidden shrink-0 ${
                                isImageOnly
                                  ? 'flex-1 h-full w-full'
                                  : 'h-full aspect-square max-w-[42%]'
                              }`}
                            >
                              <img
                                src={opt.imageUrl}
                                alt={opt.text || `Option ${opt.letter}`}
                                referrerPolicy="no-referrer"
                                className="max-h-full max-w-full w-auto h-auto object-contain rounded-xl bg-white/95 p-1 shadow-sm"
                              />
                              {opt.isGif && (
                                <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-extrabold uppercase tracking-wider">
                                  GIF
                                </span>
                              )}
                            </div>
                          )}

                          {opt.text && (
                            <div className="flex-1 h-full min-h-0 min-w-0">
                              <AutoFitText
                                text={opt.text}
                                minPx={15}
                                maxPx={optionMaxPx}
                                align="left"
                                lineHeight={1.2}
                                className="font-extrabold"
                              />
                            </div>
                          )}
                        </div>

                        {/* Compact Result Status Icon (never clips or pushes text out) */}
                        {hasAnswered && isCorrectAnswer && (
                          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white text-emerald-600 flex items-center justify-center shrink-0 shadow-sm">
                            <Check size={20} strokeWidth={3} />
                          </span>
                        )}
                        {hasAnswered && isSelected && !isCorrectAnswer && (
                          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white text-rose-600 flex items-center justify-center shrink-0 shadow-sm">
                            <X size={20} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Compact Result Feedback Strip — NO duplicate Next button! */}
            {selectedOption !== null && !currentQ.isSingleAnswer && (
              <div className="w-full shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15">
                <div className="min-w-0 flex-1 text-sm sm:text-base font-bold truncate">
                  {selectedOption === currentQ.answerIndex ? (
                    <span className="text-emerald-300 font-extrabold">
                      Correct! Well done.
                    </span>
                  ) : (
                    <span className="text-rose-200">
                      Correct answer:{' '}
                      <span className="font-black text-emerald-300" data-no-translate="true">
                        {currentQ.options[currentQ.answerIndex]?.letter}
                        {currentQ.options[currentQ.answerIndex]?.text
                          ? ` — ${currentQ.options[currentQ.answerIndex].text}`
                          : ''}
                      </span>
                    </span>
                  )}
                </div>

                {selectedOption !== currentQ.answerIndex && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="px-3.5 py-1.5 bg-white/15 hover:bg-white/25 rounded-lg font-bold text-xs sm:text-sm text-white transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <RefreshCw size={14} />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-white/60 font-bold text-2xl">
            No questions found in this quiz.
          </div>
        )}
      </main>

      {/* Unified Footer — SINGLE Previous & SINGLE Next Button + Clean Auto-Centering Stepper */}
      <footer className="px-4 sm:px-6 py-2.5 sm:py-3 bg-slate-950/40 backdrop-blur-md border-t border-white/10 flex items-center justify-between gap-3 shrink-0 z-20">
        <button
          type="button"
          onClick={handlePrev}
          disabled={safeIndex === 0}
          className="px-4 sm:px-5 py-2.5 bg-white/12 hover:bg-white/22 disabled:opacity-25 disabled:cursor-not-allowed border border-white/15 rounded-xl font-bold text-sm sm:text-base text-white transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          title="Previous Question (Left Arrow)"
        >
          <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          <span>Previous</span>
        </button>

        {/* Clean Numbered Question Strip (No chunky browser scrollbar) */}
        <div className="flex-1 min-w-0 flex items-center justify-center">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-1 px-1 scrollbar-none">
            {items.map((_, dotIdx) => {
              const record = history[dotIdx];
              const isActive = dotIdx === safeIndex;
              let dotClass = 'bg-white/12 text-white/70 hover:bg-white/22';
              if (isActive) {
                dotClass = 'bg-amber-400 text-slate-950 font-black scale-105 shadow-md';
              } else if (record && !allSingleAnswer) {
                dotClass = record.isCorrect
                  ? 'bg-emerald-500/85 text-white'
                  : 'bg-rose-500/85 text-white';
              }
              return (
                <button
                  key={dotIdx}
                  ref={isActive ? activeDotRef : null}
                  type="button"
                  onClick={() => goToIndex(dotIdx)}
                  className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center transition-all cursor-pointer shrink-0 tabular-nums ${dotClass}`}
                  title={`Go to ${itemLabel} ${dotIdx + 1}`}
                >
                  {dotIdx + 1}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleNext}
          className={`px-4 sm:px-6 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl font-black text-sm sm:text-base transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md ${
            selectedOption !== null ? 'ring-2 ring-amber-200/80' : ''
          }`}
          title={safeIndex < total - 1 ? 'Next Question (Right Arrow)' : 'Finish Study Mode'}
        >
          <span>{safeIndex < total - 1 ? 'Next' : 'Finish'}</span>
          {safeIndex < total - 1 && <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />}
        </button>
      </footer>
    </div>
  );
};
