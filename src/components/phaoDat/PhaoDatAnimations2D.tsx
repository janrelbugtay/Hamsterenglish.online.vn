import React from "react";
import { Wind } from "lucide-react";
import {
  getWindProfile,
  MudType,
  PhaoDatCharacterOption,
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
// 3. CONTINUOUS 2D PATTING & SHAPING MOVEMENT (REAL TEAM CHARACTER)
// ==========================================
interface RealCharacterPatting2DProps {
  character: PhaoDatCharacterOption;
  teamName: string;
  patPulse: boolean;
  onPatClick?: () => void;
}

export const RealCharacterPatting2D: React.FC<RealCharacterPatting2DProps> = ({
  character,
  teamName,
  patPulse,
  onPatClick,
}) => {
  return (
    <div
      onClick={onPatClick}
      className="relative flex items-end justify-center cursor-pointer select-none"
    >
      <style>{`
        @keyframes pd-pat-motion {
          0%   { transform: translateY(-7px) rotate(2.6deg) scaleX(0.98) scaleY(1.03); }
          36%  { transform: translateY(9px) rotate(-3.4deg) scaleX(1.055) scaleY(0.93); }
          52%  { transform: translateY(-4px) rotate(1.8deg) scaleX(0.99) scaleY(1.02); }
          82%  { transform: translateY(7px) rotate(-2.4deg) scaleX(1.04) scaleY(0.945); }
          100% { transform: translateY(-7px) rotate(2.6deg) scaleX(0.98) scaleY(1.03); }
        }
        @keyframes pd-pat-ripple {
          0%, 28% { transform: scale(0.55); opacity: 0; }
          38%     { transform: scale(1.02); opacity: 0.9; }
          66%     { transform: scale(1.42); opacity: 0; }
          100%    { transform: scale(1.42); opacity: 0; }
        }
        @keyframes pd-pat-arcs {
          0%, 22% { transform: translateY(-10px) scale(0.8); opacity: 0; }
          38%     { transform: translateY(2px) scale(1.08); opacity: 1; }
          60%     { transform: translateY(-6px) scale(1.18); opacity: 0; }
          100%    { transform: translateY(-6px) scale(1.18); opacity: 0; }
        }
        @keyframes pd-pat-spark {
          0%, 26% { transform: translate(0px, 0px) scale(0.4); opacity: 0; }
          42%     { transform: translate(var(--sx), var(--sy)) scale(1.15); opacity: 1; }
          74%     { transform: translate(calc(var(--sx) * 1.65), calc(var(--sy) * 1.5)) scale(0.35); opacity: 0; }
          100%    { opacity: 0; }
        }
      `}</style>

      {/* Soft ground shadow pulsing with pat rhythm */}
      <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[310px] sm:w-[390px] h-9 rounded-full bg-amber-950/40 blur-md pointer-events-none" />

      {/* Continuous rhythmic patting character container */}
      <div
        className="relative"
        style={{
          transformOrigin: "50% 88%",
          animation: "pd-pat-motion 0.68s cubic-bezier(0.34, 1.25, 0.64, 1) infinite",
        }}
      >
        <img
          src={character.patImg}
          alt={`${teamName} patting and shaping mud`}
          referrerPolicy="no-referrer"
          className={`h-[275px] sm:h-[360px] md:h-[420px] w-auto object-contain relative z-10 drop-shadow-[0_18px_22px_rgba(45,18,5,0.5)] transition-transform duration-100 ${
            patPulse ? "scale-x-[1.03] scale-y-[0.96]" : ""
          }`}
        />

        {/* Animated 2D Patting Impact Arcs, Compression Rings & Wet Clay Splashes */}
        <svg
          viewBox="0 0 360 320"
          className="absolute inset-0 w-full h-full pointer-events-none z-20 overflow-visible"
        >
          {/* Left-hand & right-hand slap impact arcs synchronized with pat beat */}
          <g
            style={{
              transformOrigin: "170px 186px",
              animation: "pd-pat-arcs 0.68s ease-out infinite",
            }}
          >
            <path
              d="M 102,162 Q 124,142 152,150"
              fill="none"
              stroke="#fef08a"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M 90,178 Q 112,164 134,170"
              fill="none"
              stroke="#fde047"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M 192,154 Q 218,144 238,164"
              fill="none"
              stroke="#fef08a"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M 206,174 Q 226,166 244,180"
              fill="none"
              stroke="#fde047"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* Comic slap starbursts where palms press clay */}
            <path
              d="M 150,180 L 142,166 L 156,174 L 164,160 L 168,176 L 182,170 L 172,184"
              fill="#fde047"
              stroke="#78350f"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
          </g>

          {/* Expanding mud-squish ripple ring */}
          <ellipse
            cx="155"
            cy="245"
            rx="92"
            ry="28"
            fill="none"
            stroke="#fef08a"
            strokeWidth="4"
            strokeDasharray="14 10"
            style={{
              transformOrigin: "155px 245px",
              animation: "pd-pat-ripple 0.68s ease-out infinite",
            }}
          />

          {/* Continuous flying wet clay droplets on every pat beat */}
          {[
            { cx: 132, cy: 190, r: 5.5, sx: "-42px", sy: "-34px", delay: "0s" },
            { cx: 162, cy: 184, r: 4.5, sx: "-12px", sy: "-48px", delay: "0.06s" },
            { cx: 194, cy: 192, r: 5, sx: "44px", sy: "-32px", delay: "0.1s" },
            { cx: 118, cy: 214, r: 4, sx: "-52px", sy: "-14px", delay: "0.34s" },
            { cx: 205, cy: 212, r: 4.5, sx: "48px", sy: "-18px", delay: "0.38s" },
          ].map((sp, i) => (
            <circle
              key={i}
              cx={sp.cx}
              cy={sp.cy}
              r={sp.r}
              fill={i % 2 === 0 ? "#8a5a36" : "#fde68a"}
              stroke="#3b1d0a"
              strokeWidth="1.8"
              style={{
                ["--sx" as any]: sp.sx,
                ["--sy" as any]: sp.sy,
                animation: `pd-pat-spark 0.68s ease-out ${sp.delay} infinite`,
              }}
            />
          ))}
        </svg>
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
  windSpeed?: number;
  windDir?: 1 | -1;
  teamName?: string;
  activePowerUp?: ThrowPowerUp | null;
}

export const RealCharacterThrowPose2D: React.FC<RealCharacterThrowPose2DProps> = ({
  character,
  heightLevel,
  windSpeed = 12,
  windDir = 1,
  teamName = "Champion",
  activePowerUp = null,
}) => {
  const h = Math.max(1, Math.min(10, Math.round(heightLevel)));
  const poseImgSrc =
    character.poseImgs?.[h - 1] || character.actionImg || character.avatarImg;

  // Preload all 10 poses for this character so switching 1..10 is instant with zero flicker
  React.useEffect(() => {
    if (!character.poseImgs) return;
    character.poseImgs.forEach((src) => {
      const img = new window.Image();
      img.src = src;
    });
  }, [character]);

  const isWindShaking =
    windSpeed >= 24 &&
    h >= 8 &&
    activePowerUp?.id !== "wind-shield" &&
    activePowerUp?.id !== "lucky-breeze";
  const windLean = isWindShaking ? windDir * (h - 7) * 1.4 : 0;

  // Consistent standing ground baseline (feet planted at y = 374) while crouch -> tall reach rises naturally!
  const spriteHeightByLevel: Record<number, number> = {
    1: 278,
    2: 290,
    3: 298,
    4: 314,
    5: 320,
    6: 324,
    7: 332,
    8: 344,
    9: 356,
    10: 368,
  };
  const auraCenterYByLevel: Record<number, number> = {
    1: 316,
    2: 296,
    3: 278,
    4: 242,
    5: 220,
    6: 196,
    7: 162,
    8: 126,
    9: 74,
    10: 58,
  };

  const spriteH = spriteHeightByLevel[h] || 320;
  const spriteW = 340;
  const spriteY = 374 - spriteH;
  const auraY = auraCenterYByLevel[h] || 200;

  return (
    <svg
      viewBox="0 0 420 390"
      className="h-[275px] sm:h-[345px] md:h-[395px] w-auto select-none overflow-visible drop-shadow-[0_14px_18px_rgba(45,18,5,0.45)]"
      role="img"
      aria-label={`${teamName} holding mud at height ${h} of 10`}
    >
      {/* Floor Ground Shadow (wider on deep crouch 1-3, compact on tall overhead reach 9-10) */}
      <ellipse
        cx="210"
        cy="374"
        rx={h <= 3 ? 116 : h >= 9 ? 84 : 102}
        ry={h >= 9 ? 12 : 15}
        fill="rgba(35, 14, 3, 0.42)"
        style={{ transition: "all 180ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      />

      {/* Real Generated Character Pose Sprite (1 = Deep Low Crouch -> 10 = Full Hands Up!) */}
      <g
        transform={`translate(210, 374) rotate(${windLean}) translate(-210, -374)`}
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
        />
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

export const PowerUpRevealBanner: React.FC<{ powerUp: ThrowPowerUp }> = ({ powerUp }) => (
  <div
    className={`flex items-center gap-3 px-4 py-2 rounded-2xl bg-gradient-to-r ${powerUp.cardBg} border-[3px] ${powerUp.borderColor} text-white shadow-[0_5px_0_rgba(39,14,2,0.55)] max-w-xl`}
  >
    <PowerUpIcon2D id={powerUp.id} className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 drop-shadow" />
    <div className="min-w-0 text-left">
      <div className="flex items-center gap-2">
        <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-yellow-200">
          BONUS POWER-UP ACTIVE!
        </span>
      </div>
      <div className="text-base sm:text-lg font-black leading-tight text-white">
        {powerUp.name}
      </div>
      <div className="text-xs font-bold text-white/90 leading-snug">
        {powerUp.description}
      </div>
    </div>
  </div>
);

export const ActivePowerUpTag: React.FC<{ powerUp: ThrowPowerUp }> = ({ powerUp }) => (
  <div
    className={`fixed bottom-3 left-3 z-30 flex items-center gap-2.5 px-3 py-2 rounded-[1.25rem] bg-gradient-to-r ${powerUp.cardBg} border-[3px] ${powerUp.borderColor} text-white shadow-[0_6px_0_#270e02,0_10px_20px_rgba(0,0,0,0.42)] select-none`}
  >
    <PowerUpIcon2D id={powerUp.id} className="w-11 h-11 shrink-0 drop-shadow" />
    <div className="pr-1">
      <div className="text-[10px] font-black uppercase tracking-wider text-yellow-200 leading-none">
        Active Power-Up
      </div>
      <div className="text-sm sm:text-base font-black text-white leading-tight mt-0.5">
        {powerUp.name}
      </div>
      <div className="text-[11px] font-bold text-white/90 leading-none mt-0.5">
        {powerUp.shortEffect}
      </div>
    </div>
  </div>
);

// ==========================================
// 6. REAL-CHARACTER HEIGHT STANCE HELPER (1 = LOW -> 10 = HIGH)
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

