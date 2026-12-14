import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, X, Sparkles, CloudRain } from 'lucide-react';
import { Sumo3DCharacter, SumoAnimPreset } from '../Sumo3DCharacter';
import { WhatsMissingPhase } from './types';

interface MascotMove {
  anim: SumoAnimPreset;
  quip: string;
}

const DANCE_MOVES: MascotMove[] = [
  { anim: 'dance_04', quip: "What's missing?" },
  { anim: 'dance_05', quip: "What's missing?" },
];

const HAPPY_MOVES: MascotMove[] = [
  { anim: 'cheer', quip: 'Yay! Correct!' },
  { anim: 'laugh', quip: 'Woohoo! Great job!' },
  { anim: 'clap', quip: 'Awesome! You got it!' },
  { anim: 'heart_pose', quip: 'Hooray! Brilliant!' },
];

const SAD_MOVES: MascotMove[] = [
  { anim: 'sob', quip: 'Aww... so close!' },
  { anim: 'defeat', quip: 'Oh no! Next time!' },
  { anim: 'complain', quip: 'Oops! Try again!' },
];

interface HamsterEnglishMascot3DProps {
  phase: WhatsMissingPhase;
  feedbackSuccess: boolean;
  isVisible?: boolean;
  showToggleButtons?: boolean;
  onToggleVisible?: () => void;
  onTapFunny?: () => void;
}

