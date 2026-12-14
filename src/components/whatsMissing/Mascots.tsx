import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, X } from 'lucide-react';
import { Sumo3DCharacter, SumoAnimPreset } from '../Sumo3DCharacter';
import { WhatsMissingPhase } from './types';

interface DanceMove {
  anim: SumoAnimPreset;
  quip: string;
}

const DANCE_MOVES: DanceMove[] = [
  { anim: 'dance_04', quip: 'Dance time!' },
  { anim: 'dance_05', quip: 'Groove mode!' },
];

const CELEBRATE_MOVES: DanceMove[] = [
  { anim: 'dance_05', quip: 'Woohoo! Correct!' },
  { anim: 'cheer', quip: 'Bravo! Great job!' },
  { anim: 'dance_04', quip: 'Victory dance!' },
];

const SAD_MOVES: DanceMove[] = [
  { anim: 'sob', quip: 'Aww... so close!' },
  { anim: 'defeat', quip: 'Oh no! Next time!' },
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
  const [speechText, setSpeechText] = useState<string>('');
  const [speechTone, setSpeechTone] = useState<'funny' | 'correct' | 'wrong'>('funny');
  const speechTimeoutRef = useRef<number | null>(null);
  const feedbackPickRef = useRef<number>(0);

  const showQuip = (text: string, tone: 'funny' | 'correct' | 'wrong', durationMs = 2000) => {
    setSpeechText(text);
    setSpeechTone(tone);
    if (speechTimeoutRef.current !== null) {
      window.clearTimeout(speechTimeoutRef.current);
    }
    speechTimeoutRef.current = window.setTimeout(() => {
      setSpeechText('');
      speechTimeoutRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (speechTimeoutRef.current !== null) {
        window.clearTimeout(speechTimeoutRef.current);
      }
    };
  }, []);

  // Dance-only animations during gameplay; celebrate on correct, sad on wrong
  useEffect(() => {
    if (phase === 'FEEDBACK') {
      const idx = feedbackPickRef.current;
      feedbackPickRef.current += 1;
      if (feedbackSuccess) {
        const chosen = CELEBRATE_MOVES[idx % CELEBRATE_MOVES.length];
        setActiveAnim(chosen.anim);
        showQuip(chosen.quip, 'correct', 2200);
      } else {
        const chosen = SAD_MOVES[idx % SAD_MOVES.length];
        setActiveAnim(chosen.anim);
        showQuip(chosen.quip, 'wrong', 2200);
      }
      return;
    }

    const currentDance = DANCE_MOVES[danceIndex % DANCE_MOVES.length];
    setActiveAnim(currentDance.anim);
  }, [phase, feedbackSuccess, danceIndex]);

  // Cycle smoothly between the two dance animations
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
    const chosen = DANCE_MOVES[nextIdx];
    setActiveAnim(chosen.anim);
    showQuip(chosen.quip, 'funny', 1600);
    onTapFunny?.();
  };

  const isCelebrating = phase === 'FEEDBACK' && feedbackSuccess;
  const isSad = phase === 'FEEDBACK' && !feedbackSuccess;

  // When hidden, X disappears and only the '+' button appears
  if (!isVisible) {
    if (!showToggleButtons || !onToggleVisible) return null;
    return (
      <motion.button
        type="button"
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.7 }}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.92 }}
        onClick={onToggleVisible}
        aria-label="Show Hamster English character"
        title="Show Hamster English"
        className="pointer-events-auto mb-3 ml-3 w-11 h-11 rounded-full bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] border-2 border-white text-[#101B58] shadow-[0_6px_20px_rgba(255,196,0,0.65)] flex items-center justify-center cursor-pointer"
      >
        <Plus className="w-6 h-6" strokeWidth={3.2} />
      </motion.button>
    );
  }

  return (
    <div className="relative flex flex-col items-center select-none pointer-events-none">
      {/* X Button Positioned Right On Top of the Hamster Character */}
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
          className="pointer-events-auto absolute top-6 sm:top-8 left-1/2 -translate-x-1/2 z-40 w-8 h-8 rounded-full bg-[#101B58]/95 hover:bg-rose-500 border-2 border-[#FFC400] hover:border-white text-white shadow-[0_4px_14px_rgba(0,0,0,0.55)] flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" strokeWidth={3} />
        </motion.button>
      )}

      {/* Compact Speech Bubble above Hamster English (solid surface, zero backdrop-blur over WebGL) */}
      <AnimatePresence>
        {speechText && (
          <motion.div
            key={`${speechText}-${speechTone}`}
            initial={{ opacity: 0, y: 10, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 380, damping: 24 }}
            className={`pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap px-3.5 py-1.5 rounded-2xl border-2 font-['Fredoka',sans-serif] text-xs sm:text-sm font-bold shadow-xl ${
              speechTone === 'correct'
                ? 'bg-[#10B981] border-[#D1FAE5] text-white'
                : speechTone === 'wrong'
                ? 'bg-[#F43F5E] border-[#FFE4E6] text-white'
                : 'bg-[#141A54] border-[#FFC400] text-[#FFE359]'
            }`}
          >
            {speechText}
            <span
              className={`absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-3 h-3 rotate-45 border-r-2 border-b-2 ${
                speechTone === 'correct'
                  ? 'bg-[#10B981] border-[#D1FAE5]'
                  : speechTone === 'wrong'
                  ? 'bg-[#F43F5E] border-[#FFE4E6]'
                  : 'bg-[#141A54] border-[#FFC400]'
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Soft Celebration / Sad Ground Aura */}
      <div
        className={`pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 w-44 sm:w-52 h-11 rounded-full blur-md transition-colors duration-300 ${
          isCelebrating
            ? 'bg-[#FFC400]/65'
            : isSad
            ? 'bg-rose-500/45'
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
          isCelebrating
            ? { y: [0, -10, 0], scale: [1, 1.04, 1] }
            : isSad
            ? { y: [0, 4, 2], scale: [1, 0.96, 0.98] }
            : { y: 0, scale: 1 }
        }
        transition={{
          duration: isCelebrating ? 0.55 : 0.45,
          repeat: isCelebrating ? 2 : 0,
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
          isWinner={isCelebrating}
          className="w-full h-full"
        />
      </motion.div>
    </div>
  );
}
