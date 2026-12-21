import React, { useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  RefreshCw,
  Volume2,
  VolumeX,
  Eye,
  BookOpen,
  Palette,
  ImageOff,
  ListChecks,
  Layers,
} from 'lucide-react';
import { parseOptionContent } from '../utils/mediaAndPresets';
import { isGifMediaUrl } from '../utils/gamePreviewMedia';
import { FullscreenButton } from './FullscreenButton';

export type StudyThemeId =
  | 'indigo'
  | 'ocean'
  | 'emerald'
  | 'sunset'
  | 'classroom'
  | 'chalkboard';

const STUDY_THEME_STORAGE_KEY = 'esl_study_mode_theme';
const STUDY_THEME_EVENT = 'esl-study-theme-changed';

interface StudyThemeConfig {
  id: StudyThemeId;
  label: string;
  isLight: boolean;
  swatch: string;
  shellBg: string;
  progressTrack: string;
  progressFill: string;
  barBg: string;
  barBorder: string;
  textPrimary: string;
  textMuted: string;
  accentText: string;
  controlBg: string;
  controlHover: string;
  controlBorder: string;
  cardBg: string;
  cardHover: string;
  cardBorder: string;
  cardText: string;
  cardHoverBorder: string;
  badgeBg: string;
  badgeText: string;
  correctCard: string;
  correctBadge: string;
  wrongCard: string;
  wrongBadge: string;
  dimCard: string;
  primaryBtn: string;
  activeDot: string;
  idleDot: string;
  feedbackBg: string;
  feedbackBorder: string;
  imgFrameBg: string;
  imgFrameBorder: string;
  builderBg: string;
  builderSlotBg: string;
  builderTileBg: string;
  popoverBg: string;
  popoverBorder: string;
}

