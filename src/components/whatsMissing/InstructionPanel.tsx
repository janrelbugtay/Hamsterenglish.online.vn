import React from 'react';
import { HelpCircle, Sparkles, Check } from 'lucide-react';
import { WhatsMissingPhase } from './types';

interface InstructionPanelProps {
  phase: WhatsMissingPhase;
  cardCount: number;
  remainingSecondsCeil: number;
  sideCardRevealed: boolean;
  feedbackSuccess?: boolean;
  missingWord?: string;
}

export function InstructionPanel({
  phase,
  cardCount,
  remainingSecondsCeil,
  sideCardRevealed,
  feedbackSuccess,
  missingWord,
}: InstructionPanelProps) {
  return (
    <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-5 shrink-0">
      <div className="w-full rounded-2xl bg-[#10164B]/88 border border-[#6E7BFF]/45 px-4 sm:px-5 py-1.5 sm:py-2 shadow-[0_10px_28px_rgba(12,10,48,0.45)] flex items-center gap-3.5 sm:gap-4">
        {/* Left: Prominent Yellow Rounded-Square Indicator */}
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-b from-[#FFE14D] via-[#FFC400] to-[#FF9D00] border-2 border-[#FFF3B0] shadow-[0_4px_14px_rgba(255,196,0,0.45)] flex items-center justify-center shrink-0 text-[#101B58]">
          {phase === 'MEMORIZE' ? (
            <span className="font-['Fredoka',sans-serif] text-xl sm:text-2xl font-bold tabular-nums leading-none">
              {remainingSecondsCeil}
            </span>
          ) : phase === 'FLIP_BACK' || phase === 'SHUFFLING' ? (
            <Sparkles className="w-5 h-5 animate-spin" strokeWidth={2.6} />
          ) : phase === 'FEEDBACK' && feedbackSuccess ? (
            <Check className="w-6 h-6" strokeWidth={3.2} />
          ) : (
            <HelpCircle className="w-6 h-6" strokeWidth={2.8} />
          )}
        </div>

        {/* Clean Heading */}
        <div className="min-w-0 flex-1">
          {phase === 'MEMORIZE' && (
            <>
              <h2 className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white leading-tight">
                Memorize <span className="text-[#FFC400]">All {cardCount} Cards!</span>
              </h2>
              <p className="font-['Nunito',sans-serif] text-xs sm:text-sm font-bold text-[#CBD5FF] leading-snug">
                Tap any card to hear it. Cards will flip, shuffle, and 1 moves to the right.
              </p>
            </>
          )}

          {phase === 'FLIP_BACK' && (
            <h2 className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white leading-tight">
              Flipping <span className="text-[#FFC400]">Cards Face-Down...</span>
            </h2>
          )}

          {phase === 'SHUFFLING' && (
            <h2 className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white leading-tight">
              Shuffling &amp; <span className="text-[#FFC400]">Moving 1 Card Right...</span>
            </h2>
          )}

          {phase === 'ANSWERING' && !sideCardRevealed && (
            <>
              <h2 className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white leading-tight">
                What&apos;s <span className="text-[#FFC400]">missing?</span>
              </h2>
              <p className="font-['Nunito',sans-serif] text-xs sm:text-sm font-bold text-[#CBD5FF] leading-snug">
                Tap the card on the right to flip and reveal!
              </p>
            </>
          )}

          {phase === 'ANSWERING' && sideCardRevealed && (
            <>
              <h2 className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white leading-tight">
                Missing Card: <span className="text-[#FFC400]">{missingWord}</span>
              </h2>
              <p className="font-['Nunito',sans-serif] text-xs sm:text-sm font-bold text-[#CBD5FF] leading-snug">
                Choose Correct or Incorrect below!
              </p>
            </>
          )}

          {phase === 'FEEDBACK' && (
            <h2 className="font-['Fredoka',sans-serif] text-lg sm:text-2xl font-bold text-white leading-tight">
              {feedbackSuccess ? (
                <>
                  Correct! <span className="text-[#FFC400]">{missingWord}</span>
                </>
              ) : (
                <>
                  It was <span className="text-[#FFC400]">{missingWord}</span>
                </>
              )}
            </h2>
          )}
        </div>
      </div>
    </div>
  );
}
