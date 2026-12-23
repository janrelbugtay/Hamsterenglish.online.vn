import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { Camera, CameraOff, Compass, Radar, Sparkles } from 'lucide-react';
import {
  CHEST_RARITY_CONFIG,
  GraphicsQualityPreset,
  MovementSafetyMode,
  TreasureChestRarity,
  TreasureNode,
} from '../utils/treasureGoTypes';
import { treasureAudio } from '../utils/treasureGoAudio';
import realChestClosedImg from '../assets/images/real_treasure_chest_closed_1798002475658.jpg';
import realChestOpenImg from '../assets/images/real_treasure_chest_open_1798002477786.jpg';
import realRoyalChestImg from '../assets/images/real_treasure_royal_chest_1798002477914.jpg';

export interface TreasureGoChest3DScannerProps {
  treasures: TreasureNode[];
  playerId: string;
  playerTeamId: string;
  qualityPreset: GraphicsQualityPreset;
  movementSafetyMode: MovementSafetyMode;
  onSelectTreasure: (treasure: TreasureNode) => void;
  openingTreasureId?: string | null;
}

interface SpawnedTreasurePopup {
  spawnId: string;
  treasureId: string;
  xPct: number;
  yPct: number;
  scale: number;
  spawnedAt: number;
  expiresAt: number;
  isBursting: boolean;
}

/* ============================================================================
 * Client-side studio-white background removal so real treasure photos float
 * transparently over the live AR camera feed like Pokemon GO encounters.
 * ============================================================================ */
const spriteCutoutCache = new Map<string, string>();

