import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  CameraOff,
  CheckCircle2,
  Coins,
  Crosshair,
  Gift,
  HelpCircle,
  Play,
  Scan,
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
  resolveGiftToyDef,
  SharedGiftPresent,
  SharedGiftThrowEvent,
  splitStudioEmbeddedMedia,
  TREASURE_BOX_TOY_ID,
  TreasureBoxSurprise,
  TreasureQuestion,
  TreasureRoomPublicState,
} from '../utils/treasureGoTypes';
import { speakTreasurePrompt, treasureAudio } from '../utils/treasureGoAudio';
import {
  dispatchTreasureStudentAction,
  fetchTreasureGoApi,
} from '../utils/treasureGoTransport';
import { sendFastSameWifiAction } from '../utils/treasureGoLanBoost';
import {
  GiftHuntVfxCanvas,
  GiftHuntVfxHandle,
  triggerGiftHaptic,
} from './GiftHuntVfxCanvas';
import {
  adaptiveQuatFilter,
  ARAnchorProjection,
  clamp,
  computeEffectiveCameraFov,
  createFloorWorldAnchor,
  DEFAULT_FLOOR_HEIGHT_M,
  deviceOrientationToCameraQuat,
  EffectiveCameraFov,
  getCameraBasis,
  integrateGyroRotationRate,
  MultiScaleOpticalFlowTracker,
  predictRotationalFlowPixels,
  projectWorldAnchorToScreen,
  Quat,
  rotateVecByQuat,
  Vec3,
  WorldARAnchor,
  yawPitchToCameraQuat,
} from '../utils/giftHuntArEngine';
import { checkWebXRArSupport, GiftHuntWebXRController } from '../utils/giftHuntWebXR';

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
import realTreasureChestClosedImg from '../assets/images/real_treasure_chest_closed_1798002475658.jpg';
import realTreasureChestOpenImg from '../assets/images/real_treasure_chest_open_1798002477786.jpg';

type PublicQuestion = Omit<TreasureQuestion, 'correctAnswer' | 'acceptedAnswers'>;

type ThrowPhase = 'idle' | 'throwing' | 'missed' | 'wrapping' | 'wrapped-reward' | 'bounced';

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

const INITIAL_AR_PROJECTION: ARAnchorProjection = {
  screenX: 195,
  screenY: 430,
  leftPct: 50,
  topPct: 62,
  perspectiveScale: 1,
  gravityRollDeg: 0,
  shadowSquashY: 0.52,
  elevationDeg: 28,
  distanceMeters: 2.3,
  inView: false,
  edgeSide: null,
  edgeX: 195,
  edgeY: 350,
  arrowAngleDeg: 0,
  directionCue: '',
};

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
  /** Removes enclosed pure-white studio holes (e.g., bicycle wheels/frame, train windows, scooter gaps) */
  clearInteriorWhite?: boolean;
  /** Keeps tighter border threshold for white-shelled toys (e.g., gaming console) */
  strictWhite?: boolean;
}

const TOY_SPRITE_MAP: Record<string, SpriteRegionSpec> = {
  'teddy-bear': { src: toyTeddyBearImg, col: 0, row: 0, cols: 1, rows: 1 },
  robot: { src: toyRobotImg, col: 0, row: 0, cols: 1, rows: 1, clearInteriorWhite: true },
  'rc-car': { src: toyRcCarImg, col: 0, row: 0, cols: 1, rows: 1, clearInteriorWhite: true },
  'gaming-console': { src: toyGamingConsoleImg, col: 0, row: 0, cols: 1, rows: 1, strictWhite: true },
  'golden-teddy': { src: toyGoldenBearImg, col: 0, row: 0, cols: 1, rows: 1 },
  'magical-christmas-treasure': { src: toyChristmasBoxImg, col: 0, row: 0, cols: 1, rows: 1 },

  'toy-ball': { src: toysCommonSheetImg, col: 0, row: 0, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032 },
  'toy-car': { src: toysCommonSheetImg, col: 1, row: 0, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032 },
  dolls: { src: toysCommonSheetImg, col: 0, row: 1, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032, clearInteriorWhite: true },
  'train-set': { src: toysCommonSheetImg, col: 1, row: 1, cols: 2, rows: 2, insetX: 0.032, insetY: 0.032, clearInteriorWhite: true },

  dollhouse: { src: toysRareEpicSheetImg, col: 0, row: 0, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015, clearInteriorWhite: true },
  bicycle: { src: toysRareEpicSheetImg, col: 1, row: 0, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015, clearInteriorWhite: true },
  'electric-scooter': { src: toysRareEpicSheetImg, col: 0, row: 1, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015, clearInteriorWhite: true },
  'premium-lego': { src: toysRareEpicSheetImg, col: 1, row: 1, cols: 2, rows: 2, insetX: 0.015, insetY: 0.015, clearInteriorWhite: true },

  'luxury-gaming-pc': { src: toysLegendarySheetImg, col: 0, row: 0, cols: 2, rows: 1, insetX: 0.032, insetY: 0.015 },
  'giant-mystery-box': { src: toysLegendarySheetImg, col: 1, row: 0, cols: 2, rows: 1, insetX: 0.032, insetY: 0.015 },
  [TREASURE_BOX_TOY_ID]: { src: realTreasureChestClosedImg, col: 0, row: 0, cols: 1, rows: 1 },
};

