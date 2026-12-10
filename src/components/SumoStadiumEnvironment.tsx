import React, { useEffect, useRef, useState } from 'react';
import {
  Sumo3DCharacter,
  SumoCharacterType as Sumo3DCharacterId,
  SumoAnimPreset,
  preloadSumoModels,
} from './Sumo3DCharacter';
import { FightingArena3D, FightingAttackEvent, FightingStrikeStyle } from './FightingArena3D';

export type SumoCharacterType = Sumo3DCharacterId;
export type { FightingAttackEvent, FightingStrikeStyle };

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
  {
    id: 'ronaldo',
    name: 'Ronaldo',
    title: 'Power front kicks & champion celebration • Center Pitch',
    badge: 'CR',
  },
  {
    id: 'messi',
    name: 'Messi GOAT',
    title: 'Golden boot strikes & champion footwork • Center Pitch',
    badge: 'LM',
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
  size?: 'icon' | 'card' | 'library' | 'compact' | 'normal' | 'hero';
  viewMode?: 'library' | 'side' | 'tekken_hero';
  previewAnim?: SumoAnimPreset;
  actionTrigger?: number;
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
  leftRage?: number;
  rightRage?: number;
  leftRageActive?: boolean;
  rightRageActive?: boolean;
  roundWinnerSide?: 'left' | 'right' | null;
  currentRound?: number;
  leftHp?: number;
  rightHp?: number;
  leftPoints?: number;
  rightPoints?: number;
  finishReason?: 'ko' | 'perfect' | 'time' | 'draw' | null;
  attackEvent?: FightingAttackEvent | null;
  powerCallout?: string | null;
  cameraMode?: SumoCameraMode;
  onCycleCamera?: () => void;
  compact?: boolean;
  mini?: boolean;
}

