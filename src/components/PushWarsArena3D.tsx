import React, { useEffect, useRef } from 'react';
import { SumoCharacterType } from './Sumo3DCharacter';
import { ArenaTeamMember } from './FightingArena3D';
import { playPushWarsSFX } from '../utils/pushWarsAudio';

export type PushWarsCharacterId =
  | 'boy'
  | 'girl'
  | 'volt'
  | 'jade'
  | 'blaze'
  | 'nova'
  | 'tango'
  | 'aqua'
  | 'frost'
  | 'berry'
  | 'kiwi'
  | 'coral';

export const PUSH_WARS_PUSHES_TO_WIN = 5;

export interface PushWarsCharacterOption {
  id: SumoCharacterType;
  pwId: PushWarsCharacterId;
  label: string;
  teamLabel: string;
  defaultTeamName: string;
  color: string;
  accent: string;
  lightColor: string;
  bgGradient: string;
  territoryGradient: string;
  swatches: [string, string, string, string];
  readyImg: string;
  img: string;
  pushedImg: string;
  winImg: string;
}

/**
 * 12 vibrant 2D Push Wars characters, each with a unique signature color,
 * a heroic standing ready pose for character select/cards, and a sideways pushing sprite for arena gameplay.
 */
export const PUSH_WARS_CHARACTER_OPTIONS: PushWarsCharacterOption[] = [
  {
    id: 'warrior_mouse',
    pwId: 'boy',
    label: 'Boy',
    teamLabel: 'Electric Blue',
    defaultTeamName: 'Blue Team',
    color: '#38bdf8',
    accent: '#0284c7',
    lightColor: '#bae6fd',
    bgGradient: 'from-sky-400 via-blue-500 to-blue-600',
    territoryGradient: 'linear-gradient(180deg, #74c7ff 0%, #4daeff 52%, #2f96ff 84%, #94d4ff 100%)',
    swatches: ['#38bdf8', '#2563eb', '#facc15', '#0f172a'],
    readyImg: '/images/pushwars/boy-ready.png',
    img: '/images/pushwars/boy-push.png',
    pushedImg: '/images/pushwars/boy-pushed.png',
    winImg: '/images/pushwars/boy-win.png',
  },
  {
    id: 'ninja_mouse',
    pwId: 'girl',
    label: 'Girl',
    teamLabel: 'Hot Pink',
    defaultTeamName: 'Pink Team',
    color: '#f472b6',
    accent: '#db2777',
    lightColor: '#fbcfe8',
    bgGradient: 'from-pink-400 via-rose-500 to-pink-600',
    territoryGradient: 'linear-gradient(180deg, #ff7bc0 0%, #ff58a8 52%, #f43f97 84%, #ff93cb 100%)',
    swatches: ['#f472b6', '#db2777', '#fde047', '#ffffff'],
    readyImg: '/images/pushwars/girl-ready.png',
    img: '/images/pushwars/girl-push.png',
    pushedImg: '/images/pushwars/girl-pushed.png',
    winImg: '/images/pushwars/girl-win.png',
  },
  {
    id: 'pw_volt',
    pwId: 'volt',
    label: 'Volt',
    teamLabel: 'Volt Yellow',
    defaultTeamName: 'Yellow Team',
    color: '#facc15',
    accent: '#ca8a04',
    lightColor: '#fef08a',
    bgGradient: 'from-yellow-300 via-amber-400 to-yellow-500',
    territoryGradient: 'linear-gradient(180deg, #fde047 0%, #facc15 52%, #eab308 84%, #fef08a 100%)',
    swatches: ['#facc15', '#ca8a04', '#fef08a', '#1e293b'],
    readyImg: '/images/pushwars/volt-ready.png',
    img: '/images/pushwars/volt-push.png',
    pushedImg: '/images/pushwars/volt-push.png',
    winImg: '/images/pushwars/volt-ready.png',
  },
  {
    id: 'pw_jade',
    pwId: 'jade',
    label: 'Jade',
    teamLabel: 'Emerald Green',
    defaultTeamName: 'Green Team',
    color: '#22c55e',
    accent: '#15803d',
    lightColor: '#bbf7d0',
    bgGradient: 'from-emerald-400 via-green-500 to-emerald-600',
    territoryGradient: 'linear-gradient(180deg, #4ade80 0%, #22c55e 52%, #16a34a 84%, #86efac 100%)',
    swatches: ['#22c55e', '#15803d', '#a855f7', '#052e16'],
    readyImg: '/images/pushwars/jade-ready.png',
    img: '/images/pushwars/jade-push.png',
    pushedImg: '/images/pushwars/jade-push.png',
    winImg: '/images/pushwars/jade-ready.png',
  },
  {
    id: 'pw_blaze',
    pwId: 'blaze',
    label: 'Blaze',
    teamLabel: 'Crimson Red',
    defaultTeamName: 'Red Team',
    color: '#ef4444',
    accent: '#b91c1c',
    lightColor: '#fecaca',
    bgGradient: 'from-red-400 via-red-500 to-rose-600',
    territoryGradient: 'linear-gradient(180deg, #f87171 0%, #ef4444 52%, #dc2626 84%, #fca5a5 100%)',
    swatches: ['#ef4444', '#b91c1c', '#fb923c', '#1e293b'],
    readyImg: '/images/pushwars/blaze-ready.png',
    img: '/images/pushwars/blaze-push.png',
    pushedImg: '/images/pushwars/blaze-pushed.png',
    winImg: '/images/pushwars/blaze-ready.png',
  },
  {
    id: 'pw_nova',
    pwId: 'nova',
    label: 'Nova',
    teamLabel: 'Royal Purple',
    defaultTeamName: 'Purple Team',
    color: '#a855f7',
    accent: '#7e22ce',
    lightColor: '#e9d5ff',
    bgGradient: 'from-purple-400 via-purple-500 to-violet-600',
    territoryGradient: 'linear-gradient(180deg, #c084fc 0%, #a855f7 52%, #9333ea 84%, #d8b4fe 100%)',
    swatches: ['#a855f7', '#7e22ce', '#facc15', '#ffffff'],
    readyImg: '/images/pushwars/nova-ready.png',
    img: '/images/pushwars/nova-push.png',
    pushedImg: '/images/pushwars/nova-push.png',
    winImg: '/images/pushwars/nova-ready.png',
  },
  {
    id: 'pw_tango',
    pwId: 'tango',
    label: 'Tango',
    teamLabel: 'Blaze Orange',
    defaultTeamName: 'Orange Team',
    color: '#f97316',
    accent: '#c2410c',
    lightColor: '#fed7aa',
    bgGradient: 'from-orange-400 via-orange-500 to-amber-600',
    territoryGradient: 'linear-gradient(180deg, #fb923c 0%, #f97316 52%, #ea580c 84%, #fdba74 100%)',
    swatches: ['#f97316', '#c2410c', '#fed7aa', '#1e293b'],
    readyImg: '/images/pushwars/tango-ready.png',
    img: '/images/pushwars/tango-push.png',
    pushedImg: '/images/pushwars/tango-push.png',
    winImg: '/images/pushwars/tango-ready.png',
  },
  {
    id: 'pw_aqua',
    pwId: 'aqua',
    label: 'Aqua',
    teamLabel: 'Turquoise Teal',
    defaultTeamName: 'Teal Team',
    color: '#14b8a6',
    accent: '#0f766e',
    lightColor: '#99f6e4',
    bgGradient: 'from-teal-400 via-teal-500 to-emerald-600',
    territoryGradient: 'linear-gradient(180deg, #2dd4bf 0%, #14b8a6 52%, #0d9488 84%, #5eead4 100%)',
    swatches: ['#14b8a6', '#0f766e', '#99f6e4', '#ffffff'],
    readyImg: '/images/pushwars/aqua-ready.png',
    img: '/images/pushwars/aqua-push.png',
    pushedImg: '/images/pushwars/aqua-pushed.png',
    winImg: '/images/pushwars/aqua-ready.png',
  },
  {
    id: 'pw_frost',
    pwId: 'frost',
    label: 'Frost',
    teamLabel: 'Icy Cyan',
    defaultTeamName: 'Cyan Team',
    color: '#06b6d4',
    accent: '#0e7490',
    lightColor: '#a5f3fc',
    bgGradient: 'from-cyan-400 via-cyan-500 to-sky-600',
    territoryGradient: 'linear-gradient(180deg, #22d3ee 0%, #06b6d4 52%, #0891b2 84%, #67e8f9 100%)',
    swatches: ['#06b6d4', '#0e7490', '#a5f3fc', '#0f172a'],
    readyImg: '/images/pushwars/frost-ready.png',
    img: '/images/pushwars/frost-push.png',
    pushedImg: '/images/pushwars/frost-push.png',
    winImg: '/images/pushwars/frost-ready.png',
  },
  {
    id: 'pw_berry',
    pwId: 'berry',
    label: 'Berry',
    teamLabel: 'Magenta Plum',
    defaultTeamName: 'Magenta Team',
    color: '#d946ef',
    accent: '#a21caf',
    lightColor: '#f5d0fe',
    bgGradient: 'from-fuchsia-400 via-fuchsia-500 to-purple-600',
    territoryGradient: 'linear-gradient(180deg, #e879f9 0%, #d946ef 52%, #c026d3 84%, #f0abfc 100%)',
    swatches: ['#d946ef', '#a21caf', '#f5d0fe', '#ffffff'],
    readyImg: '/images/pushwars/berry-ready.png',
    img: '/images/pushwars/berry-push.png',
    pushedImg: '/images/pushwars/berry-push.png',
    winImg: '/images/pushwars/berry-ready.png',
  },
  {
    id: 'pw_kiwi',
    pwId: 'kiwi',
    label: 'Kiwi',
    teamLabel: 'Neon Lime',
    defaultTeamName: 'Lime Team',
    color: '#84cc16',
    accent: '#4d7c0f',
    lightColor: '#d9f99d',
    bgGradient: 'from-lime-400 via-lime-500 to-green-600',
    territoryGradient: 'linear-gradient(180deg, #a3e635 0%, #84cc16 52%, #65a30d 84%, #bef264 100%)',
    swatches: ['#84cc16', '#4d7c0f', '#d9f99d', '#1e293b'],
    readyImg: '/images/pushwars/kiwi-ready.png',
    img: '/images/pushwars/kiwi-push.png',
    pushedImg: '/images/pushwars/kiwi-push.png',
    winImg: '/images/pushwars/kiwi-ready.png',
  },
  {
    id: 'pw_coral',
    pwId: 'coral',
    label: 'Coral',
    teamLabel: 'Sunset Coral',
    defaultTeamName: 'Coral Team',
    color: '#fb7185',
    accent: '#e11d48',
    lightColor: '#fecdd3',
    bgGradient: 'from-rose-400 via-rose-500 to-red-500',
    territoryGradient: 'linear-gradient(180deg, #fda4af 0%, #fb7185 52%, #f43f5e 84%, #fecdd3 100%)',
    swatches: ['#fb7185', '#e11d48', '#fecdd3', '#ffffff'],
    readyImg: '/images/pushwars/coral-ready.png',
    img: '/images/pushwars/coral-push.png',
    pushedImg: '/images/pushwars/coral-push.png',
    winImg: '/images/pushwars/coral-ready.png',
  },
];

