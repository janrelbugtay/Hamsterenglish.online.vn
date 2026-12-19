import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ViewState } from '../types';
import { FullscreenButton } from '../components/FullscreenButton';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { SetupCurriculumHeader } from '../components/SetupSmartControls';
import {
  AnswerContentMode,
  parseOptionContent,
  isDirectMediaUrl,
  formatOptionContent,
  getInstantCartoonPng,
  fetchRecommendedCartoonPng,
  normalizeKeyword,
} from '../utils/mediaAndPresets';
import { fetchAllAvailableFolders, mergeAllFolders, createUnifiedFolder } from '../lib/gameStore';
import {
  ArrowLeft,
  BookOpen,
  Plus,
  Sparkles,
  Save,
  X,
  Play,
  Copy,
  Trash2,
  FolderPlus,
  Shuffle,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  Maximize2,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Layers,
  Image as ImageIcon,
  Palette,
  Undo2,
  RefreshCw,
  ClipboardList,
  Trophy,
  Zap,
  Grid,
  Star,
  Flame,
  Eye,
  Crown,
  Users,
  Clock,
  SkipForward,
  SlidersHorizontal,
  ChevronDown,
  Gamepad2,
} from 'lucide-react';
import { collection, query, where, getDocs, doc, addDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { persistUserGameToCloudAndCache } from '../utils/platformCache';
import {
  MysteryBox3DLobby,
  CuteHamsterAvatar,
  BoxDifficultyMode,
  ArenaThemeId,
} from '../components/MysteryBox3DLobby';
import memoryGridBannerImg from '../assets/images/memory_grid_banner_1796450348511.jpg';
import {
  FLASHCARD_GAME_MODES,
  FlashcardPlayMode,
  parseFlashcardPlayMode,
  normalizeFlashcardsForGames,
  ClassroomTeam,
  FlashcardGameSharedProps,
  shuffleArray,
} from '../components/flashcardGames/flashcardGameUtils';
import {
  ListeningTapGame,
} from '../components/flashcardGames/FlashcardVisualGames';
import {
  SpeedMatchGame,
  SpinWheelGame,
  SpellingScrambleGame,
} from '../components/flashcardGames/FlashcardArcadeGames';
import { WhatsMissingStage } from '../components/whatsMissing/WhatsMissingStage';
import { RevealGuessStage } from '../components/revealGuess/RevealGuessStage';
import { ZoomGuessStage } from '../components/zoomGuess/ZoomGuessStage';
import { WhatsMissingTeam } from '../components/whatsMissing/types';
import { TimerMusicHandle, TimerMusicPlayer } from '../components/whatsMissing/TimerMusicPlayer';
import { playWhatsMissingSfx } from '../components/whatsMissing/whatsMissingAudio';

/*************************************************************
 * 1. VIBRANT CARD COLOR PALETTES & THEMES DEFINITION
 *************************************************************/
export type { FlashcardPlayMode };

type FlipDisplayMode =
  | 'front-first'
  | 'back-first'
  | 'picture-word'
  | 'word-picture'
  | 'word-meaning'
  | 'meaning-word';

interface FlipDisplayModeOption {
  id: FlipDisplayMode;
  label: string;
  shortLabel: string;
  description: string;
  group: 'standard' | 'picture-word' | 'word-meaning';
}

const FLIP_DISPLAY_MODE_OPTIONS: FlipDisplayModeOption[] = [
  {
    id: 'front-first',
    label: 'Front First',
    shortLabel: 'Front First',
    description: 'Front (Word + Picture) → Back (Meaning)',
    group: 'standard',
  },
  {
    id: 'back-first',
    label: 'Back First',
    shortLabel: 'Back First',
    description: 'Back (Meaning) → Front (Word + Picture)',
    group: 'standard',
  },
  {
    id: 'picture-word',
    label: 'Picture → Word',
    shortLabel: 'Picture → Word',
    description: 'Front: Picture only · Back: Word only (No meaning)',
    group: 'picture-word',
  },
  {
    id: 'word-picture',
    label: 'Word → Picture',
    shortLabel: 'Word → Picture',
    description: 'Front: Word only · Back: Picture only (No meaning)',
    group: 'picture-word',
  },
  {
    id: 'word-meaning',
    label: 'Word → Meaning',
    shortLabel: 'Word → Meaning',
    description: 'Front: Word only · Back: Meaning only (No picture)',
    group: 'word-meaning',
  },
  {
    id: 'meaning-word',
    label: 'Meaning → Word',
    shortLabel: 'Meaning → Word',
    description: 'Front: Meaning only · Back: Word only (No picture)',
    group: 'word-meaning',
  },
];

interface ResolvedFlipFace {
  text: string;
  media: string;
  badge: string;
  autoSpeakText: string;
  manualSpeakText: string;
  forceTextOnly?: boolean;
  forceMediaOnly?: boolean;
  emptyFallback?: string;
}

function resolveFlipCardFaces(
  card: FlashcardItem,
  mode: FlipDisplayMode,
  sides: 1 | 2
): { front: ResolvedFlipFace; back: ResolvedFlipFace } {
  const frontParsed = parseOptionContent(card.frontText || '');
  const backParsed = parseOptionContent(card.backText || '');

  const wordText = (frontParsed.imageUrl ? frontParsed.text : card.frontText || '').trim();
  const meaningText = (backParsed.imageUrl ? backParsed.text : card.backText || '').trim();

  const rawFrontPic = (card.frontMedia || frontParsed.imageUrl || '').trim();
  const rawBackPic = (card.backMedia || backParsed.imageUrl || '').trim();
  const pictureMedia =
    rawFrontPic && rawFrontPic !== '✨'
      ? rawFrontPic
      : rawBackPic && rawBackPic !== '✨'
      ? rawBackPic
      : '';

  if (mode === 'picture-word') {
    const resolvedWord = wordText || meaningText;
    return {
      front: {
        text: '',
        media: pictureMedia,
        badge: 'Front • Picture',
        autoSpeakText: '',
        manualSpeakText: resolvedWord,
        forceMediaOnly: true,
        emptyFallback: 'No picture on this card · Tap to flip for the word',
      },
      back: {
        text: resolvedWord,
        media: '',
        badge: 'Back • Word',
        autoSpeakText: resolvedWord,
        manualSpeakText: resolvedWord,
        forceTextOnly: true,
        emptyFallback: 'No word on this card',
      },
    };
  }

  if (mode === 'word-picture') {
    const resolvedWord = wordText || meaningText;
    return {
      front: {
        text: resolvedWord,
        media: '',
        badge: 'Front • Word',
        autoSpeakText: resolvedWord,
        manualSpeakText: resolvedWord,
        forceTextOnly: true,
        emptyFallback: 'No word on this card',
      },
      back: {
        text: '',
        media: pictureMedia,
        badge: 'Back • Picture',
        autoSpeakText: '',
        manualSpeakText: resolvedWord,
        forceMediaOnly: true,
        emptyFallback: 'No picture on this card',
      },
    };
  }

  if (mode === 'word-meaning') {
    return {
      front: {
        text: wordText,
        media: '',
        badge: 'Front • Word',
        autoSpeakText: wordText,
        manualSpeakText: wordText,
        forceTextOnly: true,
        emptyFallback: 'No word on this card',
      },
      back: {
        text: meaningText,
        media: '',
        badge: 'Back • Meaning',
        autoSpeakText: meaningText,
        manualSpeakText: meaningText,
        forceTextOnly: true,
        emptyFallback: 'No meaning on this card',
      },
    };
  }

  if (mode === 'meaning-word') {
    return {
      front: {
        text: meaningText,
        media: '',
        badge: 'Front • Meaning',
        autoSpeakText: meaningText,
        manualSpeakText: meaningText,
        forceTextOnly: true,
        emptyFallback: 'No meaning on this card',
      },
      back: {
        text: wordText,
        media: '',
        badge: 'Back • Word',
        autoSpeakText: wordText,
        manualSpeakText: wordText,
        forceTextOnly: true,
        emptyFallback: 'No word on this card',
      },
    };
  }

  return {
    front: {
      text: card.frontText || '',
      media: card.frontMedia || '',
      badge: sides === 2 ? 'Front • Prompt' : 'Card',
      autoSpeakText: wordText,
      manualSpeakText: wordText || meaningText,
    },
    back: {
      text: card.backText || '',
      media: card.backMedia || '',
      badge: 'Back • Answer',
      autoSpeakText: meaningText,
      manualSpeakText: meaningText || wordText,
    },
  };
}

const MEMORY_TEAM_THEMES = [
  {
    name: 'Sky',
    grad: 'from-sky-500 to-blue-600',
    activeBg: 'from-sky-500/95 via-blue-600/95 to-indigo-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-sky-500 text-white',
    dot: 'bg-sky-400',
  },
  {
    name: 'Rose',
    grad: 'from-rose-500 to-pink-600',
    activeBg: 'from-rose-500/95 via-pink-600/95 to-red-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-rose-500 text-white',
    dot: 'bg-rose-400',
  },
  {
    name: 'Emerald',
    grad: 'from-emerald-500 to-teal-600',
    activeBg: 'from-emerald-500/95 via-teal-600/95 to-green-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-emerald-500 text-white',
    dot: 'bg-emerald-400',
  },
  {
    name: 'Amber',
    grad: 'from-amber-500 to-orange-600',
    activeBg: 'from-amber-500/95 via-orange-600/95 to-amber-700/95',
    ring: 'border-yellow-200 ring-yellow-300/60',
    badge: 'bg-amber-500 text-slate-950',
    dot: 'bg-amber-400',
  },
  {
    name: 'Violet',
    grad: 'from-violet-500 to-purple-600',
    activeBg: 'from-violet-500/95 via-purple-600/95 to-fuchsia-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-violet-500 text-white',
    dot: 'bg-violet-400',
  },
  {
    name: 'Cyan',
    grad: 'from-cyan-500 to-teal-600',
    activeBg: 'from-cyan-500/95 via-teal-600/95 to-sky-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-cyan-500 text-slate-950',
    dot: 'bg-cyan-400',
  },
  {
    name: 'Fuchsia',
    grad: 'from-fuchsia-500 to-pink-600',
    activeBg: 'from-fuchsia-500/95 via-pink-600/95 to-purple-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-fuchsia-500 text-white',
    dot: 'bg-fuchsia-400',
  },
  {
    name: 'Lime',
    grad: 'from-lime-500 to-emerald-600',
    activeBg: 'from-lime-500/95 via-emerald-600/95 to-green-700/95',
    ring: 'border-amber-300 ring-amber-300/60',
    badge: 'bg-lime-500 text-slate-950',
    dot: 'bg-lime-400',
  },
];

export interface CardColorPalette {
  name: string;
  headerGrad: string;
  borderClass: string;
  surfaceBg: string;
  innerBorder: string;
  pillClass: string;
  accentText: string;
  glowShadow: string;
}

export const CARD_PALETTES: CardColorPalette[] = [
  {
    name: 'Emerald Jewel',
    headerGrad: 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500',
    borderClass: 'border-emerald-400',
    surfaceBg: 'bg-gradient-to-br from-white via-emerald-50/50 to-teal-50/70',
    innerBorder: 'border-emerald-200/80',
    pillClass: 'bg-white/25 text-white border-white/40',
    accentText: 'text-emerald-700',
    glowShadow: 'shadow-[0_28px_70px_-14px_rgba(16,185,129,0.5)]',
  },
  {
    name: 'Royal Violet',
    headerGrad: 'bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-500',
    borderClass: 'border-violet-400',
    surfaceBg: 'bg-gradient-to-br from-white via-violet-50/50 to-fuchsia-50/70',
    innerBorder: 'border-violet-200/80',
    pillClass: 'bg-white/25 text-white border-white/40',
    accentText: 'text-violet-700',
    glowShadow: 'shadow-[0_28px_70px_-14px_rgba(139,92,246,0.5)]',
  },
  {
    name: 'Sunburst Amber',
    headerGrad: 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500',
    borderClass: 'border-amber-400',
    surfaceBg: 'bg-gradient-to-br from-white via-amber-50/55 to-orange-50/70',
    innerBorder: 'border-amber-200/80',
    pillClass: 'bg-white/25 text-white border-white/40',
    accentText: 'text-amber-700',
    glowShadow: 'shadow-[0_28px_70px_-14px_rgba(245,158,11,0.5)]',
  },
  {
    name: 'Ocean Cyan',
    headerGrad: 'bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600',
    borderClass: 'border-sky-400',
    surfaceBg: 'bg-gradient-to-br from-white via-sky-50/55 to-indigo-50/70',
    innerBorder: 'border-sky-200/80',
    pillClass: 'bg-white/25 text-white border-white/40',
    accentText: 'text-sky-700',
    glowShadow: 'shadow-[0_28px_70px_-14px_rgba(14,165,233,0.5)]',
  },
  {
    name: 'Coral Rose',
    headerGrad: 'bg-gradient-to-r from-rose-500 via-pink-500 to-fuchsia-600',
    borderClass: 'border-rose-400',
    surfaceBg: 'bg-gradient-to-br from-white via-rose-50/50 to-pink-50/70',
    innerBorder: 'border-rose-200/80',
    pillClass: 'bg-white/25 text-white border-white/40',
    accentText: 'text-rose-700',
    glowShadow: 'shadow-[0_28px_70px_-14px_rgba(244,63,94,0.5)]',
  },
  {
    name: 'Electric Indigo',
    headerGrad: 'bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500',
    borderClass: 'border-indigo-400',
    surfaceBg: 'bg-gradient-to-br from-white via-indigo-50/55 to-sky-50/70',
    innerBorder: 'border-indigo-200/80',
    pillClass: 'bg-white/25 text-white border-white/40',
    accentText: 'text-indigo-700',
    glowShadow: 'shadow-[0_28px_70px_-14px_rgba(99,102,241,0.5)]',
  },
];

export interface FlashcardTheme {
  id: 'london' | 'cyber' | 'jungle' | 'space' | 'classroom';
  name: string;
  subtitle: string;
  badge: string;
  cardFont: string;
  previewBgClass: string;
  deckCardBg: string;
  emblemSvg: React.ReactNode;
  stageSvg: React.ReactNode;
}

const THEMES: Record<string, FlashcardTheme> = {
  london: {
    id: 'london',
    name: 'London Sunset',
    subtitle: 'Big Ben, Red Bus & Golden Glow',
    badge: '🇬🇧 London Sunset',
    cardFont: "font-['Playfair_Display',Georgia,serif]",
    previewBgClass: 'bg-gradient-to-br from-indigo-900 via-rose-700 to-amber-500',
    deckCardBg: 'bg-gradient-to-br from-amber-400 via-rose-500 to-indigo-700 border-amber-200 text-white',
    emblemSvg: (
      <svg viewBox="0 0 120 100" className="w-24 h-20 sm:w-28 sm:h-24 text-amber-300 fill-current drop-shadow">
        <rect x="53" y="6" width="14" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="M56 20 H64 V30 H56 Z" />
        <path d="M22 65 C18 42, 35 30, 58 34 C45 42, 42 54, 45 65 Z" opacity="0.85" />
        <path d="M98 65 C102 42, 85 30, 62 34 C75 42, 78 54, 75 65 Z" opacity="0.85" />
        <path d="M25 65 H95 L88 84 H32 Z" />
        <rect x="28" y="87" width="64" height="7" rx="3" />
        <circle cx="32" cy="48" r="4" />
        <circle cx="60" cy="44" r="5" />
        <circle cx="88" cy="48" r="4" />
      </svg>
    ),
    stageSvg: (
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        <div className="absolute inset-0 bg-gradient-to-br from-[#1e1b4b] via-[#4c1d95] to-[#be185d]" />
        <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-amber-400/25 blur-3xl" />
        <div className="absolute bottom-0 right-10 w-[28rem] h-[28rem] rounded-full bg-cyan-400/20 blur-3xl" />
        <svg viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="fogGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e1b4b" stopOpacity="0.1" />
              <stop offset="70%" stopColor="#311042" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.55" />
            </linearGradient>
          </defs>
          <circle cx="1180" cy="150" r="110" fill="#fde047" opacity="0.22" />
          <g opacity="0.55" transform="translate(610, 60)">
            <path d="M40 90 C40 30, 120 30, 120 90 Z" fill="#6366f1" />
            <rect x="35" y="90" width="90" height="580" fill="#4338ca" />
            <rect x="48" y="130" width="22" height="40" rx="11" fill="#fef08a" opacity="0.8" />
            <rect x="90" y="130" width="22" height="40" rx="11" fill="#fef08a" opacity="0.8" />
            <rect x="48" y="210" width="22" height="40" rx="11" fill="#38bdf8" opacity="0.65" />
            <rect x="90" y="210" width="22" height="40" rx="11" fill="#38bdf8" opacity="0.65" />
          </g>
          <g opacity="0.9" transform="translate(960, -20)">
            <polygon points="90,0 45,120 135,120" fill="#f59e0b" />
            <rect x="40" y="120" width="100" height="580" fill="#3730a3" stroke="#818cf8" strokeWidth="3" />
            <rect x="30" y="160" width="120" height="110" fill="#1e1b4b" stroke="#fbbf24" strokeWidth="4" />
            <circle cx="90" cy="215" r="38" fill="#fef9c3" stroke="#f59e0b" strokeWidth="5" />
            <line x1="90" y1="215" x2="90" y2="190" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
            <line x1="90" y1="215" x2="110" y2="225" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
          </g>
          <g opacity="0.7" transform="translate(45, 75)">
            <path d="M20 75 C20 15, 290 15, 290 75 Z" fill="#e11d48" />
            <rect x="15" y="75" width="280" height="680" rx="8" fill="#f43f5e" stroke="#9f1239" strokeWidth="6" />
            <rect x="45" y="150" width="95" height="520" fill="#7dd3fc" opacity="0.55" />
            <rect x="165" y="150" width="95" height="520" fill="#7dd3fc" opacity="0.55" />
          </g>
          <g className="bus-bob" opacity="0.88" transform="translate(680, 460)">
            <rect x="0" y="0" width="330" height="220" rx="18" fill="#ef4444" />
            <rect x="15" y="20" width="65" height="55" rx="6" fill="#fef08a" opacity="0.95" />
            <rect x="92" y="20" width="65" height="55" rx="6" fill="#fef08a" opacity="0.95" />
            <rect x="170" y="20" width="65" height="55" rx="6" fill="#fef08a" opacity="0.95" />
            <rect x="248" y="20" width="65" height="55" rx="6" fill="#fef08a" opacity="0.95" />
            <rect x="10" y="95" width="310" height="16" fill="#fde047" opacity="0.95" />
            <rect x="90" y="125" width="145" height="65" rx="6" fill="#bae6fd" />
            <circle cx="65" cy="220" r="28" fill="#0f172a" />
            <circle cx="65" cy="220" r="14" fill="#cbd5e1" />
            <circle cx="265" cy="220" r="28" fill="#0f172a" />
            <circle cx="265" cy="220" r="14" fill="#cbd5e1" />
          </g>
          <rect width="1440" height="800" fill="url(#fogGrad)" />
        </svg>
      </div>
    ),
  },
  cyber: {
    id: 'cyber',
    name: 'Cyber Neon',
    subtitle: 'Synthwave Grid & Neon Pulse',
    badge: '⚡ Cyber Neon',
    cardFont: "font-['Orbitron',sans-serif]",
    previewBgClass: 'bg-gradient-to-br from-slate-900 via-purple-900 to-pink-500',
    deckCardBg: 'bg-gradient-to-br from-cyan-500 via-purple-600 to-pink-500 border-cyan-200 text-white',
    emblemSvg: (
      <svg viewBox="0 0 120 120" className="w-24 h-24 sm:w-28 sm:h-28 text-cyan-200 fill-none stroke-current drop-shadow-[0_0_12px_rgba(34,211,238,0.9)]" strokeWidth="4">
        <polygon points="60,8 106,34 106,86 60,112 14,86 14,34" />
        <polygon points="60,22 92,40 92,80 60,98 28,80 28,40" stroke="#f472b6" />
        <path d="M64 36 L44 64 H62 L56 86 L78 56 H60 Z" fill="currentColor" />
      </svg>
    ),
    stageSvg: (
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        <div className="absolute inset-0 bg-gradient-to-b from-[#090418] via-[#2e1065] to-[#701a75]" />
        <svg viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <defs>
            <linearGradient id="sunGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="45%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>
          <circle cx="720" cy="390" r="195" fill="url(#sunGrad)" opacity="0.9" />
          <polygon points="0,480 220,370 430,450 670,350 920,460 1190,360 1440,480 1440,800 0,800" fill="#090418" />
          <g stroke="#22d3ee" strokeWidth="2" opacity="0.65">
            <line x1="0" y1="480" x2="1440" y2="480" />
            <line x1="0" y1="520" x2="1440" y2="520" />
            <line x1="0" y1="570" x2="1440" y2="570" />
            <line x1="0" y1="635" x2="1440" y2="635" />
            <line x1="0" y1="715" x2="1440" y2="715" />
            <line x1="720" y1="480" x2="-200" y2="800" />
            <line x1="720" y1="480" x2="150" y2="800" />
            <line x1="720" y1="480" x2="460" y2="800" />
            <line x1="720" y1="480" x2="720" y2="800" />
            <line x1="720" y1="480" x2="980" y2="800" />
            <line x1="720" y1="480" x2="1290" y2="800" />
            <line x1="720" y1="480" x2="1640" y2="800" />
          </g>
        </svg>
      </div>
    ),
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle Safari',
    subtitle: 'Tropical Canopy & Golden Compass',
    badge: '🌴 Jungle Safari',
    cardFont: "font-['Fredoka',sans-serif]",
    previewBgClass: 'bg-gradient-to-br from-emerald-700 via-teal-500 to-amber-400',
    deckCardBg: 'bg-gradient-to-br from-emerald-500 via-teal-500 to-amber-400 border-amber-200 text-white',
    emblemSvg: (
      <svg viewBox="0 0 120 120" className="w-24 h-24 sm:w-28 sm:h-28 text-amber-100 fill-current drop-shadow">
        <circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" strokeWidth="6" />
        <polygon points="60,18 70,50 102,60 70,70 60,102 50,70 18,60 50,50" />
        <circle cx="60" cy="60" r="8" fill="#f59e0b" />
      </svg>
    ),
    stageSvg: (
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        <div className="absolute inset-0 bg-gradient-to-br from-[#064e3b] via-[#0d9488] to-[#15803d]" />
        <svg viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <polygon points="200,0 450,0 900,800 400,800" fill="#fef08a" opacity="0.16" />
          <polygon points="700,0 950,0 1350,800 950,800" fill="#fef08a" opacity="0.16" />
          <path d="M0 560 Q360 450 720 550 T1440 520 L1440 800 L0 800 Z" fill="#047857" opacity="0.85" />
          <path d="M0 640 Q420 540 860 640 T1440 600 L1440 800 L0 800 Z" fill="#064e3b" opacity="0.85" />
          <path d="M120,0 Q150,180 90,320" stroke="#34d399" strokeWidth="8" fill="none" opacity="0.7" />
          <path d="M1320,0 Q1260,210 1340,360" stroke="#34d399" strokeWidth="8" fill="none" opacity="0.7" />
        </svg>
      </div>
    ),
  },
  space: {
    id: 'space',
    name: 'Space Odyssey',
    subtitle: 'Galactic Nebula & Starfleet Rocket',
    badge: '🚀 Space Odyssey',
    cardFont: "font-['Plus_Jakarta_Sans',sans-serif]",
    previewBgClass: 'bg-gradient-to-br from-indigo-950 via-blue-700 to-cyan-400',
    deckCardBg: 'bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-400 border-sky-200 text-white',
    emblemSvg: (
      <svg viewBox="0 0 120 120" className="w-24 h-24 sm:w-28 sm:h-28 text-white fill-current drop-shadow">
        <path d="M60 14 C78 34, 82 62, 78 82 L94 96 L76 96 L60 88 L44 96 L26 96 L42 82 C38 62, 42 34, 60 14 Z" />
        <circle cx="60" cy="52" r="10" fill="#0284c7" />
      </svg>
    ),
    stageSvg: (
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        <div className="absolute inset-0 bg-gradient-to-br from-[#0f172a] via-[#1e1b4b] to-[#311042]" />
        <div className="absolute top-12 left-1/4 w-96 h-96 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="absolute bottom-12 right-1/4 w-96 h-96 rounded-full bg-cyan-400/20 blur-3xl" />
        <svg viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full">
          <g fill="#ffffff" opacity="0.9">
            <circle cx="150" cy="120" r="2.5" />
            <circle cx="380" cy="80" r="3.5" />
            <circle cx="620" cy="160" r="2" />
            <circle cx="890" cy="95" r="3" />
            <circle cx="1180" cy="150" r="2.5" />
            <circle cx="1350" cy="70" r="3.5" />
            <circle cx="240" cy="340" r="2.5" />
            <circle cx="1060" cy="310" r="3" />
            <circle cx="1290" cy="410" r="2" />
          </g>
          <g className="float-slow" transform="translate(1050, 140)">
            <circle cx="120" cy="120" r="85" fill="#6366f1" />
            <ellipse cx="120" cy="125" rx="155" ry="32" fill="none" stroke="#38bdf8" strokeWidth="12" opacity="0.85" transform="rotate(-18 120 120)" />
          </g>
          <circle cx="210" cy="210" r="55" fill="#f43f5e" opacity="0.8" />
        </svg>
      </div>
    ),
  },
  classroom: {
    id: 'classroom',
    name: 'Classic Chalkboard',
    subtitle: 'Warm Green Board & Gold Trophy',
    badge: '🏫 Chalkboard',
    cardFont: "font-['Fredoka',sans-serif]",
    previewBgClass: 'bg-gradient-to-br from-emerald-800 via-teal-700 to-amber-500',
    deckCardBg: 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 border-amber-100 text-white',
    emblemSvg: (
      <svg viewBox="0 0 120 120" className="w-24 h-24 sm:w-28 sm:h-28 text-white fill-current drop-shadow">
        <polygon points="60,15 73,44 105,48 81,70 87,102 60,86 33,102 39,70 15,48 47,44" />
      </svg>
    ),
    stageSvg: (
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        <div className="absolute inset-0 bg-gradient-to-br from-[#14532d] via-[#1b4332] to-[#0f5132] border-[16px] border-[#b45309]" />
        <svg viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 w-full h-full opacity-25">
          <text x="120" y="160" fill="#fef08a" fontSize="42" fontFamily="serif">A B C • 1 2 3 ★</text>
          <circle cx="1240" cy="180" r="70" fill="none" stroke="#38bdf8" strokeWidth="4" strokeDasharray="10 8" />
        </svg>
      </div>
    ),
  },
};

export interface FlashcardItem {
  id: string | number;
  frontText: string;
  backText: string;
  frontMedia?: string;
  backMedia?: string;
}

const BLANK_CARD = (idSuffix: string = ''): FlashcardItem => ({
  id: `card_${Date.now()}_${idSuffix || Math.random().toString(36).substring(2, 6)}`,
  frontText: '',
  backText: '',
  frontMedia: '',
  backMedia: '',
});

/**
 * Smart Flashcard Side Input matching AR Games (SmartOptionInput / SmartQuestionInput):
 * - Auto-recommends Cartoon PNGs/GIFs when Display Only Images or Both is active
 * - Displays inline Media button on the right, or clickable attached thumbnail with Change / Delete popover
 */
function SmartFlashcardSideInput({
  textValue,
  mediaValue,
  onChangeText,
  onChangeMedia,
  onOpenMediaPicker,
  placeholder,
  contentMode,
  accentColor = 'blue',
}: {
  textValue: string;
  mediaValue?: string;
  onChangeText: (val: string) => void;
  onChangeMedia: (val: string) => void;
  onOpenMediaPicker: (initialQuery: string) => void;
  placeholder: string;
  contentMode: 'text' | 'photo' | 'both';
  accentColor?: 'blue' | 'emerald' | 'indigo';
}) {
  const safeText = typeof textValue === 'string' ? textValue : '';
  const isAutoPhotos = contentMode !== 'text';
  const [menuOpen, setMenuOpen] = useState(false);
  const [dismissedAutoUrl, setDismissedAutoUrl] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const onChangeMediaRef = useRef(onChangeMedia);
  onChangeMediaRef.current = onChangeMedia;
  const lastAutoMediaUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  // Auto-recommend Cartoon PNG when typing and Display Only Images or Both is selected
  useEffect(() => {
    if (!isAutoPhotos) return;
    const clean = normalizeKeyword(safeText);
    const currentMedia = (mediaValue || '').trim();
    const isUsingAutoMedia =
      Boolean(currentMedia) &&
      lastAutoMediaUrlRef.current !== null &&
      currentMedia === lastAutoMediaUrlRef.current;

    if (!clean || clean.length < 2) {
      if (isUsingAutoMedia) {
        lastAutoMediaUrlRef.current = null;
        onChangeMediaRef.current('');
      }
      return;
    }

    // Preserve manually picked images; only auto-fill when empty or updating an auto-assigned image
    if (currentMedia && currentMedia !== '✨' && !isUsingAutoMedia) return;

    const instant = getInstantCartoonPng(clean);
    if (instant && instant !== dismissedAutoUrl) {
      if (currentMedia !== instant) {
        lastAutoMediaUrlRef.current = instant;
        onChangeMediaRef.current(instant);
      }
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const url = await fetchRecommendedCartoonPng(clean);
      if (cancelled) return;
      if (url && url !== dismissedAutoUrl) {
        if (currentMedia !== url) {
          lastAutoMediaUrlRef.current = url;
          onChangeMediaRef.current(url);
        }
      } else if (isUsingAutoMedia) {
        // Clear stale auto-assigned picture when the edited word no longer matches it
        lastAutoMediaUrlRef.current = null;
        onChangeMediaRef.current('');
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [safeText, isAutoPhotos, mediaValue, dismissedAutoUrl]);

  const cleanMedia = (mediaValue || '').trim();
  const hasMedia = Boolean(cleanMedia && cleanMedia !== '✨');
  const isUrl = isDirectMediaUrl(cleanMedia);

  const focusRingClass =
    accentColor === 'emerald'
      ? 'focus-within:border-emerald-500'
      : accentColor === 'indigo'
      ? 'focus-within:border-indigo-500'
      : 'focus-within:border-blue-500';

  return (
    <div
      className={`flex-1 flex items-center gap-2 min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 transition-colors ${focusRingClass}`}
    >
      <input
        type="text"
        value={safeText.replace(/\n/g, ' ')}
        onChange={(e) => {
          setDismissedAutoUrl(null);
          onChangeText(e.target.value);
        }}
        placeholder={
          contentMode === 'photo'
            ? 'Type word to generate image...'
            : placeholder
        }
        className={`flex-1 min-w-0 bg-transparent outline-none py-1.5 ${
          contentMode === 'photo'
            ? 'text-xs text-slate-600 dark:text-slate-300 font-medium'
            : 'text-sm text-slate-800 dark:text-white font-semibold'
        }`}
      />

      {hasMedia ? (
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="w-11 h-11 rounded-xl border-2 border-purple-400/80 hover:border-purple-600 bg-white dark:bg-slate-800 p-0.5 flex items-center justify-center overflow-hidden shadow-xs cursor-pointer transition-all"
            title="Click to Change or Delete media"
          >
            {isUrl ? (
              <img
                src={cleanMedia}
                alt={safeText || 'Card Media'}
                className="w-full h-full object-contain rounded-lg"
              />
            ) : (
              <span className="text-xl leading-none select-none">{cleanMedia}</span>
            )}
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-1.5 z-50 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1.5 flex items-center gap-1.5 min-w-max">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenMediaPicker(normalizeKeyword(safeText) || safeText.trim() || '');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <RefreshCw size={12} />
                <span>Change</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (cleanMedia) setDismissedAutoUrl(cleanMedia);
                  onChangeMedia('');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Trash2 size={12} />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onOpenMediaPicker(normalizeKeyword(safeText) || safeText.trim() || '')}
          className="bg-purple-500/15 hover:bg-purple-600 text-purple-600 dark:text-purple-300 hover:text-white px-3 py-2 rounded-xl transition-colors shrink-0 cursor-pointer flex items-center gap-1.5 text-xs sm:text-sm font-bold border border-purple-500/30 shadow-xs"
          title="Add Photo or GIPHY GIF"
        >
          <ImageIcon size={16} />
          <span>Media</span>
        </button>
      )}
    </div>
  );
}

export function FlashcardsMatch({
  onViewChange,
  initialGame,
}: {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}) {
  const { user } = useAuth();

  // Setup / Activity Metadata
  const [topic, setTopic] = useState('');
  const [classLevel, setClassLevel] = useState('');
  const [folderId, setFolderId] = useState('');
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);

  // Config: 1-Sided vs 2-Sided & Content Mode & Theme
  const [cardSides, setCardSides] = useState<1 | 2>(2); // 1 = Single Side, 2 = Double-Side Flip
  const [contentMode, setContentMode] = useState<'text' | 'photo' | 'both'>('text');
  const [theme, setTheme] = useState<'london' | 'cyber' | 'jungle' | 'space' | 'classroom'>('london');
  const [cards, setCards] = useState<FlashcardItem[]>([BLANK_CARD('1')]);

  // Play / Dealer State
  const [screen, setScreen] = useState<'setup' | 'memory-lobby' | 'play'>('setup');
  const [playMode, setPlayMode] = useState<FlashcardPlayMode>('flip');
  const [whatsMissingRounds, setWhatsMissingRounds] = useState<number>(10);
  const [revealGuessRounds, setRevealGuessRounds] = useState<number>(10);
  const [zoomGuessRounds, setZoomGuessRounds] = useState<number>(10);
  const [lobbyReturnTarget, setLobbyReturnTarget] = useState<'setup' | 'external' | 'flip'>('setup');
  const [lobbyInitialStep, setLobbyInitialStep] = useState<'sliders' | 'teams'>('sliders');
  const [undealtDeck, setUndealtDeck] = useState<FlashcardItem[]>([]);
  const [dealtHistory, setDealtHistory] = useState<FlashcardItem[]>([]);
  const [currentCard, setCurrentCard] = useState<FlashcardItem | null>(null);
  const [isCurrentFlipped, setIsCurrentFlipped] = useState<boolean>(false);
  const [flipAnimDirection, setFlipAnimDirection] = useState<'to-back' | 'to-front' | null>(null);
  const flipAnimTimeoutRef = useRef<number | null>(null);
  const [flipDisplayMode, setFlipDisplayMode] = useState<FlipDisplayMode>('front-first');
  const [showFlipModeMenu, setShowFlipModeMenu] = useState<boolean>(false);
  const flipModeMenuRef = useRef<HTMLDivElement | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [soundVolume, setSoundVolume] = useState<number>(75);
  const soundEnabledRef = useRef<boolean>(true);
  const soundVolumeRef = useRef<number>(75);
  const [showVolumePopover, setShowVolumePopover] = useState<boolean>(false);
  const volumePopoverRef = useRef<HTMLDivElement | null>(null);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(false);
  const [fontSizeStep, setFontSizeStep] = useState<number>(0); // -2 to +2 around smart auto-fit

  const isCustomSplitFlipMode =
    flipDisplayMode === 'picture-word' ||
    flipDisplayMode === 'word-picture' ||
    flipDisplayMode === 'word-meaning' ||
    flipDisplayMode === 'meaning-word';
  const effectiveFlipTwoSided = cardSides === 2 || isCustomSplitFlipMode;
  const flipStartsOnBack = flipDisplayMode === 'back-first' && cardSides === 2;
  const activeFlipModeOption =
    FLIP_DISPLAY_MODE_OPTIONS.find((opt) => opt.id === flipDisplayMode) ||
    FLIP_DISPLAY_MODE_OPTIONS[0];

  // Celebratory Match / Confetti / Mismatch Effects State
  const [matchBurst, setMatchBurst] = useState<{ key: number; label: string } | null>(null);
  const matchBurstTimeoutRef = useRef<number | null>(null);
  const [confettiBurst, setConfettiBurst] = useState<{ key: number; mode: 'match' | 'win' } | null>(null);
  const confettiTimeoutRef = useRef<number | null>(null);
  const [mismatchFlash, setMismatchFlash] = useState<boolean>(false);
  const [justMatchedPairId, setJustMatchedPairId] = useState<string | null>(null);
  const [teamScorePopup, setTeamScorePopup] = useState<{
    key: number;
    teamIdx: number;
    points?: number;
  } | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    soundVolumeRef.current = soundVolume;
  }, [soundVolume]);

  useEffect(() => {
    if (!showVolumePopover && !showFlipModeMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (volumePopoverRef.current && !volumePopoverRef.current.contains(e.target as Node)) {
        setShowVolumePopover(false);
      }
      if (flipModeMenuRef.current && !flipModeMenuRef.current.contains(e.target as Node)) {
        setShowFlipModeMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [showVolumePopover, showFlipModeMenu]);

  const handleChangeSoundVolume = (vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    setSoundVolume(clamped);
    soundVolumeRef.current = clamped;
    if (clamped === 0) {
      setSoundEnabled(false);
      soundEnabledRef.current = false;
    } else if (!soundEnabledRef.current) {
      setSoundEnabled(true);
      soundEnabledRef.current = true;
    }
  };

  const handleToggleSoundMute = () => {
    if (!soundEnabled || soundVolume === 0) {
      const nextVol = soundVolume === 0 ? 75 : soundVolume;
      setSoundVolume(nextVol);
      soundVolumeRef.current = nextVol;
      setSoundEnabled(true);
      soundEnabledRef.current = true;
    } else {
      setSoundEnabled(false);
      soundEnabledRef.current = false;
    }
  };

  const triggerConfetti = (mode: 'match' | 'win') => {
    if (confettiTimeoutRef.current) window.clearTimeout(confettiTimeoutRef.current);
    setConfettiBurst((prev) => ({ key: (prev?.key || 0) + 1, mode }));
    confettiTimeoutRef.current = window.setTimeout(() => {
      setConfettiBurst(null);
    }, mode === 'win' ? 3200 : 1400);
  };

  // Classic Flip Arcade Mastery State
  const [masteredCardIds, setMasteredCardIds] = useState<string[]>([]);
  const [flipXp, setFlipXp] = useState<number>(0);
  const [flipStreak, setFlipStreak] = useState<number>(0);
  const [flipBestStreak, setFlipBestStreak] = useState<number>(0);
  const [flipComplete, setFlipComplete] = useState<boolean>(false);

  // Shared Smart Board Classroom Session State (unified with Memory Grid Lobby teams, timer & question count)
  const [showClassroomPodium, setShowClassroomPodium] = useState<boolean>(false);
  const [gameSessionSeed, setGameSessionSeed] = useState<number>(0);
  const [showGamesMenu, setShowGamesMenu] = useState<boolean>(false);
  const gamesMenuRef = useRef<HTMLDivElement | null>(null);
  const memoryMusicRef = useRef<TimerMusicHandle | null>(null);

  useEffect(() => {
    if (!showGamesMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (gamesMenuRef.current && !gamesMenuRef.current.contains(e.target as Node)) {
        setShowGamesMenu(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [showGamesMenu]);

  // Memory Grid Lobby & Team Battle State (shared by Memory Grid + all 6 Smart Board Flashcard games)
  const [memoryNumTeams, setMemoryNumTeams] = useState<number>(2);
  const [memoryQuestionLimit, setMemoryQuestionLimit] = useState<number>(6);
  const [memoryGameTimeMinutes, setMemoryGameTimeMinutes] = useState<number>(0);
  const [memoryRemainingSec, setMemoryRemainingSec] = useState<number | null>(null);
  const [memoryTimeUp, setMemoryTimeUp] = useState<boolean>(false);
  const [memoryTeamNames, setMemoryTeamNames] = useState<string[]>([
    'Team 1',
    'Team 2',
    'Team 3',
    'Team 4',
    'Team 5',
    'Team 6',
    'Team 7',
    'Team 8',
  ]);
  const [memoryTeamAvatars, setMemoryTeamAvatars] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8]);
  const [memoryTeamScores, setMemoryTeamScores] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const [memoryTeamPairs, setMemoryTeamPairs] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0]);
  const [memoryActiveTeamIdx, setMemoryActiveTeamIdx] = useState<number>(0);
  const [memoryBonusPoints, setMemoryBonusPoints] = useState<boolean>(true);
  const [memoryWrongPenalty, setMemoryWrongPenalty] = useState<boolean>(false);
  const [memoryLobbyDifficulty, setMemoryLobbyDifficulty] = useState<BoxDifficultyMode>('normal');
  const [memoryLobbyTheme, setMemoryLobbyTheme] = useState<ArenaThemeId>('theme-royal');

  const normalizedGameCards = useMemo(
    () => normalizeFlashcardsForGames(cards, cardSides),
    [cards, cardSides]
  );

  // Slice deck to the Lobby's chosen Number of Questions for all team games
  const sessionGameCards = useMemo(() => {
    if (normalizedGameCards.length === 0) return [];
    const limit = Math.min(
      normalizedGameCards.length,
      Math.max(1, memoryQuestionLimit || normalizedGameCards.length)
    );
    if (limit >= normalizedGameCards.length) return normalizedGameCards;
    return shuffleArray(normalizedGameCards).slice(0, limit);
    // Re-sample whenever deck, limit, or gameSessionSeed changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedGameCards, memoryQuestionLimit, gameSessionSeed]);

  // Unified team list derived directly from Memory Grid Lobby's 1–8 teams
  const classroomTeams: ClassroomTeam[] = useMemo(
    () =>
      Array.from({ length: memoryNumTeams }, (_, idx) => ({
        id: `team_${idx + 1}`,
        name:
          memoryTeamNames[idx] ||
          (memoryNumTeams === 1 ? 'Player 1' : `Team ${idx + 1}`),
        score: memoryTeamScores[idx] || 0,
        streak: 0,
        colorIdx: idx % MEMORY_TEAM_THEMES.length,
      })),
    [memoryNumTeams, memoryTeamNames, memoryTeamScores]
  );

  const handleResetClassroomScores = () => {
    setMemoryTeamScores([0, 0, 0, 0, 0, 0, 0, 0]);
    setMemoryTeamPairs([0, 0, 0, 0, 0, 0, 0, 0]);
    setMemoryActiveTeamIdx(0);
    setMemoryTimeUp(false);
    setMemoryRemainingSec(memoryGameTimeMinutes > 0 ? memoryGameTimeMinutes * 60 : null);
    setShowClassroomPodium(false);
    setGameSessionSeed((s) => s + 1);
  };

  const handleContinueClassroomSession = () => {
    setMemoryTimeUp(false);
    setMemoryRemainingSec(memoryGameTimeMinutes > 0 ? memoryGameTimeMinutes * 60 : null);
    setShowClassroomPodium(false);
    setGameSessionSeed((s) => s + 1);
  };

  const handleNextClassroomTurn = () => {
    if (memoryNumTeams >= 2) {
      setMemoryActiveTeamIdx((prev) => (prev + 1) % memoryNumTeams);
    }
  };

  const handleAwardClassroomTeam = (
    teamIdx: number,
    points: number,
    label?: string,
    advanceTurn: boolean = true
  ) => {
    const safeIdx = Math.max(0, Math.min(memoryNumTeams - 1, teamIdx));
    setMemoryTeamScores((prev) =>
      prev.map((sc, idx) => (idx === safeIdx ? Math.max(0, sc + points) : sc))
    );
    setTeamScorePopup({ key: Date.now(), teamIdx: safeIdx, points });
    const teamName =
      memoryTeamNames[safeIdx] ||
      (memoryNumTeams === 1 ? 'Player 1' : `Team ${safeIdx + 1}`);
    triggerMatchBurst(label ? `${teamName} +${points} · ${label}` : `${teamName} +${points}!`);
    if (advanceTurn && memoryNumTeams >= 2) {
      setMemoryActiveTeamIdx((safeIdx + 1) % memoryNumTeams);
    }
  };

  const speakClassroomText = (text: string, rate: number = 0.95) => {
    const clean = (text || '').trim().replace(/\n/g, ' ');
    if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      const isVi = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(clean);
      u.lang = isVi ? 'vi-VN' : 'en-US';
      u.rate = rate;
      window.speechSynthesis.speak(u);
    } catch {}
  };

  // Memory Grid Board State
  const [boardTiles, setBoardTiles] = useState<
    {
      uid: string;
      pairId: string;
      side: 'front' | 'back';
      text: string;
      media?: string;
      paletteIdx: number;
      matched: boolean;
      matchedByTeam?: number;
    }[]
  >([]);
  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([]);
  const [mismatchTileIds, setMismatchTileIds] = useState<string[]>([]);
  const [isMemoryPeeking, setIsMemoryPeeking] = useState<boolean>(false);
  const [boardRound, setBoardRound] = useState<number>(0);
  const [boardMoves, setBoardMoves] = useState<number>(0);
  const [boardScore, setBoardScore] = useState<number>(0);
  const [boardStreak, setBoardStreak] = useState<number>(0);
  const [boardBestStreak, setBoardBestStreak] = useState<number>(0);
  const [boardElapsedSec, setBoardElapsedSec] = useState<number>(0);
  const peekTimeoutRef = useRef<number | null>(null);

  // Deck Card Dealer + Live Flip Animation State
  const [deckAnimState, setDeckAnimState] = useState<{
    type: 'deal' | 'flip' | 'shuffle' | 'undo' | null;
    key: number;
    caption: string;
  }>({ type: null, key: 0, caption: 'Tap deck or Flip!' });
  const deckAnimTimeoutRef = useRef<number | null>(null);

  // Modals & UI Helpers
  const [showPlayThemeModal, setShowPlayThemeModal] = useState<boolean>(false);
  const [showPublishModal, setShowPublishModal] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [gameId, setGameId] = useState<string | null>(
    initialGame?.id && !String(initialGame.id).startsWith('sample-') ? initialGame.id : null
  );
  const [shuffleBeforeDeal, setShuffleBeforeDeal] = useState<boolean>(true);
  const [showBulkPasteModal, setShowBulkPasteModal] = useState<boolean>(false);
  const [showNewFolderModal, setShowNewFolderModal] = useState<boolean>(false);
  const [showSpotlightModal, setShowSpotlightModal] = useState<boolean>(false);
  const [bulkText, setBulkText] = useState<string>('');
  const [newFolderName, setNewFolderName] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');

  // Active Media Picker target: { cardIndex: number; side: 'front' | 'back' } | null
  const [activeMediaTarget, setActiveMediaTarget] = useState<{
    cardIndex: number;
    side: 'front' | 'back';
    query?: string;
  } | null>(null);

  // Web Audio Synthesizer ref & cached noise buffer for realistic paper flip sounds
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);

  const triggerMatchBurst = (label: string) => {
    if (matchBurstTimeoutRef.current) {
      window.clearTimeout(matchBurstTimeoutRef.current);
    }
    setMatchBurst((prev) => ({ key: (prev?.key || 0) + 1, label }));
    matchBurstTimeoutRef.current = window.setTimeout(() => {
      setMatchBurst(null);
    }, 950);
  };

  const triggerDeckHamsterAnimation = (
    type: 'deal' | 'flip' | 'shuffle' | 'undo',
    customCaption?: string
  ) => {
    if (deckAnimTimeoutRef.current) {
      window.clearTimeout(deckAnimTimeoutRef.current);
    }
    const defaultCaptions: Record<'deal' | 'flip' | 'shuffle' | 'undo', string[]> = {
      deal: ['Flip & Deal! 🎴', 'Here it comes! ✨', 'Fresh card! 🐾', 'Watch me deal! 🌟'],
      flip: ['3D Spring Flip! 🔄', 'Turn it over! ✨', 'Check the other side! 🐾', 'Whoosh flip! 🎯'],
      shuffle: ['Riffle Shuffle! 🔀', 'Mixing cards! 🐾', 'Super shuffle! ✨'],
      undo: ['Back to deck! ⏪', 'Rewinding card! 🐾'],
    };
    const pool = defaultCaptions[type];
    const caption = customCaption || pool[Math.floor(Math.random() * pool.length)];
    setDeckAnimState((prev) => ({
      type,
      key: prev.key + 1,
      caption,
    }));
    deckAnimTimeoutRef.current = window.setTimeout(() => {
      setDeckAnimState((prev) => ({
        ...prev,
        type: null,
      }));
    }, 680);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2800);
  };

  // Convert incoming initialGame
  useEffect(() => {
    if (initialGame) {
      if (initialGame.id && !String(initialGame.id).startsWith('sample-')) {
        setGameId(initialGame.id);
      }
      const gTopic = initialGame.topic || initialGame.name || initialGame.title || 'Flashcards';
      setTopic(gTopic);
      if (initialGame.className || initialGame.classLevel) {
        setClassLevel(initialGame.className || initialGame.classLevel);
      }
      if (initialGame.folderId) setFolderId(initialGame.folderId);

      const resolvedSides: 1 | 2 =
        initialGame.cardSides === 1 || initialGame.cardSides === 2
          ? initialGame.cardSides
          : cardSides;
      if (initialGame.cardSides === 1 || initialGame.cardSides === 2) {
        setCardSides(initialGame.cardSides);
      }
      if (initialGame.contentMode) setContentMode(initialGame.contentMode);
      if (initialGame.theme && THEMES[initialGame.theme]) setTheme(initialGame.theme);

      const rawQuestions =
        Array.isArray(initialGame.customQuestions) && initialGame.customQuestions.length > 0
          ? initialGame.customQuestions
          : Array.isArray(initialGame.questions) && initialGame.questions.length > 0
          ? initialGame.questions
          : [];

      let loadedCards: FlashcardItem[] = [];
      if (Array.isArray(initialGame.cards) && initialGame.cards.length > 0) {
        loadedCards = initialGame.cards.map((c: any, i: number) => {
          const q = rawQuestions[i];
          const hasExplicitCardSchema =
            c &&
            typeof c === 'object' &&
            ('frontText' in c || 'backText' in c || 'frontMedia' in c || 'backMedia' in c);

          const rawFront =
            typeof (c?.frontText ?? c?.front ?? c?.text) === 'string'
              ? (c.frontText ?? c.front ?? c.text)
              : '';
          const rawBack =
            typeof (c?.backText ?? c?.back ?? c?.answer) === 'string'
              ? (c.backText ?? c.back ?? c.answer)
              : '';

          const parsedFront = parseOptionContent(rawFront);
          const parsedBack = parseOptionContent(rawBack);

          const parsedQPrompt = parseOptionContent(q?.text || q?.question || '');
          const qOpt0 = q ? (q.options?.[q.answerIndex || 0] || q.options?.[0] || '') : '';
          const parsedQAns = parseOptionContent(qOpt0);

          let frontMedia = hasExplicitCardSchema
            ? (typeof (c?.frontMedia ?? c?.image) === 'string' ? (c.frontMedia ?? c.image) : '') ||
              parsedFront.imageUrl ||
              ''
            : (typeof (c?.frontMedia ?? c?.image) === 'string' ? (c.frontMedia ?? c.image) : '') ||
              parsedFront.imageUrl ||
              parsedQPrompt.imageUrl ||
              q?.image ||
              '';

          let backMedia =
            (typeof c?.backMedia === 'string' ? c.backMedia : '') ||
            parsedBack.imageUrl ||
            parsedQAns.imageUrl ||
            (Array.isArray(q?.optionImages) ? q.optionImages[q.answerIndex || 0] || q.optionImages[0] || '' : '') ||
            '';

          const frontText = parsedFront.text || parsedQPrompt.text || '';
          let backText = hasExplicitCardSchema
            ? parsedBack.text
            : parsedBack.text || (!backMedia ? parsedQAns.text : '');

          // Repair any card where backMedia was previously copied into frontMedia
          if (frontMedia && backMedia && frontMedia.trim() === backMedia.trim() && frontText.trim() && !backText.trim()) {
            frontMedia = '';
          }

          if (
            backMedia &&
            backText &&
            (
              (frontText && backText.trim().toLowerCase() === frontText.trim().toLowerCase()) ||
              /^option\s+\d+$/i.test(backText.trim()) ||
              backText.trim().toLowerCase() === 'answer'
            )
          ) {
            backText = '';
          }

          return {
            id: c?.id || q?.id || `c_${Date.now()}_${i}`,
            frontText,
            backText,
            frontMedia,
            backMedia,
          };
        });
      } else if (rawQuestions.length > 0) {
        loadedCards = rawQuestions.map((q: any, i: number) => {
          const parsedPrompt = parseOptionContent(q.text || q.question || '');
          const opt0 = q.options?.[q.answerIndex || 0] || q.options?.[0] || '';
          const parsedAns = parseOptionContent(opt0);

          let frontMedia = parsedPrompt.imageUrl || q.image || '';
          let backMedia =
            parsedAns.imageUrl ||
            (Array.isArray(q.optionImages) ? q.optionImages[q.answerIndex || 0] || q.optionImages[0] || '' : '') ||
            '';

          const frontText = parsedPrompt.text || q.text || '';
          let backText = parsedAns.text || (!backMedia ? opt0 : '');

          if (frontMedia && backMedia && frontMedia.trim() === backMedia.trim() && frontText.trim()) {
            frontMedia = '';
          }

          if (
            backMedia &&
            backText &&
            (
              (frontText && backText.trim().toLowerCase() === frontText.trim().toLowerCase()) ||
              /^option\s+\d+$/i.test(backText.trim()) ||
              backText.trim().toLowerCase() === 'answer'
            )
          ) {
            backText = '';
          }

          return {
            id: q.id || `c_${Date.now()}_${i}`,
            frontText,
            frontMedia,
            backText,
            backMedia,
          };
        });
      }

      if (loadedCards.length > 0) {
        setCards(loadedCards);
      }

      if (!initialGame.editMode) {
        const sourceCards = loadedCards.length > 0 ? loadedCards : cards;
        const validDeck = sourceCards.filter(
          (c) =>
            (c.frontText && c.frontText.trim()) ||
            (c.backText && c.backText.trim()) ||
            c.frontMedia ||
            c.backMedia
        );
        const deckCopy = [...validDeck];
        if (shuffleBeforeDeal) {
          for (let i = deckCopy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deckCopy[i], deckCopy[j]] = [deckCopy[j], deckCopy[i]];
          }
        }
        setUndealtDeck(deckCopy);
        setDealtHistory([]);
        setCurrentCard(null);
        setFlipAnimDirection(null);
        setIsCurrentFlipped(resolvedSides === 2 && flipDisplayMode === 'back-first');
        setMasteredCardIds([]);
        setFlipXp(0);
        setFlipStreak(0);
        setFlipBestStreak(0);
        setFlipComplete(false);

        const incomingPlayMode: FlashcardPlayMode = parseFlashcardPlayMode(
          initialGame.initialPlayMode
        );
        setPlayMode(incomingPlayMode);
        setMemoryQuestionLimit(Math.max(1, validDeck.length));
        setShowClassroomPodium(false);
        setMemoryTimeUp(false);
        if (incomingPlayMode !== 'flip') {
          setLobbyReturnTarget('external');
          setLobbyInitialStep('sliders');
          setScreen('memory-lobby');
        } else {
          setLobbyReturnTarget(initialGame.initialPlayMode ? 'external' : 'setup');
          setScreen('play');
        }
      }
    }
  }, [initialGame]);

  // Load Folders from Firestore
  useEffect(() => {
    setFolders(mergeAllFolders());
    fetchAllAvailableFolders(db, user?.uid).then((loaded) => {
      setFolders(loaded);
    });
  }, [user]);

  // Mystery Box Identical Web Audio Synthesizer (Volume-scaled 0-100%)
  const playMysterySound = (
    type: 'hover' | 'select' | 'coin_add' | 'box_open' | 'correct' | 'incorrect' | 'win' | 'jackpot'
  ) => {
    const volScale = soundEnabledRef.current ? Math.max(0, Math.min(1, soundVolumeRef.current / 100)) : 0;
    if (volScale <= 0) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtxClass) audioCtxRef.current = new AudioCtxClass();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;

      const playTone = (
        freq: number,
        oscType: OscillatorType,
        startTime: number,
        duration: number,
        peakGain: number,
        slideToFreq?: number
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = oscType;
        osc.frequency.setValueAtTime(freq, startTime);
        if (slideToFreq) {
          osc.frequency.exponentialRampToValueAtTime(slideToFreq, startTime + duration);
        }
        const scaledPeak = Math.max(0.0005, peakGain * volScale);
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(scaledPeak, startTime + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
      };

      if (type === 'hover') {
        playTone(620, 'sine', now, 0.04, 0.03, 760);
      } else if (type === 'select') {
        playTone(440, 'triangle', now, 0.09, 0.14, 720);
        playTone(880, 'sine', now + 0.03, 0.08, 0.09);
      } else if (type === 'coin_add') {
        playTone(987.77, 'sine', now, 0.08, 0.18);
        playTone(1318.51, 'sine', now + 0.075, 0.24, 0.2);
      } else if (type === 'box_open') {
        playTone(170, 'triangle', now, 0.12, 0.26, 65);
        playTone(320, 'sine', now + 0.02, 0.09, 0.15, 580);
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          playTone(f, 'triangle', now + 0.06 + i * 0.042, 0.16, 0.13);
        });
      } else if (type === 'correct') {
        playTone(523.25, 'triangle', now, 0.15, 0.2);
        playTone(659.25, 'triangle', now + 0.075, 0.16, 0.2);
        playTone(783.99, 'triangle', now + 0.15, 0.2, 0.22);
        playTone(1046.5, 'sine', now + 0.22, 0.45, 0.24);
        playTone(523.25, 'sine', now + 0.22, 0.45, 0.14);
        playTone(783.99, 'sine', now + 0.22, 0.45, 0.14);
      } else if (type === 'incorrect') {
        playTone(185, 'sawtooth', now, 0.18, 0.14, 155);
        playTone(146.83, 'sawtooth', now + 0.17, 0.34, 0.15, 118);
        playTone(233.08, 'triangle', now, 0.16, 0.1, 210);
        playTone(196, 'triangle', now + 0.17, 0.3, 0.11, 165);
      } else if (type === 'jackpot') {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
        notes.forEach((f, i) => {
          playTone(f, 'triangle', now + i * 0.055, 0.24, 0.16);
          playTone(f * 1.5, 'sine', now + i * 0.055 + 0.02, 0.18, 0.07);
        });
      } else if (type === 'win') {
        const fanfare = [
          { f: 523.25, t: 0, d: 0.14 },
          { f: 659.25, t: 0.13, d: 0.14 },
          { f: 783.99, t: 0.26, d: 0.14 },
          { f: 1046.5, t: 0.4, d: 0.48 },
          { f: 783.99, t: 0.4, d: 0.48 },
          { f: 523.25, t: 0.4, d: 0.48 },
          { f: 1318.51, t: 0.52, d: 0.55 },
        ];
        fanfare.forEach((n) => {
          playTone(n.f, 'triangle', now + n.t, n.d, 0.19);
        });
      }
    } catch {}
  };

  // Bouncy Mystery Box Background Game-Show Synth Loop during active Memory Grid gameplay
  const isMemoryBoardDone =
    (boardTiles.length > 0 && boardTiles.every((t) => t.matched)) || memoryTimeUp;

  useEffect(() => {
    const shouldPlayBgm =
      screen === 'play' &&
      playMode === 'memory' &&
      !isMemoryBoardDone &&
      soundEnabled &&
      soundVolume > 0;
    if (!shouldPlayBgm) return;

    let step = 0;
    const bassLine = [130.81, 164.81, 196.0, 164.81, 146.83, 174.61, 196.0, 146.83];
    const melody = [523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 440.0];

    const interval = window.setInterval(() => {
      const volScale = soundEnabledRef.current
        ? Math.max(0, Math.min(1, soundVolumeRef.current / 100))
        : 0;
      if (volScale <= 0) return;
      try {
        if (!audioCtxRef.current) {
          const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtxClass) audioCtxRef.current = new AudioCtxClass();
        }
        const ctx = audioCtxRef.current;
        if (!ctx || ctx.state !== 'running') return;

        const now = ctx.currentTime;
        const bassFreq = bassLine[step % bassLine.length];
        const melFreq = melody[step % melody.length];

        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(bassFreq, now);
        bassGain.gain.setValueAtTime(0.0001, now);
        bassGain.gain.linearRampToValueAtTime(Math.max(0.0005, 0.045 * volScale), now + 0.015);
        bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
        bassOsc.connect(bassGain);
        bassGain.connect(ctx.destination);
        bassOsc.start(now);
        bassOsc.stop(now + 0.26);

        if (melFreq > 0) {
          const melOsc = ctx.createOscillator();
          const melGain = ctx.createGain();
          melOsc.type = 'sine';
          melOsc.frequency.setValueAtTime(melFreq, now);
          melGain.gain.setValueAtTime(0.0001, now);
          melGain.gain.linearRampToValueAtTime(Math.max(0.0005, 0.032 * volScale), now + 0.012);
          melGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
          melOsc.connect(melGain);
          melGain.connect(ctx.destination);
          melOsc.start(now);
          melOsc.stop(now + 0.2);
        }

        step++;
      } catch {}
    }, 340);

    return () => window.clearInterval(interval);
  }, [screen, playMode, isMemoryBoardDone, soundEnabled, soundVolume]);

  // Realistic Multi-Layered Card Flipping, Dealing, Shuffling, Wheel Tick & Match Sound Engine (Volume-Scaled)
  const playSoundFx = (type: 'deal' | 'flip' | 'undo' | 'shuffle' | 'match' | 'wrong' | 'victory' | 'tick') => {
    const volScale = soundEnabledRef.current ? Math.max(0, Math.min(1, soundVolumeRef.current / 100)) : 0;
    if (volScale <= 0) return;

    if (type === 'match') {
      playMysterySound('correct');
      window.setTimeout(() => playMysterySound('coin_add'), 160);
      return;
    }
    if (type === 'wrong') {
      playMysterySound('incorrect');
      return;
    }
    if (type === 'victory') {
      playMysterySound('jackpot');
      window.setTimeout(() => playMysterySound('win'), 260);
      return;
    }

    try {
      if (!audioCtxRef.current) {
        const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtxClass) audioCtxRef.current = new AudioCtxClass();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();

      if (!noiseBufferRef.current) {
        const sr = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, Math.floor(sr * 0.35), sr);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        noiseBufferRef.current = buffer;
      }

      const now = ctx.currentTime;

      const triggerPaperBurst = (
        startTime: number,
        duration: number,
        startFreq: number,
        peakFreq: number,
        endFreq: number,
        q: number,
        peakGain: number
      ) => {
        if (!noiseBufferRef.current) return;
        const src = ctx.createBufferSource();
        src.buffer = noiseBufferRef.current;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(q, startTime);
        filter.frequency.setValueAtTime(startFreq, startTime);
        filter.frequency.exponentialRampToValueAtTime(peakFreq, startTime + duration * 0.45);
        filter.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(Math.max(0.001, peakGain * volScale), startTime + duration * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(startTime);
        src.stop(startTime + duration + 0.01);
      };

      if (type === 'flip') {
        const snapOsc = ctx.createOscillator();
        const snapGain = ctx.createGain();
        snapOsc.type = 'triangle';
        snapOsc.frequency.setValueAtTime(1650, now);
        snapOsc.frequency.exponentialRampToValueAtTime(340, now + 0.032);
        snapGain.gain.setValueAtTime(0.24 * volScale, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        snapOsc.connect(snapGain);
        snapGain.connect(ctx.destination);
        snapOsc.start(now);
        snapOsc.stop(now + 0.036);

        triggerPaperBurst(now + 0.01, 0.16, 480, 2600, 620, 2.2, 0.34);

        const landOsc = ctx.createOscillator();
        const landGain = ctx.createGain();
        landOsc.type = 'sine';
        landOsc.frequency.setValueAtTime(210, now + 0.11);
        landOsc.frequency.exponentialRampToValueAtTime(78, now + 0.19);
        landGain.gain.setValueAtTime(0.18 * volScale, now + 0.11);
        landGain.gain.exponentialRampToValueAtTime(0.001, now + 0.195);
        landOsc.connect(landGain);
        landGain.connect(ctx.destination);
        landOsc.start(now + 0.11);
        landOsc.stop(now + 0.2);

        const chimeOsc = ctx.createOscillator();
        const chimeGain = ctx.createGain();
        chimeOsc.type = 'sine';
        chimeOsc.frequency.setValueAtTime(587.33, now + 0.03);
        chimeOsc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
        chimeGain.gain.setValueAtTime(0.09 * volScale, now + 0.03);
        chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        chimeOsc.connect(chimeGain);
        chimeGain.connect(ctx.destination);
        chimeOsc.start(now + 0.03);
        chimeOsc.stop(now + 0.165);
      } else if (type === 'deal') {
        triggerPaperBurst(now, 0.19, 700, 3100, 820, 2.6, 0.36);

        const dealOsc = ctx.createOscillator();
        const dealGain = ctx.createGain();
        dealOsc.type = 'triangle';
        dealOsc.frequency.setValueAtTime(280, now);
        dealOsc.frequency.exponentialRampToValueAtTime(690, now + 0.085);
        dealOsc.frequency.exponentialRampToValueAtTime(195, now + 0.19);
        dealGain.gain.setValueAtTime(0.24 * volScale, now);
        dealGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        dealOsc.connect(dealGain);
        dealGain.connect(ctx.destination);
        dealOsc.start(now);
        dealOsc.stop(now + 0.205);

        triggerPaperBurst(now + 0.12, 0.07, 1400, 900, 350, 3.0, 0.2);
      } else if (type === 'undo') {
        triggerPaperBurst(now, 0.15, 2200, 1100, 420, 2.5, 0.28);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(230, now + 0.15);
        gain.gain.setValueAtTime(0.16 * volScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.165);
      } else if (type === 'shuffle') {
        for (let i = 0; i < 8; i++) {
          const t = now + i * 0.046;
          triggerPaperBurst(t, 0.042, 900 + i * 140, 2600 + i * 120, 750, 3.2, 0.24);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(320 + i * 58, t);
          osc.frequency.exponentialRampToValueAtTime(180 + i * 30, t + 0.038);
          gain.gain.setValueAtTime(0.13 * volScale, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.042);
        }
      } else if (type === 'tick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
        gain.gain.setValueAtTime(0.18 * volScale, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.032);
      }
    } catch {}
  };

  // Build normalized playable pairs from the deck for Matching Pairs, Memory Grid, and Quiz modes
  const getValidDeckCards = () => {
    return cards.filter(
      (c) =>
        (c.frontText && c.frontText.trim()) ||
        (c.backText && c.backText.trim()) ||
        c.frontMedia ||
        c.backMedia
    );
  };

  const buildPlayablePairs = (sourceCards: FlashcardItem[]) => {
    return sourceCards.map((c, idx) => {
      const fText = (c.frontText || '').trim();
      const fMedia = (c.frontMedia || '').trim();
      let bText = (c.backText || '').trim();
      let bMedia = (c.backMedia || '').trim();

      // If 1-sided or back side is empty, pair front text with front media, or create a twin card pair
      if (!bText && !bMedia) {
        if (fText && fMedia) {
          return {
            pairId: String(c.id || `pair_${idx}`),
            frontText: fText,
            frontMedia: '',
            backText: '',
            backMedia: fMedia,
            paletteIdx: idx % CARD_PALETTES.length,
          };
        }
        bText = fText;
        bMedia = fMedia;
      }

      return {
        pairId: String(c.id || `pair_${idx}`),
        frontText: fText,
        frontMedia: fMedia,
        backText: bText,
        backMedia: bMedia,
        paletteIdx: idx % CARD_PALETTES.length,
      };
    });
  };

  const initBoardForMode = (
    roundIdx: number = 0,
    sourceCardsOverride?: FlashcardItem[],
    questionLimitOverride?: number,
    resetScores: boolean = true
  ) => {
    const valid = sourceCardsOverride || getValidDeckCards();
    const allPairs = buildPlayablePairs(valid);
    if (allPairs.length === 0) return;

    if (peekTimeoutRef.current) window.clearTimeout(peekTimeoutRef.current);
    setIsMemoryPeeking(false);
    setJustMatchedPairId(null);
    setMismatchFlash(false);

    const targetLimit = Math.min(
      allPairs.length,
      Math.max(1, questionLimitOverride ?? memoryQuestionLimit ?? allPairs.length)
    );
    const orderedPairs = [...allPairs];
    for (let i = orderedPairs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [orderedPairs[i], orderedPairs[j]] = [orderedPairs[j], orderedPairs[i]];
    }
    const activePool = orderedPairs.slice(0, targetLimit);

    const pairsPerRound = 10; // Up to 10 pairs = 20 tiles on screen for crisp readability
    const totalRounds = Math.max(1, Math.ceil(activePool.length / pairsPerRound));
    const safeRound = ((roundIdx % totalRounds) + totalRounds) % totalRounds;
    let slice = activePool.slice(safeRound * pairsPerRound, (safeRound + 1) * pairsPerRound);
    if (slice.length < 2 && activePool.length >= 2) {
      slice = activePool.slice(0, Math.min(pairsPerRound, activePool.length));
    }

    const tiles: {
      uid: string;
      pairId: string;
      side: 'front' | 'back';
      text: string;
      media?: string;
      paletteIdx: number;
      matched: boolean;
      matchedByTeam?: number;
    }[] = [];

    slice.forEach((p) => {
      tiles.push({
        uid: `${p.pairId}_front`,
        pairId: p.pairId,
        side: 'front',
        text: p.frontText,
        media: p.frontMedia,
        paletteIdx: p.paletteIdx,
        matched: false,
      });
      tiles.push({
        uid: `${p.pairId}_back`,
        pairId: p.pairId,
        side: 'back',
        text: p.backText,
        media: p.backMedia,
        paletteIdx: p.paletteIdx,
        matched: false,
      });
    });

    // Fisher-Yates shuffle tiles
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }

    setBoardTiles(tiles);
    setSelectedTileIds([]);
    setMismatchTileIds([]);
    setBoardRound(safeRound);
    setBoardMoves(0);
    setMemoryTimeUp(false);
    setMemoryRemainingSec(memoryGameTimeMinutes > 0 ? memoryGameTimeMinutes * 60 : null);
    if (resetScores) {
      setBoardScore(0);
      setBoardStreak(0);
      setBoardBestStreak(0);
      setBoardElapsedSec(0);
      setMemoryTeamScores([0, 0, 0, 0, 0, 0, 0, 0]);
      setMemoryTeamPairs([0, 0, 0, 0, 0, 0, 0, 0]);
      setMemoryActiveTeamIdx(0);
    }
    playWhatsMissingSfx('deal', soundEnabledRef.current, soundVolumeRef.current);
  };

  const handleMemoryQuickPeek = () => {
    if (isMemoryPeeking || mismatchTileIds.length > 0 || memoryTimeUp) return;
    const unmatchedCount = boardTiles.filter((t) => !t.matched).length;
    if (unmatchedCount === 0) return;
    if (peekTimeoutRef.current) window.clearTimeout(peekTimeoutRef.current);
    setIsMemoryPeeking(true);
    playWhatsMissingSfx('deal', soundEnabledRef.current, soundVolumeRef.current);
    triggerMatchBurst('👀 QUICK PEEK (2s)!');
    peekTimeoutRef.current = window.setTimeout(() => {
      setIsMemoryPeeking(false);
      playWhatsMissingSfx('flip', soundEnabledRef.current, soundVolumeRef.current);
    }, 2000);
  };

  const openGameLobby = (targetMode: FlashcardPlayMode = 'memory') => {
    const valid = getValidDeckCards();
    if (valid.length === 0) {
      showToast('Please add at least 1 card with text or media before playing!');
      return;
    }
    setPlayMode(targetMode);
    setShowClassroomPodium(false);
    setMemoryTimeUp(false);
    setMemoryQuestionLimit((prev) =>
      prev <= 0 || prev > valid.length ? valid.length : prev
    );
    setLobbyInitialStep('sliders');
    setScreen('memory-lobby');
    playSoundFx('deal');
  };

  const switchPlayMode = (nextMode: FlashcardPlayMode) => {
    setShowGamesMenu(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (nextMode !== 'flip') {
      if (screen === 'play' && playMode === 'flip') {
        setLobbyReturnTarget('flip');
      }
      openGameLobby(nextMode);
      return;
    }
    setPlayMode('flip');
    setScreen('play');
    playSoundFx('deal');
  };

  // Live Stopwatch / Countdown Timer for ALL 7 Team Games (Memory Grid + 6 Classroom Modes)
  useEffect(() => {
    if (screen !== 'play' || playMode === 'flip' || memoryTimeUp || showClassroomPodium) return;
    if (playMode === 'memory') {
      const allMatched = boardTiles.length > 0 && boardTiles.every((t) => t.matched);
      if (allMatched) return;
    }

    const timer = window.setInterval(() => {
      setBoardElapsedSec((s) => s + 1);
      if (
        playMode !== 'whats-missing' &&
        playMode !== 'reveal-guess' &&
        playMode !== 'zoom-guess' &&
        memoryGameTimeMinutes > 0
      ) {
        setMemoryRemainingSec((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            setMemoryTimeUp(true);
            if (playMode === 'memory') {
              memoryMusicRef.current?.pause();
              playWhatsMissingSfx('timeUp', soundEnabledRef.current, soundVolumeRef.current);
              window.setTimeout(
                () => playWhatsMissingSfx('victory', soundEnabledRef.current, soundVolumeRef.current),
                280
              );
            } else {
              playSoundFx('victory');
            }
            triggerConfetti('win');
            return 0;
          }
          if (playMode === 'memory' && prev <= 6) {
            playWhatsMissingSfx('urgentTick', soundEnabledRef.current, soundVolumeRef.current);
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screen, playMode, boardTiles, memoryGameTimeMinutes, memoryTimeUp, showClassroomPodium]);

  const handleBoardTileClick = (tileUid: string) => {
    if (mismatchTileIds.length > 0 || isMemoryPeeking || memoryTimeUp) return;
    const clicked = boardTiles.find((t) => t.uid === tileUid);
    if (!clicked || clicked.matched) return;
    if (selectedTileIds.includes(tileUid)) return;
    if (selectedTileIds.length >= 2) return;

    memoryMusicRef.current?.play();
    playWhatsMissingSfx('flip', soundEnabledRef.current, soundVolumeRef.current);
    const nextSelected = [...selectedTileIds, tileUid];
    setSelectedTileIds(nextSelected);

    if (nextSelected.length === 2) {
      setBoardMoves((m) => m + 1);
      const first = boardTiles.find((t) => t.uid === nextSelected[0]);
      const second = clicked;
      const activeTeam = memoryActiveTeamIdx;
      const activeTeamLabel =
        memoryTeamNames[activeTeam] ||
        (memoryNumTeams === 1 ? 'Player 1' : `Team ${activeTeam + 1}`);

      if (first && second && first.pairId === second.pairId && first.uid !== second.uid) {
        // Match found! Strictly +1 point per correct match & active team keeps their turn
        const nextStreak = boardStreak + 1;
        setBoardStreak(nextStreak);
        setBoardBestStreak((b) => Math.max(b, nextStreak));
        setBoardScore((s) => s + 1);
        setMemoryTeamScores((prev) =>
          prev.map((sc, idx) => (idx === activeTeam ? sc + 1 : sc))
        );
        setMemoryTeamPairs((prev) =>
          prev.map((cnt, idx) => (idx === activeTeam ? cnt + 1 : cnt))
        );

        playWhatsMissingSfx('correct', soundEnabledRef.current, soundVolumeRef.current);
        setJustMatchedPairId(first.pairId);
        window.setTimeout(() => setJustMatchedPairId(null), 900);
        setTeamScorePopup((prev) => ({ key: (prev?.key || 0) + 1, teamIdx: activeTeam }));
        triggerConfetti('match');
        triggerMatchBurst(
          memoryNumTeams >= 2
            ? `${activeTeamLabel}  +1`
            : '+1'
        );

        setBoardTiles((prev) => {
          const updated = prev.map((t) =>
            t.pairId === first.pairId
              ? { ...t, matched: true, matchedByTeam: activeTeam }
              : t
          );
          if (updated.every((t) => t.matched)) {
            window.setTimeout(() => {
              memoryMusicRef.current?.pause();
              playWhatsMissingSfx('victory', soundEnabledRef.current, soundVolumeRef.current);
              triggerConfetti('win');
            }, 320);
          }
          return updated;
        });
        setSelectedTileIds([]);
      } else {
        // Mismatch: red flash + shake + What's Missing wrong buzzer, flip back and advance turn
        setBoardStreak(0);
        setMismatchTileIds(nextSelected);
        setMismatchFlash(true);
        playWhatsMissingSfx('wrong', soundEnabledRef.current, soundVolumeRef.current);
        window.setTimeout(() => setMismatchFlash(false), 520);
        window.setTimeout(() => {
          setSelectedTileIds([]);
          setMismatchTileIds([]);
          if (memoryNumTeams >= 2) {
            setMemoryActiveTeamIdx((prev) => (prev + 1) % memoryNumTeams);
          }
        }, 850);
      }
    }
  };

  // Keyboard Navigation in Play Mode
  useEffect(() => {
    if (screen !== 'play' || playMode !== 'flip') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showSpotlightModal) {
        if (e.key === 'Escape') setShowSpotlightModal(false);
        return;
      }
      if (e.code === 'Space' || e.code === 'ArrowRight') {
        e.preventDefault();
        handleDealNext();
      } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'KeyF') {
        if (effectiveFlipTwoSided && currentCard) {
          e.preventDefault();
          handleFlip();
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'Backspace') {
        e.preventDefault();
        handleUndo();
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        handleShuffle();
      } else if (e.code === 'Escape') {
        if (playMode === 'flip' && lobbyReturnTarget === 'external') {
          onViewChange('home', { __stepBack: true });
        } else {
          setScreen('setup');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [screen, playMode, lobbyReturnTarget, cardSides, effectiveFlipTwoSided, flipDisplayMode, currentCard, showSpotlightModal, undealtDeck, dealtHistory, isCurrentFlipped]);

  // Game Action Handlers
  const handlePlayButtonClick = () => {
    const valid = getValidDeckCards();
    if (valid.length === 0) {
      showToast('Please add at least 1 card with text or media before playing!');
      return;
    }
    setShowPlayThemeModal(true);
  };

  const handleStartPlay = (shouldShuffle: boolean = shuffleBeforeDeal, targetMode: FlashcardPlayMode = playMode) => {
    const valid = getValidDeckCards();
    if (valid.length === 0) {
      showToast('Please add at least 1 card with text or media!');
      return;
    }
    let deck = [...valid];
    if (shouldShuffle) {
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    }
    setUndealtDeck(deck);
    setDealtHistory([]);
    setCurrentCard(null);
    setFlipAnimDirection(null);
    setIsCurrentFlipped(flipStartsOnBack);
    setMasteredCardIds([]);
    setFlipXp(0);
    setFlipStreak(0);
    setFlipBestStreak(0);
    setFlipComplete(false);
    setPlayMode(targetMode);
    setShowPlayThemeModal(false);

    if (targetMode !== 'flip') {
      setMemoryQuestionLimit(valid.length);
      setShowClassroomPodium(false);
      setMemoryTimeUp(false);
      setLobbyReturnTarget('setup');
      setLobbyInitialStep('sliders');
      setScreen('memory-lobby');
      playSoundFx('deal');
      return;
    }

    setScreen('play');
    playSoundFx('shuffle');
    triggerDeckHamsterAnimation('shuffle', 'Ready to play! 🐾');
  };

  const handleSelectFlipDisplayMode = (nextMode: FlipDisplayMode) => {
    setFlipDisplayMode(nextMode);
    setShowFlipModeMenu(false);
    const opt = FLIP_DISPLAY_MODE_OPTIONS.find((o) => o.id === nextMode);
    const shouldStartBack = nextMode === 'back-first' && cardSides === 2;
    if (currentCard) {
      setFlipAnimDirection(shouldStartBack ? 'to-back' : 'to-front');
      setIsCurrentFlipped(shouldStartBack);
      if (flipAnimTimeoutRef.current) {
        window.clearTimeout(flipAnimTimeoutRef.current);
      }
      flipAnimTimeoutRef.current = window.setTimeout(() => {
        setFlipAnimDirection(null);
      }, 620);
      playSoundFx('flip');
    } else {
      setIsCurrentFlipped(shouldStartBack);
      playSoundFx('tick');
    }
    if (opt) {
      showToast(`${opt.label} — ${opt.description}`);
    }
  };

  const handleDealNext = () => {
    if (undealtDeck.length === 0) {
      showToast('All cards dealt! Click Shuffle to deal again.');
      return;
    }
    const [next, ...rest] = undealtDeck;
    const nextFlipped = flipStartsOnBack;
    setUndealtDeck(rest);
    setDealtHistory((prev) => [...prev, next]);
    setCurrentCard(next);
    setFlipAnimDirection(null);
    setIsCurrentFlipped(nextFlipped);
    playSoundFx('deal');
    triggerDeckHamsterAnimation('deal', `Dealt #${dealtHistory.length + 1}! 🎴`);
    if (autoSpeak) {
      setTimeout(() => {
        const faces = resolveFlipCardFaces(next, flipDisplayMode, cardSides);
        const textToRead = nextFlipped ? faces.back.autoSpeakText : faces.front.autoSpeakText;
        if (textToRead && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(textToRead.replace(/\n/g, ' '));
          const isVi = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(textToRead);
          u.lang = isVi ? 'vi-VN' : 'en-US';
          u.rate = 0.95;
          window.speechSynthesis.speak(u);
        }
      }, 240);
    }
  };

  const handleUndo = () => {
    if (dealtHistory.length === 0) return;
    const historyCopy = [...dealtHistory];
    const returned = historyCopy.pop()!;
    setDealtHistory(historyCopy);
    setUndealtDeck((prev) => [returned, ...prev]);
    setCurrentCard(historyCopy[historyCopy.length - 1] || null);
    setFlipAnimDirection(null);
    setIsCurrentFlipped(flipStartsOnBack);
    playSoundFx('undo');
    triggerDeckHamsterAnimation('undo', 'Card returned! ⏪');
  };

  const handleFlip = () => {
    if (!effectiveFlipTwoSided || !currentCard) return;
    const nextSideFlipped = !isCurrentFlipped;
    if (flipAnimTimeoutRef.current) {
      window.clearTimeout(flipAnimTimeoutRef.current);
    }
    setFlipAnimDirection(nextSideFlipped ? 'to-back' : 'to-front');
    setIsCurrentFlipped(nextSideFlipped);
    flipAnimTimeoutRef.current = window.setTimeout(() => {
      setFlipAnimDirection(null);
    }, 620);

    playSoundFx('flip');
    triggerDeckHamsterAnimation(
      'flip',
      nextSideFlipped ? 'Flipped to Back! 🔄' : 'Flipped to Front! ✨'
    );
    if (autoSpeak) {
      setTimeout(() => {
        const faces = resolveFlipCardFaces(currentCard, flipDisplayMode, cardSides);
        const textToRead = nextSideFlipped ? faces.back.autoSpeakText : faces.front.autoSpeakText;
        if (textToRead && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(textToRead.replace(/\n/g, ' '));
          const isVi = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(textToRead);
          u.lang = isVi ? 'vi-VN' : 'en-US';
          u.rate = 0.95;
          window.speechSynthesis.speak(u);
        }
      }, 220);
    }
  };

  const handleShuffle = () => {
    const existingCombined = [...dealtHistory, ...undealtDeck];
    const combined =
      existingCombined.length > 0
        ? existingCombined
        : getValidDeckCards();
    for (let i = combined.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [combined[i], combined[j]] = [combined[j], combined[i]];
    }
    setUndealtDeck(combined);
    setDealtHistory([]);
    setCurrentCard(null);
    setFlipAnimDirection(null);
    setIsCurrentFlipped(flipStartsOnBack);
    setMasteredCardIds([]);
    setFlipXp(0);
    setFlipStreak(0);
    setFlipBestStreak(0);
    setFlipComplete(false);
    playSoundFx('shuffle');
    triggerDeckHamsterAnimation('shuffle', 'Deck shuffled! 🔀');
    showToast('Deck shuffled!');
  };

  const handleMarkMasteredAndNext = () => {
    if (!currentCard) return;
    const cardKey = String(currentCard.id);
    const alreadyMastered = masteredCardIds.includes(cardKey);
    const nextStreak = flipStreak + 1;
    const earned = alreadyMastered ? 25 : 50 + (nextStreak - 1) * 25;

    if (!alreadyMastered) {
      setMasteredCardIds((prev) => [...prev, cardKey]);
    }
    setFlipStreak(nextStreak);
    setFlipBestStreak((b) => Math.max(b, nextStreak));
    setFlipXp((x) => x + earned);
    playSoundFx('match');
    triggerMatchBurst(
      nextStreak >= 3
        ? `🔥 ${nextStreak}x STREAK! +${earned} XP`
        : `⭐ GOT IT! +${earned} XP`
    );

    if (undealtDeck.length > 0) {
      handleDealNext();
    } else {
      setFlipComplete(true);
      setTimeout(() => playSoundFx('victory'), 240);
    }
  };

  const handleRequeueCurrent = () => {
    if (!currentCard) return;
    const historyCopy = [...dealtHistory];
    const popped = historyCopy.pop()!;
    setDealtHistory(historyCopy);
    const insertIdx = Math.floor(Math.random() * (undealtDeck.length + 1));
    const deckCopy = [...undealtDeck];
    deckCopy.splice(insertIdx, 0, popped);
    setUndealtDeck(deckCopy);
    setCurrentCard(historyCopy[historyCopy.length - 1] || null);
    setFlipAnimDirection(null);
    setFlipStreak(0);
    setFlipComplete(false);
    playSoundFx('undo');
    triggerDeckHamsterAnimation('undo', 'Saved for review! 🔁');
    showToast('Card placed back into deck for review!');
  };

  // Text To Speech
  const speakCard = (side: 'front' | 'back') => {
    if (!currentCard || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const faces = resolveFlipCardFaces(currentCard, flipDisplayMode, cardSides);
    const raw = side === 'front' ? faces.front.manualSpeakText : faces.back.manualSpeakText;
    if (!raw) return;
    const u = new SpeechSynthesisUtterance(raw.replace(/\n/g, ' '));
    const isVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(raw);
    u.lang = isVietnamese ? 'vi-VN' : 'en-US';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  };

  // Save to Firebase with Publish / Private prompt
  const handleSaveClick = () => {
    const valid = cards.filter((c) => {
      if (cardSides === 1) {
        return Boolean(c.frontText?.trim() || c.frontMedia?.trim());
      }
      return Boolean(
        c.frontText?.trim() ||
        c.backText?.trim() ||
        c.frontMedia?.trim() ||
        c.backMedia?.trim()
      );
    });

    if (valid.length === 0) {
      showToast('⚠️ Please add at least one complete card before saving.');
      return;
    }

    setShowPublishModal(true);
  };

  const confirmSave = async (isPublic: boolean) => {
    setShowPublishModal(false);
    setIsSaving(true);

    const valid = cards.filter((c) => {
      if (cardSides === 1) {
        return Boolean(c.frontText?.trim() || c.frontMedia?.trim());
      }
      return Boolean(
        c.frontText?.trim() ||
        c.backText?.trim() ||
        c.frontMedia?.trim() ||
        c.backMedia?.trim()
      );
    });

    if (valid.length === 0) {
      setIsSaving(false);
      showToast('⚠️ Please add at least one card.');
      return;
    }

    try {
      const now = new Date().toISOString();
      const isPublicBool = Boolean(isPublic);

      // Sanitize cards so NO property is undefined (Firestore rejects undefined)
      const cleanCards = valid.map((c, i) => ({
        id: c.id || `card_${Date.now()}_${i + 1}`,
        frontText: (c.frontText || '').trim(),
        frontMedia: c.frontMedia || '',
        backText: (c.backText || '').trim(),
        backMedia: c.backMedia || '',
      }));

      // Build questions for full multi-mode compatibility (Bubble Pop, Roller Coaster, Shark Attack, etc.)
      const baseOptMode = contentMode === 'photo' ? 'photos_gifs' : contentMode === 'text' ? 'words' : 'both';
      const formattedQuestions = cleanCards.map((c, i) => {
        const id = c.id || `q_${i + 1}`;
        if (cardSides === 1) {
          // 1-Side Card
          const text = c.frontText || topic || 'Flashcard';
          const directImg = isDirectMediaUrl(c.frontMedia) ? c.frontMedia : null;
          const effectiveMode = directImg ? (c.frontText ? 'both' : 'photos_gifs') : baseOptMode;

          const correctOpt = formatOptionContent(
            text,
            directImg,
            effectiveMode
          );

          const otherCards = cleanCards.filter((_, idx) => idx !== i);
          const distractors = otherCards.slice(0, 3).map((oc) => {
            const ocImg = isDirectMediaUrl(oc.frontMedia) ? oc.frontMedia : null;
            const ocMode = ocImg ? (oc.frontText ? 'both' : 'photos_gifs') : baseOptMode;
            return formatOptionContent(
              oc.frontText || 'Option',
              ocImg,
              ocMode
            );
          });

          while (distractors.length < 1) {
            distractors.push('Other Option');
          }

          return {
            id,
            text,
            image: directImg || null,
            options: [correctOpt, ...distractors],
            optionImages: [directImg || null, ...otherCards.slice(0, 3).map((oc) => (isDirectMediaUrl(oc.frontMedia) ? oc.frontMedia : null))],
            answerIndex: 0,
          };
        } else {
          // 2-Side Card
          const promptText = c.frontText || 'Question';
          const promptImg = isDirectMediaUrl(c.frontMedia) ? c.frontMedia : null;

          const answerImg = isDirectMediaUrl(c.backMedia) ? c.backMedia : null;
          const answerEmoji = !answerImg && c.backMedia ? c.backMedia.trim() : '';
          const cleanBackText = (c.backText || '').trim() || answerEmoji;
          const answerText = cleanBackText || (answerImg ? '' : promptText);
          const effectiveAnsMode = answerImg ? (cleanBackText ? 'both' : 'photos_gifs') : baseOptMode;

          const correctOpt = formatOptionContent(
            answerText,
            answerImg,
            effectiveAnsMode
          );

          const otherCards = cleanCards.filter((_, idx) => idx !== i);
          const distractors = otherCards.slice(0, 3).map((oc) => {
            const ocImg = isDirectMediaUrl(oc.backMedia) ? oc.backMedia : null;
            const ocEmoji = !ocImg && oc.backMedia ? oc.backMedia.trim() : '';
            const ocCleanBack = (oc.backText || '').trim() || ocEmoji;
            const ocAns = ocCleanBack || (ocImg ? '' : oc.frontText || 'Option');
            const ocMode = ocImg ? (ocCleanBack ? 'both' : 'photos_gifs') : baseOptMode;
            return formatOptionContent(
              ocAns,
              ocImg,
              ocMode
            );
          });

          while (distractors.length < 1) {
            distractors.push('Other Option');
          }

          return {
            id,
            text: promptText,
            image: promptImg || null,
            options: [correctOpt, ...distractors],
            optionImages: [answerImg || null, ...otherCards.slice(0, 3).map((oc) => (isDirectMediaUrl(oc.backMedia) ? oc.backMedia : null))],
            answerIndex: 0,
          };
        }
      });

      const rawPayload: any = {
        name: topic?.trim() || 'Flashcard Deck',
        title: topic?.trim() || 'Flashcard Deck',
        topic: topic?.trim() || '',
        className: classLevel?.trim() || '',
        classLevel: classLevel?.trim() || '',
        folderId: folderId || '',
        gameType: 'flashcards-match',
        originalGameType: 'flashcards-match',
        cardSides,
        contentMode,
        theme,
        cards: cleanCards,
        questions: formattedQuestions,
        customQuestions: formattedQuestions,
        isPublic: isPublicBool,
        publishedAt: isPublicBool ? (initialGame?.publishedAt || now) : null,
        userId: user ? user.uid : 'guest-user',
        creatorName: user?.displayName || user?.email?.split('@')[0] || 'Teacher',
        creatorEmail: user?.email || '',
        updatedAt: now,
      };

      // Strip any possible undefined values so Firestore does not reject with "Unsupported field value: undefined"
      const cleanPayload = JSON.parse(JSON.stringify(rawPayload));

      const candidateId =
        gameId ||
        (initialGame?.id && !String(initialGame.id).startsWith('sample-') ? String(initialGame.id) : null);

      const result = await persistUserGameToCloudAndCache(db, user, cleanPayload, {
        existingGame: initialGame,
        candidateId,
      });

      setGameId(result.id);

      if (user) {
        if (result.cloudSynced) {
          showToast(isPublicBool ? '🚀 Published flashcards to Community!' : '🔒 Saved private flashcard deck!');
        } else {
          showToast(
            isPublicBool
              ? '🚀 Published flashcards & saved to server!'
              : '💾 Saved flashcard deck to library!'
          );
        }
      } else {
        showToast('💾 Saved flashcard deck to local library!');
      }
      setTimeout(() => onViewChange('home'), 450);
    } catch (err: any) {
      console.error('Could not save flashcard deck:', err);
      showToast('⚠️ Save issue: ' + (err?.message || 'Please try again'));
    } finally {
      setIsSaving(false);
    }
  };

  // Bulk Paste Handler
  const parseBulkCards = (raw: string): FlashcardItem[] => {
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return lines.map((line, i) => {
      const parts = line.includes('|') ? line.split('|') : line.split('\t');
      return {
        id: `bulk_${Date.now()}_${i}`,
        frontText: (parts[0] || '').trim(),
        backText: (parts[1] || '').trim(),
        frontMedia: (parts[2] || '').trim(),
        backMedia: (parts[3] || '').trim(),
      };
    });
  };

  const handleApplyBulkPaste = (mode: 'replace' | 'append') => {
    if (!bulkText.trim()) return;
    const parsed = parseBulkCards(bulkText);
    if (parsed.length === 0) return;

    if (mode === 'replace') {
      setCards(parsed);
    } else {
      setCards((prev) => [...prev, ...parsed]);
    }
    setShowBulkPasteModal(false);
    setBulkText('');
    showToast(`✨ ${mode === 'replace' ? 'Replaced with' : 'Added'} ${parsed.length} flashcards!`);
  };

  // Card list mutation helpers
  const updateCard = (idx: number, field: keyof FlashcardItem, val: string) => {
    setCards((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  const duplicateCard = (idx: number) => {
    const copy = { ...cards[idx], id: `c_${Date.now()}` };
    const nextCards = [...cards];
    nextCards.splice(idx + 1, 0, copy);
    setCards(nextCards);
  };

  const deleteCard = (idx: number) => {
    if (cards.length <= 1) {
      showToast('Deck must have at least 1 card!');
      return;
    }
    setCards((prev) => prev.filter((_, i) => i !== idx));
  };

  const swapSingleCard = (idx: number) => {
    setCards((prev) => {
      const copy = [...prev];
      const c = copy[idx];
      copy[idx] = {
        ...c,
        frontText: c.backText,
        backText: c.frontText,
        frontMedia: c.backMedia,
        backMedia: c.frontMedia,
      };
      return copy;
    });
    playSoundFx('flip');
  };

  const swapAllSides = () => {
    setCards((prev) =>
      prev.map((c) => ({
        ...c,
        frontText: c.backText,
        backText: c.frontText,
        frontMedia: c.backMedia,
        backMedia: c.frontMedia,
      }))
    );
    playSoundFx('flip');
    showToast('Swapped Front & Back for all cards!');
  };

  const getAdaptiveCardFontClasses = (rawText: string, hasMediaOnSide: boolean): string => {
    const cleaned = rawText.trim();
    const len = cleaned.length;
    const words = cleaned.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const longestWord = words.reduce((max, w) => Math.max(max, w.length), 0);

    // Scale tiers from 0 (smallest for paragraphs) to 7 (largest for 1 short word)
    let tier = 4;

    if (hasMediaOnSide) {
      // Side has BOTH text and image/GIF
      if (wordCount <= 1 && len <= 8) tier = 5;
      else if (wordCount <= 2 && len <= 16 && longestWord <= 10) tier = 4;
      else if (len <= 30) tier = 3;
      else if (len <= 55) tier = 2;
      else if (len <= 90) tier = 1;
      else tier = 0;
    } else {
      // Side has ONLY text (1 word, 2+ words, or sentence)
      if (wordCount === 1 && len <= 6) tier = 7;
      else if (wordCount === 1 && len <= 11) tier = 6;
      else if (wordCount <= 2 && len <= 15 && longestWord <= 10) tier = 6;
      else if (wordCount <= 3 && len <= 22 && longestWord <= 12) tier = 5;
      else if (len <= 36) tier = 4;
      else if (len <= 60) tier = 3;
      else if (len <= 95) tier = 2;
      else if (len <= 140) tier = 1;
      else tier = 0;
    }

    const adjustedTier = Math.max(0, Math.min(7, tier + fontSizeStep));

    const tierClasses: Record<number, string> = {
      0: 'text-xl sm:text-2xl lg:text-3xl xl:text-4xl leading-snug',
      1: 'text-2xl sm:text-3xl lg:text-4xl xl:text-5xl leading-snug',
      2: 'text-3xl sm:text-4xl lg:text-5xl xl:text-6xl leading-tight',
      3: 'text-3xl sm:text-5xl lg:text-6xl xl:text-7xl leading-tight',
      4: 'text-4xl sm:text-6xl lg:text-7xl xl:text-[5.25rem] leading-[1.12]',
      5: 'text-5xl sm:text-6xl lg:text-7xl xl:text-[6.25rem] leading-[1.1]',
      6: 'text-5xl sm:text-7xl lg:text-8xl xl:text-[7.5rem] leading-[1.06]',
      7: 'text-6xl sm:text-8xl lg:text-[7.5rem] xl:text-[9.25rem] leading-none',
    };

    return tierClasses[adjustedTier] || tierClasses[4];
  };

  const renderCardMediaBox = (media?: string, isSoloMedia: boolean = false) => {
    if (!media) return null;
    const trimmedMedia = media.trim();
    const isUrl =
      isDirectMediaUrl(trimmedMedia) ||
      trimmedMedia.startsWith('/images/') ||
      trimmedMedia.startsWith('blob:');
    if (isUrl) {
      if (isSoloMedia) {
        return (
          <div className="w-full h-full flex items-center justify-center p-1 sm:p-2 overflow-hidden">
            <img
              src={trimmedMedia}
              alt="Card visual"
              referrerPolicy="no-referrer"
              className="w-full h-full max-w-full max-h-full object-contain drop-shadow-xl rounded-3xl"
            />
          </div>
        );
      }
      return (
        <div className="w-full h-full flex items-center justify-center p-1 sm:p-2 overflow-hidden">
          <img
            src={trimmedMedia}
            alt="Card visual"
            referrerPolicy="no-referrer"
            className="w-full h-full max-w-full max-h-[54vh] object-contain drop-shadow-lg rounded-3xl"
          />
        </div>
      );
    }
    return (
      <div className="w-full h-full flex items-center justify-center p-2">
        <div
          className={`${
            isSoloMedia
              ? 'text-[10rem] sm:text-[14rem] lg:text-[18rem] xl:text-[21rem]'
              : 'text-[7rem] sm:text-[10rem] lg:text-[13rem] xl:text-[15rem]'
          } leading-none select-none drop-shadow-md`}
        >
          {trimmedMedia}
        </div>
      </div>
    );
  };

  const renderCardContentHTML = (
    text: string,
    media?: string,
    side?: 'front' | 'back',
    options?: { forceTextOnly?: boolean; forceMediaOnly?: boolean; emptyFallback?: string }
  ) => {
    const rawText = typeof text === 'string' ? text : '';
    const parsedFromText = parseOptionContent(rawText);
    let cleanMedia = options?.forceTextOnly
      ? ''
      : (media || parsedFromText.imageUrl || '').trim();
    let safeText = options?.forceMediaOnly
      ? ''
      : parsedFromText.imageUrl
      ? parsedFromText.text
      : rawText;

    // On a 2-sided standard card, if front has text and back has only an image, ensure backMedia never appears on front
    if (
      !options?.forceMediaOnly &&
      !options?.forceTextOnly &&
      side === 'front' &&
      cardSides === 2 &&
      cleanMedia &&
      currentCard?.backMedia &&
      cleanMedia === currentCard.backMedia.trim() &&
      safeText.trim() !== '' &&
      !(currentCard.backText || '').trim()
    ) {
      cleanMedia = '';
    }

    const hasMedia = Boolean(!options?.forceTextOnly && cleanMedia && cleanMedia !== '✨');

    if (
      !options?.forceTextOnly &&
      side === 'back' &&
      hasMedia &&
      (
        (currentCard?.frontText && safeText.trim().toLowerCase() === currentCard.frontText.trim().toLowerCase()) ||
        /^option\s+\d+$/i.test(safeText.trim()) ||
        safeText.trim().toLowerCase() === 'answer'
      )
    ) {
      safeText = '';
    }

    const showText = options?.forceTextOnly
      ? true
      : options?.forceMediaOnly
      ? false
      : contentMode !== 'photo' || !hasMedia;
    const hasText = Boolean(showText && safeText.trim() !== '');
    const themeObj = THEMES[theme] || THEMES.london;

    if (hasText && hasMedia) {
      const sizeClass = getAdaptiveCardFontClasses(safeText, true);

      return (
        <div className="w-full h-full grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6 items-center min-h-0">
          <div className="md:col-span-6 h-full flex flex-col items-center justify-center text-center px-2 sm:px-6 overflow-y-auto min-h-0">
            <div className={`${themeObj.cardFont} ${sizeClass} font-extrabold text-slate-900 tracking-tight break-words [word-break:keep-all] [overflow-wrap:break-word] w-full`}>
              {safeText.split('\n').map((line, idx) => (
                <React.Fragment key={idx}>
                  {line}
                  {idx < safeText.split('\n').length - 1 && <br />}
                </React.Fragment>
              ))}
            </div>
          </div>
          <div className="md:col-span-6 w-full h-full flex items-center justify-center min-h-0 overflow-hidden">
            {renderCardMediaBox(cleanMedia, false)}
          </div>
        </div>
      );
    }

    if (hasMedia && !hasText) {
      return (
        <div className="w-full h-full flex items-center justify-center min-h-0 overflow-hidden">
          {renderCardMediaBox(cleanMedia, true)}
        </div>
      );
    }

    if (hasText && !hasMedia) {
      const sizeClass = getAdaptiveCardFontClasses(safeText, false);

      return (
        <div className="w-full h-full flex items-center justify-center text-center px-4 sm:px-8 overflow-y-auto min-h-0">
          <div className={`${themeObj.cardFont} ${sizeClass} font-extrabold text-slate-900 tracking-tight break-words [word-break:keep-all] [overflow-wrap:break-word] max-w-full`}>
            {safeText.split('\n').map((line, idx) => (
              <React.Fragment key={idx}>
                {line}
                {idx < safeText.split('\n').length - 1 && <br />}
              </React.Fragment>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center gap-2 text-center px-6">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400">
          {options?.forceMediaOnly ? <ImageIcon size={24} /> : <BookOpen size={24} />}
        </div>
        <div className="text-slate-400 font-bold text-base sm:text-lg max-w-sm">
          {options?.emptyFallback || 'No content on this side'}
        </div>
      </div>
    );
  };

  // Compact content renderer for Matching Pairs, Memory Grid, and Quiz Option Tiles
  const renderTileContentHTML = (text: string, media?: string, isLargePrompt: boolean = false) => {
    const rawText = typeof text === 'string' ? text : '';
    const parsed = parseOptionContent(rawText);
    const cleanMedia = (media || parsed.imageUrl || '').trim();
    const safeText = (parsed.imageUrl ? parsed.text : rawText).trim();
    const hasMedia = Boolean(cleanMedia && cleanMedia !== '✨');
    const showText = contentMode !== 'photo' || !hasMedia;
    const hasText = Boolean(showText && safeText !== '');
    const isUrl =
      hasMedia &&
      (isDirectMediaUrl(cleanMedia) ||
        cleanMedia.startsWith('/images/') ||
        cleanMedia.startsWith('blob:'));

    const textSizeClass = isLargePrompt
      ? safeText.length <= 14
        ? 'text-2xl sm:text-4xl lg:text-5xl'
        : safeText.length <= 35
        ? 'text-xl sm:text-2xl lg:text-3xl'
        : 'text-base sm:text-xl lg:text-2xl'
      : safeText.length <= 14
      ? 'text-base sm:text-xl lg:text-2xl'
      : safeText.length <= 35
      ? 'text-sm sm:text-base lg:text-lg'
      : 'text-xs sm:text-sm lg:text-base';

    if (hasText && hasMedia) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-2 text-center overflow-hidden">
          <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
            {isUrl ? (
              <img
                src={cleanMedia}
                alt={safeText || 'Tile'}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain drop-shadow-md rounded-xl"
              />
            ) : (
              <span className={isLargePrompt ? 'text-6xl sm:text-7xl leading-none' : 'text-4xl sm:text-5xl leading-none'}>
                {cleanMedia}
              </span>
            )}
          </div>
          <div className={`${themeObj.cardFont} ${textSizeClass} font-extrabold text-slate-900 leading-tight line-clamp-2 break-words w-full`}>
            {safeText}
          </div>
        </div>
      );
    }

    if (hasMedia) {
      return (
        <div className="w-full h-full flex items-center justify-center p-2 overflow-hidden">
          {isUrl ? (
            <img
              src={cleanMedia}
              alt="Tile visual"
              referrerPolicy="no-referrer"
              className="w-full h-full max-w-full max-h-full object-contain drop-shadow-md rounded-xl"
            />
          ) : (
            <span className={isLargePrompt ? 'text-7xl sm:text-8xl leading-none' : 'text-5xl sm:text-6xl leading-none'}>
              {cleanMedia}
            </span>
          )}
        </div>
      );
    }

    if (hasText) {
      return (
        <div className="w-full h-full flex items-center justify-center p-3 text-center overflow-hidden">
          <div className={`${themeObj.cardFont} ${textSizeClass} font-extrabold text-slate-900 leading-snug break-words line-clamp-4`}>
            {safeText}
          </div>
        </div>
      );
    }

    return <span className="text-slate-400 text-xs font-bold">Empty</span>;
  };

  const themeObj = THEMES[theme] || THEMES.london;

  return (
    <div
      id="flashcard-game-container"
      className={`w-full flex-1 bg-slate-100 text-slate-800 flex flex-col font-['Plus_Jakarta_Sans','DM_Sans',sans-serif] overflow-x-hidden relative select-none ${
        screen === 'play'
          ? 'h-dvh max-h-dvh overflow-hidden rounded-none'
          : 'min-h-full rounded-xl'
      }`}
    >
      <style>{`
        @keyframes dealArcStage {
          0% {
            opacity: 0;
            transform: perspective(2000px) translate3d(-240px, 55px, -140px) rotateY(-58deg) rotateX(14deg) rotateZ(-9deg) scale(0.72);
          }
          58% {
            opacity: 1;
            transform: perspective(2000px) translate3d(16px, -12px, 55px) rotateY(7deg) rotateX(-3deg) rotateZ(1.4deg) scale(1.035);
          }
          82% {
            opacity: 1;
            transform: perspective(2000px) translate3d(-4px, 3px, 12px) rotateY(-2deg) rotateX(1deg) rotateZ(-0.4deg) scale(0.995);
          }
          100% {
            opacity: 1;
            transform: perspective(2000px) translate3d(0, 0, 0) rotateY(0deg) rotateX(0deg) rotateZ(0deg) scale(1);
          }
        }
        .animate-deal-stage {
          animation: dealArcStage 0.58s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes springLiftFlipToBack {
          0% {
            transform: perspective(2200px) translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg) scale(1);
          }
          45% {
            transform: perspective(2200px) translate3d(0, -14px, 110px) rotateY(90deg) rotateZ(2deg) scale(1.05);
          }
          78% {
            transform: perspective(2200px) translate3d(0, -3px, 24px) rotateY(186deg) rotateZ(-0.5deg) scale(1.012);
          }
          100% {
            transform: perspective(2200px) translate3d(0, 0, 0) rotateY(180deg) rotateZ(0deg) scale(1);
          }
        }
        @keyframes springLiftFlipToFront {
          0% {
            transform: perspective(2200px) translate3d(0, 0, 0) rotateY(180deg) rotateZ(0deg) scale(1);
          }
          45% {
            transform: perspective(2200px) translate3d(0, -14px, 110px) rotateY(90deg) rotateZ(-2deg) scale(1.05);
          }
          78% {
            transform: perspective(2200px) translate3d(0, -3px, 24px) rotateY(-6deg) rotateZ(0.5deg) scale(1.012);
          }
          100% {
            transform: perspective(2200px) translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg) scale(1);
          }
        }
        .fc-spring-flip-to-back {
          animation: springLiftFlipToBack 0.58s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .fc-spring-flip-to-front {
          animation: springLiftFlipToFront 0.58s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes cardShineSweep {
          0% {
            opacity: 0;
            transform: translateX(-140%) skewX(-24deg);
          }
          35% {
            opacity: 0.75;
          }
          100% {
            opacity: 0;
            transform: translateX(220%) skewX(-24deg);
          }
        }
        .animate-card-shine {
          animation: cardShineSweep 0.58s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes mismatchShake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-10px) rotate(-2deg); }
          40% { transform: translateX(10px) rotate(2deg); }
          60% { transform: translateX(-7px) rotate(-1deg); }
          80% { transform: translateX(7px) rotate(1deg); }
        }
        .animate-mismatch-shake {
          animation: mismatchShake 0.42s ease-in-out;
        }
        @keyframes matchBurstPop {
          0% {
            opacity: 0;
            transform: scale(0.45) translateY(18px);
          }
          35% {
            opacity: 1;
            transform: scale(1.12) translateY(-6px);
          }
          75% {
            opacity: 1;
            transform: scale(1) translateY(-12px);
          }
          100% {
            opacity: 0;
            transform: scale(0.92) translateY(-28px);
          }
        }
        .animate-match-burst {
          animation: matchBurstPop 0.92s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes smallDeckCardFlip3D {
          0% {
            transform: perspective(1000px) translate3d(0, 0, 0) rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(1);
          }
          35% {
            transform: perspective(1000px) translate3d(18px, -42px, 70px) rotateX(16deg) rotateY(95deg) rotateZ(8deg) scale(1.12);
          }
          70% {
            transform: perspective(1000px) translate3d(6px, -16px, 35px) rotateX(-8deg) rotateY(210deg) rotateZ(-4deg) scale(1.05);
          }
          100% {
            transform: perspective(1000px) translate3d(0, 0, 0) rotateX(0deg) rotateY(360deg) rotateZ(0deg) scale(1);
          }
        }
        .animate-small-deck-flip {
          animation: smallDeckCardFlip3D 0.62s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes smallCardDealLaunch {
          0% {
            opacity: 1;
            transform: perspective(1000px) translate3d(0, 0, 0) rotateY(0deg) rotateZ(0deg) scale(0.95);
          }
          45% {
            opacity: 1;
            transform: perspective(1000px) translate3d(140px, -54px, 90px) rotateY(180deg) rotateZ(14deg) scale(1.14);
          }
          100% {
            opacity: 0;
            transform: perspective(1000px) translate3d(340px, -12px, 140px) rotateY(360deg) rotateZ(20deg) scale(1.25);
          }
        }
        .animate-small-card-launch {
          animation: smallCardDealLaunch 0.54s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes shuffleRiffleLeft {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          25% { transform: translate(-22px, -14px) rotate(-9deg); }
          50% { transform: translate(18px, 8px) rotate(7deg); }
          75% { transform: translate(-12px, 5px) rotate(-5deg); }
        }
        .animate-shuffle {
          animation: shuffleRiffleLeft 0.58s ease-in-out;
        }
        @keyframes floatSlow {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-8px); }
        }
        .float-slow {
          animation: floatSlow 5s ease-in-out infinite;
        }
        @keyframes busDrive {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(18px); }
        }
        .bus-bob {
          animation: busDrive 8s ease-in-out infinite;
        }
        .fc-perspective-stage {
          perspective: 2200px;
          -webkit-perspective: 2200px;
        }
        .fc-flip-container {
          transform-style: preserve-3d;
          -webkit-transform-style: preserve-3d;
          will-change: transform;
          transition: transform 0.56s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .fc-flipped-true {
          transform: rotateY(180deg);
        }
        .fc-flipped-false {
          transform: rotateY(0deg);
        }
        .fc-card-face-front {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
          transform: rotateY(0deg) translateZ(1px);
          -webkit-transform: rotateY(0deg) translateZ(1px);
        }
        .fc-card-face-back {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
          transform: rotateY(180deg) translateZ(1px);
          -webkit-transform: rotateY(180deg) translateZ(1px);
        }
        @keyframes confettiFall {
          0% {
            transform: translate3d(0, -10vh, 0) rotate(0deg) scale(1);
            opacity: 1;
          }
          80% {
            opacity: 1;
          }
          100% {
            transform: translate3d(var(--confetti-drift, 40px), 108vh, 0) rotate(760deg) scale(0.85);
            opacity: 0;
          }
        }
        .animate-confetti-fall {
          animation: confettiFall var(--confetti-dur, 2.2s) cubic-bezier(0.22, 0.61, 0.36, 1) forwards;
        }
        @keyframes scorePopFloat {
          0% {
            opacity: 0;
            transform: translate(-50%, 6px) scale(0.6);
          }
          30% {
            opacity: 1;
            transform: translate(-50%, -14px) scale(1.25);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -44px) scale(1);
          }
        }
        .animate-score-pop {
          animation: scorePopFloat 0.95s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        @keyframes cardMatchPop {
          0% { transform: scale(1); }
          35% { transform: scale(1.07); }
          70% { transform: scale(0.97); }
          100% { transform: scale(1); }
        }
        .animate-card-match-pop {
          animation: cardMatchPop 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        }
      `}</style>

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-[100] px-4 py-2.5 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2 animate-bounce">
          <CheckCircle2 size={18} className="text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 1: GAME SETUP VIEW (MODERN EDTECH DASHBOARD)         */}
      {/* ========================================================= */}
      {screen === 'setup' && (
        <div className="absolute inset-0 z-40 bg-slate-50 dark:bg-slate-900 overflow-y-auto custom-scrollbar">
          <div className="w-full min-h-full flex flex-col items-center py-8 px-4">
            <div className="w-full max-w-4xl glass-panel rounded-3xl overflow-hidden flex flex-col shadow-2xl mb-8">
              {/* Top Header Card — Clean AR-Games Setup Layout */}
              <div className="bg-white dark:bg-slate-800/80 p-6 sm:p-8 flex flex-col gap-5 border-b-2 border-blue-500/50">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onViewChange('home', { __stepBack: true })}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-black text-sm transition-colors cursor-pointer border border-slate-300 dark:border-slate-600 whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft size={18} />
                      <span>Back</span>
                    </button>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-white tracking-wide whitespace-nowrap">
                      FLASHCARD SETUP
                    </h2>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handlePlayButtonClick}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors shadow-lg shadow-emerald-500/30 cursor-pointer text-sm sm:text-base whitespace-nowrap shrink-0"
                    >
                      <Play size={18} className="fill-current" />
                      <span>Play Deck</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveClick}
                      disabled={isSaving}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors shadow-lg shadow-blue-500/30 cursor-pointer text-sm sm:text-base disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      <Save size={18} />
                      <span>{isSaving ? 'Saving...' : 'Save Quiz'}</span>
                    </button>
                    <FullscreenButton
                      targetId="flashcard-game-container"
                      className="bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600"
                    />
                  </div>
                </div>

                {/* Unified AR-Style Setup Header: Topic, Class Level, Folder + Generate Images / GIFs */}
                <SetupCurriculumHeader
                  topic={topic}
                  setTopic={setTopic}
                  classLevel={classLevel}
                  setClassLevel={setClassLevel}
                  folderId={folderId}
                  setFolderId={setFolderId}
                  folders={folders}
                  contentMode={
                    contentMode === 'photo'
                      ? 'photos_gifs'
                      : contentMode === 'both'
                      ? 'both'
                      : 'words'
                  }
                  setContentMode={(mode: AnswerContentMode) => {
                    const mapped = mode === 'photos_gifs' ? 'photo' : mode === 'both' ? 'both' : 'text';
                    setContentMode(mapped);
                  }}
                  autoPhotosEnabled={contentMode !== 'text'}
                  onApplyModeToAll={async (mode: AnswerContentMode) => {
                    const mapped = mode === 'photos_gifs' ? 'photo' : mode === 'both' ? 'both' : 'text';
                    setContentMode(mapped);

                    if (mapped === 'text') {
                      setCards((prev) =>
                        prev.map((c) => ({
                          ...c,
                          frontMedia: '',
                          backMedia: '',
                        }))
                      );
                      showToast('🔤 Switched all cards to Text Only!');
                      return;
                    }

                    const updatedCards = await Promise.all(
                      cards.map(async (c) => {
                        let nextFrontMedia = c.frontMedia || '';
                        let nextBackMedia = c.backMedia || '';

                        if (
                          c.frontText?.trim() &&
                          (!nextFrontMedia || nextFrontMedia === '✨' || !isDirectMediaUrl(nextFrontMedia))
                        ) {
                          const foundFront =
                            getInstantCartoonPng(c.frontText) ||
                            (await fetchRecommendedCartoonPng(c.frontText));
                          if (foundFront) nextFrontMedia = foundFront;
                        }

                        if (
                          cardSides === 2 &&
                          c.backText?.trim() &&
                          (!nextBackMedia || nextBackMedia === '✨' || !isDirectMediaUrl(nextBackMedia))
                        ) {
                          const foundBack =
                            getInstantCartoonPng(c.backText) ||
                            (await fetchRecommendedCartoonPng(c.backText));
                          if (foundBack) nextBackMedia = foundBack;
                        }

                        return {
                          ...c,
                          frontMedia: nextFrontMedia,
                          backMedia: nextBackMedia,
                        };
                      })
                    );

                    setCards(updatedCards);
                    showToast(
                      mapped === 'photo'
                        ? '🖼️ Switched all cards to Images Only!'
                        : '✨ Switched all cards to Words + Images!'
                    );
                  }}
                />

                {/* Clean Single-Row Card Side Mode Selector */}
                <div className="bg-slate-50/90 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <ArrowLeftRight size={16} />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        Card Side Mode
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                        · {cardSides === 1 ? '1-Sided: Deals face-up' : '2-Sided: Flip Front & Back'}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 w-full sm:w-auto bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 p-1 rounded-xl gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCardSides(1)}
                      className={`px-4 py-2 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        cardSides === 1
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Square size={13} />
                      <span>1-Side</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardSides(2)}
                      className={`px-4 py-2 rounded-lg text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        cardSides === 2
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <RotateCw size={13} />
                      <span>Double-Side</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Cards List Area */}
              <div className="p-6 flex flex-col gap-6 bg-slate-100 dark:bg-slate-900/50">
                {/* Action Bar */}
                <div className="bg-blue-500/10 dark:bg-blue-950/30 border border-blue-500/20 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <span className="font-bold text-sm text-blue-900 dark:text-blue-200 uppercase tracking-wider">
                    Cards ({cards.length})
                  </span>
                  <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                    {cardSides === 2 && (
                      <button
                        type="button"
                        onClick={swapAllSides}
                        className="px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shadow-sm transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <ArrowLeftRight size={14} className="text-indigo-600 dark:text-indigo-400" />
                        <span>Swap All Front/Back</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowBulkPasteModal(true)}
                      className="px-5 py-2.5 bg-blue-500 hover:bg-blue-600 active:scale-95 text-white rounded-xl text-sm sm:text-base font-bold transition-all shadow-md shadow-blue-500/25 flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <ClipboardList size={18} />
                      <span>Bulk Paste</span>
                    </button>
                  </div>
                </div>

                {/* Card Items */}
                <div className="flex flex-col gap-4">
                  {cards.map((card, idx) => {
                    if (cardSides === 1) {
                      // 1-SIDED CARD LAYOUT (AR-Style Inline Media)
                      return (
                        <div
                          key={card.id}
                          className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-300 dark:border-slate-700 shadow-sm relative group"
                        >
                          <button
                            type="button"
                            onClick={() => duplicateCard(idx)}
                            title="Duplicate Card"
                            className="absolute right-6 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-blue-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer z-10"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCard(idx)}
                            title="Delete Card"
                            className="absolute -right-3 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer z-10"
                          >
                            <Trash2 size={14} />
                          </button>

                          <div className="flex gap-4 items-center">
                            <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center shrink-0 border border-blue-500/30">
                              {idx + 1}
                            </div>

                            <SmartFlashcardSideInput
                              textValue={card.frontText}
                              mediaValue={card.frontMedia}
                              onChangeText={(val) => updateCard(idx, 'frontText', val)}
                              onChangeMedia={(val) => updateCard(idx, 'frontMedia', val)}
                              onOpenMediaPicker={(initialQ) =>
                                setActiveMediaTarget({
                                  cardIndex: idx,
                                  side: 'front',
                                  query: initialQ,
                                })
                              }
                              placeholder="Type card word, phrase, or question here..."
                              contentMode={contentMode}
                              accentColor="blue"
                            />
                          </div>
                        </div>
                      );
                    }

                    // 2-SIDED (DOUBLE-SIDED FLIP) CARD LAYOUT (AR-Style Inline Media)
                    return (
                      <div
                        key={card.id}
                        className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-300 dark:border-slate-700 shadow-sm relative group space-y-4"
                      >
                        <button
                          type="button"
                          onClick={() => duplicateCard(idx)}
                          title="Duplicate Card"
                          className="absolute right-6 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-blue-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer z-10"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCard(idx)}
                          title="Delete Card"
                          className="absolute -right-3 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer z-10"
                        >
                          <Trash2 size={14} />
                        </button>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center shrink-0 border border-blue-500/30">
                              {idx + 1}
                            </div>
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              2-Sided Flip Card
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => swapSingleCard(idx)}
                            title="Swap Front & Back of this card"
                            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <ArrowLeftRight size={13} />
                            <span>Swap Sides</span>
                          </button>
                        </div>

                        {/* Two Columns: Front Side & Back Side */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {/* FRONT SIDE */}
                          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-col gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              Front Side (Word / Prompt)
                            </span>
                            <SmartFlashcardSideInput
                              textValue={card.frontText}
                              mediaValue={card.frontMedia}
                              onChangeText={(val) => updateCard(idx, 'frontText', val)}
                              onChangeMedia={(val) => updateCard(idx, 'frontMedia', val)}
                              onOpenMediaPicker={(initialQ) =>
                                setActiveMediaTarget({
                                  cardIndex: idx,
                                  side: 'front',
                                  query:
                                    initialQ.trim() ||
                                    normalizeKeyword(card.backText || '') ||
                                    (card.backText || '').trim(),
                                })
                              }
                              placeholder="Front text (e.g. apple, happy, dog)..."
                              contentMode={contentMode}
                              accentColor="emerald"
                            />
                          </div>

                          {/* BACK SIDE */}
                          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800/70 border border-indigo-200 dark:border-indigo-900/60 flex flex-col gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                              Back Side (Answer / Meaning)
                            </span>
                            <SmartFlashcardSideInput
                              textValue={card.backText}
                              mediaValue={card.backMedia}
                              onChangeText={(val) => updateCard(idx, 'backText', val)}
                              onChangeMedia={(val) => updateCard(idx, 'backMedia', val)}
                              onOpenMediaPicker={(initialQ) =>
                                setActiveMediaTarget({
                                  cardIndex: idx,
                                  side: 'back',
                                  query:
                                    initialQ.trim() ||
                                    normalizeKeyword(card.frontText || '') ||
                                    (card.frontText || '').trim(),
                                })
                              }
                              placeholder="Back text (e.g. meaning or answer)..."
                              contentMode={contentMode}
                              accentColor="indigo"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* ADD ANOTHER FLASHCARD BUTTON */}
                <button
                  type="button"
                  onClick={() => {
                    setCards((prev) => [...prev, BLANK_CARD(String(prev.length + 1))]);
                  }}
                  className="w-full py-4 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-sm transition-all flex items-center justify-center gap-2 group cursor-pointer"
                >
                  <Plus size={20} className="group-hover:scale-110 transition" />
                  <span>Add Another Flashcard</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW 1.5: UNIFIED 3D GAME LOBBY (TEAMS, QUESTIONS, TIME)  */}
      {/* Used by ALL 7 Team Modes (everything except Classic Flip) */}
      {/* ========================================================= */}
      {screen === 'memory-lobby' && (() => {
        const lobbyModeCfg = FLASHCARD_GAME_MODES.find((m) => m.id === playMode);
        const lobbyBanner =
          playMode === 'memory'
            ? memoryGridBannerImg
            : lobbyModeCfg?.image || memoryGridBannerImg;
        const lobbyTitle = lobbyModeCfg?.title || 'Memory Grid';
        const lobbyTotalCards = Math.max(1, getValidDeckCards().length);

        const isRoundsLobby =
          playMode === 'whats-missing' ||
          playMode === 'reveal-guess' ||
          playMode === 'zoom-guess';
        const activeSelectedRounds =
          playMode === 'whats-missing'
            ? whatsMissingRounds
            : playMode === 'reveal-guess'
            ? revealGuessRounds
            : playMode === 'zoom-guess'
            ? zoomGuessRounds
            : undefined;

        const shouldFitLobby = isRoundsLobby || playMode === 'memory';

        return (
          <div
            className={`fixed inset-0 z-50 w-screen h-dvh ${
              shouldFitLobby ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            <MysteryBox3DLobby
              key={`lobby_${playMode}_${lobbyInitialStep}`}
              headerBannerSrc={lobbyBanner}
              headerBannerAlt={lobbyTitle}
              headerBannerFramed={true}
              showModeAndTheme={false}
              fitToScreen={shouldFitLobby}
              initialStep={lobbyInitialStep}
              questionCount={lobbyTotalCards}
              selectedQuestionLimit={Math.min(
                lobbyTotalCards,
                Math.max(1, memoryQuestionLimit)
              )}
              onSelectQuestionLimit={(limit) => setMemoryQuestionLimit(limit)}
              gameTimeMinutes={memoryGameTimeMinutes}
              onSelectGameTime={(mins) => setMemoryGameTimeMinutes(mins)}
              roundOptions={isRoundsLobby ? [5, 10, 15, 20] : undefined}
              selectedRounds={activeSelectedRounds}
              onSelectRounds={
                playMode === 'whats-missing'
                  ? (r) => setWhatsMissingRounds(r)
                  : playMode === 'reveal-guess'
                  ? (r) => setRevealGuessRounds(r)
                  : playMode === 'zoom-guess'
                  ? (r) => setZoomGuessRounds(r)
                  : undefined
              }
              numPlayers={memoryNumTeams}
              onSelectNumPlayers={(count) => setMemoryNumTeams(count)}
              playerNames={memoryTeamNames}
              onChangePlayerName={(idx, val) =>
                setMemoryTeamNames((prev) => prev.map((name, i) => (i === idx ? val : name)))
              }
              teamAvatars={memoryTeamAvatars}
              onChangeTeamAvatar={(teamIdx, avatarId) =>
                setMemoryTeamAvatars((prev) => prev.map((a, i) => (i === teamIdx ? avatarId : a)))
              }
              onRandomizeTeamAvatars={() => {
                const pool = Array.from({ length: 20 }, (_, i) => i + 1);
                for (let i = pool.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [pool[i], pool[j]] = [pool[j], pool[i]];
                }
                setMemoryTeamAvatars(pool.slice(0, 8));
              }}
              difficulty={memoryLobbyDifficulty}
              onSelectDifficulty={setMemoryLobbyDifficulty}
              answerBonusPoints={memoryBonusPoints}
              onToggleBonus={() => setMemoryBonusPoints((b) => !b)}
              wrongAnswerPenalty={memoryWrongPenalty}
              onTogglePenalty={() => setMemoryWrongPenalty((p) => !p)}
              isMuted={!soundEnabled || soundVolume === 0}
              onToggleMute={handleToggleSoundMute}
              soundVolume={soundVolume}
              onChangeSoundVolume={handleChangeSoundVolume}
              selectedTheme={memoryLobbyTheme}
              onSelectTheme={setMemoryLobbyTheme}
              optionsSubtitle="Customize sound effects and audio volume"
              onStartGame={() => {
                if (playMode === 'memory') {
                  initBoardForMode(0, undefined, memoryQuestionLimit, true);
                } else {
                  setMemoryTeamScores([0, 0, 0, 0, 0, 0, 0, 0]);
                  setMemoryTeamPairs([0, 0, 0, 0, 0, 0, 0, 0]);
                  setMemoryActiveTeamIdx(0);
                  setMemoryTimeUp(false);
                  setShowClassroomPodium(false);
                  setMemoryRemainingSec(
                    isRoundsLobby
                      ? null
                      : memoryGameTimeMinutes > 0
                        ? memoryGameTimeMinutes * 60
                        : null
                  );
                  setGameSessionSeed((s) => s + 1);
                  if (isRoundsLobby) {
                    playWhatsMissingSfx('deal', soundEnabledRef.current, soundVolumeRef.current);
                  } else {
                    playMysterySound('select');
                  }
                }
                setScreen('play');
              }}
              onOpenStudy={() => handleStartPlay(false, 'flip')}
              onBack={() => {
                if (lobbyReturnTarget === 'external') {
                  onViewChange('home', { __stepBack: true });
                } else if (lobbyReturnTarget === 'flip') {
                  setPlayMode('flip');
                  setScreen('play');
                } else {
                  setScreen('setup');
                }
              }}
              onOpenGameSwitcher={() => onViewChange('games')}
              onOpenQuizEditor={() => setScreen('setup')}
            />
          </div>
        );
      })()}

      {/* ========================================================= */}
      {/* VIEW 2: FULL-SCREEN PLAY / MULTI-MODE STAGE VIEW          */}
      {/* ========================================================= */}
      {screen === 'play' && (
        <div className="absolute inset-0 z-40 flex flex-col justify-between overflow-hidden select-none">
          {/* Dynamic Illustrated Background Stage (Dedicated full-screen stages manage their own backdrop) */}
          {playMode !== 'whats-missing' && playMode !== 'reveal-guess' && playMode !== 'zoom-guess' && themeObj.stageSvg}

          {/* Celebratory Confetti Explosion Overlay */}
          {confettiBurst && (
            <div
              key={confettiBurst.key}
              className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
            >
              {Array.from({ length: confettiBurst.mode === 'win' ? 68 : 34 }).map((_, i) => {
                const colors = [
                  '#fbbf24',
                  '#34d399',
                  '#38bdf8',
                  '#f472b6',
                  '#a78bfa',
                  '#fb7185',
                  '#facc15',
                ];
                const leftPct = (i * 19 + (i % 7) * 5) % 100;
                const delay = (i % 10) * 0.045;
                const dur = confettiBurst.mode === 'win' ? 1.8 + (i % 5) * 0.25 : 1.05 + (i % 4) * 0.14;
                const drift = ((i % 2 === 0 ? 1 : -1) * (25 + (i % 5) * 20));
                const size = 8 + (i % 4) * 3;
                return (
                  <span
                    key={i}
                    className="animate-confetti-fall absolute top-0 rounded-sm shadow-sm"
                    style={
                      {
                        left: `${leftPct}%`,
                        width: `${size}px`,
                        height: `${i % 3 === 0 ? size : size * 0.55}px`,
                        backgroundColor: colors[i % colors.length],
                        animationDelay: `${delay}s`,
                        '--confetti-dur': `${dur}s`,
                        '--confetti-drift': `${drift}px`,
                      } as React.CSSProperties
                    }
                  />
                );
              })}
            </div>
          )}

          {/* Mismatch Red Edge Flash Feedback */}
          {mismatchFlash && (
            <div className="pointer-events-none fixed inset-0 z-40 ring-[10px] ring-inset ring-rose-500/70 bg-rose-500/12 transition-opacity duration-300" />
          )}

          {/* Celebratory Match / Correct Answer Star Burst Overlay */}
          {matchBurst && (
            <div
              key={matchBurst.key}
              className="pointer-events-none fixed inset-x-0 top-20 z-50 flex items-center justify-center"
            >
              <div className="animate-match-burst px-6 py-2.5 rounded-full bg-gradient-to-r from-amber-400 via-emerald-500 to-teal-500 text-white font-black text-lg sm:text-2xl shadow-[0_16px_40px_rgba(16,185,129,0.65)] border-2 border-white flex items-center gap-2.5">
                <Star size={22} className="text-yellow-200 fill-yellow-200 animate-spin" />
                <span>{matchBurst.label}</span>
                <Sparkles size={22} className="text-yellow-100" />
              </div>
            </div>
          )}

          {/* TOP HUD BAR (Hidden in dedicated full-screen classroom stages that render their own GameHeader) */}
          {playMode !== 'whats-missing' && playMode !== 'reveal-guess' && playMode !== 'zoom-guess' && (
            <header className="relative z-30 px-3 sm:px-6 pt-3 pb-2 flex flex-wrap items-center justify-between gap-2.5">
            {/* Left: Back Button (and Title only in Classic Flip) */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  playMysterySound('select');
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  if (playMode === 'flip' && lobbyReturnTarget === 'external') {
                    onViewChange('home', { __stepBack: true });
                  } else {
                    setScreen(playMode !== 'flip' ? 'memory-lobby' : 'setup');
                  }
                }}
                title={
                  playMode !== 'flip'
                    ? 'Game Lobby (Teams, Time & Questions)'
                    : lobbyReturnTarget === 'external'
                    ? 'Back to Flashcard Modes (Esc)'
                    : 'Return to Setup (Esc)'
                }
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-white backdrop-blur-md border border-white/25 shadow-lg transition-colors cursor-pointer text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
              >
                <ArrowLeft size={15} />
                <span>
                  {playMode !== 'flip'
                    ? 'Lobby'
                    : lobbyReturnTarget === 'external'
                    ? 'Back'
                    : 'Setup'}
                </span>
              </button>

              {playMode === 'flip' && (
                <div className="hidden xl:flex items-center gap-2 min-w-0 px-3.5 py-1.5 rounded-xl bg-slate-900/70 backdrop-blur-md border border-white/20 text-white shadow-md">
                  <h2 className="font-extrabold text-sm sm:text-base leading-tight truncate max-w-[200px]">
                    {topic || 'Flashcards'}
                  </h2>
                </div>
              )}
            </div>

            {/* Center: Compact 8-Mode Switcher (Classic Flip · Memory Grid · Classroom Games Menu) */}
            <div className="flex items-center bg-slate-950/85 backdrop-blur-md p-1 rounded-2xl border-2 border-white/25 shadow-xl gap-1 relative z-40">
              <button
                type="button"
                onClick={() => switchPlayMode('flip')}
                className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  playMode === 'flip'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-[0_3px_0_#065f46] scale-[1.02]'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <RotateCw size={14} />
                <span>Classic Flip</span>
              </button>
              <button
                type="button"
                onClick={() => switchPlayMode('memory')}
                className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  playMode === 'memory'
                    ? 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-[0_3px_0_#581c87] scale-[1.02]'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Grid size={14} />
                <span>Memory Grid</span>
              </button>

              {/* 6 New Classroom Smart Board Games Dropdown */}
              <div ref={gamesMenuRef} className="relative">
                {(() => {
                  const activeExtraMode = FLASHCARD_GAME_MODES.find(
                    (m) => m.id === playMode && m.id !== 'flip' && m.id !== 'memory'
                  );
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowGamesMenu((prev) => !prev)}
                        className={`px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          activeExtraMode
                            ? `${activeExtraMode.activeTabBg} text-white scale-[1.02]`
                            : 'text-amber-200 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        <Gamepad2 size={14} />
                        <span>{activeExtraMode ? activeExtraMode.shortTitle : 'More Games'}</span>
                        <ChevronDown
                          size={14}
                          className={`transition-transform ${showGamesMenu ? 'rotate-180' : ''}`}
                        />
                      </button>

                      {showGamesMenu && (
                        <div className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 w-72 bg-slate-950/95 backdrop-blur-xl border-2 border-white/20 rounded-2xl p-2 shadow-2xl z-50 space-y-1">
                          <div className="px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-400">
                            Smart Board Classroom Games
                          </div>
                          {FLASHCARD_GAME_MODES.filter(
                            (m) => m.id !== 'flip' && m.id !== 'memory'
                          ).map((mode) => {
                            const isCurrent = playMode === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => switchPlayMode(mode.id)}
                                className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition cursor-pointer ${
                                  isCurrent
                                    ? `${mode.footerBg} text-white shadow`
                                    : 'hover:bg-white/10 text-white'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-black truncate">{mode.title}</div>
                                  <div className="text-[11px] font-bold text-white/75 truncate">
                                    {mode.subtitle}
                                  </div>
                                </div>
                                {isCurrent && <Check size={16} strokeWidth={3} className="shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Right: Optional Countdown Timer (Memory Grid when set), Flip Controls, Theme, Volume Slider & Fullscreen */}
            <div className="flex items-center gap-2 flex-wrap justify-end">
              {playMode !== 'flip' && memoryGameTimeMinutes > 0 && memoryRemainingSec !== null && (
                <span
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-black tabular-nums whitespace-nowrap inline-flex items-center gap-1.5 border shadow-md backdrop-blur-md ${
                    memoryRemainingSec <= 15 && !memoryTimeUp && !showClassroomPodium && !(playMode === 'memory' && isMemoryBoardDone)
                      ? 'bg-rose-600 border-rose-300 text-white animate-pulse shadow-[0_0_20px_rgba(244,63,94,0.75)]'
                      : 'bg-slate-900/85 border-amber-300/60 text-amber-300'
                  }`}
                >
                  <Clock size={15} />
                  <span>
                    {Math.floor(Math.max(0, memoryRemainingSec) / 60)}:
                    {String(Math.max(0, memoryRemainingSec) % 60).padStart(2, '0')}
                  </span>
                </span>
              )}

              {playMode === 'flip' && (
                <span className="px-3.5 py-1.5 rounded-xl bg-slate-900/80 backdrop-blur-md border border-white/25 text-white text-xs sm:text-sm font-extrabold tabular-nums whitespace-nowrap shadow-md">
                  Card {dealtHistory.length} / {dealtHistory.length + undealtDeck.length}
                </span>
              )}

              {playMode === 'flip' && (
                <div ref={flipModeMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFlipModeMenu((v) => !v);
                      setShowVolumePopover(false);
                    }}
                    title="Choose what appears on the Front and Back of each flashcard"
                    className={`px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold backdrop-blur-md transition cursor-pointer flex items-center gap-1.5 shadow-md whitespace-nowrap ${
                      flipDisplayMode !== 'front-first'
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500 border-amber-200 text-slate-950'
                        : 'bg-slate-900/85 hover:bg-slate-800/95 border-white/25 text-white'
                    }`}
                  >
                    {activeFlipModeOption.group === 'picture-word' ? (
                      <ImageIcon size={14} className="shrink-0" />
                    ) : activeFlipModeOption.group === 'word-meaning' ? (
                      <BookOpen size={14} className="shrink-0" />
                    ) : (
                      <ArrowLeftRight size={14} className="shrink-0 text-amber-300" />
                    )}
                    <span>{activeFlipModeOption.shortLabel}</span>
                    <ChevronDown
                      size={14}
                      className={`shrink-0 transition-transform ${showFlipModeMenu ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {showFlipModeMenu && (
                    <div className="absolute right-0 top-full mt-2 w-80 sm:w-[340px] rounded-2xl bg-slate-950/96 border-2 border-indigo-400/45 backdrop-blur-xl shadow-[0_24px_54px_rgba(2,6,23,0.78)] p-2.5 z-50 text-white space-y-2.5">
                      <div className="px-2 pt-0.5 pb-1.5 border-b border-white/10 flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                          <SlidersHorizontal size={13} />
                          <span>Card Front &amp; Back Mode</span>
                        </span>
                        <span className="text-[11px] font-bold text-slate-400">Live switch</span>
                      </div>

                      {/* Group 1: Standard */}
                      <div className="space-y-1">
                        <div className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
                          Standard (All Content)
                        </div>
                        {FLIP_DISPLAY_MODE_OPTIONS.filter((o) => o.group === 'standard').map((opt) => {
                          const selected = flipDisplayMode === opt.id;
                          const disabled = opt.id === 'back-first' && cardSides === 1;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleSelectFlipDisplayMode(opt.id)}
                              className={`w-full px-3 py-2 rounded-xl text-left transition flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                selected
                                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-md'
                                  : 'bg-white/5 hover:bg-white/12 text-white'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-black leading-tight flex items-center gap-1.5">
                                  <ArrowLeftRight size={13} className="shrink-0" />
                                  <span>{opt.label}</span>
                                </div>
                                <div
                                  className={`text-[11px] font-semibold mt-0.5 ${
                                    selected ? 'text-slate-900/85' : 'text-slate-300'
                                  }`}
                                >
                                  {opt.description}
                                </div>
                              </div>
                              {selected && <Check size={16} strokeWidth={3} className="shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* Group 2: Picture & Word Only (Meaning Hidden) */}
                      <div className="space-y-1 pt-1 border-t border-white/10">
                        <div className="px-2 text-[10px] font-black uppercase tracking-wider text-cyan-300">
                          Picture &amp; Word Only · Hides Meaning
                        </div>
                        {FLIP_DISPLAY_MODE_OPTIONS.filter((o) => o.group === 'picture-word').map((opt) => {
                          const selected = flipDisplayMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSelectFlipDisplayMode(opt.id)}
                              className={`w-full px-3 py-2 rounded-xl text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                                selected
                                  ? 'bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 shadow-md'
                                  : 'bg-white/5 hover:bg-white/12 text-white'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-black leading-tight flex items-center gap-1.5">
                                  <ImageIcon size={13} className="shrink-0" />
                                  <span>{opt.label}</span>
                                </div>
                                <div
                                  className={`text-[11px] font-semibold mt-0.5 ${
                                    selected ? 'text-slate-900/85' : 'text-slate-300'
                                  }`}
                                >
                                  {opt.description}
                                </div>
                              </div>
                              {selected && <Check size={16} strokeWidth={3} className="shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* Group 3: Word & Meaning Only (Picture Hidden) */}
                      <div className="space-y-1 pt-1 border-t border-white/10">
                        <div className="px-2 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                          Word &amp; Meaning Only · Hides Picture
                        </div>
                        {FLIP_DISPLAY_MODE_OPTIONS.filter((o) => o.group === 'word-meaning').map((opt) => {
                          const selected = flipDisplayMode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSelectFlipDisplayMode(opt.id)}
                              className={`w-full px-3 py-2 rounded-xl text-left transition flex items-center justify-between gap-2 cursor-pointer ${
                                selected
                                  ? 'bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 shadow-md'
                                  : 'bg-white/5 hover:bg-white/12 text-white'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs sm:text-sm font-black leading-tight flex items-center gap-1.5">
                                  <BookOpen size={13} className="shrink-0" />
                                  <span>{opt.label}</span>
                                </div>
                                <div
                                  className={`text-[11px] font-semibold mt-0.5 ${
                                    selected ? 'text-slate-900/85' : 'text-slate-300'
                                  }`}
                                >
                                  {opt.description}
                                </div>
                              </div>
                              {selected && <Check size={16} strokeWidth={3} className="shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {playMode === 'flip' && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !autoSpeak;
                    setAutoSpeak(next);
                    showToast(next ? '🔊 Auto-Speak ON when flipping/dealing' : '🔇 Auto-Speak OFF');
                  }}
                  title="Automatically read card aloud when dealt or flipped"
                  className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold backdrop-blur-md transition cursor-pointer flex items-center gap-1.5 shadow-md whitespace-nowrap ${
                    autoSpeak
                      ? 'bg-emerald-600/90 border-emerald-300 text-white'
                      : 'bg-slate-900/75 hover:bg-slate-800/85 border-white/25 text-white/85'
                  }`}
                >
                  <Sparkles size={13} className={autoSpeak ? 'text-amber-200' : 'text-slate-300'} />
                  <span className="hidden sm:inline">Auto Voice</span>
                </button>
              )}

              {/* Theme Switcher on Top */}
              <div className="relative flex items-center bg-slate-900/80 hover:bg-slate-800/90 border border-white/25 rounded-xl px-2.5 py-1.5 backdrop-blur-md text-white transition-colors shadow-md">
                <Palette size={15} className="text-amber-300 shrink-0 mr-1.5 pointer-events-none" />
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as any)}
                  title="Switch Stage Theme"
                  aria-label="Stage Theme"
                  className="bg-transparent text-white text-xs sm:text-sm font-bold outline-none cursor-pointer pr-1"
                >
                  <option value="london" className="text-slate-900">London Sunset</option>
                  <option value="cyber" className="text-slate-900">Cyber Neon</option>
                  <option value="jungle" className="text-slate-900">Jungle Safari</option>
                  <option value="space" className="text-slate-900">Space Odyssey</option>
                  <option value="classroom" className="text-slate-900">Chalkboard</option>
                </select>
              </div>

              {/* Mystery Box-Style Live Sound Volume Slider Popover */}
              <div ref={volumePopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowVolumePopover((prev) => !prev)}
                  title={`Sound Volume (${!soundEnabled || soundVolume === 0 ? 'Muted' : `${soundVolume}%`})`}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900/80 hover:bg-slate-800/90 text-white border border-white/25 flex items-center justify-center transition cursor-pointer shrink-0 shadow-md"
                >
                  {!soundEnabled || soundVolume === 0 ? (
                    <VolumeX size={17} className="text-rose-400" />
                  ) : (
                    <Volume2 size={17} className="text-amber-300" />
                  )}
                </button>

                {showVolumePopover && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-12 z-[120] w-60 rounded-2xl p-3.5 bg-[#1e1238]/95 backdrop-blur-xl border-2 border-[#a78bfa]/60 shadow-[0_14px_35px_rgba(0,0,0,0.65)] flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-purple-100">
                        Sound Volume
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#fbbf24] text-[#1e1303] text-[11px] font-black tabular-nums">
                        {!soundEnabled || soundVolume === 0 ? 'MUTED' : `${soundVolume}%`}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleToggleSoundMute}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border transition-all ${
                          soundEnabled && soundVolume > 0
                            ? 'bg-[#6d48b5] border-[#c4b5fd]/60 text-white'
                            : 'bg-slate-700 border-slate-500 text-slate-300'
                        }`}
                        title={!soundEnabled || soundVolume === 0 ? 'Unmute' : 'Mute'}
                      >
                        {!soundEnabled || soundVolume === 0 ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={!soundEnabled ? 0 : soundVolume}
                        onChange={(e) => handleChangeSoundVolume(Number(e.target.value))}
                        aria-label="In-game Sound Volume"
                        className="flex-1 h-2.5 rounded-full appearance-none cursor-pointer accent-[#fbbf24]"
                        style={{
                          background: `linear-gradient(to right, #fbbf24 0%, #f59e0b ${!soundEnabled ? 0 : soundVolume}%, #43306b ${!soundEnabled ? 0 : soundVolume}%, #43306b 100%)`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <FullscreenButton
                targetId="flashcard-game-container"
                showLabel
                className="!px-3.5 !py-2 !rounded-xl bg-slate-900/80 hover:bg-slate-800 border-white/25 shadow-md"
              />
            </div>
            </header>
          )}

          {/* ========================================================= */}
          {/* MODE 1: CLASSIC FLIP ARCADE STAGE                         */}
          {/* ========================================================= */}
          {playMode === 'flip' && (() => {
            const totalDeckSize = Math.max(1, dealtHistory.length + undealtDeck.length);
            const masteredPct = Math.min(100, Math.round((masteredCardIds.length / totalDeckSize) * 100));
            const flipStars = masteredPct >= 85 ? 3 : masteredPct >= 50 ? 2 : 1;

            return (
              <>
                {/* Arcade Mastery Progress & XP Strip */}
                <div className="relative z-10 w-full max-w-[1880px] mx-auto px-3 sm:px-6 lg:px-10 pt-1 pb-1.5 shrink-0">
                  <div className="bg-slate-950/75 backdrop-blur-md border border-white/20 rounded-2xl px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-white shadow-lg">
                    <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-black uppercase tracking-wider whitespace-nowrap shadow-xs">
                        <Crown size={13} />
                        <span>Mastery</span>
                      </span>
                      <div className="flex-1 h-3 bg-white/15 rounded-full overflow-hidden border border-white/15 max-w-md">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 rounded-full transition-all duration-500"
                          style={{ width: `${masteredPct}%` }}
                        />
                      </div>
                      <span className="text-xs sm:text-sm font-black text-emerald-300 tabular-nums whitespace-nowrap">
                        {masteredCardIds.length} / {totalDeckSize} ({masteredPct}%)
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-300/50 text-amber-200 text-xs sm:text-sm font-black tabular-nums whitespace-nowrap">
                        <Star size={14} className="text-amber-300 fill-amber-300" />
                        <span>{flipXp} XP</span>
                      </span>
                      {flipStreak > 0 && (
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 border border-amber-200/70 text-white text-xs sm:text-sm font-black tabular-nums whitespace-nowrap shadow-md">
                          <Flame size={14} className="text-yellow-200 fill-yellow-200" />
                          <span>{flipStreak}x Streak</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {flipComplete ? (
                  /* 3-STAR DECK MASTERED VICTORY SCREEN */
                  <div className="relative z-10 flex-1 flex items-center justify-center px-4 py-4 min-h-0">
                    <div className="max-w-xl w-full rounded-[2.5rem] bg-gradient-to-br from-slate-900/95 via-indigo-950/95 to-purple-950/95 border-4 border-b-[10px] border-amber-400 p-7 sm:p-9 text-center text-white shadow-[0_32px_90px_rgba(0,0,0,0.8)] backdrop-blur-md space-y-5 animate-deal-stage">
                      <div className="flex items-center justify-center gap-2.5">
                        {[1, 2, 3].map((starIdx) => (
                          <Star
                            key={starIdx}
                            size={starIdx === 2 ? 52 : 38}
                            className={`transition-all ${
                              starIdx <= flipStars
                                ? 'text-amber-300 fill-amber-300 drop-shadow-[0_0_16px_rgba(251,191,36,0.9)] -translate-y-1'
                                : 'text-white/20'
                            }`}
                          />
                        ))}
                      </div>
                      <div>
                        <span className="inline-block px-3.5 py-1 rounded-full bg-emerald-500/25 border border-emerald-300/60 text-emerald-200 text-xs font-black uppercase tracking-widest mb-2">
                          Deck Complete!
                        </span>
                        <h3 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-emerald-200 bg-clip-text text-transparent">
                          Flashcard Champion!
                        </h3>
                      </div>

                      <div className="grid grid-cols-3 gap-3 bg-white/10 rounded-2xl p-4 border border-white/15">
                        <div>
                          <div className="text-[11px] text-white/70 font-extrabold uppercase">Total XP</div>
                          <div className="text-2xl font-black text-amber-300 tabular-nums">{flipXp}</div>
                        </div>
                        <div>
                          <div className="text-[11px] text-white/70 font-extrabold uppercase">Mastered</div>
                          <div className="text-2xl font-black text-emerald-300 tabular-nums">
                            {masteredCardIds.length}/{totalDeckSize}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-white/70 font-extrabold uppercase">Best Streak</div>
                          <div className="text-2xl font-black text-rose-300 tabular-nums">{flipBestStreak}x</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={handleShuffle}
                          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-sm sm:text-base border-b-4 border-emerald-700 active:translate-y-0.5 shadow-xl transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Shuffle size={18} />
                          <span>Play Again</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => switchPlayMode('memory')}
                          className="px-5 py-3 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-black text-sm sm:text-base border-b-4 border-purple-800 active:translate-y-0.5 shadow-xl transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Grid size={17} />
                          <span>Memory Grid</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="relative z-10 flex-1 w-full max-w-[1880px] mx-auto px-3 sm:px-6 lg:px-10 py-1 flex flex-col lg:flex-row items-center justify-center gap-5 lg:gap-8 min-h-0">
                    {/* LEFT COLUMN: TACTILE 3D STACKED DRAW DECK */}
                    <div className="w-full lg:w-[21%] xl:w-[20%] flex flex-col items-center justify-center shrink-0">
                      {(() => {
                        const stackDepth = Math.min(undealtDeck.length, 5);
                        const stackOffsetClasses = [
                          'translate-y-0',
                          'translate-y-1.5',
                          'translate-y-3',
                          'translate-y-4.5',
                          'translate-y-6',
                        ];

                        return (
                          <div className="w-full max-w-[220px] sm:max-w-[260px] lg:max-w-[285px] flex flex-col items-center">
                            <div
                              onClick={handleDealNext}
                              className={`relative w-full aspect-[4/3] cursor-pointer group select-none ${
                                deckAnimState.type === 'shuffle' ? 'animate-shuffle' : ''
                              }`}
                            >
                              {undealtDeck.length === 0 ? (
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleShuffle();
                                  }}
                                  className="absolute inset-0 rounded-3xl border-2 border-dashed border-amber-300/80 bg-slate-900/75 hover:bg-slate-900/90 backdrop-blur-md flex flex-col items-center justify-center text-white p-6 text-center shadow-2xl transition"
                                >
                                  <Shuffle size={38} className="text-amber-300 mb-2 animate-pulse" />
                                  <p className="font-black text-sm sm:text-base">Last Card Dealt!</p>
                                  <p className="text-xs text-amber-200/90 mt-1">Click to Shuffle &amp; Restart</p>
                                </div>
                              ) : (
                                <div className="absolute inset-0 transition-transform duration-200 group-hover:-translate-y-2">
                                  <div className="absolute inset-x-1 top-5 -bottom-3 rounded-3xl bg-slate-950/65 border-2 border-white/15 shadow-[0_26px_50px_rgba(0,0,0,0.65)]" />

                                  {Array.from({ length: stackDepth })
                                    .map((_, i) => i)
                                    .reverse()
                                    .map((i) => {
                                      const isTop = i === 0;
                                      const offsetClass = stackOffsetClasses[i] || 'translate-y-6';
                                      return (
                                        <div
                                          key={`stack-${i}-${isTop ? deckAnimState.key : 'base'}`}
                                          className={`absolute inset-0 rounded-3xl ${themeObj.deckCardBg} border-4 border-b-[8px] shadow-xl flex items-center justify-center p-4 transition-all ${offsetClass} ${
                                            isTop && (deckAnimState.type === 'flip' || deckAnimState.type === 'deal')
                                              ? 'animate-small-deck-flip ring-4 ring-amber-300/90'
                                              : ''
                                          }`}
                                        >
                                          <div className="w-full h-full rounded-2xl border-2 border-white/45 flex flex-col items-center justify-center relative overflow-hidden">
                                            <span className="absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t-2 border-l-2 border-white/75" />
                                            <span className="absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t-2 border-r-2 border-white/75" />
                                            <span className="absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b-2 border-l-2 border-white/75" />
                                            <span className="absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b-2 border-r-2 border-white/75" />
                                            {isTop && (
                                              <div className="scale-110 transition-transform duration-300 group-hover:scale-125">
                                                {themeObj.emblemSvg}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}

                                  {deckAnimState.type === 'deal' && (
                                    <div
                                      key={`launch-${deckAnimState.key}`}
                                      className={`absolute inset-0 rounded-3xl ${themeObj.deckCardBg} border-4 border-amber-300 shadow-2xl flex items-center justify-center p-4 pointer-events-none z-40 animate-small-card-launch`}
                                    >
                                      <div className="w-full h-full rounded-2xl border-2 border-white/50 flex flex-col items-center justify-center">
                                        {themeObj.emblemSvg}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="mt-7 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={handleDealNext}
                                disabled={undealtDeck.length === 0}
                                className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 border-2 border-amber-200/80 text-white text-xs sm:text-sm font-black tabular-nums shadow-lg transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                              >
                                🎴 {undealtDeck.length} cards left
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* RIGHT COLUMN: COLLECTIBLE 3D ARCADE FLASHCARD */}
                    <div className="w-full lg:w-[79%] xl:w-[80%] h-full flex flex-col items-center justify-center min-h-0">
                      <div className="relative w-full h-[60vh] sm:h-[70vh] lg:h-[74vh] max-h-[820px] min-h-[380px] fc-perspective-stage">
                        {!currentCard ? (
                          <div
                            onClick={handleDealNext}
                            className="absolute inset-0 rounded-[2.25rem] border-4 border-b-[10px] border-amber-300/85 bg-gradient-to-br from-slate-900/80 via-indigo-950/80 to-purple-950/80 hover:from-slate-900/90 hover:to-purple-900/90 backdrop-blur-md flex flex-col items-center justify-center text-white p-8 text-center cursor-pointer transition shadow-2xl group"
                          >
                            <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 border-4 border-white/80 flex items-center justify-center mb-5 shadow-[0_18px_40px_rgba(245,158,11,0.5)] group-hover:scale-110 group-hover:rotate-3 transition-transform">
                              <Layers size={48} className="text-white" />
                            </div>
                            <h3 className="text-3xl sm:text-5xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-cyan-200 bg-clip-text text-transparent">
                              Tap to Deal Card #1!
                            </h3>
                            <p className="text-base sm:text-lg text-white/90 mt-3 max-w-md font-semibold">
                              Flip cards to reveal answers, hit <span className="text-emerald-300 font-black">Got It!</span> to earn XP &amp; build fiery streaks!
                            </p>
                          </div>
                        ) : (
                          (() => {
                            const cardNumber = Math.max(1, dealtHistory.length);
                            const frontPalette = CARD_PALETTES[(cardNumber - 1) % CARD_PALETTES.length];
                            const backPalette = CARD_PALETTES[cardNumber % CARD_PALETTES.length];
                            const isMastered = masteredCardIds.includes(String(currentCard.id));
                            const resolvedFaces = resolveFlipCardFaces(
                              currentCard,
                              flipDisplayMode,
                              cardSides
                            );

                            return (
                              <div
                                key={currentCard.id}
                                className="w-full h-full animate-deal-stage fc-perspective-stage"
                              >
                                <div
                                  onClick={() => (effectiveFlipTwoSided ? handleFlip() : handleDealNext())}
                                  className={`relative w-full h-full rounded-[2.25rem] cursor-pointer fc-flip-container ${
                                    flipAnimDirection === 'to-back'
                                      ? 'fc-spring-flip-to-back'
                                      : flipAnimDirection === 'to-front'
                                      ? 'fc-spring-flip-to-front'
                                      : effectiveFlipTwoSided && isCurrentFlipped
                                      ? 'fc-flipped-true'
                                      : 'fc-flipped-false'
                                  }`}
                                >
                                  {/* FRONT FACE — COLLECTIBLE 3D ARCADE CARD */}
                                  <div
                                    aria-hidden={effectiveFlipTwoSided && isCurrentFlipped}
                                    className={`absolute inset-0 rounded-[2.25rem] ${frontPalette.surfaceBg} border-[6px] border-b-[12px] ${frontPalette.borderClass} ${frontPalette.glowShadow} flex flex-col justify-between overflow-hidden fc-card-face-front ${
                                      effectiveFlipTwoSided && isCurrentFlipped
                                        ? 'pointer-events-none'
                                        : 'pointer-events-auto'
                                    }`}
                                  >
                                    {flipAnimDirection && (
                                      <div className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent z-30 animate-card-shine" />
                                    )}

                                    <div className={`${frontPalette.headerGrad} px-5 sm:px-7 py-3.5 flex items-center justify-between gap-2 text-white shadow-md z-10 shrink-0`}>
                                      <div className="flex items-center gap-2.5">
                                        <span className="px-3.5 py-1 rounded-full bg-white/25 backdrop-blur-xs border border-white/45 text-white text-xs sm:text-sm font-black uppercase tracking-wider shadow-2xs">
                                          {effectiveFlipTwoSided ? resolvedFaces.front.badge : `Card #${dealtHistory.length}`}
                                        </span>
                                        {isMastered && (
                                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-black shadow-xs">
                                            <Check size={12} strokeWidth={3} /> Mastered
                                          </span>
                                        )}
                                        <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-white/95">
                                          <Sparkles size={13} />
                                          <span>{effectiveFlipTwoSided ? 'Tap card to 3D flip' : 'Tap card to deal next'}</span>
                                        </span>
                                      </div>

                                      <div
                                        className="flex items-center gap-2"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <div className="inline-flex items-center bg-black/20 backdrop-blur-xs border border-white/30 rounded-xl p-0.5">
                                          <button
                                            type="button"
                                            onClick={() => setFontSizeStep((prev) => Math.max(-2, prev - 1))}
                                            disabled={fontSizeStep <= -2}
                                            title="Decrease Font Size"
                                            className="px-2.5 py-1 rounded-lg text-xs font-black text-white hover:bg-white/20 disabled:opacity-35 transition cursor-pointer"
                                          >
                                            A-
                                          </button>
                                          {fontSizeStep !== 0 && (
                                            <button
                                              type="button"
                                              onClick={() => setFontSizeStep(0)}
                                              title="Reset to Smart Auto-Fit Font Size"
                                              className="px-2 py-1 rounded-lg text-[11px] font-bold text-amber-200 hover:bg-white/20 transition cursor-pointer"
                                            >
                                              Auto
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setFontSizeStep((prev) => Math.min(2, prev + 1))}
                                            disabled={fontSizeStep >= 2}
                                            title="Increase Font Size"
                                            className="px-2.5 py-1 rounded-lg text-xs font-black text-white hover:bg-white/20 disabled:opacity-35 transition cursor-pointer"
                                          >
                                            A+
                                          </button>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => setShowSpotlightModal(true)}
                                          title="Spotlight Zoom"
                                          className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white hover:text-slate-900 text-white border border-white/35 flex items-center justify-center transition cursor-pointer"
                                        >
                                          <Maximize2 size={17} />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => speakCard('front')}
                                          title="Speak Card Aloud"
                                          className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white hover:text-slate-900 text-white border border-white/35 flex items-center justify-center transition cursor-pointer"
                                        >
                                          <Volume2 size={19} />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex-1 min-h-0 w-full p-4 sm:p-6 lg:p-8 flex items-center justify-center overflow-hidden">
                                      <div className={`relative w-full h-full rounded-3xl border-2 border-dashed ${frontPalette.innerBorder} bg-white/90 backdrop-blur-xs p-4 sm:p-6 flex items-center justify-center overflow-hidden shadow-inner`}>
                                        {renderCardContentHTML(
                                          resolvedFaces.front.text,
                                          resolvedFaces.front.media,
                                          'front',
                                          {
                                            forceTextOnly: resolvedFaces.front.forceTextOnly,
                                            forceMediaOnly: resolvedFaces.front.forceMediaOnly,
                                            emptyFallback: resolvedFaces.front.emptyFallback,
                                          }
                                        )}
                                      </div>
                                    </div>

                                    {/* Arcade Action Footer Bar */}
                                    <div className="px-5 sm:px-7 pb-4 pt-2 flex flex-wrap items-center justify-between gap-2 z-10 shrink-0">
                                      <span className={`text-xs sm:text-sm font-black ${frontPalette.accentText} tabular-nums`}>
                                        Card #{dealtHistory.length} of {totalDeckSize}
                                      </span>

                                      <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                                        <button
                                          type="button"
                                          onClick={handleRequeueCurrent}
                                          title="Put card back into deck to review again"
                                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 border-b-4 border-orange-700 active:translate-y-0.5 shadow-md transition cursor-pointer whitespace-nowrap"
                                        >
                                          <RotateCw size={14} />
                                          <span>Review Again</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={handleMarkMasteredAndNext}
                                          title="Mark mastered, earn XP, and advance!"
                                          className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 border-b-4 border-emerald-700 active:translate-y-0.5 shadow-md transition cursor-pointer whitespace-nowrap"
                                        >
                                          <Check size={15} strokeWidth={3} />
                                          <span>Got It! (+{50 + flipStreak * 25} XP)</span>
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* BACK FACE — COLLECTIBLE 3D ARCADE CARD (2-SIDED OR SPLIT FLIP MODES) */}
                                  {effectiveFlipTwoSided && (
                                    <div
                                      aria-hidden={!isCurrentFlipped}
                                      className={`absolute inset-0 rounded-[2.25rem] ${backPalette.surfaceBg} border-[6px] border-b-[12px] ${backPalette.borderClass} ${backPalette.glowShadow} flex flex-col justify-between overflow-hidden fc-card-face-back ${
                                        isCurrentFlipped
                                          ? 'pointer-events-auto'
                                          : 'pointer-events-none'
                                      }`}
                                    >
                                      {flipAnimDirection && (
                                        <div className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent z-30 animate-card-shine" />
                                      )}

                                      <div className={`${backPalette.headerGrad} px-5 sm:px-7 py-3.5 flex items-center justify-between gap-2 text-white shadow-md z-10 shrink-0`}>
                                        <div className="flex items-center gap-2.5">
                                          <span className="px-3.5 py-1 rounded-full bg-white/25 backdrop-blur-xs border border-white/45 text-white text-xs sm:text-sm font-black uppercase tracking-wider shadow-2xs">
                                            {resolvedFaces.back.badge}
                                          </span>
                                          {isMastered && (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-black shadow-xs">
                                              <Check size={12} strokeWidth={3} /> Mastered
                                            </span>
                                          )}
                                          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-white/95">
                                            <Sparkles size={13} />
                                            <span>Tap card to flip back</span>
                                          </span>
                                        </div>

                                        <div
                                          className="flex items-center gap-2"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <div className="inline-flex items-center bg-black/20 backdrop-blur-xs border border-white/30 rounded-xl p-0.5">
                                            <button
                                              type="button"
                                              onClick={() => setFontSizeStep((prev) => Math.max(-2, prev - 1))}
                                              disabled={fontSizeStep <= -2}
                                              title="Decrease Font Size"
                                              className="px-2.5 py-1 rounded-lg text-xs font-black text-white hover:bg-white/20 disabled:opacity-35 transition cursor-pointer"
                                            >
                                              A-
                                            </button>
                                            {fontSizeStep !== 0 && (
                                              <button
                                                type="button"
                                                onClick={() => setFontSizeStep(0)}
                                                title="Reset to Smart Auto-Fit Font Size"
                                                className="px-2 py-1 rounded-lg text-[11px] font-bold text-amber-200 hover:bg-white/20 transition cursor-pointer"
                                              >
                                                Auto
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => setFontSizeStep((prev) => Math.min(2, prev + 1))}
                                              disabled={fontSizeStep >= 2}
                                              title="Increase Font Size"
                                              className="px-2.5 py-1 rounded-lg text-xs font-black text-white hover:bg-white/20 disabled:opacity-35 transition cursor-pointer"
                                            >
                                              A+
                                            </button>
                                          </div>

                                          <button
                                            type="button"
                                            onClick={() => setShowSpotlightModal(true)}
                                            title="Spotlight Zoom"
                                            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white hover:text-slate-900 text-white border border-white/35 flex items-center justify-center transition cursor-pointer"
                                          >
                                            <Maximize2 size={17} />
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() => speakCard('back')}
                                            title="Speak Answer Aloud"
                                            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white hover:text-slate-900 text-white border border-white/35 flex items-center justify-center transition cursor-pointer"
                                          >
                                            <Volume2 size={19} />
                                          </button>
                                        </div>
                                      </div>

                                      <div className="flex-1 min-h-0 w-full p-4 sm:p-6 lg:p-8 flex items-center justify-center overflow-hidden">
                                        <div className={`w-full h-full rounded-3xl border-2 border-dashed ${backPalette.innerBorder} bg-white/90 backdrop-blur-xs p-4 sm:p-6 flex items-center justify-center overflow-hidden shadow-inner`}>
                                          {renderCardContentHTML(
                                            resolvedFaces.back.text,
                                            resolvedFaces.back.media,
                                            'back',
                                            {
                                              forceTextOnly: resolvedFaces.back.forceTextOnly,
                                              forceMediaOnly: resolvedFaces.back.forceMediaOnly,
                                              emptyFallback: resolvedFaces.back.emptyFallback,
                                            }
                                          )}
                                        </div>
                                      </div>

                                      <div className="px-5 sm:px-7 pb-4 pt-2 flex flex-wrap items-center justify-between gap-2 z-10 shrink-0">
                                        <span className={`text-xs sm:text-sm font-black ${backPalette.accentText} tabular-nums`}>
                                          Card #{dealtHistory.length} of {totalDeckSize}
                                        </span>

                                        <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                                          <button
                                            type="button"
                                            onClick={handleRequeueCurrent}
                                            title="Put card back in deck to review later"
                                            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 border-b-4 border-orange-700 active:translate-y-0.5 shadow-md transition cursor-pointer whitespace-nowrap"
                                          >
                                            <RotateCw size={14} />
                                            <span>Review Again</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={handleMarkMasteredAndNext}
                                            title="Mark mastered, earn XP, and advance!"
                                            className="px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 border-b-4 border-emerald-700 active:translate-y-0.5 shadow-md transition cursor-pointer whitespace-nowrap"
                                          >
                                            <Check size={15} strokeWidth={3} />
                                            <span>Got It! (+{50 + flipStreak * 25} XP)</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })()
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* BOTTOM TACTILE ARCADE DEALER CONTROLS */}
                <footer className="relative z-20 px-4 sm:px-8 pb-4 pt-2 flex items-center justify-center bg-gradient-to-t from-black/70 via-black/30 to-transparent shrink-0">
                  <div className="flex items-center gap-2.5 sm:gap-3.5">
                    <button
                      type="button"
                      onClick={handleShuffle}
                      className="px-5 sm:px-7 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white font-black text-sm sm:text-base border-2 border-b-4 border-white/30 active:translate-y-0.5 shadow-lg backdrop-blur-md transition flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Shuffle size={18} />
                      <span>Shuffle</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={dealtHistory.length === 0}
                      className="px-5 sm:px-7 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white font-black text-sm sm:text-base border-2 border-b-4 border-white/30 active:translate-y-0.5 shadow-lg backdrop-blur-md transition disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Undo2 size={18} />
                      <span>Undo</span>
                    </button>

                    {effectiveFlipTwoSided && (
                      <button
                        type="button"
                        onClick={handleFlip}
                        disabled={!currentCard || flipComplete}
                        className="px-5 sm:px-7 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black text-sm sm:text-base border-2 border-b-4 border-indigo-900 active:translate-y-0.5 shadow-lg transition disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCw size={18} />
                        <span>3D Flip</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleDealNext}
                      disabled={undealtDeck.length === 0 || flipComplete}
                      className="px-6 sm:px-9 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-sm sm:text-base border-2 border-b-4 border-emerald-800 active:translate-y-0.5 shadow-xl transition disabled:opacity-40 disabled:pointer-events-none flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <span>Deal</span>
                      <Layers size={18} />
                    </button>
                  </div>
                </footer>
              </>
            );
          })()}

          {/* ========================================================= */}
          {/* MODE 2: CLEAN BIG-TEAM 1-POINT MEMORY GRID ARENA          */}
          {/* ========================================================= */}
          {playMode === 'memory' && (() => {
            const allCleared = boardTiles.length > 0 && boardTiles.every((t) => t.matched);
            const isGameFinished = allCleared || memoryTimeUp;

            const rankedTeams = Array.from({ length: memoryNumTeams }, (_, idx) => ({
              idx,
              name: memoryTeamNames[idx] || (memoryNumTeams === 1 ? 'Player 1' : `Team ${idx + 1}`),
              avatarId: memoryTeamAvatars[idx] || idx + 1,
              score: memoryTeamScores[idx] || 0,
              style: MEMORY_TEAM_THEMES[idx % MEMORY_TEAM_THEMES.length],
            })).sort((a, b) => b.score - a.score);

            const topScore = rankedTeams[0]?.score ?? 0;
            const winningTeams = rankedTeams.filter((t) => t.score === topScore);
            const isTie = memoryNumTeams >= 2 && winningTeams.length > 1;

            const tileGridColsClass =
              boardTiles.length <= 6
                ? 'grid-cols-2 sm:grid-cols-3'
                : boardTiles.length <= 8
                ? 'grid-cols-2 sm:grid-cols-4'
                : boardTiles.length <= 12
                ? 'grid-cols-3 sm:grid-cols-4'
                : boardTiles.length <= 16
                ? 'grid-cols-4 sm:grid-cols-4'
                : 'grid-cols-4 sm:grid-cols-5';

            const teamGridColsClass =
              memoryNumTeams === 1
                ? 'grid-cols-1 max-w-sm mx-auto w-full'
                : memoryNumTeams === 2
                ? 'grid-cols-2 max-w-3xl mx-auto w-full'
                : memoryNumTeams === 3
                ? 'grid-cols-3 max-w-5xl mx-auto w-full'
                : memoryNumTeams === 4
                ? 'grid-cols-2 sm:grid-cols-4 w-full'
                : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 w-full';

            return (
              <div className="relative z-10 flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 pb-3 pt-0.5 flex flex-col justify-between min-h-0 overflow-hidden gap-2.5 sm:gap-3">
                {/* Shared What's Missing? background music for Memory Grid */}
                <TimerMusicPlayer
                  ref={memoryMusicRef}
                  shouldPlay={!isGameFinished}
                  soundEnabled={soundEnabled}
                  soundVolume={soundVolume}
                />

                {/* BIG & BOLD TEAM SCOREBOARD (1 POINT PER MATCH) */}
                {!isGameFinished && (
                  <div className={`grid gap-2.5 sm:gap-3 shrink-0 ${teamGridColsClass}`}>
                    {Array.from({ length: memoryNumTeams }).map((_, idx) => {
                      const tStyle = MEMORY_TEAM_THEMES[idx % MEMORY_TEAM_THEMES.length];
                      const isTurn = memoryNumTeams === 1 || idx === memoryActiveTeamIdx;
                      const tName =
                        memoryTeamNames[idx] ||
                        (memoryNumTeams === 1 ? 'Player 1' : `Team ${idx + 1}`);
                      const tScore = memoryTeamScores[idx] || 0;
                      const showPopup = teamScorePopup && teamScorePopup.teamIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            if (memoryNumTeams >= 2) {
                              playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                              setMemoryActiveTeamIdx(idx);
                            }
                          }}
                          className={`relative rounded-[1.35rem] px-3.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 text-left transition-all duration-300 cursor-pointer border-[3px] ${
                            isTurn
                              ? `bg-gradient-to-r ${tStyle.activeBg} border-amber-300 ring-4 ring-amber-300/50 shadow-[0_12px_28px_rgba(251,191,36,0.45)] -translate-y-0.5 scale-[1.01]`
                              : 'bg-slate-950/75 border-white/20 hover:border-white/40 opacity-85 hover:opacity-100 shadow-lg'
                          }`}
                        >
                          {showPopup && (
                            <span
                              key={teamScorePopup.key}
                              className="animate-score-pop pointer-events-none absolute -top-3 left-1/2 z-30 px-3 py-0.5 rounded-full bg-amber-300 text-slate-950 font-black text-base sm:text-lg shadow-[0_6px_18px_rgba(251,191,36,0.8)] border-2 border-white"
                            >
                              +1
                            </span>
                          )}

                          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                            <CuteHamsterAvatar
                              avatarId={memoryTeamAvatars[idx] || idx + 1}
                              className="w-11 h-11 sm:w-13 sm:h-13 shrink-0"
                            />
                            <span className="font-black text-sm sm:text-lg lg:text-xl text-white truncate drop-shadow-sm">
                              {tName}
                            </span>
                          </div>

                          <div
                            className={`px-3 sm:px-3.5 py-1 rounded-2xl shrink-0 min-w-[2.9rem] sm:min-w-[3.4rem] flex items-center justify-center border-2 ${
                              isTurn
                                ? 'bg-black/25 border-amber-200/70 text-amber-200'
                                : 'bg-white/10 border-white/15 text-amber-300'
                            }`}
                          >
                            <span className="text-2xl sm:text-3xl font-black tabular-nums leading-none drop-shadow-md">
                              {tScore}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* INTERACTIVE 3D MEMORY CARDS OR CLEAN VICTORY MODAL */}
                {isGameFinished ? (
                  <div className="flex-1 flex items-center justify-center min-h-0 py-2">
                    <div className="relative max-w-xl w-full rounded-[2.25rem] bg-gradient-to-br from-[#130d2e]/95 via-[#1c1145]/95 to-[#2c1254]/95 border-4 border-b-[10px] border-amber-400 p-6 sm:p-7 text-center text-white shadow-[0_32px_90px_rgba(0,0,0,0.82)] backdrop-blur-md space-y-5 animate-deal-stage overflow-hidden">
                      {/* Exit Button (Top-Right Corner) */}
                      <button
                        type="button"
                        onClick={() => {
                          playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                          setScreen('memory-lobby');
                        }}
                        title="Exit to Lobby"
                        aria-label="Exit"
                        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-rose-500 text-white border border-white/25 flex items-center justify-center transition cursor-pointer shadow-md"
                      >
                        <X size={20} strokeWidth={2.8} />
                      </button>

                      {/* Champion Header */}
                      <div className="flex flex-col items-center gap-2.5 pt-1">
                        <div className="flex items-center justify-center gap-3">
                          {winningTeams.slice(0, 3).map((wt) => (
                            <div
                              key={wt.idx}
                              className="p-1 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 shadow-[0_0_28px_rgba(251,191,36,0.6)]"
                            >
                              <CuteHamsterAvatar
                                avatarId={wt.avatarId}
                                className="w-16 h-16 sm:w-20 sm:h-20"
                              />
                            </div>
                          ))}
                        </div>
                        <h3 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-emerald-200 bg-clip-text text-transparent flex items-center justify-center gap-2">
                          <Crown size={30} className="text-amber-300 shrink-0" />
                          <span>
                            {memoryNumTeams === 1
                              ? memoryTimeUp && !allCleared
                                ? "Time's Up!"
                                : 'Round Complete!'
                              : isTie
                              ? `Tie! ${winningTeams.map((w) => w.name).join(' & ')}`
                              : `${winningTeams[0]?.name} Wins!`}
                          </span>
                        </h3>
                      </div>

                      {/* Clean Ranked Score Cards */}
                      <div
                        className={`grid gap-2.5 text-left ${
                          rankedTeams.length === 1
                            ? 'grid-cols-1 max-w-xs mx-auto'
                            : 'grid-cols-1 sm:grid-cols-2'
                        }`}
                      >
                        {rankedTeams.map((team, rankIdx) => (
                          <div
                            key={team.idx}
                            className={`rounded-2xl px-4 py-2.5 border-2 flex items-center justify-between gap-3 ${
                              rankIdx === 0
                                ? 'bg-amber-400/20 border-amber-300/80 shadow-[0_6px_20px_rgba(251,191,36,0.2)]'
                                : 'bg-white/10 border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-7 h-7 rounded-xl bg-black/40 font-black text-xs flex items-center justify-center tabular-nums shrink-0 text-amber-200">
                                #{rankIdx + 1}
                              </span>
                              <CuteHamsterAvatar avatarId={team.avatarId} className="w-11 h-11 shrink-0" />
                              <span className="font-black text-base text-white truncate">
                                {team.name}
                              </span>
                            </div>
                            <span className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums shrink-0">
                              {team.score}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* STRICTLY TWO PRIMARY ACTION BUTTONS: CONTINUE (KEEP SCORES) & RESTART (RESET TO 0) */}
                      <div className="grid grid-cols-2 gap-3.5 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                            initBoardForMode(boardRound + 1, undefined, memoryQuestionLimit, false);
                            memoryMusicRef.current?.play();
                          }}
                          title="Next round keeping current team scores"
                          className="py-3.5 px-5 rounded-2xl bg-gradient-to-b from-emerald-400 via-emerald-500 to-teal-600 hover:brightness-110 text-white font-black text-base sm:text-lg border-2 border-emerald-200 border-b-[5px] border-b-emerald-800 active:translate-y-0.5 shadow-[0_12px_28px_rgba(16,185,129,0.45)] transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Play size={20} className="fill-current" />
                          <span>Continue</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                            initBoardForMode(0, undefined, memoryQuestionLimit, true);
                            memoryMusicRef.current?.play();
                          }}
                          title="Reset all scores to 0 and restart"
                          className="py-3.5 px-5 rounded-2xl bg-gradient-to-b from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-white font-black text-base sm:text-lg border-2 border-amber-200 border-b-[5px] border-b-rose-800 active:translate-y-0.5 shadow-[0_12px_28px_rgba(245,158,11,0.45)] transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw size={19} strokeWidth={2.8} />
                          <span>Restart</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`flex-1 min-h-0 grid auto-rows-fr gap-2.5 sm:gap-3 ${tileGridColsClass}`}>
                    {boardTiles.map((tile, tileIdx) => {
                      const palette = CARD_PALETTES[tile.paletteIdx % CARD_PALETTES.length];
                      const isSelected = selectedTileIds.includes(tile.uid);
                      const isMismatch = mismatchTileIds.includes(tile.uid);
                      const isFaceUp = tile.matched || isSelected || isMemoryPeeking;
                      const isJustMatched = justMatchedPairId === tile.pairId;
                      const matchedAvatarId =
                        tile.matchedByTeam !== undefined
                          ? memoryTeamAvatars[tile.matchedByTeam] || tile.matchedByTeam + 1
                          : null;

                      return (
                        <div
                          key={tile.uid}
                          onClick={() => handleBoardTileClick(tile.uid)}
                          className={`relative w-full h-full min-h-0 fc-perspective-stage cursor-pointer select-none group ${
                            isMismatch
                              ? 'animate-mismatch-shake'
                              : isJustMatched
                              ? 'animate-card-match-pop'
                              : ''
                          }`}
                        >
                          <div
                            className={`relative w-full h-full rounded-[1.75rem] fc-flip-container transition-transform duration-500 ${
                              !isFaceUp ? 'fc-flipped-true' : 'fc-flipped-false'
                            }`}
                          >
                            {/* CLEAN FACE-UP CARD (NO UNNECESSARY HEADER WORDS) */}
                            <div
                              className={`absolute inset-0 rounded-[1.75rem] bg-white border-4 border-b-[9px] flex items-center justify-center overflow-hidden fc-card-face-front transition-all p-2.5 sm:p-3 ${
                                tile.matched
                                  ? 'border-emerald-400 border-b-emerald-600 ring-4 ring-emerald-400/45 shadow-[0_14px_34px_rgba(16,185,129,0.45)] bg-emerald-50/40'
                                  : isMismatch
                                  ? 'border-rose-500 border-b-rose-700 ring-4 ring-rose-500/75 bg-rose-50'
                                  : isSelected
                                  ? 'border-amber-400 border-b-amber-600 ring-4 ring-amber-300 shadow-[0_18px_42px_rgba(245,158,11,0.65)] scale-[1.02]'
                                  : 'border-indigo-300 border-b-indigo-500 shadow-xl'
                              }`}
                            >
                              {isJustMatched && (
                                <div className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-amber-200/80 to-transparent z-30 animate-card-shine" />
                              )}

                              {tile.matched && (
                                <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1">
                                  {memoryNumTeams >= 2 && matchedAvatarId !== null ? (
                                    <div className="relative">
                                      <CuteHamsterAvatar
                                        avatarId={matchedAvatarId}
                                        className="w-8 h-8 sm:w-9 sm:h-9 shadow-md"
                                      />
                                      <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center">
                                        <Check size={9} strokeWidth={4} className="text-white" />
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="w-7 h-7 rounded-full bg-emerald-500 border-2 border-white shadow-md flex items-center justify-center">
                                      <Check size={14} strokeWidth={3.5} className="text-white" />
                                    </span>
                                  )}
                                </div>
                              )}

                              <div
                                className={`w-full h-full rounded-[1.2rem] border-2 ${
                                  tile.matched
                                    ? 'border-emerald-200 bg-white/95'
                                    : palette.innerBorder + ' bg-white'
                                } flex items-center justify-center overflow-hidden`}
                              >
                                {renderTileContentHTML(tile.text, tile.media, false)}
                              </div>
                            </div>

                            {/* GLOSSY EMBOSSED FACE-DOWN NUMBERED CARD BACK */}
                            <div className="absolute inset-0 rounded-[1.75rem] bg-gradient-to-br from-indigo-500 via-violet-700 to-purple-900 border-4 border-b-[9px] border-amber-300/95 border-b-amber-500/95 shadow-[0_14px_30px_rgba(30,27,75,0.58)] flex items-center justify-center p-2.5 fc-card-face-back group-hover:-translate-y-1.5 group-hover:brightness-110 group-hover:shadow-[0_20px_40px_rgba(139,92,246,0.6)] transition-all">
                              <div className="w-full h-full rounded-[1.2rem] border-2 border-amber-200/65 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.28),transparent_58%)] flex flex-col items-center justify-center relative overflow-hidden">
                                <span className="absolute top-2.5 left-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                                <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                                <span className="absolute bottom-2.5 left-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />
                                <span className="absolute bottom-2.5 right-2.5 w-2.5 h-2.5 rotate-45 bg-amber-300/80 rounded-[2px]" />

                                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-[3px] border-white shadow-[0_5px_0_rgba(120,53,15,0.65),0_8px_18px_rgba(0,0,0,0.45)] flex items-center justify-center group-hover:scale-110 transition-transform">
                                  <span className="text-2xl sm:text-3xl font-black text-slate-950 tabular-nums drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
                                    {tileIdx + 1}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ========================================================= */}
          {/* MODE 3 (REDESIGNED): WHAT'S MISSING? FULL-SCREEN STAGE    */}
          {/* ========================================================= */}
          {playMode === 'whats-missing' && (
            <WhatsMissingStage
              key={`wm_${gameSessionSeed}`}
              cards={sessionGameCards.length >= 2 ? sessionGameCards : normalizedGameCards}
              fullDeckCards={normalizedGameCards}
              initialTotalRounds={whatsMissingRounds}
              topic={topic}
              teams={classroomTeams.map((t, idx): WhatsMissingTeam => ({
                idx,
                id: t.id,
                name: t.name,
                score: t.score,
                avatarId: memoryTeamAvatars[idx] || idx + 1,
              }))}
              activeTeamIndex={memoryActiveTeamIdx}
              theme={theme}
              themeStageNode={themeObj.stageSvg}
              soundEnabled={soundEnabled}
              soundVolume={soundVolume}
              onChangeTheme={(nextTheme) => setTheme(nextTheme)}
              onSelectTeam={(idx) => {
                if (memoryNumTeams >= 2) {
                  playMysterySound('select');
                  setMemoryActiveTeamIdx(idx);
                }
              }}
              onAwardTeam={(teamIdx, points, label) => {
                handleAwardClassroomTeam(teamIdx, points, label, true);
              }}
              onNextTurn={handleNextClassroomTurn}
              onResetScores={handleResetClassroomScores}
              onBackToLobby={() => {
                playMysterySound('select');
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setLobbyInitialStep('teams');
                setScreen('memory-lobby');
              }}
              onSwitchMode={switchPlayMode}
              onSpeakText={speakClassroomText}
              onChangeSoundVolume={handleChangeSoundVolume}
              onToggleSoundMute={handleToggleSoundMute}
              onTriggerConfetti={triggerConfetti}
              forceShowResults={memoryTimeUp}
              onClearForceResults={() => {
                setMemoryTimeUp(false);
                setShowClassroomPodium(false);
              }}
            />
          )}

          {/* ========================================================= */}
          {/* MODE 4 (REDESIGNED): REVEAL & GUESS FULL-SCREEN STAGE     */}
          {/* ========================================================= */}
          {playMode === 'reveal-guess' && (
            <RevealGuessStage
              key={`rg_${gameSessionSeed}`}
              cards={sessionGameCards.length >= 1 ? sessionGameCards : normalizedGameCards}
              initialTotalRounds={revealGuessRounds}
              topic={topic}
              teams={classroomTeams.map((t, idx): WhatsMissingTeam => ({
                idx,
                id: t.id,
                name: t.name,
                score: t.score,
                avatarId: memoryTeamAvatars[idx] || idx + 1,
              }))}
              activeTeamIndex={memoryActiveTeamIdx}
              theme={theme}
              themeStageNode={themeObj.stageSvg}
              soundEnabled={soundEnabled}
              soundVolume={soundVolume}
              onChangeTheme={(nextTheme) => setTheme(nextTheme)}
              onSelectTeam={(idx) => {
                if (memoryNumTeams >= 2) {
                  playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                  setMemoryActiveTeamIdx(idx);
                }
              }}
              onAwardTeam={(teamIdx, points, label) => {
                handleAwardClassroomTeam(teamIdx, points, label, true);
              }}
              onNextTurn={handleNextClassroomTurn}
              onResetScores={handleResetClassroomScores}
              onBackToLobby={() => {
                playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setLobbyInitialStep('teams');
                setScreen('memory-lobby');
              }}
              onSwitchMode={switchPlayMode}
              onSpeakText={speakClassroomText}
              onPlaySfx={(type) => {
                if (type === 'mismatch') playSoundFx('wrong');
                else playSoundFx(type);
              }}
              onChangeSoundVolume={handleChangeSoundVolume}
              onToggleSoundMute={handleToggleSoundMute}
              onTriggerConfetti={triggerConfetti}
              forceShowResults={memoryTimeUp}
              onClearForceResults={() => {
                setMemoryTimeUp(false);
                setShowClassroomPodium(false);
              }}
            />
          )}

          {/* ========================================================= */}
          {/* MODE 5: GUESS THE ZOOMED IMAGE (1000x -> 1x MACRO STAGE)  */}
          {/* ========================================================= */}
          {playMode === 'zoom-guess' && (
            <ZoomGuessStage
              key={`zg_${gameSessionSeed}`}
              cards={sessionGameCards.length >= 1 ? sessionGameCards : normalizedGameCards}
              initialTotalRounds={zoomGuessRounds}
              topic={topic}
              teams={classroomTeams.map((t, idx): WhatsMissingTeam => ({
                idx,
                id: t.id,
                name: t.name,
                score: t.score,
                avatarId: memoryTeamAvatars[idx] || idx + 1,
              }))}
              activeTeamIndex={memoryActiveTeamIdx}
              theme={theme}
              themeStageNode={themeObj.stageSvg}
              soundEnabled={soundEnabled}
              soundVolume={soundVolume}
              onChangeTheme={(nextTheme) => setTheme(nextTheme)}
              onSelectTeam={(idx) => {
                if (memoryNumTeams >= 2) {
                  playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                  setMemoryActiveTeamIdx(idx);
                }
              }}
              onAwardTeam={(teamIdx, points, label) => {
                handleAwardClassroomTeam(teamIdx, points, label, true);
              }}
              onNextTurn={handleNextClassroomTurn}
              onResetScores={handleResetClassroomScores}
              onBackToLobby={() => {
                playWhatsMissingSfx('tap', soundEnabledRef.current, soundVolumeRef.current);
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                }
                setLobbyInitialStep('teams');
                setScreen('memory-lobby');
              }}
              onSwitchMode={switchPlayMode}
              onSpeakText={speakClassroomText}
              onPlaySfx={(type) => {
                if (type === 'mismatch') playSoundFx('wrong');
                else playSoundFx(type);
              }}
              onChangeSoundVolume={handleChangeSoundVolume}
              onToggleSoundMute={handleToggleSoundMute}
              onTriggerConfetti={triggerConfetti}
              forceShowResults={memoryTimeUp}
              onClearForceResults={() => {
                setMemoryTimeUp(false);
                setShowClassroomPodium(false);
              }}
            />
          )}

          {/* ========================================================= */}
          {/* MODES 6–9: MEMORY-GRID-STYLED SMART BOARD CLASSROOM GAMES */}
          {/* ========================================================= */}
          {playMode !== 'flip' && playMode !== 'memory' && playMode !== 'whats-missing' && playMode !== 'reveal-guess' && playMode !== 'zoom-guess' && (() => {
            const isSessionOverlayOpen = memoryTimeUp || showClassroomPodium;

            const rankedTeams = Array.from({ length: memoryNumTeams }, (_, idx) => ({
              idx,
              name:
                memoryTeamNames[idx] ||
                (memoryNumTeams === 1 ? 'Player 1' : `Team ${idx + 1}`),
              avatarId: memoryTeamAvatars[idx] || idx + 1,
              score: memoryTeamScores[idx] || 0,
              style: MEMORY_TEAM_THEMES[idx % MEMORY_TEAM_THEMES.length],
            })).sort((a, b) => b.score - a.score);

            const topScore = rankedTeams[0]?.score ?? 0;
            const winningTeams = rankedTeams.filter((t) => t.score === topScore);
            const isTie = memoryNumTeams >= 2 && winningTeams.length > 1;

            const teamGridColsClass =
              memoryNumTeams === 1
                ? 'grid-cols-1 max-w-sm mx-auto w-full'
                : memoryNumTeams === 2
                ? 'grid-cols-2 max-w-3xl mx-auto w-full'
                : memoryNumTeams === 3
                ? 'grid-cols-3 max-w-5xl mx-auto w-full'
                : memoryNumTeams === 4
                ? 'grid-cols-2 sm:grid-cols-4 w-full'
                : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 w-full';

            const sharedProps: FlashcardGameSharedProps = {
              cards: sessionGameCards,
              cardSides,
              teams: classroomTeams,
              activeTeamIndex: memoryActiveTeamIdx,
              onSelectTeam: (idx) => {
                if (memoryNumTeams >= 2) {
                  playMysterySound('select');
                  setMemoryActiveTeamIdx(idx);
                }
              },
              onAwardTeam: handleAwardClassroomTeam,
              onNextTurn: handleNextClassroomTurn,
              onResetTeamScores: handleResetClassroomScores,
              onSpeakText: speakClassroomText,
              onPlaySfx: (type) => {
                if (type === 'mismatch') playSoundFx('wrong');
                else playSoundFx(type);
              },
              onTriggerConfetti: triggerConfetti,
              onShowPodium: () => {
                playSoundFx('victory');
                triggerConfetti('win');
                setShowClassroomPodium(true);
              },
              onSwitchMode: switchPlayMode,
            };

            return (
              <div className="relative z-10 flex-1 flex flex-col min-h-0 overflow-hidden gap-3 pt-1">
                {/* IDENTICAL MEMORY-GRID BIG HAMSTER-AVATAR TEAM SCOREBOARD */}
                {!isSessionOverlayOpen && (
                  <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-10 shrink-0">
                    <div className={`grid gap-3 sm:gap-4 ${teamGridColsClass}`}>
                      {Array.from({ length: memoryNumTeams }).map((_, idx) => {
                        const tStyle = MEMORY_TEAM_THEMES[idx % MEMORY_TEAM_THEMES.length];
                        const isTurn = memoryNumTeams === 1 || idx === memoryActiveTeamIdx;
                        const tName =
                          memoryTeamNames[idx] ||
                          (memoryNumTeams === 1 ? 'Player 1' : `Team ${idx + 1}`);
                        const tScore = memoryTeamScores[idx] || 0;
                        const showPopup = teamScorePopup && teamScorePopup.teamIdx === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              if (memoryNumTeams >= 2) {
                                playMysterySound('select');
                                setMemoryActiveTeamIdx(idx);
                              }
                            }}
                            className={`relative rounded-[1.5rem] px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-3 text-left transition-all duration-300 cursor-pointer border-[3px] ${
                              isTurn
                                ? `bg-gradient-to-r ${tStyle.activeBg} border-amber-300 ring-4 ring-amber-300/50 shadow-[0_14px_34px_rgba(251,191,36,0.45)] -translate-y-0.5 scale-[1.02]`
                                : 'bg-slate-950/75 border-white/20 hover:border-white/40 opacity-85 hover:opacity-100 shadow-lg'
                            }`}
                          >
                            {showPopup && (
                              <span
                                key={teamScorePopup.key}
                                className="animate-score-pop pointer-events-none absolute -top-3 left-1/2 z-30 px-3 py-0.5 rounded-full bg-amber-300 text-slate-950 font-black text-base sm:text-lg shadow-[0_6px_18px_rgba(251,191,36,0.8)] border-2 border-white"
                              >
                                +{teamScorePopup.points ?? 1}
                              </span>
                            )}

                            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                              <CuteHamsterAvatar
                                avatarId={memoryTeamAvatars[idx] || idx + 1}
                                className="w-13 h-13 sm:w-16 sm:h-16 shrink-0"
                              />
                              <span className="font-black text-base sm:text-xl lg:text-2xl text-white truncate drop-shadow-sm">
                                {tName}
                              </span>
                            </div>

                            <div
                              className={`px-3.5 sm:px-4 py-1.5 rounded-2xl shrink-0 min-w-[3.2rem] sm:min-w-[3.8rem] flex items-center justify-center border-2 ${
                                isTurn
                                  ? 'bg-black/25 border-amber-200/70 text-amber-200'
                                  : 'bg-white/10 border-white/15 text-amber-300'
                              }`}
                            >
                              <span className="text-3xl sm:text-4xl font-black tabular-nums leading-none drop-shadow-md">
                                {tScore}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ACTIVE GAME ARENA OR IDENTICAL MEMORY-GRID VICTORY / TIME'S UP MODAL */}
                {isSessionOverlayOpen ? (
                  <div className="flex-1 flex items-center justify-center min-h-0 px-4 py-2">
                    <div className="relative max-w-xl w-full rounded-[2.25rem] bg-gradient-to-br from-[#130d2e]/95 via-[#1c1145]/95 to-[#2c1254]/95 border-4 border-b-[10px] border-amber-400 p-6 sm:p-7 text-center text-white shadow-[0_32px_90px_rgba(0,0,0,0.82)] backdrop-blur-md space-y-5 animate-deal-stage overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          playMysterySound('select');
                          setShowClassroomPodium(false);
                          setMemoryTimeUp(false);
                          setScreen('memory-lobby');
                        }}
                        title="Exit to Lobby"
                        aria-label="Exit"
                        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-rose-500 text-white border border-white/25 flex items-center justify-center transition cursor-pointer shadow-md"
                      >
                        <X size={20} strokeWidth={2.8} />
                      </button>

                      <div className="flex flex-col items-center gap-2.5 pt-1">
                        <div className="flex items-center justify-center gap-3">
                          {winningTeams.slice(0, 3).map((wt) => (
                            <div
                              key={wt.idx}
                              className="p-1 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 shadow-[0_0_28px_rgba(251,191,36,0.6)]"
                            >
                              <CuteHamsterAvatar
                                avatarId={wt.avatarId}
                                className="w-16 h-16 sm:w-20 sm:h-20"
                              />
                            </div>
                          ))}
                        </div>
                        <h3 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-emerald-200 bg-clip-text text-transparent flex items-center justify-center gap-2">
                          <Crown size={30} className="text-amber-300 shrink-0" />
                          <span>
                            {memoryTimeUp && topScore === 0
                              ? "Time's Up!"
                              : memoryNumTeams === 1
                              ? memoryTimeUp
                                ? "Time's Up!"
                                : 'Round Complete!'
                              : isTie
                              ? `Tie! ${winningTeams.map((w) => w.name).join(' & ')}`
                              : `${winningTeams[0]?.name} Wins!`}
                          </span>
                        </h3>
                      </div>

                      <div
                        className={`grid gap-2.5 text-left ${
                          rankedTeams.length === 1
                            ? 'grid-cols-1 max-w-xs mx-auto'
                            : 'grid-cols-1 sm:grid-cols-2'
                        }`}
                      >
                        {rankedTeams.map((team, rankIdx) => (
                          <div
                            key={team.idx}
                            className={`rounded-2xl px-4 py-2.5 border-2 flex items-center justify-between gap-3 ${
                              rankIdx === 0
                                ? 'bg-amber-400/20 border-amber-300/80 shadow-[0_6px_20px_rgba(251,191,36,0.2)]'
                                : 'bg-white/10 border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-7 h-7 rounded-xl bg-black/40 font-black text-xs flex items-center justify-center tabular-nums shrink-0 text-amber-200">
                                #{rankIdx + 1}
                              </span>
                              <CuteHamsterAvatar avatarId={team.avatarId} className="w-11 h-11 shrink-0" />
                              <span className="font-black text-base text-white truncate">
                                {team.name}
                              </span>
                            </div>
                            <span className="text-2xl sm:text-3xl font-black text-amber-300 tabular-nums shrink-0">
                              {team.score}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-3.5 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            playMysterySound('select');
                            handleContinueClassroomSession();
                          }}
                          title="Next round keeping current team scores"
                          className="py-3.5 px-5 rounded-2xl bg-gradient-to-b from-emerald-400 via-emerald-500 to-teal-600 hover:brightness-110 text-white font-black text-base sm:text-lg border-2 border-emerald-200 border-b-[5px] border-b-emerald-800 active:translate-y-0.5 shadow-[0_12px_28px_rgba(16,185,129,0.45)] transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Play size={20} className="fill-current" />
                          <span>Continue</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playMysterySound('select');
                            handleResetClassroomScores();
                          }}
                          title="Reset all scores to 0 and restart"
                          className="py-3.5 px-5 rounded-2xl bg-gradient-to-b from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-white font-black text-base sm:text-lg border-2 border-amber-200 border-b-[5px] border-b-rose-800 active:translate-y-0.5 shadow-[0_12px_28px_rgba(245,158,11,0.45)] transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw size={19} strokeWidth={2.8} />
                          <span>Restart</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <React.Fragment key={`${playMode}_${gameSessionSeed}`}>
                    {playMode === 'listening-tap' && <ListeningTapGame {...sharedProps} />}
                    {playMode === 'speed-match' && <SpeedMatchGame {...sharedProps} />}
                    {playMode === 'spin-wheel' && <SpinWheelGame {...sharedProps} />}
                    {playMode === 'spelling-scramble' && <SpellingScrambleGame {...sharedProps} />}
                  </React.Fragment>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: MEDIA PICKER MODAL                               */}
      {/* ========================================================= */}
      <MediaPickerModal
        isOpen={Boolean(activeMediaTarget)}
        onClose={() => setActiveMediaTarget(null)}
        initialQuery={activeMediaTarget?.query || ''}
        onSelect={(url) => {
          if (!activeMediaTarget) return;
          const { cardIndex, side } = activeMediaTarget;
          const field = side === 'front' ? 'frontMedia' : 'backMedia';
          updateCard(cardIndex, field, url);
          setActiveMediaTarget(null);
          showToast('Media added to card!');
        }}
      />

      {/* ========================================================= */}
      {/* MODAL 2: BULK PASTE MODAL                                 */}
      {/* ========================================================= */}
      {showBulkPasteModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            setShowBulkPasteModal(false);
            setBulkText('');
          }}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <ClipboardList size={20} />
                </div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  Bulk Paste Flashcards
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowBulkPasteModal(false);
                  setBulkText('');
                }}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"apples\nbananas\noranges\ngrapes"}
              className="w-full p-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:border-blue-500 outline-none font-mono text-sm text-slate-800 dark:text-white"
            />

            {bulkText.trim() && (
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300 px-1">
                Found <span className="text-blue-600 dark:text-blue-400">{parseBulkCards(bulkText).length}</span> cards.
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleApplyBulkPaste('replace')}
                disabled={!bulkText.trim()}
                className="flex-1 py-3 rounded-xl font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors cursor-pointer disabled:opacity-50"
              >
                Replace All
              </button>
              <button
                type="button"
                onClick={() => handleApplyBulkPaste('append')}
                disabled={!bulkText.trim()}
                className="flex-1 py-3 rounded-xl font-bold text-white bg-blue-600 hover:bg-blue-500 transition-colors shadow-lg shadow-blue-500/30 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus size={18} />
                <span>Add</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: NEW FOLDER MODAL                                 */}
      {/* ========================================================= */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <FolderPlus size={20} className="text-amber-500" />
              <span>Create New Library Folder</span>
            </h3>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. IELTS Speaking Vocabulary"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowNewFolderModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!newFolderName.trim()) return;
                  const name = newFolderName.trim();
                  setNewFolderName('');
                  setShowNewFolderModal(false);
                  const created = await createUnifiedFolder(db, user?.uid, name);
                  setFolders((prev) => mergeAllFolders([created], prev));
                  setFolderId(created.id);
                  showToast(`Folder "${name}" created!`);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
              >
                Create Folder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: SPOTLIGHT CINEMA ZOOM FOR CLASSROOM PROJECTOR    */}
      {/* ========================================================= */}
      {showSpotlightModal && currentCard && (() => {
        const spotlightFaces = resolveFlipCardFaces(currentCard, flipDisplayMode, cardSides);
        const activeFace =
          effectiveFlipTwoSided && isCurrentFlipped ? spotlightFaces.back : spotlightFaces.front;
        return (
          <div
            onClick={() => setShowSpotlightModal(false)}
            className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-[2.5rem] max-w-6xl w-full h-[80vh] p-8 sm:p-14 shadow-2xl border-8 border-indigo-400 flex flex-col justify-between overflow-hidden"
            >
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <span className="px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-indigo-100 text-indigo-700">
                  Classroom Spotlight Zoom • {activeFace.badge}
                </span>
                <button
                  onClick={() => setShowSpotlightModal(false)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="flex-1 min-h-0 my-4 flex items-center justify-center">
                {renderCardContentHTML(
                  activeFace.text,
                  activeFace.media,
                  effectiveFlipTwoSided && isCurrentFlipped ? 'back' : 'front',
                  {
                    forceTextOnly: activeFace.forceTextOnly,
                    forceMediaOnly: activeFace.forceMediaOnly,
                    emptyFallback: activeFace.emptyFallback,
                  }
                )}
              </div>
              <div className="text-center text-xs text-slate-400">
                Click anywhere outside or press Escape to close zoom
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================= */}
      {/* MODAL 6: SELECT GAME STAGE THEME & PLAY MODE POPUP        */}
      {/* ========================================================= */}
      {showPlayThemeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-800 rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700">
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Palette size={24} className="text-purple-600" />
                <span>Play Mode &amp; Theme</span>
              </h3>
              <button
                onClick={() => setShowPlayThemeModal(false)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Interactive Play Modes Selector (All 8 Flashcard Classroom Modes) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {FLASHCARD_GAME_MODES.map((m) => {
                const active = playMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPlayMode(m.id)}
                    className={`group rounded-2xl border-2 border-b-4 overflow-hidden text-left transition-all cursor-pointer flex flex-col bg-white dark:bg-slate-800 ${
                      active
                        ? `${m.borderActive} ring-4 shadow-lg -translate-y-0.5`
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className={`relative w-full aspect-[4/3] overflow-hidden bg-gradient-to-br ${m.fallbackGrad}`}>
                      <img
                        src={m.image}
                        alt={m.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {active && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md border-2 border-white">
                          <Check size={13} strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <div className="px-3 py-2 flex flex-col">
                      <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                        {m.title}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                        {m.subtitle}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Themes Grid (5 Themes) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {Object.values(THEMES).map((t) => {
                const isSelected = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    className={`group relative rounded-2xl p-3.5 text-left transition-all border-2 overflow-hidden cursor-pointer ${
                      isSelected
                        ? 'border-purple-600 ring-4 ring-purple-500/20 bg-purple-50/60 dark:bg-purple-950/30 shadow-md'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-slate-800/80'
                    }`}
                  >
                    <div
                      className={`h-20 w-full rounded-xl mb-3 flex items-center justify-center relative overflow-hidden shadow-inner ${t.previewBgClass}`}
                    >
                      <div className="scale-[0.5] opacity-90 text-white">{t.emblemSvg}</div>
                      {isSelected && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white text-purple-600 flex items-center justify-center shadow font-black">
                          <Check size={14} strokeWidth={3} />
                        </span>
                      )}
                    </div>
                    <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center justify-between">
                      <span>{t.name}</span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                      {t.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Dealing Options Row */}
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl p-4 border border-slate-200 dark:border-slate-700/80 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={shuffleBeforeDeal}
                    onChange={(e) => setShuffleBeforeDeal(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Shuffle cards before dealing</span>
                </label>
                {playMode === 'flip' && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                    Classic Flip Front &amp; Back View:
                  </span>
                )}
              </div>

              {playMode === 'flip' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {FLIP_DISPLAY_MODE_OPTIONS.map((opt) => {
                    const selected = flipDisplayMode === opt.id;
                    const disabled = opt.id === 'back-first' && cardSides === 1;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setFlipDisplayMode(opt.id)}
                        className={`px-3 py-2 rounded-xl border text-left transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          selected
                            ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                        }`}
                      >
                        <div className="text-xs font-extrabold flex items-center justify-between gap-1">
                          <span>{opt.label}</span>
                          {selected && <Check size={13} strokeWidth={3} />}
                        </div>
                        <div
                          className={`text-[10px] font-semibold mt-0.5 leading-snug ${
                            selected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {opt.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPlayThemeModal(false)}
                className="px-5 py-2.5 rounded-xl text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleStartPlay(shuffleBeforeDeal, playMode)}
                className="px-7 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-500/30 transition transform active:scale-95 flex items-center gap-2 cursor-pointer"
              >
                <Play size={18} className="fill-current" />
                <span>Enter Card Stage &amp; Play</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 7: PUBLISH CONFIRMATION MODAL (COMMUNITY / PRIVATE) */}
      {/* ========================================================= */}
      {showPublishModal && (
        <div 
          className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowPublishModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md p-8 shadow-2xl border border-slate-100 dark:border-slate-700 flex flex-col items-center text-center transform scale-100 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 rounded-2xl bg-blue-500/10 dark:bg-blue-950/40 text-blue-500 dark:text-blue-400 flex items-center justify-center mb-4">
              <BookOpen size={32} />
            </div>
            <h3 className="text-2xl font-black text-slate-800 dark:text-white mb-2">Publish Game?</h3>
            <p className="text-slate-600 dark:text-slate-300 mb-8 font-medium text-sm leading-relaxed">
              Would you like to publish this flashcard deck to the Community so other teachers can discover and use it?
            </p>
            <div className="flex flex-col gap-3 w-full">
              <button
                onClick={() => confirmSave(true)}
                disabled={isSaving}
                className="w-full py-3.5 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-blue-500/30 hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer text-base flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>Yes, Publish (Public)</span>
              </button>
              <button
                onClick={() => confirmSave(false)}
                disabled={isSaving}
                className="w-full py-3.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors cursor-pointer text-base disabled:opacity-50"
              >
                <span>No, Keep Private</span>
              </button>
              <button
                onClick={() => setShowPublishModal(false)}
                disabled={isSaving}
                className="w-full py-2 mt-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-sm transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
