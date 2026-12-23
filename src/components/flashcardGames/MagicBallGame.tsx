import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Volume2,
  ArrowRight,
  RotateCcw,
  Trophy,
  Sparkles,
  Check,
  X,
  Eye,
  EyeOff,
  BookOpen,
  SkipForward,
  Shuffle,
  Star,
} from 'lucide-react';
import {
  FlashcardGameSharedProps,
  NormalizedFlashcard,
  FlashcardMediaThumb,
  shuffleArray,
} from './flashcardGameUtils';
import { getInstantCartoonPng } from '../../utils/mediaAndPresets';

type BallPhase = 'CLOSED' | 'COUNTDOWN' | 'WRONG_REVEAL' | 'OPENED' | 'SUMMARY';
type PeekStyle = 'peek' | 'shadow' | 'audio';

interface AnalyzedMagicCard {
  id: string;
  word: string;
  media: string;
  clueText: string;
  speakText: string;
}

const MAX_OPTIONS_PER_ROUND = 6;
const COUNTDOWN_SECONDS = 3;

function analyzeFlashcardsForMagicBall(cards: NormalizedFlashcard[]): AnalyzedMagicCard[] {
  return cards
    .map((card, idx) => {
      const word = (card.displayWord || card.frontText || card.backText || `Card ${idx + 1}`).trim();
      const existingMedia = (card.displayMedia || card.frontMedia || card.backMedia || '').trim();
      const autoCartoon = !existingMedia && word ? getInstantCartoonPng(word.toLowerCase()) || '' : '';
      return {
        id: card.id || `mb_${idx}`,
        word,
        media: existingMedia || autoCartoon,
        clueText: (card.clueText || '').trim(),
        speakText: (card.speakText || word).trim(),
      };
    })
    .filter((item) => Boolean(item.word));
}

function buildOptionsForCard(
  target: AnalyzedMagicCard,
  pool: AnalyzedMagicCard[]
): AnalyzedMagicCard[] {
  const seenWords = new Set<string>([target.word.toLowerCase()]);
  const distractors: AnalyzedMagicCard[] = [];

  for (const candidate of shuffleArray(pool)) {
    const key = candidate.word.toLowerCase();
    if (seenWords.has(key)) continue;
    seenWords.add(key);
    distractors.push(candidate);
    if (distractors.length >= MAX_OPTIONS_PER_ROUND - 1) break;
  }

  // Prefer a clean symmetric 6-option or 4-option 2-column reading grid when deck allows
  const desiredTotal =
    distractors.length + 1 >= 6
      ? 6
      : distractors.length + 1 >= 4
      ? 4
      : distractors.length + 1;

  return shuffleArray([target, ...distractors.slice(0, desiredTotal - 1)]);
}

