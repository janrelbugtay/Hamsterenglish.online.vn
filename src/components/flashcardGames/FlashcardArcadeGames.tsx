import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Timer,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  Check,
  X,
  ArrowRight,
  Sparkles,
  Shuffle,
  Lightbulb,
  Trash2,
  RefreshCw,
  AlertCircle,
  Eye,
  Zap,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  FlashcardGameSharedProps,
  NormalizedFlashcard,
  FlashcardMediaThumb,
  CLASSROOM_TEAM_PALETTES,
  shuffleArray,
} from './flashcardGameUtils';

// ============================================================================
// 4. SPEED MATCH (Timed Two-Column Pair Connection Race with Team Heats)
// ============================================================================
type SpeedPhase = 'READY' | 'RACING' | 'HEAT_DONE' | 'PODIUM';

interface SpeedHeatResult {
  teamId: string;
  teamName: string;
  colorIdx: number;
  elapsedMs: number;
  mistakes: number;
  pointsEarned: number;
}

export function SpeedMatchGame({
  cards,
  cardSides,
  teams,
  activeTeamIndex,
  onSelectTeam,
  onAwardTeam,
  onSpeakText,
  onPlaySfx,
  onTriggerConfetti,
  onShowPodium,
}: FlashcardGameSharedProps) {
  const maxPairs = Math.min(8, cards.length);
  const [pairCount, setPairCount] = useState<number>(() => Math.min(8, Math.max(2, cards.length)));
  const [phase, setPhase] = useState<SpeedPhase>('READY');
  const [leftItems, setLeftItems] = useState<NormalizedFlashcard[]>([]);
  const [rightItems, setRightItems] = useState<NormalizedFlashcard[]>([]);
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [mismatchPair, setMismatchPair] = useState<{ leftId: string; rightId: string } | null>(null);
  const [mistakes, setMistakes] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [heatResults, setHeatResults] = useState<SpeedHeatResult[]>([]);

  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const mismatchTimerRef = useRef<number | null>(null);

  const stopClock = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mismatchTimerRef.current !== null) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopClock();
  }, [stopClock]);

  const activeTeam = teams[activeTeamIndex] || teams[0];

  const startTeamHeat = () => {
    if (cards.length < 2) return;
    stopClock();
    const effectiveCount = Math.min(cards.length, Math.max(2, pairCount));
    const chosen = shuffleArray(cards).slice(0, effectiveCount);
    setLeftItems(shuffleArray(chosen));
    setRightItems(shuffleArray(chosen));
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedIds([]);
    setMismatchPair(null);
    setMistakes(0);
    setElapsedMs(0);
    setPhase('RACING');
    onPlaySfx('deal');

    startTimeRef.current = performance.now();
    const tick = () => {
      setElapsedMs(performance.now() - startTimeRef.current);
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const evaluatePair = useCallback(
    (leftId: string, rightId: string) => {
      if (leftId === rightId) {
        const nextMatched = [...matchedIds, leftId];
        setMatchedIds(nextMatched);
        setSelectedLeftId(null);
        setSelectedRightId(null);
        onPlaySfx('match');

        const card = leftItems.find((c) => c.id === leftId);
        if (card?.speakText) onSpeakText(card.speakText);

        if (nextMatched.length >= leftItems.length) {
          stopClock();
          const finalMs = performance.now() - startTimeRef.current;
          setElapsedMs(finalMs);
          const seconds = finalMs / 1000;
          const speedBonus = Math.max(0, Math.round((leftItems.length * 4.5 - seconds) * 4));
          const penalty = mistakes * 10;
          const pts = Math.max(30, 100 + speedBonus - penalty);

          const team = teams[activeTeamIndex] || teams[0];
          if (team) {
            setHeatResults((prev) => {
              const filtered = prev.filter((r) => r.teamId !== team.id);
              return [
                ...filtered,
                {
                  teamId: team.id,
                  teamName: team.name,
                  colorIdx: team.colorIdx,
                  elapsedMs: finalMs,
                  mistakes,
                  pointsEarned: pts,
                },
              ];
            });
            onAwardTeam(activeTeamIndex, pts, `Finished in ${(finalMs / 1000).toFixed(1)}s!`, false);
          }

          onPlaySfx('victory');
          onTriggerConfetti('match');
          setPhase('HEAT_DONE');
        }
      } else {
        setMistakes((prev) => prev + 1);
        setMismatchPair({ leftId, rightId });
        onPlaySfx('mismatch');
        if (mismatchTimerRef.current !== null) window.clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = window.setTimeout(() => {
          setMismatchPair(null);
          setSelectedLeftId(null);
          setSelectedRightId(null);
        }, 420);
      }
    },
    [activeTeamIndex, leftItems, matchedIds, mistakes, onAwardTeam, onPlaySfx, onSpeakText, onTriggerConfetti, stopClock, teams]
  );

  const handleLeftTap = (id: string) => {
    if (phase !== 'RACING' || matchedIds.includes(id) || mismatchPair) return;
    if (selectedRightId) {
      setSelectedLeftId(id);
      evaluatePair(id, selectedRightId);
    } else {
      setSelectedLeftId(id === selectedLeftId ? null : id);
      onPlaySfx('tick');
    }
  };

  const handleRightTap = (card: NormalizedFlashcard) => {
    if (phase !== 'RACING' || matchedIds.includes(card.id) || mismatchPair) return;
    const isAudioRight = cardSides === 1 && !card.displayMedia;
    if (isAudioRight && card.speakText) {
      onSpeakText(card.speakText);
    }
    if (selectedLeftId) {
      setSelectedRightId(card.id);
      evaluatePair(selectedLeftId, card.id);
    } else {
      setSelectedRightId(card.id === selectedRightId ? null : card.id);
      if (!isAudioRight) onPlaySfx('tick');
    }
  };

  const sortedHeats = useMemo(
    () => [...heatResults].sort((a, b) => a.elapsedMs - b.elapsedMs),
    [heatResults]
  );

  const nextUnplayedTeamIdx = useMemo(() => {
    const doneIds = new Set(heatResults.map((r) => r.teamId));
    return teams.findIndex((t) => !doneIds.has(t.id));
  }, [heatResults, teams]);

  if (cards.length < 2) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900/90 border border-white/15 rounded-3xl p-8 text-center text-white shadow-2xl">
          <AlertCircle size={40} className="mx-auto text-rose-400 mb-3" />
          <h3 className="text-xl font-black mb-2">Need at Least 2 Flashcards</h3>
          <p className="text-sm text-slate-300">
            Add at least 2 cards to this deck to race in Speed Match.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 pb-4 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
      {/* Speed Match Top Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#130d2e]/85 backdrop-blur-md border-2 border-amber-300/40 rounded-2xl px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-black text-sm sm:text-base text-rose-300">Speed Match</span>
          <span className="text-xs font-bold text-slate-300">
            {phase === 'RACING' ? (
              <>
                Matched <span className="font-mono text-emerald-300">{matchedIds.length}/{leftItems.length}</span>
                {' · '}
                Mistakes <span className="font-mono text-rose-300">{mistakes}</span>
              </>
            ) : (
              <>
                Team Heats Completed:{' '}
                <span className="font-mono text-white">{heatResults.length}/{teams.length}</span>
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {phase === 'RACING' && (
            <div className="px-3.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/60 font-mono tabular-nums font-black text-lg text-amber-300 flex items-center gap-1.5">
              <Timer size={16} />
              <span>{(elapsedMs / 1000).toFixed(1)}s</span>
            </div>
          )}

          {phase !== 'RACING' && (
            <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-bold">
              {[4, 6, 8]
                .filter((n) => n <= maxPairs || (n === 4 && maxPairs < 4))
                .map((n) => {
                  const actual = Math.min(n, maxPairs);
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPairCount(actual)}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        pairCount === actual ? 'bg-rose-500 text-white font-black' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {actual} Pairs
                    </button>
                  );
                })}
            </div>
          )}

          {heatResults.length > 0 && phase !== 'RACING' && (
            <button
              type="button"
              onClick={() => setPhase('PODIUM')}
              className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/60 text-amber-200 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <Trophy size={13} />
              <span>Heat Times</span>
            </button>
          )}
        </div>
      </div>

      {/* READY STAGE */}
      {phase === 'READY' && (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-2xl bg-[#130d2e]/90 border-2 border-amber-300/60 rounded-3xl p-8 text-center text-white shadow-[0_20px_50px_rgba(0,0,0,0.5)] space-y-6">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center shadow-lg">
              <Zap size={34} className="text-white" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-rose-300">
                Up Next on the Smart Board
              </p>
              <h2 className="text-3xl sm:text-4xl font-black mt-1">{activeTeam?.name}</h2>
              <p className="text-sm sm:text-base text-slate-300 font-bold mt-2">
                Connect all <span className="font-mono text-white">{Math.min(pairCount, maxPairs)}</span> pairs as fast as you can. Tap one tile on the left and its match on the right!
              </p>
            </div>

            <button
              type="button"
              onClick={startTeamHeat}
              className="min-h-[64px] px-10 py-4 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-400 hover:to-pink-400 text-white font-black text-xl inline-flex items-center gap-3 shadow-[0_6px_0_#881337] active:translate-y-1 cursor-pointer transition"
            >
              <Play size={24} className="fill-current" />
              <span>Start {activeTeam?.name} Heat</span>
            </button>
          </div>
        </div>
      )}

      {/* RACING TWO-COLUMN STAGE */}
      {phase === 'RACING' && (
        <div className="flex-1 grid grid-cols-2 gap-3 sm:gap-5 items-start py-1">
          {/* LEFT COLUMN: Words / Front Side */}
          <div className="flex flex-col gap-2.5 sm:gap-3">
            <div className="text-xs font-black uppercase tracking-wider text-sky-300 px-2">
              Column A · Tap a Word
            </div>
            {leftItems.map((card) => {
              const isMatched = matchedIds.includes(card.id);
              const isSelected = selectedLeftId === card.id;
              const isWrong = mismatchPair?.leftId === card.id;
              const label = card.frontText || card.displayWord;

              return (
                <button
                  key={`left_${card.id}`}
                  type="button"
                  disabled={isMatched}
                  onClick={() => handleLeftTap(card.id)}
                  className={`min-h-[76px] sm:min-h-[88px] px-5 py-3 rounded-[1.5rem] border-4 border-b-[8px] text-left flex items-center justify-between gap-3 transition-all duration-150 cursor-pointer shadow-[0_10px_22px_rgba(15,23,42,0.4)] ${
                    isMatched
                      ? 'bg-emerald-500/20 border-emerald-400/50 border-b-emerald-600/60 text-emerald-200 opacity-50 cursor-default'
                      : isWrong
                      ? 'bg-rose-600 border-rose-300 border-b-rose-800 text-white scale-[0.98]'
                      : isSelected
                      ? 'bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 border-amber-300 border-b-amber-500 text-white ring-4 ring-amber-300/45 scale-[1.02]'
                      : 'bg-white hover:bg-indigo-50/70 border-indigo-300 border-b-indigo-500 hover:border-amber-400 hover:border-b-amber-500 text-slate-900'
                  }`}
                >
                  <span className="text-lg sm:text-2xl font-black leading-tight line-clamp-2">
                    {label}
                  </span>
                  {isMatched && <Check size={22} strokeWidth={3} className="text-emerald-400 shrink-0" />}
                  {isWrong && <X size={22} strokeWidth={3} className="text-white shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* RIGHT COLUMN: Back Clue / Picture / Audio Match */}
          <div className="flex flex-col gap-2.5 sm:gap-3">
            <div className="text-xs font-black uppercase tracking-wider text-amber-300 px-2">
              Column B · Tap the Match
            </div>
            {rightItems.map((card) => {
              const isMatched = matchedIds.includes(card.id);
              const isSelected = selectedRightId === card.id;
              const isWrong = mismatchPair?.rightId === card.id;

              const hasBackClue = cardSides === 2 && Boolean(card.backText || card.backMedia);
              const showOnlyMedia = !hasBackClue && Boolean(card.displayMedia);
              const showAudioMatch = !hasBackClue && !card.displayMedia;

              return (
                <button
                  key={`right_${card.id}`}
                  type="button"
                  disabled={isMatched}
                  onClick={() => handleRightTap(card)}
                  className={`min-h-[76px] sm:min-h-[88px] px-5 py-2.5 rounded-[1.5rem] border-4 border-b-[8px] flex items-center justify-center gap-3 transition-all duration-150 cursor-pointer shadow-[0_10px_22px_rgba(15,23,42,0.4)] ${
                    isMatched
                      ? 'bg-emerald-500/20 border-emerald-400/50 border-b-emerald-600/60 text-emerald-200 opacity-50 cursor-default'
                      : isWrong
                      ? 'bg-rose-600 border-rose-300 border-b-rose-800 text-white scale-[0.98]'
                      : isSelected
                      ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-white border-b-amber-700 text-slate-950 ring-4 ring-amber-300/45 scale-[1.02]'
                      : 'bg-white hover:bg-amber-50/60 border-indigo-300 border-b-indigo-500 hover:border-amber-400 hover:border-b-amber-500 text-slate-900'
                  }`}
                >
                  {hasBackClue ? (
                    <>
                      {card.backMedia && (
                        <div className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 flex items-center justify-center">
                          <FlashcardMediaThumb
                            media={card.backMedia}
                            alt={card.backText || 'Back picture'}
                            className="w-full h-full object-contain rounded-lg"
                          />
                        </div>
                      )}
                      {card.backText && (
                        <span className="text-base sm:text-xl font-black leading-tight line-clamp-2 text-center">
                          {card.backText}
                        </span>
                      )}
                    </>
                  ) : showOnlyMedia ? (
                    <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center">
                      <FlashcardMediaThumb
                        media={card.displayMedia}
                        alt="Match picture"
                        className="w-full h-full object-contain rounded-xl"
                      />
                    </div>
                  ) : showAudioMatch ? (
                    <span className="inline-flex items-center gap-2 font-black text-base sm:text-lg text-indigo-700">
                      <Volume2 size={22} />
                      <span>Tap to Listen</span>
                    </span>
                  ) : null}

                  {isMatched && <Check size={22} strokeWidth={3} className="text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* HEAT COMPLETE SUMMARY */}
      {phase === 'HEAT_DONE' && (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-xl bg-slate-900/90 border-2 border-emerald-400/70 rounded-3xl p-8 text-center text-white shadow-2xl space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-400 text-slate-950 flex items-center justify-center shadow-lg">
              <Check size={36} strokeWidth={3} />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-emerald-300">
                Heat Complete!
              </p>
              <h2 className="text-3xl font-black mt-1">
                {activeTeam?.name} ·{' '}
                <span className="font-mono text-amber-300">{(elapsedMs / 1000).toFixed(1)}s</span>
              </h2>
              <p className="text-sm font-bold text-slate-300 mt-1">
                Mistakes: <span className="font-mono text-white">{mistakes}</span> · Points added to team total!
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {nextUnplayedTeamIdx >= 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    onSelectTeam(nextUnplayedTeamIdx);
                    setPhase('READY');
                  }}
                  className="px-6 py-3.5 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-black text-base flex items-center gap-2 shadow-lg cursor-pointer transition"
                >
                  <span>Next Team: {teams[nextUnplayedTeamIdx]?.name}</span>
                  <ArrowRight size={18} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPhase('PODIUM')}
                  className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center gap-2 shadow-lg cursor-pointer transition"
                >
                  <Trophy size={18} />
                  <span>View Heat Leaderboard</span>
                </button>
              )}

              <button
                type="button"
                onClick={startTeamHeat}
                className="px-5 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition"
              >
                <RotateCcw size={16} />
                <span>Re-run Heat</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SPEED MATCH HEAT LEADERBOARD */}
      {phase === 'PODIUM' && (
        <div className="flex-1 flex items-center justify-center py-4">
          <div className="w-full max-w-2xl bg-slate-900/90 border-2 border-amber-400/70 rounded-3xl p-6 sm:p-8 text-white shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl sm:text-3xl font-black">Fastest Team Heats</h2>
                <p className="text-xs sm:text-sm text-slate-300 font-bold">
                  Ranked by fastest pair-connection finish time
                </p>
              </div>
              <Trophy size={32} className="text-amber-300 shrink-0" />
            </div>

            <div className="space-y-2.5">
              {sortedHeats.map((res, idx) => {
                const pal = CLASSROOM_TEAM_PALETTES[res.colorIdx % CLASSROOM_TEAM_PALETTES.length];
                return (
                  <div
                    key={res.teamId}
                    className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border ${
                      idx === 0
                        ? 'bg-amber-400/15 border-amber-300/70'
                        : 'bg-slate-800/80 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-slate-950 font-mono font-black text-sm flex items-center justify-center text-amber-300 shrink-0">
                        #{idx + 1}
                      </span>
                      <span className={`w-3 h-3 rounded-full ${pal.chipBg} shrink-0`} />
                      <span className="font-black text-lg truncate">{res.teamName}</span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
                      <span className="text-lg font-black text-emerald-300">
                        {(res.elapsedMs / 1000).toFixed(1)}s
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        {res.mistakes} miss · +{res.pointsEarned} pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setHeatResults([]);
                  onSelectTeam(0);
                  setPhase('READY');
                }}
                className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer transition"
              >
                <RotateCcw size={16} />
                <span>New Race Round</span>
              </button>
              <button
                type="button"
                onClick={onShowPodium}
                className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer transition"
              >
                <Trophy size={16} />
                <span>Classroom Podium</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. SPIN THE FLASHCARD WHEEL (Interactive SVG Prize Wheel + Challenge Modal)
// ============================================================================
const WHEEL_WEDGE_COLORS = [
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#0ea5e9',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#6366f1',
  '#84cc16',
  '#06b6d4',
  '#eab308',
];

const CHALLENGE_PROMPTS = [
  { id: 'say', label: 'Say It Aloud', desc: 'Pronounce the word clearly for the class!' },
  { id: 'spell', label: 'Spell It', desc: 'Spell this word out loud letter by letter!' },
  { id: 'sentence', label: 'Use in a Sentence', desc: 'Make a complete sentence using this word!' },
  { id: 'act', label: 'Act It Out', desc: 'Act out the word while your team cheers!' },
] as const;

export function SpinWheelGame({
  cards,
  cardSides,
  teams,
  activeTeamIndex,
  onAwardTeam,
  onSpeakText,
  onPlaySfx,
  onTriggerConfetti,
}: FlashcardGameSharedProps) {
  const [remainingCards, setRemainingCards] = useState<NormalizedFlashcard[]>(() => cards);
  const [batchIndex, setBatchIndex] = useState<number>(0);
  const [removeAfterSpin, setRemoveAfterSpin] = useState<boolean>(true);
  const [challengeIdx, setChallengeIdx] = useState<number>(0);

  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [landedCard, setLandedCard] = useState<NormalizedFlashcard | null>(null);
  const [showBackSide, setShowBackSide] = useState<boolean>(false);
  const [awardedSpin, setAwardedSpin] = useState<boolean>(false);

  const rafRef = useRef<number | null>(null);
  const currentDegRef = useRef<number>(0);

  useEffect(() => {
    setRemainingCards(cards);
    setBatchIndex(0);
    setLandedCard(null);
  }, [cards]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const totalBatches = Math.max(1, Math.ceil(remainingCards.length / 12));
  const safeBatchIndex = Math.min(batchIndex, totalBatches - 1);
  const wheelSlices = useMemo(() => {
    const start = safeBatchIndex * 12;
    return remainingCards.slice(start, start + 12);
  }, [remainingCards, safeBatchIndex]);

  const handleSpin = () => {
    if (isSpinning || wheelSlices.length === 0) return;

    setIsSpinning(true);
    setLandedCard(null);
    setShowBackSide(false);
    setAwardedSpin(false);

    const sliceAngle = 360 / wheelSlices.length;
    const startDeg = currentDegRef.current;
    const extraSpins = 5 + Math.floor(Math.random() * 3); // 5 to 7 full spins
    const randomOffset = Math.random() * 360;
    const targetDeg = startDeg + extraSpins * 360 + randomOffset;
    const duration = 3400;
    const startTime = performance.now();
    let lastTickStep = Math.floor(startDeg / sliceAngle);

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out for authentic prize-wheel deceleration
      const eased = 1 - Math.pow(1 - t, 3);
      const deg = startDeg + (targetDeg - startDeg) * eased;
      currentDegRef.current = deg;
      setRotationDeg(deg);

      const currentTickStep = Math.floor(deg / sliceAngle);
      if (currentTickStep > lastTickStep) {
        lastTickStep = currentTickStep;
        onPlaySfx('tick');
      }

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        // Top pointer is at 0 deg (12 o'clock). Wedge i spans [i*sliceAngle, (i+1)*sliceAngle] clockwise from top.
        const normalized = ((360 - (deg % 360)) + 360) % 360;
        const winnerIdx = Math.floor(normalized / sliceAngle) % wheelSlices.length;
        const winner = wheelSlices[winnerIdx];
        if (winner) {
          setLandedCard(winner);
          onPlaySfx('match');
          onTriggerConfetti('match');
          if (winner.speakText) onSpeakText(winner.speakText);
        }
      }
    };

    rafRef.current = window.requestAnimationFrame(animate);
  };

  const closeSpotlightModal = () => {
    if (landedCard && removeAfterSpin) {
      setRemainingCards((prev) => prev.filter((c) => c.id !== landedCard.id));
    }
    setLandedCard(null);
    setShowBackSide(false);
    setAwardedSpin(false);
  };

  const handleAwardFromWheel = (teamIdx: number, pts: number) => {
    if (awardedSpin) return;
    setAwardedSpin(true);
    onAwardTeam(teamIdx, pts, CHALLENGE_PROMPTS[challengeIdx].label, true);
    onTriggerConfetti('match');
  };

  const handleRestoreAllCards = () => {
    setRemainingCards(cards);
    setBatchIndex(0);
    setLandedCard(null);
    onPlaySfx('shuffle');
  };

  const activeTeam = teams[activeTeamIndex] || teams[0];
  const activeChallenge = CHALLENGE_PROMPTS[challengeIdx];

  return (
    <div className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 pb-4 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
      {/* Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#130d2e]/85 backdrop-blur-md border-2 border-amber-300/40 rounded-2xl px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-black text-sm sm:text-base text-amber-300">Spin the Wheel</span>
          <span className="text-xs font-bold text-slate-300">
            Cards Left: <span className="font-mono text-white">{remainingCards.length}/{cards.length}</span>
            {' · '}
            Spinner: <span className="text-amber-300">{activeTeam?.name}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {totalBatches > 1 && (
            <div className="flex items-center bg-slate-950/75 border border-white/15 rounded-xl p-0.5 text-xs font-bold">
              <button
                type="button"
                disabled={isSpinning || safeBatchIndex === 0}
                onClick={() => setBatchIndex((b) => Math.max(0, b - 1))}
                className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2 font-mono">
                Set {safeBatchIndex + 1}/{totalBatches}
              </span>
              <button
                type="button"
                disabled={isSpinning || safeBatchIndex >= totalBatches - 1}
                onClick={() => setBatchIndex((b) => Math.min(totalBatches - 1, b + 1))}
                className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setRemoveAfterSpin((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
              removeAfterSpin
                ? 'bg-emerald-600/85 border-emerald-300/60 text-white'
                : 'bg-slate-950/75 border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <Trash2 size={13} />
            <span>{removeAfterSpin ? 'Remove After Spin: On' : 'Keep Cards on Wheel'}</span>
          </button>

          {remainingCards.length < cards.length && (
            <button
              type="button"
              onClick={handleRestoreAllCards}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-extrabold text-amber-200 flex items-center gap-1.5 cursor-pointer transition"
            >
              <RefreshCw size={13} />
              <span>Refill All</span>
            </button>
          )}
        </div>
      </div>

      {wheelSlices.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="max-w-md w-full bg-slate-900/90 border-2 border-amber-400/70 rounded-3xl p-8 text-center text-white shadow-2xl space-y-4">
            <Sparkles size={40} className="mx-auto text-amber-300" />
            <h3 className="text-2xl font-black">All Cards Spun!</h3>
            <p className="text-sm text-slate-300 font-bold">
              Every card on the wheel has been completed. Refill the wheel to spin again!
            </p>
            <button
              type="button"
              onClick={handleRestoreAllCards}
              className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base inline-flex items-center gap-2 cursor-pointer transition"
            >
              <RefreshCw size={18} />
              <span>Refill Wheel ({cards.length} Cards)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-center py-2">
          {/* Interactive SVG Prize Wheel */}
          <div className="flex flex-col items-center justify-center relative">
            {/* Top Pointer Arrow */}
            <div className="z-20 -mb-4 drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]">
              <svg width="44" height="40" viewBox="0 0 44 40">
                <polygon
                  points="22,38 4,6 40,6"
                  fill="#facc15"
                  stroke="#78350f"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className="relative w-[300px] h-[300px] sm:w-[390px] sm:h-[390px] md:w-[430px] md:h-[430px]">
              <svg
                viewBox="0 0 400 400"
                className="w-full h-full drop-shadow-[0_24px_45px_rgba(0,0,0,0.55)] select-none"
              >
                {/* Outer Brass Rim */}
                <circle cx="200" cy="200" r="196" fill="#78350f" stroke="#fde047" strokeWidth="6" />

                {/* Rotating Wedges Group */}
                <g transform={`rotate(${rotationDeg} 200 200)`}>
                  {wheelSlices.map((card, i) => {
                    const count = wheelSlices.length;
                    const anglePer = 360 / count;
                    const startAngle = i * anglePer - 90;
                    const endAngle = (i + 1) * anglePer - 90;
                    const r = 184;

                    const x1 = 200 + r * Math.cos((startAngle * Math.PI) / 180);
                    const y1 = 200 + r * Math.sin((startAngle * Math.PI) / 180);
                    const x2 = 200 + r * Math.cos((endAngle * Math.PI) / 180);
                    const y2 = 200 + r * Math.sin((endAngle * Math.PI) / 180);
                    const largeArc = anglePer > 180 ? 1 : 0;

                    const pathData =
                      count === 1
                        ? `M 200,16 A 184,184 0 1,1 199.9,16 Z`
                        : `M 200,200 L ${x1},${y1} A ${r},${r} 0 ${largeArc},1 ${x2},${y2} Z`;

                    const midAngle = startAngle + anglePer / 2;
                    const labelText =
                      card.displayWord.length > 13
                        ? `${card.displayWord.slice(0, 12)}…`
                        : card.displayWord;

                    return (
                      <g key={card.id}>
                        <path
                          d={pathData}
                          fill={WHEEL_WEDGE_COLORS[i % WHEEL_WEDGE_COLORS.length]}
                          stroke="#ffffff"
                          strokeWidth="2.5"
                        />
                        <text
                          x="200"
                          y="200"
                          fill="#ffffff"
                          fontWeight="900"
                          fontSize={count > 8 ? '13' : '15'}
                          textAnchor="end"
                          dominantBaseline="middle"
                          transform={`rotate(${midAngle} 200 200) translate(164, 0)`}
                          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.65)' }}
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  })}

                  {/* Decorative Peg Studs */}
                  {wheelSlices.map((_, i) => {
                    const angle = (i * (360 / wheelSlices.length) - 90) * (Math.PI / 180);
                    const px = 200 + 186 * Math.cos(angle);
                    const py = 200 + 186 * Math.sin(angle);
                    return (
                      <circle
                        key={`peg_${i}`}
                        cx={px}
                        cy={py}
                        r="4.5"
                        fill="#fef08a"
                        stroke="#78350f"
                        strokeWidth="1.5"
                      />
                    );
                  })}
                </g>
              </svg>

              {/* Oversized Center SPIN Hub Button */}
              <button
                type="button"
                disabled={isSpinning}
                onClick={handleSpin}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 hover:from-yellow-200 hover:to-amber-400 border-4 border-white text-slate-950 font-black text-xl sm:text-2xl shadow-[0_10px_30px_rgba(0,0,0,0.55)] active:scale-95 disabled:opacity-75 transition cursor-pointer flex items-center justify-center"
              >
                {isSpinning ? '...' : 'SPIN'}
              </button>
            </div>
          </div>

          {/* Right Classroom Challenge Selector */}
          <div className="bg-[#130d2e]/88 backdrop-blur-md border-2 border-amber-300/45 rounded-3xl p-5 text-white flex flex-col gap-4 shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                Current Turn
              </p>
              <h3 className="text-2xl font-black mt-0.5">{activeTeam?.name}</h3>
              <p className="text-xs font-bold text-slate-300 mt-1">
                Pick a classroom challenge prompt, then spin the wheel!
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Challenge Prompt
              </p>
              <div className="grid grid-cols-1 gap-2">
                {CHALLENGE_PROMPTS.map((ch, idx) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setChallengeIdx(idx)}
                    className={`px-4 py-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                      challengeIdx === idx
                        ? 'bg-amber-400 border-yellow-200 text-slate-950 font-black shadow'
                        : 'bg-slate-800/80 border-white/10 text-white hover:border-amber-300/60 font-bold'
                    }`}
                  >
                    <div className="text-sm font-black">{ch.label}</div>
                    <div
                      className={`text-xs ${
                        challengeIdx === idx ? 'text-slate-900/80' : 'text-slate-400'
                      }`}
                    >
                      {ch.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={isSpinning}
              onClick={handleSpin}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-400 hover:to-rose-400 text-white font-black text-lg shadow-lg cursor-pointer disabled:opacity-60 transition"
            >
              {isSpinning ? 'Spinning...' : 'Spin the Wheel!'}
            </button>
          </div>
        </div>
      )}

      {/* LANDED CARD SPOTLIGHT MODAL */}
      {landedCard && (
        <div className="fixed inset-0 z-[115] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-xl bg-slate-900 border-4 border-amber-400 rounded-3xl overflow-hidden text-white shadow-2xl">
            <div className="px-6 py-4 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-yellow-100">
                  Challenge · {activeChallenge.label}
                </p>
                <h3 className="text-xl font-black text-white">{activeTeam?.name}&apos;s Spin!</h3>
              </div>
              <button
                type="button"
                onClick={closeSpotlightModal}
                className="w-10 h-10 rounded-xl bg-black/25 hover:bg-black/40 flex items-center justify-center cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center gap-4">
              {/* Spotlight Flashcard */}
              <div className="w-full rounded-[1.75rem] bg-white border-4 border-b-[9px] border-indigo-300 border-b-indigo-500 text-slate-900 p-6 flex flex-col items-center justify-center gap-3 shadow-xl min-h-[210px]">
                {!showBackSide ? (
                  <>
                    {landedCard.displayMedia && (
                      <div className="w-36 h-36 flex items-center justify-center">
                        <FlashcardMediaThumb
                          media={landedCard.displayMedia}
                          alt={landedCard.displayWord}
                          className="w-full h-full object-contain rounded-2xl"
                        />
                      </div>
                    )}
                    <div className="text-4xl font-black tracking-tight">{landedCard.displayWord}</div>
                  </>
                ) : (
                  <>
                    {landedCard.backMedia && (
                      <div className="w-36 h-36 flex items-center justify-center">
                        <FlashcardMediaThumb
                          media={landedCard.backMedia}
                          alt={landedCard.backText || 'Back answer'}
                          className="w-full h-full object-contain rounded-2xl"
                        />
                      </div>
                    )}
                    <div className="text-3xl font-black text-indigo-700">
                      {landedCard.clueText || landedCard.backText || landedCard.displayWord}
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => landedCard.speakText && onSpeakText(landedCard.speakText)}
                  className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-black text-sm flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Volume2 size={17} />
                  <span>Speak Aloud</span>
                </button>
                {cardSides === 2 && (landedCard.clueText || landedCard.backMedia) && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowBackSide((v) => !v);
                      onPlaySfx('flip');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-sm flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Eye size={17} />
                    <span>{showBackSide ? 'Show Front' : 'Flip Answer'}</span>
                  </button>
                )}
              </div>

              {/* Instant Team Point Award */}
              <div className="w-full pt-3 border-t border-white/10 space-y-2.5">
                <p className="text-xs font-bold text-slate-300">
                  {awardedSpin ? 'Points Awarded!' : `Award Points to ${activeTeam?.name}:`}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={awardedSpin}
                    onClick={() => handleAwardFromWheel(activeTeamIndex, 25)}
                    className="px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 font-black text-base cursor-pointer transition"
                  >
                    +25 pts (Good!)
                  </button>
                  <button
                    type="button"
                    disabled={awardedSpin}
                    onClick={() => handleAwardFromWheel(activeTeamIndex, 50)}
                    className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-black text-base cursor-pointer transition"
                  >
                    +50 pts (Super!)
                  </button>
                  <button
                    type="button"
                    onClick={closeSpotlightModal}
                    className="px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/20 text-white font-bold text-sm cursor-pointer transition"
                  >
                    Continue &amp; Spin Again
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. SPELLING SCRAMBLE (Smart Board Team Letter-Tile Unscramble)
// ============================================================================
type ScramblePhase = 'PLAYING' | 'WORD_SOLVED' | 'SUMMARY';

interface LetterTile {
  id: string;
  char: string;
}

function extractSpellableWord(card: NormalizedFlashcard): string {
  return card.displayWord.trim().replace(/\s+/g, ' ');
}

function hasSpellableLetters(text: string): boolean {
  return /[A-Za-z0-9]/.test(text);
}

export function SpellingScrambleGame({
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
  const spellableCards = useMemo(
    () => cards.filter((c) => hasSpellableLetters(extractSpellableWord(c))),
    [cards]
  );

  const [deck, setDeck] = useState<NormalizedFlashcard[]>(() => shuffleArray(spellableCards));
  const [wordIdx, setWordIdx] = useState<number>(0);
  const [phase, setPhase] = useState<ScramblePhase>('PLAYING');
  const [trayTiles, setTrayTiles] = useState<LetterTile[]>([]);
  const [placedTileIds, setPlacedTileIds] = useState<(string | null)[]>([]);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [wrongShake, setWrongShake] = useState<boolean>(false);
  const [wordsSolved, setWordsSolved] = useState<number>(0);

  const shakeTimerRef = useRef<number | null>(null);

  const currentCard = deck[wordIdx];
  const targetPhrase = useMemo(
    () => (currentCard ? extractSpellableWord(currentCard) : ''),
    [currentCard]
  );

  // Extract individual slot descriptors: spaces are rendered as gaps, letters/digits are slots
  const targetChars = useMemo(() => {
    const chars = Array.from(targetPhrase);
    const letterSlots: { phraseIdx: number; char: string }[] = [];
    chars.forEach((ch, idx) => {
      if (/[A-Za-z0-9]/.test(ch)) {
        letterSlots.push({ phraseIdx: idx, char: ch.toUpperCase() });
      }
    });
    return { chars, letterSlots };
  }, [targetPhrase]);

  const setupWord = useCallback((card: NormalizedFlashcard | undefined) => {
    if (!card) return;
    const phrase = extractSpellableWord(card);
    const letters = Array.from(phrase)
      .filter((ch) => /[A-Za-z0-9]/.test(ch))
      .map((ch, i) => ({ id: `tile_${i}_${ch.toUpperCase()}`, char: ch.toUpperCase() }));

    let scrambled = shuffleArray(letters);
    // Avoid accidentally presenting the word already in exact order if length >= 3
    if (
      letters.length >= 3 &&
      scrambled.map((t) => t.char).join('') === letters.map((t) => t.char).join('')
    ) {
      scrambled = [...scrambled.slice(1), scrambled[0]];
    }

    setTrayTiles(scrambled);
    setPlacedTileIds(Array(letters.length).fill(null));
    setHintsUsed(0);
    setWrongShake(false);
    setPhase('PLAYING');
  }, []);

  useEffect(() => {
    const shuffled = shuffleArray(spellableCards);
    setDeck(shuffled);
    setWordIdx(0);
    setWordsSolved(0);
    setupWord(shuffled[0]);
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    };
  }, [spellableCards, setupWord]);

  const placedSet = useMemo(
    () => new Set(placedTileIds.filter(Boolean) as string[]),
    [placedTileIds]
  );

  const tileById = useMemo(() => {
    const map = new Map<string, LetterTile>();
    trayTiles.forEach((t) => map.set(t.id, t));
    return map;
  }, [trayTiles]);

  const checkSolved = useCallback(
    (nextPlaced: (string | null)[]) => {
      if (nextPlaced.some((id) => id === null)) return;
      const attempt = nextPlaced.map((id) => (id ? tileById.get(id)?.char || '' : '')).join('');
      const expected = targetChars.letterSlots.map((s) => s.char).join('');

      if (attempt === expected) {
        setPhase('WORD_SOLVED');
        setWordsSolved((prev) => prev + 1);
        const pts = Math.max(10, 30 - hintsUsed * 5);
        onPlaySfx('match');
        onAwardTeam(activeTeamIndex, pts, `Spelled "${targetPhrase}"!`, true);
        onTriggerConfetti('match');
        if (currentCard?.speakText) onSpeakText(currentCard.speakText);
      } else {
        setWrongShake(true);
        onPlaySfx('mismatch');
        if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = window.setTimeout(() => setWrongShake(false), 600);
      }
    },
    [
      activeTeamIndex,
      currentCard?.speakText,
      hintsUsed,
      onAwardTeam,
      onPlaySfx,
      onSpeakText,
      onTriggerConfetti,
      targetChars.letterSlots,
      targetPhrase,
      tileById,
    ]
  );

  const handleTapTrayTile = (tile: LetterTile) => {
    if (phase !== 'PLAYING' || placedSet.has(tile.id)) return;
    const firstEmptyIdx = placedTileIds.findIndex((id) => id === null);
    if (firstEmptyIdx === -1) return;

    const next = [...placedTileIds];
    next[firstEmptyIdx] = tile.id;
    setPlacedTileIds(next);
    onPlaySfx('tick');
    checkSolved(next);
  };

  const handleTapPlacedSlot = (slotIdx: number) => {
    if (phase !== 'PLAYING' || !placedTileIds[slotIdx]) return;
    const next = [...placedTileIds];
    next[slotIdx] = null;
    setPlacedTileIds(next);
    onPlaySfx('flip');
  };

  const handleHint = () => {
    if (phase !== 'PLAYING') return;
    // Find first slot that isn't holding the correct character yet
    const targetIdx = targetChars.letterSlots.findIndex((slot, i) => {
      const placedId = placedTileIds[i];
      const placedChar = placedId ? tileById.get(placedId)?.char : null;
      return placedChar !== slot.char;
    });
    if (targetIdx === -1) return;

    const neededChar = targetChars.letterSlots[targetIdx].char;
    // Pick an unplaced tile matching neededChar, or free a misplaced tile matching neededChar
    let candidate = trayTiles.find((t) => t.char === neededChar && !placedSet.has(t.id));
    const next = [...placedTileIds];

    if (!candidate) {
      const misplacedIdx = next.findIndex((id, i) => {
        if (!id || i === targetIdx) return false;
        const ch = tileById.get(id)?.char;
        return ch === neededChar && targetChars.letterSlots[i]?.char !== neededChar;
      });
      if (misplacedIdx >= 0 && next[misplacedIdx]) {
        candidate = tileById.get(next[misplacedIdx]!) || undefined;
        next[misplacedIdx] = null;
      }
    }

    if (candidate) {
      next[targetIdx] = candidate.id;
      setPlacedTileIds(next);
      setHintsUsed((h) => h + 1);
      onPlaySfx('flip');
      checkSolved(next);
    }
  };

  const handleNextWord = () => {
    if (wordIdx + 1 >= deck.length) {
      setPhase('SUMMARY');
      onPlaySfx('victory');
      onTriggerConfetti('win');
      return;
    }
    const nextIdx = wordIdx + 1;
    setWordIdx(nextIdx);
    setupWord(deck[nextIdx]);
    onPlaySfx('deal');
  };

  if (spellableCards.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900/90 border border-white/15 rounded-3xl p-8 text-center text-white shadow-2xl">
          <AlertCircle size={40} className="mx-auto text-emerald-400 mb-3" />
          <h3 className="text-xl font-black mb-2">No Text Words to Spell</h3>
          <p className="text-sm text-slate-300">
            Add text words to your flashcards to play Spelling Scramble.
          </p>
        </div>
      </div>
    );
  }

  const activeTeam = teams[activeTeamIndex] || teams[0];

  // Build visual word groups for multi-word phrase slots
  let slotCursor = 0;
  const wordGroups: { phraseIdx: number; char: string; slotIdx: number }[][] = [[]];
  targetChars.chars.forEach((ch, phraseIdx) => {
    if (ch === ' ') {
      if (wordGroups[wordGroups.length - 1].length > 0) wordGroups.push([]);
    } else if (/[A-Za-z0-9]/.test(ch)) {
      wordGroups[wordGroups.length - 1].push({
        phraseIdx,
        char: ch.toUpperCase(),
        slotIdx: slotCursor++,
      });
    }
  });

  return (
    <div className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 pb-4 flex flex-col gap-3 min-h-0 overflow-y-auto custom-scrollbar">
      {/* Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#130d2e]/85 backdrop-blur-md border-2 border-amber-300/40 rounded-2xl px-4 py-2.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-black text-sm sm:text-base text-emerald-300">Spelling Scramble</span>
          <span className="text-xs font-bold text-slate-300">
            Word <span className="font-mono text-white">{Math.min(wordIdx + 1, deck.length)}/{deck.length}</span>
            {' · '}
            Spelling Turn: <span className="text-amber-300">{activeTeam?.name}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {phase === 'PLAYING' && (
            <>
              <button
                type="button"
                onClick={handleHint}
                className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer transition"
              >
                <Lightbulb size={14} />
                <span>Hint Letter</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrayTiles((prev) => shuffleArray(prev));
                  onPlaySfx('shuffle');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Shuffle size={13} />
                <span>Shuffle</span>
              </button>
              <button
                type="button"
                onClick={() => setPlacedTileIds(Array(targetChars.letterSlots.length).fill(null))}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold cursor-pointer transition"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  onNextTurn();
                  handleNextWord();
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200 cursor-pointer transition"
              >
                Skip
              </button>
            </>
          )}
        </div>
      </div>

      {phase === 'SUMMARY' ? (
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-xl bg-slate-900/90 border-2 border-emerald-400/70 rounded-3xl p-8 text-center text-white shadow-2xl space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-400 text-slate-950 flex items-center justify-center shadow-lg">
              <Trophy size={34} />
            </div>
            <div>
              <h2 className="text-3xl font-black">Spelling Deck Complete!</h2>
              <p className="text-slate-300 font-bold mt-1">
                Class unscrambled <span className="font-mono text-emerald-300">{wordsSolved}/{deck.length}</span> words!
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  const reshuffled = shuffleArray(spellableCards);
                  setDeck(reshuffled);
                  setWordIdx(0);
                  setWordsSolved(0);
                  setupWord(reshuffled[0]);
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
        <div className="flex-1 flex flex-col items-center justify-center gap-5 py-2">
          {/* Clue Card (Picture + Optional Back Clue + Audio Button) */}
          <div className="w-full max-w-3xl bg-white rounded-[1.75rem] p-5 sm:p-6 shadow-[0_14px_32px_rgba(15,23,42,0.45)] border-4 border-b-[9px] border-indigo-300 border-b-indigo-500 flex flex-col sm:flex-row items-center justify-center gap-5 text-slate-900">
            {currentCard?.displayMedia && (
              <div className="w-28 h-28 sm:w-36 sm:h-36 flex items-center justify-center shrink-0">
                <FlashcardMediaThumb
                  media={currentCard.displayMedia}
                  alt="Word clue picture"
                  className="w-full h-full object-contain rounded-2xl"
                />
              </div>
            )}

            <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
              <span className="text-xs font-black uppercase tracking-widest text-emerald-700">
                Unscramble the Word ({targetChars.letterSlots.length} Letters)
              </span>
              {currentCard?.clueText && (
                <p className="text-xl sm:text-2xl font-black text-slate-800 leading-snug">
                  Clue: {currentCard.clueText}
                </p>
              )}
              <button
                type="button"
                onClick={() => currentCard?.speakText && onSpeakText(currentCard.speakText)}
                className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center gap-2 shadow cursor-pointer transition"
              >
                <Volume2 size={18} />
                <span>Hear Word</span>
              </button>
            </div>
          </div>

          {/* Answer Letter Slots (supports single words + multi-word phrases) */}
          <div
            className={`w-full max-w-4xl flex flex-wrap items-center justify-center gap-x-6 gap-y-3 px-2 ${
              wrongShake ? 'animate-bounce' : ''
            }`}
          >
            {wordGroups.map((group, gIdx) => (
              <div key={`wg_${gIdx}`} className="flex flex-wrap items-center justify-center gap-2">
                {group.map((slot) => {
                  const placedId = placedTileIds[slot.slotIdx];
                  const tile = placedId ? tileById.get(placedId) : null;
                  return (
                    <button
                      key={`slot_${slot.slotIdx}`}
                      type="button"
                      disabled={!tile || phase !== 'PLAYING'}
                      onClick={() => handleTapPlacedSlot(slot.slotIdx)}
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl font-mono font-black text-2xl sm:text-3xl flex items-center justify-center border-2 border-b-[6px] transition-all ${
                        phase === 'WORD_SOLVED'
                          ? 'bg-emerald-400 border-emerald-200 border-b-emerald-600 text-slate-950 scale-105 shadow-lg'
                          : wrongShake && tile
                          ? 'bg-rose-500 border-rose-300 border-b-rose-700 text-white'
                          : tile
                          ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-400 border-yellow-100 border-b-amber-600 text-slate-950 shadow-md cursor-pointer hover:brightness-105'
                          : 'bg-[#130d2e]/80 border-amber-300/45 text-amber-200/35 border-dashed'
                      }`}
                    >
                      {tile ? tile.char : '_'}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Solved Banner OR Scrambled Letter Tile Tray */}
          {phase === 'WORD_SOLVED' ? (
            <div className="w-full max-w-xl bg-emerald-950/90 border-2 border-emerald-400 rounded-3xl px-6 py-5 text-white flex flex-wrap items-center justify-between gap-4 shadow-2xl">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0">
                  <Check size={28} strokeWidth={3} />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-300">
                    Correct Spelling!
                  </p>
                  <p className="text-2xl font-black">{targetPhrase}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleNextWord}
                className="px-6 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center gap-2 shadow-lg cursor-pointer transition"
              >
                <span>{wordIdx + 1 >= deck.length ? 'Finish Set' : 'Next Word'}</span>
                <ArrowRight size={18} />
              </button>
            </div>
          ) : (
            <div className="w-full max-w-4xl bg-[#130d2e]/85 border-2 border-amber-300/45 rounded-3xl p-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
              {trayTiles.map((tile) => {
                const isUsed = placedSet.has(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={isUsed}
                    onClick={() => handleTapTrayTile(tile)}
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl font-mono font-black text-2xl sm:text-3xl flex items-center justify-center border-3 border-b-[7px] transition-all duration-150 ${
                      isUsed
                        ? 'bg-slate-900/40 border-slate-700/60 text-slate-600 opacity-30 scale-90 cursor-default'
                        : 'bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 hover:brightness-110 border-amber-300/95 border-b-amber-500/95 text-white drop-shadow shadow-[0_8px_18px_rgba(30,27,75,0.55)] hover:-translate-y-0.5 active:translate-y-0.5 cursor-pointer'
                    }`}
                  >
                    {tile.char}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
