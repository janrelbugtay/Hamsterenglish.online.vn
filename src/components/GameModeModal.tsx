import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Wrench,
  Camera,
  Gamepad2,
  Users,
  LayoutGrid,
  Play,
  BookOpen,
  Presentation,
  Share2,
  Volume2,
  Eye,
  EyeOff,
  ListChecks,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Check,
  Search,
  Award,
  Layers,
  ArrowLeft,
  RefreshCw,
  VolumeX,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { GameCategoryId } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { CreateHomeworkModal } from './CreateHomeworkModal';
import { UnifiedStudyMode } from './UnifiedStudyMode';
import {
  extractSingleWordFlashcardItems,
  isOneWordFlashcardPlayableInSumo,
} from './FlashcardWordCombatArena';

import {
  hamscanCardImg,
  treasureGoCardImg,
  mosquitoSlapCardImg,
  hamsterPaintballCardImg,
  flashcardsCardImg,
  videoQuizCardImg,
  bubblePopCardImg,
  rollerCoasterQuizCardImg,
  yogaQuizCardImg,
  hamsterCombatCardImg,
  pushWarsCardImg,
  phaoDatCardImg,
  nemConCardImg,
  mysteryBoxCardImg,
  bubbleIslandCardImg,
  sharkAttackCardImg,
  familyFeudCardImg,
  ticTacToeCardImg,
  magicBallCardImg,
  listenUpCardImg,
} from '../data/gameCardArt';
import {
  FLASHCARD_GAME_MODES,
  FlashcardPlayMode,
} from './flashcardGames/flashcardGameUtils';

export type PlayableGameMode =
  | 'hamscan'
  | 'treasure-go'
  | 'bubble-pop'
  | 'roller-coaster-quiz'
  | 'hamster-paintball'
  | 'slap-and-chop'
  | 'shark-attack'
  | 'yoga-quiz'
  | 'sumo'
  | 'push-wars'
  | 'phao-dat'
  | 'nem-con'
  | 'bubble-sentence-pro'
  | 'mystery-box'
  | 'tic-tac-toe'
  | 'flashcards-match'
  | 'hamster-pop-quiz'
  | 'family-feud'
  | 'magic-ball'
  | 'listen-up';

export interface GameModeSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  gameData: any;
  onSelectMode: (mode: PlayableGameMode, adaptedGameData: any) => void;
  publishedGames?: Record<string, boolean>;
  fullTabPage?: boolean;
  initialShowFlashcardsPicker?: boolean;
}

interface GameOptionConfig {
  id: PlayableGameMode;
  title: string;
  shortAction: string;
  tagline: string;
  description: string;
  players: string;
  category: GameCategoryId;
  emoji: string;
  image: string;
  fallbackImage?: string;
  gradient: string;
  cardBg: string;
  cardBorder: string;
  btnBg: string;
  btnShadow: string;
  accentText: string;
}

const GAME_CATEGORY_SECTIONS: {
  id: GameCategoryId;
  title: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accentText: string;
}[] = [
  {
    id: 'classroom-tools',
    title: 'Classroom Tools',
    icon: Wrench,
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'ar-camera',
    title: 'AR Camera Games',
    icon: Camera,
    accentText: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'board-trivia',
    title: 'Board Trivia & Team Games',
    icon: Gamepad2,
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'multiplayer-games',
    title: 'Multiplayer Games',
    icon: Users,
    accentText: 'text-purple-600 dark:text-purple-400',
  },
];

