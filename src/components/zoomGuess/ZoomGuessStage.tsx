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
  LayoutGrid,
  Maximize2,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Sparkles,
  Sunrise,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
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

type ZoomControlMode = 'manual' | 'auto';
type ZoomStagePhase = 'ZOOMING' | 'REVEALED' | 'FEEDBACK' | 'RESULTS';
type AutoZoomSpeed = 'slow' | 'normal' | 'fast';

// 8 optical zoom-out stops from ultra-zoomed 1000x (0) all the way to full 1x (1)
const MANUAL_ZOOM_STOPS = [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.85, 1] as const;
const MAX_VISUAL_SCALE = 20;

const AUTO_DURATION_SECONDS: Record<AutoZoomSpeed, number> = {
  slow: 18,
  normal: 12,
  fast: 7,
};

const ZOOM_DANCE_MOVES: Array<{ anim: SumoAnimPreset; quip: string }> = [
  { anim: 'dance_04', quip: 'What is it?' },
  { anim: 'dance_05', quip: 'Look super close!' },
];

const HAPPY_MOVES: Array<{ anim: SumoAnimPreset; quip: string }> = [
  { anim: 'cheer', quip: 'Yay! Correct!' },
  { anim: 'laugh', quip: 'Woohoo! Eagle eyes!' },
  { anim: 'clap', quip: 'Awesome! You got it!' },
  { anim: 'heart_pose', quip: 'Hooray! Brilliant!' },
];

const SAD_MOVES: Array<{ anim: SumoAnimPreset; quip: string }> = [
  { anim: 'sob', quip: 'Aww... so close!' },
  { anim: 'defeat', quip: 'Oh no! Next time!' },
  { anim: 'complain', quip: 'Oops! Try again!' },
];

export interface ZoomGuessStageProps {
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

/**
 * Samples a tiny offscreen canvas copy of the card's image to locate a vivid, non-white,
 * non-transparent interior pixel so 1000x macro zoom always shows rich subject detail
 * instead of an empty white background patch.
 */
function sampleSmartFocalPoint(
  mediaUrl: string | undefined,
  seed: number,
  onResolved: (point: { x: number; y: number }) => void
): () => void {
  const fallbackX = 46 + ((seed * 7) % 9);
  const fallbackY = 44 + ((seed * 11) % 11);

  if (!mediaUrl || typeof window === 'undefined') {
    onResolved({ x: fallbackX, y: fallbackY });
    return () => {};
  }

  let cancelled = false;
  const img = new Image();
  img.crossOrigin = 'anonymous';

  img.onload = () => {
    if (cancelled) return;
    try {
      const size = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        onResolved({ x: fallbackX, y: fallbackY });
        return;
      }
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);

      const candidates: Array<{ x: number; y: number; score: number }> = [];
      const minCoord = Math.floor(size * 0.2);
      const maxCoord = Math.ceil(size * 0.8);

      for (let py = minCoord; py < maxCoord; py++) {
        for (let px = minCoord; px < maxCoord; px++) {
          const i = (py * size + px) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 185) continue;

          // Skip near-white background pixels
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          const brightness = (r + g + b) / 3;
          if (brightness > 240 && maxC - minC < 18) continue;

          const chroma = maxC - minC;
          // Prefer rich texture/color inside the subject, slightly favoring central band
          const distFromCenter = Math.hypot(px / size - 0.5, py / size - 0.5);
          const centerWeight = Math.max(0.25, 1 - distFromCenter * 1.45);
          const darknessBonus = brightness < 215 ? (220 - brightness) * 0.35 : 0;
          const score = (chroma * 1.45 + darknessBonus + 18) * centerWeight;

          candidates.push({
            x: (px / (size - 1)) * 100,
            y: (py / (size - 1)) * 100,
            score,
          });
        }
      }

      if (candidates.length === 0) {
        onResolved({ x: fallbackX, y: fallbackY });
        return;
      }

      candidates.sort((a, b) => b.score - a.score);
      const topSlice = candidates.slice(0, Math.min(24, candidates.length));
      const pick = topSlice[Math.abs(seed * 13) % topSlice.length];
      onResolved({
        x: Math.max(22, Math.min(78, Math.round(pick.x))),
        y: Math.max(22, Math.min(78, Math.round(pick.y))),
      });
    } catch {
      // Cross-origin image without CORS headers: fall back cleanly to center interior
      onResolved({ x: fallbackX, y: fallbackY });
    }
  };

  img.onerror = () => {
    if (!cancelled) onResolved({ x: fallbackX, y: fallbackY });
  };

  img.src = mediaUrl;
  return () => {
    cancelled = true;
  };
}

