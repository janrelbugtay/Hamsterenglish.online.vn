import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useTransform,
  useVelocity,
} from 'motion/react';
import { Check, Heart, Loader2, Search, X } from 'lucide-react';

export const LISTENUP_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 30,
  mass: 0.72,
};

export const LISTENUP_SNAPPY = {
  type: 'spring' as const,
  stiffness: 560,
  damping: 32,
  mass: 0.6,
};

export const LISTENUP_SOFT = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 28,
  mass: 0.85,
};

/**
 * 1. MAGNETIC BUTTON
 * Subtly attracts toward the pointer when hovered, with crisp spring rebound on release/leave.
 */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  children: React.ReactNode;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 0.24,
  className = '',
  children,
  disabled,
  onClick,
  ...rest
}) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 360, damping: 22, mass: 0.55 });
  const y = useSpring(rawY, { stiffness: 360, damping: 22, mass: 0.55 });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const maxShift = 10;
    rawX.set(Math.max(-maxShift, Math.min(maxShift, dx * strength)));
    rawY.set(Math.max(-maxShift, Math.min(maxShift, dy * strength)));
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={rest.type || 'button'}
      disabled={disabled}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ x, y }}
      whileHover={disabled ? undefined : { scale: 1.035 }}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      transition={LISTENUP_SNAPPY}
      className={className}
      title={rest.title}
      aria-label={rest['aria-label']}
    >
      {children}
    </motion.button>
  );
};

/**
 * 2. VELOCITY TILT CARD
 * Tilts smoothly in 3D according to pointer position AND cursor velocity,
 * with a subtle specular highlight sweep across the card surface.
 */
interface VelocityTiltCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  active?: boolean;
  maxTilt?: number;
  asButton?: boolean;
  title?: string;
}

export const VelocityTiltCard: React.FC<VelocityTiltCardProps> = ({
  children,
  className = '',
  onClick,
  active = false,
  maxTilt = 8,
  asButton = true,
  title,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const [hovered, setHovered] = useState(false);

  const velX = useVelocity(pointerX);
  const velY = useVelocity(pointerY);

  const rawRotateY = useTransform([pointerX, velX], ([px, vx]: number[]) => {
    const posTilt = px * maxTilt;
    const velBoost = Math.max(-4, Math.min(4, vx * 0.0025));
    return Math.max(-maxTilt - 3, Math.min(maxTilt + 3, posTilt + velBoost));
  });
  const rawRotateX = useTransform([pointerY, velY], ([py, vy]: number[]) => {
    const posTilt = -py * maxTilt;
    const velBoost = Math.max(-4, Math.min(4, -vy * 0.0025));
    return Math.max(-maxTilt - 3, Math.min(maxTilt + 3, posTilt + velBoost));
  });

  const rotateX = useSpring(rawRotateX, { stiffness: 320, damping: 24, mass: 0.65 });
  const rotateY = useSpring(rawRotateY, { stiffness: 320, damping: 24, mass: 0.65 });
  const sheenBg = useTransform(
    [glareX, glareY],
    ([gx, gy]: number[]) =>
      `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0) 64%)`
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerX.set(Math.max(-1, Math.min(1, nx)));
    pointerY.set(Math.max(-1, Math.min(1, ny)));
    glareX.set(((e.clientX - rect.left) / rect.width) * 100);
    glareY.set(((e.clientY - rect.top) / rect.height) * 100);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div style={{ perspective: 900 }} className="w-full">
      <motion.div
        ref={ref}
        role={asButton ? 'button' : undefined}
        tabIndex={asButton ? 0 : undefined}
        title={title}
        onClick={onClick}
        onKeyDown={
          asButton
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick?.();
                }
              }
            : undefined
        }
        onMouseEnter={() => setHovered(true)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        whileTap={asButton ? { scale: 0.965 } : undefined}
        animate={{ scale: active ? 1.015 : 1 }}
        transition={LISTENUP_SPRING}
        className={`relative overflow-hidden ${className}`}
      >
        {children}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{ background: sheenBg }}
          animate={{ opacity: hovered ? 1 : 0 }}
          transition={{ duration: 0.18 }}
        />
      </motion.div>
    </div>
  );
};

/**
 * 3. TOGGLE SQUASH BUTTON
 * Briefly squashes and stretches elastically whenever toggled ON or OFF.
 */
interface SquashToggleButtonProps {
  active: boolean;
  onClick: () => void;
  className?: string;
  title?: string;
  children: React.ReactNode;
}

