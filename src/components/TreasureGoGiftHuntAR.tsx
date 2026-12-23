import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coins,
  Gift,
  HelpCircle,
  Play,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  GIFT_TOY_CATALOG,
  GIFT_WRAP_DEFS,
  GiftQuestionServerResult,
  GiftThrowServerResult,
  GiftToyDefinition,
  GiftWrapId,
  MovementSafetyMode,
  SharedGiftPresent,
  SharedGiftThrowEvent,
  TreasureQuestion,
  TreasureRoomPublicState,
} from '../utils/treasureGoTypes';
import { speakTreasurePrompt, treasureAudio } from '../utils/treasureGoAudio';

// Single-item photorealistic 3D studio renders
import toyTeddyBearImg from '../assets/images/gift_toy_teddy_bear_1798005576071.jpg';
import toyRobotImg from '../assets/images/gift_toy_robot_1798005566102.jpg';
import toyRcCarImg from '../assets/images/gift_toy_rc_car_1798005566960.jpg';
import toyGamingConsoleImg from '../assets/images/gift_toy_gaming_console_1798005566995.jpg';
import toyGoldenBearImg from '../assets/images/gift_toy_golden_bear_1798005570068.jpg';
import toyChristmasBoxImg from '../assets/images/gift_toy_christmas_treasure_1798005570522.jpg';

// Sprite-sheet photorealistic 3D studio renders for remaining 10 toys + all 5 gift wraps
import toysCommonSheetImg from '../assets/images/gift_toys_common_sheet_1798010217108.jpg';
import toysRareEpicSheetImg from '../assets/images/gift_toys_rare_epic_sheet_1798010217264.jpg';
import toysLegendarySheetImg from '../assets/images/gift_toys_legendary_sheet_1798010217951.jpg';
import wrapsBasicSheetImg from '../assets/images/gift_wraps_basic_sheet_1798010221374.jpg';
import wrapsRareSheetImg from '../assets/images/gift_wraps_rare_sheet_1798010220427.jpg';

type PublicQuestion = Omit<TreasureQuestion, 'correctAnswer' | 'acceptedAnswers'>;

type ThrowPhase = 'idle' | 'throwing' | 'wrapping' | 'wrapped-reward' | 'bounced';

interface ActiveRemoteThrowVisual {
  event: SharedGiftThrowEvent;
  phase: 'flying' | 'impact' | 'wrapped';
  fromSide: 'left' | 'right';
}

export interface TreasureGoGiftHuntARProps {
  roomCode: string;
  playerId: string;
  gold: number;
  publicQuestions: PublicQuestion[];
  movementSafetyMode: MovementSafetyMode;
  sharedGiftPresent: SharedGiftPresent | null;
  recentGiftThrows: SharedGiftThrowEvent[];
  liveGiftThrow: SharedGiftThrowEvent | null;
  onRoomStateUpdate: (state: TreasureRoomPublicState) => void;
}

const TARGET_WALK_METERS = 100;
const H_FOV_HALF_DEG = 29;
const V_FOV_HALF_DEG = 35;

// ============================================================================
// ANGULAR & GPS MATH HELPERS
// ============================================================================
function shortestAngleDelta(targetDeg: number, originDeg: number): number {
  return ((targetDeg - originDeg + 540) % 360) - 180;
}

