import React, { useEffect, useRef, useState } from 'react';
import {
  SumoFighterKey,
  FIGHTER_DISPLAY_NAMES,
  renderSumo3DSnapshotAsync,
  getCachedFighterSnapshot,
} from './Sumo3DCharacter';
import type { FightingAttackEvent, ArenaTeamMember } from './FightingArena3D';

export interface FightingArena2DFallbackProps {
  leftKey: SumoFighterKey;
  rightKey: SumoFighterKey;
  leftName?: string;
  rightName?: string;
  leftTeamMembers?: ArenaTeamMember[];
  rightTeamMembers?: ArenaTeamMember[];
  attackEvent?: FightingAttackEvent | null;
  leftStunned?: boolean;
  rightStunned?: boolean;
  leftFrozen?: boolean;
  rightFrozen?: boolean;
  leftShield?: boolean;
  rightShield?: boolean;
  roundWinnerSide?: 'left' | 'right' | null;
  winner?: string | null;
  compact?: boolean;
  mini?: boolean;
}

interface HitPopup2D {
  id: string;
  side: 'left' | 'right';
  text: string;
  sublabel?: string;
  comboTier: number;
  isKO: boolean;
}

interface ActiveStrike2D {
  id: number;
  attacker: 'left' | 'right';
  defender: 'left' | 'right';
  phase: 'dash' | 'impact' | 'return';
  isJump: boolean;
  isSuper: boolean;
  isKO: boolean;
  isGuarded: boolean;
  comboTier: number;
  slashVariant: number;
}

const FIGHTER_AVATAR_THEMES: Record<string, { bg: string; initials: string }> = {
  warrior_mouse: { bg: 'from-rose-500 to-orange-600', initials: 'WM' },
  fighter: { bg: 'from-amber-500 to-yellow-600', initials: 'FG' },
  ronaldo: { bg: 'from-emerald-500 to-teal-600', initials: 'CR' },
  messi: { bg: 'from-sky-500 to-blue-600', initials: 'LM' },
  mia: { bg: 'from-pink-500 to-fuchsia-600', initials: 'MA' },
  mike: { bg: 'from-indigo-500 to-blue-700', initials: 'MK' },
  annie: { bg: 'from-violet-500 to-purple-600', initials: 'AN' },
  finn: { bg: 'from-cyan-500 to-sky-600', initials: 'FN' },
  shrimpken: { bg: 'from-orange-500 to-red-600', initials: 'SK' },
  hamster_english: { bg: 'from-amber-400 to-orange-500', initials: 'HE' },
  cyber_bot: { bg: 'from-cyan-600 to-blue-800', initials: 'CM' },
  shadow_ninja: { bg: 'from-slate-700 to-slate-950', initials: 'SN' },
  dragon_knight: { bg: 'from-red-600 to-rose-900', initials: 'DK' },
};

