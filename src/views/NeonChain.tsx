import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import Confetti from 'react-confetti';
import {
  Play,
  Pause,
  RotateCcw,
  Timer,
  Trophy,
  Send,
  User,
  Users,
  Clock,
  ArrowLeft,
  Crown,
  Link2,
  Volume2,
  VolumeX,
  XCircle,
  Loader2,
  RefreshCw,
  Settings,
  Check,
} from 'lucide-react';
import { ViewState } from '../types';
import { FullscreenButton } from '../components/FullscreenButton';
import {
  HoldToConfirmButton,
  LISTENUP_SNAPPY,
  LISTENUP_SOFT,
  LISTENUP_SPRING,
  MagneticButton,
  MorphActionButton,
  RollingNumber,
  SquashToggleButton,
  VelocityTiltCard,
} from '../components/ListenUpMotion';
import wordChainStageBg from '../assets/images/word_chain_stage_bg_1798436136101.jpg';
import wordChainArenaBg from '../assets/images/word_chain_arena_bg_1798436134115.jpg';

const STARTING_WORDS = [
  'apple',
  'planet',
  'garden',
  'rocket',
  'island',
  'castle',
  'guitar',
  'forest',
  'bridge',
  'camera',
  'dolphin',
  'library',
  'orange',
  'summer',
  'market',
  'pencil',
  'travel',
  'window',
];

const CUSTOM_ALLOWED_WORDS = ['x-ray', 'xray', 'x-rays', 'xrays'];
const API_TIMEOUT_MS = 2500;

interface ChainItem {
  id: string;
  text: string;
  team: number; // 0 = starter word
  points: number;
}

interface ScorePopup {
  id: number;
  team: number;
  points: number;
}

interface TeamTheme {
  hex: string;
  activeCard: string;
  pillBg: string;
  badgeBg: string;
  text: string;
  ring: string;
  stroke: string;
}

const TEAM_THEMES: Record<number, TeamTheme> = {
  1: {
    hex: '#0284c7',
    activeCard:
      'bg-gradient-to-r from-[#0c5ed6] to-[#1d74f2] text-white shadow-[0_10px_24px_rgba(12,94,214,0.34)] ring-2 ring-white/90',
    pillBg: 'bg-sky-100 text-sky-800 border-sky-300',
    badgeBg: 'bg-sky-500 text-white',
    text: 'text-sky-600',
    ring: 'ring-sky-400',
    stroke: '#0284c7',
  },
  2: {
    hex: '#e11d48',
    activeCard:
      'bg-gradient-to-r from-[#e11d48] to-[#f43f5e] text-white shadow-[0_10px_24px_rgba(225,29,72,0.34)] ring-2 ring-white/90',
    pillBg: 'bg-rose-100 text-rose-800 border-rose-300',
    badgeBg: 'bg-rose-500 text-white',
    text: 'text-rose-600',
    ring: 'ring-rose-400',
    stroke: '#e11d48',
  },
  3: {
    hex: '#7c3aed',
    activeCard:
      'bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white shadow-[0_10px_24px_rgba(124,58,237,0.34)] ring-2 ring-white/90',
    pillBg: 'bg-violet-100 text-violet-800 border-violet-300',
    badgeBg: 'bg-violet-500 text-white',
    text: 'text-violet-600',
    ring: 'ring-violet-400',
    stroke: '#7c3aed',
  },
  4: {
    hex: '#059669',
    activeCard:
      'bg-gradient-to-r from-[#059669] to-[#10b981] text-white shadow-[0_10px_24px_rgba(5,150,105,0.34)] ring-2 ring-white/90',
    pillBg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    badgeBg: 'bg-emerald-500 text-white',
    text: 'text-emerald-600',
    ring: 'ring-emerald-400',
    stroke: '#059669',
  },
};

// Reusable AudioContext to prevent browser context exhaustion
let sharedAudioCtx: AudioContext | null = null;
const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

const playTone = (type: 'success' | 'error' | 'start' | 'type' | 'tick' | 'victory', muted: boolean) => {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      osc.frequency.setValueAtTime(1046.5, now + 0.24);
      gainNode.gain.setValueAtTime(0.11, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.start(now);
      osc.stop(now + 0.45);
    } else if (type === 'error') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.25);
      gainNode.gain.setValueAtTime(0.16, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.27);
    } else if (type === 'start') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.28);
      gainNode.gain.setValueAtTime(0.11, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.33);
    } else if (type === 'type') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      gainNode.gain.setValueAtTime(0.02, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.045);
    } else if (type === 'tick') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(860, now);
      gainNode.gain.setValueAtTime(0.05, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (type === 'victory') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.1);
      osc.frequency.setValueAtTime(783.99, now + 0.2);
      osc.frequency.setValueAtTime(1046.5, now + 0.32);
      gainNode.gain.setValueAtTime(0.16, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  } catch {
    // Ignore audio policy blocks
  }
};

const WordChainLogo3D: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="relative inline-flex items-center justify-center select-none pointer-events-none">
    <svg
      viewBox="0 0 380 156"
      className={
        compact
          ? 'w-[138px] sm:w-[160px] h-auto drop-shadow-[0_4px_10px_rgba(15,33,82,0.45)]'
          : 'w-[235px] sm:w-[285px] h-auto drop-shadow-[0_8px_18px_rgba(15,33,82,0.5)]'
      }
      aria-label="WORD CHAIN"
    >
      <defs>
        <linearGradient id="wcSkyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#93f5ff" />
          <stop offset="48%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="wcPinkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="50%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#f43f5e" />
        </linearGradient>
        <linearGradient id="wcShield" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
      </defs>

      {/* Sunburst rays */}
      <g stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" opacity="0.92">
        <line x1="88" y1="26" x2="70" y2="14" />
        <line x1="292" y1="26" x2="310" y2="14" />
        <line x1="58" y1="48" x2="38" y2="40" />
        <line x1="322" y1="48" x2="342" y2="40" />
        <line x1="130" y1="20" x2="122" y2="6" />
        <line x1="250" y1="20" x2="258" y2="6" />
      </g>

      {/* Interlocking chain emblem on top */}
      <g transform="translate(190, 26)">
        <rect
          x="-32"
          y="-11"
          width="34"
          height="22"
          rx="11"
          fill="none"
          stroke="#172554"
          strokeWidth="12"
        />
        <rect
          x="-2"
          y="-11"
          width="34"
          height="22"
          rx="11"
          fill="none"
          stroke="#172554"
          strokeWidth="12"
        />
        <rect
          x="-32"
          y="-11"
          width="34"
          height="22"
          rx="11"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="6.5"
        />
        <rect
          x="-2"
          y="-11"
          width="34"
          height="22"
          rx="11"
          fill="none"
          stroke="#fde047"
          strokeWidth="6.5"
        />
      </g>

      {/* Backing ribbon shield */}
      <path
        d="M 44 62 Q 190 32 336 62 L 316 110 Q 190 146 64 110 Z"
        fill="url(#wcShield)"
        stroke="#facc15"
        strokeWidth="5"
        strokeLinejoin="round"
      />

      {/* Flanking stars */}
      <polygon
        points="42,68 47,78 58,79 50,87 52,98 42,92 32,98 34,87 26,79 37,78"
        fill="#fde047"
        stroke="#172554"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <polygon
        points="338,68 343,78 354,79 346,87 348,98 338,92 328,98 330,87 322,79 333,78"
        fill="#fde047"
        stroke="#172554"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* WORD */}
      <text
        x="190"
        y="86"
        textAnchor="middle"
        fontFamily="'Fredoka', 'Baloo 2', 'Nunito', sans-serif"
        fontWeight="800"
        fontSize="54"
        letterSpacing="2"
        stroke="#172554"
        strokeWidth="13"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="url(#wcSkyGrad)"
      >
        WORD
      </text>

      {/* CHAIN */}
      <text
        x="190"
        y="134"
        textAnchor="middle"
        fontFamily="'Fredoka', 'Baloo 2', 'Nunito', sans-serif"
        fontWeight="800"
        fontSize="48"
        letterSpacing="2"
        stroke="#172554"
        strokeWidth="13"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="url(#wcPinkGrad)"
      >
        CHAIN
      </text>
    </svg>
  </div>
);

