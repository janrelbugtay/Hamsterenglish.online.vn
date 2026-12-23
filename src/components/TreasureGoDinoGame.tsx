import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface CactusObstacle {
  x: number;
  w: number;
  h: number;
  double: boolean;
}

interface CloudProp {
  x: number;
  y: number;
  scale: number;
}

const HI_KEY = 'treasurego_dino_hi_v1';

export const TreasureGoDinoGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState<number>(0);
  const [hiScore, setHiScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(HI_KEY) || 0) || 0;
    } catch {
      return 0;
    }
  });
  const [status, setStatus] = useState<'ready' | 'playing' | 'gameover'>('ready');

  const stateRef = useRef({
    status: 'ready' as 'ready' | 'playing' | 'gameover',
    dinoY: 0, // height above ground
    dinoVy: 0,
    score: 0,
    hiScore: 0,
    speed: 4.8,
    frame: 0,
    groundOffset: 0,
    obstacles: [] as CactusObstacle[],
    clouds: [
      { x: 140, y: 34, scale: 1 },
      { x: 310, y: 24, scale: 0.85 },
    ] as CloudProp[],
    nextSpawnFrames: 55,
  });

  useEffect(() => {
    stateRef.current.hiScore = hiScore;
  }, [hiScore]);

  const jumpOrRestart = () => {
    const st = stateRef.current;
    if (st.status === 'ready' || st.status === 'gameover') {
      st.status = 'playing';
      st.dinoY = 0;
      st.dinoVy = 11.4;
      st.score = 0;
      st.speed = 4.9;
      st.frame = 0;
      st.obstacles = [];
      st.nextSpawnFrames = 48;
      setScore(0);
      setStatus('playing');
      return;
    }
    if (st.status === 'playing' && st.dinoY <= 1) {
      st.dinoVy = 11.4;
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        jumpOrRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 380;
    const H = 165;
    const GROUND_Y = 138;
    const DINO_X = 36;
    const DINO_W = 28;
    const DINO_H = 34;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;

    const drawDino = (x: number, yBottom: number, legFrame: number, dead: boolean) => {
      ctx.fillStyle = '#535353';
      const y = yBottom - DINO_H;
      // Head
      ctx.fillRect(x + 12, y, 16, 13);
      ctx.fillRect(x + 14, y - 2, 12, 3);
      // Mouth notch
      ctx.fillStyle = '#F7F7F7';
      ctx.fillRect(x + 21, y + 9, 7, 2);
      // Eye
      ctx.fillRect(x + 16, y + 3, 3, 3);
      if (dead) {
        ctx.fillStyle = '#535353';
        ctx.fillRect(x + 17, y + 4, 1, 1);
      }

      ctx.fillStyle = '#535353';
      // Neck & body
      ctx.fillRect(x + 8, y + 12, 12, 14);
      ctx.fillRect(x + 4, y + 16, 16, 10);
      // Tail
      ctx.fillRect(x, y + 14, 5, 8);
      ctx.fillRect(x - 2, y + 11, 4, 6);
      // Tiny arm
      ctx.fillRect(x + 20, y + 16, 5, 3);
      ctx.fillRect(x + 23, y + 18, 2, 3);

      // Animated legs
      if (yBottom < GROUND_Y - 1) {
        ctx.fillRect(x + 8, y + 26, 4, 8);
        ctx.fillRect(x + 15, y + 26, 4, 8);
      } else if (legFrame % 2 === 0) {
        ctx.fillRect(x + 8, y + 26, 4, 8);
        ctx.fillRect(x + 8, y + 32, 6, 2);
        ctx.fillRect(x + 15, y + 26, 4, 5);
      } else {
        ctx.fillRect(x + 8, y + 26, 4, 5);
        ctx.fillRect(x + 15, y + 26, 4, 8);
        ctx.fillRect(x + 15, y + 32, 6, 2);
      }
    };

    const drawCactus = (obs: CactusObstacle) => {
      ctx.fillStyle = '#535353';
      const drawSingle = (cx: number, h: number) => {
        const top = GROUND_Y - h;
        // Center trunk
        ctx.fillRect(cx + 5, top, 6, h);
        // Left arm
        ctx.fillRect(cx, top + 8, 4, 10);
        ctx.fillRect(cx, top + 16, 6, 4);
        // Right arm
        ctx.fillRect(cx + 12, top + 5, 4, 11);
        ctx.fillRect(cx + 10, top + 13, 6, 4);
      };
      drawSingle(obs.x, obs.h);
      if (obs.double) {
        drawSingle(obs.x + 16, Math.max(22, obs.h - 6));
      }
    };

    const drawCloud = (c: CloudProp) => {
      ctx.strokeStyle = '#D4D4D8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + 34 * c.scale, c.y);
      ctx.arc(c.x + 25 * c.scale, c.y - 4 * c.scale, 6 * c.scale, 0, Math.PI, true);
      ctx.arc(c.x + 14 * c.scale, c.y - 6 * c.scale, 8 * c.scale, 0, Math.PI, true);
      ctx.closePath();
      ctx.stroke();
    };

    const tick = () => {
      const st = stateRef.current;

      // Clear retro light canvas
      ctx.fillStyle = '#F7F7F7';
      ctx.fillRect(0, 0, W, H);

      // Update physics if playing
      if (st.status === 'playing') {
        st.frame += 1;
        st.speed = Math.min(9.2, 4.9 + st.score * 0.0042);
        st.groundOffset = (st.groundOffset + st.speed) % 28;

        // Dino jump gravity
        st.dinoY += st.dinoVy;
        st.dinoVy -= 0.66;
        if (st.dinoY <= 0) {
          st.dinoY = 0;
          st.dinoVy = 0;
        }

        // Clouds drift
        st.clouds.forEach((c) => {
          c.x -= st.speed * 0.16;
          if (c.x < -50) {
            c.x = W + 24 + Math.random() * 60;
            c.y = 20 + Math.random() * 28;
          }
        });

        // Spawn cacti
        st.nextSpawnFrames -= 1;
        if (st.nextSpawnFrames <= 0) {
          const isDouble = Math.random() < 0.35;
          const h = 26 + Math.floor(Math.random() * 14);
          st.obstacles.push({
            x: W + 16,
            w: isDouble ? 30 : 16,
            h,
            double: isDouble,
          });
          st.nextSpawnFrames = Math.max(
            34,
            Math.round(52 + Math.random() * 44 - st.speed * 2.2)
          );
        }

        // Move obstacles & check collision (with forgiving arcade hitbox)
        const dinoBottom = GROUND_Y - st.dinoY;
        const dinoBox = {
          left: DINO_X + 6,
          right: DINO_X + DINO_W - 6,
          top: dinoBottom - DINO_H + 5,
          bottom: dinoBottom - 3,
        };

        for (let i = st.obstacles.length - 1; i >= 0; i--) {
          const obs = st.obstacles[i];
          obs.x -= st.speed;
          if (obs.x + obs.w < -20) {
            st.obstacles.splice(i, 1);
            continue;
          }
          const obsBox = {
            left: obs.x + 3,
            right: obs.x + obs.w - 3,
            top: GROUND_Y - obs.h + 4,
            bottom: GROUND_Y,
          };
          if (
            dinoBox.right > obsBox.left &&
            dinoBox.left < obsBox.right &&
            dinoBox.bottom > obsBox.top &&
            dinoBox.top < obsBox.bottom
          ) {
            st.status = 'gameover';
            setStatus('gameover');
            if (st.score > st.hiScore) {
              st.hiScore = st.score;
              setHiScore(st.score);
              try {
                localStorage.setItem(HI_KEY, String(st.score));
              } catch {}
            }
          }
        }

        // Score increments every 4 frames
        if (st.frame % 4 === 0) {
          st.score += 1;
          setScore(st.score);
        }
      }

      // Draw clouds
      st.clouds.forEach(drawCloud);

      // Draw desert horizon line + pebbles/bumps
      ctx.strokeStyle = '#535353';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y);
      ctx.lineTo(W, GROUND_Y);
      ctx.stroke();

      ctx.fillStyle = '#888888';
      for (let gx = -st.groundOffset; gx < W + 28; gx += 28) {
        ctx.fillRect(gx, GROUND_Y + 5, 4, 1.5);
        ctx.fillRect(gx + 13, GROUND_Y + 9, 2, 1.5);
        ctx.fillRect(gx + 20, GROUND_Y + 4, 3, 1.5);
      }

      // Draw cacti
      st.obstacles.forEach(drawCactus);

      // Draw Dino
      drawDino(
        DINO_X,
        GROUND_Y - st.dinoY,
        Math.floor(st.frame / 6),
        st.status === 'gameover'
      );

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const fmt = (n: number) => String(Math.min(999999, Math.max(0, n))).padStart(6, '0');

  return (
    <div
      onClick={jumpOrRestart}
      role="button"
      tabIndex={0}
      aria-label="Play Dinosaur Runner game while waiting"
      className="relative w-full rounded-[26px] bg-[#F7F7F7] border-[4px] border-white shadow-[0_10px_24px_rgba(12,45,87,0.22),0_6px_0_#38bdf8] overflow-hidden cursor-pointer select-none active:scale-[0.99] transition-transform"
      style={{ touchAction: 'manipulation' }}
    >
      {/* Classic HI + Score Readout Top-Right */}
      <div className="absolute top-2.5 right-3.5 z-10 flex items-center gap-3 font-mono text-xs sm:text-sm font-black tracking-wider text-[#535353] tabular-nums pointer-events-none">
        <span className="opacity-70">HI {fmt(Math.max(hiScore, score))}</span>
        <span>{fmt(score)}</span>
      </div>

      <canvas
        ref={canvasRef}
        className="block w-full h-[165px]"
      />

      {/* Ready / Game Over Overlay */}
      {status !== 'playing' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F7F7F7]/55 backdrop-blur-[1px] pointer-events-none">
          {status === 'gameover' ? (
            <div className="text-center space-y-1.5">
              <div className="text-sm font-black tracking-[0.2em] text-[#535353] uppercase">
                GAME OVER
              </div>
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0284c7] text-white text-xs font-black shadow">
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Tap to Jump Again</span>
              </div>
            </div>
          ) : (
            <div className="px-4 py-1.5 rounded-full bg-[#0c2d57]/90 text-white text-xs font-black tracking-wide shadow">
              Tap anywhere to Jump!
            </div>
          )}
        </div>
      )}
    </div>
  );
};
