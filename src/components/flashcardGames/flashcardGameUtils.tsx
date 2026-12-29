import React, { useState } from 'react';
import {
  Users,
  Plus,
  Minus,
  Trophy,
  RotateCcw,
  Crown,
  Check,
  Edit3,
  Shuffle,
  X,
} from 'lucide-react';
import { parseOptionContent, getInstantCartoonPng } from '../../utils/mediaAndPresets';
import classicFlipModeImg from '../../assets/images/classic_flip_mode_1796449039950.jpg';
import memoryGridModeImg from '../../assets/images/memory_grid_mode_1796449041525.jpg';
import whatsMissingModeImg from '../../assets/images/flashcard_whats_missing_1797184503485.jpg';
import revealGuessModeImg from '../../assets/images/flashcard_reveal_guess_1797184506325.jpg';
import listeningTapModeImg from '../../assets/images/flashcard_listening_tap_1797184507290.jpg';
import speedMatchModeImg from '../../assets/images/flashcard_speed_match_1797184508348.jpg';
import spinWheelModeImg from '../../assets/images/flashcard_spin_wheel_1797184507684.jpg';
import spellingScrambleModeImg from '../../assets/images/flashcard_spelling_scramble_1797184508994.jpg';
import zoomGuessModeImg from '../../assets/images/flashcard_zoom_guess.jpg';
import crossBridgeModeImg from '../../assets/images/flashcard_cross_bridge_card.jpg';

export type FlashcardPlayMode =
  | 'flip'
  | 'memory'
  | 'whats-missing'
  | 'reveal-guess'
  | 'zoom-guess'
  | 'listening-tap'
  | 'speed-match'
  | 'spin-wheel'
  | 'spelling-scramble'
  | 'cross-the-bridge';

export interface FlashcardModeConfig {
  id: FlashcardPlayMode;
  title: string;
  shortTitle: string;
  subtitle: string;
  image: string;
  fallbackGrad: string;
  ringClass: string;
  footerBg: string;
  playBtn: string;
  activeTabBg: string;
  borderActive: string;
}

