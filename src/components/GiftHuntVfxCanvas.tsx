import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

type ParticleShape = 'sparkle' | 'confetti' | 'ring' | 'dust' | 'shard';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  endSize?: number;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  life: number;
  maxLife: number;
  color: string;
  secondaryColor?: string;
  shape: ParticleShape;
  swirlTarget?: { x: number; y: number; pull: number };
}

interface ArcTrailPoint {
  x: number;
  y: number;
  ts: number;
}

interface ArcTrailJob {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  peakLift: number;
  color: string;
  startTime: number;
  durationMs: number;
  lastSpawnAt: number;
  points: ArcTrailPoint[];
}

export interface GiftHuntVfxHandle {
  emitSpawnBloom: (x: number, y: number, accentHex: string, scale?: number) => void;
  emitAmbientSparkle: (x: number, y: number, accentHex: string, scale?: number) => void;
  emitThrowArcTrail: (
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    peakLift: number,
    color: string,
    durationMs?: number
  ) => void;
  emitMissPuff: (x: number, y: number) => void;
  emitPartialWrapHit: (x: number, y: number, accentHex: string, scale?: number) => void;
  emitImpactBurst: (
    x: number,
    y: number,
    accentHex: string,
    scale?: number,
    isRareWrap?: boolean
  ) => void;
  emitBounceSparks: (x: number, y: number) => void;
  emitWrapSwirl: (x: number, y: number, accentHex: string, scale?: number) => void;
  emitCatchConfetti: (
    x: number,
    y: number,
    rarity: 'common' | 'rare' | 'epic' | 'legendary'
  ) => void;
  emitModalRevealBurst: (isRareWrap: boolean) => void;
}

interface GiftHuntVfxCanvasProps {
  className?: string;
}

const MAX_PARTICLES = 155;

const CONFETTI_PALETTE_STANDARD = [
  '#38bdf8',
  '#fbbf24',
  '#f43f5e',
  '#34d399',
  '#ffffff',
  '#0ea5e9',
];

const CONFETTI_PALETTE_RARE = [
  '#fbbf24',
  '#fde047',
  '#a855f7',
  '#ec4899',
  '#38bdf8',
  '#ffffff',
];

export function triggerGiftHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {}
}

