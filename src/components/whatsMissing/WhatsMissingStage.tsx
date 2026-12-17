import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Minus, Plus, X } from 'lucide-react';
import londonSunsetBackdropImg from '../../assets/images/london_sunset_backdrop_1797190622761.jpg';
import { NormalizedFlashcard, shuffleArray } from '../flashcardGames/flashcardGameUtils';
import { getInstantCartoonPng } from '../../utils/mediaAndPresets';
import { GameHeader, GameModeSelector } from './GameHeader';
import { TeamScoreboard } from './TeamScoreboard';
import { RoundTimerBar } from './RoundTimerBar';
import {
  computeAutoCardGrid,
  MissingSideCard,
  VocabularyGrid,
} from './VocabularyCard';
import { HamsterEnglishMascot3D } from './Mascots';
import { TimerMusicHandle, TimerMusicPlayer } from './TimerMusicPlayer';
import { ResultsScreen } from './ResultsScreen';
import {
  WhatsMissingDisplayMode,
  WhatsMissingPhase,
  WhatsMissingSettings,
  WhatsMissingStageProps,
} from './types';

type SfxKind =
  | 'deal'
  | 'tap'
  | 'flip'
  | 'revealFlip'
  | 'shuffle'
  | 'tick'
  | 'tock'
  | 'urgentTick'
  | 'timeUp'
  | 'scrub'
  | 'addTime'
  | 'funny'
  | 'correct'
  | 'wrong'
  | 'victory';

const MIN_DECK_CARDS = 2;
const MAX_DECK_CARDS = 10;

const BONUS_VOCAB_WORDS = [
  'lion',
  'rabbit',
  'elephant',
  'monkey',
  'panda',
  'frog',
  'duck',
  'penguin',
  'bear',
  'apple',
  'banana',
  'orange',
  'cake',
  'pizza',
  'sun',
  'star',
  'book',
  'car',
] as const;

