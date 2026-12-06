import React, { useEffect, useRef, useState } from 'react';
import {
  Sumo3DCharacter,
  SumoCharacterType as Sumo3DCharacterId,
  SumoAnimPreset,
  preloadSumoModels,
} from './Sumo3DCharacter';
import { FightingArena3D, FightingAttackEvent } from './FightingArena3D';

export type SumoCharacterType = Sumo3DCharacterId;
export type { FightingAttackEvent };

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
    id: 'warrior_mouse',
    name: 'Warrior Mouse',
    title: 'Crimson ninja headband & rapid martial arts • Left Corner',
    badge: 'WM',
  },
  {
    id: 'fighter',
    name: 'Fighter',
    title: 'Golden samurai armor & swift blade strikes • Right Corner',
    badge: 'FG',
  },
];

export const SUMO_CAMERA_OPTIONS: { id: SumoCameraMode; label: string; shortLabel: string }[] = [
  { id: 'dynamic', label: 'Dynamic Action Cam', shortLabel: 'Dynamic' },
  { id: 'closeup', label: 'Close-Up Clash Cam', shortLabel: 'Close-Up' },
  { id: 'low', label: 'Heroic Low-Angle Cam', shortLabel: 'Low Angle' },
  { id: 'overhead', label: 'Ringside Top-Tilt Cam', shortLabel: 'Ringside' },
  { id: 'wide', label: 'Wide Arena Cam', shortLabel: 'Wide' },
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
  battlePos?: number;
  winner: string | null;
  isRumbling?: boolean;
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
  leftHp?: number;
  rightHp?: number;
  attackEvent?: FightingAttackEvent | null;
  powerCallout?: string | null;
  cameraMode?: SumoCameraMode;
  onCycleCamera?: () => void;
  compact?: boolean;
  mini?: boolean;
}

