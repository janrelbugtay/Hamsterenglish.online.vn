import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Edit3,
  Gamepad2,
  Volume2,
  VolumeX,
  Check,
  BookOpen,
  Flame,
  RefreshCw,
  Settings,
  Play,
  Users,
  HelpCircle,
  Clock,
  X,
  Sparkles,
  Trophy,
  Flag,
} from 'lucide-react';
import { CUTE_HAMSTER_BREEDS } from '../lib/studentCharacters';

export type BoxDifficultyMode = 'normal' | 'medium' | 'difficult';
export type ArenaThemeId =
  | 'theme-sky'
  | 'theme-ocean'
  | 'theme-space'
  | 'theme-jungle'
  | 'theme-sunset'
  | 'theme-royal';

export interface MysteryBox3DLobbyProps {
  questionCount: number;
  selectedQuestionLimit?: number;
  onSelectQuestionLimit?: (limit: number) => void;
  gameTimeMinutes?: number;
  onSelectGameTime?: (minutes: number) => void;
  roundOptions?: number[];
  selectedRounds?: number;
  onSelectRounds?: (rounds: number) => void;
  fitToScreen?: boolean;
  initialStep?: 'sliders' | 'teams';
  numPlayers: number;
  maxPlayers?: number;
  onSelectNumPlayers: (count: number) => void;
  playerNames: string[];
  onChangePlayerName: (index: number, value: string) => void;
  teamAvatars?: number[];
  onChangeTeamAvatar?: (teamIndex: number, avatarId: number) => void;
  onRandomizeTeamAvatars?: () => void;
  difficulty: BoxDifficultyMode;
  onSelectDifficulty: (mode: BoxDifficultyMode) => void;
  answerBonusPoints: boolean;
  onToggleBonus: () => void;
  wrongAnswerPenalty: boolean;
  onTogglePenalty: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  soundVolume?: number;
  onChangeSoundVolume?: (vol: number) => void;
  selectedTheme: string;
  onSelectTheme: (themeId: ArenaThemeId) => void;
  onStartGame: () => void;
  onOpenStudy: () => void;
  onBack: () => void;
  onOpenGameSwitcher: () => void;
  onOpenQuizEditor: () => void;
  headerBannerSrc?: string;
  headerBannerAlt?: string;
  headerBannerFramed?: boolean;
  themeVariant?: 'default' | 'push-wars';
  modeHeaderTitle?: string;
  optionsSubtitle?: string;
  startButtonText?: string;
  showModeAndTheme?: boolean;
  fixedTeamCount?: number;
  teamsSubtitle?: string;
  onOpenTournament?: () => void;
  customCharacterOptions?: Array<{
    id: number;
    name: string;
    subtitle: string;
    badge?: string;
    swatches?: string[];
    renderAvatar: (teamIdx: number) => React.ReactNode;
    renderShowcase?: (teamIdx: number, actionTrigger?: number) => React.ReactNode;
  }>;
}

/* ============================================================================
 * 20 UNIQUE NEW FULL-BODY 3D CLASS REWARDS HAMSTER CHARACTERS
 * Uses ONLY the 20 new full-body 3D hamster portraits (No 2 hamsters the same)
 * ============================================================================ */
export interface CuteHamsterIconMeta {
  id: number;
  name: string;
  personality: string;
  imageSrc: string;
  ringColors: [string, string];
  accentColor: string;
}

export const CUTE_HAMSTER_ICONS: CuteHamsterIconMeta[] = CUTE_HAMSTER_BREEDS.slice(0, 20).map(
  (breed, index) => ({
    id: index + 1,
    name: breed.name,
    personality: breed.personality,
    imageSrc: breed.imageUrl,
    ringColors: breed.ringColors,
    accentColor: breed.accentColor,
  })
);

export function CuteHamsterAvatar({
  avatarId = 1,
  className = 'w-16 h-16',
}: {
  avatarId?: number;
  className?: string;
}) {
  const safeId = ((Math.max(1, avatarId) - 1) % CUTE_HAMSTER_ICONS.length) + 1;
  const meta = CUTE_HAMSTER_ICONS[safeId - 1] || CUTE_HAMSTER_ICONS[0];

  return (
    <div
      className={`relative rounded-full p-[3.5px] select-none shrink-0 shadow-[0_8px_18px_rgba(9,30,66,0.28),0_3px_0_#0c2d57] ${className}`}
      style={{
        background: `linear-gradient(145deg, ${meta.ringColors[0]} 0%, ${meta.ringColors[1]} 100%)`,
      }}
      title={`${meta.name} — ${meta.personality}`}
    >
      {/* Pure White Studio Backdrop so the New Full-Body 3D Hamster Pops Clearly */}
      <div className="relative w-full h-full rounded-full overflow-hidden bg-white border-2 border-white flex items-center justify-center shadow-[inset_0_2px_6px_rgba(0,0,0,0.06)]">
        <img
          src={meta.imageSrc}
          alt={meta.name}
          referrerPolicy="no-referrer"
          className="w-[94%] h-[94%] object-contain scale-[1.06] select-none pointer-events-none block"
        />
      </div>
    </div>
  );
}

/* ============================================================================
 * Helper: Transparent Cutout & Auto-Trimmed Image (For Banner & In-Game 3D Hamsters)
 * ============================================================================ */
const cutoutCache = new Map<string, string>();

export function TransparentCutoutImage({
  src,
  alt,
  className = 'w-full h-full object-contain block',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [processedSrc, setProcessedSrc] = useState<string | null>(() => {
    return cutoutCache.get(src) || null;
  });

  useEffect(() => {
    const cached = cutoutCache.get(src);
    if (cached) {
      setProcessedSrc(cached);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setProcessedSrc(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const visited = new Uint8Array(w * h);
        const isBg = new Uint8Array(w * h);
        const queue = new Int32Array(w * h * 2);
        let qHead = 0;
        let qTail = 0;

        const push = (x: number, y: number) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const idx = y * w + x;
          if (visited[idx]) return;
          visited[idx] = 1;
          queue[qTail++] = x;
          queue[qTail++] = y;
        };

        for (let x = 0; x < w; x++) {
          push(x, 0);
          push(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          push(0, y);
          push(w - 1, y);
        }

        while (qHead < qTail) {
          const x = queue[qHead++];
          const y = queue[qHead++];
          const idx = y * w + x;
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          // Strict studio-white threshold prevents bleeding into bright white hamster fur & outfits
          if (minC >= 250 && maxC - minC <= 6) {
            isBg[idx] = 1;
            push(x + 1, y);
            push(x - 1, y);
            push(x, y + 1);
            push(x, y - 1);
          }
        }

        // Secondary pass strictly in the bottom floor-shadow strip (y >= 88%) to clear neutral gray cast shadows
        // without touching warm pink paws/toes (which have maxC - minC >= 25)
        const shadowStartY = Math.floor(h * 0.88);
        const shadowVisited = new Uint8Array(w * h);
        let sHead = 0;
        let sTail = 0;
        const pushShadow = (x: number, y: number) => {
          if (x < 0 || x >= w || y < shadowStartY || y >= h) return;
          const idx = y * w + x;
          if (isBg[idx] || shadowVisited[idx]) return;
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          if (minC >= 195 && maxC - minC <= 14) {
            shadowVisited[idx] = 1;
            isBg[idx] = 1;
            queue[sTail++] = x;
            queue[sTail++] = y;
          }
        };

        for (let y = shadowStartY; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            if (!isBg[idx]) continue;
            if (x > 0) pushShadow(x - 1, y);
            if (x < w - 1) pushShadow(x + 1, y);
            if (y > shadowStartY) pushShadow(x, y - 1);
            if (y < h - 1) pushShadow(x, y + 1);
          }
        }
        while (sHead < sTail) {
          const x = queue[sHead++];
          const y = queue[sHead++];
          pushShadow(x + 1, y);
          pushShadow(x - 1, y);
          pushShadow(x, y + 1);
          pushShadow(x, y - 1);
        }

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const p = idx * 4;
            if (isBg[idx]) {
              data[p + 3] = 0;
            } else {
              let bgNeighbors = 0;
              if (x > 0 && isBg[idx - 1]) bgNeighbors++;
              if (x < w - 1 && isBg[idx + 1]) bgNeighbors++;
              if (y > 0 && isBg[idx - w]) bgNeighbors++;
              if (y < h - 1 && isBg[idx + w]) bgNeighbors++;
              if (bgNeighbors > 0) {
                const r = data[p];
                const g = data[p + 1];
                const b = data[p + 2];
                const maxC = Math.max(r, g, b);
                const minC = Math.min(r, g, b);
                const brightness = (r + g + b) / 3;
                if (brightness > 244 && maxC - minC <= 8) {
                  data[p + 3] = Math.max(85, Math.round(255 * (1 - (brightness - 244) / 14)));
                }
              }
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        if (maxX > minX && maxY > minY) {
          const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.02);
          const sx = Math.max(0, minX - pad);
          const sy = Math.max(0, minY - pad);
          const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
          const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

          const trimmed = document.createElement('canvas');
          trimmed.width = sw;
          trimmed.height = sh;
          const tCtx = trimmed.getContext('2d');
          if (tCtx) {
            tCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
            const dataUrl = trimmed.toDataURL('image/png');
            cutoutCache.set(src, dataUrl);
            setProcessedSrc(dataUrl);
            return;
          }
        }

        const fallbackUrl = canvas.toDataURL('image/png');
        cutoutCache.set(src, fallbackUrl);
        setProcessedSrc(fallbackUrl);
      } catch {
        setProcessedSrc(src);
      }
    };
    img.onerror = () => {
      if (!cancelled) setProcessedSrc(src);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <img
      src={processedSrc || src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}

function TransparentBannerImage({ src, alt }: { src: string; alt: string }) {
  const [processedSrc, setProcessedSrc] = useState<string | null>(() => {
    if (src.endsWith('.png')) return src;
    return cutoutCache.get(src) || null;
  });

  useEffect(() => {
    if (src.endsWith('.png')) {
      setProcessedSrc(src);
      return;
    }
    const cached = cutoutCache.get(src);
    if (cached) {
      setProcessedSrc(cached);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setProcessedSrc(src);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const visited = new Uint8Array(w * h);
        const isBg = new Uint8Array(w * h);
        const queue = new Int32Array(w * h * 2);
        let qHead = 0;
        let qTail = 0;

        const push = (x: number, y: number) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const idx = y * w + x;
          if (visited[idx]) return;
          visited[idx] = 1;
          queue[qTail++] = x;
          queue[qTail++] = y;
        };

        for (let x = 0; x < w; x++) {
          push(x, 0);
          push(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          push(0, y);
          push(w - 1, y);
        }

        while (qHead < qTail) {
          const x = queue[qHead++];
          const y = queue[qHead++];
          const idx = y * w + x;
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          if (minC >= 244 && maxC - minC <= 14) {
            isBg[idx] = 1;
            push(x + 1, y);
            push(x - 1, y);
            push(x, y + 1);
            push(x, y - 1);
          }
        }

        // Secondary pass in the bottom floor-shadow strip (y >= 88%) to clear soft neutral floor shadows
        const shadowStartY = Math.floor(h * 0.88);
        const shadowVisited = new Uint8Array(w * h);
        let sHead = 0;
        let sTail = 0;
        const pushShadow = (x: number, y: number) => {
          if (x < 0 || x >= w || y < shadowStartY || y >= h) return;
          const idx = y * w + x;
          if (isBg[idx] || shadowVisited[idx]) return;
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          if (minC >= 195 && maxC - minC <= 18) {
            shadowVisited[idx] = 1;
            isBg[idx] = 1;
            queue[sTail++] = x;
            queue[sTail++] = y;
          }
        };

        for (let y = shadowStartY; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            if (!isBg[idx]) continue;
            if (x > 0) pushShadow(x - 1, y);
            if (x < w - 1) pushShadow(x + 1, y);
            if (y > shadowStartY) pushShadow(x, y - 1);
            if (y < h - 1) pushShadow(x, y + 1);
          }
        }
        while (sHead < sTail) {
          const x = queue[sHead++];
          const y = queue[sHead++];
          pushShadow(x + 1, y);
          pushShadow(x - 1, y);
          pushShadow(x, y + 1);
          pushShadow(x, y - 1);
        }

        // Compute the bottom edge of the central wooden sign (38%..62% width)
        // so that side mascots align flush along the bottom edge of the banner
        let centerMaxY = 0;
        const centerStartX = Math.floor(w * 0.38);
        const centerEndX = Math.floor(w * 0.62);
        for (let y = 0; y < h; y++) {
          for (let x = centerStartX; x <= centerEndX; x++) {
            if (!isBg[y * w + x] && y > centerMaxY) {
              centerMaxY = y;
            }
          }
        }

        // Seed additional background flood-fill from the flush bottom cut line
        // to clear any enclosed white pockets between the mascot arm and wooden sign
        if (centerMaxY > Math.floor(h * 0.5)) {
          qHead = 0;
          qTail = 0;
          for (let x = 0; x < w; x++) {
            push(x, centerMaxY);
          }
          while (qHead < qTail) {
            const x = queue[qHead++];
            const y = queue[qHead++];
            const idx = y * w + x;
            const p = idx * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            if (minC >= 244 && maxC - minC <= 14) {
              isBg[idx] = 1;
              push(x + 1, y);
              push(x - 1, y);
              push(x, y + 1);
              push(x, y - 1);
            }
          }
        }

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const p = idx * 4;
            if (isBg[idx] || (centerMaxY > Math.floor(h * 0.5) && y > centerMaxY)) {
              data[p + 3] = 0;
            } else {
              let bgNeighbors = 0;
              if (x > 0 && isBg[idx - 1]) bgNeighbors++;
              if (x < w - 1 && isBg[idx + 1]) bgNeighbors++;
              if (y > 0 && isBg[idx - w]) bgNeighbors++;
              if (y < h - 1 && isBg[idx + w]) bgNeighbors++;
              if (bgNeighbors > 0) {
                const r = data[p];
                const g = data[p + 1];
                const b = data[p + 2];
                const maxC = Math.max(r, g, b);
                const minC = Math.min(r, g, b);
                const brightness = (r + g + b) / 3;
                if (brightness > 238 && maxC - minC <= 14) {
                  data[p + 3] = Math.max(60, Math.round(255 * (1 - (brightness - 238) / 18)));
                }
              }
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        if (maxX > minX && maxY > minY) {
          const padX = Math.round((maxX - minX) * 0.015);
          const padTop = Math.round((maxY - minY) * 0.02);
          const sx = Math.max(0, minX - padX);
          const sy = Math.max(0, minY - padTop);
          const sw = Math.min(w - sx, maxX - minX + 1 + padX * 2);
          const sh = Math.min(h - sy, maxY - minY + 1 + padTop);

          const trimmed = document.createElement('canvas');
          trimmed.width = sw;
          trimmed.height = sh;
          const tCtx = trimmed.getContext('2d');
          if (tCtx) {
            tCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
            const dataUrl = trimmed.toDataURL('image/png');
            cutoutCache.set(src, dataUrl);
            setProcessedSrc(dataUrl);
            return;
          }
        }

        const fallbackUrl = canvas.toDataURL('image/png');
        cutoutCache.set(src, fallbackUrl);
        setProcessedSrc(fallbackUrl);
      } catch {
        setProcessedSrc(src);
      }
    };
    img.onerror = () => {
      if (!cancelled) setProcessedSrc(src);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!processedSrc) {
    return <div className="w-full h-36 sm:h-44" />;
  }

  return (
    <img
      src={processedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      className="w-full h-auto max-h-[225px] sm:max-h-[260px] object-contain block drop-shadow-[0_10px_18px_rgba(9,54,107,0.32)]"
    />
  );
}

/* ============================================================================
 * 1. GameBackground — Harmonized Tropical Sky, Clouds, Sunbeams & Island Beach
 * ============================================================================ */
export function GameBackground({
  children,
  lockViewport = false,
  themeVariant = 'default',
}: {
  children: React.ReactNode;
  lockViewport?: boolean;
  themeVariant?: 'default' | 'push-wars';
}) {
  const isPushWars = themeVariant === 'push-wars';

  return (
    <div
      id="mystery-box-container"
      className={`relative w-full ${
        lockViewport
          ? 'h-[100dvh] max-h-[100dvh] overflow-hidden'
          : 'min-h-screen overflow-x-hidden overflow-y-auto'
      } flex flex-col items-center justify-between select-none`}
      style={{
        fontFamily: '"Fredoka", "Baloo 2", "Plus Jakarta Sans", "Nunito", sans-serif',
        background: isPushWars
          ? 'linear-gradient(90deg, #3ba3ff 0%, #5ec0ff 49.6%, #ffffff 50%, #ff73ba 50.4%, #ff4fa3 100%)'
          : 'linear-gradient(180deg, #1b9af7 0%, #44beff 26%, #7fdfff 58%, #9be8ff 76%, #61cdef 87%, #e8bc6e 95%, #cf9443 100%)',
      }}
    >
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        {isPushWars ? (
          <>
            {/* Push Wars Split Blue (Left) vs Pink (Right) Studio Backdrop */}
            <div
              className="absolute inset-y-0 left-0 w-1/2"
              style={{
                background:
                  'linear-gradient(180deg, #6cc2ff 0%, #4daeff 52%, #2f96ff 86%, #8ed1ff 100%)',
              }}
            >
              <div
                className="absolute inset-0 opacity-45"
                style={{
                  background:
                    'radial-gradient(circle at 28% 28%, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0) 60%)',
                }}
              />
              <div className="absolute inset-x-0 bottom-0 h-[12%] bg-white/22 border-t-2 border-white/35" />
            </div>
            <div
              className="absolute inset-y-0 right-0 w-1/2"
              style={{
                background:
                  'linear-gradient(180deg, #ff74bc 0%, #ff58a8 52%, #f43f97 86%, #ff8cc5 100%)',
              }}
            >
              <div
                className="absolute inset-0 opacity-42"
                style={{
                  background:
                    'radial-gradient(circle at 72% 28%, rgba(255,255,255,0.58) 0%, rgba(255,255,255,0) 60%)',
                }}
              />
              <div className="absolute inset-x-0 bottom-0 h-[12%] bg-white/20 border-t-2 border-white/30" />
            </div>
            {/* Glowing White Vertical Center Split Beam */}
            <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[5px] bg-white/95 shadow-[0_0_24px_rgba(255,255,255,0.95),0_0_48px_rgba(255,255,255,0.45)]" />
          </>
        ) : (
          <>
            <div
              className="absolute -top-20 left-1/2 -translate-x-1/2 w-[1150px] h-[520px] opacity-70"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(255,254,230,0.92) 0%, rgba(190,242,255,0.45) 45%, rgba(255,255,255,0) 75%)',
              }}
            />
            <div
              className="absolute top-[14%] left-[6%] w-72 h-24 rounded-full opacity-35 blur-xl"
              style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 72%)' }}
            />
            <div
              className="absolute top-[18%] right-[7%] w-80 h-28 rounded-full opacity-35 blur-xl"
              style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 72%)' }}
            />
            <div
              className="absolute top-[46%] left-[3%] w-64 h-20 rounded-full opacity-30 blur-xl"
              style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 72%)' }}
            />
            <div
              className="absolute top-[48%] right-[4%] w-64 h-20 rounded-full opacity-30 blur-xl"
              style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 72%)' }}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-16"
              style={{
                background:
                  'linear-gradient(180deg, rgba(232,188,110,0) 0%, rgba(227,178,96,0.92) 48%, #c58a38 100%)',
              }}
            />
          </>
        )}
      </div>

      {children}
    </div>
  );
}