function useTransparentTreasureSprite(src: string): string {
  const [cutoutUrl, setCutoutUrl] = useState<string>(() => spriteCutoutCache.get(src) || src);

  useEffect(() => {
    const cached = spriteCutoutCache.get(src);
    if (cached) {
      setCutoutUrl(cached);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const maxDim = 512;
        const naturalW = img.naturalWidth || img.width || 512;
        const naturalH = img.naturalHeight || img.height || 512;
        const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
        const w = Math.max(1, Math.round(naturalW * scale));
        const h = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        const visited = new Uint8Array(w * h);
        const isBg = new Uint8Array(w * h);
        const queue = new Int32Array(w * h * 2);
        let qHead = 0;
        let qTail = 0;

        const enqueue = (x: number, y: number) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const idx = y * w + x;
          if (visited[idx]) return;
          visited[idx] = 1;
          queue[qTail++] = x;
          queue[qTail++] = y;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        // Flood-fill pure & near-white studio background from outer borders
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
          if (minC >= 230 && maxC - minC <= 26) {
            isBg[idx] = 1;
            enqueue(x + 1, y);
            enqueue(x - 1, y);
            enqueue(x, y + 1);
            enqueue(x, y - 1);
          }
        }

        // Gentle secondary pass along bottom floor shadow zone (neutral light gray)
        const shadowStartY = Math.floor(h * 0.72);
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
          if (minC >= 198 && maxC - minC <= 18) {
            shadowVisited[idx] = 1;
            isBg[idx] = 1;
            queue[sTail++] = x;
            queue[sTail++] = y;
          }
        };

        for (let y = shadowStartY; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (!isBg[y * w + x]) continue;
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
              // Feather bright anti-aliased edge pixels touching the transparent background
              let touchesBg = false;
              if (x > 0 && isBg[idx - 1]) touchesBg = true;
              else if (x < w - 1 && isBg[idx + 1]) touchesBg = true;
              else if (y > 0 && isBg[idx - w]) touchesBg = true;
              else if (y < h - 1 && isBg[idx + w]) touchesBg = true;

              if (touchesBg) {
                const brightness = (data[p] + data[p + 1] + data[p + 2]) / 3;
                const spread =
                  Math.max(data[p], data[p + 1], data[p + 2]) -
                  Math.min(data[p], data[p + 1], data[p + 2]);
                if (brightness > 210 && spread <= 28) {
                  data[p + 3] = Math.max(0, Math.round(255 * (1 - (brightness - 205) / 45)));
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
          const pad = 6;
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
            const result = trimmed.toDataURL('image/png');
            spriteCutoutCache.set(src, result);
            if (!cancelled) setCutoutUrl(result);
            return;
          }
        }

        const fallback = canvas.toDataURL('image/png');
        spriteCutoutCache.set(src, fallback);
        if (!cancelled) setCutoutUrl(fallback);
      } catch {
        // Keep original src fallback
      }
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  return cutoutUrl;
}

function getChestSpriteForRarity(
  rarity: TreasureChestRarity,
  isOpen: boolean,
  sprites: { closed: string; open: string; royal: string }
): string {
  if (isOpen) return sprites.open;
  if (rarity === 'diamond' || rarity === 'legendary') return sprites.royal;
  return sprites.closed;
}

export const TreasureGoChest3DScanner: React.FC<TreasureGoChest3DScannerProps> = ({
  treasures,
  playerId,
  playerTeamId,
  movementSafetyMode,
  onSelectTreasure,
  openingTreasureId,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activePopups, setActivePopups] = useState<SpawnedTreasurePopup[]>([]);
  const [radarPingKey, setRadarPingKey] = useState<number>(0);
  const [discoveryBanner, setDiscoveryBanner] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const closedSprite = useTransparentTreasureSprite(realChestClosedImg);
  const openSprite = useTransparentTreasureSprite(realChestOpenImg);
  const royalSprite = useTransparentTreasureSprite(realRoyalChestImg);

  const sprites = useMemo(
    () => ({ closed: closedSprite, open: openSprite, royal: royalSprite }),
    [closedSprite, openSprite, royalSprite]
  );

  const headingRef = useRef<number>(0);
  const scanTravelRef = useRef<number>(0);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const bannerTimerRef = useRef<number | null>(null);

  // Uncollected treasures available for this student
  const availableTreasures = useMemo(() => {
    return treasures.filter((t) => {
      if (!t.visible) return false;
      if (t.collectedByPlayerIds.includes(playerId)) return false;
      if (!t.multiTeamCollectible && t.status === 'collected') return false;
      if (t.multiTeamCollectible && t.collectedByTeamIds.includes(playerTeamId)) return false;
      return true;
    });
  }, [treasures, playerId, playerTeamId]);

  const availableTreasuresRef = useRef<TreasureNode[]>(availableTreasures);
  availableTreasuresRef.current = availableTreasures;

  const availableMap = useMemo(() => {
    const map = new Map<string, TreasureNode>();
    availableTreasures.forEach((t) => map.set(t.id, t));
    return map;
  }, [availableTreasures]);

  const showDiscoveryAlert = useCallback((text: string) => {
    setDiscoveryBanner(text);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setDiscoveryBanner(null);
    }, 2600);
  }, []);

  // Spawn a random treasure popup in a non-overlapping spot on the AR screen (like Pokemon GO!)
  const spawnRandomTreasure = useCallback(
    (forceRadarPing = false) => {
      const pool = availableTreasuresRef.current;
      if (pool.length === 0) return;

      if (forceRadarPing) {
        setRadarPingKey((k) => k + 1);
      }

      setActivePopups((prev) => {
        const now = Date.now();
        const alive = prev.filter(
          (item) =>
            item.expiresAt > now &&
            pool.some((t) => t.id === item.treasureId)
        );
        if (alive.length >= 2) return alive;

        const shownIds = new Set(alive.map((p) => p.treasureId));
        const candidates = pool.filter((t) => !shownIds.has(t.id));
        if (candidates.length === 0) return alive;

        const chosen = candidates[Math.floor(Math.random() * candidates.length)];

        // Pick a random screen spot avoiding overlap with any currently popped-up chest
        let xPct = 24 + Math.random() * 52;
        let yPct = 28 + Math.random() * 34;
        for (let tries = 0; tries < 8; tries++) {
          const cx = 22 + Math.random() * 56;
          const cy = 28 + Math.random() * 34;
          const overlaps = alive.some(
            (p) => Math.hypot(p.xPct - cx, p.yPct - cy) < 28
          );
          if (!overlaps) {
            xPct = cx;
            yPct = cy;
            break;
          }
        }

        const lifetimeMs = 14000 + Math.floor(Math.random() * 6000);
        const nextPopup: SpawnedTreasurePopup = {
          spawnId: `sp-${chosen.id}-${now}`,
          treasureId: chosen.id,
          xPct,
          yPct,
          scale: 0.92 + Math.random() * 0.18,
          spawnedAt: now,
          expiresAt: now + lifetimeMs,
          isBursting: false,
        };

        const rarityLabel = CHEST_RARITY_CONFIG[chosen.rarity].label;
        showDiscoveryAlert(`A ${rarityLabel} popped up nearby! Tap to open!`);
        treasureAudio.playTreasureDetected();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate([35, 30, 55]);
          } catch {}
        }

        return [...alive, nextPopup];
      });
    },
    [showDiscoveryAlert]
  );

  // Rear AR camera startup / shutdown
  const startRearCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraActive(false);
      setCameraNotice('AR Radar Mode · Move or swipe to discover treasures');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraNotice(null);
    } catch {
      setCameraActive(false);
      setCameraNotice('Camera off · Swipe or move phone to scan');
    }
  }, []);

  const stopRearCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    startRearCamera();
    return () => {
      stopRearCamera();
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, [startRearCamera, stopRearCamera]);

  // Device orientation gyro + parallax (moving phone around triggers random spawns like Pokemon GO)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastAlpha: number | null = null;
    let lastTick = 0;

    const handleOrientation = (ev: DeviceOrientationEvent) => {
      if (dragRef.current.active) return;
      if (typeof ev.alpha !== 'number') return;
      const now = performance.now();
      if (now - lastTick < 50) return;
      lastTick = now;

      const nextHeading = (360 - ev.alpha) % 360;
      if (lastAlpha !== null) {
        let delta = nextHeading - lastAlpha;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        scanTravelRef.current += Math.abs(delta);
        setParallax((p) => ({
          x: Math.max(-24, Math.min(24, p.x - delta * 0.45)),
          y:
            typeof ev.beta === 'number'
              ? Math.max(-16, Math.min(16, (ev.beta - 65) * 0.35))
              : p.y,
        }));
      }
      lastAlpha = nextHeading;
      headingRef.current = nextHeading;
      setHeadingDeg(Math.round(nextHeading));

      // Moving phone ~32° triggers a wild treasure popup!
      if (scanTravelRef.current >= 32) {
        scanTravelRef.current = 0;
        spawnRandomTreasure(true);
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [spawnRandomTreasure]);

  // Organic Pokemon GO random popup & despawn loop
  useEffect(() => {
    if (availableTreasures.length === 0) {
      setActivePopups([]);
      return;
    }

    // Prune any collected chests immediately
    setActivePopups((prev) =>
      prev.filter((p) => availableTreasures.some((t) => t.id === p.treasureId))
    );

    // Quick initial pop-up after scanning sweep
    const initialTimer = window.setTimeout(() => {
      spawnRandomTreasure(true);
    }, 1100);

    // Continuous random encounter timer + cleanup of expired spawns
    let spawnTimeoutId: number | null = null;
    const scheduleNextSpawn = () => {
      const delay = 2800 + Math.floor(Math.random() * 2400);
      spawnTimeoutId = window.setTimeout(() => {
        if (!openingTreasureId) {
          spawnRandomTreasure(false);
        }
        scheduleNextSpawn();
      }, delay);
    };
    scheduleNextSpawn();

    const expiryInterval = window.setInterval(() => {
      const now = Date.now();
      setActivePopups((prev) => prev.filter((p) => p.expiresAt > now || p.isBursting));
    }, 1000);

    return () => {
      window.clearTimeout(initialTimer);
      if (spawnTimeoutId) window.clearTimeout(spawnTimeoutId);
      window.clearInterval(expiryInterval);
    };
  }, [availableTreasures, openingTreasureId, spawnRandomTreasure]);

  // Pointer drag to look around (desktop or seated desk mode)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;

    headingRef.current = (headingRef.current - dx * 0.35 + 360) % 360;
    setHeadingDeg(Math.round(headingRef.current));
    setParallax((p) => ({
      x: Math.max(-28, Math.min(28, p.x + dx * 0.14)),
      y: Math.max(-18, Math.min(18, p.y + dy * 0.12)),
    }));

    scanTravelRef.current += Math.abs(dx) * 0.28;
    if (scanTravelRef.current >= 42) {
      scanTravelRef.current = 0;
      spawnRandomTreasure(true);
    }
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  // Tapping a popped-up real treasure chest bursts it open with gold & launches the question!
  const handleTapTreasurePopup = (popup: SpawnedTreasurePopup, treasure: TreasureNode) => {
    if (popup.isBursting) return;
    treasureAudio.playChestOpen(treasure.rarity);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([45, 25, 70]);
      } catch {}
    }

    setActivePopups((prev) =>
      prev.map((item) =>
        item.spawnId === popup.spawnId ? { ...item, isBursting: true } : item
      )
    );

    window.setTimeout(() => {
      onSelectTreasure(treasure);
      // Reset bursting visual once modal opens (collected chests auto-prune via props)
      setActivePopups((prev) =>
        prev.map((item) =>
          item.spawnId === popup.spawnId ? { ...item, isBursting: false } : item
        )
      );
    }, 340);
  };

  const handleManualRadarPulse = () => {
    treasureAudio.playScanPulse();
    setRadarPingKey((k) => k + 1);
    if (activePopups.length < 2) {
      window.setTimeout(() => spawnRandomTreasure(false), 380);
    } else {
      showDiscoveryAlert('Treasures detected on screen! Tap a chest to open!');
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative w-full h-full min-h-[500px] rounded-3xl overflow-hidden bg-[#061120] border border-slate-800 select-none touch-none"
    >
      {/* Inline keyframes for authentic Pokemon GO pop-in, radar ring & float bob */}
      <style>{`
        @keyframes tgChestPopIn {
          0% { opacity: 0; transform: translate(-50%, -50%) scale(0.18) translateY(28px); }
          68% { opacity: 1; transform: translate(-50%, -50%) scale(1.1) translateY(-6px); }
          100% { opacity: 1; transform: translate(-50%, -50%) scale(1) translateY(0); }
        }
        @keyframes tgChestFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-9px); }
        }
        @keyframes tgRadarWave {
          0% { transform: translate(-50%, -50%) scale(0.15); opacity: 0.85; }
          100% { transform: translate(-50%, -50%) scale(2.6); opacity: 0; }
        }
        @keyframes tgGroundRing {
          0% { transform: translate(-50%, -50%) scale(0.55); opacity: 0.9; }
          100% { transform: translate(-50%, -50%) scale(1.65); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tg-float-anim, .tg-radar-anim, .tg-ring-anim { animation: none !important; }
        }
      `}</style>

      {/* Live Rear Camera Feed */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 ${
          cameraActive ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Atmospheric 360° Classroom Exploration Backdrop when Camera is Off */}
      {!cameraActive && (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 24%, #133b6b 0%, #091b34 55%, #040c18 100%)',
          }}
        >
          {/* Moving AR horizon & perspective floor grid */}
          <div
            className="absolute inset-x-[-20%] bottom-[-8%] h-[58%] opacity-35"
            style={{
              backgroundImage:
                'linear-gradient(rgba(56,189,248,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.35) 1px, transparent 1px)',
              backgroundSize: '42px 42px',
              transform: `perspective(360px) rotateX(62deg) translateX(${parallax.x * 1.4}px)`,
            }}
          />
          <div
            className="absolute inset-x-0 top-[44%] h-px bg-gradient-to-r from-transparent via-sky-400/50 to-transparent"
          />
        </div>
      )}

      {/* Subtle top & bottom contrast scrims for outdoor/classroom legibility */}
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none z-10" />
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none z-10" />

      {/* Expanding Pokemon GO Radar Wave */}
      <div
        key={`radar-${radarPingKey}`}
        className="tg-radar-anim pointer-events-none absolute left-1/2 top-1/2 w-56 h-56 rounded-full border-[3px] border-amber-300/80 shadow-[0_0_28px_rgba(251,191,36,0.45)] z-10"
        style={{
          animation: 'tgRadarWave 1.45s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      />

      {/* Idle Scanning Reticle when waiting for next wild treasure spawn */}
      {activePopups.length === 0 && availableTreasures.length > 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-10 px-6 text-center">
          <div className="relative w-32 h-32 flex items-center justify-center">
            <div
              className="tg-ring-anim absolute left-1/2 top-1/2 w-28 h-28 rounded-full border-2 border-sky-300/75"
              style={{ animation: 'tgGroundRing 2s ease-out infinite' }}
            />
            <div
              className="tg-ring-anim absolute left-1/2 top-1/2 w-28 h-28 rounded-full border-2 border-amber-300/70"
              style={{ animation: 'tgGroundRing 2s ease-out 0.7s infinite' }}
            />
            <div className="w-16 h-16 rounded-full bg-[#071122]/80 border-2 border-amber-400/80 flex items-center justify-center shadow-lg">
              <Radar className="w-7 h-7 text-amber-300 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
          </div>
          <p className="mt-4 text-sm font-extrabold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
            {movementSafetyMode === 'stationary-desk'
              ? 'Swipe or turn slowly to spot hidden treasures...'
              : 'Move your phone around to discover hidden treasures...'}
          </p>
        </div>
      )}

      {/* RANDOMLY POPPED-UP REAL TREASURE CHESTS (Pokemon GO Encounter Layer) */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        {activePopups.map((popup) => {
          const treasure = availableMap.get(popup.treasureId);
          if (!treasure) return null;
          const conf = CHEST_RARITY_CONFIG[treasure.rarity];
          const isOpenVisual = popup.isBursting || openingTreasureId === treasure.id;
          const imgSrc = getChestSpriteForRarity(treasure.rarity, isOpenVisual, sprites);
          const hasImgError = failedImages[popup.spawnId];

          return (
            <div
              key={popup.spawnId}
              style={{
                left: `calc(${popup.xPct}% + ${parallax.x * 0.45}px)`,
                top: `calc(${popup.yPct}% + ${parallax.y * 0.35}px)`,
                animation: 'tgChestPopIn 0.48s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleTapTreasurePopup(popup, treasure);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                className="group relative flex flex-col items-center focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 rounded-3xl p-2 cursor-pointer active:scale-95 transition-transform"
                style={{ transform: `scale(${popup.scale})` }}
                aria-label={`Open ${conf.label} worth ${treasure.rewardGold} gold`}
              >
                {/* Pokemon GO Concentric Ground Radar Rings beneath the real chest */}
                <div className="pointer-events-none absolute left-1/2 bottom-9 w-36 h-12 -translate-x-1/2">
                  <div
                    className="tg-ring-anim absolute left-1/2 top-1/2 w-28 h-10 rounded-full border-[2.5px]"
                    style={{
                      borderColor: conf.glowHex,
                      animation: 'tgGroundRing 1.9s ease-out infinite',
                    }}
                  />
                  <div
                    className="tg-ring-anim absolute left-1/2 top-1/2 w-28 h-10 rounded-full border-[2px]"
                    style={{
                      borderColor: '#FFFFFF',
                      animation: 'tgGroundRing 1.9s ease-out 0.65s infinite',
                    }}
                  />
                  <div
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-7 rounded-full blur-md opacity-70"
                    style={{ backgroundColor: conf.glowHex }}
                  />
                </div>

                {/* Golden burst flash when tapped */}
                {isOpenVisual && (
                  <div
                    className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 rounded-full blur-2xl opacity-90"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(254,240,138,0.95) 0%, rgba(245,158,11,0.45) 50%, transparent 75%)',
                    }}
                  />
                )}

                {/* Real Photorealistic Treasure Chest Image (Transparent Cutout) */}
                <div
                  className="tg-float-anim relative w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center"
                  style={{ animation: 'tgChestFloat 2.6s ease-in-out infinite' }}
                >
                  {!hasImgError ? (
                    <img
                      src={imgSrc}
                      alt={isOpenVisual ? 'Open treasure chest overflowing with gold' : conf.label}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [popup.spawnId]: true }))
                      }
                      className={`w-full h-full object-contain select-none pointer-events-none transition-transform duration-200 ${
                        isOpenVisual ? 'scale-115' : 'group-hover:scale-105'
                      }`}
                      style={{
                        filter: `drop-shadow(0 12px 18px rgba(0,0,0,0.65)) drop-shadow(0 0 14px ${conf.glowHex}88)`,
                      }}
                    />
                  ) : (
                    <div
                      className="w-24 h-24 rounded-2xl border-2 border-amber-300 flex flex-col items-center justify-center bg-[#0B1528]/90 text-amber-300 shadow-xl"
                    >
                      <Sparkles className="w-8 h-8" />
                      <span className="text-[11px] font-black mt-1">TREASURE</span>
                    </div>
                  )}
                </div>

                {/* Crisp Tap-to-Open Label */}
                <div className="mt-0.5 px-3 py-1 rounded-xl bg-[#071122]/90 border border-amber-300/80 shadow-lg text-center whitespace-nowrap">
                  <div className="text-[11px] font-black text-amber-300 leading-tight">
                    {isOpenVisual ? 'OPENING TREASURE!' : `${conf.label}`}
                  </div>
                  <div className="text-[10px] font-bold text-white/95 tabular-nums leading-tight">
                    +{treasure.rewardGold} Gold · Tap to Open
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Top Compact AR Compass Bar */}
      <div className="absolute top-3 inset-x-3 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="px-3.5 py-2 rounded-xl bg-[#071122]/85 border border-white/15 text-xs font-bold text-white tabular-nums inline-flex items-center gap-2 pointer-events-auto shadow-md">
          <Compass className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-amber-300">{headingDeg}°</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span>
            {availableTreasures.length} {availableTreasures.length === 1 ? 'Chest' : 'Chests'} Left
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (cameraActive) stopRearCamera();
            else startRearCamera();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#071122]/85 border border-white/15 text-white hover:bg-[#0d1e3a] transition-colors inline-flex items-center justify-center gap-1.5 pointer-events-auto cursor-pointer shadow-md"
          title={cameraActive ? 'Turn off AR Camera' : 'Turn on AR Camera'}
        >
          {cameraActive ? (
            <Camera className="w-4 h-4 text-emerald-400" />
          ) : (
            <CameraOff className="w-4 h-4 text-slate-300" />
          )}
          <span className="text-xs font-bold whitespace-nowrap">
            {cameraActive ? 'AR On' : 'Camera'}
          </span>
        </button>
      </div>

      {/* Wild Treasure Pop-Up Alert Banner */}
      {discoveryBanner && (
        <div className="absolute top-16 inset-x-4 z-30 flex justify-center pointer-events-none">
          <div className="px-4 py-2 rounded-2xl bg-amber-400 text-slate-950 text-xs font-black shadow-xl border-2 border-white text-center">
            {discoveryBanner}
          </div>
        </div>
      )}

      {/* Bottom Thumb-Zone Radar Control Bar */}
      <div className="absolute bottom-3 inset-x-3 z-30 flex flex-col gap-2 pointer-events-none">
        {cameraNotice && (
          <div className="self-center px-3 py-1 rounded-lg bg-[#071122]/85 border border-white/10 text-[11px] font-medium text-sky-200 text-center">
            {cameraNotice}
          </div>
        )}

        {availableTreasures.length > 0 ? (
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#071122]/90 border border-white/15 flex items-center justify-between gap-3 pointer-events-auto shadow-lg">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-amber-300 truncate">
                {activePopups.length > 0
                  ? `${activePopups.length} Real ${activePopups.length === 1 ? 'Treasure' : 'Treasures'} Spotted!`
                  : 'Scanning Classroom Surroundings...'}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {activePopups.length > 0
                  ? 'Tap any popped-up chest to unlock its challenge!'
                  : 'Move your phone or tap Scan Pulse to reveal one!'}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleManualRadarPulse();
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 text-xs font-black whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-md transition cursor-pointer"
            >
              <Radar className="w-4 h-4" />
              <span>Scan Pulse</span>
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#071122]/92 border border-emerald-400/60 text-center text-xs font-bold text-emerald-300 pointer-events-auto">
            All hidden classroom treasures unlocked! Check your Rewards and Standings!
          </div>
        )}
      </div>
    </div>
  );
};
