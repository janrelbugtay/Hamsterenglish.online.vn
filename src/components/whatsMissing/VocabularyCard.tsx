import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { HelpCircle, Volume2, Sparkles } from 'lucide-react';
import { FlashcardMediaThumb, NormalizedFlashcard } from '../flashcardGames/flashcardGameUtils';
import { WhatsMissingDisplayMode } from './types';

export interface AutoCardGridLayout {
  cols: number;
  rows: number;
  cardWidth: number;
  cardHeight: number;
  gap: number;
}

/**
 * Automatically calculates the largest possible card width, height, and balanced grid
 * columns/rows to fill the available stage area cleanly for any number of cards.
 */
export function computeAutoCardGrid(
  availW: number,
  availH: number,
  count: number,
  options?: {
    maxCardWidth?: number;
    maxCardHeight?: number;
    minCardWidth?: number;
    minCardHeight?: number;
  }
): AutoCardGridLayout {
  const safeCount = Math.max(1, count);
  const safeW = Math.max(240, availW);
  const safeH = Math.max(180, availH);

  const maxWCap = options?.maxCardWidth ?? 520;
  const maxHCap = options?.maxCardHeight ?? 440;
  const minWFloor = options?.minCardWidth ?? 116;
  const minHFloor = options?.minCardHeight ?? 100;

  const baseGap = safeW < 640 ? 10 : safeCount <= 4 ? 20 : safeCount <= 6 ? 16 : 12;
  const maxColsToTest = Math.min(safeCount, safeW < 540 ? 2 : safeCount <= 4 ? safeCount : 6);

  let best: AutoCardGridLayout = {
    cols: Math.min(safeCount, 3),
    rows: Math.ceil(safeCount / Math.min(safeCount, 3)),
    cardWidth: 240,
    cardHeight: 204,
    gap: baseGap,
  };
  let bestScore = -1;

  for (let cols = 1; cols <= maxColsToTest; cols++) {
    const rows = Math.ceil(safeCount / cols);
    const gap = rows >= 3 || cols >= 5 ? Math.min(baseGap, 12) : baseGap;

    const slotW = (safeW - gap * (cols - 1)) / cols;
    const slotH = (safeH - gap * (rows - 1)) / rows;
    if (slotW <= 40 || slotH <= 40) continue;

    let w = Math.min(slotW, maxWCap);
    let h = Math.min(slotH, maxHCap);

    // Keep clean flashcard proportions (width/height between 0.96 and 1.34)
    const minAspect = 0.96;
    const maxAspect = 1.34;
    if (w / h > maxAspect) {
      w = h * maxAspect;
    } else if (w / h < minAspect) {
      h = w / minAspect;
    }

    w = Math.min(w, slotW, maxWCap);
    h = Math.min(h, slotH, maxHCap);

    const area = w * h;
    // Slight preference for balanced rows without orphan single-card bottom rows
    const emptySlots = cols * rows - safeCount;
    const balanceBonus = emptySlots === 0 ? 1.03 : emptySlots === 1 ? 1.01 : 0.985;
    const score = area * balanceBonus;

    if (score > bestScore) {
      bestScore = score;
      best = {
        cols,
        rows,
        cardWidth: Math.max(minWFloor, Math.floor(w)),
        cardHeight: Math.max(minHFloor, Math.floor(h)),
        gap,
      };
    }
  }

  return best;
}

function getWordOnlyFontSize(word: string, cardWidth: number, cardHeight: number): number {
  const clean = (word || '').trim();
  const len = Math.max(1, clean.length);
  const parts = clean.split(/\s+/).filter(Boolean);
  const longestToken = parts.reduce((acc, part) => Math.max(acc, part.length), 1);

  // Estimate usable inner box after card padding
  const usableW = Math.max(60, cardWidth * 0.82);
  const usableH = Math.max(48, cardHeight * 0.72);

  // Prevent longest single word from overflowing horizontally
  const byLongestWord = usableW / Math.max(2.6, longestToken * 0.58);

  // Area-based fit so multi-word phrases scale down smoothly to fit vertically across wrapped lines
  const estimatedAreaFont = Math.sqrt((usableW * usableH) / (len * 0.74));
  const byHeightCap = cardHeight * (parts.length > 3 || len > 18 ? 0.19 : len > 11 ? 0.25 : 0.34);

  return Math.round(Math.max(12, Math.min(84, byLongestWord, estimatedAreaFont, byHeightCap)));
}