const DEFAULT_PUSH_WARS_TEAM_NAMES = new Set([
  'team 1',
  'team 2',
  ...PUSH_WARS_CHARACTER_OPTIONS.map((o) => o.defaultTeamName.toLowerCase()),
]);

export function isDefaultPushWarsTeamName(name?: string | null): boolean {
  if (!name || !name.trim()) return true;
  return DEFAULT_PUSH_WARS_TEAM_NAMES.has(name.trim().toLowerCase());
}

const PW_BY_PWID: Record<PushWarsCharacterId, PushWarsCharacterOption> =
  PUSH_WARS_CHARACTER_OPTIONS.reduce((acc, opt) => {
    acc[opt.pwId] = opt;
    return acc;
  }, {} as Record<PushWarsCharacterId, PushWarsCharacterOption>);

export function resolvePushWarsCharacter(
  char?: SumoCharacterType | string | number | null,
  fallbackSide: 'left' | 'right' = 'left'
): PushWarsCharacterId {
  if (typeof char === 'number' && Number.isFinite(char) && char >= 1) {
    const idx = (Math.floor(char) - 1) % PUSH_WARS_CHARACTER_OPTIONS.length;
    return PUSH_WARS_CHARACTER_OPTIONS[idx]?.pwId ?? (fallbackSide === 'right' ? 'girl' : 'boy');
  }
  if (typeof char === 'string') {
    const trimmed = char.trim();
    const numeric = Number(trimmed);
    if (trimmed !== '' && Number.isFinite(numeric) && numeric >= 1) {
      const idx = (Math.floor(numeric) - 1) % PUSH_WARS_CHARACTER_OPTIONS.length;
      return PUSH_WARS_CHARACTER_OPTIONS[idx]?.pwId ?? (fallbackSide === 'right' ? 'girl' : 'boy');
    }
    const lower = trimmed.toLowerCase();
    const exactMatch = PUSH_WARS_CHARACTER_OPTIONS.find(
      (opt) => opt.id === lower || opt.pwId === lower || `pw_${opt.pwId}` === lower
    );
    if (exactMatch) return exactMatch.pwId;
    if (lower.includes('girl') || lower.includes('pink') || lower.includes('ninja') || lower.includes('wizard')) {
      return 'girl';
    }
    if (lower.includes('boy') || lower.includes('blue') || lower.includes('warrior')) {
      return 'boy';
    }
  }
  return fallbackSide === 'right' ? 'girl' : 'boy';
}

export function getPushWarsCharacterMeta(
  char?: SumoCharacterType | string | number | null,
  fallbackSide: 'left' | 'right' = 'left'
): PushWarsCharacterOption {
  const pwId = resolvePushWarsCharacter(char, fallbackSide);
  return PW_BY_PWID[pwId] || PUSH_WARS_CHARACTER_OPTIONS[0];
}

export function getContrastingPushWarsPair(
  leftCharacter?: SumoCharacterType | string | number | null,
  rightCharacter?: SumoCharacterType | string | number | null
): { leftMeta: PushWarsCharacterOption; rightMeta: PushWarsCharacterOption } {
  const leftMeta = getPushWarsCharacterMeta(leftCharacter, 'left');
  const rawRightMeta = getPushWarsCharacterMeta(rightCharacter, 'right');
  const rightMeta =
    rawRightMeta.pwId === leftMeta.pwId
      ? leftMeta.pwId === 'girl'
        ? PUSH_WARS_CHARACTER_OPTIONS[0]
        : PUSH_WARS_CHARACTER_OPTIONS[1]
      : rawRightMeta;
  return { leftMeta, rightMeta };
}

type PushMoveStyle = 'palm' | 'kick' | 'head';
type ArenaPose = 'push' | 'kick' | 'head' | 'pushed' | 'win';

type SpriteKey =
  | 'boy-ready'
  | 'boy-push'
  | 'boy-kick'
  | 'boy-pushed'
  | 'boy-win'
  | 'girl-ready'
  | 'girl-push'
  | 'girl-head'
  | 'girl-pushed'
  | 'girl-win'
  | 'volt-ready'
  | 'volt-push'
  | 'jade-ready'
  | 'jade-push'
  | 'blaze-ready'
  | 'blaze-push'
  | 'blaze-kick'
  | 'blaze-pushed'
  | 'nova-ready'
  | 'nova-push'
  | 'tango-ready'
  | 'tango-push'
  | 'aqua-ready'
  | 'aqua-push'
  | 'aqua-head'
  | 'aqua-pushed'
  | 'frost-ready'
  | 'frost-push'
  | 'berry-ready'
  | 'berry-push'
  | 'kiwi-ready'
  | 'kiwi-push'
  | 'coral-ready'
  | 'coral-push';

const SPRITE_URLS: Record<SpriteKey, string> = {
  'boy-ready': '/images/pushwars/boy-ready.png',
  'boy-push': '/images/pushwars/boy-push.png',
  'boy-kick': '/images/pushwars/boy-kick.png',
  'boy-pushed': '/images/pushwars/boy-pushed.png',
  'boy-win': '/images/pushwars/boy-win.png',
  'girl-ready': '/images/pushwars/girl-ready.png',
  'girl-push': '/images/pushwars/girl-push.png',
  'girl-head': '/images/pushwars/girl-head.png',
  'girl-pushed': '/images/pushwars/girl-pushed.png',
  'girl-win': '/images/pushwars/girl-win.png',
  'volt-ready': '/images/pushwars/volt-ready.png',
  'volt-push': '/images/pushwars/volt-push.png',
  'jade-ready': '/images/pushwars/jade-ready.png',
  'jade-push': '/images/pushwars/jade-push.png',
  'blaze-ready': '/images/pushwars/blaze-ready.png',
  'blaze-push': '/images/pushwars/blaze-push.png',
  'blaze-kick': '/images/pushwars/blaze-kick.png',
  'blaze-pushed': '/images/pushwars/blaze-pushed.png',
  'nova-ready': '/images/pushwars/nova-ready.png',
  'nova-push': '/images/pushwars/nova-push.png',
  'tango-ready': '/images/pushwars/tango-ready.png',
  'tango-push': '/images/pushwars/tango-push.png',
  'aqua-ready': '/images/pushwars/aqua-ready.png',
  'aqua-push': '/images/pushwars/aqua-push.png',
  'aqua-head': '/images/pushwars/aqua-head.png',
  'aqua-pushed': '/images/pushwars/aqua-pushed.png',
  'frost-ready': '/images/pushwars/frost-ready.png',
  'frost-push': '/images/pushwars/frost-push.png',
  'berry-ready': '/images/pushwars/berry-ready.png',
  'berry-push': '/images/pushwars/berry-push.png',
  'kiwi-ready': '/images/pushwars/kiwi-ready.png',
  'kiwi-push': '/images/pushwars/kiwi-push.png',
  'coral-ready': '/images/pushwars/coral-ready.png',
  'coral-push': '/images/pushwars/coral-push.png',
};

interface PalmAnchorSpec {
  palmFrontFromCenter: number;
  palmYRatio: number;
  defaultAspect: number;
}

const SPRITE_PALM_ANCHOR: Record<string, PalmAnchorSpec> = {
  'boy-push': { palmFrontFromCenter: 0.498, palmYRatio: 0.647, defaultAspect: 512 / 485 },
  'boy-kick': { palmFrontFromCenter: 0.495, palmYRatio: 0.48, defaultAspect: 411 / 512 },
  'boy-pushed': { palmFrontFromCenter: 0.213, palmYRatio: 0.706, defaultAspect: 505 / 512 },
  'girl-push': { palmFrontFromCenter: 0.5, palmYRatio: 0.635, defaultAspect: 488 / 512 },
  'girl-head': { palmFrontFromCenter: 0.495, palmYRatio: 0.66, defaultAspect: 393 / 512 },
  'girl-pushed': { palmFrontFromCenter: 0.5, palmYRatio: 0.717, defaultAspect: 499 / 512 },
  'volt-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.61, defaultAspect: 0.7304 },
  'jade-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.645, defaultAspect: 0.7155 },
  'blaze-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.686, defaultAspect: 0.7025 },
  'blaze-kick': { palmFrontFromCenter: 0.495, palmYRatio: 0.45, defaultAspect: 437 / 512 },
  'blaze-pushed': { palmFrontFromCenter: 0.28, palmYRatio: 0.68, defaultAspect: 439 / 512 },
  'nova-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.598, defaultAspect: 0.6652 },
  'tango-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.659, defaultAspect: 0.7973 },
  'aqua-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.658, defaultAspect: 0.761 },
  'aqua-head': { palmFrontFromCenter: 0.495, palmYRatio: 0.77, defaultAspect: 463 / 512 },
  'aqua-pushed': { palmFrontFromCenter: 0.495, palmYRatio: 0.63, defaultAspect: 1.0 },
  'frost-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.659, defaultAspect: 0.7464 },
  'berry-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.7, defaultAspect: 0.7464 },
  'kiwi-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.676, defaultAspect: 0.7111 },
  'coral-push': { palmFrontFromCenter: 0.497, palmYRatio: 0.689, defaultAspect: 0.698 },
};

function hasDedicatedSprite(charId: PushWarsCharacterId, pose: 'kick' | 'head' | 'pushed'): boolean {
  if (pose === 'kick') return charId === 'blaze' || charId === 'boy';
  if (pose === 'head') return charId === 'aqua' || charId === 'girl';
  if (pose === 'pushed') return charId === 'boy' || charId === 'girl' || charId === 'blaze' || charId === 'aqua';
  return false;
}

function getPalmAnchor(charId: PushWarsCharacterId, pose: Exclude<ArenaPose, 'win'>): PalmAnchorSpec {
  return (
    SPRITE_PALM_ANCHOR[`${charId}-${pose}`] ||
    SPRITE_PALM_ANCHOR[`${charId}-push`] ||
    SPRITE_PALM_ANCHOR['boy-push']
  );
}