function SlashEffects2D({ strike }: { strike: ActiveStrike2D }) {
  const isFromLeft = strike.attacker === 'left';
  const dirFlip = isFromLeft ? '' : '-scale-x-100';

  // Colors scale cleanly with combo tier & attacker side
  const primaryColor =
    strike.isKO
      ? '#ef4444'
      : strike.comboTier >= 3
        ? '#22d3ee'
        : strike.comboTier === 2
          ? '#facc15'
          : isFromLeft
            ? '#38bdf8'
            : '#fb7185';
  const secondaryColor =
    strike.isKO ? '#fde047' : strike.comboTier >= 3 ? '#facc15' : '#ffffff';

  const baseAngle = strike.slashVariant === 0 ? -18 : strike.slashVariant === 1 ? 14 : -4;
  const showDoubleSlash = strike.comboTier >= 2 || strike.isJump || strike.isSuper;
  const showTripleSlash = strike.comboTier >= 3 || strike.isKO || strike.isSuper;

  return (
    <div
      key={`slash_${strike.id}`}
      className={`absolute inset-0 z-40 pointer-events-none flex items-center justify-center overflow-visible ${dirFlip}`}
    >
      {/* Expanding Impact Shockwave Ring */}
      <div
        className="absolute w-20 h-20 sm:w-28 sm:h-28 rounded-full border-[4px] sm:border-[5px] animate-combat2d-ring"
        style={{
          borderColor: primaryColor,
        }}
      />

      {/* Primary Sweeping Crescent Blade Slash */}
      <svg
        viewBox="0 0 180 180"
        className="absolute w-32 h-32 sm:w-44 sm:h-44 overflow-visible animate-combat2d-slash"
        style={{ transformOrigin: '50% 50%' }}
      >
        <g transform={`rotate(${baseAngle} 90 90)`}>
          <path
            d="M 16 146 Q 94 22 164 36 Q 98 58 28 154 Z"
            fill={primaryColor}
            opacity="0.92"
          />
          <path
            d="M 24 142 Q 94 34 156 42 Q 100 58 34 148 Z"
            fill="#ffffff"
          />
          {/* Sharp impact spark lines */}
          <line x1="92" y1="68" x2="122" y2="28" stroke={secondaryColor} strokeWidth="4" strokeLinecap="round" />
          <line x1="110" y1="88" x2="162" y2="82" stroke={secondaryColor} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="78" y1="108" x2="42" y2="152" stroke={secondaryColor} strokeWidth="3" strokeLinecap="round" />
        </g>
      </svg>

      {/* Secondary Cross X-Slash for 2x Combos / Kicks / Supers */}
      {showDoubleSlash && (
        <svg
          viewBox="0 0 180 180"
          className="absolute w-32 h-32 sm:w-44 sm:h-44 overflow-visible animate-combat2d-slash-delay"
          style={{ transformOrigin: '50% 50%' }}
        >
          <g transform={`rotate(${baseAngle + 86} 90 90)`}>
            <path
              d="M 18 142 Q 96 24 162 40 Q 98 60 32 150 Z"
              fill={secondaryColor}
              opacity="0.9"
            />
            <path
              d="M 28 136 Q 94 38 150 48 Q 98 62 38 144 Z"
              fill="#ffffff"
            />
          </g>
        </svg>
      )}

      {/* Third Starburst Slash for Super Combo / K.O. */}
      {showTripleSlash && (
        <svg
          viewBox="0 0 180 180"
          className="absolute w-36 h-36 sm:w-48 sm:h-48 overflow-visible animate-combat2d-slash-delay-2"
          style={{ transformOrigin: '50% 50%' }}
        >
          <g transform={`rotate(${baseAngle - 42} 90 90)`}>
            <path
              d="M 10 92 Q 90 66 170 92 Q 90 100 10 92 Z"
              fill={strike.isKO ? '#fde047' : '#ffffff'}
              opacity="0.95"
            />
            <path
              d="M 90 12 L 100 80 L 168 90 L 100 100 L 90 168 L 80 100 L 12 90 L 80 80 Z"
              fill={primaryColor}
              opacity="0.45"
            />
          </g>
        </svg>
      )}
    </div>
  );
}

