import React, { useState } from 'react';
import {
  Sumo3DCharacter,
  SumoCharacterType as Sumo3DCharacterId,
  SumoAnimPreset,
  loadSavedForm3DCharacters,
} from './Sumo3DCharacter';

export type SumoCharacterType = Sumo3DCharacterId;

export type SumoCameraMode = 'dynamic' | 'closeup' | 'low' | 'overhead' | 'wide';

export interface SumoCharacterOption {
  id: SumoCharacterType;
  name: string;
  title: string;
  badge: string;
  isCustomSaved?: boolean;
}

export const SUMO_CHARACTER_OPTIONS: SumoCharacterOption[] = [
  {
    id: 'rikishi',
    name: 'Blue Sumo Wrestler',
    title: 'Warm skin, royal blue headband & mawashi',
    badge: '🥋',
  },
  {
    id: 'panda',
    name: 'Panda Sumo Fighter',
    title: 'White panda body, crimson headband & mawashi',
    badge: '🐼',
  },
  {
    id: 'kitsune',
    name: 'Kitsune Spirit Mage',
    title: 'Twin fox ears, silver hair, indigo kimono',
    badge: '🦊',
  },
  {
    id: 'knight',
    name: 'Starlight Knight',
    title: 'Spiky gold hair, armor, cape & blade',
    badge: '⚔️',
  },
];

export const SUMO_CAMERA_OPTIONS: { id: SumoCameraMode; label: string; shortLabel: string }[] = [
  { id: 'dynamic', label: 'Dynamic Action Cam', shortLabel: 'Dynamic' },
  { id: 'closeup', label: 'Close-Up Clash Cam', shortLabel: 'Close-Up' },
  { id: 'low', label: 'Heroic Low-Angle Cam', shortLabel: 'Low Angle' },
  { id: 'overhead', label: 'Ringside Top-Tilt Cam', shortLabel: 'Ringside' },
  { id: 'wide', label: 'Wide Stadium Cam', shortLabel: 'Wide' },
];

export interface SumoCharacterProps {
  team: 'left' | 'right';
  character?: SumoCharacterType;
  isPushing?: boolean;
  isOpponentPushing?: boolean;
  isStunned?: boolean;
  isFrozen?: boolean;
  hasLost?: boolean;
  isWinner?: boolean;
  compact?: boolean;
  size?: 'icon' | 'card' | 'library' | 'compact' | 'normal';
  viewMode?: 'library' | 'side';
  previewAnim?: SumoAnimPreset;
  className?: string;
}

export const SumoCharacter: React.FC<SumoCharacterProps> = (props) => {
  return <Sumo3DCharacter {...props} />;
};


export interface CircularSumoArenaProps {
  battlePos: number;
  winner: string | null;
  isRumbling: boolean;
  leftPushing: boolean;
  rightPushing: boolean;
  leftStunned?: boolean;
  rightStunned?: boolean;
  leftFrozen?: boolean;
  rightFrozen?: boolean;
  leftCharacter?: SumoCharacterType;
  rightCharacter?: SumoCharacterType;
  leftName?: string;
  rightName?: string;
  leftStreak?: number;
  rightStreak?: number;
  leftShield?: boolean;
  rightShield?: boolean;
  powerCallout?: string | null;
  cameraMode?: SumoCameraMode;
  onCycleCamera?: () => void;
  compact?: boolean;
  mini?: boolean;
}