const STUDY_THEMES: Record<StudyThemeId, StudyThemeConfig> = {
  indigo: {
    id: 'indigo',
    label: 'Royal Indigo',
    isLight: false,
    swatch: 'linear-gradient(135deg, #4338ca, #7e22ce, #1e1b4b)',
    shellBg: 'bg-gradient-to-br from-[#1b164d] via-[#3b1b8c] to-[#121036] text-white',
    progressTrack: 'bg-white/15',
    progressFill: 'bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400',
    barBg: 'bg-slate-950/35',
    barBorder: 'border-white/15',
    textPrimary: 'text-white',
    textMuted: 'text-white/65',
    accentText: 'text-amber-300',
    controlBg: 'bg-white/12',
    controlHover: 'hover:bg-white/22',
    controlBorder: 'border-white/20',
    cardBg: 'bg-white/12',
    cardHover: 'hover:bg-white/20',
    cardBorder: 'border-white/25',
    cardText: 'text-white',
    cardHoverBorder: 'hover:border-amber-300',
    badgeBg: 'bg-white/18',
    badgeText: 'text-white',
    correctCard: 'bg-emerald-500/92 border-emerald-300 text-white shadow-[0_0_28px_rgba(16,185,129,0.45)] z-10',
    correctBadge: 'bg-white text-emerald-700',
    wrongCard: 'bg-rose-500/92 border-rose-300 text-white',
    wrongBadge: 'bg-white text-rose-700',
    dimCard: 'bg-white/6 border-white/10 text-white/40 opacity-50',
    primaryBtn: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
    activeDot: 'bg-amber-400 text-slate-950 font-black scale-105 shadow-md',
    idleDot: 'bg-white/14 text-white/75 hover:bg-white/24',
    feedbackBg: 'bg-white/12',
    feedbackBorder: 'border-white/20',
    imgFrameBg: 'bg-white/95',
    imgFrameBorder: 'border-white/30',
    builderBg: 'bg-white/10 border-white/20',
    builderSlotBg: 'bg-slate-950/50 border-white/25',
    builderTileBg: 'bg-white text-slate-900 border-indigo-200',
    popoverBg: 'bg-[#1a1545]/96',
    popoverBorder: 'border-white/20',
  },
  ocean: {
    id: 'ocean',
    label: 'Ocean Abyss',
    isLight: false,
    swatch: 'linear-gradient(135deg, #0e7490, #0369a1, #082f49)',
    shellBg: 'bg-gradient-to-br from-[#062038] via-[#0b3c5d] to-[#04182b] text-white',
    progressTrack: 'bg-cyan-100/15',
    progressFill: 'bg-gradient-to-r from-cyan-300 via-sky-400 to-emerald-400',
    barBg: 'bg-slate-950/40',
    barBorder: 'border-cyan-200/15',
    textPrimary: 'text-white',
    textMuted: 'text-cyan-100/70',
    accentText: 'text-cyan-300',
    controlBg: 'bg-cyan-400/14',
    controlHover: 'hover:bg-cyan-400/24',
    controlBorder: 'border-cyan-300/25',
    cardBg: 'bg-white/10',
    cardHover: 'hover:bg-cyan-400/18',
    cardBorder: 'border-cyan-200/25',
    cardText: 'text-white',
    cardHoverBorder: 'hover:border-cyan-300',
    badgeBg: 'bg-cyan-400/22',
    badgeText: 'text-cyan-100',
    correctCard: 'bg-emerald-500/92 border-emerald-300 text-white shadow-[0_0_28px_rgba(16,185,129,0.45)] z-10',
    correctBadge: 'bg-white text-emerald-700',
    wrongCard: 'bg-rose-500/92 border-rose-300 text-white',
    wrongBadge: 'bg-white text-rose-700',
    dimCard: 'bg-white/5 border-white/10 text-white/40 opacity-50',
    primaryBtn: 'bg-cyan-400 hover:bg-cyan-300 text-slate-950',
    activeDot: 'bg-cyan-400 text-slate-950 font-black scale-105 shadow-md',
    idleDot: 'bg-white/12 text-cyan-50/75 hover:bg-cyan-400/25',
    feedbackBg: 'bg-cyan-950/55',
    feedbackBorder: 'border-cyan-300/25',
    imgFrameBg: 'bg-white/95',
    imgFrameBorder: 'border-cyan-300/35',
    builderBg: 'bg-cyan-950/45 border-cyan-300/25',
    builderSlotBg: 'bg-slate-950/55 border-cyan-300/30',
    builderTileBg: 'bg-white text-slate-900 border-cyan-200',
    popoverBg: 'bg-[#082640]/96',
    popoverBorder: 'border-cyan-300/25',
  },
  emerald: {
    id: 'emerald',
    label: 'Forest Mint',
    isLight: false,
    swatch: 'linear-gradient(135deg, #047857, #0f766e, #052e23)',
    shellBg: 'bg-gradient-to-br from-[#062c22] via-[#0b4b3b] to-[#052019] text-white',
    progressTrack: 'bg-emerald-100/15',
    progressFill: 'bg-gradient-to-r from-lime-300 via-emerald-400 to-teal-300',
    barBg: 'bg-slate-950/38',
    barBorder: 'border-emerald-200/15',
    textPrimary: 'text-white',
    textMuted: 'text-emerald-100/70',
    accentText: 'text-lime-300',
    controlBg: 'bg-emerald-300/14',
    controlHover: 'hover:bg-emerald-300/24',
    controlBorder: 'border-emerald-200/25',
    cardBg: 'bg-white/10',
    cardHover: 'hover:bg-emerald-300/18',
    cardBorder: 'border-emerald-200/25',
    cardText: 'text-white',
    cardHoverBorder: 'hover:border-lime-300',
    badgeBg: 'bg-emerald-300/20',
    badgeText: 'text-emerald-50',
    correctCard: 'bg-emerald-500/95 border-lime-300 text-white shadow-[0_0_28px_rgba(52,211,153,0.45)] z-10',
    correctBadge: 'bg-white text-emerald-700',
    wrongCard: 'bg-rose-500/92 border-rose-300 text-white',
    wrongBadge: 'bg-white text-rose-700',
    dimCard: 'bg-white/5 border-white/10 text-white/40 opacity-50',
    primaryBtn: 'bg-lime-300 hover:bg-lime-200 text-slate-950',
    activeDot: 'bg-lime-300 text-slate-950 font-black scale-105 shadow-md',
    idleDot: 'bg-white/12 text-emerald-50/75 hover:bg-emerald-300/25',
    feedbackBg: 'bg-emerald-950/55',
    feedbackBorder: 'border-emerald-300/25',
    imgFrameBg: 'bg-white/95',
    imgFrameBorder: 'border-emerald-200/35',
    builderBg: 'bg-emerald-950/45 border-emerald-300/25',
    builderSlotBg: 'bg-slate-950/55 border-emerald-300/30',
    builderTileBg: 'bg-white text-slate-900 border-emerald-200',
    popoverBg: 'bg-[#073026]/96',
    popoverBorder: 'border-emerald-300/25',
  },
  sunset: {
    id: 'sunset',
    label: 'Sunset Berry',
    isLight: false,
    swatch: 'linear-gradient(135deg, #be185d, #9a3412, #3b0764)',
    shellBg: 'bg-gradient-to-br from-[#3b0b3f] via-[#7c1d4c] to-[#4c1d24] text-white',
    progressTrack: 'bg-amber-100/15',
    progressFill: 'bg-gradient-to-r from-amber-300 via-orange-400 to-pink-400',
    barBg: 'bg-slate-950/35',
    barBorder: 'border-pink-200/15',
    textPrimary: 'text-white',
    textMuted: 'text-rose-100/70',
    accentText: 'text-amber-300',
    controlBg: 'bg-white/12',
    controlHover: 'hover:bg-white/22',
    controlBorder: 'border-white/22',
    cardBg: 'bg-white/12',
    cardHover: 'hover:bg-white/20',
    cardBorder: 'border-white/25',
    cardText: 'text-white',
    cardHoverBorder: 'hover:border-amber-300',
    badgeBg: 'bg-white/20',
    badgeText: 'text-white',
    correctCard: 'bg-emerald-500/95 border-emerald-200 text-white shadow-[0_0_28px_rgba(16,185,129,0.45)] z-10',
    correctBadge: 'bg-white text-emerald-700',
    wrongCard: 'bg-rose-600/95 border-rose-200 text-white',
    wrongBadge: 'bg-white text-rose-700',
    dimCard: 'bg-white/6 border-white/10 text-white/40 opacity-50',
    primaryBtn: 'bg-amber-300 hover:bg-amber-200 text-slate-950',
    activeDot: 'bg-amber-300 text-slate-950 font-black scale-105 shadow-md',
    idleDot: 'bg-white/14 text-white/75 hover:bg-white/24',
    feedbackBg: 'bg-slate-950/40',
    feedbackBorder: 'border-white/20',
    imgFrameBg: 'bg-white/95',
    imgFrameBorder: 'border-amber-200/35',
    builderBg: 'bg-slate-950/30 border-white/20',
    builderSlotBg: 'bg-slate-950/50 border-white/25',
    builderTileBg: 'bg-white text-slate-900 border-pink-200',
    popoverBg: 'bg-[#3d0e3c]/96',
    popoverBorder: 'border-white/22',
  },
  classroom: {
    id: 'classroom',
    label: 'Bright Classroom',
    isLight: true,
    swatch: 'linear-gradient(135deg, #f8fafc, #dbeafe, #e0f2fe)',
    shellBg: 'bg-gradient-to-br from-sky-50 via-white to-indigo-50 text-slate-900',
    progressTrack: 'bg-slate-200',
    progressFill: 'bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500',
    barBg: 'bg-white/90',
    barBorder: 'border-slate-200',
    textPrimary: 'text-slate-900',
    textMuted: 'text-slate-500',
    accentText: 'text-indigo-600',
    controlBg: 'bg-slate-100',
    controlHover: 'hover:bg-slate-200',
    controlBorder: 'border-slate-300',
    cardBg: 'bg-white',
    cardHover: 'hover:bg-sky-50',
    cardBorder: 'border-slate-300 shadow-sm',
    cardText: 'text-slate-900',
    cardHoverBorder: 'hover:border-indigo-500',
    badgeBg: 'bg-indigo-100',
    badgeText: 'text-indigo-700',
    correctCard: 'bg-emerald-500 border-emerald-600 text-white shadow-lg z-10',
    correctBadge: 'bg-white text-emerald-700',
    wrongCard: 'bg-rose-500 border-rose-600 text-white shadow-md',
    wrongBadge: 'bg-white text-rose-700',
    dimCard: 'bg-slate-100 border-slate-200 text-slate-400 opacity-55',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-500 text-white',
    activeDot: 'bg-indigo-600 text-white font-black scale-105 shadow-md',
    idleDot: 'bg-slate-200 text-slate-700 hover:bg-slate-300',
    feedbackBg: 'bg-white',
    feedbackBorder: 'border-slate-200 shadow-sm',
    imgFrameBg: 'bg-white',
    imgFrameBorder: 'border-slate-200',
    builderBg: 'bg-indigo-50/80 border-indigo-200',
    builderSlotBg: 'bg-white border-indigo-300',
    builderTileBg: 'bg-white text-slate-900 border-indigo-300',
    popoverBg: 'bg-white',
    popoverBorder: 'border-slate-200 shadow-xl',
  },
  chalkboard: {
    id: 'chalkboard',
    label: 'Chalkboard Dark',
    isLight: false,
    swatch: 'linear-gradient(135deg, #1e293b, #0f172a, #334155)',
    shellBg: 'bg-gradient-to-br from-[#0f172a] via-[#172132] to-[#0b1120] text-white',
    progressTrack: 'bg-slate-800',
    progressFill: 'bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400',
    barBg: 'bg-slate-950/65',
    barBorder: 'border-slate-700/80',
    textPrimary: 'text-slate-50',
    textMuted: 'text-slate-400',
    accentText: 'text-amber-300',
    controlBg: 'bg-slate-800/85',
    controlHover: 'hover:bg-slate-700',
    controlBorder: 'border-slate-600/70',
    cardBg: 'bg-slate-800/80',
    cardHover: 'hover:bg-slate-700/90',
    cardBorder: 'border-slate-600/80',
    cardText: 'text-slate-50',
    cardHoverBorder: 'hover:border-amber-400',
    badgeBg: 'bg-slate-700',
    badgeText: 'text-amber-200',
    correctCard: 'bg-emerald-600 border-emerald-300 text-white shadow-[0_0_24px_rgba(16,185,129,0.4)] z-10',
    correctBadge: 'bg-white text-emerald-700',
    wrongCard: 'bg-rose-600 border-rose-300 text-white',
    wrongBadge: 'bg-white text-rose-700',
    dimCard: 'bg-slate-900/60 border-slate-800 text-slate-500 opacity-50',
    primaryBtn: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
    activeDot: 'bg-amber-400 text-slate-950 font-black scale-105 shadow-md',
    idleDot: 'bg-slate-800 text-slate-300 hover:bg-slate-700',
    feedbackBg: 'bg-slate-900/90',
    feedbackBorder: 'border-slate-700',
    imgFrameBg: 'bg-white/95',
    imgFrameBorder: 'border-slate-600',
    builderBg: 'bg-slate-800/70 border-slate-700',
    builderSlotBg: 'bg-slate-950/70 border-slate-600',
    builderTileBg: 'bg-slate-100 text-slate-900 border-slate-300',
    popoverBg: 'bg-slate-900/98',
    popoverBorder: 'border-slate-700',
  },
};