export const FightingArena2DFallback: React.FC<FightingArena2DFallbackProps> = ({
  leftKey,
  rightKey,
  leftName = 'Blue Fighter',
  rightName = 'Red Fighter',
  leftTeamMembers,
  rightTeamMembers,
  attackEvent = null,
  leftStunned = false,
  rightStunned = false,
  leftFrozen = false,
  rightFrozen = false,
  leftShield = false,
  rightShield = false,
  roundWinnerSide = null,
  winner = null,
  compact = false,
  mini = false,
}) => {
  const [leftImg, setLeftImg] = useState<string>(() => getCachedFighterSnapshot(leftKey, 'left'));
  const [rightImg, setRightImg] = useState<string>(() => getCachedFighterSnapshot(rightKey, 'right'));
  const [activeStrike, setActiveStrike] = useState<ActiveStrike2D | null>(null);
  const [stageShakeKey, setStageShakeKey] = useState<number>(0);
  const [popups, setPopups] = useState<HitPopup2D[]>([]);
  const lastEventIdRef = useRef<number>(-1);
  const slashVariantRef = useRef<number>(0);
  const strikeTimersRef = useRef<number[]>([]);
  const popupTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      strikeTimersRef.current.forEach((t) => window.clearTimeout(t));
      popupTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cachedL = getCachedFighterSnapshot(leftKey, 'left');
    if (cachedL) {
      setLeftImg(cachedL);
    } else {
      renderSumo3DSnapshotAsync(leftKey, 'left', 'library', { priority: 'low' })
        .then((url) => {
          if (!cancelled && url) setLeftImg(url);
        })
        .catch(() => {});
    }
    const cachedR = getCachedFighterSnapshot(rightKey, 'right');
    if (cachedR) {
      setRightImg(cachedR);
    } else {
      renderSumo3DSnapshotAsync(rightKey, 'right', 'library', { priority: 'low' })
        .then((url) => {
          if (!cancelled && url) setRightImg(url);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [leftKey, rightKey]);

  useEffect(() => {
    if (!attackEvent || attackEvent.id === lastEventIdRef.current) return;
    lastEventIdRef.current = attackEvent.id;

    // Clear previous strike motion timers so consecutive hits immediately dash cleanly
    strikeTimersRef.current.forEach((t) => window.clearTimeout(t));
    strikeTimersRef.current = [];

    const isLeftAttacker = attackEvent.attacker === 'left';
    const defenderSide: 'left' | 'right' = isLeftAttacker ? 'right' : 'left';
    const isKO = Boolean(attackEvent.isRoundKO || attackEvent.targetDefeated);
    const isSuper = Boolean(attackEvent.isRageArt || attackEvent.strikeStyle === 'super_combo');
    const isJump = attackEvent.strikeStyle === 'jump_kick' || isSuper;
    const comboCount = attackEvent.comboCount || 1;
    const comboTier = isKO ? 4 : isSuper || comboCount >= 3 ? 3 : comboCount === 2 ? 2 : 1;
    const slashVariant = slashVariantRef.current++ % 3;

    const strikeBase: Omit<ActiveStrike2D, 'phase'> = {
      id: attackEvent.id,
      attacker: attackEvent.attacker,
      defender: defenderSide,
      isJump,
      isSuper,
      isKO,
      isGuarded: Boolean(attackEvent.defenderGuarded),
      comboTier,
      slashVariant,
    };

    // Phase 1: Dash swiftly across the arena toward the opponent
    setActiveStrike({ ...strikeBase, phase: 'dash' });

    const impactDelay = 120;
    const impactHold = isKO || isSuper ? 440 : 280;
    const returnDuration = 210;

    // Phase 2: Contact! Unleash slash effects directly on the opponent + recoil + damage popup
    const tImpact = window.setTimeout(() => {
      setActiveStrike({ ...strikeBase, phase: 'impact' });
      setStageShakeKey(Date.now());

      const dmg = Math.max(1, Math.round(attackEvent.damage || 10));
      const popupId = `hit2d_${attackEvent.id}_${Date.now()}`;
      const nextPopup: HitPopup2D = {
        id: popupId,
        side: defenderSide,
        text: isKO ? 'K.O.!' : `-${dmg}`,
        sublabel: isKO
          ? 'KNOCKOUT!'
          : attackEvent.defenderGuarded
            ? 'GUARDED!'
            : comboCount >= 3 || isSuper
              ? `${Math.max(3, comboCount)}x SUPER!`
              : comboCount === 2
                ? '2x COMBO!'
                : undefined,
        comboTier,
        isKO,
      };
      setPopups((prev) => [...prev.slice(-2), nextPopup]);

      const tPopup = window.setTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== popupId));
      }, isKO ? 1200 : 760);
      popupTimersRef.current.push(tPopup);
    }, impactDelay);

    // Phase 3: Attacker springs back to home corner
    const tReturn = window.setTimeout(() => {
      setActiveStrike((curr) =>
        curr && curr.id === attackEvent.id ? { ...curr, phase: 'return' } : curr
      );
    }, impactDelay + impactHold);

    const tEnd = window.setTimeout(() => {
      setActiveStrike((curr) => (curr && curr.id === attackEvent.id ? null : curr));
    }, impactDelay + impactHold + returnDuration);

    strikeTimersRef.current = [tImpact, tReturn, tEnd];
  }, [attackEvent]);

  const leftWon = Boolean(
    roundWinnerSide === 'left' || (winner && (winner === 'Blue Team' || winner === leftName))
  );
  const rightWon = Boolean(
    roundWinnerSide === 'right' || (winner && (winner === 'Red Team' || winner === rightName))
  );

  const leftTheme = FIGHTER_AVATAR_THEMES[leftKey] || {
    bg: 'from-blue-500 to-indigo-700',
    initials: (FIGHTER_DISPLAY_NAMES[leftKey] || 'P1').slice(0, 2).toUpperCase(),
  };
  const rightTheme = FIGHTER_AVATAR_THEMES[rightKey] || {
    bg: 'from-rose-500 to-red-700',
    initials: (FIGHTER_DISPLAY_NAMES[rightKey] || 'P2').slice(0, 2).toUpperCase(),
  };

  const leftAttacking = activeStrike?.attacker === 'left';
  const rightAttacking = activeStrike?.attacker === 'right';
  const leftImpactHit = activeStrike?.defender === 'left' && activeStrike.phase === 'impact';
  const rightImpactHit = activeStrike?.defender === 'right' && activeStrike.phase === 'impact';
  const leftDashing = Boolean(
    leftAttacking && (activeStrike?.phase === 'dash' || activeStrike?.phase === 'impact')
  );
  const rightDashing = Boolean(
    rightAttacking && (activeStrike?.phase === 'dash' || activeStrike?.phase === 'impact')
  );

  const getLeftTransform = () => {
    if (leftWon) return 'translate3d(18%, -10%, 0) scale(1.08)';
    if (rightWon) return 'translate3d(-16%, 12%, 0) rotate(-68deg) scale(0.92)';
    if (leftAttacking && activeStrike?.phase === 'dash') {
      const yLift = activeStrike.isJump ? '-16%' : '-5%';
      return `translate3d(96%, ${yLift}, 0) scale(1.12) rotate(8deg)`;
    }
    if (leftAttacking && activeStrike?.phase === 'impact') {
      const yLift = activeStrike.isJump ? '-12%' : '-7%';
      return `translate3d(104%, ${yLift}, 0) scale(1.15) rotate(13deg)`;
    }
    if (leftImpactHit) {
      return 'translate3d(-24%, -6%, 0) rotate(-15deg) scale(0.96)';
    }
    if (leftStunned) return 'translate3d(-3%, 0, 0) rotate(-5deg)';
    return 'translate3d(0, 0, 0)';
  };

  const getRightTransform = () => {
    if (rightWon) return 'translate3d(-18%, -10%, 0) scale(1.08)';
    if (leftWon) return 'translate3d(16%, 12%, 0) rotate(68deg) scale(0.92)';
    if (rightAttacking && activeStrike?.phase === 'dash') {
      const yLift = activeStrike.isJump ? '-16%' : '-5%';
      return `translate3d(-96%, ${yLift}, 0) scale(1.12) rotate(-8deg)`;
    }
    if (rightAttacking && activeStrike?.phase === 'impact') {
      const yLift = activeStrike.isJump ? '-12%' : '-7%';
      return `translate3d(-104%, ${yLift}, 0) scale(1.15) rotate(-13deg)`;
    }
    if (rightImpactHit) {
      return 'translate3d(24%, -6%, 0) rotate(15deg) scale(0.96)';
    }
    if (rightStunned) return 'translate3d(3%, 0, 0) rotate(5deg)';
    return 'translate3d(0, 0, 0)';
  };

  return (
    <div
      className={`w-full max-w-[1440px] mx-auto relative flex items-center justify-center overflow-hidden z-10 select-none ${
        mini
          ? 'h-[135px] sm:h-[175px] md:h-[205px]'
          : compact
            ? 'h-full min-h-[100px] max-h-full sm:max-h-[325px]'
            : 'h-full min-h-[120px] max-h-full sm:max-h-[460px] lg:max-h-[535px]'
      }`}
    >
      {/* Lightweight 60fps CSS-Composited Dual Fighter Stage with Hit Shake */}
      <div
        key={stageShakeKey ? `stage_${stageShakeKey}` : 'stage_idle'}
        className={`w-full h-full max-w-[820px] mx-auto px-4 sm:px-10 flex items-end justify-between pb-3 sm:pb-6 relative ${
          activeStrike?.phase === 'impact' ? 'animate-combat2d-shake' : ''
        }`}
      >
        {/* Left Dash Speed-Streak Trail */}
        {leftDashing && (
          <div className="absolute left-[18%] bottom-[38%] w-[46%] h-14 sm:h-20 pointer-events-none z-15 flex flex-col justify-between origin-left animate-combat2d-trail">
            <div className="h-1.5 rounded-full bg-gradient-to-r from-transparent via-sky-300 to-white opacity-90" />
            <div className="h-2 rounded-full bg-gradient-to-r from-transparent via-cyan-400 to-white" />
            <div className="h-1 rounded-full bg-gradient-to-r from-transparent via-sky-200 to-white opacity-75" />
          </div>
        )}

        {/* Right Dash Speed-Streak Trail */}
        {rightDashing && (
          <div className="absolute right-[18%] bottom-[38%] w-[46%] h-14 sm:h-20 pointer-events-none z-15 flex flex-col justify-between origin-right animate-combat2d-trail">
            <div className="h-1.5 rounded-full bg-gradient-to-l from-transparent via-rose-300 to-white opacity-90" />
            <div className="h-2 rounded-full bg-gradient-to-l from-transparent via-rose-400 to-white" />
            <div className="h-1 rounded-full bg-gradient-to-l from-transparent via-amber-200 to-white opacity-75" />
          </div>
        )}

        {/* Left Fighter */}
        <div
          className={`relative flex flex-col items-center justify-end w-[44%] h-full will-change-transform ${
            leftDashing ? 'z-30' : 'z-10'
          }`}
          style={{
            transform: getLeftTransform(),
            transition:
              activeStrike && leftAttacking && activeStrike.phase === 'dash'
                ? 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)'
                : activeStrike && leftAttacking && activeStrike.phase === 'return'
                  ? 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1)'
                  : 'transform 110ms ease-out',
            opacity: rightWon ? 0.72 : 1,
          }}
        >
          {/* Grounded Contact Shadow */}
          <div className="absolute bottom-1 w-[74%] max-w-[140px] h-3.5 rounded-full bg-slate-950/45 pointer-events-none" />
          {/* Shield Ring */}
          {leftShield && !rightWon && (
            <div className="absolute inset-x-4 bottom-3 top-4 rounded-full border-4 border-cyan-300/80 bg-cyan-400/15 pointer-events-none" />
          )}
          {leftImg ? (
            <img
              src={leftImg}
              alt={leftName}
              referrerPolicy="no-referrer"
              className={`relative z-10 max-h-[92%] w-auto object-contain pointer-events-none ${
                leftFrozen ? 'brightness-125 saturate-50 hue-rotate-180' : ''
              } ${leftImpactHit ? 'brightness-150' : ''}`}
            />
          ) : (
            <div
              className={`relative z-10 w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br ${leftTheme.bg} border-4 border-white shadow-xl flex items-center justify-center text-white font-black text-2xl sm:text-4xl`}
            >
              {leftTheme.initials}
            </div>
          )}

          {/* Slash Effects Rendered Directly on Left Defender When Hit */}
          {leftImpactHit && activeStrike && <SlashEffects2D strike={activeStrike} />}
        </div>

        {/* Right Fighter */}
        <div
          className={`relative flex flex-col items-center justify-end w-[44%] h-full will-change-transform ${
            rightDashing ? 'z-30' : 'z-10'
          }`}
          style={{
            transform: getRightTransform(),
            transition:
              activeStrike && rightAttacking && activeStrike.phase === 'dash'
                ? 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)'
                : activeStrike && rightAttacking && activeStrike.phase === 'return'
                  ? 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1)'
                  : 'transform 110ms ease-out',
            opacity: leftWon ? 0.72 : 1,
          }}
        >
          {/* Grounded Contact Shadow */}
          <div className="absolute bottom-1 w-[74%] max-w-[140px] h-3.5 rounded-full bg-slate-950/45 pointer-events-none" />
          {/* Shield Ring */}
          {rightShield && !leftWon && (
            <div className="absolute inset-x-4 bottom-3 top-4 rounded-full border-4 border-cyan-300/80 bg-cyan-400/15 pointer-events-none" />
          )}
          {rightImg ? (
            <img
              src={rightImg}
              alt={rightName}
              referrerPolicy="no-referrer"
              className={`relative z-10 max-h-[92%] w-auto object-contain pointer-events-none -scale-x-100 ${
                rightFrozen ? 'brightness-125 saturate-50 hue-rotate-180' : ''
              } ${rightImpactHit ? 'brightness-150' : ''}`}
            />
          ) : (
            <div
              className={`relative z-10 w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br ${rightTheme.bg} border-4 border-white shadow-xl flex items-center justify-center text-white font-black text-2xl sm:text-4xl`}
            >
              {rightTheme.initials}
            </div>
          )}

          {/* Slash Effects Rendered Directly on Right Defender When Hit */}
          {rightImpactHit && activeStrike && <SlashEffects2D strike={activeStrike} />}
        </div>
      </div>

      {/* Status Badges */}
      {!winner && leftFrozen && !mini && (
        <div className="absolute bottom-2 left-[24%] -translate-x-1/2 z-30 pointer-events-none">
          <span className="px-2.5 py-0.5 rounded-lg bg-cyan-950/95 border border-cyan-300 text-cyan-100 font-black italic text-[11px] uppercase">
            FROZEN
          </span>
        </div>
      )}
      {!winner && rightFrozen && !mini && (
        <div className="absolute bottom-2 right-[24%] translate-x-1/2 z-30 pointer-events-none">
          <span className="px-2.5 py-0.5 rounded-lg bg-cyan-950/95 border border-cyan-300 text-cyan-100 font-black italic text-[11px] uppercase">
            FROZEN
          </span>
        </div>
      )}
      {!winner && leftStunned && !leftFrozen && !mini && (
        <div className="absolute bottom-2 left-[24%] -translate-x-1/2 z-30 pointer-events-none">
          <span className="px-2.5 py-0.5 rounded-lg bg-amber-950/95 border border-amber-300 text-amber-200 font-black italic text-[11px] uppercase">
            DIZZY!
          </span>
        </div>
      )}
      {!winner && rightStunned && !rightFrozen && !mini && (
        <div className="absolute bottom-2 right-[24%] translate-x-1/2 z-30 pointer-events-none">
          <span className="px-2.5 py-0.5 rounded-lg bg-amber-950/95 border border-amber-300 text-amber-200 font-black italic text-[11px] uppercase">
            DIZZY!
          </span>
        </div>
      )}

      {/* Squad Roster Strips */}
      {!mini && Array.isArray(leftTeamMembers) && leftTeamMembers.length > 1 && (
        <div className="absolute bottom-1.5 left-2 z-25 pointer-events-none flex flex-wrap items-center gap-1 max-w-[44%]">
          {leftTeamMembers.slice(0, 3).map((m) => (
            <span
              key={m.id}
              className="px-1.5 py-0.5 rounded bg-blue-950/90 border border-sky-400/80 text-white font-black text-[10px] truncate max-w-[80px]"
            >
              {m.name}
            </span>
          ))}
          {leftTeamMembers.length > 3 && (
            <span className="px-1.5 py-0.5 rounded bg-sky-500 text-slate-950 font-black text-[10px]">
              +{leftTeamMembers.length - 3}
            </span>
          )}
        </div>
      )}
      {!mini && Array.isArray(rightTeamMembers) && rightTeamMembers.length > 1 && (
        <div className="absolute bottom-1.5 right-2 z-25 pointer-events-none flex flex-wrap items-center justify-end gap-1 max-w-[44%]">
          {rightTeamMembers.slice(0, 3).map((m) => (
            <span
              key={m.id}
              className="px-1.5 py-0.5 rounded bg-red-950/90 border border-rose-400/80 text-white font-black text-[10px] truncate max-w-[80px]"
            >
              {m.name}
            </span>
          ))}
          {rightTeamMembers.length > 3 && (
            <span className="px-1.5 py-0.5 rounded bg-rose-400 text-slate-950 font-black text-[10px]">
              +{rightTeamMembers.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Floating Arcade Hit Popups */}
      {popups.map((popup) => (
        <div
          key={popup.id}
          className={`absolute z-40 pointer-events-none flex flex-col items-center ${
            popup.isKO
              ? 'top-[12%] left-1/2 -translate-x-1/2'
              : popup.side === 'left'
                ? 'top-[12%] left-[26%] -translate-x-1/2'
                : 'top-[12%] right-[26%] translate-x-1/2'
          }`}
        >
          <div
            className={`font-black italic tracking-tight tabular-nums leading-none drop-shadow-[0_3px_0_rgba(15,23,42,0.95)] ${
              popup.isKO
                ? 'text-5xl sm:text-7xl text-amber-300'
                : popup.comboTier >= 3
                  ? 'text-3xl sm:text-5xl text-cyan-300'
                  : popup.comboTier === 2
                    ? 'text-3xl sm:text-4xl text-amber-300'
                    : 'text-2xl sm:text-3xl text-white'
            }`}
          >
            {popup.text}
          </div>
          {popup.sublabel && (
            <span className="mt-0.5 px-2.5 py-0.5 rounded font-black text-[10px] uppercase tracking-wider bg-slate-950/90 text-amber-300 border border-amber-400/70 whitespace-nowrap">
              {popup.sublabel}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};