/* ============================================================================
 * 2 & 3. HamsterMascot + GameLogo — Seamless Alpha-Cutout 3D Hamster Banner
 * ============================================================================ */
export function HamsterMascot() {
  return null;
}

export function GameLogo({
  src = '/images/mb3d/header-banner-cutout.png',
  alt = 'Mystery Box 3D - Explorer Hamster and Golden Question Chest',
  framed = false,
  compact = false,
}: {
  src?: string;
  alt?: string;
  framed?: boolean;
  compact?: boolean;
}) {
  if (framed) {
    return (
      <div
        className={`relative z-30 mx-auto select-none pointer-events-none flex items-center justify-center shrink-0 ${
          compact
            ? 'w-auto mb-1.5 sm:mb-2'
            : 'w-[92%] sm:w-[86%] max-w-[540px] mb-2.5 sm:mb-3'
        }`}
      >
        <div
          className={`aspect-[16/9] overflow-hidden border-[3.5px] sm:border-[4px] border-white/95 shadow-[0_12px_28px_rgba(3,105,161,0.34)] bg-sky-400 ${
            compact
              ? 'h-[14vh] sm:h-[17vh] min-h-[96px] max-h-[162px] rounded-[22px] sm:rounded-[26px]'
              : 'w-full max-h-[215px] sm:max-h-[245px] rounded-[28px]'
          }`}
        >
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover block"
          />
        </div>
      </div>
    );
  }
  return (
    <div className="relative z-30 w-[94%] sm:w-[90%] max-w-[1000px] mx-auto -mb-3 sm:-mb-4 select-none pointer-events-none flex items-end justify-center">
      <TransparentBannerImage src={src} alt={alt} />
    </div>
  );
}

export function TreasureDecoration() {
  return null;
}

/* ============================================================================
 * 5. MainGamePanel — Supports Standard Cabinet Width or Full-Screen Character Picker
 * ============================================================================ */
export function MainGamePanel({
  children,
  fullScreen = false,
  compact = false,
  themeVariant = 'default',
}: {
  children: React.ReactNode;
  fullScreen?: boolean;
  compact?: boolean;
  themeVariant?: 'default' | 'push-wars';
}) {
  const isPushWars = themeVariant === 'push-wars';
  return (
    <div
      className={`relative z-20 mx-auto border-[5px] sm:border-[6px] border-white ${
        isPushWars
          ? 'ring-4 ring-white/80 shadow-[0_26px_65px_rgba(30,27,75,0.34),0_10px_0_rgba(255,255,255,0.65),inset_0_4px_14px_rgba(255,255,255,0.98)]'
          : 'ring-4 ring-[#6bc2ff]/85 shadow-[0_26px_65px_rgba(7,48,94,0.46),0_10px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)]'
      } flex flex-col transition-all duration-200 ${
        fullScreen
          ? compact
            ? 'w-[98vw] max-w-[1720px] flex-1 min-h-0 rounded-[28px] sm:rounded-[36px] p-3 sm:p-5 justify-between gap-3 overflow-hidden'
            : 'w-[98vw] max-w-[1720px] min-h-[85vh] rounded-[32px] sm:rounded-[42px] p-4 sm:p-6 md:p-8 justify-between gap-4'
          : compact
            ? 'w-[95%] sm:w-[92%] max-w-[1040px] rounded-[32px] sm:rounded-[42px] px-4 py-3.5 sm:px-7 sm:py-5 gap-2.5 sm:gap-3 shrink-0'
            : 'w-[95%] sm:w-[92%] max-w-[1080px] rounded-[38px] sm:rounded-[48px] p-5 sm:p-7 md:p-8 gap-4 sm:gap-5'
      }`}
      style={{
        background: isPushWars
          ? 'linear-gradient(135deg, #dff3ff 0%, #f5f9ff 48%, #fff0f8 100%)'
          : 'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)',
      }}
    >
      <div className="pointer-events-none absolute inset-x-10 top-1.5 h-4 rounded-full bg-gradient-to-b from-white/95 to-transparent" />
      {children}
    </div>
  );
}

/* ============================================================================
 * 9 & 10. Redesigned BoxModeSelector + GameModifierControls
 * ============================================================================ */