export const PLAYABLE_GAME_OPTIONS: GameOptionConfig[] = [
  // 1. Classroom Tools
  {
    id: 'flashcards-match',
    title: 'Flashcards & Match',
    shortAction: 'Play in Flash Match',
    tagline: '3D Flip Cards & Timed Pair Grid',
    description: 'Study questions as 3D flip flashcards or race the timer to match questions with answers!',
    players: 'Solo / Class · Memory & Review',
    category: 'classroom-tools',
    emoji: '🎴',
    image: flashcardsCardImg,
    fallbackImage: flashcardsCardImg,
    gradient: 'from-violet-500 via-purple-500 to-fuchsia-600',
    cardBg: 'bg-purple-50/70 dark:bg-purple-950/25 hover:bg-purple-100/80 dark:hover:bg-purple-900/35',
    cardBorder: 'border-purple-200 dark:border-purple-800/70',
    btnBg: 'bg-purple-600 hover:bg-purple-700',
    btnShadow: 'shadow-[0_4px_0_#581c87]',
    accentText: 'text-purple-600 dark:text-purple-400',
  },
  {
    id: 'hamster-pop-quiz',
    title: 'Video Quiz',
    shortAction: 'Play in Video Quiz',
    tagline: 'Interactive Video Checkpoints',
    description: 'Play any video with live timestamped pop-up quiz checkpoints.',
    players: '1 Player / Class · Video Quiz',
    category: 'classroom-tools',
    emoji: '🎬',
    image: videoQuizCardImg,
    fallbackImage: videoQuizCardImg,
    gradient: 'from-amber-400 via-pink-500 to-purple-600',
    cardBg: 'bg-purple-50/70 dark:bg-purple-950/25 hover:bg-purple-100/80 dark:hover:bg-purple-900/35',
    cardBorder: 'border-purple-200 dark:border-purple-800/70',
    btnBg: 'bg-amber-500 hover:bg-amber-600',
    btnShadow: 'shadow-[0_4px_0_#b45309]',
    accentText: 'text-amber-600 dark:text-amber-400',
  },

  {
    id: 'hamscan',
    title: 'HamScan',
    shortAction: 'Play in HamScan',
    tagline: 'Optical Classroom Response System',
    description: 'Students hold up rotatable A/B/C/D HamTag cards while Professor Hammy scans the classroom in seconds!',
    players: 'Classroom · Optical Card Scanner',
    category: 'classroom-tools',
    emoji: '📱',
    image: hamscanCardImg,
    gradient: 'from-blue-600 via-indigo-600 to-violet-600',
    cardBg: 'bg-blue-50/70 dark:bg-blue-950/25 hover:bg-blue-100/80 dark:hover:bg-blue-900/35',
    cardBorder: 'border-blue-200 dark:border-blue-800/70',
    btnBg: 'bg-blue-600 hover:bg-blue-700',
    btnShadow: 'shadow-[0_4px_0_#1e40af]',
    accentText: 'text-blue-600 dark:text-blue-400',
  },

  // 2. AR Camera Games
  {
    id: 'treasure-go',
    title: 'TreasureGo',
    shortAction: 'Play in TreasureGo',
    tagline: 'Multiplayer AR Classroom Treasure Hunt',
    description: 'Students scan the classroom on mobile to discover glowing 3D chests, solve challenges, and defeat the Treasure Guardian!',
    players: 'Multiplayer · AR QR & PIN',
    category: 'ar-camera',
    emoji: '🧭',
    image: treasureGoCardImg,
    gradient: 'from-amber-500 via-emerald-600 to-slate-900',
    cardBg: 'bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-900/35',
    cardBorder: 'border-amber-300 dark:border-amber-700/70',
    btnBg: 'bg-amber-500 hover:bg-amber-600',
    btnShadow: 'shadow-[0_4px_0_#b45309]',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'slap-and-chop',
    title: 'Mosquito Slap',
    shortAction: 'Play in Mosquito Slap',
    tagline: '3D Two-Glove Mosquito Slap AR',
    description: 'Track both hands on camera and clap your 3D gloves together over buzzing mosquitoes to slap the right answer!',
    players: '1–2 Players · Camera / Mouse',
    category: 'ar-camera',
    emoji: '🦟',
    image: mosquitoSlapCardImg,
    gradient: 'from-purple-600 via-indigo-600 to-sky-500',
    cardBg: 'bg-purple-50/70 dark:bg-purple-950/25 hover:bg-purple-100/80 dark:hover:bg-purple-900/35',
    cardBorder: 'border-purple-200 dark:border-purple-800/70',
    btnBg: 'bg-purple-600 hover:bg-purple-700',
    btnShadow: 'shadow-[0_4px_0_#581c87]',
    accentText: 'text-purple-600 dark:text-purple-400',
  },
  {
    id: 'bubble-pop',
    title: 'Bubble Pop',
    shortAction: 'Play in Bubble Pop',
    tagline: 'Motion Camera & Bubble Popping',
    description: 'Use your hand on camera or mouse to pop floating answer bubbles before time runs out.',
    players: '1–2 Players · Camera / Mouse',
    category: 'ar-camera',
    emoji: '🫧',
    image: bubblePopCardImg,
    fallbackImage: bubblePopCardImg,
    gradient: 'from-blue-500 via-sky-500 to-cyan-500',
    cardBg: 'bg-blue-50/70 dark:bg-blue-950/25 hover:bg-blue-100/80 dark:hover:bg-blue-900/35',
    cardBorder: 'border-blue-200 dark:border-blue-800/70',
    btnBg: 'bg-blue-600 hover:bg-blue-700',
    btnShadow: 'shadow-[0_4px_0_#1e3a8a]',
    accentText: 'text-blue-600 dark:text-blue-400',
  },
  {
    id: 'roller-coaster-quiz',
    title: 'Roller Coaster Quiz',
    shortAction: 'Play in Coaster Quiz',
    tagline: '3D Theme Park 2-Track Split',
    description: 'Ride a 3D roller coaster with Captain Hammy! Lean, tap, or tilt Left/Right before each track split!',
    players: '1 Player / Class · Tilt / Touch / Keys',
    category: 'ar-camera',
    emoji: '🎢',
    image: rollerCoasterQuizCardImg,
    gradient: 'from-red-500 via-orange-500 to-amber-500',
    cardBg: 'bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-900/35',
    cardBorder: 'border-amber-200 dark:border-amber-800/70',
    btnBg: 'bg-amber-500 hover:bg-amber-600',
    btnShadow: 'shadow-[0_4px_0_#b45309]',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'yoga-quiz',
    title: 'Yoga Quiz',
    shortAction: 'Play in Yoga',
    tagline: 'Mindful Poses & Arena Balance',
    description: 'Match answers with fun physical yoga poses while battling in the outdoor park arena.',
    players: 'Whole Class · Active Movement',
    category: 'ar-camera',
    emoji: '🧘‍♀️',
    image: yogaQuizCardImg,
    gradient: 'from-emerald-400 via-teal-500 to-cyan-600',
    cardBg: 'bg-emerald-50/70 dark:bg-emerald-950/25 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/35',
    cardBorder: 'border-emerald-200 dark:border-emerald-800/70',
    btnBg: 'bg-emerald-600 hover:bg-emerald-700',
    btnShadow: 'shadow-[0_4px_0_#065f46]',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },

  // 3. Board Trivia & Team Games
  {
    id: 'sumo',
    title: 'Hamster Combat',
    shortAction: 'Play Hamster Combat',
    tagline: '3D Fighting Arena · Combos & K.O. Battles',
    description: 'Choose from 9 3D fighters, answer fast to unleash 2x–3x combos, and knock out your rival.',
    players: '2 Teams · Split or Single Q',
    category: 'board-trivia',
    emoji: '⚔️',
    image: hamsterCombatCardImg,
    fallbackImage: hamsterCombatCardImg,
    gradient: 'from-rose-500 via-red-500 to-amber-500',
    cardBg: 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-900/35',
    cardBorder: 'border-rose-200 dark:border-rose-800/70',
    btnBg: 'bg-rose-600 hover:bg-rose-700',
    btnShadow: 'shadow-[0_4px_0_#881337]',
    accentText: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'push-wars',
    title: 'Push Wars',
    shortAction: 'Play Push Wars',
    tagline: '3D Color Territory Push · Team Blue vs Team Pink',
    description: 'Pick your 3D character and answer fast to push your team color across the entire screen until you conquer 100%!',
    players: '2 Teams · Full-Screen Color Push',
    category: 'board-trivia',
    emoji: '💥',
    image: pushWarsCardImg,
    fallbackImage: hamsterCombatCardImg,
    gradient: 'from-blue-600 via-fuchsia-500 to-pink-500',
    cardBg: 'bg-pink-50/70 dark:bg-pink-950/25 hover:bg-pink-100/80 dark:hover:bg-pink-900/35',
    cardBorder: 'border-pink-200 dark:border-pink-800/70',
    btnBg: 'bg-pink-600 hover:bg-pink-700',
    btnShadow: 'shadow-[0_4px_0_#9d174d]',
    accentText: 'text-pink-600 dark:text-pink-400',
  },
  {
    id: 'phao-dat',
    title: 'Pháo Đất',
    shortAction: 'Play Pháo Đất',
    tagline: 'Vietnamese Clay Firecracker Slam · 2–6 Teams',
    description: 'Mold the hollow clay boat, hoist it high, slam it for a thunderous POP, and battle with Baamboozle power-ups!',
    players: '2–6 Teams · Clay Slam Classroom Quiz',
    category: 'board-trivia',
    emoji: '🧨',
    image: phaoDatCardImg,
    fallbackImage: mysteryBoxCardImg,
    gradient: 'from-red-600 via-orange-500 to-amber-500',
    cardBg: 'bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-900/35',
    cardBorder: 'border-amber-200 dark:border-amber-800/70',
    btnBg: 'bg-red-600 hover:bg-red-700',
    btnShadow: 'shadow-[0_4px_0_#991b1b]',
    accentText: 'text-red-600 dark:text-amber-400',
  },
  {
    id: 'nem-con',
    title: 'Ném Còn',
    shortAction: 'Play Ném Còn',
    tagline: 'Vietnamese Festival Con Ball Throwing · 2 Teams',
    description: 'Answer English quizzes, roll random power (1–100), aim the semicircular angle gauge against live wind, and throw through the bamboo ring!',
    players: '2 Teams · Festival Throwing Arcade',
    category: 'board-trivia',
    emoji: '🎯',
    image: nemConCardImg,
    fallbackImage: phaoDatCardImg,
    gradient: 'from-amber-500 via-red-500 to-rose-600',
    cardBg: 'bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-900/35',
    cardBorder: 'border-amber-200 dark:border-amber-800/70',
    btnBg: 'bg-rose-600 hover:bg-rose-700',
    btnShadow: 'shadow-[0_4px_0_#9f1239]',
    accentText: 'text-rose-600 dark:text-amber-400',
  },
  {
    id: 'mystery-box',
    title: 'Mystery Box',
    shortAction: 'Play in Mystery Box',
    tagline: 'Numbered Boxes (1–30) & Surprises',
    description: 'Pick numbered boxes, answer questions, and decide whether to keep or gift the mystery reward!',
    players: '2–8 Teams · Classroom Game Show',
    category: 'board-trivia',
    emoji: '🎁',
    image: mysteryBoxCardImg,
    gradient: 'from-amber-500 via-orange-500 to-yellow-500',
    cardBg: 'bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-900/35',
    cardBorder: 'border-amber-200 dark:border-amber-800/70',
    btnBg: 'bg-amber-500 hover:bg-amber-600',
    btnShadow: 'shadow-[0_4px_0_#b45309]',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'bubble-sentence-pro',
    title: 'Bubble Island',
    shortAction: 'Play in Bubble Island',
    tagline: 'Floating Island A, B, C, D Quiz',
    description: 'Pop floating A, B, C, D island bubbles in a sunny sky & ocean arcade environment.',
    players: '1 Player / Class · Arcade Quiz',
    category: 'board-trivia',
    emoji: '🏝️',
    image: bubbleIslandCardImg,
    gradient: 'from-sky-400 via-blue-500 to-indigo-600',
    cardBg: 'bg-sky-50/70 dark:bg-sky-950/25 hover:bg-sky-100/80 dark:hover:bg-sky-900/35',
    cardBorder: 'border-sky-200 dark:border-sky-800/70',
    btnBg: 'bg-sky-500 hover:bg-sky-600',
    btnShadow: 'shadow-[0_4px_0_#0369a1]',
    accentText: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'shark-attack',
    title: 'Shark Attack',
    shortAction: 'Play in Shark Attack',
    tagline: 'Staircase Showdown vs Megalodon',
    description: '2-player or vs AI battle on twin staircases! Wrong answers make you climb closer to the shark jaws!',
    players: '1–2 Players · WASD vs Arrows / AI',
    category: 'board-trivia',
    emoji: '🦈',
    image: sharkAttackCardImg,
    gradient: 'from-cyan-500 via-blue-600 to-slate-900',
    cardBg: 'bg-cyan-50/70 dark:bg-cyan-950/25 hover:bg-cyan-100/80 dark:hover:bg-cyan-900/35',
    cardBorder: 'border-cyan-200 dark:border-cyan-800/70',
    btnBg: 'bg-cyan-600 hover:bg-cyan-700',
    btnShadow: 'shadow-[0_4px_0_#0e7490]',
    accentText: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    id: 'family-feud',
    title: 'Family Feud',
    shortAction: 'Play in Family Feud',
    tagline: 'Survey Flip Board & Strike Buzzer',
    description: 'Flip the numbered survey board slots, guess top answers, and avoid the triple red X strike!',
    players: '2 Teams · TV Game Show',
    category: 'board-trivia',
    emoji: '🔔',
    image: familyFeudCardImg,
    gradient: 'from-yellow-400 via-amber-500 to-orange-600',
    cardBg: 'bg-yellow-50/70 dark:bg-yellow-950/25 hover:bg-yellow-100/80 dark:hover:bg-yellow-900/35',
    cardBorder: 'border-yellow-300 dark:border-yellow-800/70',
    btnBg: 'bg-orange-500 hover:bg-orange-600',
    btnShadow: 'shadow-[0_4px_0_#9a3412]',
    accentText: 'text-orange-600 dark:text-orange-400',
  },

  // 4. Multiplayer Games
  {
    id: 'listen-up',
    title: 'ListenUp!',
    shortAction: 'Play ListenUp!',
    tagline: 'Single Device & Live Multiplayer Cambridge IELTS Listening',
    description: 'Host plays Cambridge IELTS audio clips while students type what they hear — +1 pt per correct word with live student leaderboards!',
    players: 'Single Device & Multiplayer · QR & PIN',
    category: 'multiplayer-games',
    emoji: '🎧',
    image: listenUpCardImg,
    fallbackImage: listenUpCardImg,
    gradient: 'from-sky-500 via-blue-600 to-pink-500',
    cardBg: 'bg-sky-50/70 dark:bg-sky-950/25 hover:bg-sky-100/80 dark:hover:bg-sky-900/35',
    cardBorder: 'border-sky-300 dark:border-sky-700/70',
    btnBg: 'bg-sky-600 hover:bg-sky-700',
    btnShadow: 'shadow-[0_4px_0_#0369a1]',
    accentText: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'magic-ball',
    title: 'Magic Ball',
    shortAction: 'Play Magic Ball',
    tagline: 'Single Device & Live Multiplayer Poké Ball Reveal',
    description: 'Host shows the mystery Magic Ball while student devices pick options — click Show to reveal and award +1 pt with live scoring!',
    players: 'Single Device & Multiplayer · QR & PIN',
    category: 'multiplayer-games',
    emoji: '🔴',
    image: magicBallCardImg,
    fallbackImage: magicBallCardImg,
    gradient: 'from-red-500 via-rose-600 to-amber-500',
    cardBg: 'bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-900/35',
    cardBorder: 'border-rose-300 dark:border-rose-700/70',
    btnBg: 'bg-rose-600 hover:bg-rose-700',
    btnShadow: 'shadow-[0_4px_0_#9f1239]',
    accentText: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'hamster-paintball',
    title: 'Hamster Paintball',
    shortAction: 'Play in Paintball',
    tagline: '3D Multiplayer Lobby (QR & Room Code)',
    description: 'Generates a live Room Code & QR on www.teacherjanenglish.com! Students join the lobby and battle in 3D speedball.',
    players: 'Multiplayer · QR & Code Lobby',
    category: 'multiplayer-games',
    emoji: '🐹🎯',
    image: hamsterPaintballCardImg,
    fallbackImage: hamsterPaintballCardImg,
    gradient: 'from-lime-500 via-emerald-600 to-slate-900',
    cardBg: 'bg-lime-50/70 dark:bg-lime-950/25 hover:bg-lime-100/80 dark:hover:bg-lime-900/35',
    cardBorder: 'border-lime-300 dark:border-lime-700/70',
    btnBg: 'bg-lime-600 hover:bg-lime-700',
    btnShadow: 'shadow-[0_4px_0_#3f6212]',
    accentText: 'text-lime-600 dark:text-lime-400',
  },
  {
    id: 'tic-tac-toe',
    title: 'Tic-Tac-Toe Battle',
    shortAction: 'Play in Tic-Tac-Toe',
    tagline: '3×3 Tactical Grid & Steal Phase',
    description: 'Team X vs Team O! Answer questions to claim grid squares, block opponents, or steal turns.',
    players: '2 Teams · Local or Live Room',
    category: 'multiplayer-games',
    emoji: '⚔️',
    image: ticTacToeCardImg,
    gradient: 'from-indigo-500 via-purple-600 to-pink-500',
    cardBg: 'bg-indigo-50/70 dark:bg-indigo-950/25 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/35',
    cardBorder: 'border-indigo-200 dark:border-indigo-800/70',
    btnBg: 'bg-indigo-600 hover:bg-indigo-700',
    btnShadow: 'shadow-[0_4px_0_#3730a3]',
    accentText: 'text-indigo-600 dark:text-indigo-400',
  },
];

