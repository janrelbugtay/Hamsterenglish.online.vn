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
  const [leftLunge, setLeftLunge] = useState(false);
  const [rightLunge, setRightLunge] = useState(false);
  const [leftHit, setLeftHit] = useState(false);
  const [rightHit, setRightHit] = useState(false);
  const [impactSide, setImpactSide] = useState<'left' | 'right' | null>(null);
  const [popups, setPopups] = useState<HitPopup2D[]>([]);
  const lastEventIdRef = useRef<number>(-1);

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

    const isLeftAttacker = attackEvent.attacker === 'left';
    const defenderSide: 'left' | 'right' = isLeftAttacker ? 'right' : 'left';

    if (isLeftAttacker) {
      setLeftLunge(true);
      setRightHit(true);
    } else {
      setRightLunge(true);
      setLeftHit(true);
    }
    setImpactSide(defenderSide);

    const isKO = Boolean(attackEvent.isRoundKO || attackEvent.targetDefeated);
    const comboCount = attackEvent.comboCount || 1;
    const comboTier = isKO ? 4 : comboCount >= 3 ? 3 : comboCount === 2 ? 2 : 1;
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
          : comboCount >= 3
            ? `${comboCount}x SUPER!`
            : comboCount === 2
              ? '2x COMBO!'
              : undefined,
      comboTier,
      isKO,
    };

    setPopups((prev) => [...prev.slice(-2), nextPopup]);

    const t1 = window.setTimeout(() => {
      setLeftLunge(false);
      setRightLunge(false);
      setLeftHit(false);
      setRightHit(false);
      setImpactSide(null);
    }, 260);
    const t2 = window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== popupId));
    }, isKO ? 1200 : 720);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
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
      {/* Lightweight 60fps CSS-Composited Dual Fighter Stage */}
      <div className="w-full h-full max-w-[820px] mx-auto px-4 sm:px-10 flex items-end justify-between pb-3 sm:pb-6 relative">
        {/* Left Fighter */}
        <div
          className="relative flex flex-col items-center justify-end w-[44%] h-full transition-transform duration-150 ease-out will-change-transform"
          style={{
            transform: leftWon
              ? 'translate3d(14%, -10%, 0) scale(1.08)'
              : rightWon
                ? 'translate3d(-16%, 12%, 0) rotate(-68deg) scale(0.92)'
                : leftLunge
                  ? 'translate3d(26%, -4%, 0) scale(1.06)'
                  : leftHit
                    ? 'translate3d(-10%, -2%, 0) rotate(-10deg)'
                    : leftStunned
                      ? 'translate3d(-3%, 0, 0) rotate(-5deg)'
                      : 'translate3d(0, 0, 0)',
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
              } ${leftHit ? 'brightness-150' : ''}`}
            />
          ) : (
            <div
              className={`relative z-10 w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br ${leftTheme.bg} border-4 border-white shadow-xl flex items-center justify-center text-white font-black text-2xl sm:text-4xl`}
            >
              {leftTheme.initials}
            </div>
          )}
        </div>

        {/* Center Impact Flash */}
        {impactSide && (
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none w-20 h-20 sm:w-28 sm:h-28 rounded-full bg-gradient-to-r from-amber-300 via-white to-orange-400 opacity-85 scale-110 transition-transform duration-150"
          />
        )}

        {/* Right Fighter */}
        <div
          className="relative flex flex-col items-center justify-end w-[44%] h-full transition-transform duration-150 ease-out will-change-transform"
          style={{
            transform: rightWon
              ? 'translate3d(-14%, -10%, 0) scale(1.08)'
              : leftWon
                ? 'translate3d(16%, 12%, 0) rotate(68deg) scale(0.92)'
                : rightLunge
                  ? 'translate3d(-26%, -4%, 0) scale(1.06)'
                  : rightHit
                    ? 'translate3d(10%, -2%, 0) rotate(10deg)'
                    : rightStunned
                      ? 'translate3d(3%, 0, 0) rotate(5deg)'
                      : 'translate3d(0, 0, 0)',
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
              } ${rightHit ? 'brightness-150' : ''}`}
            />
          ) : (
            <div
              className={`relative z-10 w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-br ${rightTheme.bg} border-4 border-white shadow-xl flex items-center justify-center text-white font-black text-2xl sm:text-4xl`}
            >
              {rightTheme.initials}
            </div>
          )}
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
