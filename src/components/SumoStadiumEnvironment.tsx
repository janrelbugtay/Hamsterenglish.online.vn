import React, { useEffect, useRef, useState } from 'react';
import {
  Sumo3DCharacter,
  SumoCharacterType as Sumo3DCharacterId,
  SumoAnimPreset,
  preloadSumoModels,
} from './Sumo3DCharacter';
import {
  FightingArena3D,
  FightingAttackEvent,
  FightingStrikeStyle,
  ArenaTeamMember,
} from './FightingArena3D';
import tropicalBeachArenaBg from '../assets/images/tropical_beach_arena_bg_1796925511384.jpg';

export type SumoCharacterType = Sumo3DCharacterId;
export type { FightingAttackEvent, FightingStrikeStyle, ArenaTeamMember };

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
    title: 'Rapid martial arts kicking & punching combos • Left Corner',
    badge: 'WM',
  },
  {
    id: 'fighter',
    name: 'Fighter',
    title: 'Golden samurai armor, fast kicks & power punches • Right Corner',
    badge: 'FG',
  },
  {
    id: 'ronaldo',
    name: 'Ronaldo',
    title: 'Blazing soccer ball shots plus power kicks & punches • Center Pitch',
    badge: 'CR',
  },
  {
    id: 'messi',
    name: 'Messi GOAT',
    title: 'Top-corner soccer ball strikes plus kicks & punches • Center Pitch',
    badge: 'LM',
  },
  {
    id: 'mia',
    name: 'Mia',
    title: 'Throws books, bags, pens, pencils, chairs & tables + kicks & punches • Arena Star',
    badge: 'MA',
  },
  {
    id: 'mike',
    name: 'Mike',
    title: 'Throws books, bags, pens, pencils, chairs & tables + kicks & punches • Classroom Striker',
    badge: 'MK',
  },
  {
    id: 'annie',
    name: 'Annie',
    title: 'Throws books, bags, pens, pencils, chairs & tables + kicks & punches • Arena Star',
    badge: 'AN',
  },
  {
    id: 'finn',
    name: 'Finn',
    title: 'Dragon Ball Kamehameha energy beam, karate chops & kicks • Adventure Hero',
    badge: 'FN',
  },
  {
    id: 'shrimpken',
    name: 'Shrimpken',
    title: 'Flies high into the sky & rocket-dashes into opponents + boxing combos • Sky Brawler',
    badge: 'SK',
  },
  {
    id: 'hamster_english',
    name: 'Hamster English',
    title: '49 animated moves: magic spells, slashes, boxing combos, sports & victory dances • English Hero',
    badge: 'HE',
  },
];

