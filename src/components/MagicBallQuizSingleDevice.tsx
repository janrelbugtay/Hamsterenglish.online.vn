import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import {
  MagicBallCard,
  MagicBallMysteryOutcome,
  rollMagicBallMysteryOutcome,
} from '../utils/magicBallTypes';
import {
  ClassroomTeam,
  ClassroomTeamBar,
  FlashcardMediaThumb,
} from './flashcardGames/flashcardGameUtils';
import { FullscreenButton } from './FullscreenButton';

export interface MagicBallQuizSingleDeviceProps {
  cards: MagicBallCard[];
  deckTitle: string;
  teams: ClassroomTeam[];
  activeTeamIndex: number;
  autoRotateTurn: boolean;
  onSelectActiveTeam: (idx: number) => void;
  onAdjustTeamScore: (idx: number, delta: number) => void;
  onRenameTeam: (idx: number, name: string) => void;
  onChangeTeamCount: (count: number) => void;
  onToggleAutoRotate: () => void;
  onResetScores: () => void;
  onOpenPodium: () => void;
  onAdvanceTurn: () => void;
  onBackToSetup: () => void;
  onPlaySfx: (type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick') => void;
  onSpeakText: (text: string) => void;
  onTriggerConfetti: (mode: 'match' | 'win') => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const OPTION_STYLES = [
  'from-rose-500 to-red-600 border-rose-300 border-b-rose-900',
  'from-sky-500 to-blue-600 border-sky-300 border-b-blue-900',
  'from-amber-400 to-orange-500 border-amber-200 border-b-orange-800 text-slate-950',
  'from-emerald-500 to-teal-600 border-emerald-300 border-b-teal-900',
  'from-fuchsia-500 to-purple-600 border-fuchsia-300 border-b-purple-900',
  'from-indigo-500 to-violet-600 border-indigo-300 border-b-violet-900',
];

type RoundStage = 'ANSWERING' | 'ROCKING' | 'REVEALED_CORRECT' | 'REVEALED_WRONG' | 'FINISHED';

export const MagicBallQuizSingleDevice: React.FC<MagicBallQuizSingleDeviceProps> = ({
  cards,
  deckTitle,
  teams,
  activeTeamIndex,
  autoRotateTurn,
  onSelectActiveTeam,
  onAdjustTeamScore,
  onRenameTeam,
  onChangeTeamCount,
  onToggleAutoRotate,
  onResetScores,
  onOpenPodium,
  onAdvanceTurn,
  onBackToSetup,
  onPlaySfx,
  onSpeakText,
  onTriggerConfetti,
}) => {
  const [questionIndex, setQuestionIndex] = useState(0);
  const [stage, setStage] = useState<RoundStage>('ANSWERING');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [revealedOutcome, setRevealedOutcome] = useState<MagicBallMysteryOutcome | null>(null);
  const [answeredTeamName, setAnsweredTeamName] = useState<string>('');
  const rockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rockTimerRef.current) {
        window.clearTimeout(rockTimerRef.current);
      }
    };
  }, []);

  const currentCard = cards[questionIndex] || null;
  const activeTeam = teams[activeTeamIndex] || teams[0];

  const currentOptions = useMemo(() => {
    if (!currentCard) return [];
    if (Array.isArray(currentCard.customOptions) && currentCard.customOptions.length >= 2) {
      return currentCard.customOptions.slice(0, 6);
    }
    return [currentCard.word || 'Answer'];
  }, [currentCard]);

  const correctIndex = useMemo(() => {
    if (!currentCard || currentOptions.length === 0) return 0;
    if (
      typeof currentCard.correctOptionIndex === 'number' &&
      currentCard.correctOptionIndex >= 0 &&
      currentCard.correctOptionIndex < currentOptions.length
    ) {
      return currentCard.correctOptionIndex;
    }
    const found = currentOptions.findIndex(
      (opt) => opt.trim().toLowerCase() === (currentCard.word || '').trim().toLowerCase()
    );
    return found >= 0 ? found : 0;
  }, [currentCard, currentOptions]);

  const questionPrompt = currentCard
    ? currentCard.questionText || currentCard.clueText || 'Choose the correct answer!'
    : '';
  const questionImg = currentCard?.questionImage || '';
  const optionImages = currentCard?.optionImages || [];

  const handleChooseOption = (idx: number) => {
    if (stage !== 'ANSWERING' || !currentCard) return;
    setSelectedIdx(idx);
    const teamIdx = activeTeamIndex;
    const teamLabel = activeTeam?.name || `Team ${teamIdx + 1}`;
    setAnsweredTeamName(teamLabel);

    if (idx === correctIndex) {
      // Strictly correct! Rock the Magic Ball, then pop out a mystery score (+100, -50, etc.)
      onPlaySfx('tick');
      setStage('ROCKING');
      const outcome = rollMagicBallMysteryOutcome();
      setRevealedOutcome(outcome);

      rockTimerRef.current = window.setTimeout(() => {
        setStage('REVEALED_CORRECT');
        onAdjustTeamScore(teamIdx, outcome.delta);
        if (outcome.delta > 0) {
          onPlaySfx('match');
          onTriggerConfetti(outcome.delta >= 200 ? 'win' : 'match');
        } else {
          onPlaySfx('mismatch');
        }
      }, 650);
    } else {
      // Strictly incorrect -> highlight correct answer, 0 pts, keep Magic Ball closed
      setStage('REVEALED_WRONG');
      setRevealedOutcome(null);
      onPlaySfx('mismatch');
    }
  };

  const handleNextQuestion = () => {
    if (rockTimerRef.current) {
      window.clearTimeout(rockTimerRef.current);
      rockTimerRef.current = null;
    }
    if (questionIndex + 1 >= cards.length) {
      setStage('FINISHED');
      onPlaySfx('victory');
      onTriggerConfetti('win');
      return;
    }
    setQuestionIndex((prev) => prev + 1);
    setSelectedIdx(null);
    setRevealedOutcome(null);
    setStage('ANSWERING');
    if (autoRotateTurn) {
      onAdvanceTurn();
    }
  };

  const handleRestartQuiz = () => {
    if (rockTimerRef.current) {
      window.clearTimeout(rockTimerRef.current);
      rockTimerRef.current = null;
    }
    onResetScores();
    setQuestionIndex(0);
    setSelectedIdx(null);
    setRevealedOutcome(null);
    setStage('ANSWERING');
  };

  const isBallOpen = stage === 'REVEALED_CORRECT' && Boolean(revealedOutcome);
  const isBallRocking = stage === 'ROCKING';
  const isRevealed = stage === 'REVEALED_CORRECT' || stage === 'REVEALED_WRONG';

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-br from-[#060b1c] via-[#0f1d45] to-[#1a113b] text-white select-none">
      <style>{`
        @keyframes mbQuizFloat {
          0%, 100% { transform: translate3d(0, 0px, 0); }
          50% { transform: translate3d(0, -10px, 0); }
        }
        @keyframes mbQuizRock {
          0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
          20% { transform: translate3d(-14px, -6px, 0) rotate(-18deg) scale(1.07); }
          48% { transform: translate3d(14px, -6px, 0) rotate(18deg) scale(1.08); }
          75% { transform: translate3d(-7px, -2px, 0) rotate(-9deg) scale(1.04); }
          100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
        }
        @keyframes mbQuizScorePop {
          0% { transform: translate3d(0, 64px, 0) scale(0.2) rotate(-8deg); opacity: 0; }
          58% { transform: translate3d(0, -14px, 0) scale(1.12) rotate(2deg); opacity: 1; }
          100% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes mbQuizRays {
          0% { transform: rotate(0deg) scale(0.88); opacity: 0.75; }
          50% { transform: rotate(180deg) scale(1.06); opacity: 1; }
          100% { transform: rotate(360deg) scale(0.88); opacity: 0.75; }
        }
      `}</style>

      {/* Top Header */}
      <header className="w-full max-w-[1540px] mx-auto px-3 sm:px-6 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToSetup}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition shrink-0"
          >
            <ArrowLeft size={15} />
            <span>Setup</span>
          </button>
          <span className="font-mono font-black text-amber-300 text-sm sm:text-base px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-300/35 shrink-0">
            Q {Math.min(questionIndex + 1, cards.length)} / {cards.length}
          </span>
          <span className="font-black text-sm sm:text-base text-white truncate max-w-[240px] sm:max-w-[360px]">
            {deckTitle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {stage !== 'FINISHED' && questionPrompt && (
            <button
              type="button"
              onClick={() => onSpeakText(questionPrompt)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-sky-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <Volume2 size={14} className="text-amber-300" />
              <span className="hidden sm:inline">Read</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPodium}
            className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-200 font-black text-xs flex items-center gap-1.5 cursor-pointer transition"
          >
            <Trophy size={14} />
            <span>Podium</span>
          </button>
          <FullscreenButton className="!px-2.5 !py-1.5 !rounded-xl !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white" />
        </div>
      </header>

      {/* Always-visible Live Team Scoreboard Bar */}
      <div className="w-full max-w-[1540px] mx-auto px-3 sm:px-6 pt-2.5">
        <ClassroomTeamBar
          teams={teams}
          activeTeamIndex={activeTeamIndex}
          autoRotateTurn={autoRotateTurn}
          onSelectTeam={onSelectActiveTeam}
          onAdjustScore={onAdjustTeamScore}
          onRenameTeam={onRenameTeam}
          onChangeTeamCount={onChangeTeamCount}
          onToggleAutoRotate={onToggleAutoRotate}
          onResetScores={onResetScores}
          onShowPodium={onOpenPodium}
        />
      </div>

      {/* Main Arena */}
      {stage === 'FINISHED' ? (
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-8 flex flex-col items-center justify-center text-center gap-5">
          <div className="w-24 h-24 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-4 border-white shadow-[0_0_45px_rgba(250,204,21,0.8)] flex items-center justify-center">
            <Trophy size={48} className="text-slate-950" />
          </div>
          <div className="space-y-1">
            <p className="text-xs sm:text-sm font-black uppercase tracking-[0.22em] text-amber-300">
              All {cards.length} Questions Complete!
            </p>
            <h2 className="text-3xl sm:text-5xl font-black">Magic Ball Quiz Finished!</h2>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenPodium}
              className="px-7 py-3.5 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 font-black text-base border-b-[5px] border-orange-700 flex items-center gap-2 shadow-xl cursor-pointer transition"
            >
              <Trophy size={20} />
              <span>Show Podium</span>
            </button>
            <button
              type="button"
              onClick={handleRestartQuiz}
              className="px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center gap-2 shadow-xl cursor-pointer transition"
            >
              <RotateCcw size={18} />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={onBackToSetup}
              className="px-6 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 font-black text-base cursor-pointer transition"
            >
              Back to Setup
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1480px] mx-auto px-3 sm:px-6 py-3 sm:py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Left Column: Question + Multiple-Choice Options */}
          <section className="lg:col-span-7 flex flex-col gap-3.5">
            {/* Active Turn Banner + Question Box */}
            <div className="rounded-3xl bg-slate-900/80 border-2 border-sky-400/35 p-4 sm:p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-amber-400/15 border border-amber-300/40 text-amber-200 font-black text-xs sm:text-sm">
                  <Sparkles size={14} className="text-amber-300" />
                  <span>{activeTeam?.name || 'Team 1'}&apos;s Turn</span>
                </span>
                <span className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                  Correct Answer Opens Magic Ball!
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                {questionImg && (
                  <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl bg-white border-2 border-sky-200 p-2 flex items-center justify-center shrink-0 overflow-hidden shadow-md">
                    <FlashcardMediaThumb
                      media={questionImg}
                      alt={questionPrompt}
                      className="w-full h-full object-contain"
                      emojiStyle={{ fontSize: '4.2rem' }}
                    />
                  </div>
                )}
                <h2 className="text-xl sm:text-3xl font-black leading-snug text-white text-center sm:text-left flex-1">
                  {questionPrompt}
                </h2>
              </div>
            </div>

            {/* Multiple-Choice Options Grid */}
            <div
              className={`grid gap-2.5 sm:gap-3 ${
                currentOptions.length <= 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : currentOptions.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {currentOptions.map((optLabel, idx) => {
                const isSelected = selectedIdx === idx;
                const isCorrectOpt = idx === correctIndex;
                const optImg = optionImages[idx] || '';

                let stateClasses = `bg-gradient-to-b ${
                  OPTION_STYLES[idx % OPTION_STYLES.length]
                } hover:brightness-110 active:translate-y-0.5`;

                if (isRevealed || isBallRocking) {
                  if (isCorrectOpt) {
                    stateClasses =
                      'bg-gradient-to-b from-emerald-400 to-emerald-600 border-white border-b-emerald-900 text-slate-950 ring-4 ring-emerald-300/80 shadow-[0_0_28px_rgba(16,185,129,0.7)] scale-[1.01]';
                  } else if (isSelected && !isCorrectOpt) {
                    stateClasses =
                      'bg-gradient-to-b from-rose-600 to-red-800 border-rose-300 border-b-red-950 text-white opacity-95 ring-4 ring-rose-400/70';
                  } else {
                    stateClasses =
                      'bg-slate-800/70 border-white/10 border-b-slate-950 text-slate-400 opacity-45';
                  }
                }

                return (
                  <button
                    key={`${questionIndex}_opt_${idx}`}
                    type="button"
                    disabled={stage !== 'ANSWERING'}
                    onClick={() => handleChooseOption(idx)}
                    className={`rounded-2xl border-2 border-b-[6px] px-4 py-3.5 sm:py-4 text-left flex items-center gap-3 shadow-xl transition-all ${
                      stage === 'ANSWERING' ? 'cursor-pointer' : 'cursor-default'
                    } ${stateClasses}`}
                  >
                    <span className="w-9 h-9 rounded-xl bg-black/25 font-black text-base flex items-center justify-center shrink-0 text-white">
                      {OPTION_LETTERS[idx] || idx + 1}
                    </span>
                    {optImg && (
                      <div className="w-11 h-11 rounded-xl bg-white/95 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                        <FlashcardMediaThumb
                          media={optImg}
                          alt={optLabel}
                          className="w-full h-full object-contain"
                          emojiStyle={{ fontSize: '1.6rem' }}
                        />
                      </div>
                    )}
                    <span className="font-black text-base sm:text-xl leading-tight flex-1 break-words">
                      {optLabel}
                    </span>
                    {(isRevealed || isBallRocking) && isCorrectOpt && (
                      <span className="w-8 h-8 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0 shadow">
                        <Check size={18} strokeWidth={3} />
                      </span>
                    )}
                    {isRevealed && isSelected && !isCorrectOpt && (
                      <span className="w-8 h-8 rounded-full bg-white text-rose-700 flex items-center justify-center shrink-0 shadow">
                        <X size={18} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Column: Interactive Magic Ball Mystery Score Reveal */}
          <section className="lg:col-span-5 flex flex-col items-center justify-center gap-4 py-2">
            <div className="relative flex flex-col items-center justify-center">
              {isBallOpen && (
                <div
                  className="pointer-events-none absolute w-[320px] h-[320px] sm:w-[390px] sm:h-[390px] rounded-full"
                  style={{
                    background:
                      revealedOutcome && revealedOutcome.delta < 0
                        ? 'conic-gradient(from 0deg, transparent 0deg 22deg, rgba(244,63,94,0.42) 22deg 45deg, transparent 45deg 68deg, rgba(251,146,60,0.34) 68deg 90deg, transparent 90deg 112deg, rgba(244,63,94,0.42) 112deg 135deg, transparent 135deg 158deg, rgba(251,146,60,0.34) 158deg 180deg, transparent 180deg 202deg, rgba(244,63,94,0.42) 202deg 225deg, transparent 225deg 248deg, rgba(251,146,60,0.34) 248deg 270deg, transparent 270deg 292deg, rgba(244,63,94,0.42) 292deg 315deg, transparent 315deg 338deg, rgba(251,146,60,0.34) 338deg 360deg)'
                        : 'conic-gradient(from 0deg, transparent 0deg 22deg, rgba(250,204,21,0.42) 22deg 45deg, transparent 45deg 68deg, rgba(56,189,248,0.34) 68deg 90deg, transparent 90deg 112deg, rgba(250,204,21,0.42) 112deg 135deg, transparent 135deg 158deg, rgba(56,189,248,0.34) 158deg 180deg, transparent 180deg 202deg, rgba(250,204,21,0.42) 202deg 225deg, transparent 225deg 248deg, rgba(56,189,248,0.34) 248deg 270deg, transparent 270deg 292deg, rgba(250,204,21,0.42) 292deg 315deg, transparent 315deg 338deg, rgba(56,189,248,0.34) 338deg 360deg)',
                    filter: 'blur(3px)',
                    animation: 'mbQuizRays 9s linear infinite',
                  }}
                />
              )}

              <div
                className="relative w-56 h-56 sm:w-72 sm:h-72 flex items-center justify-center"
                style={{
                  animation: isBallRocking
                    ? 'mbQuizRock 0.65s ease-in-out infinite'
                    : stage === 'ANSWERING'
                    ? 'mbQuizFloat 3s ease-in-out infinite'
                    : undefined,
                }}
              >
                {/* Bottom Half */}
                <div
                  className="absolute inset-0 rounded-full transition-all duration-500 ease-out"
                  style={{
                    clipPath: 'inset(50% 0 0 0)',
                    transform: isBallOpen
                      ? 'translate3d(0, 26%, 0) scale(0.94)'
                      : 'translate3d(0, 0, 0)',
                    background:
                      'radial-gradient(circle at 38% 66%, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)',
                    boxShadow:
                      'inset 0 -16px 26px rgba(15, 23, 42, 0.28), 0 18px 34px rgba(0, 0, 0, 0.5)',
                    border: '7px solid #0f172a',
                  }}
                >
                  <div className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-slate-900" />
                </div>

                {/* Top Red Half */}
                <div
                  className="absolute inset-0 rounded-full transition-all duration-500 ease-out pointer-events-none"
                  style={{
                    clipPath: 'inset(0 0 49.5% 0)',
                    transformOrigin: '50% 50%',
                    transform: isBallOpen
                      ? 'translate3d(-12%, -54%, 0) rotate(-26deg) scale(0.9)'
                      : 'translate3d(0, 0, 0) rotate(0deg)',
                    background:
                      'radial-gradient(circle at 32% 24%, #ff6b6b 0%, #ef4444 42%, #b91c1c 86%, #7f1d1d 100%)',
                    border: '7px solid #0f172a',
                    boxShadow:
                      'inset 0 14px 24px rgba(255,255,255,0.34), inset 0 -10px 18px rgba(127,29,29,0.45)',
                  }}
                >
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

                {/* Center Band & Button */}
                <div
                  className={`absolute inset-x-1 top-1/2 -translate-y-1/2 flex items-center justify-center transition-all duration-300 pointer-events-none ${
                    isBallOpen ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
                  }`}
                >
                  <div className="w-full h-5 sm:h-6 bg-slate-950 rounded-full" />
                  <div className="absolute w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-slate-950 flex items-center justify-center">
                    <div
                      className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-[3px] flex items-center justify-center ${
                        isBallRocking
                          ? 'bg-amber-300 border-white shadow-[0_0_28px_rgba(250,204,21,1)] scale-110'
                          : stage === 'REVEALED_WRONG'
                          ? 'bg-rose-400 border-rose-200'
                          : 'bg-gradient-to-b from-white via-slate-100 to-slate-200 border-slate-400 shadow-[0_0_18px_rgba(56,189,248,0.65)]'
                      }`}
                    >
                      <div className="w-5 h-5 rounded-full border-2 bg-white border-slate-300" />
                    </div>
                  </div>
                </div>

                {/* Popped Mystery Score Card inside the Opened Magic Ball */}
                {isBallOpen && revealedOutcome && (
                  <div
                    className="relative z-30 flex flex-col items-center justify-center"
                    style={{
                      animation: 'mbQuizScorePop 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                    }}
                  >
                    <div
                      className={`w-52 h-52 sm:w-64 sm:h-64 rounded-[2rem] border-[5px] p-4 flex flex-col items-center justify-center gap-1.5 shadow-2xl text-center ${
                        revealedOutcome.delta < 0
                          ? 'bg-gradient-to-b from-rose-500 to-red-700 border-rose-200 text-white shadow-[0_0_48px_rgba(244,63,94,0.8)]'
                          : revealedOutcome.tone === 'jackpot'
                          ? 'bg-gradient-to-b from-amber-300 via-yellow-400 to-orange-500 border-white text-slate-950 shadow-[0_0_52px_rgba(250,204,21,0.95)]'
                          : 'bg-gradient-to-b from-emerald-400 to-teal-600 border-white text-slate-950 shadow-[0_0_48px_rgba(16,185,129,0.85)]'
                      }`}
                    >
                      <span className="text-5xl sm:text-6xl leading-none">
                        {revealedOutcome.emoji}
                      </span>
                      <span className="font-mono font-black text-5xl sm:text-6xl tracking-tight leading-none">
                        {revealedOutcome.label}
                      </span>
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-black/15">
                        {revealedOutcome.badge}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Glow Platform */}
              <div
                className={`mt-4 w-44 sm:w-56 h-5 rounded-full transition-all duration-300 ${
                  isBallOpen
                    ? revealedOutcome && revealedOutcome.delta < 0
                      ? 'bg-rose-500/45 shadow-[0_0_32px_rgba(244,63,94,0.8)]'
                      : 'bg-amber-400/40 shadow-[0_0_34px_rgba(250,204,21,0.85)]'
                    : 'bg-sky-400/25 shadow-[0_0_24px_rgba(56,189,248,0.45)]'
                }`}
              />
            </div>

            {/* Status & Next Button */}
            <div className="w-full max-w-md flex flex-col items-center gap-3 text-center">
              {stage === 'ANSWERING' && (
                <div className="px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 text-xs sm:text-sm font-bold text-sky-100">
                  Pick the right answer to open the Magic Ball for{' '}
                  <span className="text-amber-300 font-black">+100, +200, -50</span> mystery points!
                </div>
              )}

              {stage === 'ROCKING' && (
                <div className="px-5 py-2.5 rounded-2xl bg-amber-400/20 border border-amber-300/50 text-amber-200 font-black text-base flex items-center gap-2">
                  <Sparkles size={18} className="animate-spin text-amber-300" />
                  <span>Correct! Opening Magic Ball...</span>
                </div>
              )}

              {stage === 'REVEALED_CORRECT' && revealedOutcome && (
                <div
                  className={`w-full px-4 py-2.5 rounded-2xl border-2 font-black text-sm sm:text-base ${
                    revealedOutcome.delta >= 0
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  }`}
                >
                  {answeredTeamName} got{' '}
                  <span className="font-mono text-lg text-white">{revealedOutcome.label} pts</span>!
                </div>
              )}

              {stage === 'REVEALED_WRONG' && (
                <div className="w-full px-4 py-2.5 rounded-2xl bg-rose-500/20 border-2 border-rose-400/60 text-rose-100 font-black text-sm sm:text-base">
                  Incorrect! Correct Answer:{' '}
                  <span className="text-emerald-300">{currentOptions[correctIndex]}</span> (0 pts)
                </div>
              )}

              {isRevealed && (
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="px-8 py-3.5 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 font-black text-lg border-2 border-yellow-100 border-b-[6px] border-b-orange-800 flex items-center gap-2 shadow-2xl cursor-pointer transition"
                >
                  <span>
                    {questionIndex + 1 >= cards.length ? 'Finish Quiz' : 'Next Question'}
                  </span>
                  <ArrowRight size={20} strokeWidth={3} />
                </button>
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
};

export default MagicBallQuizSingleDevice;