export const GiftHuntVfxCanvas = forwardRef<GiftHuntVfxHandle, GiftHuntVfxCanvasProps>(
  ({ className = 'absolute inset-0 z-30 pointer-events-none' }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const particlesRef = useRef<Particle[]>([]);
    const trailJobsRef = useRef<ArcTrailJob[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastTsRef = useRef<number>(0);
    const sizeRef = useRef<{ w: number; h: number }>({ w: 390, h: 700 });
    const reducedMotionRef = useRef<boolean>(false);

    useEffect(() => {
      if (typeof window === 'undefined' || !window.matchMedia) return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      reducedMotionRef.current = mq.matches;
      const onChange = (e: MediaQueryListEvent) => {
        reducedMotionRef.current = e.matches;
      };
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }, []);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || typeof window === 'undefined') return;

      const syncSize = () => {
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        sizeRef.current = { w, h };
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      };

      syncSize();
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
      ro?.observe(canvas);
      window.addEventListener('resize', syncSize);

      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', syncSize);
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }, []);

    const pushParticles = (items: Particle[]) => {
      const pool = particlesRef.current;
      for (let i = 0; i < items.length; i++) {
        pool.push(items[i]);
      }
      if (pool.length > MAX_PARTICLES) {
        pool.splice(0, pool.length - MAX_PARTICLES);
      }
    };

    const drawSparkle = (ctx: CanvasRenderingContext2D, size: number) => {
      const inner = size * 0.28;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? size : inner;
        const angle = (i * Math.PI) / 4;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };

    const wakeLoop = () => {
      if (rafRef.current !== null || typeof window === 'undefined') return;
      lastTsRef.current = performance.now();

      const frame = (ts: number) => {
        const canvas = canvasRef.current;
        if (!canvas) {
          rafRef.current = null;
          return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          rafRef.current = null;
          return;
        }

        const dt = Math.min(0.05, Math.max(0.004, (ts - lastTsRef.current) / 1000));
        lastTsRef.current = ts;

        const { w, h } = sizeRef.current;
        ctx.clearRect(0, 0, w, h);

        // Process active parabolic throw comet ribbons & directional sparkle trails
        const trails = trailJobsRef.current;
        const trailFadeMs = 210;
        for (let i = trails.length - 1; i >= 0; i--) {
          const job = trails[i];
          const elapsed = ts - job.startTime;
          const progress = elapsed / job.durationMs;

          if (progress <= 1.02) {
            const u = Math.max(0, Math.min(1, progress));
            const inv = 1 - u;
            const ctrlX = job.startX + (job.endX - job.startX) * 0.54;
            const ctrlY = job.startY + (job.endY - job.startY) * 0.65 + job.peakLift;
            const px = inv * inv * job.startX + 2 * inv * u * ctrlX + u * u * job.endX;
            const py = inv * inv * job.startY + 2 * inv * u * ctrlY + u * u * job.endY;

            // Derivative tangent along the Bezier arc for motion-following streaks
            const tx = 2 * inv * (ctrlX - job.startX) + 2 * u * (job.endX - ctrlX);
            const ty = 2 * inv * (ctrlY - job.startY) + 2 * u * (job.endY - ctrlY);
            const tLen = Math.hypot(tx, ty) || 1;
            const dirX = tx / tLen;
            const dirY = ty / tLen;

            job.points.push({ x: px, y: py, ts });

            if (ts - job.lastSpawnAt >= (reducedMotionRef.current ? 42 : 16)) {
              job.lastSpawnAt = ts;
              const count = reducedMotionRef.current ? 1 : 2;
              const spawned: Particle[] = [];
              for (let k = 0; k < count; k++) {
                const spread = (Math.random() - 0.5) * 24;
                const perpX = -dirY;
                const perpY = dirX;
                spawned.push({
                  x: px + perpX * spread * 0.45,
                  y: py + perpY * spread * 0.45,
                  vx: -dirX * (55 + Math.random() * 55) + perpX * spread,
                  vy: -dirY * (55 + Math.random() * 55) + perpY * spread,
                  gravity: 48,
                  drag: 0.92,
                  size: k === 0 ? 5.2 + Math.random() * 4.2 : 4 + Math.random() * 3.5,
                  rotation: Math.random() * Math.PI * 2,
                  vRot: (Math.random() - 0.5) * 7,
                  tilt: 0,
                  vTilt: 0,
                  life: 0,
                  maxLife: 0.3 + Math.random() * 0.2,
                  color: k === 0 ? job.color : '#fef08a',
                  secondaryColor: '#ffffff',
                  shape: k === 0 ? 'sparkle' : 'shard',
                });
              }
              pushParticles(spawned);
            }
          }

          // Prune aged trail tail points
          while (job.points.length > 0 && ts - job.points[0].ts > trailFadeMs) {
            job.points.shift();
          }

          // Render smooth tapered glowing ribbon comet following the thrown wrap
          if (job.points.length >= 2) {
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let j = 1; j < job.points.length; j++) {
              const p0 = job.points[j - 1];
              const p1 = job.points[j];
              const ageRatio = 1 - Math.min(1, (ts - p1.ts) / trailFadeMs);
              const segRatio = j / (job.points.length - 1);
              const alpha = ageRatio * segRatio;
              if (alpha <= 0.02) continue;

              // Outer colored motion ribbon glow
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = job.color;
              ctx.globalAlpha = alpha * 0.62;
              ctx.lineWidth = Math.max(2, 16 * segRatio * ageRatio);
              ctx.shadowColor = job.color;
              ctx.shadowBlur = 14;
              ctx.stroke();

              // Crisp bright inner core streak
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = '#ffffff';
              ctx.globalAlpha = alpha * 0.85;
              ctx.lineWidth = Math.max(1, 6.5 * segRatio * ageRatio);
              ctx.shadowBlur = 0;
              ctx.stroke();
            }
            ctx.restore();
          }

          if (progress >= 1 && job.points.length === 0) {
            trails.splice(i, 1);
          }
        }

        // Update and render all particles
        const pool = particlesRef.current;
        for (let i = pool.length - 1; i >= 0; i--) {
          const p = pool[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            pool.splice(i, 1);
            continue;
          }

          const t = p.life / p.maxLife;
          const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;

          if (p.swirlTarget) {
            const dx = p.swirlTarget.x - p.x;
            const dy = p.swirlTarget.y - p.y;
            const dist = Math.hypot(dx, dy) || 1;
            // Tangential orbit + inward pull around toy
            p.vx += ((dx / dist) * p.swirlTarget.pull - (dy / dist) * (p.swirlTarget.pull * 0.72)) * dt;
            p.vy += ((dy / dist) * p.swirlTarget.pull + (dx / dist) * (p.swirlTarget.pull * 0.72)) * dt;
          }

          const dragStep = Math.pow(p.drag, dt * 60);
          p.vx *= dragStep;
          p.vy = p.vy * dragStep + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt;
          p.tilt += p.vTilt * dt;

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, fade));

          if (p.shape === 'ring') {
            const radius = p.size + ((p.endSize ?? p.size * 3.2) - p.size) * (1 - Math.pow(1 - t, 3));
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(2, radius), 0, Math.PI * 2);
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1.5, 5.5 * (1 - t));
            ctx.stroke();
          } else if (p.shape === 'dust') {
            const radius = p.size * (0.75 + t * 0.95);
            const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, radius);
            grad.addColorStop(0, p.color);
            grad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.shape === 'confetti') {
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            const flutterScaleY = Math.max(0.22, Math.abs(Math.cos(p.tilt)));
            ctx.scale(1, flutterScaleY);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size * 0.65, -p.size * 0.36, p.size * 1.3, p.size * 0.72);
          } else if (p.shape === 'shard') {
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.atan2(p.vy, p.vx));
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.moveTo(p.size * 1.4, 0);
            ctx.lineTo(-p.size * 0.9, p.size * 0.34);
            ctx.lineTo(-p.size * 0.9, -p.size * 0.34);
            ctx.closePath();
            ctx.fill();
          } else {
            // 4-point glowing star sparkle
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            const pulse = 0.72 + Math.sin(t * Math.PI) * 0.45;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.secondaryColor || p.color;
            ctx.shadowBlur = 10;
            drawSparkle(ctx, p.size * pulse);
          }

          ctx.restore();
        }

        if (pool.length > 0 || trails.length > 0) {
          rafRef.current = window.requestAnimationFrame(frame);
        } else {
          rafRef.current = null;
        }
      };

      rafRef.current = window.requestAnimationFrame(frame);
    };

    useImperativeHandle(ref, () => ({
      emitSpawnBloom(x, y, accentHex, scale = 1) {
        const s = Math.max(0.55, Math.min(1.5, scale));
        const density = reducedMotionRef.current ? 0.5 : 1;
        const count = Math.round(18 * density);
        const items: Particle[] = [
          {
            x,
            y: y + 18 * s,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 16 * s,
            endSize: 82 * s,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.58,
            color: accentHex,
            shape: 'ring',
          },
        ];

        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
          const speed = (55 + Math.random() * 95) * s;
          items.push({
            x: x + (Math.random() - 0.5) * 32 * s,
            y: y + 12 * s + (Math.random() - 0.5) * 16 * s,
            vx: Math.cos(angle) * speed * 0.72,
            vy: -Math.abs(Math.sin(angle) * speed) - 38 * s,
            gravity: 95,
            drag: 0.95,
            size: (5 + Math.random() * 5.5) * s,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 5,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.65 + Math.random() * 0.38,
            color: i % 2 === 0 ? '#fef08a' : accentHex,
            secondaryColor: '#ffffff',
            shape: 'sparkle',
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitAmbientSparkle(x, y, accentHex, scale = 1) {
        if (reducedMotionRef.current) return;
        const s = Math.max(0.5, Math.min(1.5, scale));
        const items: Particle[] = [];
        for (let i = 0; i < 2; i++) {
          items.push({
            x: x + (Math.random() - 0.5) * 76 * s,
            y: y + (Math.random() - 0.5) * 64 * s,
            vx: (Math.random() - 0.5) * 16,
            vy: -24 - Math.random() * 26,
            gravity: -6,
            drag: 0.98,
            size: (3.6 + Math.random() * 3.8) * s,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 3.2,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.8 + Math.random() * 0.45,
            color: i === 0 ? '#ffffff' : accentHex,
            secondaryColor: '#fef08a',
            shape: 'sparkle',
          });
        }
        pushParticles(items);
        wakeLoop();
      },

      emitThrowArcTrail(startX, startY, endX, endY, peakLift, color, durationMs = 440) {
        const now = performance.now();
        trailJobsRef.current.push({
          startX,
          startY,
          endX,
          endY,
          peakLift,
          color,
          startTime: now,
          durationMs,
          lastSpawnAt: 0,
          points: [{ x: startX, y: startY, ts: now }],
        });
        wakeLoop();
      },

      emitMissPuff(x, y) {
        const density = reducedMotionRef.current ? 0.5 : 1;
        const puffCount = Math.round(9 * density);
        const sparkCount = Math.round(7 * density);
        const items: Particle[] = [];

        for (let i = 0; i < puffCount; i++) {
          const angle = Math.PI + (Math.random() - 0.5) * Math.PI * 1.1;
          const speed = 28 + Math.random() * 58;
          items.push({
            x: x + (Math.random() - 0.5) * 18,
            y: y + (Math.random() - 0.5) * 10,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.55 - 12,
            gravity: 35,
            drag: 0.91,
            size: 10 + Math.random() * 10,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.48 + Math.random() * 0.24,
            color: 'rgba(226, 232, 240, 0.72)',
            shape: 'dust',
          });
        }

        for (let i = 0; i < sparkCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 55 + Math.random() * 85;
          items.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 35,
            gravity: 240,
            drag: 0.94,
            size: 3.5 + Math.random() * 2.5,
            rotation: Math.random() * Math.PI,
            vRot: 5,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.42 + Math.random() * 0.18,
            color: '#cbd5e1',
            shape: 'shard',
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitPartialWrapHit(x, y, accentHex, scale = 1) {
        const s = Math.max(0.55, Math.min(1.5, scale));
        const density = reducedMotionRef.current ? 0.5 : 1;
        const sparkleCount = Math.round(16 * density);
        const swirlCount = Math.round(12 * density);

        const items: Particle[] = [
          {
            x,
            y,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 14 * s,
            endSize: 88 * s,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.36,
            color: '#ffffff',
            shape: 'ring',
          },
          {
            x,
            y,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 18 * s,
            endSize: 108 * s,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.48,
            color: accentHex,
            shape: 'ring',
          },
        ];

        for (let i = 0; i < sparkleCount; i++) {
          const angle = (Math.PI * 2 * i) / sparkleCount + (Math.random() - 0.5) * 0.25;
          const speed = (85 + Math.random() * 115) * s;
          items.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 18,
            gravity: 110,
            drag: 0.93,
            size: (4.8 + Math.random() * 4.2) * s,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 8,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.44 + Math.random() * 0.24,
            color: i % 2 === 0 ? '#fde047' : accentHex,
            secondaryColor: '#ffffff',
            shape: 'sparkle',
          });
        }

        for (let i = 0; i < swirlCount; i++) {
          const angle = (Math.PI * 2 * i) / swirlCount;
          const radius = (54 + Math.random() * 24) * s;
          items.push({
            x: x + Math.cos(angle) * radius,
            y: y + Math.sin(angle) * radius,
            vx: -Math.sin(angle) * 115 * s,
            vy: Math.cos(angle) * 115 * s,
            gravity: 0,
            drag: 0.95,
            size: (4.5 + Math.random() * 3.5) * s,
            rotation: Math.random() * Math.PI,
            vRot: 6,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.56 + Math.random() * 0.16,
            color: i % 2 === 0 ? '#ffffff' : accentHex,
            secondaryColor: accentHex,
            shape: 'sparkle',
            swirlTarget: { x, y, pull: 360 * s },
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitImpactBurst(x, y, accentHex, scale = 1, isRareWrap = false) {
        const s = Math.max(0.55, Math.min(1.5, scale));
        const density = reducedMotionRef.current ? 0.5 : 1;
        const starCount = Math.round((isRareWrap ? 26 : 18) * density);
        const shardCount = Math.round(12 * density);

        const items: Particle[] = [
          {
            x,
            y,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 12 * s,
            endSize: 102 * s,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.42,
            color: '#ffffff',
            shape: 'ring',
          },
          {
            x,
            y,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 16 * s,
            endSize: 125 * s,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.55,
            color: accentHex,
            shape: 'ring',
          },
        ];

        for (let i = 0; i < starCount; i++) {
          const angle = (Math.PI * 2 * i) / starCount + (Math.random() - 0.5) * 0.25;
          const speed = (105 + Math.random() * 145) * s;
          items.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 20,
            gravity: 135,
            drag: 0.93,
            size: (5.5 + Math.random() * 5.5) * s,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 9,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.5 + Math.random() * 0.34,
            color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#fde047' : accentHex,
            secondaryColor: accentHex,
            shape: 'sparkle',
          });
        }

        for (let i = 0; i < shardCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = (150 + Math.random() * 140) * s;
          items.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            gravity: 190,
            drag: 0.92,
            size: (5 + Math.random() * 3.5) * s,
            rotation: angle,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.36 + Math.random() * 0.2,
            color: i % 2 === 0 ? accentHex : '#fef08a',
            shape: 'shard',
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitBounceSparks(x, y) {
        const density = reducedMotionRef.current ? 0.5 : 1;
        const count = Math.round(18 * density);
        const items: Particle[] = [
          {
            x,
            y,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 18,
            endSize: 96,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.38,
            color: '#fbbf24',
            shape: 'ring',
          },
        ];

        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 135 + Math.random() * 165;
          items.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 30,
            gravity: 280,
            drag: 0.93,
            size: 5 + Math.random() * 3.5,
            rotation: angle,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.42 + Math.random() * 0.24,
            color: i % 2 === 0 ? '#facc15' : '#fb923c',
            shape: 'shard',
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitWrapSwirl(x, y, accentHex, scale = 1) {
        const s = Math.max(0.6, Math.min(1.45, scale));
        const density = reducedMotionRef.current ? 0.5 : 1;
        const count = Math.round(22 * density);
        const items: Particle[] = [];

        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count;
          const radius = (72 + Math.random() * 38) * s;
          items.push({
            x: x + Math.cos(angle) * radius,
            y: y + Math.sin(angle) * radius,
            vx: -Math.sin(angle) * 140 * s,
            vy: Math.cos(angle) * 140 * s,
            gravity: 0,
            drag: 0.96,
            size: (5 + Math.random() * 4.5) * s,
            rotation: Math.random() * Math.PI,
            vRot: 7,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.85 + Math.random() * 0.2,
            color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#fde047' : accentHex,
            secondaryColor: accentHex,
            shape: 'sparkle',
            swirlTarget: { x, y, pull: 480 * s },
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitCatchConfetti(x, y, rarity) {
        const isHigh = rarity === 'epic' || rarity === 'legendary';
        const palette = isHigh ? CONFETTI_PALETTE_RARE : CONFETTI_PALETTE_STANDARD;
        const density = reducedMotionRef.current ? 0.45 : 1;
        const confettiCount = Math.round((isHigh ? 64 : 44) * density);
        const starCount = Math.round((isHigh ? 22 : 14) * density);

        const items: Particle[] = [
          {
            x,
            y,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 20,
            endSize: 165,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.58,
            color: isHigh ? '#fbbf24' : '#38bdf8',
            shape: 'ring',
          },
        ];

        for (let i = 0; i < confettiCount; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.45;
          const speed = 130 + Math.random() * 290;
          items.push({
            x: x + (Math.random() - 0.5) * 26,
            y: y + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 60,
            gravity: 310 + Math.random() * 90,
            drag: 0.965,
            size: 7.5 + Math.random() * 5.5,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 11,
            tilt: Math.random() * Math.PI,
            vTilt: 5 + Math.random() * 8,
            life: 0,
            maxLife: 1.45 + Math.random() * 0.85,
            color: palette[i % palette.length],
            shape: 'confetti',
          });
        }

        for (let i = 0; i < starCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 75 + Math.random() * 190;
          items.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 40,
            gravity: 110,
            drag: 0.95,
            size: 5.5 + Math.random() * 6,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 6,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.95 + Math.random() * 0.55,
            color: i % 2 === 0 ? '#fde047' : '#ffffff',
            secondaryColor: '#fbbf24',
            shape: 'sparkle',
          });
        }

        pushParticles(items);
        wakeLoop();
      },

      emitModalRevealBurst(isRareWrap) {
        const { w, h } = sizeRef.current;
        const cx = w * 0.5;
        const cy = h * 0.42;
        const palette = isRareWrap ? CONFETTI_PALETTE_RARE : CONFETTI_PALETTE_STANDARD;
        const density = reducedMotionRef.current ? 0.45 : 1;
        const confettiCount = Math.round((isRareWrap ? 54 : 38) * density);
        const starCount = Math.round((isRareWrap ? 20 : 12) * density);

        const items: Particle[] = [
          {
            x: cx,
            y: cy,
            vx: 0,
            vy: 0,
            gravity: 0,
            drag: 1,
            size: 24,
            endSize: 175,
            rotation: 0,
            vRot: 0,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.55,
            color: isRareWrap ? '#f59e0b' : '#38bdf8',
            shape: 'ring',
          },
        ];

        for (let i = 0; i < confettiCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 110 + Math.random() * 260;
          items.push({
            x: cx + (Math.random() - 0.5) * 20,
            y: cy + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 95,
            gravity: 290,
            drag: 0.965,
            size: 7 + Math.random() * 5,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 10,
            tilt: Math.random() * Math.PI,
            vTilt: 6 + Math.random() * 7,
            life: 0,
            maxLife: 1.35 + Math.random() * 0.75,
            color: palette[i % palette.length],
            shape: 'confetti',
          });
        }

        for (let i = 0; i < starCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 80 + Math.random() * 170;
          items.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 30,
            gravity: 90,
            drag: 0.95,
            size: 6 + Math.random() * 5,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 6,
            tilt: 0,
            vTilt: 0,
            life: 0,
            maxLife: 0.85 + Math.random() * 0.5,
            color: i % 2 === 0 ? '#fde047' : '#ffffff',
            secondaryColor: isRareWrap ? '#a855f7' : '#38bdf8',
            shape: 'sparkle',
          });
        }

        pushParticles(items);
        wakeLoop();
      },
    }));

    return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
  }
);

GiftHuntVfxCanvas.displayName = 'GiftHuntVfxCanvas';