export const SquashToggleButton: React.FC<SquashToggleButtonProps> = ({
  active,
  onClick,
  className = '',
  title,
  children,
}) => {
  const [pulseCount, setPulseCount] = useState(0);

  return (
    <motion.button
      type="button"
      title={title}
      onClick={() => {
        setPulseCount((c) => c + 1);
        onClick();
      }}
      key={undefined}
      animate={
        pulseCount > 0
          ? {
              scaleX: [1, 1.13, 0.93, 1.03, 1],
              scaleY: [1, 0.87, 1.08, 0.98, 1],
            }
          : { scaleX: 1, scaleY: 1 }
      }
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
      className={className}
      data-active={active ? 'true' : 'false'}
    >
      {children}
    </motion.button>
  );
};

/**
 * 4. HOLD TO CONFIRM BUTTON
 * Press and hold to fill a circular SVG progress ring before confirming destructive actions
 * like resetting team scores. Quick tap displays a brief helper bubble.
 */
interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  holdDurationMs?: number;
  className?: string;
  title?: string;
  hintText?: string;
  children: React.ReactNode;
}

export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  holdDurationMs = 700,
  className = '',
  title = 'Hold to confirm',
  hintText = 'Hold to reset',
  children,
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmedFlash, setConfirmedFlash] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const didConfirmRef = useRef<boolean>(false);
  const hintTimerRef = useRef<number | null>(null);

  const clearHold = useCallback((showTapHint = false) => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
    if (showTapHint && !didConfirmRef.current) {
      setShowHint(true);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = window.setTimeout(() => setShowHint(false), 1400);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, []);

  const startHold = () => {
    didConfirmRef.current = false;
    setShowHint(false);
    setHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const pct = Math.min(1, elapsed / holdDurationMs);
      setProgress(pct);
      if (pct >= 1) {
        didConfirmRef.current = true;
        clearHold(false);
        setConfirmedFlash(true);
        onConfirm();
        window.setTimeout(() => setConfirmedFlash(false), 750);
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="relative inline-flex items-center justify-center">
      <motion.button
        type="button"
        title={title}
        onPointerDown={(e) => {
          e.preventDefault();
          startHold();
        }}
        onPointerUp={() => clearHold(true)}
        onPointerLeave={() => {
          if (holding) clearHold(false);
        }}
        onPointerCancel={() => clearHold(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!holding) startHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            clearHold(true);
          }
        }}
        animate={
          confirmedFlash
            ? { scale: [1, 1.18, 0.95, 1] }
            : holding
              ? { scale: 0.92 }
              : { scale: 1 }
        }
        transition={
          confirmedFlash
            ? { type: 'tween', duration: 0.42, ease: [0.22, 1, 0.36, 1] }
            : LISTENUP_SNAPPY
        }
        className={`relative select-none touch-none ${className}`}
      >
        {/* Circular progress halo */}
        <svg
          className="pointer-events-none absolute -inset-[3px] w-[calc(100%+6px)] h-[calc(100%+6px)] -rotate-90"
          viewBox="0 0 38 38"
        >
          <circle
            cx="19"
            cy="19"
            r={radius}
            fill="none"
            stroke="rgba(251, 191, 36, 0.22)"
            strokeWidth="3"
            opacity={holding ? 1 : 0}
          />
          <circle
            cx="19"
            cy="19"
            r={radius}
            fill="none"
            stroke={confirmedFlash ? '#10b981' : '#f59e0b'}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={confirmedFlash ? 0 : strokeDashoffset}
            opacity={holding || confirmedFlash ? 1 : 0}
          />
        </svg>

        <AnimatePresence mode="wait" initial={false}>
          {confirmedFlash ? (
            <motion.span
              key="done"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.4, opacity: 0 }}
              transition={LISTENUP_SNAPPY}
              className="flex items-center justify-center text-emerald-300"
            >
              <Check size={16} strokeWidth={3.2} />
            </motion.span>
          ) : (
            <motion.span
              key="icon"
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              className="flex items-center justify-center"
            >
              {children}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {(showHint || holding) && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.92 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none absolute -top-9 right-0 whitespace-nowrap rounded-lg bg-[#0f295c] text-white text-[11px] font-black px-2.5 py-1 shadow-lg z-40"
          >
            {holding ? 'Keep holding...' : hintText}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/**
 * 5. BUTTON TO PROGRESS (MORPHING CTA)
 * Smoothly morphs between idle, loading/progress, and success states with magnetic feel.
 */
interface MorphActionButtonProps {
  status: 'idle' | 'loading' | 'success';
  idleContent: React.ReactNode;
  loadingLabel?: string;
  successLabel?: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

export const MorphActionButton: React.FC<MorphActionButtonProps> = ({
  status,
  idleContent,
  loadingLabel = 'Working...',
  successLabel = 'Ready!',
  onClick,
  disabled,
  className = '',
}) => {
  return (
    <MagneticButton
      disabled={disabled || status === 'loading'}
      onClick={onClick}
      className={`relative overflow-hidden ${className}`}
    >
      {/* Subtle sheen sweep on idle */}
      {status === 'idle' && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]"
          animate={{ x: ['-120%', '420%'] }}
          transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 2.4, ease: 'easeInOut' }}
        />
      )}

      {/* Animated progress bar fill while loading */}
      {status === 'loading' && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-white/15 origin-left"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 0.92 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        />
      )}

      <AnimatePresence mode="wait" initial={false}>
        {status === 'loading' ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, y: 10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.92 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex items-center justify-center gap-2"
          >
            <Loader2 size={19} className="animate-spin shrink-0" />
            <span>{loadingLabel}</span>
          </motion.span>
        ) : status === 'success' ? (
          <motion.span
            key="success"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={LISTENUP_SNAPPY}
            className="relative z-10 flex items-center justify-center gap-2 text-emerald-200"
          >
            <Check size={20} strokeWidth={3.2} className="shrink-0" />
            <span>{successLabel}</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 flex items-center justify-center gap-2.5"
          >
            {idleContent}
          </motion.span>
        )}
      </AnimatePresence>
    </MagneticButton>
  );
};