function getWordBarFontSize(word: string, cardWidth: number, cardHeight: number): number {
  const clean = (word || '').trim();
  const len = Math.max(1, clean.length);
  const longestToken = clean
    .split(/\s+/)
    .reduce((acc, part) => Math.max(acc, part.length), 1);
  const usableW = Math.max(52, cardWidth * 0.76);
  const byHeight = cardHeight * (len > 14 ? 0.115 : 0.14);
  const byWidth = usableW / Math.max(3.6, len * 0.56);
  const byLongest = usableW / Math.max(2.8, longestToken * 0.58);
  return Math.round(Math.max(11, Math.min(40, byHeight, byWidth, byLongest)));
}

interface VocabularyCardProps {
  card: NormalizedFlashcard;
  isFaceDown: boolean;
  isSelectedHighlight: boolean;
  shuffleStep: number;
  cardIndex: number;
  cardWidth: number;
  cardHeight: number;
  displayMode: WhatsMissingDisplayMode;
  onCardClick?: (card: NormalizedFlashcard) => void;
}

export function VocabularyCard({
  card,
  isFaceDown,
  isSelectedHighlight,
  shuffleStep,
  cardIndex,
  cardWidth,
  cardHeight,
  displayMode,
  onCardClick,
}: VocabularyCardProps) {
  const shuffleTilt =
    shuffleStep === 1
      ? cardIndex % 2 === 0
        ? -7
        : 7
      : shuffleStep === 2
      ? cardIndex % 2 === 0
        ? 6
        : -6
      : 0;

  const shuffleY =
    shuffleStep === 1
      ? cardIndex % 2 === 0
        ? -14
        : 12
      : shuffleStep === 2
      ? cardIndex % 2 === 0
        ? 10
        : -14
      : 0;

  // Dealer-wave stagger when flipping face-down or revealing back up
  const flipDelay = shuffleStep > 0 ? 0 : Math.min(0.36, cardIndex * 0.075);

  const hasPicture = Boolean(card.displayMedia);
  const showPicture = displayMode !== 'words' && hasPicture;
  const showWordBar = displayMode === 'both' && hasPicture;
  const showWordOnly = displayMode === 'words' || !hasPicture;

  const cardPadding = Math.max(10, Math.round(Math.min(cardWidth, cardHeight) * 0.05));
  const wordBarFontPx = getWordBarFontSize(card.displayWord, cardWidth, cardHeight);
  const wordOnlyFontPx = getWordOnlyFontSize(card.displayWord, cardWidth, cardHeight);
  const emojiFontPx = Math.round(
    Math.min(cardWidth, cardHeight) * (displayMode === 'pictures' ? 0.58 : 0.44)
  );
  const backCirclePx = Math.round(Math.max(54, Math.min(104, Math.min(cardWidth, cardHeight) * 0.34)));

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20, scale: 0.88 }}
      animate={{
        opacity: 1,
        rotate: shuffleTilt,
        y: shuffleY,
        scale: isSelectedHighlight ? 1.04 : shuffleStep > 0 ? 1.03 : 1,
      }}
      transition={{
        layout: { type: 'spring', stiffness: 250, damping: 22 },
        type: 'spring',
        stiffness: 270,
        damping: 20,
      }}
      whileHover={!isFaceDown && onCardClick ? { y: -6, scale: 1.025 } : undefined}
      whileTap={!isFaceDown && onCardClick ? { scale: 0.96 } : undefined}
      onClick={() => {
        if (!isFaceDown && onCardClick) {
          onCardClick(card);
        }
      }}
      style={{
        perspective: 1600,
        width: `${cardWidth}px`,
        height: `${cardHeight}px`,
      }}
      className={`relative select-none shrink-0 ${
        !isFaceDown && onCardClick ? 'cursor-pointer group' : ''
      }`}
    >
      {/* Dynamic Outer Glow */}
      <motion.div
        animate={{
          opacity: isSelectedHighlight ? 1 : isFaceDown ? 0.65 : 0.8,
          scale: isFaceDown ? 0.97 : 1,
        }}
        transition={{ duration: 0.35 }}
        className={`pointer-events-none absolute -inset-1 rounded-[1.6rem] blur-md ${
          isSelectedHighlight
            ? 'bg-[#FFC400]/75'
            : isFaceDown
            ? 'bg-[#FFC400]/40'
            : 'bg-[#54BFFF]/45 group-hover:bg-[#54BFFF]/70'
        }`}
      />

      {/* Spring-Driven 3D Flip Core with Mid-Flip Arc & Wrist-Flick Tilt */}
      <motion.div
        initial={false}
        animate={{
          rotateY: isFaceDown ? 180 : 0,
          rotateX: isFaceDown ? [0, 8, 0] : [0, -7, 0],
          scale: isFaceDown ? [1, 1.06, 1] : [1, 1.05, 1],
          z: isFaceDown ? [0, 28, 0] : [0, 24, 0],
        }}
        transition={{
          rotateY: {
            type: 'spring',
            stiffness: 185,
            damping: 19,
            mass: 0.9,
            delay: flipDelay,
          },
          rotateX: { duration: 0.52, ease: 'easeInOut', delay: flipDelay },
          scale: { duration: 0.52, ease: 'easeInOut', delay: flipDelay },
          z: { duration: 0.52, ease: 'easeInOut', delay: flipDelay },
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative w-full h-full rounded-[1.45rem] will-change-transform"
      >
        {/* FRONT FACE */}
        <div
          className={`absolute inset-0 rounded-[1.45rem] border-[3px] shadow-[0_14px_30px_rgba(36,16,91,0.58)] overflow-hidden flex flex-col items-center justify-between fc-card-face-front transition-colors ${
            isSelectedHighlight
              ? 'border-[#FFC400] ring-4 ring-[#FFC400]/45'
              : 'border-[#54BFFF] group-hover:border-[#8AD7FF]'
          }`}
          style={{
            padding: `${cardPadding}px`,
            background:
              'radial-gradient(circle at 50% 42%, #ffffff 0%, #f1f8ff 68%, #dceeff 100%)',
          }}
        >
          {/* Subtle Sunburst Light Effect */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage:
                'repeating-conic-gradient(from 0deg at 50% 45%, #54BFFF 0deg 10deg, transparent 10deg 26deg)',
            }}
          />

          {/* Specular Sheen Sweep on Flip Open */}
          {!isFaceDown && (
            <div
              key={`sheen-${card.id}-${isFaceDown ? 'back' : 'front'}`}
              className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/75 to-transparent wm-card-sheen z-20"
            />
          )}

          {/* Audio Indicator on Hover */}
          {onCardClick && (
            <span className="absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-full bg-[#101B58]/10 text-[#101B58]/75 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Volume2 className="w-4 h-4" />
            </span>
          )}

          {/* Accent Rays on Selected Card */}
          {isSelectedHighlight && (
            <>
              <span className="pointer-events-none absolute top-4 left-4 w-3.5 h-1.5 rounded-full bg-[#FFC400] rotate-45" />
              <span className="pointer-events-none absolute top-4 right-5 w-3.5 h-1.5 rounded-full bg-[#E91E91] -rotate-45" />
            </>
          )}

          {/* Card Content Based on Display Mode: Pictures Only, Words Only, or Both */}
          {showWordOnly ? (
            <div className="relative z-10 flex-1 w-full min-h-0 flex items-center justify-center px-3 text-center">
              <span
                className="font-['Fredoka',sans-serif] font-bold text-[#101B58] leading-[1.08] tracking-normal break-words max-w-full drop-shadow-[0_2px_4px_rgba(84,191,255,0.25)]"
                style={{ fontSize: `${wordOnlyFontPx}px` }}
              >
                {card.displayWord}
              </span>
            </div>
          ) : (
            <>
              {/* Central Picture (Fills entire card in Pictures-only mode, or upper zone in Both mode) */}
              <div
                className={`relative z-10 flex-1 w-full min-h-0 flex items-center justify-center ${
                  displayMode === 'pictures' ? 'p-1' : 'pb-1'
                }`}
              >
                {showPicture && card.displayMedia && (
                  <FlashcardMediaThumb
                    media={card.displayMedia}
                    alt={card.displayWord}
                    className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(16,27,88,0.18)] rounded-2xl"
                    emojiStyle={{ fontSize: `${emojiFontPx}px` }}
                  />
                )}
              </div>

              {/* Bottom Yellow Vocabulary Bar (Shown only in Both mode) */}
              {showWordBar && (
                <div
                  className="relative z-10 w-[88%] mx-auto rounded-full bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#F59E0B] border border-[#FFF5B8] shadow-[0_3px_0_rgba(180,83,9,0.45),0_4px_10px_rgba(16,27,88,0.18)] flex items-center justify-center px-4 mt-1.5 shrink-0"
                  style={{
                    paddingTop: `${Math.max(4, Math.round(cardHeight * 0.022))}px`,
                    paddingBottom: `${Math.max(4, Math.round(cardHeight * 0.022))}px`,
                  }}
                >
                  <span
                    className="font-['Fredoka',sans-serif] font-bold text-[#101B58] tracking-wide leading-tight text-center break-words max-w-full"
                    style={{ fontSize: `${wordBarFontPx}px` }}
                  >
                    {card.displayWord}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* BACK FACE */}
        <div className="absolute inset-0 rounded-[1.45rem] bg-gradient-to-br from-[#3B269E] via-[#24105B] to-[#101B58] border-[3px] border-[#FFC400] shadow-[0_14px_30px_rgba(16,10,48,0.68)] p-3 flex items-center justify-center fc-card-face-back overflow-hidden">
          <div className="w-full h-full rounded-[1rem] border-2 border-[#54BFFF]/60 bg-[radial-gradient(circle_at_30%_25%,rgba(84,191,255,0.28),transparent_60%)] flex items-center justify-center relative overflow-hidden">
            {isFaceDown && (
              <div
                key={`back-sheen-${card.id}-${shuffleStep}`}
                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent wm-card-sheen"
              />
            )}
            <span className="absolute top-2.5 left-2.5 w-2.5 h-2.5 rotate-45 bg-[#FFC400]" />
            <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rotate-45 bg-[#FFC400]" />
            <span className="absolute bottom-2.5 left-2.5 w-2.5 h-2.5 rotate-45 bg-[#FFC400]" />
            <span className="absolute bottom-2.5 right-2.5 w-2.5 h-2.5 rotate-45 bg-[#FFC400]" />
            <div
              style={{ width: `${backCirclePx}px`, height: `${backCirclePx}px` }}
              className="rounded-full bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF9500] border-[3px] border-white shadow-[0_6px_18px_rgba(255,196,0,0.6)] flex items-center justify-center text-[#101B58]"
            >
              <HelpCircle
                style={{
                  width: `${Math.round(backCirclePx * 0.56)}px`,
                  height: `${Math.round(backCirclePx * 0.56)}px`,
                }}
                strokeWidth={2.8}
              />
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface MissingSideCardProps {
  card: NormalizedFlashcard;
  isRevealed: boolean;
  cardWidth: number;
  cardHeight: number;
  displayMode: WhatsMissingDisplayMode;
  onFlipReveal: () => void;
  onReplayAudio: () => void;
}

export function MissingSideCard({
  card,
  isRevealed,
  cardWidth,
  cardHeight,
  displayMode,
  onFlipReveal,
  onReplayAudio,
}: MissingSideCardProps) {
  const hasPicture = Boolean(card.displayMedia);
  const showPicture = displayMode !== 'words' && hasPicture;
  const showWordBar = displayMode === 'both' && hasPicture;
  const showWordOnly = displayMode === 'words' || !hasPicture;

  const cardPadding = Math.max(12, Math.round(Math.min(cardWidth, cardHeight) * 0.055));
  const wordBarFontPx = getWordBarFontSize(card.displayWord, cardWidth, cardHeight);
  const wordOnlyFontPx = getWordOnlyFontSize(card.displayWord, cardWidth, cardHeight);
  const emojiFontPx = Math.round(
    Math.min(cardWidth, cardHeight) * (displayMode === 'pictures' ? 0.58 : 0.44)
  );
  const questionBadgePx = Math.round(
    Math.max(66, Math.min(118, Math.min(cardWidth, cardHeight) * 0.36))
  );

  return (
    <motion.div
      initial={{ opacity: 0, x: 44, scale: 0.86, rotate: 4 }}
      animate={{
        opacity: 1,
        x: 0,
        rotate: 0,
        y: isRevealed ? [0, -18, 0] : [0, -5, 0],
        scale: isRevealed ? [1, 1.07, 1] : 1,
      }}
      transition={
        isRevealed
          ? { duration: 0.62, ease: [0.22, 1, 0.36, 1] }
          : {
              opacity: { duration: 0.32 },
              x: { type: 'spring', stiffness: 220, damping: 20 },
              y: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' },
            }
      }
      whileHover={{ y: -6, scale: 1.03 }}
      whileTap={{ scale: 0.96 }}
      onClick={() => {
        if (!isRevealed) {
          onFlipReveal();
        } else {
          onReplayAudio();
        }
      }}
      style={{
        perspective: 1800,
        width: `${cardWidth}px`,
        height: `${cardHeight}px`,
      }}
      className="relative select-none cursor-pointer group shrink-0"
    >
      {/* Golden Reveal Burst Ring when flipped open */}
      <AnimatePresence>
        {isRevealed && (
          <motion.div
            key={`burst-${card.id}`}
            initial={{ opacity: 0.95, scale: 0.72 }}
            animate={{ opacity: 0, scale: 1.38 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.68, ease: 'easeOut' }}
            className="pointer-events-none absolute -inset-3 rounded-[2rem] border-4 border-[#FFE359] shadow-[0_0_32px_rgba(255,196,0,0.85)]"
          />
        )}
      </AnimatePresence>

      {/* Prominent Golden / Magenta Halo */}
      <div
        className={`pointer-events-none absolute -inset-1.5 rounded-[1.7rem] blur-md transition-opacity duration-200 ${
          isRevealed
            ? 'bg-[#FFC400]/80 opacity-100'
            : 'bg-gradient-to-br from-[#FFC400]/75 via-[#FF8A00]/65 to-[#E91E91]/70 opacity-90 group-hover:opacity-100'
        }`}
      />

      {/* Dramatic Spring 3D Flip Container */}
      <motion.div
        initial={false}
        animate={{
          rotateY: isRevealed ? 0 : 180,
          rotateX: isRevealed ? [0, -10, 0] : 0,
          rotateZ: isRevealed ? [0, -2.5, 0] : 0,
        }}
        transition={{
          rotateY: { type: 'spring', stiffness: 170, damping: 16, mass: 0.95 },
          rotateX: { duration: 0.58, ease: 'easeInOut' },
          rotateZ: { duration: 0.58, ease: 'easeInOut' },
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative w-full h-full rounded-[1.5rem] will-change-transform"
      >
        {/* FRONT FACE (Shown after teacher clicks to flip) */}
        <div
          className="absolute inset-0 rounded-[1.5rem] border-[3px] border-[#FFC400] shadow-[0_16px_34px_rgba(36,16,91,0.68)] overflow-hidden flex flex-col items-center justify-between fc-card-face-front"
          style={{
            padding: `${cardPadding}px`,
            background:
              'radial-gradient(circle at 50% 42%, #ffffff 0%, #fffbeb 65%, #fef3c7 100%)',
          }}
        >
          {/* Specular Gloss Sweep on Reveal */}
          {isRevealed && (
            <div className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/85 to-transparent wm-card-sheen z-20" />
          )}

          <span className="absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-[#101B58]/10 text-[#101B58]/80 flex items-center justify-center">
            <Volume2 className="w-4 h-4" />
          </span>

          {showWordOnly ? (
            <div className="relative z-10 flex-1 w-full min-h-0 flex items-center justify-center px-3 text-center">
              <span
                className="font-['Fredoka',sans-serif] font-bold text-[#101B58] leading-[1.08] tracking-normal break-words max-w-full drop-shadow-[0_2px_4px_rgba(255,196,0,0.28)]"
                style={{ fontSize: `${wordOnlyFontPx}px` }}
              >
                {card.displayWord}
              </span>
            </div>
          ) : (
            <>
              <div
                className={`relative z-10 flex-1 w-full min-h-0 flex items-center justify-center ${
                  displayMode === 'pictures' ? 'p-1' : 'pb-1'
                }`}
              >
                {showPicture && card.displayMedia && (
                  <FlashcardMediaThumb
                    media={card.displayMedia}
                    alt={card.displayWord}
                    className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(16,27,88,0.18)] rounded-2xl"
                    emojiStyle={{ fontSize: `${emojiFontPx}px` }}
                  />
                )}
              </div>

              {showWordBar && (
                <div
                  className="relative z-10 w-[88%] mx-auto rounded-full bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#F59E0B] border border-[#FFF5B8] shadow-[0_3px_0_rgba(180,83,9,0.45),0_4px_10px_rgba(16,27,88,0.2)] flex items-center justify-center px-4 mt-1.5 shrink-0"
                  style={{
                    paddingTop: `${Math.max(5, Math.round(cardHeight * 0.024))}px`,
                    paddingBottom: `${Math.max(5, Math.round(cardHeight * 0.024))}px`,
                  }}
                >
                  <span
                    className="font-['Fredoka',sans-serif] font-bold text-[#101B58] tracking-wide leading-tight text-center break-words max-w-full"
                    style={{ fontSize: `${wordBarFontPx}px` }}
                  >
                    {card.displayWord}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* BACK FACE (Shown initially on the right side — tap to reveal!) */}
        <div className="absolute inset-0 rounded-[1.5rem] bg-gradient-to-br from-[#3D1D8E] via-[#271161] to-[#12164D] border-[3px] border-[#FFC400] shadow-[0_16px_36px_rgba(16,10,48,0.72)] p-3 flex items-center justify-center fc-card-face-back overflow-hidden">
          <div className="w-full h-full rounded-[1rem] border-2 border-[#FFC400]/70 bg-[radial-gradient(circle_at_50%_38%,rgba(255,196,0,0.22),transparent_65%)] flex flex-col items-center justify-center gap-3 relative overflow-hidden">
            <span className="absolute top-3 left-3 w-3 h-3 rotate-45 bg-[#FFC400]" />
            <span className="absolute top-3 right-3 w-3 h-3 rotate-45 bg-[#FFC400]" />
            <span className="absolute bottom-3 left-3 w-3 h-3 rotate-45 bg-[#FFC400]" />
            <span className="absolute bottom-3 right-3 w-3 h-3 rotate-45 bg-[#FFC400]" />

            <motion.div
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{ width: `${questionBadgePx}px`, height: `${questionBadgePx}px` }}
              className="rounded-full bg-gradient-to-b from-[#FFE359] via-[#FFC400] to-[#FF8A00] border-[3px] border-white shadow-[0_6px_22px_rgba(255,196,0,0.68)] flex items-center justify-center text-[#101B58]"
            >
              <HelpCircle
                style={{
                  width: `${Math.round(questionBadgePx * 0.58)}px`,
                  height: `${Math.round(questionBadgePx * 0.58)}px`,
                }}
                strokeWidth={2.8}
              />
            </motion.div>

            <span className="px-4 py-1.5 rounded-full bg-[#FFC400] text-[#101B58] font-['Fredoka',sans-serif] text-sm sm:text-base font-bold shadow flex items-center gap-1.5 whitespace-nowrap">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Tap to Flip</span>
            </span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

interface VocabularyGridProps {
  cards: NormalizedFlashcard[];
  isFaceDown: boolean;
  highlightedCardId: string | null;
  shuffleStep: number;
  layout: AutoCardGridLayout;
  displayMode: WhatsMissingDisplayMode;
  onCardClick?: (card: NormalizedFlashcard) => void;
}

export function VocabularyGrid({
  cards,
  isFaceDown,
  highlightedCardId,
  shuffleStep,
  layout,
  displayMode,
  onCardClick,
}: VocabularyGridProps) {
  const rows: NormalizedFlashcard[][] = React.useMemo(() => {
    const safeCols = Math.max(1, layout.cols);
    const result: NormalizedFlashcard[][] = [];
    for (let i = 0; i < cards.length; i += safeCols) {
      result.push(cards.slice(i, i + safeCols));
    }
    return result;
  }, [cards, layout.cols]);

  return (
    <div
      className="flex flex-col items-center justify-center"
      style={{ gap: `${layout.gap}px` }}
    >
      {rows.map((rowCards, rIdx) => (
        <div
          key={`row_${rIdx}`}
          className="flex items-center justify-center"
          style={{ gap: `${layout.gap}px` }}
        >
          {rowCards.map((card, cIdx) => (
            <VocabularyCard
              key={card.id}
              card={card}
              isFaceDown={isFaceDown}
              isSelectedHighlight={highlightedCardId === card.id}
              shuffleStep={shuffleStep}
              cardIndex={rIdx * layout.cols + cIdx}
              cardWidth={layout.cardWidth}
              cardHeight={layout.cardHeight}
              displayMode={displayMode}
              onCardClick={onCardClick}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