export const FLASHCARD_GAME_MODES: FlashcardModeConfig[] = [
  {
    id: 'flip',
    title: 'Classic Flip',
    shortTitle: 'Classic Flip',
    subtitle: '3D Card Flipping',
    image: classicFlipModeImg,
    fallbackGrad: 'from-emerald-500 via-teal-500 to-cyan-600',
    ringClass: 'border-emerald-300/80 shadow-[0_20px_50px_-14px_rgba(16,185,129,0.5)]',
    footerBg: 'bg-gradient-to-r from-emerald-600 to-teal-600',
    playBtn: 'bg-white text-emerald-700 group-hover:bg-emerald-50',
    activeTabBg: 'bg-gradient-to-r from-emerald-500 to-teal-500 shadow-[0_3px_0_#065f46]',
    borderActive: 'border-emerald-500 ring-emerald-500/25',
  },
  {
    id: 'memory',
    title: 'Memory Grid',
    shortTitle: 'Memory Grid',
    subtitle: 'Timed Pair Match',
    image: memoryGridModeImg,
    fallbackGrad: 'from-violet-600 via-purple-600 to-fuchsia-600',
    ringClass: 'border-violet-300/80 shadow-[0_20px_50px_-14px_rgba(139,92,246,0.5)]',
    footerBg: 'bg-gradient-to-r from-violet-600 to-fuchsia-600',
    playBtn: 'bg-white text-purple-700 group-hover:bg-purple-50',
    activeTabBg: 'bg-gradient-to-r from-violet-500 to-fuchsia-500 shadow-[0_3px_0_#581c87]',
    borderActive: 'border-violet-500 ring-violet-500/25',
  },
  {
    id: 'whats-missing',
    title: "What's Missing?",
    shortTitle: "What's Missing?",
    subtitle: 'Spot the Vanished Card',
    image: whatsMissingModeImg,
    fallbackGrad: 'from-amber-500 via-orange-500 to-rose-500',
    ringClass: 'border-amber-300/80 shadow-[0_20px_50px_-14px_rgba(245,158,11,0.5)]',
    footerBg: 'bg-gradient-to-r from-amber-600 to-orange-600',
    playBtn: 'bg-white text-amber-800 group-hover:bg-amber-50',
    activeTabBg: 'bg-gradient-to-r from-amber-500 to-orange-500 shadow-[0_3px_0_#92400e]',
    borderActive: 'border-amber-500 ring-amber-500/25',
  },
  {
    id: 'reveal-guess',
    title: 'Reveal & Guess',
    shortTitle: 'Reveal & Guess',
    subtitle: 'Peel Tiles or Spotlight',
    image: revealGuessModeImg,
    fallbackGrad: 'from-indigo-600 via-blue-600 to-cyan-500',
    ringClass: 'border-sky-300/80 shadow-[0_20px_50px_-14px_rgba(59,130,246,0.5)]',
    footerBg: 'bg-gradient-to-r from-indigo-600 to-blue-600',
    playBtn: 'bg-white text-indigo-700 group-hover:bg-indigo-50',
    activeTabBg: 'bg-gradient-to-r from-indigo-500 to-blue-500 shadow-[0_3px_0_#1e3a8a]',
    borderActive: 'border-indigo-500 ring-indigo-500/25',
  },
  {
    id: 'zoom-guess',
    title: 'Zoomed Image',
    shortTitle: 'Zoom Guess',
    subtitle: '1000x Macro Zoom Out',
    image: zoomGuessModeImg,
    fallbackGrad: 'from-fuchsia-600 via-purple-600 to-indigo-600',
    ringClass: 'border-fuchsia-300/80 shadow-[0_20px_50px_-14px_rgba(217,70,239,0.5)]',
    footerBg: 'bg-gradient-to-r from-fuchsia-600 to-purple-600',
    playBtn: 'bg-white text-fuchsia-700 group-hover:bg-fuchsia-50',
    activeTabBg: 'bg-gradient-to-r from-fuchsia-500 to-purple-600 shadow-[0_3px_0_#701a75]',
    borderActive: 'border-fuchsia-500 ring-fuchsia-500/25',
  },
  {
    id: 'listening-tap',
    title: 'Listening Tap',
    shortTitle: 'Listening Tap',
    subtitle: 'Hear Word & Tap Card',
    image: listeningTapModeImg,
    fallbackGrad: 'from-cyan-500 via-teal-500 to-emerald-600',
    ringClass: 'border-cyan-300/80 shadow-[0_20px_50px_-14px_rgba(6,182,212,0.5)]',
    footerBg: 'bg-gradient-to-r from-cyan-600 to-teal-600',
    playBtn: 'bg-white text-cyan-800 group-hover:bg-cyan-50',
    activeTabBg: 'bg-gradient-to-r from-cyan-500 to-teal-500 shadow-[0_3px_0_#155e75]',
    borderActive: 'border-cyan-500 ring-cyan-500/25',
  },
  {
    id: 'speed-match',
    title: 'Speed Match',
    shortTitle: 'Speed Match',
    subtitle: 'Connect Pairs Race',
    image: speedMatchModeImg,
    fallbackGrad: 'from-rose-500 via-pink-600 to-fuchsia-600',
    ringClass: 'border-rose-300/80 shadow-[0_20px_50px_-14px_rgba(244,63,94,0.5)]',
    footerBg: 'bg-gradient-to-r from-rose-600 to-pink-600',
    playBtn: 'bg-white text-rose-700 group-hover:bg-rose-50',
    activeTabBg: 'bg-gradient-to-r from-rose-500 to-pink-500 shadow-[0_3px_0_#881337]',
    borderActive: 'border-rose-500 ring-rose-500/25',
  },
  {
    id: 'spin-wheel',
    title: 'Spin the Wheel',
    shortTitle: 'Spin Wheel',
    subtitle: 'Classroom Prize Wheel',
    image: spinWheelModeImg,
    fallbackGrad: 'from-yellow-500 via-amber-500 to-red-500',
    ringClass: 'border-yellow-300/80 shadow-[0_20px_50px_-14px_rgba(234,179,8,0.5)]',
    footerBg: 'bg-gradient-to-r from-orange-600 to-rose-600',
    playBtn: 'bg-white text-orange-700 group-hover:bg-orange-50',
    activeTabBg: 'bg-gradient-to-r from-orange-500 to-rose-500 shadow-[0_3px_0_#9a3412]',
    borderActive: 'border-orange-500 ring-orange-500/25',
  },
  {
    id: 'spelling-scramble',
    title: 'Spelling Scramble',
    shortTitle: 'Spelling',
    subtitle: 'Unscramble Letter Tiles',
    image: spellingScrambleModeImg,
    fallbackGrad: 'from-lime-500 via-emerald-600 to-teal-600',
    ringClass: 'border-lime-300/80 shadow-[0_20px_50px_-14px_rgba(132,204,22,0.5)]',
    footerBg: 'bg-gradient-to-r from-emerald-600 to-green-600',
    playBtn: 'bg-white text-emerald-800 group-hover:bg-emerald-50',
    activeTabBg: 'bg-gradient-to-r from-lime-500 to-emerald-600 shadow-[0_3px_0_#14532d]',
    borderActive: 'border-lime-500 ring-lime-500/25',
  },
  {
    id: 'cross-the-bridge',
    title: 'Cross the Bridge',
    shortTitle: 'Cross Bridge',
    subtitle: 'Guess Letters to Cross',
    image: crossBridgeModeImg,
    fallbackGrad: 'from-sky-500 via-blue-500 to-emerald-500',
    ringClass: 'border-sky-300/80 shadow-[0_20px_50px_-14px_rgba(14,165,233,0.5)]',
    footerBg: 'bg-gradient-to-r from-sky-600 to-emerald-600',
    playBtn: 'bg-white text-sky-800 group-hover:bg-sky-50',
    activeTabBg: 'bg-gradient-to-r from-sky-500 to-emerald-500 shadow-[0_3px_0_#075985]',
    borderActive: 'border-sky-500 ring-sky-500/25',
  },
];

