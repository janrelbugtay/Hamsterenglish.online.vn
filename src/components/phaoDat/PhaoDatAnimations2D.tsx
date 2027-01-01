import React, { useEffect, useMemo, useRef, useState } from "react";
import { Wind } from "lucide-react";
import {
  getMudConsistencyTier,
  getWindProfile,
  MudType,
  PHAO_DAT_SPRITES,
  phaoDatSfx,
  PhaoDatCharacterOption,
  preloadPhaoDatCharacterSprites,
  ThrowPowerUp,
  ThrowPowerUpId,
} from "./phaoDatData";

// ==========================================
// 1. COURTYARD 2D BLOWING LEAVES & WIND STREAKS
// ==========================================
interface CourtyardWindLeavesLayerProps {
  windSpeed: number;
  windDir: 1 | -1;
}

const LEAF_SEEDS = [
  { top: 10, size: 22, delay: 0.0, durScale: 1.0, color: "#4ade80", vein: "#166534", shape: 0 },
  { top: 22, size: 18, delay: 0.7, durScale: 0.88, color: "#86efac", vein: "#15803d", shape: 1 },
  { top: 34, size: 25, delay: 1.3, durScale: 1.12, color: "#22c55e", vein: "#14532d", shape: 0 },
  { top: 48, size: 19, delay: 0.4, durScale: 0.94, color: "#a3e635", vein: "#3f6212", shape: 1 },
  { top: 60, size: 23, delay: 1.9, durScale: 1.05, color: "#4ade80", vein: "#166534", shape: 0 },
  { top: 74, size: 17, delay: 1.1, durScale: 0.84, color: "#84cc16", vein: "#365314", shape: 1 },
  { top: 16, size: 21, delay: 2.3, durScale: 0.96, color: "#34d399", vein: "#065f46", shape: 0 },
  { top: 42, size: 20, delay: 2.7, durScale: 1.08, color: "#bef264", vein: "#3f6212", shape: 1 },
  { top: 55, size: 24, delay: 0.25, durScale: 0.82, color: "#22c55e", vein: "#14532d", shape: 0 },
  { top: 68, size: 18, delay: 1.65, durScale: 0.91, color: "#4ade80", vein: "#166534", shape: 1 },
  { top: 28, size: 22, delay: 0.95, durScale: 0.78, color: "#a3e635", vein: "#3f6212", shape: 0 },
  { top: 82, size: 19, delay: 2.1, durScale: 0.86, color: "#34d399", vein: "#065f46", shape: 1 },
  { top: 14, size: 17, delay: 1.45, durScale: 0.76, color: "#86efac", vein: "#15803d", shape: 0 },
  { top: 38, size: 24, delay: 0.55, durScale: 0.74, color: "#22c55e", vein: "#14532d", shape: 1 },
  { top: 64, size: 21, delay: 2.45, durScale: 0.8, color: "#84cc16", vein: "#365314", shape: 0 },
  { top: 78, size: 20, delay: 1.8, durScale: 0.77, color: "#4ade80", vein: "#166534", shape: 1 },
];