const TREASURE_CHEST_OPEN_SPEC: SpriteRegionSpec = {
  src: realTreasureChestOpenImg,
  col: 0,
  row: 0,
  cols: 1,
  rows: 1,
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
  return `${spec.src}|${spec.col},${spec.row}/${spec.cols}x${spec.rows}|${spec.insetX || 0},${spec.insetY || 0}|${spec.clearInteriorWhite ? 'ih' : 'nh'}|${spec.strictWhite ? 'sw' : 'nw'}`;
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

        // Border flood-fill removes studio white + soft floor shadows cleanly
        const bgMinThreshold = spec.strictWhite ? 242 : 232;
        const bgChromaThreshold = spec.strictWhite ? 10 : 18;
        const isStudioBg = (idx: number) => {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          return minC >= bgMinThreshold && maxC - minC <= bgChromaThreshold;
        };

        const enqueue = (x: number, y: number) => {
          if (x < 0 || y < 0 || x >= w || y >= h) return;
          const pos = y * w + x;
          if (visited[pos]) return;
          if (!isStudioBg(pos * 4)) return;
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
          if (minC >= 246) {
            d[idx + 3] = 0;
          } else {
            const span = Math.max(1, 246 - bgMinThreshold);
            d[idx + 3] = Math.min(d[idx + 3], Math.round(((246 - minC) / span) * 95));
          }
          enqueue(px + 1, py);
          enqueue(px - 1, py);
          enqueue(px, py + 1);
          enqueue(px, py - 1);
        }

        // Interior studio-white hole cutout (e.g., inside bicycle wheels, frame gaps, scooter & train windows)
        // Preserves tiny (< 10px) metallic specular glints so shiny parts stay crisp!
        if (spec.clearInteriorWhite) {
          const holeVisited = new Uint8Array(w * h);
          const holeQueue = new Int32Array(w * h);
          const isPureInteriorWhite = (idx: number) => {
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];
            const minC = Math.min(r, g, b);
            const maxC = Math.max(r, g, b);
            return minC >= 242 && maxC - minC <= 11;
          };

          for (let startPos = 0; startPos < w * h; startPos++) {
            if (visited[startPos] || holeVisited[startPos]) continue;
            if (!isPureInteriorWhite(startPos * 4)) continue;

            let qHead = 0;
            let qTail = 0;
            holeVisited[startPos] = 1;
            holeQueue[qTail++] = startPos;

            while (qHead < qTail) {
              const cur = holeQueue[qHead++];
              const cx = cur % w;
              const cy = (cur - cx) / w;
              const neighbors = [
                cx > 0 ? cur - 1 : -1,
                cx < w - 1 ? cur + 1 : -1,
                cy > 0 ? cur - w : -1,
                cy < h - 1 ? cur + w : -1,
              ];
              for (let n = 0; n < 4; n++) {
                const nb = neighbors[n];
                if (nb < 0 || visited[nb] || holeVisited[nb]) continue;
                if (!isPureInteriorWhite(nb * 4)) continue;
                holeVisited[nb] = 1;
                holeQueue[qTail++] = nb;
              }
            }

            if (qTail >= 10) {
              for (let k = 0; k < qTail; k++) {
                const pos = holeQueue[k];
                const idx = pos * 4;
                const minC = Math.min(d[idx], d[idx + 1], d[idx + 2]);
                d[idx + 3] = minC >= 247 ? 0 : Math.min(d[idx + 3], Math.round(((247 - minC) / 6) * 70));
              }
            }
          }
        }

        // 2-Pass Anti-Halo Edge Defringe (strips harsh white JPEG fringe around tires, spokes & outlines)
        if (!spec.strictWhite) {
          for (let pass = 0; pass < 2; pass++) {
            const alphaSnap = new Uint8Array(w * h);
            for (let p = 0; p < w * h; p++) alphaSnap[p] = d[p * 4 + 3];
            const minEdgeLum = pass === 0 ? 182 : 212;
            const maxEdgeChroma = pass === 0 ? 28 : 20;

            for (let py = 1; py < h - 1; py++) {
              const row = py * w;
              for (let px = 1; px < w - 1; px++) {
                const pos = row + px;
                const curA = alphaSnap[pos];
                if (curA < 10) continue;

                // Check if adjacent to a transparent pixel
                let hasTransparentNeighbor = false;
                let opaqueR = 0;
                let opaqueG = 0;
                let opaqueB = 0;
                let opaqueCount = 0;

                for (let oy = -1; oy <= 1; oy++) {
                  const nRow = (py + oy) * w;
                  for (let ox = -1; ox <= 1; ox++) {
                    if (ox === 0 && oy === 0) continue;
                    const nPos = nRow + px + ox;
                    const nA = alphaSnap[nPos];
                    if (nA < 48) {
                      hasTransparentNeighbor = true;
                    } else if (nA >= 235) {
                      const nIdx = nPos * 4;
                      const nMin = Math.min(d[nIdx], d[nIdx + 1], d[nIdx + 2]);
                      if (nMin < 215) {
                        opaqueR += d[nIdx];
                        opaqueG += d[nIdx + 1];
                        opaqueB += d[nIdx + 2];
                        opaqueCount++;
                      }
                    }
                  }
                }

                if (!hasTransparentNeighbor) continue;
                const idx = pos * 4;
                const r = d[idx];
                const g = d[idx + 1];
                const b = d[idx + 2];
                const minC = Math.min(r, g, b);
                const maxC = Math.max(r, g, b);

                if (minC >= minEdgeLum && maxC - minC <= maxEdgeChroma) {
                  const fade = clamp((246 - minC) / Math.max(1, 246 - minEdgeLum), 0, 1);
                  d[idx + 3] = Math.round(curA * fade * (pass === 0 ? 0.62 : 0.72));
                  // Decontaminate white background bleed toward adjacent solid toy color
                  if (opaqueCount > 0) {
                    const avgR = opaqueR / opaqueCount;
                    const avgG = opaqueG / opaqueCount;
                    const avgB = opaqueB / opaqueCount;
                    d[idx] = Math.round(r * 0.35 + avgR * 0.65);
                    d[idx + 1] = Math.round(g * 0.35 + avgG * 0.65);
                    d[idx + 2] = Math.round(b * 0.35 + avgB * 0.65);
                  }
                }
              }
            }
          }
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
const ToySpriteVisual: React.FC<{
  toy: GiftToyDefinition;
  sizeClass?: string;
  animatePop?: boolean;
}> = ({ toy, sizeClass = 'w-48 h-48', animatePop = false }) => {
  const spec = TOY_SPRITE_MAP[toy.id] || TOY_SPRITE_MAP['teddy-bear'];
  const cutout = useTransparentSpriteRegion(spec);

  if (!cutout) {
    return (
      <div className={`${sizeClass} flex items-center justify-center`}>
        <div
          className="w-20 h-20 rounded-full flex items-center justify-center border-2 border-white/70 backdrop-blur-xs animate-pulse"
          style={{
            background: `radial-gradient(circle, ${toy.ringHex}66 0%, rgba(12,45,87,0.22) 75%)`,
            boxShadow: `0 0 28px ${toy.ringHex}88`,
          }}
        >
          <Sparkles className="w-9 h-9 text-amber-200 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <img
      src={cutout}
      alt={toy.name}
      draggable={false}
      referrerPolicy="no-referrer"
      style={
        animatePop
          ? { animation: 'giftFloorPopIn 0.56s cubic-bezier(0.16, 1, 0.3, 1) forwards' }
          : undefined
      }
      className={`${sizeClass} object-contain select-none pointer-events-none drop-shadow-[0_14px_18px_rgba(0,0,0,0.44)]`}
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

  // 6DoF WORLD TRACKING, AR ANCHORING & GIMBAL STABILIZATION REFS
  const cameraQuatRef = useRef<Quat>(yawPitchToCameraQuat(0, -16));
  const virtualYawRef = useRef<number>(0);
  const virtualPitchRef = useRef<number>(-16);
  const sensorActiveRef = useRef<boolean>(false);
  const sensorInitRef = useRef<boolean>(false);
  const cameraPosRef = useRef<Vec3>({ x: 0, y: 0, z: 0 });
  const cameraVelRef = useRef<Vec3>({ x: 0, y: 0, z: 0 });
  const anchorRef = useRef<WorldARAnchor | null>(null);
  const anchoredPresentIdRef = useRef<string | null>(null);
  const opticalFlowTrackerRef = useRef<MultiScaleOpticalFlowTracker | null>(null);
  const prevFlowQuatRef = useRef<Quat | null>(null);
  const lastGyroRateMagRef = useRef<number>(0);
  const lastMotionTsRef = useRef<number>(0);
  const bgPanStartRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  // Native WebXR 6DoF AR state
  const webXrControllerRef = useRef<GiftHuntWebXRController | null>(null);
  const webXrActiveRef = useRef<boolean>(false);
  const webXrFovRef = useRef<EffectiveCameraFov | null>(null);
  const webXrHitFloorRef = useRef<Vec3 | null>(null);
  const [webXrSupported, setWebXrSupported] = useState<boolean>(false);
  const [webXrActive, setWebXrActive] = useState<boolean>(false);
  const [anchorRenderKey, setAnchorRenderKey] = useState<number>(0);

  // Direct 60fps compositor DOM refs (eliminates per-frame React re-render lag)
  const presentDomRef = useRef<HTMLDivElement | null>(null);
  const edgeArrowDomRef = useRef<HTMLDivElement | null>(null);
  const edgeChevronDomRef = useRef<HTMLDivElement | null>(null);

  // Always-fresh present ref so the 1x-mounted orientation listener never resets on room updates
  const sharedGiftPresentRef = useRef<SharedGiftPresent | null>(sharedGiftPresent);
  sharedGiftPresentRef.current = sharedGiftPresent;

  // Automatic silent motion permission tracking (no manual Enable Motion button)
  const needsMotionUnlockRef = useRef<boolean>(
    typeof window !== 'undefined' &&
      typeof (window as unknown as { DeviceOrientationEvent?: { requestPermission?: unknown } })
        .DeviceOrientationEvent?.requestPermission === 'function'
  );
  const anchorProjectionRef = useRef<ARAnchorProjection>(INITIAL_AR_PROJECTION);
  const [presentInView, setPresentInView] = useState<boolean>(false);
  const [offScreenCue, setOffScreenCue] = useState<{
    side: ARAnchorProjection['edgeSide'];
    cue: string;
  }>({ side: null, cue: '' });
  const [hasSeenActivePresent, setHasSeenActivePresent] = useState<boolean>(false);
  const hasSeenActivePresentRef = useRef<boolean>(false);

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

  // MODALS: WRAP BAG (Bottom-Left) + FULLSCREEN QUESTIONS (Bottom-Right)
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

  // LOCAL SKILL-BASED THROW ANIMATION & HORIZONTAL-ONLY AIM STATE
  const [throwPhase, setThrowPhase] = useState<ThrowPhase>('idle');
  const [isSwipeAiming, setIsSwipeAiming] = useState<boolean>(false);
  const [rollOffsetX, setRollOffsetX] = useState<number>(0);
  const rollOffsetXRef = useRef<number>(0);
  const [rollAimTiltDeg, setRollAimTiltDeg] = useState<number>(0);
  const [presentHitPulse, setPresentHitPulse] = useState<boolean>(false);
  const [localWrapHits, setLocalWrapHits] = useState<number>(0);
  const [stageMotion, setStageMotion] = useState<{ x: number; y: number; scale: number }>({
    x: 0,
    y: 0,
    scale: 1,
  });
  const [throwArcVars, setThrowArcVars] = useState<{
    startX: number;
    dx: number;
    dy: number;
    peakLift: number;
    endScale: number;
    spinDeg: number;
    missDriftX: number;
  }>({
    startX: 0,
    dx: 0,
    dy: -250,
    peakLift: -92,
    endScale: 0.48,
    spinDeg: -680,
    missDriftX: 48,
  });
  const [hudToast, setHudToast] = useState<string | null>(null);
  const [lastCatchReward, setLastCatchReward] = useState<{
    toyName: string;
    coinsEarned: number;
    wrapName: string;
    rarityLabel: string;
    isTreasureBox?: boolean;
    surprise?: TreasureBoxSurprise;
  } | null>(null);

  // REMOTE PLAYER SYNCED THROW ANIMATION STATE (SEEN BY ALL OTHER PLAYERS!)
  const [remoteThrowAnim, setRemoteThrowAnim] = useState<ActiveRemoteThrowVisual | null>(null);
  const seenThrowIdsRef = useRef<Set<string>>(new Set());
  const remoteAnimTimersRef = useRef<number[]>([]);
  const prevPresentIdRef = useRef<string | null>(null);
  const prevPresentStatusRef = useRef<'active' | 'wrapping' | 'caught' | null>(null);
  const pendingCatchMetaRef = useRef<{
    presentId: string;
    toyName: string;
    rarityLabel: string;
    rarity: GiftToyDefinition['rarity'];
    wrapName: string;
    coinsEarned: number;
  } | null>(null);
  const finalizedCatchIdsRef = useRef<Set<string>>(new Set());
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    startOffsetX: number;
    t: number;
  } | null>(null);
  const pointerSamplesRef = useRef<Array<{ x: number; y: number; t: number }>>([]);
  const didSwipeThrowRef = useRef<boolean>(false);
  const throwTimerIdsRef = useRef<number[]>([]);
  const revealTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const vfxRef = useRef<GiftHuntVfxHandle | null>(null);
  const quizVfxRef = useRef<GiftHuntVfxHandle | null>(null);
  const bloomedPresentIdRef = useRef<string | null>(null);

  const wrappedGiftBoxCutout = useTransparentSpriteRegion(
    TOY_SPRITE_MAP['magical-christmas-treasure']
  );
  const openTreasureChestCutout = useTransparentSpriteRegion(TREASURE_CHEST_OPEN_SPEC);

  // Resolve active toy definition from authoritative shared server present
  const activeToyDef = useMemo<GiftToyDefinition | null>(() => {
    if (!sharedGiftPresent) return null;
    return resolveGiftToyDef(sharedGiftPresent.toyId, sharedGiftPresent.isTreasureBox);
  }, [sharedGiftPresent]);

  const showTemporaryToast = useCallback((msg: string, durationMs = 2600) => {
    setHudToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setHudToast(null), durationMs);
  }, []);

  const getPresentStageCoords = useCallback(() => {
    const rect = stageRef.current?.getBoundingClientRect();
    const stageW = rect?.width || 390;
    const stageH = rect?.height || 700;
    const proj = anchorProjectionRef.current;
    return {
      x: (proj.leftPct / 100) * stageW,
      y: (proj.topPct / 100) * stageH,
      scale: proj.perspectiveScale,
      stageW,
      stageH,
      inView: proj.inView,
    };
  }, []);

  useEffect(() => {
    return () => {
      throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
      remoteAnimTimersRef.current.forEach((id) => window.clearTimeout(id));
      revealTimersRef.current.forEach((id) => window.clearTimeout(id));
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // ============================================================================
  // ANCHOR NEWLY SPAWNED PRESENT ON THE ROOM FLOOR (FIXED IN 3D WORLD SPACE!)
  // ============================================================================
  const createFloorAnchorForPresent = useCallback((present: SharedGiftPresent) => {
    // Reset residual 6DoF velocity (and local VIO camera origin) so drift never accumulates across rounds
    cameraVelRef.current = { x: 0, y: 0, z: 0 };
    if (!webXrActiveRef.current) {
      cameraPosRef.current = { x: 0, y: 0, z: 0 };
    }

    const floorY = webXrActiveRef.current ? 0 : DEFAULT_FLOOR_HEIGHT_M;
    const hitPos = webXrActiveRef.current ? webXrHitFloorRef.current : null;

    const anchor = createFloorWorldAnchor(
      present.id,
      cameraPosRef.current,
      cameraQuatRef.current,
      floorY,
      hitPos
    );
    anchorRef.current = anchor;
    anchoredPresentIdRef.current = present.id;
    setAnchorRenderKey((k) => k + 1);

    // If native WebXR 6DoF session is running, attach a persistent hardware XRAnchor
    if (webXrActiveRef.current && webXrControllerRef.current) {
      webXrControllerRef.current.requestAnchorPlacement(anchor.position);
    }
  }, []);

  const handleRecenterAnchor = useCallback(() => {
    const active = sharedGiftPresentRef.current;
    if (!active) return;
    createFloorAnchorForPresent(active);
  }, [createFloorAnchorForPresent]);

  // ============================================================================
  // REACT TO SHARED PRESENT SPAWN / DISAPPEARANCE FROM SERVER
  // ============================================================================
  useEffect(() => {
    const nextId = sharedGiftPresent?.id || null;
    const prevId = prevPresentIdRef.current;
    const prevStatus = prevPresentStatusRef.current;

    if (sharedGiftPresent && typeof sharedGiftPresent.wrapHits === 'number') {
      setLocalWrapHits(sharedGiftPresent.wrapHits);
    }

    if (nextId && nextId !== prevId && sharedGiftPresent) {
      const toyDef = resolveGiftToyDef(sharedGiftPresent.toyId, sharedGiftPresent.isTreasureBox);
      if (sharedGiftPresent.isTreasureBox) {
        treasureAudio.playTreasureBoxSpawn();
      } else {
        treasureAudio.playGiftSpawn(toyDef.rarity || 'common');
      }
      walkedMetersRef.current = 0;
      hasSeenActivePresentRef.current = false;
      setHasSeenActivePresent(false);
      bloomedPresentIdRef.current = null;
      setLocalWrapHits(sharedGiftPresent.wrapHits || 0);
      setPresentHitPulse(false);
      rollOffsetXRef.current = 0;
      setRollOffsetX(0);
      createFloorAnchorForPresent(sharedGiftPresent);

      if (throwPhase !== 'wrapped-reward') {
        setThrowPhase('idle');
      }

      // Auto-select best available wrap seamlessly (Golden/Magic preferred for Epic/Legendary, otherwise any available basic wrap)
      if (toyDef) {
        setWrapInventory((inv) => {
          if (toyDef.requiresExpensiveWrap) {
            if (inv.golden > 0) setSelectedWrapId('golden');
            else if (inv.magic > 0) setSelectedWrapId('magic');
            else {
              setSelectedWrapId((curr) => {
                if (inv[curr] > 0) return curr;
                const avail = GIFT_WRAP_DEFS.find((w) => inv[w.id] > 0);
                return avail ? avail.id : curr;
              });
            }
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
    } else if (nextId && sharedGiftPresent) {
      // Contested STEAL detection: if we were wrapping and another player stole it, unlock immediately so we can steal it back!
      if (
        sharedGiftPresent.status === 'wrapping' &&
        sharedGiftPresent.wrappingByPlayerId &&
        sharedGiftPresent.wrappingByPlayerId !== playerId &&
        throwPhase === 'wrapping'
      ) {
        throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
        throwTimerIdsRef.current = [];
        pendingCatchMetaRef.current = null;
        setThrowPhase('idle');
        setStageMotion({ x: 0, y: 0, scale: 1 });
        rollOffsetXRef.current = 0;
        setRollOffsetX(0);
        showTemporaryToast(`Stolen by ${sharedGiftPresent.wrappingByPlayerName || 'a player'}!`, 1800);
      }

      // Authoritative catch finalization -> open reward celebration cleanly ONCE when WE win the wrap/steal!
      if (
        sharedGiftPresent.status === 'caught' &&
        sharedGiftPresent.caughtByPlayerId === playerId &&
        !finalizedCatchIdsRef.current.has(sharedGiftPresent.id)
      ) {
        finalizedCatchIdsRef.current.add(sharedGiftPresent.id);
        throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
        throwTimerIdsRef.current = [];
        const toyDef = resolveGiftToyDef(
          sharedGiftPresent.toyId,
          sharedGiftPresent.isTreasureBox
        );
        const wrapDef =
          GIFT_WRAP_DEFS.find((w) => w.id === sharedGiftPresent.caughtWithWrapId) ||
          GIFT_WRAP_DEFS.find((w) => w.id === selectedWrapId) ||
          GIFT_WRAP_DEFS[2];
        const meta =
          pendingCatchMetaRef.current?.presentId === sharedGiftPresent.id
            ? pendingCatchMetaRef.current
            : null;
        pendingCatchMetaRef.current = null;
        const isChest = Boolean(sharedGiftPresent.isTreasureBox);
        const chestSurprise = sharedGiftPresent.treasureBoxSurprise;

        setLastCatchReward({
          toyName: meta?.toyName || toyDef.name,
          coinsEarned: isChest
            ? chestSurprise?.coinsDelta ?? 0
            : meta?.coinsEarned ?? sharedGiftPresent.coinValue,
          wrapName: meta?.wrapName || wrapDef.name,
          rarityLabel: meta?.rarityLabel || toyDef.rarityLabel,
          isTreasureBox: isChest,
          surprise: chestSurprise,
        });
        setThrowPhase('wrapped-reward');
        setStageMotion({ x: 0, y: 0, scale: 1 });
        rollOffsetXRef.current = 0;
        setRollOffsetX(0);
        if (isChest) {
          treasureAudio.playTreasureBoxOpen();
        } else {
          treasureAudio.playGiftCatchCelebration(toyDef.rarity);
        }
        triggerGiftHaptic(
          isChest || toyDef.rarity === 'legendary' || toyDef.rarity === 'epic'
            ? [28, 45, 38, 45, 50]
            : [25, 45, 35]
        );
        const stageRect = stageRef.current?.getBoundingClientRect();
        const cx = (stageRect?.width || 390) * 0.5;
        const cy = (stageRect?.height || 700) * 0.42;
        vfxRef.current?.emitCatchConfetti(cx, cy, isChest ? 'legendary' : toyDef.rarity);
        if (isChest || toyDef.rarity === 'epic' || toyDef.rarity === 'legendary') {
          const tWave2 = window.setTimeout(() => {
            vfxRef.current?.emitCatchConfetti(cx, cy - 28, isChest ? 'legendary' : toyDef.rarity);
          }, 340);
          throwTimerIdsRef.current.push(tWave2);
        }
      } else if (
        sharedGiftPresent.status === 'caught' &&
        sharedGiftPresent.caughtByPlayerId !== playerId &&
        throwPhase === 'wrapping'
      ) {
        throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
        throwTimerIdsRef.current = [];
        pendingCatchMetaRef.current = null;
        setThrowPhase('idle');
        setStageMotion({ x: 0, y: 0, scale: 1 });
      }
    } else if (!nextId) {
      anchorRef.current = null;
      anchoredPresentIdRef.current = null;
      webXrControllerRef.current?.clearAnchor();
      bloomedPresentIdRef.current = null;
      hasSeenActivePresentRef.current = false;
      setHasSeenActivePresent(false);
      setPresentInView(false);
      setOffScreenCue({ side: null, cue: '' });
      setLocalWrapHits(0);
      setPresentHitPulse(false);
      if (prevId && (prevStatus === 'active' || prevStatus === 'wrapping') && throwPhase !== 'wrapped-reward') {
        setThrowPhase('idle');
      }
    }

    prevPresentIdRef.current = nextId;
    prevPresentStatusRef.current = sharedGiftPresent?.status || null;
  }, [createFloorAnchorForPresent, playerId, selectedWrapId, sharedGiftPresent, showTemporaryToast, throwPhase]);

  // Floor sparkle bloom on first sight + gentle ambient glints while toy waits on the floor
  useEffect(() => {
    if (!sharedGiftPresent || !activeToyDef || sharedGiftPresent.status === 'caught') return;
    if (!presentInView || throwPhase !== 'idle') return;

    if (bloomedPresentIdRef.current !== sharedGiftPresent.id) {
      bloomedPresentIdRef.current = sharedGiftPresent.id;
      const { x, y, scale } = getPresentStageCoords();
      vfxRef.current?.emitSpawnBloom(x, y, activeToyDef.ringHex, scale);
    }

    const intervalId = window.setInterval(() => {
      const { x, y, scale, inView } = getPresentStageCoords();
      if (inView) {
        vfxRef.current?.emitAmbientSparkle(x, y, activeToyDef.ringHex, scale);
      }
    }, 680);

    return () => window.clearInterval(intervalId);
  }, [activeToyDef, getPresentStageCoords, presentInView, sharedGiftPresent, throwPhase]);

  // ============================================================================
  // PLAY LIVE REMOTE PLAYER THROW ANIMATIONS ON THE SHARED PRESENT!
  // ============================================================================
  const triggerRemoteThrowAnimation = useCallback(
    (ev: SharedGiftThrowEvent) => {
      if (!ev || !ev.throwId) return;
      if (ev.playerId === playerId) {
        seenThrowIdsRef.current.add(ev.throwId);
        return;
      }
      if (seenThrowIdsRef.current.has(ev.throwId)) return;
      seenThrowIdsRef.current.add(ev.throwId);

      // Ignore stale events older than 4.5 seconds
      if (Date.now() - ev.createdAt > 4500) return;

      remoteAnimTimersRef.current.forEach((id) => window.clearTimeout(id));
      remoteAnimTimersRef.current = [];

      const fromSide: 'left' | 'right' =
        ev.throwId.charCodeAt(ev.throwId.length - 1) % 2 === 0 ? 'left' : 'right';
      const wDef = GIFT_WRAP_DEFS.find((w) => w.id === ev.wrapId) || GIFT_WRAP_DEFS[2];
      const isRare = wDef.tier === 'expensive';
      setRemoteThrowAnim({ event: ev, phase: 'flying', fromSide });
      treasureAudio.playGiftThrowWhoosh(0.88);

      const startCoords = getPresentStageCoords();
      if (startCoords.inView) {
        const remoteStartX = fromSide === 'left' ? startCoords.x - 165 : startCoords.x + 165;
        const remoteStartY = startCoords.y + 130;
        vfxRef.current?.emitThrowArcTrail(
          remoteStartX,
          remoteStartY,
          startCoords.x,
          startCoords.y,
          -65,
          wDef.accentHex,
          410
        );
      }

      const tImpact = window.setTimeout(() => {
        setRemoteThrowAnim({ event: ev, phase: 'impact', fromSide });
        const coords = getPresentStageCoords();
        if (ev.outcome === 'stolen') {
          treasureAudio.playGiftSteal();
          setPresentHitPulse(true);
          if (coords.inView) {
            vfxRef.current?.emitImpactBurst(coords.x, coords.y, wDef.accentHex, coords.scale, true);
            vfxRef.current?.emitWrapSwirl(coords.x, coords.y, wDef.accentHex, coords.scale);
          }
          triggerGiftHaptic([22, 35, 28]);
          const tEndPulse = window.setTimeout(() => setPresentHitPulse(false), 480);
          remoteAnimTimersRef.current.push(tEndPulse);
        } else if (ev.outcome === 'wrapping') {
          treasureAudio.playGiftHitImpact(isRare);
          treasureAudio.playGiftWrappingSwirl(isRare);
          if (coords.inView) {
            vfxRef.current?.emitImpactBurst(coords.x, coords.y, wDef.accentHex, coords.scale, isRare);
            vfxRef.current?.emitWrapSwirl(coords.x, coords.y, wDef.accentHex, coords.scale);
          }
        } else if (ev.outcome === 'hit') {
          treasureAudio.playGiftHitImpact(false);
          setPresentHitPulse(true);
          if (typeof ev.wrapHits === 'number') {
            setLocalWrapHits(ev.wrapHits);
          }
          if (coords.inView) {
            vfxRef.current?.emitPartialWrapHit(coords.x, coords.y, wDef.accentHex, coords.scale);
          }
          const tEndPulse = window.setTimeout(() => setPresentHitPulse(false), 460);
          remoteAnimTimersRef.current.push(tEndPulse);
        } else {
          treasureAudio.playGiftShieldBounce();
          if (coords.inView) {
            vfxRef.current?.emitBounceSparks(coords.x, coords.y);
          }
        }
      }, 360);

      if (ev.outcome === 'wrapping' || ev.outcome === 'stolen') {
        const tClear = window.setTimeout(() => {
          setRemoteThrowAnim(null);
        }, 2200);
        remoteAnimTimersRef.current.push(tImpact, tClear);
      } else {
        const tClear = window.setTimeout(() => {
          setRemoteThrowAnim(null);
        }, ev.outcome === 'hit' ? 1100 : 1500);
        remoteAnimTimersRef.current.push(tImpact, tClear);
      }
    },
    [getPresentStageCoords, playerId]
  );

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
  // NATIVE WEBXR 6DoF AR PROBE & SESSION TOGGLE (Android / WebXR Browsers)
  // ============================================================================
  useEffect(() => {
    let mounted = true;
    checkWebXRArSupport().then((supported) => {
      if (mounted) setWebXrSupported(supported);
    });
    return () => {
      mounted = false;
      if (webXrControllerRef.current) {
        void webXrControllerRef.current.stop();
        webXrControllerRef.current = null;
      }
      webXrActiveRef.current = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    opticalFlowTrackerRef.current?.reset();
    prevFlowQuatRef.current = null;
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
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
  }, []);

  const toggleWebXRSession = useCallback(async () => {
    if (webXrActiveRef.current && webXrControllerRef.current) {
      await webXrControllerRef.current.stop();
      webXrActiveRef.current = false;
      webXrFovRef.current = null;
      webXrHitFloorRef.current = null;
      setWebXrActive(false);
      void startCamera();
      return;
    }

    const root = stageRef.current;
    if (!root) return;

    // Release getUserMedia camera before requesting WebXR immersive-ar camera stream
    stopCamera();
    if (!webXrControllerRef.current) {
      webXrControllerRef.current = new GiftHuntWebXRController();
    }

    const started = await webXrControllerRef.current.start(root, {
      onFramePose: (xrPose) => {
        cameraPosRef.current = xrPose.cameraPos;
        cameraQuatRef.current = xrPose.cameraQuat;
        webXrFovRef.current = xrPose.fov;
        webXrHitFloorRef.current = xrPose.hitFloorPos;

        // Keep world anchor strictly pinned to the hardware XRAnchor pose when available
        if (xrPose.anchorWorldPos && anchorRef.current) {
          anchorRef.current.position = xrPose.anchorWorldPos;
          anchorRef.current.floorHeight = xrPose.anchorWorldPos.y;
          anchorRef.current.source = 'webxr-hit';
        }
      },
      onSessionEnded: () => {
        webXrActiveRef.current = false;
        webXrFovRef.current = null;
        webXrHitFloorRef.current = null;
        setWebXrActive(false);
        void startCamera();
      },
    });

    if (started) {
      webXrActiveRef.current = true;
      setWebXrActive(true);
      if (sharedGiftPresentRef.current) {
        createFloorAnchorForPresent(sharedGiftPresentRef.current);
      }
    } else {
      void startCamera();
    }
  }, [createFloorAnchorForPresent, startCamera, stopCamera]);

  // ============================================================================
  // PERSISTENT 1x MOUNTED GIMBAL-LOCK-FREE GYROSCOPE & ZUPT 6DoF SENSOR ENGINE
  // Never unmounts on room updates -> eliminates Android frame-reset teleports!
  // ============================================================================
  const requestMotionPermissionsIfNeeded = useCallback(async () => {
    let grantedAny = false;
    try {
      const orientEvt = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof orientEvt?.requestPermission === 'function') {
        const res = await orientEvt.requestPermission().catch(() => 'denied');
        if (res === 'granted') {
          grantedAny = true;
          needsMotionUnlockRef.current = false;
        }
      } else {
        needsMotionUnlockRef.current = false;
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
    return grantedAny;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Lock onto ONE consistent orientation frame for the entire session (prefer relative gyro to avoid indoor compass distortion)
    let lockedFrame: 'relative' | 'absolute' | null = null;
    let relativeEventsSeen = 0;

    const getScreenOrientDeg = (): number => {
      if (typeof window.screen?.orientation?.angle === 'number') {
        return window.screen.orientation.angle;
      }
      const legacy = (window as unknown as { orientation?: number }).orientation;
      return typeof legacy === 'number' ? legacy : 0;
    };

    const processOrientation = (ev: DeviceOrientationEvent, fromAbsoluteEvent: boolean) => {
      if (webXrActiveRef.current) return;
      if (
        typeof ev.alpha !== 'number' ||
        typeof ev.beta !== 'number' ||
        typeof ev.gamma !== 'number' ||
        Number.isNaN(ev.alpha) ||
        Number.isNaN(ev.beta) ||
        Number.isNaN(ev.gamma)
      ) {
        return;
      }

      // Prefer pure relative gyroscope orientation indoors (no metal-desk magnetometer wobble!).
      // Only fall back to absolute event if no relative deviceorientation event arrives.
      if (!fromAbsoluteEvent) {
        relativeEventsSeen++;
        if (!lockedFrame) lockedFrame = 'relative';
        if (lockedFrame !== 'relative') return;
      } else {
        if (lockedFrame === 'relative' || relativeEventsSeen > 0) return;
        lockedFrame = 'absolute';
      }

      const targetQuat = deviceOrientationToCameraQuat(
        ev.alpha,
        ev.beta,
        ev.gamma,
        getScreenOrientDeg()
      );

      sensorActiveRef.current = true;
      needsMotionUnlockRef.current = false;

      if (!sensorInitRef.current) {
        sensorInitRef.current = true;
        cameraQuatRef.current = targetQuat;
        prevFlowQuatRef.current = targetQuat;
        // Re-anchor cleanly on first real gyro sample so the present starts firmly on the floor ahead
        const currentPresent = sharedGiftPresentRef.current;
        if (currentPresent) {
          createFloorAnchorForPresent(currentPresent);
        }
      } else {
        cameraQuatRef.current = adaptiveQuatFilter(cameraQuatRef.current, targetQuat);
      }
    };

    const processGyroAndZuptMotion = (ev: DeviceMotionEvent) => {
      if (webXrActiveRef.current) return;
      const now = performance.now();
      const dtSec = lastMotionTsRef.current > 0 ? (now - lastMotionTsRef.current) / 1000 : 0;
      lastMotionTsRef.current = now;

      // 1. Track angular velocity magnitude + smooth inter-frame gyro prediction
      const rr = ev.rotationRate;
      if (rr && typeof rr.alpha === 'number' && typeof rr.beta === 'number' && typeof rr.gamma === 'number') {
        const rateMag = Math.hypot(rr.alpha || 0, rr.beta || 0, rr.gamma || 0);
        lastGyroRateMagRef.current = rateMag;
        if (sensorActiveRef.current && dtSec > 0.002 && dtSec < 0.06 && rateMag > 1.2) {
          // Micro-step prediction between DeviceOrientation callbacks for silky 60fps gimbal response
          cameraQuatRef.current = integrateGyroRotationRate(
            cameraQuatRef.current,
            (rr.alpha || 0) * 0.25,
            (rr.beta || 0) * 0.25,
            (rr.gamma || 0) * 0.25,
            dtSec,
            getScreenOrientDeg()
          );
        }
      }

      // 2. ZUPT-gated gravity-free linear acceleration -> gentle 6DoF world translation
      const lin = ev.acceleration;
      if (
        lin &&
        sensorActiveRef.current &&
        anchorRef.current &&
        dtSec > 0.004 &&
        dtSec < 0.08
      ) {
        const ax = lin.x || 0;
        const ay = lin.y || 0;
        const az = lin.z || 0;
        const linMag = Math.hypot(ax, ay, az);

        // Zero-Velocity Update (ZUPT): ignore small noise or fast hand rotations (prevents tilt drift!)
        if (linMag > 0.45 && linMag < 8.5 && lastGyroRateMagRef.current < 42) {
          // Device frame linear accel -> world frame
          const worldAcc = rotateVecByQuat({ x: ax, y: ay, z: az }, cameraQuatRef.current);
          cameraVelRef.current.x = clamp(cameraVelRef.current.x + worldAcc.x * dtSec * 0.22, -0.65, 0.65);
          cameraVelRef.current.z = clamp(cameraVelRef.current.z + worldAcc.z * dtSec * 0.22, -0.65, 0.65);
        } else {
          // Strong exponential damping toward exact zero velocity when stationary
          const damp = Math.exp(-9.5 * dtSec);
          cameraVelRef.current.x *= damp;
          cameraVelRef.current.y *= damp;
          cameraVelRef.current.z *= damp;
          if (Math.hypot(cameraVelRef.current.x, cameraVelRef.current.z) < 0.012) {
            cameraVelRef.current.x = 0;
            cameraVelRef.current.y = 0;
            cameraVelRef.current.z = 0;
          }
        }

        if (Math.hypot(cameraVelRef.current.x, cameraVelRef.current.z) > 0.015) {
          const nextX = cameraPosRef.current.x + cameraVelRef.current.x * dtSec;
          const nextZ = cameraPosRef.current.z + cameraVelRef.current.z * dtSec;
          const anchorPos = anchorRef.current.position;
          const nextDist = Math.hypot(anchorPos.x - nextX, anchorPos.z - nextZ);
          if (nextDist >= 0.85 && nextDist <= 4.8) {
            cameraPosRef.current.x = nextX;
            cameraPosRef.current.z = nextZ;
          }
        }
      }
    };

    const onRel = (ev: DeviceOrientationEvent) => processOrientation(ev, false);
    const onAbs = (ev: Event) => processOrientation(ev as DeviceOrientationEvent, true);

    window.addEventListener('deviceorientation', onRel, true);
    window.addEventListener('deviceorientationabsolute', onAbs, true);
    window.addEventListener('devicemotion', processGyroAndZuptMotion, true);
    return () => {
      window.removeEventListener('deviceorientation', onRel, true);
      window.removeEventListener('deviceorientationabsolute', onAbs, true);
      window.removeEventListener('devicemotion', processGyroAndZuptMotion, true);
    };
  }, [createFloorAnchorForPresent]);

  // ============================================================================
  // 60FPS 6DoF VIO OPTICAL-FLOW + DIRECT GPU-COMPOSITED FLOOR PROJECTION LOOP
  // Pins present rigidly to physical room spot with gravity-aligned gimbal roll!
  // ============================================================================
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;
    let lastFlowTs = 0;
    let lastUiInView = false;
    let lastEdgeSide: ARAnchorProjection['edgeSide'] = null;
    let lastEdgeCue = '';

    if (!opticalFlowTrackerRef.current) {
      opticalFlowTrackerRef.current = new MultiScaleOpticalFlowTracker();
    }

    const tick = (ts: number) => {
      const stageRect = stageRef.current?.getBoundingClientRect();
      const stageW = stageRect?.width || 390;
      const stageH = stageRect?.height || 700;
      const video = videoRef.current;
      const videoW = video?.videoWidth || 0;
      const videoH = video?.videoHeight || 0;

      const effFov =
        webXrActiveRef.current && webXrFovRef.current
          ? webXrFovRef.current
          : computeEffectiveCameraFov(stageW, stageH, videoW, videoH);

      // Run 2-stage coarse-to-fine optical flow (~28fps) when live camera is active outside WebXR
      if (cameraActive && !webXrActiveRef.current && ts - lastFlowTs >= 36) {
        lastFlowTs = ts;
        const flow = opticalFlowTrackerRef.current?.processVideoFrame(video);

        if (flow && flow.valid) {
          if (!sensorActiveRef.current) {
            // VISUAL-LOCK FALLBACK (Desktop webcams, iframes, iOS before motion unlock):
            // Both horizontal AND vertical signs match camera basis:
            //   Pan right -> scene pixels shift left (dx < 0) -> yaw decreases -> anchor moves left
            //   Tilt up   -> scene pixels shift down (dy > 0) -> pitch increases -> anchor moves down
            const degPerPxH = effFov.hFovDeg / flow.fineWidth;
            const degPerPxV = effFov.vFovDeg / flow.fineHeight;
            virtualYawRef.current = (virtualYawRef.current + flow.flowDxFine * degPerPxH + 360) % 360;
            virtualPitchRef.current = clamp(
              virtualPitchRef.current + flow.flowDyFine * degPerPxV,
              -78,
              72
            );
            cameraQuatRef.current = yawPitchToCameraQuat(
              virtualYawRef.current,
              virtualPitchRef.current
            );
          } else if (anchorRef.current && prevFlowQuatRef.current) {
            // 6DoF VIO MODE (Gyroscope active):
            // Subtract exact predicted pure-rotation flow from measured flow -> isolates pure 3D translation!
            const { rotDxFine, rotDyFine } = predictRotationalFlowPixels(
              prevFlowQuatRef.current,
              cameraQuatRef.current,
              effFov,
              flow.fineWidth,
              flow.fineHeight
            );

            const resDx = flow.flowDxFine - rotDxFine;
            const resDy = flow.flowDyFine - rotDyFine;
            const isCalmRotation = lastGyroRateMagRef.current < 32;

            // Lateral 6DoF strafe parallax (only when clearly translating with calm camera rotation)
            if (isCalmRotation && Math.abs(resDx) > 0.95 && Math.abs(resDx) < 12) {
              const basis = getCameraBasis(cameraQuatRef.current);
              const anchorPos = anchorRef.current.position;
              const dist = Math.max(1.0, Math.hypot(anchorPos.x - cameraPosRef.current.x, anchorPos.z - cameraPosRef.current.z));
              // Scene shifts right (resDx > 0) -> camera strafed left (-basis.right)
              const strafeMeters = clamp(-(resDx / flow.fineWidth) * dist * effFov.tanHalfH * 0.45, -0.045, 0.045);
              const nextX = cameraPosRef.current.x + basis.right.x * strafeMeters;
              const nextZ = cameraPosRef.current.z + basis.right.z * strafeMeters;
              const nextDist = Math.hypot(anchorPos.x - nextX, anchorPos.z - nextZ);
              if (nextDist >= 0.85 && nextDist <= 4.8) {
                cameraPosRef.current.x = nextX;
                cameraPosRef.current.z = nextZ;
              }
            }

            // Forward / backward radial depth flow (subtle clamped zoom when stepping closer/farther)
            if (
              isCalmRotation &&
              flow.radialCount >= 5 &&
              anchorProjectionRef.current.inView &&
              Math.abs(flow.radialExpandFine) > 0.55 &&
              Math.abs(resDx) < 2.4 &&
              Math.abs(resDy) < 2.4
            ) {
              const anchorPos = anchorRef.current.position;
              const toX = anchorPos.x - cameraPosRef.current.x;
              const toZ = anchorPos.z - cameraPosRef.current.z;
              const horizDist = Math.hypot(toX, toZ);
              if (horizDist > 0.2) {
                const stepM = clamp(flow.radialExpandFine * 0.026, -0.045, 0.045);
                const nextDist = clamp(horizDist - stepM, 0.95, 4.6);
                const diff = horizDist - nextDist;
                cameraPosRef.current.x += (toX / horizDist) * diff;
                cameraPosRef.current.z += (toZ / horizDist) * diff;
              }
            }
          }
          prevFlowQuatRef.current = cameraQuatRef.current;
        }
      }

      const anchor = anchorRef.current;
      const activePresent = sharedGiftPresentRef.current;
      if (anchor && activePresent) {
        const nextProj = projectWorldAnchorToScreen(
          anchor,
          cameraPosRef.current,
          cameraQuatRef.current,
          effFov,
          stageW,
          stageH
        );
        anchorProjectionRef.current = nextProj;

        // Direct GPU-composited transform write on the world-locked present (zero React lag!)
        const pEl = presentDomRef.current;
        if (pEl) {
          pEl.style.transform = `translate3d(${nextProj.screenX.toFixed(1)}px, ${nextProj.screenY.toFixed(
            1
          )}px, 0) translate3d(-50%, -76%, 0) rotate(${nextProj.gravityRollDeg.toFixed(
            2
          )}deg) scale(${nextProj.perspectiveScale.toFixed(3)})`;
        }

        // Direct GPU-composited transform write on the off-screen directional edge arrow
        const eEl = edgeArrowDomRef.current;
        if (eEl && !nextProj.inView) {
          eEl.style.transform = `translate3d(${nextProj.edgeX.toFixed(1)}px, ${nextProj.edgeY.toFixed(
            1
          )}px, 0) translate3d(-50%, -50%, 0)`;
        }
        const cEl = edgeChevronDomRef.current;
        if (cEl && !nextProj.inView) {
          cEl.style.transform = `rotate(${(nextProj.arrowAngleDeg + 90).toFixed(1)}deg)`;
        }

        // Only update React state on discrete visibility or edge-direction transitions
        if (nextProj.inView !== lastUiInView) {
          lastUiInView = nextProj.inView;
          setPresentInView(nextProj.inView);
        }
        if (
          !nextProj.inView &&
          (nextProj.edgeSide !== lastEdgeSide || nextProj.directionCue !== lastEdgeCue)
        ) {
          lastEdgeSide = nextProj.edgeSide;
          lastEdgeCue = nextProj.directionCue;
          setOffScreenCue({ side: nextProj.edgeSide, cue: nextProj.directionCue });
        } else if (nextProj.inView && lastEdgeSide !== null) {
          lastEdgeSide = null;
          lastEdgeCue = '';
          setOffScreenCue({ side: null, cue: '' });
        }

        // Hide "A present has appeared!" banner the moment the player sees the present!
        if (nextProj.inView && !hasSeenActivePresentRef.current) {
          hasSeenActivePresentRef.current = true;
          setHasSeenActivePresent(true);
        }
      } else if (lastUiInView || lastEdgeSide !== null) {
        anchorProjectionRef.current = INITIAL_AR_PROJECTION;
        lastUiInView = false;
        lastEdgeSide = null;
        lastEdgeCue = '';
        setPresentInView(false);
        setOffScreenCue({ side: null, cue: '' });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [cameraActive]);

  // ============================================================================
  // LIVE AR CAMERA LIFECYCLE
  // ============================================================================
  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // ============================================================================
  // SILENT 100m WALKING TRIGGER + STEP-BASED NEAR/FAR APPROACH TRACKING
  // ============================================================================
  const requestSharedGiftSpawn = useCallback(async () => {
    if (spawnRequestInFlightRef.current || sharedGiftPresent) return;
    spawnRequestInFlightRef.current = true;
    const spawnPayload = {
      playerId,
      anchorYawDeg: virtualYawRef.current,
      anchorPitchDeg: virtualPitchRef.current,
    };
    try {
      // 1. Same-WiFi Direct WebRTC LAN / Direct WS fast-path (<15ms!)
      const fastRes = await sendFastSameWifiAction<{ ok?: boolean; state?: TreasureRoomPublicState }>(
        roomCode,
        'gift-spawn',
        spawnPayload,
        1200
      );
      if (fastRes?.ok) {
        if (fastRes.state) onRoomStateUpdate(fastRes.state);
        return;
      }

      // 2. Express HTTP API
      const apiRes = await fetchTreasureGoApi(
        roomCode,
        `/api/treasure-go/room/${roomCode}/gift-spawn`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(spawnPayload),
        },
        1800
      );
      if (apiRes.ok && apiRes.isJson && apiRes.data) {
        if (apiRes.data.state) onRoomStateUpdate(apiRes.data.state);
      } else {
        // 3. Firestore live relay fallback
        await dispatchTreasureStudentAction(roomCode, 'gift-spawn', playerId, spawnPayload, 0);
      }
    } catch {} finally {
      spawnRequestInFlightRef.current = false;
    }
  }, [onRoomStateUpdate, playerId, roomCode, sharedGiftPresent]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const addMetersWalked = (meters: number) => {
      if (meters <= 0) return;

      // Keep anchored present strictly locked in world space — never drag camera position via noisy step pulses!
      if (anchorRef.current && sharedGiftPresent) {
        return;
      }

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
      if (sharedGiftPresent) return;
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
        addMetersWalked(0.68);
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

  // Desktop / fallback drag-to-pan (and mouse wheel near/far zoom) when camera is OFF
  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    treasureAudio.unlockAudio();
    if (needsMotionUnlockRef.current) {
      void requestMotionPermissionsIfNeeded();
    }
    if (cameraActive || webXrActiveRef.current) return;
    if ((e.target as HTMLElement).closest('button, [data-wrap-launcher="true"]')) return;
    bgPanStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: virtualYawRef.current,
      pitch: virtualPitchRef.current,
    };
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!bgPanStartRef.current || cameraActive || webXrActiveRef.current) return;
    const dx = e.clientX - bgPanStartRef.current.x;
    const dy = e.clientY - bgPanStartRef.current.y;
    const nextYaw = (bgPanStartRef.current.yaw + dx * 0.22 + 360) % 360;
    const nextPitch = clamp(bgPanStartRef.current.pitch + dy * 0.18, -75, 55);
    virtualYawRef.current = nextYaw;
    virtualPitchRef.current = nextPitch;
    cameraQuatRef.current = yawPitchToCameraQuat(nextYaw, nextPitch);
  };

  const onStagePointerUp = () => {
    bgPanStartRef.current = null;
  };

  const onStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (cameraActive || webXrActiveRef.current || !anchorRef.current) return;
    const anchorPos = anchorRef.current.position;
    const toX = anchorPos.x - cameraPosRef.current.x;
    const toZ = anchorPos.z - cameraPosRef.current.z;
    const horizDist = Math.hypot(toX, toZ);
    if (horizDist < 0.05) return;
    const step = e.deltaY < 0 ? 0.22 : -0.22;
    const nextDist = clamp(horizDist - step, 0.85, 5.4);
    const diff = horizDist - nextDist;
    cameraPosRef.current.x += (toX / horizDist) * diff;
    cameraPosRef.current.z += (toZ / horizDist) * diff;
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
    const questionPayload = {
      playerId,
      questionId: currentQuestion.id,
      answer: answerVal,
    };
    try {
      let data: GiftQuestionServerResult | null = null;
      // 1. Same-WiFi Direct LAN / WS fast-path (<15ms!)
      const fastRes = await sendFastSameWifiAction<GiftQuestionServerResult>(
        roomCode,
        'gift-question',
        questionPayload,
        1400
      );
      if (fastRes) {
        data = fastRes;
      } else {
        const apiRes = await fetchTreasureGoApi<GiftQuestionServerResult>(
          roomCode,
          `/api/treasure-go/room/${roomCode}/gift-question`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(questionPayload),
          },
          2000
        );
        if (apiRes.ok && apiRes.isJson && apiRes.data) {
          data = apiRes.data;
        } else {
          const relayed = await dispatchTreasureStudentAction<GiftQuestionServerResult>(
            roomCode,
            'gift-question',
            playerId,
            questionPayload,
            3200
          );
          data = relayed.result;
        }
      }

      if (!data) {
        setQuestionFeedback({
          correct: false,
          message: 'Connection hiccup — tap to try again.',
        });
        return;
      }

      if (data.state) {
        onRoomStateUpdate(data.state);
      }

      if (data.ok && data.correct) {
        const nextStreak = questionStreak + 1;
        if (nextStreak >= 3) {
          setQuestionStreak(0);
          const { wrapId, wasGuaranteedRare } = awardGiftWrapOnThirdCorrect();
          const wDef = GIFT_WRAP_DEFS.find((w) => w.id === wrapId)!;
          const isRare = wDef.tier === 'expensive';
          revealTimersRef.current.forEach((id) => window.clearTimeout(id));
          revealTimersRef.current = [];
          setWrapRevealStage('spinning');
          setQuestionFeedback({
            correct: true,
            message: wDef.name,
            explanation: data.explanation,
            earnedWrap: wrapId,
            wasGuaranteedRare,
          });
          // Rhythmic spinning reveal ticks leading up to the unlock burst
          [0, 180, 360, 560, 730].forEach((delay, stepIdx) => {
            const tid = window.setTimeout(() => treasureAudio.playWrapRevealTick(stepIdx), delay);
            revealTimersRef.current.push(tid);
          });
          const tReveal = window.setTimeout(() => {
            setWrapRevealStage('revealed');
            treasureAudio.playWrapRevealUnlock(isRare);
            quizVfxRef.current?.emitModalRevealBurst(isRare);
            triggerGiftHaptic(isRare ? [24, 45, 36] : 22);
          }, 900);
          revealTimersRef.current.push(tReveal);
        } else {
          setQuestionStreak(nextStreak);
          treasureAudio.playCorrectAnswer();
          setWrapRevealStage('none');
          setQuestionFeedback({
            correct: true,
            message: 'Correct!',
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
  // SKILL-BASED PARABOLIC SWIPE THROW (REAL AIM + DISTANCE -> CAN MISS OR HIT!)
  // ============================================================================
  const clearThrowTimers = () => {
    throwTimerIdsRef.current.forEach((id) => window.clearTimeout(id));
    throwTimerIdsRef.current = [];
  };

  const deductWrapAndAutoSelectNext = useCallback((wrapUsed: GiftWrapId) => {
    setWrapInventory((prev) => {
      const nextCount = Math.max(0, (prev[wrapUsed] || 0) - 1);
      const nextInv = { ...prev, [wrapUsed]: nextCount };
      if (nextCount <= 0) {
        const nextAvail = GIFT_WRAP_DEFS.find((w) => (nextInv[w.id] || 0) > 0);
        if (nextAvail) {
          setSelectedWrapId(nextAvail.id);
        }
      }
      return nextInv;
    });
  }, []);

  const executeSkillThrowWrap = useCallback(
    async (swipeDx: number, swipeDy: number, durationMs: number) => {
      if (!sharedGiftPresent || !activeToyDef || throwPhase !== 'idle') return;
      if (sharedGiftPresent.status === 'caught') return;
      if (
        sharedGiftPresent.status === 'wrapping' &&
        sharedGiftPresent.wrappingByPlayerId === playerId
      ) {
        return;
      }

      const currentCount = wrapInventory[selectedWrapId] || 0;
      if (currentCount <= 0) {
        const fallbackWrap = GIFT_WRAP_DEFS.find((w) => (wrapInventory[w.id] || 0) > 0);
        if (fallbackWrap) {
          setSelectedWrapId(fallbackWrap.id);
        } else {
          treasureAudio.playIncorrectAnswer();
          setShowWrapBagModal(true);
        }
        return;
      }

      const rect = stageRef.current?.getBoundingClientRect();
      const stageW = rect?.width || 390;
      const stageH = rect?.height || 700;
      const startOffsetX = rollOffsetXRef.current;
      const launchX = stageW * 0.5 + startOffsetX;
      const launchY = stageH - 72;

      // Compute swipe speed for smooth parabolic feel, and evaluate HORIZONTAL ALIGNMENT ONLY
      // Throws only miss when thrown off to the left/right side (not aligned with the present) or off-screen!
      const clampedDuration = clamp(durationMs, 50, 620);
      const upwardPx = Math.max(28, Math.abs(swipeDy));
      const upwardSpeed = upwardPx / (clampedDuration / 1000); // px/sec
      const power = clamp((upwardPx / 150) * 0.55 + (upwardSpeed / 1100) * 0.45, 0.48, 1.38);

      const proj = anchorProjectionRef.current;
      const scaleFactor = clamp(proj.perspectiveScale, 0.55, 1.45);
      const targetX = (proj.leftPct / 100) * stageW;
      // Visual center of the grounded toy sprite sits above its floor contact anchor
      const visualCenterY = clamp(
        (proj.topPct / 100) * stageH - 66 * scaleFactor,
        96,
        stageH - 165
      );

      // Project the player's upward throw direction ray from the wrap's current horizontal position
      const aimSlopeX = clamp(swipeDx / upwardPx, -1.65, 1.65);
      const deltaYToTarget = Math.max(110, launchY - visualCenterY);
      const projectedXAtTarget = launchX + aimSlopeX * deltaYToTarget;
      const horizontalErrorPx = projectedXAtTarget - targetX;

      // Generous horizontal alignment corridor matched to the present's visual width
      const alignHalfWidth = clamp(76 * scaleFactor, 58, 120);
      const isDirectHit = proj.inView && Math.abs(horizontalErrorPx) <= alignHalfWidth;

      const wrapUsed = selectedWrapId;
      const wrapNameUsed = selectedWrapDef.name;
      const isExpensiveWrap = selectedWrapDef.tier === 'expensive';
      const toy = activeToyDef;
      const presentId = sharedGiftPresent.id;

      clearThrowTimers();
      setIsSwipeAiming(false);
      setRollAimTiltDeg(0);

      // ======================================================================
      // SIDE-MISS PATH: Only triggers when thrown off to the side / off-screen
      // ======================================================================
      if (!isDirectHit) {
        const landX = clamp(projectedXAtTarget, 22, stageW - 22);
        const landY = proj.inView
          ? visualCenterY
          : clamp(launchY - stageH * 0.46, 110, stageH - 220);
        const missDx = Math.round(landX - launchX);
        const missDy = Math.round(landY - launchY);
        const missPeakLift = Math.round(-82 - power * 36);
        const missSideSign = proj.inView
          ? horizontalErrorPx >= 0
            ? 1
            : -1
          : swipeDx >= 0
          ? 1
          : -1;
        const missDriftX = missSideSign * 56;
        setThrowArcVars({
          startX: Math.round(startOffsetX),
          dx: missDx,
          dy: missDy,
          peakLift: missPeakLift,
          endScale: Number(clamp(0.42 * scaleFactor, 0.3, 0.62).toFixed(2)),
          spinDeg: missSideSign >= 0 ? 720 : -720,
          missDriftX,
        });

        deductWrapAndAutoSelectNext(wrapUsed);

        // Subtle kinetic follow-through motion tracking the thrown wrap
        setStageMotion({
          x: clamp(-missDx * 0.045, -16, 16),
          y: clamp(-missDy * 0.03, -12, 12),
          scale: 1.028,
        });
        setThrowPhase('missed');
        treasureAudio.playGiftThrowWhoosh(power);
        vfxRef.current?.emitThrowArcTrail(
          launchX,
          launchY,
          landX,
          landY,
          missPeakLift,
          selectedWrapDef.accentHex,
          490
        );

        const tMissSound = window.setTimeout(() => {
          treasureAudio.playGiftMiss();
          vfxRef.current?.emitMissPuff(landX, landY);
          triggerGiftHaptic(14);
          setStageMotion({ x: 0, y: 0, scale: 1 });
        }, 420);

        const tReset = window.setTimeout(() => {
          setThrowPhase('idle');
          rollOffsetXRef.current = 0;
          setRollOffsetX(0);
        }, 760);

        throwTimerIdsRef.current.push(tMissSound, tReset);
        return;
      }

      // ======================================================================
      // HIT PATH: Parabolic throw straight onto the floor-anchored present!
      // ======================================================================
      const hitDx = Math.round(targetX - launchX);
      const hitDy = Math.round(visualCenterY - launchY);
      const hitPeakLift = Math.round(-88 - (1 / Math.max(0.55, scaleFactor)) * 22);
      setThrowArcVars({
        startX: Math.round(startOffsetX),
        dx: hitDx,
        dy: hitDy,
        peakLift: hitPeakLift,
        endScale: Number(clamp(0.46 * scaleFactor, 0.32, 0.72).toFixed(2)),
        spinDeg: swipeDx >= 0 ? 680 : -680,
        missDriftX: 0,
      });

      // Dynamic camera follow-through motion following the arc toward the present
      setStageMotion({
        x: clamp(-hitDx * 0.055, -20, 20),
        y: clamp(-hitDy * 0.038, -14, 14),
        scale: 1.036,
      });
      setThrowPhase('throwing');
      treasureAudio.playGiftThrowWhoosh(power);
      vfxRef.current?.emitThrowArcTrail(
        launchX,
        launchY,
        targetX,
        visualCenterY,
        hitPeakLift,
        selectedWrapDef.accentHex,
        440
      );

      // Broadcast hit/steal throw over Same-WiFi LAN / WS first (<15ms!), then Express HTTP or Firestore!
      const throwPayload = {
        playerId,
        presentId,
        wrapId: wrapUsed,
      };
      const serverPromise: Promise<GiftThrowServerResult & { _offlineFallback?: boolean }> = (async () => {
        const fastRes = await sendFastSameWifiAction<GiftThrowServerResult>(
          roomCode,
          'gift-throw',
          throwPayload,
          1400
        );
        if (fastRes) {
          return fastRes;
        }
        const apiRes = await fetchTreasureGoApi<GiftThrowServerResult>(
          roomCode,
          `/api/treasure-go/room/${roomCode}/gift-throw`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(throwPayload),
          },
          2000
        );
        if (apiRes.ok && apiRes.isJson && apiRes.data) {
          return apiRes.data;
        }
        const relayed = await dispatchTreasureStudentAction<GiftThrowServerResult>(
          roomCode,
          'gift-throw',
          playerId,
          throwPayload,
          2800
        );
        if (relayed.result) {
          return relayed.result;
        }
        // Offline local fallback: 1 Golden/Magic Wrap = 2 Basic Wraps; Epic/Legendary need 2 hits; Treasure Box opens in 1 wrap
        const isChest = Boolean(sharedGiftPresent.isTreasureBox);
        const requiredWraps = isChest
          ? 1
          : sharedGiftPresent.requiredWraps ?? (toy.requiresExpensiveWrap ? 2 : 1);
        const wrapPower = isExpensiveWrap ? 2 : 1;
        const nextHits = Math.max(sharedGiftPresent.wrapHits || 0, localWrapHits) + wrapPower;
        return {
          ok: true,
          outcome: nextHits >= requiredWraps ? 'wrapping' : 'hit',
          wrapHits: nextHits,
          requiredWraps,
          isTreasureBox: isChest,
          coinsEarned: sharedGiftPresent.coinValue,
          _offlineFallback: true,
        };
      })();

      const tImpact = window.setTimeout(async () => {
        const serverData = await serverPromise;
        if (serverData.throwEvent?.throwId) {
          seenThrowIdsRef.current.add(serverData.throwEvent.throwId);
        }
        if (serverData.state) {
          onRoomStateUpdate(serverData.state);
        }

        const impactCoords = getPresentStageCoords();
        const ix = impactCoords.inView ? impactCoords.x : targetX;
        const iy = impactCoords.inView
          ? clamp(impactCoords.y - 66 * scaleFactor, 96, stageH - 165)
          : visualCenterY;

        if (!serverData.ok) {
          setStageMotion({ x: 0, y: 0, scale: 1 });
          setThrowPhase('bounced');
          treasureAudio.playGiftShieldBounce();
          vfxRef.current?.emitBounceSparks(ix, iy);
          triggerGiftHaptic([18, 30, 18]);
          const tReset = window.setTimeout(() => {
            setThrowPhase('idle');
            rollOffsetXRef.current = 0;
            setRollOffsetX(0);
          }, 900);
          throwTimerIdsRef.current.push(tReset);
          return;
        }

        // 1st Basic Wrap hit on Epic/Legendary -> automatic stick & progress (no warning UI!)
        if (serverData.outcome === 'hit') {
          deductWrapAndAutoSelectNext(wrapUsed);
          const updatedHits =
            serverData.wrapHits ?? Math.max(sharedGiftPresent.wrapHits || 0, localWrapHits) + 1;
          setLocalWrapHits(updatedHits);
          setPresentHitPulse(true);
          // Micro impact recoil pulse then settle smoothly
          setStageMotion({ x: 0, y: 4, scale: 1.048 });
          treasureAudio.playGiftHitImpact(false);
          vfxRef.current?.emitPartialWrapHit(
            ix,
            iy,
            selectedWrapDef.accentHex,
            impactCoords.scale
          );
          triggerGiftHaptic([20, 30]);

          const tSettle = window.setTimeout(() => {
            setStageMotion({ x: 0, y: 0, scale: 1 });
          }, 150);
          const tReady = window.setTimeout(() => {
            setThrowPhase('idle');
            rollOffsetXRef.current = 0;
            setRollOffsetX(0);
          }, 260);
          const tEndPulse = window.setTimeout(() => {
            setPresentHitPulse(false);
          }, 480);
          throwTimerIdsRef.current.push(tSettle, tReady, tEndPulse);
          return;
        }

        if (serverData.outcome === 'bounced') {
          setStageMotion({ x: 0, y: 0, scale: 1 });
          setThrowPhase('bounced');
          treasureAudio.playGiftShieldBounce();
          vfxRef.current?.emitBounceSparks(ix, iy);
          triggerGiftHaptic([22, 35, 22]);
          const tReset = window.setTimeout(() => {
            setThrowPhase('idle');
            rollOffsetXRef.current = 0;
            setRollOffsetX(0);
          }, 900);
          throwTimerIdsRef.current.push(tReset);
          return;
        }

        // Valid wrap OR live STEAL! Enter contested wrapping state; reward opens once server/host finalizes!
        const isSteal = serverData.outcome === 'stolen';
        deductWrapAndAutoSelectNext(wrapUsed);
        pendingCatchMetaRef.current = {
          presentId,
          toyName: serverData.toyName || toy.name,
          rarityLabel: toy.rarityLabel,
          rarity: toy.rarity,
          wrapName: wrapNameUsed,
          coinsEarned: serverData.coinsEarned ?? sharedGiftPresent.coinValue,
        };
        setStageMotion({ x: 0, y: 0, scale: isSteal ? 1.07 : 1.05 });
        const tSettleCatch = window.setTimeout(() => {
          setStageMotion({ x: 0, y: 0, scale: 1 });
        }, 220);
        setThrowPhase('wrapping');

        if (isSteal) {
          treasureAudio.playGiftSteal();
          showTemporaryToast(
            `Stole from ${serverData.stolenFromPlayerName || 'another player'}!`,
            1800
          );
        } else {
          treasureAudio.playGiftHitImpact(isExpensiveWrap);
          treasureAudio.playGiftWrappingSwirl(isExpensiveWrap);
        }
        vfxRef.current?.emitImpactBurst(
          ix,
          iy,
          selectedWrapDef.accentHex,
          impactCoords.scale,
          isExpensiveWrap || isSteal
        );
        vfxRef.current?.emitWrapSwirl(ix, iy, selectedWrapDef.accentHex, impactCoords.scale);
        triggerGiftHaptic(isSteal ? [24, 35, 32] : 24);

        // Safety fallback ONLY when running completely offline without live server/host finalization
        if (serverData._offlineFallback) {
          const isChest = Boolean(sharedGiftPresent.isTreasureBox);
          const tOfflineDone = window.setTimeout(() => {
            if (finalizedCatchIdsRef.current.has(presentId)) return;
            finalizedCatchIdsRef.current.add(presentId);
            const fallbackSurprise: TreasureBoxSurprise | undefined = isChest
              ? (() => {
                  const pool: Array<TreasureBoxSurprise['type']> = [
                    'plus_1000',
                    'plus_500',
                    'x2',
                    'x3',
                    'swap',
                  ];
                  const t = pool[Math.floor(Math.random() * pool.length)];
                  if (t === 'plus_1000') {
                    return { type: t, label: '+1,000 Coins', coinsDelta: 1000 };
                  }
                  if (t === 'plus_500') {
                    return { type: t, label: '+500 Coins', coinsDelta: 500 };
                  }
                  if (t === 'x2') {
                    return { type: t, label: '×2 Coins', coinsDelta: Math.max(200, gold) };
                  }
                  if (t === 'x3') {
                    return { type: t, label: '×3 Coins', coinsDelta: Math.max(300, gold * 2) };
                  }
                  return { type: t, label: 'Swap Bonus · +750', coinsDelta: 750 };
                })()
              : undefined;
            setLastCatchReward({
              toyName: serverData.toyName || toy.name,
              coinsEarned: fallbackSurprise
                ? fallbackSurprise.coinsDelta
                : serverData.coinsEarned ?? sharedGiftPresent.coinValue,
              wrapName: wrapNameUsed,
              rarityLabel: toy.rarityLabel,
              isTreasureBox: isChest,
              surprise: fallbackSurprise,
            });
            setThrowPhase('wrapped-reward');
            rollOffsetXRef.current = 0;
            setRollOffsetX(0);
            if (isChest) {
              treasureAudio.playTreasureBoxOpen();
            } else {
              treasureAudio.playGiftCatchCelebration(toy.rarity);
            }
            const stageRect = stageRef.current?.getBoundingClientRect();
            const cx = (stageRect?.width || stageW) * 0.5;
            const cy = (stageRect?.height || stageH) * 0.42;
            vfxRef.current?.emitCatchConfetti(cx, cy, isChest ? 'legendary' : toy.rarity);
          }, 1050);
          throwTimerIdsRef.current.push(tOfflineDone);
        }
        throwTimerIdsRef.current.push(tSettleCatch);
      }, 430);

      throwTimerIdsRef.current.push(tImpact);
    },
    [
      activeToyDef,
      deductWrapAndAutoSelectNext,
      getPresentStageCoords,
      gold,
      localWrapHits,
      onRoomStateUpdate,
      playerId,
      roomCode,
      selectedWrapDef,
      selectedWrapId,
      sharedGiftPresent,
      throwPhase,
      wrapInventory,
    ]
  );

  const handleCloseWrappedReward = () => {
    clearThrowTimers();
    setThrowPhase('idle');
    setLastCatchReward(null);
    setStageMotion({ x: 0, y: 0, scale: 1 });
    rollOffsetXRef.current = 0;
    setRollOffsetX(0);
    walkedMetersRef.current = 0;
  };

  // Horizontal-Only Aiming & Upward-Throw Pointer Gestures for Center Equipped Wrap Roll
  // Roll moves ONLY left/right along the bottom track while held, and ONLY moves upward when thrown!
  const onRollPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    treasureAudio.unlockAudio();
    if (needsMotionUnlockRef.current) {
      void requestMotionPermissionsIfNeeded();
    }
    if (throwPhase !== 'idle' || !sharedGiftPresent || sharedGiftPresent.status === 'caught') return;
    if (
      sharedGiftPresent.status === 'wrapping' &&
      sharedGiftPresent.wrappingByPlayerId === playerId
    ) {
      return;
    }
    if ((wrapInventory[selectedWrapId] || 0) <= 0) {
      const nextAvail = GIFT_WRAP_DEFS.find((w) => (wrapInventory[w.id] || 0) > 0);
      if (nextAvail) {
        setSelectedWrapId(nextAvail.id);
      } else {
        treasureAudio.playIncorrectAnswer();
        setShowWrapBagModal(true);
        return;
      }
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const now = performance.now();
    swipeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startOffsetX: rollOffsetXRef.current,
      t: now,
    };
    pointerSamplesRef.current = [{ x: e.clientX, y: e.clientY, t: now }];
    setIsSwipeAiming(true);
  };

  const onRollPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || throwPhase !== 'idle') return;
    const now = performance.now();
    const rect = stageRef.current?.getBoundingClientRect();
    const stageW = rect?.width || 390;
    const maxOffset = clamp(stageW * 0.28, 72, 128);

    // Strictly horizontal-only movement along the bottom rail (Y stays locked at 0 until thrown!)
    const dxFromStart = e.clientX - swipeStartRef.current.x;
    const nextOffsetX = clamp(swipeStartRef.current.startOffsetX + dxFromStart, -maxOffset, maxOffset);
    rollOffsetXRef.current = nextOffsetX;
    setRollOffsetX(nextOffsetX);

    // Subtle kinetic tilt responding to horizontal aim velocity
    const samples = pointerSamplesRef.current;
    const prev = samples[samples.length - 1];
    const instantDx = prev ? e.clientX - prev.x : 0;
    setRollAimTiltDeg(clamp(instantDx * 0.85, -14, 14));

    samples.push({ x: e.clientX, y: e.clientY, t: now });
    // Keep last ~160ms of gesture samples so sliding sideways then flicking straight up throws cleanly straight up
    while (samples.length > 2 && now - samples[0].t > 160) {
      samples.shift();
    }
  };

  const onRollPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsSwipeAiming(false);
    setRollAimTiltDeg(0);
    if (!swipeStartRef.current || throwPhase !== 'idle') {
      swipeStartRef.current = null;
      pointerSamplesRef.current = [];
      return;
    }
    const now = performance.now();
    const start = swipeStartRef.current;
    const totalDy = e.clientY - start.y;
    const samples = pointerSamplesRef.current;
    const flickOrigin = samples.length > 0 ? samples[0] : start;
    const flickDx = e.clientX - flickOrigin.x;
    const flickDy = e.clientY - flickOrigin.y;
    const flickElapsed = Math.max(40, now - flickOrigin.t);

    swipeStartRef.current = null;
    pointerSamplesRef.current = [];

    // Trigger throw only on an intentional upward swipe release
    const effectiveDy = Math.min(totalDy, flickDy);
    if (effectiveDy < -24) {
      didSwipeThrowRef.current = true;
      executeSkillThrowWrap(flickDx, effectiveDy, flickElapsed);
    } else {
      didSwipeThrowRef.current = false;
    }
  };

  const onRollPointerCancel = () => {
    swipeStartRef.current = null;
    pointerSamplesRef.current = [];
    setIsSwipeAiming(false);
    setRollAimTiltDeg(0);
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
  const isAnotherPlayerWrapping = Boolean(
    sharedGiftPresent &&
      sharedGiftPresent.status === 'wrapping' &&
      sharedGiftPresent.wrappingByPlayerId &&
      sharedGiftPresent.wrappingByPlayerId !== playerId
  );
  const isPresentBeingWrapped =
    throwPhase === 'wrapping' ||
    sharedGiftPresent?.status === 'wrapping' ||
    (remoteThrowAnim?.phase === 'impact' &&
      (remoteThrowAnim.event.outcome === 'wrapping' || remoteThrowAnim.event.outcome === 'stolen'));
  const isPresentBouncing =
    throwPhase === 'bounced' ||
    (remoteThrowAnim?.phase === 'impact' && remoteThrowAnim.event.outcome === 'bounced');
  const activeWrappingWrapDef =
    throwPhase === 'wrapping'
      ? selectedWrapDef
      : GIFT_WRAP_DEFS.find((w) => w.id === sharedGiftPresent?.wrappingWithWrapId) ||
        remoteWrapDef ||
        selectedWrapDef;

  return (
    <div
      ref={stageRef}
      onPointerDown={onStagePointerDown}
      onPointerMove={onStagePointerMove}
      onPointerUp={onStagePointerUp}
      onWheel={onStageWheel}
      className={`relative w-full flex-1 flex flex-col justify-between overflow-hidden select-none ${
        webXrActive ? 'bg-transparent' : 'bg-sky-400'
      }`}
      style={{ touchAction: 'none' }}
    >
      {/* Parabolic Local Throw, Miss Arc, Synced Remote Throw, Gimbal Floor Pop-In & Q3 Reveal Keyframes */}
      <style>{`
        @keyframes giftFloorPopIn {
          0% { transform: translate3d(0, 44px, 0) scale(0.24, 0.18); opacity: 0; }
          54% { transform: translate3d(0, -10px, 0) scale(1.07, 1.09); opacity: 1; }
          78% { transform: translate3d(0, 2px, 0) scale(0.98, 0.96); opacity: 1; }
          100% { transform: translate3d(0, 0px, 0) scale(1, 1); opacity: 1; }
        }
        @keyframes giftAnchorRingBloom {
          0% { transform: scale(0.25); opacity: 0.95; }
          70% { transform: scale(1.12); opacity: 0.65; }
          100% { transform: scale(1.38); opacity: 0; }
        }
        @keyframes giftGroundedIdle {
          0%, 100% { transform: translate3d(0, 0px, 0) scale(1); }
          50% { transform: translate3d(0, -4px, 0) scale(1.015); }
        }
        @keyframes giftChevronRise {
          0%, 100% { transform: translate3d(0, 5px, 0); opacity: 0.45; }
          50% { transform: translate3d(0, -6px, 0); opacity: 1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .gift-grounded-idle { animation: none !important; }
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
        @keyframes giftPresentHitShake {
          0% { transform: translate3d(0, 0, 0) scale(1); }
          20% { transform: translate3d(-10px, -6px, 0) scale(1.08, 0.92) rotate(-6deg); }
          45% { transform: translate3d(10px, -4px, 0) scale(0.95, 1.07) rotate(6deg); }
          70% { transform: translate3d(-5px, 0, 0) scale(1.03, 0.98) rotate(-3deg); }
          100% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); }
        }
        @keyframes giftParabolicThrow {
          0% {
            transform: translate3d(var(--throw-start-x), 0px, 0) scale(1.16, 0.92) rotate(0deg);
            opacity: 1;
          }
          48% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx) * 0.54), calc(var(--throw-dy) * 0.65 + var(--throw-peak)), 0) scale(0.84, 0.96) rotate(calc(var(--throw-spin) * 0.5));
            opacity: 1;
          }
          100% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx)), var(--throw-dy), 0) scale(var(--throw-end-scale)) rotate(var(--throw-spin));
            opacity: 0.95;
          }
        }
        @keyframes giftMissedArc {
          0% {
            transform: translate3d(var(--throw-start-x), 0px, 0) scale(1.12, 0.94) rotate(0deg);
            opacity: 1;
          }
          45% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx) * 0.58), calc(var(--throw-dy) * 0.68 + var(--throw-peak)), 0) scale(0.8, 0.9) rotate(calc(var(--throw-spin) * 0.45));
            opacity: 1;
          }
          74% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx)), var(--throw-dy), 0) scale(var(--throw-end-scale)) rotate(var(--throw-spin));
            opacity: 0.92;
          }
          86% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx) + var(--throw-miss-x) * 0.45), calc(var(--throw-dy) - 24px), 0) scale(calc(var(--throw-end-scale) * 0.86)) rotate(calc(var(--throw-spin) * 1.25));
            opacity: 0.72;
          }
          100% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx) + var(--throw-miss-x)), calc(var(--throw-dy) + 56px), 0) scale(calc(var(--throw-end-scale) * 0.55)) rotate(calc(var(--throw-spin) * 1.55));
            opacity: 0;
          }
        }
        @keyframes giftBounceOff {
          0% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx)), var(--throw-dy), 0) scale(0.54) rotate(0deg);
            opacity: 1;
          }
          45% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx) + 72px), calc(var(--throw-dy) - 42px), 0) scale(0.48) rotate(160deg);
            opacity: 0.9;
          }
          100% {
            transform: translate3d(calc(var(--throw-start-x) + var(--throw-dx) + 125px), calc(var(--throw-dy) + 95px), 0) scale(0.32) rotate(340deg);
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

      {/* LIVE AR CAMERA VIDEO BACKDROP (Hidden during native WebXR passthrough) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          cameraActive && !webXrActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* BRIGHT SKY-BLUE AR FALLBACK WHEN CAMERA IS OFF AND WEBXR IS INACTIVE */}
      {!cameraActive && !webXrActive && (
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
      {/* TOP BAR: Camera Toggle · 6DoF · Recenter · Gold Coins                */}
      {/* ==================================================================== */}
      <div className="relative z-20 px-3.5 pt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {!webXrActive && (
            <button
              type="button"
              onClick={() => {
                void requestMotionPermissionsIfNeeded();
                if (cameraActive) stopCamera();
                else void startCamera();
              }}
              className="min-w-[44px] min-h-[44px] p-2.5 rounded-2xl bg-white/90 border-2 border-[#7dd3fc] text-[#0c2d57] shadow-md flex items-center justify-center cursor-pointer active:scale-95 transition"
              title={cameraActive ? 'Turn Camera Off' : 'Turn Camera On'}
              aria-label={cameraActive ? 'Turn Camera Off' : 'Turn Camera On'}
            >
              {cameraActive ? (
                <Camera className="w-4 h-4 text-emerald-600" />
              ) : (
                <CameraOff className="w-4 h-4 text-[#0369a1]" />
              )}
            </button>
          )}

          {webXrSupported && (
            <button
              type="button"
              onClick={() => void toggleWebXRSession()}
              className={`min-h-[44px] px-3 py-2 rounded-2xl border-2 text-xs font-black shadow-md flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition ${
                webXrActive
                  ? 'bg-emerald-500 border-white text-white'
                  : 'bg-[#0c2d57]/85 border-[#7dd3fc] text-white backdrop-blur-md'
              }`}
              title={webXrActive ? 'Exit 6DoF AR' : 'Start 6DoF AR'}
            >
              <Scan className="w-4 h-4 shrink-0" />
              <span>{webXrActive ? 'AR On' : 'AR'}</span>
            </button>
          )}

          {sharedGiftPresent && sharedGiftPresent.status === 'active' && throwPhase !== 'wrapped-reward' && (
            <button
              type="button"
              onClick={handleRecenterAnchor}
              className="min-w-[44px] min-h-[44px] p-2.5 rounded-2xl bg-[#0c2d57]/85 border-2 border-[#7dd3fc] text-white shadow-md flex items-center justify-center backdrop-blur-md cursor-pointer active:scale-95 transition"
              title="Recenter present"
              aria-label="Recenter present"
            >
              <Crosshair className="w-4 h-4 text-amber-300" />
            </button>
          )}
        </div>

        {/* Gold Coins HUD */}
        <div className="px-4 py-1.5 min-h-[44px] rounded-2xl bg-[#0c2d57]/85 border-2 border-amber-300 shadow-lg flex items-center gap-2 backdrop-blur-md tabular-nums shrink-0">
          <div className="w-6 h-6 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 border border-amber-100 flex items-center justify-center text-[#0c2d57] shadow-inner">
            <Coins className="w-3.5 h-3.5 stroke-[2.8]" />
          </div>
          <span className="text-base font-black text-white">{gold.toLocaleString()}</span>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* MINIMAL LIVE CUES (ONLY WHEN NEEDED, ZERO WARNING CLUTTER)           */}
      {/* ==================================================================== */}
      <div className="relative z-20 px-3 pt-1.5 text-center space-y-1.5 pointer-events-none">
        {sharedGiftPresent &&
          sharedGiftPresent.status === 'active' &&
          !presentInView &&
          !hasSeenActivePresent &&
          throwPhase !== 'wrapped-reward' && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#0284c7] to-[#0ea5e9] border-2 border-amber-300 text-white text-xs sm:text-sm font-black shadow-xl animate-bounce">
              <Gift className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {sharedGiftPresent.isTreasureBox ? 'Treasure Box appeared!' : 'Present appeared!'}
              </span>
            </div>
          )}

        {/* Live Synced Remote Player Steal / Catch Notification */}
        {remoteThrowAnim &&
          remoteWrapDef &&
          remoteThrowAnim.event.outcome === 'stolen' && (
            <div className="mx-auto max-w-xs px-3.5 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 border-2 border-white text-white text-xs font-black shadow-xl inline-flex items-center justify-center gap-1.5 animate-pulse">
              <span>
                {remoteThrowAnim.event.playerAvatarEmoji} {remoteThrowAnim.event.playerName} STOLE IT!
              </span>
            </div>
          )}

        {remoteThrowAnim && remoteWrapDef && remoteThrowAnim.phase === 'wrapped' && (
          <div className="mx-auto max-w-xs px-3.5 py-1.5 rounded-full bg-[#0284c7]/95 border-2 border-amber-300 text-white text-xs font-black shadow-xl inline-flex items-center justify-center gap-1.5 backdrop-blur-md">
            <Users className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>
              {remoteThrowAnim.event.playerAvatarEmoji} {remoteThrowAnim.event.playerName} +
              {remoteThrowAnim.event.coinsEarned || 0}
            </span>
          </div>
        )}

        {hudToast && !remoteThrowAnim && (
          <div className="mx-auto max-w-xs px-3.5 py-1.5 rounded-full bg-[#0c2d57]/85 border-2 border-sky-300 text-white text-xs font-black shadow-lg backdrop-blur-md">
            {hudToast}
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* WORLD-LOCKED 6DoF AR PRESENT STAGE (KINETIC THROW FOLLOW-THROUGH)    */}
      {/* ==================================================================== */}
      <div
        className="absolute inset-0 z-10 pointer-events-none overflow-hidden transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${stageMotion.x.toFixed(1)}px, ${stageMotion.y.toFixed(
            1
          )}px, 0) scale(${stageMotion.scale.toFixed(3)})`,
          willChange: 'transform',
        }}
      >
        {sharedGiftPresent && activeToyDef && throwPhase !== 'wrapped-reward' && (
          <div
            ref={presentDomRef}
            key={sharedGiftPresent.id}
            className={`absolute left-0 top-0 flex flex-col items-center justify-end transition-opacity duration-150 ${
              presentInView ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              transform: `translate3d(${anchorProjectionRef.current.screenX.toFixed(
                1
              )}px, ${anchorProjectionRef.current.screenY.toFixed(
                1
              )}px, 0) translate3d(-50%, -76%, 0) rotate(${anchorProjectionRef.current.gravityRollDeg.toFixed(
                2
              )}deg) scale(${anchorProjectionRef.current.perspectiveScale.toFixed(3)})`,
              transformOrigin: 'center bottom',
              willChange: 'transform, opacity',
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
                {isAnotherPlayerWrapping ? (
                  <div className="absolute -top-6 px-3.5 py-1 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 text-white font-black text-xs uppercase tracking-wider shadow-xl border-2 border-white whitespace-nowrap animate-bounce">
                    STEAL · {sharedGiftPresent?.wrappingByPlayerName || 'Player'}
                  </div>
                ) : (
                  <div className="absolute px-4 py-1.5 rounded-full bg-amber-400 text-[#0c2d57] font-black text-xs uppercase tracking-widest shadow-xl border-2 border-white whitespace-nowrap">
                    {sharedGiftPresent.isTreasureBox ? 'Opening...' : 'Wrapping...'}
                  </div>
                )}
              </div>
            )}

            {/* If Remote Player Just Wrapped It -> Show Bouncing Wrapped Box (or Open Treasure Chest!) In-World! */}
            {remoteThrowAnim?.phase === 'wrapped' ||
            (sharedGiftPresent.status === 'caught' &&
              sharedGiftPresent.caughtByPlayerId !== playerId &&
              !isPresentBeingWrapped) ? (
              <div className="relative z-20 flex flex-col items-center">
                {sharedGiftPresent.isTreasureBox && openTreasureChestCutout ? (
                  <img
                    src={openTreasureChestCutout}
                    alt="Open Treasure Box"
                    className="w-48 h-48 object-contain drop-shadow-[0_0_34px_rgba(250,204,21,0.95)] animate-bounce"
                  />
                ) : (
                  wrappedGiftBoxCutout && (
                    <img
                      src={wrappedGiftBoxCutout}
                      alt="Wrapped Gift"
                      className="w-40 h-40 object-contain drop-shadow-[0_0_26px_rgba(250,204,21,0.9)] animate-bounce"
                    />
                  )
                )}
                <div className="mt-1 px-3.5 py-1 rounded-full bg-emerald-500 border-2 border-white text-white text-xs font-black shadow-lg whitespace-nowrap">
                  {sharedGiftPresent.isTreasureBox
                    ? `${sharedGiftPresent.caughtByPlayerName || remoteThrowAnim?.event.playerName} · ${
                        sharedGiftPresent.treasureBoxSurprise?.label || 'Treasure!'
                      }`
                    : `Caught by ${
                        sharedGiftPresent.caughtByPlayerName || remoteThrowAnim?.event.playerName
                      }!`}
                </div>
              </div>
            ) : (
              <div
                key={`popup-${sharedGiftPresent.id}-${anchorRenderKey}`}
                className="relative flex flex-col items-center"
              >
                {/* Soft Rarity Halo Aura Behind Toy so it stands out richly on any real room surface */}
                <div
                  className="absolute inset-x-4 top-5 bottom-6 rounded-full blur-2xl opacity-45 pointer-events-none"
                  style={{
                    background: `radial-gradient(circle, ${activeToyDef.ringHex}aa 0%, transparent 72%)`,
                  }}
                />

                {/* Photorealistic 3D Toy Sprite Grounded Upright via Gravity-Aligned Gimbal */}
                <div
                  className={`gift-grounded-idle relative z-10 transition-all duration-300 ${
                    isPresentBeingWrapped ? 'scale-50 rotate-180 opacity-40' : 'scale-100'
                  }`}
                  style={
                    presentHitPulse
                      ? { animation: 'giftPresentHitShake 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards' }
                      : !isPresentBeingWrapped
                      ? { animation: 'giftGroundedIdle 3s ease-in-out infinite' }
                      : undefined
                  }
                >
                  {presentHitPulse && (
                    <div
                      className="absolute inset-2 rounded-full border-4 border-amber-300/90 pointer-events-none animate-ping"
                      style={{ boxShadow: `0 0 28px ${selectedWrapDef.glowHex}` }}
                    />
                  )}
                  <ToySpriteVisual
                    toy={activeToyDef}
                    sizeClass="w-44 h-44 sm:w-52 sm:h-52"
                    animatePop={true}
                  />
                </div>

                {/* Present Rarity & Coins Value Directly Beneath Present (Treasure Box shows clean label only, zero signs!) */}
                {(() => {
                  if (sharedGiftPresent.isTreasureBox) {
                    return (
                      <div className="relative z-20 -mt-1 flex flex-col items-center">
                        <div
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#0c2d57]/85 border-[1.5px] border-amber-300 shadow-[0_6px_18px_rgba(12,45,87,0.55),0_0_18px_rgba(250,204,21,0.65)] backdrop-blur-md whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-300 stroke-[2.8]" />
                          <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                            Treasure Box
                          </span>
                        </div>
                      </div>
                    );
                  }
                  const reqWraps =
                    sharedGiftPresent.requiredWraps ?? (activeToyDef.requiresExpensiveWrap ? 2 : 1);
                  const hitsNow = Math.min(
                    reqWraps,
                    Math.max(sharedGiftPresent.wrapHits || 0, localWrapHits)
                  );
                  return (
                    <div className="relative z-20 -mt-1 flex flex-col items-center gap-1">
                      <div
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[#0c2d57]/85 border-[1.5px] shadow-[0_6px_18px_rgba(12,45,87,0.55)] backdrop-blur-md whitespace-nowrap"
                        style={{
                          borderColor: activeToyDef.ringHex,
                          boxShadow: `0 4px 16px rgba(12,45,87,0.5), 0 0 14px ${activeToyDef.ringHex}66`,
                        }}
                      >
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wide border ${rarityBadgeClass(
                            activeToyDef.rarity
                          )}`}
                        >
                          {activeToyDef.rarityLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 text-sm font-black text-amber-300 tabular-nums">
                          <Coins className="w-3.5 h-3.5 text-amber-300 stroke-[2.8]" />
                          <span>+{sharedGiftPresent.coinValue}</span>
                        </span>
                      </div>
                      {reqWraps > 1 && hitsNow > 0 && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#0c2d57]/85 border border-amber-300/80 text-[11px] font-black text-amber-300 shadow tabular-nums">
                          <span className="flex items-center gap-1">
                            {Array.from({ length: reqWraps }).map((_, idx) => (
                              <span
                                key={idx}
                                className={`w-2 h-2 rounded-full ${
                                  idx < hitsNow
                                    ? 'bg-amber-300 shadow-[0_0_6px_#fde047]'
                                    : 'bg-white/30'
                                }`}
                              />
                            ))}
                          </span>
                          <span>
                            {hitsNow}/{reqWraps}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {/* OFF-SCREEN DIRECTIONAL EDGE ARROW (Guides player back to fixed world-space anchor) */}
        {sharedGiftPresent &&
          sharedGiftPresent.status !== 'caught' &&
          !presentInView &&
          throwPhase !== 'wrapped-reward' && (
            <div
              ref={edgeArrowDomRef}
              className="absolute left-0 top-0 z-25 pointer-events-none transition-opacity duration-150"
              style={{
                transform: `translate3d(${anchorProjectionRef.current.edgeX.toFixed(
                  1
                )}px, ${anchorProjectionRef.current.edgeY.toFixed(1)}px, 0) translate3d(-50%, -50%, 0)`,
                willChange: 'transform',
              }}
            >
              <div className="flex flex-col items-center gap-1">
                <div className="w-11 h-11 rounded-2xl bg-[#0c2d57]/90 border-2 border-amber-300 shadow-[0_6px_18px_rgba(12,45,87,0.55)] backdrop-blur-md flex items-center justify-center">
                  <div
                    ref={edgeChevronDomRef}
                    style={{
                      transform: `rotate(${(anchorProjectionRef.current.arrowAngleDeg + 90).toFixed(
                        1
                      )}deg)`,
                      willChange: 'transform',
                    }}
                  >
                    <ArrowUp className="w-5 h-5 text-amber-300 stroke-[3]" />
                  </div>
                </div>
                {offScreenCue.cue && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#0c2d57]/90 text-white text-[11px] font-bold tracking-tight whitespace-nowrap shadow-md backdrop-blur-md">
                    {offScreenCue.cue}
                  </span>
                )}
              </div>
            </div>
          )}
      </div>

      {/* 60FPS SPARKLE, IMPACT BURST & CONFETTI PARTICLE OVERLAY */}
      <GiftHuntVfxCanvas ref={vfxRef} className="absolute inset-0 z-[35] pointer-events-none" />

      {/* ==================================================================== */}
      {/* WRAPPED GIFT REWARD OVERLAY (AFTER YOU CATCH THE SHARED PRESENT!)    */}
      {/* ==================================================================== */}
      {throwPhase === 'wrapped-reward' && lastCatchReward && (
        <div className="relative z-30 flex-1 flex flex-col items-center justify-center px-5 text-center">
          <div className="flex flex-col items-center space-y-2">
            {lastCatchReward.isTreasureBox ? (
              <>
                <div className="relative flex items-center justify-center">
                  <div
                    className="absolute w-52 h-52 rounded-full blur-2xl opacity-75 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(250,204,21,0.95) 0%, rgba(245,158,11,0.35) 55%, transparent 78%)',
                    }}
                  />
                  {openTreasureChestCutout && (
                    <img
                      src={openTreasureChestCutout}
                      alt="Open Treasure Box"
                      className="relative z-10 w-52 h-52 object-contain drop-shadow-[0_0_34px_rgba(250,204,21,0.96)]"
                      style={{
                        animation: 'giftRevealPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                      }}
                    />
                  )}
                </div>
                <div className="px-6 py-4 rounded-3xl bg-gradient-to-b from-amber-50 via-white to-yellow-50 border-[3px] border-amber-400 shadow-[0_14px_38px_rgba(245,158,11,0.45)] space-y-1.5 max-w-xs w-full">
                  <div className="text-xs font-black uppercase tracking-widest text-amber-600">
                    Treasure Box Surprise!
                  </div>
                  <div className="text-3xl font-black text-[#0c2d57] tabular-nums leading-tight">
                    {lastCatchReward.surprise?.label || `+${lastCatchReward.coinsEarned} Coins`}
                  </div>
                  {lastCatchReward.surprise?.type === 'swap' &&
                  lastCatchReward.surprise.swappedWithPlayerName ? (
                    <div className="text-sm font-extrabold text-emerald-600 tabular-nums">
                      New Total: {(lastCatchReward.surprise.newTotalGold ?? gold).toLocaleString()}{' '}
                      Coins
                    </div>
                  ) : lastCatchReward.surprise?.type === 'x2' ||
                    lastCatchReward.surprise?.type === 'x3' ? (
                    <div className="text-sm font-extrabold text-emerald-600 tabular-nums">
                      {lastCatchReward.surprise.coinsDelta >= 0 ? '+' : ''}
                      {lastCatchReward.surprise.coinsDelta.toLocaleString()} Coins
                      {typeof lastCatchReward.surprise.newTotalGold === 'number'
                        ? ` · Total ${lastCatchReward.surprise.newTotalGold.toLocaleString()}`
                        : ''}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleCloseWrappedReward}
                    className="mt-2 w-full px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#facc15] to-[#d97706] border-2 border-white text-[#0c2d57] font-black text-sm cursor-pointer shadow-[0_4px_0_#92400e]"
                  >
                    Keep Exploring!
                  </button>
                </div>
              </>
            ) : (
              <>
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
              </>
            )}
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

          {/* BOTTOM-CENTER: EQUIPPED GIFT WRAP ROLL (MOVES ONLY LEFT/RIGHT UNTIL THROWN!) */}
          <div
            data-wrap-launcher="true"
            className="relative flex-1 flex flex-col items-center justify-end"
          >
            {/* Subtle horizontal rail indicator while sliding left/right */}
            {isSwipeAiming && throwPhase === 'idle' && (
              <div className="absolute bottom-9 w-48 max-w-[92%] h-1.5 rounded-full bg-white/25 backdrop-blur-xs pointer-events-none" />
            )}

            <div
              onPointerDown={onRollPointerDown}
              onPointerMove={onRollPointerMove}
              onPointerUp={onRollPointerUp}
              onPointerCancel={onRollPointerCancel}
              onLostPointerCapture={onRollPointerCancel}
              onClick={() => {
                if (didSwipeThrowRef.current) {
                  didSwipeThrowRef.current = false;
                  return;
                }
                if (!sharedGiftPresent || sharedGiftPresent.status === 'caught') {
                  setShowWrapBagModal(true);
                }
              }}
              style={
                {
                  '--throw-start-x': `${throwArcVars.startX}px`,
                  '--throw-dx': `${throwArcVars.dx}px`,
                  '--throw-dy': `${throwArcVars.dy}px`,
                  '--throw-peak': `${throwArcVars.peakLift}px`,
                  '--throw-end-scale': `${throwArcVars.endScale}`,
                  '--throw-spin': `${throwArcVars.spinDeg}deg`,
                  '--throw-miss-x': `${throwArcVars.missDriftX}px`,
                  transform:
                    throwPhase === 'idle'
                      ? `translate3d(${rollOffsetX.toFixed(1)}px, 0px, 0) rotate(${rollAimTiltDeg.toFixed(
                          1
                        )}deg)`
                      : undefined,
                  transition:
                    throwPhase === 'idle' && !isSwipeAiming
                      ? 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)'
                      : undefined,
                  animation:
                    throwPhase === 'throwing'
                      ? 'giftParabolicThrow 0.45s cubic-bezier(0.2, 0.85, 0.35, 1) forwards'
                      : throwPhase === 'missed'
                      ? 'giftMissedArc 0.76s cubic-bezier(0.22, 0.8, 0.38, 1) forwards'
                      : throwPhase === 'bounced'
                      ? 'giftBounceOff 0.58s ease-out forwards'
                      : undefined,
                  willChange: 'transform',
                } as React.CSSProperties
              }
              className={`relative cursor-grab active:cursor-grabbing rounded-full p-1 transition-opacity ${
                throwPhase === 'wrapping' ? 'opacity-0 pointer-events-none' : 'opacity-100'
              }`}
            >
              {(throwPhase === 'throwing' || throwPhase === 'missed') && (
                <div
                  className="absolute -inset-2 rounded-full blur-lg animate-pulse pointer-events-none"
                  style={{ background: selectedWrapDef.glowHex }}
                />
              )}

              <div
                className={`relative w-20 h-20 rounded-full flex items-center justify-center bg-[#0c2d57]/40 border-2 backdrop-blur-xs transition-colors ${
                  isSwipeAiming ? 'border-amber-300 ring-2 ring-amber-300/70' : 'border-white/80'
                }`}
                style={{
                  boxShadow:
                    equippedCount > 0
                      ? `0 0 ${isSwipeAiming ? 32 : 22}px ${selectedWrapDef.glowHex}`
                      : '0 0 12px rgba(12,45,87,0.45)',
                }}
              >
                <GiftWrapRollVisual
                  wrapId={selectedWrapId}
                  className={`w-16 h-16 ${equippedCount === 0 ? 'opacity-45 grayscale' : ''}`}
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
          </div>

          {/* BOTTOM-RIGHT: QUESTIONS ICON BUTTON */}
          <button
            type="button"
            onClick={() => {
              setQuestionFeedback(null);
              setWrapRevealStage('none');
              setShowEarnModal(true);
            }}
            title="Questions"
            aria-label="Questions"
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
      {/* MINIMAL WRAP BAG MODAL (ONLY ICON, NAME & x{count})                  */}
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
                <div className="w-9 h-9 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white flex items-center justify-center shadow">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <h3 className="text-base font-black text-[#0c2d57]">Wrap Bag</h3>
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
                      setShowWrapBagModal(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-2xl border-2 flex items-center gap-3.5 text-left transition cursor-pointer ${
                      isEquipped
                        ? 'bg-sky-100 border-[#0284c7] shadow-md ring-2 ring-[#38bdf8]/60'
                        : 'bg-white hover:bg-sky-50 border-sky-200'
                    } ${count === 0 ? 'opacity-60' : 'opacity-100'}`}
                  >
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-sky-50 to-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
                      <GiftWrapRollVisual wrapId={w.id} className="w-12 h-12" />
                    </div>
                    <span className="flex-1 text-base font-black text-[#0c2d57] truncate">
                      {w.name}
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-black tabular-nums shrink-0 ${
                        count > 0
                          ? isExpensive
                            ? 'bg-amber-400 text-[#0c2d57]'
                            : 'bg-[#0284c7] text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      x{count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FULLSCREEN QUESTIONS SCREEN (NO EXTRA HEADER COPY OR Q1/Q2/Q3 PILLS) */}
      {/* ==================================================================== */}
      {showEarnModal && (
        <div className="fixed inset-0 z-50 w-full h-full flex flex-col bg-gradient-to-b from-[#e0f2fe] via-white to-[#f0f9ff] text-[#0c2d57] overflow-y-auto">
          <GiftHuntVfxCanvas
            ref={quizVfxRef}
            className="fixed inset-0 z-[60] pointer-events-none"
          />
          <div className="flex items-center justify-end px-4 pt-4 pb-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowEarnModal(false)}
              className="p-2.5 rounded-2xl bg-sky-100 hover:bg-sky-200 border-2 border-white text-[#0c2d57] shadow cursor-pointer"
              aria-label="Close questions"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 w-full max-w-xl mx-auto px-5 pb-10 flex flex-col justify-center">
            {questionFeedback ? (
              <div className="space-y-5 text-center">
                {questionFeedback.earnedWrap ? (
                  wrapRevealStage === 'spinning' ? (
                    <div className="relative overflow-hidden p-8 rounded-3xl bg-gradient-to-b from-[#0284c7] via-[#0ea5e9] to-[#38bdf8] border-[3px] border-amber-300 text-white space-y-4 shadow-xl">
                      <div className="relative mx-auto w-32 h-32 flex items-center justify-center">
                        <div
                          className="absolute inset-0 rounded-full border-4 border-dashed border-amber-300"
                          style={{ animation: 'giftRaysSpin 1.1s linear infinite' }}
                        />
                        <div className="w-24 h-24 rounded-full bg-gradient-to-b from-yellow-300 to-amber-500 border-4 border-white shadow-[0_0_32px_rgba(253,224,71,0.95)] flex items-center justify-center animate-bounce">
                          <Gift className="w-12 h-12 text-[#0c2d57]" />
                        </div>
                      </div>
                      <div className="text-sm font-extrabold text-amber-200 uppercase tracking-widest animate-pulse">
                        Revealing Gift Wrap...
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`relative overflow-hidden p-7 rounded-3xl border-[3px] space-y-3 shadow-xl ${
                        GIFT_WRAP_DEFS.find((w) => w.id === questionFeedback.earnedWrap)?.tier ===
                        'expensive'
                          ? 'bg-gradient-to-b from-amber-100 via-yellow-50 to-amber-100 border-amber-400'
                          : 'bg-gradient-to-b from-sky-100 via-white to-sky-50 border-[#38bdf8]'
                      }`}
                    >
                      <div className="relative mx-auto w-36 h-36 flex items-center justify-center">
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
                            className="w-32 h-32"
                          />
                        </div>
                      </div>

                      <h3 className="text-2xl font-black text-[#0c2d57]">
                        {questionFeedback.message}
                      </h3>
                    </div>
                  )
                ) : (
                  <div
                    className={`p-6 rounded-3xl border-2 space-y-2 ${
                      questionFeedback.correct
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-rose-50 border-rose-400'
                    }`}
                  >
                    {questionFeedback.correct ? (
                      <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                    ) : (
                      <XCircle className="w-12 h-12 text-rose-600 mx-auto" />
                    )}
                    <div className="text-xl font-black text-[#0c2d57]">
                      {questionFeedback.message}
                    </div>
                    {questionFeedback.explanation && (
                      <p className="text-sm text-slate-700">{questionFeedback.explanation}</p>
                    )}
                  </div>
                )}

                {wrapRevealStage !== 'spinning' && (
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={advanceToNextQuestion}
                      className="flex-1 py-4 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white font-black text-base shadow-[0_4px_0_#0369a1] cursor-pointer"
                    >
                      Next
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
                        className="flex-1 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-base shadow-[0_4px_0_#047857] cursor-pointer"
                      >
                        Equip & Hunt
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : !currentQuestion ? (
              <div className="p-6 text-center text-base font-bold text-[#0369a1]">
                <HelpCircle className="w-10 h-10 mx-auto mb-3 text-[#0284c7]" />
                No questions loaded in this session yet.
              </div>
            ) : (
              <div className="space-y-5">
                {currentQuestion.type === 'listening' && (
                  <button
                    type="button"
                    onClick={() =>
                      speakTreasurePrompt(currentQuestion.audioText || currentQuestion.prompt, false)
                    }
                    className="w-full py-3.5 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shadow"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Listen</span>
                  </button>
                )}

                {currentQuestion.type === 'grammar-fix' && currentQuestion.incorrectSentence && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 text-sm font-semibold text-rose-900">
                    Fix: "{currentQuestion.incorrectSentence}"
                  </div>
                )}

                {currentQuestion.imageUrl && (
                  <div className="w-full rounded-2xl overflow-hidden bg-white border-2 border-[#bae6fd] p-2 flex items-center justify-center">
                    <img
                      src={currentQuestion.imageUrl}
                      alt="Question visual"
                      referrerPolicy="no-referrer"
                      className="max-h-44 w-auto max-w-full rounded-xl object-contain"
                    />
                  </div>
                )}

                <div className="text-xl sm:text-2xl font-black text-[#0c2d57] leading-snug">
                  {currentQuestion.prompt}
                </div>

                {(currentQuestion.type === 'multiple-choice' ||
                  currentQuestion.type === 'true-false' ||
                  currentQuestion.type === 'image-id' ||
                  currentQuestion.type === 'listening') &&
                Array.isArray(currentQuestion.options) &&
                currentQuestion.options.length > 0 ? (
                  <div className="grid grid-cols-1 gap-3">
                    {currentQuestion.options.map((opt, idx) => {
                      const parsedOpt = splitStudioEmbeddedMedia(opt);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isCheckingAnswer}
                          onClick={() => handleSubmitWrapQuestion(opt)}
                          className="w-full text-left px-5 py-3.5 rounded-2xl bg-white hover:bg-sky-50 border-2 border-[#7dd3fc] hover:border-[#0284c7] text-base font-extrabold text-[#0c2d57] shadow-sm active:scale-[0.99] transition cursor-pointer flex items-center gap-3"
                        >
                          {parsedOpt.media && (
                            <img
                              src={parsedOpt.media}
                              alt={parsedOpt.text || `Option ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-sky-200 bg-sky-50"
                            />
                          )}
                          <span className="flex-1 break-words">
                            {parsedOpt.text || (parsedOpt.media ? `Option ${idx + 1}` : opt)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : currentQuestion.type === 'sentence-order' &&
                  Array.isArray(currentQuestion.words) ? (
                  <div className="space-y-3.5">
                    <div className="min-h-[60px] p-3.5 rounded-2xl bg-white border-2 border-[#7dd3fc] flex flex-wrap gap-2">
                      {selectedWords.length === 0 ? (
                        <span className="text-sm text-slate-400">Tap words in order...</span>
                      ) : (
                        selectedWords.map((w, i) => (
                          <button
                            key={`${w}-${i}`}
                            type="button"
                            onClick={() =>
                              setSelectedWords((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            className="px-3 py-1.5 rounded-xl bg-[#0284c7] text-white text-sm font-bold cursor-pointer"
                          >
                            {w}
                          </button>
                        ))
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {currentQuestion.words.map((w, i) => (
                        <button
                          key={`${w}-${i}`}
                          type="button"
                          onClick={() => setSelectedWords((prev) => [...prev, w])}
                          className="px-3.5 py-2 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0c2d57] text-sm font-bold cursor-pointer"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={selectedWords.length === 0 || isCheckingAnswer}
                      onClick={() => handleSubmitWrapQuestion(selectedWords.join(' '))}
                      className="w-full py-4 rounded-2xl bg-emerald-500 text-white font-black text-base disabled:opacity-50 cursor-pointer"
                    >
                      Check Answer
                    </button>
                  </div>
                ) : currentQuestion.type === 'vocab-match' &&
                  Array.isArray(currentQuestion.pairs) ? (
                  <div className="space-y-3">
                    {currentQuestion.pairs.map((pair) => (
                      <div
                        key={pair.term}
                        className="p-3.5 rounded-2xl bg-white border-2 border-sky-200 flex items-center justify-between gap-2"
                      >
                        <span className="text-sm font-extrabold text-[#0c2d57]">{pair.term}</span>
                        <select
                          value={vocabMatches[pair.term] || ''}
                          onChange={(e) =>
                            setVocabMatches((prev) => ({ ...prev, [pair.term]: e.target.value }))
                          }
                          className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-300 text-sm font-semibold text-[#0c2d57] max-w-[60%]"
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
                      className="w-full py-4 rounded-2xl bg-emerald-500 text-white font-black text-base cursor-pointer"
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
                    className="space-y-3.5"
                  >
                    <input
                      type="text"
                      value={textAnswer}
                      onChange={(e) => setTextAnswer(e.target.value)}
                      placeholder="Type your answer..."
                      className="w-full px-5 py-4 rounded-2xl bg-white border-2 border-[#7dd3fc] text-base font-bold text-[#0c2d57] focus:outline-none focus:border-[#0284c7]"
                    />
                    <button
                      type="submit"
                      disabled={!textAnswer.trim() || isCheckingAnswer}
                      className="w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-black text-base disabled:opacity-50 cursor-pointer"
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