const getNextTargetLetter = (word: string): string => {
  const clean = word.trim().toLowerCase();
  if (clean.length < 2) return clean.slice(-1) || 'a';
  const lastChar = clean.slice(-1);
  return lastChar === 'x' ? clean[clean.length - 2] : lastChar;
};

const pickStarterWord = (excludeWords: string[] = []): string => {
  const excluded = new Set(excludeWords.map((w) => w.toLowerCase()));
  const pool = STARTING_WORDS.filter((w) => !excluded.has(w));
  const list = pool.length > 0 ? pool : STARTING_WORDS;
  return list[Math.floor(Math.random() * list.length)];
};

const formatTime = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export function NeonChain({ onViewChange }: { onViewChange: (view: ViewState) => void }) {
  const [gameState, setGameState] = useState<'lobby' | 'playing' | 'gameover'>('lobby');
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [launchStatus, setLaunchStatus] = useState<'idle' | 'loading' | 'success'>('idle');

  // Setup Configuration (Sliders + Team Names + Target Wins)
  const [config, setConfig] = useState({
    teamCount: 2,
    teamNames: ['Team 1', 'Team 2'],
    globalTime: 120, // 60..600 sec (1..10 min)
    turnTime: 20, // 5..60 sec
    targetWins: 3,
  });

  const [wordChain, setWordChain] = useState<ChainItem[]>([]);
  const [currentInput, setCurrentInput] = useState('');
  const [targetLetter, setTargetLetter] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({ t1: 0, t2: 0, t3: 0, t4: 0 });
  const [teamWins, setTeamWins] = useState<Record<string, number>>({ t1: 0, t2: 0, t3: 0, t4: 0 });
  const [currentTeam, setCurrentTeam] = useState(1);
  const [timeLeft, setTimeLeft] = useState(120);
  const [turnTimeLeft, setTurnTimeLeft] = useState(20);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [lastScorePopup, setLastScorePopup] = useState<ScorePopup | null>(null);
  const [longestWord, setLongestWord] = useState('');
  const [endReason, setEndReason] = useState('');
  const [viewportSize, setViewportSize] = useState({ width: 1200, height: 800 });

  const inputRef = useRef<HTMLInputElement>(null);
  const trailScrollRef = useRef<HTMLDivElement>(null);
  const popupTimerRef = useRef<number | null>(null);
  const errorTimerRef = useRef<number | null>(null);

  // Latest state refs to eliminate stale-closure bugs inside timer intervals
  const scoresRef = useRef(scores);
  const wordChainRef = useRef(wordChain);
  const currentTeamRef = useRef(currentTeam);
  const configRef = useRef(config);
  const isMutedRef = useRef(isMuted);
  const isLoadingRef = useRef(isLoading);
  const gameStateRef = useRef(gameState);

  useEffect(() => {
    scoresRef.current = scores;
  }, [scores]);
  useEffect(() => {
    wordChainRef.current = wordChain;
  }, [wordChain]);
  useEffect(() => {
    currentTeamRef.current = currentTeam;
  }, [currentTeam]);
  useEffect(() => {
    configRef.current = config;
  }, [config]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    isLoadingRef.current = isLoading;
  }, [isLoading]);
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateSize = () =>
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  useEffect(() => {
    return () => {
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current);
    };
  }, []);

  const showErrorToast = useCallback((msg: string) => {
    playTone('error', isMutedRef.current);
    setError(msg);
    setShakeTrigger((c) => c + 1);
    if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setError(''), 2800);
  }, []);

  const showFloatingPoints = useCallback((team: number, points: number) => {
    setLastScorePopup({ id: Date.now(), team, points });
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    popupTimerRef.current = window.setTimeout(() => setLastScorePopup(null), 1400);
  }, []);

  const endGame = useCallback((reason = '') => {
    if (gameStateRef.current !== 'playing') return;
    playTone('victory', isMutedRef.current);
    setIsPaused(false);
    setEndReason(reason);
    setGameState('gameover');

    const latestScores = scoresRef.current;
    const teamCount = configRef.current.teamCount;
    setTeamWins((prev) => {
      let maxScore = -Infinity;
      let winnerIds: number[] = [];
      for (let i = 1; i <= teamCount; i++) {
        const sc = latestScores[`t${i}`] ?? 0;
        if (sc > maxScore) {
          maxScore = sc;
          winnerIds = [i];
        } else if (sc === maxScore) {
          winnerIds.push(i);
        }
      }
      const next = { ...prev };
      if (winnerIds.length === 1) {
        const w = winnerIds[0];
        next[`t${w}`] = (next[`t${w}`] || 0) + 1;
      }
      return next;
    });
  }, []);

  const handleFailedTurn = useCallback(
    (reasonMsg: string) => {
      const chain = wordChainRef.current;
      const lastWordObj = chain[chain.length - 1];
      const penalty = lastWordObj?.text ? lastWordObj.text.length : 0;
      const teamIdx = currentTeamRef.current;
      const teamCount = configRef.current.teamCount;
      const nextTurnTime = configRef.current.turnTime;

      setScores((prev) => ({
        ...prev,
        [`t${teamIdx}`]: (prev[`t${teamIdx}`] || 0) - penalty,
      }));

      showErrorToast(`${reasonMsg} (-${penalty} pts)`);
      showFloatingPoints(teamIdx, -penalty);

      const freshWord = pickStarterWord(chain.map((w) => w.text));
      setWordChain((prev) => [
        ...prev,
        { id: `sys-${Date.now()}-${Math.random()}`, text: freshWord, team: 0, points: 0 },
      ]);
      setTargetLetter(getNextTargetLetter(freshWord));
      setCurrentTeam((prev) => (prev >= teamCount ? 1 : prev + 1));
      setTurnTimeLeft(nextTurnTime);
      setCurrentInput('');
    },
    [showErrorToast, showFloatingPoints]
  );

  // Patch 1: Single stable 1-second interval driving BOTH Global Clock and Turn Clock (respects Pause & Loading)
  useEffect(() => {
    if (gameState !== 'playing' || isPaused) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => endGame("Time's up!"), 0);
          return 0;
        }
        if (prev - 1 <= 10) playTone('tick', isMutedRef.current);
        return prev - 1;
      });

      if (!isLoadingRef.current) {
        setTurnTimeLeft((prev) => {
          if (prev <= 1) {
            window.setTimeout(() => handleFailedTurn("Time's up!"), 0);
            return configRef.current.turnTime;
          }
          if (prev - 1 <= 5) playTone('tick', isMutedRef.current);
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [gameState, isPaused, endGame, handleFailedTurn]);

  // Smoothly auto-scroll the horizontal chain ribbon to the newest word
  useEffect(() => {
    if (trailScrollRef.current) {
      trailScrollRef.current.scrollTo({
        left: trailScrollRef.current.scrollWidth,
        behavior: 'smooth',
      });
    }
  }, [wordChain.length]);

  // Keep input focused on turn switch / resume
  useEffect(() => {
    if (gameState === 'playing' && !isPaused && !isLoading) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [gameState, isPaused, isLoading, currentTeam]);

  const startFreshMatch = (resetWins: boolean) => {
    playTone('start', isMuted);
    const starter = pickStarterWord();
    setWordChain([{ id: `start-${Date.now()}`, text: starter, team: 0, points: 0 }]);
    setTargetLetter(getNextTargetLetter(starter));

    const initialScores: Record<string, number> = { t1: 0, t2: 0, t3: 0, t4: 0 };
    if (resetWins) {
      setTeamWins({ t1: 0, t2: 0, t3: 0, t4: 0 });
    }
    setScores(initialScores);
    setCurrentTeam(1);
    setTimeLeft(config.globalTime);
    setTurnTimeLeft(config.turnTime);
    setLongestWord('');
    setEndReason('');
    setIsPaused(false);
    setError('');
    setCurrentInput('');
    setLastScorePopup(null);
    setGameState('playing');
  };

  const triggerLaunchMorph = () => {
    if (launchStatus !== 'idle') return;
    setLaunchStatus('loading');
    window.setTimeout(() => {
      setLaunchStatus('success');
      window.setTimeout(() => {
        setLaunchStatus('idle');
        startFreshMatch(true);
      }, 220);
    }, 160);
  };

  const dealNewStarterWord = () => {
    if (gameState !== 'playing' || isLoading) return;
    const freshWord = pickStarterWord(wordChain.map((w) => w.text));
    playTone('start', isMuted);
    setWordChain((prev) => [
      ...prev,
      { id: `deal-${Date.now()}`, text: freshWord, team: 0, points: 0 },
    ]);
    setTargetLetter(getNextTargetLetter(freshWord));
    setTurnTimeLeft(config.turnTime);
    setCurrentInput('');
    setError('');
  };

  const fetchWithTimeout = async (url: string, ms: number) => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ms);
    try {
      const response = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timeoutId);
      return response;
    } catch (err) {
      window.clearTimeout(timeoutId);
      throw err;
    }
  };

  const validateAndSubmitWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentInput.trim() || isLoading || isPaused || gameState !== 'playing') return;

    const word = currentInput.trim().toLowerCase().replace(/[^a-z-]/g, '');

    if (!word || word[0] !== targetLetter) {
      handleFailedTurn(`Must start with "${targetLetter.toUpperCase()}"`);
      return;
    }
    if (wordChain.some((item) => item.text === word)) {
      handleFailedTurn(`"${word.toUpperCase()}" was already used`);
      return;
    }
    if (word.length < 2) {
      handleFailedTurn('Too short');
      return;
    }

    setIsLoading(true);
    setError('');

    const acceptWord = (validWord: string) => {
      playTone('success', isMutedRef.current);
      const totalPoints = validWord.length;
      const activeTeam = currentTeamRef.current;

      setScores((prev) => ({
        ...prev,
        [`t${activeTeam}`]: (prev[`t${activeTeam}`] || 0) + totalPoints,
      }));
      setWordChain((prev) => [
        ...prev,
        {
          id: `w-${Date.now()}-${Math.random()}`,
          text: validWord,
          team: activeTeam,
          points: totalPoints,
        },
      ]);
      setTargetLetter(getNextTargetLetter(validWord));
      showFloatingPoints(activeTeam, totalPoints);
      setLongestWord((prev) => (validWord.length > prev.length ? validWord : prev));
      setCurrentTeam((prev) => (prev >= configRef.current.teamCount ? 1 : prev + 1));
      setTurnTimeLeft(configRef.current.turnTime);
      setCurrentInput('');
    };

    if (CUSTOM_ALLOWED_WORDS.includes(word)) {
      acceptWord(word);
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetchWithTimeout(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${word}`,
        API_TIMEOUT_MS
      );
      if (!response.ok) {
        try {
          const wikiResponse = await fetchWithTimeout(
            `https://en.wiktionary.org/api/rest_v1/page/definition/${word}`,
            API_TIMEOUT_MS
          );
          if (!wikiResponse.ok) {
            handleFailedTurn(`"${word.toUpperCase()}" not in dictionary`);
            setIsLoading(false);
            return;
          }
        } catch {
          handleFailedTurn(`"${word.toUpperCase()}" not in dictionary`);
          setIsLoading(false);
          return;
        }
      }
      acceptWord(word);
    } catch {
      // Offline/API timeout fallback: accept valid-format English word
      acceptWord(word);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTeamNameChange = (index: number, newName: string) => {
    setConfig((prev) => {
      const nextNames = [...prev.teamNames];
      nextNames[index] = newName;
      return { ...prev, teamNames: nextNames };
    });
  };

  const updateTeamCount = (count: number) => {
    setConfig((prev) => {
      const nextNames = [...prev.teamNames];
      while (nextNames.length < count) nextNames.push(`Team ${nextNames.length + 1}`);
      return { ...prev, teamCount: count, teamNames: nextNames.slice(0, count) };
    });
  };

  const activeTheme = TEAM_THEMES[currentTeam] || TEAM_THEMES[1];
  const latestItem = wordChain[wordChain.length - 1];
  const cleanPreviewWord = currentInput.trim().toLowerCase().replace(/[^a-z-]/g, '');
  const previewMatchesLetter = cleanPreviewWord.length >= 2 && cleanPreviewWord[0] === targetLetter;
  const globalMinutes = Math.round(config.globalTime / 60);

  // ============================================================================
  // STAGE 1: LISTENUP-STYLE WORD CHAIN SETUP SCREEN
  // ============================================================================
  if (gameState === 'lobby') {
    return (
      <MotionConfig reducedMotion="user">
        <div
          id="word-chain-container"
          className="w-full min-h-screen flex-1 flex flex-col items-center justify-between py-3 sm:py-4 px-3 sm:px-6 bg-cover bg-center bg-no-repeat select-none relative overflow-x-hidden"
          style={{
            backgroundImage: `url(${wordChainStageBg})`,
            fontFamily: '"Plus Jakarta Sans", "DM Sans", ui-sans-serif, sans-serif',
          }}
        >
          {/* Subtle top/bottom ambient scrim */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-900/15 via-transparent to-amber-950/20" />

          {/* Floating Top Controls Bar */}
          <div className="relative z-30 w-full max-w-[1260px] flex items-center justify-between gap-2">
            <MagneticButton
              type="button"
              onClick={() => onViewChange('home')}
              className="px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.22)] border-2 border-white flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft size={15} strokeWidth={2.8} />
              <span>Back</span>
            </MagneticButton>

            <div className="flex items-center gap-2 shrink-0">
              <SquashToggleButton
                active={!isMuted}
                onClick={() => setIsMuted((m) => !m)}
                title={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="px-3.5 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.22)] border-2 border-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isMuted ? (
                  <VolumeX size={15} className="text-rose-500" />
                ) : (
                  <Volume2 size={15} className="text-sky-600" />
                )}
                <span className="hidden sm:inline">{isMuted ? 'Muted' : 'Sound'}</span>
              </SquashToggleButton>

              <FullscreenButton
                targetId="word-chain-container"
                className="!p-2 !rounded-full !bg-white/95 hover:!bg-white !text-[#0f295c] !border-2 !border-white !shadow-[0_6px_18px_rgba(12,45,87,0.22)]"
              />
            </div>
          </div>

          {/* Center Stage: Overlapping 3D WORD CHAIN Logo + Frosted Sky-Blue Glass Panel */}
          <div className="relative z-20 w-full max-w-[770px] xl:max-w-[820px] mx-auto my-auto pt-1 pb-2 flex flex-col items-center">
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={LISTENUP_SPRING}
              className="relative z-30 -mb-8 sm:-mb-10"
            >
              <WordChainLogo3D />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={LISTENUP_SOFT}
              className="w-full rounded-[32px] border-[3px] border-white/95 ring-4 ring-sky-300/80 shadow-[0_24px_64px_rgba(12,45,87,0.42),inset_0_2px_12px_rgba(255,255,255,0.88)] bg-gradient-to-b from-[#6ec6ff]/92 via-[#dff3ff]/94 to-[#b6e3ff]/95 backdrop-blur-md px-4 sm:px-6 pt-10 sm:pt-12 pb-5 space-y-3.5"
            >
              {/* 1. Segmented Teams Capsule (Tap Pill Glide) */}
              <div className="relative rounded-full p-1 bg-white/95 border-2 border-sky-200 shadow-[inset_0_2px_6px_rgba(14,165,233,0.18)] grid grid-cols-3 gap-1.5">
                {[2, 3, 4].map((count) => {
                  const isActive = config.teamCount === count;
                  return (
                    <motion.button
                      key={count}
                      type="button"
                      onClick={() => updateTeamCount(count)}
                      whileTap={{ scaleX: 1.04, scaleY: 0.94 }}
                      className={`relative z-10 px-3 py-2 rounded-full font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                        isActive ? 'text-white' : 'text-[#0c2d57] hover:text-[#1e3a8a]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="wordchain-teamcount-pill"
                          transition={LISTENUP_SPRING}
                          className="absolute inset-0 rounded-full -z-10 bg-gradient-to-b from-[#0f4596] via-[#0c357a] to-[#082458] shadow-[0_4px_14px_rgba(8,36,88,0.42)]"
                        />
                      )}
                      <Users size={15} className={isActive ? 'text-amber-300' : 'text-sky-600'} />
                      <span>{count} Teams</span>
                    </motion.button>
                  );
                })}
              </div>

              {/* 2. Editable Team Name Cards (VelocityTiltCard) */}
              <div className="space-y-1.5">
                <span className="text-xs font-black uppercase tracking-wider text-[#0c2d57] px-0.5 block">
                  TEAMS
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {Array.from({ length: config.teamCount }).map((_, idx) => {
                    const theme = TEAM_THEMES[idx + 1] || TEAM_THEMES[1];
                    return (
                      <VelocityTiltCard
                        key={idx}
                        asButton={false}
                        maxTilt={5}
                        className="rounded-2xl bg-white/95 border-2 border-sky-200/90 focus-within:border-[#0284c7] px-3 py-2 flex items-center gap-2.5 shadow-sm transition-colors"
                      >
                        <div
                          className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs"
                          style={{ backgroundColor: theme.hex }}
                        >
                          <User size={15} strokeWidth={2.6} />
                        </div>
                        <input
                          type="text"
                          value={config.teamNames[idx] || ''}
                          onChange={(e) => handleTeamNameChange(idx, e.target.value)}
                          placeholder={`Team ${idx + 1}`}
                          maxLength={16}
                          className="w-full bg-transparent text-sm font-black text-[#0c2d57] placeholder:text-slate-400 focus:outline-none"
                        />
                      </VelocityTiltCard>
                    );
                  })}
                </div>
              </div>

              {/* 3. MATCH TIME SLIDER */}
              <div className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2.5 flex items-center gap-3 shadow-sm">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0c2d57] w-28 shrink-0">
                  <Clock size={15} className="text-sky-600" />
                  MATCH TIME
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={globalMinutes}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, globalTime: Number(e.target.value) * 60 }))
                  }
                  aria-label="Match duration in minutes"
                  className="flex-1 h-2 rounded-full accent-[#0284c7] cursor-pointer"
                />
                <span className="min-w-[54px] text-right font-black text-sm text-[#0c2d57] tabular-nums shrink-0">
                  <RollingNumber value={`${globalMinutes} min`} />
                </span>
              </div>

              {/* 4. TURN TIME SLIDER */}
              <div className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2.5 flex items-center gap-3 shadow-sm">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0c2d57] w-28 shrink-0">
                  <Timer size={15} className="text-rose-500" />
                  TURN TIME
                </span>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={config.turnTime}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, turnTime: Number(e.target.value) }))
                  }
                  aria-label="Seconds per turn"
                  className="flex-1 h-2 rounded-full accent-[#e11d48] cursor-pointer"
                />
                <span className="min-w-[54px] text-right font-black text-sm text-[#0c2d57] tabular-nums shrink-0">
                  <RollingNumber value={`${config.turnTime}s`} />
                </span>
              </div>

              {/* 5. TARGET WINS (Tap Pill Glide) */}
              <div className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2 flex items-center justify-between gap-2 shadow-sm">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0c2d57]">
                  <Trophy size={15} className="text-amber-500" />
                  WINS
                </span>
                <div className="flex items-center gap-1.5">
                  {[1, 3, 5, 10].map((wins) => {
                    const selected = config.targetWins === wins;
                    return (
                      <button
                        key={wins}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, targetWins: wins }))}
                        className={`relative px-3.5 py-1.5 rounded-xl font-black text-xs cursor-pointer transition-colors ${
                          selected ? 'text-white' : 'text-[#0c2d57] hover:bg-sky-50'
                        }`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="wordchain-wins-pill"
                            transition={LISTENUP_SPRING}
                            className="absolute inset-0 rounded-xl bg-[#0c2d57] shadow-sm"
                          />
                        )}
                        <span className="relative z-10 tabular-nums">{wins}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6. PRIMARY CTA (Magnetic + Button-to-Progress Morph) */}
              <div className="flex items-center justify-center pt-1">
                <MorphActionButton
                  status={launchStatus}
                  loadingLabel="Starting..."
                  successLabel="Ready!"
                  onClick={triggerLaunchMorph}
                  idleContent={
                    <>
                      <Play size={18} className="fill-current" />
                      <span>Play Now</span>
                    </>
                  }
                  className="min-w-[220px] sm:min-w-[250px] px-8 py-3 rounded-full bg-gradient-to-b from-[#3b82f6] via-[#1d4ed8] to-[#1e40af] text-white font-black text-base sm:text-lg border-[3px] border-[#fde047] shadow-[0_10px_28px_rgba(29,78,216,0.45),inset_0_2px_4px_rgba(255,255,255,0.4)] cursor-pointer"
                />
              </div>
            </motion.div>
          </div>

          <div className="h-1" />
        </div>
      </MotionConfig>
    );
  }

  // ============================================================================
  // STAGE 2 & 3: BRIGHT CLASSROOM IN-GAME ARENA + PODIUM VICTORY SCREEN
  // ============================================================================
  const turnProgress = Math.max(0, Math.min(1, turnTimeLeft / Math.max(1, config.turnTime)));
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - turnProgress);

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="word-chain-container"
        className="w-full min-h-screen flex-1 flex flex-col select-none relative overflow-x-hidden bg-cover bg-center bg-no-repeat"
        style={{
          backgroundImage: `url(${wordChainArenaBg})`,
          fontFamily: '"Plus Jakarta Sans", "DM Sans", ui-sans-serif, sans-serif',
        }}
      >
        {/* TOP NAVY CLASSROOM HEADER BAR (Matching ListenUp! Single Device) */}
        <header className="relative z-30 w-full bg-gradient-to-r from-[#081f4d] via-[#0e2f70] to-[#081f4d] border-b border-white/15 shadow-[0_6px_22px_rgba(8,31,77,0.28)] px-3 sm:px-6 py-2.5">
          <div className="max-w-[1260px] mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <MagneticButton
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  setGameState('lobby');
                }}
                className="px-3.5 py-2 rounded-full bg-white/12 hover:bg-white/22 text-white font-black text-xs sm:text-sm border border-white/20 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ArrowLeft size={15} strokeWidth={2.8} />
                <span>Setup</span>
              </MagneticButton>

              <div className="hidden md:flex items-center gap-2 text-white min-w-0">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-sm shrink-0">
                  <Link2 size={16} className="text-white" />
                </div>
                <span
                  className="font-extrabold text-base tracking-tight whitespace-nowrap"
                  style={{ fontFamily: '"Fredoka", "Baloo 2", sans-serif' }}
                >
                  Word Chain
                </span>
                <span className="text-xs font-bold text-sky-200/80 whitespace-nowrap">
                  · <RollingNumber value={Math.max(0, wordChain.length - 1)} /> linked
                </span>
              </div>
            </div>

            {/* Center Global Clock */}
            <div
              className={`px-4 sm:px-5 py-1.5 rounded-full border-2 flex items-center gap-2 font-black text-sm sm:text-lg tabular-nums transition-colors ${
                timeLeft <= 10 && gameState === 'playing'
                  ? 'bg-rose-500/25 border-rose-300 text-rose-100 animate-pulse'
                  : 'bg-white/12 border-white/25 text-white'
              }`}
              style={{ fontFamily: '"Fredoka", "Plus Jakarta Sans", sans-serif' }}
            >
              <Clock size={16} className={timeLeft <= 10 ? 'text-rose-200' : 'text-amber-300'} />
              <RollingNumber value={formatTime(timeLeft)} />
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {gameState === 'playing' && (
                <SquashToggleButton
                  active={isPaused}
                  onClick={() => setIsPaused((p) => !p)}
                  title={isPaused ? 'Resume game' : 'Pause timers'}
                  className={`px-3 sm:px-3.5 py-2 rounded-full font-black text-xs sm:text-sm border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    isPaused
                      ? 'bg-amber-400 text-[#0c2d57] border-amber-200 shadow-sm'
                      : 'bg-white/12 hover:bg-white/22 text-white border-white/20'
                  }`}
                >
                  {isPaused ? <Play size={14} className="fill-current" /> : <Pause size={14} />}
                  <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
                </SquashToggleButton>
              )}

              <SquashToggleButton
                active={!isMuted}
                onClick={() => setIsMuted((m) => !m)}
                title={isMuted ? 'Unmute sounds' : 'Mute sounds'}
                className="p-2 rounded-full bg-white/12 hover:bg-white/22 text-white border border-white/20 cursor-pointer"
              >
                {isMuted ? <VolumeX size={16} className="text-rose-300" /> : <Volume2 size={16} />}
              </SquashToggleButton>

              {gameState === 'playing' && (
                <HoldToConfirmButton
                  onConfirm={() => endGame('Round ended by host')}
                  hintText="Hold to end"
                  title="Hold to end round"
                  className="px-3 py-2 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white font-black text-xs sm:text-sm border border-rose-300/60 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw size={14} />
                  <span className="hidden sm:inline">End</span>
                </HoldToConfirmButton>
              )}

              <FullscreenButton
                targetId="word-chain-container"
                className="!p-2 !rounded-full !bg-white/12 hover:!bg-white/22 !text-white !border !border-white/20"
              />
            </div>
          </div>
        </header>

        {/* TEAM SCOREBOARD BAR */}
        <div className="relative z-20 w-full max-w-[1100px] mx-auto px-3 sm:px-6 pt-3 sm:pt-4">
          <div
            className={`grid gap-2.5 sm:gap-3.5 ${
              config.teamCount === 2
                ? 'grid-cols-2 max-w-[680px] mx-auto'
                : config.teamCount === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {Array.from({ length: config.teamCount }).map((_, idx) => {
              const tId = idx + 1;
              const tTheme = TEAM_THEMES[tId] || TEAM_THEMES[1];
              const isActive = currentTeam === tId && gameState === 'playing';
              const score = scores[`t${tId}`] ?? 0;
              const wins = teamWins[`t${tId}`] ?? 0;

              return (
                <motion.div
                  key={tId}
                  layout
                  transition={LISTENUP_SPRING}
                  animate={{ scale: isActive ? 1.03 : 1 }}
                  className={`relative rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? tTheme.activeCard
                      : 'bg-white/90 text-[#0c2d57] border border-sky-200/90 shadow-sm'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <motion.div
                      animate={
                        isActive
                          ? { rotate: [0, -10, 8, 0], scale: [1, 1.15, 1] }
                          : { rotate: 0, scale: 1 }
                      }
                      transition={{ type: 'tween', duration: 0.4 }}
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        isActive ? 'bg-white/20 text-amber-300' : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      {isActive ? (
                        <Crown size={19} className="fill-amber-300 text-amber-300" />
                      ) : (
                        <User size={17} />
                      )}
                    </motion.div>

                    <div className="min-w-0">
                      <div className="font-black text-xs sm:text-sm truncate leading-tight">
                        {config.teamNames[idx] || `Team ${tId}`}
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        {Array.from({ length: Math.min(config.targetWins, 10) }).map((_, wIdx) => (
                          <Trophy
                            key={wIdx}
                            size={11}
                            className={
                              wIdx < wins
                                ? isActive
                                  ? 'text-amber-300 fill-amber-300'
                                  : 'text-amber-500 fill-amber-400'
                                : isActive
                                  ? 'text-white/30'
                                  : 'text-slate-300'
                            }
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div
                    className="text-2xl sm:text-3xl font-black tabular-nums shrink-0 leading-none"
                    style={{ fontFamily: '"Fredoka", "Plus Jakarta Sans", sans-serif' }}
                  >
                    <RollingNumber value={score} />
                  </div>

                  {/* Floating +N / -N popup */}
                  <AnimatePresence>
                    {lastScorePopup?.team === tId && (
                      <motion.div
                        key={lastScorePopup.id}
                        initial={{ opacity: 0, y: 8, scale: 0.7 }}
                        animate={{ opacity: 1, y: -22, scale: 1.1 }}
                        exit={{ opacity: 0, y: -38, scale: 0.9 }}
                        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                        className={`pointer-events-none absolute -top-2 right-3 px-2.5 py-0.5 rounded-full text-xs sm:text-sm font-black shadow-md ${
                          lastScorePopup.points < 0
                            ? 'bg-rose-600 text-white'
                            : 'bg-emerald-500 text-white'
                        }`}
                      >
                        {lastScorePopup.points > 0 ? '+' : ''}
                        {lastScorePopup.points}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* MAIN WHITE STAGE CARD */}
        <main className="relative z-20 flex-1 w-full max-w-[960px] mx-auto px-3 sm:px-6 py-4 sm:py-5 flex flex-col justify-center">
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SOFT}
            className="relative w-full rounded-[30px] bg-white/95 backdrop-blur-md border-2 border-white shadow-[0_22px_55px_rgba(14,45,105,0.14)] p-4 sm:p-7 flex flex-col gap-5 sm:gap-6 overflow-hidden"
          >
            {/* 1. Horizontal Word Chain Trail */}
            <div className="flex items-center gap-2.5 border-b border-sky-100 pb-3.5">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-sky-700 shrink-0">
                <Link2 size={14} />
                <span>Chain</span>
                <span className="text-slate-400 tabular-nums">
                  (<RollingNumber value={Math.max(0, wordChain.length - 1)} />)
                </span>
              </div>

              <div
                ref={trailScrollRef}
                className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
              >
                {wordChain.slice(0, -1).length === 0 ? (
                  <span className="text-xs font-semibold text-slate-400">
                    Link words by matching the highlighted letter
                  </span>
                ) : (
                  wordChain.slice(0, -1).map((item) => {
                    const chipTheme = item.team === 0 ? null : TEAM_THEMES[item.team];
                    return (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={LISTENUP_SNAPPY}
                        className="flex items-center gap-1.5 shrink-0"
                      >
                        <span
                          className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold uppercase tracking-wide ${
                            chipTheme
                              ? chipTheme.pillBg
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {item.text}
                          {item.points > 0 && (
                            <span className="ml-1 opacity-70 tabular-nums">+{item.points}</span>
                          )}
                        </span>
                        <span className="text-sky-300 font-black text-xs">→</span>
                      </motion.div>
                    );
                  })
                )}
              </div>

              <MagneticButton
                type="button"
                onClick={dealNewStarterWord}
                disabled={isPaused || isLoading}
                title="Deal a fresh starting word"
                className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-xs font-black flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw size={13} />
                <span className="hidden sm:inline">New Word</span>
              </MagneticButton>
            </div>

            {/* 2. Hero Current Word Showcase + Circular Turn Timer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5 py-2 sm:py-4">
              {/* Left / Center: Active Word Card */}
              <div className="flex-1 flex flex-col items-center sm:items-start text-center sm:text-left min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeTheme.hex }}
                  />
                  <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-500">
                    {config.teamNames[currentTeam - 1] || `Team ${currentTeam}`}&apos;s Turn
                  </span>
                </div>

                <AnimatePresence mode="popLayout" initial={false}>
                  {latestItem && (
                    <motion.div
                      key={latestItem.id}
                      initial={{ opacity: 0, y: 18, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -16, scale: 0.92 }}
                      transition={LISTENUP_SPRING}
                      className="flex flex-wrap items-baseline justify-center sm:justify-start gap-1 max-w-full"
                    >
                      {(() => {
                        const word = latestItem.text.toUpperCase();
                        const isX = word.length >= 2 && word.endsWith('X');
                        const highlightIdx = isX ? word.length - 2 : word.length - 1;
                        return (
                          <div
                            className="text-4xl sm:text-6xl md:text-7xl font-bold tracking-wide text-[#0c2d57] leading-none break-all"
                            style={{ fontFamily: '"Fredoka", "Baloo 2", sans-serif' }}
                          >
                            <span>{word.slice(0, highlightIdx)}</span>
                            <motion.span
                              initial={{ scale: 0.75 }}
                              animate={{ scale: 1 }}
                              transition={LISTENUP_SNAPPY}
                              className="inline-flex items-center justify-center px-2.5 sm:px-3.5 py-0.5 mx-0.5 rounded-2xl bg-gradient-to-b from-[#fde047] to-[#f59e0b] text-[#0c2d57] shadow-[0_6px_18px_rgba(245,158,11,0.38)] border-2 border-white align-baseline"
                            >
                              {word[highlightIdx]}
                            </motion.span>
                            {isX && <span className="opacity-45">{word.slice(-1)}</span>}
                          </div>
                        );
                      })()}
                    </motion.div>
                  )}
                </AnimatePresence>

                <p className="text-xs sm:text-sm font-bold text-slate-500 mt-3">
                  Next word starts with{' '}
                  <span className="font-black text-[#0284c7] uppercase">
                    &ldquo;{targetLetter.toUpperCase()}&rdquo;
                  </span>
                  {latestItem?.text.toLowerCase().endsWith('x') && (
                    <span className="text-slate-400"> (X skipped)</span>
                  )}
                </p>
              </div>

              {/* Right: SVG Circular Turn Countdown Ring */}
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center shrink-0 rounded-full bg-sky-50/90 border-2 border-sky-100 shadow-inner">
                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 80 80">
                  <circle
                    cx="40"
                    cy="40"
                    r={ringRadius}
                    fill="none"
                    stroke="#e0f2fe"
                    strokeWidth="6"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={ringRadius}
                    fill="none"
                    stroke={
                      turnTimeLeft <= 5
                        ? '#e11d48'
                        : turnTimeLeft <= 10
                          ? '#f59e0b'
                          : activeTheme.stroke
                    }
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset,stroke] duration-500 ease-linear"
                  />
                </svg>
                <div className="flex flex-col items-center leading-none">
                  <span
                    className={`text-3xl sm:text-4xl font-bold tabular-nums ${
                      turnTimeLeft <= 5 ? 'text-rose-600' : 'text-[#0c2d57]'
                    }`}
                    style={{ fontFamily: '"Fredoka", "Plus Jakarta Sans", sans-serif' }}
                  >
                    <RollingNumber value={turnTimeLeft} />
                  </span>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mt-0.5">
                    sec
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Word Input Form + Spring Error Toast */}
            <div className="relative pt-1">
              <AnimatePresence>
                {error && gameState === 'playing' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.94 }}
                    transition={LISTENUP_SNAPPY}
                    className="mb-3 px-4 py-2 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-700 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs"
                  >
                    <XCircle size={16} className="text-rose-500 shrink-0" />
                    <span>{error}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.form
                onSubmit={validateAndSubmitWord}
                key={shakeTrigger}
                animate={shakeTrigger > 0 ? { x: [0, -10, 10, -7, 7, 0] } : { x: 0 }}
                transition={{ type: 'tween', duration: 0.36 }}
                className="flex items-stretch gap-2.5 sm:gap-3"
              >
                <div className="flex-1 flex items-center rounded-2xl bg-sky-50/75 border-2 border-sky-200 focus-within:border-[#0284c7] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(2,132,199,0.14)] transition-all overflow-hidden">
                  {/* Animated Target Letter Tile */}
                  <motion.div
                    key={targetLetter}
                    initial={{ scale: 0.72, rotate: -8 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={LISTENUP_SNAPPY}
                    className="m-1.5 w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center text-white text-2xl sm:text-3xl font-bold uppercase shadow-sm shrink-0"
                    style={{
                      backgroundColor: activeTheme.hex,
                      fontFamily: '"Fredoka", "Baloo 2", sans-serif',
                    }}
                  >
                    {targetLetter}
                  </motion.div>

                  <input
                    ref={inputRef}
                    type="text"
                    value={currentInput}
                    onChange={(e) => {
                      playTone('type', isMutedRef.current);
                      setCurrentInput(e.target.value);
                      if (error) setError('');
                    }}
                    disabled={gameState !== 'playing' || isPaused || isLoading}
                    placeholder={`Type a word starting with "${targetLetter.toUpperCase()}"...`}
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={30}
                    className="w-full bg-transparent px-2 sm:px-3 py-3.5 text-lg sm:text-2xl font-extrabold text-[#0c2d57] placeholder:text-slate-400 placeholder:font-semibold focus:outline-none disabled:opacity-50"
                    style={{ fontFamily: '"Fredoka", "Plus Jakarta Sans", sans-serif' }}
                  />

                  {/* Live +N pts preview */}
                  <AnimatePresence>
                    {previewMatchesLetter && !isLoading && (
                      <motion.span
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        className="mr-3 px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-700 font-black text-xs tabular-nums shrink-0"
                      >
                        +{cleanPreviewWord.length} pts
                      </motion.span>
                    )}
                  </AnimatePresence>

                  {isLoading && (
                    <div className="mr-3.5 text-sky-600 shrink-0">
                      <Loader2 size={22} className="animate-spin" />
                    </div>
                  )}
                </div>

                <MagneticButton
                  type="submit"
                  disabled={
                    gameState !== 'playing' || isPaused || isLoading || !currentInput.trim()
                  }
                  className="px-5 sm:px-8 rounded-2xl bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] hover:brightness-105 disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 text-white font-black text-sm sm:text-base shadow-[0_8px_20px_rgba(37,99,235,0.32)] disabled:shadow-none flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed shrink-0 whitespace-nowrap"
                >
                  <Send size={17} />
                  <span className="hidden sm:inline">Submit</span>
                </MagneticButton>
              </motion.form>
            </div>

            {/* PAUSE OVERLAY */}
            <AnimatePresence>
              {isPaused && gameState === 'playing' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="absolute inset-0 z-30 bg-white/88 backdrop-blur-md flex flex-col items-center justify-center gap-4 p-6"
                >
                  <div
                    className="text-3xl sm:text-4xl font-bold text-[#0c2d57]"
                    style={{ fontFamily: '"Fredoka", "Baloo 2", sans-serif' }}
                  >
                    Game Paused
                  </div>
                  <MagneticButton
                    type="button"
                    onClick={() => setIsPaused(false)}
                    className="px-7 py-3 rounded-full bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-white font-black text-base border-2 border-[#fde047] shadow-lg flex items-center gap-2 cursor-pointer"
                  >
                    <Play size={18} className="fill-current" />
                    <span>Resume</span>
                  </MagneticButton>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </main>

        {/* STAGE 3: ROUND RESULT / VICTORY MODAL */}
        <AnimatePresence>
          {gameState === 'gameover' && (() => {
            let maxScore = -Infinity;
            let winnerIds: number[] = [];
            for (let i = 1; i <= config.teamCount; i++) {
              const sc = scores[`t${i}`] ?? 0;
              if (sc > maxScore) {
                maxScore = sc;
                winnerIds = [i];
              } else if (sc === maxScore) {
                winnerIds.push(i);
              }
            }
            const isTie = winnerIds.length > 1;
            const wId = winnerIds[0] || 1;
            const wTheme = TEAM_THEMES[wId] || TEAM_THEMES[1];
            const hasGrandChampion = Object.values(teamWins).some(
              (wins) => wins >= config.targetWins
            );

            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 bg-[#081f4d]/65 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
              >
                {!isTie && (
                  <Confetti
                    width={viewportSize.width}
                    height={viewportSize.height}
                    recycle={false}
                    numberOfPieces={220}
                  />
                )}

                <motion.div
                  initial={{ opacity: 0, scale: 0.88, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={LISTENUP_SPRING}
                  className="relative w-full max-w-2xl rounded-[32px] bg-white border-[4px] border-sky-200 shadow-[0_28px_70px_rgba(8,31,77,0.45)] p-6 sm:p-8 flex flex-col items-center text-center gap-5"
                >
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-xs font-black uppercase tracking-widest text-sky-600">
                      {hasGrandChampion
                        ? 'Grand Champion'
                        : endReason || 'Round Complete'}
                    </span>
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center text-white shadow-lg mt-1"
                      style={{ backgroundColor: isTie ? '#64748b' : wTheme.hex }}
                    >
                      <Trophy size={34} className="text-amber-300" />
                    </div>
                    <h2
                      className="text-3xl sm:text-5xl font-bold text-[#0c2d57] mt-2"
                      style={{ fontFamily: '"Fredoka", "Baloo 2", sans-serif' }}
                    >
                      {isTie ? "It's a Tie!" : `${config.teamNames[wId - 1]} Wins!`}
                    </h2>
                    <div
                      className="text-4xl sm:text-5xl font-black tabular-nums"
                      style={{
                        color: isTie ? '#475569' : wTheme.hex,
                        fontFamily: '"Fredoka", "Plus Jakarta Sans", sans-serif',
                      }}
                    >
                      <RollingNumber value={maxScore} />{' '}
                      <span className="text-base font-extrabold text-slate-400">pts</span>
                    </div>
                  </div>

                  {/* Team Scores Grid */}
                  <div className="w-full grid grid-cols-2 gap-2.5">
                    {Array.from({ length: config.teamCount }).map((_, idx) => {
                      const tId = idx + 1;
                      const tTheme = TEAM_THEMES[tId] || TEAM_THEMES[1];
                      const isWinner = winnerIds.includes(tId);
                      return (
                        <div
                          key={tId}
                          className={`rounded-2xl p-3.5 border-2 flex items-center justify-between gap-2 ${
                            isWinner
                              ? 'bg-sky-50 border-sky-300'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="text-left min-w-0">
                            <div className="text-xs font-black text-[#0c2d57] truncate">
                              {config.teamNames[idx]}
                            </div>
                            <div className="flex items-center gap-1 mt-1">
                              {Array.from({ length: Math.min(config.targetWins, 10) }).map(
                                (_, wIdx) => (
                                  <Trophy
                                    key={wIdx}
                                    size={11}
                                    className={
                                      wIdx < (teamWins[`t${tId}`] || 0)
                                        ? 'text-amber-500 fill-amber-400'
                                        : 'text-slate-300'
                                    }
                                  />
                                )
                              )}
                            </div>
                          </div>
                          <span
                            className="text-2xl font-black tabular-nums"
                            style={{
                              color: tTheme.hex,
                              fontFamily: '"Fredoka", "Plus Jakarta Sans", sans-serif',
                            }}
                          >
                            {scores[`t${tId}`] ?? 0}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Clean Stats Row */}
                  <div className="w-full rounded-2xl bg-sky-50/80 border border-sky-200 px-5 py-3 flex items-center justify-around gap-4">
                    <div>
                      <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Words Linked
                      </div>
                      <div
                        className="text-2xl font-bold text-[#0284c7] tabular-nums"
                        style={{ fontFamily: '"Fredoka", sans-serif' }}
                      >
                        {Math.max(0, wordChain.length - 1)}
                      </div>
                    </div>
                    <div className="w-px h-9 bg-sky-200" />
                    <div>
                      <div className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                        Longest Word
                      </div>
                      <div
                        className="text-xl font-bold text-rose-600 uppercase"
                        style={{ fontFamily: '"Fredoka", sans-serif' }}
                      >
                        {longestWord || '—'}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <MagneticButton
                      type="button"
                      onClick={() => setGameState('lobby')}
                      className="px-5 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0c2d57] font-black text-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings size={16} />
                      <span>Setup</span>
                    </MagneticButton>

                    {!hasGrandChampion && (
                      <MagneticButton
                        type="button"
                        onClick={() => startFreshMatch(false)}
                        className="px-6 py-2.5 rounded-full bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-white font-black text-sm border-2 border-[#fde047] shadow-md flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play size={16} className="fill-current" />
                        <span>Next Round</span>
                      </MagneticButton>
                    )}

                    <MagneticButton
                      type="button"
                      onClick={() => startFreshMatch(true)}
                      className="px-6 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow-md flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check size={16} strokeWidth={3} />
                      <span>New Match</span>
                    </MagneticButton>
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