export function isVideoQuizData(gameData: any): boolean {
  if (!gameData) return false;
  if (typeof gameData === 'string') {
    const norm = gameData.toLowerCase().trim().replace(/[-_ ]+/g, '');
    return norm === 'hamsterpopquiz' || norm === 'hamsterpop' || norm === 'videoquiz';
  }
  const candidates = [gameData.gameType, gameData.originalGameType].filter(Boolean);
  for (const rawCandidate of candidates) {
    const normalized = String(rawCandidate).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (normalized === 'hamsterpopquiz' || normalized === 'hamsterpop' || normalized === 'videoquiz') {
      return true;
    }
  }
  if (typeof gameData.videoUrl === 'string' && gameData.videoUrl.trim() !== '') {
    return true;
  }
  const rawQuestions =
    Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0
      ? gameData.customQuestions
      : Array.isArray(gameData.questions) && gameData.questions.length > 0
      ? gameData.questions
      : null;
  if (
    rawQuestions &&
    rawQuestions.some((q: any) => q && typeof q.timeTrigger === 'number' && q.timeTrigger > 0)
  ) {
    return true;
  }
  return false;
}

export function isUniversalGamePayload(gameData: any): boolean {
  if (!gameData || typeof gameData !== 'object') return false;
  if (gameData.isUniversalGame === true) return true;
  if (Array.isArray(gameData.universalItems) && gameData.universalItems.length > 0) return true;
  const candidates = [gameData.originalGameType, gameData.gameType].filter(Boolean);
  for (const rawCandidate of candidates) {
    const normalized = String(rawCandidate).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (normalized === 'universalcreator' || normalized === 'universalgame' || normalized === 'universal') {
      return true;
    }
  }
  return false;
}

export function isFlashcardsOnlyData(gameData: any): boolean {
  if (!gameData) return false;
  if (isUniversalGamePayload(gameData)) return false;
  if (typeof gameData === 'string') {
    const norm = gameData.toLowerCase().trim().replace(/[-_ ]+/g, '');
    return norm === 'flashcardsmatch' || norm === 'flashmatch' || norm === 'flashcards';
  }
  const candidates = [gameData.originalGameType, gameData.gameType].filter(Boolean);
  for (const rawCandidate of candidates) {
    const normalized = String(rawCandidate).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (normalized === 'flashcardsmatch' || normalized === 'flashmatch' || normalized === 'flashcards') {
      return true;
    }
  }
  if (
    Array.isArray(gameData.cards) &&
    gameData.cards.length > 0 &&
    !(Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0) &&
    !(Array.isArray(gameData.questions) && gameData.questions.length > 0)
  ) {
    return true;
  }
  return false;
}

const EXPLICIT_NON_MYSTERY_BOX_MODES = new Set([
  'hamscan',
  'bubblepop',
  'rollercoasterquiz',
  'coasterquiz',
  'hamsterpaintball',
  'paintball',
  'slapandchop',
  'slapchop',
  'mosquitoslap',
  'sharkattack',
  'sharkstairs',
  'sumo',
  'sumotags',
  'sumoshowdown',
  'pushwars',
  'yoga',
  'yogaquiz',
  'bubbleisland',
  'bubblesentencepro',
  'tictactoe',
  'tictactoebattle',
  'familyfeud',
  'treasurego',
  'treasureverse',
  'magicball',
]);

function isExplicitNonMysteryBoxGameType(gameData: any): boolean {
  if (!gameData || typeof gameData !== 'object') return false;
  const candidates = [gameData.originalGameType, gameData.gameType].filter(Boolean);
  for (const rawCandidate of candidates) {
    const normalized = String(rawCandidate).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (EXPLICIT_NON_MYSTERY_BOX_MODES.has(normalized)) {
      return true;
    }
  }
  return false;
}

export function hasSingleAnswerQuestions(gameData: any): boolean {
  if (!gameData || typeof gameData !== 'object') return false;
  if (isVideoQuizData(gameData)) return false;
  if (isUniversalGamePayload(gameData)) return false;
  if (isFlashcardsOnlyData(gameData)) return false;
  // Never hijack games explicitly created in a dedicated mode (e.g. Mosquito Slap, Bubble Pop, Sumo)
  // into Mystery-Box-only even if one question has fewer than 2 filled options.
  if (isExplicitNonMysteryBoxGameType(gameData)) return false;
  const rawQuestions =
    Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0
      ? gameData.customQuestions
      : Array.isArray(gameData.questions) && gameData.questions.length > 0
      ? gameData.questions
      : null;

  if (!rawQuestions || rawQuestions.length === 0) return false;

  return rawQuestions.some((q: any) => {
    if (!q || typeof q !== 'object') return false;
    const opts = Array.isArray(q.options)
      ? q.options
          .map((o: any) =>
            typeof o === 'string' ? o : o?.text || o?.image || o?.imageUrl || o?.media || ''
          )
          .filter((s: string) => s.trim() !== '')
      : Array.isArray(q.answers)
      ? q.answers
          .map((a: any) =>
            typeof a === 'string' ? a : a?.text || a?.image || a?.imageUrl || a?.media || ''
          )
          .filter((s: string) => s.trim() !== '')
      : [];
    return opts.length <= 1;
  });
}

export function detectOriginalGameMode(gameData: any): PlayableGameMode {
  if (!gameData) return 'mystery-box';
  if (isVideoQuizData(gameData)) return 'hamster-pop-quiz';
  if (isFlashcardsOnlyData(gameData)) return 'flashcards-match';

  const candidates = [gameData.originalGameType, gameData.gameType].filter(Boolean);
  for (const rawCandidate of candidates) {
    const normalized = String(rawCandidate).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (normalized === 'universalcreator' || normalized === 'universalgame') return 'mystery-box';
    if (normalized === 'hamscan') return 'hamscan';
    if (normalized === 'treasurego' || normalized === 'treasureverse') return 'treasure-go';
    if (normalized === 'magicball') return 'magic-ball';
    if (normalized === 'listenup') return 'listen-up';
    if (normalized === 'bubblepop') return 'bubble-pop';
    if (normalized === 'rollercoasterquiz' || normalized === 'coasterquiz') return 'roller-coaster-quiz';
    if (normalized === 'hamsterpaintball' || normalized === 'paintball') return 'hamster-paintball';
    if (normalized === 'slapandchop' || normalized === 'slapchop' || normalized === 'mosquitoslap') return 'slap-and-chop';
    if (normalized === 'sharkattack' || normalized === 'sharkstairs') return 'shark-attack';
    if (normalized === 'sumo' || normalized === 'sumotags' || normalized === 'sumoshowdown' || normalized === 'hamstercombat') return 'sumo';
    if (normalized === 'pushwars') return 'push-wars';
    if (normalized === 'phaodat') return 'phao-dat';
    if (normalized === 'nemcon') return 'nem-con';
    if (normalized === 'yoga' || normalized === 'yogaquiz') return 'yoga-quiz';
    if (normalized === 'mysterybox') return 'mystery-box';
    if (normalized === 'bubbleisland' || normalized === 'bubblesentencepro') return 'bubble-sentence-pro';
    if (normalized === 'tictactoe' || normalized === 'tictactoebattle') return 'tic-tac-toe';
    if (normalized === 'flashcardsmatch' || normalized === 'flashmatch' || normalized === 'flashcards') return 'flashcards-match';
    if (normalized === 'familyfeud') return 'family-feud';
    if (normalized === 'hamsterpopquiz' || normalized === 'hamsterpop' || normalized === 'videoquiz') return 'hamster-pop-quiz';
  }

  if (hasSingleAnswerQuestions(gameData)) return 'mystery-box';

  if (gameData.videoUrl) return 'hamster-pop-quiz';
  if (Array.isArray(gameData.cards) && gameData.cards.length > 0 && !gameData.customQuestions?.length) {
    return 'flashcards-match';
  }

  const title = (gameData.name || gameData.title || gameData.topic || '').toLowerCase();
  if (title.includes('hamscan')) return 'hamscan';
  if (title.includes('treasurego') || title.includes('treasure go') || title.includes('treasureverse')) return 'treasure-go';
  if (title.includes('magic ball') || title.includes('magicball')) return 'magic-ball';
  if (title.includes('listen up') || title.includes('listenup') || title.includes('ielts')) return 'listen-up';
  if (title.includes('bubble pop')) return 'bubble-pop';
  if (title.includes('roller coaster') || title.includes('coaster')) return 'roller-coaster-quiz';
  if (title.includes('paintball') || title.includes('speedball')) return 'hamster-paintball';
  if (title.includes('slap') || title.includes('chop') || title.includes('mosquito')) return 'slap-and-chop';
  if (title.includes('shark')) return 'shark-attack';
  if (title.includes('sumo') || title.includes('hamster combat')) return 'sumo';
  if (title.includes('push wars') || title.includes('pushwars')) return 'push-wars';
  if (title.includes('phao dat') || title.includes('pháo đất') || title.includes('phaodat')) return 'phao-dat';
  if (title.includes('nem con') || title.includes('ném còn') || title.includes('nemcon')) return 'nem-con';
  if (title.includes('yoga')) return 'yoga-quiz';
  if (title.includes('bubble island')) return 'bubble-sentence-pro';
  if (title.includes('tic tac toe') || title.includes('tic-tac-toe')) return 'tic-tac-toe';
  if (title.includes('flashcard')) return 'flashcards-match';
  if (title.includes('family feud')) return 'family-feud';
  if (title.includes('video quiz') || title.includes('hamster pop')) return 'hamster-pop-quiz';

  return 'mystery-box';
}