// Exclusive AI Fighters: hidden from player selection, spawned only when the host adds AI in multiplayer
export const AI_ONLY_CHARACTER_OPTIONS: SumoCharacterOption[] = [
  {
    id: 'cyber_bot',
    name: 'Cyber Mech',
    title: 'AI Boss • Twin cyan glowing laser eyes, exo-thrusters & plasma strikes',
    badge: 'AI',
  },
  {
    id: 'shadow_ninja',
    name: 'Shadow Ninja',
    title: 'AI Boss • Blazing golden glowing laser eyes, katana agility & shadow strikes',
    badge: 'AI',
  },
  {
    id: 'dragon_knight',
    name: 'Dragon Knight',
    title: 'AI Boss • Searing ruby glowing laser eyes, horned helm & dragon gauntlet slams',
    badge: 'AI',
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
  leftTeamMembers?: ArenaTeamMember[];
  rightTeamMembers?: ArenaTeamMember[];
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
  useExplicitAttacks?: boolean;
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
  leftTeamMembers,
  rightTeamMembers,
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
  useExplicitAttacks = false,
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

  // Fallback synthesized attack events for callers (like Multiplayer Royale) that pass battlePos / leftHp / rightHp / leftPushing / rightPushing
  const [derivedEvent, setDerivedEvent] = useState<FightingAttackEvent | null>(null);
  const prevPushRef = useRef({
    left: false,
    right: false,
    battlePos: 50,
    leftHp: 100,
    rightHp: 100,
    seq: 1,
  });

  useEffect(() => {
    const prev = prevPushRef.current;

    // When the parent drives combat via explicit attackEvent (Single Device / Tournament),
    // never synthesize fallback attacks from HP deltas (e.g. wrong-answer or spam self-HP penalties).
    if (useExplicitAttacks || attackEvent) {
      prev.left = leftPushing;
      prev.right = rightPushing;
      prev.battlePos = battlePos;
      prev.leftHp = effectiveLeftHp;
      prev.rightHp = effectiveRightHp;
      if (useExplicitAttacks && derivedEvent) {
        setDerivedEvent(null);
      }
      return;
    }

    const posDelta = battlePos - prev.battlePos;
    const rightTookDmg = effectiveRightHp < prev.rightHp;
    const leftTookDmg = effectiveLeftHp < prev.leftHp;
    const triggerLeft = (leftPushing && !prev.left) || rightTookDmg || posDelta > 0.5;
    const triggerRight = (rightPushing && !prev.right) || leftTookDmg || posDelta < -0.5;

    if (triggerLeft) {
      const id = prev.seq++;
      const cycleStyles: FightingStrikeStyle[] = ['punch', 'kick', 'jump_kick', 'super_combo'];
      const strikeStyle: FightingStrikeStyle =
        leftStreak >= 3 ? 'super_combo' : cycleStyles[(id - 1) % 3];
      const dmg = rightTookDmg
        ? Math.max(1, Math.round(prev.rightHp - effectiveRightHp))
        : 10;
      setDerivedEvent({
        id,
        attacker: 'left',
        move: strikeStyle === 'punch' ? 'Attack' : 'Kick',
        strikeStyle,
        damage: dmg,
        comboCount: Math.max(1, leftStreak),
        isCrit: leftStreak >= 2,
        targetDefeated:
          effectiveRightHp <= 0 || Boolean(winner && (winner === 'Blue Team' || winner === leftName)),
      });
    } else if (triggerRight) {
      const id = prev.seq++;
      const cycleStyles: FightingStrikeStyle[] = ['punch', 'kick', 'jump_kick', 'super_combo'];
      const strikeStyle: FightingStrikeStyle =
        rightStreak >= 3 ? 'super_combo' : cycleStyles[(id - 1) % 3];
      const dmg = leftTookDmg
        ? Math.max(1, Math.round(prev.leftHp - effectiveLeftHp))
        : 10;
      setDerivedEvent({
        id,
        attacker: 'right',
        move: strikeStyle === 'punch' ? 'Attack' : 'Kick',
        strikeStyle,
        damage: dmg,
        comboCount: Math.max(1, rightStreak),
        isCrit: rightStreak >= 2,
        targetDefeated:
          effectiveLeftHp <= 0 || Boolean(winner && (winner === 'Red Team' || winner === rightName)),
      });
    }
    prev.left = leftPushing;
    prev.right = rightPushing;
    prev.battlePos = battlePos;
    prev.leftHp = effectiveLeftHp;
    prev.rightHp = effectiveRightHp;
  }, [
    attackEvent,
    useExplicitAttacks,
    derivedEvent,
    battlePos,
    effectiveLeftHp,
    effectiveRightHp,
    leftPushing,
    rightPushing,
    leftStreak,
    rightStreak,
    winner,
    leftName,
    rightName,
    leftTeamMembers,
    rightTeamMembers,
  ]);

  const effectiveAttack = useExplicitAttacks ? attackEvent : attackEvent || derivedEvent;
  const leftIsWinner =
    roundWinnerSide === 'left' || Boolean(winner && (winner === 'Blue Team' || winner === leftName));
  const rightIsWinner =
    roundWinnerSide === 'right' || Boolean(winner && (winner === 'Red Team' || winner === rightName));

  return (
    <div className="w-full h-full min-h-0 max-w-[1440px] mx-auto relative flex items-center justify-center overflow-visible z-10">
      {/* Unified 3D Beach Fighting Stage */}
      <FightingArena3D
        leftCharacter={leftCharacter}
        rightCharacter={rightCharacter}
        leftTeamMembers={leftTeamMembers}
        rightTeamMembers={rightTeamMembers}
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

      {/* Unobstructed Dramatic Arcade Round Winner Announcement Banner */}
      {winner && (() => {
        const isDraw = winner === 'Draw';
        const winFighterName = (leftIsWinner ? leftName : rightName).toUpperCase();
        const winPoints = leftIsWinner ? leftPoints : rightPoints;
        return (
          <div className="absolute top-0 sm:top-1 left-1/2 -translate-x-1/2 z-50 animate-in fade-in zoom-in-90 duration-300 pointer-events-none">
            <div
              className={`bg-slate-950/95 border-2 ${
                isDraw
                  ? 'border-sky-400 shadow-[0_0_24px_rgba(56,189,248,0.4)]'
                  : 'border-amber-400 shadow-[0_0_28px_rgba(245,158,11,0.45)]'
              } text-white px-7 sm:px-10 py-2.5 sm:py-3 rounded-2xl flex flex-col items-center text-center whitespace-nowrap`}
            >
              <div
                className={`font-black tracking-[0.2em] text-[10px] sm:text-xs uppercase ${
                  isDraw ? 'text-sky-300' : 'text-amber-400'
                }`}
              >
                ROUND {currentRound} {isDraw ? 'RESULT' : 'WINNER'}
              </div>
              <div
                className="text-xl sm:text-3xl md:text-4xl font-black italic tracking-tight text-white leading-tight drop-shadow-[0_3px_0_rgba(0,0,0,0.95)]"
                style={{ WebkitTextStroke: '1px rgba(15,23,42,0.85)' }}
              >
                {isDraw ? 'DRAW MATCH!' : `${winFighterName} WINS!`}
              </div>
              {!isDraw && typeof winPoints === 'number' && (
                <div className="mt-1 text-[11px] sm:text-xs font-black text-amber-300 tabular-nums">
                  {winPoints.toLocaleString()} PTS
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
  onOpenVoiceStudio?: (initialFighter?: SumoCharacterType) => void;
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
  onOpenVoiceStudio,
  onClose,
}) => {
  const [previewAnim, setPreviewAnim] = useState<SumoAnimPreset>('auto');
  const [editingSide, setEditingSide] = useState<'left' | 'right' | null>(null);
  const [activeCursor, setActiveCursor] = useState<'left' | 'right'>('left');
  const [leftActionTrigger, setLeftActionTrigger] = useState<number>(1);
  const [rightActionTrigger, setRightActionTrigger] = useState<number>(1);

  useEffect(() => {
    if (isOpen) preloadSumoModels([leftCharacter, rightCharacter]);
  }, [isOpen, leftCharacter, rightCharacter]);

  if (!isOpen) return null;

  const allOptions = SUMO_CHARACTER_OPTIONS;
  const allLookupOptions = [...SUMO_CHARACTER_OPTIONS, ...AI_ONLY_CHARACTER_OPTIONS];
  const leftInfo = allLookupOptions.find((c) => c.id === leftCharacter) || SUMO_CHARACTER_OPTIONS[0];
  const rightInfo = allLookupOptions.find((c) => c.id === rightCharacter) || SUMO_CHARACTER_OPTIONS[1];
  const halfIdx = Math.ceil(allOptions.length / 2);
  const leftRoster = allOptions.slice(0, halfIdx);
  const rightRoster = allOptions.slice(halfIdx);

  const animButtons: { id: SumoAnimPreset; label: string }[] = [
    { id: 'auto', label: 'Combo' },
    { id: 'idle', label: 'Idle' },
    { id: 'standing_relax', label: 'Relax' },
    { id: 'wait', label: 'Wait' },
    { id: 'agree', label: 'Agree' },
    { id: 'walk', label: 'Walk' },
    { id: 'run', label: 'Run' },
    { id: 'run_upstairs', label: 'Run Stairs' },
    { id: 'jump', label: 'Jump' },
    { id: 'jump_down', label: 'Jump Down' },
    { id: 'turn', label: 'Turn' },
    { id: 'climb', label: 'Climb' },
    { id: 'attack', label: 'Punch' },
    { id: 'box_01', label: 'Box 1' },
    { id: 'box_02', label: 'Box 2' },
    { id: 'box_03', label: 'Box 3' },
    { id: 'kick', label: 'Kick' },
    { id: 'front_kick_01', label: 'Kick 1' },
    { id: 'front_kick_02', label: 'Kick 2' },
    { id: 'slash', label: 'Slash' },
    { id: 'chop', label: 'Chop' },
    { id: 'shovel', label: 'Shovel' },
    { id: 'shoot', label: 'Shoot' },
    { id: 'fire', label: 'Fire' },
    { id: 'cast_a_spell', label: 'Cast Spell' },
    { id: 'flip', label: 'Flip' },
    { id: 'guard', label: 'Guard' },
    { id: 'hurt', label: 'Hurt' },
    { id: 'hit_to_body_01', label: 'Body Hit 1' },
    { id: 'hit_to_body_02', label: 'Body Hit 2' },
    { id: 'hit_to_head', label: 'Head Hit' },
    { id: 'fall', label: 'Fall' },
    { id: 'defeat', label: 'Defeat' },
    { id: 'victory', label: 'Victory' },
    { id: 'dance', label: 'Dance' },
    { id: 'dance_04', label: 'Dance 4' },
    { id: 'dance_05', label: 'Dance 5' },
    { id: 'sing', label: 'Sing' },
    { id: 'cheer', label: 'Cheer' },
    { id: 'bow', label: 'Bow' },
    { id: 'angry', label: 'Angry' },
    { id: 'angry_01', label: 'Angry 1' },
    { id: 'angry_02', label: 'Angry 2' },
    { id: 'angry_03', label: 'Angry 3' },
    { id: 'complain', label: 'Complain' },
    { id: 'sob', label: 'Sob' },
    { id: 'swagger', label: 'Swagger' },
    { id: 'greet', label: 'Greet' },
    { id: 'heart_pose', label: 'Heart Pose' },
    { id: 'hug', label: 'Hug' },
    { id: 'clap', label: 'Clap' },
    { id: 'wave_goodbye', label: 'Wave' },
    { id: 'wave_goodbye_01', label: 'Wave 1' },
    { id: 'wave_goodbye_02', label: 'Wave 2' },
    { id: 'laugh', label: 'Laugh' },
    { id: 'warm_up', label: 'Warm Up' },
    { id: 'press_up', label: 'Press-Up' },
    { id: 'scratch', label: 'Scratch' },
    { id: 'football_save', label: 'Goal Save' },
    { id: 'football_pass', label: 'Pass' },
    { id: 'basketball_shot', label: 'Basketball' },
    { id: 'pitch_baseball', label: 'Pitch' },
    { id: 'volleyball', label: 'Volleyball' },
    { id: 'dribble', label: 'Dribble' },
    { id: 'surf', label: 'Surf' },
    { id: 'swim', label: 'Swim' },
    { id: 'frightened', label: 'Frightened' },
    { id: 'afraid', label: 'Afraid' },
    { id: 'flee', label: 'Flee' },
    { id: 'sit', label: 'Sit' },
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
        <div className="flex items-center gap-1 bg-slate-900/90 border border-white/15 rounded-xl p-1 max-w-full overflow-x-auto no-scrollbar">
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
        <div className="flex items-center justify-start gap-2">
          <button
            type="button"
            onClick={handleRandomizeBoth}
            className="px-4 py-2.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-white/20 text-white font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
          >
            Random
          </button>
          {onOpenVoiceStudio && (
            <button
              type="button"
              onClick={() =>
                onOpenVoiceStudio(activeCursor === 'left' ? leftCharacter : rightCharacter)
              }
              className="px-4 py-2.5 rounded-lg bg-amber-400/90 hover:bg-amber-300 border border-white/30 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider cursor-pointer transition-all active:translate-y-0.5"
            >
              Voices
            </button>
          )}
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
  const [bgImageError, setBgImageError] = useState(false);

  return (
    <div className="relative w-full h-full flex flex-col justify-between overflow-hidden bg-sky-400 select-none">
      {/* Subtle Ambient Beach Motion */}
      <style>{`
        @keyframes beach-cloud-drift {
          0%, 100% { transform: translateX(0px); }
          50% { transform: translateX(22px); }
        }
        @keyframes beach-palm-sway {
          0%, 100% { transform: rotate(0deg); }
          50% { transform: rotate(1.8deg); }
        }
        @keyframes beach-wave-shimmer {
          0%, 100% { transform: translateX(-8px) scaleX(0.98); opacity: 0.42; }
          50% { transform: translateX(8px) scaleX(1.03); opacity: 0.78; }
        }
        @keyframes beach-sparkle-pulse {
          0%, 100% { opacity: 0.25; transform: scale(0.85); }
          50% { opacity: 0.92; transform: scale(1.15); }
        }
        .anim-beach-cloud { animation: beach-cloud-drift 18s infinite ease-in-out; }
        .anim-beach-palm { animation: beach-palm-sway 5.5s infinite ease-in-out; transform-origin: bottom center; }
        .anim-beach-wave { animation: beach-wave-shimmer 4.2s infinite ease-in-out; }
        .anim-beach-sparkle-1 { animation: beach-sparkle-pulse 2.8s infinite ease-in-out; }
        .anim-beach-sparkle-2 { animation: beach-sparkle-pulse 3.4s infinite ease-in-out 0.9s; }
        .anim-beach-sparkle-3 { animation: beach-sparkle-pulse 2.4s infinite ease-in-out 1.6s; }
      `}</style>

      {/* PREMIUM 3D TROPICAL BEACH ARENA BACKGROUND + RESILIENT SVG FALLBACK + LIVE OCEAN SHIMMER */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        {/* Resilient Styled SVG Tropical Beach Fallback Container (Zero-Broken-Image Policy) */}
        <svg
          viewBox="0 0 1200 680"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full absolute inset-0 overflow-visible"
        >
          <defs>
            <linearGradient id="beach-sky-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0e67e6" />
              <stop offset="50%" stopColor="#3ba1f8" />
              <stop offset="88%" stopColor="#9cd7ff" />
              <stop offset="100%" stopColor="#def2ff" />
            </linearGradient>
            <linearGradient id="ocean-water-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0369a1" />
              <stop offset="42%" stopColor="#0891b2" />
              <stop offset="78%" stopColor="#2dd4bf" />
              <stop offset="100%" stopColor="#ccfbf1" />
            </linearGradient>
            <linearGradient id="beach-sand-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fce4b8" />
              <stop offset="35%" stopColor="#f3c886" />
              <stop offset="75%" stopColor="#e6b065" />
              <stop offset="100%" stopColor="#d49a4e" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="1200" height="250" fill="url(#beach-sky-grad)" />
          <rect x="0" y="246" width="1200" height="84" fill="url(#ocean-water-grad)" />
          <rect x="0" y="325" width="1200" height="355" fill="url(#beach-sand-grad)" />
          <polygon points="595,330 605,330 614,680 586,680" fill="#ffffff" opacity="0.72" />
        </svg>

        {/* High-Resolution 3D Tropical Beach Fighting Arena Artwork */}
        {!bgImageError && (
          <img
            src={tropicalBeachArenaBg}
            alt="Premium 3D Tropical Beach Fighting Arena"
            referrerPolicy="no-referrer"
            onError={() => setBgImageError(true)}
            className="w-full h-full object-cover object-center absolute inset-0 select-none pointer-events-none"
          />
        )}

        {/* Subtle Live Animated Ocean Shimmer, Shoreline Surf Glint & Tropical Sun Glow Overlay */}
        <svg
          viewBox="0 0 1600 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full absolute inset-0 pointer-events-none"
        >
          <defs>
            <radialGradient id="tropical-sun-bloom" cx="50%" cy="32%" r="38%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
              <stop offset="55%" stopColor="#fef08a" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="shoreline-foam-glint" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="25%" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="50%" stopColor="#e0f2fe" stopOpacity="0.65" />
              <stop offset="75%" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Soft Tropical Midday Sun Bloom on Horizon */}
          <ellipse cx="800" cy="310" rx="520" ry="150" fill="url(#tropical-sun-bloom)" />

          {/* Gentle Animated Ocean Wave Highlights & Shoreline Foam Shimmer */}
          <g className="anim-beach-wave">
            <path
              d="M 240,422 Q 520,434 800,432 Q 1080,434 1360,420"
              fill="none"
              stroke="url(#shoreline-foam-glint)"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M 310,442 Q 560,454 800,452 Q 1040,454 1290,440"
              fill="none"
              stroke="url(#shoreline-foam-glint)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>

          {/* Twinkling Sunlight Reflections Across Turquoise Water */}
          <g fill="#ffffff">
            <circle cx="745" cy="374" r="3.2" className="anim-beach-sparkle-1" />
            <circle cx="788" cy="386" r="4.0" className="anim-beach-sparkle-2" />
            <circle cx="826" cy="378" r="3.4" className="anim-beach-sparkle-3" />
            <circle cx="685" cy="396" r="2.8" className="anim-beach-sparkle-2" />
            <circle cx="872" cy="394" r="3.0" className="anim-beach-sparkle-1" />
            <circle cx="764" cy="408" r="3.6" className="anim-beach-sparkle-3" />
            <circle cx="814" cy="412" r="3.2" className="anim-beach-sparkle-1" />
            <circle cx="590" cy="388" r="2.6" className="anim-beach-sparkle-3" />
            <circle cx="965" cy="385" r="2.6" className="anim-beach-sparkle-2" />
          </g>
        </svg>
      </div>

      {/* FOREGROUND GAME CONTENT */}
      <div className="relative z-30 flex flex-col justify-between h-full max-h-[100dvh] p-1 sm:p-3 overflow-hidden">
        {children}
      </div>
    </div>
  );
};