export const VALID_FLASHCARD_PLAY_MODES = new Set<FlashcardPlayMode>(
  FLASHCARD_GAME_MODES.map((m) => m.id)
);

export function parseFlashcardPlayMode(raw?: unknown): FlashcardPlayMode {
  if (typeof raw === 'string' && VALID_FLASHCARD_PLAY_MODES.has(raw as FlashcardPlayMode)) {
    return raw as FlashcardPlayMode;
  }
  return 'flip';
}

export interface RawFlashcardInput {
  id: string | number;
  frontText?: string;
  frontMedia?: string;
  backText?: string;
  backMedia?: string;
}

export interface NormalizedFlashcard {
  id: string;
  frontText: string;
  frontMedia: string;
  backText: string;
  backMedia: string;
  displayWord: string;
  clueText: string;
  displayMedia: string;
  speakText: string;
}

const SYNTHETIC_PLACEHOLDERS = new Set([
  'answer',
  'question',
  'option',
  'other option',
  'flashcard',
  'prompt',
]);

const TWEMOJI_PREFIX = 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/';

export function isValidMediaSrc(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('blob:')
  );
}

function cleanTextField(raw?: string): { text: string; media: string } {
  if (!raw || typeof raw !== 'string') return { text: '', media: '' };
  let working = raw.trim();
  let media = '';

  const tagMatch = working.match(/\[(?:media|img):([^\]]+)\]/i);
  if (tagMatch && tagMatch[1]) {
    if (isValidMediaSrc(tagMatch[1])) {
      media = tagMatch[1].trim();
    }
    working = working.replace(/\[(?:media|img):[^\]]+\]/gi, '').trim();
  }

  const parsed = parseOptionContent(working);
  if (parsed.imageUrl && isValidMediaSrc(parsed.imageUrl)) {
    media = parsed.imageUrl.trim();
  }

  const text = (parsed.text || '').trim();
  if (!media && isValidMediaSrc(working)) {
    media = working;
  }

  const cleanedText = SYNTHETIC_PLACEHOLDERS.has(text.toLowerCase()) ? '' : text;
  return { text: cleanedText, media };
}