export const CourtyardWindLeavesLayer: React.FC<CourtyardWindLeavesLayerProps> = ({
  windSpeed,
  windDir,
}) => {
  const leafCount =
    windSpeed >= 33 ? 16 : windSpeed >= 22 ? 12 : windSpeed >= 13 ? 8 : 5;
  const streakCount =
    windSpeed >= 33 ? 8 : windSpeed >= 22 ? 6 : windSpeed >= 13 ? 4 : 2;
  const baseDur = Math.max(1.9, 9.2 - windSpeed * 0.17);
  const gustDur = Math.max(0.85, 3.8 - windSpeed * 0.068);
  const activeLeaves = LEAF_SEEDS.slice(0, leafCount);

  return (
    <div className="absolute inset-0 pointer-events-none z-[15] overflow-hidden">
      <style>{`
        @keyframes pd-leaf-right {
          0% { transform: translate3d(-10vw, 0px, 0) rotate(0deg); opacity: 0; }
          10% { opacity: 0.95; }
          30% { transform: translate3d(24vw, 22px, 0) rotate(130deg); }
          60% { transform: translate3d(62vw, -18px, 0) rotate(290deg); }
          88% { opacity: 0.95; }
          100% { transform: translate3d(110vw, 28px, 0) rotate(480deg); opacity: 0; }
        }
        @keyframes pd-leaf-left {
          0% { transform: translate3d(110vw, 0px, 0) rotate(0deg); opacity: 0; }
          10% { opacity: 0.95; }
          30% { transform: translate3d(76vw, 24px, 0) rotate(-135deg); }
          60% { transform: translate3d(38vw, -20px, 0) rotate(-295deg); }
          88% { opacity: 0.95; }
          100% { transform: translate3d(-10vw, 26px, 0) rotate(-490deg); opacity: 0; }
        }
        @keyframes pd-leaf-flutter {
          0%, 100% { transform: rotate(-10deg) translateX(0px); }
          50% { transform: rotate(16deg) translateX(4px); }
        }
        @keyframes pd-bar-pulse {
          0%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(0.86); }
        }
      `}</style>

      {/* Crisp Air-Stream Streaks */}
      {Array.from({ length: streakCount }).map((_, i) => (
        <div
          key={`streak-${i}`}
          className={`absolute rounded-full bg-gradient-to-r from-transparent via-white/75 to-transparent ${
            windDir === 1 ? "animate-pd-wind-right" : "animate-pd-wind-left"
          }`}
          style={{
            top: `${12 + (i * 78) / streakCount}%`,
            height: windSpeed >= 28 ? "2.5px" : "1.5px",
            width: `${110 + (i % 3) * 65 + windSpeed * 2}px`,
            animationDuration: `${(gustDur * (0.85 + (i % 3) * 0.18)).toFixed(2)}s`,
            animationDelay: `${(i * 0.37) % 2.4}s`,
            opacity: Math.min(0.85, 0.22 + windSpeed / 52),
          }}
        />
      ))}

      {/* Blowing 2D Bamboo & Village Leaves */}
      {activeLeaves.map((leaf, idx) => (
        <div
          key={`leaf-${idx}`}
          className="absolute left-0"
          style={{
            top: `${leaf.top}%`,
            animationName: windDir === 1 ? "pd-leaf-right" : "pd-leaf-left",
            animationDuration: `${(baseDur * leaf.durScale).toFixed(2)}s`,
            animationDelay: `${(leaf.delay * (baseDur / 4.5)).toFixed(2)}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
            willChange: "transform, opacity",
          }}
        >
          <svg
            width={leaf.size}
            height={leaf.size}
            viewBox="0 0 32 32"
            className="drop-shadow-[0_2px_2px_rgba(20,40,10,0.4)]"
          >
            {leaf.shape === 0 ? (
              <g>
                <path
                  d="M 3,23 C 7,10 18,4 29,6 C 25,18 16,26 3,23 Z"
                  fill={leaf.color}
                  stroke="#14532d"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M 4,22 Q 16,14 27,7"
                  fill="none"
                  stroke={leaf.vein}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              <g>
                <path
                  d="M 5,25 C 3,13 12,4 26,5 C 28,17 19,27 5,25 Z"
                  fill={leaf.color}
                  stroke="#14532d"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M 6,24 L 24,7 M 12,18 L 11,11 M 17,14 L 22,15"
                  fill="none"
                  stroke={leaf.vein}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </g>
            )}
          </svg>
        </div>
      ))}
    </div>
  );
};

// ==========================================
// 2. REDESIGNED RIGHT-SIDE WIND METER WITH RISING HIGH / LOW SIGNAL BARS
// ==========================================
interface EnhancedWindMeterProps {
  windSpeed: number;
  windDir: 1 | -1;
  onShiftWind?: () => void;
  interactive?: boolean;
}

const WIND_BAR_CONFIGS = [
  { heightPx: 10, activeBg: "from-emerald-300 to-emerald-500", glow: "shadow-emerald-400/50" },
  { heightPx: 15, activeBg: "from-emerald-300 to-teal-500", glow: "shadow-teal-400/50" },
  { heightPx: 20, activeBg: "from-sky-300 to-cyan-500", glow: "shadow-sky-400/50" },
  { heightPx: 25, activeBg: "from-yellow-300 to-amber-400", glow: "shadow-yellow-400/50" },
  { heightPx: 30, activeBg: "from-amber-400 to-orange-500", glow: "shadow-orange-400/50" },
  { heightPx: 36, activeBg: "from-orange-400 to-red-500", glow: "shadow-red-500/60" },
  { heightPx: 42, activeBg: "from-red-500 to-rose-600", glow: "shadow-red-500/70" },
];

export const EnhancedWindMeter: React.FC<EnhancedWindMeterProps> = ({
  windSpeed,
  windDir,
  onShiftWind,
  interactive = true,
}) => {
  const windProfile = getWindProfile(windSpeed);
  // Map wind speed (4..44 km/h) -> 1..7 lit vertical bars (1-2 = LOW, 3-4 = MED, 5-7 = HIGH!)
  const activeBars = Math.max(
    1,
    Math.min(WIND_BAR_CONFIGS.length, Math.round((windSpeed / 42) * WIND_BAR_CONFIGS.length))
  );
  const isStrong = activeBars >= 5;
  const levelLabel = activeBars >= 6 ? "HIGH" : activeBars >= 4 ? "MED" : "LOW";

  const badgeBg =
    windProfile.severity === 3
      ? "bg-red-600 text-white border-red-200"
      : windProfile.severity === 2
      ? "bg-orange-500 text-white border-yellow-200"
      : windProfile.severity === 1
      ? "bg-sky-600 text-white border-sky-200"
      : "bg-emerald-600 text-white border-emerald-200";

  return (
    <button
      type="button"
      disabled={!interactive}
      onClick={interactive ? onShiftWind : undefined}
      title={interactive ? "Click to randomize courtyard wind" : "Courtyard wind"}
      className={`fixed bottom-3 right-3 z-30 text-left select-none rounded-[1.35rem] border-[3px] shadow-[0_6px_0_#270e02,0_10px_24px_rgba(0,0,0,0.45)] px-3.5 py-2.5 w-[236px] sm:w-[260px] transition-transform ${
        interactive ? "cursor-pointer hover:scale-[1.03] active:translate-y-0.5" : "cursor-default"
      } ${
        isStrong
          ? "bg-gradient-to-b from-amber-900/96 via-red-950/96 to-amber-950/98 border-orange-300"
          : "bg-gradient-to-b from-amber-800/95 to-amber-950/98 border-amber-300"
      }`}
    >
      {/* Top Row: Title + Wind Label + Direction Leaf */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <Wind className="w-4 h-4 text-sky-300 shrink-0" />
          <span className="text-[11px] font-black uppercase tracking-wider text-amber-100">
            Wind
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black uppercase tracking-wide ${badgeBg}`}
          >
            {windProfile.label}
          </span>
        </div>

        <div className="flex items-center gap-1 text-xs font-black text-sky-200 shrink-0">
          <span className="text-sm leading-none">{windDir === 1 ? "→" : "←"}</span>
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            style={{
              animation: `pd-leaf-flutter ${Math.max(0.28, 1.1 - windSpeed * 0.02).toFixed(2)}s ease-in-out infinite`,
              transformOrigin: "center",
            }}
          >
            <path
              d={
                windDir === 1
                  ? "M 3,17 C 6,7 14,4 21,6 C 18,14 11,20 3,17 Z"
                  : "M 21,17 C 18,7 10,4 3,6 C 6,14 13,20 21,17 Z"
              }
              fill="#4ade80"
              stroke="#14532d"
              strokeWidth="1.8"
            />
          </svg>
        </div>
      </div>

      {/* Bottom Row: Rising LOW -> HIGH Equalizer Bars + Big Speed Number */}
      <div className="flex items-end justify-between gap-3">
        {/* Vertical Rising Signal Bars (LOW on left -> HIGH on right) */}
        <div className="flex flex-col gap-1 flex-1">
          <div className="h-[44px] flex items-end gap-1.5 px-2 py-1 rounded-xl bg-black/35 border border-amber-500/40">
            {WIND_BAR_CONFIGS.map((bar, idx) => {
              const isLit = idx < activeBars;
              return (
                <div
                  key={idx}
                  className={`flex-1 rounded-t-md rounded-b-xs transition-all duration-300 ${
                    isLit
                      ? `bg-gradient-to-t ${bar.activeBg} shadow-md ${bar.glow}`
                      : "bg-amber-950/85 border border-amber-800/50"
                  }`}
                  style={{
                    height: `${bar.heightPx}px`,
                    transformOrigin: "bottom",
                    animation:
                      isLit && isStrong && idx >= activeBars - 2
                        ? `pd-bar-pulse ${0.45 + idx * 0.06}s ease-in-out infinite`
                        : undefined,
                  }}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wider px-0.5 text-amber-300/90">
            <span>Low</span>
            <span className={isStrong ? "text-red-300" : "text-emerald-300"}>{levelLabel}</span>
            <span>High</span>
          </div>
        </div>

        {/* Speed Readout */}
        <div className="text-right shrink-0 pb-3">
          <div className="text-2xl font-black text-yellow-300 leading-none tabular-nums drop-shadow">
            {windSpeed}
          </div>
          <div className="text-[10px] font-extrabold text-amber-200 mt-0.5">km/h</div>
        </div>
      </div>
    </button>
  );
};

// ==========================================
// 3. LAYERED 2D SHAPING MUD (CHARACTER STATIC, ONLY THE MUD GLOWS & MOVES!)
// ==========================================
interface RealCharacterPatting2DProps {
  character: PhaoDatCharacterOption;
  teamName: string;
  patPulse?: boolean;
  onPatClick?: () => void;
  /** "active" for the Shaping Mud stage, "standby" for the Courtyard Idle players */
  mode?: "active" | "standby";
  heightClassName?: string;
  animDelaySec?: number;
  isHighlighted?: boolean;
  /** Active shaping percentage (0..100). At 0% the mud stays dull/unshaped! */
  moldPercent?: number;
}

export const RealCharacterPatting2D: React.FC<RealCharacterPatting2DProps> = ({
  character,
  teamName,
  patPulse = false,
  onPatClick,
  mode = "active",
  heightClassName,
  animDelaySec = 0,
  isHighlighted = true,
  moldPercent = 100,
}) => {
  const isActiveMode = mode === "active";
  const isZeroMold = isActiveMode && moldPercent <= 0;
  const imgHeightClass =
    heightClassName || "h-[285px] sm:h-[365px] md:h-[425px]";
  const aspectRatio = character.patAspectRatio || 539 / 600;

  // Resilient multi-tier fallback: 0 = layered patCharImg, 1 = combined patImg, 2 = bundled avatarImg
  const [charTier, setCharTier] = useState<0 | 1 | 2>(0);
  const [mudHidden, setMudHidden] = useState(false);

  useEffect(() => {
    setCharTier(0);
    setMudHidden(false);
    preloadPhaoDatCharacterSprites(character, false);
  }, [character]);

  const resolvedCharSrc =
    charTier === 0
      ? character.patCharImg || character.patImg || character.avatarImg
      : charTier === 1
      ? character.patImg || character.avatarImg
      : character.avatarImg;

  const showSeparateMudImg =
    charTier === 0 && !mudHidden && Boolean(character.patMudImg);

  const handleCharError = () => {
    setCharTier((prev) => (prev < 2 ? ((prev + 1) as 0 | 1 | 2) : prev));
  };

  return (
    <div
      onClick={onPatClick}
      className="relative inline-flex items-end justify-center cursor-pointer select-none"
    >
      <style>{`
        @keyframes pd-mud-only-active {
          0%   {
            transform: translate3d(0px, 0px, 0) scaleX(0.98) scaleY(1.035) skewX(-1.3deg);
            filter: drop-shadow(0 0 10px rgba(254, 240, 138, 0.85)) drop-shadow(0 0 22px rgba(245, 158, 11, 0.72)) brightness(1.05);
          }
          34%  {
            transform: translate3d(2px, 3px, 0) scaleX(1.045) scaleY(0.945) skewX(1.6deg);
            filter: drop-shadow(0 0 18px rgba(254, 240, 138, 1)) drop-shadow(0 0 36px rgba(251, 146, 60, 0.92)) brightness(1.19);
          }
          55%  {
            transform: translate3d(-2px, -2px, 0) scaleX(0.985) scaleY(1.03) skewX(-1.1deg);
            filter: drop-shadow(0 0 12px rgba(253, 224, 71, 0.9)) drop-shadow(0 0 26px rgba(245, 158, 11, 0.78)) brightness(1.08);
          }
          82%  {
            transform: translate3d(1px, 2.5px, 0) scaleX(1.035) scaleY(0.955) skewX(1.2deg);
            filter: drop-shadow(0 0 16px rgba(254, 240, 138, 0.96)) drop-shadow(0 0 32px rgba(249, 115, 22, 0.86)) brightness(1.15);
          }
          100% {
            transform: translate3d(0px, 0px, 0) scaleX(0.98) scaleY(1.035) skewX(-1.3deg);
            filter: drop-shadow(0 0 10px rgba(254, 240, 138, 0.85)) drop-shadow(0 0 22px rgba(245, 158, 11, 0.72)) brightness(1.05);
          }
        }
        @keyframes pd-mud-only-standby {
          0%, 100% {
            transform: translate3d(0px, 0px, 0) scaleX(0.99) scaleY(1.02) skewX(-0.8deg);
            filter: drop-shadow(0 0 7px rgba(254, 240, 138, 0.68)) drop-shadow(0 0 16px rgba(245, 158, 11, 0.52)) brightness(1.04);
          }
          48% {
            transform: translate3d(0px, 2px, 0) scaleX(1.032) scaleY(0.965) skewX(0.9deg);
            filter: drop-shadow(0 0 14px rgba(254, 240, 138, 0.95)) drop-shadow(0 0 26px rgba(251, 146, 60, 0.78)) brightness(1.14);
          }
        }
        @keyframes pd-mud-aura-pulse {
          0%, 100% { transform: translateX(-50%) scale(0.94); opacity: 0.58; }
          50%      { transform: translateX(-50%) scale(1.08); opacity: 0.92; }
        }
        @keyframes pd-mud-ripple {
          0%, 24% { transform: scale(0.76); opacity: 0; }
          40%     { transform: scale(1.02); opacity: 0.9; }
          74%     { transform: scale(1.18); opacity: 0; }
          100%    { transform: scale(1.18); opacity: 0; }
        }
        @keyframes pd-mud-spark {
          0%, 26% { transform: translate(0px, 0px) scale(0.4); opacity: 0; }
          44%     { transform: translate(var(--sx), var(--sy)) scale(1.1); opacity: 1; }
          78%     { transform: translate(calc(var(--sx) * 1.55), calc(var(--sy) * 1.4)) scale(0.3); opacity: 0; }
          100%    { opacity: 0; }
        }
      `}</style>

      {/* Warm glowing aura strictly underneath the clay saucer (never around the character!) */}
      {!isZeroMold && (
        <div
          className={`absolute bottom-0 left-1/2 rounded-full blur-lg pointer-events-none ${
            isActiveMode
              ? "w-[86%] h-[20%] bg-amber-300/75"
              : isHighlighted
              ? "w-[82%] h-[18%] bg-yellow-300/65"
              : "w-[76%] h-[15%] bg-amber-400/40"
          }`}
          style={{
            animation: `pd-mud-aura-pulse ${isActiveMode ? "0.82s" : "1.45s"} ease-in-out ${animDelaySec.toFixed(
              2
            )}s infinite`,
            opacity: isActiveMode ? Math.max(0.28, Math.min(1, moldPercent / 100)) : undefined,
          }}
        />
      )}

      {/* Exact pixel-aligned layered sprite stack locked by explicit CSS aspect-ratio:
          - Never collapses to 0px width even before decode finishes
          - Mud saucer layer (z-10) GLOWS & MOVES independently
          - Character layer (z-20) stays 100% STILL with ZERO glow + instant avatar fallback */}
      <div
        className={`relative block ${imgHeightClass} w-auto shrink-0`}
        style={{ aspectRatio: String(aspectRatio) }}
      >
        {/* LAYER 1 (z-10): PHÁO ĐẤT MUD — MATCHES EXACT SHAPING CONSISTENCY (25% INCOMPLETE -> 100% PERFECT!) */}
        {(() => {
          const tier = isActiveMode ? getMudConsistencyTier(moldPercent) : "perfect";
          const showIncompleteVector =
            isActiveMode && (tier === "raw" || tier === "incomplete");
          const scaleByProgress = !isActiveMode
            ? 1
            : tier === "half"
            ? 0.84 + ((moldPercent - 35) / 30) * 0.08
            : tier === "formed"
            ? 0.93 + ((moldPercent - 65) / 25) * 0.05
            : 1;

          return (
            <>
              {/* Real Pháo Đất Saucer Layer (shown in standby and from Half-Formed -> Perfect in active mode) */}
              {!showIncompleteVector && showSeparateMudImg && (
                <img
                  src={character.patMudImg}
                  alt=""
                  aria-hidden="true"
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setMudHidden(true)}
                  style={{
                    transformOrigin: "50% 82%",
                    transform: isActiveMode
                      ? `scale(${scaleByProgress.toFixed(3)}, ${Math.min(1, scaleByProgress + 0.02).toFixed(3)})`
                      : undefined,
                    animation: isZeroMold
                      ? undefined
                      : `${
                          isActiveMode ? "pd-mud-only-active" : "pd-mud-only-standby"
                        } ${isActiveMode ? "0.78s" : isHighlighted ? "1.25s" : "1.65s"} ease-in-out ${animDelaySec.toFixed(
                          2
                        )}s infinite`,
                    filter: isActiveMode
                      ? tier === "half"
                        ? "saturate(0.84) brightness(0.92)"
                        : tier === "perfect"
                        ? "saturate(1.12) brightness(1.06) drop-shadow(0 0 12px rgba(250,204,21,0.55))"
                        : undefined
                      : undefined,
                    willChange: "transform, filter",
                  }}
                  className={`absolute inset-0 w-full h-full object-contain z-10 pointer-events-none transition-transform duration-150 ${
                    patPulse && !isZeroMold ? "scale-x-[1.04] scale-y-[0.95]" : ""
                  }`}
                />
              )}

              {/* Active Shaping Incomplete / Raw Mud Mound (0%..34%, e.g. 25% — visibly unfinished & lumpy under hands!) */}
              {showIncompleteVector && (
                <svg
                  viewBox="0 0 360 360"
                  className={`absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible transition-transform duration-150 ${
                    patPulse && !isZeroMold ? "scale-x-[1.05] scale-y-[0.94]" : ""
                  }`}
                  style={{ transformOrigin: "50% 84%" }}
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="pdIncompleteClayGrad" cx="44%" cy="38%" r="62%">
                      <stop offset="0%" stopColor="#b07b50" />
                      <stop offset="55%" stopColor="#85532f" />
                      <stop offset="100%" stopColor="#4f2d14" />
                    </radialGradient>
                  </defs>
                  {(() => {
                    const grow = tier === "raw" ? 0.68 : 0.72 + (Math.min(34, moldPercent) / 34) * 0.24;
                    return (
                      <g
                        transform={`translate(180, 304) scale(${grow.toFixed(3)}) translate(-180, -304)`}
                      >
                        {/* Ground shadow under incomplete mud lump */}
                        <ellipse cx="180" cy="322" rx="112" ry="26" fill="rgba(35,14,3,0.34)" />

                        {/* Scattered raw mud scraps & broken bits around the unfinished base */}
                        <path
                          d="M 64,316 Q 74,308 86,314 Q 82,324 68,324 Z"
                          fill="#7c4a26"
                          stroke="#291206"
                          strokeWidth="2.8"
                        />
                        <path
                          d="M 270,312 Q 286,304 298,314 Q 290,324 274,321 Z"
                          fill="#6e4020"
                          stroke="#291206"
                          strokeWidth="2.8"
                        />
                        <ellipse
                          cx="116"
                          cy="332"
                          rx="11"
                          ry="5"
                          fill="#8a5630"
                          stroke="#291206"
                          strokeWidth="2.4"
                        />
                        <ellipse
                          cx="248"
                          cy="331"
                          rx="9"
                          ry="4.5"
                          fill="#7c4a26"
                          stroke="#291206"
                          strokeWidth="2.2"
                        />

                        {tier === "raw" ? (
                          /* 0% Raw Untouched Wet Mud Pile */
                          <g>
                            <path
                              d="M 102,316 C 96,286 124,262 162,256 C 186,252 204,264 226,268 C 254,274 266,294 258,314 C 244,328 118,330 102,316 Z"
                              fill="url(#pdIncompleteClayGrad)"
                              stroke="#291206"
                              strokeWidth="4.5"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M 134,278 L 154,296 L 146,312 M 208,274 L 194,294 L 212,306"
                              fill="none"
                              stroke="#291206"
                              strokeWidth="3.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        ) : (
                          /* 10%..34% (e.g. 25%) Incomplete Half-Built Lumpy Mud — Jagged Missing Side & Cracks! */
                          <g>
                            {/* Asymmetric incomplete saucer body with jagged missing right-rear wall */}
                            <path
                              d="M 74,306 C 70,276 108,256 164,254 C 194,253 218,262 230,272 L 244,264 C 266,268 282,284 278,302 L 264,296 L 254,316 C 220,330 112,330 74,306 Z"
                              fill="url(#pdIncompleteClayGrad)"
                              stroke="#291206"
                              strokeWidth="4.5"
                              strokeLinejoin="round"
                            />
                            {/* Partial unfinished hollow depression on the left half only */}
                            <path
                              d="M 96,292 C 102,272 146,264 192,269 C 208,271 220,279 214,290 C 194,304 114,306 96,292 Z"
                              fill="#6d4122"
                              stroke="#3b1e0c"
                              strokeWidth="3"
                            />
                            {/* Lumpy unsmoothed clay bumps on the right side */}
                            <path
                              d="M 210,278 Q 228,264 248,274 Q 258,288 238,296 Q 214,298 210,278 Z"
                              fill="#96613a"
                              stroke="#291206"
                              strokeWidth="3"
                            />
                            {/* Deep visible cracks showing incomplete consistency */}
                            <path
                              d="M 118,298 L 134,311 L 126,321 M 176,296 L 186,312 L 198,320 M 230,280 L 222,294 L 236,308"
                              fill="none"
                              stroke="#291206"
                              strokeWidth="3.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            {/* Subtle earthy highlight on left half */}
                            <path
                              d="M 92,280 Q 126,265 164,266"
                              fill="none"
                              stroke="#c79568"
                              strokeWidth="3.2"
                              strokeLinecap="round"
                              opacity="0.6"
                            />
                          </g>
                        )}
                      </g>
                    );
                  })()}
                </svg>
              )}

              {/* Half-Formed Surface Flaws / Cracks Overlay (35%..64%, sits under hands at z-15!) */}
              {isActiveMode && tier === "half" && (
                <svg
                  viewBox="0 0 360 360"
                  className="absolute inset-0 w-full h-full pointer-events-none z-[15] overflow-visible"
                  aria-hidden="true"
                >
                  {/* Uneven hairline cracks & rough clay dents on the half-shaped rim */}
                  <path
                    d="M 112,294 L 126,306 L 120,318 M 228,288 L 242,302 L 234,314 M 174,314 L 184,324"
                    fill="none"
                    stroke="#2b1306"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.82"
                  />
                  <ellipse
                    cx="92"
                    cy="320"
                    rx="10"
                    ry="4.5"
                    fill="#7d4c28"
                    stroke="#291206"
                    strokeWidth="2.2"
                  />
                  <ellipse
                    cx="268"
                    cy="318"
                    rx="9"
                    ry="4"
                    fill="#7d4c28"
                    stroke="#291206"
                    strokeWidth="2.2"
                  />
                </svg>
              )}
            </>
          );
        })()}

        {/* LAYER 2 (z-20): STATIC CHARACTER ONLY — ZERO GLOW, ZERO MOVEMENT, INSTANT FALLBACK! */}
        <img
          src={resolvedCharSrc}
          alt={`${teamName} shaping Pháo Đất clay`}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleCharError}
          className="absolute inset-0 w-full h-full object-contain z-20 pointer-events-none drop-shadow-[0_10px_14px_rgba(45,18,5,0.34)]"
        />

        {/* Active Shaping Mode: Golden Clay-Rim Ripple & Wet Clay Shimmer (scales cleanly with consistency!) */}
        {isActiveMode && !isZeroMold && (
          <svg
            viewBox="0 0 360 360"
            className="absolute inset-0 w-full h-full pointer-events-none z-30 overflow-visible"
            style={{ opacity: Math.max(0.32, Math.min(1, moldPercent / 100)) }}
          >
            {/* Glowing golden ring hugging the oval Pháo Đất mud saucer */}
            <ellipse
              cx="180"
              cy="296"
              rx={moldPercent <= 34 ? 96 : moldPercent <= 64 ? 122 : 142}
              ry={moldPercent <= 34 ? 28 : moldPercent <= 64 ? 36 : 42}
              fill="none"
              stroke={moldPercent >= 90 ? "#fef08a" : "#fbbf24"}
              strokeWidth={moldPercent >= 90 ? "4.8" : "3.5"}
              strokeDasharray="16 12"
              style={{
                transformOrigin: "180px 296px",
                animation: "pd-mud-ripple 0.78s ease-out infinite",
              }}
            />

            {/* Tiny golden/clay shaping sparks rising gently from the mud rim */}
            {[
              { cx: 92, cy: 282, r: 4.2, sx: "-26px", sy: "-24px", delay: "0s" },
              { cx: 180, cy: 274, r: 4.6, sx: "0px", sy: "-30px", delay: "0.14s" },
              { cx: 268, cy: 284, r: 4.2, sx: "28px", sy: "-22px", delay: "0.24s" },
              { cx: 132, cy: 316, r: 3.8, sx: "-22px", sy: "-16px", delay: "0.42s" },
              { cx: 234, cy: 314, r: 3.8, sx: "24px", sy: "-18px", delay: "0.52s" },
            ].map((sp, i) => (
              <circle
                key={i}
                cx={sp.cx}
                cy={sp.cy}
                r={sp.r}
                fill={i % 2 === 0 ? "#fef08a" : "#fbbf24"}
                stroke="#78350f"
                strokeWidth="1.5"
                style={{
                  ["--sx" as any]: sp.sx,
                  ["--sy" as any]: sp.sy,
                  animation: `pd-mud-spark 0.78s ease-out ${sp.delay} infinite`,
                }}
              />
            ))}

            {/* 90%-100% PERFECT MUD: Gleaming 4-point Golden Perfection Sparkles! */}
            {moldPercent >= 90 && (
              <g>
                {[
                  { x: 102, y: 272, s: 1.0 },
                  { x: 184, y: 260, s: 1.15 },
                  { x: 262, y: 276, s: 0.95 },
                  { x: 224, y: 316, s: 0.85 },
                ].map((st, idx) => (
                  <path
                    key={idx}
                    d="M 0,-11 L 3,-3 L 11,0 L 3,3 L 0,11 L -3,3 L -11,0 L -3,-3 Z"
                    transform={`translate(${st.x}, ${st.y}) scale(${st.s})`}
                    fill="#fef9c3"
                    stroke="#ca8a04"
                    strokeWidth="1.4"
                  />
                ))}
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 4. REAL TEAM CHARACTER 1-TO-10 HOLDING POSITIONS
//    1 = Holding very low near knees/floor
//    2 = Higher (thighs) -> 3 = Hips -> 4 = Waist -> 5 = Chest
//    6 = Shoulders -> 7 = Head/Brow -> 8 = Overhead
//    9 = High Reach -> 10 = Full Hands-Up Sky Stretch!
// ==========================================
interface RealCharacterThrowPose2DProps {
  character: PhaoDatCharacterOption;
  mud: MudType;
  heightLevel: number; // 1..10
  moldQuality?: number; // 0..100
  windSpeed?: number;
  windDir?: 1 | -1;
  teamName?: string;
  activePowerUp?: ThrowPowerUp | null;
}

export const RealCharacterThrowPose2D: React.FC<RealCharacterThrowPose2DProps> = ({
  character,
  heightLevel,
  moldQuality = 100,
  windSpeed = 12,
  windDir = 1,
  teamName = "Champion",
  activePowerUp = null,
}) => {
  const h = Math.max(1, Math.min(10, Math.round(heightLevel)));
  const mudTier = getMudConsistencyTier(moldQuality);
  const primaryPoseSrc =
    character.poseImgs?.[h - 1] || character.actionImg || character.avatarImg;

  // Resilient pose fallback chain: 0 = height pose -> 1 = action cutout -> 2 = bundled avatar
  const [poseTier, setPoseTier] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setPoseTier(0);
    preloadPhaoDatCharacterSprites(character, true);
  }, [character, h]);

  const poseImgSrc =
    poseTier === 0
      ? primaryPoseSrc
      : poseTier === 1
      ? character.actionImg || character.avatarImg
      : character.avatarImg;

  // Guard SVG <image> against silent load failures by verifying decode in parallel
  useEffect(() => {
    if (typeof window === "undefined" || !poseImgSrc || poseTier >= 2) return;
    let cancelled = false;
    const probe = new window.Image();
    probe.onerror = () => {
      if (!cancelled) {
        setPoseTier((prev) => (prev < 2 ? ((prev + 1) as 0 | 1 | 2) : prev));
      }
    };
    probe.src = poseImgSrc;
    return () => {
      cancelled = true;
    };
  }, [poseImgSrc, poseTier]);

  const isWindShaking =
    windSpeed >= 24 &&
    h >= 8 &&
    activePowerUp?.id !== "wind-shield" &&
    activePowerUp?.id !== "lucky-breeze";
  const windLean = isWindShaking ? windDir * (h - 7) * 1.4 : 0;

  // Consistent standing ground baseline (feet planted firmly at y = 368) while crouch -> tall reach rises naturally!
  const spriteHeightByLevel: Record<number, number> = {
    1: 278,
    2: 290,
    3: 298,
    4: 314,
    5: 320,
    6: 324,
    7: 332,
    8: 344,
    9: 354,
    10: 364,
  };
  const auraCenterYByLevel: Record<number, number> = {
    1: 310,
    2: 290,
    3: 272,
    4: 236,
    5: 214,
    6: 190,
    7: 156,
    8: 120,
    9: 70,
    10: 54,
  };

  const groundY = 368;
  const spriteH = spriteHeightByLevel[h] || 320;
  const spriteW = 340;
  const spriteY = groundY - spriteH;
  const auraY = auraCenterYByLevel[h] || 196;

  return (
    <svg
      viewBox="0 0 420 378"
      className="h-[285px] sm:h-[360px] md:h-[415px] w-auto select-none overflow-visible drop-shadow-[0_10px_14px_rgba(45,18,5,0.38)]"
      role="img"
      aria-label={`${teamName} holding mud at height ${h} of 10`}
    >
      {/* Layered Brick-Floor Ground Contact Shadow (anchors both bare feet firmly onto the courtyard) */}
      <ellipse
        cx="210"
        cy={groundY - 1}
        rx={h <= 3 ? 114 : h >= 9 ? 84 : 100}
        ry={h >= 9 ? 10 : 12}
        fill="rgba(42, 16, 4, 0.38)"
        style={{ transition: "all 180ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      />
      <ellipse
        cx="210"
        cy={groundY}
        rx={h <= 3 ? 86 : h >= 9 ? 62 : 76}
        ry={h >= 9 ? 5 : 6.5}
        fill="rgba(26, 9, 2, 0.45)"
        style={{ transition: "all 180ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      />

      {/* Real Generated Character Pose Sprite (1 = Deep Low Crouch -> 10 = Full Hands Up!) */}
      <g
        transform={`translate(210, ${groundY}) rotate(${windLean}) translate(-210, -${groundY})`}
        style={{ transition: "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      >
        {/* Subtle upward energy lines on Height 9 & 10 */}
        {h >= 9 && (
          <g opacity={h === 10 ? 0.9 : 0.55}>
            <path
              d="M 62,148 L 54,104 M 78,132 L 72,96"
              stroke="#fef08a"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M 358,148 L 366,104 M 342,132 L 348,96"
              stroke="#fef08a"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            {h === 10 && (
              <path
                d="M 164,16 L 160,0 M 210,12 L 210,-6 M 256,16 L 260,0"
                stroke="#fde047"
                strokeWidth="5"
                strokeLinecap="round"
              />
            )}
          </g>
        )}

        <image
          href={poseImgSrc}
          x={210 - spriteW / 2}
          y={spriteY}
          width={spriteW}
          height={spriteH}
          preserveAspectRatio="xMidYMax meet"
          onError={() => setPoseTier((prev) => (prev < 2 ? ((prev + 1) as 0 | 1 | 2) : prev))}
        />

        {/* Held Mud Consistency Overlay (Matches Exact 25% Incomplete / 50% Rough / 100% Perfect Mud!) */}
        {(() => {
          const heldAnchorByLevel: Record<number, { x: number; y: number; rx: number; ry: number }> = {
            1: { x: 244, y: 316, rx: 38, ry: 12 },
            2: { x: 238, y: 292, rx: 38, ry: 12 },
            3: { x: 232, y: 266, rx: 40, ry: 12 },
            4: { x: 224, y: 230, rx: 42, ry: 13 },
            5: { x: 246, y: 202, rx: 40, ry: 13 },
            6: { x: 264, y: 170, rx: 38, ry: 12 },
            7: { x: 266, y: 138, rx: 40, ry: 13 },
            8: { x: 262, y: 106, rx: 42, ry: 13 },
            9: { x: 210, y: 62, rx: 52, ry: 15 },
            10: { x: 208, y: 36, rx: 56, ry: 17 },
          };
          const a = heldAnchorByLevel[h] || heldAnchorByLevel[6];

          if (mudTier === "incomplete") {
            return (
              <g pointerEvents="none" transform={`translate(${a.x}, ${a.y})`}>
                {/* Raw lumpy clay mound patches + jagged dark cracks on the held incomplete mud */}
                <path
                  d={`M ${-a.rx * 0.55},${-a.ry * 0.35} Q ${-a.rx * 0.1},${-a.ry * 1.15} ${a.rx * 0.25},${-a.ry * 0.2} Q ${a.rx * 0.55},${-a.ry * 0.8} ${a.rx * 0.72},${a.ry * 0.15} Q ${a.rx * 0.2},${a.ry * 0.55} ${-a.rx * 0.45},${a.ry * 0.35} Z`}
                  fill="#7c4a26"
                  stroke="#291206"
                  strokeWidth="2.4"
                  opacity="0.92"
                />
                {/* Deep jagged incomplete cracks */}
                <path
                  d={`M ${-a.rx * 0.52},${-a.ry * 0.1} L ${-a.rx * 0.22},${a.ry * 0.35} L ${-a.rx * 0.34},${a.ry * 0.88} M ${a.rx * 0.08},${-a.ry * 0.45} L ${a.rx * 0.24},${a.ry * 0.22} L ${a.rx * 0.05},${a.ry * 0.82} M ${a.rx * 0.45},${-a.ry * 0.25} L ${a.rx * 0.58},${a.ry * 0.42}`}
                  fill="none"
                  stroke="#240e04"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Crumbling mud flakes dropping down from the incomplete edge */}
                <circle cx={-a.rx * 0.38} cy={a.ry + 11} r="3.6" fill="#7c4a26" stroke="#291206" strokeWidth="1.5" />
                <circle cx={a.rx * 0.12} cy={a.ry + 18} r="4.2" fill="#8b552c" stroke="#291206" strokeWidth="1.5" />
                <circle cx={a.rx * 0.48} cy={a.ry + 13} r="3.2" fill="#6b3d1e" stroke="#291206" strokeWidth="1.4" />
                <circle cx={-a.rx * 0.12} cy={a.ry + 27} r="2.6" fill="#7c4a26" stroke="#291206" strokeWidth="1.2" />
              </g>
            );
          }

          if (mudTier === "half") {
            return (
              <g pointerEvents="none" transform={`translate(${a.x}, ${a.y})`}>
                {/* Hairline cracks & slight bumpy edge on half-formed mud */}
                <path
                  d={`M ${-a.rx * 0.35},${-a.ry * 0.15} L ${-a.rx * 0.12},${a.ry * 0.32} L ${-a.rx * 0.2},${a.ry * 0.72} M ${a.rx * 0.24},${-a.ry * 0.2} L ${a.rx * 0.36},${a.ry * 0.42}`}
                  fill="none"
                  stroke="#291206"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.82"
                />
                <circle cx={-a.rx * 0.18} cy={a.ry + 11} r="2.8" fill="#7c4a26" stroke="#291206" strokeWidth="1.3" />
                <circle cx={a.rx * 0.32} cy={a.ry + 14} r="2.4" fill="#8b552c" stroke="#291206" strokeWidth="1.2" />
              </g>
            );
          }

          if (mudTier === "perfect") {
            return (
              <g pointerEvents="none" transform={`translate(${a.x}, ${a.y})`}>
                {/* Glossy golden perfection sheen + twinkling 4-point sparkles on 100% Perfect Mud! */}
                <ellipse
                  cx="0"
                  cy="0"
                  rx={a.rx + 8}
                  ry={a.ry + 7}
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="2.5"
                  strokeDasharray="10 8"
                  opacity="0.72"
                />
                <path
                  d={`M ${-a.rx * 0.55},${-a.ry * 0.3} Q 0,${-a.ry * 0.85} ${a.rx * 0.55},${-a.ry * 0.3}`}
                  fill="none"
                  stroke="#fef9c3"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  opacity="0.85"
                />
                {[
                  { x: -a.rx - 4, y: -a.ry - 4, s: 0.72 },
                  { x: a.rx + 5, y: -a.ry - 2, s: 0.82 },
                  { x: 0, y: -a.ry - 13, s: 0.68 },
                ].map((st, idx) => (
                  <path
                    key={idx}
                    d="M 0,-10 L 2.8,-2.8 L 10,0 L 2.8,2.8 L 0,10 L -2.8,2.8 L -10,0 L -2.8,-2.8 Z"
                    transform={`translate(${st.x}, ${st.y}) scale(${st.s})`}
                    fill="#fef9c3"
                    stroke="#ca8a04"
                    strokeWidth="1.3"
                  />
                ))}
              </g>
            );
          }

          return null;
        })()}
      </g>

      {/* Active Power-Up Aura Overlay on the Held Mud / Character */}
      {activePowerUp?.id === "wind-shield" && (
        <g pointerEvents="none">
          <ellipse
            cx="210"
            cy={auraY}
            rx="126"
            ry="62"
            fill="rgba(56, 189, 248, 0.16)"
            stroke="#38bdf8"
            strokeWidth="4"
            strokeDasharray="12 8"
          />
        </g>
      )}
      {activePowerUp?.id === "power-throw" && (
        <g pointerEvents="none">
          <path
            d={`M 92,${auraY - 22} L 108,${auraY - 4} L 98,${auraY + 2} L 116,${auraY + 20}`}
            fill="none"
            stroke="#facc15"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={`M 328,${auraY - 22} L 312,${auraY - 4} L 322,${auraY + 2} L 304,${auraY + 20}`}
            fill="none"
            stroke="#facc15"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {activePowerUp?.id === "lucky-breeze" && (
        <g pointerEvents="none" opacity="0.88">
          <path
            d={`M 68,${auraY + 12} Q 120,${auraY - 14} 156,${auraY + 8}`}
            fill="none"
            stroke="#4ade80"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d={`M 264,${auraY + 8} Q 300,${auraY - 14} 352,${auraY + 12}`}
            fill="none"
            stroke="#86efac"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
};

// ==========================================
// 5. ILLUSTRATED 2D POWER-UP ARTWORK & UI COMPONENTS
//    (Power Throw, Wind Shield, Lucky Breeze, Double Points)
// ==========================================
export const PowerUpIcon2D: React.FC<{
  id: ThrowPowerUpId;
  className?: string;
}> = ({ id, className = "w-12 h-12" }) => {
  if (id === "power-throw") {
    return (
      <svg viewBox="0 0 88 88" className={className} aria-hidden="true">
        <defs>
          <radialGradient id="puBoltBg" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#6d28d9" />
            <stop offset="100%" stopColor="#1e103d" />
          </radialGradient>
          <linearGradient id="puBoltFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="82" height="82" rx="18" fill="url(#puBoltBg)" stroke="#fde047" strokeWidth="3.5" />
        <circle cx="18" cy="22" r="3" fill="#c084fc" opacity="0.85" />
        <circle cx="71" cy="28" r="2.8" fill="#e879f9" opacity="0.85" />
        <circle cx="22" cy="68" r="2.5" fill="#a855f7" opacity="0.8" />
        <circle cx="68" cy="66" r="3.2" fill="#facc15" opacity="0.75" />
        <path
          d="M 52,11 L 24,49 L 43,49 L 35,77 L 64,38 L 45,38 Z"
          fill="url(#puBoltFill)"
          stroke="#78350f"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (id === "wind-shield") {
    return (
      <svg viewBox="0 0 88 88" className={className} aria-hidden="true">
        <defs>
          <radialGradient id="puShieldBubble" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="60%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </radialGradient>
        </defs>
        <rect x="3" y="3" width="82" height="82" rx="18" fill="#0369a1" stroke="#bae6fd" strokeWidth="3.5" />
        <circle cx="44" cy="44" r="35" fill="url(#puShieldBubble)" stroke="#e0f2fe" strokeWidth="2.5" />
        <path
          d="M 44,17 L 65,25 L 65,45 C 65,58 55,67 44,72 C 33,67 23,58 23,45 L 23,25 Z"
          fill="rgba(165, 243, 252, 0.38)"
          stroke="#e0f2fe"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M 44,24 L 58,30 L 58,45 C 58,54 51,61 44,65 C 37,61 30,54 30,45 L 30,30 Z"
          fill="#22d3ee"
          opacity="0.72"
        />
      </svg>
    );
  }

  if (id === "lucky-breeze") {
    return (
      <svg viewBox="0 0 88 88" className={className} aria-hidden="true">
        <rect x="3" y="3" width="82" height="82" rx="18" fill="#ecfdf5" stroke="#4ade80" strokeWidth="3.5" />
        {/* Cute smiling green leaf */}
        <path
          d="M 21,67 C 13,44 24,18 48,14 C 57,36 47,63 21,67 Z"
          fill="#86efac"
          stroke="#15803d"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <path d="M 16,72 Q 30,54 44,28" fill="none" stroke="#15803d" strokeWidth="2.8" strokeLinecap="round" />
        {/* Cute face on leaf */}
        <circle cx="31" cy="40" r="2.6" fill="#14532d" />
        <circle cx="42" cy="41" r="2.6" fill="#14532d" />
        <circle cx="26" cy="44" r="2.5" fill="#fda4af" opacity="0.8" />
        <circle cx="46" cy="45" r="2.5" fill="#fda4af" opacity="0.8" />
        <path d="M 34,45 Q 37,49 40,45" fill="none" stroke="#14532d" strokeWidth="2.2" strokeLinecap="round" />
        {/* Favorable breeze swirls */}
        <path d="M 55,26 Q 73,34 62,48" fill="none" stroke="#22c55e" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M 58,42 Q 77,50 64,65" fill="none" stroke="#4ade80" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M 48,68 Q 62,74 74,64" fill="none" stroke="#16a34a" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }

  // double-points
  return (
    <svg viewBox="0 0 88 88" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="puStarGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="82" height="82" rx="18" fill="#fffbeb" stroke="#f59e0b" strokeWidth="3.5" />
      <polygon
        points="37,11 45,28 64,30 50,43 53,61 37,52 21,61 24,43 10,30 29,28"
        fill="url(#puStarGold)"
        stroke="#92400e"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <text
        x="58"
        y="74"
        textAnchor="middle"
        fill="#facc15"
        stroke="#78350f"
        strokeWidth="6.5"
        paintOrder="stroke"
        style={{ fontSize: 32, fontWeight: 900, fontFamily: "system-ui, sans-serif" }}
      >
        x2
      </text>
    </svg>
  );
};

function getPercentTone(mudPercent: number) {
  if (mudPercent <= 0) {
    return {
      bg: "from-rose-700 via-red-700 to-rose-900",
      border: "border-rose-300",
      numColor: "text-rose-100",
    };
  }
  if (mudPercent <= 30) {
    return {
      bg: "from-amber-700 via-orange-700 to-amber-900",
      border: "border-amber-300",
      numColor: "text-amber-100",
    };
  }
  if (mudPercent <= 70) {
    return {
      bg: "from-emerald-600 via-teal-600 to-emerald-800",
      border: "border-emerald-200",
      numColor: "text-white",
    };
  }
  return {
    bg: "from-violet-800 via-purple-700 to-amber-600",
    border: "border-yellow-300",
    numColor: "text-yellow-200",
  };
}

const SLOT_PERCENT_STEPS = [0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100];
const SLOT_ROW_HEIGHT = 48; // px height of each reel item

export const PowerUpRevealBanner: React.FC<{
  mudPercent: number;
  powerUp?: ThrowPowerUp | null;
  rollKey?: number | string;
}> = ({ mudPercent, powerUp = null, rollKey }) => {
  const clampedTarget = Math.max(0, Math.min(100, Math.round(mudPercent)));
  const safeTarget = SLOT_PERCENT_STEPS.reduce((best, step) =>
    Math.abs(step - clampedTarget) < Math.abs(best - clampedTarget) ? step : best
  );
  const targetIdx = SLOT_PERCENT_STEPS.indexOf(safeTarget);
  const resolvedTargetIdx = targetIdx >= 0 ? targetIdx : 6;

  // Build 3 full spin cycles ending cleanly on the exact target percentage
  const reelStrip = useMemo(() => {
    const items: number[] = [];
    for (let cycle = 0; cycle < 3; cycle++) {
      for (const pct of SLOT_PERCENT_STEPS) {
        items.push(pct);
      }
    }
    return items;
  }, []);

  const stopIndex = 2 * SLOT_PERCENT_STEPS.length + resolvedTargetIdx;
  const startIndex = (resolvedTargetIdx + 4) % SLOT_PERCENT_STEPS.length;

  const [offsetY, setOffsetY] = useState<number>(-startIndex * SLOT_ROW_HEIGHT);
  const [settled, setSettled] = useState<boolean>(false);
  const [isBlurring, setIsBlurring] = useState<boolean>(true);
  const lastRowRef = useRef<number>(-1);

  useEffect(() => {
    setSettled(false);
    setIsBlurring(true);
    setOffsetY(-startIndex * SLOT_ROW_HEIGHT);
    lastRowRef.current = startIndex;

    const startTime = performance.now();
    const duration = 1550;
    const distance = (stopIndex - startIndex) * SLOT_ROW_HEIGHT;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      // Smooth slot-machine ease-out-quart with dramatic slow-down on last few stops
      const eased = 1 - Math.pow(1 - t, 3.6);
      const currentY = -startIndex * SLOT_ROW_HEIGHT - distance * eased;
      setOffsetY(currentY);
      setIsBlurring(t < 0.62);

      const curRow = Math.round(Math.abs(currentY) / SLOT_ROW_HEIGHT);
      if (curRow !== lastRowRef.current && t < 1) {
        lastRowRef.current = curRow;
        try {
          phaoDatSfx.playHeightTick(Math.min(10, Math.max(1, (curRow % 10) + 1)));
        } catch {}
      }

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setOffsetY(-stopIndex * SLOT_ROW_HEIGHT);
        setIsBlurring(false);
        setSettled(true);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [rollKey, startIndex, stopIndex]);

  const tone = getPercentTone(settled ? safeTarget : 50);

  return (
    <div
      className={`inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-gradient-to-r ${
        settled && powerUp ? powerUp.cardBg : settled ? tone.bg : "from-slate-800 via-indigo-900 to-slate-900"
      } border-[3px] ${
        settled && powerUp ? powerUp.borderColor : settled ? tone.border : "border-yellow-300"
      } text-white shadow-[0_5px_0_rgba(39,14,2,0.55)] select-none transition-all duration-300 ${
        settled ? "scale-105" : "scale-100"
      }`}
    >
      {/* Arcade Slot-Machine % Reel Window */}
      <div className="flex items-center gap-2 shrink-0">
        {settled && safeTarget <= 0 && (
          <img
            src={PHAO_DAT_SPRITES.dogWalk}
            alt="Village puppy"
            referrerPolicy="no-referrer"
            className="w-10 h-10 object-contain drop-shadow shrink-0 animate-bounce"
          />
        )}

        <div
          className="relative w-[108px] sm:w-[122px] rounded-xl bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border-[3px] border-yellow-300 shadow-[inset_0_4px_10px_rgba(0,0,0,0.85),0_2px_0_rgba(0,0,0,0.5)] overflow-hidden"
          style={{ height: `${SLOT_ROW_HEIGHT}px` }}
          aria-label={`Rolled ${safeTarget}%`}
        >
          {/* Moving vertical reel strip */}
          <div
            className="w-full will-change-transform"
            style={{
              transform: `translate3d(0, ${offsetY}px, 0)`,
              filter: isBlurring ? "blur(1.2px)" : "none",
            }}
          >
            {reelStrip.map((pct, i) => (
              <div
                key={i}
                className={`flex items-center justify-center font-black tabular-nums leading-none tracking-tight ${
                  pct === 0
                    ? "text-rose-400"
                    : pct >= 80
                    ? "text-yellow-300"
                    : pct >= 40
                    ? "text-emerald-300"
                    : "text-amber-300"
                } ${
                  settled && i === stopIndex ? "text-3xl sm:text-[2rem] scale-105 transition-transform" : "text-2xl sm:text-3xl"
                }`}
                style={{ height: `${SLOT_ROW_HEIGHT}px` }}
              >
                {pct}%
              </div>
            ))}
          </div>

          {/* Top & Bottom curved reel drum shadows */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-black/75 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-black/75 to-transparent" />

          {/* Subtle center payline markers */}
          <div className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-3 bg-yellow-300 rounded-r-full shadow" />
          <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-1.5 h-3 bg-yellow-300 rounded-l-full shadow" />
        </div>

        {/* Dog Mode high-risk high-reward badge: Hit Dog = 0m, Dodge Dog = ×2! */}
        {settled && safeTarget <= 0 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-950/75 border-2 border-yellow-300 shadow shrink-0">
            <span className="text-sm sm:text-base font-black text-yellow-300 leading-none">×2</span>
            <span className="text-xs font-black text-rose-200 leading-none">/</span>
            <span className="text-sm sm:text-base font-black text-rose-300 leading-none">0m</span>
          </div>
        )}
      </div>

      {/* Optional Paired Power-Up (Mystified while spinning, reveals on lock!) */}
      {powerUp && (
        <>
          <span className="text-xl font-black text-yellow-200 leading-none">+</span>
          {settled ? (
            <div className="flex items-center gap-2 shrink-0 animate-bounce">
              <PowerUpIcon2D id={powerUp.id} className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 drop-shadow" />
              <span className="text-base sm:text-lg font-black text-white whitespace-nowrap leading-none">
                {powerUp.name}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0 px-2.5 py-1.5 rounded-xl bg-white/10 border border-yellow-200/40">
              <span className="text-xl font-black text-yellow-300 animate-pulse">?</span>
              <span className="text-sm sm:text-base font-black text-yellow-100/90 whitespace-nowrap leading-none">
                Rolling...
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const ActivePowerUpTag: React.FC<{
  mudPercent: number;
  powerUp?: ThrowPowerUp | null;
}> = ({ mudPercent, powerUp = null }) => {
  const tone = getPercentTone(mudPercent);

  return (
    <div
      className={`fixed bottom-3 left-3 z-30 flex items-center gap-2.5 px-3.5 py-2 rounded-[1.25rem] bg-gradient-to-r ${
        powerUp ? powerUp.cardBg : tone.bg
      } border-[3px] ${
        powerUp ? powerUp.borderColor : tone.border
      } text-white shadow-[0_6px_0_#270e02,0_10px_20px_rgba(0,0,0,0.42)] select-none`}
    >
      <div className="flex items-center gap-1.5 shrink-0">
        {mudPercent <= 0 && (
          <img
            src={PHAO_DAT_SPRITES.dogWalk}
            alt="Village puppy"
            referrerPolicy="no-referrer"
            className="w-8 h-8 object-contain drop-shadow shrink-0"
          />
        )}
        {mudPercent <= 0 ? (
          <div className="flex items-center gap-1 leading-none">
            <span className="text-lg sm:text-xl font-black text-yellow-300 drop-shadow">×2</span>
            <span className="text-xs font-black text-rose-200">/</span>
            <span className="text-lg sm:text-xl font-black text-rose-200 drop-shadow">0m</span>
          </div>
        ) : (
          <span className={`text-xl sm:text-2xl font-black tabular-nums leading-none ${tone.numColor}`}>
            {mudPercent}%
          </span>
        )}
      </div>

      {powerUp && (
        <>
          <span className="text-base font-black text-yellow-200 leading-none">+</span>
          <div className="flex items-center gap-1.5 pr-0.5 shrink-0">
            <PowerUpIcon2D id={powerUp.id} className="w-9 h-9 shrink-0 drop-shadow" />
            <span className="text-sm sm:text-base font-black text-white leading-none whitespace-nowrap">
              {powerUp.name}
            </span>
          </div>
        </>
      )}
    </div>
  );
};

// ==========================================
// 6. ROAMING COURTYARD DOG (WALKS AROUND WHILE PLAYER PICKS 1..10 IN DOG MODE!)
// ==========================================
export const CourtyardRoamingDog: React.FC<{
  posRef: React.MutableRefObject<{ x: number; dir: 1 | -1 }>;
}> = ({ posRef }) => {
  const [renderState, setRenderState] = React.useState<{
    x: number;
    dir: 1 | -1;
    hopY: number;
    tilt: number;
    bark: boolean;
  }>(() => ({
    x: posRef.current.x,
    dir: posRef.current.dir,
    hopY: 0,
    tilt: 0,
    bark: false,
  }));

  React.useEffect(() => {
    // Start puppy near one side of the courtyard walking across the bricks
    let x = Math.random() > 0.5 ? -0.78 : 0.78;
    let dir: 1 | -1 = x < 0 ? 1 : -1;
    let walkPhase = 0;
    let pauseLeft = 0;
    let nextPauseAt = 2.1 + Math.random() * 1.6;
    let elapsedTotal = 0;
    let barkUntil = 0.9;
    let speed = 0.54;
    let lastTime = performance.now();
    let rafId = 0;

    posRef.current = { x, dir };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedTotal += dt;

      if (pauseLeft > 0) {
        pauseLeft -= dt;
      } else {
        if (elapsedTotal >= nextPauseAt && Math.abs(x) < 0.72) {
          // Brief playful sniff / look-around pause, occasionally reversing direction!
          pauseLeft = 0.25 + Math.random() * 0.28;
          nextPauseAt = elapsedTotal + 2.2 + Math.random() * 2.0;
          speed = 0.46 + Math.random() * 0.22;
          if (Math.random() < 0.35) {
            dir = dir === 1 ? -1 : 1;
          }
          barkUntil = elapsedTotal + 0.65;
        } else {
          x += dir * speed * dt;
          walkPhase += dt * (9.5 + speed * 4.5);
          if (x >= 0.94) {
            x = 0.94;
            dir = -1;
            speed = 0.48 + Math.random() * 0.2;
          } else if (x <= -0.94) {
            x = -0.94;
            dir = 1;
            speed = 0.48 + Math.random() * 0.2;
          }
        }
      }

      posRef.current = { x, dir };

      const isMoving = pauseLeft <= 0;
      const hopY = isMoving ? -Math.abs(Math.sin(walkPhase)) * 11 : -Math.abs(Math.sin(elapsedTotal * 6)) * 2.5;
      const tilt = isMoving ? Math.sin(walkPhase) * 6 : Math.sin(elapsedTotal * 8) * 3;
      const bark = elapsedTotal < barkUntil;

      setRenderState({ x, dir, hopY, tilt, bark });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [posRef]);

  // Map normalized x (-1..+1) across 10%..90% of the courtyard stage width
  const leftPercent = 50 + renderState.x * 40;
  // dog-walk.png naturally faces LEFT; flip horizontally when walking RIGHT (dir === 1)
  const scaleX = renderState.dir === 1 ? -1 : 1;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-[132px] sm:bottom-[146px] md:bottom-[152px] h-32 z-[25] overflow-visible select-none"
      aria-hidden="true"
    >
      <div
        className="absolute bottom-0 will-change-transform"
        style={{
          left: `${leftPercent.toFixed(2)}%`,
          transform: "translateX(-50%)",
        }}
      >
        {/* Soft brick-floor contact shadow directly under the trotting paws */}
        <div
          className="mx-auto w-24 sm:w-28 h-4 rounded-full bg-[#240d02]/40 blur-[2px] -mb-3 transition-transform duration-75"
          style={{
            transform: `scale(${(1 - Math.abs(renderState.hopY) * 0.015).toFixed(3)})`,
          }}
        />

        {/* Cheerful comic bark bubble */}
        {renderState.bark && (
          <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-xl bg-amber-50 border-2 border-amber-900 text-amber-800 font-black text-xs whitespace-nowrap shadow-md">
            Arf!
          </div>
        )}

        {/* Bouncy walking village puppy sprite */}
        <img
          src={PHAO_DAT_SPRITES.dogWalk}
          alt="Village puppy walking around courtyard"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-24 sm:w-28 md:w-32 h-auto object-contain drop-shadow-[0_6px_8px_rgba(35,14,3,0.4)]"
          style={{
            transform: `translate3d(0, ${renderState.hopY.toFixed(1)}px, 0) rotate(${(
              renderState.tilt * scaleX
            ).toFixed(1)}deg) scaleX(${scaleX})`,
          }}
        />
      </div>
    </div>
  );
};

// ==========================================
// 7. REAL-CHARACTER HEIGHT STANCE HELPER (1 = LOW -> 10 = HIGH)
// ==========================================
export function getFormationPoseLabel(heightLevel: number): string {
  const h = Math.max(1, Math.min(10, Math.round(heightLevel)));
  const labels = [
    "1 · Holding Very Low",
    "2 · Low Thigh Hold",
    "3 · Hip Level Hold",
    "4 · Waist Level Hold",
    "5 · Chest Level Hold",
    "6 · Shoulder Lift",
    "7 · Head High Lift",
    "8 · Overhead Lift",
    "9 · High Reach",
    "10 · Max Hands Up",
  ];
  return labels[h - 1];
}