function resolveArenaSpriteKey(
  charId: PushWarsCharacterId,
  pose: ArenaPose
): SpriteKey {
  if (pose === 'win') {
    if (charId === 'boy') return 'boy-win';
    if (charId === 'girl') return 'girl-win';
    return `${charId}-ready` as SpriteKey;
  }
  if (pose === 'kick') {
    if (charId === 'blaze') return 'blaze-kick';
    if (charId === 'boy') return 'boy-kick';
    return `${charId}-push` as SpriteKey;
  }
  if (pose === 'head') {
    if (charId === 'aqua') return 'aqua-head';
    if (charId === 'girl') return 'girl-head';
    return `${charId}-push` as SpriteKey;
  }
  if (pose === 'pushed') {
    if (charId === 'boy') return 'boy-pushed';
    if (charId === 'girl') return 'girl-pushed';
    if (charId === 'blaze') return 'blaze-pushed';
    if (charId === 'aqua') return 'aqua-pushed';
    return `${charId}-push` as SpriteKey;
  }
  return `${charId}-push` as SpriteKey;
}

function pickNextPushMoveStyle(charId: PushWarsCharacterId, moveCount: number): PushMoveStyle {
  if (hasDedicatedSprite(charId, 'kick')) {
    const seq: PushMoveStyle[] = ['kick', 'palm', 'kick', 'head'];
    return seq[moveCount % seq.length];
  }
  if (hasDedicatedSprite(charId, 'head')) {
    const seq: PushMoveStyle[] = ['head', 'palm', 'head', 'kick'];
    return seq[moveCount % seq.length];
  }
  const seq: PushMoveStyle[] = ['kick', 'head', 'palm'];
  return seq[moveCount % seq.length];
}

const spriteCache: Partial<Record<SpriteKey, HTMLImageElement>> = {};
let spritesPreloaded = false;

export function preloadPushWarsSprites(): void {
  if (typeof window === 'undefined' || spritesPreloaded) return;
  spritesPreloaded = true;
  (Object.keys(SPRITE_URLS) as SpriteKey[]).forEach((key) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = SPRITE_URLS[key];
    spriteCache[key] = img;
  });
}

function getSprite(key: SpriteKey): HTMLImageElement | null {
  if (typeof window === 'undefined') return null;
  if (!spriteCache[key]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = SPRITE_URLS[key];
    spriteCache[key] = img;
  }
  const el = spriteCache[key];
  return el && el.complete && el.naturalWidth > 0 ? el : null;
}

export interface PushWarsAvatarIconProps {
  character?: SumoCharacterType | string | number | null;
  fallbackSide?: 'left' | 'right';
  pose?: 'ready' | 'push' | 'pushed' | 'win';
  size?: number;
  fill?: boolean;
  flipX?: boolean;
  className?: string;
}

export const PushWarsAvatarIcon: React.FC<PushWarsAvatarIconProps> = ({
  character,
  fallbackSide = 'left',
  pose = 'ready',
  size = 64,
  fill = false,
  flipX = false,
  className = '',
}) => {
  const meta = getPushWarsCharacterMeta(character, fallbackSide);
  const src =
    pose === 'ready'
      ? meta.readyImg
      : pose === 'win'
      ? meta.winImg
      : pose === 'pushed'
      ? meta.pushedImg
      : meta.img;

  return (
    <img
      src={src}
      alt={meta.label}
      draggable={false}
      referrerPolicy="no-referrer"
      style={{
        ...(fill ? {} : { width: size, height: size }),
        transform: flipX ? 'scaleX(-1)' : undefined,
      }}
      className={`object-contain select-none pointer-events-none drop-shadow-[0_6px_12px_rgba(15,23,42,0.34)] ${className}`}
    />
  );
};

export interface PushWarsEvent {
  id: number;
  pusher: 'left' | 'right';
  delta: number;
  isSuper?: boolean;
  isSelfPenalty?: boolean;
}

export interface PushWarsEnvironmentProps {
  pushPos: number;
  winner: string | null;
  winnerSide?: 'left' | 'right' | null;
  isRumbling?: boolean;
  leftCharacter?: SumoCharacterType | string | number | null;
  rightCharacter?: SumoCharacterType | string | number | null;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}

export const PushWarsEnvironment: React.FC<PushWarsEnvironmentProps> = ({
  pushPos,
  winner,
  winnerSide = null,
  isRumbling = false,
  leftCharacter,
  rightCharacter,
  containerRef,
  children,
}) => {
  const clamped = Math.max(0, Math.min(100, pushPos));
  const internalRef = useRef<HTMLDivElement | null>(null);

  const assignRef = (el: HTMLDivElement | null) => {
    internalRef.current = el;
    if (containerRef) {
      (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    }
  };

  const { leftMeta, rightMeta } = getContrastingPushWarsPair(leftCharacter, rightCharacter);

  const blueWinningAll =
    winnerSide === 'left'
      ? true
      : winnerSide === 'right'
      ? false
      : clamped >= 99.5 || winner === 'Blue Team';
  const pinkWinningAll =
    winnerSide === 'right'
      ? true
      : winnerSide === 'left'
      ? false
      : clamped <= 0.5 || winner === 'Pink Team' || winner === 'Red Team';
  const isVictory = blueWinningAll || pinkWinningAll;

  useEffect(() => {
    const el = internalRef.current;
    if (!el) return;
    if (!containerRef || !el.style.getPropertyValue('--pw-split')) {
      const targetPct = blueWinningAll ? 100 : pinkWinningAll ? 0 : clamped;
      el.style.setProperty('--pw-split', `${targetPct}%`);
      el.style.setProperty('--pw-divider-opacity', isVictory ? '0' : '1');
    }
  }, [clamped, containerRef, blueWinningAll, pinkWinningAll, isVictory]);

  return (
    <div
      ref={assignRef}
      className={`relative w-full h-full flex-1 flex flex-col justify-between overflow-hidden select-none p-1 sm:p-2 md:p-3 transition-transform duration-100 ${
        isRumbling ? 'scale-[1.008]' : 'scale-100'
      }`}
    >
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: rightMeta.territoryGradient,
          }}
        >
          <div
            className="absolute inset-0 opacity-45"
            style={{
              background:
                'radial-gradient(circle at 78% 34%, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0) 58%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-[15%] bg-white/24 border-t-2 border-white/40" />
        </div>

        <div
          className="absolute inset-y-0 left-0 overflow-hidden"
          style={{
            width: 'var(--pw-split, 50%)',
            background: leftMeta.territoryGradient,
          }}
        >
          <div
            className="absolute inset-0 opacity-48"
            style={{
              background:
                'radial-gradient(circle at 26% 34%, rgba(255,255,255,0.64) 0%, rgba(255,255,255,0) 58%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-[15%] bg-white/26 border-t-2 border-white/42" />
        </div>

        {isVictory && (
          <div
            className="absolute inset-0 opacity-45 animate-spin"
            style={{
              animationDuration: '24s',
              background:
                'repeating-conic-gradient(from 0deg at 50% 48%, rgba(255,255,255,0.36) 0deg 12deg, rgba(255,255,255,0) 12deg 24deg)',
            }}
          />
        )}

        <div
          className="absolute inset-y-0 -translate-x-1/2 w-[5px] sm:w-[6px] bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] transition-opacity duration-150"
          style={{
            left: 'var(--pw-split, 50%)',
            opacity: 'var(--pw-divider-opacity, 1)',
          }}
        />
      </div>

      <div className="relative z-10 w-full h-full flex-1 flex flex-col justify-between min-h-0">
        {children}
      </div>
    </div>
  );
};

export interface PushWarsArena3DProps {
  pushPos: number;
  winner: string | null;
  winnerSide?: 'left' | 'right' | null;
  leftPushing?: boolean;
  rightPushing?: boolean;
  leftStunned?: boolean;
  rightStunned?: boolean;
  leftFrozen?: boolean;
  rightFrozen?: boolean;
  leftCharacter?: SumoCharacterType;
  rightCharacter?: SumoCharacterType;
  leftTeamMembers?: ArenaTeamMember[];
  rightTeamMembers?: ArenaTeamMember[];
  leftName?: string;
  rightName?: string;
  leftStreak?: number;
  rightStreak?: number;
  pushEvent?: PushWarsEvent | null;
  powerCallout?: string | null;
  lastPusherBanner?: { name: string; side: 'left' | 'right'; id: number } | null;
  envContainerRef?: React.RefObject<HTMLDivElement | null>;
  compact?: boolean;
  mini?: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'star' | 'circle' | 'streak';
  rot: number;
  vrot: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  tint: string;
}

interface SweatDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface SpeedLine {
  x: number;
  y: number;
  len: number;
  dir: 1 | -1;
  color: string;
  life: number;
  maxLife: number;
  thickness: number;
}

interface SkidStreak {
  x: number;
  y: number;
  len: number;
  life: number;
  maxLife: number;
}

interface ComicPop {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  stroke: string;
  scale: number;
  rot: number;
  life: number;
  maxLife: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rot: number;
  vrot: number;
  wobble: number;
}

interface FloorRipple {
  x: number;
  y: number;
  rx: number;
  maxRx: number;
  color: string;
  life: number;
  maxLife: number;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rot: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawJaggedStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  points: number,
  outerR: number,
  innerR: number,
  rot: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR * (0.9 + ((i * 7) % 3) * 0.1) : innerR;
    const angle = (i * Math.PI) / points;
    if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
    else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.restore();
}

function drawForkedLightning(
  ctx: CanvasRenderingContext2D,
  x: number,
  yStart: number,
  yEnd: number,
  jitter: number,
  seed: number,
  color: string,
  width: number
) {
  const segments = 9;
  const dy = (yEnd - yStart) / segments;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, yStart);
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const wave = Math.sin(seed * 13.7 + i * 4.9) * Math.cos(seed * 5.3 + i * 2.1);
    const nextX = x + (i === segments ? 0 : wave * jitter * (1 - Math.abs(t - 0.5) * 0.7));
    const nextY = yStart + dy * i;
    ctx.lineTo(nextX, nextY);
    if (i === 3 || i === 6) {
      const bDir = wave >= 0 ? 1 : -1;
      ctx.moveTo(nextX, nextY);
      ctx.lineTo(nextX + bDir * jitter * 0.85, nextY + dy * 0.75);
      ctx.moveTo(nextX, nextY);
    }
  }
  ctx.stroke();

  ctx.shadowBlur = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.2, width * 0.45);
  ctx.stroke();
  ctx.restore();
}