function verifyMediaForWord(word: string, rawMedia: string): string {
  const cleanMedia = rawMedia.trim();
  if (!cleanMedia) return '';
  if (cleanMedia.startsWith(TWEMOJI_PREFIX) && word) {
    const exact = getInstantCartoonPng(word.toLowerCase());
    if (exact && exact !== cleanMedia) {
      return exact;
    }
  }
  return cleanMedia;
}

/**
 * Normalizes any 1-sided or 2-sided flashcard deck into consistent, verified game items
 * with strict per-side word/media pairing so front text never steals an unrelated back picture.
 */
export function normalizeFlashcardsForGames(
  cards: RawFlashcardInput[],
  cardSides: 1 | 2
): NormalizedFlashcard[] {
  const result: NormalizedFlashcard[] = [];

  cards.forEach((card, idx) => {
    const parsedFront = cleanTextField(card.frontText);
    const parsedBack = cardSides === 2 ? cleanTextField(card.backText) : { text: '', media: '' };

    const frontMediaRaw = (card.frontMedia || '').trim() || parsedFront.media;
    const backMediaRaw = cardSides === 2 ? (card.backMedia || '').trim() || parsedBack.media : '';

    const frontMedia = frontMediaRaw === '✨' ? '' : frontMediaRaw;
    const backMedia = backMediaRaw === '✨' ? '' : backMediaRaw;

    const frontText = parsedFront.text;
    const backText = parsedBack.text;

    if (!frontText && !backText && !frontMedia && !backMedia) {
      return;
    }

    let displayWord = frontText || backText;
    let clueText = frontText && backText && frontText.toLowerCase() !== backText.toLowerCase() ? backText : '';
    let displayMedia = '';

    if (frontText && backText) {
      const fExact = getInstantCartoonPng(frontText.toLowerCase());
      const bExact = getInstantCartoonPng(backText.toLowerCase());
      if (frontMedia && fExact && frontMedia === fExact) {
        displayWord = frontText;
        clueText = backText;
        displayMedia = frontMedia;
      } else if (backMedia && bExact && backMedia === bExact) {
        displayWord = backText;
        clueText = frontText;
        displayMedia = backMedia;
      } else if (frontMedia && !backMedia) {
        displayWord = frontText;
        clueText = backText;
        displayMedia = frontMedia;
      } else if (backMedia && !frontMedia) {
        displayWord = backText;
        clueText = frontText;
        displayMedia = backMedia;
      } else {
        displayWord = frontText;
        clueText = backText;
        displayMedia = frontMedia || backMedia;
      }
    } else if (frontText) {
      displayWord = frontText;
      clueText = '';
      displayMedia = frontMedia || backMedia;
    } else if (backText) {
      displayWord = backText;
      clueText = '';
      displayMedia = backMedia || frontMedia;
    } else {
      displayWord = `Card ${idx + 1}`;
      clueText = '';
      displayMedia = frontMedia || backMedia;
    }

    const verifiedMedia = isValidMediaSrc(displayMedia)
      ? verifyMediaForWord(displayWord, displayMedia)
      : displayMedia;

    result.push({
      id: card.id !== undefined && card.id !== null ? String(card.id) : `norm_card_${idx}`,
      frontText,
      frontMedia: isValidMediaSrc(frontMedia) ? frontMedia : frontMedia,
      backText,
      backMedia: isValidMediaSrc(backMedia) ? backMedia : backMedia,
      displayWord,
      clueText,
      displayMedia: verifiedMedia,
      speakText: displayWord || frontText || backText || '',
    });
  });

  return result;
}

export function shuffleArray<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export interface ClassroomTeam {
  id: string;
  name: string;
  score: number;
  streak: number;
  colorIdx: number;
}