function lerpAngleDeg(currentDeg: number, targetDeg: number, alpha: number): number {
  const delta = shortestAngleDelta(targetDeg, currentDeg);
  return (currentDeg + delta * alpha + 360) % 360;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ============================================================================
// SPRITE SHEET REGION & STRICT STUDIO WHITE CUTOUT ENGINE (ALL 16 TOYS + 5 WRAPS)
// ============================================================================
interface SpriteRegionSpec {
  src: string;
  col: number;
  row: number;
  cols: number;
  rows: number;
  insetX?: number;
  insetY?: number;
}

const TOY_SPRITE_MAP: Record<string, SpriteRegionSpec> = {
  'teddy-bear': { src: toyTeddyBearImg, col: 0, row: 0, cols: 1, rows: 1 },
  robot: { src: toyRobotImg, col: 0, row: 0, cols: 1, rows: 1 },
  'rc-car': { src: toyRcCarImg, col: 0, row: 0, cols: 1, rows: 1 },
  'gaming-console': { src: toyGamingConsoleImg, col: 0, row: 0, cols: 1, rows: 1 },
  'golden-teddy': { src: toyGoldenBearImg, col: 0, row: 0, cols: 1, rows: 1 },
  'magical-christmas-treasure': { src: toyChristmasBoxImg, col: 0, row: 0, cols: 1, rows: 1 },

  'toy-ball': { src: toysCommonSheetImg, col: 0, row: 0, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032 },
  'toy-car': { src: toysCommonSheetImg, col: 1, row: 0, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032 },
  dolls: { src: toysCommonSheetImg, col: 0, row: 1, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032 },
  'train-set': { src: toysCommonSheetImg, col: 1, row: 1, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032 },

  dollhouse: { src: toysRareEpicSheetImg, col: 0, row: 0, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015 },
  bicycle: { src: toysRareEpicSheetImg, col: 1, row: 0, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015 },
  'electric-scooter': { src: toysRareEpicSheetImg, col: 0, row: 1, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015 },
  'premium-lego': { src: toysRareEpicSheetImg, col: 1, row: 1, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015 },

  'luxury-gaming-pc': { src: toysLegendarySheetImg, col: 0, row: 0, cols: 2, rows: 1, insetX: 0.032, insetY: 0.015 },
  'giant-mystery-box': { src: toysLegendarySheetImg, col: 1, row: 0, cols: 2, rows: 1, insetX: 0.032, insetY: 0.015 },
};

const WRAP_SPRITE_MAP: Record<GiftWrapId, SpriteRegionSpec> = {
  tree: { src: wrapsBasicSheetImg, col: 0, row: 0, cols: 3, rows: 1, insetX: 0.012, insetY: 0.02 },
  ice: { src: wrapsBasicSheetImg, col: 1, row: 0, cols: 3, rows: 1, insetX: 0.012, insetY: 0.02 },
  classic: { src: wrapsBasicSheetImg, col: 2, row: 0, cols: 3, rows: 1, insetX: 0.012, insetY: 0.02 },
  golden: { src: wrapsRareSheetImg, col: 0, row: 0, cols: 2, rows: 1, insetX: 0.018, insetY: 0.02 },
  magic: { src: wrapsRareSheetImg, col: 1, row: 0, cols: 2, rows: 1, insetX: 0.018, insetY: 0.02 },
};

const spriteRegionCache = new Map<string, string>();
const loadedImageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImageCached(src: string): Promise<HTMLImageElement> {
  const existing = loadedImageCache.get(src);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
  loadedImageCache.set(src, p);
  return p;
}

function getSpecCacheKey(spec: SpriteRegionSpec): string {
  return `${spec.src}|${spec.col},${spec.row}/${spec.cols}x${spec.rows}|${spec.insetX || 0},${spec.insetY || 0}`;
}

function useTransparentSpriteRegion(spec: SpriteRegionSpec): string | null {
  const cacheKey = getSpecCacheKey(spec);
  const [cutoutUrl, setCutoutUrl] = useState<string | null>(() => spriteRegionCache.get(cacheKey) || null);

  useEffect(() => {
    const cached = spriteRegionCache.get(cacheKey);
    if (cached) {
      setCutoutUrl(cached);
      return;
    }

    let cancelled = false;
    loadImageCached(spec.src)
      .then((img) => {
        if (cancelled) return;
        const natW = img.naturalWidth || 512;
        const natH = img.naturalHeight || 512;
        const cellW = natW / spec.cols;
        const cellH = natH / spec.rows;
        const padX = cellW * (spec.insetX ?? 0);
        const padY = cellH * (spec.insetY ?? 0);

        const sx = Math.round(spec.col * cellW + padX);
        const sy = Math.round(spec.row * cellH + padY);
        const sw = Math.max(16, Math.round(cellW - padX * 2));
        const sh = Math.max(16, Math.round(cellH - padY * 2));

        const maxDim = 420;
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const w = Math.max(16, Math.round(sw * scale));
        const h = Math.max(16, Math.round(sh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const d = imageData.data;

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        // Strict pure studio white threshold so white shells (e.g., Gaming Console) stay 100% solid
        const isPureStudioWhite = (idx: number) => {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          return minC >= 243 && maxC - minC <= 10;
        };

        const enqueue = (x: number, y: number) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const pos = y * w + x;
          if (visited[pos]) return;
          if (!isPureStudioWhite(pos * 4)) return;
          visited[pos] = 1;
          queue[tail++] = pos;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (head < tail) {
          const pos = queue[head++];
          const px = pos % w;
          const py = (pos - px) / w;
          const idx = pos * 4;
          const minC = Math.min(d[idx], d[idx + 1], d[idx + 2]);
          if (minC >= 248) {
            d[idx + 3] = 0;
          } else {
            d[idx + 3] = Math.min(d[idx + 3], Math.round(((248 - minC) / 6) * 90));
          }
          enqueue(px + 1, py);
          enqueue(px - 1, py);
          enqueue(px, py + 1);
          enqueue(px, py - 1);
        }

        ctx.putImageData(imageData, 0, 0);

        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 20) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        let finalCanvas = canvas;
        if (maxX > minX + 8 && maxY > minY + 8) {
          const tw = maxX - minX + 1;
          const th = maxY - minY + 1;
          const pad = Math.round(Math.max(tw, th) * 0.04);
          const trimmed = document.createElement('canvas');
          trimmed.width = tw + pad * 2;
          trimmed.height = th + pad * 2;
          const tCtx = trimmed.getContext('2d');
          if (tCtx) {
            tCtx.drawImage(canvas, minX, minY, tw, th, pad, pad, tw, th);
            finalCanvas = trimmed;
          }
        }

        const dataUrl = finalCanvas.toDataURL('image/png');
        spriteRegionCache.set(cacheKey, dataUrl);
        if (!cancelled) setCutoutUrl(dataUrl);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cacheKey, spec]);

  return cutoutUrl;
}

// ============================================================================
// PHOTOREALISTIC 3D TOY & GIFT WRAP ROLL COMPONENTS
// ============================================================================
const ToySpriteVisual: React.FC<{ toy: GiftToyDefinition; sizeClass?: string }> = ({
  toy,
  sizeClass = 'w-48 h-48',
}) => {
  const spec = TOY_SPRITE_MAP[toy.id] || TOY_SPRITE_MAP['teddy-bear'];
  const cutout = useTransparentSpriteRegion(spec);

  if (!cutout) {
    return (
      <div className={`${sizeClass} flex items-center justify-center`}>
        <Sparkles className="w-10 h-10 text-amber-300 animate-spin" />
      </div>
    );
  }

  return (
    <img
      src={cutout}
      alt={toy.name}
      draggable={false}
      referrerPolicy="no-referrer"
      className={`${sizeClass} object-contain select-none pointer-events-none drop-shadow-[0_16px_20px_rgba(12,45,87,0.52)]`}
    />
  );
};

const GiftWrapRollVisual: React.FC<{
  wrapId: GiftWrapId;
  className?: string;
  alt?: string;
}> = ({ wrapId, className = 'w-20 h-20', alt }) => {
  const spec = WRAP_SPRITE_MAP[wrapId] || WRAP_SPRITE_MAP.classic;
  const cutout = useTransparentSpriteRegion(spec);
  const label = alt || GIFT_WRAP_DEFS.find((w) => w.id === wrapId)?.name || 'Gift Wrap';

  if (!cutout) {
    return (
      <div className={`${className} flex items-center justify-center`}>
        <Gift className="w-8 h-8 text-amber-300 animate-pulse" />
      </div>
    );
  }

  return (
    <img
      src={cutout}
      alt={label}
      draggable={false}
      referrerPolicy="no-referrer"
      className={`${className} object-contain select-none pointer-events-none drop-shadow-[0_10px_14px_rgba(12,45,87,0.45)]`}
    />
  );
};

// ============================================================================
// MAIN SHARED MULTIPLAYER GIFT HUNT AR COMPONENT
// ============================================================================
export const TreasureGoGiftHuntAR: React.FC<TreasureGoGiftHuntARProps> = ({
  roomCode,
  playerId,
  gold,
  publicQuestions,
  movementSafetyMode,
  sharedGiftPresent,
  recentGiftThrows,
  liveGiftThrow,
  onRoomStateUpdate,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);

  // REAL-WORLD COMPASS ORIENTATION (aligned across ALL phones in the classroom!)
  const [deviceYaw, setDeviceYaw] = useState<number>(180);
  const [devicePitch, setDevicePitch] = useState<number>(78);
  const yawRef = useRef<number>(180);
  const pitchRef = useRef<number>(78);
  const orientationInitializedRef = useRef<boolean>(false);
  const bgPanStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  // SILENT BACKGROUND WALKING TRACKER (ZERO VISIBLE DISTANCE/TIMER UI)
  const walkedMetersRef = useRef<number>(0);
  const lastGeoPosRef = useRef<{ lat: number; lon: number } | null>(null);
  const lastStepAtRef = useRef<number>(0);
  const spawnRequestInFlightRef = useRef<boolean>(false);

  // GIFT WRAP INVENTORY
  const [wrapInventory, setWrapInventory] = useState<Record<GiftWrapId, number>>({
    tree: 0,
    ice: 0,
    classic: 1,
    golden: 0,
    magic: 0,
  });
  const [selectedWrapId, setSelectedWrapId] = useState<GiftWrapId>('classic');
  const [basicWrapsSinceExpensive, setBasicWrapsSinceExpensive] = useState<number>(0);
  const [questionStreak, setQuestionStreak] = useState<number>(0);

  // MODALS: WRAP BAG (Bottom-Left) + QUESTIONS (Bottom-Right)
  const [showWrapBagModal, setShowWrapBagModal] = useState<boolean>(false);
  const [showEarnModal, setShowEarnModal] = useState<boolean>(false);
  const [questionCursor, setQuestionCursor] = useState<number>(0);
  const [textAnswer, setTextAnswer] = useState<string>('');
  const [selectedWords, setSelectedWords] = useState<string[]>([]);
  const [vocabMatches, setVocabMatches] = useState<Record<string, string>>({});
  const [isCheckingAnswer, setIsCheckingAnswer] = useState<boolean>(false);
  const [wrapRevealStage, setWrapRevealStage] = useState<'none' | 'spinning' | 'revealed'>('none');
  const [questionFeedback, setQuestionFeedback] = useState<{
    correct: boolean;
    message: string;
    explanation?: string;
    earnedWrap?: GiftWrapId;
    wasGuaranteedRare?: boolean;
  } | null>(null);

  // LOCAL THROW ANIMATION STATE
  const [throwPhase, setThrowPhase] = useState<ThrowPhase>('idle');
  const [swipeDragY, setSwipeDragY] = useState<number>(0);
  const [swipeDragX, setSwipeDragX] = useState<number>(0);
  const [throwTargetDelta, setThrowTargetDelta] = useState<{ dx: number; dy: number }>({
    dx: 0,
    dy: -250,
  });
  const [throwNotice, setThrowNotice] = useState<string | null>(null);
  const [hudToast, setHudToast] = useState<string | null>(null);
  const [lastCatchReward, setLastCatchReward] = useState<{
    toyName: string;
    coinsEarned: number;
    wrapName: string;
    rarityLabel: string;
  } | null>(null);

  // REMOTE PLAYER SYNCED THROW ANIMATION STATE (SEEN BY ALL OTHER PLAYERS!)
  const [remoteThrowAnim, setRemoteThrowAnim] = useState<ActiveRemoteThrowVisual | null>(null);
  const seenThrowIdsRef = useRef<Set<string>>(new Set());
  const remoteAnimTimersRef = useRef<number[]>([]);
  const prevPresentIdRef = useRef<string | null>(null);
  const prevPresentStatusRef = useRef<'active' | 'caught' | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const throwTimerIdsRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const wrappedGiftBoxCutout = useTransparentSpriteRegion(
    TOY_SPRITE_MAP['magical-christmas-treasure']
  );

  // Resolve active toy definition from authoritative shared server present
  const activeToyDef = useMemo<GiftToyDefinition | null>(() => {
    if (!sharedGiftPresent) return null;
    return GIFT_TOY_CATALOG.find((t) => t.id === sharedGiftPresent.toyId) || GIFT_TOY_CATALOG[0];
  }, [sharedGiftPresent]);

  const showTemporaryToast = useCallback((msg: string, durationMs = 2600) => {
    setHudToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setHudToast(null), durationMs);
  }, []);

  useEffect(() => {
    return () => {
      throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
      remoteAnimTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // ============================================================================
  // REACT TO SHARED PRESENT SPAWN / DISAPPEARANCE FROM SERVER
  // ============================================================================
  useEffect(() => {
    const nextId = sharedGiftPresent?.id || null;
    const prevId = prevPresentIdRef.current;
    const prevStatus = prevPresentStatusRef.current;

    if (nextId && nextId !== prevId) {
      treasureAudio.playTreasureDetected();
      walkedMetersRef.current = 0;
      if (throwPhase !== 'wrapped-reward') {
        setThrowPhase('idle');
        setThrowNotice(null);
      }

      // Auto-select appropriate wrap for the newly spawned shared present
      const toyDef = GIFT_TOY_CATALOG.find((t) => t.id === sharedGiftPresent?.toyId);
      if (toyDef) {
        setWrapInventory((inv) => {
          if (toyDef.requiresExpensiveWrap) {
            if (inv.golden > 0) setSelectedWrapId('golden');
            else if (inv.magic > 0) setSelectedWrapId('magic');
          } else {
            setSelectedWrapId((curr) => {
              if (inv[curr] > 0) return curr;
              const avail = GIFT_WRAP_DEFS.find((w) => inv[w.id] > 0);
              return avail ? avail.id : curr;
            });
          }
          return inv;
        });
      }
    } else if (!nextId && prevId && prevStatus === 'active' && throwPhase !== 'wrapped-reward') {
      // 1-minute catch window elapsed on server without anyone catching it!
      setThrowPhase('idle');
      setThrowNotice(null);
      showTemporaryToast('The present disappeared!', 2400);
    }

    prevPresentIdRef.current = nextId;
    prevPresentStatusRef.current = sharedGiftPresent?.status || null;
  }, [sharedGiftPresent, showTemporaryToast, throwPhase]);

  // ============================================================================
  // PLAY LIVE REMOTE PLAYER THROW ANIMATIONS ON THE SHARED PRESENT!
  // ============================================================================
  const triggerRemoteThrowAnimation = useCallback((ev: SharedGiftThrowEvent) => {
    if (!ev || !ev.throwId) return;
    if (ev.playerId === playerId) {
      seenThrowIdsRef.current.add(ev.throwId);
      return;
    }
    if (seenThrowIdsRef.current.has(ev.throwId)) return;
    seenThrowIdsRef.current.add(ev.throwId);

    // Ignore stale events older than 4 seconds
    if (Date.now() - ev.createdAt > 4500) return;

    remoteAnimTimersRef.current.forEach((id) => window.clearTimeout(id));
    remoteAnimTimersRef.current = [];

    const fromSide: 'left' | 'right' = ev.throwId.charCodeAt(ev.throwId.length - 1) % 2 === 0 ? 'left' : 'right';
    setRemoteThrowAnim({ event: ev, phase: 'flying', fromSide });
    treasureAudio.playTreasureDetected();

    const tImpact = window.setTimeout(() => {
      setRemoteThrowAnim({ event: ev, phase: 'impact', fromSide });
      if (ev.outcome === 'wrapping') {
        const wDef = GIFT_WRAP_DEFS.find((w) => w.id === ev.wrapId);
        treasureAudio.playChestOpen(wDef?.tier === 'expensive' ? 'legendary' : 'golden');
      } else {
        treasureAudio.playIncorrectAnswer();
      }
    }, 420);

    if (ev.outcome === 'wrapping') {
      const tWrapped = window.setTimeout(() => {
        setRemoteThrowAnim({ event: ev, phase: 'wrapped', fromSide });
      }, 1350);
      const tClear = window.setTimeout(() => {
        setRemoteThrowAnim(null);
      }, 2600);
      remoteAnimTimersRef.current.push(tImpact, tWrapped, tClear);
    } else {
      const tClear = window.setTimeout(() => {
        setRemoteThrowAnim(null);
      }, 1500);
      remoteAnimTimersRef.current.push(tImpact, tClear);
    }
  }, [playerId]);

  // Trigger from instant WebSocket push
  useEffect(() => {
    if (liveGiftThrow) {
      triggerRemoteThrowAnimation(liveGiftThrow);
    }
  }, [liveGiftThrow, triggerRemoteThrowAnimation]);

  // Also trigger from room_state.recentGiftThrows fallback (e.g. if WS reconnected)
  useEffect(() => {
    if (!Array.isArray(recentGiftThrows) || recentGiftThrows.length === 0) return;
    const latest = recentGiftThrows[recentGiftThrows.length - 1];
    if (latest) {
      triggerRemoteThrowAnimation(latest);
    }
  }, [recentGiftThrows, triggerRemoteThrowAnimation]);

  // ============================================================================
  // REAL-WORLD COMPASS ORIENTATION LISTENER (SHARED ACROSS ALL PLAYERS!)
  // ============================================================================
  const requestMotionPermissionsIfNeeded = useCallback(async () => {
    try {
      const orientEvt = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof orientEvt?.requestPermission === 'function') {
        await orientEvt.requestPermission().catch(() => {});
      }
    } catch {}
    try {
      const motionEvt = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof motionEvt?.requestPermission === 'function') {
        await motionEvt.requestPermission().catch(() => {});
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let hasAbsoluteCompass = false;

    const processOrientation = (ev: DeviceOrientationEvent, isAbsoluteEvent: boolean) => {
      if (isAbsoluteEvent) hasAbsoluteCompass = true;
      if (!isAbsoluteEvent && hasAbsoluteCompass) return;

      const webkitHeading = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      const rawYaw =
        typeof webkitHeading === 'number' && !Number.isNaN(webkitHeading)
          ? (360 - webkitHeading + 360) % 360
          : typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)
          ? (ev.alpha + 360) % 360
          : null;
      const rawPitch =
        typeof ev.beta === 'number' && !Number.isNaN(ev.beta)
          ? Math.max(-20, Math.min(165, ev.beta))
          : null;

      if (rawYaw === null && rawPitch === null) return;

      if (!orientationInitializedRef.current) {
        orientationInitializedRef.current = true;
        if (rawYaw !== null) {
          yawRef.current = rawYaw;
          setDeviceYaw(rawYaw);
        }
        if (rawPitch !== null) {
          pitchRef.current = rawPitch;
          setDevicePitch(rawPitch);
        }
        return;
      }

      if (rawYaw !== null) {
        const nextYaw = lerpAngleDeg(yawRef.current, rawYaw, 0.28);
        yawRef.current = nextYaw;
        setDeviceYaw(nextYaw);
      }
      if (rawPitch !== null) {
        const nextPitch = pitchRef.current + (rawPitch - pitchRef.current) * 0.28;
        pitchRef.current = nextPitch;
        setDevicePitch(nextPitch);
      }
    };

    const onAbs = (ev: Event) => processOrientation(ev as DeviceOrientationEvent, true);
    const onRel = (ev: DeviceOrientationEvent) => processOrientation(ev, false);

    window.addEventListener('deviceorientationabsolute', onAbs, true);
    window.addEventListener('deviceorientation', onRel, true);
    return () => {
      window.removeEventListener('deviceorientationabsolute', onAbs, true);
      window.removeEventListener('deviceorientation', onRel, true);
    };
  }, []);

  // ============================================================================
  // LIVE AR CAMERA LIFECYCLE
  // ============================================================================
  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    await requestMotionPermissionsIfNeeded();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch {
      setCameraActive(false);
    }
  }, [requestMotionPermissionsIfNeeded]);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // ============================================================================
  // SILENT 100m WALKING TRIGGER -> SPAWNS SHARED PRESENT FOR EVERYONE ON SERVER
  // ============================================================================
  const requestSharedGiftSpawn = useCallback(async () => {
    if (spawnRequestInFlightRef.current || sharedGiftPresent) return;
    spawnRequestInFlightRef.current = true;
    try {
      const res = await fetch(`/api/treasure-go/room/${roomCode}/gift-spawn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          anchorYawDeg: yawRef.current,
          anchorPitchDeg: pitchRef.current,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.state) onRoomStateUpdate(data.state);
      }
    } catch {} finally {
      spawnRequestInFlightRef.current = false;
    }
  }, [onRoomStateUpdate, playerId, roomCode, sharedGiftPresent]);

  useEffect(() => {
    if (sharedGiftPresent || typeof window === 'undefined') return;

    const addMetersWalked = (meters: number) => {
      if (meters <= 0) return;
      walkedMetersRef.current += meters;
      if (walkedMetersRef.current >= TARGET_WALK_METERS) {
        walkedMetersRef.current = 0;
        requestSharedGiftSpawn();
      }
    };

    let geoWatchId: number | null = null;
    if (navigator.geolocation && movementSafetyMode !== 'stationary-desk') {
      try {
        geoWatchId = navigator.geolocation.watchPosition(
          (pos) => {
            const { latitude, longitude, accuracy } = pos.coords;
            if (accuracy && accuracy > 60) return;
            const prev = lastGeoPosRef.current;
            lastGeoPosRef.current = { lat: latitude, lon: longitude };
            if (!prev) return;
            const delta = haversineMeters(prev.lat, prev.lon, latitude, longitude);
            if (delta >= 0.8 && delta <= 45) {
              addMetersWalked(delta);
            }
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
        );
      } catch {}
    }

    const onMotion = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity || ev.acceleration;
      if (!acc) return;
      const ax = acc.x || 0;
      const ay = acc.y || 0;
      const az = acc.z || 0;
      const mag = Math.sqrt(ax * ax + ay * ay + az * az);
      const deltaFromGravity = Math.abs(mag - 9.81);
      const now = Date.now();
      if (deltaFromGravity > 1.85 && now - lastStepAtRef.current > 380) {
        lastStepAtRef.current = now;
        addMetersWalked(0.75);
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => {
      if (geoWatchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(geoWatchId);
      }
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [movementSafetyMode, requestSharedGiftSpawn, sharedGiftPresent]);

  // ============================================================================
  // COMPUTE REAL-WORLD ANCHORED SCREEN PROJECTION OF SHARED PRESENT
  // ============================================================================
  const anchorProjection = useMemo(() => {
    if (!sharedGiftPresent) {
      return {
        dYaw: 0,
        dPitch: 0,
        leftPct: 50,
        topPct: 44,
        inView: false,
        lookHint: null as null | 'left' | 'right' | 'up' | 'down',
      };
    }

    const dYaw = shortestAngleDelta(deviceYaw, sharedGiftPresent.anchorYawDeg);
    const dPitch = devicePitch - sharedGiftPresent.anchorPitchDeg;

    const leftPct = 50 + (dYaw / H_FOV_HALF_DEG) * 50;
    const topPct = 44 + (dPitch / V_FOV_HALF_DEG) * 50;
    const inView = leftPct >= 4 && leftPct <= 96 && topPct >= 10 && topPct <= 84;

    let lookHint: null | 'left' | 'right' | 'up' | 'down' = null;
    if (!inView) {
      if (Math.abs(dYaw) >= Math.abs(dPitch)) {
        lookHint = dYaw < 0 ? 'left' : 'right';
      } else {
        lookHint = dPitch > 0 ? 'down' : 'up';
      }
    }

    return { dYaw, dPitch, leftPct, topPct, inView, lookHint };
  }, [sharedGiftPresent, devicePitch, deviceYaw]);

  // Desktop / fallback drag-to-pan when camera is OFF
  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cameraActive) {
      requestMotionPermissionsIfNeeded();
      return;
    }
    if ((e.target as HTMLElement).closest('button, [data-wrap-launcher="true"]')) return;
    bgPanStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: yawRef.current,
      pitch: pitchRef.current,
    };
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!bgPanStartRef.current || cameraActive) return;
    const dx = e.clientX - bgPanStartRef.current.x;
    const dy = e.clientY - bgPanStartRef.current.y;
    const nextYaw = (bgPanStartRef.current.yaw + dx * 0.22 + 360) % 360;
    const nextPitch = Math.max(15, Math.min(150, bgPanStartRef.current.pitch + dy * 0.18));
    yawRef.current = nextYaw;
    pitchRef.current = nextPitch;
    setDeviceYaw(nextYaw);
    setDevicePitch(nextPitch);
  };

  const onStagePointerUp = () => {
    bgPanStartRef.current = null;
  };

  const selectedWrapDef = useMemo(
    () => GIFT_WRAP_DEFS.find((w) => w.id === selectedWrapId) || GIFT_WRAP_DEFS[2],
    [selectedWrapId]
  );

  const totalWrapsCount = useMemo(
    () => Object.values(wrapInventory).reduce((sum, n) => sum + (n || 0), 0),
    [wrapInventory]
  );

  // ============================================================================
  // EARN GIFT WRAPS AFTER Q3 + DRAMATIC REVEAL ANIMATION
  // ============================================================================
  const awardGiftWrapOnThirdCorrect = useCallback((): {
    wrapId: GiftWrapId;
    wasGuaranteedRare: boolean;
  } => {
    if (basicWrapsSinceExpensive >= 5) {
      const rareWrap: GiftWrapId = Math.random() < 0.55 ? 'golden' : 'magic';
      setBasicWrapsSinceExpensive(0);
      setWrapInventory((prev) => ({ ...prev, [rareWrap]: prev[rareWrap] + 1 }));
      setSelectedWrapId(rareWrap);
      return { wrapId: rareWrap, wasGuaranteedRare: true };
    }

    const roll = Math.random();
    if (roll < 0.14) {
      const rareWrap: GiftWrapId = Math.random() < 0.55 ? 'golden' : 'magic';
      setBasicWrapsSinceExpensive(0);
      setWrapInventory((prev) => ({ ...prev, [rareWrap]: prev[rareWrap] + 1 }));
      setSelectedWrapId(rareWrap);
      return { wrapId: rareWrap, wasGuaranteedRare: false };
    }

    const basicRoll = Math.random();
    const basicWrap: GiftWrapId =
      basicRoll < 0.55 ? 'classic' : basicRoll < 0.8 ? 'tree' : 'ice';
    setBasicWrapsSinceExpensive((prev) => prev + 1);
    setWrapInventory((prev) => ({ ...prev, [basicWrap]: prev[basicWrap] + 1 }));
    if (wrapInventory[selectedWrapId] <= 0) {
      setSelectedWrapId(basicWrap);
    }
    return { wrapId: basicWrap, wasGuaranteedRare: false };
  }, [basicWrapsSinceExpensive, selectedWrapId, wrapInventory]);

  const currentQuestion: PublicQuestion | null = useMemo(() => {
    if (!publicQuestions || publicQuestions.length === 0) return null;
    return publicQuestions[questionCursor % publicQuestions.length];
  }, [publicQuestions, questionCursor]);

  const advanceToNextQuestion = () => {
    setQuestionCursor((c) => c + 1);
    setTextAnswer('');
    setSelectedWords([]);
    setVocabMatches({});
    setQuestionFeedback(null);
    setWrapRevealStage('none');
  };

  const handleSubmitWrapQuestion = async (answerVal: string) => {
    if (!currentQuestion || isCheckingAnswer) return;
    setIsCheckingAnswer(true);
    try {
      const res = await fetch(`/api/treasure-go/room/${roomCode}/gift-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          questionId: currentQuestion.id,
          answer: answerVal,
        }),
      });
      const data: GiftQuestionServerResult = await res.json();
      if (data.state) {
        onRoomStateUpdate(data.state);
      }

      if (data.ok && data.correct) {
        const nextStreak = questionStreak + 1;
        if (nextStreak >= 3) {
          setQuestionStreak(0);
          const { wrapId, wasGuaranteedRare } = awardGiftWrapOnThirdCorrect();
          const wDef = GIFT_WRAP_DEFS.find((w) => w.id === wrapId)!;
          treasureAudio.playTreasureDetected();
          setWrapRevealStage('spinning');
          setQuestionFeedback({
            correct: true,
            message: `You Unlocked ${wDef.name}!`,
            explanation: data.explanation,
            earnedWrap: wrapId,
            wasGuaranteedRare,
          });
          window.setTimeout(() => {
            setWrapRevealStage('revealed');
            treasureAudio.playChestOpen(wDef.tier === 'expensive' ? 'legendary' : 'golden');
          }, 900);
        } else {
          setQuestionStreak(nextStreak);
          treasureAudio.playCorrectAnswer();
          setWrapRevealStage('none');
          setQuestionFeedback({
            correct: true,
            message: `Correct! (${nextStreak}/3 toward Gift Wrap reveal)`,
            explanation: data.explanation,
          });
        }
      } else {
        treasureAudio.playIncorrectAnswer();
        setWrapRevealStage('none');
        setQuestionFeedback({
          correct: false,
          message: data.error || 'Not quite right — try the next question!',
          explanation: data.correctAnswer
            ? `Correct answer: ${data.correctAnswer}${data.explanation ? ` — ${data.explanation}` : ''}`
            : data.explanation,
        });
      }
    } catch {
      setWrapRevealStage('none');
      setQuestionFeedback({
        correct: false,
        message: 'Connection hiccup — please try again.',
      });
    } finally {
      setIsCheckingAnswer(false);
    }
  };

  // ============================================================================
  // SYNCED MULTIPLAYER SWIPE-UP THROW (BROADCASTS TO ALL OTHER PLAYERS!)
  // ============================================================================
  const clearThrowTimers = () => {
    throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
    throwTimerIdsRef.current = [];
  };

  const executeThrowWrap = useCallback(async () => {
    if (!sharedGiftPresent || !activeToyDef || throwPhase !== 'idle') return;
    if (sharedGiftPresent.status === 'caught') {
      setThrowNotice(`${sharedGiftPresent.caughtByPlayerName || 'Another player'} already caught it!`);
      window.setTimeout(() => setThrowNotice(null), 2000);
      return;
    }

    if (!anchorProjection.inView) {
      setThrowNotice('Aim your camera at the present to throw!');
      treasureAudio.playIncorrectAnswer();
      window.setTimeout(() => setThrowNotice(null), 2000);
      return;
    }

    const currentCount = wrapInventory[selectedWrapId] || 0;
    if (currentCount <= 0) {
      setThrowNotice(`No ${selectedWrapDef.name} left! Tap Quiz or open Bag.`);
      treasureAudio.playIncorrectAnswer();
      window.setTimeout(() => setThrowNotice(null), 2400);
      return;
    }

    const rect = stageRef.current?.getBoundingClientRect();
    const stageW = rect?.width || 390;
    const stageH = rect?.height || 700;
    const targetX = (anchorProjection.leftPct / 100) * stageW;
    const targetY = (anchorProjection.topPct / 100) * stageH;
    const launchX = stageW * 0.5;
    const launchY = stageH - 72;

    setThrowTargetDelta({
      dx: Math.round(targetX - launchX),
      dy: Math.round(targetY - launchY),
    });

    const toy = activeToyDef;
    const isExpensiveWrap = selectedWrapDef.tier === 'expensive';
    const presentId = sharedGiftPresent.id;
    const wrapUsed = selectedWrapId;
    const wrapNameUsed = selectedWrapDef.name;

    clearThrowTimers();
    setSwipeDragX(0);
    setSwipeDragY(0);
    setThrowNotice(null);
    setThrowPhase('throwing');
    treasureAudio.playTreasureDetected();

    // Send authoritative throw immediately so ALL other players see this throw live!
    const serverPromise: Promise<GiftThrowServerResult> = fetch(
      `/api/treasure-go/room/${roomCode}/gift-throw`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          presentId,
          wrapId: wrapUsed,
        }),
      }
    )
      .then((r) => r.json())
      .catch(() => ({
        ok: true,
        outcome: !toy.requiresExpensiveWrap || isExpensiveWrap ? 'wrapping' : 'bounced',
        coinsEarned: sharedGiftPresent.coinValue,
      }));

    const tImpact = window.setTimeout(async () => {
      const serverData = await serverPromise;
      if (serverData.throwEvent?.throwId) {
        seenThrowIdsRef.current.add(serverData.throwEvent.throwId);
      }
      if (serverData.state) {
        onRoomStateUpdate(serverData.state);
      }

      if (!serverData.ok) {
        setThrowPhase('bounced');
        treasureAudio.playIncorrectAnswer();
        setThrowNotice(
          serverData.error ||
            (serverData.alreadyCaughtBy
              ? `${serverData.alreadyCaughtBy} caught it first!`
              : 'Present disappeared!')
        );
        const tReset = window.setTimeout(() => setThrowPhase('idle'), 1100);
        throwTimerIdsRef.current.push(tReset);
        return;
      }

      if (serverData.outcome === 'bounced') {
        setThrowPhase('bounced');
        treasureAudio.playIncorrectAnswer();
        setThrowNotice(
          serverData.error ||
            `Only Golden Wrap or Magic Wrap can catch ${toy.rarityLabel} toys!`
        );
        const tReset = window.setTimeout(() => setThrowPhase('idle'), 1200);
        throwTimerIdsRef.current.push(tReset);
        return;
      }

      // Valid catch confirmed by server! Deduct wrap & play swirling wrapping animation
      setWrapInventory((prev) => ({
        ...prev,
        [wrapUsed]: Math.max(0, (prev[wrapUsed] || 0) - 1),
      }));
      setThrowPhase('wrapping');
      treasureAudio.playChestOpen(isExpensiveWrap ? 'legendary' : 'golden');

      const tDone = window.setTimeout(() => {
        setLastCatchReward({
          toyName: serverData.toyName || toy.name,
          coinsEarned: serverData.coinsEarned ?? sharedGiftPresent.coinValue,
          wrapName: wrapNameUsed,
          rarityLabel: toy.rarityLabel,
        });
        setThrowPhase('wrapped-reward');
        treasureAudio.playBadgeUnlocked();
      }, 1000);
      throwTimerIdsRef.current.push(tDone);
    }, 390);

    throwTimerIdsRef.current.push(tImpact);
  }, [
    activeToyDef,
    anchorProjection.inView,
    anchorProjection.leftPct,
    anchorProjection.topPct,
    onRoomStateUpdate,
    playerId,
    roomCode,
    selectedWrapDef,
    selectedWrapId,
    sharedGiftPresent,
    throwPhase,
    wrapInventory,
  ]);

  const handleCloseWrappedReward = () => {
    clearThrowTimers();
    setThrowPhase('idle');
    setLastCatchReward(null);
    walkedMetersRef.current = 0;
  };

  // Swipe-Up Pointer Gestures for Center Equipped Wrap Roll
  const onRollPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    requestMotionPermissionsIfNeeded();
    if (throwPhase !== 'idle' || !sharedGiftPresent || sharedGiftPresent.status === 'caught') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const onRollPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || throwPhase !== 'idle') return;
    const dx = Math.max(-75, Math.min(75, e.clientX - swipeStartRef.current.x));
    const dy = Math.max(-185, Math.min(35, e.clientY - swipeStartRef.current.y));
    setSwipeDragX(dx);
    setSwipeDragY(dy);
  };

  const onRollPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || throwPhase !== 'idle') return;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (dy < -32) {
      executeThrowWrap();
    } else {
      setSwipeDragX(0);
      setSwipeDragY(0);
    }
  };

  const rarityBadgeClass = (rarity: GiftToyDefinition['rarity']) => {
    if (rarity === 'legendary')
      return 'bg-gradient-to-r from-amber-400 to-yellow-300 text-[#0c2d57] border-white';
    if (rarity === 'epic')
      return 'bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white border-purple-200';
    if (rarity === 'rare')
      return 'bg-gradient-to-r from-emerald-500 to-teal-400 text-[#0c2d57] border-emerald-200';
    return 'bg-[#0284c7] text-white border-sky-200';
  };

  const equippedCount = wrapInventory[selectedWrapId] || 0;
  const remoteWrapDef = remoteThrowAnim
    ? GIFT_WRAP_DEFS.find((w) => w.id === remoteThrowAnim.event.wrapId) || GIFT_WRAP_DEFS[2]
    : null;
  const isPresentBeingWrapped =
    throwPhase === 'wrapping' ||
    (remoteThrowAnim?.phase === 'impact' && remoteThrowAnim.event.outcome === 'wrapping');
  const isPresentBouncing =
    throwPhase === 'bounced' ||
    (remoteThrowAnim?.phase === 'impact' && remoteThrowAnim.event.outcome === 'bounced');
  const activeWrappingWrapDef =
    throwPhase === 'wrapping' ? selectedWrapDef : remoteWrapDef || selectedWrapDef;

  return (
    <div
      ref={stageRef}
      onPointerDown={onStagePointerDown}
      onPointerMove={onStagePointerMove}
      onPointerUp={onStagePointerUp}
      className="relative w-full flex-1 flex flex-col justify-between overflow-hidden select-none bg-sky-400"
      style={{ touchAction: 'none' }}
    >
      {/* Parabolic Local Throw, Synced Remote Throw, Wrapping, and Q3 Reveal Keyframes */}
      <style>{`
        @keyframes giftFloatBob {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-9px) scale(1.03); }
        }
        @keyframes giftChevronRise {
          0%, 100% { transform: translateY(5px); opacity: 0.45; }
          50% { transform: translateY(-6px); opacity: 1; }
        }
        @keyframes giftSpinRing {
          0% { transform: rotate(0deg) scale(1.2); opacity: 0.95; }
          100% { transform: rotate(360deg) scale(0.68); opacity: 1; }
        }
        @keyframes giftRibbonBurst {
          0% { transform: scale(0.35) rotate(0deg); opacity: 0; }
          45% { transform: scale(1.18) rotate(180deg); opacity: 1; }
          100% { transform: scale(0.45) rotate(360deg); opacity: 0.9; }
        }
        @keyframes giftParabolicThrow {
          0% {
            transform: translate(0px, 0px) scale(1.08) rotate(0deg);
            opacity: 1;
          }
          48% {
            transform: translate(calc(var(--throw-dx) * 0.52), calc(var(--throw-dy) * 0.68 - 76px)) scale(0.84) rotate(-320deg);
            opacity: 1;
          }
          100% {
            transform: translate(var(--throw-dx), var(--throw-dy)) scale(0.48) rotate(-640deg);
            opacity: 0.95;
          }
        }
        @keyframes giftBounceOff {
          0% {
            transform: translate(var(--throw-dx), var(--throw-dy)) scale(0.54) rotate(0deg);
            opacity: 1;
          }
          45% {
            transform: translate(calc(var(--throw-dx) + 72px), calc(var(--throw-dy) - 42px)) scale(0.48) rotate(160deg);
            opacity: 0.9;
          }
          100% {
            transform: translate(calc(var(--throw-dx) + 125px), calc(var(--throw-dy) + 95px)) scale(0.32) rotate(340deg);
            opacity: 0;
          }
        }
        @keyframes remoteWrapFlyLeft {
          0% { transform: translate(-180px, 140px) scale(1.15) rotate(-60deg); opacity: 0.95; }
          55% { transform: translate(-65px, -55px) scale(0.86) rotate(220deg); opacity: 1; }
          100% { transform: translate(0px, 0px) scale(0.52) rotate(520deg); opacity: 1; }
        }
        @keyframes remoteWrapFlyRight {
          0% { transform: translate(180px, 140px) scale(1.15) rotate(60deg); opacity: 0.95; }
          55% { transform: translate(65px, -55px) scale(0.86) rotate(-220deg); opacity: 1; }
          100% { transform: translate(0px, 0px) scale(0.52) rotate(-520deg); opacity: 1; }
        }
        @keyframes remoteWrapBounce {
          0% { transform: translate(0px, 0px) scale(0.6) rotate(0deg); opacity: 1; }
          100% { transform: translate(95px, 95px) scale(0.32) rotate(320deg); opacity: 0; }
        }
        @keyframes giftRevealPop {
          0% { transform: scale(0.25) rotate(-18deg); opacity: 0; }
          65% { transform: scale(1.14) rotate(5deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes giftRaysSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>

      {/* LIVE AR CAMERA VIDEO BACKDROP */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          cameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* BRIGHT SKY-BLUE AR FALLBACK WHEN CAMERA IS OFF */}
      {!cameraActive && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #38bdf8 0%, #60a5fa 45%, #bae6fd 82%, #e0f2fe 100%)',
          }}
        >
          <div
            className="absolute inset-x-0 bottom-0 h-[55%] opacity-40"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.75) 1.5px, transparent 1.5px), linear-gradient(to bottom, rgba(255,255,255,0.75) 1.5px, transparent 1.5px)',
              backgroundSize: '36px 36px',
              transform: 'perspective(420px) rotateX(62deg)',
              transformOrigin: 'bottom center',
            }}
          />
        </div>
      )}

      {/* Subtle Top & Bottom Scrim for HUD Contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#0c2d57]/30 via-transparent to-[#0c2d57]/55 pointer-events-none" />

      {/* ==================================================================== */}
      {/* TOP BAR: Camera Toggle (Left) · Gleaming Gold Coins Pill (Right)     */}
      {/* ==================================================================== */}
      <div className="relative z-20 px-3.5 pt-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (cameraActive ? stopCamera() : startCamera())}
          className="p-2.5 rounded-2xl bg-white/90 border-2 border-[#7dd3fc] text-[#0c2d57] shadow-md cursor-pointer active:scale-95 transition"
          title={cameraActive ? 'Turn Camera Off' : 'Turn Camera On'}
          aria-label={cameraActive ? 'Turn Camera Off' : 'Turn Camera On'}
        >
          {cameraActive ? (
            <Camera className="w-4 h-4 text-emerald-600" />
          ) : (
            <CameraOff className="w-4 h-4 text-[#0369a1]" />
          )}
        </button>

        {/* Gold Coins HUD Pill */}
        <div className="px-4 py-1.5 rounded-full bg-[#0c2d57]/85 border-2 border-amber-300 shadow-lg flex items-center gap-2 backdrop-blur-md tabular-nums">
          <div className="w-6 h-6 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 border border-amber-100 flex items-center justify-center text-[#0c2d57] shadow-inner">
            <Coins className="w-3.5 h-3.5 stroke-[2.8]" />
          </div>
          <span className="text-base font-black text-white">{gold.toLocaleString()}</span>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* TOP ENCOUNTER HEADER / LIVE MULTIPLAYER THROW BANNER                 */}
      {/* ==================================================================== */}
      <div className="relative z-20 px-3 pt-1.5 text-center space-y-1.5 pointer-events-none">
        {sharedGiftPresent && activeToyDef && throwPhase !== 'wrapped-reward' && (
          <>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/92 border-2 border-[#7dd3fc] shadow-md">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${rarityBadgeClass(
                  activeToyDef.rarity
                )}`}
              >
                {activeToyDef.rarityLabel}
              </span>
              <span className="text-sm font-black text-[#0c2d57]">{activeToyDef.name}</span>
              <span className="text-xs font-black text-amber-600 tabular-nums">
                +{sharedGiftPresent.coinValue} Coins
              </span>
            </div>

            {activeToyDef.requiresExpensiveWrap && (
              <div>
                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-400 text-[#0c2d57] border border-white text-[10px] font-black shadow">
                  <Sparkles className="w-3 h-3" />
                  <span>Only Golden Wrap or Magic Wrap can catch this toy!</span>
                </span>
              </div>
            )}
          </>
        )}

        {/* Live Synced Remote Player Throw Notification */}
        {remoteThrowAnim && remoteWrapDef && (
          <div className="mx-auto max-w-xs px-3.5 py-1.5 rounded-full bg-[#0284c7]/95 border-2 border-amber-300 text-white text-xs font-black shadow-xl inline-flex items-center justify-center gap-1.5 backdrop-blur-md">
            <Users className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              {remoteThrowAnim.phase === 'wrapped'
                ? `${remoteThrowAnim.event.playerAvatarEmoji} ${remoteThrowAnim.event.playerName} caught it! (+${remoteThrowAnim.event.coinsEarned || 0})`
                : remoteThrowAnim.phase === 'impact' && remoteThrowAnim.event.outcome === 'bounced'
                ? `${remoteThrowAnim.event.playerAvatarEmoji} ${remoteThrowAnim.event.playerName}'s ${remoteWrapDef.name} bounced!`
                : `${remoteThrowAnim.event.playerAvatarEmoji} ${remoteThrowAnim.event.playerName} threw ${remoteWrapDef.name}!`}
            </span>
          </div>
        )}

        {throwNotice && (
          <div className="mx-auto max-w-xs px-3 py-1.5 rounded-xl bg-rose-600 border-2 border-white text-white text-xs font-black shadow-lg flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{throwNotice}</span>
          </div>
        )}

        {hudToast && !throwNotice && !remoteThrowAnim && (
          <div className="mx-auto max-w-xs px-3.5 py-1.5 rounded-full bg-[#0c2d57]/85 border-2 border-sky-300 text-white text-xs font-black shadow-lg backdrop-blur-md">
            {hudToast}
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* SHARED WORLD-ANCHORED AR PRESENT STAGE (VISIBLE TO ALL PLAYERS!)     */}
      {/* ==================================================================== */}
      <div className="absolute inset-0 z-10 pointer-events-none overflow-hidden">
        {sharedGiftPresent && activeToyDef && throwPhase !== 'wrapped-reward' && (
          <>
            {/* World-Anchored Shared Present Positioned in Real Room Space (NO Target Circle!) */}
            <div
              className={`absolute flex flex-col items-center justify-center transition-opacity duration-300 ${
                anchorProjection.inView ? 'opacity-100' : 'opacity-0'
              }`}
              style={{
                left: `${anchorProjection.leftPct}%`,
                top: `${anchorProjection.topPct}%`,
                transform: 'translate(-50%, -50%)',
                willChange: 'left, top',
              }}
            >
              {/* REMOTE PLAYER'S FLYING / BOUNCING WRAP ROLL (SEEN BY ALL PLAYERS!) */}
              {remoteThrowAnim && remoteThrowAnim.phase === 'flying' && (
                <div
                  className="absolute z-40 pointer-events-none flex flex-col items-center"
                  style={{
                    animation:
                      remoteThrowAnim.fromSide === 'left'
                        ? 'remoteWrapFlyLeft 0.42s cubic-bezier(0.2, 0.85, 0.35, 1) forwards'
                        : 'remoteWrapFlyRight 0.42s cubic-bezier(0.2, 0.85, 0.35, 1) forwards',
                  }}
                >
                  <GiftWrapRollVisual wrapId={remoteThrowAnim.event.wrapId} className="w-20 h-20" />
                </div>
              )}

              {remoteThrowAnim &&
                remoteThrowAnim.phase === 'impact' &&
                remoteThrowAnim.event.outcome === 'bounced' && (
                  <div
                    className="absolute z-40 pointer-events-none"
                    style={{ animation: 'remoteWrapBounce 0.65s ease-out forwards' }}
                  >
                    <GiftWrapRollVisual wrapId={remoteThrowAnim.event.wrapId} className="w-16 h-16" />
                  </div>
                )}

              {/* Shield Ricochet Flash (Local OR Remote Bounce) */}
              {isPresentBouncing && (
                <div className="absolute w-52 h-52 rounded-full border-4 border-amber-300 bg-amber-400/25 shadow-[0_0_42px_rgba(250,204,21,0.9)] z-30 animate-ping" />
              )}

              {/* Multi-Ribbon 3D Gift Wrapping Animation (Local OR Remote Player Catching!) */}
              {isPresentBeingWrapped && (
                <div className="absolute inset-0 flex items-center justify-center z-30">
                  <div
                    className="w-52 h-52 rounded-full border-[7px] border-dashed"
                    style={{
                      borderColor: activeWrappingWrapDef.accentHex,
                      boxShadow: `0 0 42px ${activeWrappingWrapDef.glowHex}`,
                      animation: 'giftSpinRing 0.48s linear infinite',
                    }}
                  />
                  <div
                    className="absolute w-40 h-40 rounded-full border-[6px] border-amber-300"
                    style={{
                      boxShadow: '0 0 32px rgba(250,204,21,0.85)',
                      animation: 'giftSpinRing 0.36s linear reverse infinite',
                    }}
                  />
                  <div
                    className="absolute w-32 h-32 rounded-3xl border-[4px] border-white/90"
                    style={{
                      background: `radial-gradient(circle, ${activeWrappingWrapDef.glowHex} 0%, transparent 72%)`,
                      animation: 'giftRibbonBurst 0.85s ease-in-out infinite',
                    }}
                  />
                  <div className="absolute px-4 py-1.5 rounded-full bg-amber-400 text-[#0c2d57] font-black text-xs uppercase tracking-widest shadow-xl border-2 border-white whitespace-nowrap">
                    {remoteThrowAnim?.phase === 'impact'
                      ? `${remoteThrowAnim.event.playerName} Wrapping...`
                      : 'Wrapping...'}
                  </div>
                </div>
              )}

              {/* If Remote Player Just Wrapped It -> Show Bouncing Wrapped Christmas Box In-World! */}
              {remoteThrowAnim?.phase === 'wrapped' ||
              (sharedGiftPresent.status === 'caught' &&
                sharedGiftPresent.caughtByPlayerId !== playerId &&
                !isPresentBeingWrapped) ? (
                <div className="relative z-20 flex flex-col items-center">
                  {wrappedGiftBoxCutout && (
                    <img
                      src={wrappedGiftBoxCutout}
                      alt="Wrapped Gift"
                      className="w-40 h-40 object-contain drop-shadow-[0_0_26px_rgba(250,204,21,0.9)] animate-bounce"
                    />
                  )}
                  <div className="mt-1 px-3.5 py-1 rounded-full bg-emerald-500 border-2 border-white text-white text-xs font-black shadow-lg whitespace-nowrap">
                    Caught by {sharedGiftPresent.caughtByPlayerName || remoteThrowAnim?.event.playerName}!
                  </div>
                </div>
              ) : (
                <>
                  {/* Photorealistic 3D Toy Sprite */}
                  <div
                    className={`relative z-10 transition-all duration-300 ${
                      isPresentBeingWrapped ? 'scale-50 rotate-180 opacity-40' : 'scale-100'
                    }`}
                    style={
                      !isPresentBeingWrapped
                        ? { animation: 'giftFloatBob 2.6s ease-in-out infinite' }
                        : undefined
                    }
                  >
                    <ToySpriteVisual toy={activeToyDef} sizeClass="w-44 h-44 sm:w-52 sm:h-52" />
                  </div>

                  {/* Subtle Grounded AR Surface Glow Ring */}
                  <div
                    className="-mt-4 w-44 h-9 rounded-full border-[3px]"
                    style={{
                      borderColor: activeToyDef.ringHex,
                      boxShadow: `0 0 22px ${activeToyDef.ringHex}, inset 0 0 12px ${activeToyDef.ringHex}`,
                    }}
                  />
                </>
              )}
            </div>

            {/* Subtle Directional Indicator When Player Looks Away From Shared Present */}
            {!anchorProjection.inView && anchorProjection.lookHint && (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 flex items-center justify-between">
                {anchorProjection.lookHint === 'left' ? (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0c2d57]/85 border-2 border-amber-300 text-white text-xs font-black shadow-xl backdrop-blur-md animate-pulse">
                    <ChevronLeft className="w-4 h-4 text-amber-300 stroke-[3]" />
                    <span>Look left for {activeToyDef.name}</span>
                  </div>
                ) : (
                  <span />
                )}

                {anchorProjection.lookHint === 'right' && (
                  <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0c2d57]/85 border-2 border-amber-300 text-white text-xs font-black shadow-xl backdrop-blur-md animate-pulse">
                    <span>Look right for {activeToyDef.name}</span>
                    <ChevronRight className="w-4 h-4 text-amber-300 stroke-[3]" />
                  </div>
                )}

                {(anchorProjection.lookHint === 'up' || anchorProjection.lookHint === 'down') && (
                  <div className="mx-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0c2d57]/85 border-2 border-amber-300 text-white text-xs font-black shadow-xl backdrop-blur-md animate-pulse">
                    <span>
                      {anchorProjection.lookHint === 'up'
                        ? `Tilt up for ${activeToyDef.name}`
                        : `Tilt down for ${activeToyDef.name}`}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ==================================================================== */}
      {/* WRAPPED GIFT REWARD OVERLAY (AFTER YOU CATCH THE SHARED PRESENT!)    */}
      {/* ==================================================================== */}
      {throwPhase === 'wrapped-reward' && lastCatchReward && (
        <div className="relative z-30 flex-1 flex flex-col items-center justify-center px-5 text-center">
          <div className="flex flex-col items-center space-y-2">
            {wrappedGiftBoxCutout && (
              <img
                src={wrappedGiftBoxCutout}
                alt="Wrapped Christmas Gift Box"
                className="w-44 h-44 object-contain drop-shadow-[0_0_30px_rgba(250,204,21,0.92)] animate-bounce"
              />
            )}
            <div className="px-6 py-4 rounded-3xl bg-white/95 border-[3px] border-amber-400 shadow-2xl space-y-1 max-w-xs w-full">
              <div className="text-xs font-black uppercase tracking-widest text-emerald-600">
                Wrapped with {lastCatchReward.wrapName}!
              </div>
              <div className="text-xl font-black text-[#0c2d57]">
                {lastCatchReward.toyName} Caught!
              </div>
              <div className="text-2xl font-black text-amber-500 tabular-nums">
                +{lastCatchReward.coinsEarned} Coins!
              </div>
              <button
                type="button"
                onClick={handleCloseWrappedReward}
                className="mt-2 w-full px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white text-white font-black text-sm cursor-pointer shadow-[0_4px_0_#0369a1]"
              >
                Keep Exploring!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* BOTTOM 3-PART HUD: WRAP BAG (Left) · WRAP ONLY (Center) · QUIZ (Right) */}
      {/* ==================================================================== */}
      {throwPhase !== 'wrapped-reward' && (
        <div className="relative z-20 mt-auto px-4 pb-5 pt-2 flex items-end justify-between gap-2">
          {/* BOTTOM-LEFT: WRAP BAG BUTTON */}
          <button
            type="button"
            onClick={() => setShowWrapBagModal(true)}
            title="Open Wrap Bag"
            aria-label="Open Wrap Bag"
            className="relative w-16 h-16 rounded-full bg-gradient-to-b from-[#38bdf8] via-[#0ea5e9] to-[#0284c7] border-[3px] border-white shadow-[0_6px_0_#0369a1,0_10px_22px_rgba(12,45,87,0.45)] flex flex-col items-center justify-center text-white cursor-pointer active:translate-y-0.5 transition shrink-0"
          >
            <ShoppingBag className="w-7 h-7 stroke-[2.5]" />
            <span className="text-[9px] font-black uppercase tracking-wide leading-none mt-0.5">
              Bag
            </span>
            <span className="absolute -top-2 -right-1.5 min-w-[24px] h-6 px-1.5 rounded-full bg-amber-400 border-2 border-white text-[#0c2d57] text-[11px] font-black flex items-center justify-center shadow tabular-nums">
              {totalWrapsCount}
            </span>
          </button>

          {/* BOTTOM-CENTER: EQUIPPED GIFT WRAP ROLL ONLY (SWIPE UP TO THROW!) */}
          <div
            data-wrap-launcher="true"
            className="relative flex-1 flex flex-col items-center justify-end"
          >
            {sharedGiftPresent &&
              sharedGiftPresent.status === 'active' &&
              anchorProjection.inView &&
              throwPhase === 'idle' && (
                <div
                  className="flex flex-col items-center -mb-2 pointer-events-none"
                  style={{ animation: 'giftChevronRise 1.15s ease-in-out infinite' }}
                >
                  <ChevronUp className="w-7 h-7 text-amber-300 stroke-[3.5] drop-shadow-[0_0_8px_rgba(250,204,21,0.95)] -mb-3.5" />
                  <ChevronUp className="w-7 h-7 text-amber-400 stroke-[3.5] drop-shadow-[0_0_8px_rgba(250,204,21,0.95)]" />
                </div>
              )}

            <div
              onPointerDown={onRollPointerDown}
              onPointerMove={onRollPointerMove}
              onPointerUp={onRollPointerUp}
              onClick={() => {
                if (!sharedGiftPresent || sharedGiftPresent.status === 'caught') {
                  setShowWrapBagModal(true);
                } else if (throwPhase === 'idle' && Math.abs(swipeDragY) < 6) {
                  executeThrowWrap();
                }
              }}
              style={
                {
                  '--throw-dx': `${throwTargetDelta.dx}px`,
                  '--throw-dy': `${throwTargetDelta.dy}px`,
                  transform:
                    throwPhase === 'idle'
                      ? `translate(${swipeDragX}px, ${swipeDragY}px) scale(${
                          1 + Math.abs(swipeDragY) / 360
                        })`
                      : undefined,
                  animation:
                    throwPhase === 'throwing'
                      ? 'giftParabolicThrow 0.4s cubic-bezier(0.2, 0.85, 0.35, 1) forwards'
                      : throwPhase === 'bounced'
                      ? 'giftBounceOff 0.58s ease-out forwards'
                      : undefined,
                } as React.CSSProperties
              }
              className={`relative cursor-grab active:cursor-grabbing rounded-full p-1 transition-opacity ${
                throwPhase === 'wrapping' ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              {throwPhase === 'throwing' && (
                <div
                  className="absolute inset-0 rounded-full blur-md animate-pulse pointer-events-none"
                  style={{ background: selectedWrapDef.glowHex }}
                />
              )}

              <div
                className="relative w-24 h-24 rounded-full flex items-center justify-center bg-[#0c2d57]/35 border-2 border-white/75 backdrop-blur-xs"
                style={{
                  boxShadow:
                    equippedCount > 0
                      ? `0 0 28px ${selectedWrapDef.glowHex}`
                      : '0 0 12px rgba(12,45,87,0.45)',
                }}
              >
                <GiftWrapRollVisual
                  wrapId={selectedWrapId}
                  className={`w-20 h-20 ${equippedCount === 0 ? 'opacity-45 grayscale' : ''}`}
                />

                <span
                  className={`absolute -top-1.5 -right-1 min-w-[26px] h-6 px-1.5 rounded-full text-xs font-black flex items-center justify-center border-2 border-white shadow tabular-nums ${
                    equippedCount > 0
                      ? selectedWrapDef.tier === 'expensive'
                        ? 'bg-amber-400 text-[#0c2d57]'
                        : 'bg-[#0284c7] text-white'
                      : 'bg-slate-600 text-slate-100'
                  }`}
                >
                  x{equippedCount}
                </span>
              </div>
            </div>

            <div className="mt-1 px-3 py-0.5 rounded-full bg-[#0c2d57]/75 border border-white/40 text-[11px] font-black tracking-wide text-white shadow backdrop-blur-xs text-center">
              {sharedGiftPresent && sharedGiftPresent.status === 'active' ? (
                <>
                  <span className="text-amber-300">SWIPE UP</span> · {selectedWrapDef.name}
                </>
              ) : (
                <span>{selectedWrapDef.name}</span>
              )}
            </div>
          </div>

          {/* BOTTOM-RIGHT: QUESTIONS ICON BUTTON */}
          <button
            type="button"
            onClick={() => {
              setQuestionFeedback(null);
              setWrapRevealStage('none');
              setShowEarnModal(true);
            }}
            title="Answer 3 Questions to Earn Gift Wraps"
            aria-label="Answer Questions to Earn Gift Wraps"
            className="relative w-16 h-16 rounded-full bg-gradient-to-b from-[#fde047] via-[#f59e0b] to-[#d97706] border-[3px] border-white shadow-[0_6px_0_#92400e,0_10px_22px_rgba(12,45,87,0.45)] flex flex-col items-center justify-center text-[#0c2d57] cursor-pointer active:translate-y-0.5 transition shrink-0"
          >
            <HelpCircle className="w-7 h-7 stroke-[2.8]" />
            <span className="text-[9px] font-black uppercase tracking-wide leading-none mt-0.5">
              Quiz
            </span>
            <span className="absolute -top-2 -left-1.5 px-2 py-0.5 rounded-full bg-[#0284c7] border-2 border-white text-white text-[10px] font-black leading-none shadow tabular-nums">
              {questionStreak}/3
            </span>
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* WRAP BAG MODAL                                                       */}
      {/* ==================================================================== */}
      {showWrapBagModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0c2d57]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowWrapBagModal(false)}
        >
          <div
            className="w-full max-w-md rounded-[30px] bg-gradient-to-b from-[#e0f2fe] via-white to-[#f0f9ff] text-[#0c2d57] border-[4px] border-white ring-2 ring-[#38bdf8] p-5 space-y-4 max-h-[84vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-sky-200 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white flex items-center justify-center shadow">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#0c2d57] leading-tight">
                    Your Wrap Bag
                  </h3>
                  <p className="text-xs font-bold text-[#0369a1]">
                    Tap any Gift Wrap to equip it in the center
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWrapBagModal(false)}
                className="p-2 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0c2d57] cursor-pointer"
                aria-label="Close wrap bag"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {GIFT_WRAP_DEFS.map((w) => {
                const count = wrapInventory[w.id] || 0;
                const isEquipped = selectedWrapId === w.id;
                const isExpensive = w.tier === 'expensive';
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setSelectedWrapId(w.id);
                      setThrowNotice(null);
                      setShowWrapBagModal(false);
                    }}
                    className={`w-full p-3 rounded-2xl border-2 flex items-center gap-3 text-left transition cursor-pointer ${
                      isEquipped
                        ? 'bg-sky-100 border-[#0284c7] shadow-md ring-2 ring-[#38bdf8]/50'
                        : 'bg-white hover:bg-sky-50 border-sky-200'
                    } ${count === 0 ? 'opacity-65' : 'opacity-100'}`}
                  >
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-b from-sky-50 to-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
                      <GiftWrapRollVisual wrapId={w.id} className="w-14 h-14" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-black text-[#0c2d57]">{w.name}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            isExpensive
                              ? 'bg-amber-400 text-[#0c2d57]'
                              : 'bg-sky-100 text-[#0369a1]'
                          }`}
                        >
                          {isExpensive ? 'Rare' : 'Basic'}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-slate-600 mt-0.5 leading-snug">
                        {w.description}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-black tabular-nums ${
                          count > 0
                            ? isExpensive
                              ? 'bg-amber-400 text-[#0c2d57]'
                              : 'bg-[#0284c7] text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        x{count}
                      </span>
                      {isEquipped && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-600">
                          <Check className="w-3 h-3 stroke-[3]" />
                          Equipped
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {totalWrapsCount === 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowWrapBagModal(false);
                  setShowEarnModal(true);
                }}
                className="w-full py-3 rounded-2xl bg-gradient-to-b from-[#fde047] to-[#f59e0b] text-[#0c2d57] font-black text-sm shadow-[0_4px_0_#b45309] cursor-pointer"
              >
                Answer 3 Questions to Earn Gift Wraps!
              </button>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* EARN GIFT WRAPS MODAL (ANSWER 3 QUESTIONS -> DRAMATIC WRAP REVEAL!)  */}
      {/* ==================================================================== */}
      {showEarnModal && (
        <div className="fixed inset-0 z-50 bg-[#0c2d57]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-gradient-to-b from-[#e0f2fe] via-white to-[#f0f9ff] text-[#0c2d57] border-[4px] border-white ring-2 ring-[#38bdf8] p-5 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-sky-200 pb-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0284c7]">
                  <Gift className="w-4 h-4 text-rose-500" />
                  <span>Earn Gift Wraps</span>
                </div>
                <div className="text-sm font-black text-[#0c2d57] mt-0.5">
                  Answer 3 questions right to reveal a Gift Wrap!
                </div>
                <div className="text-[11px] font-extrabold text-amber-700 mt-0.5">
                  {basicWrapsSinceExpensive >= 5
                    ? 'NEXT WRAP GUARANTEED RARE (Golden or Magic)!'
                    : `Rare Wrap Guarantee: ${basicWrapsSinceExpensive}/5 Basic Wraps`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEarnModal(false)}
                className="p-2 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0c2d57] cursor-pointer"
                aria-label="Close questions modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3].map((step) => {
                const filled = questionFeedback?.earnedWrap ? true : questionStreak >= step;
                return (
                  <div
                    key={step}
                    className={`flex-1 py-1.5 rounded-xl text-center text-xs font-black border-2 transition ${
                      filled
                        ? 'bg-emerald-500 text-white border-emerald-600'
                        : 'bg-white text-[#0369a1] border-sky-200'
                    }`}
                  >
                    Q{step} {filled ? '✓' : ''}
                  </div>
                );
              })}
            </div>

            {questionFeedback ? (
              <div className="space-y-4 py-1 text-center">
                {questionFeedback.earnedWrap ? (
                  wrapRevealStage === 'spinning' ? (
                    <div className="relative overflow-hidden p-6 rounded-3xl bg-gradient-to-b from-[#0284c7] via-[#0ea5e9] to-[#38bdf8] border-[3px] border-amber-300 text-white space-y-3 shadow-xl">
                      <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
                        <div
                          className="absolute inset-0 rounded-full border-4 border-dashed border-amber-300"
                          style={{ animation: 'giftRaysSpin 1.1s linear infinite' }}
                        />
                        <div className="w-20 h-20 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 border-4 border-white shadow-[0_0_32px_rgba(253,224,71,0.95)] flex items-center justify-center animate-bounce">
                          <Gift className="w-10 h-10 text-[#0c2d57]" />
                        </div>
                      </div>
                      <div className="text-lg font-black tracking-wide">3/3 Correct!</div>
                      <div className="text-xs font-extrabold text-amber-200 uppercase tracking-widest animate-pulse">
                        Revealing Your Gift Wrap...
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`relative overflow-hidden p-5 rounded-3xl border-[3px] space-y-2.5 shadow-xl ${
                        GIFT_WRAP_DEFS.find((w) => w.id === questionFeedback.earnedWrap)?.tier ===
                        'expensive'
                          ? 'bg-gradient-to-b from-amber-100 via-yellow-50 to-amber-100 border-amber-400'
                          : 'bg-gradient-to-b from-sky-100 via-white to-sky-50 border-[#38bdf8]'
                      }`}
                    >
                      <div className="relative mx-auto w-32 h-32 flex items-center justify-center">
                        <div
                          className="absolute inset-1 rounded-full opacity-45 blur-md"
                          style={{
                            background:
                              GIFT_WRAP_DEFS.find((w) => w.id === questionFeedback.earnedWrap)
                                ?.glowHex || '#38bdf8',
                          }}
                        />
                        <div
                          style={{
                            animation: 'giftRevealPop 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                          }}
                        >
                          <GiftWrapRollVisual
                            wrapId={questionFeedback.earnedWrap}
                            className="w-28 h-28"
                          />
                        </div>
                      </div>

                      {questionFeedback.wasGuaranteedRare && (
                        <div className="inline-block px-3 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-black uppercase tracking-wider">
                          5-Wrap Rare Guarantee Triggered!
                        </div>
                      )}

                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider">
                        <Sparkles className="w-3 h-3" />
                        <span>Gift Wrap Revealed!</span>
                      </div>

                      <h3 className="text-xl font-black text-[#0c2d57]">
                        {questionFeedback.message}
                      </h3>
                      <p className="text-xs font-semibold text-slate-700">
                        {
                          GIFT_WRAP_DEFS.find((w) => w.id === questionFeedback.earnedWrap)
                            ?.description
                        }
                      </p>
                    </div>
                  )
                ) : (
                  <div
                    className={`p-4 rounded-2xl border-2 space-y-1.5 ${
                      questionFeedback.correct
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-rose-50 border-rose-400'
                    }`}
                  >
                    {questionFeedback.correct ? (
                      <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                    ) : (
                      <XCircle className="w-9 h-9 text-rose-600 mx-auto" />
                    )}
                    <div className="text-base font-black text-[#0c2d57]">
                      {questionFeedback.message}
                    </div>
                    {questionFeedback.explanation && (
                      <p className="text-xs text-slate-700">{questionFeedback.explanation}</p>
                    )}
                  </div>
                )}

                {wrapRevealStage !== 'spinning' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={advanceToNextQuestion}
                      className="flex-1 py-3 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white font-black text-sm shadow-[0_4px_0_#0369a1] cursor-pointer"
                    >
                      {questionFeedback.earnedWrap ? 'Earn Another Wrap' : 'Next Question'}
                    </button>
                    {questionFeedback.earnedWrap && (
                      <button
                        type="button"
                        onClick={() => {
                          if (questionFeedback.earnedWrap) {
                            setSelectedWrapId(questionFeedback.earnedWrap);
                          }
                          advanceToNextQuestion();
                          setShowEarnModal(false);
                        }}
                        className="flex-1 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-sm shadow-[0_4px_0_#047857] cursor-pointer"
                      >
                        Equip & Hunt
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : !currentQuestion ? (
              <div className="p-6 text-center text-sm font-bold text-[#0369a1]">
                <HelpCircle className="w-8 h-8 mx-auto mb-2 text-[#0284c7]" />
                No questions loaded in this session yet.
              </div>
            ) : (
              <div className="space-y-3.5">
                {currentQuestion.type === 'listening' && (
                  <button
                    type="button"
                    onClick={() =>
                      speakTreasurePrompt(currentQuestion.audioText || currentQuestion.prompt, false)
                    }
                    className="w-full py-2.5 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Listen to Audio Clue</span>
                  </button>
                )}

                {currentQuestion.type === 'grammar-fix' && currentQuestion.incorrectSentence && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900">
                    Fix: "{currentQuestion.incorrectSentence}"
                  </div>
                )}

                <div className="text-base font-black text-[#0c2d57] leading-snug">
                  {currentQuestion.prompt}
                </div>

                {(currentQuestion.type === 'multiple-choice' ||
                  currentQuestion.type === 'true-false' ||
                  currentQuestion.type === 'image-id' ||
                  currentQuestion.type === 'listening') &&
                Array.isArray(currentQuestion.options) &&
                currentQuestion.options.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2">
                    {currentQuestion.options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={isCheckingAnswer}
                        onClick={() => handleSubmitWrapQuestion(opt)}
                        className="w-full text-left px-4 py-3 rounded-2xl bg-white hover:bg-sky-50 border-2 border-[#7dd3fc] hover:border-[#0284c7] text-sm font-extrabold text-[#0c2d57] shadow-xs transition cursor-pointer"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : currentQuestion.type === 'sentence-order' &&
                  Array.isArray(currentQuestion.words) ? (
                  <div className="space-y-2.5">
                    <div className="min-h-[48px] p-2.5 rounded-2xl bg-white border-2 border-[#7dd3fc] flex flex-wrap gap-1.5">
                      {selectedWords.length === 0 ? (
                        <span className="text-xs text-slate-400">Tap words in order...</span>
                      ) : (
                        selectedWords.map((w, i) => (
                          <button
                            key={`${w}-${i}`}
                            type="button"
                            onClick={() =>
                              setSelectedWords((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="px-2.5 py-1 rounded-xl bg-[#0284c7] text-white text-xs font-bold"
                          >
                            {w}
                          </button>
                        ))
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {currentQuestion.words.map((w, i) => (
                        <button
                          key={`${w}-${i}`}
                          type="button"
                          onClick={() => setSelectedWords((prev) => [...prev, w])}
                          className="px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0c2d57] text-xs font-bold"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={selectedWords.length === 0 || isCheckingAnswer}
                      onClick={() => handleSubmitWrapQuestion(selectedWords.join(' '))}
                      className="w-full py-3 rounded-2xl bg-emerald-500 text-white font-black text-sm disabled:opacity-50"
                    >
                      Check Answer
                    </button>
                  </div>
                ) : currentQuestion.type === 'vocab-match' &&
                  Array.isArray(currentQuestion.pairs) ? (
                  <div className="space-y-2.5">
                    {currentQuestion.pairs.map((pair) => (
                      <div
                        key={pair.term}
                        className="p-2.5 rounded-xl bg-white border border-sky-200 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-extrabold text-[#0c2d57]">{pair.term}</span>
                        <select
                          value={vocabMatches[pair.term] || ''}
                          onChange={(e) =>
                            setVocabMatches((prev) => ({ ...prev, [pair.term]: e.target.value }))
                          }
                          className="px-2 py-1.5 rounded-lg bg-sky-50 border border-sky-300 text-xs font-semibold text-[#0c2d57] max-w-[60%]"
                        >
                          <option value="">Choose match...</option>
                          {currentQuestion.pairs!.map((opt) => (
                            <option key={opt.definition} value={opt.definition}>
                              {opt.definition}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={isCheckingAnswer}
                      onClick={() => {
                        const encoded = currentQuestion.pairs!
                          .map((p) => `${p.term}:${vocabMatches[p.term] || ''}`)
                          .join('|');
                        handleSubmitWrapQuestion(encoded);
                      }}
                      className="w-full py-3 rounded-2xl bg-emerald-500 text-white font-black text-sm"
                    >
                      Submit Matches
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (textAnswer.trim()) handleSubmitWrapQuestion(textAnswer.trim());
                    }}
                    className="space-y-2.5"
                  >
                    <input
                      type="text"
                      value={textAnswer}
                      onChange={(e) => setTextAnswer(e.target.value)}
                      placeholder="Type your answer..."
                      className="w-full px-4 py-3 rounded-2xl bg-white border-2 border-[#7dd3fc] text-sm font-bold text-[#0c2d57] focus:outline-none focus:border-[#0284c7]"
                    />
                    <button
                      type="submit"
                      disabled={!textAnswer.trim() || isCheckingAnswer}
                      className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-sm disabled:opacity-50"
                    >
                      Submit Answer
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