export const PushWarsArena3D: React.FC<PushWarsArena3DProps> = ({
  pushPos,
  winner,
  winnerSide = null,
  leftPushing = false,
  rightPushing = false,
  leftStunned = false,
  rightStunned = false,
  leftCharacter,
  rightCharacter,
  leftName = 'Blue Team',
  rightName = 'Pink Team',
  leftStreak = 0,
  rightStreak = 0,
  pushEvent = null,
  powerCallout = null,
  lastPusherBanner = null,
  envContainerRef,
  compact = false,
  mini = false,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    pushPos,
    winner,
    winnerSide,
    leftPushing,
    rightPushing,
    leftStunned,
    rightStunned,
    leftChar: resolvePushWarsCharacter(leftCharacter, 'left'),
    rightChar: resolvePushWarsCharacter(rightCharacter, 'right'),
    leftName,
    rightName,
    leftStreak,
    rightStreak,
    compact,
    mini,
    envContainerRef,
  });

  propsRef.current = {
    pushPos,
    winner,
    winnerSide,
    leftPushing,
    rightPushing,
    leftStunned,
    rightStunned,
    leftChar: resolvePushWarsCharacter(leftCharacter, 'left'),
    rightChar: resolvePushWarsCharacter(rightCharacter, 'right'),
    leftName,
    rightName,
    leftStreak,
    rightStreak,
    compact,
    mini,
    envContainerRef,
  };

  const simRef = useRef({
    smoothPos: Math.max(0, Math.min(100, pushPos)),
    prevTargetPos: Math.max(0, Math.min(100, pushPos)),
    lastEventId: -1,
    elapsed: 0,
    leftPushTimer: 0,
    rightPushTimer: 0,
    leftMoveStyle: 'palm' as PushMoveStyle,
    rightMoveStyle: 'palm' as PushMoveStyle,
    leftMoveCount: 0,
    rightMoveCount: 0,
    leftPushedBackTimer: 0,
    rightPushedBackTimer: 0,
    leftSuperTimer: 0,
    rightSuperTimer: 0,
    lastLeftPushAt: -10,
    lastRightPushAt: -10,
    mutualClashTimer: 0,
    mutualClashPower: 0,
    clashSparkAccum: 0,
    dangerSweatAccum: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    victoryTime: 0,
    confettiSpawned: false,
    lastSplitX: -1,
    lastContactY: -1,
    lastFloorY: -1,
    lastEnvSplitPct: Math.max(0, Math.min(100, pushPos)),
    sparks: [] as SparkParticle[],
    dust: [] as DustPuff[],
    sweat: [] as SweatDrop[],
    rings: [] as ShockRing[],
    speedLines: [] as SpeedLine[],
    skids: [] as SkidStreak[],
    pops: [] as ComicPop[],
    confetti: [] as ConfettiPiece[],
    floorRipples: [] as FloorRipple[],
  });

  useEffect(() => {
    preloadPushWarsSprites();
  }, []);

  useEffect(() => {
    if (!pushEvent || pushEvent.id === simRef.current.lastEventId) return;
    simRef.current.lastEventId = pushEvent.id;

    const sim = simRef.current;
    const canvas = canvasRef.current;
    const W = canvas ? canvas.clientWidth || 800 : 800;
    const H = canvas ? canvas.clientHeight || 420 : 420;
    const splitX = sim.lastSplitX > 0 ? sim.lastSplitX : (sim.smoothPos / 100) * W;
    const floorY = sim.lastFloorY > 0 ? sim.lastFloorY : H * 0.86;
    const contactY = sim.lastContactY > 0 ? sim.lastContactY : H * 0.42;

    const isLeft = pushEvent.pusher === 'left';
    const isSuper = Boolean(pushEvent.isSuper) || Math.abs(pushEvent.delta) >= 14;
    const isSelfPenalty = Boolean(pushEvent.isSelfPenalty);

    if (isSelfPenalty) {
      if (isLeft) {
        sim.leftPushedBackTimer = 0.65;
        sim.rightPushTimer = 0.45;
      } else {
        sim.rightPushedBackTimer = 0.65;
        sim.leftPushTimer = 0.45;
      }
      sim.shakeTime = 0.22;
      sim.shakeIntensity = 5;
      const slipX = isLeft ? splitX - W * 0.08 : splitX + W * 0.08;
      for (let i = 0; i < 4; i++) {
        sim.sweat.push({
          x: slipX + (Math.random() - 0.5) * 32,
          y: contactY - H * 0.14 + (Math.random() - 0.5) * 20,
          vx: (isLeft ? -1 : 1) * (50 + Math.random() * 80),
          vy: -90 - Math.random() * 70,
          size: 5 + Math.random() * 4,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.2,
        });
      }
      sim.pops.push({
        text: 'SLIP!',
        x: slipX,
        y: contactY - H * 0.2,
        vy: -55,
        color: '#fde047',
        stroke: '#78350f',
        scale: 0.9,
        rot: (Math.random() - 0.5) * 0.25,
        life: 0,
        maxLife: 0.72,
      });
      return;
    }

    const nowT = sim.elapsed;
    let chosenStyle: PushMoveStyle = 'palm';
    if (isLeft) {
      chosenStyle = pickNextPushMoveStyle(propsRef.current.leftChar, sim.leftMoveCount++);
      sim.leftMoveStyle = chosenStyle;
      sim.leftPushTimer = isSuper ? 0.96 : 0.74;
      sim.rightPushedBackTimer = isSuper ? 1.05 : 0.82;
      if (isSuper) sim.leftSuperTimer = 1.05;
      sim.lastLeftPushAt = nowT;
    } else {
      chosenStyle = pickNextPushMoveStyle(propsRef.current.rightChar, sim.rightMoveCount++);
      sim.rightMoveStyle = chosenStyle;
      sim.rightPushTimer = isSuper ? 0.96 : 0.74;
      sim.leftPushedBackTimer = isSuper ? 1.05 : 0.82;
      if (isSuper) sim.rightSuperTimer = 1.05;
      sim.lastRightPushAt = nowT;
    }
    if (chosenStyle === 'kick') {
      playPushWarsSFX('kick_push', isSuper ? 1.25 : 1);
    } else if (chosenStyle === 'head') {
      playPushWarsSFX('head_push', isSuper ? 1.25 : 1);
    }

    const oppositeLast = isLeft ? sim.lastRightPushAt : sim.lastLeftPushAt;
    const isMutualClash = nowT - oppositeLast <= 1.65;

    const leftMeta = getPushWarsCharacterMeta(propsRef.current.leftChar, 'left');
    const rightMeta = getPushWarsCharacterMeta(propsRef.current.rightChar, 'right');

    if (isMutualClash) {
      sim.mutualClashTimer = Math.max(sim.mutualClashTimer, isSuper ? 1.35 : 1.15);
      sim.mutualClashPower = Math.min(1, Math.max(sim.mutualClashPower, isSuper ? 1 : 0.85));
      sim.shakeTime = Math.max(sim.shakeTime, 0.42);
      sim.shakeIntensity = Math.max(sim.shakeIntensity, isSuper ? 14 : 11);
      playPushWarsSFX('clash_together', isSuper ? 1.2 : 1);

      sim.floorRipples.push(
        {
          x: splitX - Math.min(110, W * 0.11),
          y: floorY,
          rx: 14,
          maxRx: Math.min(130, W * 0.14),
          color: leftMeta.color,
          life: 0,
          maxLife: 0.52,
        },
        {
          x: splitX + Math.min(110, W * 0.11),
          y: floorY,
          rx: 14,
          maxRx: Math.min(130, W * 0.14),
          color: rightMeta.color,
          life: 0,
          maxLife: 0.52,
        }
      );

      const clashColors = ['#ffffff', '#fde047', leftMeta.color, rightMeta.color, '#fbbf24'];
      for (let i = 0; i < 28; i++) {
        const upOrDown = Math.random() < 0.72 ? -1 : 1;
        sim.sparks.push({
          x: splitX + (Math.random() - 0.5) * 18,
          y: contactY + (Math.random() - 0.5) * 32,
          vx: (Math.random() - 0.5) * 260,
          vy: upOrDown * (130 + Math.random() * 290),
          size: 6 + Math.random() * 10,
          color: clashColors[i % clashColors.length],
          life: 0,
          maxLife: 0.45 + Math.random() * 0.35,
          shape: i % 3 === 0 ? 'star' : i % 3 === 1 ? 'streak' : 'circle',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 14,
        });
      }

      [-1, 1].forEach((sideDir) => {
        for (let d = 0; d < 6; d++) {
          sim.dust.push({
            x: splitX + sideDir * (W * 0.08 + Math.random() * W * 0.06),
            y: floorY - 4 - Math.random() * 16,
            vx: sideDir * (45 + Math.random() * 95),
            vy: -28 - Math.random() * 52,
            radius: 10 + Math.random() * 15,
            life: 0,
            maxLife: 0.48 + Math.random() * 0.28,
            tint: 'rgba(255,255,255,0.9)',
          });
        }
      });

      const clashWords = ['⚡ CLASH!!', '🔥 POWER LOCK!', '💥 HEAD TO HEAD!'];
      sim.pops.push({
        text: clashWords[Math.floor(Math.random() * clashWords.length)],
        x: splitX,
        y: contactY - H * 0.25,
        vy: -48,
        color: '#fef08a',
        stroke: '#0f172a',
        scale: isSuper ? 1.25 : 1.12,
        rot: (Math.random() - 0.5) * 0.14,
        life: 0,
        maxLife: 0.92,
      });
    } else {
      sim.shakeTime = Math.max(sim.shakeTime, isSuper ? 0.34 : 0.22);
      sim.shakeIntensity = Math.max(sim.shakeIntensity, isSuper ? 12 : 7);
    }

    const pushDir: 1 | -1 = isLeft ? 1 : -1;
    const activeMeta = isLeft ? leftMeta : rightMeta;
    const primaryColor = activeMeta.color;
    const brightColor = activeMeta.lightColor;

    sim.rings.push({
      x: splitX,
      y: contactY,
      radius: 12,
      maxRadius: isSuper ? Math.min(200, H * 0.44) : Math.min(135, H * 0.3),
      color: '#ffffff',
      lineWidth: isSuper ? 8 : 5,
      life: 0,
      maxLife: isSuper ? 0.5 : 0.38,
    });
    sim.rings.push({
      x: splitX + pushDir * 10,
      y: contactY,
      radius: 8,
      maxRadius: isSuper ? Math.min(250, H * 0.54) : Math.min(165, H * 0.36),
      color: isSuper ? '#fde047' : primaryColor,
      lineWidth: isSuper ? 6 : 4,
      life: 0,
      maxLife: isSuper ? 0.58 : 0.44,
    });

    const sparkCount = isSuper ? 26 : 16;
    const sparkPalette = ['#ffffff', '#fde047', primaryColor, brightColor];
    for (let i = 0; i < sparkCount; i++) {
      const spreadAngle = (Math.random() - 0.5) * 1.45;
      const speed = (isSuper ? 220 : 150) + Math.random() * 240;
      sim.sparks.push({
        x: splitX + (Math.random() - 0.5) * 14,
        y: contactY + (Math.random() - 0.5) * 34,
        vx: Math.cos(spreadAngle) * speed * pushDir,
        vy: Math.sin(spreadAngle) * speed - 45,
        size: (isSuper ? 8 : 6) + Math.random() * 8,
        color: sparkPalette[i % sparkPalette.length],
        life: 0,
        maxLife: 0.4 + Math.random() * 0.3,
        shape: i % 2 === 0 ? 'star' : 'circle',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
      });
    }

    const lineCount = isSuper ? 14 : 8;
    for (let i = 0; i < lineCount; i++) {
      sim.speedLines.push({
        x: isLeft
          ? Math.max(0, splitX - Math.random() * W * 0.42)
          : Math.min(W, splitX + Math.random() * W * 0.42),
        y: H * (0.2 + Math.random() * 0.62),
        len: 45 + Math.random() * (isSuper ? 120 : 75),
        dir: pushDir,
        color: i % 3 === 0 ? '#fde047' : '#ffffff',
        life: 0,
        maxLife: 0.28 + Math.random() * 0.16,
        thickness: isSuper ? 4 : 2.5,
      });
    }

    const defenderX = splitX + pushDir * Math.min(125, W * 0.12);
    const dustCount = isSuper ? 11 : 7;
    for (let i = 0; i < dustCount; i++) {
      sim.dust.push({
        x: defenderX + pushDir * (Math.random() * 34 - 10),
        y: floorY - 4 - Math.random() * 14,
        vx: pushDir * (35 + Math.random() * 95),
        vy: -25 - Math.random() * 60,
        radius: (isSuper ? 13 : 9) + Math.random() * 14,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.3,
        tint: 'rgba(255,255,255,0.9)',
      });
    }

    for (let s = 0; s < (isSuper ? 4 : 2); s++) {
      sim.skids.push({
        x: defenderX - pushDir * (14 + s * 16),
        y: floorY + 2 + (s % 2) * 7,
        len: (isSuper ? 44 : 28) + Math.random() * 24,
        life: 0,
        maxLife: 0.55,
      });
    }

    const sweatCount = isSuper ? 6 : 3;
    for (let w = 0; w < sweatCount; w++) {
      sim.sweat.push({
        x: defenderX + (Math.random() - 0.5) * 34,
        y: contactY - H * 0.14 + (Math.random() - 0.5) * 24,
        vx: pushDir * (55 + Math.random() * 90),
        vy: -110 - Math.random() * 80,
        size: 5 + Math.random() * 4,
        life: 0,
        maxLife: 0.52 + Math.random() * 0.22,
      });
    }

    sim.floorRipples.push({
      x: splitX - pushDir * Math.min(105, W * 0.1),
      y: floorY,
      rx: 12,
      maxRx: isSuper ? 115 : 78,
      color: isSuper ? '#fde047' : '#ffffff',
      life: 0,
      maxLife: 0.42,
    });

    if (!isMutualClash) {
      const words = isSuper
        ? chosenStyle === 'kick'
          ? ['MEGA KICK!', 'SUPER KICK!']
          : chosenStyle === 'head'
          ? ['MEGA HEADBUTT!', 'HEAD SLAM!']
          : ['MEGA PUSH!', 'POWER SURGE!']
        : chosenStyle === 'kick'
        ? ['KICK PUSH!', 'BOOT SHOVE!']
        : chosenStyle === 'head'
        ? ['HEAD PUSH!', 'BONK PUSH!']
        : ['PUSH!', 'STRONG!', 'BOOM!'];
      sim.pops.push({
        text: words[Math.floor(Math.random() * words.length)],
        x: splitX + pushDir * 18,
        y: contactY - H * 0.22,
        vy: -56,
        color: isSuper ? '#fde047' : '#ffffff',
        stroke: activeMeta.accent,
        scale: isSuper ? 1.18 : 0.98,
        rot: pushDir * -0.1 + (Math.random() - 0.5) * 0.1,
        life: 0,
        maxLife: 0.78,
      });
    }
  }, [pushEvent]);

  useEffect(() => {
    const sim = simRef.current;
    const clamped = Math.max(0, Math.min(100, pushPos));
    const diff = clamped - sim.prevTargetPos;
    sim.prevTargetPos = clamped;
    if (Math.abs(diff) >= 1.5 && sim.leftPushTimer <= 0.1 && sim.rightPushTimer <= 0.1) {
      const isLeft = diff > 0;
      const nowT = sim.elapsed;
      if (isLeft) {
        sim.leftMoveStyle = pickNextPushMoveStyle(propsRef.current.leftChar, sim.leftMoveCount++);
        sim.leftPushTimer = 0.62;
        sim.rightPushedBackTimer = 0.68;
        if (nowT - sim.lastRightPushAt <= 1.55) {
          sim.mutualClashTimer = Math.max(sim.mutualClashTimer, 0.95);
          sim.mutualClashPower = Math.max(sim.mutualClashPower, 0.8);
          playPushWarsSFX('clash_together', 0.9);
        }
        sim.lastLeftPushAt = nowT;
      } else {
        sim.rightMoveStyle = pickNextPushMoveStyle(propsRef.current.rightChar, sim.rightMoveCount++);
        sim.rightPushTimer = 0.62;
        sim.leftPushedBackTimer = 0.68;
        if (nowT - sim.lastLeftPushAt <= 1.55) {
          sim.mutualClashTimer = Math.max(sim.mutualClashTimer, 0.95);
          sim.mutualClashPower = Math.max(sim.mutualClashPower, 0.8);
          playPushWarsSFX('clash_together', 0.9);
        }
        sim.lastRightPushAt = nowT;
      }
    }
  }, [pushPos]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    resize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
    }
    window.addEventListener('resize', resize);

    const frame = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const p = propsRef.current;
      const sim = simRef.current;
      sim.elapsed += dt;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = canvas.width / dpr;
      const H = canvas.height / dpr;

      const targetPos = Math.max(0, Math.min(100, p.pushPos));
      let blueWonAll = false;
      let pinkWonAll = false;
      if (p.winnerSide === 'left') {
        blueWonAll = true;
      } else if (p.winnerSide === 'right') {
        pinkWonAll = true;
      } else if (targetPos >= 99.5) {
        blueWonAll = true;
      } else if (targetPos <= 0.5) {
        pinkWonAll = true;
      } else if (p.winner) {
        if (p.winner === 'Blue Team') {
          blueWonAll = true;
        } else if (p.winner === 'Red Team' || p.winner === 'Pink Team') {
          pinkWonAll = true;
        } else if (p.leftName && p.winner === p.leftName && p.winner !== p.rightName) {
          blueWonAll = true;
        } else if (p.rightName && p.winner === p.rightName && p.winner !== p.leftName) {
          pinkWonAll = true;
        }
      }
      const anyWonAll = blueWonAll || pinkWonAll;

      const effectiveTarget = blueWonAll ? 100 : pinkWonAll ? 0 : targetPos;
      const lerpSpeed = anyWonAll ? 8.5 : 10.5;
      sim.smoothPos += (effectiveTarget - sim.smoothPos) * Math.min(1, dt * lerpSpeed);
      if (Math.abs(effectiveTarget - sim.smoothPos) < 0.08) {
        sim.smoothPos = effectiveTarget;
      }

      const charBaseH = Math.max(
        p.mini ? 64 : 80,
        Math.min(H * (p.compact ? 0.66 : p.mini ? 0.66 : 0.72), W * 0.27, 390)
      );
      const baseLeftW = charBaseH * getPalmAnchor(p.leftChar, 'push').defaultAspect;
      const baseRightW = charBaseH * getPalmAnchor(p.rightChar, 'push').defaultAspect;
      const edgePad = p.mini ? 8 : 16;

      // Exact 5-push division:
      // Pushes 1..4 divide [10..90] into 4 equal steps across [minPlaySplitX, maxPlaySplitX]
      // so both characters remain clearly visible; push 5 sweeps cleanly across outer padding to 100% / 0%!
      const safeMargin = Math.min(
        W * 0.24,
        Math.max(baseLeftW, baseRightW) * 0.92 + edgePad
      );
      const minPlaySplitX = safeMargin;
      const maxPlaySplitX = Math.max(minPlaySplitX, W - safeMargin);

      const envEl = p.envContainerRef?.current;
      const envRect = envEl ? envEl.getBoundingClientRect() : null;
      const canvasRect = envEl ? canvas.getBoundingClientRect() : null;
      const cssScaleX = canvasRect ? canvasRect.width / Math.max(1, W) : 1;
      const padLeftCanvas =
        envRect && canvasRect ? Math.max(0, canvasRect.left - envRect.left) / Math.max(0.001, cssScaleX) : 0;
      const padRightCanvas =
        envRect && canvasRect ? Math.max(0, envRect.right - canvasRect.right) / Math.max(0.001, cssScaleX) : 0;

      let splitX: number;
      if (sim.smoothPos >= 90) {
        const sweepT = Math.min(1, Math.max(0, (sim.smoothPos - 90) / 10));
        splitX = maxPlaySplitX + sweepT * (W + padRightCanvas - maxPlaySplitX);
      } else if (sim.smoothPos <= 10) {
        const sweepT = Math.min(1, Math.max(0, (10 - sim.smoothPos) / 10));
        splitX = minPlaySplitX - sweepT * (minPlaySplitX + padLeftCanvas);
      } else {
        const playT = (sim.smoothPos - 10) / 80;
        splitX = minPlaySplitX + playT * (maxPlaySplitX - minPlaySplitX);
      }

      const fullySwept =
        (blueWonAll && sim.smoothPos >= 99.3) || (pinkWonAll && sim.smoothPos <= 0.7);
      const floorY = H * (p.mini ? 0.87 : 0.86);
      const contactY = floorY - charBaseH * 0.64;

      sim.lastSplitX = splitX;
      sim.lastFloorY = floorY;
      sim.lastContactY = contactY;

      if (envEl && envRect && canvasRect) {
        if (fullySwept) {
          const exactPct = blueWonAll ? 100 : 0;
          sim.lastEnvSplitPct = exactPct;
          envEl.style.setProperty('--pw-split', `${exactPct}%`);
          envEl.style.setProperty('--pw-divider-opacity', '0');
        } else {
          const screenSplitX = canvasRect.left + splitX * cssScaleX;
          const envSplitPct = Math.max(
            0,
            Math.min(100, ((screenSplitX - envRect.left) / Math.max(1, envRect.width)) * 100)
          );
          sim.lastEnvSplitPct = envSplitPct;
          envEl.style.setProperty('--pw-split', `${envSplitPct.toFixed(3)}%`);
          envEl.style.setProperty('--pw-divider-opacity', '1');
        }
      }

      sim.leftPushTimer = Math.max(0, sim.leftPushTimer - dt);
      sim.rightPushTimer = Math.max(0, sim.rightPushTimer - dt);
      sim.leftPushedBackTimer = Math.max(0, sim.leftPushedBackTimer - dt);
      sim.rightPushedBackTimer = Math.max(0, sim.rightPushedBackTimer - dt);
      sim.leftSuperTimer = Math.max(0, sim.leftSuperTimer - dt);
      sim.rightSuperTimer = Math.max(0, sim.rightSuperTimer - dt);
      sim.shakeTime = Math.max(0, sim.shakeTime - dt);

      const bothActivelyPushing =
        !anyWonAll &&
        ((p.leftPushing && p.rightPushing) ||
          (sim.leftPushTimer > 0.08 && sim.rightPushTimer > 0.08));

      if (bothActivelyPushing) {
        sim.mutualClashTimer = Math.max(sim.mutualClashTimer, 0.45);
        sim.mutualClashPower = Math.min(1, sim.mutualClashPower + dt * 4.5);
      } else if (sim.mutualClashTimer > 0) {
        sim.mutualClashTimer = Math.max(0, sim.mutualClashTimer - dt);
        sim.mutualClashPower = Math.max(0, Math.min(1, sim.mutualClashTimer / 0.85));
      } else {
        sim.mutualClashPower = Math.max(0, sim.mutualClashPower - dt * 3);
      }

      if (!anyWonAll && sim.mutualClashPower > 0.12) {
        sim.clashSparkAccum += dt * (18 + sim.mutualClashPower * 24);
        while (sim.clashSparkAccum >= 1) {
          sim.clashSparkAccum -= 1;
          const colors = ['#ffffff', '#fde047', '#38bdf8', '#f472b6'];
          sim.sparks.push({
            x: splitX + (Math.random() - 0.5) * 14,
            y: contactY + (Math.random() - 0.5) * 30,
            vx: (Math.random() - 0.5) * 210,
            vy: -90 - Math.random() * 210,
            size: 4 + Math.random() * 7,
            color: colors[Math.floor(Math.random() * colors.length)],
            life: 0,
            maxLife: 0.32 + Math.random() * 0.25,
            shape: Math.random() < 0.5 ? 'star' : 'circle',
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 14,
          });
          if (Math.random() < 0.35) {
            const sideDir = Math.random() < 0.5 ? -1 : 1;
            sim.dust.push({
              x: splitX + sideDir * (Math.min(100, W * 0.09) + Math.random() * 24),
              y: floorY - 5,
              vx: sideDir * (30 + Math.random() * 65),
              vy: -20 - Math.random() * 38,
              radius: 7 + Math.random() * 10,
              life: 0,
              maxLife: 0.42,
              tint: 'rgba(255,255,255,0.82)',
            });
          }
        }
      }

      if (anyWonAll) {
        sim.victoryTime += dt;
        if (!sim.confettiSpawned) {
          sim.confettiSpawned = true;
          const confettiColors = [
            '#fde047',
            '#38bdf8',
            '#f472b6',
            '#ffffff',
            '#4ade80',
            '#fb923c',
          ];
          for (let i = 0; i < 75; i++) {
            sim.confetti.push({
              x: Math.random() * W,
              y: -20 - Math.random() * H * 0.65,
              vx: (Math.random() - 0.5) * 90,
              vy: 95 + Math.random() * 155,
              w: 7 + Math.random() * 7,
              h: 11 + Math.random() * 10,
              color: confettiColors[i % confettiColors.length],
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 9,
              wobble: Math.random() * Math.PI * 2,
            });
          }
        }
      } else {
        sim.victoryTime = 0;
        sim.confettiSpawned = false;
        if (sim.confetti.length > 0) sim.confetti.length = 0;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      if (sim.shakeTime > 0 || sim.mutualClashPower > 0.35) {
        const amp = Math.max(
          sim.shakeTime > 0 ? sim.shakeIntensity * Math.min(1, sim.shakeTime * 3.2) : 0,
          sim.mutualClashPower > 0.35 ? sim.mutualClashPower * 4.5 : 0
        );
        ctx.translate(0, (Math.random() - 0.5) * amp * 0.85);
      }

      for (let i = sim.speedLines.length - 1; i >= 0; i--) {
        const sl = sim.speedLines[i];
        sl.life += dt;
        if (sl.life >= sl.maxLife) {
          sim.speedLines.splice(i, 1);
          continue;
        }
        sl.x += sl.dir * 520 * dt;
        const alpha = (1 - sl.life / sl.maxLife) * 0.72;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sl.color;
        ctx.lineWidth = sl.thickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sl.x, sl.y);
        ctx.lineTo(sl.x - sl.dir * sl.len, sl.y);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = sim.skids.length - 1; i >= 0; i--) {
        const sk = sim.skids[i];
        sk.life += dt;
        if (sk.life >= sk.maxLife) {
          sim.skids.splice(i, 1);
          continue;
        }
        const a = (1 - sk.life / sk.maxLife) * 0.55;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sk.x, sk.y);
        ctx.lineTo(sk.x + sk.len, sk.y);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = sim.floorRipples.length - 1; i >= 0; i--) {
        const fr = sim.floorRipples[i];
        fr.life += dt;
        if (fr.life >= fr.maxLife) {
          sim.floorRipples.splice(i, 1);
          continue;
        }
        const prog = fr.life / fr.maxLife;
        const rx = fr.rx + (fr.maxRx - fr.rx) * (1 - Math.pow(1 - prog, 2));
        const ry = rx * 0.22;
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.75;
        ctx.strokeStyle = fr.color;
        ctx.lineWidth = 4 * (1 - prog * 0.5);
        ctx.beginPath();
        ctx.ellipse(fr.x, fr.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const drawCharacter = (
        side: 'left' | 'right',
        charId: PushWarsCharacterId,
        pose: ArenaPose,
        centerX: number,
        bottomY: number,
        scaleX: number,
        scaleY: number,
        rotation: number,
        superActive: boolean,
        mood: 'neutral' | 'strong' | 'danger' = 'neutral'
      ) => {
        const spriteKey: SpriteKey = resolveArenaSpriteKey(charId, pose);
        const img = getSprite(spriteKey) || getSprite(resolveArenaSpriteKey(charId, 'push'));

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        const liftFromFloor = Math.max(0, floorY - bottomY);
        const shadowShrink = Math.max(0.68, 1 - liftFromFloor / Math.max(120, charBaseH * 0.9));
        ctx.beginPath();
        ctx.ellipse(
          centerX,
          floorY + 3,
          charBaseH * 0.34 * scaleX * shadowShrink,
          Math.max(7, charBaseH * 0.056 * shadowShrink),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();

        if (!img) return;

        const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const drawH = charBaseH;
        const drawW = drawH * aspect;

        const naturallyFacesLeft = charId === 'girl';
        const needsFlip =
          pose !== 'win' &&
          ((side === 'left' && naturallyFacesLeft) ||
            (side === 'right' && !naturallyFacesLeft));

        ctx.save();
        ctx.translate(centerX, bottomY);
        ctx.rotate(rotation);
        ctx.scale(needsFlip ? -scaleX : scaleX, scaleY);
        ctx.shadowColor = superActive
          ? 'rgba(253, 224, 71, 0.78)'
          : mood === 'strong'
          ? 'rgba(250, 204, 21, 0.45)'
          : mood === 'danger'
          ? 'rgba(239, 68, 68, 0.38)'
          : 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = superActive ? 22 : mood === 'strong' ? 16 : 10;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
        ctx.restore();
      };

      const drawFighterEmote = (
        side: 'left' | 'right',
        centerX: number,
        topY: number,
        mood: 'strong' | 'danger',
        severeDanger: boolean
      ) => {
        const dir = side === 'left' ? -1 : 1;
        const badgeX = Math.max(46, Math.min(W - 46, centerX + dir * (charBaseH * 0.16)));
        const bob = Math.sin(sim.elapsed * (mood === 'danger' ? 18 : 9)) * 4;
        const badgeY = Math.max(24, topY - charBaseH * 0.05 + bob);

        ctx.save();
        if (mood === 'danger') {
          // Cartoon panic sweat lines + exclamation stress mark
          const pulse = 0.92 + Math.sin(sim.elapsed * 20) * 0.12;
          ctx.translate(badgeX, badgeY);
          ctx.scale(pulse, pulse);

          // Panic zigzag stress sparks
          ctx.strokeStyle = severeDanger ? '#ef4444' : '#f97316';
          ctx.lineWidth = p.mini ? 2.5 : 3.5;
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const ang = (-0.75 + i * 0.45) * (side === 'left' ? -1 : 1) - Math.PI / 2;
            const r1 = p.mini ? 12 : 18;
            const r2 = p.mini ? 20 : 30;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
            ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
            ctx.stroke();
          }

          // Comic worried / danger bubble text
          const label = severeDanger ? 'DANGER!' : 'WHOA!';
          ctx.font = `900 italic ${p.mini ? 12 : 17}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = p.mini ? 4 : 5.5;
          ctx.strokeStyle = '#7f1d1d';
          ctx.strokeText(label, 0, 0);
          ctx.fillStyle = severeDanger ? '#fef08a' : '#ffffff';
          ctx.fillText(label, 0, 0);
        } else {
          // Strong / happy golden star gleam around dominant pusher
          const spin = sim.elapsed * 3.8;
          ctx.fillStyle = '#fde047';
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 1.5;
          drawFourPointStar(ctx, badgeX, badgeY, p.mini ? 9 : 13, p.mini ? 3.5 : 5, spin);
          ctx.fillStyle = '#ffffff';
          drawFourPointStar(
            ctx,
            badgeX - dir * (p.mini ? 14 : 20),
            badgeY + (p.mini ? 8 : 12),
            p.mini ? 6 : 9,
            p.mini ? 2.5 : 3.5,
            -spin * 1.3
          );
        }
        ctx.restore();
      };

      const drawAttackMotionArc = (
        side: 'left' | 'right',
        style: PushMoveStyle,
        timer: number,
        accentColor: string
      ) => {
        if (style === 'palm' || timer <= 0.06) return;
        const dir = side === 'left' ? 1 : -1;
        const alpha = Math.min(1, timer / 0.55);
        ctx.save();
        ctx.globalAlpha = alpha * 0.88;
        if (style === 'kick') {
          // Sweeping martial kick arc right into the split wall
          const arcY = floorY - charBaseH * 0.44;
          const arcX = splitX - dir * (charBaseH * 0.14);
          const rad = charBaseH * 0.28;
          ctx.strokeStyle = '#ffffff';
          ctx.shadowColor = accentColor;
          ctx.shadowBlur = 14;
          ctx.lineWidth = p.mini ? 5 : 9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          if (dir === 1) {
            ctx.arc(arcX, arcY, rad, -0.55, 0.72);
          } else {
            ctx.arc(arcX, arcY, rad, Math.PI - 0.72, Math.PI + 0.55);
          }
          ctx.stroke();

          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = p.mini ? 2.5 : 4;
          ctx.beginPath();
          if (dir === 1) {
            ctx.arc(arcX, arcY, rad * 0.82, -0.45, 0.62);
          } else {
            ctx.arc(arcX, arcY, rad * 0.82, Math.PI - 0.62, Math.PI + 0.45);
          }
          ctx.stroke();
        } else if (style === 'head') {
          // Concentric forehead charge shockwave arcs
          const headY = floorY - charBaseH * 0.72;
          const headX = splitX - dir * 4;
          for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
            const r = (p.mini ? 16 : 26) + ringIdx * (p.mini ? 11 : 18) + (1 - alpha) * 18;
            ctx.strokeStyle = ringIdx === 0 ? '#ffffff' : '#fde047';
            ctx.shadowColor = accentColor;
            ctx.shadowBlur = 12;
            ctx.lineWidth = (p.mini ? 3.5 : 5.5) - ringIdx * 1.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            if (dir === 1) {
              ctx.arc(headX, headY, r, -0.8, 0.8);
            } else {
              ctx.arc(headX, headY, r, Math.PI - 0.8, Math.PI + 0.8);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      if (fullySwept) {
        const winnerSide: 'left' | 'right' = blueWonAll ? 'left' : 'right';
        const winnerChar = winnerSide === 'left' ? p.leftChar : p.rightChar;
        const bounce = Math.abs(Math.sin(sim.victoryTime * 6.5));
        const jumpOffset = bounce * Math.min(48, H * 0.11);
        const sx = 1.08 + (1 - bounce) * 0.08;
        const sy = 1.08 + bounce * 0.08;

        drawCharacter(
          winnerSide,
          winnerChar,
          'win',
          W * 0.5,
          floorY - jumpOffset,
          sx,
          sy,
          Math.sin(sim.victoryTime * 4.2) * 0.05,
          true,
          'strong'
        );
      } else {
        const leftActivelyPushing = sim.leftPushTimer > 0 || p.leftPushing;
        const rightActivelyPushing = sim.rightPushTimer > 0 || p.rightPushing;
        const leftInDangerZone = sim.smoothPos <= 32;
        const rightInDangerZone = sim.smoothPos >= 68;
        const leftSevereDanger = sim.smoothPos <= 22;
        const rightSevereDanger = sim.smoothPos >= 78;

        const leftBeingPushed =
          !leftActivelyPushing &&
          (sim.leftPushedBackTimer > 0 || p.leftStunned || leftInDangerZone);
        const rightBeingPushed =
          !rightActivelyPushing &&
          (sim.rightPushedBackTimer > 0 || p.rightStunned || rightInDangerZone);

        const leftStrongDominant =
          leftActivelyPushing || (!leftBeingPushed && (sim.smoothPos >= 65 || p.leftStreak >= 2));
        const rightStrongDominant =
          rightActivelyPushing || (!rightBeingPushed && (sim.smoothPos <= 35 || p.rightStreak >= 2));

        const leftActiveStyle: PushMoveStyle = leftActivelyPushing ? sim.leftMoveStyle : 'palm';
        const rightActiveStyle: PushMoveStyle = rightActivelyPushing ? sim.rightMoveStyle : 'palm';

        const leftPose: Exclude<ArenaPose, 'win'> = leftBeingPushed
          ? 'pushed'
          : leftActivelyPushing && leftActiveStyle === 'kick'
          ? 'kick'
          : leftActivelyPushing && leftActiveStyle === 'head'
          ? 'head'
          : 'push';

        const rightPose: Exclude<ArenaPose, 'win'> = rightBeingPushed
          ? 'pushed'
          : rightActivelyPushing && rightActiveStyle === 'kick'
          ? 'kick'
          : rightActivelyPushing && rightActiveStyle === 'head'
          ? 'head'
          : 'push';

        // Periodic worried sweat droplets when cornered in the danger zone!
        if (leftBeingPushed || rightBeingPushed) {
          sim.dangerSweatAccum += dt * (leftSevereDanger || rightSevereDanger ? 4.5 : 2.1);
          if (sim.dangerSweatAccum >= 1) {
            sim.dangerSweatAccum = 0;
            if (leftBeingPushed) {
              sim.sweat.push({
                x: Math.max(26, splitX - charBaseH * 0.48),
                y: floorY - charBaseH * 0.78,
                vx: -35 - Math.random() * 55,
                vy: -85 - Math.random() * 55,
                size: p.mini ? 3.5 : 5,
                life: 0,
                maxLife: 0.52,
              });
            }
            if (rightBeingPushed) {
              sim.sweat.push({
                x: Math.min(W - 26, splitX + charBaseH * 0.48),
                y: floorY - charBaseH * 0.78,
                vx: 35 + Math.random() * 55,
                vy: -85 - Math.random() * 55,
                size: p.mini ? 3.5 : 5,
                life: 0,
                maxLife: 0.52,
              });
            }
          }
        }

        const strainFreq = sim.mutualClashPower > 0.2 ? 34 : 11;
        const strainAmp = sim.mutualClashPower > 0.2 ? 2.8 * sim.mutualClashPower : 0.9;
        const leftStrainX = Math.sin(sim.elapsed * strainFreq) * strainAmp;
        const rightStrainX = Math.sin(sim.elapsed * strainFreq + Math.PI) * strainAmp;
        const breathe = Math.sin(sim.elapsed * 5.8) * 0.018;
        const footworkBobL = Math.abs(Math.sin(sim.elapsed * 4.4)) * (p.mini ? 2.5 : 5);
        const footworkBobR = Math.abs(Math.sin(sim.elapsed * 4.4 + 1.4)) * (p.mini ? 2.5 : 5);

        const leftPushPhase = Math.min(1, sim.leftPushTimer / 0.74);
        const rightPushPhase = Math.min(1, sim.rightPushTimer / 0.74);
        const leftKickLift =
          leftActivelyPushing && leftActiveStyle === 'kick'
            ? Math.sin(leftPushPhase * Math.PI) * (p.mini ? 12 : 24)
            : 0;
        const rightKickLift =
          rightActivelyPushing && rightActiveStyle === 'kick'
            ? Math.sin(rightPushPhase * Math.PI) * (p.mini ? 12 : 24)
            : 0;

        const leftUsesProceduralKick =
          leftActivelyPushing && leftActiveStyle === 'kick' && !hasDedicatedSprite(p.leftChar, 'kick');
        const rightUsesProceduralKick =
          rightActivelyPushing && rightActiveStyle === 'kick' && !hasDedicatedSprite(p.rightChar, 'kick');
        const leftUsesProceduralHead =
          leftActivelyPushing && leftActiveStyle === 'head' && !hasDedicatedSprite(p.leftChar, 'head');
        const rightUsesProceduralHead =
          rightActivelyPushing && rightActiveStyle === 'head' && !hasDedicatedSprite(p.rightChar, 'head');

        const leftShiver = leftBeingPushed
          ? Math.sin(sim.elapsed * (leftSevereDanger ? 48 : 34)) * (leftSevereDanger ? 3.2 : 1.8)
          : 0;
        const rightShiver = rightBeingPushed
          ? Math.sin(sim.elapsed * (rightSevereDanger ? 48 : 34)) * (rightSevereDanger ? 3.2 : 1.8)
          : 0;

        const leftScaleX = leftActivelyPushing
          ? leftActiveStyle === 'head'
            ? 1.13
            : leftActiveStyle === 'kick'
            ? 1.1
            : 1.08
          : leftBeingPushed
          ? 0.94
          : 1 + breathe * 0.6 + sim.mutualClashPower * 0.04;
        const leftScaleY = leftActivelyPushing
          ? leftActiveStyle === 'head'
            ? 0.9
            : leftActiveStyle === 'kick'
            ? 0.97
            : 0.94
          : leftBeingPushed
          ? 1.05
          : 1 - breathe * 0.6 - sim.mutualClashPower * 0.03;

        const rightScaleX = rightActivelyPushing
          ? rightActiveStyle === 'head'
            ? 1.13
            : rightActiveStyle === 'kick'
            ? 1.1
            : 1.08
          : rightBeingPushed
          ? 0.94
          : 1 + breathe * 0.6 + sim.mutualClashPower * 0.04;
        const rightScaleY = rightActivelyPushing
          ? rightActiveStyle === 'head'
            ? 0.9
            : rightActiveStyle === 'kick'
            ? 0.97
            : 0.94
          : rightBeingPushed
          ? 1.05
          : 1 - breathe * 0.6 - sim.mutualClashPower * 0.03;

        const leftDangerTilt = hasDedicatedSprite(p.leftChar, 'pushed') ? -0.055 : -0.155;
        const rightDangerTilt = hasDedicatedSprite(p.rightChar, 'pushed') ? 0.055 : 0.155;

        const leftRot = leftActivelyPushing
          ? leftUsesProceduralKick
            ? -0.22
            : leftUsesProceduralHead
            ? 0.24
            : leftActiveStyle === 'head'
            ? 0.08
            : leftActiveStyle === 'kick'
            ? -0.05
            : 0.065
          : leftBeingPushed
          ? leftDangerTilt + Math.sin(sim.elapsed * 26) * 0.025
          : 0.02 + sim.mutualClashPower * 0.035;

        const rightRot = rightActivelyPushing
          ? rightUsesProceduralKick
            ? 0.22
            : rightUsesProceduralHead
            ? -0.24
            : rightActiveStyle === 'head'
            ? -0.08
            : rightActiveStyle === 'kick'
            ? 0.05
            : -0.065
          : rightBeingPushed
          ? rightDangerTilt + Math.sin(sim.elapsed * 26) * 0.025
          : -0.02 - sim.mutualClashPower * 0.035;

        const leftKey = resolveArenaSpriteKey(p.leftChar, leftPose);
        const rightKey = resolveArenaSpriteKey(p.rightChar, rightPose);
        const leftAnchor = getPalmAnchor(p.leftChar, leftPose);
        const rightAnchor = getPalmAnchor(p.rightChar, rightPose);
        const leftImg =
          getSprite(leftKey) || getSprite(resolveArenaSpriteKey(p.leftChar, 'push'));
        const rightImg =
          getSprite(rightKey) || getSprite(resolveArenaSpriteKey(p.rightChar, 'push'));
        const leftDrawW =
          charBaseH *
          (leftImg
            ? leftImg.naturalWidth / Math.max(1, leftImg.naturalHeight)
            : leftAnchor.defaultAspect);
        const rightDrawW =
          charBaseH *
          (rightImg
            ? rightImg.naturalWidth / Math.max(1, rightImg.naturalHeight)
            : rightAnchor.defaultAspect);

        const leftLocalPalmX = leftAnchor.palmFrontFromCenter * leftDrawW * leftScaleX;
        const leftLocalPalmY = -leftAnchor.palmYRatio * charBaseH * leftScaleY;
        const leftRotatedPalmX =
          leftLocalPalmX * Math.cos(leftRot) - leftLocalPalmY * Math.sin(leftRot);

        const rightLocalPalmX = -rightAnchor.palmFrontFromCenter * rightDrawW * rightScaleX;
        const rightLocalPalmY = -rightAnchor.palmYRatio * charBaseH * rightScaleY;
        const rightRotatedPalmX =
          rightLocalPalmX * Math.cos(rightRot) - rightLocalPalmY * Math.sin(rightRot);

        const palmEdgeGap = p.mini ? 1.5 : 3;
        const leftMicroPush = leftActivelyPushing
          ? Math.sin(Math.min(1, leftPushPhase * 1.8) * Math.PI * 0.5) * 4.5
          : 0;
        const rightMicroPush = rightActivelyPushing
          ? Math.sin(Math.min(1, rightPushPhase * 1.8) * Math.PI * 0.5) * 4.5
          : 0;
        const leftMicroSkid = leftBeingPushed ? 3 + Math.sin(sim.elapsed * 38) * 1.6 : 0;
        const rightMicroSkid = rightBeingPushed ? 3 + Math.sin(sim.elapsed * 38) * 1.6 : 0;

        const leftPalmShift = Math.min(
          palmEdgeGap + 1,
          leftMicroPush - leftMicroSkid + leftStrainX + leftShiver
        );
        const rightPalmShift = Math.max(
          -(palmEdgeGap + 1),
          -rightMicroPush + rightMicroSkid + rightStrainX + rightShiver
        );

        const leftX = splitX - palmEdgeGap - leftRotatedPalmX + leftPalmShift;
        const rightX = splitX + palmEdgeGap - rightRotatedPalmX + rightPalmShift;

        const leftBottomY = floorY - leftKickLift - (leftActivelyPushing ? 0 : footworkBobL);
        const rightBottomY = floorY - rightKickLift - (rightActivelyPushing ? 0 : footworkBobR);

        const leftMood: 'neutral' | 'strong' | 'danger' = leftBeingPushed
          ? 'danger'
          : leftStrongDominant
          ? 'strong'
          : 'neutral';
        const rightMood: 'neutral' | 'strong' | 'danger' = rightBeingPushed
          ? 'danger'
          : rightStrongDominant
          ? 'strong'
          : 'neutral';

        drawCharacter(
          'left',
          p.leftChar,
          leftPose,
          leftX,
          leftBottomY,
          leftScaleX,
          leftScaleY,
          leftRot,
          sim.leftSuperTimer > 0,
          leftMood
        );

        drawCharacter(
          'right',
          p.rightChar,
          rightPose,
          rightX,
          rightBottomY,
          rightScaleX,
          rightScaleY,
          rightRot,
          sim.rightSuperTimer > 0,
          rightMood
        );

        const leftMetaNow = getPushWarsCharacterMeta(p.leftChar, 'left');
        const rightMetaNow = getPushWarsCharacterMeta(p.rightChar, 'right');

        if (leftActivelyPushing && leftActiveStyle !== 'palm') {
          drawAttackMotionArc('left', leftActiveStyle, sim.leftPushTimer, leftMetaNow.color);
        }
        if (rightActivelyPushing && rightActiveStyle !== 'palm') {
          drawAttackMotionArc('right', rightActiveStyle, sim.rightPushTimer, rightMetaNow.color);
        }

        if (leftMood === 'danger') {
          drawFighterEmote('left', leftX, leftBottomY - charBaseH, 'danger', leftSevereDanger);
        } else if (leftMood === 'strong') {
          drawFighterEmote('left', leftX, leftBottomY - charBaseH, 'strong', false);
        }

        if (rightMood === 'danger') {
          drawFighterEmote('right', rightX, rightBottomY - charBaseH, 'danger', rightSevereDanger);
        } else if (rightMood === 'strong') {
          drawFighterEmote('right', rightX, rightBottomY - charBaseH, 'strong', false);
        }

        const pulseBase = 0.85 + Math.sin(sim.elapsed * 14) * 0.15;
        const clashBoost = sim.mutualClashPower;

        if (clashBoost > 0.12) {
          drawForkedLightning(
            ctx,
            splitX,
            Math.max(18, contactY - H * (0.28 + clashBoost * 0.18)),
            Math.min(floorY + 6, contactY + H * (0.22 + clashBoost * 0.14)),
            16 + clashBoost * 24,
            sim.elapsed * 2.6,
            '#fde047',
            3 + clashBoost * 4
          );
          if (clashBoost > 0.45) {
            drawForkedLightning(
              ctx,
              splitX + Math.sin(sim.elapsed * 28) * 5,
              Math.max(12, contactY - H * 0.38),
              Math.min(floorY + 8, contactY + H * 0.28),
              22 + clashBoost * 18,
              sim.elapsed * 3.9 + 7.1,
              '#38bdf8',
              2.5 + clashBoost * 2.5
            );
          }

          const outerR = (22 + clashBoost * 38) * pulseBase;
          const innerR = outerR * 0.42;
          ctx.save();
          ctx.shadowColor = '#fde047';
          ctx.shadowBlur = 22;
          drawJaggedStarburst(ctx, splitX, contactY, 10, outerR, innerR, sim.elapsed * 5.2);
          ctx.fillStyle = '#fde047';
          ctx.fill();
          drawJaggedStarburst(
            ctx,
            splitX,
            contactY,
            10,
            outerR * 0.65,
            innerR * 0.62,
            -sim.elapsed * 7.5
          );
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.restore();
        }
      }

      for (let i = sim.rings.length - 1; i >= 0; i--) {
        const rg = sim.rings[i];
        rg.life += dt;
        if (rg.life >= rg.maxLife) {
          sim.rings.splice(i, 1);
          continue;
        }
        const prog = rg.life / rg.maxLife;
        const r = rg.radius + (rg.maxRadius - rg.radius) * (1 - Math.pow(1 - prog, 3));
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.92;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = rg.lineWidth * (1 - prog * 0.65);
        ctx.shadowColor = rg.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = sim.dust.length - 1; i >= 0; i--) {
        const d = sim.dust[i];
        d.life += dt;
        if (d.life >= d.maxLife) {
          sim.dust.splice(i, 1);
          continue;
        }
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.94;
        d.vy *= 0.94;
        const prog = d.life / d.maxLife;
        const r = d.radius * (0.75 + prog * 0.9);
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.85;
        ctx.fillStyle = d.tint;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = sim.sweat.length - 1; i >= 0; i--) {
        const sw = sim.sweat[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          sim.sweat.splice(i, 1);
          continue;
        }
        sw.x += sw.vx * dt;
        sw.y += sw.vy * dt;
        sw.vy += 420 * dt;
        const angle = Math.atan2(sw.vy, sw.vx);
        const alpha = 1 - sw.life / sw.maxLife;
        ctx.save();
        ctx.translate(sw.x, sw.y);
        ctx.rotate(angle);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, sw.size * 1.4, sw.size * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      for (let i = sim.sparks.length - 1; i >= 0; i--) {
        const sp = sim.sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sim.sparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 260 * dt;
        sp.rot += sp.vrot * dt;
        const prog = sp.life / sp.maxLife;
        const alpha = 1 - prog;
        const sz = sp.size * (1 - prog * 0.45);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 10;
        if (sp.shape === 'star') {
          drawFourPointStar(ctx, sp.x, sp.y, sz, sz * 0.34, sp.rot);
        } else if (sp.shape === 'streak') {
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = Math.max(2, sz * 0.35);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - sp.vx * 0.04, sp.y - sp.vy * 0.04);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sz * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (let i = sim.pops.length - 1; i >= 0; i--) {
        const pop = sim.pops[i];
        pop.life += dt;
        if (pop.life >= pop.maxLife) {
          sim.pops.splice(i, 1);
          continue;
        }
        pop.y += pop.vy * dt;
        pop.vy *= 0.92;
        const prog = pop.life / pop.maxLife;
        const popScale =
          prog < 0.16
            ? 0.4 + (prog / 0.16) * 0.78
            : prog < 0.32
            ? 1.18 - ((prog - 0.16) / 0.16) * 0.18
            : 1;
        const alpha = prog > 0.72 ? Math.max(0, 1 - (prog - 0.72) / 0.28) : 1;
        const fontSize = Math.round((p.mini ? 18 : 28) * pop.scale);

        ctx.save();
        ctx.translate(Math.max(76, Math.min(W - 76, pop.x)), Math.max(40, pop.y));
        ctx.rotate(pop.rot);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = alpha;
        ctx.font = `900 italic ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = p.mini ? 5 : 7;
        ctx.strokeStyle = pop.stroke;
        ctx.strokeText(pop.text, 0, 0);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, 0, 0);
        ctx.restore();
      }

      for (let i = 0; i < sim.confetti.length; i++) {
        const c = sim.confetti[i];
        c.wobble += dt * 5;
        c.x += (c.vx + Math.sin(c.wobble) * 35) * dt;
        c.y += c.vy * dt;
        c.rot += c.vrot * dt;
        if (c.y > H + 24) {
          c.y = -18;
          c.x = Math.random() * W;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * (0.5 + 0.5 * Math.abs(Math.cos(c.wobble))));
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (ro) ro.disconnect();
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      className="relative w-full h-full flex-1 min-h-0 overflow-hidden select-none pointer-events-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {powerCallout && !mini && (
        <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-amber-400 border-2 border-white text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_6px_18px_rgba(0,0,0,0.28)] animate-bounce">
          {powerCallout}
        </div>
      )}

      {lastPusherBanner && !mini && (
        <div
          key={lastPusherBanner.id}
          className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-5 py-2 rounded-full border-2 border-white font-black text-sm sm:text-base uppercase tracking-wider text-white shadow-[0_8px_22px_rgba(15,23,42,0.32)] animate-bounce ${
            lastPusherBanner.side === 'left'
              ? 'bg-gradient-to-r from-sky-500 to-blue-600'
              : 'bg-gradient-to-r from-pink-500 to-rose-600'
          }`}
        >
          {lastPusherBanner.side === 'left' ? '💙' : '💗'} {lastPusherBanner.name} PUSHED!
        </div>
      )}
    </div>
  );
};