/**
 * 6. LIQUID HEART BUTTON
 * Morphs, squishes, flows like liquid, and bursts droplets when favouriting a listening clip.
 */
interface LiquidHeartButtonProps {
  liked: boolean;
  onToggle: () => void;
  size?: number;
  className?: string;
  title?: string;
}

const HEART_PARTICLES = [
  { angle: -65, dist: 16 },
  { angle: -25, dist: 19 },
  { angle: 25, dist: 18 },
  { angle: 65, dist: 16 },
  { angle: 145, dist: 15 },
  { angle: -145, dist: 15 },
];

export const LiquidHeartButton: React.FC<LiquidHeartButtonProps> = ({
  liked,
  onToggle,
  size = 16,
  className = '',
  title = 'Save favorite clip',
}) => {
  const [burstKey, setBurstKey] = useState(0);

  return (
    <motion.button
      type="button"
      title={title}
      aria-pressed={liked}
      onClick={(e) => {
        e.stopPropagation();
        if (!liked) setBurstKey((k) => k + 1);
        onToggle();
      }}
      whileTap={{ scale: 0.82 }}
      className={`relative flex items-center justify-center cursor-pointer ${className}`}
    >
      {/* Liquid ripple ring */}
      <AnimatePresence>
        {liked && burstKey > 0 && (
          <motion.span
            key={`ring-${burstKey}`}
            aria-hidden="true"
            initial={{ scale: 0.35, opacity: 0.85 }}
            animate={{ scale: 1.9, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-rose-400"
          />
        )}
      </AnimatePresence>

      {/* Droplet sparks */}
      {liked &&
        burstKey > 0 &&
        HEART_PARTICLES.map((p, i) => {
          const rad = (p.angle * Math.PI) / 180;
          return (
            <motion.span
              key={`drop-${burstKey}-${i}`}
              aria-hidden="true"
              initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
              animate={{
                x: Math.cos(rad) * p.dist,
                y: Math.sin(rad) * p.dist,
                scale: [0, 1.15, 0],
                opacity: [1, 1, 0],
              }}
              transition={{ duration: 0.46, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-rose-500"
            />
          );
        })}

      {/* Morphing liquid heart */}
      <motion.span
        animate={
          liked
            ? {
                scaleX: [1, 1.34, 0.82, 1.14, 0.96, 1],
                scaleY: [1, 0.74, 1.28, 0.92, 1.04, 1],
              }
            : {
                scaleX: [1, 0.86, 1.05, 1],
                scaleY: [1, 1.12, 0.96, 1],
              }
        }
        transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
        className="flex items-center justify-center"
      >
        <Heart
          size={size}
          strokeWidth={2.4}
          className={
            liked
              ? 'fill-rose-500 text-rose-500 drop-shadow-[0_2px_6px_rgba(244,63,94,0.45)]'
              : 'text-slate-400 hover:text-rose-400 transition-colors'
          }
        />
      </motion.span>
    </motion.button>
  );
};

/**
 * 7. EXPANDABLE SEARCH BAR (Search Expand)
 * Compact search icon/pill that smoothly expands into a full interactive input when tapped.
 */
interface ExpandableSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export const ExpandableSearchBar: React.FC<ExpandableSearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search topic, part, or sentence...',
}) => {
  const [expanded, setExpanded] = useState(Boolean(value));
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (expanded) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [expanded]);

  const isOpen = expanded || value.length > 0;

  return (
    <motion.div
      layout
      transition={LISTENUP_SPRING}
      className={`relative flex items-center rounded-xl border-2 bg-white overflow-hidden transition-colors ${
        isOpen
          ? 'flex-1 min-w-[210px] border-sky-500 shadow-[0_0_0_3px_rgba(14,165,233,0.14)]'
          : 'w-[126px] border-sky-200 hover:border-sky-400 cursor-pointer'
      }`}
      onClick={() => {
        if (!isOpen) setExpanded(true);
      }}
    >
      <motion.span
        layout="position"
        className="pl-3 pr-2 py-2 flex items-center justify-center text-sky-600 shrink-0"
      >
        <Search size={15} strokeWidth={2.6} />
      </motion.span>

      {isOpen ? (
        <>
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              if (!value.trim()) setExpanded(false);
            }}
            placeholder={placeholder}
            className="w-full py-2 pr-2 bg-transparent font-bold text-sm text-[#0f295c] placeholder:text-slate-400 outline-none"
          />
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setExpanded(false);
            }}
            className="mr-2 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
            title="Clear search"
          >
            <X size={13} strokeWidth={2.8} />
          </motion.button>
        </>
      ) : (
        <span className="pr-3 py-2 font-black text-xs text-slate-600 whitespace-nowrap select-none">
          Search...
        </span>
      )}
    </motion.div>
  );
};