function formatMagnification(progress: number): string {
  const clamped = Math.max(0, Math.min(1, progress));
  const mag = Math.max(1, Math.round(Math.pow(1000, 1 - clamped)));
  return `${mag}x`;
}

function ZoomGuessModeSelector({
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
    { id: 'zoom-guess', label: 'Zoomed Image', icon: <Search className="w-4 h-4 shrink-0" /> },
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

export function ZoomGuessStage({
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
}: ZoomGuessStageProps) {
  const [totalRounds, setTotalRounds] = useState<number>(initialTotalRounds);
  const [pointsPerCorrect, setPointsPerCorrect] = useState<number>(1);
  const [roundDeck, setRoundDeck] = useState<NormalizedFlashcard[]>(() =>
    buildRoundDeck(cards, initialTotalRounds)
  );
  const [roundIndex, setRoundIndex] = useState<number>(0);

  // Zoom controls: Manual Click (teacher clicks step by step) OR Auto Zoom (continuous pull-out)
  const [controlMode, setControlMode] = useState<ZoomControlMode>('manual');
  const [autoSpeed, setAutoSpeed] = useState<AutoZoomSpeed>('normal');
  const [autoPaused, setAutoPaused] = useState<boolean>(false);
  const [manualStepIdx, setManualStepIdx] = useState<number>(0);
  const [zoomProgress, setZoomProgress] = useState<number>(0);
  const [pulseKey, setPulseKey] = useState<number>(0);
  const [hideWordUntilReveal, setHideWordUntilReveal] = useState<boolean>(true);
  const [focalPoint, setFocalPoint] = useState<{ x: number; y: number }>({ x: 50, y: 48 });

  const [phase, setPhase] = useState<ZoomStagePhase>('ZOOMING');
  const [feedbackSuccess, setFeedbackSuccess] = useState<boolean>(true);
  const [feedbackTeamName, setFeedbackTeamName] = useState<string>('');
  const [roundsWon, setRoundsWon] = useState<number>(0);
  const [endedEarly, setEndedEarly] = useState<boolean>(false);
  const [scorePopup, setScorePopup] = useState<{
    key: number;
    teamIdx: number;
    points: number;
  } | null>(null);

  // Hamster English live animation state
  const [danceIndex, setDanceIndex] = useState<number>(0);
  const [feedbackAnim, setFeedbackAnim] = useState<SumoAnimPreset>('cheer');
  const [feedbackQuip, setFeedbackQuip] = useState<string>('');
  const feedbackPickRef = useRef<number>(0);

  // Header popovers
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  const musicRef = useRef<TimerMusicHandle | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const zoomProgressRef = useRef<number>(0);
  const teamsRef = useRef(teams);
  teamsRef.current = teams;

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

  // Cycle Hamster English's playful idle animations during ZOOMING
  useEffect(() => {
    if (phase !== 'ZOOMING') return;
    const id = window.setInterval(() => {
      setDanceIndex((prev) => (prev + 1) % ZOOM_DANCE_MOVES.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [phase]);

  const resetZoomToMax = useCallback(() => {
    zoomProgressRef.current = 0;
    setZoomProgress(0);
    setManualStepIdx(0);
    setAutoPaused(false);
    setPulseKey((k) => k + 1);
  }, []);

  // Re-build deck whenever cards or totalRounds change
  useEffect(() => {
    clearAdvanceTimer();
    setRoundDeck(buildRoundDeck(cards, totalRounds));
    setRoundIndex(0);
    setPhase('ZOOMING');
    setRoundsWon(0);
    setEndedEarly(false);
    setHideWordUntilReveal(true);
    resetZoomToMax();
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

  const currentCard = roundDeck[roundIndex];
  const roundNum = roundIndex + 1;
  const activeTeam = teams[activeTeamIndex] || teams[0];

  // Sample a vibrant focal point on each new round's card image so 1000x zoom shows rich color/detail
  useEffect(() => {
    if (!currentCard) return;
    return sampleSmartFocalPoint(currentCard.displayMedia, roundIndex + 1, setFocalPoint);
  }, [currentCard, roundIndex]);

  const triggerAutoReveal = useCallback(() => {
    musicRef.current?.pause();
    zoomProgressRef.current = 1;
    setZoomProgress(1);
    setManualStepIdx(MANUAL_ZOOM_STOPS.length - 1);
    setPhase('REVEALED');
    playSfx('revealFlip');
    if (currentCard?.speakText) {
      onSpeakText(currentCard.speakText);
    }
  }, [currentCard, onSpeakText, playSfx]);

  // Smooth 60fps Automatic Zoom-Out loop (1000x -> 1x)
  useEffect(() => {
    if (phase !== 'ZOOMING' || controlMode !== 'auto' || autoPaused) {
      return;
    }

    const durationSec = AUTO_DURATION_SECONDS[autoSpeed];
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const next = Math.min(1, zoomProgressRef.current + dt / durationSec);
      zoomProgressRef.current = next;
      setZoomProgress(next);

      if (next >= 1) {
        triggerAutoReveal();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, controlMode, autoPaused, autoSpeed, triggerAutoReveal]);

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
    setPhase('ZOOMING');
    setHideWordUntilReveal(true);
    resetZoomToMax();
    playSfx('deal');
    musicRef.current?.play();
  }, [
    clearAdvanceTimer,
    roundIndex,
    totalRounds,
    playSfx,
    onTriggerConfetti,
    announceWinningTeam,
    resetZoomToMax,
  ]);

  const handleRestartMatch = useCallback(() => {
    clearAdvanceTimer();
    onClearForceResults?.();
    onResetScores();
    setRoundDeck(buildRoundDeck(cards, totalRounds));
    setRoundIndex(0);
    setRoundsWon(0);
    setEndedEarly(false);
    setHideWordUntilReveal(true);
    setPhase('ZOOMING');
    resetZoomToMax();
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
    resetZoomToMax,
    playSfx,
  ]);

  // Step closer to full image (Manual Click or Auto nudge)
  const handleStepZoomCloser = useCallback(() => {
    if (phase !== 'ZOOMING') return;
    if (controlMode === 'manual') {
      const nextStep = Math.min(MANUAL_ZOOM_STOPS.length - 1, manualStepIdx + 1);
      const nextProgress = MANUAL_ZOOM_STOPS[nextStep];
      setManualStepIdx(nextStep);
      zoomProgressRef.current = nextProgress;
      setZoomProgress(nextProgress);
      setPulseKey((k) => k + 1);

      if (nextStep >= MANUAL_ZOOM_STOPS.length - 1) {
        triggerAutoReveal();
      } else {
        playSfx('flip');
      }
    } else {
      const nextProgress = Math.min(1, zoomProgressRef.current + 0.14);
      zoomProgressRef.current = nextProgress;
      setZoomProgress(nextProgress);
      setPulseKey((k) => k + 1);
      if (nextProgress >= 1) {
        triggerAutoReveal();
      } else {
        playSfx('flip');
      }
    }
  }, [phase, controlMode, manualStepIdx, triggerAutoReveal, playSfx]);

  // Step back in (tighter zoom) in case teacher clicked too quickly
  const handleStepZoomBackIn = useCallback(() => {
    if (phase !== 'ZOOMING') return;
    if (controlMode === 'manual') {
      const prevStep = Math.max(0, manualStepIdx - 1);
      if (prevStep === manualStepIdx) return;
      const nextProgress = MANUAL_ZOOM_STOPS[prevStep];
      setManualStepIdx(prevStep);
      zoomProgressRef.current = nextProgress;
      setZoomProgress(nextProgress);
      playSfx('tap');
    } else {
      const nextProgress = Math.max(0, zoomProgressRef.current - 0.14);
      zoomProgressRef.current = nextProgress;
      setZoomProgress(nextProgress);
      playSfx('tap');
    }
  }, [phase, controlMode, manualStepIdx, playSfx]);

  const handleBoardClick = useCallback(() => {
    if (phase !== 'ZOOMING') return;
    if (controlMode === 'manual') {
      handleStepZoomCloser();
    } else {
      playSfx('tap');
      setAutoPaused((prev) => !prev);
    }
  }, [phase, controlMode, handleStepZoomCloser, playSfx]);

  // Spacebar shortcut for teacher smart-board clickers (step zoom in Manual, pause/resume in Auto)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase !== 'ZOOMING') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleBoardClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleBoardClick]);

  const handleRevealFullCard = () => {
    if (phase !== 'ZOOMING') return;
    triggerAutoReveal();
  };

  const handleTeacherCorrect = () => {
    if (phase !== 'ZOOMING' && phase !== 'REVEALED') return;
    clearAdvanceTimer();
    musicRef.current?.pause();
    const awardedIdx = activeTeamIndex;
    const awardedTeam = teams[awardedIdx] || teams[0];
    const move = HAPPY_MOVES[feedbackPickRef.current % HAPPY_MOVES.length];
    feedbackPickRef.current += 1;

    zoomProgressRef.current = 1;
    setZoomProgress(1);
    setManualStepIdx(MANUAL_ZOOM_STOPS.length - 1);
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
    if (phase === 'ZOOMING' && currentCard?.speakText) {
      onSpeakText(currentCard.speakText);
    }
    advanceTimerRef.current = window.setTimeout(() => {
      handleAdvanceRound();
    }, 2200);
  };

  const handleTeacherIncorrect = () => {
    if (phase !== 'ZOOMING' && phase !== 'REVEALED') return;
    clearAdvanceTimer();
    musicRef.current?.pause();
    const move = SAD_MOVES[feedbackPickRef.current % SAD_MOVES.length];
    feedbackPickRef.current += 1;

    zoomProgressRef.current = 1;
    setZoomProgress(1);
    setManualStepIdx(MANUAL_ZOOM_STOPS.length - 1);
    setFeedbackSuccess(false);
    setFeedbackAnim(move.anim);
    setFeedbackQuip(move.quip);
    setFeedbackTeamName(activeTeam?.name || 'Team');
    setPhase('FEEDBACK');
    playSfx('wrong');
    onNextTurn();
    if (phase === 'ZOOMING' && currentCard?.speakText) {
      onSpeakText(currentCard.speakText);
    }
    advanceTimerRef.current = window.setTimeout(() => {
      handleAdvanceRound();
    }, 2200);
  };

  const handleSelectManualMode = () => {
    setControlMode('manual');
    setAutoPaused(false);
    // Snap manual step to nearest stop for current zoomProgress
    let nearestIdx = 0;
    let bestDist = Infinity;
    MANUAL_ZOOM_STOPS.forEach((stop, idx) => {
      const dist = Math.abs(stop - zoomProgressRef.current);
      if (dist < bestDist) {
        bestDist = dist;
        nearestIdx = idx;
      }
    });
    if (phase === 'ZOOMING' && nearestIdx >= MANUAL_ZOOM_STOPS.length - 1) {
      nearestIdx = MANUAL_ZOOM_STOPS.length - 2;
    }
    setManualStepIdx(nearestIdx);
    zoomProgressRef.current = MANUAL_ZOOM_STOPS[nearestIdx];
    setZoomProgress(MANUAL_ZOOM_STOPS[nearestIdx]);
    playSfx('tap');
  };

  const handleSelectAutoMode = () => {
    setControlMode('auto');
    setAutoPaused(false);
    playSfx('tap');
  };

  const handleTapHamster = () => {
    if (phase === 'FEEDBACK') return;
    setDanceIndex((prev) => (prev + 1) % ZOOM_DANCE_MOVES.length);
    playSfx('funny');
  };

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

  const visualScale = useMemo(() => {
    if (phase !== 'ZOOMING') return 1;
    return Math.pow(MAX_VISUAL_SCALE, 1 - Math.max(0, Math.min(1, zoomProgress)));
  }, [phase, zoomProgress]);

  const magnificationLabel = phase === 'ZOOMING' ? formatMagnification(zoomProgress) : '1x';
  const zoomPercent = Math.round(Math.max(0, Math.min(1, phase === 'ZOOMING' ? zoomProgress : 1)) * 100);
  const totalManualClicks = MANUAL_ZOOM_STOPS.length - 1;

  if (!currentCard && phase !== 'RESULTS') {
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#24105B] text-white p-6 text-center">
        <h2 className="font-['Fredoka',sans-serif] text-3xl font-bold text-[#FFC400] mb-2">
          Add flashcards to play Guess the Zoomed Image!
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

  const isZooming = phase === 'ZOOMING';
  const showWordOnCard = !isZooming || !currentCard?.displayMedia || !hideWordUntilReveal;

  const currentDance = ZOOM_DANCE_MOVES[danceIndex % ZOOM_DANCE_MOVES.length];
  const hamsterAnim: SumoAnimPreset =
    phase === 'FEEDBACK'
      ? feedbackAnim
      : phase === 'REVEALED'
      ? 'clap'
      : currentDance.anim;

  const hamsterSpeech =
    phase === 'FEEDBACK'
      ? feedbackQuip || (feedbackSuccess ? 'Yay! Correct!' : 'Aww... so close!')
      : phase === 'REVEALED'
      ? 'Ta-da!'
      : zoomProgress >= 0.65
      ? 'Getting clearer!'
      : zoomProgress >= 0.25
      ? 'Can you guess?'
      : currentDance.quip;

  const shouldPlayBackgroundMusic = phase === 'ZOOMING';
  const useSmoothCssTransition = controlMode === 'manual' || phase !== 'ZOOMING';

  return (
    <div className="relative w-full h-dvh max-h-dvh flex flex-col justify-between overflow-hidden select-none bg-[#24105B]">
      {/* FULL-SCREEN LONDON SUNSET OR SELECTED STAGE BACKDROP */}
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

      {/* SAME AUDIO / THINK MUSIC AS WHAT'S MISSING? */}
      <TimerMusicPlayer
        ref={musicRef}
        shouldPlay={shouldPlayBackgroundMusic}
        soundEnabled={soundEnabled}
        soundVolume={soundVolume}
      />

      {/* TOP NAVIGATION BAR */}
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
          <ZoomGuessModeSelector activeMode="zoom-guess" onSwitchMode={onSwitchMode} />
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
                    {FLASHCARD_GAME_MODES.filter((m) => m.id !== 'zoom-guess').map((m) => (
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
        <ZoomGuessModeSelector activeMode="zoom-guess" onSwitchMode={onSwitchMode} />
      </div>

      {/* SINGLE NON-REDUNDANT TEAM SCOREBOARD */}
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
          summaryVerb="Guessed"
          summaryLabel="zoomed images"
          onPlayAgain={handleRestartMatch}
          onBackToLobby={onBackToLobby}
          onAnnounceWinner={() => announceWinningTeam(teams)}
        />
      ) : (
        <div className="relative z-20 flex-1 flex flex-col items-center justify-between gap-1.5 sm:gap-2 px-3 sm:px-5 pt-1 pb-2.5 sm:pb-3.5 min-h-0 overflow-hidden">
          {/* ROUND & ZOOM CONTROL PILL BAR */}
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

              {/* Center: Manual Click vs Auto Zoom Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
                {/* Manual Click vs Auto Zoom */}
                <div className="flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={handleSelectManualMode}
                    className={`px-2.5 sm:px-3 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      controlMode === 'manual'
                        ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] text-[#101B58] font-black shadow'
                        : 'text-[#CBD5FF] hover:text-white'
                    }`}
                  >
                    <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
                    <span>Click Zoom</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectAutoMode}
                    className={`px-2.5 sm:px-3 py-1 rounded-full flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                      controlMode === 'auto'
                        ? 'bg-gradient-to-b from-[#34D399] to-[#059669] text-white font-black shadow'
                        : 'text-[#CBD5FF] hover:text-white'
                    }`}
                  >
                    <Play className="w-3 h-3 fill-current shrink-0" />
                    <span>Auto Zoom</span>
                  </button>
                </div>

                {/* Speed Selector (Auto Mode) OR Step Progress (Manual Mode) */}
                {controlMode === 'auto' ? (
                  <div className="flex items-center bg-[#070B2D] border border-[#54BFFF]/35 rounded-full p-0.5 text-xs font-extrabold">
                    {(['slow', 'normal', 'fast'] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          setAutoSpeed(sp);
                          playSfx('tap');
                        }}
                        className={`px-2.5 py-1 rounded-full capitalize transition cursor-pointer whitespace-nowrap ${
                          autoSpeed === sp
                            ? 'bg-[#FFC400] text-[#101B58] font-black'
                            : 'text-[#CBD5FF] hover:text-white'
                        }`}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#070B2D] border border-[#54BFFF]/35 text-xs font-extrabold text-[#CBD5FF] tabular-nums whitespace-nowrap">
                    <Search className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>
                      Step {Math.min(totalManualClicks, manualStepIdx)} / {totalManualClicks}
                    </span>
                  </div>
                )}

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
                        ? 'Word is hidden until revealed so students guess from the zoomed picture'
                        : 'Word is visible below the zoomed picture'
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

          {/* FULL-WIDTH FIT-TO-SCREEN ZOOM VIEWPORT + LIVE 3D HAMSTER ENGLISH */}
          <div className="flex-1 w-full max-w-[1380px] mx-auto min-h-0 flex flex-col">
            <div className="relative flex-1 min-h-0 flex items-stretch overflow-hidden rounded-[1.65rem] bg-[#080d2c]/82 border-2 border-[#54BFFF]/45 p-2 sm:p-3 gap-2 sm:gap-3 shadow-[0_20px_50px_rgba(2,6,23,0.72)]">
              {/* LEFT SIDE: LIVE 3D ANIMATED HAMSTER ENGLISH */}
              <div className="relative w-[155px] sm:w-[215px] lg:w-[250px] shrink-0 flex flex-col items-center justify-end pb-1 select-none min-h-0">
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 w-28 sm:w-44 h-8 rounded-full blur-lg transition-colors duration-300 ${
                    phase === 'FEEDBACK'
                      ? feedbackSuccess
                        ? 'bg-emerald-400/65'
                        : 'bg-rose-500/55'
                      : phase === 'REVEALED'
                      ? 'bg-amber-400/60'
                      : 'bg-cyan-400/40'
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

                {/* Live WebGL 3D Hamster English */}
                <motion.div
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
                    previewAnim={hamsterAnim}
                    isWinner={phase === 'FEEDBACK' && feedbackSuccess}
                    className="w-full h-full"
                  />
                </motion.div>
              </div>

              {/* MAIN OPTICAL ZOOM VIEWPORT */}
              <div
                onClick={handleBoardClick}
                role={isZooming ? 'button' : undefined}
                tabIndex={isZooming ? 0 : undefined}
                aria-label={
                  isZooming
                    ? controlMode === 'manual'
                      ? 'Click to zoom out closer to the full image'
                      : autoPaused
                      ? 'Click to resume automatic zoom out'
                      : 'Click to pause automatic zoom out'
                    : undefined
                }
                className={`relative flex-1 min-w-0 min-h-0 rounded-[1.35rem] border-4 border-b-[8px] shadow-[0_16px_36px_rgba(2,6,23,0.65)] overflow-hidden flex flex-col items-center justify-center bg-white transition-colors duration-300 ${
                  isZooming
                    ? 'border-[#38BDF8] border-b-[#0284C7] cursor-pointer group'
                    : 'border-[#54BFFF] border-b-[#087BFF]'
                }`}
              >
                {/* ZOOMED IMAGE / GRAPHIC LAYER */}
                <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden p-4 sm:p-7">
                  {currentCard?.displayMedia ? (
                    <div
                      className={`relative flex items-center justify-center overflow-hidden w-full min-h-0 ${
                        isZooming
                          ? 'h-full'
                          : 'flex-1 max-h-[66%]'
                      }`}
                    >
                      <div
                        className={`w-full h-full flex items-center justify-center will-change-transform ${
                          useSmoothCssTransition
                            ? 'transition-transform duration-500 ease-out'
                            : 'transition-none'
                        }`}
                        style={{
                          transform: `scale(${visualScale.toFixed(4)})`,
                          transformOrigin: `${focalPoint.x}% ${focalPoint.y}%`,
                        }}
                      >
                        <FlashcardMediaThumb
                          media={currentCard.displayMedia}
                          alt={isZooming ? 'Mystery zoomed flashcard' : currentCard.displayWord}
                          className="w-full h-full max-w-[440px] max-h-[340px] object-contain rounded-2xl pointer-events-none select-none"
                        />
                      </div>
                    </div>
                  ) : (
                    /* Fallback for text-only cards without media */
                    <div
                      className={`w-full h-full flex items-center justify-center will-change-transform ${
                        useSmoothCssTransition
                          ? 'transition-transform duration-500 ease-out'
                          : 'transition-none'
                      }`}
                      style={{
                        transform: `scale(${visualScale.toFixed(4)})`,
                        transformOrigin: `${focalPoint.x}% ${focalPoint.y}%`,
                      }}
                    >
                      <div className="px-8 py-6 rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 border-4 border-amber-300 shadow-2xl text-center">
                        <span className="font-['Fredoka',sans-serif] text-4xl sm:text-6xl font-bold text-white drop-shadow">
                          {currentCard?.displayWord}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* REVEALED WORD CAPTION (Never shown during zooming when Word Hidden is active) */}
                  {showWordOnCard && currentCard?.displayMedia && (
                    <motion.div
                      initial={{ opacity: 0, y: 12, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      className="relative z-20 mt-2 sm:mt-3 text-center shrink-0"
                    >
                      <h2 className="font-['Fredoka',sans-serif] font-bold text-slate-900 tracking-tight leading-tight text-3xl sm:text-5xl lg:text-6xl break-words">
                        {currentCard.displayWord}
                      </h2>
                      {!isZooming && currentCard.clueText && (
                        <p className="mt-0.5 text-sm sm:text-lg font-bold text-indigo-700">
                          {currentCard.clueText}
                        </p>
                      )}
                    </motion.div>
                  )}
                </div>

                {/* OPTICAL MICROSCOPE / CAMERA VIEWFINDER OVERLAY (While Zooming) */}
                {isZooming && (
                  <>
                    {/* Soft optical edge vignette */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 shadow-[inset_0_0_72px_rgba(10,16,52,0.52)]"
                    />

                    {/* Crisp Camera Corner Reticles */}
                    <div aria-hidden="true" className="pointer-events-none absolute inset-3 sm:inset-4 z-10">
                      <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-[#0EA5E9]/85 rounded-tl-xl" />
                      <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-[#0EA5E9]/85 rounded-tr-xl" />
                      <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-[#0EA5E9]/85 rounded-bl-xl" />
                      <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-[#0EA5E9]/85 rounded-br-xl" />
                    </div>

                    {/* Lens step pulse ring */}
                    <AnimatePresence>
                      <motion.div
                        key={pulseKey}
                        initial={{ opacity: 0.65, scale: 0.72 }}
                        animate={{ opacity: 0, scale: 1.15 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.45, ease: 'easeOut' }}
                        aria-hidden="true"
                        className="pointer-events-none absolute w-40 h-40 sm:w-52 sm:h-52 rounded-full border-4 border-[#38BDF8]/80 z-10"
                      />
                    </AnimatePresence>

                    {/* Top-Left Live Mode Status Pill */}
                    <div className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#090F2E]/88 border border-[#38BDF8]/55 backdrop-blur-md shadow-lg">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          controlMode === 'auto' && !autoPaused
                            ? 'bg-emerald-400 animate-pulse'
                            : controlMode === 'auto' && autoPaused
                            ? 'bg-amber-400'
                            : 'bg-[#38BDF8]'
                        }`}
                      />
                      <span className="text-[11px] sm:text-xs font-extrabold tracking-wide text-white uppercase">
                        {controlMode === 'manual'
                          ? 'Click to Zoom Out'
                          : autoPaused
                          ? 'Auto Zoom · Paused'
                          : 'Auto Zooming Out'}
                      </span>
                    </div>

                    {/* Top-Right Live Magnification HUD (1000x -> 1x) */}
                    <div className="pointer-events-none absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex flex-col items-end gap-1 px-3.5 py-2 rounded-2xl bg-[#090F2E]/90 border-2 border-[#FFC400]/75 backdrop-blur-md shadow-[0_8px_22px_rgba(2,6,23,0.45)]">
                      <div className="flex items-center gap-1.5">
                        <ZoomIn className="w-4 h-4 text-[#FFE359]" />
                        <span className="font-mono font-black text-base sm:text-xl text-[#FFE359] tabular-nums leading-none">
                          {magnificationLabel}
                        </span>
                      </div>
                      <div className="w-24 sm:w-28 h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] via-[#FFC400] to-emerald-400"
                          style={{ width: `${Math.max(5, zoomPercent)}%` }}
                        />
                      </div>
                    </div>

                    {/* Bottom Interactive Hint */}
                    <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-[#090F2E]/90 border border-[#FFC400]/45 text-[11px] sm:text-xs font-bold text-[#FFE359] whitespace-nowrap shadow-md">
                      {controlMode === 'manual'
                        ? `Click image or press Space to zoom closer (${magnificationLabel} → 1x)`
                        : autoPaused
                        ? 'Paused · Click image or press Space to resume zoom'
                        : 'Auto Zooming from 1000x · Click anywhere to pause for a guess!'}
                    </div>
                  </>
                )}

                {/* FULL REVEAL BADGE (1x Clear) */}
                {!isZooming && (
                  <div className="pointer-events-none absolute top-3 right-3 sm:top-4 sm:right-4 z-20 px-3 py-1 rounded-full bg-emerald-500/95 border-2 border-white text-white font-mono text-xs sm:text-sm font-black shadow-md">
                    1x Full View
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* CLEAN FIT-TO-SCREEN BOTTOM ACTION DOCK */}
          <div className="w-full max-w-[1380px] mx-auto shrink-0 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 pt-0.5">
            {phase === 'ZOOMING' && (
              <>
                {controlMode === 'manual' ? (
                  <>
                    <button
                      type="button"
                      onClick={handleStepZoomCloser}
                      className="h-10 sm:h-11 px-4 sm:px-5 rounded-2xl bg-gradient-to-b from-[#38BDF8] to-[#0284C7] hover:brightness-110 border-2 border-[#BAE6FD] text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-[0_6px_18px_rgba(2,132,199,0.5)] cursor-pointer transition whitespace-nowrap"
                    >
                      <ZoomOut className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={2.6} />
                      <span>Zoom Closer</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleStepZoomBackIn}
                      disabled={manualStepIdx === 0}
                      title="Zoom back in one step"
                      className="h-10 sm:h-11 px-3.5 rounded-2xl bg-[#101B58]/95 hover:bg-[#1a2b82] disabled:opacity-45 disabled:cursor-not-allowed border-2 border-[#54BFFF]/60 text-white font-['Fredoka',sans-serif] font-bold text-sm flex items-center gap-1.5 shadow-lg cursor-pointer transition whitespace-nowrap"
                    >
                      <ZoomIn className="w-4 h-4 text-[#54BFFF]" />
                      <span className="hidden sm:inline">Back In</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        playSfx('tap');
                        setAutoPaused((prev) => !prev);
                      }}
                      className={`h-10 sm:h-11 px-4 sm:px-5 rounded-2xl border-2 font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-2 shadow-lg cursor-pointer transition whitespace-nowrap ${
                        autoPaused
                          ? 'bg-[#087BFF] hover:brightness-110 border-[#54BFFF] text-white'
                          : 'bg-[#101B58]/95 hover:bg-[#1a2b82] border-[#54BFFF]/75 text-white'
                      }`}
                    >
                      {autoPaused ? (
                        <Play className="w-4 h-4 fill-current" />
                      ) : (
                        <Pause className="w-4 h-4 text-[#FFE359]" />
                      )}
                      <span>{autoPaused ? 'Resume Zoom' : 'Pause Zoom'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleStepZoomCloser}
                      title="Jump one zoom step closer"
                      className="h-10 sm:h-11 px-3.5 rounded-2xl bg-[#101B58]/95 hover:bg-[#1a2b82] border-2 border-[#54BFFF]/60 text-white font-['Fredoka',sans-serif] font-bold text-sm flex items-center gap-1.5 shadow-lg cursor-pointer transition whitespace-nowrap"
                    >
                      <ZoomOut className="w-4 h-4 text-[#38BDF8]" />
                      <span className="hidden sm:inline">Step</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playSfx('tap');
                        resetZoomToMax();
                      }}
                      title="Restart zoom at 1000x"
                      className="h-10 sm:h-11 px-3 rounded-2xl bg-[#101B58]/95 hover:bg-[#1a2b82] border-2 border-[#54BFFF]/50 text-[#CBD5FF] hover:text-white font-['Fredoka',sans-serif] font-bold text-sm flex items-center gap-1 shadow-lg cursor-pointer transition whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span className="hidden lg:inline">1000x</span>
                    </button>
                  </>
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