export function HamsterEnglishMascot3D({
  phase,
  feedbackSuccess,
  isVisible = true,
  showToggleButtons = true,
  onToggleVisible,
  onTapFunny,
}: HamsterEnglishMascot3DProps) {
  const [danceIndex, setDanceIndex] = useState<number>(0);
  const [activeAnim, setActiveAnim] = useState<SumoAnimPreset>('dance_04');
  const [feedbackQuip, setFeedbackQuip] = useState<string>('');
  const [tapBounceKey, setTapBounceKey] = useState<number>(0);
  const feedbackPickRef = useRef<number>(0);

  // Dance during gameplay; happy celebration on correct, sad reaction on wrong
  useEffect(() => {
    if (phase === 'FEEDBACK') {
      const idx = feedbackPickRef.current;
      feedbackPickRef.current += 1;
      if (feedbackSuccess) {
        const chosen = HAPPY_MOVES[idx % HAPPY_MOVES.length];
        setActiveAnim(chosen.anim);
        setFeedbackQuip(chosen.quip);
      } else {
        const chosen = SAD_MOVES[idx % SAD_MOVES.length];
        setActiveAnim(chosen.anim);
        setFeedbackQuip(chosen.quip);
      }
      return;
    }

    setFeedbackQuip('');
    const currentDance = DANCE_MOVES[danceIndex % DANCE_MOVES.length];
    setActiveAnim(currentDance.anim);
  }, [phase, feedbackSuccess, danceIndex]);

  // Cycle smoothly between the dance animations during active gameplay
  useEffect(() => {
    if (!isVisible || phase === 'FEEDBACK') return;
    const intervalId = window.setInterval(() => {
      setDanceIndex((prev) => (prev + 1) % DANCE_MOVES.length);
    }, 5200);
    return () => window.clearInterval(intervalId);
  }, [isVisible, phase]);

  const handleTapMascot = () => {
    if (phase === 'FEEDBACK') return;
    const nextIdx = (danceIndex + 1) % DANCE_MOVES.length;
    setDanceIndex(nextIdx);
    setActiveAnim(DANCE_MOVES[nextIdx].anim);
    setTapBounceKey((k) => k + 1);
    onTapFunny?.();
  };

  const isHappy = phase === 'FEEDBACK' && feedbackSuccess;
  const isSad = phase === 'FEEDBACK' && !feedbackSuccess;
  const speechTone: 'prompt' | 'correct' | 'wrong' = isHappy
    ? 'correct'
    : isSad
    ? 'wrong'
    : 'prompt';
  const speechText = isHappy
    ? feedbackQuip || 'Yay! Correct!'
    : isSad
    ? feedbackQuip || 'Aww... so close!'
    : "What's missing?";

  // When hidden, X disappears and a restore button appears cleanly above the bottom-left Add Card button
  if (!isVisible) {
    if (!showToggleButtons || !onToggleVisible) return null;
    return (
      <motion.button
        type="button"
        initial={{ opacity: 0, scale: 0.75 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.75 }}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        onClick={onToggleVisible}
        aria-label="Show Hamster English character"
        title="Show Hamster English"
        className="pointer-events-auto mb-24 ml-4 px-3 h-9 rounded-full bg-[#101B58]/92 hover:bg-[#1A2B7D] border-2 border-[#54BFFF] text-[#FFE359] font-['Fredoka',sans-serif] text-xs font-bold shadow-[0_6px_18px_rgba(6,8,34,0.65)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
      >
        <Plus className="w-3.5 h-3.5" strokeWidth={3} />
        <span>Hamster</span>
      </motion.button>
    );
  }

  return (
    <div className="relative flex flex-col items-center select-none pointer-events-none">
      {/* Speech Bubble Above Hamster English: Always says "What's missing?" during play, Happy on Correct, Sad on Wrong */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${speechTone}-${speechText}-${tapBounceKey}`}
          initial={{ opacity: 0, y: 8, scale: 0.88 }}
          animate={
            isHappy
              ? { opacity: 1, y: [0, -5, 0], scale: [1, 1.05, 1] }
              : isSad
              ? { opacity: 1, y: [0, 3, 2], scale: 1 }
              : { opacity: 1, y: 0, scale: 1 }
          }
          exit={{ opacity: 0, y: -5, scale: 0.92 }}
          transition={
            isHappy
              ? { duration: 0.65, repeat: Infinity, repeatDelay: 0.4, ease: 'easeInOut' }
              : { type: 'spring', stiffness: 360, damping: 24 }
          }
          className={`pointer-events-none absolute top-0 sm:top-1 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap px-4 sm:px-5 py-1.5 sm:py-2 rounded-2xl border-2 font-['Fredoka',sans-serif] text-sm sm:text-base lg:text-lg font-bold shadow-[0_10px_26px_rgba(6,8,34,0.65)] flex items-center gap-2 ${
            speechTone === 'correct'
              ? 'bg-[#10B981] border-[#D1FAE5] text-white'
              : speechTone === 'wrong'
              ? 'bg-[#F43F5E] border-[#FFE4E6] text-white'
              : 'bg-[#121750] border-[#FFC400] text-white'
          }`}
        >
          {isHappy && (
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#FFE359] shrink-0" strokeWidth={2.6} />
          )}
          {isSad && (
            <CloudRain className="w-4 h-4 sm:w-5 sm:h-5 text-[#FFE4E6] shrink-0" strokeWidth={2.5} />
          )}
          <span>
            {speechTone === 'prompt' ? (
              <>
                What&apos;s <span className="text-[#FFC400]">missing?</span>
              </>
            ) : (
              speechText
            )}
          </span>
          {/* Speech Bubble Pointer */}
          <span
            className={`absolute left-1/2 -bottom-2 -translate-x-1/2 w-3.5 h-3.5 rotate-45 border-r-2 border-b-2 ${
              speechTone === 'correct'
                ? 'bg-[#10B981] border-[#D1FAE5]'
                : speechTone === 'wrong'
                ? 'bg-[#F43F5E] border-[#FFE4E6]'
                : 'bg-[#121750] border-[#FFC400]'
            }`}
          />
        </motion.div>
      </AnimatePresence>

      {/* X Button Positioned Cleanly On Top-Right of Hamster Head (Zero Overlap with Speech Bubble) */}
      {showToggleButtons && onToggleVisible && (
        <motion.button
          type="button"
          initial={{ opacity: 0, scale: 0.75 }}
          animate={{ opacity: 1, scale: 1 }}
          whileHover={{ scale: 1.12 }}
          whileTap={{ scale: 0.9 }}
          onClick={onToggleVisible}
          aria-label="Hide Hamster English character"
          title="Hide Hamster English"
          className="pointer-events-auto absolute top-13 sm:top-14 right-[22%] z-40 w-8 h-8 rounded-full bg-[#101B58]/95 hover:bg-rose-500 border-2 border-[#FFC400] hover:border-white text-white shadow-[0_4px_14px_rgba(0,0,0,0.55)] flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" strokeWidth={3} />
        </motion.button>
      )}

      {/* Soft Celebration / Sad Ground Aura */}
      <div
        className={`pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 w-44 sm:w-52 h-11 rounded-full blur-md transition-colors duration-300 ${
          isHappy
            ? 'bg-emerald-400/70'
            : isSad
            ? 'bg-rose-500/55'
            : 'bg-[#54BFFF]/35'
        }`}
      />

      {/* Bigger Interactive 3D Hamster English Character with Generous Canvas Room (Never Cut Off at Edges) */}
      <motion.div
        onClick={handleTapMascot}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleTapMascot();
          }
        }}
        aria-label="Tap Hamster English to switch dance"
        title="Tap Hamster English to switch dance!"
        animate={
          isHappy
            ? { y: [0, -14, 0, -10, 0], scale: [1, 1.06, 1, 1.04, 1], rotate: [0, -2, 2, -1, 0] }
            : isSad
            ? { y: [0, 8, 6], scale: [1, 0.94, 0.95], rotate: [0, -3, -2] }
            : { y: 0, scale: 1, rotate: 0 }
        }
        transition={{
          duration: isHappy ? 0.75 : 0.55,
          repeat: isHappy ? 2 : 0,
          ease: 'easeInOut',
        }}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        className="pointer-events-auto relative cursor-pointer focus:outline-none w-[290px] h-[310px] sm:w-[340px] sm:h-[360px] lg:w-[385px] lg:h-[405px] xl:w-[410px] xl:h-[430px] flex items-end justify-center"
      >
        <Sumo3DCharacter
          character="hamster_english"
          team="left"
          size="library"
          viewMode="mascot"
          previewAnim={activeAnim}
          isWinner={isHappy}
          className="w-full h-full"
        />
      </motion.div>
    </div>
  );
}