export const CircularSumoArena: React.FC<CircularSumoArenaProps> = ({
  winner,
  leftPushing,
  rightPushing,
  leftStunned = false,
  rightStunned = false,
  leftFrozen = false,
  rightFrozen = false,
  leftCharacter = 'warrior_mouse',
  rightCharacter = 'fighter',
  leftName = 'Warrior Mouse',
  rightName = 'Fighter',
  leftStreak = 0,
  rightStreak = 0,
  leftHp = 100,
  rightHp = 100,
  attackEvent = null,
  powerCallout = null,
  compact = false,
  mini = false,
}) => {
  // Fallback synthesized attack events for callers (like Multiplayer Royale) that only pass leftPushing/rightPushing
  const [derivedEvent, setDerivedEvent] = useState<FightingAttackEvent | null>(null);
  const prevPushRef = useRef({ left: false, right: false, seq: 1 });

  useEffect(() => {
    if (attackEvent) return;
    const prev = prevPushRef.current;
    if (leftPushing && !prev.left) {
      const id = prev.seq++;
      setDerivedEvent({
        id,
        attacker: 'left',
        move: id % 2 === 0 ? 'Kick' : 'Attack',
        damage: 20,
        isCrit: leftStreak >= 2,
        targetDefeated: Boolean(winner && (winner === 'Blue Team' || winner === leftName)),
      });
    } else if (rightPushing && !prev.right) {
      const id = prev.seq++;
      setDerivedEvent({
        id,
        attacker: 'right',
        move: id % 2 === 0 ? 'Kick' : 'Attack',
        damage: 20,
        isCrit: rightStreak >= 2,
        targetDefeated: Boolean(winner && (winner === 'Red Team' || winner === rightName)),
      });
    }
    prev.left = leftPushing;
    prev.right = rightPushing;
  }, [attackEvent, leftPushing, rightPushing, leftStreak, rightStreak, winner, leftName, rightName]);

  const effectiveAttack = attackEvent || derivedEvent;
  const leftIsWinner = Boolean(winner && (winner === 'Blue Team' || winner === leftName));
  const rightIsWinner = Boolean(winner && (winner === 'Red Team' || winner === rightName));

  return (
    <div className="w-full max-w-[1440px] mx-auto relative flex items-center justify-center overflow-visible z-10">
      {/* Unified 3D Beach Fighting Stage */}
      <FightingArena3D
        leftCharacter={leftCharacter}
        rightCharacter={rightCharacter}
        attackEvent={effectiveAttack}
        leftStunned={leftStunned}
        rightStunned={rightStunned}
        leftFrozen={leftFrozen}
        rightFrozen={rightFrozen}
        leftHp={leftHp}
        rightHp={rightHp}
        leftStreak={leftStreak}
        rightStreak={rightStreak}
        winner={winner}
        leftName={leftName}
        rightName={rightName}
        compact={compact}
        mini={mini}
      />

      {/* Low-HP Danger Callout */}
      {!winner && !mini && leftHp > 0 && leftHp <= 25 && (
        <div className="absolute top-1 left-4 sm:left-10 bg-red-600 text-white font-black text-[10px] sm:text-xs px-3 py-1 rounded-md shadow-xl border-2 border-amber-300 z-30 uppercase tracking-wider">
          {leftName} DANGER!
        </div>
      )}
      {!winner && !mini && rightHp > 0 && rightHp <= 25 && (
        <div className="absolute top-1 right-4 sm:right-10 bg-blue-600 text-white font-black text-[10px] sm:text-xs px-3 py-1 rounded-md shadow-xl border-2 border-amber-300 z-30 uppercase tracking-wider">
          {rightName} DANGER!
        </div>
      )}

      {/* Active Combo / Critical Hit Callout */}
      {powerCallout && !winner && (
        <div className="absolute top-1 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white font-black text-[11px] sm:text-sm px-4 py-1 rounded-md shadow-2xl border-2 border-white z-40 whitespace-nowrap tracking-wide uppercase">
          {powerCallout}
        </div>
      )}

      {/* Unobstructed Top K.O. / Victory Banner */}
      {winner && (
        <div className="absolute top-0 sm:top-1 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-2 duration-300 pointer-events-none">
          <div className="bg-slate-950/95 border-2 border-amber-400 text-white px-6 sm:px-8 py-2 sm:py-2.5 rounded-xl shadow-2xl flex flex-col items-center text-center whitespace-nowrap">
            <div className="text-amber-400 font-black tracking-widest text-[10px] sm:text-xs uppercase">
              {winner === 'Draw' ? 'TIME UP · DRAW!' : 'K.O. · KNOCKOUT VICTORY!'}
            </div>
            <div className="text-base sm:text-xl md:text-2xl font-black italic tracking-tight text-white">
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
  const [previewAnim, setPreviewAnim] = useState<SumoAnimPreset>('idle');

  useEffect(() => {
    if (isOpen) preloadSumoModels();
  }, [isOpen]);

  if (!isOpen) return null;

  const allOptions = SUMO_CHARACTER_OPTIONS;
  const leftInfo = allOptions.find((c) => c.id === leftCharacter) || SUMO_CHARACTER_OPTIONS[0];
  const rightInfo = allOptions.find((c) => c.id === rightCharacter) || SUMO_CHARACTER_OPTIONS[1];

  const animButtons: { id: SumoAnimPreset; label: string }[] = [
    { id: 'idle', label: 'Idle' },
    { id: 'run', label: 'Run' },
    { id: 'attack', label: 'Attack' },
    { id: 'kick', label: 'Kick' },
    { id: 'guard', label: 'Guard' },
    { id: 'victory', label: 'Victory' },
    { id: 'dance', label: 'Dance' },
  ];

  return (
    <div className="fixed inset-0 z-[120] w-screen h-screen bg-gradient-to-b from-slate-900 via-slate-950 to-black text-white flex flex-col justify-between p-4 sm:p-6 md:p-8 overflow-y-auto animate-in fade-in duration-200 select-none">
      {/* Top Bar */}
      <div className="w-full max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-white/15 shrink-0">
        <div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white uppercase tracking-tight italic">
            Choose Your 3D Fighters
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-amber-300">
            Warrior Mouse &amp; Fighter · Preview Live Skeletal Animations Below
          </p>
        </div>

        {/* Live 3D Animation Preview Selector */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-900 border border-white/15 rounded-xl p-1.5">
          {animButtons.map((ab) => (
            <button
              key={ab.id}
              onClick={() => setPreviewAnim(ab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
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
          className="px-6 sm:px-8 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base md:text-lg shadow-[0_5px_0_#b45309] active:translate-y-1 active:shadow-none transition-all cursor-pointer shrink-0"
        >
          CONFIRM FIGHTERS
        </button>
      </div>

      {/* Main Full-Screen Split Roster & Live Matchup Preview */}
      <div className="w-full max-w-[1440px] mx-auto flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch my-4">
        {/* LEFT FIGHTER ROSTER (5 cols) */}
        <div className="lg:col-span-5 bg-blue-950/55 border-2 border-blue-500/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="font-black text-base sm:text-lg md:text-xl text-blue-300 uppercase tracking-wider">
              Player 1 Fighter
            </span>
            <span className="bg-blue-600 text-white font-black text-xs px-3 py-1 rounded-md">
              {leftInfo?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1">
            {allOptions.map((opt) => {
              const selected = leftCharacter === opt.id;
              return (
                <button
                  key={`modal-left-${opt.id}`}
                  onClick={() => onSelectLeft(opt.id)}
                  className={`group rounded-2xl border-2 overflow-hidden flex flex-col text-left transition-all cursor-pointer bg-[#12141e] ${
                    selected
                      ? 'border-cyan-400 ring-2 ring-cyan-400/60 shadow-[0_0_24px_rgba(6,182,212,0.35)] -translate-y-0.5'
                      : 'border-white/15 hover:border-blue-400/80 hover:-translate-y-0.5'
                  }`}
                >
                  <div
                    className="relative w-full h-[175px] sm:h-[210px] flex items-center justify-center overflow-hidden border-b border-white/10"
                    style={{
                      background: 'radial-gradient(circle at 50% 42%, #232635 0%, #10121a 100%)',
                    }}
                  >
                    <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-[#0b0c10]/85 border border-white/15 text-[9px] font-bold uppercase tracking-wider text-slate-300">
                      10 Animations
                    </span>
                    <div className="w-full h-full p-1">
                      <SumoCharacter team="left" character={opt.id} size="library" viewMode="library" />
                    </div>
                  </div>
                  <div className="p-3 flex flex-col gap-1 bg-[#141724]">
                    <div className="font-black text-sm text-white leading-tight line-clamp-1">
                      {opt.name}
                    </div>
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
        <div className="lg:col-span-2 bg-gradient-to-b from-sky-300 via-cyan-100 to-amber-200 text-slate-900 rounded-2xl p-4 border-4 border-amber-400 shadow-2xl flex flex-col items-center justify-center gap-2">
          <div className="flex flex-col items-center text-center">
            <span className="text-[11px] font-black uppercase tracking-wider text-white bg-blue-600 px-3 py-0.5 rounded-md shadow">
              {leftInfo?.name}
            </span>
            <SumoCharacter
              team="left"
              character={leftCharacter}
              compact
              previewAnim={previewAnim}
              isPushing={previewAnim === 'attack' || previewAnim === 'kick'}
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
              isPushing={previewAnim === 'attack' || previewAnim === 'kick'}
              isWinner={previewAnim === 'victory'}
            />
            <span className="text-[11px] font-black uppercase tracking-wider text-white bg-red-600 px-3 py-0.5 rounded-md shadow mt-1">
              {rightInfo?.name}
            </span>
          </div>
        </div>

        {/* RIGHT FIGHTER ROSTER (5 cols) */}
        <div className="lg:col-span-5 bg-red-950/55 border-2 border-red-500/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <span className="font-black text-base sm:text-lg md:text-xl text-red-300 uppercase tracking-wider">
              Player 2 Fighter
            </span>
            <span className="bg-red-600 text-white font-black text-xs px-3 py-1 rounded-md">
              {rightInfo?.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 flex-1">
            {allOptions.map((opt) => {
              const selected = rightCharacter === opt.id;
              return (
                <button
                  key={`modal-right-${opt.id}`}
                  onClick={() => onSelectRight(opt.id)}
                  className={`group rounded-2xl border-2 overflow-hidden flex flex-col text-left transition-all cursor-pointer bg-[#12141e] ${
                    selected
                      ? 'border-cyan-400 ring-2 ring-cyan-400/60 shadow-[0_0_24px_rgba(6,182,212,0.35)] -translate-y-0.5'
                      : 'border-white/15 hover:border-red-400/80 hover:-translate-y-0.5'
                  }`}
                >
                  <div
                    className="relative w-full h-[175px] sm:h-[210px] flex items-center justify-center overflow-hidden border-b border-white/10"
                    style={{
                      background: 'radial-gradient(circle at 50% 42%, #232635 0%, #10121a 100%)',
                    }}
                  >
                    <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-[#0b0c10]/85 border border-white/15 text-[9px] font-bold uppercase tracking-wider text-slate-300">
                      10 Animations
                    </span>
                    <div className="w-full h-full p-1">
                      <SumoCharacter team="right" character={opt.id} size="library" viewMode="library" />
                    </div>
                  </div>
                  <div className="p-3 flex flex-col gap-1 bg-[#141724]">
                    <div className="font-black text-sm text-white leading-tight line-clamp-1">
                      {opt.name}
                    </div>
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
  battlePos?: number;
  winner: string | null;
  isRumbling?: boolean;
  children: React.ReactNode;
}

export const SumoStadiumEnvironment: React.FC<SumoStadiumEnvironmentProps> = ({
  children,
}) => {
  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden bg-sky-400 select-none">
      {/* Subtle Ambient Beach Motion */}
      <style>{`
        @keyframes beach-cloud-drift {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(28px); }
        }
        @keyframes beach-palm-sway {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(2deg); }
        }
        @keyframes beach-wave-shimmer {
          0%, 100% { transform: translateX(0px); opacity: 0.72; }
          50% { transform: translateX(14px); opacity: 0.95; }
        }
        .anim-beach-cloud { animation: beach-cloud-drift 18s infinite ease-in-out; }
        .anim-beach-palm { animation: beach-palm-sway 5.5s infinite ease-in-out; transform-origin: bottom center; }
        .anim-beach-wave { animation: beach-wave-shimmer 4.2s infinite ease-in-out; }
      `}</style>

      {/* SUNLIT TROPICAL BEACH FIGHTING STAGE BACKDROP (Ocean, Island, Palms, Sailboats, Beach Sand) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <svg
          viewBox="0 0 1200 680"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full absolute inset-0 overflow-visible"
        >
          <defs>
            {/* Bright Tropical Azure Sky */}
            <linearGradient id="beach-sky-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d6fd6" />
              <stop offset="48%" stopColor="#4da3f2" />
              <stop offset="85%" stopColor="#a6d8ff" />
              <stop offset="100%" stopColor="#e2f3ff" />
            </linearGradient>

            {/* Distant Tropical Mountain Island */}
            <linearGradient id="island-peak-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6c89a8" />
              <stop offset="100%" stopColor="#8ba9c4" />
            </linearGradient>

            {/* Crystal Turquoise Ocean */}
            <linearGradient id="ocean-water-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0891b2" />
              <stop offset="45%" stopColor="#14b8a6" />
              <stop offset="82%" stopColor="#5eead4" />
              <stop offset="100%" stopColor="#ccfbf1" />
            </linearGradient>

            {/* Sunlit Golden Beach Sand */}
            <linearGradient id="beach-sand-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f5e6cc" />
              <stop offset="28%" stopColor="#ebd3ae" />
              <stop offset="70%" stopColor="#dcbe92" />
              <stop offset="100%" stopColor="#c7a272" />
            </linearGradient>

            {/* Soft Cumulus Cloud Shading */}
            <linearGradient id="cloud-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="72%" stopColor="#eef6ff" />
              <stop offset="100%" stopColor="#c5daf2" />
            </linearGradient>

            {/* Palm Trunk Gradient */}
            <linearGradient id="palm-trunk-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7c5a38" />
              <stop offset="55%" stopColor="#5d4226" />
              <stop offset="100%" stopColor="#3f2c19" />
            </linearGradient>
          </defs>

          {/* 1. TROPICAL SKY */}
          <rect x="0" y="0" width="1200" height="300" fill="url(#beach-sky-grad)" />

          {/* Sun Halo */}
          <g transform="translate(545, 76)">
            <circle cx="0" cy="0" r="108" fill="#ffffff" opacity="0.16" />
            <circle cx="0" cy="0" r="56" fill="#fef9c3" opacity="0.28" />
          </g>

          {/* Natural Billowy Cumulus Clouds (No Rectangular Seams) */}
          <g className="anim-beach-cloud">
            <g fill="url(#cloud-grad)" opacity="0.93">
              <ellipse cx="215" cy="245" rx="220" ry="52" />
              <circle cx="95" cy="218" r="64" />
              <circle cx="185" cy="182" r="82" />
              <circle cx="290" cy="170" r="76" />
              <circle cx="378" cy="212" r="58" />
            </g>
            <g fill="url(#cloud-grad)" opacity="0.95">
              <ellipse cx="905" cy="240" rx="295" ry="56" />
              <circle cx="675" cy="210" r="58" />
              <circle cx="765" cy="160" r="84" />
              <circle cx="885" cy="142" r="98" />
              <circle cx="1015" cy="172" r="84" />
              <circle cx="1120" cy="208" r="68" />
            </g>
          </g>

          {/* 2. DISTANT VOLCANIC ISLAND & COASTLINE SILHOUETTE (Left Horizon) */}
          <path
            d="M 45,288 Q 108,258 158,244 L 220,198 Q 246,178 266,208 L 326,256 Q 375,268 438,272 Q 475,278 518,288 Z"
            fill="url(#island-peak-grad)"
            opacity="0.88"
          />
          <path
            d="M -10,288 Q 60,262 135,268 Q 195,272 255,288 Z"
            fill="#47667d"
            opacity="0.72"
          />

          {/* Far Right Coastal Headland */}
          <path
            d="M 935,288 Q 1030,262 1125,268 L 1210,256 L 1210,288 Z"
            fill="#607f99"
            opacity="0.78"
          />

          {/* 3. CRYSTAL TURQUOISE TROPICAL OCEAN */}
          <rect x="0" y="286" width="1200" height="68" fill="url(#ocean-water-grad)" />

          {/* Sparkling Ocean Wave Highlights & Rolling Surf */}
          <g className="anim-beach-wave">
            <rect x="70" y="298" width="190" height="3" rx="1.5" fill="#ffffff" opacity="0.45" />
            <rect x="340" y="306" width="240" height="3.5" rx="1.5" fill="#ffffff" opacity="0.42" />
            <rect x="680" y="300" width="210" height="3" rx="1.5" fill="#ffffff" opacity="0.45" />
            <rect x="940" y="310" width="175" height="3" rx="1.5" fill="#ffffff" opacity="0.4" />
          </g>

          {/* White Ocean Foam Shoreline */}
          <path
            d="M 0,348 Q 160,341 340,350 T 720,347 T 1040,350 L 1200,346 L 1200,360 L 0,360 Z"
            fill="#ffffff"
            opacity="0.84"
          />

          {/* 4. COLORFUL SAILBOATS ANCHORED NEAR THE SHORE */}
          {/* Left Striped Sailboat */}
          <g transform="translate(310, 296)">
            <path d="M -22,0 L 24,0 L 18,7 L -16,7 Z" fill="#f8fafc" stroke="#475569" strokeWidth="1.2" />
            <line x1="2" y1="0" x2="2" y2="-86" stroke="#334155" strokeWidth="2.4" />
            <polygon points="3,-84 3,-8 34,-8" fill="#ef4444" />
            <polygon points="3,-65 3,-8 34,-8" fill="#facc15" />
            <polygon points="3,-44 3,-8 34,-8" fill="#2563eb" />
            <polygon points="3,-24 3,-8 34,-8" fill="#fbbf24" />
          </g>

          {/* Right Large Striped Catamaran Sailboat */}
          <g transform="translate(1060, 298)">
            <path d="M -45,2 L 42,2 L 32,11 L -36,11 Z" fill="#e2e8f0" stroke="#334155" strokeWidth="1.5" />
            <line x1="0" y1="2" x2="0" y2="-155" stroke="#1e293b" strokeWidth="3.2" />
            <polygon points="-2,-152 -2,-10 -65,-10" fill="#ef4444" opacity="0.92" />
            <polygon points="-2,-120 -2,-10 -65,-10" fill="#facc15" opacity="0.92" />
            <polygon points="-2,-84 -2,-10 -65,-10" fill="#e11d48" opacity="0.9" />
            <polygon points="-2,-44 -2,-10 -65,-10" fill="#fbbf24" opacity="0.92" />
          </g>

          {/* Left Shore Wooden Boat */}
          <g transform="translate(46, 336)">
            <path d="M -52,-8 Q 0,10 56,-6 L 44,12 Q 0,18 -44,10 Z" fill="#14532d" stroke="#052e16" strokeWidth="2" />
            <path d="M -48,-6 Q 0,4 52,-4" fill="none" stroke="#86efac" strokeWidth="2" opacity="0.5" />
          </g>

          {/* 5. SUNLIT GOLDEN BEACH SAND ARENA FOREGROUND (Starts Higher So Big Fighters Stand Firmly on Sand) */}
          <rect x="0" y="354" width="1200" height="326" fill="url(#beach-sand-grad)" />

          {/* Diagonal Palm Tree Shadows Cast Across Left Beach Sand */}
          <g fill="#7c5a38" opacity="0.16">
            <ellipse cx="210" cy="485" rx="220" ry="34" transform="rotate(-8 210 485)" />
            <ellipse cx="145" cy="538" rx="180" ry="26" transform="rotate(-12 145 538)" />
            <ellipse cx="285" cy="450" rx="145" ry="20" transform="rotate(-5 285 450)" />
          </g>

          {/* Perspective Center Beach Arena Line */}
          <polygon
            points="596,364 604,364 611,680 589,680"
            fill="#ffffff"
            opacity="0.52"
          />

          {/* Subtle Sand Contour Ripples */}
          <g stroke="#b8905c" strokeWidth="2" opacity="0.22" fill="none">
            <path d="M 80,425 Q 320,415 560,426 T 1120,420" />
            <path d="M 40,505 Q 360,493 620,507 T 1160,499" />
            <path d="M 90,592 Q 410,580 710,595 T 1140,585" />
          </g>

          {/* Right Beach Lounge Chairs */}
          <g transform="translate(1095, 350)" stroke="#64748b" strokeWidth="2.5" fill="none">
            <path d="M -32,14 L 18,14 L 34,-4" />
            <line x1="-22" y1="14" x2="-26" y2="26" />
            <line x1="12" y1="14" x2="16" y2="26" />
            <path d="M 22,18 L 68,18 L 84,0" />
            <line x1="30" y1="18" x2="26" y2="28" />
            <line x1="62" y1="18" x2="66" y2="28" />
          </g>

          {/* 6. SWAYING TROPICAL PALM TREES FRAMING LEFT & RIGHT EDGES */}
          {/* Left Overhanging Palm Fronds */}
          <g className="anim-beach-palm" transform="translate(-8, 125)">
            <path d="M -10,320 Q 12,180 28,-20" stroke="url(#palm-trunk-grad)" strokeWidth="24" fill="none" strokeLinecap="round" />
            <g fill="#2e7d32" stroke="#1b5e20" strokeWidth="1.5">
              <path d="M 24,-10 Q 115,-45 182,12 Q 118,-8 24,-10 Z" />
              <path d="M 24,-10 Q 130,-10 192,65 Q 116,22 24,-10 Z" />
              <path d="M 24,-10 Q 95,35 125,112 Q 72,56 24,-10 Z" />
              <path d="M 24,-10 Q 45,-75 118,-88 Q 74,-48 24,-10 Z" />
            </g>
            <g fill="#4caf50" opacity="0.85">
              <path d="M 24,-10 Q 105,-32 162,10 Q 105,-4 24,-10 Z" />
              <path d="M 24,-10 Q 112,2 168,54 Q 104,20 24,-10 Z" />
            </g>
          </g>

          {/* Right Tall Palm Tree */}
          <g className="anim-beach-palm" transform="translate(1168, 145)">
            <path d="M 22,275 Q -15,140 -62,-32" stroke="url(#palm-trunk-grad)" strokeWidth="26" fill="none" strokeLinecap="round" />
            <g fill="#2e7d32" stroke="#1b5e20" strokeWidth="1.5" transform="translate(-62, -32)">
              <path d="M 0,0 Q -95,-35 -168,26 Q -98,2 0,0 Z" />
              <path d="M 0,0 Q -105,12 -156,92 Q -88,36 0,0 Z" />
              <path d="M 0,0 Q -55,58 -72,135 Q -32,68 0,0 Z" />
              <path d="M 0,0 Q -48,-72 -125,-72 Q -68,-38 0,0 Z" />
              <path d="M 0,0 Q 55,-52 115,-12 Q 58,-18 0,0 Z" />
              <path d="M 0,0 Q 70,12 108,82 Q 55,34 0,0 Z" />
            </g>
            <g fill="#66bb6a" opacity="0.8" transform="translate(-62, -32)">
              <path d="M 0,0 Q -85,-22 -142,24 Q -84,2 0,0 Z" />
              <path d="M 0,0 Q -92,16 -136,78 Q -76,32 0,0 Z" />
            </g>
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
