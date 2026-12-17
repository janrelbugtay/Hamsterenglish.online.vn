import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  Pause,
  Play,
  Plus,
  Volume2,
  VolumeX,
  Sparkles,
  Image as ImageIcon,
  Type,
  Layers,
  ChevronDown,
  Check,
  Flag,
} from 'lucide-react';
import { WhatsMissingDisplayMode, WhatsMissingPhase } from './types';

const REMEMBER_TIME_OPTIONS = [10, 20, 30, 40, 50, 60] as const;

const DISPLAY_MODE_OPTIONS: Array<{
  id: WhatsMissingDisplayMode;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'words', label: 'Words', icon: <Type className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} /> },
  {
    id: 'pictures',
    label: 'Pictures',
    icon: <ImageIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />,
  },
  { id: 'both', label: 'Both', icon: <Layers className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} /> },
];

interface RoundTimerBarProps {
  roundNum: number;
  totalRounds: number;
  phase: WhatsMissingPhase;
  memorizeSeconds: number;
  remainingMs: number;
  remainingSecondsCeil: number;
  isTimerPaused: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  displayMode: WhatsMissingDisplayMode;
  onTogglePausePlay: () => void;
  onScrubRemainingMs: (nextMs: number) => void;
  onSelectRememberTime: (seconds: number) => void;
  onToggleSoundMute: () => void;
  onChangeDisplayMode: (mode: WhatsMissingDisplayMode) => void;
  onEndGame: () => void;
}