export function MagicBallGame({
  cards,
  teams,
  activeTeamIndex,
  onAwardTeam,
  onNextTurn,
  onSpeakText,
  onPlaySfx,
  onTriggerConfetti,
  onShowPodium,
}: FlashcardGameSharedProps) {
  const analyzedCards = useMemo(() => analyzeFlashcardsForMagicBall(cards), [cards]);

  const [deck, setDeck] = useState<AnalyzedMagicCard[]>(() => shuffleArray(analyzedCards));
  const [roundIdx, setRoundIdx] = useState<number>(0);
  const [phase, setPhase] = useState<BallPhase>('CLOSED');
  const [peekStyle, setPeekStyle] = useState<PeekStyle>('peek');
  const [wrongOptionIds, setWrongOptionIds] = useState<string[]>([]);
  const [pendingOptionId, setPendingOptionId] = useState<string | null>(null);
  const [countdownNum, setCountdownNum] = useState<number>(COUNTDOWN_SECONDS);
  const [shakeCount, setShakeCount] = useState<number>(0);
  const [solvedCount, setSolvedCount] = useState<number>(0);
  const [firstTryStreak, setFirstTryStreak] = useState<number>(0);
  const [lastPointsAwarded, setLastPointsAwarded] = useState<number>(0);
  const [showReviewModal, setShowReviewModal] = useState<boolean>(false);

  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Reset if incoming flashcard deck changes
  useEffect(() => {
    clearTimers();
    setDeck(shuffleArray(analyzedCards));
    setRoundIdx(0);
    setPhase('CLOSED');
    setWrongOptionIds([]);
    setPendingOptionId(null);
    setCountdownNum(COUNTDOWN_SECONDS);
    setSolvedCount(0);
    setFirstTryStreak(0);
    setLastPointsAwarded(0);
  }, [analyzedCards, clearTimers]);

  const currentCard = deck[roundIdx] || null;

  const roundOptions = useMemo(() => {
    if (!currentCard) return [];
    return buildOptionsForCard(currentCard, analyzedCards);
  }, [currentCard, analyzedCards]);

  // Auto-speak word in Audio-Only Mystery mode when a new ball appears
  useEffect(() => {
    if (phase === 'CLOSED' && peekStyle === 'audio' && currentCard?.speakText) {
      const t = window.setTimeout(() => {
        onSpeakText(currentCard.speakText);
      }, 240);
      return () => window.clearTimeout(t);
    }
  }, [phase, peekStyle, currentCard, onSpeakText]);

  const activeTeam = teams[activeTeamIndex] || teams[0];

  const handleSelectOption = (option: AnalyzedMagicCard) => {
    if (!currentCard || phase !== 'CLOSED') return;
    if (wrongOptionIds.includes(option.id)) return;

    clearTimers();
    setPendingOptionId(option.id);
    setCountdownNum(3);
    setPhase('COUNTDOWN');
    onPlaySfx('tick');

    const isCorrect =
      option.id === currentCard.id ||
      option.word.toLowerCase() === currentCard.word.toLowerCase();
    const isFirstTry = wrongOptionIds.length === 0;

    // Beat 2 (1s elapsed)
    const t2 = window.setTimeout(() => {
      setCountdownNum(2);
      onPlaySfx('tick');
    }, 1000);

    // Beat 1 (2s elapsed)
    const t1 = window.setTimeout(() => {
      setCountdownNum(1);
      onPlaySfx('tick');
    }, 2000);

    // Final Verdict (3s elapsed)
    const tReveal = window.setTimeout(() => {
      setPendingOptionId(null);

      if (isCorrect) {
        const points = isFirstTry ? 10 : 5;
        setLastPointsAwarded(points);
        setPhase('OPENED');
        setSolvedCount((prev) => prev + 1);
        setFirstTryStreak((prev) => (isFirstTry ? prev + 1 : 0));
        onPlaySfx('match');
        onTriggerConfetti('match');
        if (currentCard.speakText) {
          onSpeakText(currentCard.speakText);
        }
        onAwardTeam(
          activeTeamIndex,
          points,
          isFirstTry ? `Perfect Catch! +${points}` : `Unlocked! +${points}`,
          false
        );
      } else {
        setWrongOptionIds((prev) => (prev.includes(option.id) ? prev : [...prev, option.id]));
        setShakeCount((c) => c + 1);
        setFirstTryStreak(0);
        setPhase('WRONG_REVEAL');
        onPlaySfx('mismatch');

        const tRecover = window.setTimeout(() => {
          setPhase('CLOSED');
        }, 950);
        timersRef.current.push(tRecover);
      }
    }, 3000);

    timersRef.current.push(t2, t1, tReveal);
  };

  const handleNextBall = useCallback(() => {
    clearTimers();
    if (roundIdx + 1 >= deck.length) {
      setPhase('SUMMARY');
      onPlaySfx('victory');
      onTriggerConfetti('win');
      return;
    }
    onNextTurn();
    setRoundIdx((prev) => prev + 1);
    setWrongOptionIds([]);
    setPendingOptionId(null);
    setCountdownNum(COUNTDOWN_SECONDS);
    setLastPointsAwarded(0);
    setPhase('CLOSED');
    onPlaySfx('deal');
  }, [clearTimers, deck.length, onNextTurn, onPlaySfx, onTriggerConfetti, roundIdx]);

  const handleRestartDeck = () => {
    clearTimers();
    setDeck(shuffleArray(analyzedCards));
    setRoundIdx(0);
    setWrongOptionIds([]);
    setPendingOptionId(null);
    setCountdownNum(COUNTDOWN_SECONDS);
    setSolvedCount(0);
    setFirstTryStreak(0);
    setLastPointsAwarded(0);
    setPhase('CLOSED');
    onPlaySfx('shuffle');
  };

  // Keyboard shortcut: Enter or Space advances once Poké Ball is opened
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showReviewModal) {
        if (e.key === 'Escape') setShowReviewModal(false);
        return;
      }
      if (phase === 'OPENED' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNextBall();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextBall, phase, showReviewModal]);

  if (analyzedCards.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center text-white">
        <div className="max-w-md bg-slate-900/90 border border-white/15 rounded-3xl p-8 space-y-3">
          <p className="text-xl font-black">No flashcards ready yet</p>
          <p className="text-sm text-slate-300 font-semibold">
            Add words and pictures to your flashcard deck to play Magic Ball!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col min-h-0 w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-10 pb-3 select-none">
      {/* Custom Compositor-Only Poké Ball Animations */}
      <style>{`
        @keyframes magicBallFloat {
          0%, 100% { transform: translate3d(0, 0px, 0); }
          50% { transform: translate3d(0, -10px, 0); }
        }
        @keyframes magicBallCountdownRock {
          0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
          18% { transform: translate3d(-13px, -5px, 0) rotate(-17deg) scale(1.05); }
          44% { transform: translate3d(13px, -5px, 0) rotate(17deg) scale(1.06); }
          68% { transform: translate3d(-6px, -2px, 0) rotate(-8deg) scale(1.03); }
          100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
        }
        @keyframes magicCountdownPop {
          0% { transform: scale(1.75); opacity: 0; }
          32% { transform: scale(0.95); opacity: 1; }
          75% { transform: scale(1.05); opacity: 1; }
          100% { transform: scale(0.88); opacity: 0.92; }
        }
        @keyframes magicBallWrongShake {
          0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
          14% { transform: translate3d(-22px, -4px, 0) rotate(-15deg) scale(1.04); }
          30% { transform: translate3d(22px, 2px, 0) rotate(15deg) scale(1.04); }
          46% { transform: translate3d(-17px, -2px, 0) rotate(-11deg) scale(1.02); }
          64% { transform: translate3d(15px, 2px, 0) rotate(9deg) scale(1.01); }
          82% { transform: translate3d(-7px, 0, 0) rotate(-4deg) scale(1); }
        }
        @keyframes magicWrongRingPulse {
          0% { transform: scale(0.7); opacity: 0.95; }
          100% { transform: scale(1.42); opacity: 0; }
        }
        @keyframes magicCardEmerge {
          0% { transform: translate3d(0, 74px, 0) scale(0.16) rotate(-12deg); opacity: 0; }
          52% { transform: translate3d(0, -18px, 0) scale(1.13) rotate(3deg); opacity: 1; }
          78% { transform: translate3d(0, 6px, 0) scale(0.97) rotate(-1deg); opacity: 1; }
          100% { transform: translate3d(0, 0px, 0) scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes magicBurstSpin {
          0% { transform: rotate(0deg) scale(0.78); opacity: 0.72; }
          50% { transform: rotate(180deg) scale(1.08); opacity: 1; }
          100% { transform: rotate(360deg) scale(0.78); opacity: 0.72; }
        }
        @keyframes magicStarPop {
          0% { transform: translate3d(0, 0, 0) scale(0.2); opacity: 0; }
          40% { opacity: 1; }
          100% { transform: translate3d(var(--sx), var(--sy), 0) scale(1.1) rotate(140deg); opacity: 0; }
        }
      `}</style>

      {/* ================================================================== */}
      {/* COMPACT TOP ARENA CONTROL BAR                                      */}
      {/* ================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl bg-[#0b132b]/85 border border-white/15 backdrop-blur-md shadow-xl shrink-0 mb-3">
        {/* Progress & Active Turn */}
        <div className="flex items-center gap-3 text-sm font-bold text-slate-200">
          <span className="font-mono tabular-nums font-black text-amber-300 text-base">
            Ball {Math.min(roundIdx + 1, deck.length)} / {deck.length}
          </span>
          <span className="text-white/30" aria-hidden="true">·</span>
          <span className="text-slate-300 font-extrabold truncate max-w-[160px]">
            {activeTeam ? `${activeTeam.name}'s Turn` : 'Magic Ball'}
          </span>
          {firstTryStreak >= 2 && (
            <>
              <span className="text-white/30 hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline-flex items-center gap-1 text-amber-300 font-black">
                <Star size={14} className="fill-amber-300" />
                {firstTryStreak} Streak
              </span>
            </>
          )}
        </div>

        {/* Center: Peek Mode Segmented Controls */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-white/10">
          <button
            type="button"
            onClick={() => setPeekStyle('peek')}
            className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              peekStyle === 'peek'
                ? 'bg-red-500 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Eye size={13} />
            <span>Crystal Peek</span>
          </button>
          <button
            type="button"
            onClick={() => setPeekStyle('shadow')}
            className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              peekStyle === 'shadow'
                ? 'bg-indigo-500 text-white shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <EyeOff size={13} />
            <span>Shadow</span>
          </button>
          <button
            type="button"
            onClick={() => setPeekStyle('audio')}
            className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              peekStyle === 'audio'
                ? 'bg-amber-400 text-slate-950 shadow'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Volume2 size={13} />
            <span>Audio Only</span>
          </button>
        </div>

        {/* Right: Review Cards & Shuffle/Skip */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowReviewModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow cursor-pointer transition whitespace-nowrap"
          >
            <BookOpen size={14} />
            <span>Review Cards</span>
          </button>
          {phase === 'CLOSED' && (
            <button
              type="button"
              onClick={handleNextBall}
              title="Skip this Poké Ball"
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 font-bold text-xs flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <SkipForward size={13} />
              <span>Skip</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRestartDeck}
            title="Shuffle deck & restart"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 cursor-pointer transition"
          >
            <Shuffle size={14} />
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* MAIN ARENA OR SUMMARY SCREEN                                       */}
      {/* ================================================================== */}
      {phase === 'SUMMARY' ? (
        <div className="flex-1 flex items-center justify-center py-4">
          <div className="w-full max-w-xl rounded-[2rem] bg-gradient-to-br from-[#0f172a]/95 via-[#172554]/95 to-[#1e1b4b]/95 border-[3px] border-b-[8px] border-amber-400 p-8 text-center text-white shadow-2xl space-y-6">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-b from-red-500 via-red-600 to-white border-4 border-slate-900 shadow-[0_0_32px_rgba(250,204,21,0.65)] flex items-center justify-center relative overflow-hidden">
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 bg-slate-900" />
              <div className="relative z-10 w-8 h-8 rounded-full bg-amber-300 border-4 border-slate-900 flex items-center justify-center">
                <Trophy size={14} className="text-slate-950" />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
                All Magic Balls Opened!
              </h2>
              <p className="text-slate-300 font-bold text-base">
                Your class unlocked{' '}
                <span className="font-mono tabular-nums text-amber-300 font-black">
                  {solvedCount} / {deck.length}
                </span>{' '}
                flashcards!
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleRestartDeck}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-b from-red-500 to-rose-600 hover:brightness-110 text-white font-black text-base border-b-4 border-rose-900 flex items-center gap-2 shadow-lg cursor-pointer transition"
              >
                <RotateCcw size={18} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onShowPodium}
                className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base border-b-4 border-amber-600 flex items-center gap-2 shadow-lg cursor-pointer transition"
              >
                <Trophy size={18} />
                <span>Winners Podium</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`relative flex-1 min-h-0 rounded-[2rem] border-2 shadow-[0_24px_64px_rgba(0,0,0,0.55)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center transition-colors duration-300 ${
            phase === 'WRONG_REVEAL'
              ? 'border-rose-500/80 shadow-[0_0_55px_rgba(244,63,94,0.4)]'
              : phase === 'COUNTDOWN'
              ? 'border-amber-400/70'
              : phase === 'OPENED'
              ? 'border-emerald-400/70'
              : 'border-white/15'
          }`}
          style={{
            background:
              phase === 'WRONG_REVEAL'
                ? 'radial-gradient(circle at 28% 52%, rgba(244, 63, 94, 0.28) 0%, rgba(28, 12, 24, 0.94) 55%, rgba(12, 8, 22, 0.98) 100%)'
                : 'radial-gradient(circle at 28% 52%, rgba(56, 189, 248, 0.16) 0%, rgba(15, 23, 42, 0.94) 55%, rgba(8, 12, 30, 0.98) 100%)',
          }}
        >
          {/* Subtle Stadium Grid Lines on Floor */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] opacity-20"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(125,211,252,0.55) 1px, transparent 1px), linear-gradient(to bottom, rgba(125,211,252,0.55) 1px, transparent 1px)',
              backgroundSize: '42px 42px',
              transform: 'perspective(500px) rotateX(62deg)',
              transformOrigin: 'bottom center',
            }}
          />

          {/* ============================================================== */}
          {/* LEFT STAGE: BESPOKE 3D INTERACTIVE POKÉ BALL WITH CARD INSIDE  */}
          {/* ============================================================== */}
          <div className="relative z-10 lg:col-span-6 h-full flex flex-col items-center justify-center p-5 sm:p-8">
            <div className="relative flex flex-col items-center justify-center">
              {/* Radiant Burst Rays & Floating Stars Behind Opened Poké Ball */}
              {phase === 'OPENED' && (
                <>
                  <div
                    className="pointer-events-none absolute w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] rounded-full"
                    style={{
                      background:
                        'conic-gradient(from 0deg, transparent 0deg 22deg, rgba(250,204,21,0.38) 22deg 45deg, transparent 45deg 68deg, rgba(56,189,248,0.3) 68deg 90deg, transparent 90deg 112deg, rgba(250,204,21,0.38) 112deg 135deg, transparent 135deg 158deg, rgba(56,189,248,0.3) 158deg 180deg, transparent 180deg 202deg, rgba(250,204,21,0.38) 202deg 225deg, transparent 225deg 248deg, rgba(56,189,248,0.3) 248deg 270deg, transparent 270deg 292deg, rgba(250,204,21,0.38) 292deg 315deg, transparent 315deg 338deg, rgba(56,189,248,0.3) 338deg 360deg)',
                      filter: 'blur(3px)',
                      animation: 'magicBurstSpin 9s linear infinite',
                    }}
                  />
                  {[
                    { sx: '-140px', sy: '-130px' },
                    { sx: '145px', sy: '-125px' },
                    { sx: '-165px', sy: '15px' },
                    { sx: '165px', sy: '10px' },
                    { sx: '-95px', sy: '-175px' },
                    { sx: '95px', sy: '-170px' },
                  ].map((pos, sIdx) => (
                    <Star
                      key={sIdx}
                      size={26}
                      className="pointer-events-none absolute z-40 text-amber-300 fill-amber-300 drop-shadow-[0_0_12px_rgba(250,204,21,0.95)]"
                      style={
                        {
                          '--sx': pos.sx,
                          '--sy': pos.sy,
                          animation: `magicStarPop 0.85s ease-out ${sIdx * 0.05}s forwards`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </>
              )}

              {/* DRAMATIC INCORRECT SHOCKWAVE RING */}
              {phase === 'WRONG_REVEAL' && (
                <div
                  key={`wrong_ring_${shakeCount}`}
                  className="pointer-events-none absolute w-72 h-72 sm:w-88 sm:h-88 rounded-full border-[6px] border-rose-500 shadow-[0_0_45px_rgba(244,63,94,0.9)]"
                  style={{ animation: 'magicWrongRingPulse 0.72s ease-out forwards' }}
                />
              )}

              {/* 3-2-1 SUSPENSE COUNTDOWN FLOATING OVERLAY */}
              {phase === 'COUNTDOWN' && (
                <div className="pointer-events-none absolute -top-12 sm:-top-14 z-40 flex flex-col items-center">
                  <div
                    key={`cd_${countdownNum}`}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-4 border-white shadow-[0_0_40px_rgba(250,204,21,0.95)] flex items-center justify-center font-mono tabular-nums text-5xl sm:text-6xl font-black text-slate-950"
                    style={{ animation: 'magicCountdownPop 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
                  >
                    {countdownNum}
                  </div>
                </div>
              )}

              {/* BIG RED X FLASH ON INCORRECT EFFECT */}
              {phase === 'WRONG_REVEAL' && (
                <div className="pointer-events-none absolute z-40 flex flex-col items-center gap-2">
                  <div
                    key={`wrong_x_${shakeCount}`}
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-rose-600/95 border-4 border-white shadow-[0_0_45px_rgba(244,63,94,0.95)] flex items-center justify-center"
                    style={{ animation: 'magicCountdownPop 0.65s ease-out forwards' }}
                  >
                    <X size={58} strokeWidth={4} className="text-white" />
                  </div>
                </div>
              )}

              {/* INTERACTIVE POKÉ BALL WRAPPER */}
              <div
                key={`ball_${currentCard?.id}_${phase === 'COUNTDOWN' ? `cd_${countdownNum}` : shakeCount}`}
                onClick={() => {
                  if (phase === 'OPENED' && currentCard?.speakText) {
                    onSpeakText(currentCard.speakText);
                  } else if (phase === 'CLOSED') {
                    onPlaySfx('tick');
                    if (peekStyle === 'audio' && currentCard?.speakText) {
                      onSpeakText(currentCard.speakText);
                    }
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label="Magic Poké Ball"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (currentCard?.speakText && (phase === 'OPENED' || peekStyle === 'audio')) {
                      onSpeakText(currentCard.speakText);
                    }
                  }
                }}
                className="relative w-64 h-64 sm:w-80 sm:h-80 lg:w-[340px] lg:h-[340px] flex items-center justify-center cursor-pointer"
                style={{
                  animation:
                    phase === 'COUNTDOWN'
                      ? 'magicBallCountdownRock 0.95s cubic-bezier(0.36, 0.07, 0.19, 0.97) forwards'
                      : phase === 'WRONG_REVEAL'
                      ? 'magicBallWrongShake 0.65s ease-in-out forwards'
                      : phase === 'CLOSED'
                      ? 'magicBallFloat 3.2s ease-in-out infinite'
                      : undefined,
                }}
              >
                {/* ====================================================== */}
                {/* 1. BOTTOM WHITE HEMISPHERE (DROPS SLIGHTLY WHEN OPEN!) */}
                {/* ====================================================== */}
                <div
                  className="absolute inset-0 rounded-full transition-all duration-500 ease-out"
                  style={{
                    clipPath: 'inset(50% 0 0 0)',
                    transform:
                      phase === 'OPENED'
                        ? 'translate3d(0, 26%, 0) scale(0.94)'
                        : 'translate3d(0, 0, 0)',
                    background:
                      'radial-gradient(circle at 38% 66%, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)',
                    boxShadow:
                      'inset 0 -18px 28px rgba(15, 23, 42, 0.28), 0 18px 36px rgba(0, 0, 0, 0.5)',
                    border: '8px solid #0f172a',
                  }}
                >
                  <div
                    className={`absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-slate-900 transition-opacity duration-300 ${
                      phase === 'OPENED' ? 'opacity-90' : 'opacity-100'
                    }`}
                  />
                </div>

                {/* ====================================================== */}
                {/* 2. INTERIOR CHAMBER IMAGE (VISIBLE INSIDE CRYSTAL BALL */}
                {/*    BEFORE OPENING + POPS OUT HUGE WHEN OPENED!)        */}
                {/* ====================================================== */}
                {phase !== 'OPENED' && currentCard && (
                  <div
                    className="absolute inset-3 rounded-full overflow-hidden flex items-center justify-center pointer-events-none"
                    style={{
                      background:
                        peekStyle === 'audio'
                          ? 'transparent'
                          : 'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.96) 0%, rgba(226,232,240,0.88) 65%, rgba(148,163,184,0.65) 100%)',
                    }}
                  >
                    {peekStyle !== 'audio' && (
                      <div
                        className={`w-[68%] h-[68%] -mt-6 flex items-center justify-center transition-all duration-300 ${
                          peekStyle === 'shadow'
                            ? 'brightness-0 contrast-200 opacity-75 scale-95'
                            : 'opacity-95 scale-100'
                        }`}
                      >
                        {currentCard.media ? (
                          <FlashcardMediaThumb
                            media={currentCard.media}
                            alt="Mystery flashcard inside Poké Ball"
                            className="w-full h-full object-contain drop-shadow-[0_6px_12px_rgba(15,23,42,0.35)]"
                            emojiStyle={{ fontSize: '6.5rem' }}
                          />
                        ) : (
                          <div className="px-4 py-3 rounded-2xl bg-slate-900/85 text-white text-center border-2 border-sky-300/60 shadow-lg">
                            <p className="text-xs font-black uppercase tracking-wider text-sky-300">
                              Clue
                            </p>
                            <p className="text-lg sm:text-xl font-black leading-snug mt-0.5">
                              {currentCard.clueText || 'Listen & Guess!'}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ====================================================== */}
                {/* 3. TOP CRIMSON POKÉ DOME (TRANSLUCENT GLASS IN PEEK    */}
                {/*    MODE, SOLID IN AUDIO MODE, HINGES OPEN ON CORRECT!) */}
                {/* ====================================================== */}
                <div
                  className="absolute inset-0 rounded-full transition-all duration-500 ease-out pointer-events-none"
                  style={{
                    clipPath: 'inset(0 0 49.5% 0)',
                    transformOrigin: '50% 50%',
                    transform:
                      phase === 'OPENED'
                        ? 'translate3d(-12%, -54%, 0) rotate(-26deg) scale(0.9)'
                        : 'translate3d(0, 0, 0) rotate(0deg)',
                    background:
                      peekStyle === 'audio' || phase === 'OPENED'
                        ? 'radial-gradient(circle at 32% 24%, #ff6b6b 0%, #ef4444 42%, #b91c1c 88%, #7f1d1d 100%)'
                        : 'radial-gradient(circle at 32% 24%, rgba(255,115,115,0.48) 0%, rgba(239,68,68,0.34) 48%, rgba(185,28,28,0.52) 86%, rgba(127,29,29,0.68) 100%)',
                    border: '8px solid #0f172a',
                    boxShadow:
                      peekStyle === 'audio'
                        ? 'inset 0 14px 24px rgba(255,255,255,0.28)'
                        : 'inset 0 16px 26px rgba(255,255,255,0.48), inset 0 -10px 18px rgba(153,27,27,0.35)',
                  }}
                >
                  {/* Glossy Curved Poké Ball Specular Highlight */}
                  <div
                    className="absolute top-[11%] left-[15%] w-[34%] h-[18%] rounded-full"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.08) 100%)',
                      transform: 'rotate(-26deg)',
                    }}
                  />
                  <div className="absolute top-[25%] left-[11%] w-[9%] h-[8%] rounded-full bg-white/75" />
                </div>

                {/* ====================================================== */}
                {/* 4. EQUATORIAL BLACK BELT & ICONIC CENTER LATCH BUTTON  */}
                {/* ====================================================== */}
                <div
                  className={`absolute inset-x-1 top-1/2 -translate-y-1/2 flex items-center justify-center transition-all duration-400 pointer-events-none ${
                    phase === 'OPENED' ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
                  }`}
                >
                  <div className="w-full h-6 sm:h-7 bg-slate-950 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.55)]" />

                  <div className="absolute w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-slate-950 flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
                    <div
                      className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full border-[3px] flex items-center justify-center transition-all duration-200 ${
                        phase === 'COUNTDOWN'
                          ? 'bg-amber-300 border-white shadow-[0_0_32px_rgba(250,204,21,1)] scale-110'
                          : phase === 'WRONG_REVEAL'
                          ? 'bg-rose-500 border-rose-200 shadow-[0_0_32px_rgba(244,63,94,1)] scale-105'
                          : 'bg-gradient-to-b from-white via-slate-100 to-slate-200 border-slate-400 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 flex items-center justify-center ${
                          phase === 'COUNTDOWN'
                            ? 'bg-amber-400 border-amber-100 animate-pulse'
                            : phase === 'WRONG_REVEAL'
                            ? 'bg-rose-600 border-white'
                            : peekStyle === 'audio'
                            ? 'bg-amber-400 border-amber-200 animate-pulse'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {peekStyle === 'audio' && phase === 'CLOSED' && (
                          <Volume2 size={14} className="text-slate-950" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* ====================================================== */}
                {/* 5. POPPED-OUT FULL-COLOR FLASHCARD REVEAL (WHEN OPEN!) */}
                {/* ====================================================== */}
                {phase === 'OPENED' && currentCard && (
                  <div
                    className="relative z-30 flex flex-col items-center justify-center"
                    style={{
                      animation: 'magicCardEmerge 0.56s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                    }}
                  >
                    <div className="w-56 h-56 sm:w-68 sm:h-68 rounded-[2rem] bg-white border-[5px] border-amber-300 shadow-[0_0_52px_rgba(250,204,21,0.8),0_20px_42px_rgba(0,0,0,0.58)] p-4 flex flex-col items-center justify-center gap-2">
                      {currentCard.media ? (
                        <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                          <FlashcardMediaThumb
                            media={currentCard.media}
                            alt={currentCard.word}
                            className="w-full h-full object-contain"
                            emojiStyle={{ fontSize: '6.5rem' }}
                          />
                        </div>
                      ) : (
                        <Sparkles size={48} className="text-amber-500" />
                      )}
                      <div className="w-full text-center pt-1.5 border-t border-slate-100">
                        <p className="text-xl sm:text-2xl font-black text-slate-900 leading-tight truncate">
                          {currentCard.word}
                        </p>
                        {currentCard.clueText && (
                          <p className="text-xs font-bold text-slate-500 truncate mt-0.5">
                            {currentCard.clueText}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Arena Spotlight Shadow Pad Beneath Poké Ball */}
              <div
                className={`mt-5 w-52 sm:w-64 h-6 rounded-full transition-all duration-300 ${
                  phase === 'OPENED'
                    ? 'bg-amber-400/35 shadow-[0_0_38px_rgba(250,204,21,0.75)] scale-110'
                    : phase === 'WRONG_REVEAL'
                    ? 'bg-rose-500/45 shadow-[0_0_38px_rgba(244,63,94,0.85)] scale-105'
                    : phase === 'COUNTDOWN'
                    ? 'bg-amber-400/30 shadow-[0_0_30px_rgba(250,204,21,0.55)]'
                    : 'bg-sky-400/25 shadow-[0_0_28px_rgba(56,189,248,0.45)]'
                }`}
              />

              {/* Status Caption / Hear Hint Button Beneath Pedestal */}
              <div className="mt-3 min-h-[40px] flex items-center justify-center text-center">
                {phase === 'OPENED' ? (
                  <div className="inline-flex items-center gap-2 text-emerald-300 font-black text-base sm:text-lg">
                    <Sparkles size={18} className="text-amber-300" />
                    <span>Poké Ball Opened! +{lastPointsAwarded} pts</span>
                  </div>
                ) : phase === 'COUNTDOWN' ? (
                  <div className="inline-flex items-center gap-2 text-amber-300 font-black text-base sm:text-lg tracking-wide">
                    <Sparkles size={17} className="animate-spin" />
                    <span>Opening in {countdownNum}...</span>
                  </div>
                ) : phase === 'WRONG_REVEAL' ? (
                  <div className="inline-flex items-center gap-2 text-rose-300 font-black text-base sm:text-lg">
                    <X size={18} strokeWidth={3.2} />
                    <span>Not that word — Try again!</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => currentCard?.speakText && onSpeakText(currentCard.speakText)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-sky-200 hover:text-white font-extrabold text-sm transition cursor-pointer"
                  >
                    <Volume2 size={16} className="text-amber-300" />
                    <span>Hear Word Hint</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* RIGHT STAGE: TEXT-ONLY READING WORD OPTIONS                    */}
          {/* ============================================================== */}
          <div className="relative z-10 lg:col-span-6 h-full flex flex-col justify-center p-5 sm:p-8 lg:pr-10 gap-5">
            <div className="space-y-1.5 text-center lg:text-left">
              <p className="text-xs sm:text-sm font-black uppercase tracking-widest text-amber-300">
                {phase === 'OPENED'
                  ? 'You Caught the Word!'
                  : phase === 'COUNTDOWN'
                  ? `Checking... ${countdownNum}!`
                  : phase === 'WRONG_REVEAL'
                  ? 'Oops! The Poké Ball Stayed Shut!'
                  : peekStyle === 'audio'
                  ? 'Listen & Read to Unlock'
                  : 'Read & Click the Matching Word'}
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight text-balance">
                What is inside the Magic Ball?
              </h2>
            </div>

            {/* 2-Column Text-Only Reading Buttons */}
            <div
              className={`grid gap-3.5 ${
                roundOptions.length <= 3 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {roundOptions.map((option) => {
                const isTarget =
                  currentCard &&
                  (option.id === currentCard.id ||
                    option.word.toLowerCase() === currentCard.word.toLowerCase());
                const isWrong = wrongOptionIds.includes(option.id);
                const isPending = phase === 'COUNTDOWN' && pendingOptionId === option.id;
                const isRevealedWinner = phase === 'OPENED' && isTarget;
                const isDisabled = phase !== 'CLOSED' || isWrong;

                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleSelectOption(option)}
                    className={`group relative min-h-[72px] sm:min-h-[82px] px-5 py-4 rounded-2xl border-[3px] border-b-[7px] font-black text-xl sm:text-2xl transition-all duration-150 flex items-center justify-between gap-3 text-left ${
                      isRevealedWinner
                        ? 'bg-emerald-400 border-emerald-200 border-b-emerald-700 text-slate-950 scale-[1.03] shadow-[0_0_28px_rgba(16,185,129,0.7)]'
                        : isPending
                        ? 'bg-amber-300 border-white border-b-amber-600 text-slate-950 scale-[1.03] shadow-[0_0_28px_rgba(250,204,21,0.85)]'
                        : isWrong
                        ? 'bg-rose-950/65 border-rose-500/55 border-b-rose-900 text-rose-300/70 line-through cursor-not-allowed opacity-75'
                        : phase !== 'CLOSED'
                        ? 'bg-slate-800/60 border-slate-700/60 border-b-slate-900 text-slate-400 opacity-50 cursor-default'
                        : 'bg-white hover:bg-amber-50 border-slate-200 hover:border-amber-400 border-b-slate-400 hover:border-b-amber-500 text-slate-900 shadow-[0_10px_24px_rgba(0,0,0,0.32)] hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer'
                    }`}
                  >
                    <span className="flex-1 text-center leading-snug break-words">
                      {option.word}
                    </span>

                    {isPending && (
                      <span className="w-8 h-8 rounded-full bg-slate-950 text-amber-300 font-mono tabular-nums text-base font-black flex items-center justify-center shrink-0">
                        {countdownNum}
                      </span>
                    )}
                    {isRevealedWinner && (
                      <span className="w-8 h-8 rounded-full bg-slate-950 text-emerald-300 flex items-center justify-center shrink-0">
                        <Check size={18} strokeWidth={3.2} />
                      </span>
                    )}
                    {isWrong && (
                      <span className="w-7 h-7 rounded-full bg-rose-500/35 text-rose-200 flex items-center justify-center shrink-0">
                        <X size={16} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Bottom Action Bar After Unlocking */}
            <div className="min-h-[64px] flex items-center justify-center lg:justify-start pt-1">
              {phase === 'OPENED' ? (
                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleNextBall}
                    className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 font-black text-lg sm:text-xl border-2 border-yellow-100 border-b-[6px] border-b-orange-700 shadow-[0_12px_30px_rgba(251,191,36,0.45)] active:translate-y-0.5 transition flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {roundIdx + 1 >= deck.length ? 'Finish Magic Balls' : 'Next Magic Ball'}
                    </span>
                    <ArrowRight size={22} strokeWidth={3} />
                  </button>
                  <button
                    type="button"
                    onClick={() => currentCard?.speakText && onSpeakText(currentCard.speakText)}
                    className="px-4 py-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition whitespace-nowrap"
                  >
                    <Volume2 size={18} />
                    <span>Replay Word</span>
                  </button>
                </div>
              ) : phase === 'COUNTDOWN' ? (
                <p className="text-sm sm:text-base font-black text-amber-300">
                  Hold on... counting down {countdownNum}...
                </p>
              ) : phase === 'WRONG_REVEAL' ? (
                <p className="text-sm sm:text-base font-black text-rose-300">
                  Wrong word! Pick another word on the right.
                </p>
              ) : (
                <p className="text-sm font-bold text-slate-400">
                  Click the matching word to start the 3-second Poké Ball countdown!
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* REVIEW CARDS MODAL (QUICK DECK REFERENCE FOR TEACHERS/STUDENTS)    */}
      {/* ================================================================== */}
      {showReviewModal && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowReviewModal(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[82vh] flex flex-col rounded-3xl bg-slate-900 border-2 border-amber-400/60 shadow-2xl overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <BookOpen size={22} className="text-white" />
                <h3 className="text-xl font-black tracking-tight">
                  Review Flashcards ({analyzedCards.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="w-10 h-10 rounded-xl bg-black/25 hover:bg-black/45 flex items-center justify-center cursor-pointer transition"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {analyzedCards.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => item.speakText && onSpeakText(item.speakText)}
                  className="rounded-2xl bg-white text-slate-900 p-3.5 border-2 border-slate-200 hover:border-amber-400 flex flex-col items-center gap-2 shadow-md transition hover:-translate-y-0.5 cursor-pointer text-center"
                >
                  <div className="w-24 h-24 flex items-center justify-center">
                    {item.media ? (
                      <FlashcardMediaThumb
                        media={item.media}
                        alt={item.word}
                        className="w-full h-full object-contain"
                        emojiStyle={{ fontSize: '3.6rem' }}
                      />
                    ) : (
                      <Sparkles size={32} className="text-amber-500" />
                    )}
                  </div>
                  <p className="font-black text-base leading-tight break-words w-full">
                    {item.word}
                  </p>
                  {item.clueText && (
                    <p className="text-xs font-semibold text-slate-500 truncate w-full">
                      {item.clueText}
                    </p>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-600">
                    <Volume2 size={12} />
                    Tap to Hear
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
