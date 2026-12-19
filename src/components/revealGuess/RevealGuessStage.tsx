import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  Eye,
  EyeOff,
  Flag,
  Flashlight,
  Grid,
  Hand,
  Layers,
  LayoutGrid,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Sparkles,
  Sunrise,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import londonSunsetBackdropImg from '../../assets/images/london_sunset_backdrop_1797190622761.jpg';
import {
  FLASHCARD_GAME_MODES,
  FlashcardMediaThumb,
  FlashcardPlayMode,
  NormalizedFlashcard,
  shuffleArray,
} from '../flashcardGames/flashcardGameUtils';
import { Sumo3DCharacter, SumoAnimPreset } from '../Sumo3DCharacter';
import { TeamScoreboard } from '../whatsMissing/TeamScoreboard';
import { ResultsScreen } from '../whatsMissing/ResultsScreen';
import { TimerMusicHandle, TimerMusicPlayer } from '../whatsMissing/TimerMusicPlayer';
import { playWhatsMissingSfx, WhatsMissingSfxKind } from '../whatsMissing/whatsMissingAudio';
import {
  WHATS_MISSING_THEME_OPTIONS,
  WhatsMissingTeam,
  WhatsMissingThemeId,
} from '../whatsMissing/types';

type RevealMode = 'spotlight' | 'tiles';
type RevealStagePhase = 'PEELING' | 'REVEALED' | 'FEEDBACK' | 'RESULTS';
type SweepSpeed = 'slow' | 'normal' | 'fast';

// Both Manual and Auto modes ALWAYS start in the top-right corner so the center answer is never shown directly
const TOP_RIGHT_SPOTLIGHT = { x: 90, y: 12 } as const;

const DANCE_MOVES: Array<{ anim: SumoAnimPreset; quip: string }> = [
  { anim: 'dance_04', quip: 'Guess the card!' },
  { anim: 'dance_05', quip: 'Pick a number!' },
];

const HAPPY_MOVES: Array<{ anim: SumoAnimPreset; quip: string }> = [
  { anim: 'cheer', quip: 'Yay! Correct!' },
  { anim: 'laugh', quip: 'Woohoo! Great job!' },
  { anim: 'clap', quip: 'Awesome! You got it!' },
  { anim: 'heart_pose', quip: 'Hooray! Brilliant!' },
];

const SAD_MOVES: Array<{ anim: SumoAnimPreset; quip: string }> = [
  { anim: 'sob', quip: 'Aww... so close!' },
  { anim: 'defeat', quip: 'Oh no! Next time!' },
  { anim: 'complain', quip: 'Oops! Try again!' },
];

export interface RevealGuessStageProps {
  cards: NormalizedFlashcard[];
  initialTotalRounds?: number;
  topic: string;
  teams: WhatsMissingTeam[];
  activeTeamIndex: number;
  theme: WhatsMissingThemeId;
  themeStageNode: React.ReactNode;
  soundEnabled: boolean;
  soundVolume: number;
  onChangeTheme: (theme: WhatsMissingThemeId) => void;
  onSelectTeam: (index: number) => void;
  onAwardTeam: (teamIndex: number, points: number, label?: string) => void;
  onNextTurn: () => void;
  onResetScores: () => void;
  onBackToLobby: () => void;
  onSwitchMode: (mode: FlashcardPlayMode) => void;
  onSpeakText: (text: string, rate?: number) => void;
  onPlaySfx: (type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick') => void;
  onChangeSoundVolume: (vol: number) => void;
  onToggleSoundMute: () => void;
  onTriggerConfetti: (mode: 'match' | 'win') => void;
  forceShowResults?: boolean;
  onClearForceResults?: () => void;
}

function buildRoundDeck(cards: NormalizedFlashcard[], totalRounds: number): NormalizedFlashcard[] {
  if (cards.length === 0) return [];
  const result: NormalizedFlashcard[] = [];
  let lastId: string | null = null;
  while (result.length < totalRounds) {
    let batch = shuffleArray(cards);
    if (batch.length > 1 && lastId && batch[0].id === lastId) {
      batch = [...batch.slice(1), batch[0]];
    }
    for (const card of batch) {
      if (result.length >= totalRounds) break;
      result.push(card);
      lastId = card.id;
    }
  }
  return result;
}

function RevealGuessModeSelector({
  activeMode,
  onSwitchMode,
}: {
  activeMode: FlashcardPlayMode;
  onSwitchMode: (mode: FlashcardPlayMode) => void;
}) {
  const tabs: Array<{
    id: FlashcardPlayMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'flip', label: 'Classic Flip', icon: <Box className="w-4 h-4 shrink-0" /> },
    { id: 'memory', label: 'Memory Grid', icon: <LayoutGrid className="w-4 h-4 shrink-0" /> },
    { id: 'reveal-guess', label: 'Reveal & Guess', icon: <Flashlight className="w-4 h-4 shrink-0" /> },
  ];

