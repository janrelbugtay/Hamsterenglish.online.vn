import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Eye,
  EyeOff,
  Sparkles,
  Volume2,
  RotateCcw,
  Check,
  X,
  ArrowRight,
  Trophy,
  HelpCircle,
  Grid,
  Flashlight,
  Turtle,
  Zap,
  Award,
  Layers,
  AlertCircle,
  Play,
  Pause,
  Hand,
} from 'lucide-react';
import { Sumo3DCharacter } from '../Sumo3DCharacter';
import {
  FlashcardGameSharedProps,
  NormalizedFlashcard,
  FlashcardMediaThumb,
  CLASSROOM_TEAM_PALETTES,
  shuffleArray,
} from './flashcardGameUtils';

// Dynamic Smart Board Card Sizing Helper — scales height, grid, image, and typography based on card count
function getSmartBoardCardScale(count: number, hasSidePanel: boolean = false) {
  if (count <= 2) {
    return {
      gridCols: 'grid-cols-1 sm:grid-cols-2',
      cardHeight: 'h-[280px] sm:h-[360px] lg:h-[430px] xl:h-[470px]',
      mediaBox: 'w-36 h-36 sm:w-48 sm:h-48 lg:w-56 lg:h-56',
      wordText: 'text-3xl sm:text-4xl lg:text-5xl',
      backIcon: 64,
    };
  }
  if (count === 3) {
    return {
      gridCols: 'grid-cols-1 sm:grid-cols-3',
      cardHeight: 'h-[250px] sm:h-[330px] lg:h-[400px] xl:h-[440px]',
      mediaBox: 'w-32 h-32 sm:w-40 sm:h-40 lg:w-48 lg:h-48',
      wordText: 'text-2xl sm:text-3xl lg:text-4xl',
      backIcon: 56,
    };
  }
  if (count === 4) {
    return {
      gridCols: hasSidePanel ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4',
      cardHeight: hasSidePanel
        ? 'h-[205px] sm:h-[235px] lg:h-[255px] xl:h-[280px]'
        : 'h-[240px] sm:h-[310px] lg:h-[380px] xl:h-[420px]',
      mediaBox: hasSidePanel
        ? 'w-24 h-24 sm:w-32 sm:h-32 lg:w-36 lg:h-36'
        : 'w-28 h-28 sm:w-36 sm:h-36 lg:w-44 lg:h-44',
      wordText: hasSidePanel ? 'text-2xl sm:text-3xl' : 'text-2xl sm:text-3xl lg:text-4xl',
      backIcon: 52,
    };
  }
  if (count <= 6) {
    return {
      gridCols: 'grid-cols-2 sm:grid-cols-3',
      cardHeight: 'h-[190px] sm:h-[225px] lg:h-[255px] xl:h-[285px]',
      mediaBox: 'w-24 h-24 sm:w-32 sm:h-32 lg:w-36 lg:h-36',
      wordText: 'text-xl sm:text-2xl lg:text-3xl',
      backIcon: 48,
    };
  }
  if (count <= 8) {
    return {
      gridCols: 'grid-cols-2 sm:grid-cols-4',
      cardHeight: 'h-[180px] sm:h-[215px] lg:h-[245px] xl:h-[270px]',
      mediaBox: 'w-20 h-20 sm:w-28 sm:h-28 lg:w-32 lg:h-32',
      wordText: 'text-lg sm:text-2xl lg:text-3xl',
      backIcon: 44,
    };
  }
  return {
    gridCols: 'grid-cols-3 sm:grid-cols-4',
    cardHeight: 'h-[155px] sm:h-[185px] lg:h-[205px]',
    mediaBox: 'w-16 h-16 sm:w-24 sm:h-24',
    wordText: 'text-base sm:text-xl lg:text-2xl',
    backIcon: 36,
  };
}

// ============================================================================
// 1. WHAT'S MISSING? (Flip Back -> Shuffle -> 1 Card Aside -> Teacher Flip & Judge)
// ============================================================================
type MissingPhase = 'MEMORIZE' | 'FLIP_BACK' | 'SHUFFLING' | 'GUESS' | 'REVEALED' | 'SUMMARY';