export const CLASSROOM_TEAM_PALETTES = [
  {
    name: 'Sky',
    chipBg: 'bg-sky-500',
    activeCard: 'bg-gradient-to-br from-sky-500 to-blue-600 border-amber-300 text-white shadow-[0_10px_28px_rgba(14,165,233,0.45)]',
    idleCard: 'bg-slate-900/80 border-sky-500/40 text-white hover:border-sky-400',
    accentBar: 'bg-sky-400',
    textAccent: 'text-sky-300',
    btnBg: 'bg-sky-500 hover:bg-sky-400 text-white',
    hex: '#0ea5e9',
  },
  {
    name: 'Rose',
    chipBg: 'bg-rose-500',
    activeCard: 'bg-gradient-to-br from-rose-500 to-pink-600 border-amber-300 text-white shadow-[0_10px_28px_rgba(244,63,94,0.45)]',
    idleCard: 'bg-slate-900/80 border-rose-500/40 text-white hover:border-rose-400',
    accentBar: 'bg-rose-400',
    textAccent: 'text-rose-300',
    btnBg: 'bg-rose-500 hover:bg-rose-400 text-white',
    hex: '#f43f5e',
  },
  {
    name: 'Emerald',
    chipBg: 'bg-emerald-500',
    activeCard: 'bg-gradient-to-br from-emerald-500 to-teal-600 border-amber-300 text-white shadow-[0_10px_28px_rgba(16,185,129,0.45)]',
    idleCard: 'bg-slate-900/80 border-emerald-500/40 text-white hover:border-emerald-400',
    accentBar: 'bg-emerald-400',
    textAccent: 'text-emerald-300',
    btnBg: 'bg-emerald-500 hover:bg-emerald-400 text-white',
    hex: '#10b981',
  },
  {
    name: 'Amber',
    chipBg: 'bg-amber-500',
    activeCard: 'bg-gradient-to-br from-amber-500 to-orange-600 border-yellow-200 text-slate-950 shadow-[0_10px_28px_rgba(245,158,11,0.45)]',
    idleCard: 'bg-slate-900/80 border-amber-500/40 text-white hover:border-amber-400',
    accentBar: 'bg-amber-400',
    textAccent: 'text-amber-300',
    btnBg: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
    hex: '#f59e0b',
  },
  {
    name: 'Violet',
    chipBg: 'bg-violet-500',
    activeCard: 'bg-gradient-to-br from-violet-500 to-purple-600 border-amber-300 text-white shadow-[0_10px_28px_rgba(139,92,246,0.45)]',
    idleCard: 'bg-slate-900/80 border-violet-500/40 text-white hover:border-violet-400',
    accentBar: 'bg-violet-400',
    textAccent: 'text-violet-300',
    btnBg: 'bg-violet-500 hover:bg-violet-400 text-white',
    hex: '#8b5cf6',
  },
  {
    name: 'Cyan',
    chipBg: 'bg-cyan-500',
    activeCard: 'bg-gradient-to-br from-cyan-500 to-teal-600 border-amber-300 text-slate-950 shadow-[0_10px_28px_rgba(6,182,212,0.45)]',
    idleCard: 'bg-slate-900/80 border-cyan-500/40 text-white hover:border-cyan-400',
    accentBar: 'bg-cyan-400',
    textAccent: 'text-cyan-300',
    btnBg: 'bg-cyan-500 hover:bg-cyan-400 text-slate-950',
    hex: '#06b6d4',
  },
];

export function createInitialClassroomTeams(count: number = 2): ClassroomTeam[] {
  const safe = Math.max(2, Math.min(6, count));
  return Array.from({ length: safe }, (_, idx) => ({
    id: `team_${idx + 1}`,
    name: `Team ${idx + 1}`,
    score: 0,
    streak: 0,
    colorIdx: idx % CLASSROOM_TEAM_PALETTES.length,
  }));
}

