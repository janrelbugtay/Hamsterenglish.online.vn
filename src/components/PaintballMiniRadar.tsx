import React, { useEffect, useRef } from 'react';

export interface PaintballRadarFrame {
  meX: number;
  meZ: number;
  headingDeg: number;
  cans: Array<{ type: 'health' | 'shield'; x: number; z: number }>;
  teammates: Array<{ id: string; x: number; z: number; colorHex: string }>;
  pings: Array<{ x: number; z: number; colorHex: string }>;
}

interface PaintballMiniRadarProps {
  radarFrameRef: React.MutableRefObject<PaintballRadarFrame | null>;
  arenaHalfW: number;
  arenaHalfD: number;
}

/**
 * Isolated zero-React-re-render Canvas Tactical Mini-Radar.
 * Draws directly from a mutable ref at ~6Hz without triggering parent React renders.
 */
export const PaintballMiniRadar: React.FC<PaintballMiniRadarProps> = React.memo(
  ({ radarFrameRef, arenaHalfW, arenaHalfD }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const toX = (wx: number) =>
        Math.max(8, Math.min(W - 8, ((wx + arenaHalfW) / (arenaHalfW * 2)) * W));
      const toY = (wz: number) =>
        Math.max(8, Math.min(H - 8, ((wz + arenaHalfD) / (arenaHalfD * 2)) * H));

      const draw = () => {
        const frame = radarFrameRef.current;
        ctx.clearRect(0, 0, W, H);

        // Background
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(0, 0, W, H);

        // Center divider line & arena ring
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(W / 2, 6);
        ctx.lineTo(W / 2, H - 6);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.2, 0, Math.PI * 2);
        ctx.stroke();

        if (!frame) return;

        // Health & Shield Cans
        for (let i = 0; i < frame.cans.length; i++) {
          const c = frame.cans[i];
          const cx = toX(c.x);
          const cy = toY(c.z);
          ctx.fillStyle = c.type === 'health' ? '#34d399' : '#38bdf8';
          ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);
          ctx.strokeStyle = '#020617';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - 3.5, cy - 3.5, 7, 7);
        }

        // Teammates
        for (let i = 0; i < frame.teammates.length; i++) {
          const tm = frame.teammates[i];
          const tx = toX(tm.x);
          const ty = toY(tm.z);
          ctx.fillStyle = tm.colorHex;
          ctx.beginPath();
          ctx.arc(tx, ty, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        // Enemy gunshot pings
        for (let i = 0; i < frame.pings.length; i++) {
          const pg = frame.pings[i];
          const px = toX(pg.x);
          const py = toY(pg.z);
          ctx.fillStyle = pg.colorHex;
          ctx.beginPath();
          ctx.arc(px, py, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        // Local player directional chevron
        const mx = toX(frame.meX);
        const my = toY(frame.meZ);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate((frame.headingDeg * Math.PI) / 180);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(5.2, 5.2);
        ctx.lineTo(0, 2.5);
        ctx.lineTo(-5.2, 5.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };

      draw();
      const id = window.setInterval(draw, 160);
      return () => window.clearInterval(id);
    }, [radarFrameRef, arenaHalfW, arenaHalfD]);

    return (
      <div
        className="pointer-events-none relative w-24 h-20 sm:w-32 sm:h-24 rounded-xl bg-slate-900/90 border border-slate-700 shadow-md overflow-hidden"
        title="Tactical Arena Radar"
      >
        <canvas ref={canvasRef} width={160} height={120} className="w-full h-full block" />
        <div className="absolute bottom-0.5 right-1 text-[8px] font-bold tracking-wider text-slate-400 uppercase">
          RADAR
        </div>
      </div>
    );
  }
);