const THEME_LIST: StudyThemeConfig[] = [
  STUDY_THEMES.indigo,
  STUDY_THEMES.ocean,
  STUDY_THEMES.emerald,
  STUDY_THEMES.sunset,
  STUDY_THEMES.classroom,
  STUDY_THEMES.chalkboard,
];

function readSavedStudyTheme(fallback: StudyThemeId = 'indigo'): StudyThemeId {
  try {
    const saved = localStorage.getItem(STUDY_THEME_STORAGE_KEY);
    if (saved && saved in STUDY_THEMES) {
      return saved as StudyThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export interface UnifiedStudyQuestion {
  id?: string | number;
  text?: string;
  question?: string;
  options?: string[];
  rawOptions?: string[];
  optionImages?: (string | null | undefined)[];
  answerIndex?: number;
  correct?: number;
  correctAnswerText?: string;
  image?: string | null;
  imageUrl?: string | null;
  mediaUrl?: string | null;
  gifUrl?: string | null;
  gif?: string | null;
  frontMedia?: string | null;
  backMedia?: string | null;
  questionFormat?: string;
  anagramWord?: string;
  scrambledLetters?: string[];
  targetSentence?: string;
  scrambledWords?: string[];
  explanation?: string;
}

export interface UnifiedStudyModeProps {
  questions: UnifiedStudyQuestion[];
  onClose: () => void;
  backLabel?: string;
  title?: string;
  itemLabel?: string;
  initialIndex?: number;
  containerId?: string;
  zIndexClass?: string;
  showScore?: boolean;
  defaultTheme?: StudyThemeId;
  autoGenerateChoices?: boolean;
  onPlaySound?: (kind: 'correct' | 'wrong' | 'nav') => void;
}

interface NormalizedStudyOption {
  index: number;
  letter: string;
  text: string;
  imageUrl: string | null;
  isGif: boolean;
}

interface NormalizedStudyItem {
  id: string | number;
  text: string;
  imageUrl: string | null;
  isGif: boolean;
  options: NormalizedStudyOption[];
  answerIndex: number;
  correctAnswerText: string;
  correctAnswerImage: string | null;
  isSingleAnswer: boolean;
  isAutoGeneratedMcq: boolean;
  questionFormat?: string;
  anagramWord?: string;
  scrambledLetters?: string[];
  targetSentence?: string;
  scrambledWords?: string[];
  explanation?: string;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const MEDIA_EXT_RE = /\.(gif|png|jpg|jpeg|webp|svg|avif|bmp|ico)(\?|#|$)/i;
const KNOWN_MEDIA_HOST_RE =
  /(giphy\.com|tenor\.com|gfycat\.com|klipy\.com|imgur\.com|wikimedia\.org|unsplash\.com|pexels\.com|pixabay\.com|arasaac\.org|twemoji|jsdelivr\.net\/gh\/twitter\/twemoji|googleusercontent\.com|firebasestorage\.googleapis\.com|cloudinary\.com|imgix\.net|static\.wikia\.nocookie\.net)/i;
const EMBEDDED_URL_RE = /(https?:\/\/[^\s<>"')\]}]+|data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+)/i;
const MARKDOWN_IMG_RE = /!\[([^\]]*)\]\(([^)\s]+)\)/i;
const BRACKET_IMG_RE = /\[(?:img|image|gif):\s*([^\]]+)\]/i;
const PLACEHOLDER_OPTION_RE = /^(option\s+[a-h]|choice\s+[a-h]|answer\s+[a-h])$/i;

function stripLeadingOptionPrefix(raw: string): string {
  return raw.replace(/^\s*[A-H][).:\-]\s+/i, '').trim();
}

function isLikelyImageUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:image/')) return true;
  if (lower.startsWith('/assets/') || lower.startsWith('/images/')) return true;
  if (MEDIA_EXT_RE.test(trimmed)) return true;
  if (KNOWN_MEDIA_HOST_RE.test(lower)) return true;
  if (isGifMediaUrl(trimmed)) return true;
  return false;
}

function extractMediaAndText(
  rawInput: unknown,
  explicitImageUrl?: string | null
): { text: string; imageUrl: string | null; isGif: boolean } {
  const raw = typeof rawInput === 'string' ? rawInput.trim() : '';
  const explicit =
    typeof explicitImageUrl === 'string' && explicitImageUrl.trim().length > 0
      ? explicitImageUrl.trim()
      : null;

  if (!raw) {
    return {
      text: '',
      imageUrl: explicit,
      isGif: explicit ? isGifMediaUrl(explicit) : false,
    };
  }

  let text = raw;
  let foundUrl: string | null = explicit;

  const parsed = parseOptionContent(raw);
  if (parsed.imageUrl) {
    foundUrl = foundUrl || parsed.imageUrl.trim();
    text = parsed.text || '';
  }

  const mdMatch = text.match(MARKDOWN_IMG_RE);
  if (mdMatch && mdMatch[2]) {
    if (!foundUrl) foundUrl = mdMatch[2].trim();
    text = text.replace(mdMatch[0], mdMatch[1] || '').trim();
  }

  const brMatch = text.match(BRACKET_IMG_RE);
  if (brMatch && brMatch[1]) {
    if (!foundUrl) foundUrl = brMatch[1].trim();
    text = text.replace(brMatch[0], '').trim();
  }

  let guard = 0;
  while (guard < 4) {
    guard += 1;
    const urlMatch = text.match(EMBEDDED_URL_RE);
    if (!urlMatch || !urlMatch[1]) break;
    const candidate = urlMatch[1].replace(/[.,;]+$/, '');
    const isOnlyUrl = text.replace(urlMatch[0], '').trim() === '';
    if (isLikelyImageUrl(candidate) || isOnlyUrl) {
      if (!foundUrl) foundUrl = candidate;
      text = text.replace(urlMatch[0], '').trim();
    } else {
      break;
    }
  }

  text = text.replace(/\|\|\|/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (/^https?:\/\/\S+$/i.test(text)) {
    if (!foundUrl) foundUrl = text;
    text = '';
  }

  return {
    text,
    imageUrl: foundUrl,
    isGif: foundUrl ? isGifMediaUrl(foundUrl) : false,
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed || 1337;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeOptionKey(opt: { text: string; imageUrl: string | null }): string {
  return `${opt.text.trim().toLowerCase()}|${(opt.imageUrl || '').trim().toLowerCase()}`;
}

function normalizeStudyItems(
  rawQuestions: UnifiedStudyQuestion[],
  autoGenerateChoices: boolean
): NormalizedStudyItem[] {
  if (!Array.isArray(rawQuestions)) return [];

  const rawParsed = rawQuestions
    .filter((q) => q && typeof q === 'object')
    .map((q, idx) => {
      const rawPrompt = String(q.text ?? q.question ?? '').trim();
      const directPromptImg = [q.gifUrl, q.gif, q.frontMedia, q.image, q.imageUrl, q.mediaUrl].find(
        (v) => typeof v === 'string' && v.trim().length > 0
      );
      const parsedPrompt = extractMediaAndText(rawPrompt, directPromptImg);

      const sourceOpts: string[] =
        Array.isArray(q.rawOptions) && q.rawOptions.length > 0
          ? q.rawOptions
          : Array.isArray(q.options)
          ? q.options
          : [];

      const optImages = Array.isArray(q.optionImages) ? q.optionImages : [];
      const rawAnswerIdx =
        typeof q.answerIndex === 'number'
          ? q.answerIndex
          : typeof q.correct === 'number'
          ? q.correct
          : 0;

      const parsedOptions: NormalizedStudyOption[] = [];
      let mappedAnswerIdx = 0;

      sourceOpts.forEach((rawOpt, optIdx) => {
        const explicitImg =
          typeof optImages[optIdx] === 'string' && optImages[optIdx]!.trim().length > 0
            ? optImages[optIdx]!.trim()
            : optIdx === rawAnswerIdx && typeof q.backMedia === 'string' && q.backMedia.trim().length > 0
            ? q.backMedia.trim()
            : null;
        const parsed = extractMediaAndText(rawOpt, explicitImg);
        const cleanOptText = parsed.text ? stripLeadingOptionPrefix(parsed.text) : '';
        const finalImg = parsed.imageUrl;

        if (!cleanOptText && !finalImg) return;

        if (optIdx === rawAnswerIdx) {
          mappedAnswerIdx = parsedOptions.length;
        }

        parsedOptions.push({
          index: parsedOptions.length,
          letter: OPTION_LETTERS[parsedOptions.length] || String(parsedOptions.length + 1),
          text: cleanOptText,
          imageUrl: finalImg,
          isGif: parsed.isGif,
        });
      });

      const safeAnswerIdx =
        parsedOptions.length > 0 ? Math.min(Math.max(0, mappedAnswerIdx), parsedOptions.length - 1) : 0;

      const nonAnswerOptions = parsedOptions.filter((_, i) => i !== safeAnswerIdx);
      const hasOnlyPlaceholderDistractors =
        parsedOptions.length > 1 &&
        nonAnswerOptions.length > 0 &&
        nonAnswerOptions.every((o) => !o.imageUrl && PLACEHOLDER_OPTION_RE.test(o.text));

      const baseCorrectOpt = parsedOptions[safeAnswerIdx];
      const fallbackCorrect = extractMediaAndText(
        q.correctAnswerText || '',
        q.backMedia || null
      );

      const correctText = baseCorrectOpt?.text || fallbackCorrect.text || '';
      const correctImg = baseCorrectOpt?.imageUrl || fallbackCorrect.imageUrl || null;
      const isSingleAnswer = parsedOptions.length <= 1 || hasOnlyPlaceholderDistractors;

      return {
        id: q.id ?? idx + 1,
        text: parsedPrompt.text,
        imageUrl: parsedPrompt.imageUrl,
        isGif: parsedPrompt.isGif,
        options: hasOnlyPlaceholderDistractors && baseCorrectOpt ? [baseCorrectOpt] : parsedOptions,
        answerIndex: hasOnlyPlaceholderDistractors ? 0 : safeAnswerIdx,
        correctAnswerText: correctText,
        correctAnswerImage: correctImg,
        isSingleAnswer,
        questionFormat: q.questionFormat,
        anagramWord: q.anagramWord,
        scrambledLetters: q.scrambledLetters,
        targetSentence: q.targetSentence,
        scrambledWords: q.scrambledWords,
        explanation: q.explanation,
      };
    })
    .filter(
      (item) =>
        Boolean(
          item.text ||
            item.imageUrl ||
            item.options.length > 0 ||
            item.correctAnswerText ||
            item.correctAnswerImage
        )
    );

  const answerPool: { text: string; imageUrl: string | null; isGif: boolean }[] = [];
  const answerPoolKeys = new Set<string>();
  const promptPool: { text: string; imageUrl: string | null; isGif: boolean }[] = [];
  const promptPoolKeys = new Set<string>();

  rawParsed.forEach((item) => {
    if (item.correctAnswerText || item.correctAnswerImage) {
      const k = makeOptionKey({ text: item.correctAnswerText, imageUrl: item.correctAnswerImage });
      if (!answerPoolKeys.has(k)) {
        answerPoolKeys.add(k);
        answerPool.push({
          text: item.correctAnswerText,
          imageUrl: item.correctAnswerImage,
          isGif: item.correctAnswerImage ? isGifMediaUrl(item.correctAnswerImage) : false,
        });
      }
    }
    if (item.text || item.imageUrl) {
      const k = makeOptionKey({ text: item.text, imageUrl: item.imageUrl });
      if (!promptPoolKeys.has(k)) {
        promptPoolKeys.add(k);
        promptPool.push({
          text: item.text,
          imageUrl: item.imageUrl,
          isGif: item.isGif,
        });
      }
    }
  });

  return rawParsed.map((item, idx) => {
    const canGenerateFromAnswers =
      autoGenerateChoices &&
      item.isSingleAnswer &&
      (item.correctAnswerText || item.correctAnswerImage) &&
      item.questionFormat !== 'anagram' &&
      item.questionFormat !== 'arrange-words';

    if (canGenerateFromAnswers) {
      const correctEntry = {
        text: item.correctAnswerText,
        imageUrl: item.correctAnswerImage,
        isGif: item.correctAnswerImage ? isGifMediaUrl(item.correctAnswerImage) : false,
      };
      const correctKey = makeOptionKey(correctEntry);
      const promptKey = makeOptionKey({ text: item.text, imageUrl: item.imageUrl });

      const correctIsMediaOnly = Boolean(correctEntry.imageUrl) && !correctEntry.text;
      let candidates = answerPool.filter((c) => {
        const ck = makeOptionKey(c);
        return ck !== correctKey && ck !== promptKey;
      });

      if (correctIsMediaOnly) {
        const mediaCandidates = candidates.filter((c) => Boolean(c.imageUrl));
        if (mediaCandidates.length >= 1) {
          candidates = mediaCandidates;
        }
      }

      if (candidates.length === 0) {
        candidates = promptPool.filter((c) => {
          const ck = makeOptionKey(c);
          return ck !== correctKey && ck !== promptKey;
        });
      }

      if (candidates.length >= 1) {
        const seed = hashSeed(`${idx}_${item.id}_${item.text}_${correctEntry.text}_${correctEntry.imageUrl || ''}`);
        const pickedDistractors = seededShuffle(candidates, seed).slice(0, 3);
        const combined = seededShuffle([correctEntry, ...pickedDistractors], seed ^ 0x9e3779b9);

        const newOptions: NormalizedStudyOption[] = combined.map((c, optIdx) => ({
          index: optIdx,
          letter: OPTION_LETTERS[optIdx] || String(optIdx + 1),
          text: c.text,
          imageUrl: c.imageUrl,
          isGif: c.isGif,
        }));
        const newAnswerIdx = Math.max(
          0,
          combined.findIndex((c) => makeOptionKey(c) === correctKey)
        );

        return {
          ...item,
          options: newOptions,
          answerIndex: newAnswerIdx,
          isAutoGeneratedMcq: true,
        };
      }
    }

    return {
      ...item,
      isAutoGeneratedMcq: false,
    };
  });
}

interface StudyMediaImageProps {
  src: string;
  alt: string;
  isGif: boolean;
  frameClassName?: string;
  imgClassName?: string;
  badgeClassName?: string;
}

const StudyMediaImage: React.FC<StudyMediaImageProps> = ({
  src,
  alt,
  isGif,
  frameClassName = '',
  imgClassName = '',
  badgeClassName = '',
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-dashed border-current/25 bg-black/10 p-3 ${frameClassName}`}
        title="Image could not be loaded"
      >
        <ImageOff className="w-7 h-7 opacity-50" />
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center min-h-0 min-w-0 overflow-hidden ${frameClassName}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`max-h-full max-w-full w-auto h-auto object-contain ${imgClassName}`}
      />
      {isGif && (
        <span
          className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[9px] font-extrabold uppercase tracking-wider leading-none ${badgeClassName}`}
        >
          GIF
        </span>
      )}
    </div>
  );
};

interface AutoFitTextProps {
  text: string;
  minPx: number;
  maxPx: number;
  className?: string;
  align?: 'center' | 'left';
  lineHeight?: number;
  noTranslate?: boolean;
}

const AutoFitText: React.FC<AutoFitTextProps> = ({
  text,
  minPx,
  maxPx,
  className = '',
  align = 'center',
  lineHeight = 1.18,
  noTranslate = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(maxPx);

  const recomputeFontSize = useCallback(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const availW = container.clientWidth;
    const availH = container.clientHeight;
    if (availW <= 8 || availH <= 8) return;

    let low = minPx;
    let high = maxPx;
    let best = minPx;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      textEl.style.fontSize = `${mid}px`;
      textEl.style.lineHeight = `${lineHeight}`;

      const fitsHeight = textEl.scrollHeight <= availH + 2;
      const fitsWidth = textEl.scrollWidth <= availW + 2;

      if (fitsHeight && fitsWidth) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    textEl.style.fontSize = `${best}px`;
    textEl.style.lineHeight = `${lineHeight}`;
    setFontSize(best);
  }, [text, minPx, maxPx, lineHeight]);

  useLayoutEffect(() => {
    recomputeFontSize();
  }, [recomputeFontSize]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      recomputeFontSize();
    });
    observer.observe(container);
    window.addEventListener('resize', recomputeFontSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recomputeFontSize);
    };
  }, [recomputeFontSize]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full min-w-0 min-h-0 flex items-center overflow-hidden ${
        align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
      }`}
    >
      <div
        ref={textRef}
        data-no-translate={noTranslate ? 'true' : undefined}
        style={{
          fontSize: `${fontSize}px`,
          lineHeight,
          overflowWrap: 'anywhere',
          wordBreak: 'break-word',
        }}
        className={`w-full max-w-full ${className}`}
      >
        {text}
      </div>
    </div>
  );
};

let sharedStudyAudioCtx: AudioContext | null = null;
function playDefaultStudySound(kind: 'correct' | 'wrong' | 'nav') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedStudyAudioCtx) sharedStudyAudioCtx = new AudioCtx();
    if (sharedStudyAudioCtx.state === 'suspended') {
      sharedStudyAudioCtx.resume().catch(() => {});
    }
    const ctx = sharedStudyAudioCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'correct') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (kind === 'wrong') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(175, now + 0.22);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  } catch {
    // Audio playback optional
  }
}

export const UnifiedStudyMode: React.FC<UnifiedStudyModeProps> = ({
  questions,
  onClose,
  backLabel = 'Back',
  title = 'Study Mode',
  itemLabel = 'Question',
  initialIndex = 0,
  containerId = 'unified-study-fullscreen-container',
  zIndexClass = 'z-[125]',
  showScore = true,
  defaultTheme = 'indigo',
  autoGenerateChoices = true,
  onPlaySound,
}) => {
  const [themeId, setThemeId] = useState<StudyThemeId>(() => readSavedStudyTheme(defaultTheme));
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [autoMcqEnabled, setAutoMcqEnabled] = useState<boolean>(autoGenerateChoices);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STUDY_THEME_STORAGE_KEY && e.newValue && e.newValue in STUDY_THEMES) {
        setThemeId(e.newValue as StudyThemeId);
      }
    };
    const handleCustom = (e: Event) => {
      const next = (e as CustomEvent<StudyThemeId>).detail;
      if (next && next in STUDY_THEMES) {
        setThemeId(next);
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(STUDY_THEME_EVENT, handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(STUDY_THEME_EVENT, handleCustom);
    };
  }, []);

  const handleSelectTheme = useCallback((nextId: StudyThemeId) => {
    setThemeId(nextId);
    setShowThemeMenu(false);
    try {
      localStorage.setItem(STUDY_THEME_STORAGE_KEY, nextId);
      window.dispatchEvent(new CustomEvent<StudyThemeId>(STUDY_THEME_EVENT, { detail: nextId }));
    } catch {
      // ignore storage errors
    }
  }, []);

  const theme = STUDY_THEMES[themeId] || STUDY_THEMES.indigo;

  const items = useMemo(
    () => normalizeStudyItems(questions, autoMcqEnabled),
    [questions, autoMcqEnabled]
  );
  const hasAutoMcqEligible = useMemo(() => {
    if (!autoGenerateChoices) return false;
    const generated = normalizeStudyItems(questions, true);
    return generated.some((it) => it.isAutoGeneratedMcq);
  }, [questions, autoGenerateChoices]);

  const total = items.length;

  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, total - 1))
  );
  const [history, setHistory] = useState<Record<number, { selected: number; isCorrect: boolean }>>({});
  const [placedIndices, setPlacedIndices] = useState<number[]>([]);
  const [singleAnswerRevealed, setSingleAnswerRevealed] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const activeDotRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (total > 0 && currentIndex >= total) {
      setCurrentIndex(total - 1);
    }
  }, [total, currentIndex]);

  useEffect(() => {
    activeDotRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [currentIndex]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, total - 1));
  const currentQ = items[safeIndex] || null;
  const currentAnswerRecord = history[safeIndex] ?? null;
  const selectedOption = currentAnswerRecord ? currentAnswerRecord.selected : null;
  const showAsMcq = Boolean(currentQ && (!currentQ.isSingleAnswer || currentQ.isAutoGeneratedMcq) && currentQ.options.length >= 2);

  const triggerSound = useCallback(
    (kind: 'correct' | 'wrong' | 'nav') => {
      if (isMuted) return;
      if (onPlaySound) {
        onPlaySound(kind);
      } else {
        playDefaultStudySound(kind);
      }
    },
    [isMuted, onPlaySound]
  );

  const speakCurrentQuestion = useCallback(
    (force = false) => {
      if (!currentQ || (isMuted && !force)) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const toSpeak = currentQ.text || currentQ.correctAnswerText;
      if (!toSpeak) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(toSpeak.replace(/_+/g, ' blank '));
        utter.lang = 'en-US';
        utter.rate = 0.96;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS failures
      }
    },
    [currentQ, isMuted]
  );

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (total <= 0) return;
      const clamped = Math.min(Math.max(0, nextIdx), total - 1);
      if (clamped === safeIndex) return;
      triggerSound('nav');
      setCurrentIndex(clamped);
      setPlacedIndices([]);
      setSingleAnswerRevealed(false);
    },
    [total, safeIndex, triggerSound]
  );

  const handlePrev = useCallback(() => {
    if (safeIndex > 0) {
      goToIndex(safeIndex - 1);
    }
  }, [safeIndex, goToIndex]);

  const handleNext = useCallback(() => {
    if (safeIndex < total - 1) {
      goToIndex(safeIndex + 1);
    } else {
      onClose();
    }
  }, [safeIndex, total, goToIndex, onClose]);

  const handleSelectOption = useCallback(
    (optIdx: number) => {
      if (!currentQ || !showAsMcq || selectedOption !== null) return;
      if (optIdx < 0 || optIdx >= currentQ.options.length) return;
      const isCorrect = optIdx === currentQ.answerIndex;
      triggerSound(isCorrect ? 'correct' : 'wrong');
      setHistory((prev) => ({
        ...prev,
        [safeIndex]: { selected: optIdx, isCorrect },
      }));
    },
    [currentQ, showAsMcq, selectedOption, safeIndex, triggerSound]
  );

  const handleRetry = useCallback(() => {
    setPlacedIndices([]);
    setHistory((prev) => {
      const next = { ...prev };
      delete next[safeIndex];
      return next;
    });
  }, [safeIndex]);

  const isAnagram =
    currentQ?.questionFormat === 'anagram' &&
    Array.isArray(currentQ.scrambledLetters) &&
    currentQ.scrambledLetters.length > 0;
  const isArrange =
    currentQ?.questionFormat === 'arrange-words' &&
    Array.isArray(currentQ.scrambledWords) &&
    currentQ.scrambledWords.length > 0;
  const builderTokens: string[] = isAnagram
    ? currentQ?.scrambledLetters || []
    : isArrange
    ? currentQ?.scrambledWords || []
    : [];

  const handleToggleBuilderTile = (tileIdx: number) => {
    if (!currentQ || selectedOption !== null) return;
    setPlacedIndices((prev) => {
      const next = prev.includes(tileIdx)
        ? prev.filter((i) => i !== tileIdx)
        : [...prev, tileIdx];

      if (next.length === builderTokens.length && builderTokens.length > 0) {
        const builtStr = next
          .map((i) => builderTokens[i])
          .join(isAnagram ? '' : ' ')
          .trim();
        const targetStr = (
          isAnagram
            ? (currentQ.anagramWord || currentQ.correctAnswerText || '').replace(/\s+/g, '')
            : currentQ.targetSentence || currentQ.correctAnswerText || ''
        ).trim();
        const isMatch = builtStr.toLowerCase() === targetStr.toLowerCase();
        const chosenOpt = isMatch
          ? currentQ.answerIndex
          : (currentQ.answerIndex + 1) % Math.max(2, currentQ.options.length);
        triggerSound(isMatch ? 'correct' : 'wrong');
        setHistory((h) => ({
          ...h,
          [safeIndex]: { selected: chosenOpt, isCorrect: isMatch },
        }));
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (showThemeMenu) {
          setShowThemeMenu(false);
        } else {
          onClose();
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ']') {
        e.preventDefault();
        if (safeIndex < total - 1) {
          goToIndex(safeIndex + 1);
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === '[') {
        e.preventDefault();
        if (safeIndex > 0) {
          goToIndex(safeIndex - 1);
        }
        return;
      }

      if ((e.key === ' ' || e.key === 'Enter') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (tag === 'BUTTON') return;
        e.preventDefault();
        if (!showAsMcq && currentQ && (currentQ.correctAnswerText || currentQ.correctAnswerImage)) {
          setSingleAnswerRevealed((prev) => !prev);
        } else if (selectedOption !== null) {
          handleNext();
        }
        return;
      }

      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        speakCurrentQuestion(true);
        return;
      }

      if (
        currentQ &&
        showAsMcq &&
        !isAnagram &&
        !isArrange &&
        selectedOption === null &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const keyMap: Record<string, number> = {
          '1': 0, a: 0, A: 0,
          '2': 1, b: 1, B: 1,
          '3': 2, c: 2, C: 2,
          '4': 3, d: 3, D: 3,
          '5': 4, e: 4, E: 4,
          '6': 5, f: 5, F: 5,
        };
        const mapped = keyMap[e.key];
        if (mapped !== undefined && mapped < currentQ.options.length) {
          e.preventDefault();
          handleSelectOption(mapped);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    safeIndex,
    total,
    goToIndex,
    handleNext,
    onClose,
    speakCurrentQuestion,
    currentQ,
    showAsMcq,
    isAnagram,
    isArrange,
    selectedOption,
    handleSelectOption,
    showThemeMenu,
  ]);

  const totalAnswered = Object.keys(history).length;
  const correctCount = Object.values(history).filter((h) => h.isCorrect).length;
  const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
  const allFlashcardReveal =
    items.length > 0 && items.every((it) => it.isSingleAnswer && !it.isAutoGeneratedMcq);

  const isCompactViewport = viewportWidth < 768;
  const hasQuestionImg = Boolean(currentQ?.imageUrl);
  const hasQuestionText = Boolean(currentQ?.text);
  const optCount = showAsMcq ? currentQ?.options.length ?? 0 : 0;
  const anyOptionHasImage = Boolean(showAsMcq && currentQ?.options.some((o) => Boolean(o.imageUrl)));
  const allOptionsImageOnly = Boolean(
    showAsMcq &&
      currentQ &&
      currentQ.options.length > 0 &&
      currentQ.options.every((o) => Boolean(o.imageUrl) && !o.text)
  );
  const hasBuilder = isAnagram || isArrange;

  const questionMaxPx = useMemo(() => {
    if (!currentQ) return 56;
    if (!showAsMcq) {
      return isCompactViewport ? 44 : hasQuestionImg ? 58 : 80;
    }
    if (hasBuilder) {
      return isCompactViewport ? 30 : 42;
    }
    if (hasQuestionImg) {
      return isCompactViewport ? 34 : 50;
    }
    if (allOptionsImageOnly) {
      return isCompactViewport ? 38 : 62;
    }
    return isCompactViewport ? 40 : optCount <= 2 ? 72 : 60;
  }, [currentQ, showAsMcq, isCompactViewport, hasQuestionImg, hasBuilder, allOptionsImageOnly, optCount]);

  const optionMaxPx = useMemo(() => {
    if (anyOptionHasImage) {
      return isCompactViewport ? 22 : optCount <= 2 ? 34 : 26;
    }
    if (optCount <= 2) {
      return isCompactViewport ? 30 : 44;
    }
    if (optCount <= 4) {
      return isCompactViewport ? 24 : 36;
    }
    return isCompactViewport ? 20 : 28;
  }, [anyOptionHasImage, isCompactViewport, optCount]);

  const optionsGridClass = useMemo(() => {
    if (optCount <= 2) {
      return 'grid-cols-1 sm:grid-cols-2 grid-rows-2 sm:grid-rows-1';
    }
    if (optCount <= 4) {
      return allOptionsImageOnly
        ? 'grid-cols-2 grid-rows-2'
        : 'grid-cols-1 sm:grid-cols-2 grid-rows-4 sm:grid-rows-2';
    }
    return 'grid-cols-2 lg:grid-cols-3 grid-rows-3 lg:grid-rows-2';
  }, [optCount, allOptionsImageOnly]);

  const progressPct = total > 0 ? ((safeIndex + 1) / total) * 100 : 0;
  const correctOpt = currentQ && currentQ.options[currentQ.answerIndex];

  return (
    <div
      id={containerId}
      className={`fixed inset-0 ${zIndexClass} h-[100dvh] w-screen flex flex-col select-none overflow-hidden transition-colors duration-300 ${theme.shellBg}`}
    >
      <div className={`w-full h-1.5 shrink-0 ${theme.progressTrack}`}>
        <div
          className={`h-full transition-all duration-300 ${theme.progressFill}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <header
        className={`px-3 sm:px-5 py-2 backdrop-blur-md border-b flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-30 ${theme.barBg} ${theme.barBorder}`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className={`flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 border rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer shrink-0 ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
            title="Exit Study Mode (Esc)"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>

          <div className={`hidden sm:flex items-center gap-1.5 font-bold text-sm truncate ${theme.accentText}`}>
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">{title}</span>
          </div>
        </div>

        <div className={`font-extrabold text-sm sm:text-lg tabular-nums whitespace-nowrap ${theme.textPrimary}`}>
          {itemLabel}{' '}
          <span className={`font-black text-base sm:text-xl ${theme.accentText}`}>
            {total > 0 ? safeIndex + 1 : 0}
          </span>{' '}
          <span className={theme.textMuted}>/</span> {total}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showScore && !allFlashcardReveal && (
            <div className={`hidden lg:flex items-center gap-1.5 text-xs sm:text-sm font-semibold tabular-nums mr-1 ${theme.textMuted}`}>
              <span className={theme.isLight ? 'text-emerald-600 font-bold' : 'text-emerald-300 font-bold'}>
                Score
              </span>
              <span className={`font-black ${theme.textPrimary}`}>
                {correctCount}/{totalAnswered}
              </span>
              <span aria-hidden="true">·</span>
              <span className={theme.isLight ? 'text-emerald-600 font-bold' : 'text-emerald-300 font-bold'}>
                {accuracy}%
              </span>
            </div>
          )}

          {hasAutoMcqEligible && (
            <button
              type="button"
              onClick={() => {
                setAutoMcqEnabled((prev) => !prev);
                setHistory({});
                setSingleAnswerRevealed(false);
                setPlacedIndices([]);
              }}
              className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 border rounded-xl text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
              title={
                autoMcqEnabled
                  ? 'Switch to Flashcard Reveal mode'
                  : 'Auto-generate Multiple Choices from flashcards'
              }
            >
              {autoMcqEnabled ? (
                <>
                  <ListChecks className={`w-4 h-4 ${theme.accentText}`} />
                  <span className="hidden sm:inline">MCQ</span>
                </>
              ) : (
                <>
                  <Layers className={`w-4 h-4 ${theme.accentText}`} />
                  <span className="hidden sm:inline">Cards</span>
                </>
              )}
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowThemeMenu((prev) => !prev)}
              className={`flex items-center gap-1.5 h-9 px-2.5 sm:px-3 border rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
              title="Change Study Mode Theme"
            >
              <span
                className="w-3.5 h-3.5 rounded-full border border-white/50 shrink-0"
                style={{ background: theme.swatch }}
              />
              <Palette className="w-3.5 h-3.5 hidden sm:block" />
              <span className="hidden md:inline">Theme</span>
            </button>

            {showThemeMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowThemeMenu(false)}
                />
                <div
                  className={`absolute right-0 mt-2 w-52 rounded-2xl border p-2 z-50 backdrop-blur-xl shadow-2xl ${theme.popoverBg} ${theme.popoverBorder}`}
                >
                  <div className={`px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${theme.textMuted}`}>
                    Study Theme
                  </div>
                  <div className="flex flex-col gap-1">
                    {THEME_LIST.map((opt) => {
                      const active = opt.id === themeId;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectTheme(opt.id)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? `${theme.primaryBtn} shadow-sm`
                              : `${theme.textPrimary} ${theme.controlHover}`
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/50 shrink-0"
                            style={{ background: opt.swatch }}
                          />
                          <span className="flex-1 text-left truncate">{opt.label}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const nextMuted = !isMuted;
              setIsMuted(nextMuted);
              if (!nextMuted) {
                speakCurrentQuestion(true);
              } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            className={`w-9 h-9 border rounded-xl flex items-center justify-center transition-colors cursor-pointer ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
            title={isMuted ? 'Unmute & Read Aloud (R)' : 'Mute Audio (R to Read Aloud)'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <FullscreenButton
            targetId={containerId}
            className={`!w-9 !h-9 !p-0 flex items-center justify-center !rounded-xl border ${
              theme.isLight
                ? '!bg-slate-100 hover:!bg-slate-200 !border-slate-300 !text-slate-900'
                : '!bg-white/12 hover:!bg-white/22 !border-white/20 !text-white'
            }`}
          />
        </div>
      </header>

      <main className="flex-1 min-h-0 w-full max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 py-2.5 sm:py-4 flex flex-col justify-between gap-2.5 sm:gap-4 overflow-hidden">
        {currentQ ? (
          <>
            <section
              className={`w-full min-h-0 flex flex-col items-center justify-center gap-1.5 sm:gap-2.5 ${
                !showAsMcq
                  ? 'flex-1'
                  : anyOptionHasImage
                  ? 'flex-[0.65]'
                  : optCount <= 2
                  ? 'flex-[1.2]'
                  : 'flex-[0.9]'
              }`}
            >
              <div
                className={`text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.18em] shrink-0 tabular-nums ${theme.accentText}`}
              >
                {itemLabel} {safeIndex + 1}
              </div>

              <div
                className={`w-full flex-1 min-h-0 flex items-center justify-center gap-4 sm:gap-6 lg:gap-8 ${
                  hasQuestionImg && hasQuestionText ? 'flex-col md:flex-row' : 'flex-col'
                }`}
              >
                {hasQuestionImg && currentQ.imageUrl && (
                  <StudyMediaImage
                    src={currentQ.imageUrl}
                    alt={currentQ.text || `${itemLabel} ${safeIndex + 1}`}
                    isGif={currentQ.isGif}
                    frameClassName={
                      hasQuestionText
                        ? 'h-[48%] md:h-full w-full md:w-[40%] max-w-[440px]'
                        : 'h-full w-full max-w-[740px]'
                    }
                    imgClassName={`rounded-2xl border p-1.5 sm:p-2 shadow-xl ${theme.imgFrameBg} ${theme.imgFrameBorder}`}
                  />
                )}

                {hasQuestionText && (
                  <div
                    className={`min-h-0 min-w-0 w-full ${
                      hasQuestionImg ? 'flex-1 h-[52%] md:h-full' : 'h-full max-w-5xl'
                    }`}
                  >
                    <AutoFitText
                      text={currentQ.text}
                      minPx={18}
                      maxPx={questionMaxPx}
                      align={hasQuestionImg && !isCompactViewport ? 'left' : 'center'}
                      lineHeight={1.16}
                      className={`font-black tracking-tight ${theme.textPrimary}`}
                    />
                  </div>
                )}
              </div>

              {!showAsMcq && (currentQ.correctAnswerText || currentQ.correctAnswerImage) && (
                <div className="shrink-0 pt-1 max-h-[38%] flex flex-col items-center justify-center">
                  {singleAnswerRevealed ? (
                    <div
                      className={`px-6 py-3 rounded-2xl border flex flex-col sm:flex-row items-center justify-center gap-3 ${
                        theme.isLight
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                      }`}
                    >
                      {currentQ.correctAnswerImage && (
                        <StudyMediaImage
                          src={currentQ.correctAnswerImage}
                          alt={currentQ.correctAnswerText || 'Answer'}
                          isGif={isGifMediaUrl(currentQ.correctAnswerImage)}
                          frameClassName="w-24 h-24 sm:w-32 sm:h-32 shrink-0"
                          imgClassName="rounded-xl bg-white p-1 shadow-md"
                        />
                      )}
                      {currentQ.correctAnswerText && (
                        <span
                          data-no-translate="true"
                          className="font-black text-xl sm:text-3xl text-center"
                        >
                          {currentQ.correctAnswerText}
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSingleAnswerRevealed(true)}
                      className={`px-5 py-2 rounded-xl border font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
                    >
                      <Eye className={`w-4 h-4 ${theme.accentText}`} />
                      <span>Reveal Answer</span>
                    </button>
                  )}
                </div>
              )}
            </section>

            {hasBuilder && (
              <section
                className={`w-full max-w-4xl mx-auto shrink-0 border rounded-2xl p-2.5 sm:p-3.5 flex flex-col items-center gap-2 ${theme.builderBg}`}
              >
                <div className={`text-[11px] font-bold uppercase tracking-wider ${theme.accentText}`}>
                  {isAnagram
                    ? 'Click letter tiles in order to spell the word'
                    : 'Click word tiles in order to build the sentence'}
                </div>

                <div
                  className={`min-h-10 w-full rounded-xl border border-dashed px-3 py-1.5 flex flex-wrap items-center justify-center gap-1.5 ${theme.builderSlotBg}`}
                >
                  {placedIndices.length === 0 ? (
                    <span className={`text-xs sm:text-sm font-semibold ${theme.textMuted}`}>
                      Tap tiles below...
                    </span>
                  ) : (
                    placedIndices.map((tileIdx, orderIdx) => (
                      <button
                        key={`placed_${tileIdx}_${orderIdx}`}
                        type="button"
                        onClick={() => handleToggleBuilderTile(tileIdx)}
                        className={`px-3 py-1 rounded-lg font-black text-sm sm:text-base shadow-sm cursor-pointer transition-transform active:scale-95 ${theme.primaryBtn}`}
                      >
                        {builderTokens[tileIdx]}
                      </button>
                    ))
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {builderTokens.map((token, tileIdx) => {
                    const isUsed = placedIndices.includes(tileIdx);
                    return (
                      <button
                        key={`pool_${token}_${tileIdx}`}
                        type="button"
                        disabled={isUsed || selectedOption !== null}
                        onClick={() => handleToggleBuilderTile(tileIdx)}
                        className={`px-3 py-1 rounded-lg font-black text-sm sm:text-base border transition-all cursor-pointer ${
                          isUsed
                            ? 'opacity-20 scale-95 border-transparent'
                            : `${theme.builderTileBg} hover:-translate-y-0.5 shadow-sm`
                        }`}
                      >
                        {token}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {showAsMcq && optCount > 0 && (
              <section
                className={`w-full min-h-0 flex flex-col justify-center ${
                  anyOptionHasImage
                    ? 'flex-[1.35]'
                    : optCount <= 2
                    ? 'flex-[0.8] max-h-[240px]'
                    : 'flex-[1.1]'
                }`}
              >
                <div className={`w-full h-full min-h-0 grid gap-2.5 sm:gap-3.5 lg:gap-4 ${optionsGridClass}`}>
                  {currentQ.options.map((opt) => {
                    const isSelected = selectedOption === opt.index;
                    const isCorrectAnswer = opt.index === currentQ.answerIndex;
                    const hasAnswered = selectedOption !== null;
                    const isImageOnly = Boolean(opt.imageUrl) && !opt.text;

                    let cardStyle = `${theme.cardBg} ${theme.cardHover} ${theme.cardBorder} ${theme.cardText} ${theme.cardHoverBorder}`;

                    if (hasAnswered) {
                      if (isCorrectAnswer) {
                        cardStyle = theme.correctCard;
                      } else if (isSelected && !isCorrectAnswer) {
                        cardStyle = theme.wrongCard;
                      } else {
                        cardStyle = theme.dimCard;
                      }
                    }

                    return (
                      <button
                        key={opt.index}
                        type="button"
                        onClick={() => handleSelectOption(opt.index)}
                        disabled={hasAnswered}
                        className={`relative w-full h-full min-h-0 min-w-0 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl border-2 transition-all duration-200 flex items-center gap-3 sm:gap-3.5 text-left overflow-hidden cursor-pointer disabled:cursor-default ${cardStyle}`}
                      >
                        <span
                          className={`w-8 h-8 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center font-black text-sm sm:text-lg shrink-0 ${
                            hasAnswered && isCorrectAnswer
                              ? theme.correctBadge
                              : hasAnswered && isSelected && !isCorrectAnswer
                              ? theme.wrongBadge
                              : `${theme.badgeBg} ${theme.badgeText}`
                          }`}
                        >
                          {opt.letter}
                        </span>

                        <div className="flex-1 h-full min-h-0 min-w-0 flex items-center justify-center gap-3 overflow-hidden">
                          {opt.imageUrl && (
                            <StudyMediaImage
                              src={opt.imageUrl}
                              alt={opt.text || `Option ${opt.letter}`}
                              isGif={opt.isGif}
                              frameClassName={
                                isImageOnly
                                  ? 'flex-1 h-full w-full'
                                  : 'h-full aspect-square max-w-[44%] shrink-0'
                              }
                              imgClassName="rounded-xl bg-white/95 p-1 shadow-sm"
                            />
                          )}

                          {opt.text && (
                            <div className="flex-1 h-full min-h-0 min-w-0">
                              <AutoFitText
                                text={opt.text}
                                minPx={14}
                                maxPx={optionMaxPx}
                                align="left"
                                lineHeight={1.2}
                                className="font-extrabold"
                              />
                            </div>
                          )}
                        </div>

                        {hasAnswered && isCorrectAnswer && (
                          <span
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm ${theme.correctBadge}`}
                          >
                            <Check size={18} strokeWidth={3} />
                          </span>
                        )}
                        {hasAnswered && isSelected && !isCorrectAnswer && (
                          <span
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm ${theme.wrongBadge}`}
                          >
                            <X size={18} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {selectedOption !== null && showAsMcq && (
              <div
                className={`w-full shrink-0 flex items-center justify-between gap-3 px-4 py-2 rounded-xl border backdrop-blur-md ${theme.feedbackBg} ${theme.feedbackBorder}`}
              >
                <div className="min-w-0 flex-1 text-sm sm:text-base font-bold truncate flex items-center gap-2">
                  {selectedOption === currentQ.answerIndex ? (
                    <span
                      className={
                        theme.isLight
                          ? 'text-emerald-700 font-extrabold'
                          : 'text-emerald-300 font-extrabold'
                      }
                    >
                      Correct! Well done.
                    </span>
                  ) : (
                    <span className={theme.isLight ? 'text-rose-700' : 'text-rose-200'}>
                      Correct answer:{' '}
                      <span
                        className={
                          theme.isLight
                            ? 'font-black text-emerald-700'
                            : 'font-black text-emerald-300'
                        }
                        data-no-translate="true"
                      >
                        {correctOpt?.letter}
                        {correctOpt?.text ? ` — ${correctOpt.text}` : ''}
                      </span>
                    </span>
                  )}
                </div>

                {selectedOption !== currentQ.answerIndex && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    className={`px-3 py-1 border rounded-lg font-bold text-xs sm:text-sm transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
                  >
                    <RefreshCw size={13} />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className={`flex-1 flex items-center justify-center font-bold text-2xl ${theme.textMuted}`}>
            No questions found in this quiz.
          </div>
        )}
      </main>

      <footer
        className={`px-3 sm:px-5 py-2 sm:py-2.5 backdrop-blur-md border-t flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-20 ${theme.barBg} ${theme.barBorder}`}
      >
        <button
          type="button"
          onClick={handlePrev}
          disabled={safeIndex === 0}
          className={`px-3.5 sm:px-5 py-2 disabled:opacity-30 disabled:cursor-not-allowed border rounded-xl font-bold text-xs sm:text-sm transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 ${theme.controlBg} ${theme.controlHover} ${theme.controlBorder} ${theme.textPrimary}`}
          title="Previous Question (Left Arrow)"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <div className="flex-1 min-w-0 flex items-center justify-center">
          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-full py-0.5 px-1 scrollbar-none">
            {items.map((_, dotIdx) => {
              const record = history[dotIdx];
              const isActive = dotIdx === safeIndex;
              let dotClass = theme.idleDot;
              if (isActive) {
                dotClass = theme.activeDot;
              } else if (record && !allFlashcardReveal) {
                dotClass = record.isCorrect
                  ? 'bg-emerald-500 text-white'
                  : 'bg-rose-500 text-white';
              }
              return (
                <button
                  key={dotIdx}
                  ref={isActive ? activeDotRef : null}
                  type="button"
                  onClick={() => goToIndex(dotIdx)}
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg font-bold text-[11px] sm:text-xs flex items-center justify-center transition-all cursor-pointer shrink-0 tabular-nums ${dotClass}`}
                  title={`Go to ${itemLabel} ${dotIdx + 1}`}
                >
                  {dotIdx + 1}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleNext}
          className={`px-3.5 sm:px-5 py-2 rounded-xl font-black text-xs sm:text-sm transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-md ${theme.primaryBtn} ${
            selectedOption !== null ? 'ring-2 ring-white/50' : ''
          }`}
          title={safeIndex < total - 1 ? 'Next Question (Right Arrow)' : 'Finish Study Mode'}
        >
          <span>{safeIndex < total - 1 ? 'Next' : 'Finish'}</span>
          {safeIndex < total - 1 && <ChevronRight className="w-4 h-4" />}
        </button>
      </footer>
    </div>
  );
};