export interface FlashcardGameSharedProps {
  cards: NormalizedFlashcard[];
  cardSides: 1 | 2;
  teams: ClassroomTeam[];
  activeTeamIndex: number;
  onSelectTeam: (index: number) => void;
  onAwardTeam: (teamIndex: number, points: number, label?: string, advanceTurn?: boolean) => void;
  onNextTurn: () => void;
  onResetTeamScores: () => void;
  onSpeakText: (text: string, rate?: number) => void;
  onPlaySfx: (type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick') => void;
  onTriggerConfetti: (mode: 'match' | 'win') => void;
  onShowPodium: () => void;
  onSwitchMode: (mode: FlashcardPlayMode) => void;
}

/**
 * Reusable Smart Board Card Media Renderer with Zero-Broken-Image fallback
 */
export function FlashcardMediaThumb({
  media,
  alt,
  className = 'w-full h-full object-contain',
  emojiStyle,
}: {
  media?: string;
  alt: string;
  className?: string;
  emojiStyle?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  const clean = (media || '').trim();
  if (!clean || failed) return null;

  if (isValidMediaSrc(clean)) {
    return (
      <img
        src={clean}
        alt={alt}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return (
    <span
      className="text-4xl sm:text-5xl leading-none select-none"
      style={emojiStyle}
      aria-label={alt}
    >
      {clean}
    </span>
  );
}

/**
 * Shared Smart Board Classroom Team Scoreboard Bar (2–6 Teams)
 * Keeps turn management, quick +/- point adjustments, inline rename, and podium trigger
 * accessible in 1 tap across all 6 new Smart Board games.
 */
export function ClassroomTeamBar({
  teams,
  activeTeamIndex,
  autoRotateTurn,
  onSelectTeam,
  onChangeTeamCount,
  onRenameTeam,
  onAdjustScore,
  onToggleAutoRotate,
  onResetScores,
  onShowPodium,
}: {
  teams: ClassroomTeam[];
  activeTeamIndex: number;
  autoRotateTurn: boolean;
  onSelectTeam: (idx: number) => void;
  onChangeTeamCount: (count: number) => void;
  onRenameTeam: (idx: number, name: string) => void;
  onAdjustScore: (idx: number, delta: number) => void;
  onToggleAutoRotate: () => void;
  onResetScores: () => void;
  onShowPodium: () => void;
}) {
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftName, setDraftName] = useState('');

  const topScore = Math.max(0, ...teams.map((t) => t.score));

  const commitRename = (idx: number) => {
    const trimmed = draftName.trim();
    if (trimmed) onRenameTeam(idx, trimmed);
    setEditingIdx(null);
  };

  return (
    <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-6 pt-1 pb-2 z-20 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/75 backdrop-blur-md border border-white/15 rounded-2xl px-3 py-2 shadow-xl">
        {/* Team Score Cards */}
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          {teams.map((team, idx) => {
            const palette = CLASSROOM_TEAM_PALETTES[team.colorIdx % CLASSROOM_TEAM_PALETTES.length];
            const isActive = idx === activeTeamIndex;
            const isLeader = topScore > 0 && team.score === topScore;

            return (
              <div
                key={team.id}
                onClick={() => onSelectTeam(idx)}
                className={`group flex items-center gap-2.5 px-3 py-1.5 rounded-xl border-2 transition-all duration-150 cursor-pointer select-none min-w-[138px] ${
                  isActive ? `${palette.activeCard} scale-[1.02]` : palette.idleCard
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {isLeader && (
                      <Crown
                        size={13}
                        className={isActive && (team.colorIdx === 3 || team.colorIdx === 5) ? 'text-slate-900 shrink-0' : 'text-amber-300 shrink-0'}
                      />
                    )}
                    {editingIdx === idx ? (
                      <input
                        type="text"
                        value={draftName}
                        autoFocus
                        maxLength={14}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => commitRename(idx)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(idx);
                          if (e.key === 'Escape') setEditingIdx(null);
                        }}
                        className="w-20 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-xs font-bold outline-none border border-white/40"
                      />
                    ) : (
                      <span className="text-xs sm:text-sm font-extrabold truncate max-w-[92px]">
                        {team.name}
                      </span>
                    )}
                    {editingIdx !== idx && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingIdx(idx);
                          setDraftName(team.name);
                        }}
                        title="Rename team"
                        className="opacity-0 group-hover:opacity-80 hover:opacity-100 transition-opacity p-0.5 cursor-pointer"
                      >
                        <Edit3 size={11} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold opacity-85">
                    <span>{isActive ? 'Active Turn' : 'Standby'}</span>
                    {team.streak >= 2 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{team.streak}x streak</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdjustScore(idx, -10);
                    }}
                    title="Subtract 10 points"
                    className="w-6 h-6 rounded-lg bg-black/25 hover:bg-black/45 flex items-center justify-center transition cursor-pointer"
                  >
                    <Minus size={12} />
                  </button>
                  <span className="font-mono tabular-nums font-black text-base sm:text-lg min-w-[2.4rem] text-center">
                    {team.score}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdjustScore(idx, 10);
                    }}
                    title="Add 10 points"
                    className="w-6 h-6 rounded-lg bg-black/25 hover:bg-black/45 flex items-center justify-center transition cursor-pointer"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Classroom Teacher Controls (Team Count · Auto Turn · Podium · Reset) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-slate-900/90 border border-white/15 rounded-xl px-1.5 py-1 gap-1 text-white text-xs font-bold">
            <Users size={13} className="text-sky-300 ml-1" />
            <button
              type="button"
              onClick={() => onChangeTeamCount(Math.max(2, teams.length - 1))}
              disabled={teams.length <= 2}
              title="Remove team"
              className="w-6 h-6 rounded-lg hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <Minus size={12} />
            </button>
            <span className="font-mono tabular-nums px-1">{teams.length}</span>
            <button
              type="button"
              onClick={() => onChangeTeamCount(Math.min(6, teams.length + 1))}
              disabled={teams.length >= 6}
              title="Add team"
              className="w-6 h-6 rounded-lg hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer"
            >
              <Plus size={12} />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleAutoRotate}
            title="Automatically advance to the next team after each scored turn"
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
              autoRotateTurn
                ? 'bg-emerald-600/85 border-emerald-300/60 text-white'
                : 'bg-slate-900/80 border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            <Shuffle size={12} />
            <span className="hidden md:inline">Auto Turn</span>
          </button>

          <button
            type="button"
            onClick={onShowPodium}
            title="Show Classroom Winners Podium"
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow transition cursor-pointer whitespace-nowrap"
          >
            <Trophy size={13} />
            <span>Podium</span>
          </button>

          <button
            type="button"
            onClick={onResetScores}
            title="Reset all team scores to 0"
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Shared Classroom Victory Podium Modal across all Flashcard Team Games
 */
export function ClassroomPodiumModal({
  teams,
  topic,
  onClose,
  onResetScores,
}: {
  teams: ClassroomTeam[];
  topic: string;
  onClose: () => void;
  onResetScores: () => void;
}) {
  const ranked = [...teams].sort((a, b) => b.score - a.score);
  const topScore = ranked[0]?.score ?? 0;
  const winners = ranked.filter((t) => t.score === topScore && topScore > 0);

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-2xl bg-slate-900 border-2 border-amber-400/70 rounded-3xl shadow-2xl overflow-hidden text-white">
        <div className="px-6 py-5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Trophy size={26} className="text-yellow-100" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                {winners.length === 1
                  ? `${winners[0].name} Wins!`
                  : winners.length > 1
                  ? "It's a Tie at the Top!"
                  : 'Classroom Scoreboard'}
              </h2>
              <p className="text-xs sm:text-sm font-bold text-white/90 truncate">
                {topic || 'Flashcards Classroom Battle'} · {teams.length} Teams
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-black/25 hover:bg-black/40 flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {ranked.map((team, rankIdx) => {
            const palette = CLASSROOM_TEAM_PALETTES[team.colorIdx % CLASSROOM_TEAM_PALETTES.length];
            return (
              <div
                key={team.id}
                className={`flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl border ${
                  rankIdx === 0 && topScore > 0
                    ? 'bg-amber-400/15 border-amber-300/70'
                    : 'bg-slate-800/80 border-white/10'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl font-mono font-black text-base flex items-center justify-center shrink-0 ${
                      rankIdx === 0
                        ? 'bg-amber-400 text-slate-950'
                        : rankIdx === 1
                        ? 'bg-slate-300 text-slate-950'
                        : rankIdx === 2
                        ? 'bg-amber-700 text-white'
                        : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    #{rankIdx + 1}
                  </span>
                  <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${palette.chipBg}`} />
                  <span className="font-black text-lg truncate">{team.name}</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums font-black text-2xl text-amber-300">
                    {team.score}
                  </span>
                  <span className="text-xs font-bold text-slate-400">pts</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 bg-slate-950/70 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              onResetScores();
              onClose();
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition"
          >
            <RotateCcw size={15} />
            <span>Reset Scores</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer transition"
          >
            <Check size={16} strokeWidth={3} />
            <span>Keep Playing</span>
          </button>
        </div>
      </div>
    </div>
  );
}