export function RoundTimerBar({
  roundNum,
  totalRounds,
  phase,
  memorizeSeconds,
  remainingMs,
  remainingSecondsCeil,
  isTimerPaused,
  soundEnabled,
  soundVolume,
  displayMode,
  onTogglePausePlay,
  onScrubRemainingMs,
  onSelectRememberTime,
  onToggleSoundMute,
  onChangeDisplayMode,
  onEndGame,
}: RoundTimerBarProps) {
  const [showTimePopup, setShowTimePopup] = useState(false);
  const [showDisplayPopup, setShowDisplayPopup] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [timeBurstLabel, setTimeBurstLabel] = useState<string | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const displayPopupRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const burstTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setShowTimePopup(false);
      }
      if (displayPopupRef.current && !displayPopupRef.current.contains(e.target as Node)) {
        setShowDisplayPopup(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (burstTimeoutRef.current !== null) {
        window.clearTimeout(burstTimeoutRef.current);
      }
    };
  }, []);

  const totalMs = Math.max(1000, memorizeSeconds * 1000);
  const clampedMs = phase === 'MEMORIZE' ? Math.max(0, Math.min(totalMs, remainingMs)) : 0;
  const clampedRatio = Math.max(0, Math.min(1, clampedMs / totalMs));
  const progressPct = clampedRatio * 100;
  const thumbPosExpr = `calc(14px + (100% - 28px) * ${clampedRatio})`;

  const scrubFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const usableWidth = Math.max(1, rect.width - 28);
    const ratio = Math.max(0, Math.min(1, (clientX - (rect.left + 14)) / usableWidth));
    onScrubRemainingMs(Math.round(ratio * totalMs));
  };

  const isMemorizePhase = phase === 'MEMORIZE';
  const isRunning = isMemorizePhase && !isTimerPaused && clampedMs > 0;
  const isUrgent = isRunning && remainingSecondsCeil <= 3;
  const isWarning = isRunning && !isUrgent && progressPct <= 45;
  const isAudioOn = soundEnabled && soundVolume > 0;

  const glowColor = isUrgent
    ? 'rgba(255,46,99,0.9)'
    : isWarning
    ? 'rgba(255,153,0,0.85)'
    : 'rgba(84,191,255,0.85)';

  const lineFillGradient = isUrgent
    ? 'from-[#FF2E63] via-[#FF5E7E] to-[#FFB703]'
    : isWarning
    ? 'from-[#FF7A00] via-[#FFB000] to-[#FFE359]'
    : 'from-[#087BFF] via-[#38BDF8] to-[#FFC400]';

  const currentDisplayOption =
    DISPLAY_MODE_OPTIONS.find((opt) => opt.id === displayMode) || DISPLAY_MODE_OPTIONS[2];

  const handlePickTime = (sec: number) => {
    onSelectRememberTime(sec);
    setShowTimePopup(false);
    setTimeBurstLabel(`${sec}s!`);
    if (burstTimeoutRef.current !== null) {
      window.clearTimeout(burstTimeoutRef.current);
    }
    burstTimeoutRef.current = window.setTimeout(() => {
      setTimeBurstLabel(null);
      burstTimeoutRef.current = null;
    }, 1100);
  };

  return (
    <div className="relative z-40 w-full max-w-[1380px] mx-auto px-3 sm:px-5 shrink-0">
      <div
        className={`w-full rounded-full bg-[#0D1345]/94 border-2 px-4 sm:px-6 py-2.5 sm:py-3 shadow-[0_12px_32px_rgba(12,10,48,0.6)] flex items-center justify-between gap-3 sm:gap-4 transition-colors duration-200 ${
          isUrgent
            ? 'border-[#FF4D6D]/90 shadow-[0_0_28px_rgba(255,46,99,0.42)]'
            : 'border-[#6E7BFF]/50'
        }`}
      >
        {/* Left: Bigger Round Indicator */}
        <div className="flex items-center shrink-0">
          <span className="font-['Fredoka',sans-serif] text-base sm:text-lg lg:text-xl font-bold text-[#FFE359] whitespace-nowrap">
            Round{' '}
            <span className="tabular-nums text-white">
              {roundNum} / {totalRounds}
            </span>
          </span>
        </div>

        {/* Play / Pause Button (Controls both Timer Countdown & Timer Music) */}
        <motion.button
          type="button"
          onClick={onTogglePausePlay}
          whileHover={{ scale: 1.07 }}
          whileTap={{ scale: 0.93 }}
          aria-label={isRunning ? 'Pause timer and music' : 'Play timer and music'}
          title={
            isRunning
              ? 'Pause timer & music'
              : isMemorizePhase && isTimerPaused
              ? 'Resume timer & music'
              : 'Play timer & music'
          }
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 flex items-center justify-center cursor-pointer transition shadow-md shrink-0 ${
            isRunning
              ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] border-white text-[#101B58] shadow-[0_0_16px_rgba(255,196,0,0.7)]'
              : 'bg-[#10B981] hover:bg-[#34D399] border-white text-[#06281E] shadow-[0_0_16px_rgba(16,185,129,0.65)]'
          }`}
        >
          {isRunning ? (
            <Pause className="w-5 h-5 fill-current" strokeWidth={2.8} />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" strokeWidth={2.8} />
          )}
        </motion.button>

        {/* Center: Continuous Glowing Line Timer Slider (Line Fill Always Locked 1:1 to Dot Center) */}
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Memorize timer slider"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalMs / 1000)}
          aria-valuenow={remainingSecondsCeil}
          title="Drag or click to adjust remember time"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            scrubFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!isDragging) return;
            scrubFromClientX(e.clientX);
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            setIsDragging(false);
          }}
          onPointerCancel={() => setIsDragging(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              onScrubRemainingMs(clampedMs - 1000);
            } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault();
              onScrubRemainingMs(clampedMs + 1000);
            }
          }}
          className="relative flex-1 min-w-[160px] h-10 sm:h-11 flex items-center cursor-pointer touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC400] rounded-full"
        >
          {/* Recessed Horizontal Line Track */}
          <div className="relative w-full h-4 sm:h-5 rounded-full bg-[#060926] border border-[#54BFFF]/30 shadow-[inset_0_2px_8px_rgba(0,0,0,0.75)] overflow-hidden">
            {/* Subtle Unfilled Horizontal Guide Line */}
            <div className="pointer-events-none absolute inset-x-3.5 top-1/2 -translate-y-1/2 h-[2px] rounded-full bg-white/15" />

            {/* Continuous Glowing Progress Line Fill — Zero CSS width transition lag so it tracks the dot at 60fps */}
            {clampedRatio > 0 && (
              <div
                className={`relative h-full rounded-l-full bg-gradient-to-r ${lineFillGradient} overflow-hidden`}
                style={{
                  width: clampedRatio >= 0.999 ? '100%' : thumbPosExpr,
                  boxShadow: `0 0 18px ${glowColor}`,
                }}
              >
                {/* Top Specular Neon Highlight Line */}
                <div className="pointer-events-none absolute inset-x-1 top-[2px] h-[3px] rounded-full bg-white/50" />

                {/* Animated Luminous Sweep Flowing Along the Line */}
                {isRunning && progressPct > 2 && (
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/65 to-transparent wm-timer-line-sweep" />
                )}
              </div>
            )}
          </div>

          {/* Glowing Interactive Slider Thumb Locked to Exact Tip of Line Fill */}
          <div
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full border-[3px] border-white flex items-center justify-center shadow-xl z-10 transition-transform duration-100 ${
              isDragging ? 'scale-115' : isUrgent ? 'scale-110' : 'scale-100'
            } ${
              isUrgent
                ? 'bg-[#FF2E63]'
                : isRunning
                ? 'bg-[#FFC400]'
                : isTimerPaused && isMemorizePhase
                ? 'bg-[#10B981]'
                : 'bg-[#54BFFF]'
            }`}
            style={{
              left: thumbPosExpr,
              boxShadow: `0 0 18px ${glowColor}`,
            }}
          >
            <span className="w-2 h-2 rounded-full bg-white" />
          </div>
        </div>

        {/* Right Controls: Bigger Countdown / Add Remember Time + Sound Icon + Display Mode (Words / Pictures / Both) */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Remember Time Button & 10-60s Popup */}
          <div ref={popupRef} className="relative">
            <motion.button
              type="button"
              onClick={() => {
                setShowTimePopup((v) => !v);
                setShowDisplayPopup(false);
              }}
              animate={
                isUrgent
                  ? { scale: [1, 1.08, 1], rotate: [0, -2, 2, 0] }
                  : { scale: 1, rotate: 0 }
              }
              transition={{
                duration: 0.55,
                repeat: isUrgent ? Infinity : 0,
                ease: 'easeInOut',
              }}
              title="Click to choose Remember Time (10s - 60s)"
              className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full border-2 font-['Fredoka',sans-serif] text-base sm:text-lg font-bold flex items-center gap-2 cursor-pointer transition shadow-md whitespace-nowrap ${
                isUrgent
                  ? 'bg-gradient-to-b from-[#FF4D6D] to-[#D90429] border-[#FFE5EC] text-white shadow-[0_0_18px_rgba(255,46,99,0.65)]'
                  : showTimePopup
                  ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] border-white text-[#101B58]'
                  : 'bg-[#19236B] hover:bg-[#23328E] border-[#FFC400]/80 text-white'
              }`}
            >
              <Clock
                className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${
                  isUrgent ? 'text-white' : showTimePopup ? 'text-[#101B58]' : 'text-[#FFC400]'
                }`}
                strokeWidth={2.6}
              />
              <motion.span
                key={isMemorizePhase ? remainingSecondsCeil : 'zero'}
                initial={{ y: -4, opacity: 0.6, scale: 1.15 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ duration: 0.18 }}
                className="tabular-nums min-w-[2.1rem] text-center"
              >
                {isMemorizePhase ? `${remainingSecondsCeil}s` : '0s'}
              </motion.span>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center ${
                  showTimePopup
                    ? 'bg-[#101B58]/15 text-[#101B58]'
                    : 'bg-[#FFC400] text-[#101B58]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={3.2} />
              </span>
            </motion.button>

            {/* Floating "+20s!" Burst Confirmation */}
            <AnimatePresence>
              {timeBurstLabel && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.7 }}
                  animate={{ opacity: 1, y: -24, scale: 1.12 }}
                  exit={{ opacity: 0, y: -38, scale: 0.85 }}
                  className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-50 px-2.5 py-0.5 rounded-full bg-[#FFC400] text-[#101B58] font-['Fredoka',sans-serif] text-xs font-bold shadow-lg whitespace-nowrap"
                >
                  +{timeBurstLabel}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Pop-up Selector: 10 20 30 40 50 60 Seconds */}
            <AnimatePresence>
              {showTimePopup && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-2.5 w-60 rounded-2xl bg-[#12164E] border-2 border-[#FFC400]/80 shadow-[0_18px_45px_rgba(6,8,34,0.85)] p-3 z-50"
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-['Fredoka',sans-serif] text-sm font-bold text-[#FFE359] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#FFC400]" />
                      <span>Time to Remember</span>
                    </span>
                    <span className="font-['Nunito',sans-serif] text-[11px] font-extrabold text-[#CBD5FF] tabular-nums">
                      Now: {memorizeSeconds}s
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {REMEMBER_TIME_OPTIONS.map((sec) => {
                      const isSelected = memorizeSeconds === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => handlePickTime(sec)}
                          className={`py-2 rounded-xl font-['Fredoka',sans-serif] text-sm font-bold tabular-nums cursor-pointer transition-all border ${
                            isSelected
                              ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] border-white text-[#101B58] shadow-[0_0_12px_rgba(255,196,0,0.6)] scale-[1.03]'
                              : 'bg-[#1D2570] hover:bg-[#2B3799] border-[#54BFFF]/40 text-white hover:border-[#FFC400]'
                          }`}
                        >
                          {sec}s
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Bigger Sound Effects Toggle */}
          <motion.button
            type="button"
            onClick={onToggleSoundMute}
            aria-label={isAudioOn ? 'Mute sound and music' : 'Unmute sound and music'}
            title={isAudioOn ? 'Sound & Music On (Click to Mute)' : 'Muted (Click to Unmute)'}
            animate={
              isRunning && isAudioOn ? { scale: [1, 1.07, 1] } : { scale: 1 }
            }
            transition={{
              duration: 1,
              repeat: isRunning && isAudioOn ? Infinity : 0,
              ease: 'easeInOut',
            }}
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 flex items-center justify-center cursor-pointer transition shadow-md shrink-0 ${
              isAudioOn
                ? 'bg-[#19236B] hover:bg-[#243496] border-[#54BFFF]/80 text-[#FFE359] shadow-[0_0_12px_rgba(84,191,255,0.45)]'
                : 'bg-[#1B133F] hover:bg-[#291D5E] border-rose-400/60 text-rose-400'
            }`}
          >
            {isAudioOn ? (
              <Volume2 className="w-5 h-5" strokeWidth={2.6} />
            ) : (
              <VolumeX className="w-5 h-5" strokeWidth={2.6} />
            )}
          </motion.button>

          {/* Display Mode Selector Right Next to Sound Icon: Words | Pictures | Both (Default: Both) */}
          <div className="hidden lg:flex items-center gap-1 rounded-full bg-[#080E38] border border-[#54BFFF]/45 p-1 shrink-0 shadow-inner">
            <span className="hidden xl:inline pl-2.5 pr-1 font-['Nunito',sans-serif] text-xs font-extrabold text-[#CBD5FF] whitespace-nowrap select-none">
              Display
            </span>
            {DISPLAY_MODE_OPTIONS.map((opt) => {
              const isSelected = displayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeDisplayMode(opt.id)}
                  title={`Display: ${opt.label}`}
                  className={`px-3 py-1.5 rounded-full font-['Fredoka',sans-serif] text-xs xl:text-sm font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] text-[#101B58] shadow-[0_0_12px_rgba(255,196,0,0.55)]'
                      : 'text-[#CBD5FF] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Compact Display Dropdown on Narrower Viewports (< lg) */}
          <div ref={displayPopupRef} className="relative lg:hidden">
            <button
              type="button"
              onClick={() => {
                setShowDisplayPopup((v) => !v);
                setShowTimePopup(false);
              }}
              title={`Display: ${currentDisplayOption.label}`}
              className={`h-10 sm:h-11 px-3 rounded-full border-2 font-['Fredoka',sans-serif] text-sm font-bold flex items-center gap-1.5 cursor-pointer transition shadow-md whitespace-nowrap ${
                showDisplayPopup
                  ? 'bg-gradient-to-b from-[#FFE359] to-[#FF9500] border-white text-[#101B58]'
                  : 'bg-[#19236B] hover:bg-[#243496] border-[#54BFFF]/75 text-white'
              }`}
            >
              {currentDisplayOption.icon}
              <span className="hidden sm:inline">{currentDisplayOption.label}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  showDisplayPopup ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence>
              {showDisplayPopup && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-2.5 w-44 rounded-2xl bg-[#12164E] border-2 border-[#54BFFF]/70 shadow-[0_18px_45px_rgba(6,8,34,0.85)] p-2 z-50 space-y-1"
                >
                  <div className="px-2.5 py-1 text-xs font-extrabold text-[#CBD5FF] font-['Nunito',sans-serif]">
                    Display
                  </div>
                  {DISPLAY_MODE_OPTIONS.map((opt) => {
                    const isSelected = displayMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeDisplayMode(opt.id);
                          setShowDisplayPopup(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl font-['Fredoka',sans-serif] text-sm font-bold flex items-center justify-between cursor-pointer transition ${
                          isSelected
                            ? 'bg-gradient-to-r from-[#FFE359] to-[#FF9500] text-[#101B58]'
                            : 'text-white hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {opt.icon}
                          <span>{opt.label}</span>
                        </span>
                        {isSelected && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* End Game Flag Icon Button — Ends match immediately & announces the winning team */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.94 }}
            onClick={onEndGame}
            aria-label="End Game and Announce Winner"
            title="End Game & Announce Winning Team"
            className="h-10 sm:h-11 px-3 sm:px-3.5 rounded-full bg-gradient-to-b from-[#FF5B7F] via-[#E11D48] to-[#9F1239] hover:brightness-110 border-2 border-[#FDA4AF] text-white font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(225,29,72,0.55)] cursor-pointer transition shrink-0 whitespace-nowrap"
          >
            <Flag className="w-4 h-4 sm:w-[18px] sm:h-[18px] fill-white/25 shrink-0" strokeWidth={2.6} />
            <span className="hidden xl:inline">End</span>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