export function isGameModePublished(
  modeId: PlayableGameMode,
  publishedMap: Record<string, boolean>
): boolean {
  if (!publishedMap || Object.keys(publishedMap).length === 0) return true;
  if (publishedMap[modeId] === false) return false;
  if (modeId === 'treasure-go' && (publishedMap['treasurego'] === false || publishedMap['treasureverse'] === false)) {
    return false;
  }
  if (modeId === 'magic-ball' && publishedMap['magicball'] === false) {
    return false;
  }
  if (modeId === 'listen-up' && publishedMap['listenup'] === false) {
    return false;
  }
  if (modeId === 'sumo' && (publishedMap['sumo-tags'] === false || publishedMap['sumo-showdown'] === false)) {
    return false;
  }
  if (modeId === 'push-wars' && publishedMap['pushwars'] === false) {
    return false;
  }
  if (modeId === 'bubble-sentence-pro' && (publishedMap['bubble-island'] === false || publishedMap['bubblesentencepro'] === false)) {
    return false;
  }
  if (modeId === 'tic-tac-toe' && (publishedMap['tic-tac-toe-battle'] === false || publishedMap['tictactoe'] === false)) {
    return false;
  }
  if (modeId === 'yoga-quiz' && (publishedMap['yoga'] === false || publishedMap['yogaquiz'] === false)) {
    return false;
  }
  if (modeId === 'slap-and-chop' && (publishedMap['slap-chop'] === false || publishedMap['slapandchop'] === false)) {
    return false;
  }
  if (modeId === 'roller-coaster-quiz' && (publishedMap['coasterquiz'] === false || publishedMap['rollercoasterquiz'] === false)) {
    return false;
  }
  if (modeId === 'flashcards-match' && (publishedMap['flashmatch'] === false || publishedMap['flashcardsmatch'] === false)) {
    return false;
  }
  if (modeId === 'hamster-pop-quiz' && (publishedMap['hamsterpop'] === false || publishedMap['hamsterpopquiz'] === false)) {
    return false;
  }

  return true;
}

/**
 * Splits items into balanced full-width rows so every single row stretches
 * edge-to-edge across 100% of the screen width with ZERO empty blank slots.
 */
function splitIntoBalancedRows<T>(items: T[], maxCols: number = 5): T[][] {
  const n = items.length;
  if (n === 0) return [];
  if (n <= maxCols) {
    if (n === 4) {
      return [items.slice(0, 2), items.slice(2, 4)];
    }
    return [items];
  }

  const numRows = Math.ceil(n / maxCols);
  const basePerRow = Math.floor(n / numRows);
  const extra = n % numRows;

  const rows: T[][] = [];
  let cursor = 0;
  for (let r = 0; r < numRows; r++) {
    const count = basePerRow + (r < extra ? 1 : 0);
    rows.push(items.slice(cursor, cursor + count));
    cursor += count;
  }
  return rows;
}

function getDeterministicGameCode(rawId: any, title: string): string {
  const str = `${String(rawId || '')}_${title}`;
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const num = Math.abs(hash) % 900000 + 100000;
  return String(num);
}

function splitEmbeddedMediaValue(rawVal: any): { text: string; media: string } {
  if (!rawVal || typeof rawVal !== 'string') return { text: '', media: '' };
  const trimmed = rawVal.trim();
  if (trimmed.includes('|||')) {
    const parts = trimmed.split('|||').map((p) => p.trim()).filter(Boolean);
    let textPart = '';
    let mediaPart = '';
    for (const p of parts) {
      if (
        p.startsWith('http://') ||
        p.startsWith('https://') ||
        p.startsWith('data:image') ||
        p.startsWith('/assets/') ||
        p.startsWith('/images/')
      ) {
        mediaPart = p;
      } else if (!textPart) {
        textPart = p;
      }
    }
    return { text: textPart, media: mediaPart };
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/')
  ) {
    return { text: '', media: trimmed };
  }
  return { text: trimmed, media: '' };
}