/**
 * 8. ROLLING ODOMETER NUMBER (Bonus Signature Transition)
 * Smoothly rolls numbers vertically when scores, timers, or clip indices change.
 */
interface RollingNumberProps {
  value: number | string;
  className?: string;
}

export const RollingNumber: React.FC<RollingNumberProps> = ({ value, className = '' }) => {
  return (
    <span className={`inline-flex overflow-hidden relative align-bottom ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={String(value)}
          initial={{ y: '65%', opacity: 0, filter: 'blur(2px)' }}
          animate={{ y: '0%', opacity: 1, filter: 'blur(0px)' }}
          exit={{ y: '-65%', opacity: 0, filter: 'blur(2px)' }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="inline-block tabular-nums"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/**
 * 9. LIVE SOUNDWAVE EQUALIZER + SKELETON HANDOFF
 * Smoothly morphs from shimmering audio skeleton bars into live reactive soundwave bars.
 */
interface LiveSoundwaveBarsProps {
  state: 'idle' | 'loading' | 'playing';
  barCount?: number;
  className?: string;
}

export const LiveSoundwaveBars: React.FC<LiveSoundwaveBarsProps> = ({
  state,
  barCount = 5,
  className = '',
}) => {
  const heights = [
    [0.35, 0.95, 0.45, 0.85, 0.35],
    [0.55, 0.35, 1.0, 0.4, 0.55],
    [0.4, 0.88, 0.35, 0.96, 0.4],
    [0.65, 0.42, 0.92, 0.3, 0.65],
    [0.32, 0.78, 0.52, 0.9, 0.32],
  ];

  return (
    <div className={`inline-flex items-center gap-[3px] h-5 ${className}`} aria-hidden="true">
      {Array.from({ length: barCount }).map((_, idx) => (
        <motion.span
          key={idx}
          className={`w-[3px] rounded-full origin-center ${
            state === 'loading'
              ? 'bg-sky-400/75'
              : state === 'playing'
                ? 'bg-[#1062e6]'
                : 'bg-sky-300/60'
          }`}
          style={{ height: '100%' }}
          animate={
            state === 'playing'
              ? { scaleY: heights[idx % heights.length] }
              : state === 'loading'
                ? { scaleY: [0.25, 0.6, 0.25], opacity: [0.4, 1, 0.4] }
                : { scaleY: 0.26, opacity: 0.65 }
          }
          transition={
            state === 'playing'
              ? {
                  duration: 0.85 + (idx % 3) * 0.14,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: idx * 0.08,
                }
              : state === 'loading'
                ? {
                    duration: 0.9,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: idx * 0.1,
                  }
                : { duration: 0.2 }
          }
        />
      ))}
    </div>
  );
};