export function WhatsMissingStage({
  cards,
  fullDeckCards,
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
}: WhatsMissingStageProps) {
  const [deckPool, setDeckPool] = useState<NormalizedFlashcard[]>(() => cards.slice(0, MAX_DECK_CARDS));
  const [addedBurstMsg, setAddedBurstMsg] = useState<string | null>(null);
  const addedBurstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDeckPool(cards.slice(0, MAX_DECK_CARDS));
  }, [cards]);

  useEffect(() => {
    return () => {
      if (addedBurstTimerRef.current !== null) {
        window.clearTimeout(addedBurstTimerRef.current);
      }
    };
  }, []);

  const defaultCardsPerRound = useMemo(
    () => Math.min(5, Math.max(2, cards.length)),
    [cards.length]
  );

  const [settings, setSettings] = useState<WhatsMissingSettings>(() => ({
    cardsPerRound: Math.min(5, Math.max(2, cards.length)),
    memorizeSeconds: 10,
    totalRounds: initialTotalRounds,
    pointsPerCorrect: 1,
    displayMode: 'both',
  }));

  useEffect(() => {
    setSettings((prev) =>
      prev.totalRounds === initialTotalRounds ? prev : { ...prev, totalRounds: initialTotalRounds }
    );
  }, [initialTotalRounds]);

  useEffect(() => {
    setSettings((prev) => {
      const maxAllowed = Math.min(MAX_DECK_CARDS, Math.max(2, deckPool.length));
      const clamped = Math.min(maxAllowed, Math.max(2, prev.cardsPerRound));
      return clamped === prev.cardsPerRound ? prev : { ...prev, cardsPerRound: clamped };
    });
  }, [deckPool.length]);

  const [roundNum, setRoundNum] = useState(1);
  const [phase, setPhase] = useState<WhatsMissingPhase>('MEMORIZE');
  const [roundCards, setRoundCards] = useState<NormalizedFlashcard[]>([]);
  const [visibleCards, setVisibleCards] = useState<NormalizedFlashcard[]>([]);
  const [missingCard, setMissingCard] = useState<NormalizedFlashcard | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(settings.memorizeSeconds * 1000);
  const [highlightedCardId, setHighlightedCardId] = useState<string | null>(null);
  const [shuffleStep, setShuffleStep] = useState<number>(0);

  // Side missing card reveal + teacher judgment state
  const [sideCardRevealed, setSideCardRevealed] = useState<boolean>(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState<boolean>(true);
  const [roundsWon, setRoundsWon] = useState<number>(0);
  const [endedEarly, setEndedEarly] = useState<boolean>(false);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);
  const [showMascot, setShowMascot] = useState<boolean>(true);
  const [scorePopup, setScorePopup] = useState<{
    key: number;
    teamIdx: number;
    points: number;
  } | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastMissingIdRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const timersRef = useRef<number[]>([]);
  const deadlineRef = useRef<number>(0);
  const lastTickSecRef = useRef<number>(-1);
  const lastScrubSfxRef = useRef<number>(0);
  const remainingMsRef = useRef<number>(remainingMs);
  remainingMsRef.current = remainingMs;
  const teamsRef = useRef(teams);
  teamsRef.current = teams;
  const musicRef = useRef<TimerMusicHandle | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 1120,
    height: 540,
  });

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const style = window.getComputedStyle(el);
      const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
      const w = Math.max(260, Math.floor(el.clientWidth - padX));
      const h = Math.max(220, Math.floor(el.clientHeight - padY));
      setStageSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [showMascot, phase]);

  const clearScheduled = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const playSfx = useCallback(
    (kind: SfxKind) => {
      if (!soundEnabled || soundVolume <= 0 || typeof window === 'undefined') return;
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new Ctx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const vol = Math.max(0.02, (soundVolume / 100) * 0.26);
        const now = ctx.currentTime;

        const playTone = (
          freq: number,
          startOffset: number,
          duration: number,
          type: OscillatorType = 'sine',
          gainMult: number = 1,
          endFreq?: number
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now + startOffset);
          if (endFreq !== undefined) {
            osc.frequency.exponentialRampToValueAtTime(
              Math.max(20, endFreq),
              now + startOffset + duration
            );
          }
          gain.gain.setValueAtTime(0.0001, now + startOffset);
          gain.gain.exponentialRampToValueAtTime(vol * gainMult, now + startOffset + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + startOffset);
          osc.stop(now + startOffset + duration + 0.02);
        };

        const playNoiseWhoosh = (startOffset: number, duration: number, freq: number, gainMult = 0.45) => {
          const sampleRate = ctx.sampleRate;
          const length = Math.max(1, Math.floor(sampleRate * duration));
          const buffer = ctx.createBuffer(1, length, sampleRate);
          const data = buffer.getChannelData(0);
          for (let i = 0; i < length; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.sin((i / length) * Math.PI);
          }
          const src = ctx.createBufferSource();
          src.buffer = buffer;

          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(freq, now + startOffset);
          filter.Q.setValueAtTime(1.4, now + startOffset);

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.0001, now + startOffset);
          gain.gain.exponentialRampToValueAtTime(vol * gainMult, now + startOffset + duration * 0.35);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          src.start(now + startOffset);
        };

        if (kind === 'tick') {
          // Crisp mechanical clock "tick"
          playTone(1320, 0, 0.032, 'triangle', 0.65, 840);
          playTone(2650, 0, 0.016, 'sine', 0.32);
        } else if (kind === 'tock') {
          // Slightly deeper mechanical clock "tock"
          playTone(980, 0, 0.036, 'triangle', 0.6, 620);
          playTone(1920, 0, 0.018, 'sine', 0.25);
        } else if (kind === 'urgentTick') {
          // Final 3 seconds urgent double-tick + crisp high chime
          playTone(1520, 0, 0.04, 'triangle', 0.85, 960);
          playTone(1180, 0.09, 0.045, 'triangle', 0.65, 760);
          playTone(880, 0, 0.14, 'sine', 0.55);
        } else if (kind === 'timeUp') {
          // Bright bell chime when study time ends
          playTone(783.99, 0, 0.16, 'triangle', 0.9);
          playTone(1046.5, 0.09, 0.28, 'sine', 0.95);
        } else if (kind === 'scrub') {
          playTone(740, 0, 0.028, 'sine', 0.38, 920);
        } else if (kind === 'addTime') {
          // Sparkly ascending chime when adding remember time
          playTone(523.25, 0, 0.1, 'triangle', 0.8);
          playTone(659.25, 0.07, 0.1, 'triangle', 0.85);
          playTone(783.99, 0.14, 0.14, 'triangle', 0.9);
          playTone(1046.5, 0.21, 0.22, 'sine', 0.95);
        } else if (kind === 'funny') {
          // Playful comical boing when tapping Hamster English
          playTone(340, 0, 0.14, 'sine', 0.75, 680);
          playTone(660, 0.11, 0.14, 'triangle', 0.7, 940);
        } else if (kind === 'deal') {
          playNoiseWhoosh(0, 0.12, 1600, 0.32);
          playTone(523.25, 0, 0.11, 'triangle', 0.75);
          playTone(659.25, 0.07, 0.15, 'triangle', 0.8);
        } else if (kind === 'tap') {
          playTone(620, 0, 0.09, 'sine', 0.65);
        } else if (kind === 'flip') {
          // Layered card-whoosh + crisp snap
          playNoiseWhoosh(0, 0.16, 1850, 0.55);
          playTone(420, 0, 0.08, 'triangle', 0.65, 620);
          playTone(587.33, 0.08, 0.11, 'triangle', 0.7);
        } else if (kind === 'revealFlip') {
          // Dramatic whoosh + shimmering reveal arpeggio
          playNoiseWhoosh(0, 0.2, 2100, 0.6);
          playTone(523.25, 0.02, 0.12, 'triangle', 0.8);
          playTone(659.25, 0.09, 0.14, 'triangle', 0.85);
          playTone(783.99, 0.16, 0.16, 'triangle', 0.9);
          playTone(1174.66, 0.23, 0.28, 'sine', 0.85);
        } else if (kind === 'shuffle') {
          playNoiseWhoosh(0, 0.14, 1500, 0.48);
          playTone(392, 0, 0.07, 'sine', 0.55);
          playTone(493.88, 0.08, 0.07, 'sine', 0.55);
          playTone(587.33, 0.16, 0.09, 'sine', 0.55);
        } else if (kind === 'correct') {
          playTone(523.25, 0, 0.12, 'triangle', 1);
          playTone(659.25, 0.09, 0.12, 'triangle', 1);
          playTone(783.99, 0.18, 0.16, 'triangle', 1);
          playTone(1046.5, 0.28, 0.3, 'sine', 1.05);
        } else if (kind === 'wrong') {
          playTone(300, 0, 0.15, 'sawtooth', 0.45, 240);
          playTone(215, 0.14, 0.28, 'sawtooth', 0.45, 160);
        } else if (kind === 'victory') {
          playTone(523.25, 0, 0.14, 'triangle', 1);
          playTone(659.25, 0.11, 0.14, 'triangle', 1);
          playTone(783.99, 0.22, 0.14, 'triangle', 1);
          playTone(1046.5, 0.34, 0.4, 'triangle', 1.15);
        }
      } catch {
        // Ignore audio errors on restricted devices
      }
    },
    [soundEnabled, soundVolume]
  );

  const triggerFlipAndShuffle = useCallback(
    (sourceRoundCards: NormalizedFlashcard[], chosenMissing: NormalizedFlashcard) => {
      clearScheduled();
      setIsTimerPaused(false);
      musicRef.current?.stop();
      setHighlightedCardId(null);
      setRemainingMs(0);
      setPhase('FLIP_BACK');
      playSfx('timeUp');

      scheduleTimeout(() => {
        playSfx('flip');
      }, 120);

      scheduleTimeout(() => {
        setPhase('SHUFFLING');
        setShuffleStep(1);
        setVisibleCards((prev) => shuffleArray(prev));
        playSfx('shuffle');

        scheduleTimeout(() => {
          setShuffleStep(2);
          setVisibleCards((prev) => shuffleArray(prev));
          playSfx('shuffle');

          scheduleTimeout(() => {
            setShuffleStep(0);
            setVisibleCards(shuffleArray(sourceRoundCards.filter((c) => c.id !== chosenMissing.id)));
            setSideCardRevealed(false);
            setPhase('ANSWERING');
            playSfx('deal');
          }, 560);
        }, 560);
      }, 760);
    },
    [clearScheduled, playSfx, scheduleTimeout]
  );

  const startRound = useCallback(
    (
      targetRound: number,
      customCardsPerRound?: number,
      customMemorizeSec?: number,
      poolOverride?: NormalizedFlashcard[]
    ) => {
      clearScheduled();
      const sourcePool = poolOverride ?? deckPool;
      if (sourcePool.length < 2) return;

      const effectiveCount = Math.min(
        MAX_DECK_CARDS,
        sourcePool.length,
        Math.max(2, customCardsPerRound ?? settings.cardsPerRound)
      );
      const studySec = customMemorizeSec ?? settings.memorizeSeconds;

      const selected = shuffleArray(sourcePool).slice(0, effectiveCount);
      const candidates = selected.filter((c) => c.id !== lastMissingIdRef.current);
      const poolForMissing = candidates.length > 0 ? candidates : selected;
      const chosenMissing = poolForMissing[Math.floor(Math.random() * poolForMissing.length)];
      lastMissingIdRef.current = chosenMissing.id;

      const initialMs = studySec * 1000;
      deadlineRef.current = performance.now() + initialMs;
      lastTickSecRef.current = studySec;

      setRoundNum(targetRound);
      setRoundCards(selected);
      setVisibleCards(selected);
      setMissingCard(chosenMissing);
      setRemainingMs(initialMs);
      setIsTimerPaused(false);
      setHighlightedCardId(null);
      setShuffleStep(0);
      setSideCardRevealed(false);
      setFeedbackSuccess(true);
      setPhase('MEMORIZE');
      playSfx('deal');
      musicRef.current?.stop();
      scheduleTimeout(() => {
        musicRef.current?.play();
      }, 60);
    },
    [deckPool, clearScheduled, playSfx, scheduleTimeout, settings.cardsPerRound, settings.memorizeSeconds]
  );

  useEffect(() => {
    if (cards.length >= 2) {
      startRound(1, defaultCardsPerRound, settings.memorizeSeconds, cards.slice(0, MAX_DECK_CARDS));
    }
    return () => {
      clearScheduled();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  useEffect(() => {
    if (forceShowResults && phase !== 'RESULTS') {
      clearScheduled();
      setIsTimerPaused(false);
      musicRef.current?.stop();
      setPhase('RESULTS');
      playSfx('victory');
    }
  }, [forceShowResults, phase, clearScheduled, playSfx]);

  // Smooth countdown loop + ticking clock sound every second while unpaused
  useEffect(() => {
    if (phase !== 'MEMORIZE' || isTimerPaused || !missingCard || roundCards.length === 0) return;

    const resumeMs =
      remainingMsRef.current > 0
        ? remainingMsRef.current
        : Math.max(1000, settings.memorizeSeconds * 1000);
    deadlineRef.current = performance.now() + resumeMs;

    let finished = false;

    const tickLoop = (now: number) => {
      const left = Math.max(0, deadlineRef.current - now);
      setRemainingMs(left);

      const ceilSec = Math.ceil(left / 1000);
      if (ceilSec > 0 && ceilSec !== lastTickSecRef.current) {
        lastTickSecRef.current = ceilSec;
        if (ceilSec <= 3) {
          playSfx('urgentTick');
        } else {
          playSfx(ceilSec % 2 === 0 ? 'tick' : 'tock');
        }
      }

      if (left > 0) {
        rafRef.current = window.requestAnimationFrame(tickLoop);
      } else if (!finished) {
        finished = true;
        triggerFlipAndShuffle(roundCards, missingCard);
      }
    };

    rafRef.current = window.requestAnimationFrame(tickLoop);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    phase,
    isTimerPaused,
    missingCard,
    roundCards,
    settings.memorizeSeconds,
    playSfx,
    triggerFlipAndShuffle,
  ]);

  // Play / Pause timer and YouTube music together
  const handleTogglePausePlay = useCallback(() => {
    if (phase === 'MEMORIZE') {
      if (isTimerPaused) {
        const resumeMs = Math.max(250, remainingMsRef.current);
        deadlineRef.current = performance.now() + resumeMs;
        setIsTimerPaused(false);
        musicRef.current?.play();
      } else {
        const frozenLeft = Math.max(0, deadlineRef.current - performance.now());
        setRemainingMs(frozenLeft);
        setIsTimerPaused(true);
        musicRef.current?.pause();
      }
    } else if (phase === 'ANSWERING' && roundCards.length > 0) {
      clearScheduled();
      const ms = settings.memorizeSeconds * 1000;
      deadlineRef.current = performance.now() + ms;
      lastTickSecRef.current = settings.memorizeSeconds;
      setVisibleCards(roundCards);
      setSideCardRevealed(false);
      setShuffleStep(0);
      setRemainingMs(ms);
      setIsTimerPaused(false);
      setPhase('MEMORIZE');
      playSfx('flip');
      musicRef.current?.play();
    }
  }, [phase, isTimerPaused, roundCards, settings.memorizeSeconds, clearScheduled, playSfx]);

  // Interactive timer slider handler: scrub live during MEMORIZE, or drag right from ANSWERING to study again
  const handleScrubRemainingMs = useCallback(
    (nextMs: number) => {
      const clamped = Math.max(0, Math.min(settings.memorizeSeconds * 1000, nextMs));
      const now = performance.now();
      if (now - lastScrubSfxRef.current > 75) {
        lastScrubSfxRef.current = now;
        playSfx('scrub');
      }

      if (phase === 'MEMORIZE') {
        deadlineRef.current = now + clamped;
        lastTickSecRef.current = Math.ceil(clamped / 1000);
        setRemainingMs(clamped);
        if (clamped <= 0 && missingCard && roundCards.length > 0) {
          triggerFlipAndShuffle(roundCards, missingCard);
        } else if (!isTimerPaused) {
          musicRef.current?.play();
        }
      } else if (phase === 'ANSWERING' && clamped >= 500 && roundCards.length > 0) {
        clearScheduled();
        deadlineRef.current = now + clamped;
        lastTickSecRef.current = Math.ceil(clamped / 1000);
        setVisibleCards(roundCards);
        setSideCardRevealed(false);
        setShuffleStep(0);
        setRemainingMs(clamped);
        setIsTimerPaused(false);
        setPhase('MEMORIZE');
        playSfx('flip');
        musicRef.current?.play();
      }
    },
    [
      settings.memorizeSeconds,
      phase,
      isTimerPaused,
      missingCard,
      roundCards,
      playSfx,
      triggerFlipAndShuffle,
      clearScheduled,
    ]
  );

  // Popup remember-time selection (10s, 20s, 30s, 40s, 50s, 60s)
  const handleSelectRememberTime = useCallback(
    (seconds: number) => {
      clearScheduled();
      const ms = seconds * 1000;
      const now = performance.now();
      deadlineRef.current = now + ms;
      lastTickSecRef.current = seconds;

      setSettings((prev) => ({ ...prev, memorizeSeconds: seconds }));
      setRemainingMs(ms);
      setIsTimerPaused(false);
      if (roundCards.length > 0) {
        setVisibleCards(roundCards);
      }
      setSideCardRevealed(false);
      setShuffleStep(0);
      setPhase('MEMORIZE');
      playSfx('addTime');
      musicRef.current?.play();
    },
    [clearScheduled, roundCards, playSfx]
  );

  const announceWinningTeam = useCallback(
    (teamList: typeof teams) => {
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

  const handleEndGame = useCallback(() => {
    clearScheduled();
    setIsTimerPaused(false);
    musicRef.current?.stop();
    setEndedEarly(true);
    setPhase('RESULTS');
    playSfx('victory');
    onTriggerConfetti('win');
    announceWinningTeam(teamsRef.current);
  }, [clearScheduled, playSfx, onTriggerConfetti, announceWinningTeam]);

  const handleAdvanceRound = useCallback(() => {
    clearScheduled();
    if (roundNum >= settings.totalRounds) {
      musicRef.current?.stop();
      setEndedEarly(false);
      setPhase('RESULTS');
      playSfx('victory');
      onTriggerConfetti('win');
      announceWinningTeam(teamsRef.current);
    } else {
      startRound(roundNum + 1);
    }
  }, [
    clearScheduled,
    roundNum,
    settings.totalRounds,
    playSfx,
    onTriggerConfetti,
    announceWinningTeam,
    startRound,
  ]);

  const handleRestartMatch = useCallback(() => {
    clearScheduled();
    onClearForceResults?.();
    onResetScores();
    setRoundsWon(0);
    setEndedEarly(false);
    startRound(1);
  }, [clearScheduled, onClearForceResults, onResetScores, startRound]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<WhatsMissingSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        if (
          partial.cardsPerRound !== undefined ||
          partial.memorizeSeconds !== undefined ||
          partial.totalRounds !== undefined
        ) {
          startRound(1, next.cardsPerRound, next.memorizeSeconds);
        }
        return next;
      });
    },
    [startRound]
  );

  const handleChangeDisplayMode = useCallback((displayMode: WhatsMissingDisplayMode) => {
    setSettings((prev) => (prev.displayMode === displayMode ? prev : { ...prev, displayMode }));
  }, []);

  // Teacher taps the right-side Missing Card to flip and reveal it
  const handleFlipSideCard = () => {
    if (phase !== 'ANSWERING' || sideCardRevealed || !missingCard) return;
    setSideCardRevealed(true);
    playSfx('revealFlip');
    if (missingCard.speakText) {
      onSpeakText(missingCard.speakText);
    }
  };

  // Teacher marks Correct (awards selected or chosen team & Hamster English celebrates!)
  const handleTeacherCorrect = (teamIdx: number) => {
    if (phase !== 'ANSWERING' || !sideCardRevealed || !missingCard) return;
    clearScheduled();
    const pts = settings.pointsPerCorrect;
    setFeedbackSuccess(true);
    setPhase('FEEDBACK');
    setRoundsWon((w) => w + 1);
    setScorePopup({ key: Date.now(), teamIdx, points: pts });

    playSfx('correct');
    onTriggerConfetti('match');
    onAwardTeam(teamIdx, pts, missingCard.displayWord);

    scheduleTimeout(() => {
      handleAdvanceRound();
    }, 2400);
  };

  // Teacher marks Incorrect (no points, Hamster English reacts sadly, next round)
  const handleTeacherIncorrect = () => {
    if (phase !== 'ANSWERING' || !sideCardRevealed || !missingCard) return;
    clearScheduled();
    setFeedbackSuccess(false);
    setPhase('FEEDBACK');
    playSfx('wrong');
    onNextTurn();

    scheduleTimeout(() => {
      handleAdvanceRound();
    }, 2400);
  };

  const handleAddCardToDeck = useCallback(() => {
    if (
      roundCards.length >= MAX_DECK_CARDS ||
      phase === 'FLIP_BACK' ||
      phase === 'SHUFFLING' ||
      phase === 'FEEDBACK'
    ) {
      return;
    }

    const usedIds = new Set(roundCards.map((c) => c.id));
    const usedWords = new Set(roundCards.map((c) => c.displayWord.trim().toLowerCase()));

    // 1. Prefer an unused card from the current deck pool or the full deck
    const candidatePool = [...deckPool, ...(fullDeckCards || [])];
    let nextCard: NormalizedFlashcard | undefined = candidatePool.find(
      (c) => !usedIds.has(c.id) && !usedWords.has(c.displayWord.trim().toLowerCase())
    );

    // 2. If the deck started smaller than 10 cards, add a clean illustrated ESL card
    if (!nextCard) {
      const nextWord = BONUS_VOCAB_WORDS.find((w) => !usedWords.has(w)) || `word ${roundCards.length + 1}`;
      const media = getInstantCartoonPng(nextWord) || '';
      nextCard = {
        id: `added_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        frontText: nextWord,
        frontMedia: media,
        backText: nextWord,
        backMedia: media,
        displayWord: nextWord,
        clueText: '',
        displayMedia: media,
        speakText: nextWord,
      };
    }

    const chosen = nextCard;
    const nextCount = Math.min(MAX_DECK_CARDS, roundCards.length + 1);

    setDeckPool((prev) => {
      if (prev.some((c) => c.id === chosen.id)) return prev.slice(0, MAX_DECK_CARDS);
      return [...prev, chosen].slice(0, MAX_DECK_CARDS);
    });
    setRoundCards((prev) => [...prev, chosen].slice(0, MAX_DECK_CARDS));
    setVisibleCards((prev) => [...prev, chosen].slice(0, MAX_DECK_CARDS));
    setSettings((prev) => ({
      ...prev,
      cardsPerRound: nextCount,
    }));
    setAddedBurstMsg(`+1 Card (${nextCount}/${MAX_DECK_CARDS})`);
    if (addedBurstTimerRef.current !== null) {
      window.clearTimeout(addedBurstTimerRef.current);
    }
    addedBurstTimerRef.current = window.setTimeout(() => {
      setAddedBurstMsg(null);
      addedBurstTimerRef.current = null;
    }, 1000);
    playSfx('deal');
    if (chosen.speakText) {
      onSpeakText(chosen.speakText);
    }
  }, [roundCards, phase, deckPool, fullDeckCards, playSfx, onSpeakText]);

  const handleRemoveCardFromDeck = useCallback(() => {
    if (
      roundCards.length <= MIN_DECK_CARDS ||
      phase === 'FLIP_BACK' ||
      phase === 'SHUFFLING' ||
      phase === 'FEEDBACK'
    ) {
      return;
    }

    // Never remove the active missing card; prefer removing the last visible non-missing card
    const removableIdx = [...roundCards]
      .reverse()
      .findIndex((c) => !missingCard || c.id !== missingCard.id);
    const targetIdx =
      removableIdx === -1 ? roundCards.length - 1 : roundCards.length - 1 - removableIdx;
    const removedCard = roundCards[targetIdx];
    if (!removedCard) return;

    const nextCount = Math.max(MIN_DECK_CARDS, roundCards.length - 1);
    setRoundCards((prev) => prev.filter((c) => c.id !== removedCard.id));
    setVisibleCards((prev) => prev.filter((c) => c.id !== removedCard.id));
    setSettings((prev) => ({
      ...prev,
      cardsPerRound: nextCount,
    }));
    setAddedBurstMsg(`-1 Card (${nextCount}/${MAX_DECK_CARDS})`);
    if (addedBurstTimerRef.current !== null) {
      window.clearTimeout(addedBurstTimerRef.current);
    }
    addedBurstTimerRef.current = window.setTimeout(() => {
      setAddedBurstMsg(null);
      addedBurstTimerRef.current = null;
    }, 1000);
    playSfx('tap');
  }, [roundCards, missingCard, phase, playSfx]);

  const handleCardTapInMemorize = (card: NormalizedFlashcard) => {
    if (phase !== 'MEMORIZE') return;
    setHighlightedCardId((prev) => (prev === card.id ? null : card.id));
    playSfx('tap');
    if (card.speakText) {
      onSpeakText(card.speakText);
    }
  };

  const remainingSecondsCeil = Math.max(0, Math.ceil(remainingMs / 1000));

  if (cards.length < 2) {
    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#24105B] text-white p-6 text-center">
        <h2 className="font-['Fredoka',sans-serif] text-3xl font-bold text-[#FFC400] mb-2">
          Add at least 2 flashcards to play What&apos;s Missing!
        </h2>
        <p className="font-['Nunito',sans-serif] text-[#CBD5FF] mb-6 max-w-md">
          What&apos;s Missing needs multiple cards so one card can move to the side after shuffling.
        </p>
        <button
          type="button"
          onClick={onBackToLobby}
          className="px-6 py-3 rounded-2xl bg-gradient-to-b from-[#FFE359] to-[#FF9500] text-[#101B58] font-['Fredoka',sans-serif] font-bold text-lg shadow-lg cursor-pointer"
        >
          Back to Lobby
        </button>
      </div>
    );
  }

  const isSidePhase = phase === 'ANSWERING' || phase === 'FEEDBACK';

  const stageLayout = useMemo(() => {
    const availW = Math.max(280, stageSize.width - 12);
    const availH = Math.max(220, stageSize.height - 12);

    if (!isSidePhase) {
      const grid = computeAutoCardGrid(availW, availH, visibleCards.length, {
        maxCardWidth: 520,
        maxCardHeight: 440,
      });
      return {
        isStackedSplit: false,
        grid,
        sideCardWidth: grid.cardWidth,
        sideCardHeight: grid.cardHeight,
        dividerHeight: Math.min(340, Math.max(180, Math.round(availH * 0.65))),
      };
    }

    const isStackedSplit = availW < 700;
    if (isStackedSplit) {
      const gridH = Math.max(160, Math.floor(availH * 0.52));
      const sideAvailH = Math.max(150, availH - gridH - 96);
      const grid = computeAutoCardGrid(availW, gridH, visibleCards.length, {
        maxCardWidth: 320,
        maxCardHeight: 260,
      });
      const sideH = Math.max(130, Math.min(240, sideAvailH));
      const sideW = Math.min(availW - 24, Math.round(sideH * 1.18));
      return {
        isStackedSplit: true,
        grid,
        sideCardWidth: sideW,
        sideCardHeight: sideH,
        dividerHeight: 0,
      };
    }

    // Desktop / Smartboard side-by-side layout: give both remaining grid & right Missing Card generous space
    const splitGap = availW >= 1200 ? 84 : availW >= 900 ? 68 : 44;
    const rightReservedVertical = 114; // "Missing Card" badge + Correct/Incorrect buttons underneath
    const rightColMaxW = Math.min(
      460,
      Math.max(250, Math.floor(availW * (visibleCards.length <= 2 ? 0.4 : visibleCards.length <= 4 ? 0.34 : 0.31)))
    );

    const sideMaxH = Math.max(180, Math.min(400, availH - rightReservedVertical));
    let sideW = rightColMaxW;
    let sideH = sideMaxH;
    if (sideW / sideH > 1.24) {
      sideW = Math.round(sideH * 1.24);
    } else if (sideW / sideH < 1.04) {
      sideH = Math.round(sideW / 1.04);
    }
    sideW = Math.min(sideW, rightColMaxW);
    sideH = Math.min(sideH, sideMaxH);

    const leftAvailW = Math.max(260, availW - sideW - splitGap);
    const grid = computeAutoCardGrid(leftAvailW, availH, visibleCards.length, {
      maxCardWidth: 480,
      maxCardHeight: 410,
    });

    return {
      isStackedSplit: false,
      grid,
      sideCardWidth: sideW,
      sideCardHeight: sideH,
      dividerHeight: Math.min(420, Math.max(210, Math.round(availH * 0.72))),
    };
  }, [stageSize.width, stageSize.height, isSidePhase, visibleCards.length]);

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden select-none bg-[#24105B]">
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

      {/* TOP NAVIGATION BAR */}
      <GameHeader
        theme={theme}
        settings={settings}
        maxDeckCards={Math.min(MAX_DECK_CARDS, Math.max(deckPool.length, fullDeckCards?.length || 0, cards.length))}
        soundEnabled={soundEnabled}
        soundVolume={soundVolume}
        onBackToLobby={onBackToLobby}
        onSwitchMode={onSwitchMode}
        onChangeTheme={onChangeTheme}
        onUpdateSettings={handleUpdateSettings}
        onChangeSoundVolume={onChangeSoundVolume}
        onToggleSoundMute={onToggleSoundMute}
        onRestartGame={handleRestartMatch}
      />

      {/* Mobile Mode Tabs */}
      <div className="relative z-30 flex md:hidden justify-center px-3 pt-1">
        <GameModeSelector activeMode="whats-missing" onSwitchMode={onSwitchMode} />
      </div>

      {/* TEAM SCOREBOARD */}
      <TeamScoreboard
        teams={teams}
        activeTeamIndex={activeTeamIndex}
        scorePopup={scorePopup}
        onSelectTeam={onSelectTeam}
      />

      {/* MAIN GAME BODY OR RESULTS */}
      {phase === 'RESULTS' ? (
        <ResultsScreen
          teams={teams}
          roundsWon={roundsWon}
          roundsPlayed={roundNum}
          totalRounds={settings.totalRounds}
          endedEarly={endedEarly}
          onPlayAgain={handleRestartMatch}
          onBackToLobby={onBackToLobby}
          onAnnounceWinner={() => announceWinningTeam(teams)}
        />
      ) : (
        <div className="relative z-20 flex-1 flex flex-col items-center justify-start gap-2 sm:gap-2.5 pt-1.5 pb-2.5 min-h-0 overflow-hidden">
          {/* INTERACTIVE ROUND, LINE TIMER SLIDER, SOUND, DISPLAY MODE & END GAME FLAG BAR */}
          <RoundTimerBar
            roundNum={roundNum}
            totalRounds={settings.totalRounds}
            phase={phase}
            memorizeSeconds={settings.memorizeSeconds}
            remainingMs={remainingMs}
            remainingSecondsCeil={remainingSecondsCeil}
            isTimerPaused={isTimerPaused}
            soundEnabled={soundEnabled}
            soundVolume={soundVolume}
            displayMode={settings.displayMode}
            onTogglePausePlay={handleTogglePausePlay}
            onScrubRemainingMs={handleScrubRemainingMs}
            onSelectRememberTime={handleSelectRememberTime}
            onToggleSoundMute={onToggleSoundMute}
            onChangeDisplayMode={handleChangeDisplayMode}
            onEndGame={handleEndGame}
          />

          {/* AUTO-SIZING CARD STAGE: EXPANDS TO FILL THE SCREEN FOR ANY NUMBER OF CARDS */}
          <div
            ref={stageContainerRef}
            className={`relative z-20 flex-1 w-full flex items-center justify-center min-h-0 px-3 sm:py-1 transition-[padding] duration-200 ${
              showMascot
                ? 'sm:pl-60 sm:pr-20 lg:pl-72 lg:pr-24 xl:pl-80 xl:pr-24'
                : 'sm:pl-10 sm:pr-20 lg:pl-14 lg:pr-24'
            }`}
          >
            {!isSidePhase ? (
              <VocabularyGrid
                cards={visibleCards}
                isFaceDown={phase === 'FLIP_BACK' || phase === 'SHUFFLING'}
                highlightedCardId={highlightedCardId}
                shuffleStep={shuffleStep}
                layout={stageLayout.grid}
                displayMode={settings.displayMode}
                onCardClick={phase === 'MEMORIZE' ? handleCardTapInMemorize : undefined}
              />
            ) : (
              <div
                className={`w-full h-full flex items-center justify-center ${
                  stageLayout.isStackedSplit
                    ? 'flex-col gap-4'
                    : 'flex-row gap-5 lg:gap-8 xl:gap-10'
                }`}
              >
                {/* Left / Main Side: Remaining Visible Cards */}
                <div className="flex items-center justify-center shrink-0">
                  <VocabularyGrid
                    cards={visibleCards}
                    isFaceDown={false}
                    highlightedCardId={null}
                    shuffleStep={0}
                    layout={stageLayout.grid}
                    displayMode={settings.displayMode}
                  />
                </div>

                {/* Vertical Neon Divider on Desktop */}
                {!stageLayout.isStackedSplit && (
                  <div
                    style={{ height: `${stageLayout.dividerHeight}px` }}
                    className="w-0.5 rounded-full bg-gradient-to-b from-transparent via-[#FFC400]/70 to-transparent shrink-0"
                  />
                )}

                {/* Right Side: The Missing Card (Tap to Flip -> Correct / Incorrect) */}
                {missingCard && (
                  <div className="flex flex-col items-center justify-center gap-3 shrink-0">
                    <span className="px-4 py-1 rounded-full bg-[#101B58]/92 border border-[#FFC400]/80 font-['Fredoka',sans-serif] text-sm sm:text-base font-bold text-[#FFC400] tracking-wide shadow">
                      Missing Card
                    </span>

                    <MissingSideCard
                      card={missingCard}
                      isRevealed={sideCardRevealed}
                      cardWidth={stageLayout.sideCardWidth}
                      cardHeight={stageLayout.sideCardHeight}
                      displayMode={settings.displayMode}
                      onFlipReveal={handleFlipSideCard}
                      onReplayAudio={() => missingCard.speakText && onSpeakText(missingCard.speakText)}
                    />

                    {/* Reserved Action Zone Underneath So Buttons Appear Smoothly Without Shifting Cards */}
                    <div className="min-h-[48px] flex items-center justify-center">
                      {/* Teacher Correct / Incorrect Choice Appears After Card Flips */}
                      {phase === 'ANSWERING' && sideCardRevealed && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.94 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          className="flex flex-wrap items-center justify-center gap-2"
                        >
                          {teams.length === 2 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTeacherCorrect(0)}
                                className="px-4 py-2 rounded-2xl bg-[#087BFF] hover:brightness-110 border-2 border-[#54BFFF] text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-1.5 shadow-[0_6px_16px_rgba(8,123,255,0.45)] cursor-pointer transition whitespace-nowrap"
                              >
                                <Check className="w-4 h-4" strokeWidth={3} />
                                <span>{teams[0].name}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleTeacherCorrect(1)}
                                className="px-4 py-2 rounded-2xl bg-[#E91E91] hover:brightness-110 border-2 border-pink-300 text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-1.5 shadow-[0_6px_16px_rgba(233,30,145,0.45)] cursor-pointer transition whitespace-nowrap"
                              >
                                <Check className="w-4 h-4" strokeWidth={3} />
                                <span>{teams[1].name}</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleTeacherCorrect(activeTeamIndex)}
                              className="px-4 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 border-2 border-emerald-200 text-slate-950 font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-1.5 shadow-[0_6px_16px_rgba(16,185,129,0.45)] cursor-pointer transition whitespace-nowrap"
                            >
                              <Check className="w-4 h-4" strokeWidth={3} />
                              <span>Correct (+{settings.pointsPerCorrect})</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={handleTeacherIncorrect}
                            className="px-4 py-2 rounded-2xl bg-rose-500 hover:bg-rose-400 border-2 border-rose-200 text-white font-['Fredoka',sans-serif] font-bold text-sm sm:text-base flex items-center gap-1.5 shadow-[0_6px_16px_rgba(244,63,94,0.45)] cursor-pointer transition whitespace-nowrap"
                          >
                            <X className="w-4 h-4" strokeWidth={3} />
                            <span>Incorrect</span>
                          </button>
                        </motion.div>
                      )}

                      {/* Brief Feedback Confirmation After Judgment */}
                      {phase === 'FEEDBACK' && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className={`px-5 py-2 rounded-2xl border-2 font-['Fredoka',sans-serif] font-bold text-base flex items-center gap-2 shadow-lg ${
                            feedbackSuccess
                              ? 'bg-emerald-500 border-white text-white'
                              : 'bg-rose-500 border-white text-white'
                          }`}
                        >
                          {feedbackSuccess ? (
                            <Check className="w-5 h-5" strokeWidth={3} />
                          ) : (
                            <X className="w-5 h-5" strokeWidth={3} />
                          )}
                          <span>{feedbackSuccess ? 'Correct!' : 'Incorrect'}</span>
                        </motion.div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* YOUTUBE TIMER MUSIC (afz8WmqAUM4) - Plays when timer runs, pauses on pause, stops when timer ends */}
      <TimerMusicPlayer
        ref={musicRef}
        shouldPlay={phase === 'MEMORIZE' && !isTimerPaused && remainingMs > 0}
        soundEnabled={soundEnabled}
        soundVolume={soundVolume}
      />

      {/* BOTTOM-RIGHT OPPOSITE-SIDE '+' (ADD CARD) & '-' (MINUS CARD) CONTROLS */}
      {phase !== 'RESULTS' && (
        <div className="fixed sm:absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-4 z-40 flex flex-col items-end gap-2">
          <AnimatePresence>
            {addedBurstMsg && (
              <motion.div
                key={addedBurstMsg}
                initial={{ opacity: 0, y: 8, scale: 0.8 }}
                animate={{ opacity: 1, y: -4, scale: 1 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.25 }}
                className={`pointer-events-none px-2.5 py-0.5 rounded-full text-white font-['Fredoka',sans-serif] text-xs font-bold shadow-lg whitespace-nowrap ${
                  addedBurstMsg.startsWith('-') ? 'bg-rose-500' : 'bg-[#10B981]'
                }`}
              >
                {addedBurstMsg}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-col items-center gap-2 p-1.5 rounded-full bg-[#101B58]/88 border-2 border-[#54BFFF]/65 backdrop-blur-md shadow-[0_12px_28px_rgba(6,8,34,0.65)]">
            {/* PLUS (+) ADD CARD */}
            <motion.button
              type="button"
              onClick={handleAddCardToDeck}
              disabled={roundCards.length >= MAX_DECK_CARDS}
              whileHover={roundCards.length < MAX_DECK_CARDS ? { scale: 1.08 } : undefined}
              whileTap={roundCards.length < MAX_DECK_CARDS ? { scale: 0.92 } : undefined}
              aria-label={
                roundCards.length >= MAX_DECK_CARDS
                  ? 'Maximum 10 cards reached'
                  : `Add new card (${roundCards.length} of ${MAX_DECK_CARDS})`
              }
              title={
                roundCards.length >= MAX_DECK_CARDS
                  ? 'Maximum 10 cards in deck'
                  : `Add card (${roundCards.length}/${MAX_DECK_CARDS})`
              }
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-[2.5px] border-white flex items-center justify-center transition ${
                roundCards.length >= MAX_DECK_CARDS
                  ? 'bg-slate-600/80 text-slate-300 opacity-55 cursor-not-allowed shadow-sm'
                  : 'bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] text-[#101B58] shadow-[0_6px_18px_rgba(255,196,0,0.55)] hover:brightness-105 cursor-pointer'
              }`}
            >
              <Plus className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={3.4} />
            </motion.button>

            {/* LIVE CARD COUNT BADGE */}
            <span className="px-2 py-0.5 rounded-full bg-[#080E38] border border-[#FFC400]/75 text-white font-['Fredoka',sans-serif] text-[11px] sm:text-xs font-bold leading-none tabular-nums shadow-inner">
              {roundCards.length}/{MAX_DECK_CARDS}
            </span>

            {/* MINUS (-) REMOVE CARD */}
            <motion.button
              type="button"
              onClick={handleRemoveCardFromDeck}
              disabled={roundCards.length <= MIN_DECK_CARDS}
              whileHover={roundCards.length > MIN_DECK_CARDS ? { scale: 1.08 } : undefined}
              whileTap={roundCards.length > MIN_DECK_CARDS ? { scale: 0.92 } : undefined}
              aria-label={
                roundCards.length <= MIN_DECK_CARDS
                  ? 'Minimum 2 cards reached'
                  : `Remove card (${roundCards.length} of ${MAX_DECK_CARDS})`
              }
              title={
                roundCards.length <= MIN_DECK_CARDS
                  ? 'Minimum 2 cards required'
                  : `Remove card (${roundCards.length}/${MAX_DECK_CARDS})`
              }
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-[2.5px] border-white flex items-center justify-center transition ${
                roundCards.length <= MIN_DECK_CARDS
                  ? 'bg-slate-600/80 text-slate-300 opacity-55 cursor-not-allowed shadow-sm'
                  : 'bg-gradient-to-b from-[#FB7185] via-[#F43F5E] to-[#BE123C] text-white shadow-[0_6px_18px_rgba(244,63,94,0.5)] hover:brightness-110 cursor-pointer'
              }`}
            >
              <Minus className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={3.4} />
            </motion.button>
          </div>
        </div>
      )}

      {/* LEFT-SIDE INTERACTIVE 3D HAMSTER ENGLISH CHARACTER WITH X / + TOGGLE */}
      {phase !== 'RESULTS' && (
        <div className="fixed sm:absolute bottom-0 left-12 sm:left-14 z-30 hidden sm:block pointer-events-none">
          <HamsterEnglishMascot3D
            phase={phase}
            feedbackSuccess={feedbackSuccess}
            isVisible={showMascot}
            showToggleButtons={true}
            onToggleVisible={() => setShowMascot((v) => !v)}
            onTapFunny={() => playSfx('funny')}
          />
        </div>
      )}
    </div>
  );
}