export function GameModeModal({
  isOpen,
  onClose,
  gameData,
  onSelectMode,
  publishedGames: propPublishedGames,
  fullTabPage = false,
  initialShowFlashcardsPicker = false,
}: GameModeSelectionModalProps) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const isAdmin = Boolean(
    user && !user.isAnonymous && user.email?.toLowerCase().trim() === 'janrelbugtay03@gmail.com'
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | GameCategoryId>('all');
  const [activeHubView, setActiveHubView] = useState<'modes' | 'questions'>('modes');
  const [questionDisplayFormat, setQuestionDisplayFormat] = useState<'prompt-only' | 'multiple-choice'>('prompt-only');
  const [showAllAnswers, setShowAllAnswers] = useState<boolean>(false);
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});
  const [speakingCardId, setSpeakingCardId] = useState<string | null>(null);
  const [questionSearch, setQuestionSearch] = useState<string>('');
  const [slideshowIndex, setSlideshowIndex] = useState<number | null>(null);
  const [slideshowAnswerRevealed, setSlideshowAnswerRevealed] = useState<boolean>(false);
  const [isHomeworkModalOpen, setIsHomeworkModalOpen] = useState<boolean>(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  // Interactive Study Mode state (matching game setup Study screen)
  const [isStudyModeOpen, setIsStudyModeOpen] = useState<boolean>(false);
  const [studyIndex, setStudyIndex] = useState<number>(0);
  const [studySelectedOption, setStudySelectedOption] = useState<number | null>(null);
  const [studyPlacedIndices, setStudyPlacedIndices] = useState<number[]>([]);
  const [studyHistory, setStudyHistory] = useState<Record<number, { selected: number; isCorrect: boolean }>>({});
  const [isStudyMuted, setIsStudyMuted] = useState<boolean>(false);
  // Flashcards 8-Mode Chooser (Classic Flip · Memory Grid · What's Missing · etc.)
  const [showFlashcardsModePicker, setShowFlashcardsModePicker] = useState<boolean>(
    Boolean(initialShowFlashcardsPicker)
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedCategory('all');
      setActiveHubView('modes');
      setShowAllAnswers(false);
      setRevealedCardIds({});
      setSlideshowIndex(null);
      setQuestionSearch('');
      setIsStudyModeOpen(false);
      setStudyIndex(0);
      setStudySelectedOption(null);
      setStudyPlacedIndices([]);
      setStudyHistory({});
      setShowFlashcardsModePicker(Boolean(initialShowFlashcardsPicker));
    }
  }, [isOpen, gameData, initialShowFlashcardsPicker]);

  // Register 1-step-back handler for Browser Back when rendered as a full-tab locked game page
  useEffect(() => {
    if (!fullTabPage || !isOpen) return;
    const stepBack = () => {
      if (slideshowIndex !== null) {
        setSlideshowIndex(null);
        return true;
      }
      if (isStudyModeOpen) {
        setIsStudyModeOpen(false);
        return true;
      }
      if (isHomeworkModalOpen) {
        setIsHomeworkModalOpen(false);
        return true;
      }
      if (activeHubView === 'questions') {
        setActiveHubView('modes');
        return true;
      }
      if (showFlashcardsModePicker) {
        setShowFlashcardsModePicker(false);
        return true;
      }
      return false;
    };
    (window as any).__activeViewStepBack = stepBack;
    return () => {
      if ((window as any).__activeViewStepBack === stepBack) {
        delete (window as any).__activeViewStepBack;
      }
    };
  }, [fullTabPage, isOpen, slideshowIndex, isStudyModeOpen, isHomeworkModalOpen, activeHubView, showFlashcardsModePicker]);

  const [livePublishedGames, setLivePublishedGames] = useState<Record<string, boolean>>(() => {
    if (propPublishedGames && Object.keys(propPublishedGames).length > 0) {
      return propPublishedGames;
    }
    try {
      const cached = localStorage.getItem('publishedGamesV2');
      if (cached) return JSON.parse(cached);
    } catch (e) {}
    return {};
  });

  useEffect(() => {
    if (propPublishedGames && Object.keys(propPublishedGames).length > 0) {
      setLivePublishedGames(propPublishedGames);
    }
  }, [propPublishedGames]);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const pub = snap.data().publishedGamesV2 || {};
          setLivePublishedGames(pub);
          try {
            localStorage.setItem('publishedGamesV2', JSON.stringify(pub));
          } catch (e) {}
        }
      },
      (err) => {
        console.warn('GameModeModal settings listener notice:', err?.message || err);
      }
    );

    const handleSync = (e: any) => {
      if (e.detail) {
        setLivePublishedGames(e.detail);
      } else {
        try {
          const cached = localStorage.getItem('publishedGamesV2');
          if (cached) setLivePublishedGames(JSON.parse(cached));
        } catch (err) {}
      }
    };

    window.addEventListener('publishedGamesChanged', handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      unsub();
      window.removeEventListener('publishedGamesChanged', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const isVideoQuizOnly = useMemo(() => isVideoQuizData(gameData), [gameData]);
  const isFlashcardsOnly = useMemo(() => isFlashcardsOnlyData(gameData), [gameData]);
  const isOneWordFlashcardForSumo = useMemo(
    () => isOneWordFlashcardPlayableInSumo(gameData),
    [gameData]
  );
  const isSingleAnswerOnly = useMemo(() => hasSingleAnswerQuestions(gameData), [gameData]);
  const originalModeId = useMemo(
    () =>
      isVideoQuizOnly
        ? 'hamster-pop-quiz'
        : isFlashcardsOnly
        ? 'flashcards-match'
        : isSingleAnswerOnly
        ? 'mystery-box'
        : detectOriginalGameMode(gameData),
    [gameData, isVideoQuizOnly, isFlashcardsOnly, isSingleAnswerOnly]
  );

  const publishedOptions = useMemo(() => {
    const canUseMode = (modeId: PlayableGameMode) =>
      isAdmin || isGameModePublished(modeId, livePublishedGames);

    if (isVideoQuizOnly) {
      return PLAYABLE_GAME_OPTIONS.filter(
        (opt) => opt.id === 'hamster-pop-quiz' && canUseMode(opt.id)
      );
    }
    if (isFlashcardsOnly) {
      return PLAYABLE_GAME_OPTIONS.filter(
        (opt) =>
          (opt.id === 'flashcards-match' ||
            opt.id === 'magic-ball' ||
            opt.id === 'treasure-go' ||
            (isOneWordFlashcardForSumo && (opt.id === 'sumo' || opt.id === 'push-wars'))) &&
          canUseMode(opt.id)
      );
    }
    if (isSingleAnswerOnly) {
      return PLAYABLE_GAME_OPTIONS.filter(
        (opt) =>
          (opt.id === 'mystery-box' ||
            (isOneWordFlashcardForSumo && (opt.id === 'sumo' || opt.id === 'push-wars'))) &&
          canUseMode(opt.id)
      );
    }
    return PLAYABLE_GAME_OPTIONS.filter(
      (opt) => opt.id !== 'hamster-pop-quiz' && canUseMode(opt.id)
    );
  }, [
    isAdmin,
    livePublishedGames,
    originalModeId,
    isVideoQuizOnly,
    isFlashcardsOnly,
    isOneWordFlashcardForSumo,
    isSingleAnswerOnly,
  ]);

  const normalizedQuestions = useMemo<any[]>(() => {
    if (!gameData) return [];
    const rawQuestions =
      (Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0
        ? gameData.customQuestions
        : Array.isArray(gameData.questions) && gameData.questions.length > 0
        ? gameData.questions
        : Array.isArray(gameData.treasureQuestions) && gameData.treasureQuestions.length > 0
        ? gameData.treasureQuestions
        : Array.isArray(gameData.universalItems) && gameData.universalItems.length > 0
        ? gameData.universalItems
        : Array.isArray(gameData.cards) && gameData.cards.length > 0
        ? gameData.cards.map((c: any, idx: number) => {
            const frontText = c.frontText || c.front || '';
            const backText = c.backText || c.back || '';
            const frontImg = c.frontMedia || c.frontImage || c.image || c.imageUrl || '';
            const backImg = c.backMedia || c.backImage || '';
            const rawBackOpt = backText && backImg ? `${backText}|||${backImg}` : backImg || backText;
            return {
              id: c.id || idx + 1,
              text: frontText || (frontImg ? '' : `Card ${idx + 1}`),
              options: rawBackOpt ? [rawBackOpt] : [],
              optionImages: backImg ? [backImg] : [],
              answerIndex: 0,
              image: frontImg,
              frontMedia: frontImg,
              backMedia: backImg,
            };
          })
        : []) || [];

    const mapped = (Array.isArray(rawQuestions) ? rawQuestions : []).map((q: any, idx: number) => {
      const rawPrompt = q.text || q.question || q.prompt || q.frontText || q.front || '';
      const parsedPrompt = splitEmbeddedMediaValue(rawPrompt);
      const image =
        q.image ||
        q.imageUrl ||
        q.mediaUrl ||
        q.gifUrl ||
        q.frontMedia ||
        parsedPrompt.media ||
        '';
      const text = parsedPrompt.text || (image ? '' : `Question ${idx + 1}`);

      const sourceOpts: any[] = Array.isArray(q.options)
        ? q.options
        : Array.isArray(q.answers)
        ? q.answers
        : [];

      // Keep original option indices before filtering blanks so answerIndex never shifts to the wrong choice!
      const indexedOptions = sourceOpts
        .map((o: any, origIdx: number) => {
          const val =
            typeof o === 'string'
              ? o
              : o?.text || o?.label || o?.image || o?.imageUrl || '';
          return {
            origIdx,
            val: String(val || '').trim(),
            isCorrect: Boolean(o && typeof o === 'object' && o.isCorrect),
          };
        })
        .filter((entry) => entry.val !== '');

      let options = indexedOptions.map((entry) => entry.val);

      const rawIdxCandidate =
        typeof q.answerIndex === 'number'
          ? q.answerIndex
          : typeof q.correctIndex === 'number'
          ? q.correctIndex
          : typeof q.correct === 'number'
          ? q.correct
          : -1;

      const mappedOrigPos =
        rawIdxCandidate >= 0
          ? indexedOptions.findIndex((entry) => entry.origIdx === rawIdxCandidate)
          : -1;
      const foundCorrectObjIdx = indexedOptions.findIndex((entry) => entry.isCorrect);

      let answerIndex =
        mappedOrigPos >= 0
          ? mappedOrigPos
          : foundCorrectObjIdx >= 0
          ? foundCorrectObjIdx
          : rawIdxCandidate >= 0 && rawIdxCandidate < options.length
          ? rawIdxCandidate
          : 0;

      if (options.length > 0 && mappedOrigPos < 0 && foundCorrectObjIdx < 0 && rawIdxCandidate < 0) {
        const explicitAns = String(q.correctAnswer || q.correctAnswerText || q.answer || '').trim().toLowerCase();
        if (explicitAns) {
          const matchedTextIdx = options.findIndex((opt) => {
            const plain = splitEmbeddedMediaValue(opt).text.trim().toLowerCase();
            return opt.trim().toLowerCase() === explicitAns || plain === explicitAns;
          });
          if (matchedTextIdx >= 0) answerIndex = matchedTextIdx;
        }
      }

      if (options.length === 0) {
        const singleFallback = String(
          q.answer || q.correctAnswerText || q.correctAnswer || q.backText || q.back || ''
        ).trim();
        const backImgFallback = String(q.backMedia || q.backImage || '').trim();
        const combinedFallback =
          singleFallback && backImgFallback && !singleFallback.includes(backImgFallback)
            ? `${singleFallback}|||${backImgFallback}`
            : singleFallback || backImgFallback;
        options = combinedFallback ? [combinedFallback] : [];
        answerIndex = 0;
      } else if (options.length === 1) {
        answerIndex = 0;
      }

      if (answerIndex < 0 || answerIndex >= options.length) {
        answerIndex = 0;
      }

      const derivedOptionImages: string[] = Array.isArray(q.optionImages)
        ? q.optionImages.map((img: any) => (typeof img === 'string' ? img : ''))
        : options.map((opt: string) => splitEmbeddedMediaValue(opt).media || '');

      const cleanOptions = options
        .map((opt: string) => {
          const parsedOpt = splitEmbeddedMediaValue(opt);
          return parsedOpt.text || '';
        });

      const nonEmptyCleanOptions = cleanOptions.filter((s: string) => s.trim() !== '');
      const primaryAnswer = nonEmptyCleanOptions[answerIndex] || nonEmptyCleanOptions[0] || '';

      const feudAnswers =
        Array.isArray(q.answers) && q.answers.some((a: any) => a?.text)
          ? q.answers
          : primaryAnswer
          ? [
              { text: primaryAnswer, points: 50, aliases: [primaryAnswer.toLowerCase()] },
              ...nonEmptyCleanOptions
                .filter((_: string, i: number) => i !== answerIndex)
                .map((optText: string, i: number) => ({
                  text: optText,
                  points: Math.max(10, 30 - i * 10),
                  aliases: [optText.toLowerCase()],
                })),
            ]
          : [];

      const safeBackMedia =
        typeof q.backMedia === 'string' && q.backMedia.trim()
          ? q.backMedia.trim()
          : derivedOptionImages[answerIndex] || '';

      return {
        id: q.id || idx + 1,
        text,
        question: text,
        options: options.map((opt: string) => {
          const parsed = splitEmbeddedMediaValue(opt);
          return parsed.text || (parsed.media ? parsed.media : opt);
        }),
        rawOptions: options,
        answerIndex,
        correct: answerIndex,
        correctAnswerText:
          splitEmbeddedMediaValue(options[answerIndex] || '').text || primaryAnswer || '',
        points: Number(q.points || q.xp || 15),
        answers: feudAnswers,
        image,
        imageUrl: image,
        ...(q.frontMedia ? { frontMedia: q.frontMedia } : {}),
        ...(safeBackMedia ? { backMedia: safeBackMedia } : {}),
        ...(typeof q.timeTrigger === 'number' ? { timeTrigger: q.timeTrigger } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.questionFormat ? { questionFormat: q.questionFormat } : {}),
        ...(q.anagramWord ? { anagramWord: q.anagramWord } : {}),
        ...(Array.isArray(q.scrambledLetters) ? { scrambledLetters: q.scrambledLetters } : {}),
        ...(q.targetSentence ? { targetSentence: q.targetSentence } : {}),
        ...(Array.isArray(q.scrambledWords) ? { scrambledWords: q.scrambledWords } : {}),
        ...(q.blankWord ? { blankWord: q.blankWord } : {}),
        ...(q.fullSentence ? { fullSentence: q.fullSentence } : {}),
        ...(q.xp ? { xp: q.xp } : {}),
        ...(q.explanation ? { explanation: q.explanation } : {}),
        ...(q.word ? { word: q.word } : {}),
        ...(q.pronunciation ? { pronunciation: q.pronunciation } : {}),
        ...(derivedOptionImages.some(Boolean) ? { optionImages: derivedOptionImages } : {}),
      };
    });

    if (mapped.length > 0) return mapped;

    return [
      {
        id: 1,
        text: 'Which sentence is grammatically correct?',
        question: 'Which sentence is grammatically correct?',
        options: [
          "She doesn't like apples.",
          "She don't like apples.",
          'She not like apples.',
          "She isn't like apples.",
        ],
        answerIndex: 0,
        correct: 0,
        correctAnswerText: "She doesn't like apples.",
        points: 15,
        image: '',
        imageUrl: '',
        answers: [
          { text: "She doesn't like apples.", points: 50 },
          { text: "She don't like apples.", points: 25 },
          { text: 'She not like apples.', points: 15 },
          { text: "She isn't like apples.", points: 10 },
        ],
      },
      {
        id: 2,
        text: "What is the past tense of 'eat'?",
        question: "What is the past tense of 'eat'?",
        options: ['Ate', 'Eated', 'Eating', 'Eats'],
        answerIndex: 0,
        correct: 0,
        correctAnswerText: 'Ate',
        points: 15,
        image: '',
        imageUrl: '',
        answers: [
          { text: 'Ate', points: 50 },
          { text: 'Eated', points: 25 },
          { text: 'Eating', points: 15 },
          { text: 'Eats', points: 10 },
        ],
      },
      {
        id: 3,
        text: 'Which of these is a fruit?',
        question: 'Which of these is a fruit?',
        options: ['Apple', 'Carrot', 'Potato', 'Broccoli'],
        answerIndex: 0,
        correct: 0,
        correctAnswerText: 'Apple',
        points: 15,
        image: '',
        imageUrl: '',
        answers: [
          { text: 'Apple', points: 50 },
          { text: 'Carrot', points: 25 },
          { text: 'Potato', points: 15 },
          { text: 'Broccoli', points: 10 },
        ],
      },
      {
        id: 4,
        text: 'They ____ to school by bus every day.',
        question: 'They ____ to school by bus every day.',
        options: ['go', 'goes', 'gone', 'going'],
        answerIndex: 0,
        correct: 0,
        correctAnswerText: 'go',
        points: 15,
        image: '',
        imageUrl: '',
        answers: [
          { text: 'go', points: 50 },
          { text: 'goes', points: 25 },
          { text: 'gone', points: 15 },
          { text: 'going', points: 10 },
        ],
      },
    ];
  }, [gameData]);

  // Keyboard navigation for full-screen Slideshow Presenter
  useEffect(() => {
    if (slideshowIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSlideshowIndex(null);
      } else if (e.key === 'ArrowRight') {
        setSlideshowAnswerRevealed(false);
        setSlideshowIndex((prev) =>
          prev === null ? null : (prev + 1) % Math.max(1, normalizedQuestions.length)
        );
      } else if (e.key === 'ArrowLeft') {
        setSlideshowAnswerRevealed(false);
        setSlideshowIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + Math.max(1, normalizedQuestions.length)) %
              Math.max(1, normalizedQuestions.length)
        );
      } else if (e.key === ' ') {
        e.preventDefault();
        setSlideshowAnswerRevealed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slideshowIndex, normalizedQuestions.length]);

  if (!isOpen || !gameData) return null;

  const hasCustomTitle = Boolean(gameData.topic || gameData.name || gameData.title);
  const gameTitle = gameData.topic || gameData.name || gameData.title || 'Custom Quiz';
  const classLevel = gameData.className || gameData.classLevel || 'General';
  const gameCode = getDeterministicGameCode(gameData.id, gameTitle);

  const originalGameOption =
    publishedOptions.find((opt) => opt.id === originalModeId) ||
    PLAYABLE_GAME_OPTIONS.find((opt) => opt.id === originalModeId) ||
    publishedOptions[0];

  const orderedCategorySections = [...GAME_CATEGORY_SECTIONS].sort((a, b) => {
    if (a.id === originalGameOption?.category) return -1;
    if (b.id === originalGameOption?.category) return 1;
    return 0;
  });

  // Build unified list of game options with the Built-For game placed #1 first
  const orderedGameOptions = (() => {
    const categoryOrder = new Map<GameCategoryId, number>();
    orderedCategorySections.forEach((sec, idx) => categoryOrder.set(sec.id, idx));

    const filtered =
      selectedCategory === 'all'
        ? publishedOptions
        : publishedOptions.filter((g) => g.category === selectedCategory);

    return [...filtered].sort((a, b) => {
      if (a.id === originalModeId) return -1;
      if (b.id === originalModeId) return 1;
      const catA = categoryOrder.get(a.category) ?? 99;
      const catB = categoryOrder.get(b.category) ?? 99;
      return catA - catB;
    });
  })();

  const balancedGameRows = splitIntoBalancedRows(
    orderedGameOptions,
    orderedGameOptions.length >= 9 ? 5 : orderedGameOptions.length >= 6 ? 4 : 3
  );

  const countByCategory = (catId: GameCategoryId) =>
    publishedOptions.filter((g) => g.category === catId).length;

  const getCategoryTitle = (catId: GameCategoryId) => {
    const found = GAME_CATEGORY_SECTIONS.find((c) => c.id === catId);
    return found ? t(`home.cat.${catId}`, found.title) : '';
  };

  const speakQuestionAloud = (q: any, includeAnswer: boolean, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const cardKey = String(q.id);
      if (speakingCardId === cardKey) {
        setSpeakingCardId(null);
        return;
      }
      const speechText = includeAnswer
        ? `${q.text}. Answer: ${q.correctAnswerText}`
        : q.text;
      const utterance = new SpeechSynthesisUtterance(speechText);
      utterance.lang = 'en-US';
      utterance.rate = 0.95;
      utterance.onend = () => setSpeakingCardId(null);
      utterance.onerror = () => setSpeakingCardId(null);
      setSpeakingCardId(cardKey);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingCardId(null);
    }
  };

  const handleShareGame = () => {
    try {
      const url = new URL(window.location.origin + window.location.pathname);
      if (gameData.id) {
        url.searchParams.set('playGame', String(gameData.id));
      }
      const shareStr = url.toString();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareStr);
      }
      setShareToast(`Copied link & Game Code (${gameCode})!`);
      setTimeout(() => setShareToast(null), 3200);
    } catch {
      setShareToast(`Game Code: ${gameCode}`);
      setTimeout(() => setShareToast(null), 3200);
    }
  };

  const handlePlayInterchangeable = (
    targetType: PlayableGameMode,
    flashcardSubMode?: FlashcardPlayMode
  ) => {
    const canLaunchOneWordSumo =
      (targetType === 'sumo' || targetType === 'push-wars') && isOneWordFlashcardForSumo;

    const effectiveTarget: PlayableGameMode = isVideoQuizOnly
      ? 'hamster-pop-quiz'
      : canLaunchOneWordSumo
      ? targetType
      : isFlashcardsOnly
      ? targetType === 'magic-ball' || targetType === 'treasure-go'
        ? targetType
        : 'flashcards-match'
      : isSingleAnswerOnly
      ? targetType === 'treasure-go'
        ? 'treasure-go'
        : 'mystery-box'
      : targetType;

    // Clicking Flashcards opens the 8-mode Smart Board classroom games chooser
    if (effectiveTarget === 'flashcards-match' && !flashcardSubMode) {
      setShowFlashcardsModePicker(true);
      if (fullTabPage) {
        try {
          window.history.pushState({ appStep: true, pickerSub: 'flashcards' }, '', window.location.href);
        } catch {}
      }
      return;
    }
    const supportsSingleAnswer =
      isVideoQuizOnly ||
      isSingleAnswerOnly ||
      effectiveTarget === 'hamster-pop-quiz' ||
      effectiveTarget === 'mystery-box' ||
      effectiveTarget === 'flashcards-match' ||
      effectiveTarget === 'family-feud';
    const finalQuestions: any[] = normalizedQuestions.map((q: any) => {
      const baseOptions =
        (effectiveTarget === 'slap-and-chop' ||
          effectiveTarget === 'hamscan' ||
          effectiveTarget === 'treasure-go') &&
        Array.isArray(q.rawOptions) &&
        q.rawOptions.length > 0
          ? q.rawOptions
          : q.options;
      const baseQ =
        baseOptions !== q.options
          ? { ...q, options: baseOptions }
          : q;
      if (supportsSingleAnswer) return baseQ;
      if (Array.isArray(baseQ.options) && baseQ.options.length === 1) {
        return {
          ...baseQ,
          options: [baseQ.options[0], 'No'],
          answerIndex: 0,
          correct: 0,
        };
      }
      return baseQ;
    });

    const existingCards =
      Array.isArray(gameData.cards) && gameData.cards.length > 0 ? gameData.cards : null;

    const flashcardPairs = existingCards
      ? existingCards.map((c: any, idx: number) => {
          const q: any = finalQuestions[idx];
          const hasExplicitCardSchema =
            c &&
            typeof c === 'object' &&
            ('frontText' in c || 'backText' in c || 'frontMedia' in c || 'backMedia' in c);

          const parsedFront = splitEmbeddedMediaValue(c?.frontText ?? c?.front ?? c?.text ?? q?.text ?? '');
          const rawAnsOpt = q ? q.options?.[q.answerIndex] || q.options?.[0] || '' : '';
          const parsedBack = splitEmbeddedMediaValue(c?.backText ?? c?.back ?? c?.answer ?? '');
          const parsedQBack = splitEmbeddedMediaValue(rawAnsOpt);

          let frontMedia = hasExplicitCardSchema
            ? c?.frontMedia || c?.image || parsedFront.media || ''
            : c?.frontMedia || c?.image || parsedFront.media || q?.image || '';
          const backMedia = hasExplicitCardSchema
            ? c?.backMedia || parsedBack.media || ''
            : c?.backMedia ||
              parsedBack.media ||
              parsedQBack.media ||
              (q && Array.isArray(q.optionImages)
                ? q.optionImages[q.answerIndex] || q.optionImages[0] || ''
                : '');

          const frontText = parsedFront.text;
          let backText = hasExplicitCardSchema
            ? parsedBack.text
            : parsedBack.text || (!backMedia ? parsedQBack.text : '');

          // Repair any previously polluted 2-sided card where backMedia was copied into frontMedia
          if (
            gameData?.cardSides !== 1 &&
            frontMedia &&
            backMedia &&
            frontMedia === backMedia &&
            frontText &&
            !backText
          ) {
            frontMedia = '';
          }

          if (
            backMedia &&
            backText &&
            frontText &&
            backText.trim().toLowerCase() === frontText.trim().toLowerCase()
          ) {
            backText = '';
          }

          return {
            ...c,
            id: c?.id || q?.id || idx + 1,
            front: frontText || frontMedia,
            back: backText || backMedia || '',
            frontText,
            backText,
            frontMedia,
            backMedia,
          };
        })
      : finalQuestions.map((q: any, idx: number) => {
          const parsedFront = splitEmbeddedMediaValue(q.text || '');
          const rawAnsOpt = q.options?.[q.answerIndex] || q.options?.[0] || '';
          const parsedBack = splitEmbeddedMediaValue(rawAnsOpt);
          const frontMedia = parsedFront.media || q.image || q.imageUrl || '';
          const backMedia =
            parsedBack.media ||
            (Array.isArray(q.optionImages)
              ? q.optionImages[q.answerIndex] || q.optionImages[0] || ''
              : '');
          const frontText = parsedFront.text || q.text || '';
          let backText = parsedBack.text;
          if (
            backMedia &&
            backText &&
            frontText &&
            backText.trim().toLowerCase() === frontText.trim().toLowerCase()
          ) {
            backText = '';
          }
          return {
            id: q.id || idx + 1,
            front: frontText,
            back: backText || backMedia || 'Answer',
            frontText,
            backText,
            frontMedia,
            backMedia,
          };
        });

    const oneWordFlashcardItems =
      (effectiveTarget === 'sumo' || effectiveTarget === 'push-wars') &&
      (isFlashcardsOnly || isSingleAnswerOnly || isOneWordFlashcardForSumo)
        ? extractSingleWordFlashcardItems({ ...gameData, cards: flashcardPairs })
        : [];

    const { treasureQuestions: _staleTreasureQs, ...cleanGameData } = gameData || {};
    const adaptedGame = {
      ...cleanGameData,
      id: gameData.id || Date.now(),
      topic: gameTitle,
      name: gameTitle,
      title: gameTitle,
      className: gameData.className || gameData.classLevel || '',
      classLevel: gameData.classLevel || gameData.className || '',
      originalGameType: originalModeId,
      gameType: effectiveTarget,
      mode: effectiveTarget === 'bubble-sentence-pro' ? 'multiple-choice' : gameData.mode || 'word',
      customQuestions: finalQuestions,
      questions: finalQuestions,
      customSentences: finalQuestions,
      sentences: finalQuestions,
      cards: flashcardPairs,
      editMode: false,
      ...(flashcardSubMode ? { initialPlayMode: flashcardSubMode } : {}),
      ...((effectiveTarget === 'sumo' || effectiveTarget === 'push-wars') &&
      (isFlashcardsOnly || isSingleAnswerOnly) &&
      oneWordFlashcardItems.length > 0
        ? {
            isFlashcardWordCombat: true,
            flashcardWordItems: oneWordFlashcardItems,
          }
        : {}),
    };

    onSelectMode(effectiveTarget, adaptedGame);
    if (!fullTabPage) {
      onClose();
    }
  };

  const filteredQuestions = normalizedQuestions.filter((q) => {
    if (!questionSearch.trim()) return true;
    const term = questionSearch.trim().toLowerCase();
    return (
      q.text.toLowerCase().includes(term) ||
      q.options.some((opt: string) => opt.toLowerCase().includes(term))
    );
  });

  const balancedQuestionRows = splitIntoBalancedRows(
    filteredQuestions,
    filteredQuestions.length >= 8 ? 4 : filteredQuestions.length >= 3 ? 3 : Math.max(1, filteredQuestions.length)
  );

  const renderGameCard = (option: GameOptionConfig, isPrimaryBuiltFor: boolean = false) => {
    const isFlashcardTouchSumo = isFlashcardsOnly && (option.id === 'sumo' || option.id === 'push-wars');
    const isHiddenAdminOnly = isAdmin && !isGameModePublished(option.id, livePublishedGames);
    const cardTitle = isFlashcardTouchSumo
      ? `${option.title} · Touch Mode`
      : option.title;
    const cardSubtitle = isFlashcardTouchSumo
      ? 'Drag & Drop Letters · Tablet / Smart Board'
      : option.players;

    return (
      <div
        key={option.id}
        onClick={() => handlePlayInterchangeable(option.id)}
        className={`w-full aspect-[3/2] relative rounded-[28px] overflow-hidden group hover:-translate-y-1.5 hover:scale-[1.01] active:translate-y-0.5 transition-all duration-200 cursor-pointer select-none ${
          isPrimaryBuiltFor
            ? 'ring-4 ring-emerald-500 shadow-[0_18px_40px_-10px_rgba(16,185,129,0.45)]'
            : isFlashcardTouchSumo
            ? 'ring-4 ring-rose-500/90 shadow-[0_18px_40px_-10px_rgba(244,63,94,0.4)]'
            : isHiddenAdminOnly
            ? 'ring-2 ring-amber-400/90 shadow-[0_14px_32px_-10px_rgba(15,23,42,0.28)] hover:shadow-[0_24px_48px_-12px_rgba(15,23,42,0.42)]'
            : 'ring-1 ring-slate-200/80 dark:ring-slate-800 shadow-[0_14px_32px_-10px_rgba(15,23,42,0.28)] hover:shadow-[0_24px_48px_-12px_rgba(15,23,42,0.42)]'
        }`}
      >
        <img
          src={option.image}
          alt={cardTitle}
          referrerPolicy="no-referrer"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            if (option.fallbackImage && target.src !== option.fallbackImage) {
              target.src = option.fallbackImage;
            } else if (option.id === 'hamster-paintball') {
              target.src = '/images/hamster-paintball-card.png';
            }
          }}
          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
        />

        {isFlashcardTouchSumo && (
          <div className="absolute top-3 left-3 px-3 py-1 rounded-xl bg-gradient-to-r from-rose-600 to-amber-500 text-white text-xs font-black uppercase tracking-wider shadow-lg border border-white/60">
            Touch Mode · Drag &amp; Drop
          </div>
        )}

        {isHiddenAdminOnly && (
          <div className="absolute top-3 right-3 px-2.5 py-1 rounded-xl bg-slate-950/85 backdrop-blur-md text-amber-300 text-[11px] font-black uppercase tracking-wider shadow-lg border border-amber-400/60 flex items-center gap-1">
            <EyeOff size={12} />
            <span>Hidden · Admin</span>
          </div>
        )}

        {/* Bottom Subtle Info Bar on Hover */}
        <div
          className={`absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent ${
            isFlashcardTouchSumo ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          } transition-opacity duration-200 flex items-end justify-between gap-2`}
        >
          <div className="min-w-0">
            <p className="text-white font-black text-sm sm:text-base leading-tight truncate" data-no-translate="true">
              {cardTitle}
            </p>
            <p className="text-white/85 text-xs font-semibold truncate">{cardSubtitle}</p>
          </div>
          <div className="w-10 h-10 bg-emerald-500 text-white rounded-full shadow-lg flex items-center justify-center shrink-0">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>

        <div className="pointer-events-none absolute inset-0 rounded-[28px] shadow-[inset_0_2px_4px_rgba(255,255,255,0.4),inset_0_-8px_16px_rgba(15,23,42,0.22)]" />
      </div>
    );
  };

  const renderQuestionPreviewCard = (q: any, index: number) => {
    const cardKey = String(q.id || index);
    const isRevealed = showAllAnswers || Boolean(revealedCardIds[cardKey]);
    const isSpeaking = speakingCardId === cardKey;

    return (
      <div
        key={cardKey}
        onClick={() =>
          setRevealedCardIds((prev) => ({
            ...prev,
            [cardKey]: !isRevealed,
          }))
        }
        className={`group bg-white dark:bg-slate-900 rounded-2xl border transition-all duration-200 flex flex-col overflow-hidden cursor-pointer select-none shadow-xs hover:shadow-lg ${
          isRevealed
            ? 'border-emerald-400/90 dark:border-emerald-500/70 ring-2 ring-emerald-500/20'
            : 'border-slate-200/90 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/60'
        }`}
      >
        {/* Visual Media Stage or Rich Typography Stage (never blank) */}
        {q.image ? (
          <div className="relative w-full aspect-[16/10] bg-slate-900 overflow-hidden border-b border-slate-100 dark:border-slate-800">
            <img
              src={q.image}
              alt={q.text}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-md text-white text-xs font-black tabular-nums">
              #{String(index + 1).padStart(2, '0')}
            </div>
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => speakQuestionAloud(q, isRevealed, e)}
                title="Read question aloud"
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer shadow-md ${
                  isSpeaking
                    ? 'bg-emerald-600 text-white animate-pulse'
                    : 'bg-white/90 hover:bg-white text-slate-800'
                }`}
              >
                <Volume2 size={17} />
              </button>
            </div>
          </div>
        ) : (
          <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-xs font-black text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="text-indigo-600 dark:text-indigo-400">
                #{String(index + 1).padStart(2, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                <Award size={13} />
                {q.points} pts
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => speakQuestionAloud(q, isRevealed, e)}
              title="Read question aloud"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isSpeaking
                  ? 'bg-emerald-600 text-white animate-pulse'
                  : 'bg-slate-200/70 dark:bg-slate-700/70 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Volume2 size={15} />
            </button>
          </div>
        )}

        {/* Question Prompt & Optional Multiple Choice / Anagram / Arrange Words Preview */}
        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            {q.questionFormat && (
              <div className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-[11px] font-black uppercase tracking-wider bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                {q.questionFormat === 'multiple-choice'
                  ? 'Multiple Choice'
                  : q.questionFormat === 'true-false'
                  ? 'True or False'
                  : q.questionFormat === 'fill-blank'
                  ? 'Fill in the Blanks'
                  : q.questionFormat === 'anagram'
                  ? 'Anagram'
                  : q.questionFormat === 'arrange-words'
                  ? 'Arrange the Words'
                  : q.questionFormat === 'flashcard'
                  ? 'Flashcard'
                  : 'Single Answer'}
              </div>
            )}

            <h4
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug"
              data-no-translate="true"
            >
              {q.text}
            </h4>

            {q.questionFormat === 'anagram' && Array.isArray(q.scrambledLetters) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {q.scrambledLetters.map((letter: string, lIdx: number) => (
                  <span
                    key={`${letter}_${lIdx}`}
                    className="w-7 h-8 rounded-lg bg-purple-500/15 border border-purple-500/40 text-purple-800 dark:text-purple-200 font-black text-xs flex items-center justify-center"
                  >
                    {letter}
                  </span>
                ))}
              </div>
            )}

            {q.questionFormat === 'arrange-words' && Array.isArray(q.scrambledWords) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {q.scrambledWords.map((word: string, wIdx: number) => (
                  <span
                    key={`${word}_${wIdx}`}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-800 dark:text-cyan-200 font-extrabold text-xs"
                  >
                    {word}
                  </span>
                ))}
              </div>
            )}

            {questionDisplayFormat === 'multiple-choice' &&
              Array.isArray(q.options) &&
              q.options.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {q.options.map((optText: string, optIdx: number) => {
                  const isCorrectOpt = optIdx === q.answerIndex;
                  const letter = String.fromCharCode(65 + optIdx);
                  return (
                    <div
                      key={optIdx}
                      className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 border transition-colors ${
                        isRevealed && isCorrectOpt
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-600 text-emerald-800 dark:text-emerald-200'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-black shrink-0 ${
                          isRevealed && isCorrectOpt
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="truncate" data-no-translate="true">
                        {optText}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Click-to-Reveal Answer Footer */}
          <div
            className={`pt-3 border-t flex items-center justify-between gap-2 text-xs font-extrabold transition-colors ${
              isRevealed
                ? 'border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            {isRevealed ? (
              <div className="flex items-center gap-2 min-w-0">
                <Check size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate" data-no-translate="true">
                  {q.correctAnswerText}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <Eye size={14} className="shrink-0" />
                <span>Click card to reveal answer</span>
              </div>
            )}

            <span className="text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
              ✓ {q.points}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const activeSlideQuestion =
    slideshowIndex !== null ? normalizedQuestions[slideshowIndex] || null : null;

  return (
    <div className="fixed inset-0 z-[100] w-screen h-screen bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden">
      {/* Toast Notification for Share Link & Game Code */}
      {shareToast && (
        <div className="fixed bottom-6 right-6 z-[130] bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 rounded-2xl shadow-xl font-extrabold text-sm flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3">
          <Check size={16} className="text-emerald-400 dark:text-emerald-600" />
          <span>{shareToast}</span>
        </div>
      )}

      {/* Assign Homework Modal */}
      {isHomeworkModalOpen && (
        <CreateHomeworkModal
          isOpen={isHomeworkModalOpen}
          game={gameData}
          onClose={() => setIsHomeworkModalOpen(false)}
        />
      )}

      {/* Full-Screen Interactive Smartboard Slideshow Presenter */}
      {slideshowIndex !== null && activeSlideQuestion && (
        <div className="fixed inset-0 z-[120] bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="px-3.5 py-1.5 rounded-xl bg-white/10 font-black text-sm tabular-nums">
                Slide {slideshowIndex + 1} / {normalizedQuestions.length}
              </span>
              <span className="text-slate-400 font-bold text-sm truncate" data-no-translate="true">
                {gameTitle}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => speakQuestionAloud(activeSlideQuestion, slideshowAnswerRevealed)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-sm flex items-center gap-2 cursor-pointer"
              >
                <Volume2 size={18} />
                <span>Read Aloud</span>
              </button>
              <button
                type="button"
                onClick={() => setSlideshowIndex(null)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 font-extrabold text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <X size={18} />
                <span>Exit Slideshow</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center max-w-5xl mx-auto w-full gap-6 my-4 overflow-y-auto">
            {activeSlideQuestion.image && (
              <img
                src={activeSlideQuestion.image}
                alt={activeSlideQuestion.text}
                referrerPolicy="no-referrer"
                className="max-h-[42vh] w-auto rounded-3xl object-contain shadow-2xl border border-white/15"
              />
            )}
            <h2
              className="text-2xl sm:text-4xl lg:text-5xl font-black text-center leading-tight"
              data-no-translate="true"
            >
              {activeSlideQuestion.text}
            </h2>

            {questionDisplayFormat === 'multiple-choice' &&
              Array.isArray(activeSlideQuestion.options) &&
              activeSlideQuestion.options.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-3xl">
                {activeSlideQuestion.options.map((optText: string, idx: number) => {
                  const isCorrect = idx === activeSlideQuestion.answerIndex;
                  return (
                    <div
                      key={idx}
                      className={`p-4 rounded-2xl border-2 text-lg font-extrabold flex items-center gap-3 ${
                        slideshowAnswerRevealed && isCorrect
                          ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                          : 'bg-white/5 border-white/15 text-white'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center font-black">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span data-no-translate="true">{optText}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {slideshowAnswerRevealed && (
              <div className="px-6 py-4 rounded-2xl bg-emerald-600 text-white font-black text-xl sm:text-2xl shadow-xl flex items-center gap-3 animate-in fade-in zoom-in-95">
                <Check size={26} />
                <span data-no-translate="true">{activeSlideQuestion.correctAnswerText}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                setSlideshowAnswerRevealed(false);
                setSlideshowIndex(
                  (slideshowIndex - 1 + normalizedQuestions.length) % normalizedQuestions.length
                );
              }}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 font-extrabold text-sm flex items-center gap-2 cursor-pointer"
            >
              <ChevronLeft size={18} />
              <span>Previous</span>
            </button>

            <button
              type="button"
              onClick={() => setSlideshowAnswerRevealed((prev) => !prev)}
              className="px-7 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 font-black text-base shadow-lg cursor-pointer"
            >
              {slideshowAnswerRevealed ? 'Hide Answer' : 'Reveal Answer (Space)'}
            </button>

            <button
              type="button"
              onClick={() => {
                setSlideshowAnswerRevealed(false);
                setSlideshowIndex((slideshowIndex + 1) % normalizedQuestions.length);
              }}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 font-extrabold text-sm flex items-center gap-2 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Synchronized Study Mode */}
      {isStudyModeOpen && (
        <UnifiedStudyMode
          questions={normalizedQuestions}
          onClose={() => setIsStudyModeOpen(false)}
          backLabel="Back"
          title="Study Mode"
          itemLabel="Question"
          initialIndex={studyIndex}
          containerId="modal-study-fullscreen-container"
          zIndexClass="z-[125]"
          autoGenerateChoices={true}
        />
      )}

      {/* Simplified Top Action Bar: Big Question Preview & Study Buttons Only */}
      <div className="w-full bg-white dark:bg-slate-900 border-b border-slate-200/90 dark:border-slate-800 px-5 sm:px-8 lg:px-12 py-4 shrink-0 flex flex-col gap-3 shadow-2xs">
        <div className="max-w-7xl w-full mx-auto flex flex-wrap items-center justify-end gap-3.5">
          {activeHubView === 'questions' && (
            <button
              type="button"
              onClick={() => setActiveHubView('modes')}
              className="mr-auto px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base sm:text-lg flex items-center gap-2.5 shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={20} />
              <span>Back to Games</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setActiveHubView((prev) => (prev === 'questions' ? 'modes' : 'questions'))
            }
            className={`px-6 sm:px-8 py-3.5 rounded-2xl font-black text-base sm:text-lg flex items-center gap-2.5 transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-md ${
              activeHubView === 'questions'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Layers size={20} />
            <span>Question Preview ({normalizedQuestions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStudyIndex(0);
              setStudySelectedOption(null);
              setStudyHistory({});
              setIsStudyModeOpen(true);
            }}
            className="px-6 sm:px-8 py-3.5 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:brightness-105 text-slate-950 font-black text-base sm:text-lg flex items-center gap-2.5 border-2 border-amber-200 shadow-md transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen size={20} />
            <span>Study</span>
          </button>

          {!fullTabPage && (
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
              title="Close"
            >
              <X className="w-6 h-6" />
            </button>
          )}
        </div>

        {/* Question Interactive Controls (Only shown when inside Question Preview) */}
        {activeHubView === 'questions' && (
          <div className="max-w-7xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Segmented Switcher: Question Only vs Multiple Choice (hidden for single-answer questions) */}
              {!isSingleAnswerOnly && (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setQuestionDisplayFormat('prompt-only')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      questionDisplayFormat === 'prompt-only'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <HelpCircle size={15} />
                    <span>Question Only</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionDisplayFormat('multiple-choice')}
                    className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      questionDisplayFormat === 'multiple-choice'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <ListChecks size={15} />
                    <span>Multiple Choice</span>
                  </button>
                </div>
              )}

              {/* Global Show / Hide All Answers Toggle */}
              <button
                type="button"
                onClick={() => {
                  const next = !showAllAnswers;
                  setShowAllAnswers(next);
                  if (!next) setRevealedCardIds({});
                }}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                  showAllAnswers
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100'
                }`}
              >
                {showAllAnswers ? <EyeOff size={15} /> : <Eye size={15} />}
                <span>{showAllAnswers ? 'Hide All Answers' : 'Show All Answers'}</span>
              </button>
            </div>

            {/* Quick Question Filter Input */}
            <div className="relative w-full sm:w-64">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={questionSearch}
                onChange={(e) => setQuestionSearch(e.target.value)}
                placeholder="Search questions..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Full-Screen Stage: Occupies 100% of Remaining Viewport Width & Height with Zero Blank Holes */}
      {activeHubView === 'modes' ? (
        showFlashcardsModePicker ? (
          /* CLEAN IMAGE-LED 8-MODE FLASHCARDS CLASSROOM GAMES CHOOSER */
          <div className="flex-1 w-full h-full px-5 sm:px-8 lg:px-10 py-6 sm:py-8 overflow-y-auto custom-scrollbar bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-white flex flex-col">
            <div className="max-w-7xl w-full mx-auto flex flex-col gap-5 sm:gap-6 my-auto">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowFlashcardsModePicker(false)}
                    className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-extrabold text-sm flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft size={18} />
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white truncate">
                      <span data-no-translate="true">{gameTitle}</span>
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-indigo-200/85">
                      Choose a Smart Board Flashcards Game · {FLASHCARD_GAME_MODES.length} Classroom Modes
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {FLASHCARD_GAME_MODES.map((modeCard) => (
                  <button
                    key={modeCard.id}
                    type="button"
                    onClick={() => handlePlayInterchangeable('flashcards-match', modeCard.id)}
                    className={`group relative rounded-[1.75rem] border-[3px] border-b-[8px] ${modeCard.ringClass} overflow-hidden text-left text-white flex flex-col hover:-translate-y-1.5 active:translate-y-0.5 transition-all duration-200 cursor-pointer bg-slate-900`}
                  >
                    <div className={`relative w-full aspect-[4/3] overflow-hidden bg-gradient-to-br ${modeCard.fallbackGrad}`}>
                      <img
                        src={modeCard.image}
                        alt={modeCard.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>

                    <div className={`w-full px-4 py-3.5 ${modeCard.footerBg} flex items-center justify-between gap-2.5`}>
                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-black tracking-tight text-white truncate">
                          {modeCard.title}
                        </h3>
                        <p className="text-[11px] sm:text-xs font-bold text-white/85 truncate">
                          {modeCard.subtitle}
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1.5 rounded-xl ${modeCard.playBtn} font-black text-xs flex items-center gap-1 shadow-md transition-colors whitespace-nowrap shrink-0`}
                      >
                        <Play size={13} className="fill-current" />
                        <span>Play</span>
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 w-full h-full px-5 sm:px-8 lg:px-12 py-6 overflow-y-auto custom-scrollbar">
            <div className="max-w-7xl mx-auto flex flex-col gap-8">
              {/* 1. Built For This Game Highlight Section */}
              {selectedCategory === 'all' && originalGameOption && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Gamepad2 size={22} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                        {t('modal.builtForGame')} ·{' '}
                        <span data-no-translate="true">
                          {isFlashcardsOnly && isOneWordFlashcardForSumo
                            ? `${originalGameOption.title} & Hamster Combat Touch Mode`
                            : originalGameOption.title}
                        </span>
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                    {renderGameCard(originalGameOption, true)}
                    {isFlashcardsOnly &&
                      publishedOptions
                        .filter((opt) => opt.id !== originalGameOption.id)
                        .map((opt) => renderGameCard(opt, false))}
                  </div>
                </div>
              )}

              {/* 2. Categorized Playable Game Sections (Hidden for Flashcards-only decks) */}
              {!isFlashcardsOnly &&
                orderedCategorySections.map((cat) => {
                  if (selectedCategory !== 'all' && selectedCategory !== cat.id) return null;
                  const gamesInCategory = publishedOptions.filter((opt) => {
                    if (opt.category !== cat.id) return false;
                    if (selectedCategory === 'all' && originalGameOption && opt.id === originalGameOption.id) {
                      return false;
                    }
                    return true;
                  });
                  if (gamesInCategory.length === 0) return null;
                  const CatIcon = cat.icon;

                  return (
                    <div key={cat.id} className="flex flex-col gap-4">
                      <div className="flex items-center gap-2.5">
                        <CatIcon size={22} className={`${cat.accentText} shrink-0`} />
                        <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                          {t(`home.cat.${cat.id}`, cat.title)}
                        </h2>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
                        {gamesInCategory.map((option) =>
                          renderGameCard(option, option.id === originalModeId)
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )
      ) : (
        /* Full-Screen Interactive Question Preview Grid (Baamboozle-inspired but full-bleed & balanced) */
        <div className="flex-1 w-full p-4 sm:p-6 lg:p-8 overflow-y-auto custom-scrollbar flex flex-col gap-5">
          {balancedQuestionRows.map((row, rowIdx) => (
            <div
              key={rowIdx}
              className={`w-full grid gap-5 ${
                row.length === 1
                  ? 'grid-cols-1'
                  : row.length === 2
                  ? 'grid-cols-1 md:grid-cols-2'
                  : row.length === 3
                  ? 'grid-cols-1 md:grid-cols-3'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {row.map((q) => {
                const idx = normalizedQuestions.findIndex((nq) => nq.id === q.id);
                return renderQuestionPreviewCard(q, idx >= 0 ? idx : 0);
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