export function GameModifierControls({
  answerBonusPoints,
  onToggleBonus,
  wrongAnswerPenalty,
  onTogglePenalty,
  isMuted,
  onToggleMute,
  soundVolume = 75,
  onChangeSoundVolume,
}: {
  answerBonusPoints: boolean;
  onToggleBonus: () => void;
  wrongAnswerPenalty: boolean;
  onTogglePenalty: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  soundVolume?: number;
  onChangeSoundVolume?: (vol: number) => void;
}) {
  const effectiveVolume = isMuted ? 0 : Math.max(0, Math.min(100, soundVolume));

  return (
    <div className="flex flex-col gap-2.5 pt-1">
      <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={onToggleBonus}
          className={`relative h-11 sm:h-12 rounded-2xl px-3 border-2 flex items-center justify-between gap-1.5 font-extrabold text-xs sm:text-[13px] tracking-tight transition-all cursor-pointer active:translate-y-0.5 ${
            answerBonusPoints
              ? 'bg-gradient-to-b from-[#34d399] via-[#10b981] to-[#059669] border-[#a7f3d0] text-white shadow-[0_4px_0_#065f46,inset_0_2px_3px_rgba(255,255,255,0.55)]'
              : 'bg-gradient-to-b from-slate-100 to-slate-200 border-slate-300 text-slate-600 shadow-[0_4px_0_#94a3b8]'
          }`}
        >
          <span className="whitespace-nowrap drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
            +50 Bonus
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 shadow-2xs ${
              answerBonusPoints ? 'bg-white text-[#047857]' : 'bg-slate-300 text-slate-600'
            }`}
          >
            {answerBonusPoints ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onTogglePenalty}
          className={`relative h-11 sm:h-12 rounded-2xl px-3 border-2 flex items-center justify-between gap-1.5 font-extrabold text-xs sm:text-[13px] tracking-tight transition-all cursor-pointer active:translate-y-0.5 ${
            wrongAnswerPenalty
              ? 'bg-gradient-to-b from-[#fb7185] via-[#f43f5e] to-[#e11d48] border-[#fecdd3] text-white shadow-[0_4px_0_#9f1239,inset_0_2px_3px_rgba(255,255,255,0.55)]'
              : 'bg-gradient-to-b from-slate-100 to-slate-200 border-slate-300 text-slate-600 shadow-[0_4px_0_#94a3b8]'
          }`}
        >
          <span className="whitespace-nowrap drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
            -50 Penalty
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 shadow-2xs ${
              wrongAnswerPenalty ? 'bg-white text-[#be123c]' : 'bg-slate-300 text-slate-600'
            }`}
          >
            {wrongAnswerPenalty ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          className={`relative h-11 sm:h-12 rounded-2xl px-3 border-2 flex items-center justify-between gap-1.5 font-extrabold text-xs sm:text-[13px] tracking-tight transition-all cursor-pointer active:translate-y-0.5 ${
            !isMuted
              ? 'bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] border-[#bae6fd] text-white shadow-[0_4px_0_#075985,inset_0_2px_3px_rgba(255,255,255,0.55)]'
              : 'bg-gradient-to-b from-slate-100 to-slate-200 border-slate-300 text-slate-600 shadow-[0_4px_0_#94a3b8]'
          }`}
        >
          <span className="flex items-center gap-1 whitespace-nowrap drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]">
            {!isMuted ? <Volume2 className="w-4 h-4 shrink-0" /> : <VolumeX className="w-4 h-4 shrink-0" />}
            <span>Sound FX</span>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 shadow-2xs ${
              !isMuted ? 'bg-white text-[#0369a1]' : 'bg-slate-300 text-slate-600'
            }`}
          >
            {!isMuted ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Sound Volume Slider (Lower or Increase Music & SFX Live) */}
      {onChangeSoundVolume && (
        <div className="rounded-2xl px-3.5 py-2.5 bg-gradient-to-b from-[#f0f9ff] to-[#e0f2fe] border-2 border-[#7dd3fc] shadow-[inset_0_2px_4px_rgba(255,255,255,0.9),0_3px_0_#38bdf8] flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMute}
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer border-2 active:scale-95 ${
              effectiveVolume > 0
                ? 'bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-[#bae6fd] text-white shadow-[0_2px_0_#075985]'
                : 'bg-slate-200 border-slate-300 text-slate-500 shadow-[0_2px_0_#94a3b8]'
            }`}
            title={effectiveVolume > 0 ? 'Mute Sound' : 'Unmute Sound'}
          >
            {effectiveVolume > 0 ? <Volume2 className="w-4 h-4 stroke-[2.6]" /> : <VolumeX className="w-4 h-4 stroke-[2.6]" />}
          </button>

          <div className="flex-1 flex flex-col gap-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-[#0c4a6e]">
                Sound Volume
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
                  effectiveVolume > 0
                    ? 'bg-[#0284c7] text-white'
                    : 'bg-slate-300 text-slate-600'
                }`}
              >
                {effectiveVolume === 0 ? 'MUTED' : `${effectiveVolume}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={effectiveVolume}
              onChange={(e) => onChangeSoundVolume(Number(e.target.value))}
              aria-label="Sound Volume"
              className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-[#0284c7]"
              style={{
                background: `linear-gradient(to right, #0284c7 0%, #38bdf8 ${effectiveVolume}%, #cbd5e1 ${effectiveVolume}%, #cbd5e1 100%)`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function BoxModeSelector({
  difficulty,
  onSelectDifficulty,
  answerBonusPoints,
  onToggleBonus,
  wrongAnswerPenalty,
  onTogglePenalty,
  isMuted,
  onToggleMute,
  soundVolume,
  onChangeSoundVolume,
  headerTitle = 'BOX MODE',
}: {
  difficulty: BoxDifficultyMode;
  onSelectDifficulty: (mode: BoxDifficultyMode) => void;
  answerBonusPoints: boolean;
  onToggleBonus: () => void;
  wrongAnswerPenalty: boolean;
  onTogglePenalty: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  soundVolume?: number;
  onChangeSoundVolume?: (vol: number) => void;
  headerTitle?: string;
}) {
  const modeLabel =
    difficulty === 'normal' ? 'Normal' : difficulty === 'medium' ? 'Exciting' : 'Chaos';

  return (
    <div
      className="relative rounded-[28px] p-4 sm:p-5 border-[3.5px] border-white ring-3 ring-[#a78bfa]/75 shadow-[0_10px_24px_rgba(91,33,182,0.16),0_6px_0_#8b5cf6,inset_0_2px_6px_rgba(255,255,255,0.95)] flex flex-col justify-between gap-3.5"
      style={{
        background: 'linear-gradient(180deg, #ffffff 0%, #f5f3ff 55%, #ede9fe 100%)',
      }}
    >
      {/* Header Banner */}
      <div
        className="flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl border border-[#ddd6fe] shadow-[0_4px_0_#5b21b6,inset_0_2px_4px_rgba(255,255,255,0.35)]"
        style={{
          background: 'linear-gradient(90deg, #6d28d9 0%, #7c3aed 55%, #9333ea 100%)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <svg className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 drop-shadow" viewBox="0 0 36 36">
            <rect x="5" y="15" width="26" height="17" rx="3" fill="#ef4444" stroke="#7f1d1d" strokeWidth="2" />
            <rect x="3" y="10" width="30" height="7" rx="2.5" fill="#f87171" stroke="#7f1d1d" strokeWidth="2" />
            <rect x="15" y="10" width="6" height="22" fill="#facc15" stroke="#78350f" strokeWidth="1.5" />
            <rect x="5" y="21" width="26" height="5" fill="#facc15" stroke="#78350f" strokeWidth="1.5" />
            <path d="M18 10 C11 2, 6 7, 13 10 Z" fill="#fde047" stroke="#78350f" strokeWidth="1.5" />
            <path d="M18 10 C25 2, 30 7, 23 10 Z" fill="#fde047" stroke="#78350f" strokeWidth="1.5" />
          </svg>
          <span
            className="text-white font-black text-base sm:text-lg tracking-wide uppercase"
            style={{ textShadow: '0 2px 2px rgba(46,16,101,0.55)' }}
          >
            {headerTitle}
          </span>
        </div>

        <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/35 text-white font-extrabold text-xs tracking-wide">
          {modeLabel}
        </span>
      </div>

      {/* 3 Mode Selection Cards */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 my-auto">
        <button
          type="button"
          onClick={() => onSelectDifficulty('normal')}
          className={`group relative h-26 sm:h-[112px] rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer active:translate-y-0.5 ${
            difficulty === 'normal'
              ? 'bg-gradient-to-b from-[#a855f7] via-[#7c3aed] to-[#5b21b6] text-white border-[3px] border-[#fde047] ring-3 ring-[#f59e0b]/70 shadow-[0_6px_0_#4c1d95,0_8px_16px_rgba(124,58,237,0.35)] -translate-y-0.5'
              : 'bg-white hover:bg-[#faf5ff] text-[#2e1065] border-2 border-[#d8b4fe] shadow-[0_5px_0_#c4b5fd] hover:-translate-y-0.5'
          }`}
        >
          {difficulty === 'normal' && (
            <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#facc15] text-[#451a03] flex items-center justify-center shadow-xs">
              <Check className="w-3.5 h-3.5" strokeWidth={3.8} />
            </div>
          )}
          <svg className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-xs" viewBox="0 0 36 36">
            <rect
              x="6"
              y="15"
              width="24"
              height="16"
              rx="3"
              fill={difficulty === 'normal' ? '#fde047' : '#a855f7'}
              stroke="#4c1d95"
              strokeWidth="2"
            />
            <rect
              x="4"
              y="10"
              width="28"
              height="6"
              rx="2"
              fill={difficulty === 'normal' ? '#fef08a' : '#c084fc'}
              stroke="#4c1d95"
              strokeWidth="2"
            />
            <rect x="15.5" y="10" width="5" height="21" fill="#f5d0fe" />
            <path d="M18 10 C12 3, 7 7, 14 10 Z" fill="#d946ef" stroke="#4c1d95" strokeWidth="1.5" />
            <path d="M18 10 C24 3, 29 7, 22 10 Z" fill="#d946ef" stroke="#4c1d95" strokeWidth="1.5" />
          </svg>
          <span className="font-black text-xs sm:text-sm tracking-wide uppercase leading-tight">
            Normal
          </span>
          <span
            className={`text-[10px] font-bold leading-none ${
              difficulty === 'normal' ? 'text-purple-100' : 'text-purple-700/75'
            }`}
          >
            Classic Boxes
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectDifficulty('medium')}
          className={`group relative h-26 sm:h-[112px] rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer active:translate-y-0.5 ${
            difficulty === 'medium'
              ? 'bg-gradient-to-b from-[#a855f7] via-[#7c3aed] to-[#5b21b6] text-white border-[3px] border-[#fde047] ring-3 ring-[#f59e0b]/70 shadow-[0_6px_0_#4c1d95,0_8px_16px_rgba(124,58,237,0.35)] -translate-y-0.5'
              : 'bg-white hover:bg-[#faf5ff] text-[#2e1065] border-2 border-[#d8b4fe] shadow-[0_5px_0_#c4b5fd] hover:-translate-y-0.5'
          }`}
        >
          {difficulty === 'medium' && (
            <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#facc15] text-[#451a03] flex items-center justify-center shadow-xs">
              <Check className="w-3.5 h-3.5" strokeWidth={3.8} />
            </div>
          )}
          <svg className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-xs" viewBox="0 0 40 36">
            <path
              d="M5 27 L8 11 L15 19 L20 7 L25 19 L32 11 L35 27 Z"
              fill="#facc15"
              stroke="#92400e"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <rect x="5" y="27" width="30" height="4.5" rx="2" fill="#f59e0b" stroke="#92400e" strokeWidth="2" />
            <circle cx="8" cy="9" r="2.2" fill="#fef08a" stroke="#92400e" strokeWidth="1.5" />
            <circle cx="20" cy="5.5" r="2.6" fill="#fef08a" stroke="#92400e" strokeWidth="1.5" />
            <circle cx="32" cy="9" r="2.2" fill="#fef08a" stroke="#92400e" strokeWidth="1.5" />
          </svg>
          <span className="font-black text-xs sm:text-sm tracking-wide uppercase leading-tight">
            Exciting
          </span>
          <span
            className={`text-[10px] font-bold leading-none ${
              difficulty === 'medium' ? 'text-purple-100' : 'text-purple-700/75'
            }`}
          >
            Big Swings
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectDifficulty('difficult')}
          className={`group relative h-26 sm:h-[112px] rounded-2xl p-2.5 flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer active:translate-y-0.5 ${
            difficulty === 'difficult'
              ? 'bg-gradient-to-b from-[#a855f7] via-[#7c3aed] to-[#5b21b6] text-white border-[3px] border-[#fde047] ring-3 ring-[#f59e0b]/70 shadow-[0_6px_0_#4c1d95,0_8px_16px_rgba(124,58,237,0.35)] -translate-y-0.5'
              : 'bg-white hover:bg-[#faf5ff] text-[#2e1065] border-2 border-[#d8b4fe] shadow-[0_5px_0_#c4b5fd] hover:-translate-y-0.5'
          }`}
        >
          {difficulty === 'difficult' && (
            <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#facc15] text-[#451a03] flex items-center justify-center shadow-xs">
              <Check className="w-3.5 h-3.5" strokeWidth={3.8} />
            </div>
          )}
          <svg className="w-8 h-8 sm:w-9 sm:h-9 drop-shadow-xs" viewBox="0 0 36 36" fill="none">
            <circle
              cx="18"
              cy="18"
              r="13"
              fill={difficulty === 'difficult' ? '#fde047' : '#9333ea'}
              opacity="0.22"
            />
            <path
              d="M18 18 C18 15, 22 15, 22 18 C22 22, 14 23, 13 18 C12 12, 24 10, 26 18 C28 26, 10 28, 8 18 C6 9, 25 5, 30 15"
              stroke={difficulty === 'difficult' ? '#fef08a' : '#7e22ce'}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-black text-xs sm:text-sm tracking-wide uppercase leading-tight flex items-center gap-1">
            <span>Chaos</span>
            <Flame className="w-3.5 h-3.5 text-orange-400 fill-amber-300 shrink-0" />
          </span>
          <span
            className={`text-[10px] font-bold leading-none ${
              difficulty === 'difficult' ? 'text-purple-100' : 'text-purple-700/75'
            }`}
          >
            Wild Swaps
          </span>
        </button>
      </div>

      <GameModifierControls
        answerBonusPoints={answerBonusPoints}
        onToggleBonus={onToggleBonus}
        wrongAnswerPenalty={wrongAnswerPenalty}
        onTogglePenalty={onTogglePenalty}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
        soundVolume={soundVolume}
        onChangeSoundVolume={onChangeSoundVolume}
      />
    </div>
  );
}

/* ============================================================================
 * 11. Redesigned ThemeCard & ArenaThemeSelector
 * ============================================================================ */
export function ThemeCard({
  id,
  name,
  icon,
  isSelected,
  onSelect,
}: {
  id: ArenaThemeId;
  name: string;
  icon: string;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative rounded-2xl overflow-hidden flex flex-col transition-all duration-150 cursor-pointer active:translate-y-0.5 ${
        isSelected
          ? 'bg-gradient-to-b from-[#fef08a] to-[#facc15] border-[3px] border-[#d97706] ring-3 ring-[#fde047] shadow-[0_6px_0_#b45309,0_8px_16px_rgba(245,158,11,0.35)] -translate-y-0.5 z-10'
          : 'bg-white border-2 border-[#fde68a] shadow-[0_5px_0_#fcd34d] hover:-translate-y-0.5'
      }`}
    >
      {isSelected && (
        <div className="absolute top-1.5 right-1.5 z-20 w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gradient-to-b from-[#f59e0b] to-[#b45309] border-2 border-white shadow-md flex items-center justify-center text-white">
          <Check className="w-3.5 h-3.5" strokeWidth={4} />
        </div>
      )}

      <div className="w-full h-14 sm:h-[64px] overflow-hidden rounded-t-xl relative bg-sky-100">
        <img
          src={`/images/mb3d/${id}.png`}
          alt={name}
          className="w-full h-full object-cover block group-hover:scale-105 transition-transform duration-200"
        />
      </div>

      <div
        className={`w-full py-1.5 px-2 flex items-center justify-center gap-1.5 font-black text-xs sm:text-[13px] tracking-wide uppercase ${
          isSelected ? 'bg-[#facc15] text-[#451a03]' : 'bg-white text-[#1e293b]'
        }`}
      >
        <span className="text-sm leading-none">{icon}</span>
        <span>{name}</span>
      </div>
    </button>
  );
}

export function ArenaThemeSelector({
  selectedTheme,
  onSelectTheme,
}: {
  selectedTheme: string;
  onSelectTheme: (themeId: ArenaThemeId) => void;
}) {
  const themes: { id: ArenaThemeId; name: string; icon: string }[] = [
    { id: 'theme-sky', name: 'Sky', icon: '☁️' },
    { id: 'theme-ocean', name: 'Ocean', icon: '🌊' },
    { id: 'theme-space', name: 'Space', icon: '🚀' },
    { id: 'theme-jungle', name: 'Jungle', icon: '🌴' },
    { id: 'theme-sunset', name: 'Sunset', icon: '🌅' },
    { id: 'theme-royal', name: 'Royal', icon: '👑' },
  ];

  const activeThemeObj = themes.find((t) => t.id === selectedTheme) || themes[0];

  return (
    <div
      className="relative rounded-[28px] p-4 sm:p-5 border-[3.5px] border-white ring-3 ring-[#fbbf24]/85 shadow-[0_10px_24px_rgba(180,83,9,0.16),0_6px_0_#f59e0b,inset_0_2px_6px_rgba(255,255,255,0.95)] flex flex-col justify-between gap-3.5"
      style={{
        background: 'linear-gradient(180deg, #ffffff 0%, #fffbeb 55%, #fef3c7 100%)',
      }}
    >
      {/* Header Banner */}
      <div
        className="flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl border border-[#fde68a] shadow-[0_4px_0_#b45309,inset_0_2px_4px_rgba(255,255,255,0.45)]"
        style={{
          background: 'linear-gradient(90deg, #d97706 0%, #f59e0b 55%, #fbbf24 100%)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-white/25 border border-white/50 flex items-center justify-center text-white shadow-2xs shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <span
            className="text-white font-black text-base sm:text-lg tracking-wide uppercase"
            style={{ textShadow: '0 2px 2px rgba(120,53,15,0.55)' }}
          >
            ARENA THEME
          </span>
        </div>

        <span className="px-2.5 py-0.5 rounded-full bg-white/25 border border-white/40 text-white font-extrabold text-xs tracking-wide">
          {activeThemeObj.icon} {activeThemeObj.name}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 my-auto">
        {themes.map((t) => (
          <ThemeCard
            key={t.id}
            id={t.id}
            name={t.name}
            icon={t.icon}
            isSelected={selectedTheme === t.id}
            onSelect={() => onSelectTheme(t.id)}
          />
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 12. Clean, Non-Overlapping 3D Arcade Slider & Chunky 3D Buttons
 * ============================================================================ */
const GAME_TIME_STEPS = [
  { label: 'OFF', minutes: 0 },
  { label: '1m', minutes: 1 },
  { label: '2m', minutes: 2 },
  { label: '3m', minutes: 3 },
  { label: '5m', minutes: 5 },
  { label: '10m', minutes: 10 },
  { label: '15m', minutes: 15 },
  { label: '20m', minutes: 20 },
];

let sharedLobbyAudioCtx: AudioContext | null = null;
export function playLobbySfx(type: 'select' | 'tick' = 'select') {
  try {
    if (!sharedLobbyAudioCtx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) sharedLobbyAudioCtx = new AudioCtx();
    }
    const ctx = sharedLobbyAudioCtx;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type === 'tick' ? 'sine' : 'triangle';
    const startFreq = type === 'tick' ? 760 : 540;
    const endFreq = type === 'tick' ? 980 : 920;
    const dur = type === 'tick' ? 0.035 : 0.075;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(type === 'tick' ? 0.14 : 0.22, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  } catch {
    // ignore audio fallback
  }
}

export function BaamboozleBlueButton({
  onClick,
  children,
  className = '',
  title,
}: {
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        playLobbySfx('select');
        onClick();
      }}
      title={title}
      className={`group relative rounded-2xl px-6 sm:px-8 py-3 sm:py-3.5 bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] border-[3px] border-[#0c2d57] shadow-[0_6px_0_#0c2d57,0_10px_18px_rgba(12,45,87,0.28)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-1 active:shadow-[0_2px_0_#0c2d57] transition-all duration-150 flex items-center justify-center gap-2.5 cursor-pointer text-white font-black tracking-wide ${className}`}
    >
      {/* Top glossy highlight */}
      <div className="pointer-events-none absolute inset-x-3 top-1 h-2.5 rounded-full bg-gradient-to-b from-white/70 to-transparent" />
      {children}
    </button>
  );
}

export function BaamboozleSlider({
  min,
  max,
  value,
  displayValue,
  onChange,
  compact = false,
  tickLabels,
}: {
  min: number;
  max: number;
  value: number;
  displayValue: string | number;
  onChange: (newVal: number) => void;
  compact?: boolean;
  tickLabels?: Array<string | number>;
}) {
  const safeMax = Math.max(min, max);
  const clamped = Math.min(safeMax, Math.max(min, value));
  const percent = safeMax === min ? 0 : ((clamped - min) / (safeMax - min)) * 100;

  return (
    <div
      className={`relative flex-1 px-5 sm:px-6 select-none ${
        compact ? 'pt-9 sm:pt-10 pb-1.5' : 'pt-12 sm:pt-13 pb-2'
      }`}
    >
      {/* Inner Relative Track Wrapper so 0%..100% stays strictly inside the padded area */}
      <div className="relative w-full">
        {/* Elevated 3D Floating Value Pill Directly Above the Slider Thumb (Zero Overlap) */}
        <div
          className={`pointer-events-none absolute -translate-x-1/2 z-10 flex flex-col items-center transition-all duration-75 ${
            compact ? '-top-9 sm:-top-10' : '-top-11 sm:-top-12'
          }`}
          style={{ left: `${percent}%` }}
        >
          <div className="px-3 py-0.5 rounded-xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-2 border-white shadow-[0_3px_8px_rgba(12,45,87,0.28)] text-white font-black text-sm sm:text-base leading-tight tabular-nums whitespace-nowrap">
            {displayValue}
          </div>
          {/* Small downward pointer triangle */}
          <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[5px] border-t-[#0c2d57] -mt-[1px]" />
        </div>

        {/* Track Pill */}
        <div className="relative h-4 sm:h-5 w-full rounded-full bg-gradient-to-b from-[#0369a1]/25 to-[#0284c7]/35 border-[3px] border-white shadow-[inset_0_2px_4px_rgba(9,30,66,0.28),0_2px_4px_rgba(255,255,255,0.85)] flex items-center">
          {/* Filled Progress Bar */}
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#fde047] via-[#fb923c] to-[#f97316]"
            style={{ width: `${percent}%` }}
          />

          {/* Custom Glossy 3D Orange-Gold Circular Thumb */}
          <div
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-gradient-to-b from-[#ffd166] via-[#ff8c42] to-[#e04819] border-[3px] border-[#451a03] shadow-[0_4px_0_#451a03,0_6px_12px_rgba(0,0,0,0.25)] flex items-center justify-center transition-all duration-75 ${
              compact ? 'w-8 h-8 sm:w-9 sm:h-9' : 'w-9 h-9 sm:w-10 sm:h-10'
            }`}
            style={{ left: `${percent}%` }}
          >
            <div className="w-3 h-1.5 rounded-full bg-white/80 -mt-2.5 -ml-1.5 rotate-[-20deg]" />
          </div>

          {/* Native Invisible Range Input for Smooth Dragging & Keyboard Accessibility */}
          <input
            type="range"
            min={min}
            max={safeMax}
            step={1}
            value={clamped}
            onChange={(e) => {
              playLobbySfx('tick');
              onChange(Number(e.target.value));
            }}
            className="absolute -inset-x-4 -inset-y-4 w-[calc(100%+32px)] h-12 opacity-0 cursor-pointer z-20"
          />
        </div>

        {/* Optional Discrete Tick Labels Underneath (e.g. 5, 10, 15, 20 Rounds) */}
        {tickLabels && tickLabels.length > 1 && (
          <div className="relative flex items-center justify-between mt-2.5 px-0.5">
            {tickLabels.map((lbl, idx) => {
              const isSelected = clamped === min + idx;
              return (
                <button
                  key={String(lbl)}
                  type="button"
                  onClick={() => {
                    playLobbySfx('tick');
                    onChange(min + idx);
                  }}
                  className={`px-2 py-0.5 rounded-full text-xs font-black tabular-nums transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#0c2d57] text-white shadow-xs'
                      : 'text-[#0369a1] hover:bg-white/75 hover:text-[#0c2d57]'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 13. MysteryBox3DLobby — Baamboozle 3-Stage Flow with Full-Screen 20-Character Picker
 * ============================================================================ */
export function MysteryBox3DLobby({
  questionCount,
  selectedQuestionLimit,
  onSelectQuestionLimit,
  gameTimeMinutes = 0,
  onSelectGameTime,
  roundOptions,
  selectedRounds,
  onSelectRounds,
  fitToScreen = false,
  initialStep = 'sliders',
  numPlayers,
  maxPlayers = 8,
  onSelectNumPlayers,
  playerNames,
  onChangePlayerName,
  teamAvatars = [1, 2, 3, 4, 5, 6, 7, 8],
  onChangeTeamAvatar,
  onRandomizeTeamAvatars,
  difficulty,
  onSelectDifficulty,
  answerBonusPoints,
  onToggleBonus,
  wrongAnswerPenalty,
  onTogglePenalty,
  isMuted,
  onToggleMute,
  soundVolume,
  onChangeSoundVolume,
  selectedTheme,
  onSelectTheme,
  onStartGame,
  onOpenStudy,
  onBack,
  onOpenGameSwitcher,
  onOpenQuizEditor,
  headerBannerSrc = '/images/mb3d/header-banner-cutout.png',
  headerBannerAlt = 'Mystery Box 3D - Explorer Hamster and Golden Question Chest',
  headerBannerFramed = false,
  themeVariant = 'default',
  modeHeaderTitle = 'BOX MODE',
  optionsSubtitle = 'Choose your Mystery Box mode, bonus rules, and sound settings',
  showModeAndTheme = true,
  fixedTeamCount,
  teamsSubtitle,
  onOpenTournament,
  customCharacterOptions,
}: MysteryBox3DLobbyProps) {
  const isPushWarsTheme = themeVariant === 'push-wars';
  const [lobbyStep, setLobbyStep] = useState<'sliders' | 'teams' | 'picker'>(initialStep);
  const [editingTeamIdx, setEditingTeamIdx] = useState<number>(0);
  const [inlineEditingNameIdx, setInlineEditingNameIdx] = useState<number | null>(null);
  const [showOptionsModal, setShowOptionsModal] = useState<boolean>(false);
  const totalCharacterCount = customCharacterOptions?.length || 20;

  const effectiveNumPlayers = fixedTeamCount ?? numPlayers;
  const maxQuestions = Math.max(1, questionCount);
  const activeLimit = Math.min(
    maxQuestions,
    Math.max(1, selectedQuestionLimit ?? maxQuestions)
  );
  const perTeamCount = Math.max(1, Math.floor(activeLimit / Math.max(1, effectiveNumPlayers)));

  const currentTimeStepIdx = Math.max(
    0,
    GAME_TIME_STEPS.findIndex((s) => s.minutes === gameTimeMinutes)
  );

  const hasRoundSlider = Boolean(roundOptions && roundOptions.length > 0);
  const currentRoundIdx = hasRoundSlider
    ? Math.max(
        0,
        roundOptions!.findIndex((r) => r === selectedRounds)
      )
    : 0;
  const activeRoundValue = hasRoundSlider
    ? (roundOptions![currentRoundIdx] ?? roundOptions![0])
    : 10;

  // Local fallback if parent does not pass teamAvatars state
  const [localAvatars, setLocalAvatars] = useState<number[]>(teamAvatars);
  useEffect(() => {
    setLocalAvatars(teamAvatars);
  }, [teamAvatars]);

  // Display both selected fighters immediately on stage so no giant '?' placeholder hides them
  const [teamHasChosen, setTeamHasChosen] = useState<[boolean, boolean]>([true, true]);
  const [teamActionTriggers, setTeamActionTriggers] = useState<[number, number]>([1, 1]);

  const effectiveAvatars = onChangeTeamAvatar ? teamAvatars : localAvatars;

  const handleAssignAvatar = (teamIdx: number, avatarId: number) => {
    if (!isMuted) playLobbySfx('select');
    if (teamIdx === 0 || teamIdx === 1) {
      setTeamHasChosen((prev) => {
        const next: [boolean, boolean] = [...prev];
        next[teamIdx] = true;
        return next;
      });
      setTeamActionTriggers((prev) => {
        const next: [number, number] = [...prev];
        next[teamIdx] = prev[teamIdx] + 1;
        return next;
      });
    }
    if (onChangeTeamAvatar) {
      onChangeTeamAvatar(teamIdx, avatarId);
    } else {
      setLocalAvatars((prev) => {
        const next = [...prev];
        const existingOwner = next.findIndex((id, i) => i < effectiveNumPlayers && id === avatarId);
        if (existingOwner !== -1 && existingOwner !== teamIdx) {
          next[existingOwner] = next[teamIdx];
        }
        next[teamIdx] = avatarId;
        return next;
      });
    }
  };

  const handleRandomizeAllAvatars = () => {
    if (!isMuted) playLobbySfx('select');
    setTeamHasChosen([true, true]);
    setTeamActionTriggers((prev) => [prev[0] + 1, prev[1] + 1]);
    if (onRandomizeTeamAvatars) {
      onRandomizeTeamAvatars();
      return;
    }
    const pool = Array.from({ length: totalCharacterCount }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const assigned = pool.slice(0, 8);
    setLocalAvatars(assigned);
  };

  const handleRandomizeSingleTeam = (teamIdx: number) => {
    if (!isMuted) playLobbySfx('select');
    const usedByOthers = new Set(
      effectiveAvatars.slice(0, effectiveNumPlayers).filter((_, idx) => idx !== teamIdx)
    );
    const available = Array.from({ length: totalCharacterCount }, (_, i) => i + 1).filter(
      (id) => !usedByOthers.has(id) && id !== effectiveAvatars[teamIdx]
    );
    if (available.length > 0) {
      const pick = available[Math.floor(Math.random() * available.length)];
      handleAssignAvatar(teamIdx, pick);
    }
  };

  const isTekkenCharacterSelect =
    Boolean(customCharacterOptions) && (lobbyStep === 'teams' || lobbyStep === 'picker');
  const isFullScreenPicker = lobbyStep === 'picker' || isTekkenCharacterSelect;

  const handleTopBack = () => {
    if (!isMuted) playLobbySfx('select');
    if (lobbyStep === 'picker') {
      setLobbyStep('teams');
    } else if (lobbyStep === 'teams') {
      setLobbyStep('sliders');
    } else {
      onBack();
    }
  };

  return (
    <GameBackground lockViewport={isTekkenCharacterSelect || fitToScreen} themeVariant={themeVariant}>
      {/* Top Teacher Utility Controls */}
      <div
        className={`relative z-30 mx-auto shrink-0 flex items-center justify-between gap-2 ${
          isTekkenCharacterSelect
            ? 'w-[98vw] max-w-[1720px] pt-2 pb-1'
            : isFullScreenPicker
              ? 'w-[98vw] max-w-[1720px] pt-2.5'
              : fitToScreen
                ? 'w-[95%] sm:w-[92%] max-w-[1040px] pt-2.5 pb-1'
                : 'w-[95%] sm:w-[92%] max-w-[1080px] pt-3'
        }`}
      >
        <button
          type="button"
          onClick={handleTopBack}
          className="relative px-4 sm:px-5 py-1.5 sm:py-2 rounded-full bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:from-white hover:to-[#e0f2fe] text-[#0c2d57] font-black text-xs sm:text-sm border-[2.5px] border-white ring-2 ring-[#0284c7]/60 shadow-[0_4px_0_#0369a1,0_6px_12px_rgba(3,105,161,0.28)] flex items-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5"
        >
          <ArrowLeft className="w-4 h-4 stroke-[3]" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenGameSwitcher}
            className="relative px-4 sm:px-5 py-1.5 sm:py-2 rounded-full bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] hover:brightness-105 text-white font-black text-xs sm:text-sm border-[2.5px] border-[#bae6fd] shadow-[0_4px_0_#075985,0_6px_12px_rgba(3,105,161,0.32)] flex items-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>Games</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuizEditor}
            className="relative px-4 sm:px-5 py-1.5 sm:py-2 rounded-full bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:from-white hover:to-[#e0f2fe] text-[#0c2d57] font-black text-xs sm:text-sm border-[2.5px] border-white ring-2 ring-[#0284c7]/60 shadow-[0_4px_0_#0369a1,0_6px_12px_rgba(3,105,161,0.28)] flex items-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5"
          >
            <Edit3 className="w-3.5 h-3.5 stroke-[2.8]" />
            <span>Edit Questions ({questionCount})</span>
          </button>
        </div>
      </div>

      {/* Main Centered Tropical Adventure Stage */}
      <div
        className={`relative z-20 w-full flex-1 min-h-0 flex flex-col items-center justify-center ${
          isTekkenCharacterSelect
            ? 'pb-2 pt-0.5 overflow-hidden'
            : fitToScreen
              ? 'pb-2.5 sm:pb-3 pt-0.5 overflow-hidden'
              : 'pb-4 sm:pb-6 pt-1'
        }`}
      >
        {/* Hide the large top banner during Full-Screen Character Picker so the characters fill the screen */}
        {!isFullScreenPicker && (
          <GameLogo
            src={headerBannerSrc}
            alt={headerBannerAlt}
            framed={headerBannerFramed}
            compact={fitToScreen}
          />
        )}

        {isTekkenCharacterSelect && customCharacterOptions ? (
          (() => {
            const leftPicked = teamHasChosen[0];
            const rightPicked = teamHasChosen[1];
            const leftAvatarId =
              ((Math.max(1, effectiveAvatars[0] || 4) - 1) % totalCharacterCount) + 1;
            const rightAvatarId =
              ((Math.max(1, effectiveAvatars[1] || 3) - 1) % totalCharacterCount) + 1;
            const leftChar =
              customCharacterOptions.find((c) => c.id === leftAvatarId) ||
              customCharacterOptions[0];
            const rightChar =
              customCharacterOptions.find((c) => c.id === rightAvatarId) ||
              customCharacterOptions[Math.min(1, customCharacterOptions.length - 1)];
            const team1Name = playerNames[0] ?? 'Team 1';
            const team2Name = playerNames[1] ?? 'Team 2';
            const halfIndex = Math.ceil(customCharacterOptions.length / 2);
            const leftRoster = customCharacterOptions.slice(0, halfIndex);
            const rightRoster = customCharacterOptions.slice(halfIndex);

            const pwLeftPrimary = leftChar?.swatches?.[0] || '#38bdf8';
            const pwLeftAccent = leftChar?.swatches?.[1] || '#2563eb';
            const pwRightPrimary = rightChar?.swatches?.[0] || '#f472b6';
            const pwRightAccent = rightChar?.swatches?.[1] || '#db2777';

            const renderRosterTile = (charOpt: NonNullable<typeof customCharacterOptions>[number]) => {
              const is1P = leftPicked && leftAvatarId === charOpt.id;
              const is2P = rightPicked && rightAvatarId === charOpt.id;
              const tileColor = charOpt.swatches?.[0] || '#38bdf8';
              const tileAccent = charOpt.swatches?.[1] || '#1d4ed8';
              return (
                <div
                  key={charOpt.id}
                  onClick={() => {
                    const targetTeam = !leftPicked
                      ? 0
                      : !rightPicked
                        ? 1
                        : editingTeamIdx === 1
                          ? 1
                          : 0;
                    handleAssignAvatar(targetTeam, charOpt.id);
                    setEditingTeamIdx(targetTeam === 0 ? 1 : 0);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      const targetTeam = !leftPicked
                        ? 0
                        : !rightPicked
                          ? 1
                          : editingTeamIdx === 1
                            ? 1
                            : 0;
                      handleAssignAvatar(targetTeam, charOpt.id);
                      setEditingTeamIdx(targetTeam === 0 ? 1 : 0);
                    }
                  }}
                  className={`group relative w-full ${
                    isPushWarsTheme
                      ? 'h-[100px] sm:h-[118px] lg:h-[136px] xl:h-[150px]'
                      : 'h-[94px] sm:h-[112px] lg:h-[130px] xl:h-[146px]'
                  } min-w-0 bg-gradient-to-b from-[#1a243b] via-[#0e1526] to-[#070b14] border-2 transition-all duration-150 cursor-pointer select-none overflow-hidden flex flex-col justify-between rounded-md ${
                    is1P && is2P
                      ? 'border-amber-400 ring-2 ring-amber-400/80 shadow-[0_0_24px_rgba(251,191,36,0.75)] -translate-y-1'
                      : is1P
                        ? 'border-[#38bdf8] ring-2 ring-[#2563eb]/90 shadow-[0_0_24px_rgba(37,99,235,0.85)] -translate-y-1'
                        : is2P
                          ? isPushWarsTheme
                            ? 'border-[#ff70b8] ring-2 ring-[#ec4899]/90 shadow-[0_0_24px_rgba(236,72,153,0.85)] -translate-y-1'
                            : 'border-[#ef4444] ring-2 ring-[#dc2626]/90 shadow-[0_0_24px_rgba(239,68,68,0.85)] -translate-y-1'
                          : 'border-slate-500/50 hover:border-amber-300/90 hover:-translate-y-0.5 shadow-[0_8px_18px_rgba(0,0,0,0.7)]'
                  }`}
                >
                  {/* Background Metallic Grid & Team Color Aura */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-65"
                    style={{
                      background: isPushWarsTheme
                        ? `radial-gradient(circle at 50% 42%, ${tileColor}88 0%, ${tileAccent}33 48%, rgba(15,23,42,0) 80%)`
                        : is1P
                          ? 'radial-gradient(circle at 50% 38%, rgba(37,99,235,0.55) 0%, rgba(15,23,42,0) 72%)'
                          : is2P
                            ? 'radial-gradient(circle at 50% 38%, rgba(239,68,68,0.55) 0%, rgba(15,23,42,0) 72%)'
                            : 'radial-gradient(circle at 50% 38%, rgba(148,163,184,0.22) 0%, rgba(15,23,42,0) 72%)',
                    }}
                  />

                  {/* Top Corner Quick 1P (Blue) / 2P (Pink or Red) Assign Badges */}
                  <div className="relative z-20 flex items-center justify-between px-1 pt-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingTeamIdx(0);
                        handleAssignAvatar(0, charOpt.id);
                      }}
                      title={`Assign ${charOpt.name} to ${team1Name || 'Team 1'}`}
                      className={`px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black italic tracking-wider uppercase transition-all cursor-pointer leading-none ${
                        is1P
                          ? 'bg-[#2563eb] text-white shadow-[0_0_10px_rgba(37,99,235,0.95)] border border-sky-200'
                          : 'bg-black/65 text-sky-300/85 hover:bg-[#2563eb] hover:text-white border border-sky-500/45'
                      }`}
                    >
                      1P
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingTeamIdx(1);
                        handleAssignAvatar(1, charOpt.id);
                      }}
                      title={`Assign ${charOpt.name} to ${team2Name || 'Team 2'}`}
                      className={`px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black italic tracking-wider uppercase transition-all cursor-pointer leading-none ${
                        is2P
                          ? isPushWarsTheme
                            ? 'bg-[#ec4899] text-white shadow-[0_0_10px_rgba(236,72,153,0.95)] border border-pink-200'
                            : 'bg-[#ef4444] text-white shadow-[0_0_10px_rgba(239,68,68,0.95)] border border-rose-200'
                          : isPushWarsTheme
                            ? 'bg-black/65 text-pink-300/85 hover:bg-[#ec4899] hover:text-white border border-pink-400/45'
                            : 'bg-black/65 text-rose-300/85 hover:bg-[#ef4444] hover:text-white border border-rose-500/45'
                      }`}
                    >
                      2P
                    </button>
                  </div>

                  {/* 3D / 2D Fighter Portrait Full-Body Render */}
                  <div className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden px-0.5 group-hover:scale-105 transition-transform duration-150">
                    {charOpt.renderAvatar(0)}
                  </div>

                  {/* Bottom Slanted Metallic Fighter Name Strip */}
                  <div
                    className={`relative z-20 w-full py-1 px-1 border-t text-center shrink-0 ${
                      isPushWarsTheme
                        ? 'border-white/30'
                        : is1P
                          ? 'bg-gradient-to-r from-[#1e3a8a] via-[#2563eb] to-[#1e3a8a] border-sky-300/75'
                          : is2P
                            ? 'bg-gradient-to-r from-[#7f1d1d] via-[#dc2626] to-[#7f1d1d] border-rose-300/75'
                            : 'bg-gradient-to-r from-[#090d16] via-[#1e293b] to-[#090d16] border-white/15'
                    }`}
                    style={
                      isPushWarsTheme
                        ? {
                            background: `linear-gradient(90deg, ${tileAccent} 0%, ${tileColor} 50%, ${tileAccent} 100%)`,
                          }
                        : undefined
                    }
                  >
                    <span className="block truncate text-[9px] sm:text-[10px] xl:text-[11px] font-black italic uppercase tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {charOpt.name}
                    </span>
                  </div>
                </div>
              );
            };

            return (
              <div
                className={`relative z-20 w-[98vw] max-w-[1720px] flex-1 min-h-0 h-full mx-auto rounded-[22px] sm:rounded-[26px] overflow-hidden border-[3px] ${
                  isPushWarsTheme
                    ? 'border-white/90 shadow-[0_24px_70px_rgba(30,27,75,0.55)]'
                    : 'border-cyan-400/50 shadow-[0_24px_70px_rgba(0,0,0,0.9)]'
                } flex flex-col justify-between text-white select-none`}
                style={{
                  background: isPushWarsTheme
                    ? `linear-gradient(90deg, ${pwLeftAccent} 0%, ${pwLeftPrimary} 48.5%, #ffffff 50%, ${pwRightPrimary} 51.5%, ${pwRightAccent} 100%)`
                    : 'linear-gradient(90deg, #030d26 0%, #072056 26%, #0c3587 46%, #050a18 50%, #7f0d22 54%, #560714 74%, #240308 100%)',
                }}
              >
                {/* ============================================================
                 * RICH MULTI-LAYERED CHAMPIONSHIP ARENA BACKDROP
                 * ============================================================ */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
                  {/* Left Stadium Diagonal Light Beams */}
                  <div
                    className="absolute inset-y-0 left-0 w-1/2 opacity-45"
                    style={{
                      backgroundImage: isPushWarsTheme
                        ? 'repeating-linear-gradient(-34deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 22px, transparent 22px, transparent 66px), radial-gradient(circle at 28% 18%, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.12) 42%, transparent 72%)'
                        : 'repeating-linear-gradient(-34deg, rgba(56,189,248,0.18) 0px, rgba(56,189,248,0.18) 22px, transparent 22px, transparent 66px), radial-gradient(circle at 28% 18%, rgba(56,189,248,0.52) 0%, rgba(37,99,235,0.24) 42%, transparent 72%)',
                    }}
                  />
                  {/* Right Stadium Diagonal Light Beams */}
                  <div
                    className="absolute inset-y-0 right-0 w-1/2 opacity-45"
                    style={{
                      backgroundImage: isPushWarsTheme
                        ? 'repeating-linear-gradient(34deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 22px, transparent 22px, transparent 66px), radial-gradient(circle at 72% 18%, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.12) 42%, transparent 72%)'
                        : 'repeating-linear-gradient(34deg, rgba(251,113,133,0.18) 0px, rgba(251,113,133,0.18) 22px, transparent 22px, transparent 66px), radial-gradient(circle at 72% 18%, rgba(244,63,94,0.52) 0%, rgba(220,38,38,0.24) 42%, transparent 72%)',
                    }}
                  />

                  {/* Left Volumetric Spotlight */}
                  <div
                    className="absolute left-0 top-0 w-1/2 h-full opacity-85"
                    style={{
                      background: isPushWarsTheme
                        ? 'radial-gradient(circle at 46% 44%, rgba(255,255,255,0.46) 0%, rgba(255,255,255,0.16) 38%, rgba(15,23,42,0) 74%)'
                        : 'radial-gradient(circle at 46% 44%, rgba(37,99,235,0.68) 0%, rgba(14,165,233,0.32) 38%, rgba(3,13,38,0) 74%)',
                    }}
                  />
                  {/* Right Volumetric Spotlight */}
                  <div
                    className="absolute right-0 top-0 w-1/2 h-full opacity-85"
                    style={{
                      background: isPushWarsTheme
                        ? 'radial-gradient(circle at 54% 44%, rgba(255,255,255,0.44) 0%, rgba(255,255,255,0.16) 38%, rgba(15,23,42,0) 74%)'
                        : 'radial-gradient(circle at 54% 44%, rgba(239,68,68,0.68) 0%, rgba(225,29,72,0.32) 38%, rgba(36,3,8,0) 74%)',
                    }}
                  />

                  {/* Perspective Cyber-Grid Stadium Floor (Lower Arena Deck) */}
                  <div
                    className="absolute inset-x-0 top-[56%] bottom-0 opacity-45"
                    style={{
                      backgroundImage: isPushWarsTheme
                        ? 'linear-gradient(180deg, rgba(255,255,255,0.28) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.2) 1px, transparent 1px)'
                        : 'linear-gradient(180deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.18) 1px, transparent 1px)',
                      backgroundSize: '56px 28px',
                    }}
                  />

                  {/* Left 3D Glowing Fighter Stage Pedestal */}
                  <div
                    className={`absolute left-[25%] top-[53%] -translate-x-1/2 w-[260px] sm:w-[360px] md:w-[440px] h-[54px] sm:h-[68px] rounded-[100%] border-2 opacity-90 ${
                      isPushWarsTheme ? 'border-white/95' : 'border-cyan-200/90'
                    }`}
                    style={{
                      background: isPushWarsTheme
                        ? `radial-gradient(ellipse at center, rgba(255,255,255,0.62) 0%, ${pwLeftPrimary}66 52%, rgba(15,23,42,0) 80%)`
                        : 'radial-gradient(ellipse at center, rgba(255,255,255,0.55) 0%, rgba(56,189,248,0.45) 52%, rgba(15,23,42,0) 80%)',
                      boxShadow: isPushWarsTheme
                        ? `0 0 42px 8px ${pwLeftAccent}aa, inset 0 0 24px rgba(255,255,255,0.9)`
                        : '0 0 42px 8px rgba(37,99,235,0.65), inset 0 0 24px rgba(224,242,254,0.9)',
                    }}
                  />
                  {/* Right 3D Glowing Fighter Stage Pedestal */}
                  <div
                    className={`absolute left-[75%] top-[53%] -translate-x-1/2 w-[260px] sm:w-[360px] md:w-[440px] h-[54px] sm:h-[68px] rounded-[100%] border-2 opacity-90 ${
                      isPushWarsTheme ? 'border-white/95' : 'border-rose-300/80'
                    }`}
                    style={{
                      background: isPushWarsTheme
                        ? `radial-gradient(ellipse at center, rgba(255,255,255,0.62) 0%, ${pwRightPrimary}66 52%, rgba(15,23,42,0) 80%)`
                        : 'radial-gradient(ellipse at center, rgba(251,113,133,0.65) 0%, rgba(220,38,38,0.38) 52%, rgba(15,23,42,0) 80%)',
                      boxShadow: isPushWarsTheme
                        ? `0 0 42px 8px ${pwRightAccent}aa, inset 0 0 24px rgba(255,255,255,0.9)`
                        : '0 0 42px 8px rgba(239,68,68,0.85), inset 0 0 24px rgba(253,164,175,0.85)',
                    }}
                  />

                  {/* Center Vertical Energy Clash Rift + Glowing VS Core */}
                  <div
                    className="absolute left-1/2 top-0 bottom-[32%] w-[5px] -translate-x-1/2 opacity-95"
                    style={{
                      background: isPushWarsTheme
                        ? 'linear-gradient(180deg, rgba(255,255,255,0.6) 0%, #ffffff 30%, #ffffff 70%, rgba(255,255,255,0.6) 100%)'
                        : 'linear-gradient(180deg, transparent 0%, #38bdf8 22%, #ffffff 50%, #ef4444 78%, transparent 100%)',
                      boxShadow: isPushWarsTheme
                        ? `-8px 0 26px ${pwLeftPrimary}, 8px 0 26px ${pwRightPrimary}, 0 0 18px rgba(255,255,255,0.95)`
                        : '-8px 0 24px rgba(56,189,248,0.85), 8px 0 24px rgba(239,68,68,0.85)',
                    }}
                  />
                  {/* Center VS Emblem Medallion */}
                  <div
                    className={`absolute left-1/2 top-[28%] -translate-x-1/2 -translate-y-1/2 w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-white shadow-[0_0_32px_rgba(255,255,255,0.85)] flex items-center justify-center ${
                      isPushWarsTheme
                        ? ''
                        : 'bg-gradient-to-br from-[#2563eb] via-slate-950 to-[#ef4444]'
                    }`}
                    style={
                      isPushWarsTheme
                        ? {
                            background: `linear-gradient(135deg, ${pwLeftAccent} 0%, ${pwLeftPrimary} 45%, ${pwRightPrimary} 55%, ${pwRightAccent} 100%)`,
                          }
                        : undefined
                    }
                  >
                    <span className="font-black italic text-lg sm:text-xl tracking-tighter text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
                      VS
                    </span>
                  </div>

                  {/* Center Anamorphic Horizontal Laser Horizon */}
                  <div
                    className="absolute inset-x-0 top-[56%] h-[3px] opacity-95"
                    style={{
                      background: isPushWarsTheme
                        ? `linear-gradient(90deg, transparent 0%, ${pwLeftPrimary} 15%, #ffffff 50%, ${pwRightPrimary} 85%, transparent 100%)`
                        : 'linear-gradient(90deg, transparent 0%, #2563eb 15%, #38bdf8 38%, #ffffff 50%, #fb7185 62%, #ef4444 85%, transparent 100%)',
                      boxShadow: '0 0 28px 4px rgba(255,255,255,0.6)',
                    }}
                  />
                </div>

                {/* ============================================================
                 * MAIN TEAM 1 & TEAM 2 HERO STAGE + OVERLAID TEAM NAMEPLATES
                 * ============================================================ */}
                <div className="relative z-20 w-full flex-1 min-h-0 grid grid-cols-2 items-stretch px-3 sm:px-8 pt-2 pb-1 gap-2 sm:gap-4 overflow-hidden">
                  {/* LEFT TEAM 1 STAGE & NAMEPLATE */}
                  <div
                    onClick={() => {
                      setEditingTeamIdx(0);
                      setTeamActionTriggers((prev) => [prev[0] + 1, prev[1]]);
                    }}
                    className="relative flex flex-col items-center justify-center min-h-0 h-full cursor-pointer group"
                  >
                    {/* Large Full-Body Team 1 Fighter Showcase */}
                    <div
                      className={`relative z-10 w-full flex-1 min-h-0 flex items-center justify-center overflow-visible ${
                        isPushWarsTheme ? 'pb-1' : 'pb-6 sm:pb-4'
                      }`}
                    >
                      {leftChar &&
                        (leftChar.renderShowcase
                          ? leftChar.renderShowcase(0, teamActionTriggers[0])
                          : leftChar.renderAvatar(0))}
                    </div>

                    {/* Slanted Tekken Metallic Fighter Name + Click-to-Edit Team 1 Banner anchored bottom-left */}
                    <div className="absolute bottom-1 sm:bottom-2 left-0 sm:left-2 z-30 flex flex-col items-start pointer-events-auto max-w-[92%]">
                      {inlineEditingNameIdx === 0 ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mb-1 flex items-center gap-1.5 bg-[#0f172a] border-2 border-[#38bdf8] px-2.5 py-1 rounded-xl shadow-[0_0_20px_rgba(56,189,248,0.85)]"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={team1Name}
                            placeholder="Team 1"
                            onChange={(e) => onChangePlayerName(0, e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onBlur={() => {
                              if (!team1Name || !team1Name.trim()) {
                                onChangePlayerName(0, 'Team 1');
                              }
                              setInlineEditingNameIdx(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                if (!team1Name || !team1Name.trim()) {
                                  onChangePlayerName(0, 'Team 1');
                                }
                                setInlineEditingNameIdx(null);
                              }
                            }}
                            aria-label="Edit Team 1 name"
                            className="w-32 sm:w-48 bg-black/85 text-white font-black text-sm sm:text-lg px-2.5 py-0.5 rounded-lg border border-sky-400/60 focus:outline-none"
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if (!team1Name || !team1Name.trim()) {
                                onChangePlayerName(0, 'Team 1');
                              }
                              setInlineEditingNameIdx(null);
                            }}
                            className="px-2.5 py-0.5 bg-[#2563eb] text-white font-black text-xs sm:text-sm rounded-lg cursor-pointer"
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isMuted) playLobbySfx('tick');
                            setInlineEditingNameIdx(0);
                          }}
                          title="Click to edit Team 1 name"
                          style={
                            isPushWarsTheme
                              ? {
                                  background: `linear-gradient(90deg, ${pwLeftPrimary} 0%, ${pwLeftAccent} 100%)`,
                                  boxShadow: `0 0 22px ${pwLeftAccent}cc`,
                                }
                              : undefined
                          }
                          className={`mb-1 px-3.5 sm:px-5 py-1 sm:py-1.5 rounded-xl border-2 text-white font-black italic text-sm sm:text-xl md:text-2xl uppercase tracking-wider flex items-center gap-2 cursor-pointer hover:brightness-115 transition-all ${
                            isPushWarsTheme
                              ? 'border-white/95'
                              : 'bg-gradient-to-r from-[#2563eb] via-[#1d4ed8] to-[#1e3a8a] border-sky-200/90 shadow-[0_0_20px_rgba(37,99,235,0.8)]'
                          }`}
                        >
                          <span className="truncate max-w-[160px] sm:max-w-[260px] drop-shadow-[0_1.5px_0_rgba(15,23,42,0.8)]">
                            {team1Name || 'Team 1'}
                          </span>
                          <Edit3 className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 ${isPushWarsTheme ? 'text-white' : 'text-sky-200'}`} />
                        </button>
                      )}

                      <div
                        className="inline-block pl-1 pr-4 text-xl sm:text-3xl lg:text-4xl font-black italic uppercase tracking-tight leading-none select-none overflow-visible whitespace-nowrap"
                        style={{
                          backgroundImage: isPushWarsTheme
                            ? 'linear-gradient(180deg, #ffffff 0%, #f8fafc 60%, #ffffff 100%)'
                            : 'linear-gradient(180deg, #ffffff 0%, #e0f2fe 45%, #7dd3fc 55%, #f0f9ff 100%)',
                          WebkitBackgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                          filter: isPushWarsTheme
                            ? `drop-shadow(0 3px 0 #090d16) drop-shadow(0 0 18px ${pwLeftAccent})`
                            : 'drop-shadow(0 3px 0 #090d16) drop-shadow(0 0 18px rgba(37,99,235,0.9))',
                        }}
                      >
                        {leftChar?.name || 'MESSI GOAT'}
                      </div>
                      <div
                        style={
                          isPushWarsTheme
                            ? {
                                background: `linear-gradient(90deg, ${pwLeftAccent} 0%, ${pwLeftPrimary} 55%, transparent 100%)`,
                                boxShadow: `0 0 12px ${pwLeftPrimary}`,
                              }
                            : undefined
                        }
                        className={`w-36 sm:w-60 h-1 mt-1 ${
                          isPushWarsTheme
                            ? ''
                            : 'bg-gradient-to-r from-[#2563eb] via-[#38bdf8] to-transparent shadow-[0_0_12px_#38bdf8]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* RIGHT TEAM 2 (RED) STAGE & NAMEPLATE */}
                  <div
                    onClick={() => {
                      setEditingTeamIdx(1);
                      setTeamActionTriggers((prev) => [prev[0], prev[1] + 1]);
                    }}
                    className="relative flex flex-col items-center justify-center min-h-0 h-full cursor-pointer group"
                  >
                    {/* Large Full-Body Team 2 Fighter Showcase */}
                    <div
                      className={`relative z-10 w-full flex-1 min-h-0 flex items-center justify-center overflow-visible ${
                        isPushWarsTheme ? 'pb-1' : 'pb-6 sm:pb-4'
                      }`}
                    >
                      {rightChar &&
                        (rightChar.renderShowcase
                          ? rightChar.renderShowcase(1, teamActionTriggers[1])
                          : rightChar.renderAvatar(1))}
                    </div>

                    {/* Slanted Tekken Metallic Fighter Name + Click-to-Edit Team 2 Banner anchored bottom-right */}
                    <div className="absolute bottom-1 sm:bottom-2 right-0 sm:right-2 z-30 flex flex-col items-end pointer-events-auto max-w-[92%]">
                      {inlineEditingNameIdx === 1 ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`mb-1 flex items-center gap-1.5 bg-[#1e293b] border-2 px-2.5 py-1 rounded-xl ${
                            isPushWarsTheme
                              ? 'border-[#ff70b8] shadow-[0_0_20px_rgba(236,72,153,0.85)]'
                              : 'border-[#ef4444] shadow-[0_0_20px_rgba(239,68,68,0.85)]'
                          }`}
                        >
                          <input
                            type="text"
                            autoFocus
                            value={team2Name}
                            placeholder="Team 2"
                            onChange={(e) => onChangePlayerName(1, e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onBlur={() => {
                              if (!team2Name || !team2Name.trim()) {
                                onChangePlayerName(1, 'Team 2');
                              }
                              setInlineEditingNameIdx(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                if (!team2Name || !team2Name.trim()) {
                                  onChangePlayerName(1, 'Team 2');
                                }
                                setInlineEditingNameIdx(null);
                              }
                            }}
                            aria-label="Edit Team 2 name"
                            className={`w-32 sm:w-48 bg-black/85 text-white font-black text-sm sm:text-lg px-2.5 py-0.5 rounded-lg border focus:outline-none text-right ${
                              isPushWarsTheme ? 'border-pink-300/70' : 'border-rose-400/60'
                            }`}
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if (!team2Name || !team2Name.trim()) {
                                onChangePlayerName(1, 'Team 2');
                              }
                              setInlineEditingNameIdx(null);
                            }}
                            className={`px-2.5 py-0.5 text-white font-black text-xs sm:text-sm rounded-lg cursor-pointer ${
                              isPushWarsTheme ? 'bg-[#ec4899]' : 'bg-[#ef4444]'
                            }`}
                          >
                            OK
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isMuted) playLobbySfx('tick');
                            setInlineEditingNameIdx(1);
                          }}
                          title="Click to edit Team 2 name"
                          style={
                            isPushWarsTheme
                              ? {
                                  background: `linear-gradient(270deg, ${pwRightPrimary} 0%, ${pwRightAccent} 100%)`,
                                  boxShadow: `0 0 22px ${pwRightAccent}cc`,
                                }
                              : undefined
                          }
                          className={`mb-1 px-3.5 sm:px-5 py-1 sm:py-1.5 rounded-xl border-2 text-white font-black italic text-sm sm:text-xl md:text-2xl uppercase tracking-wider flex items-center gap-2 cursor-pointer hover:brightness-115 transition-all ${
                            isPushWarsTheme
                              ? 'border-white/95'
                              : 'bg-gradient-to-l from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border-rose-200/90 shadow-[0_0_20px_rgba(239,68,68,0.8)]'
                          }`}
                        >
                          <Edit3 className={`w-3.5 h-3.5 sm:w-5 sm:h-5 shrink-0 ${isPushWarsTheme ? 'text-white' : 'text-rose-200'}`} />
                          <span className="truncate max-w-[160px] sm:max-w-[260px] drop-shadow-[0_1.5px_0_rgba(15,23,42,0.8)]">
                            {team2Name || 'Team 2'}
                          </span>
                        </button>
                      )}

                      <div
                        className="inline-block pl-3 pr-2 text-xl sm:text-3xl lg:text-4xl font-black italic uppercase tracking-tight leading-none text-right select-none overflow-visible whitespace-nowrap"
                        style={{
                          backgroundImage: isPushWarsTheme
                            ? 'linear-gradient(180deg, #ffffff 0%, #f8fafc 60%, #ffffff 100%)'
                            : 'linear-gradient(180deg, #ffffff 0%, #ffe4e6 45%, #fda4af 55%, #fff1f2 100%)',
                          WebkitBackgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                          filter: isPushWarsTheme
                            ? `drop-shadow(0 3px 0 #090d16) drop-shadow(0 0 18px ${pwRightAccent})`
                            : 'drop-shadow(0 3px 0 #090d16) drop-shadow(0 0 18px rgba(239,68,68,0.9))',
                        }}
                      >
                        {rightChar?.name || 'RONALDO'}
                      </div>
                      <div
                        style={
                          isPushWarsTheme
                            ? {
                                background: `linear-gradient(270deg, ${pwRightAccent} 0%, ${pwRightPrimary} 55%, transparent 100%)`,
                                boxShadow: `0 0 12px ${pwRightPrimary}`,
                              }
                            : undefined
                        }
                        className={`w-36 sm:w-60 h-1 mt-1 ${
                          isPushWarsTheme
                            ? ''
                            : 'bg-gradient-to-l from-[#ef4444] via-[#fb7185] to-transparent shadow-[0_0_12px_#ef4444]'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                {/* ============================================================
                 * LOWER STAGE: ALL CHARACTERS IN ONE SINGLE FIT-TO-SCREEN ROW
                 * ============================================================ */}
                <div className="relative z-20 w-full px-2.5 sm:px-4 py-1.5 sm:py-2 shrink-0">
                  <div className="w-full grid grid-cols-4 sm:grid-cols-6 lg:grid-flow-col lg:auto-cols-fr gap-1.5 sm:gap-2 items-stretch">
                    {/* Random Select Metallic Slot */}
                    <button
                      type="button"
                      onClick={handleRandomizeAllAvatars}
                      title="Randomize Fighters"
                      className={`group relative w-full ${
                        isPushWarsTheme
                          ? 'h-[100px] sm:h-[118px] lg:h-[136px] xl:h-[150px]'
                          : 'h-[94px] sm:h-[112px] lg:h-[130px] xl:h-[146px]'
                      } min-w-0 rounded-md bg-gradient-to-b from-[#273249] via-[#111827] to-[#060911] border-2 border-amber-400/75 hover:border-amber-300 shadow-[0_8px_20px_rgba(0,0,0,0.8),0_0_16px_rgba(251,191,36,0.22)] hover:shadow-[0_0_24px_rgba(251,191,36,0.6)] hover:-translate-y-0.5 transition-all duration-150 flex flex-col items-center justify-between py-1.5 px-1 cursor-pointer select-none`}
                    >
                      <div className="w-full flex items-center justify-between px-0.5">
                        <span className="px-1 py-0.5 text-[9px] font-black italic uppercase leading-none bg-black/50 text-sky-300 border border-sky-400/40">
                          1P
                        </span>
                        <span className={`px-1 py-0.5 text-[9px] font-black italic uppercase leading-none bg-black/50 border ${isPushWarsTheme ? 'text-pink-300 border-pink-400/45' : 'text-rose-300 border-rose-400/40'}`}>
                          2P
                        </span>
                      </div>

                      <span
                        className="inline-block px-2 text-3xl sm:text-4xl lg:text-5xl font-black italic leading-none group-hover:scale-110 transition-transform"
                        style={{
                          backgroundImage:
                            'linear-gradient(180deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
                          WebkitBackgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                          filter: 'drop-shadow(0 3px 8px rgba(245,158,11,0.55))',
                        }}
                      >
                        ?
                      </span>

                      <span className="text-[9px] sm:text-[10px] font-black italic uppercase tracking-wider text-amber-300/90">
                        RANDOM
                      </span>
                    </button>

                    {leftRoster.map((charOpt) => renderRosterTile(charOpt))}
                    {rightRoster.map((charOpt) => renderRosterTile(charOpt))}
                  </div>
                </div>

                {/* ============================================================
                 * BOTTOM BAR: BACK ON LEFT, START IN MIDDLE, RANDOM/OPTIONS ON RIGHT
                 * ============================================================ */}
                <div className="relative z-20 w-full shrink-0 bg-black/80 border-t border-white/15 px-3 sm:px-6 py-2 sm:py-2.5 grid grid-cols-3 items-center gap-2 backdrop-blur-md">
                  {/* Left: Back */}
                  <div className="flex items-center justify-start">
                    <button
                      type="button"
                      onClick={() => setLobbyStep('sliders')}
                      className="px-4 sm:px-5 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/20 text-white font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
                    >
                      Back
                    </button>
                  </div>

                  {/* Center: START Button directly in the middle */}
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={onStartGame}
                      style={
                        isPushWarsTheme
                          ? {
                              background: `linear-gradient(90deg, ${pwLeftAccent} 0%, ${pwLeftPrimary} 46%, ${pwRightPrimary} 54%, ${pwRightAccent} 100%)`,
                              boxShadow: `0 0 26px ${pwRightAccent}99`,
                            }
                          : undefined
                      }
                      className={`px-9 sm:px-14 py-2 sm:py-2.5 rounded-xl hover:brightness-110 font-black italic text-base sm:text-xl uppercase tracking-wider border-2 border-white flex items-center justify-center cursor-pointer transition-all hover:scale-[1.03] active:translate-y-0.5 ${
                        isPushWarsTheme
                          ? 'text-white'
                          : 'bg-gradient-to-r from-[#ef4444] via-[#f59e0b] to-[#eab308] text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.75)]'
                      }`}
                    >
                      <span className="px-2 drop-shadow-[0_1.5px_0_rgba(15,23,42,0.75)]">START</span>
                    </button>
                  </div>

                  {/* Right: Random & Options */}
                  <div className="flex items-center justify-end gap-2 sm:gap-2.5">
                    <button
                      type="button"
                      onClick={handleRandomizeAllAvatars}
                      className="px-3.5 sm:px-4 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/20 text-white font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
                    >
                      Random
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowOptionsModal(true)}
                      className="px-3.5 sm:px-4 py-2 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/20 text-white font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
                    >
                      Options
                    </button>
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
        <MainGamePanel fullScreen={isFullScreenPicker} compact={fitToScreen} themeVariant={themeVariant}>
          {/* ================================================================
           * STEP 1: SLIDERS (TEAMS, QUESTIONS + EDIT, ROUNDS or GAME TIME) + NEXT
           * ================================================================ */}
          {lobbyStep === 'sliders' && (
            <div
              className={`w-full max-w-3xl mx-auto flex flex-col ${
                fitToScreen ? 'gap-1.5 sm:gap-2.5 py-0.5' : 'gap-3 sm:gap-4 py-2 sm:py-3'
              }`}
            >
              {/* ROW 1: TEAMS (FIXED BADGE WHEN fixedTeamCount IS SET, SLIDER OTHERWISE) */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-6">
                <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                    <Users className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.6]" />
                  </div>
                  <span className="text-xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                    TEAMS
                  </span>
                </div>

                <div className="flex-1 flex items-center gap-3">
                  {fixedTeamCount !== undefined ? (
                    <div className="flex-1 px-2 sm:px-6 flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white shadow-[0_5px_0_rgba(12,45,87,0.32),0_8px_16px_rgba(12,45,87,0.2)]">
                        <span className="flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 rounded-full bg-[#38bdf8] border-2 border-white shadow-xs" />
                          <span className={`w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${isPushWarsTheme ? 'bg-[#ff58a8]' : 'bg-[#ef4444]'}`} />
                        </span>
                        <span className="text-xl sm:text-2xl font-black text-white tracking-wide uppercase tabular-nums">
                          {effectiveNumPlayers} TEAMS
                        </span>
                      </div>

                      {onOpenTournament && (
                        <button
                          type="button"
                          onClick={() => {
                            playLobbySfx('select');
                            onOpenTournament();
                          }}
                          className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#fbbf24] via-[#f59e0b] to-[#d97706] hover:from-[#fde047] hover:to-[#f59e0b] active:translate-y-0.5 border-[3px] border-white shadow-[0_5px_0_#92400e,0_8px_18px_rgba(217,119,6,0.3)] transition-all cursor-pointer group"
                          title="Start a Class Elimination Tournament"
                        >
                          <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-[#0c2d57] stroke-[2.6] group-hover:scale-110 transition-transform" />
                          <span className="text-xl sm:text-2xl font-black text-[#0c2d57] tracking-wide uppercase">
                            TOURNAMENT
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <BaamboozleSlider
                      min={1}
                      max={maxPlayers}
                      value={effectiveNumPlayers}
                      displayValue={effectiveNumPlayers}
                      onChange={(val) => onSelectNumPlayers(val)}
                      compact={fitToScreen}
                    />
                  )}
                  {!onOpenTournament && <div className="hidden sm:block w-[112px] shrink-0" />}
                </div>
              </div>

              {/* ROW 2: QUESTIONS SLIDER + EDIT BUTTON */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-6">
                <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                    <HelpCircle className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.6]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase leading-none drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                      QUESTIONS
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0284c7]/15 text-[#0369a1] border border-[#0284c7]/30 font-extrabold text-xs sm:text-[13px] tracking-wide mt-1 w-fit">
                      {effectiveNumPlayers > 1 ? `${perTeamCount} each` : `${activeLimit} total`}
                    </span>
                  </div>
                </div>

                <div className="flex-1 flex items-center gap-3">
                  <BaamboozleSlider
                    min={1}
                    max={maxQuestions}
                    value={activeLimit}
                    displayValue={activeLimit}
                    onChange={(val) => onSelectQuestionLimit && onSelectQuestionLimit(val)}
                    compact={fitToScreen}
                  />

                  <BaamboozleBlueButton
                    onClick={onOpenQuizEditor}
                    className="!px-4 !py-2 !rounded-xl shrink-0 w-[112px]"
                    title="Edit Questions"
                  >
                    <Edit3 className="w-4 h-4 text-white drop-shadow-[0_1.5px_0_#035388] stroke-[2.8]" />
                    <span className="text-base sm:text-lg font-black text-white drop-shadow-[0_1.5px_0_#035388]">
                      Edit
                    </span>
                  </BaamboozleBlueButton>
                </div>
              </div>

              {/* ROW 3: ROUNDS SLIDER (5, 10, 15, 20) OR GAME TIME SLIDER */}
              {hasRoundSlider ? (
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-6">
                  <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                      <Flag className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.6]" />
                    </div>
                    <span className="text-xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase whitespace-nowrap drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                      ROUNDS
                    </span>
                  </div>

                  <div className="flex-1 flex items-center gap-3">
                    <BaamboozleSlider
                      min={0}
                      max={roundOptions!.length - 1}
                      value={currentRoundIdx}
                      displayValue={`${activeRoundValue}`}
                      tickLabels={roundOptions}
                      compact={fitToScreen}
                      onChange={(idx) => {
                        const chosen = roundOptions![idx];
                        if (chosen !== undefined && onSelectRounds) {
                          onSelectRounds(chosen);
                        }
                      }}
                    />
                    <div className="hidden sm:block w-[112px] shrink-0" />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-6">
                  <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                      <Clock className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.6]" />
                    </div>
                    <span className="text-xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase whitespace-nowrap drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                      GAME TIME
                    </span>
                  </div>

                  <div className="flex-1 flex items-center gap-3">
                    <BaamboozleSlider
                      min={0}
                      max={GAME_TIME_STEPS.length - 1}
                      value={currentTimeStepIdx}
                      displayValue={GAME_TIME_STEPS[currentTimeStepIdx]?.label || 'OFF'}
                      compact={fitToScreen}
                      onChange={(stepIdx) => {
                        const chosen = GAME_TIME_STEPS[stepIdx];
                        if (chosen && onSelectGameTime) {
                          onSelectGameTime(chosen.minutes);
                        }
                      }}
                    />
                    <div className="hidden sm:block w-[112px] shrink-0" />
                  </div>
                </div>
              )}

              {/* BOTTOM NEXT BUTTON */}
              <div className={`flex items-center justify-center ${fitToScreen ? 'pt-1.5' : 'pt-3'}`}>
                <BaamboozleBlueButton
                  onClick={() => setLobbyStep('teams')}
                  className={fitToScreen ? 'min-w-[195px] sm:min-w-[220px] !py-2.5' : 'min-w-[210px] sm:min-w-[240px]'}
                >
                  <ArrowRight className="w-6 h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3.2]" />
                  <span className={fitToScreen ? 'text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]' : 'text-2xl sm:text-3xl font-black text-white drop-shadow-[0_2px_0_#035388]'}>
                    Next
                  </span>
                </BaamboozleBlueButton>
              </div>
            </div>
          )}

          {/* ================================================================
           * STEP 2: "TEAMS" VIEW (LARGE FULL-BODY 3D HAMSTERS + BACK/RANDOM/OPTIONS/START)
           * ================================================================ */}
          {lobbyStep === 'teams' && (
            <div
              className={`w-full flex flex-col items-center justify-between ${
                fitToScreen ? 'gap-3 sm:gap-4 py-0.5' : 'gap-6 py-2 sm:py-3'
              }`}
            >
              {/* Top Title: TEAMS */}
              <div className="text-center">
                <h2
                  className={`font-black text-[#0c2d57] tracking-tight uppercase drop-shadow-[0_2px_0_rgba(255,255,255,0.95)] ${
                    fitToScreen ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-5xl'
                  }`}
                >
                  TEAMS
                </h2>
                <p className="text-xs sm:text-sm font-extrabold text-[#0369a1] mt-0.5">
                  {teamsSubtitle ||
                    (customCharacterOptions
                      ? `Click a character portrait to change character, or click any team name to edit it!`
                      : 'Click any hamster character to change avatar, or click a team name to edit it!')}
                </p>
              </div>

              {/* Active Teams Large 3D Avatars + Golden Nameplates */}
              <div
                className={`w-full flex flex-wrap items-center justify-center ${
                  fitToScreen
                    ? effectiveNumPlayers > 4
                      ? 'gap-3 sm:gap-5 py-0.5'
                      : 'gap-5 sm:gap-8 py-1'
                    : 'gap-6 sm:gap-8 py-2'
                }`}
              >
                {Array.from({ length: effectiveNumPlayers }).map((_, idx) => {
                  const avatarId =
                    ((Math.max(1, effectiveAvatars[idx] || idx + 1) - 1) % totalCharacterCount) + 1;
                  const defaultLabel = effectiveNumPlayers === 1 ? 'Player 1' : `Team ${idx + 1}`;
                  const teamName = playerNames[idx] ?? defaultLabel;
                  const customChar =
                    customCharacterOptions?.find((c) => c.id === avatarId) ||
                    customCharacterOptions?.[0];
                  const isEditingThisName = inlineEditingNameIdx === idx;
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col items-center select-none ${
                        fitToScreen && effectiveNumPlayers > 4 ? 'gap-2' : 'gap-3'
                      }`}
                    >
                      {/* Clickable 3D Character Portrait Box -> Opens Character Picker */}
                      <div
                        onClick={() => {
                          setInlineEditingNameIdx(null);
                          setEditingTeamIdx(idx);
                          setLobbyStep('picker');
                        }}
                        className="group cursor-pointer transition-transform duration-150 hover:-translate-y-1.5"
                        title={`Click to change character for ${teamName || defaultLabel}`}
                      >
                        {customChar ? (
                          <div
                            className="w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48 rounded-3xl border-[3px] border-white/90 ring-4 ring-[#0284c7]/70 shadow-[0_12px_28px_rgba(12,45,87,0.42)] flex items-center justify-center overflow-hidden p-1 group-hover:scale-105 transition-transform"
                            style={{
                              background:
                                'radial-gradient(circle at 50% 42%, #232635 0%, #10121a 100%)',
                            }}
                          >
                            {customChar.renderAvatar(idx)}
                          </div>
                        ) : (
                          <CuteHamsterAvatar
                            avatarId={avatarId}
                            className={`group-hover:scale-105 transition-transform ${
                              fitToScreen
                                ? effectiveNumPlayers > 4
                                  ? 'w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28'
                                  : 'w-24 h-24 sm:w-32 sm:h-32 md:w-36 md:h-36'
                                : 'w-28 h-28 sm:w-36 sm:h-36 md:w-40 md:h-40'
                            }`}
                          />
                        )}
                      </div>

                      {/* Chunky 3D Golden-Yellow Team Nameplate Button (Click to Edit Team Name Inline) */}
                      {isEditingThisName ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="relative min-w-[165px] sm:min-w-[195px] px-3 py-2 rounded-2xl bg-gradient-to-b from-[#fff799] via-[#ffe047] to-[#f59e0b] border-[3px] border-[#0284c7] ring-4 ring-[#38bdf8]/60 shadow-[0_5px_0_#451a03,0_10px_16px_rgba(69,26,3,0.22)] flex items-center justify-center gap-1.5"
                        >
                          <div className="pointer-events-none absolute inset-x-3 top-1 h-2 rounded-full bg-gradient-to-b from-white/75 to-transparent" />
                          <input
                            type="text"
                            autoFocus
                            value={teamName}
                            placeholder={defaultLabel}
                            onChange={(e) => onChangePlayerName(idx, e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onBlur={() => {
                              if (!teamName || !teamName.trim()) {
                                onChangePlayerName(idx, defaultLabel);
                              }
                              setInlineEditingNameIdx(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                if (!teamName || !teamName.trim()) {
                                  onChangePlayerName(idx, defaultLabel);
                                }
                                setInlineEditingNameIdx(null);
                              }
                            }}
                            aria-label={`Edit ${defaultLabel} name`}
                            className="w-32 sm:w-40 bg-white/85 rounded-lg px-2 py-0.5 text-center text-lg sm:text-2xl font-black text-[#2d1203] focus:outline-none"
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if (!teamName || !teamName.trim()) {
                                onChangePlayerName(idx, defaultLabel);
                              }
                              setInlineEditingNameIdx(null);
                            }}
                            className="w-7 h-7 rounded-lg bg-[#2d1203] text-[#fff380] flex items-center justify-center shrink-0 cursor-pointer hover:brightness-110"
                            title="Save Team Name"
                          >
                            <Check className="w-4 h-4 stroke-[3.2]" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isMuted) playLobbySfx('tick');
                            setInlineEditingNameIdx(idx);
                          }}
                          title="Click to edit team name"
                          className="group/name relative min-w-[155px] sm:min-w-[185px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#fff380] via-[#ffd426] to-[#f59e0b] border-[3px] border-[#451a03] shadow-[0_5px_0_#451a03,0_10px_16px_rgba(69,26,3,0.22)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-0.5 flex items-center justify-center gap-2 cursor-pointer transition-all"
                        >
                          <div className="pointer-events-none absolute inset-x-3 top-1 h-2 rounded-full bg-gradient-to-b from-white/75 to-transparent" />
                          <span className="text-lg sm:text-2xl font-black text-[#2d1203] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)] truncate max-w-[150px]">
                            {teamName || defaultLabel}
                          </span>
                          <Edit3 className="w-4 h-4 text-[#451a03]/75 group-hover/name:text-[#2d1203] shrink-0 stroke-[2.8]" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Bottom 4 Blue Action Buttons: Back | Random | Options | Start */}
              <div
                className={`w-full flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 ${
                  fitToScreen ? 'pt-0.5' : 'pt-2'
                }`}
              >
                <BaamboozleBlueButton
                  onClick={() => setLobbyStep('sliders')}
                  className={fitToScreen ? 'min-w-[130px] sm:min-w-[155px] !py-2.5' : 'min-w-[145px] sm:min-w-[170px]'}
                >
                  <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3.2]" />
                  <span className="text-lg sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                    Back
                  </span>
                </BaamboozleBlueButton>

                <BaamboozleBlueButton
                  onClick={handleRandomizeAllAvatars}
                  className={fitToScreen ? 'min-w-[130px] sm:min-w-[155px] !py-2.5' : 'min-w-[145px] sm:min-w-[170px]'}
                  title="Randomize Team Hamsters"
                >
                  <RefreshCw className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3]" />
                  <span className="text-lg sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                    Random
                  </span>
                </BaamboozleBlueButton>

                <BaamboozleBlueButton
                  onClick={() => setShowOptionsModal(true)}
                  className={fitToScreen ? 'min-w-[130px] sm:min-w-[155px] !py-2.5' : 'min-w-[145px] sm:min-w-[170px]'}
                  title="Box Mode, Arena Theme & Study Options"
                >
                  <Settings className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[2.8]" />
                  <span className="text-lg sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                    Options
                  </span>
                </BaamboozleBlueButton>

                <BaamboozleBlueButton
                  onClick={onStartGame}
                  className={fitToScreen ? 'min-w-[150px] sm:min-w-[180px] !py-2.5' : 'min-w-[165px] sm:min-w-[195px]'}
                >
                  <Play className="w-5 h-5 sm:w-6 sm:h-6 text-white fill-white drop-shadow-[0_2px_0_#035388]" />
                  <span className="text-lg sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                    Start
                  </span>
                </BaamboozleBlueButton>
              </div>
            </div>
          )}

          {/* ================================================================
           * STEP 3: FULL-SCREEN 20 UNIQUE NEW 3D HAMSTER PICKER (10 x 2 LARGE GRID)
           * ================================================================ */}
          {lobbyStep === 'picker' && (
            <div
              className={`w-full flex-1 min-h-0 flex flex-col items-center justify-between ${
                fitToScreen ? 'gap-2 sm:gap-3 py-0.5 overflow-hidden' : 'gap-4 sm:gap-6 py-1'
              }`}
            >
              {/* Top Team Navigation Bar: [ <- ]  [ Team 1 ]  [ -> ] */}
              <div className="w-full flex items-center justify-center gap-4 sm:gap-8">
                <button
                  type="button"
                  onClick={() =>
                    setEditingTeamIdx(
                      (prev) => (prev - 1 + effectiveNumPlayers) % effectiveNumPlayers
                    )
                  }
                  disabled={effectiveNumPlayers <= 1}
                  className="w-14 h-11 sm:w-16 sm:h-12 rounded-xl bg-gradient-to-b from-white to-slate-200 disabled:opacity-40 border-[2.5px] border-[#0c2d57] shadow-[0_4px_0_#0c2d57] flex items-center justify-center text-[#0c2d57] cursor-pointer active:translate-y-0.5"
                  title="Previous Team"
                >
                  <ArrowLeft className="w-6 h-6 stroke-[3]" />
                </button>

                {/* Editable Team Title Box */}
                <div className="px-6 py-2 rounded-2xl bg-gradient-to-b from-[#1d4ed8] to-[#1e3a8a] border-[3px] border-[#0c2d57] shadow-[0_4px_0_#0c2d57] flex items-center gap-2.5">
                  <input
                    type="text"
                    value={
                      playerNames[editingTeamIdx] ??
                      (effectiveNumPlayers === 1 ? 'Player 1' : `Team ${editingTeamIdx + 1}`)
                    }
                    onChange={(e) => onChangePlayerName(editingTeamIdx, e.target.value)}
                    aria-label="Edit Team Name"
                    className="w-40 sm:w-56 bg-transparent text-center text-white font-black text-2xl sm:text-4xl focus:outline-none drop-shadow-[0_2px_0_#091e42]"
                  />
                  <Edit3 className="w-5 h-5 text-sky-200 shrink-0" />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setEditingTeamIdx((prev) => (prev + 1) % effectiveNumPlayers)
                  }
                  disabled={effectiveNumPlayers <= 1}
                  className="w-14 h-11 sm:w-16 sm:h-12 rounded-xl bg-gradient-to-b from-white to-slate-200 disabled:opacity-40 border-[2.5px] border-[#0c2d57] shadow-[0_4px_0_#0c2d57] flex items-center justify-center text-[#0c2d57] cursor-pointer active:translate-y-0.5"
                  title="Next Team"
                >
                  <ArrowRight className="w-6 h-6 stroke-[3]" />
                </button>
              </div>

              {/* Character Grid: Character Library Style Cards (e.g., 4 Sumo Fighters) OR 20 Hamsters */}
              {customCharacterOptions ? (
                <div className="w-full max-w-[1360px] mx-auto flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 items-stretch py-3 px-2 sm:px-4">
                  {customCharacterOptions.map((charOpt) => {
                    const ownerIdx = effectiveAvatars
                      .slice(0, effectiveNumPlayers)
                      .findIndex(
                        (id) =>
                          ((Math.max(1, id) - 1) % totalCharacterCount) + 1 === charOpt.id
                      );
                    const isCurrentTeamIcon = ownerIdx === editingTeamIdx;
                    const isOtherTeamIcon = ownerIdx !== -1 && ownerIdx !== editingTeamIdx;
                    const ownerName =
                      ownerIdx !== -1
                        ? playerNames[ownerIdx] || `Team ${ownerIdx + 1}`
                        : charOpt.name;

                    return (
                      <button
                        key={charOpt.id}
                        type="button"
                        onClick={() => handleAssignAvatar(editingTeamIdx, charOpt.id)}
                        className={`group w-full rounded-2xl overflow-hidden bg-[#12141e] border-[2.5px] flex flex-col text-left cursor-pointer select-none transition-all duration-150 hover:-translate-y-1.5 ${
                          isCurrentTeamIcon
                            ? 'border-[#22d3ee] ring-2 ring-[#22d3ee]/70 shadow-[0_0_28px_rgba(6,182,212,0.38)]'
                            : isOtherTeamIcon
                            ? 'border-indigo-400/70 shadow-[0_8px_22px_rgba(0,0,0,0.4)]'
                            : 'border-white/15 hover:border-indigo-400 shadow-[0_10px_24px_rgba(0,0,0,0.42)]'
                        }`}
                        title={`${charOpt.name} — ${charOpt.subtitle}`}
                      >
                        {/* Dark Studio Character Library Preview Viewport */}
                        <div
                          className="relative w-full h-[220px] sm:h-[245px] md:h-[265px] flex items-center justify-center overflow-hidden border-b border-white/10"
                          style={{
                            background:
                              'radial-gradient(circle at 50% 42%, #232635 0%, #10121a 100%)',
                          }}
                        >
                          <span className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded bg-[#0b0c10]/85 border border-white/15 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                            {charOpt.badge || 'Built-In Preset'}
                          </span>
                          <div className="w-full h-full p-2">
                            {charOpt.renderAvatar(editingTeamIdx)}
                          </div>
                        </div>

                        {/* Character Library Card Body */}
                        <div className="p-4 flex flex-col gap-2.5 flex-1 bg-[#141724]">
                          <div>
                            <div className="text-base sm:text-lg font-extrabold text-white leading-tight">
                              {charOpt.name}
                            </div>
                            <div className="text-xs font-medium text-slate-400 mt-1 line-clamp-2 min-h-[32px]">
                              {charOpt.subtitle}
                            </div>
                          </div>

                          {charOpt.swatches && charOpt.swatches.length > 0 && (
                            <div className="flex items-center justify-between pt-0.5">
                              <div className="flex items-center gap-1.5">
                                {charOpt.swatches.map((hex, sIdx) => (
                                  <span
                                    key={sIdx}
                                    className="w-3.5 h-3.5 rounded-xs border border-white/25"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                              <span className="text-[11px] font-semibold text-slate-500">
                                15-Bone · Built-In Rig
                              </span>
                            </div>
                          )}

                          <div className="mt-auto pt-2 border-t border-white/10">
                            <div
                              className={`w-full py-2 px-3 rounded-xl border-[2px] flex items-center justify-center transition-all ${
                                ownerIdx !== -1
                                  ? 'bg-gradient-to-b from-[#38bdf8] via-[#0ea5e9] to-[#0284c7] border-[#0c2d57] shadow-[0_3px_0_#0c2d57]'
                                  : 'bg-gradient-to-b from-[#fff380] via-[#ffd426] to-[#f59e0b] border-[#78350f] shadow-[0_3px_0_#78350f]'
                              }`}
                            >
                              <span
                                className={`text-xs sm:text-sm font-black truncate leading-tight ${
                                  ownerIdx !== -1
                                    ? 'text-white drop-shadow-[0_1px_0_#035388]'
                                    : 'text-[#2d1203] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]'
                                }`}
                              >
                                {ownerIdx !== -1 ? ownerName : 'Select Fighter'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className={`w-full flex-1 min-h-0 grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-10 items-center justify-items-center px-1 sm:px-3 ${
                    fitToScreen ? 'gap-2 sm:gap-3 py-1' : 'gap-3 sm:gap-4 md:gap-5 py-2'
                  }`}
                >
                  {CUTE_HAMSTER_ICONS.map((icon) => {
                    const ownerIdx = effectiveAvatars
                      .slice(0, effectiveNumPlayers)
                      .findIndex((id) => ((Math.max(1, id) - 1) % 20) + 1 === icon.id);
                    const isCurrentTeamIcon = ownerIdx === editingTeamIdx;
                    const isOtherTeamIcon = ownerIdx !== -1 && ownerIdx !== editingTeamIdx;
                    const ownerName =
                      ownerIdx !== -1
                        ? playerNames[ownerIdx] || `Team ${ownerIdx + 1}`
                        : `${icon.id}`;

                    return (
                      <button
                        key={icon.id}
                        type="button"
                        onClick={() => handleAssignAvatar(editingTeamIdx, icon.id)}
                        className="group w-full max-w-[148px] flex flex-col items-center gap-2 cursor-pointer select-none transition-transform duration-150 hover:-translate-y-1.5"
                        title={`${icon.name} — ${icon.personality}`}
                      >
                        <div
                          className={`rounded-full p-1 transition-all ${
                            isCurrentTeamIcon
                              ? 'ring-4 ring-[#f97316] scale-105 shadow-[0_0_22px_rgba(249,115,22,0.9)]'
                              : isOtherTeamIcon
                              ? 'opacity-50'
                              : 'group-hover:scale-105'
                          }`}
                        >
                          <CuteHamsterAvatar
                            avatarId={icon.id}
                            className="w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28 xl:w-[126px] xl:h-[126px]"
                          />
                        </div>

                        {/* Crisp Number Plate (Yellow 1-20) or Blue Team Plate (Team 1 / Team 2) */}
                        <div
                          className={`w-full max-w-[128px] py-1 px-2 rounded-xl border-[2.5px] flex items-center justify-center ${
                            ownerIdx !== -1
                              ? 'bg-gradient-to-b from-[#38bdf8] via-[#0ea5e9] to-[#0284c7] border-[#0c2d57] shadow-[0_3px_0_#0c2d57]'
                              : 'bg-gradient-to-b from-[#fff380] via-[#ffd426] to-[#f59e0b] border-[#78350f] shadow-[0_3px_0_#78350f]'
                          }`}
                        >
                          <span
                            className={`text-xs sm:text-sm md:text-base font-black truncate leading-tight ${
                              ownerIdx !== -1
                                ? 'text-white drop-shadow-[0_1px_0_#035388]'
                                : 'text-[#2d1203] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]'
                            }`}
                          >
                            {ownerName}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Bottom Action Buttons: Random | Okay */}
              <div className="flex items-center justify-center gap-4 pt-1">
                <BaamboozleBlueButton
                  onClick={() => handleRandomizeSingleTeam(editingTeamIdx)}
                  className="min-w-[175px] sm:min-w-[210px]"
                >
                  <RefreshCw className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3]" />
                  <span className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                    Random
                  </span>
                </BaamboozleBlueButton>

                <BaamboozleBlueButton
                  onClick={() => setLobbyStep('teams')}
                  className="min-w-[175px] sm:min-w-[210px]"
                >
                  <Check className="w-6 h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3.5]" />
                  <span className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                    Okay
                  </span>
                </BaamboozleBlueButton>
              </div>
            </div>
          )}
        </MainGamePanel>
        )}
      </div>

      {/* REDESIGNED GAME OPTIONS MODAL */}
      {showOptionsModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setShowOptionsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[680px] rounded-[36px] p-5 sm:p-7 border-[5px] border-white ring-4 ring-[#6bc2ff]/85 shadow-[0_26px_65px_rgba(7,48,94,0.55),0_8px_0_#4ca6ee] flex flex-col gap-5 my-auto"
            style={{
              background:
                'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)',
            }}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] border-2 border-white shadow-[0_4px_0_#075985] flex items-center justify-center text-white shrink-0">
                  <Settings className="w-6 h-6 stroke-[2.5]" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black text-[#0c2d57] tracking-tight uppercase leading-none drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                    GAME OPTIONS
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-[#0369a1] mt-1">
                    {optionsSubtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowOptionsModal(false)}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white hover:bg-rose-50 text-[#0c2d57] hover:text-rose-600 border-2 border-[#0c2d57]/20 shadow-[0_3px_0_rgba(12,45,87,0.2)] flex items-center justify-center transition-colors cursor-pointer"
                title="Close Options"
              >
                <X className="w-5 h-5 stroke-[3]" />
              </button>
            </div>

            {/* Game Mode + Sound Controls (or dedicated Sound Panel when showModeAndTheme is false) */}
            <div className="w-full">
              {showModeAndTheme ? (
                <BoxModeSelector
                  difficulty={difficulty}
                  onSelectDifficulty={onSelectDifficulty}
                  answerBonusPoints={answerBonusPoints}
                  onToggleBonus={onToggleBonus}
                  wrongAnswerPenalty={wrongAnswerPenalty}
                  onTogglePenalty={onTogglePenalty}
                  isMuted={isMuted}
                  onToggleMute={onToggleMute}
                  soundVolume={soundVolume}
                  onChangeSoundVolume={onChangeSoundVolume}
                  headerTitle={modeHeaderTitle}
                />
              ) : (
                <div
                  className="relative rounded-[28px] p-4 sm:p-5 border-[3.5px] border-white ring-3 ring-[#38bdf8]/75 shadow-[0_10px_24px_rgba(2,132,199,0.16),0_6px_0_#0284c7,inset_0_2px_6px_rgba(255,255,255,0.95)] flex flex-col gap-3.5"
                  style={{
                    background: 'linear-gradient(180deg, #ffffff 0%, #f0f9ff 55%, #e0f2fe 100%)',
                  }}
                >
                  <div
                    className="flex items-center justify-between gap-2.5 px-4 py-2.5 rounded-2xl border border-[#bae6fd] shadow-[0_4px_0_#0369a1,inset_0_2px_4px_rgba(255,255,255,0.35)]"
                    style={{
                      background: 'linear-gradient(90deg, #0284c7 0%, #0ea5e9 55%, #38bdf8 100%)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      {!isMuted && (soundVolume ?? 75) > 0 ? (
                        <Volume2 className="w-6 h-6 text-white shrink-0" />
                      ) : (
                        <VolumeX className="w-6 h-6 text-white shrink-0" />
                      )}
                      <span
                        className="text-white font-black text-base sm:text-lg tracking-wide uppercase"
                        style={{ textShadow: '0 2px 2px rgba(7,89,133,0.55)' }}
                      >
                        SOUND &amp; MUSIC
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleMute}
                      className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider cursor-pointer transition-all ${
                        !isMuted && (soundVolume ?? 75) > 0
                          ? 'bg-white text-[#0369a1]'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {!isMuted && (soundVolume ?? 75) > 0 ? 'ON' : 'MUTED'}
                    </button>
                  </div>

                  {onChangeSoundVolume && (
                    <div className="rounded-2xl px-4 py-3 bg-white border-2 border-[#7dd3fc] shadow-[inset_0_2px_4px_rgba(255,255,255,0.9),0_3px_0_#38bdf8] flex items-center gap-3.5">
                      <button
                        type="button"
                        onClick={onToggleMute}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer border-2 active:scale-95 ${
                          !isMuted && (soundVolume ?? 75) > 0
                            ? 'bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-[#bae6fd] text-white shadow-[0_2px_0_#075985]'
                            : 'bg-slate-200 border-slate-300 text-slate-500 shadow-[0_2px_0_#94a3b8]'
                        }`}
                        title={!isMuted && (soundVolume ?? 75) > 0 ? 'Mute Sound' : 'Unmute Sound'}
                      >
                        {!isMuted && (soundVolume ?? 75) > 0 ? (
                          <Volume2 className="w-5 h-5 stroke-[2.6]" />
                        ) : (
                          <VolumeX className="w-5 h-5 stroke-[2.6]" />
                        )}
                      </button>

                      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#0c4a6e]">
                            Sound Volume
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-black tabular-nums ${
                              !isMuted && (soundVolume ?? 75) > 0
                                ? 'bg-[#0284c7] text-white'
                                : 'bg-slate-300 text-slate-600'
                            }`}
                          >
                            {isMuted || (soundVolume ?? 75) === 0
                              ? 'MUTED'
                              : `${Math.max(0, Math.min(100, soundVolume ?? 75))}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={isMuted ? 0 : Math.max(0, Math.min(100, soundVolume ?? 75))}
                          onChange={(e) => onChangeSoundVolume(Number(e.target.value))}
                          aria-label="Sound Volume"
                          className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-[#0284c7]"
                          style={{
                            background: `linear-gradient(to right, #0284c7 0%, #38bdf8 ${
                              isMuted ? 0 : Math.max(0, Math.min(100, soundVolume ?? 75))
                            }%, #cbd5e1 ${
                              isMuted ? 0 : Math.max(0, Math.min(100, soundVolume ?? 75))
                            }%, #cbd5e1 100%)`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer Action Bar: Study Questions & Done */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowOptionsModal(false);
                  onOpenStudy();
                }}
                className="relative px-6 py-3 sm:py-3.5 rounded-2xl bg-gradient-to-b from-[#fff380] via-[#ffd426] to-[#f59e0b] hover:brightness-105 border-[3px] border-[#78350f] shadow-[0_5px_0_#78350f,0_8px_16px_rgba(120,53,15,0.22)] active:translate-y-0.5 flex items-center gap-2.5 cursor-pointer transition-all"
              >
                <div className="pointer-events-none absolute inset-x-3 top-1 h-2 rounded-full bg-gradient-to-b from-white/75 to-transparent" />
                <BookOpen className="w-5 h-5 text-[#451a03] stroke-[2.8]" />
                <span className="text-base sm:text-lg font-black text-[#451a03] tracking-wide uppercase drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
                  Study Questions
                </span>
              </button>

              <BaamboozleBlueButton onClick={() => setShowOptionsModal(false)}>
                <Check className="w-5 h-5 text-white drop-shadow-[0_1.5px_0_#035388] stroke-[3.5]" />
                <span className="text-lg sm:text-xl font-black text-white uppercase drop-shadow-[0_1.5px_0_#035388]">
                  Done
                </span>
              </BaamboozleBlueButton>
            </div>
          </div>
        </div>
      )}

      <TreasureDecoration />
    </GameBackground>
  );
}