export const CircularSumoArena: React.FC<CircularSumoArenaProps> = ({
  battlePos = 50,
  winner,
  leftPushing,
  rightPushing,
  leftStunned = false,
  rightStunned = false,
  leftFrozen = false,
  rightFrozen = false,
  leftCharacter = 'messi',
  rightCharacter = 'ronaldo',
  leftName = 'Messi GOAT',
  rightName = 'Ronaldo',
  leftStreak = 0,
  rightStreak = 0,
  leftShield = false,
  rightShield = false,
  leftRage = 0,
  rightRage = 0,
  leftRageActive = false,
  rightRageActive = false,
  roundWinnerSide = null,
  currentRound = 1,
  leftHp,
  rightHp,
  leftPoints,
  rightPoints,
  finishReason = null,
  attackEvent = null,
  powerCallout = null,
  compact = false,
  mini = false,
}) => {
  const effectiveLeftHp =
    typeof leftHp === 'number'
      ? leftHp
      : battlePos < 50
        ? Math.max(0, Math.min(100, Math.round(100 - ((50 - battlePos) / 35) * 100)))
        : 100;
  const effectiveRightHp =
    typeof rightHp === 'number'
      ? rightHp
      : battlePos > 50
        ? Math.max(0, Math.min(100, Math.round(100 - ((battlePos - 50) / 35) * 100)))
        : 100;

  // Fallback synthesized attack events for callers (like Multiplayer Royale) that pass battlePos / leftPushing / rightPushing
  const [derivedEvent, setDerivedEvent] = useState<FightingAttackEvent | null>(null);
  const prevPushRef = useRef({ left: false, right: false, battlePos: 50, seq: 1 });

  useEffect(() => {
    if (attackEvent) return;
    const prev = prevPushRef.current;
    const posDelta = battlePos - prev.battlePos;
    const triggerLeft = (leftPushing && !prev.left) || posDelta > 0.5;
    const triggerRight = (rightPushing && !prev.right) || posDelta < -0.5;

    if (triggerLeft) {
      const id = prev.seq++;
      const cycleStyles: FightingStrikeStyle[] = ['punch', 'kick', 'jump_kick', 'super_combo'];
      const strikeStyle: FightingStrikeStyle =
        leftStreak >= 3 ? 'super_combo' : cycleStyles[(id - 1) % 3];
      setDerivedEvent({
        id,
        attacker: 'left',
        move: strikeStyle === 'punch' ? 'Attack' : 'Kick',
        strikeStyle,
        damage: 20,
        comboCount: Math.max(1, leftStreak),
        isCrit: leftStreak >= 2,
        targetDefeated: Boolean(winner && (winner === 'Blue Team' || winner === leftName)),
      });
    } else if (triggerRight) {
      const id = prev.seq++;
      const cycleStyles: FightingStrikeStyle[] = ['punch', 'kick', 'jump_kick', 'super_combo'];
      const strikeStyle: FightingStrikeStyle =
        rightStreak >= 3 ? 'super_combo' : cycleStyles[(id - 1) % 3];
      setDerivedEvent({
        id,
        attacker: 'right',
        move: strikeStyle === 'punch' ? 'Attack' : 'Kick',
        strikeStyle,
        damage: 20,
        comboCount: Math.max(1, rightStreak),
        isCrit: rightStreak >= 2,
        targetDefeated: Boolean(winner && (winner === 'Red Team' || winner === rightName)),
      });
    }
    prev.left = leftPushing;
    prev.right = rightPushing;
    prev.battlePos = battlePos;
  }, [attackEvent, battlePos, leftPushing, rightPushing, leftStreak, rightStreak, winner, leftName, rightName]);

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
        leftShield={leftShield}
        rightShield={rightShield}
        leftRage={leftRage}
        rightRage={rightRage}
        leftRageActive={leftRageActive}
        rightRageActive={rightRageActive}
        leftHp={effectiveLeftHp}
        rightHp={effectiveRightHp}
        leftStreak={leftStreak}
        rightStreak={rightStreak}
        winner={winner}
        roundWinnerSide={roundWinnerSide}
        leftName={leftName}
        rightName={rightName}
        compact={compact}
        mini={mini}
      />

      {/* Low-HP Danger Callout (Blue for Left 1P, Red for Right 2P) */}
      {!winner && !roundWinnerSide && !mini && effectiveLeftHp > 0 && effectiveLeftHp <= 25 && (
        <div className="absolute top-1 left-4 sm:left-10 bg-blue-600 text-white font-black text-[10px] sm:text-xs px-3 py-1 rounded-md shadow-xl border-2 border-sky-200 z-30 uppercase tracking-wider">
          {leftName} RAGE DANGER!
        </div>
      )}
      {!winner && !roundWinnerSide && !mini && effectiveRightHp > 0 && effectiveRightHp <= 25 && (
        <div className="absolute top-1 right-4 sm:right-10 bg-red-600 text-white font-black text-[10px] sm:text-xs px-3 py-1 rounded-md shadow-xl border-2 border-rose-200 z-30 uppercase tracking-wider">
          {rightName} RAGE DANGER!
        </div>
      )}

      {/* Active Combo / Critical Hit Callout */}
      {powerCallout && !winner && !roundWinnerSide && (
        <div className="absolute top-1 left-1/2 -translate-x-1/2 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white font-black text-[11px] sm:text-sm px-4 py-1 rounded-md shadow-2xl border-2 border-white z-40 whitespace-nowrap tracking-wide uppercase">
          {powerCallout}
        </div>
      )}

      {/* Best-of-3 Intermediate Round K.O. Banner */}
      {!winner && roundWinnerSide && (
        <div className="absolute top-0 sm:top-1 left-1/2 -translate-x-1/2 z-50 animate-in fade-in zoom-in-90 duration-200 pointer-events-none">
          <div className="bg-slate-950/95 border-2 border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.65)] text-white px-7 sm:px-10 py-2.5 sm:py-3 rounded-2xl flex flex-col items-center text-center whitespace-nowrap">
            <div className="font-black tracking-[0.22em] text-[10px] sm:text-xs uppercase text-amber-300">
              ROUND {currentRound} K.O. · BEST OF 3
            </div>
            <div
              className="text-xl sm:text-3xl md:text-4xl font-black italic tracking-tight text-white leading-tight drop-shadow-[0_3px_0_rgba(0,0,0,0.95)]"
              style={{ WebkitTextStroke: '1px rgba(15,23,42,0.85)' }}
            >
              {(roundWinnerSide === 'left' ? leftName : rightName).toUpperCase()} TAKES ROUND {currentRound}!
            </div>
            <div className="mt-0.5 text-[11px] sm:text-xs font-bold text-amber-200 uppercase tracking-wider">
              NEXT ROUND STARTING...
            </div>
          </div>
        </div>
      )}

      {/* Unobstructed Dramatic Arcade K.O. & Winner Announcement Banner */}
      {winner && (() => {
        const isDraw = winner === 'Draw';
        const winFighterName = (leftIsWinner ? leftName : rightName).toUpperCase();
        const winPoints = leftIsWinner ? leftPoints : rightPoints;
        const isPerfect = !isDraw && (finishReason === 'perfect' || (leftIsWinner ? effectiveLeftHp === 100 : effectiveRightHp === 100));
        const bannerKicker = isDraw
          ? 'TIME OVER · EVEN MATCH'
          : isPerfect
          ? 'PERFECT K.O. · FLAWLESS VICTORY'
          : finishReason === 'time'
          ? 'TIME OVER · DECISION VICTORY'
          : 'K.O. · KNOCKOUT VICTORY';
        return (
          <div className="absolute top-0 sm:top-1 left-1/2 -translate-x-1/2 z-50 animate-in fade-in zoom-in-90 duration-300 pointer-events-none">
            <div
              className={`bg-slate-950/95 border-2 ${
                isPerfect
                  ? 'border-amber-300 shadow-[0_0_32px_rgba(251,191,36,0.55)]'
                  : isDraw
                  ? 'border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.4)]'
                  : 'border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.45)]'
              } text-white px-7 sm:px-10 py-2.5 sm:py-3 rounded-2xl flex flex-col items-center text-center whitespace-nowrap`}
            >
              <div
                className={`font-black tracking-[0.2em] text-[10px] sm:text-xs uppercase ${
                  isPerfect ? 'text-amber-300' : isDraw ? 'text-sky-300' : 'text-amber-400'
                }`}
              >
                {bannerKicker}
              </div>
              <div
                className="text-xl sm:text-3xl md:text-4xl font-black italic tracking-tight text-white leading-tight drop-shadow-[0_3px_0_rgba(0,0,0,0.95)]"
                style={{ WebkitTextStroke: '1px rgba(15,23,42,0.85)' }}
              >
                {isDraw ? 'MATCH TIED!' : `${winFighterName} WINS!`}
              </div>
              {!isDraw && typeof winPoints === 'number' && (
                <div className="mt-1 flex items-center gap-2 text-[11px] sm:text-xs font-bold text-slate-200 tabular-nums">
                  <span className="text-amber-300 font-black">{winPoints.toLocaleString()} PTS</span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  <span>{isPerfect ? '+800 K.O. & PERFECT BONUS' : finishReason === 'time' ? 'SCORE DECISION' : '+500 K.O. BONUS'}</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export interface SumoCharacterPickerModalProps {
  isOpen: boolean;
  leftCharacter: SumoCharacterType;
  rightCharacter: SumoCharacterType;
  onSelectLeft: (char: SumoCharacterType) => void;
  onSelectRight: (char: SumoCharacterType) => void;
  leftTeamName?: string;
  rightTeamName?: string;
  onChangeLeftTeamName?: (name: string) => void;
  onChangeRightTeamName?: (name: string) => void;
  onClose: () => void;
}

export const SumoCharacterPickerModal: React.FC<SumoCharacterPickerModalProps> = ({
  isOpen,
  leftCharacter,
  rightCharacter,
  onSelectLeft,
  onSelectRight,
  leftTeamName = 'Team 1',
  rightTeamName = 'Team 2',
  onChangeLeftTeamName,
  onChangeRightTeamName,
  onClose,
}) => {
  const [previewAnim, setPreviewAnim] = useState<SumoAnimPreset>('auto');
  const [editingSide, setEditingSide] = useState<'left' | 'right' | null>(null);
  const [activeCursor, setActiveCursor] = useState<'left' | 'right'>('left');
  const [leftActionTrigger, setLeftActionTrigger] = useState<number>(1);
  const [rightActionTrigger, setRightActionTrigger] = useState<number>(1);

  useEffect(() => {
    if (isOpen) preloadSumoModels();
  }, [isOpen]);

  if (!isOpen) return null;

  const allOptions = SUMO_CHARACTER_OPTIONS;
  const leftInfo = allOptions.find((c) => c.id === leftCharacter) || SUMO_CHARACTER_OPTIONS[0];
  const rightInfo = allOptions.find((c) => c.id === rightCharacter) || SUMO_CHARACTER_OPTIONS[1];
  const halfIdx = Math.ceil(allOptions.length / 2);
  const leftRoster = allOptions.slice(0, halfIdx);
  const rightRoster = allOptions.slice(halfIdx);

  const animButtons: { id: SumoAnimPreset; label: string }[] = [
    { id: 'auto', label: 'Combo' },
    { id: 'idle', label: 'Idle' },
    { id: 'run', label: 'Run' },
    { id: 'attack', label: 'Punch' },
    { id: 'kick', label: 'Kick' },
    { id: 'guard', label: 'Guard' },
    { id: 'victory', label: 'Victory' },
    { id: 'dance', label: 'Dance' },
  ];

  const handleRandomizeBoth = () => {
    const shuffled = [...allOptions].sort(() => Math.random() - 0.5);
    if (shuffled[0]) {
      onSelectLeft(shuffled[0].id);
      setLeftActionTrigger((v) => v + 1);
    }
    if (shuffled[1]) {
      onSelectRight(shuffled[1].id);
      setRightActionTrigger((v) => v + 1);
    }
  };

  const renderRosterSlot = (opt: (typeof SUMO_CHARACTER_OPTIONS)[number]) => {
    const is1P = leftCharacter === opt.id;
    const is2P = rightCharacter === opt.id;

    return (
      <div
        key={`tekken-slot-${opt.id}`}
        onClick={() => {
          if (activeCursor === 'left') {
            onSelectLeft(opt.id);
            setLeftActionTrigger((v) => v + 1);
            setActiveCursor('right');
          } else {
            onSelectRight(opt.id);
            setRightActionTrigger((v) => v + 1);
            setActiveCursor('left');
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (activeCursor === 'left') {
              onSelectLeft(opt.id);
              setLeftActionTrigger((v) => v + 1);
              setActiveCursor('right');
            } else {
              onSelectRight(opt.id);
              setRightActionTrigger((v) => v + 1);
              setActiveCursor('left');
            }
          }
        }}
        className={`group relative w-[112px] sm:w-[138px] md:w-[158px] h-[146px] sm:h-[172px] md:h-[192px] bg-gradient-to-b from-[#1a243b] via-[#0e1526] to-[#070b14] border-[2.5px] transition-all duration-150 cursor-pointer select-none overflow-hidden flex flex-col justify-between ${
          is1P && is2P
            ? 'border-amber-400 ring-2 ring-amber-400/80 shadow-[0_0_28px_rgba(251,191,36,0.75)] -translate-y-1.5'
            : is1P
              ? 'border-[#38bdf8] ring-2 ring-[#2563eb]/90 shadow-[0_0_28px_rgba(37,99,235,0.85)] -translate-y-1.5'
              : is2P
                ? 'border-[#ef4444] ring-2 ring-[#dc2626]/90 shadow-[0_0_28px_rgba(239,68,68,0.85)] -translate-y-1.5'
                : 'border-slate-500/50 hover:border-amber-300/90 hover:-translate-y-1 shadow-[0_10px_24px_rgba(0,0,0,0.75)]'
        }`}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-55"
          style={{
            background:
              is1P
                ? 'radial-gradient(circle at 50% 38%, rgba(37,99,235,0.55) 0%, rgba(15,23,42,0) 72%)'
                : is2P
                  ? 'radial-gradient(circle at 50% 38%, rgba(239,68,68,0.55) 0%, rgba(15,23,42,0) 72%)'
                  : 'radial-gradient(circle at 50% 38%, rgba(148,163,184,0.22) 0%, rgba(15,23,42,0) 72%)',
          }}
        />

        {/* Quick 1P (Blue) / 2P (Red) Corner Badges */}
        <div className="relative z-20 flex items-center justify-between px-1.5 pt-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveCursor('left');
              onSelectLeft(opt.id);
              setLeftActionTrigger((v) => v + 1);
            }}
            className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-black italic tracking-wider uppercase transition-all cursor-pointer ${
              is1P
                ? 'bg-[#2563eb] text-white shadow-[0_0_12px_rgba(37,99,235,0.95)] border border-sky-200'
                : 'bg-black/65 text-sky-300/85 hover:bg-[#2563eb] hover:text-white border border-sky-500/45'
            }`}
          >
            1P
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveCursor('right');
              onSelectRight(opt.id);
              setRightActionTrigger((v) => v + 1);
            }}
            className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-black italic tracking-wider uppercase transition-all cursor-pointer ${
              is2P
                ? 'bg-[#ef4444] text-white shadow-[0_0_12px_rgba(239,68,68,0.95)] border border-rose-200'
                : 'bg-black/65 text-rose-300/85 hover:bg-[#ef4444] hover:text-white border border-rose-500/45'
            }`}
          >
            2P
          </button>
        </div>

        {/* 3D Portrait Full-Body Render */}
        <div className="relative z-10 flex-1 w-full flex items-center justify-center overflow-visible px-1 group-hover:scale-105 transition-transform duration-150">
          <SumoCharacter team="left" character={opt.id} size="library" viewMode="library" />
        </div>

        {/* Bottom Metallic Fighter Name */}
        <div
          className={`relative z-20 w-full py-1.5 px-2 border-t text-center ${
            is1P
              ? 'bg-gradient-to-r from-[#1e3a8a] via-[#2563eb] to-[#1e3a8a] border-sky-300/75'
              : is2P
                ? 'bg-gradient-to-r from-[#7f1d1d] via-[#dc2626] to-[#7f1d1d] border-rose-300/75'
                : 'bg-gradient-to-r from-[#090d16] via-[#1e293b] to-[#090d16] border-white/15'
          }`}
        >
          <span className="inline-block px-1.5 text-[11px] sm:text-xs font-black italic uppercase tracking-wider text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            {opt.name}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[120] w-screen h-screen text-white flex flex-col justify-between overflow-y-auto animate-in fade-in duration-200 select-none"
      style={{
        background:
          'linear-gradient(108deg, #020b26 0%, #07266b 24%, #0284c7 46%, #050814 50%, #991b1b 54%, #5c0612 76%, #1f0206 100%)',
      }}
    >
      {/* Rich Tekken-Style Blue (Left) vs Red (Right) Championship Arena Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0">
        {/* Diagonal Stadium Light Beams on Blue Left Side */}
        <div
          className="absolute left-0 top-0 w-1/2 h-full opacity-55"
          style={{
            background:
              'repeating-linear-gradient(128deg, rgba(56,189,248,0.16) 0px, rgba(56,189,248,0.16) 22px, transparent 22px, transparent 74px)',
          }}
        />
        {/* Diagonal Stadium Light Beams on Red Right Side */}
        <div
          className="absolute right-0 top-0 w-1/2 h-full opacity-55"
          style={{
            background:
              'repeating-linear-gradient(52deg, rgba(244,63,94,0.16) 0px, rgba(244,63,94,0.16) 22px, transparent 22px, transparent 74px)',
          }}
        />

        {/* Intense Electric Blue Radial Spotlight Behind Team 1 */}
        <div
          className="absolute left-0 top-0 w-1/2 h-full opacity-95"
          style={{
            background:
              'radial-gradient(circle at 46% 36%, rgba(56,189,248,0.68) 0%, rgba(37,99,235,0.45) 36%, rgba(15,23,42,0) 74%)',
          }}
        />
        {/* Intense Blazing Crimson Radial Spotlight Behind Team 2 */}
        <div
          className="absolute right-0 top-0 w-1/2 h-full opacity-95"
          style={{
            background:
              'radial-gradient(circle at 54% 36%, rgba(251,113,133,0.68) 0%, rgba(220,38,38,0.45) 36%, rgba(15,23,42,0) 74%)',
          }}
        />

        {/* Perspective Cyber-Grid Floor across Lower Stage */}
        <div
          className="absolute inset-x-0 top-[53%] bottom-0 opacity-40"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.16) 1px, rgba(239,68,68,0.16) 1px)',
            backgroundSize: '48px 26px',
          }}
        />

        {/* Glowing 3D Neon Stage Ring under Left Blue Fighter */}
        <div
          className="absolute left-[25%] top-[49%] -translate-x-1/2 w-[270px] sm:w-[370px] h-[54px] sm:h-[72px] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(56,189,248,0.75) 0%, rgba(37,99,235,0.42) 52%, transparent 76%)',
            boxShadow: '0 0 38px rgba(56,189,248,0.75), inset 0 0 18px rgba(255,255,255,0.65)',
            border: '2px solid rgba(125,211,252,0.75)',
          }}
        />
        {/* Glowing 3D Neon Stage Ring under Right Red Fighter */}
        <div
          className="absolute left-[75%] top-[49%] -translate-x-1/2 w-[270px] sm:w-[370px] h-[54px] sm:h-[72px] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(251,113,133,0.75) 0%, rgba(220,38,38,0.42) 52%, transparent 76%)',
            boxShadow: '0 0 38px rgba(239,68,68,0.75), inset 0 0 18px rgba(255,255,255,0.65)',
            border: '2px solid rgba(253,164,175,0.75)',
          }}
        />

        {/* Center Vertical VS Clash Rift & Emblem */}
        <div
          className="absolute left-1/2 top-4 bottom-[35%] w-[4px] -translate-x-1/2 opacity-90"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, #38bdf8 22%, #ffffff 50%, #ef4444 78%, transparent 100%)',
            boxShadow: '0 0 24px 4px rgba(255,255,255,0.75)',
          }}
        />
        <div className="absolute left-1/2 top-[28%] -translate-x-1/2 -translate-y-1/2 w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-[#2563eb] via-[#0f172a] to-[#dc2626] border-2 border-white/85 shadow-[0_0_32px_rgba(255,255,255,0.75)] flex items-center justify-center">
          <span className="text-lg sm:text-xl font-black italic tracking-tighter text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
            VS
          </span>
        </div>

        {/* Center Electric Horizontal Horizon Beam */}
        <div
          className="absolute inset-x-0 top-[55%] h-[3px] opacity-95"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, #2563eb 15%, #38bdf8 38%, #ffffff 50%, #fb7185 62%, #ef4444 85%, transparent 100%)',
            boxShadow: '0 0 28px 4px rgba(56,189,248,0.65)',
          }}
        />
      </div>

      {/* TOP ANIMATION PREVIEW TABS */}
      <div className="relative z-20 w-full max-w-[1640px] mx-auto px-4 sm:px-8 pt-3 flex items-center justify-center">
        <div className="flex flex-wrap items-center gap-1 bg-slate-900/90 border border-white/15 rounded-xl p-1">
          {animButtons.map((ab) => (
            <button
              key={ab.id}
              type="button"
              onClick={() => {
                setPreviewAnim(ab.id);
                setLeftActionTrigger((v) => v + 1);
                setRightActionTrigger((v) => v + 1);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                previewAnim === ab.id
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {ab.label}
            </button>
          ))}
        </div>
      </div>

      {/* MAIN BLUE TEAM 1 & RED TEAM 2 3D HERO STAGE + TEKKEN METALLIC NAMEPLATES */}
      <div className="relative z-20 w-full max-w-[1640px] mx-auto flex-1 grid grid-cols-1 md:grid-cols-2 items-end px-4 sm:px-10 pt-2 pb-1 gap-4">
        {/* LEFT (BLUE TEAM 1) STAGE & NAMEPLATE */}
        <div
          onClick={() => {
            setActiveCursor('left');
            setLeftActionTrigger((v) => v + 1);
          }}
          className="relative flex flex-col items-center justify-end cursor-pointer pb-1"
        >
          <div className="relative z-10 w-full flex items-center justify-center overflow-visible">
            <SumoCharacter
              team="left"
              character={leftCharacter}
              size="hero"
              viewMode="tekken_hero"
              previewAnim={previewAnim}
              actionTrigger={leftActionTrigger}
              isPushing={previewAnim === 'attack' || previewAnim === 'kick'}
              isWinner={previewAnim === 'victory'}
            />
          </div>

          <div className="relative z-30 w-full flex flex-col items-start pl-1 sm:pl-4 mt-0.5">
            {editingSide === 'left' && onChangeLeftTeamName ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mb-1.5 flex items-center gap-2 bg-[#0f172a] border-2 border-[#38bdf8] px-3.5 py-1.5 rounded-xl shadow-[0_0_20px_rgba(56,189,248,0.85)]"
              >
                <input
                  type="text"
                  autoFocus
                  value={leftTeamName}
                  placeholder="Team 1"
                  onChange={(e) => onChangeLeftTeamName(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => {
                    if (!leftTeamName.trim()) onChangeLeftTeamName('Team 1');
                    setEditingSide(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      if (!leftTeamName.trim()) onChangeLeftTeamName('Team 1');
                      setEditingSide(null);
                    }
                  }}
                  className="w-44 sm:w-56 bg-black/85 text-white font-black text-lg sm:text-2xl px-3 py-1 rounded-lg border border-sky-400/60 focus:outline-none"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (!leftTeamName.trim()) onChangeLeftTeamName('Team 1');
                    setEditingSide(null);
                  }}
                  className="px-3 py-1 bg-[#2563eb] text-white font-black text-sm sm:text-base rounded-lg cursor-pointer"
                >
                  OK
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onChangeLeftTeamName) setEditingSide('left');
                }}
                title="Click to edit Team 1 name"
                className="mb-1.5 px-5 sm:px-7 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#2563eb] via-[#1d4ed8] to-[#1e3a8a] border-2 border-sky-200/90 text-white font-black italic text-xl sm:text-2xl md:text-3xl uppercase tracking-wider flex items-center gap-3 cursor-pointer hover:brightness-115 transition-all shadow-[0_0_22px_rgba(37,99,235,0.8)]"
              >
                <span>{leftTeamName || 'Team 1'}</span>
                <span className="text-base sm:text-lg text-sky-200 font-bold not-italic">✎</span>
              </button>
            )}

            <div
              className="inline-block pl-2 pr-6 py-1.5 text-3xl sm:text-5xl md:text-6xl font-black italic uppercase tracking-tight leading-tight select-none overflow-visible whitespace-nowrap"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #ffffff 0%, #e0f2fe 45%, #7dd3fc 55%, #f0f9ff 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter:
                  'drop-shadow(0 4px 0 #090d16) drop-shadow(0 0 20px rgba(37,99,235,0.9))',
              }}
            >
              {leftInfo?.name || 'MESSI GOAT'}
            </div>
            <div className="w-48 sm:w-72 h-1 bg-gradient-to-r from-[#2563eb] via-[#38bdf8] to-transparent mt-0.5 shadow-[0_0_14px_#38bdf8]" />
          </div>
        </div>

        {/* RIGHT (RED TEAM 2) STAGE & NAMEPLATE */}
        <div
          onClick={() => {
            setActiveCursor('right');
            setRightActionTrigger((v) => v + 1);
          }}
          className="relative flex flex-col items-center justify-end cursor-pointer pb-1"
        >
          <div className="relative z-10 w-full flex items-center justify-center overflow-visible">
            <SumoCharacter
              team="right"
              character={rightCharacter}
              size="hero"
              viewMode="tekken_hero"
              previewAnim={previewAnim}
              actionTrigger={rightActionTrigger}
              isPushing={previewAnim === 'attack' || previewAnim === 'kick'}
              isWinner={previewAnim === 'victory'}
            />
          </div>

          <div className="relative z-30 w-full flex flex-col items-end pr-1 sm:pr-4 mt-0.5">
            {editingSide === 'right' && onChangeRightTeamName ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mb-1.5 flex items-center gap-2 bg-[#1e293b] border-2 border-[#ef4444] px-3.5 py-1.5 rounded-xl shadow-[0_0_20px_rgba(239,68,68,0.85)]"
              >
                <input
                  type="text"
                  autoFocus
                  value={rightTeamName}
                  placeholder="Team 2"
                  onChange={(e) => onChangeRightTeamName(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => {
                    if (!rightTeamName.trim()) onChangeRightTeamName('Team 2');
                    setEditingSide(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === 'Escape') {
                      if (!rightTeamName.trim()) onChangeRightTeamName('Team 2');
                      setEditingSide(null);
                    }
                  }}
                  className="w-44 sm:w-56 bg-black/85 text-white font-black text-lg sm:text-2xl px-3 py-1 rounded-lg border border-rose-400/60 focus:outline-none text-right"
                />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (!rightTeamName.trim()) onChangeRightTeamName('Team 2');
                    setEditingSide(null);
                  }}
                  className="px-3 py-1 bg-[#ef4444] text-white font-black text-sm sm:text-base rounded-lg cursor-pointer"
                >
                  OK
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onChangeRightTeamName) setEditingSide('right');
                }}
                title="Click to edit Team 2 name"
                className="mb-1.5 px-5 sm:px-7 py-1.5 sm:py-2 rounded-xl bg-gradient-to-l from-[#dc2626] via-[#b91c1c] to-[#7f1d1d] border-2 border-rose-200/90 text-white font-black italic text-xl sm:text-2xl md:text-3xl uppercase tracking-wider flex items-center gap-3 cursor-pointer hover:brightness-115 transition-all shadow-[0_0_22px_rgba(239,68,68,0.8)]"
              >
                <span className="text-base sm:text-lg text-rose-200 font-bold not-italic">✎</span>
                <span>{rightTeamName || 'Team 2'}</span>
              </button>
            )}

            <div
              className="inline-block pl-3 pr-6 py-1.5 text-3xl sm:text-5xl md:text-6xl font-black italic uppercase tracking-tight leading-tight text-right select-none overflow-visible whitespace-nowrap"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #ffffff 0%, #ffe4e6 45%, #fda4af 55%, #fff1f2 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter:
                  'drop-shadow(0 4px 0 #090d16) drop-shadow(0 0 20px rgba(239,68,68,0.9))',
              }}
            >
              {rightInfo?.name || 'RONALDO'}
            </div>
            <div className="w-48 sm:w-72 h-1 bg-gradient-to-l from-[#ef4444] via-[#fb7185] to-transparent mt-0.5 shadow-[0_0_14px_#ef4444]" />
          </div>
        </div>
      </div>

      {/* LOWER STAGE: TEKKEN METALLIC ROSTER GRID WITH '?' SLOT FIRST */}
      <div className="relative z-20 w-full px-3 sm:px-6 pb-2 flex flex-col items-center">
        <div className="flex flex-wrap items-end justify-center gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={handleRandomizeBoth}
            title="Randomize Fighters"
            className="group relative w-[86px] sm:w-[104px] md:w-[116px] h-[146px] sm:h-[172px] md:h-[192px] bg-gradient-to-b from-[#273249] via-[#111827] to-[#060911] border-[2.5px] border-amber-400/70 hover:border-amber-300 shadow-[0_10px_28px_rgba(0,0,0,0.85),0_0_20px_rgba(251,191,36,0.25)] hover:shadow-[0_0_28px_rgba(251,191,36,0.65)] hover:-translate-y-1.5 transition-all duration-150 flex flex-col items-center justify-center py-2.5 cursor-pointer select-none"
          >
            <span
              className="inline-block px-3 py-1 text-5xl sm:text-6xl font-black italic leading-none group-hover:scale-110 transition-transform"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 4px 10px rgba(245,158,11,0.55))',
              }}
            >
              ?
            </span>
          </button>

          {leftRoster.map((opt) => renderRosterSlot(opt))}
          {rightRoster.map((opt) => renderRosterSlot(opt))}
        </div>
      </div>

      {/* BOTTOM BAR: RANDOM ON LEFT, START IN MIDDLE, SWITCH ON RIGHT */}
      <div className="relative z-20 w-full bg-black/80 border-t border-white/15 px-4 sm:px-8 py-3 grid grid-cols-3 items-center gap-3 backdrop-blur-md">
        <div className="flex items-center justify-start">
          <button
            type="button"
            onClick={handleRandomizeBoth}
            className="px-4 py-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/20 text-white font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
          >
            Random
          </button>
        </div>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onClose}
            className="px-10 sm:px-14 py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-[#ef4444] via-[#f59e0b] to-[#eab308] hover:brightness-110 text-slate-950 font-black italic text-lg sm:text-2xl uppercase tracking-wider border-2 border-white shadow-[0_0_28px_rgba(245,158,11,0.75)] flex items-center justify-center cursor-pointer transition-all hover:scale-[1.03] active:translate-y-0.5"
          >
            <span className="px-2">START</span>
          </button>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setActiveCursor((prev) => (prev === 'left' ? 'right' : 'left'))}
            className="px-4 py-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/20 text-white font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
          >
            1P / 2P
          </button>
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