export function WhatsMissingGame({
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
  const maxBoardSize = Math.min(12, cards.length);
  const [boardSize, setBoardSize] = useState<number>(() => Math.min(12, Math.max(2, cards.length)));
  const [memorizeSeconds, setMemorizeSeconds] = useState<number>(5);
  const [totalRounds] = useState<number>(6);
  const [roundNum, setRoundNum] = useState<number>(1);

  const [phase, setPhase] = useState<MissingPhase>('MEMORIZE');
  const [countdown, setCountdown] = useState<number>(5);
  const [boardCards, setBoardCards] = useState<NormalizedFlashcard[]>([]);
  const [shuffledRemaining, setShuffledRemaining] = useState<NormalizedFlashcard[]>([]);
  const [missingCard, setMissingCard] = useState<NormalizedFlashcard | null>(null);
  const [shuffleStep, setShuffleStep] = useState<number>(0);
  const [teacherVerdict, setTeacherVerdict] = useState<'correct' | 'incorrect' | null>(null);
  const [verdictTeamName, setVerdictTeamName] = useState<string>('');
  const [roundsWon, setRoundsWon] = useState<number>(0);

  const timerRef = useRef<number | null>(null);
  const stepTimersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stepTimersRef.current.forEach((id) => window.clearTimeout(id));
    stepTimersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    stepTimersRef.current.push(id);
    return id;
  }, []);

  const startRound = useCallback(
    (nextRoundNum: number, sizeOverride?: number, secsOverride?: number) => {
      clearTimers();
      if (cards.length < 2) return;

      const effectiveSize = Math.min(cards.length, Math.max(2, sizeOverride ?? boardSize));
      const effectiveSecs = secsOverride ?? memorizeSeconds;

      const picked = shuffleArray(cards).slice(0, effectiveSize);
      const hiddenIdx = Math.floor(Math.random() * picked.length);
      const hidden = picked[hiddenIdx];
      const remaining = shuffleArray(picked.filter((c) => c.id !== hidden.id));

      setRoundNum(nextRoundNum);
      setBoardCards(picked);
      setMissingCard(hidden);
      setShuffledRemaining(remaining);
      setShuffleStep(0);
      setTeacherVerdict(null);
      setVerdictTeamName('');
      setCountdown(effectiveSecs);
      setPhase('MEMORIZE');
      onPlaySfx('deal');
    },
    [boardSize, cards, clearTimers, memorizeSeconds, onPlaySfx]
  );

  // Initialize first round cleanly when cards or question limit changes
  useEffect(() => {
    if (cards.length >= 2) {
      const nextSize = Math.min(12, cards.length);
      setBoardSize(nextSize);
      startRound(1, nextSize, memorizeSeconds);
    }
    return () => {
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  // Choreography: 1) Flip all cards face-down -> 2) Visually shuffle face-down -> 3) Move 1 card aside & flip remaining cards face-up
  const triggerFlipAndShuffle = useCallback(() => {
    clearTimers();
    setPhase('FLIP_BACK');
    onPlaySfx('flip');

    // Step 2: Start face-down shuffling animation after cards turn over
    scheduleTimeout(() => {
      setPhase('SHUFFLING');
      setShuffleStep(1);
      onPlaySfx('shuffle');
      setBoardCards((prev) => shuffleArray(prev));
    }, 620);

    // Mid-shuffle second swap for authentic shell-game motion
    scheduleTimeout(() => {
      setShuffleStep(2);
      setBoardCards((prev) => shuffleArray(prev));
      onPlaySfx('tick');
    }, 1150);

    // Step 3: Place 1 hidden card on the side face-down & flip remaining shuffled cards face-up!
    scheduleTimeout(() => {
      setShuffleStep(0);
      setPhase('GUESS');
      onPlaySfx('flip');
    }, 1720);
  }, [clearTimers, onPlaySfx, scheduleTimeout]);

  // Countdown during MEMORIZE
  useEffect(() => {
    if (phase !== 'MEMORIZE' || memorizeSeconds === 0) return;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    timerRef.current = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          triggerFlipAndShuffle();
          return 0;
        }
        onPlaySfx('tick');
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [phase, memorizeSeconds, onPlaySfx, triggerFlipAndShuffle]);

  const handleTeacherFlipSideCard = () => {
    if (phase !== 'GUESS' || !missingCard) return;
    setPhase('REVEALED');
    onPlaySfx('flip');
    if (missingCard.speakText) {
      onSpeakText(missingCard.speakText);
    }
  };

  const handleMarkCorrect = (teamIdx: number = activeTeamIndex) => {
    if (teacherVerdict !== null) return;
    const awardedTeam = teams[teamIdx] || teams[0];
    setTeacherVerdict('correct');
    setVerdictTeamName(awardedTeam?.name || 'Team');
    setRoundsWon((prev) => prev + 1);
    onPlaySfx('match');
    onAwardTeam(teamIdx, 25, "Spotted what's missing!", true);
    onTriggerConfetti('match');
  };

  const handleMarkIncorrect = () => {
    if (teacherVerdict !== null) return;
    const team = teams[activeTeamIndex] || teams[0];
    setTeacherVerdict('incorrect');
    setVerdictTeamName(team?.name || 'Team');
    onPlaySfx('mismatch');
    onNextTurn();
  };

  const handleNextOrFinish = () => {
    if (roundNum >= totalRounds) {
      setPhase('SUMMARY');
      onPlaySfx('victory');
      onTriggerConfetti('win');
    } else {
      startRound(roundNum + 1);
    }
  };

  if (cards.length < 2) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900/90 border border-white/15 rounded-3xl p-8 text-center text-white shadow-2xl">
          <AlertCircle size={40} className="mx-auto text-amber-400 mb-3" />
          <h3 className="text-xl font-black mb-2">Need at Least 2 Flashcards</h3>
          <p className="text-sm text-slate-300">
            Add at least 2 cards to this deck to play What&apos;s Missing on your Smart Board.
          </p>
        </div>
      </div>
    );
  }

  const activeTeam = teams[activeTeamIndex] || teams[0];
  const isSidePanelVisible = phase === 'GUESS' || phase === 'REVEALED';
  const mainCardsToRender = isSidePanelVisible ? shuffledRemaining : boardCards;
  const isMainFaceDown = phase === 'FLIP_BACK' || phase === 'SHUFFLING';
  const scale = getSmartBoardCardScale(mainCardsToRender.length, isSidePanelVisible);

  // Build available board size options without duplicates
  const sizeOptions = Array.from(
    new Set(
      [4, 6, 8, maxBoardSize]
        .filter((n) => n >= 2 && n <= maxBoardSize)
        .concat(maxBoardSize < 4 ? [maxBoardSize] : [])
    )
  ).sort((a, b) => a - b);

  return (
    <div className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 pb-4 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
      {/* Compact Classroom Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#130d2e]/85 backdrop-blur-md border-2 border-amber-300/40 rounded-2xl px-4 py-2 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-black text-sm sm:text-base tracking-tight text-amber-300">
            What&apos;s Missing?
          </span>
          <span className="text-xs sm:text-sm font-bold text-slate-300">
            Round <span className="font-mono tabular-nums text-white">{roundNum}/{totalRounds}</span>
            {' · '}
            {phase === 'MEMORIZE'
              ? memorizeSeconds > 0
                ? `Study cards (${countdown}s)`
                : 'Study cards (Manual)'
              : phase === 'FLIP_BACK'
              ? 'Turning cards face-down...'
              : phase === 'SHUFFLING'
              ? 'Shuffling & pulling 1 card aside...'
              : phase === 'GUESS'
              ? `${activeTeam?.name}, guess the hidden card on the side!`
              : 'Teacher: Mark Correct or Incorrect'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Dynamic Card Count Selector */}
          <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-bold">
            {sizeOptions.map((n) => {
              const isSelected = boardSize === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setBoardSize(n);
                    startRound(roundNum, n, memorizeSeconds);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    isSelected ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {n} Cards
                </button>
              );
            })}
          </div>

          {/* Timer preset (3s · 5s · 8s · Manual) */}
          <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-bold">
            {[
              { sec: 3, label: '3s' },
              { sec: 5, label: '5s' },
              { sec: 8, label: '8s' },
              { sec: 0, label: 'Manual' },
            ].map((opt) => (
              <button
                key={opt.sec}
                type="button"
                onClick={() => {
                  setMemorizeSeconds(opt.sec);
                  startRound(roundNum, boardSize, opt.sec);
                }}
                className={`px-2.5 py-1 rounded-lg font-mono tabular-nums transition cursor-pointer ${
                  memorizeSeconds === opt.sec
                    ? 'bg-sky-500 text-white font-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {phase === 'MEMORIZE' && (
            <button
              type="button"
              onClick={triggerFlipAndShuffle}
              className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow cursor-pointer transition"
            >
              <EyeOff size={15} />
              <span>Flip &amp; Shuffle Now</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Game Stage */}
      {phase === 'SUMMARY' ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-xl bg-slate-900/90 border-2 border-amber-400/70 rounded-3xl p-8 text-center text-white shadow-2xl space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg">
              <Trophy size={34} />
            </div>
            <div>
              <h2 className="text-3xl font-black tracking-tight">Round Set Complete!</h2>
              <p className="text-slate-300 font-bold mt-1">
                Class got <span className="font-mono text-amber-300">{roundsWon}/{totalRounds}</span> missing cards right!
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRoundsWon(0);
                  startRound(1);
                }}
                className="px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center gap-2 shadow-lg cursor-pointer transition"
              >
                <RotateCcw size={18} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onShowPodium}
                className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center gap-2 shadow-lg cursor-pointer transition"
              >
                <Trophy size={18} />
                <span>Winners Podium</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-3 min-h-0">
          {/* Crisp Status Prompt Strip */}
          {(phase === 'MEMORIZE' || phase === 'FLIP_BACK' || phase === 'SHUFFLING') && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#130d2e]/85 border-2 border-amber-300/45 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
              {phase === 'MEMORIZE' && (
                <>
                  <div className="flex items-center gap-3">
                    {memorizeSeconds > 0 && (
                      <div className="w-11 h-11 rounded-xl bg-amber-400 text-slate-950 font-mono tabular-nums font-black text-2xl flex items-center justify-center shadow-lg shrink-0">
                        {countdown}
                      </div>
                    )}
                    <div>
                      <p className="text-base sm:text-xl font-black leading-tight">
                        Memorize All {boardCards.length} Cards!
                      </p>
                      <p className="text-xs sm:text-sm text-white/80 font-bold">
                        Tap any card to hear it · Next, cards flip face-down, shuffle, and 1 card moves to the side
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={triggerFlipAndShuffle}
                    className="px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition"
                  >
                    <EyeOff size={18} />
                    <span>Flip &amp; Shuffle</span>
                  </button>
                </>
              )}

              {phase === 'FLIP_BACK' && (
                <div className="w-full py-1 text-center flex items-center justify-center gap-2.5">
                  <EyeOff size={22} className="text-amber-300" />
                  <span className="text-lg sm:text-2xl font-black text-amber-200">
                    Turning Cards Face-Down...
                  </span>
                </div>
              )}

              {phase === 'SHUFFLING' && (
                <div className="w-full py-1 text-center flex items-center justify-center gap-2.5">
                  <Sparkles size={22} className="text-amber-300 animate-spin" />
                  <span className="text-lg sm:text-2xl font-black text-sky-200">
                    Shuffling the Deck &amp; Setting 1 Mystery Card Aside!
                  </span>
                </div>
              )}
            </div>
          )}

          {/* MAIN BOARD + SIDE MYSTERY CARD STAGE */}
          <div
            className={`flex-1 min-h-0 flex flex-col lg:flex-row items-stretch gap-4 sm:gap-5 ${
              isSidePanelVisible ? '' : 'justify-center'
            }`}
          >
            {/* Left / Center: Big Dynamic Card Grid */}
            <div className="flex-1 flex flex-col justify-center min-w-0">
              <div className={`grid ${scale.gridCols} gap-3 sm:gap-4 lg:gap-5 w-full`}>
                {mainCardsToRender.map((card, idx) => {
                  // Subtle playful shuffle wiggle when face-down cards swap positions
                  const shuffleOffsetClass =
                    phase === 'SHUFFLING'
                      ? shuffleStep === 1
                        ? idx % 2 === 0
                          ? '-rotate-3 -translate-y-2 scale-[0.97]'
                          : 'rotate-3 translate-y-2 scale-[0.97]'
                        : idx % 2 === 0
                        ? 'rotate-2 translate-x-1 scale-[0.98]'
                        : '-rotate-2 -translate-x-1 scale-[0.98]'
                      : '';

                  return (
                    <div
                      key={card.id}
                      onClick={() => {
                        if (!isMainFaceDown && card.speakText) {
                          onSpeakText(card.speakText);
                        }
                      }}
                      className={`relative w-full ${scale.cardHeight} fc-perspective-stage select-none transition-transform duration-300 ${shuffleOffsetClass} ${
                        !isMainFaceDown ? 'cursor-pointer group' : ''
                      }`}
                    >
                      <div
                        className={`relative w-full h-full rounded-[1.75rem] fc-flip-container transition-transform duration-500 ${
                          isMainFaceDown ? 'fc-flipped-true' : 'fc-flipped-false'
                        }`}
                      >
                        {/* FRONT FACE (Memory Grid Beveled White Card Front) */}
                        <div className="absolute inset-0 rounded-[1.75rem] bg-white border-4 border-b-[9px] border-indigo-300 border-b-indigo-500 group-hover:border-amber-400 group-hover:border-b-amber-500 shadow-[0_14px_30px_rgba(15,23,42,0.45)] p-2.5 flex items-center justify-center fc-card-face-front transition-colors">
                          <div className="w-full h-full rounded-[1.2rem] border-2 border-indigo-100 p-3 sm:p-5 flex flex-col items-center justify-center gap-3 text-center overflow-hidden">
                            {card.displayMedia && (
                              <div className={`${scale.mediaBox} flex items-center justify-center shrink-0`}>
                                <FlashcardMediaThumb
                                  media={card.displayMedia}
                                  alt={card.displayWord}
                                  className="w-full h-full object-contain rounded-2xl"
                                />
                              </div>
                            )}
                            <span
                              className={`${scale.wordText} font-black text-slate-900 leading-tight line-clamp-2 break-words`}
                            >
                              {card.displayWord}
                            </span>
                          </div>
                        </div>

                        {/* BACK FACE (Exact Memory Grid Glossy Purple & Gold Embossed Card Back) */}
                        <div className="absolute inset-0 rounded-[1.75rem] bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 border-4 border-b-[9px] border-amber-300/95 border-b-amber-500/95 shadow-[0_14px_30px_rgba(30,27,75,0.58)] p-2.5 flex items-center justify-center fc-card-face-back">
                          <div className="w-full h-full rounded-[1.2rem] border-2 border-amber-200/65 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.28),transparent_58%)] flex flex-col items-center justify-center relative overflow-hidden">
                            <span className="absolute top-2.5 left-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                            <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                            <span className="absolute bottom-2.5 left-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                            <span className="absolute bottom-2.5 right-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-[3px] border-white shadow-[0_6px_0_rgba(120,53,15,0.65),0_10px_24px_rgba(0,0,0,0.45)] flex items-center justify-center text-slate-950 font-black">
                              <HelpCircle size={scale.backIcon * 0.72} strokeWidth={2.8} />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT SIDE MYSTERY CARD PANEL (Appears after Shuffle: 1 Card Aside, Teacher Clicks to Flip, Then Correct / Incorrect!) */}
            {isSidePanelVisible && missingCard && (
              <div className="w-full lg:w-[340px] xl:w-[400px] shrink-0 bg-[#130d2e]/88 backdrop-blur-md border-2 border-amber-300/65 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-[0_20px_50px_rgba(0,0,0,0.55)] text-white">
                <div className="text-center space-y-1">
                  <p className="text-xs font-black uppercase tracking-widest text-amber-300">
                    {phase === 'GUESS' ? 'Hidden Card on the Side' : 'Missing Card Revealed!'}
                  </p>
                  <h3 className="text-lg sm:text-xl font-black leading-tight">
                    {phase === 'GUESS'
                      ? `${activeTeam?.name}, what card is here?`
                      : teacherVerdict === 'correct'
                      ? `Correct! +25 pts for ${verdictTeamName}`
                      : teacherVerdict === 'incorrect'
                      ? `Incorrect! Next team's turn`
                      : 'Did the students guess right?'}
                  </h3>
                </div>

                {/* Big 3D Flippable Mystery Card on the Side */}
                <button
                  type="button"
                  onClick={() => {
                    if (phase === 'GUESS') {
                      handleTeacherFlipSideCard();
                    } else if (missingCard.speakText) {
                      onSpeakText(missingCard.speakText);
                    }
                  }}
                  className="relative w-full h-[250px] sm:h-[300px] lg:h-[320px] fc-perspective-stage select-none cursor-pointer group text-left"
                >
                  <div
                    className={`relative w-full h-full rounded-[1.85rem] fc-flip-container transition-transform duration-600 ${
                      phase === 'GUESS' ? 'fc-flipped-true' : 'fc-flipped-false'
                    }`}
                  >
                    {/* REVEALED FRONT OF THE MISSING CARD */}
                    <div className="absolute inset-0 rounded-[1.85rem] bg-gradient-to-b from-amber-50 via-white to-emerald-50 border-4 border-b-[9px] border-emerald-400 border-b-emerald-600 ring-4 ring-emerald-400/35 shadow-2xl p-2.5 flex items-center justify-center fc-card-face-front">
                      <div className="w-full h-full rounded-[1.25rem] border-2 border-emerald-200 p-4 flex flex-col items-center justify-center gap-3 text-center">
                        {missingCard.displayMedia && (
                          <div className="w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center shrink-0">
                            <FlashcardMediaThumb
                              media={missingCard.displayMedia}
                              alt={missingCard.displayWord}
                              className="w-full h-full object-contain rounded-2xl"
                            />
                          </div>
                        )}
                        <span className="text-3xl sm:text-4xl font-black text-slate-900 leading-tight line-clamp-2">
                          {missingCard.displayWord}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                          <Volume2 size={14} /> Tap card to hear again
                        </span>
                      </div>
                    </div>

                    {/* FACE-DOWN SIDE MYSTERY CARD BACK (Exact Memory Grid Glossy Purple & Gold Style) */}
                    <div className="absolute inset-0 rounded-[1.85rem] bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 border-4 border-b-[9px] border-amber-300/95 border-b-amber-500/95 shadow-[0_18px_40px_rgba(30,27,75,0.65)] p-3 flex items-center justify-center fc-card-face-back group-hover:-translate-y-1 group-hover:brightness-110 transition-all">
                      <div className="w-full h-full rounded-[1.25rem] border-2 border-amber-200/70 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.28),transparent_58%)] flex flex-col items-center justify-center gap-3 text-center px-4 relative overflow-hidden">
                        <span className="absolute top-3 left-3 w-2.5 h-2.5 rotate-45 bg-amber-300/85 rounded-[2px]" />
                        <span className="absolute top-3 right-3 w-2.5 h-2.5 rotate-45 bg-amber-300/85 rounded-[2px]" />
                        <span className="absolute bottom-3 left-3 w-2.5 h-2.5 rotate-45 bg-amber-300/85 rounded-[2px]" />
                        <span className="absolute bottom-3 right-3 w-2.5 h-2.5 rotate-45 bg-amber-300/85 rounded-[2px]" />
                        <div className="w-20 h-20 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-[3px] border-white shadow-[0_6px_0_rgba(120,53,15,0.65),0_10px_24px_rgba(0,0,0,0.45)] flex items-center justify-center text-slate-950 group-hover:scale-110 transition-transform">
                          <HelpCircle size={44} strokeWidth={2.8} />
                        </div>
                        <div>
                          <div className="text-xl sm:text-2xl font-black text-amber-200 drop-shadow">
                            MISSING CARD
                          </div>
                          <div className="text-xs sm:text-sm font-extrabold text-white/90 mt-1">
                            Teacher: Click to Flip Card
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </button>

                {/* Teacher Controls Below Side Card */}
                {phase === 'GUESS' ? (
                  <button
                    type="button"
                    onClick={handleTeacherFlipSideCard}
                    className="w-full min-h-[58px] py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-black text-base sm:text-lg flex items-center justify-center gap-2 shadow-[0_5px_0_#b45309] active:translate-y-0.5 cursor-pointer transition"
                  >
                    <Eye size={20} />
                    <span>Flip Missing Card</span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    {teacherVerdict === null ? (
                      <>
                        {/* Primary Teacher Choice: CORRECT vs INCORRECT */}
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleMarkCorrect(activeTeamIndex)}
                            className="min-h-[60px] py-3 px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base sm:text-lg flex items-center justify-center gap-2 shadow-[0_5px_0_#047857] active:translate-y-0.5 cursor-pointer transition"
                          >
                            <Check size={22} strokeWidth={3} />
                            <span>Correct</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleMarkIncorrect}
                            className="min-h-[60px] py-3 px-4 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-black text-base sm:text-lg flex items-center justify-center gap-2 shadow-[0_5px_0_#9f1239] active:translate-y-0.5 cursor-pointer transition"
                          >
                            <X size={22} strokeWidth={3} />
                            <span>Incorrect</span>
                          </button>
                        </div>

                        {/* Optional: Quick-award another buzzing team */}
                        {teams.length > 1 && (
                          <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                            <span className="text-[11px] font-bold text-slate-400 w-full text-center">
                              Or award +25 pts to another team:
                            </span>
                            {teams.map((t, idx) => {
                              const pal = CLASSROOM_TEAM_PALETTES[t.colorIdx % CLASSROOM_TEAM_PALETTES.length];
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => handleMarkCorrect(idx)}
                                  className={`px-2.5 py-1 rounded-xl text-xs font-black ${pal.btnBg} cursor-pointer transition`}
                                >
                                  +25 {t.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="space-y-2.5">
                        <div
                          className={`px-4 py-3 rounded-2xl border-2 text-center font-black text-sm sm:text-base flex items-center justify-center gap-2 ${
                            teacherVerdict === 'correct'
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-rose-500/20 border-rose-400 text-rose-200'
                          }`}
                        >
                          {teacherVerdict === 'correct' ? (
                            <>
                              <Check size={20} strokeWidth={3} />
                              <span>Correct! +25 pts to {verdictTeamName}</span>
                            </>
                          ) : (
                            <>
                              <X size={20} strokeWidth={3} />
                              <span>Incorrect · Turn passed</span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleNextOrFinish}
                          className="w-full min-h-[58px] py-3.5 px-5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base sm:text-lg flex items-center justify-center gap-2 shadow-[0_5px_0_#b45309] active:translate-y-0.5 cursor-pointer transition"
                        >
                          <span>{roundNum >= totalRounds ? 'Finish Set' : 'Next Round'}</span>
                          <ArrowRight size={20} />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. REVEAL & GUESS (Hamster English Flashlight Spotlight & Tile Peel Grid)
// ============================================================================
type RevealMode = 'tiles' | 'spotlight';
type RevealPhase = 'PEELING' | 'REVEALED' | 'SUMMARY';
type SweepSpeed = 'slow' | 'normal' | 'fast';

export function RevealGuessGame({
  cards,
  teams,
  activeTeamIndex,
  onAwardTeam,
  onSpeakText,
  onPlaySfx,
  onTriggerConfetti,
  onShowPodium,
}: FlashcardGameSharedProps) {
  const [deckOrder, setDeckOrder] = useState<NormalizedFlashcard[]>(() => shuffleArray(cards));
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [revealMode, setRevealMode] = useState<RevealMode>('spotlight');
  const [gridDim, setGridDim] = useState<3 | 4>(3);
  const [beamSize, setBeamSize] = useState<'S' | 'M' | 'L'>('M');
  const [autoSpotlight, setAutoSpotlight] = useState<boolean>(true);
  const [sweepSpeed, setSweepSpeed] = useState<SweepSpeed>('normal');
  const [hideWordUntilReveal, setHideWordUntilReveal] = useState<boolean>(true);

  const [peeledTiles, setPeeledTiles] = useState<number[]>([]);
  const [phase, setPhase] = useState<RevealPhase>('PEELING');
  const [awardedThisCard, setAwardedThisCard] = useState<boolean>(false);
  const [spotlightPos, setSpotlightPos] = useState<{ x: number; y: number }>({ x: 50, y: 46 });
  const [isDraggingLens, setIsDraggingLens] = useState<boolean>(false);

  const sceneRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sweepPhaseRef = useRef<number>(Math.random() * Math.PI * 2);
  const [sceneMetrics, setSceneMetrics] = useState<{
    sceneW: number;
    sceneH: number;
    boardLeft: number;
    boardTop: number;
    boardW: number;
    boardH: number;
  }>({
    sceneW: 960,
    sceneH: 480,
    boardLeft: 190,
    boardTop: 0,
    boardW: 770,
    boardH: 480,
  });

  useEffect(() => {
    setDeckOrder(shuffleArray(cards));
    setCardIndex(0);
    setPeeledTiles([]);
    setPhase('PEELING');
    setAwardedThisCard(false);
    sweepPhaseRef.current = Math.random() * Math.PI * 2;
  }, [cards]);

  // Measure scene + board geometry so Hamster English's flashlight barrel & beam align pixel-perfectly
  useEffect(() => {
    const sceneEl = sceneRef.current;
    const boardEl = stageRef.current;
    if (!sceneEl || !boardEl) return;

    const measure = () => {
      const sRect = sceneEl.getBoundingClientRect();
      const bRect = boardEl.getBoundingClientRect();
      if (sRect.width <= 0 || bRect.width <= 0) return;
      setSceneMetrics({
        sceneW: sRect.width,
        sceneH: sRect.height,
        boardLeft: bRect.left - sRect.left,
        boardTop: bRect.top - sRect.top,
        boardW: bRect.width,
        boardH: bRect.height,
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sceneEl);
    ro.observe(boardEl);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [revealMode, phase]);

  // Smooth 60fps Automatic Spotlight Sweep across the hidden board
  useEffect(() => {
    if (
      revealMode !== 'spotlight' ||
      phase !== 'PEELING' ||
      !autoSpotlight ||
      isDraggingLens
    ) {
      return;
    }

    const speedMul = sweepSpeed === 'slow' ? 0.58 : sweepSpeed === 'fast' ? 1.55 : 1.0;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      sweepPhaseRef.current += dt * speedMul;

      const t = sweepPhaseRef.current;
      // Multi-harmonic organic detective sweep visiting center, edges, and corners smoothly
      const rawX = 0.68 * Math.sin(t * 0.85) + 0.32 * Math.cos(t * 1.92 + 0.7);
      const rawY = 0.68 * Math.sin(t * 1.13 + 1.25) + 0.32 * Math.sin(t * 2.28);
      const x = 50 + rawX * 30;
      const y = 48 + rawY * 30;

      setSpotlightPos({
        x: Math.max(14, Math.min(86, x)),
        y: Math.max(14, Math.min(86, y)),
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [revealMode, phase, autoSpotlight, isDraggingLens, sweepSpeed]);

  const currentCard = deckOrder[cardIndex];
  const totalTiles = gridDim * gridDim;

  // Dynamic bonus: fewer peeled tiles = bigger classroom reward (50 down to 10)
  const potentialPoints = useMemo(() => {
    if (revealMode === 'spotlight') return 35;
    const ratio = peeledTiles.length / Math.max(1, totalTiles);
    return Math.max(10, Math.round((50 - ratio * 40) / 5) * 5);
  }, [peeledTiles.length, revealMode, totalTiles]);

  const handlePeelTile = (idx: number) => {
    if (phase !== 'PEELING' || peeledTiles.includes(idx)) return;
    const next = [...peeledTiles, idx];
    setPeeledTiles(next);
    onPlaySfx('flip');
    if (next.length >= totalTiles) {
      setPhase('REVEALED');
      if (currentCard?.speakText) onSpeakText(currentCard.speakText);
    }
  };

  const handlePeelRandom = () => {
    if (phase !== 'PEELING') return;
    const remaining = Array.from({ length: totalTiles }, (_, i) => i).filter(
      (i) => !peeledTiles.includes(i)
    );
    if (remaining.length === 0) return;
    const pick = remaining[Math.floor(Math.random() * remaining.length)];
    handlePeelTile(pick);
  };

  const handleRevealAll = () => {
    setPeeledTiles(Array.from({ length: totalTiles }, (_, i) => i));
    setPhase('REVEALED');
    onPlaySfx('match');
    if (currentCard?.speakText) onSpeakText(currentCard.speakText);
  };

  const handleAwardAndReveal = (teamIdx: number) => {
    if (awardedThisCard) return;
    const pts = potentialPoints;
    setAwardedThisCard(true);
    setPeeledTiles(Array.from({ length: totalTiles }, (_, i) => i));
    setPhase('REVEALED');
    onAwardTeam(teamIdx, pts, 'Guessed the hidden card!', true);
    onTriggerConfetti('match');
    if (currentCard?.speakText) onSpeakText(currentCard.speakText);
  };

  const handleNextCard = () => {
    if (cardIndex + 1 >= deckOrder.length) {
      setPhase('SUMMARY');
      onPlaySfx('victory');
      onTriggerConfetti('win');
      return;
    }
    setCardIndex((prev) => prev + 1);
    setPeeledTiles([]);
    setPhase('PEELING');
    setAwardedThisCard(false);
    sweepPhaseRef.current = Math.random() * Math.PI * 2;
    setSpotlightPos({ x: 50, y: 48 });
    onPlaySfx('deal');
  };

  const updateSpotlightFromPointer = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(6, Math.min(94, ((clientY - rect.top) / rect.height) * 100));
    setSpotlightPos({ x, y });
  };

  const beamRadiusPx = beamSize === 'S' ? 76 : beamSize === 'M' ? 114 : 158;

  // Exact pixel geometry for Hamster English's held flashlight + volumetric light cone
  const flashlightGeom = useMemo(() => {
    const { boardLeft, boardTop, boardW, boardH } = sceneMetrics;
    // Anchor right at Hamster English's outstretched paw on the left side facing the board
    const pawX = Math.max(58, boardLeft - 26);
    const pawY = boardTop + boardH * 0.56;

    const targetX = boardLeft + (spotlightPos.x / 100) * boardW;
    const targetY = boardTop + (spotlightPos.y / 100) * boardH;

    const dx = targetX - pawX;
    const dy = targetY - pawY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    const angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);

    const barrelLen = 46;
    const lensX = pawX + ux * barrelLen;
    const lensY = pawY + uy * barrelLen;

    // Perpendicular vector for volumetric light cone edges
    const px = -uy;
    const py = ux;

    const rLens = 14;
    const rSpot = beamRadiusPx * 0.92;
    const rCoreLens = 6;
    const rCoreSpot = beamRadiusPx * 0.45;

    const outerConePath = [
      `M ${(lensX + px * rLens).toFixed(1)} ${(lensY + py * rLens).toFixed(1)}`,
      `L ${(targetX + px * rSpot).toFixed(1)} ${(targetY + py * rSpot).toFixed(1)}`,
      `L ${(targetX - px * rSpot).toFixed(1)} ${(targetY - py * rSpot).toFixed(1)}`,
      `L ${(lensX - px * rLens).toFixed(1)} ${(lensY - py * rLens).toFixed(1)}`,
      'Z',
    ].join(' ');

    const innerConePath = [
      `M ${(lensX + px * rCoreLens).toFixed(1)} ${(lensY + py * rCoreLens).toFixed(1)}`,
      `L ${(targetX + px * rCoreSpot).toFixed(1)} ${(targetY + py * rCoreSpot).toFixed(1)}`,
      `L ${(targetX - px * rCoreSpot).toFixed(1)} ${(targetY - py * rCoreSpot).toFixed(1)}`,
      `L ${(lensX - px * rCoreLens).toFixed(1)} ${(lensY - py * rCoreLens).toFixed(1)}`,
      'Z',
    ].join(' ');

    return {
      pawX,
      pawY,
      lensX,
      lensY,
      targetX,
      targetY,
      angleDeg,
      outerConePath,
      innerConePath,
    };
  }, [sceneMetrics, spotlightPos, beamRadiusPx]);

  if (!currentCard) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-white">
        <p className="text-lg font-bold">Add flashcards to play Reveal &amp; Guess.</p>
      </div>
    );
  }

  const isSpotlightHidden = revealMode === 'spotlight' && phase === 'PEELING';
  const showWordUnderSpotlight =
    !isSpotlightHidden || !currentCard.displayMedia || !hideWordUntilReveal;

  // True CSS alpha-mask: 100% mathematically invisible (alpha = 0) outside the flashlight beam!
  const spotlightMaskCss = `radial-gradient(circle ${beamRadiusPx}px at ${spotlightPos.x}% ${spotlightPos.y}%, #000 0%, #000 60%, rgba(0,0,0,0.55) 82%, transparent 100%)`;

  return (
    <div className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 pb-4 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
      {/* Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#130d2e]/88 backdrop-blur-md border-2 border-amber-300/40 rounded-2xl px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-black text-sm sm:text-base text-sky-300">Reveal &amp; Guess</span>
          <span className="text-xs font-bold text-slate-300">
            Card <span className="font-mono tabular-nums text-white">{cardIndex + 1}/{deckOrder.length}</span>
            {' · '}
            Bonus: <span className="font-mono tabular-nums text-amber-300">+{potentialPoints} pts</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Tile Grid vs Spotlight Toggle */}
          <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => {
                setRevealMode('tiles');
                setPeeledTiles([]);
                if (phase !== 'SUMMARY') setPhase('PEELING');
              }}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                revealMode === 'tiles' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Grid size={13} />
              <span>Tile Peel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRevealMode('spotlight');
                if (phase !== 'SUMMARY') setPhase('PEELING');
              }}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                revealMode === 'spotlight' ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Flashlight size={13} />
              <span>Spotlight</span>
            </button>
          </div>

          {revealMode === 'tiles' ? (
            <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-extrabold">
              {([3, 4] as const).map((dim) => (
                <button
                  key={dim}
                  type="button"
                  onClick={() => {
                    setGridDim(dim);
                    setPeeledTiles([]);
                    setPhase('PEELING');
                  }}
                  className={`px-2.5 py-1 rounded-lg font-mono transition cursor-pointer ${
                    gridDim === dim ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {dim}×{dim}
                </button>
              ))}
            </div>
          ) : (
            <>
              {/* Auto Spotlight vs Manual Toggle */}
              <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setAutoSpotlight(true)}
                  className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer ${
                    autoSpotlight ? 'bg-emerald-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Play size={11} className="fill-current" />
                  <span>Auto</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAutoSpotlight(false)}
                  className={`px-2.5 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer ${
                    !autoSpotlight ? 'bg-sky-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Hand size={11} />
                  <span>Manual</span>
                </button>
              </div>

              {/* Auto Sweep Speed */}
              {autoSpotlight && (
                <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-extrabold">
                  {(['slow', 'normal', 'fast'] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSweepSpeed(sp)}
                      className={`px-2 py-1 rounded-lg capitalize transition cursor-pointer ${
                        sweepSpeed === sp
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              )}

              {/* Beam Size */}
              <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-extrabold">
                {(['S', 'M', 'L'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setBeamSize(sz)}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      beamSize === sz ? 'bg-amber-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Beam {sz}
                  </button>
                ))}
              </div>

              {/* Optional Word Hide Toggle (when card has an image) */}
              {currentCard.displayMedia && (
                <button
                  type="button"
                  onClick={() => setHideWordUntilReveal((prev) => !prev)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                    hideWordUntilReveal
                      ? 'bg-slate-950/75 border-white/15 text-slate-200 hover:text-white'
                      : 'bg-indigo-500/85 border-indigo-300/60 text-white'
                  }`}
                  title={
                    hideWordUntilReveal
                      ? 'Word is hidden until revealed so students guess from the picture'
                      : 'Word is visible inside the spotlight'
                  }
                >
                  {hideWordUntilReveal ? <EyeOff size={13} /> : <Eye size={13} />}
                  <span className="hidden sm:inline">
                    {hideWordUntilReveal ? 'Word Hidden' : 'Show Word'}
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {phase === 'SUMMARY' ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-xl bg-slate-900/90 border-2 border-sky-400/70 rounded-3xl p-8 text-center text-white shadow-2xl space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-400 text-slate-950 flex items-center justify-center shadow-lg">
              <Trophy size={34} />
            </div>
            <h2 className="text-3xl font-black">All {deckOrder.length} Cards Revealed!</h2>
            <p className="text-slate-300 font-bold">
              Great detective work! Play another shuffled deck or open the Classroom Podium.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDeckOrder(shuffleArray(cards));
                  setCardIndex(0);
                  setPeeledTiles([]);
                  setPhase('PEELING');
                  setAwardedThisCard(false);
                }}
                className="px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer transition"
              >
                <RotateCcw size={18} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onShowPodium}
                className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer transition"
              >
                <Trophy size={18} />
                <span>Winners Podium</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-stretch min-h-[420px]">
          {/* Unified Hamster English + Mystery Board Stage */}
          <div
            ref={sceneRef}
            className={`relative flex items-stretch min-h-[380px] ${
              revealMode === 'spotlight'
                ? 'rounded-[1.85rem] bg-[#04091b] border-2 border-indigo-400/40 p-2 sm:p-3 gap-2 sm:gap-3 shadow-[0_20px_50px_rgba(2,6,23,0.7)]'
                : ''
            }`}
          >
            {/* Left Side Stage: Hamster English Holding the Flashlight */}
            {revealMode === 'spotlight' && (
              <div className="relative w-[124px] sm:w-[178px] xl:w-[210px] shrink-0 flex flex-col items-center justify-end pb-3 select-none">
                {/* Ambient Floor Glow Under Hamster English */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-28 sm:w-40 h-9 rounded-full blur-lg transition-colors duration-300 ${
                    phase === 'REVEALED' ? 'bg-amber-400/60' : 'bg-sky-400/30'
                  }`}
                />

                {/* Playful Speech Bubble Above Hamster English */}
                <div
                  className={`relative z-20 mb-1 px-3 py-1.5 rounded-2xl border-2 text-xs sm:text-sm font-black shadow-lg text-center whitespace-nowrap transition-all ${
                    phase === 'REVEALED'
                      ? 'bg-emerald-500 border-emerald-200 text-white scale-105'
                      : 'bg-[#121c4a] border-amber-300 text-white'
                  }`}
                >
                  {phase === 'REVEALED' ? 'Ta-da! You got it!' : 'Look closely!'}
                  <span
                    className={`absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-3 h-3 rotate-45 border-r-2 border-b-2 ${
                      phase === 'REVEALED'
                        ? 'bg-emerald-500 border-emerald-200'
                        : 'bg-[#121c4a] border-amber-300'
                    }`}
                  />
                </div>

                {/* 3D Hamster English Character facing the Board */}
                <div className="relative w-[138px] h-[220px] sm:w-[190px] sm:h-[295px] xl:w-[220px] xl:h-[330px] flex items-end justify-center pointer-events-none">
                  <Sumo3DCharacter
                    character="hamster_english"
                    team="left"
                    size="library"
                    viewMode={phase === 'REVEALED' ? 'mascot' : 'side'}
                    previewAnim={phase === 'REVEALED' ? 'cheer' : 'standing_relax'}
                    isWinner={phase === 'REVEALED'}
                    className="w-full h-full"
                  />
                </div>
              </div>
            )}

            {/* Mystery Reveal Board */}
            <div
              ref={stageRef}
              onPointerDown={(e) => {
                if (revealMode === 'spotlight' && phase === 'PEELING') {
                  setIsDraggingLens(true);
                  updateSpotlightFromPointer(e.clientX, e.clientY);
                }
              }}
              onPointerMove={(e) => {
                if (
                  revealMode === 'spotlight' &&
                  phase === 'PEELING' &&
                  (isDraggingLens || (!autoSpotlight && e.pointerType === 'mouse'))
                ) {
                  updateSpotlightFromPointer(e.clientX, e.clientY);
                }
              }}
              onPointerUp={() => setIsDraggingLens(false)}
              onPointerLeave={() => setIsDraggingLens(false)}
              className={`relative flex-1 min-w-0 rounded-[1.5rem] border-4 border-b-[10px] shadow-[0_18px_40px_rgba(2,6,23,0.65)] overflow-hidden flex flex-col items-center justify-center p-6 sm:p-10 min-h-[360px] select-none touch-none transition-colors duration-300 ${
                isSpotlightHidden
                  ? 'bg-[#020617] border-indigo-400/75 border-b-indigo-600 cursor-crosshair'
                  : 'bg-white border-indigo-300 border-b-indigo-500'
              }`}
            >
              {/* Hidden Flashcard Content Layer (100% Masked by Spotlight Alpha Mask during PEELING!) */}
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center p-6 sm:p-10 ${
                  isSpotlightHidden ? 'bg-white' : ''
                }`}
                style={
                  isSpotlightHidden
                    ? {
                        maskImage: spotlightMaskCss,
                        WebkitMaskImage: spotlightMaskCss,
                      }
                    : undefined
                }
              >
                <div className="flex flex-col items-center justify-center text-center gap-4 max-w-xl w-full">
                  {currentCard.displayMedia && (
                    <div
                      className={`flex items-center justify-center transition-all duration-300 ${
                        isSpotlightHidden
                          ? 'w-60 h-60 sm:w-76 sm:h-76 lg:w-88 lg:h-88'
                          : 'w-48 h-48 sm:w-60 sm:h-60'
                      }`}
                    >
                      <FlashcardMediaThumb
                        media={currentCard.displayMedia}
                        alt={currentCard.displayWord}
                        className="w-full h-full object-contain rounded-2xl"
                      />
                    </div>
                  )}
                  {showWordUnderSpotlight && (
                    <h2 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tight leading-tight">
                      {currentCard.displayWord}
                    </h2>
                  )}
                  {!isSpotlightHidden && currentCard.clueText && (
                    <p className="text-lg sm:text-xl font-bold text-indigo-700">
                      {currentCard.clueText}
                    </p>
                  )}
                </div>
              </div>

              {/* Overlay 1: Numbered Peel Tiles */}
              {revealMode === 'tiles' && phase === 'PEELING' && (
                <div
                  className={`absolute inset-0 grid ${
                    gridDim === 3 ? 'grid-cols-3 grid-rows-3' : 'grid-cols-4 grid-rows-4'
                  } gap-2 p-2.5 bg-[#0f0a26]/40`}
                >
                  {Array.from({ length: totalTiles }, (_, idx) => {
                    const isPeeled = peeledTiles.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isPeeled}
                        onClick={() => handlePeelTile(idx)}
                        className={`rounded-[1.35rem] p-1.5 flex items-center justify-center transition-all duration-200 ${
                          isPeeled
                            ? 'opacity-0 scale-75 pointer-events-none'
                            : 'bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 hover:brightness-110 border-3 border-b-[7px] border-amber-300/95 border-b-amber-500/95 shadow-[0_10px_22px_rgba(30,27,75,0.55)] cursor-pointer active:scale-95'
                        }`}
                      >
                        <div className="w-full h-full rounded-[0.9rem] border border-amber-200/65 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.28),transparent_58%)] flex items-center justify-center relative overflow-hidden">
                          <span className="absolute top-1.5 left-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                          <span className="absolute bottom-1.5 left-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                          <span className="absolute bottom-1.5 right-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                          <span
                            className={`${
                              gridDim === 3 ? 'w-12 h-12 sm:w-16 sm:h-16 text-2xl sm:text-3xl' : 'w-10 h-10 sm:w-12 sm:h-12 text-lg sm:text-2xl'
                            } rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-[3px] border-white shadow-[0_4px_0_rgba(120,53,15,0.65),0_8px_16px_rgba(0,0,0,0.4)] flex items-center justify-center text-slate-950 font-mono font-black`}
                          >
                            {idx + 1}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Subtle Interactive Guide at Bottom of Dark Board */}
              {isSpotlightHidden && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-xl bg-slate-950/90 border border-amber-300/35 text-[11px] sm:text-xs font-bold text-amber-200/95 whitespace-nowrap">
                  {autoSpotlight
                    ? 'Auto Spotlight Active · Drag anywhere to steer manually'
                    : 'Move or drag across the board to shine Hamster English’s flashlight'}
                </div>
              )}
            </div>

            {/* Continuous Volumetric Light Cone + Pivoting Flashlight Held by Hamster English */}
            {isSpotlightHidden && (
              <svg
                width={sceneMetrics.sceneW}
                height={sceneMetrics.sceneH}
                className="pointer-events-none absolute inset-0 z-30 overflow-visible"
              >
                <defs>
                  <linearGradient
                    id="hamsterBeamOuter"
                    gradientUnits="userSpaceOnUse"
                    x1={flashlightGeom.lensX}
                    y1={flashlightGeom.lensY}
                    x2={flashlightGeom.targetX}
                    y2={flashlightGeom.targetY}
                  >
                    <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.62" />
                    <stop offset="35%" stopColor="#fde047" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#fef08a" stopOpacity="0.06" />
                  </linearGradient>

                  <linearGradient
                    id="hamsterBeamCore"
                    gradientUnits="userSpaceOnUse"
                    x1={flashlightGeom.lensX}
                    y1={flashlightGeom.lensY}
                    x2={flashlightGeom.targetX}
                    y2={flashlightGeom.targetY}
                  >
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
                    <stop offset="45%" stopColor="#fef9c3" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#fef08a" stopOpacity="0.02" />
                  </linearGradient>

                  <radialGradient id="hamsterLensFlare" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
                    <stop offset="45%" stopColor="#fde047" stopOpacity="0.6" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>

                  <radialGradient id="spotRingGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="62%" stopColor="#fef08a" stopOpacity="0" />
                    <stop offset="86%" stopColor="#fde047" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Volumetric Outer & Inner Flashlight Cones shining directly onto the board */}
                <path d={flashlightGeom.outerConePath} fill="url(#hamsterBeamOuter)" />
                <path d={flashlightGeom.innerConePath} fill="url(#hamsterBeamCore)" />

                {/* Warm Illuminated Halo Ring on the Board at the Spotlight Target */}
                <circle
                  cx={flashlightGeom.targetX}
                  cy={flashlightGeom.targetY}
                  r={beamRadiusPx * 1.04}
                  fill="url(#spotRingGlow)"
                />

                {/* Lens Emitter Flare */}
                <circle
                  cx={flashlightGeom.lensX}
                  cy={flashlightGeom.lensY}
                  r="22"
                  fill="url(#hamsterLensFlare)"
                />

                {/* Pivoting Arcade Flashlight Held Right at Hamster English's Paw */}
                <g
                  transform={`translate(${flashlightGeom.pawX.toFixed(1)}, ${flashlightGeom.pawY.toFixed(1)}) rotate(${flashlightGeom.angleDeg.toFixed(1)})`}
                >
                  {/* Back End Cap */}
                  <rect
                    x="-16"
                    y="-10"
                    width="11"
                    height="20"
                    rx="4"
                    fill="#1e3a8a"
                    stroke="#93c5fd"
                    strokeWidth="1.5"
                  />
                  {/* Cobalt Blue Grip Body */}
                  <rect
                    x="-8"
                    y="-10"
                    width="34"
                    height="20"
                    rx="5"
                    fill="#2563eb"
                    stroke="#bfdbfe"
                    strokeWidth="1.8"
                  />
                  {/* Grip Stripes */}
                  <line x1="2" y1="-7" x2="2" y2="7" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="8" y1="-7" x2="8" y2="7" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="14" y1="-7" x2="14" y2="7" stroke="#1d4ed8" strokeWidth="2.5" strokeLinecap="round" />
                  {/* Glowing Red Power Button */}
                  <rect x="17" y="-13" width="8" height="4.5" rx="2" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1" />
                  {/* Flared Golden Flashlight Head */}
                  <path
                    d="M 24 -10 L 42 -16 L 47 -16 L 47 16 L 42 16 L 24 10 Z"
                    fill="#f59e0b"
                    stroke="#fef08a"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  {/* Glowing Glass Lens */}
                  <ellipse cx="47" cy="0" rx="4.5" ry="14" fill="#fef9c3" stroke="#ffffff" strokeWidth="1.5" />
                </g>
              </svg>
            )}
          </div>

          {/* Right Smart Board Action Panel */}
          <div className="bg-[#130d2e]/88 backdrop-blur-md border-2 border-amber-300/45 rounded-3xl p-5 text-white flex flex-col justify-between gap-4 shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  {phase === 'PEELING'
                    ? revealMode === 'spotlight'
                      ? 'Watch the Spotlight & Guess!'
                      : 'Students Shout a Number or Guess!'
                    : 'Card Revealed'}
                </p>
                <h3 className="text-2xl font-black mt-1">
                  {phase === 'PEELING'
                    ? `Worth +${potentialPoints} pts`
                    : currentCard.displayWord}
                </h3>
                {phase === 'PEELING' && revealMode === 'tiles' && (
                  <p className="text-xs font-bold text-slate-300 mt-1">
                    {peeledTiles.length} of {totalTiles} tiles peeled · Earlier guesses earn higher bonus points
                  </p>
                )}
              </div>

              {phase === 'PEELING' && (
                <div className="flex flex-col gap-2.5">
                  {revealMode === 'tiles' ? (
                    <button
                      type="button"
                      onClick={handlePeelRandom}
                      className="w-full py-3.5 px-4 rounded-2xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-base flex items-center justify-center gap-2 shadow cursor-pointer transition"
                    >
                      <Layers size={18} />
                      <span>Peel Random Tile</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAutoSpotlight((prev) => !prev)}
                      className={`w-full py-3.5 px-4 rounded-2xl font-black text-base flex items-center justify-center gap-2 shadow cursor-pointer transition ${
                        autoSpotlight
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                      }`}
                    >
                      {autoSpotlight ? <Pause size={18} /> : <Play size={18} className="fill-current" />}
                      <span>{autoSpotlight ? 'Pause Spotlight' : 'Auto Spotlight'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRevealAll}
                    className="w-full py-3.5 px-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/20 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Eye size={18} />
                    <span>Reveal Full Card</span>
                  </button>
                </div>
              )}

              {/* Quick Team Award Buttons */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <p className="text-xs font-bold text-slate-300">
                  {awardedThisCard ? 'Points Awarded!' : 'Award Correct Guess To:'}
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {teams.map((t, idx) => {
                    const pal = CLASSROOM_TEAM_PALETTES[t.colorIdx % CLASSROOM_TEAM_PALETTES.length];
                    const isActive = idx === activeTeamIndex;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={awardedThisCard}
                        onClick={() => handleAwardAndReveal(idx)}
                        className={`min-h-[48px] px-4 py-2.5 rounded-2xl font-black text-sm flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-45 ${
                          isActive
                            ? `${pal.btnBg} ring-2 ring-amber-300`
                            : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
                        }`}
                      >
                        <span className="truncate flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${pal.chipBg}`} />
                          {t.name}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">+{potentialPoints}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => currentCard.speakText && onSpeakText(currentCard.speakText)}
                title="Pronounce word"
                className="p-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-sky-300 cursor-pointer transition"
              >
                <Volume2 size={20} />
              </button>
              <button
                type="button"
                onClick={handleNextCard}
                className="flex-1 py-3.5 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
              >
                <span>{cardIndex + 1 >= deckOrder.length ? 'Finish Deck' : 'Next Card'}</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. LISTENING TAP (Auto-Spoken Word + Smart Board Card Tap Race)
// ============================================================================
type ListeningPhase = 'LISTENING' | 'FEEDBACK' | 'SUMMARY';

export function ListeningTapGame({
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
  const speakableCards = useMemo(
    () => cards.filter((c) => Boolean(c.speakText.trim())),
    [cards]
  );

  const [choiceCount, setChoiceCount] = useState<number>(() =>
    Math.min(8, Math.max(2, speakableCards.length))
  );
  const [slowMode, setSlowMode] = useState<boolean>(false);
  const [showTextLabels, setShowTextLabels] = useState<boolean>(true);
  const [queue, setQueue] = useState<NormalizedFlashcard[]>(() => shuffleArray(speakableCards));
  const [roundIdx, setRoundIdx] = useState<number>(0);
  const [phase, setPhase] = useState<ListeningPhase>('LISTENING');
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [correctTappedId, setCorrectTappedId] = useState<string | null>(null);
  const [firstTryCorrect, setFirstTryCorrect] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);

  const advanceTimerRef = useRef<number | null>(null);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setQueue(shuffleArray(speakableCards));
    setRoundIdx(0);
    setPhase('LISTENING');
    setWrongIds([]);
    setCorrectTappedId(null);
    setFirstTryCorrect(0);
    setStreak(0);
    return () => {
      clearAdvanceTimer();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speakableCards, clearAdvanceTimer]);

  const targetCard = queue[roundIdx];

  const options = useMemo(() => {
    if (!targetCard) return [];
    const others = shuffleArray(speakableCards.filter((c) => c.id !== targetCard.id)).slice(
      0,
      Math.max(1, Math.min(choiceCount, speakableCards.length) - 1)
    );
    return shuffleArray([targetCard, ...others]);
  }, [targetCard, speakableCards, choiceCount]);

  // Auto-speak target word whenever a new round starts
  useEffect(() => {
    if (phase !== 'LISTENING' || !targetCard?.speakText) return;
    const t = window.setTimeout(() => {
      onSpeakText(targetCard.speakText, slowMode ? 0.72 : 0.96);
    }, 220);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundIdx, phase, targetCard?.id]);

  const handleReplayAudio = () => {
    if (!targetCard?.speakText) return;
    onSpeakText(targetCard.speakText, slowMode ? 0.72 : 0.96);
  };

  const handleCardTap = (picked: NormalizedFlashcard) => {
    if (phase !== 'LISTENING' || !targetCard) return;

    if (picked.id === targetCard.id) {
      const cleanHit = wrongIds.length === 0;
      const nextStreak = cleanHit ? streak + 1 : 0;
      const earned = cleanHit ? 20 + Math.min(25, nextStreak * 5) : 10;

      setCorrectTappedId(picked.id);
      setPhase('FEEDBACK');
      setStreak(nextStreak);
      if (cleanHit) setFirstTryCorrect((prev) => prev + 1);

      onPlaySfx('match');
      onAwardTeam(activeTeamIndex, earned, `Heard "${targetCard.displayWord}"!`, true);
      if (cleanHit) onTriggerConfetti('match');

      clearAdvanceTimer();
      advanceTimerRef.current = window.setTimeout(() => {
        if (roundIdx + 1 >= queue.length) {
          setPhase('SUMMARY');
          onPlaySfx('victory');
          onTriggerConfetti('win');
        } else {
          setRoundIdx((prev) => prev + 1);
          setWrongIds([]);
          setCorrectTappedId(null);
          setPhase('LISTENING');
        }
      }, 1150);
    } else {
      if (!wrongIds.includes(picked.id)) {
        setWrongIds((prev) => [...prev, picked.id]);
      }
      setStreak(0);
      onPlaySfx('mismatch');
    }
  };

  const handleRestart = () => {
    clearAdvanceTimer();
    setQueue(shuffleArray(speakableCards));
    setRoundIdx(0);
    setWrongIds([]);
    setCorrectTappedId(null);
    setFirstTryCorrect(0);
    setStreak(0);
    setPhase('LISTENING');
  };

  if (speakableCards.length < 2) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900/90 border border-white/15 rounded-3xl p-8 text-center text-white shadow-2xl">
          <AlertCircle size={40} className="mx-auto text-cyan-400 mb-3" />
          <h3 className="text-xl font-black mb-2">Need at Least 2 Word Cards</h3>
          <p className="text-sm text-slate-300">
            Add at least 2 cards with text to play Listening Tap.
          </p>
        </div>
      </div>
    );
  }

  const activeTeam = teams[activeTeamIndex] || teams[0];
  const anyCardHasImage = options.some((o) => Boolean(o.displayMedia));

  return (
    <div className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 pb-4 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#130d2e]/85 backdrop-blur-md border-2 border-amber-300/40 rounded-2xl px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-black text-sm sm:text-base text-cyan-300">Listening Tap</span>
          <span className="text-xs font-bold text-slate-300">
            Word <span className="font-mono tabular-nums text-white">{Math.min(roundIdx + 1, queue.length)}/{queue.length}</span>
            {' · '}
            Streak <span className="font-mono tabular-nums text-amber-300">{streak}x</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-bold">
            {[4, 6, 8]
              .filter((n) => n <= speakableCards.length || (n === 4 && speakableCards.length < 4))
              .map((n) => {
                const actual = Math.min(n, speakableCards.length);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setChoiceCount(actual)}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      choiceCount === actual ? 'bg-cyan-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {actual} Cards
                  </button>
                );
              })}
          </div>

          <button
            type="button"
            onClick={() => setSlowMode((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
              slowMode
                ? 'bg-amber-400 border-amber-200 text-slate-950'
                : 'bg-slate-950/75 border-white/15 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Turtle size={14} />
            <span>Slow 0.75×</span>
          </button>

          {anyCardHasImage && (
            <button
              type="button"
              onClick={() => setShowTextLabels((v) => !v)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                showTextLabels
                  ? 'bg-emerald-600/85 border-emerald-300/60 text-white'
                  : 'bg-slate-950/75 border-white/15 text-slate-200 hover:bg-slate-800'
              }`}
            >
              {showTextLabels ? 'Words: Shown' : 'Pictures Only'}
            </button>
          )}
        </div>
      </div>

      {phase === 'SUMMARY' ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-xl bg-slate-900/90 border-2 border-cyan-400/70 rounded-3xl p-8 text-center text-white shadow-2xl space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-400 text-slate-950 flex items-center justify-center shadow-lg">
              <Award size={36} />
            </div>
            <div>
              <h2 className="text-3xl font-black">Listening Round Complete!</h2>
              <p className="text-slate-300 font-bold mt-1">
                First-try accuracy:{' '}
                <span className="font-mono text-cyan-300">
                  {firstTryCorrect}/{queue.length} ({Math.round((firstTryCorrect / Math.max(1, queue.length)) * 100)}%)
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleRestart}
                className="px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer transition"
              >
                <RotateCcw size={18} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={onShowPodium}
                className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer transition"
              >
                <Trophy size={18} />
                <span>Winners Podium</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-4 justify-center min-h-0">
          {/* Oversized Smart Board Audio Prompt Button */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 bg-[#130d2e]/88 border-2 border-amber-300/50 rounded-3xl px-6 py-4 shadow-[0_14px_34px_rgba(0,0,0,0.45)] text-white">
            <button
              type="button"
              onClick={handleReplayAudio}
              className="min-h-[68px] px-8 py-4 rounded-2xl bg-gradient-to-r from-cyan-400 to-teal-400 hover:from-cyan-300 hover:to-teal-300 text-slate-950 font-black text-xl sm:text-2xl flex items-center gap-3 shadow-[0_6px_0_#0e7490] active:translate-y-1 transition cursor-pointer"
            >
              <Volume2 size={28} strokeWidth={2.8} />
              <span>Hear the Word</span>
            </button>

            <div className="text-center sm:text-left">
              <p className="text-lg sm:text-xl font-black text-white flex items-center justify-center sm:justify-start gap-2">
                <Zap size={18} className="text-amber-300" />
                <span>{activeTeam?.name}, tap the matching card!</span>
              </p>
              <p className="text-xs sm:text-sm text-cyan-200/85 font-bold">
                {phase === 'FEEDBACK' && targetCard
                  ? `Correct! That was "${targetCard.displayWord}"`
                  : slowMode
                  ? 'Slow pronunciation active (0.75×)'
                  : 'Tap "Hear the Word" anytime to replay'}
              </p>
            </div>

            {phase === 'LISTENING' && (
              <button
                type="button"
                onClick={() => {
                  onNextTurn();
                  if (roundIdx + 1 >= queue.length) {
                    setPhase('SUMMARY');
                  } else {
                    setRoundIdx((prev) => prev + 1);
                    setWrongIds([]);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-extrabold text-slate-200 cursor-pointer transition sm:ml-auto"
              >
                Skip Word
              </button>
            )}
          </div>

          {/* Tappable Smart Board Card Grid (Dynamically Scaled to Card Count) */}
          {(() => {
            const tapScale = getSmartBoardCardScale(options.length, false);
            return (
              <div className={`grid ${tapScale.gridCols} gap-3 sm:gap-4 lg:gap-5`}>
                {options.map((card) => {
                  const isCorrect = correctTappedId === card.id;
                  const isWrong = wrongIds.includes(card.id);
                  const hideText = !showTextLabels && Boolean(card.displayMedia) && !isCorrect;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={phase === 'FEEDBACK' || isWrong}
                      onClick={() => handleCardTap(card)}
                      className={`${tapScale.cardHeight} rounded-[1.75rem] p-2.5 flex items-center justify-center border-4 border-b-[9px] transition-all duration-150 cursor-pointer shadow-[0_14px_30px_rgba(15,23,42,0.45)] active:scale-[0.98] ${
                        isCorrect
                          ? 'bg-emerald-50 border-emerald-400 border-b-emerald-600 ring-4 ring-emerald-400/40 scale-[1.03]'
                          : isWrong
                          ? 'bg-rose-950/60 border-rose-500/70 border-b-rose-700 opacity-50 cursor-not-allowed'
                          : 'bg-white border-indigo-300 border-b-indigo-500 hover:border-amber-400 hover:border-b-amber-500 hover:-translate-y-1'
                      }`}
                    >
                      <div
                        className={`w-full h-full rounded-[1.2rem] border-2 p-3 sm:p-4 flex flex-col items-center justify-center gap-3 text-center overflow-hidden ${
                          isCorrect
                            ? 'border-emerald-200'
                            : isWrong
                            ? 'border-rose-500/40'
                            : 'border-indigo-100'
                        }`}
                      >
                        {card.displayMedia && (
                          <div className={`${tapScale.mediaBox} flex items-center justify-center shrink-0`}>
                            <FlashcardMediaThumb
                              media={card.displayMedia}
                              alt={hideText ? 'Flashcard picture' : card.displayWord}
                              className="w-full h-full object-contain rounded-2xl"
                            />
                          </div>
                        )}

                        {!hideText && (
                          <span
                            className={`${tapScale.wordText} font-black leading-tight line-clamp-2 ${
                              isWrong ? 'text-rose-200 line-through' : 'text-slate-900'
                            }`}
                          >
                            {card.displayWord}
                          </span>
                        )}

                        {isCorrect && (
                          <span className="inline-flex items-center gap-1 text-sm font-black uppercase text-emerald-700">
                            <Check size={17} strokeWidth={3} /> Correct!
                          </span>
                        )}
                        {isWrong && (
                          <span className="inline-flex items-center gap-1 text-sm font-black uppercase text-rose-300">
                            <X size={17} strokeWidth={3} /> Try Again
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