  return (
    <nav
      aria-label="Game modes"
      className="flex items-center gap-1 p-1 rounded-full bg-[#101B58]/85 border border-indigo-400/35 backdrop-blur-md shadow-[0_6px_20px_rgba(8,10,45,0.45)]"
    >
      {tabs.map((tab) => {
        const isActive = activeMode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSwitchMode(tab.id)}
            className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer font-['Nunito',sans-serif] ${
              isActive
                ? 'bg-gradient-to-b from-[#FFC400] via-[#FFB000] to-[#FF7A00] text-white border border-[#FFE57F] shadow-[0_0_16px_rgba(255,196,0,0.65)]'
                : 'text-indigo-100/90 hover:text-white hover:bg-white/10'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function RevealGuessStage({
  cards,
  initialTotalRounds = 10,
  teams,
  activeTeamIndex,
  theme,
  themeStageNode,
  soundEnabled,
  soundVolume,
  onChangeTheme,
  onSelectTeam,
  onAwardTeam,
  onNextTurn,
  onResetScores,
  onBackToLobby,
  onSwitchMode,
  onSpeakText,
  onChangeSoundVolume,
  onToggleSoundMute,
  onTriggerConfetti,
  forceShowResults = false,
  onClearForceResults,
}: RevealGuessStageProps) {
  const [totalRounds, setTotalRounds] = useState<number>(initialTotalRounds);
  const [pointsPerCorrect, setPointsPerCorrect] = useState<number>(1);
  const [roundDeck, setRoundDeck] = useState<NormalizedFlashcard[]>(() =>
    buildRoundDeck(cards, initialTotalRounds)
  );
  const [roundIndex, setRoundIndex] = useState<number>(0);

  const [revealMode, setRevealMode] = useState<RevealMode>('spotlight');
  const [gridDim, setGridDim] = useState<3 | 4>(3);
  const [beamSize, setBeamSize] = useState<'S' | 'M' | 'L'>('M');
  const [autoSpotlight, setAutoSpotlight] = useState<boolean>(true);
  const [sweepSpeed, setSweepSpeed] = useState<SweepSpeed>('normal');
  const [hideWordUntilReveal, setHideWordUntilReveal] = useState<boolean>(true);

  const [peeledTiles, setPeeledTiles] = useState<number[]>([]);
  const [phase, setPhase] = useState<RevealStagePhase>('PEELING');
  const [feedbackSuccess, setFeedbackSuccess] = useState<boolean>(true);
  const [feedbackTeamName, setFeedbackTeamName] = useState<string>('');
  const [roundsWon, setRoundsWon] = useState<number>(0);
  const [endedEarly, setEndedEarly] = useState<boolean>(false);
  const [scorePopup, setScorePopup] = useState<{
    key: number;
    teamIdx: number;
    points: number;
  } | null>(null);

  // Hamster English live animation state (matching What's Missing Mascots)
  const [danceIndex, setDanceIndex] = useState<number>(0);
  const [feedbackAnim, setFeedbackAnim] = useState<SumoAnimPreset>('cheer');
  const [feedbackQuip, setFeedbackQuip] = useState<string>('');
  const feedbackPickRef = useRef<number>(0);

  // Spotlight always initializes cleanly in the top-right corner
  const [spotlightPos, setSpotlightPos] = useState<{ x: number; y: number }>({
    x: TOP_RIGHT_SPOTLIGHT.x,
    y: TOP_RIGHT_SPOTLIGHT.y,
  });
  const [isDraggingLens, setIsDraggingLens] = useState<boolean>(false);

  // Header popovers
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  // Geometry refs & music handle
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hamsterBoxRef = useRef<HTMLDivElement | null>(null);
  const musicRef = useRef<TimerMusicHandle | null>(null);
  const sweepPhaseRef = useRef<number>(0);
  const advanceTimerRef = useRef<number | null>(null);
  const teamsRef = useRef(teams);
  teamsRef.current = teams;

  const [sceneMetrics, setSceneMetrics] = useState<{
    sceneW: number;
    sceneH: number;
    boardLeft: number;
    boardTop: number;
    boardW: number;
    boardH: number;
    hamsterLeft: number;
    hamsterTop: number;
    hamsterW: number;
    hamsterH: number;
  }>({
    sceneW: 1120,
    sceneH: 420,
    boardLeft: 230,
    boardTop: 10,
    boardW: 878,
    boardH: 400,
    hamsterLeft: 10,
    hamsterTop: 150,
    hamsterW: 210,
    hamsterH: 230,
  });

  // Exact same Web Audio SFX synthesizer as What's Missing?
  const playSfx = useCallback(
    (kind: WhatsMissingSfxKind) => {
      playWhatsMissingSfx(kind, soundEnabled, soundVolume);
    },
    [soundEnabled, soundVolume]
  );

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAdvanceTimer();
  }, [clearAdvanceTimer]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    setTotalRounds(initialTotalRounds);
  }, [initialTotalRounds]);

  // Cycle Hamster English dance moves in Tile Peel mode (matching What's Missing)
  useEffect(() => {
    if (revealMode !== 'tiles' || phase !== 'PEELING') return;
    const id = window.setInterval(() => {
      setDanceIndex((prev) => (prev + 1) % DANCE_MOVES.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [revealMode, phase]);

  // Reset spotlight cleanly to top-right corner
  const resetSpotlightToTopRight = useCallback(() => {
    sweepPhaseRef.current = 0;
    setIsDraggingLens(false);
    setSpotlightPos({ x: TOP_RIGHT_SPOTLIGHT.x, y: TOP_RIGHT_SPOTLIGHT.y });
  }, []);

  // Re-build deck whenever cards or totalRounds change
  useEffect(() => {
    clearAdvanceTimer();
    setRoundDeck(buildRoundDeck(cards, totalRounds));
    setRoundIndex(0);
    setPeeledTiles([]);
    setPhase('PEELING');
    setRoundsWon(0);
    setEndedEarly(false);
    setHideWordUntilReveal(true);
    resetSpotlightToTopRight();
    playSfx('deal');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, totalRounds]);

  useEffect(() => {
    if (forceShowResults && phase !== 'RESULTS') {
      clearAdvanceTimer();
      musicRef.current?.stop();
      setPhase('RESULTS');
      playSfx('victory');
    }
  }, [forceShowResults, phase, clearAdvanceTimer, playSfx]);

  // Measure scene + board + hamster container so Hamster English's paw grips the torch cleanly at every viewport size
  useEffect(() => {
    const sceneEl = sceneRef.current;
    const boardEl = stageRef.current;
    if (!sceneEl || !boardEl) return;

    const measure = () => {
      const sRect = sceneEl.getBoundingClientRect();
      const bRect = boardEl.getBoundingClientRect();
      const hRect = hamsterBoxRef.current?.getBoundingClientRect();
      if (sRect.width <= 0 || bRect.width <= 0) return;

      setSceneMetrics({
        sceneW: sRect.width,
        sceneH: sRect.height,
        boardLeft: bRect.left - sRect.left,
        boardTop: bRect.top - sRect.top,
        boardW: bRect.width,
        boardH: bRect.height,
        hamsterLeft: hRect ? hRect.left - sRect.left : 10,
        hamsterTop: hRect ? hRect.top - sRect.top : Math.max(0, sRect.height - 230),
        hamsterW: hRect ? hRect.width : 210,
        hamsterH: hRect ? hRect.height : 230,
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sceneEl);
    ro.observe(boardEl);
    if (hamsterBoxRef.current) ro.observe(hamsterBoxRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [revealMode, phase]);

  // Smooth 60fps Automatic Spotlight Sweep:
  // ALWAYS starts at exact top-right (90, 12), glides along the outer right & bottom edges first,
  // and gradually weaves inward so it NEVER shows the center answer directly on round start!
  useEffect(() => {
    if (
      revealMode !== 'spotlight' ||
      phase !== 'PEELING' ||
      !autoSpotlight ||
      isDraggingLens
    ) {
      return;
    }

    const speedMul = sweepSpeed === 'slow' ? 0.56 : sweepSpeed === 'fast' ? 1.5 : 0.96;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      sweepPhaseRef.current += dt * speedMul;

      const t = sweepPhaseRef.current;
      // At t = 0: cos(0) = 1 & smoothRamp = 0 => exact (90, 12) top-right corner!
      const innerRamp = Math.min(1, Math.max(0, (t - 2.4) / 3.4));
      const smoothRamp = innerRamp * innerRamp * (3 - 2 * innerRamp);
      const xBase = 50 + 40 * Math.cos(t * 0.52);
      const yBase = 50 - 38 * Math.cos(t * 1.08);
      const xInward = Math.sin(t * 1.38) * 16 * smoothRamp;
      const yInward = Math.sin(t * 0.92) * 14 * smoothRamp;

      setSpotlightPos({
        x: Math.max(10, Math.min(90, xBase - xInward)),
        y: Math.max(10, Math.min(90, yBase + yInward)),
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [revealMode, phase, autoSpotlight, isDraggingLens, sweepSpeed]);

  const currentCard = roundDeck[roundIndex];
  const roundNum = roundIndex + 1;
  const totalTiles = gridDim * gridDim;
  const activeTeam = teams[activeTeamIndex] || teams[0];

  const announceWinningTeam = useCallback(
    (teamList: WhatsMissingTeam[]) => {
      if (!teamList || teamList.length === 0) return;
      const sorted = [...teamList].sort((a, b) => b.score - a.score);
      const topScore = sorted[0]?.score ?? 0;
      const winners = sorted.filter((t) => t.score === topScore);
      const isTie = teamList.length >= 2 && winners.length > 1;

      let announcement = '';
      if (teamList.length === 1) {
        announcement = `Game over! Great job ${teamList[0].name}! Final score: ${topScore} ${
          topScore === 1 ? 'point' : 'points'
        }!`;
      } else if (isTie && topScore === 0) {
        announcement = 'Game over! Great practice round, everyone!';
      } else if (isTie) {
        announcement = `Game over! It's a tie between ${winners
          .map((w) => w.name)
          .join(' and ')} with ${topScore} ${topScore === 1 ? 'point' : 'points'}!`;
      } else {
        announcement = `Congratulations! ${winners[0].name} wins with ${topScore} ${
          topScore === 1 ? 'point' : 'points'
        }!`;
      }
      onSpeakText(announcement, 0.96);
    },
    [onSpeakText]
  );

  const handleEndGameEarly = useCallback(() => {
    clearAdvanceTimer();
    musicRef.current?.stop();
    setEndedEarly(true);
    setPhase('RESULTS');
    playSfx('victory');
    onTriggerConfetti('win');
    announceWinningTeam(teamsRef.current);
  }, [clearAdvanceTimer, playSfx, onTriggerConfetti, announceWinningTeam]);

  const handleAdvanceRound = useCallback(() => {
    clearAdvanceTimer();
    if (roundIndex + 1 >= totalRounds) {
      musicRef.current?.stop();
      setEndedEarly(false);
      setPhase('RESULTS');
      playSfx('victory');
      onTriggerConfetti('win');
      announceWinningTeam(teamsRef.current);
      return;
    }
    setRoundIndex((prev) => prev + 1);
    setPeeledTiles([]);
    setPhase('PEELING');
    setHideWordUntilReveal(true);
    resetSpotlightToTopRight();
    playSfx('deal');
    musicRef.current?.play();
  }, [
    clearAdvanceTimer,
    roundIndex,
    totalRounds,
    playSfx,
    onTriggerConfetti,
    announceWinningTeam,
    resetSpotlightToTopRight,
  ]);

  const handleRestartMatch = useCallback(() => {
    clearAdvanceTimer();
    onClearForceResults?.();
    onResetScores();
    setRoundDeck(buildRoundDeck(cards, totalRounds));
    setRoundIndex(0);
    setPeeledTiles([]);
    setRoundsWon(0);
    setEndedEarly(false);
    setHideWordUntilReveal(true);
    setPhase('PEELING');
    resetSpotlightToTopRight();
    playSfx('deal');
    musicRef.current?.stop();
    window.setTimeout(() => {
      musicRef.current?.play();
    }, 60);
  }, [
    clearAdvanceTimer,
    onClearForceResults,
    onResetScores,
    cards,
    totalRounds,
    resetSpotlightToTopRight,
    playSfx,
  ]);

  const handlePeelTile = (idx: number) => {
    if (phase !== 'PEELING' || peeledTiles.includes(idx)) return;
    const next = [...peeledTiles, idx];
    setPeeledTiles(next);
    playSfx('flip');
    if (next.length >= totalTiles) {
      musicRef.current?.pause();
      setPhase('REVEALED');
      playSfx('revealFlip');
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

  const handleRevealFullCard = () => {
    if (phase !== 'PEELING') return;
    musicRef.current?.pause();
    setPeeledTiles(Array.from({ length: totalTiles }, (_, i) => i));
    setPhase('REVEALED');
    playSfx('revealFlip');
    if (currentCard?.speakText) onSpeakText(currentCard.speakText);
  };

  const handleTeacherCorrect = () => {
    if (phase !== 'PEELING' && phase !== 'REVEALED') return;
    clearAdvanceTimer();
    musicRef.current?.pause();
    const awardedIdx = activeTeamIndex;
    const awardedTeam = teams[awardedIdx] || teams[0];
    const move = HAPPY_MOVES[feedbackPickRef.current % HAPPY_MOVES.length];
    feedbackPickRef.current += 1;

    setPeeledTiles(Array.from({ length: totalTiles }, (_, i) => i));
    setFeedbackSuccess(true);
    setFeedbackAnim(move.anim);
    setFeedbackQuip(move.quip);
    setFeedbackTeamName(awardedTeam?.name || 'Team');
    setPhase('FEEDBACK');
    setRoundsWon((w) => w + 1);
    setScorePopup({ key: Date.now(), teamIdx: awardedIdx, points: pointsPerCorrect });
    playSfx('correct');
    onTriggerConfetti('match');
    onAwardTeam(awardedIdx, pointsPerCorrect, currentCard?.displayWord || 'Correct!');
    if (phase === 'PEELING' && currentCard?.speakText) {
      onSpeakText(currentCard.speakText);
    }
    advanceTimerRef.current = window.setTimeout(() => {
      handleAdvanceRound();
    }, 2200);
  };

  const handleTeacherIncorrect = () => {
    if (phase !== 'PEELING' && phase !== 'REVEALED') return;
    clearAdvanceTimer();
    musicRef.current?.pause();
    const move = SAD_MOVES[feedbackPickRef.current % SAD_MOVES.length];
    feedbackPickRef.current += 1;

    setPeeledTiles(Array.from({ length: totalTiles }, (_, i) => i));
    setFeedbackSuccess(false);
    setFeedbackAnim(move.anim);
    setFeedbackQuip(move.quip);
    setFeedbackTeamName(activeTeam?.name || 'Team');
    setPhase('FEEDBACK');
    playSfx('wrong');
    onNextTurn();
    if (phase === 'PEELING' && currentCard?.speakText) {
      onSpeakText(currentCard.speakText);
    }
    advanceTimerRef.current = window.setTimeout(() => {
      handleAdvanceRound();
    }, 2200);
  };

  const updateSpotlightFromPointer = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(6, Math.min(94, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(6, Math.min(94, ((clientY - rect.top) / rect.height) * 100));
    setSpotlightPos({ x, y });
  };

  const handleSelectAuto = () => {
    setAutoSpotlight(true);
    resetSpotlightToTopRight();
    playSfx('tap');
  };

  const handleSelectManual = () => {
    setAutoSpotlight(false);
    resetSpotlightToTopRight();
    playSfx('tap');
  };

  const handleTapHamster = () => {
    if (phase === 'FEEDBACK') return;
    setDanceIndex((prev) => (prev + 1) % DANCE_MOVES.length);
    playSfx('funny');
  };

  const beamRadiusPx = beamSize === 'S' ? 72 : beamSize === 'M' ? 106 : 142;

  // Pixel-accurate geometry anchoring the torch directly inside Hamster English's outstretched paw
  const flashlightGeom = useMemo(() => {
    const {
      boardLeft,
      boardTop,
      boardW,
      boardH,
      hamsterLeft,
      hamsterTop,
      hamsterW,
      hamsterH,
    } = sceneMetrics;

    // Anchor shoulder & paw directly to the live 3D Hamster English full-body mascot container
    const shoulderX = hamsterLeft + hamsterW * 0.51;
    const shoulderY = hamsterTop + hamsterH * 0.62;

    const pawX = hamsterLeft + hamsterW * 0.63;
    const pawY = hamsterTop + hamsterH * 0.6;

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

    const px = -uy;
    const py = ux;

    const rLens = 13;
    const rSpot = beamRadiusPx * 0.92;
    const rCoreLens = 5.5;
    const rCoreSpot = beamRadiusPx * 0.44;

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
      shoulderX,
      shoulderY,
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

  const currentThemeObj =
    WHATS_MISSING_THEME_OPTIONS.find((t) => t.id === theme) || WHATS_MISSING_THEME_OPTIONS[0];
  const isAudioOn = soundEnabled && soundVolume > 0;

  const toggleFullscreen = () => {
    const el = document.getElementById('flashcard-game-container') || document.documentElement;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  if (!currentCard && phase !== 'RESULTS') {
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#24105B] text-white p-6 text-center">
        <h2 className="font-['Fredoka',sans-serif] text-3xl font-bold text-[#FFC400] mb-2">
          Add flashcards to play Reveal &amp; Guess!
        </h2>
        <button
          type="button"
          onClick={onBackToLobby}
          className="mt-4 px-6 py-3 rounded-2xl bg-gradient-to-b from-[#FFE359] to-[#FF9500] text-[#101B58] font-['Fredoka',sans-serif] font-bold text-lg shadow-lg cursor-pointer"
        >
          Back to Lobby
        </button>
      </div>
    );
  }

  const isSpotlightHidden = revealMode === 'spotlight' && phase === 'PEELING';
  const showWordOnCard =
    phase !== 'PEELING' || !currentCard?.displayMedia || !hideWordUntilReveal;

  const spotlightMaskCss = `radial-gradient(circle ${beamRadiusPx}px at ${spotlightPos.x}% ${spotlightPos.y}%, #000 0%, #000 58%, rgba(0,0,0,0.52) 80%, transparent 100%)`;

  const currentDance = DANCE_MOVES[danceIndex % DANCE_MOVES.length];
  const hamsterAnim: SumoAnimPreset =
    phase === 'FEEDBACK'
      ? feedbackAnim
      : phase === 'REVEALED'
      ? 'clap'
      : revealMode === 'tiles'
      ? currentDance.anim
      : 'standing_relax';

  const hamsterSpeech =
    phase === 'FEEDBACK'
      ? feedbackQuip || (feedbackSuccess ? 'Yay! Correct!' : 'Aww... so close!')
      : phase === 'REVEALED'
      ? 'Ta-da!'
      : revealMode === 'tiles'
      ? currentDance.quip
      : 'Look closely!';

  const shouldPlayBackgroundMusic = phase === 'PEELING';

  return (
    <div className="relative w-full h-dvh max-h-dvh flex flex-col justify-between overflow-hidden select-none bg-[#24105B]">
      {/* FULL-SCREEN LONDON SUNSET OR SELECTED STAGE BACKDROP (Matching What's Missing?) */}
      {theme === 'london' ? (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <img
            src={londonSunsetBackdropImg}
            alt="London Sunset classroom backdrop"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#24105B]/48 via-[#1B104E]/28 to-[#170B44]/62" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          {themeStageNode}
          <div className="absolute inset-0 bg-[#101B58]/35" />
        </div>
      )}

      {/* SAME YOUTUBE / THINK BACKGROUND MUSIC AS WHAT'S MISSING? */}
      <TimerMusicPlayer
        ref={musicRef}
        shouldPlay={shouldPlayBackgroundMusic}
        soundEnabled={soundEnabled}
        soundVolume={soundVolume}
      />

      {/* TOP NAVIGATION BAR (Compact Fit-to-Screen) */}
      <header className="relative z-40 w-full px-3 sm:px-6 pt-2 pb-0.5 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={onBackToLobby}
          className="px-3.5 sm:px-4 py-1.5 rounded-full bg-[#101B58]/85 hover:bg-[#192978] border border-indigo-400/40 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 backdrop-blur-md shadow-[0_6px_18px_rgba(8,10,45,0.45)] transition cursor-pointer whitespace-nowrap shrink-0 font-['Nunito',sans-serif]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span>Lobby</span>
        </button>

        <div className="hidden md:flex justify-center">
          <RevealGuessModeSelector activeMode="reveal-guess" onSwitchMode={onSwitchMode} />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Theme Dropdown */}
          <div ref={themeMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setShowThemeMenu((v) => !v);
                setShowSettings(false);
              }}
              className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#101B58]/85 hover:bg-[#192978] border border-indigo-400/40 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 backdrop-blur-md shadow-[0_6px_18px_rgba(8,10,45,0.45)] transition cursor-pointer whitespace-nowrap font-['Nunito',sans-serif]"
            >
              <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#FFC400] via-orange-500 to-purple-700 flex items-center justify-center shrink-0">
                <Sunrise className="w-3.5 h-3.5 text-white" />
              </span>
              <span>{currentThemeObj.label}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-indigo-200 transition-transform ${
                  showThemeMenu ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showThemeMenu && (
              <div className="absolute right-0 top-full mt-2 w-48 rounded-2xl bg-[#101B58]/95 border-2 border-[#54BFFF]/50 backdrop-blur-xl shadow-2xl p-1.5 z-50 space-y-1">
                {WHATS_MISSING_THEME_OPTIONS.map((opt) => {
                  const selected = opt.id === theme;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeTheme(opt.id);
                        setShowThemeMenu(false);
                      }}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs sm:text-sm font-bold flex items-center justify-between transition cursor-pointer ${
                        selected
                          ? 'bg-gradient-to-r from-[#FFC400] to-[#FF9500] text-[#101B58]'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {selected && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Settings Gear Popover */}
          <div ref={settingsRef} className="relative">
            <button
              type="button"
              aria-label="Game Settings"
              title="Game Settings"
              onClick={() => {
                setShowSettings((v) => !v);
                setShowThemeMenu(false);
              }}
              className={`w-9 h-9 rounded-full border flex items-center justify-center backdrop-blur-md shadow-[0_6px_18px_rgba(8,10,45,0.45)] transition cursor-pointer ${
                showSettings
                  ? 'bg-[#FFC400] border-white text-[#101B58]'
                  : 'bg-[#101B58]/85 hover:bg-[#192978] border-indigo-400/40 text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            {showSettings && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-3xl bg-[#140E3B]/96 border-2 border-[#54BFFF]/60 backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-4 z-50 text-white space-y-3.5 max-h-[82vh] overflow-y-auto custom-scrollbar"
              >
                <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#FFC400]" />
                    <h3 className="font-['Fredoka',sans-serif] text-base font-bold text-white">
                      Game Settings
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      title="Toggle Fullscreen"
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-indigo-100 cursor-pointer transition"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleRestartMatch();
                        setShowSettings(false);
                      }}
                      title="Restart Game"
                      className="px-2.5 py-1 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer transition"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Total Rounds */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[#CBD5FF]">Total Rounds</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[5, 10, 15, 20].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setTotalRounds(r)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition ${
                          totalRounds === r
                            ? 'bg-[#E91E91] text-white border border-pink-300 shadow'
                            : 'bg-[#101B58] border border-white/15 text-white hover:bg-white/15'
                        }`}
                      >
                        {r} Rounds
                      </button>
                    ))}
                  </div>
                </div>

                {/* Points per Answer */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[#CBD5FF]">Points / Answer</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 10, 25].map((pts) => (
                      <button
                        key={pts}
                        type="button"
                        onClick={() => setPointsPerCorrect(pts)}
                        className={`py-1.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition ${
                          pointsPerCorrect === pts
                            ? 'bg-emerald-400 text-slate-950 shadow'
                            : 'bg-[#101B58] border border-white/15 text-white hover:bg-white/15'
                        }`}
                      >
                        +{pts}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sound Volume */}
                <div className="space-y-1.5 pt-1 border-t border-white/15">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#CBD5FF]">Sound &amp; Music</span>
                    <span className="text-[#FFC400] tabular-nums">
                      {!soundEnabled || soundVolume === 0 ? 'Muted' : `${soundVolume}%`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleSoundMute}
                      className="w-8 h-8 rounded-lg bg-[#101B58] border border-white/20 flex items-center justify-center cursor-pointer"
                    >
                      {!soundEnabled || soundVolume === 0 ? (
                        <VolumeX className="w-4 h-4 text-rose-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#FFC400]" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={!soundEnabled ? 0 : soundVolume}
                      onChange={(e) => onChangeSoundVolume(Number(e.target.value))}
                      className="flex-1 h-2 rounded-full accent-[#FFC400] cursor-pointer"
                    />
                  </div>
                </div>

                {/* Quick Switch to Other Flashcard Games */}
                <div className="space-y-1.5 pt-1 border-t border-white/15">
                  <span className="text-xs font-bold text-[#CBD5FF] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#FFC400]" />
                    <span>More Flashcard Games</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FLASHCARD_GAME_MODES.filter((m) => m.id !== 'reveal-guess').map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setShowSettings(false);
                          onSwitchMode(m.id);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#101B58] hover:bg-[#1a2c85] border border-white/15 text-left text-xs font-bold text-white truncate cursor-pointer transition"
                      >
                        {m.shortTitle}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Mode Tabs */}
      <div className="relative z-30 flex md:hidden justify-center px-3 pt-0.5 shrink-0">
        <RevealGuessModeSelector activeMode="reveal-guess" onSwitchMode={onSwitchMode} />
      </div>

      {/* SINGLE NON-REDUNDANT TEAM SCOREBOARD (Exact What's Missing? Design) */}
      <TeamScoreboard
        teams={teams}
        activeTeamIndex={activeTeamIndex}
        scorePopup={scorePopup}
        onSelectTeam={(idx) => {
          playSfx('tap');
          onSelectTeam(idx);
        }}
      />

      {/* MAIN GAME STAGE OR WINNER RESULTS SCREEN */}
      {phase === 'RESULTS' ? (
        <ResultsScreen
          teams={teams}
          roundsWon={roundsWon}
          roundsPlayed={roundNum}
          totalRounds={totalRounds}
          endedEarly={endedEarly}
          summaryVerb="Revealed"
          summaryLabel="mystery cards"
          onPlayAgain={handleRestartMatch}
          onBackToLobby={onBackToLobby}
          onAnnounceWinner={() => announceWinningTeam(teams)}
        />
      ) : (
        <div className="relative z-20 flex-1 flex flex-col items-center justify-between gap-1.5 sm:gap-2 px-3 sm:px-5 pt-1 pb-2.5 sm:pb-3.5 min-h-0 overflow-hidden">
          {/* ROUND & SPOTLIGHT/TILE CONTROL PILL BAR */}
          <div className="w-full max-w-[1380px] mx-auto shrink-0">
            <div className="w-full rounded-full bg-[#0D1345]/94 border-2 border-[#6E7BFF]/50 px-3.5 sm:px-5 py-1.5 shadow-[0_10px_28px_rgba(12,10,48,0.6)] flex flex-wrap items-center justify-between gap-2">
              {/* Left: Round X / N */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-['Fredoka',sans-serif] text-sm sm:text-base lg:text-lg font-bold text-[#FFE359] whitespace-nowrap">
                  Round{' '}
                  <span className="tabular-nums text-white">
                    {roundNum} / {totalRounds}
                  </span>
                </span>
              </div>

              {/* Center: Mode + Spotlight/Tile Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
                {/* Tile Peel vs Spotlight */}
                <div className="flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => {
                      setRevealMode('tiles');
                      setPeeledTiles([]);
                      playSfx('tap');
                    }}
                    className={`px-2.5 sm:px-3 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      revealMode === 'tiles'
                        ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] text-[#101B58] font-black shadow'
                        : 'text-[#CBD5FF] hover:text-white'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5 shrink-0" />
                    <span>Tile Peel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRevealMode('spotlight');
                      resetSpotlightToTopRight();
                      playSfx('tap');
                    }}
                    className={`px-2.5 sm:px-3 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      revealMode === 'spotlight'
                        ? 'bg-gradient-to-b from-[#38BDF8] to-[#087BFF] text-white font-black shadow'
                        : 'text-[#CBD5FF] hover:text-white'
                    }`}
                  >
                    <Flashlight className="w-3.5 h-3.5 shrink-0" />
                    <span>Spotlight</span>
                  </button>
                </div>

                {revealMode === 'tiles' ? (
                  <div className="flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                    {([3, 4] as const).map((dim) => (
                      <button
                        key={dim}
                        type="button"
                        onClick={() => {
                          setGridDim(dim);
                          setPeeledTiles([]);
                          if (phase !== 'PEELING') setPhase('PEELING');
                          playSfx('tap');
                        }}
                        className={`px-2.5 py-1 rounded-full font-mono transition cursor-pointer whitespace-nowrap ${
                          gridDim === dim
                            ? 'bg-[#FFC400] text-[#101B58] font-black'
                            : 'text-[#CBD5FF] hover:text-white'
                        }`}
                      >
                        {dim}×{dim}
                      </button>
                    ))}
                  </div>
                ) : (
                  <>
                    {/* Auto vs Manual (Both start in Top-Right!) */}
                    <div className="flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                      <button
                        type="button"
                        onClick={handleSelectAuto}
                        className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                          autoSpotlight
                            ? 'bg-emerald-400 text-[#06281E] font-black'
                            : 'text-[#CBD5FF] hover:text-white'
                        }`}
                      >
                        <Play className="w-3 h-3 fill-current shrink-0" />
                        <span>Auto</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSelectManual}
                        className={`px-2.5 py-1 rounded-full flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                          !autoSpotlight
                            ? 'bg-sky-400 text-[#062040] font-black'
                            : 'text-[#CBD5FF] hover:text-white'
                        }`}
                      >
                        <Hand className="w-3 h-3 shrink-0" />
                        <span>Manual</span>
                      </button>
                    </div>

                    {/* Speed (Auto mode only) */}
                    {autoSpotlight && (
                      <div className="hidden sm:flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                        {(['slow', 'normal', 'fast'] as const).map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => setSweepSpeed(sp)}
                            className={`px-2.5 py-1 rounded-full capitalize transition cursor-pointer whitespace-nowrap ${
                              sweepSpeed === sp
                                ? 'bg-[#FFC400] text-[#101B58] font-black'
                                : 'text-[#CBD5FF] hover:text-white'
                            }`}
                          >
                            {sp}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Beam Size */}
                    <div className="flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                      {(['S', 'M', 'L'] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setBeamSize(sz)}
                          className={`px-2.5 py-1 rounded-full transition cursor-pointer whitespace-nowrap ${
                            beamSize === sz
                              ? 'bg-[#FFC400] text-[#101B58] font-black'
                              : 'text-[#CBD5FF] hover:text-white'
                          }`}
                        >
                          Beam {sz}
                        </button>
                      ))}
                    </div>

                    {/* Word Hidden / Show Word Toggle */}
                    {currentCard?.displayMedia && (
                      <button
                        type="button"
                        onClick={() => setHideWordUntilReveal((prev) => !prev)}
                        className={`px-2.5 sm:px-3 py-1 rounded-full border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                          hideWordUntilReveal
                            ? 'bg-[#070B2D] border-[#54BFFF]/40 text-[#CBD5FF] hover:text-white'
                            : 'bg-indigo-500 border-indigo-200 text-white'
                        }`}
                        title={
                          hideWordUntilReveal
                            ? 'Word is hidden until revealed so students guess from the picture'
                            : 'Word is visible inside the spotlight'
                        }
                      >
                        {hideWordUntilReveal ? (
                          <EyeOff className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="hidden lg:inline">
                          {hideWordUntilReveal ? 'Word Hidden' : 'Show Word'}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Right: Sound Toggle + End Game Flag */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleSoundMute}
                  aria-label={isAudioOn ? 'Mute sound and music' : 'Unmute sound and music'}
                  title={isAudioOn ? 'Sound & Music On (Click to Mute)' : 'Muted (Click to Unmute)'}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 flex items-center justify-center cursor-pointer transition shadow-md shrink-0 ${
                    isAudioOn
                      ? 'bg-[#19236B] hover:bg-[#243496] border-[#54BFFF]/80 text-[#FFE359]'
                      : 'bg-[#1B133F] hover:bg-[#291D5E] border-rose-400/60 text-rose-400'
                  }`}
                >
                  {isAudioOn ? (
                    <Volume2 className="w-4 h-4" strokeWidth={2.6} />
                  ) : (
                    <VolumeX className="w-4 h-4" strokeWidth={2.6} />
                  )}
                </button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={handleEndGameEarly}
                  aria-label="End Game and Announce Winner"
                  title="End Game & Announce Winning Team"
                  className="h-8 sm:h-9 px-3 rounded-full bg-gradient-to-b from-[#FF5B7F] via-[#E11D48] to-[#9F1239] hover:brightness-110 border-2 border-[#FDA4AF] text-white font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(225,29,72,0.55)] cursor-pointer transition shrink-0 whitespace-nowrap"
                >
                  <Flag className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white/25 shrink-0" strokeWidth={2.6} />
                  <span className="hidden xl:inline">End</span>
                </motion.button>
              </div>
            </div>
          </div>

          {/* FULL-WIDTH FIT-TO-SCREEN MYSTERY BOARD + LIVE ANIMATED 3D HAMSTER ENGLISH */}
          <div className="flex-1 w-full max-w-[1380px] mx-auto min-h-0 flex flex-col">
            <div
              ref={sceneRef}
              className={`relative flex-1 min-h-0 flex items-stretch overflow-hidden ${
                revealMode === 'spotlight'
                  ? 'rounded-[1.65rem] bg-[#04091b]/95 border-2 border-[#54BFFF]/45 p-2 sm:p-3 gap-2 sm:gap-3 shadow-[0_20px_50px_rgba(2,6,23,0.75)]'
                  : 'rounded-[1.65rem] bg-[#090d2d]/70 border-2 border-[#54BFFF]/35 p-2 sm:p-3 gap-2.5 shadow-[0_20px_50px_rgba(2,6,23,0.65)]'
              }`}
            >
              {/* LEFT SIDE: LIVE 3D ANIMATED HAMSTER ENGLISH HOLDING THE TORCH */}
              <div className="relative w-[155px] sm:w-[215px] lg:w-[250px] shrink-0 flex flex-col items-center justify-end pb-1 select-none min-h-0">
                {/* Ambient Floor Glow Under Hamster */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 w-28 sm:w-44 h-8 rounded-full blur-lg transition-colors duration-300 ${
                    phase === 'FEEDBACK'
                      ? feedbackSuccess
                        ? 'bg-emerald-400/65'
                        : 'bg-rose-500/55'
                      : phase === 'REVEALED'
                      ? 'bg-amber-400/60'
                      : 'bg-sky-400/35'
                  }`}
                />

                {/* Speech Bubble Above Hamster English */}
                <div
                  className={`relative z-20 mb-0.5 px-3 py-1 rounded-2xl border-2 font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold shadow-lg text-center whitespace-nowrap transition-all shrink-0 ${
                    phase === 'FEEDBACK'
                      ? feedbackSuccess
                        ? 'bg-emerald-500 border-emerald-200 text-white scale-105'
                        : 'bg-rose-500 border-rose-200 text-white'
                      : phase === 'REVEALED'
                      ? 'bg-[#FFC400] border-white text-[#101B58]'
                      : 'bg-[#121c4a] border-[#FFC400] text-white'
                  }`}
                >
                  {hamsterSpeech}
                  <span
                    className={`absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-2.5 h-2.5 rotate-45 border-r-2 border-b-2 ${
                      phase === 'FEEDBACK'
                        ? feedbackSuccess
                          ? 'bg-emerald-500 border-emerald-200'
                          : 'bg-rose-500 border-rose-200'
                        : phase === 'REVEALED'
                        ? 'bg-[#FFC400] border-white'
                        : 'bg-[#121c4a] border-[#FFC400]'
                    }`}
                  />
                </div>

                {/* Live WebGL 3D Hamster English (viewMode="mascot" stays constant -> NEVER reloads, ALL animations play live!) */}
                <motion.div
                  ref={hamsterBoxRef}
                  onClick={handleTapHamster}
                  animate={
                    phase === 'FEEDBACK' && feedbackSuccess
                      ? { y: [0, -10, 0, -6, 0], scale: [1, 1.04, 1, 1.02, 1] }
                      : phase === 'FEEDBACK' && !feedbackSuccess
                      ? { y: [0, 5, 4], scale: [1, 0.96, 0.96] }
                      : { y: 0, scale: 1 }
                  }
                  transition={{
                    duration: phase === 'FEEDBACK' && feedbackSuccess ? 0.7 : 0.45,
                    repeat: phase === 'FEEDBACK' && feedbackSuccess ? 2 : 0,
                    ease: 'easeInOut',
                  }}
                  title="Tap Hamster English!"
                  className="relative w-full aspect-[1/1.05] max-h-[min(275px,calc(100%-36px))] flex items-end justify-center cursor-pointer shrink min-h-0"
                >
                  <Sumo3DCharacter
                    character="hamster_english"
                    team="left"
                    size="library"
                    viewMode="mascot"
                    faceSide={isSpotlightHidden}
                    previewAnim={hamsterAnim}
                    isWinner={phase === 'FEEDBACK' && feedbackSuccess}
                    className="w-full h-full"
                  />
                </motion.div>
              </div>

              {/* MAIN MYSTERY BOARD */}
              <div
                ref={stageRef}
                onPointerDown={(e) => {
                  if (revealMode === 'spotlight' && phase === 'PEELING') {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsDraggingLens(true);
                    updateSpotlightFromPointer(e.clientX, e.clientY);
                  }
                }}
                onPointerMove={(e) => {
                  if (revealMode === 'spotlight' && phase === 'PEELING' && isDraggingLens) {
                    updateSpotlightFromPointer(e.clientX, e.clientY);
                  }
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  setIsDraggingLens(false);
                }}
                onPointerCancel={() => setIsDraggingLens(false)}
                className={`relative flex-1 min-w-0 min-h-0 rounded-[1.35rem] border-4 border-b-[8px] shadow-[0_16px_36px_rgba(2,6,23,0.65)] overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6 select-none touch-none transition-colors duration-300 ${
                  isSpotlightHidden
                    ? 'bg-[#020617] border-indigo-400/75 border-b-indigo-600 cursor-grab active:cursor-grabbing'
                    : 'bg-white border-[#54BFFF] border-b-[#087BFF]'
                }`}
              >
                {/* Hidden Flashcard Content Layer (100% Masked Outside Spotlight Beam during PEELING) */}
                <div
                  className={`absolute inset-0 flex flex-col items-center justify-center p-4 sm:p-8 ${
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
                  <div className="flex flex-col items-center justify-center text-center gap-2.5 sm:gap-4 w-full h-full min-h-0">
                    {currentCard?.displayMedia && (
                      <div
                        className={`flex items-center justify-center transition-all duration-300 min-h-0 ${
                          isSpotlightHidden
                            ? // Centered inside a safe inner zone so a top-right beam never clips the answer at start!
                              'w-[45%] max-w-[260px] h-[52%] max-h-[225px]'
                            : 'w-36 h-36 sm:w-48 sm:h-48 lg:w-56 lg:h-56 max-h-[54%]'
                        }`}
                      >
                        <FlashcardMediaThumb
                          media={currentCard.displayMedia}
                          alt={currentCard.displayWord}
                          className="w-full h-full object-contain rounded-2xl"
                        />
                      </div>
                    )}
                    {showWordOnCard && currentCard && (
                      <h2
                        className={`font-['Fredoka',sans-serif] font-bold text-slate-900 tracking-tight leading-tight max-w-[76%] break-words ${
                          isSpotlightHidden
                            ? 'text-2xl sm:text-4xl'
                            : 'text-3xl sm:text-5xl lg:text-6xl'
                        }`}
                      >
                        {currentCard.displayWord}
                      </h2>
                    )}
                    {phase !== 'PEELING' && currentCard?.clueText && (
                      <p className="text-sm sm:text-lg font-bold text-indigo-700">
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
                    } gap-2 p-2.5 bg-[#0f0a26]/45`}
                  >
                    {Array.from({ length: totalTiles }, (_, idx) => {
                      const isPeeled = peeledTiles.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isPeeled}
                          onClick={() => handlePeelTile(idx)}
                          className={`rounded-[1.2rem] p-1.5 flex items-center justify-center transition-all duration-200 ${
                            isPeeled
                              ? 'opacity-0 scale-75 pointer-events-none'
                              : 'bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 hover:brightness-110 border-3 border-b-[6px] border-amber-300/95 border-b-amber-500/95 shadow-[0_8px_18px_rgba(30,27,75,0.55)] cursor-pointer active:scale-95'
                          }`}
                        >
                          <div className="w-full h-full rounded-[0.8rem] border border-amber-200/65 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.28),transparent_58%)] flex items-center justify-center relative overflow-hidden">
                            <span className="absolute top-1.5 left-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                            <span className="absolute top-1.5 right-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                            <span className="absolute bottom-1.5 left-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                            <span className="absolute bottom-1.5 right-1.5 w-2 h-2 rotate-45 bg-amber-300/80 rounded-[1px]" />
                            <span
                              className={`${
                                gridDim === 3
                                  ? 'w-11 h-11 sm:w-14 sm:h-14 text-xl sm:text-3xl'
                                  : 'w-8 h-8 sm:w-11 sm:h-11 text-base sm:text-xl'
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

                {/* Subtle Interactive Hint at Bottom of Dark Board */}
                {isSpotlightHidden && (
                  <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-[#090F2E]/90 border border-[#FFC400]/40 text-[11px] sm:text-xs font-bold text-[#FFE359] whitespace-nowrap">
                    {autoSpotlight
                      ? 'Auto Spotlight · Press & drag anywhere to steer manually'
                      : 'Manual Spotlight · Press & drag to shine Hamster English’s torch'}
                  </div>
                )}
              </div>

              {/* CONTINUOUS VOLUMETRIC LIGHT CONE + TORCH HELD RIGHT IN HAMSTER ENGLISH'S PAW */}
              {isSpotlightHidden && (
                <svg
                  width={sceneMetrics.sceneW}
                  height={sceneMetrics.sceneH}
                  className="pointer-events-none absolute inset-0 z-30 overflow-visible"
                >
                  <defs>
                    <linearGradient
                      id="rgHamsterBeamOuter"
                      gradientUnits="userSpaceOnUse"
                      x1={flashlightGeom.lensX}
                      y1={flashlightGeom.lensY}
                      x2={flashlightGeom.targetX}
                      y2={flashlightGeom.targetY}
                    >
                      <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.64" />
                      <stop offset="35%" stopColor="#fde047" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#fef08a" stopOpacity="0.06" />
                    </linearGradient>

                    <linearGradient
                      id="rgHamsterBeamCore"
                      gradientUnits="userSpaceOnUse"
                      x1={flashlightGeom.lensX}
                      y1={flashlightGeom.lensY}
                      x2={flashlightGeom.targetX}
                      y2={flashlightGeom.targetY}
                    >
                      <stop offset="0%" stopColor="#ffffff" stopOpacity="0.74" />
                      <stop offset="45%" stopColor="#fef9c3" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#fef08a" stopOpacity="0.02" />
                    </linearGradient>

                    <radialGradient id="rgHamsterLensFlare" cx="50%" cy="50%" r="50%">
                      <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
                      <stop offset="45%" stopColor="#fde047" stopOpacity="0.62" />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                    </radialGradient>

                    <radialGradient id="rgSpotRingGlow" cx="50%" cy="50%" r="50%">
                      <stop offset="62%" stopColor="#fef08a" stopOpacity="0" />
                      <stop offset="86%" stopColor="#fde047" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                    </radialGradient>

                    <linearGradient id="rgHamsterFurGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#fde68a" />
                      <stop offset="55%" stopColor="#f6b95f" />
                      <stop offset="100%" stopColor="#d98938" />
                    </linearGradient>

                    <radialGradient id="rgHamsterPawGrad" cx="40%" cy="35%" r="65%">
                      <stop offset="0%" stopColor="#fff3d1" />
                      <stop offset="60%" stopColor="#f8c27a" />
                      <stop offset="100%" stopColor="#df9649" />
                    </radialGradient>
                  </defs>

                  {/* Volumetric Outer & Inner Flashlight Cones */}
                  <path d={flashlightGeom.outerConePath} fill="url(#rgHamsterBeamOuter)" />
                  <path d={flashlightGeom.innerConePath} fill="url(#rgHamsterBeamCore)" />

                  {/* Warm Illuminated Halo Ring on the Board */}
                  <circle
                    cx={flashlightGeom.targetX}
                    cy={flashlightGeom.targetY}
                    r={beamRadiusPx * 1.04}
                    fill="url(#rgSpotRingGlow)"
                  />

                  {/* Lens Emitter Flare */}
                  <circle
                    cx={flashlightGeom.lensX}
                    cy={flashlightGeom.lensY}
                    r="22"
                    fill="url(#rgHamsterLensFlare)"
                  />

                  {/* Connecting Furry Forearm Bridging Hamster Body to the Outstretched Paw */}
                  <line
                    x1={flashlightGeom.shoulderX}
                    y1={flashlightGeom.shoulderY}
                    x2={flashlightGeom.pawX}
                    y2={flashlightGeom.pawY}
                    stroke="#b46924"
                    strokeWidth="20"
                    strokeLinecap="round"
                  />
                  <line
                    x1={flashlightGeom.shoulderX}
                    y1={flashlightGeom.shoulderY}
                    x2={flashlightGeom.pawX}
                    y2={flashlightGeom.pawY}
                    stroke="url(#rgHamsterFurGrad)"
                    strokeWidth="16"
                    strokeLinecap="round"
                  />

                  {/* Pivoting Flashlight Held Directly Inside Hamster English's Gripping Paw */}
                  <g
                    transform={`translate(${flashlightGeom.pawX.toFixed(1)}, ${flashlightGeom.pawY.toFixed(1)}) rotate(${flashlightGeom.angleDeg.toFixed(1)})`}
                  >
                    <ellipse
                      cx="3"
                      cy="3"
                      rx="12.5"
                      ry="11.5"
                      fill="url(#rgHamsterPawGrad)"
                      stroke="#b46924"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="-13"
                      y="-9"
                      width="10"
                      height="18"
                      rx="4"
                      fill="#1e3a8a"
                      stroke="#93c5fd"
                      strokeWidth="1.5"
                    />
                    <rect
                      x="-5"
                      y="-9"
                      width="31"
                      height="18"
                      rx="5"
                      fill="#2563eb"
                      stroke="#bfdbfe"
                      strokeWidth="1.8"
                    />
                    <line x1="12" y1="-6" x2="12" y2="6" stroke="#1d4ed8" strokeWidth="2.4" strokeLinecap="round" />
                    <line x1="18" y1="-6" x2="18" y2="6" stroke="#1d4ed8" strokeWidth="2.4" strokeLinecap="round" />
                    <rect x="18" y="-12" width="7.5" height="4" rx="2" fill="#f43f5e" stroke="#ffe4e6" strokeWidth="1" />
                    <path
                      d="M 24 -9 L 41 -15 L 46 -15 L 46 15 L 41 15 L 24 9 Z"
                      fill="#f59e0b"
                      stroke="#fef08a"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <ellipse cx="46" cy="0" rx="4.2" ry="13" fill="#fef9c3" stroke="#ffffff" strokeWidth="1.5" />

                    {/* Curled Hamster Paw & Fingers Wrapped Firmly OVER the Torch Handle */}
                    <ellipse
                      cx="1"
                      cy="5.5"
                      rx="9"
                      ry="6.2"
                      fill="url(#rgHamsterPawGrad)"
                      stroke="#b46924"
                      strokeWidth="1.4"
                    />
                    <rect
                      x="-4"
                      y="-5.8"
                      width="5"
                      height="10.5"
                      rx="2.5"
                      fill="url(#rgHamsterPawGrad)"
                      stroke="#b46924"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="1.4"
                      y="-6.2"
                      width="5"
                      height="11"
                      rx="2.5"
                      fill="url(#rgHamsterPawGrad)"
                      stroke="#b46924"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="6.8"
                      y="-5.3"
                      width="4.8"
                      height="10"
                      rx="2.4"
                      fill="url(#rgHamsterPawGrad)"
                      stroke="#b46924"
                      strokeWidth="1.2"
                    />
                    <ellipse
                      cx="10"
                      cy="-8.2"
                      rx="5"
                      ry="3.4"
                      fill="#fff0cb"
                      stroke="#b46924"
                      strokeWidth="1.2"
                    />
                  </g>
                </svg>
              )}
            </div>
          </div>

          {/* CLEAN FIT-TO-SCREEN BOTTOM ACTION DOCK */}
          <div className="w-full max-w-[1380px] mx-auto shrink-0 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 pt-0.5">
            {phase === 'PEELING' && (
              <>
                {revealMode === 'tiles' ? (
                  <button
                    type="button"
                    onClick={handlePeelRandom}
                    className="h-10 sm:h-11 px-4 sm:px-5 rounded-2xl bg-[#101B58]/95 hover:bg-[#1a2b82] border-2 border-[#54BFFF]/75 text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition whitespace-nowrap"
                  >
                    <Layers className="w-4 h-4 text-[#54BFFF]" />
                    <span>Peel Random Tile</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      playSfx('tap');
                      setAutoSpotlight((prev) => !prev);
                    }}
                    className={`h-10 sm:h-11 px-4 sm:px-5 rounded-2xl border-2 font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition whitespace-nowrap ${
                      autoSpotlight
                        ? 'bg-[#101B58]/95 hover:bg-[#1a2b82] border-[#54BFFF]/75 text-white'
                        : 'bg-[#087BFF] hover:brightness-110 border-[#54BFFF] text-white'
                    }`}
                  >
                    {autoSpotlight ? (
                      <Pause className="w-4 h-4 text-[#FFE359]" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
                    <span>{autoSpotlight ? 'Pause Spotlight' : 'Resume Auto'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRevealFullCard}
                  className="h-10 sm:h-11 px-5 rounded-2xl bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] hover:brightness-105 border-2 border-white text-[#101B58] font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_6px_18px_rgba(255,196,0,0.45)] cursor-pointer transition whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.6} />
                  <span>Reveal Answer</span>
                </button>

                <button
                  type="button"
                  onClick={handleTeacherCorrect}
                  title={`Award +${pointsPerCorrect} to ${activeTeam?.name || 'Active Team'} (tap any team above to switch)`}
                  className="h-10 sm:h-11 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 border-2 border-emerald-200 text-slate-950 font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_6px_18px_rgba(16,185,129,0.45)] cursor-pointer transition whitespace-nowrap"
                >
                  <Check className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3} />
                  <span>Correct (+{pointsPerCorrect})</span>
                </button>

                <button
                  type="button"
                  onClick={handleTeacherIncorrect}
                  className="h-10 sm:h-11 px-4 sm:px-5 rounded-2xl bg-rose-500 hover:bg-rose-400 border-2 border-rose-200 text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_6px_18px_rgba(244,63,94,0.45)] cursor-pointer transition whitespace-nowrap"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3} />
                  <span>Incorrect</span>
                </button>
              </>
            )}

            {phase === 'REVEALED' && (
              <>
                <button
                  type="button"
                  onClick={() => currentCard?.speakText && onSpeakText(currentCard.speakText)}
                  className="h-10 sm:h-11 px-4 rounded-2xl bg-[#101B58]/95 hover:bg-[#1a2b82] border-2 border-[#54BFFF]/75 text-[#FFE359] font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition whitespace-nowrap"
                >
                  <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span>Hear Word</span>
                </button>

                <button
                  type="button"
                  onClick={handleTeacherCorrect}
                  title={`Award +${pointsPerCorrect} to ${activeTeam?.name || 'Active Team'} (tap any team above to switch)`}
                  className="h-10 sm:h-11 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 border-2 border-emerald-200 text-slate-950 font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_6px_18px_rgba(16,185,129,0.45)] cursor-pointer transition whitespace-nowrap"
                >
                  <Check className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3} />
                  <span>Correct (+{pointsPerCorrect})</span>
                </button>

                <button
                  type="button"
                  onClick={handleTeacherIncorrect}
                  className="h-10 sm:h-11 px-4 sm:px-5 rounded-2xl bg-rose-500 hover:bg-rose-400 border-2 border-rose-200 text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_6px_18px_rgba(244,63,94,0.45)] cursor-pointer transition whitespace-nowrap"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3} />
                  <span>Incorrect</span>
                </button>

                <button
                  type="button"
                  onClick={handleAdvanceRound}
                  className="h-10 sm:h-11 px-5 rounded-2xl bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] hover:brightness-105 border-2 border-white text-[#101B58] font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition whitespace-nowrap"
                >
                  <span>{roundNum >= totalRounds ? 'Finish Game' : 'Next Round'}</span>
                  <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.8} />
                </button>
              </>
            )}

            {phase === 'FEEDBACK' && (
              <AnimatePresence mode="wait">
                <motion.div
                  key="feedback-bar"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2.5"
                >
                  <div
                    className={`h-10 sm:h-11 px-5 rounded-2xl border-2 font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg whitespace-nowrap ${
                      feedbackSuccess
                        ? 'bg-emerald-500 border-white text-white'
                        : 'bg-rose-500 border-white text-white'
                    }`}
                  >
                    {feedbackSuccess ? (
                      <>
                        <Check className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3} />
                        <span>
                          Correct! +{pointsPerCorrect} to {feedbackTeamName}
                        </span>
                      </>
                    ) : (
                      <>
                        <X className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3} />
                        <span>Incorrect · Next turn</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleAdvanceRound}
                    className="h-10 sm:h-11 px-5 rounded-2xl bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] hover:brightness-105 border-2 border-white text-[#101B58] font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition whitespace-nowrap"
                  >
                    <span>{roundNum >= totalRounds ? 'See Winner' : 'Next Round'}</span>
                    <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.8} />
                  </button>
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