export const CircularSumoArena: React.FC<CircularSumoArenaProps> = ({
  battlePos,
  winner,
  isRumbling,
  leftPushing,
  rightPushing,
  leftStunned = false,
  rightStunned = false,
  leftFrozen = false,
  rightFrozen = false,
  leftCharacter = 'rikishi',
  rightCharacter = 'panda',
  leftName = 'Blue Team',
  rightName = 'Red Team',
  leftStreak = 0,
  rightStreak = 0,
  leftShield = false,
  rightShield = false,
  powerCallout = null,
  cameraMode = 'dynamic',
  onCycleCamera,
  compact = false,
  mini = false
}) => {
  // 40 braided golden rice-straw bales (Tawara) forming a large, deep circular Sumo ring
  const strawBales = Array.from({ length: 40 }).map((_, i) => {
    const angle = (i / 40) * Math.PI * 2;
    const rx = 420;
    const ry = 128;
    const cx = 500 + Math.cos(angle) * rx;
    const cy = 186 + Math.sin(angle) * ry;
    const deg = (angle * 180) / Math.PI + 90;
    const isCardinal = i === 0 || i === 10 || i === 20 || i === 30;
    return { cx, cy, deg, isCardinal, i };
  });

  const normOffset = (battlePos - 50) / 38;
  const circleArcY = Math.max(0, (1 - normOffset * normOffset) * 8);

  // Fixed stationary Close-Up Cam framing — firmly seated on the park lawn above the question banner
  const closeUpArenaStyle: React.CSSProperties = {
    transform: `perspective(1100px) scale(${mini ? 1.02 : compact ? 1.08 : 1.14}) translate(0%, 2%)`,
  };

  const leftIsWinner = Boolean(winner && (winner === 'Blue Team' || winner === leftName));
  const rightIsWinner = Boolean(winner && (winner === 'Red Team' || winner === rightName));
  const isHeavyClash =
    (leftPushing && leftStreak >= 2) || (rightPushing && rightStreak >= 2);

  return (
    <div
      className={`w-[99%] sm:w-[96%] lg:w-[92%] max-w-[1380px] mx-auto relative flex items-center justify-center overflow-visible z-10 ${
        mini
          ? 'h-[120px] sm:h-[145px] md:h-[170px]'
          : compact
          ? 'h-[175px] sm:h-[205px] md:h-[235px]'
          : 'h-[205px] sm:h-[245px] md:h-[285px] lg:h-[320px]'
      }`}
    >
      {/* STATIONARY CLOSE-UP CAMERA RIG CONTAINER FOR ARENA & FIGHTERS */}
      <div
        className="w-full h-full relative flex items-center justify-center origin-center"
        style={closeUpArenaStyle}
      >
        {/* LARGE GROUNDED CIRCULAR SUMO DOHYO ARENA EMBEDDED IN THE PARK LAWN */}
        <svg
          viewBox="0 0 1000 375"
          className="w-full h-full overflow-visible pointer-events-none select-none"
        >
          <defs>
            {/* Packed Circular Sumo Clay Gradient */}
            <radialGradient id="dohyo-clay-circle" cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#fae1c3" />
              <stop offset="52%" stopColor="#e6bc8a" />
              <stop offset="85%" stopColor="#c89662" />
              <stop offset="100%" stopColor="#9c6b3b" />
            </radialGradient>

            {/* Soft Blended Turf Ambient Occlusion Shadow (Grounds the Mound Directly Into the Lawn) */}
            <radialGradient id="dohyo-turf-ao" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0a361a" stopOpacity="0.65" />
              <stop offset="68%" stopColor="#14532d" stopOpacity="0.45" />
              <stop offset="88%" stopColor="#15803d" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#16a34a" stopOpacity="0" />
            </radialGradient>

            {/* Earthen Grass Berm Footing Gradient */}
            <linearGradient id="dohyo-soil-skirt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5c3a1a" />
              <stop offset="65%" stopColor="#3f2711" />
              <stop offset="100%" stopColor="#14532d" />
            </linearGradient>

            {/* Sloped Earthen Mound Foundation (3D Terraced Dohyo Base on the Ground) */}
            <linearGradient id="dohyo-earth-slope" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#b47b44" />
              <stop offset="45%" stopColor="#85582c" />
              <stop offset="85%" stopColor="#5c3a1a" />
              <stop offset="100%" stopColor="#3f2711" />
            </linearGradient>

            {/* Golden Braided Straw Bale (Tawara) Gradient */}
            <linearGradient id="tawara-straw-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="45%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
          </defs>

          {/* 1. NATURAL GROUNDED TURF AO & PACKED SOIL FOOTING BLENDED DIRECTLY INTO THE GRASS */}
          <ellipse cx="500" cy="248" rx="512" ry="132" fill="url(#dohyo-turf-ao)" />
          <ellipse cx="500" cy="240" rx="486" ry="118" fill="#14532d" opacity="0.42" />
          <ellipse cx="500" cy="234" rx="474" ry="110" fill="url(#dohyo-soil-skirt)" opacity="0.88" />

          {/* 2. SLOPED 3D EARTHEN CLAY MOUND (TRAPEZOIDAL DOHYO BASE ROOTED TO THE GROUND) */}
          <path
            d="M 54,186 L 24,242 Q 500,356 976,242 L 946,186 Z"
            fill="url(#dohyo-earth-slope)"
            stroke="#451a03"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />

          {/* Wooden Retaining Logs Around the Earthen Base */}
          {Array.from({ length: 23 }).map((_, idx) => {
            const t = idx / 22;
            const angle = Math.PI * (0.05 + t * 0.9);
            const lx = 500 - Math.cos(angle) * 458;
            const ly = 196 + Math.sin(angle) * 116;
            return (
              <rect
                key={`stake-${idx}`}
                x={lx - 5.5}
                y={ly - 8}
                width="11"
                height="26"
                rx="3"
                fill="#78350f"
                stroke="#451a03"
                strokeWidth="1.5"
              />
            );
          })}

          {/* Front Stone & Timber Steps Embedded Into the Park Grass Leading Up onto the Dohyo */}
          <g>
            <ellipse cx="500" cy="316" rx="76" ry="10" fill="#14532d" opacity="0.45" />
            <rect x="432" y="298" width="136" height="17" rx="4" fill="#a8a29e" stroke="#57534e" strokeWidth="2" />
            <rect x="442" y="282" width="116" height="16" rx="4" fill="#d6d3d1" stroke="#57534e" strokeWidth="2" />
            <rect x="452" y="266" width="96" height="15" rx="4" fill="#e7e5e4" stroke="#57534e" strokeWidth="2" />
          </g>

          {/* 3. TOP SURFACE OF THE EARTHEN MOUND & SACRED SAND BORDER (JANOME-NO-SUNA) */}
          <ellipse
            cx="500"
            cy="186"
            rx="452"
            ry="140"
            fill="#fef3c7"
            stroke="#b45309"
            strokeWidth="3.5"
          />

          {/* 4. MAIN CIRCULAR SUMO DOHYO CLAY RING */}
          <ellipse
            cx="500"
            cy="186"
            rx="420"
            ry="128"
            fill="url(#dohyo-clay-circle)"
          />

          {/* 5. CONCENTRIC CLAY SWEEP RINGS INSIDE THE CIRCLE */}
          <ellipse
            cx="500"
            cy="186"
            rx="350"
            ry="105"
            fill="none"
            stroke="#b47b44"
            strokeWidth="2.2"
            strokeDasharray="12 9"
            opacity="0.52"
          />
          <ellipse
            cx="500"
            cy="186"
            rx="250"
            ry="75"
            fill="none"
            stroke="#b47b44"
            strokeWidth="2"
            strokeDasharray="9 7"
            opacity="0.45"
          />

          {/* 6. BLUE & RED TEAM TERRITORY ARCS INSIDE THE CIRCLE */}
          <path
            d="M 122,140 A 395,116 0 0,0 122,232"
            fill="none"
            stroke="#0055fe"
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.72"
          />
          <path
            d="M 878,140 A 395,116 0 0,1 878,232"
            fill="none"
            stroke="#dc2626"
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.72"
          />

          {/* 7. CENTER SHIKIRI-SEN (TWO WHITE SUMO STARTING LINES IN THE CIRCLE) */}
          <g>
            <ellipse
              cx="500"
              cy="186"
              rx="36"
              ry="13"
              fill="rgba(251, 191, 36, 0.28)"
              stroke="#d97706"
              strokeWidth="2.2"
            />
            <rect
              x="432"
              y="158"
              width="14"
              height="56"
              rx="7"
              fill="#ffffff"
              stroke="#92400e"
              strokeWidth="1.8"
            />
            <rect
              x="554"
              y="158"
              width="14"
              height="56"
              rx="7"
              fill="#ffffff"
              stroke="#92400e"
              strokeWidth="1.8"
            />
          </g>

          {/* 8. FULL 360° CIRCLE OF BRAIDED GOLDEN STRAW BALES (TAWARA) */}
          {strawBales.map((b) => (
            <g
              key={b.i}
              transform={`translate(${b.cx}, ${b.cy}) rotate(${b.deg})`}
            >
              <rect
                x="-25"
                y="-8"
                width="50"
                height="16"
                rx="8"
                fill={b.isCardinal ? '#f59e0b' : 'url(#tawara-straw-grad)'}
                stroke="#78350f"
                strokeWidth="2.2"
              />
              <line x1="-10" y1="-7" x2="-10" y2="7" stroke="#78350f" strokeWidth="2" />
              <line x1="0" y1="-8" x2="0" y2="8" stroke="#78350f" strokeWidth="2.4" />
              <line x1="10" y1="-7" x2="10" y2="7" stroke="#78350f" strokeWidth="2" />
            </g>
          ))}

          {/* 9. FOREGROUND PARK GRASS TUFTS & WILDFLOWERS GROWING AROUND THE BASE OF THE MOUND */}
          {[
            { x: 75, y: 268 },
            { x: 175, y: 298 },
            { x: 295, y: 318 },
            { x: 405, y: 326 },
            { x: 595, y: 326 },
            { x: 705, y: 318 },
            { x: 825, y: 298 },
            { x: 925, y: 268 },
          ].map((g, idx) => (
            <g key={`turf-${idx}`} transform={`translate(${g.x}, ${g.y})`}>
              <path
                d="M -15,6 Q -10,-12 -19,-16 M -6,6 Q -4,-14 -9,-20 M 0,6 L 2,-18 M 8,6 Q 11,-12 18,-16"
                fill="none"
                stroke="#15803d"
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <circle cx="-6" cy="-14" r="4" fill={idx % 2 === 0 ? '#fef08a' : '#ffffff'} />
              <circle cx="9" cy="-12" r="3.5" fill="#fbcfe8" />
            </g>
          ))}
        </svg>

        {/* Edge Ring-Out Danger Callouts */}
        {battlePos <= 26 && !winner && (
          <div className="absolute top-1 sm:top-3 left-4 sm:left-12 bg-red-600 text-white font-black text-xs sm:text-sm md:text-base px-4 py-1 rounded-full animate-bounce shadow-xl border-2 border-white z-30">
            {leftName.toUpperCase()} RING-OUT DANGER! 1 PUSH LEFT!
          </div>
        )}
        {battlePos >= 74 && !winner && (
          <div className="absolute top-1 sm:top-3 right-4 sm:right-12 bg-blue-600 text-white font-black text-xs sm:text-sm md:text-base px-4 py-1 rounded-full animate-bounce shadow-xl border-2 border-white z-30">
            {rightName.toUpperCase()} RING-OUT DANGER! 1 PUSH LEFT!
          </div>
        )}

        {/* Active Power-Up / Heavy Push Callout Banner */}
        {powerCallout && !winner && (
          <div className="absolute top-1 sm:top-2 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-400 via-orange-500 to-rose-600 text-white font-black text-[11px] sm:text-sm px-4 py-1 rounded-full shadow-2xl border-2 border-white z-40 whitespace-nowrap animate-bounce">
            {powerCallout}
          </div>
        )}

        {/* HEROIC GROUNDED SUMO WRESTLERS STANDING FACE-TO-FACE ON THE DOHYO CLAY FLOOR */}
        <div
          className="absolute top-[45%] flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1.35,0.36,1)] z-20 pointer-events-none"
          style={{
            left: `${
              leftIsWinner
                ? 52
                : rightIsWinner
                ? 48
                : Math.max(18, Math.min(82, battlePos))
            }%`,
            transform: `translate(-50%, calc(-56% - ${winner ? 4 : circleArcY}px))`
          }}
        >
          <div
            className={`relative flex items-center ${
              mini
                ? '-space-x-7 sm:-space-x-9'
                : compact
                ? '-space-x-12 sm:-space-x-16'
                : '-space-x-20 sm:-space-x-28 md:-space-x-36 lg:-space-x-44'
            }`}
          >
            {/* LEFT FIGHTER WRAPPER — STAYS CENTER RING ON WIN, KNOCKED OUT OF CIRCLE ON LOSS */}
            <div
              className={`relative flex flex-col items-center transition-all ${
                rightIsWinner
                  ? 'duration-700 ease-out -translate-x-[230px] sm:-translate-x-[310px] md:-translate-x-[385px] lg:-translate-x-[440px] translate-y-10 sm:translate-y-14 -rotate-[30deg] scale-90 opacity-95 z-10'
                  : leftIsWinner
                  ? 'duration-500 ease-out translate-x-[55px] sm:translate-x-[75px] md:translate-x-[95px] -translate-y-2 scale-110 z-40'
                  : leftPushing
                  ? 'duration-300 ease-out translate-x-4 sm:translate-x-7 z-30'
                  : rightPushing
                  ? 'duration-300 ease-out translate-x-1.5 sm:translate-x-3'
                  : 'duration-300 ease-out'
              }`}
            >
              {!winner && (leftStreak >= 2 || leftShield) && (
                <div className="absolute -top-6 sm:-top-8 z-30 flex items-center gap-1 whitespace-nowrap">
                  {leftStreak >= 2 && (
                    <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-[9px] sm:text-[11px] shadow-md border border-white tabular-nums">
                      {leftStreak}x STREAK
                    </span>
                  )}
                </div>
              )}
              <SumoCharacter
                team="left"
                character={leftCharacter}
                isPushing={!winner && leftPushing}
                isOpponentPushing={!winner && rightPushing}
                isStunned={!winner && leftStunned}
                isFrozen={!winner && leftFrozen}
                hasLost={rightIsWinner}
                isWinner={leftIsWinner}
                compact={compact}
                size={mini ? 'card' : undefined}
                viewMode={mini ? 'side' : undefined}
              />
            </div>

            {/* Live Sumo Clash Shockwave Between Wrestlers */}
            {!winner && (leftPushing || rightPushing || isRumbling) && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none flex items-center justify-center">
                <div
                  className={`${
                    isHeavyClash
                      ? 'w-16 h-16 sm:w-24 sm:h-24 border-[6px] border-amber-400 shadow-[0_0_30px_rgba(245,158,11,0.9)]'
                      : 'w-12 h-12 sm:w-16 sm:h-16 border-4 border-amber-300/90'
                  } rounded-full animate-ping`}
                />
              </div>
            )}

            {/* RIGHT FIGHTER WRAPPER — STAYS CENTER RING ON WIN, KNOCKED OUT OF CIRCLE ON LOSS */}
            <div
              className={`relative flex flex-col items-center transition-all ${
                leftIsWinner
                  ? 'duration-700 ease-out translate-x-[230px] sm:translate-x-[310px] md:translate-x-[385px] lg:translate-x-[440px] translate-y-10 sm:translate-y-14 rotate-[30deg] scale-90 opacity-95 z-10'
                  : rightIsWinner
                  ? 'duration-500 ease-out -translate-x-[55px] sm:-translate-x-[75px] md:-translate-x-[95px] -translate-y-2 scale-110 z-40'
                  : rightPushing
                  ? 'duration-300 ease-out -translate-x-4 sm:-translate-x-7 z-30'
                  : leftPushing
                  ? 'duration-300 ease-out -translate-x-1.5 sm:-translate-x-3'
                  : 'duration-300 ease-out'
              }`}
            >
              {!winner && (rightStreak >= 2 || rightShield) && (
                <div className="absolute -top-6 sm:-top-8 z-30 flex items-center gap-1 whitespace-nowrap">
                  {rightStreak >= 2 && (
                    <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-[9px] sm:text-[11px] shadow-md border border-white tabular-nums">
                      {rightStreak}x STREAK
                    </span>
                  )}
                </div>
              )}
              <SumoCharacter
                team="right"
                character={rightCharacter}
                isPushing={!winner && rightPushing}
                isOpponentPushing={!winner && leftPushing}
                isStunned={!winner && rightStunned}
                isFrozen={!winner && rightFrozen}
                hasLost={leftIsWinner}
                isWinner={rightIsWinner}
                compact={compact}
                size={mini ? 'card' : undefined}
                viewMode={mini ? 'side' : undefined}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Unobstructed Top Victory Banner — Leaves the Forward-Celebrating Winner & Knocked-Out Loser Fully Visible */}
      {winner && (
        <div className="absolute -top-3 sm:-top-2 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-2 duration-300 pointer-events-none">
          <div className="bg-[#1f1a16]/95 border-2 border-amber-400 text-white px-5 sm:px-7 py-2 sm:py-2.5 rounded-2xl shadow-2xl flex flex-col items-center text-center whitespace-nowrap">
            <div className="text-amber-400 font-black tracking-widest text-[10px] sm:text-[11px] uppercase">
              {winner === 'Draw' ? 'TIME UP · DRAW!' : 'OSHIDASHI · RING-OUT!'}
            </div>
            <div className="text-base sm:text-xl md:text-2xl font-black tracking-tight text-white drop-shadow">
              {winner === 'Draw'
                ? 'MATCH TIED!'
                : `${(leftIsWinner ? leftName : rightName).toUpperCase()} WINS!`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export interface SumoCharacterPickerModalProps {
  isOpen: boolean;
  leftCharacter: SumoCharacterType;
  rightCharacter: SumoCharacterType;
  onSelectLeft: (char: SumoCharacterType) => void;
  onSelectRight: (char: SumoCharacterType) => void;
  onClose: () => void;
}

export const SumoCharacterPickerModal: React.FC<SumoCharacterPickerModalProps> = ({
  isOpen,
  leftCharacter,
  rightCharacter,
  onSelectLeft,
  onSelectRight,
  onClose,
}) => {
  const [previewAnim, setPreviewAnim] = useState<SumoAnimPreset>('auto');

  if (!isOpen) return null;

  const savedChars = loadSavedForm3DCharacters();
  const customOptions: SumoCharacterOption[] = savedChars.map((s) => ({
    id: s.id,
    name: s.name || 'Saved 3D Fighter',
    title: s.subtitle || 'Custom FORM3D Character',
    badge: '✨',
    isCustomSaved: true,
  }));

  const allOptions = [...SUMO_CHARACTER_OPTIONS, ...customOptions];
  const leftInfo = allOptions.find((c) => c.id === leftCharacter) || SUMO_CHARACTER_OPTIONS[0];
  const rightInfo = allOptions.find((c) => c.id === rightCharacter) || SUMO_CHARACTER_OPTIONS[1];

  const animButtons: { id: SumoAnimPreset; label: string }[] = [
    { id: 'auto', label: '1. Fight Stance' },
    { id: 'idle', label: '2. Idle Breathe' },
    { id: 'blink', label: '3. Eye Blink' },
    { id: 'bounce', label: '4. Body Bounce' },
    { id: 'push', label: '5. Forward Push' },
    { id: 'fight', label: '6. Punch / Push' },
    { id: 'victory', label: '7. Victory' },
  ];

  return (
    <div className="fixed inset-0 z-[120] w-screen h-screen bg-gradient-to-b from-slate-900 via-indigo-950 to-slate-950 text-white flex flex-col justify-between p-4 sm:p-6 md:p-8 overflow-y-auto animate-in fade-in duration-200 select-none">
      {/* Top Bar */}
      <div className="w-full max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-white/15 shrink-0">
        <div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white uppercase tracking-tight italic">
            Choose Your 3D Sumo Fighters
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-amber-300">
            15-Bone Rigged 3D Characters from FORM3D Character Library · Test 3D Animations Live Below
          </p>
        </div>

        {/* Live 3D Animation Preview Selector */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 border border-white/15 rounded-2xl p-1.5">
          {animButtons.map((ab) => (
            <button
              key={ab.id}
              onClick={() => setPreviewAnim(ab.id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                previewAnim === ab.id
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {ab.label}
            </button>
          ))}
        </div>

        <button
          onClick={onClose}
          className="px-6 sm:px-8 py-3 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base md:text-lg shadow-[0_5px_0_#b45309] active:translate-y-1 active:shadow-none transition-all cursor-pointer shrink-0"
        >
          CONFIRM 3D FIGHTERS ✓
        </button>
      </div>

      {/* Main Full-Screen Split Roster & Live Matchup Preview */}
      <div className="w-full max-w-[1440px] mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch my-4">
        {/* BLUE TEAM FIGHTER ROSTER (5 cols) */}
        <div className="lg:col-span-5 bg-blue-950/60 border-2 border-blue-500/50 rounded-3xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-blue-500 inline-block shadow-[0_0_10px_#3b82f6]" />
              <span className="font-black text-base sm:text-lg md:text-xl text-blue-300 uppercase tracking-wider">
                Blue Team 3D Fighter
              </span>
            </div>
            <span className="bg-blue-600 text-white font-black text-xs px-3 py-1 rounded-full">
              {leftInfo?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1 max-h-[560px] overflow-y-auto pr-1">
            {allOptions.map((opt) => {
              const selected = leftCharacter === opt.id;
              return (
                <button
                  key={`modal-left-${opt.id}`}
                  onClick={() => onSelectLeft(opt.id)}
                  className={`group rounded-2xl border-2 overflow-hidden flex flex-col text-left transition-all cursor-pointer bg-[#12141e] ${
                    selected
                      ? 'border-cyan-400 ring-2 ring-cyan-400/60 shadow-[0_0_24px_rgba(6,182,212,0.35)] -translate-y-0.5'
                      : 'border-white/15 hover:border-indigo-400/80 hover:-translate-y-0.5'
                  }`}
                >
                  <div
                    className="relative w-full h-[155px] sm:h-[175px] flex items-center justify-center overflow-hidden border-b border-white/10"
                    style={{
                      background: 'radial-gradient(circle at 50% 42%, #232635 0%, #10121a 100%)',
                    }}
                  >
                    <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-[#0b0c10]/85 border border-white/15 text-[9px] font-bold uppercase tracking-wider text-slate-300">
                      {opt.isCustomSaved ? 'Saved Character' : 'Built-In Preset'}
                    </span>
                    <div className="w-full h-full p-1">
                      <SumoCharacter team="left" character={opt.id} size="library" viewMode="library" />
                    </div>
                  </div>
                  <div className="p-3 flex flex-col gap-1 bg-[#141724]">
                    <div className="font-black text-sm text-white leading-tight line-clamp-1">{opt.name}</div>
                    <div className="text-[11px] font-medium text-slate-400 line-clamp-2">
                      {opt.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* CENTER VS 3D STAGE PREVIEW (2 cols) */}
        <div className="lg:col-span-2 bg-gradient-to-b from-sky-200 via-emerald-100 to-emerald-300 text-slate-900 rounded-3xl p-4 border-4 border-amber-400 shadow-2xl flex flex-col items-center justify-center gap-2">
          <div className="flex flex-col items-center text-center">
            <span className="text-[11px] font-black uppercase tracking-wider text-white bg-blue-600 px-3 py-0.5 rounded-full shadow">
              {leftInfo?.name}
            </span>
            <SumoCharacter
              team="left"
              character={leftCharacter}
              compact
              previewAnim={previewAnim}
              isPushing={previewAnim === 'push' || previewAnim === 'fight'}
              isWinner={previewAnim === 'victory'}
            />
          </div>

          <div className="w-11 h-11 rounded-full bg-amber-400 border-4 border-white shadow-lg flex items-center justify-center font-black italic text-lg text-slate-950">
            VS
          </div>

          <div className="flex flex-col items-center text-center">
            <SumoCharacter
              team="right"
              character={rightCharacter}
              compact
              previewAnim={previewAnim}
              isPushing={previewAnim === 'push' || previewAnim === 'fight'}
              isWinner={previewAnim === 'victory'}
            />
            <span className="text-[11px] font-black uppercase tracking-wider text-white bg-red-600 px-3 py-0.5 rounded-full shadow mt-1">
              {rightInfo?.name}
            </span>
          </div>
        </div>

        {/* RED TEAM FIGHTER ROSTER (5 cols) */}
        <div className="lg:col-span-5 bg-red-950/60 border-2 border-red-500/50 rounded-3xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 rounded-full bg-red-500 inline-block shadow-[0_0_10px_#ef4444]" />
              <span className="font-black text-base sm:text-lg md:text-xl text-red-300 uppercase tracking-wider">
                Red Team 3D Fighter
              </span>
            </div>
            <span className="bg-red-600 text-white font-black text-xs px-3 py-1 rounded-full">
              {rightInfo?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1 max-h-[560px] overflow-y-auto pr-1">
            {allOptions.map((opt) => {
              const selected = rightCharacter === opt.id;
              return (
                <button
                  key={`modal-right-${opt.id}`}
                  onClick={() => onSelectRight(opt.id)}
                  className={`group rounded-2xl border-2 overflow-hidden flex flex-col text-left transition-all cursor-pointer bg-[#12141e] ${
                    selected
                      ? 'border-cyan-400 ring-2 ring-cyan-400/60 shadow-[0_0_24px_rgba(6,182,212,0.35)] -translate-y-0.5'
                      : 'border-white/15 hover:border-indigo-400/80 hover:-translate-y-0.5'
                  }`}
                >
                  <div
                    className="relative w-full h-[155px] sm:h-[175px] flex items-center justify-center overflow-hidden border-b border-white/10"
                    style={{
                      background: 'radial-gradient(circle at 50% 42%, #232635 0%, #10121a 100%)',
                    }}
                  >
                    <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-[#0b0c10]/85 border border-white/15 text-[9px] font-bold uppercase tracking-wider text-slate-300">
                      {opt.isCustomSaved ? 'Saved Character' : 'Built-In Preset'}
                    </span>
                    <div className="w-full h-full p-1">
                      <SumoCharacter team="right" character={opt.id} size="library" viewMode="library" />
                    </div>
                  </div>
                  <div className="p-3 flex flex-col gap-1 bg-[#141724]">
                    <div className="font-black text-sm text-white leading-tight line-clamp-1">{opt.name}</div>
                    <div className="text-[11px] font-medium text-slate-400 line-clamp-2">
                      {opt.title}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface SumoStadiumEnvironmentProps {
  battlePos: number;
  winner: string | null;
  isRumbling: boolean;
  children: React.ReactNode;
}

export const SumoStadiumEnvironment: React.FC<SumoStadiumEnvironmentProps> = ({
  battlePos,
  winner,
  isRumbling,
  children
}) => {
  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden bg-sky-200 select-none">
      {/* Keyframe Animations for Outdoor Park & Grounded Sumo Movements */}
      <style>{`
        @keyframes cloud-drift-slow {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(32px); }
        }
        @keyframes tree-sway {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(1.5deg); }
        }
        @keyframes sumo-stance-breathe {
          0%, 100% { transform: translateY(0px) scaleY(1) scaleX(1); }
          50% { transform: translateY(2.5px) scaleY(0.97) scaleX(1.02); }
        }
        @keyframes sumo-foot-back-step {
          0%, 100% { transform: translate(0px, 0px); }
          50% { transform: translate(-2px, -2px); }
        }
        @keyframes sumo-foot-front-step {
          0%, 100% { transform: translate(0px, 0px); }
          50% { transform: translate(2px, -2px); }
        }
        @keyframes sumo-arms-grapple {
          0%, 100% { transform: translate(0px, 0px); }
          50% { transform: translate(3px, -2px); }
        }
        @keyframes sumo-palm-thrust {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(6px); }
        }
        @keyframes sumo-push-surge {
          0% { transform: translateX(0px) scale(1); }
          35% { transform: translateX(16px) scale(1.05); }
          100% { transform: translateX(10px) scale(1.02); }
        }
        @keyframes sumo-recoil-slide {
          0% { transform: translateX(0px); }
          45% { transform: translateX(-14px); }
          100% { transform: translateX(-8px); }
        }
        @keyframes sumo-stun-shake {
          0%, 100% { transform: translateX(0px); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
        @keyframes sumo-victory-hop {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-14px) scale(1.05); }
        }
        @keyframes sumo-ringout-spin {
          0% { transform: translate(0, 0) rotate(0deg); }
          100% { transform: translate(-10px, 6px) rotate(-14deg); }
        }
        .anim-cloud-slow { animation: cloud-drift-slow 14s infinite ease-in-out; }
        .anim-tree-sway { animation: tree-sway 5s infinite ease-in-out; transform-origin: bottom center; }
        .anim-sumo-idle { animation: sumo-stance-breathe 1.2s infinite ease-in-out; }
        .anim-sumo-foot-back { animation: sumo-foot-back-step 0.85s infinite ease-in-out; }
        .anim-sumo-foot-front { animation: sumo-foot-front-step 0.85s infinite ease-in-out 0.4s; }
        .anim-sumo-arms-ready { animation: sumo-arms-grapple 0.75s infinite ease-in-out; }
        .anim-sumo-palm-thrust { animation: sumo-palm-thrust 0.18s infinite ease-in-out; }
        .anim-sumo-push { animation: sumo-push-surge 0.35s ease-out forwards; }
        .anim-sumo-recoil { animation: sumo-recoil-slide 0.35s ease-out forwards; }
        .anim-sumo-stun { animation: sumo-stun-shake 0.35s infinite ease-in-out; }
        .anim-sumo-win { animation: sumo-victory-hop 0.65s infinite ease-in-out; }
        .anim-sumo-ringout { animation: sumo-ringout-spin 0.45s ease-out forwards; }
      `}</style>

      {/* BALANCED SUNNY OUTDOOR PARK BACKGROUND — HORIZON MEETS THE TOP OF THE LARGE GROUNDED ARENA */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <svg
          viewBox="0 0 1200 680"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full absolute inset-0 overflow-visible"
        >
          <defs>
            <linearGradient id="park-sky-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="60%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#fef9c3" />
            </linearGradient>

            <linearGradient id="far-hill-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="100%" stopColor="#4ade80" />
            </linearGradient>
            <linearGradient id="mid-hill-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="100%" stopColor="#22c55e" />
            </linearGradient>

            {/* Lush Park Lawn */}
            <linearGradient id="park-lawn-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="35%" stopColor="#22c55e" />
              <stop offset="75%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#15803d" />
            </linearGradient>

            <radialGradient id="green-canopy" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#86efac" />
              <stop offset="55%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#15803d" />
            </radialGradient>
            <radialGradient id="sakura-canopy" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#fce7f3" />
              <stop offset="55%" stopColor="#f9a8d4" />
              <stop offset="100%" stopColor="#ec4899" />
            </radialGradient>
          </defs>

          {/* 1. SUNNY SKY */}
          <rect x="0" y="0" width="1200" height="205" fill="url(#park-sky-grad)" />

          {/* Warm Glowing Sun */}
          <g transform="translate(1015, 58)">
            <circle cx="0" cy="0" r="64" fill="#fef08a" opacity="0.28" />
            <circle cx="0" cy="0" r="44" fill="#fde047" opacity="0.48" />
            <circle cx="0" cy="0" r="30" fill="#facc15" />
          </g>

          {/* Drifting Clouds */}
          <g className="anim-cloud-slow" opacity="0.94">
            <g transform="translate(210, 52) scale(0.95)">
              <ellipse cx="0" cy="10" rx="48" ry="18" fill="#ffffff" />
              <circle cx="-18" cy="0" r="22" fill="#ffffff" />
              <circle cx="10" cy="-6" r="27" fill="#ffffff" />
              <circle cx="34" cy="4" r="18" fill="#ffffff" />
            </g>
            <g transform="translate(590, 40) scale(0.82)">
              <ellipse cx="0" cy="10" rx="52" ry="18" fill="#ffffff" />
              <circle cx="-20" cy="-2" r="22" fill="#ffffff" />
              <circle cx="12" cy="-6" r="28" fill="#ffffff" />
              <circle cx="36" cy="4" r="18" fill="#ffffff" />
            </g>
          </g>

          {/* 2. ROLLING PARK HILLS (RAISED HORIZON AT Y=135..175 SO THE DOHYO SITS FIRMLY ON THE LAWN) */}
          <path d="M -50,158 Q 280,104 620,145 T 1250,136 L 1250,220 L -50,220 Z" fill="url(#far-hill-grad)" opacity="0.9" />
          <path d="M -50,174 Q 350,128 680,164 T 1250,158 L 1250,230 L -50,230 Z" fill="url(#mid-hill-grad)" />

          {/* Park Bushes Along the Horizon */}
          <g fill="#16a34a">
            <circle cx="130" cy="160" r="26" />
            <circle cx="170" cy="154" r="32" />
            <circle cx="215" cy="161" r="24" />
            <circle cx="390" cy="152" r="24" />
            <circle cx="430" cy="147" r="30" />
            <circle cx="775" cy="148" r="30" />
            <circle cx="815" cy="153" r="24" />
            <circle cx="990" cy="160" r="26" />
            <circle cx="1030" cy="154" r="32" />
            <circle cx="1075" cy="160" r="25" />
          </g>

          {/* Classic Park Lamp Posts Along the Fence */}
          {[310, 890].map((lx, idx) => (
            <g key={`lamp-${idx}`} transform={`translate(${lx}, 100)`}>
              <rect x="-3" y="0" width="6" height="68" fill="#1e293b" />
              <rect x="-7" y="62" width="14" height="8" rx="2" fill="#334155" />
              <path d="M -10,0 L 10,0 L 7,-14 L -7,-14 Z" fill="#fef08a" stroke="#1e293b" strokeWidth="2" />
              <polygon points="-13,-14 13,-14 0,-22" fill="#1e293b" />
            </g>
          ))}

          {/* Wooden Park Fence Along the Horizon (y=150..172) */}
          <g stroke="#92400e" strokeWidth="1.2">
            <rect x="40" y="150" width="1120" height="6" rx="3" fill="#d97706" />
            <rect x="40" y="162" width="1120" height="6" rx="3" fill="#b45309" />
            {Array.from({ length: 29 }).map((_, i) => (
              <rect key={`post-${i}`} x={50 + i * 39} y="142" width="8" height="32" rx="3" fill="#f59e0b" />
            ))}
          </g>

          {/* 3. LUSH GREEN PARK LAWN (Y=170 TO 680 — FULLY GROUNDING THE DOHYO RING) */}
          <path d="M 0,170 Q 600,154 1200,170 L 1200,680 L 0,680 Z" fill="url(#park-lawn-grad)" />

          {/* Perspective Mowed Lawn Stripes */}
          <g opacity="0.16" fill="#86efac">
            <polygon points="450,164 515,164 360,680 230,680" />
            <polygon points="568,164 632,164 655,680 545,680" />
            <polygon points="685,164 750,164 970,680 840,680" />
          </g>

          {/* Park Benches Tucked Naturally Next to the Fence & Trees */}
          <g transform="translate(225, 174)">
            <ellipse cx="0" cy="22" rx="34" ry="5" fill="rgba(0,0,0,0.18)" />
            <rect x="-28" y="0" width="56" height="6" rx="2" fill="#b45309" stroke="#78350f" strokeWidth="1.2" />
            <rect x="-30" y="8" width="60" height="5" rx="2" fill="#d97706" stroke="#78350f" strokeWidth="1.2" />
            <rect x="-22" y="13" width="6" height="10" fill="#451a03" />
            <rect x="16" y="13" width="6" height="10" fill="#451a03" />
          </g>

          <g transform="translate(975, 174)">
            <ellipse cx="0" cy="22" rx="34" ry="5" fill="rgba(0,0,0,0.18)" />
            <rect x="-28" y="0" width="56" height="6" rx="2" fill="#b45309" stroke="#78350f" strokeWidth="1.2" />
            <rect x="-30" y="8" width="60" height="5" rx="2" fill="#d97706" stroke="#78350f" strokeWidth="1.2" />
            <rect x="-22" y="13" width="6" height="10" fill="#451a03" />
            <rect x="16" y="13" width="6" height="10" fill="#451a03" />
          </g>

          {/* Festive Blue & Red Sumo Nobori Flags Flanking the Park Arena */}
          <g transform="translate(155, 126)">
            <ellipse cx="0" cy="88" rx="14" ry="4" fill="rgba(0,0,0,0.22)" />
            <rect x="-2.5" y="0" width="5" height="88" rx="2" fill="#78350f" />
            <rect x="2.5" y="4" width="26" height="56" rx="3" fill="#0055fe" stroke="#ffffff" strokeWidth="2" />
            <circle cx="15.5" cy="22" r="6" fill="#fbbf24" />
            <rect x="10" y="34" width="11" height="18" rx="2" fill="#ffffff" opacity="0.85" />
          </g>

          <g transform="translate(1045, 126)">
            <ellipse cx="0" cy="88" rx="14" ry="4" fill="rgba(0,0,0,0.22)" />
            <rect x="-2.5" y="0" width="5" height="88" rx="2" fill="#78350f" />
            <rect x="-28.5" y="4" width="26" height="56" rx="3" fill="#dc2626" stroke="#ffffff" strokeWidth="2" />
            <circle cx="-15.5" cy="22" r="6" fill="#fbbf24" />
            <rect x="-21" y="34" width="11" height="18" rx="2" fill="#ffffff" opacity="0.85" />
          </g>

          {/* Large Lush Sakura & Green Park Trees Framing Left & Right */}
          <g className="anim-tree-sway" transform="translate(68, 210)">
            <ellipse cx="0" cy="14" rx="42" ry="10" fill="rgba(0,0,0,0.22)" />
            <path d="M -15,14 Q -10,-48 -18,-98 L 18,-98 Q 10,-48 16,14 Z" fill="#78350f" />
            <circle cx="-36" cy="-124" r="48" fill="url(#sakura-canopy)" />
            <circle cx="34" cy="-126" r="46" fill="url(#sakura-canopy)" />
            <circle cx="0" cy="-152" r="56" fill="url(#sakura-canopy)" />
          </g>

          <g className="anim-tree-sway" transform="translate(1132, 210)">
            <ellipse cx="0" cy="14" rx="42" ry="10" fill="rgba(0,0,0,0.22)" />
            <path d="M -15,14 Q -10,-48 -18,-98 L 18,-98 Q 10,-48 16,14 Z" fill="#78350f" />
            <circle cx="-34" cy="-126" r="46" fill="url(#green-canopy)" />
            <circle cx="36" cy="-124" r="48" fill="url(#green-canopy)" />
            <circle cx="0" cy="-152" r="56" fill="url(#green-canopy)" />
          </g>
        </svg>
      </div>

      {/* FOREGROUND GAME CONTENT */}
      <div className="relative z-30 flex flex-col justify-between h-full max-h-screen p-2 sm:p-3 overflow-hidden">
        {children}
      </div>
    </div>
  );
};
