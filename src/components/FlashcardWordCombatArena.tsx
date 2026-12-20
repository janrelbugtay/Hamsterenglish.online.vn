import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Volume2, Sparkles, Flame, MonitorSmartphone, RotateCcw } from 'lucide-react';
import { playFightingSFX } from '../utils/fightingAudio';
import { parseOptionContent, getInstantCartoonPng } from '../utils/mediaAndPresets';

export interface FlashcardWordItem {
  id: string;
  word: string;
  image?: string;
  hintText?: string;
}

const SYNTHETIC_FALLBACK_WORDS = new Set([
  'answer',
  'question',
  'option',
  'flashcard',
  'other',
  'card',
  'prompt',
  'front',
  'back',
]);

const TWEMOJI_PREFIX = 'https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/';

function isMediaUrlOrEmoji(val?: string): boolean {
  if (!val || typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('blob:')
  );
}

/**
 * Extracts clean text and any embedded media URL from a raw field
 * (supports "word|||url", "[media:url]", "[IMG:url]", or direct image URLs).
 */
function parseFlashcardField(raw?: unknown): { text: string; media: string } {
  if (!raw || typeof raw !== 'string') return { text: '', media: '' };
  let working = raw.trim();
  if (!working) return { text: '', media: '' };

  let extractedMedia = '';

  const tagMatch = working.match(/\[(?:media|img):([^\]]+)\]/i);
  if (tagMatch && tagMatch[1]) {
    const candidate = tagMatch[1].trim();
    if (isMediaUrlOrEmoji(candidate)) {
      extractedMedia = candidate;
    }
    working = working.replace(/\[(?:media|img):[^\]]+\]/gi, '').trim();
  }

  const parsed = parseOptionContent(working);
  if (parsed.imageUrl && isMediaUrlOrEmoji(parsed.imageUrl)) {
    extractedMedia = parsed.imageUrl.trim();
  }

  const cleanText = (parsed.text || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/^data:image\/[^;]+;base64,\S+/gi, '')
    .trim();

  if (!extractedMedia && isMediaUrlOrEmoji(working)) {
    extractedMedia = working;
  }

  return { text: cleanText, media: extractedMedia };
}

/**
 * Cleans raw text to check if it represents a valid single word (e.g. "APPLE", "TIGER").
 * Strips media tags, URLs, and punctuation around the word, and ignores synthetic placeholders.
 */
function normalizeSingleWordCandidate(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const { text: withoutMediaTag } = parseFlashcardField(raw);
  if (!withoutMediaTag) return null;

  // Keep only letters after trimming outer punctuation
  const cleaned = withoutMediaTag
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    .trim();

  // Must be strictly one word (no internal whitespace) and 2-16 letters
  if (!cleaned || /\s/.test(cleaned)) return null;
  const lettersOnly = cleaned.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length < 2 || lettersOnly.length > 16) return null;
  if (lettersOnly.length !== cleaned.length) return null;
  if (SYNTHETIC_FALLBACK_WORDS.has(lettersOnly.toLowerCase())) return null;
  return lettersOnly.toUpperCase();
}

function resolveVerifiedWordImage(word: string, rawImage?: string): string | undefined {
  const img = rawImage && isMediaUrlOrEmoji(rawImage) ? rawImage.trim() : undefined;
  if (!img) return undefined;

  // Guard against stale auto-assigned Twemoji from previous edits:
  // If the word itself maps to a known Twemoji cartoon PNG and the card holds a DIFFERENT Twemoji PNG,
  // use the exact matching Twemoji PNG for this word.
  if (img.startsWith(TWEMOJI_PREFIX)) {
    const exactCartoon = getInstantCartoonPng(word.toLowerCase());
    if (exactCartoon && exactCartoon !== img) {
      return exactCartoon;
    }
  }

  return img;
}

/**
 * Extracts all playable single-word flashcard items from any game payload
 * (Flashcard decks with `cards`, `universalItems`, `customQuestions`, or `questions`).
 * Strictly preserves card-side word/picture pairing so Front text never steals Back's picture
 * when Back has its own distinct word.
 */
export function extractSingleWordFlashcardItems(gameData: any): FlashcardWordItem[] {
  if (!gameData) return [];

  const items: FlashcardWordItem[] = [];
  const seenWords = new Set<string>();

  const pushResolved = (
    id: string,
    word: string | null,
    image?: string,
    hintText?: string
  ) => {
    if (!word) return;
    const validImage = resolveVerifiedWordImage(word, image);
    const cleanHint =
      hintText &&
      hintText.trim() &&
      hintText.trim().toLowerCase() !== word.toLowerCase() &&
      !SYNTHETIC_FALLBACK_WORDS.has(hintText.trim().toLowerCase())
        ? hintText.trim()
        : undefined;

    const dedupeKey = `${word}_${validImage || 'noimg'}`;
    if (seenWords.has(dedupeKey) && items.length >= 4) return;
    seenWords.add(dedupeKey);

    items.push({
      id: id || `fc_word_${items.length + 1}`,
      word,
      image: validImage,
      hintText: cleanHint,
    });
  };

  // 1. Check standard Flashcard decks (`cards`) with strict per-side pairing
  if (Array.isArray(gameData.cards) && gameData.cards.length > 0) {
    gameData.cards.forEach((c: any, idx: number) => {
      const cardId = String(c?.id || `card_${idx}`);
      const frontRaw = c?.frontText ?? c?.front ?? c?.word ?? c?.term ?? c?.title ?? '';
      const backRaw = c?.backText ?? c?.back ?? c?.answer ?? '';

      const parsedFront = parseFlashcardField(frontRaw);
      const parsedBack = parseFlashcardField(backRaw);

      const frontMedia =
        [c?.frontMedia, parsedFront.media, c?.image, c?.imageUrl, c?.mediaUrl].find((m) =>
          isMediaUrlOrEmoji(m)
        )?.trim() || '';
      const backMedia =
        [c?.backMedia, parsedBack.media].find((m) => isMediaUrlOrEmoji(m))?.trim() || '';

      const frontWord = normalizeSingleWordCandidate(parsedFront.text);
      const backWord = normalizeSingleWordCandidate(parsedBack.text);

      // Case A: Both Front and Back have single-word text
      if (frontWord && backWord) {
        const frontExactPng = getInstantCartoonPng(frontWord.toLowerCase());
        const backExactPng = getInstantCartoonPng(backWord.toLowerCase());

        // Prefer the side whose media explicitly matches its own word
        if (frontMedia && frontExactPng && frontMedia === frontExactPng) {
          pushResolved(cardId, frontWord, frontMedia, parsedBack.text);
          return;
        }
        if (backMedia && backExactPng && backMedia === backExactPng) {
          pushResolved(cardId, backWord, backMedia, parsedFront.text);
          return;
        }
        // Otherwise pair word with the media on THAT SAME side (never steal opposite side's media!)
        if (frontMedia && !backMedia) {
          pushResolved(cardId, frontWord, frontMedia, parsedBack.text);
          return;
        }
        if (backMedia && !frontMedia) {
          pushResolved(cardId, backWord, backMedia, parsedFront.text);
          return;
        }
        // Both have media or neither has media -> default to Front word + Front media
        pushResolved(cardId, frontWord, frontMedia || undefined, parsedBack.text);
        return;
      }

      // Case B: Only Front is a valid single word (Back is empty, picture-only, or multi-word clue)
      if (frontWord) {
        pushResolved(cardId, frontWord, frontMedia || backMedia || undefined, parsedBack.text);
        return;
      }

      // Case C: Only Back is a valid single word (Front is empty, picture-only, or multi-word clue)
      if (backWord) {
        pushResolved(cardId, backWord, backMedia || frontMedia || undefined, parsedFront.text);
        return;
      }
    });
  }

  // 2. Check Universal Creator items (`universalItems`)
  if (items.length === 0 && Array.isArray(gameData.universalItems) && gameData.universalItems.length > 0) {
    gameData.universalItems.forEach((u: any, idx: number) => {
      const cardId = String(u?.id || `u_${idx}`);
      const parsedAns = parseFlashcardField(u?.correctAnswer ?? u?.term ?? u?.word ?? u?.backText ?? '');
      const parsedPrompt = parseFlashcardField(u?.prompt ?? u?.frontText ?? '');
      const ansWord = normalizeSingleWordCandidate(parsedAns.text);
      const promptWord = normalizeSingleWordCandidate(parsedPrompt.text);
      const img = [u?.image, u?.imageUrl, u?.frontMedia, u?.backMedia, parsedAns.media, parsedPrompt.media]
        .find((m) => isMediaUrlOrEmoji(m))
        ?.trim();

      if (ansWord) {
        pushResolved(cardId, ansWord, img, parsedPrompt.text);
      } else if (promptWord) {
        pushResolved(cardId, promptWord, img, parsedAns.text);
      }
    });
  }

  // 3. Check `customQuestions` or `questions`
  const qList =
    Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0
      ? gameData.customQuestions
      : Array.isArray(gameData.questions) && gameData.questions.length > 0
      ? gameData.questions
      : [];

  if (items.length === 0 && qList.length > 0) {
    qList.forEach((q: any, idx: number) => {
      const cardId = String(q?.id || `q_${idx}`);
      const ansIdx =
        typeof q?.answerIndex === 'number'
          ? q.answerIndex
          : typeof q?.correct === 'number'
          ? q.correct
          : typeof q?.correctAnswer === 'number'
          ? q.correctAnswer
          : 0;
      const correctOpt =
        Array.isArray(q?.options) && q.options[ansIdx] !== undefined
          ? q.options[ansIdx]
          : q?.correctAnswer || q?.answer;

      const parsedOpt = parseFlashcardField(typeof correctOpt === 'string' ? correctOpt : '');
      const parsedPrompt = parseFlashcardField(q?.word ?? q?.frontText ?? q?.text ?? q?.q ?? '');
      const optWord = normalizeSingleWordCandidate(parsedOpt.text);
      const promptWord = normalizeSingleWordCandidate(parsedPrompt.text);
      const optImg = Array.isArray(q?.optionImages) ? q.optionImages[ansIdx] || q.optionImages[0] : undefined;
      const img = [q?.image, q?.imageUrl, q?.frontMedia, q?.backMedia, optImg, parsedOpt.media, parsedPrompt.media]
        .find((m) => isMediaUrlOrEmoji(m))
        ?.trim();

      if (optWord) {
        pushResolved(cardId, optWord, img, parsedPrompt.text);
      } else if (promptWord) {
        pushResolved(cardId, promptWord, img, parsedOpt.text);
      }
    });
  }

  return items;
}

/**
 * Returns true if the game is a Flashcard deck (or contains flashcard cards)
 * that has at least 1 valid single-word item playable in Hamster Combat.
 */
export function isOneWordFlashcardPlayableInSumo(gameData: any): boolean {
  if (!gameData) return false;
  const extracted = extractSingleWordFlashcardItems(gameData);
  return extracted.length > 0;
}

export interface ScrambledTile {
  id: string;
  char: string;
  placed: boolean;
}

/**
 * Generates a guaranteed non-identical scrambled order of uppercase letter tiles.
 * E.g. "APPLE" -> ["E", "P", "P", "L", "A"]
 */
function buildScrambledTiles(word: string, sideSeed: number): ScrambledTile[] {
  const chars = word.toUpperCase().split('');
  const tiles: ScrambledTile[] = chars.map((char, idx) => ({
    id: `tile_${sideSeed}_${idx}_${char}`,
    char,
    placed: false,
  }));

  if (tiles.length <= 1) return tiles;

  // Try deterministic + randomized shuffle that avoids keeping the original spelling order
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = tiles[i];
      tiles[i] = tiles[j];
      tiles[j] = tmp;
    }
    const currentOrder = tiles.map((t) => t.char).join('');
    if (currentOrder !== word.toUpperCase()) {
      return tiles;
    }
  }

  // Fallback reverse if all random shuffles matched the original word (e.g. short words)
  return tiles.reverse();
}

interface ActiveDragState {
  side: 'left' | 'right';
  tileId: string;
  char: string;
  pointerId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface FlashcardWordCombatArenaProps {
  currentItem: FlashcardWordItem;
  wordIndex: number;
  wordSequenceKey?: number;
  totalWords: number;
  leftTeamName: string;
  rightTeamName: string;
  disabled?: boolean;
  onCorrectLetter: (
    side: 'left' | 'right',
    letter: string,
    placedCount: number,
    totalLetters: number
  ) => void;
  onCompleteWord: (side: 'left' | 'right', completedWord: string) => void;
  onWrongLetter?: (side: 'left' | 'right', attemptedLetter: string, expectedLetter: string) => void;
}

export const FlashcardWordCombatArena: React.FC<FlashcardWordCombatArenaProps> = ({
  currentItem,
  wordIndex,
  wordSequenceKey,
  totalWords,
  leftTeamName,
  rightTeamName,
  disabled = false,
  onCorrectLetter,
  onCompleteWord,
  onWrongLetter,
}) => {
  const targetWord = (currentItem?.word || 'APPLE').toUpperCase().trim();
  const effectiveSeqKey = wordSequenceKey ?? wordIndex;

  const [leftTiles, setLeftTiles] = useState<ScrambledTile[]>(() =>
    buildScrambledTiles(targetWord, 1)
  );
  const [rightTiles, setRightTiles] = useState<ScrambledTile[]>(() =>
    buildScrambledTiles(targetWord, 2)
  );

  const [leftPlacedChars, setLeftPlacedChars] = useState<string[]>([]);
  const [rightPlacedChars, setRightPlacedChars] = useState<string[]>([]);

  const [leftRejectState, setLeftRejectState] = useState<{
    active: boolean;
    tileId: string | null;
    wrongChar: string | null;
  }>({ active: false, tileId: null, wrongChar: null });

  const [rightRejectState, setRightRejectState] = useState<{
    active: boolean;
    tileId: string | null;
    wrongChar: string | null;
  }>({ active: false, tileId: null, wrongChar: null });

  const [wordWinnerSide, setWordWinnerSide] = useState<'left' | 'right' | null>(null);
  const [imgError, setImgError] = useState(false);

  // Multi-touch simultaneous pointer dragging (Player 1 and Player 2 can drag at the exact same time on a Smart Board / Tablet)
  const [activeDrags, setActiveDrags] = useState<Record<number, ActiveDragState>>({});

  // Phone viewport guard (can only be played on Tablet or Smart Board)
  const [isSmallPhoneViewport, setIsSmallPhoneViewport] = useState(false);
  const [bypassTabletGuard, setBypassTabletGuard] = useState(false);

  const leftDropBoxRef = useRef<HTMLDivElement | null>(null);
  const rightDropBoxRef = useRef<HTMLDivElement | null>(null);

  // Check viewport size for Tablet / Smart Board requirement
  useEffect(() => {
    const checkViewport = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      // Portrait phone or very narrow screen under 600px
      setIsSmallPhoneViewport(width < 600 && height > width);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  // Reset scrambled tiles & open drop boxes whenever the current word changes
  useEffect(() => {
    setLeftTiles(buildScrambledTiles(targetWord, effectiveSeqKey * 10 + 1));
    setRightTiles(buildScrambledTiles(targetWord, effectiveSeqKey * 10 + 2));
    setLeftPlacedChars([]);
    setRightPlacedChars([]);
    setWordWinnerSide(null);
    setImgError(false);
    setActiveDrags({});
    setLeftRejectState({ active: false, tileId: null, wrongChar: null });
    setRightRejectState({ active: false, tileId: null, wrongChar: null });
  }, [targetWord, wordIndex, effectiveSeqKey, currentItem?.id, currentItem?.image]);

  // Speak word aloud using Web Speech API (especially useful when flashcard has no picture)
  const speakCurrentWord = useCallback(() => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(targetWord.toLowerCase());
        utter.rate = 0.88;
        utter.pitch = 1.05;
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Ignore speech synthesis failures
    }
  }, [targetWord]);

  /**
   * Core validation when a player drops a scrambled letter tile into their open drop box.
   * - If the dropped letter matches the next letter in spelling order:
   *   locks into the box & triggers an immediate 3D fighter attack above!
   * - If it completes the full word:
   *   triggers a Super Combo attack and advances to the next word!
   * - If the letter is incorrect:
   *   flashes crimson, shakes the box, and automatically returns the letter to the scrambled row!
   */
  const handleAttemptDropTile = useCallback(
    (side: 'left' | 'right', tileId: string) => {
      if (disabled || wordWinnerSide !== null) return;

      const tiles = side === 'left' ? leftTiles : rightTiles;
      const placedChars = side === 'left' ? leftPlacedChars : rightPlacedChars;
      const tile = tiles.find((t) => t.id === tileId);

      if (!tile || tile.placed) return;

      const nextIndex = placedChars.length;
      if (nextIndex >= targetWord.length) return;

      const expectedChar = targetWord[nextIndex];

      if (tile.char.toUpperCase() === expectedChar.toUpperCase()) {
        // CORRECT LETTER DROPPED!
        const updatedPlaced = [...placedChars, tile.char.toUpperCase()];

        if (side === 'left') {
          setLeftTiles((prev) =>
            prev.map((t) => (t.id === tileId ? { ...t, placed: true } : t))
          );
          setLeftPlacedChars(updatedPlaced);
        } else {
          setRightTiles((prev) =>
            prev.map((t) => (t.id === tileId ? { ...t, placed: true } : t))
          );
          setRightPlacedChars(updatedPlaced);
        }

        if (updatedPlaced.length >= targetWord.length) {
          // COMPLETED THE FULL WORD -> SUPER COMBO ATTACK!
          setWordWinnerSide(side);
          playFightingSFX('combo3_super');
          onCompleteWord(side, targetWord);
        } else {
          // 1 CORRECT LETTER -> SINGLE ATTACK FROM PLAYER ABOVE!
          playFightingSFX('punch');
          onCorrectLetter(side, tile.char.toUpperCase(), updatedPlaced.length, targetWord.length);
        }
      } else {
        // INCORRECT LETTER -> AUTOMATICALLY SNAP BACK TO SCRAMBLED ROW!
        playFightingSFX('clack');
        onWrongLetter?.(side, tile.char, expectedChar);

        if (side === 'left') {
          setLeftRejectState({ active: true, tileId, wrongChar: tile.char });
          setTimeout(() => {
            setLeftRejectState({ active: false, tileId: null, wrongChar: null });
          }, 520);
        } else {
          setRightRejectState({ active: true, tileId, wrongChar: tile.char });
          setTimeout(() => {
            setRightRejectState({ active: false, tileId: null, wrongChar: null });
          }, 520);
        }
      }
    },
    [
      disabled,
      wordWinnerSide,
      leftTiles,
      rightTiles,
      leftPlacedChars,
      rightPlacedChars,
      targetWord,
      onCorrectLetter,
      onCompleteWord,
      onWrongLetter,
    ]
  );

  // Check if a screen coordinate (x, y) is inside (or near) the player's drop box
  const isPointInsideDropBox = (side: 'left' | 'right', clientX: number, clientY: number): boolean => {
    const boxEl = side === 'left' ? leftDropBoxRef.current : rightDropBoxRef.current;
    if (!boxEl) return false;
    const rect = boxEl.getBoundingClientRect();
    // Generous 24px touch tolerance around the open drop box for smartboards & tablets
    const padding = 24;
    return (
      clientX >= rect.left - padding &&
      clientX <= rect.right + padding &&
      clientY >= rect.top - padding &&
      clientY <= rect.bottom + padding
    );
  };

  // Multi-touch pointer handlers on each letter tile
  const handleTilePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    side: 'left' | 'right',
    tile: ScrambledTile
  ) => {
    if (disabled || tile.placed || wordWinnerSide !== null) return;
    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }

    setActiveDrags((prev) => ({
      ...prev,
      [e.pointerId]: {
        side,
        tileId: tile.id,
        char: tile.char,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
      },
    }));
  };

  const handleTilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = activeDrags[e.pointerId];
    if (!drag) return;
    e.preventDefault();

    setActiveDrags((prev) => {
      const existing = prev[e.pointerId];
      if (!existing) return prev;
      return {
        ...prev,
        [e.pointerId]: {
          ...existing,
          currentX: e.clientX,
          currentY: e.clientY,
        },
      };
    });
  };

  const handleTilePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = activeDrags[e.pointerId];
    if (!drag) return;
    e.preventDefault();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    const isClickOrTap = dist < 12;
    const droppedInTargetBox = isPointInsideDropBox(drag.side, e.clientX, e.clientY);

    setActiveDrags((prev) => {
      const copy = { ...prev };
      delete copy[e.pointerId];
      return copy;
    });

    if (isClickOrTap || droppedInTargetBox) {
      handleAttemptDropTile(drag.side, drag.tileId);
    }
  };

  const handleTilePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = activeDrags[e.pointerId];
    if (!drag) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    setActiveDrags((prev) => {
      const copy = { ...prev };
      delete copy[e.pointerId];
      return copy;
    });
  };

  // Helper to check if a specific tile is currently being dragged
  const getTileDragOffset = (tileId: string) => {
    const dragList = Object.values(activeDrags) as ActiveDragState[];
    const found = dragList.find((d) => d.tileId === tileId);
    if (!found) return null;
    return {
      dx: found.currentX - found.startX,
      dy: found.currentY - found.startY,
      clientX: found.currentX,
      clientY: found.currentY,
    };
  };

  // Check if any active drag for a side is hovering over that side's drop box
  const isSideDropBoxHovered = (side: 'left' | 'right'): boolean => {
    const dragList = Object.values(activeDrags) as ActiveDragState[];
    return dragList.some(
      (d) => d.side === side && isPointInsideDropBox(side, d.currentX, d.currentY)
    );
  };

  const renderPlayerSpellZone = (side: 'left' | 'right') => {
    const isLeft = side === 'left';
    const tiles = isLeft ? leftTiles : rightTiles;
    const placedChars = isLeft ? leftPlacedChars : rightPlacedChars;
    const rejectState = isLeft ? leftRejectState : rightRejectState;
    const isHovered = isSideDropBoxHovered(side);
    const isWinner = wordWinnerSide === side;

    return (
      <div
        className={`flex-1 flex flex-col justify-between rounded-2xl p-2.5 sm:p-3.5 border-2 transition-all select-none ${
          isLeft
            ? 'bg-slate-900/90 border-sky-500/50 shadow-[0_0_25px_rgba(14,165,233,0.18)]'
            : 'bg-slate-900/90 border-rose-500/50 shadow-[0_0_25px_rgba(244,63,94,0.18)]'
        }`}
      >
        {/* Top Header: Player Name & Progress */}
        <div className="flex items-center justify-between gap-2 mb-1.5 px-1">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isLeft ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]' : 'bg-rose-400 shadow-[0_0_8px_#fb7185]'
              }`}
            />
            <span
              className={`text-xs sm:text-sm font-black uppercase tracking-wider ${
                isLeft ? 'text-sky-300' : 'text-rose-300'
              }`}
            >
              {isLeft ? leftTeamName : rightTeamName}
            </span>
          </div>

          <span className="text-[11px] sm:text-xs font-extrabold text-amber-300/90 tracking-wide">
            {placedChars.length} / {targetWord.length} LETTERS • 1 LETTER = ATTACK!
          </span>
        </div>

        {/* Row of Scrambled Draggable Letters (e.g. E P P L A) */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 min-h-[60px] sm:min-h-[70px] py-1.5 px-1">
          {tiles.map((tile) => {
            const dragOffset = getTileDragOffset(tile.id);
            const isBeingDragged = Boolean(dragOffset);
            const isRejectedTile = rejectState.active && rejectState.tileId === tile.id;

            if (tile.placed) {
              return (
                <div
                  key={tile.id}
                  className="w-11 h-12 sm:w-14 sm:h-15 rounded-xl border-2 border-dashed border-slate-700/70 bg-slate-800/30 flex items-center justify-center opacity-35 transition-all"
                >
                  <span className="text-lg sm:text-xl font-black text-slate-600">{tile.char}</span>
                </div>
              );
            }

            return (
              <button
                key={tile.id}
                type="button"
                onPointerDown={(e) => handleTilePointerDown(e, side, tile)}
                onPointerMove={handleTilePointerMove}
                onPointerUp={handleTilePointerUp}
                onPointerCancel={handleTilePointerCancel}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleAttemptDropTile(side, tile.id);
                  }
                }}
                style={
                  isBeingDragged && dragOffset
                    ? {
                        transform: `translate3d(${dragOffset.dx}px, ${dragOffset.dy}px, 0) scale(1.14)`,
                        zIndex: 60,
                        touchAction: 'none',
                      }
                    : { touchAction: 'none' }
                }
                className={`w-11 h-12 sm:w-14 sm:h-15 rounded-xl font-black text-2xl sm:text-3xl flex items-center justify-center select-none cursor-pointer active:cursor-grabbing transition-transform ${
                  isRejectedTile
                    ? 'bg-rose-600 text-white border-2 border-rose-300 border-b-4 shadow-[0_0_20px_rgba(244,63,94,0.85)] animate-bounce'
                    : isBeingDragged
                    ? isLeft
                      ? 'bg-sky-400 text-slate-950 border-2 border-white shadow-[0_12px_30px_rgba(56,189,248,0.75)]'
                      : 'bg-rose-400 text-slate-950 border-2 border-white shadow-[0_12px_30px_rgba(251,113,133,0.75)]'
                    : isLeft
                    ? 'bg-gradient-to-b from-sky-50 to-sky-100 text-sky-950 border-2 border-sky-300 border-b-4 border-b-sky-500 shadow-md hover:scale-105'
                    : 'bg-gradient-to-b from-rose-50 to-rose-100 text-rose-950 border-2 border-rose-300 border-b-4 border-b-rose-500 shadow-md hover:scale-105'
                }`}
              >
                {tile.char}
              </button>
            );
          })}
        </div>

        {/* Single Open Drop Box Below Scrambled Letters (Matches User Sketch!) */}
        <div
          ref={isLeft ? leftDropBoxRef : rightDropBoxRef}
          className={`relative min-h-[68px] sm:min-h-[78px] rounded-2xl border-4 px-3 py-2 flex items-center justify-center gap-2 sm:gap-2.5 transition-all ${
            rejectState.active
              ? 'bg-rose-950/90 border-rose-500 shadow-[0_0_28px_rgba(244,63,94,0.8)] animate-[shake_0.35s_ease-in-out]'
              : isWinner
              ? 'bg-emerald-950/90 border-emerald-400 shadow-[0_0_32px_rgba(52,211,153,0.85)] scale-[1.02]'
              : isHovered
              ? isLeft
                ? 'bg-sky-950/85 border-sky-300 shadow-[0_0_26px_rgba(56,189,248,0.65)] scale-[1.01]'
                : 'bg-rose-950/85 border-rose-300 shadow-[0_0_26px_rgba(251,113,133,0.65)] scale-[1.01]'
              : isLeft
              ? 'bg-slate-950/85 border-sky-500/70 shadow-inner'
              : 'bg-slate-950/85 border-rose-500/70 shadow-inner'
          }`}
        >
          {placedChars.length === 0 && !rejectState.active ? (
            <div className="flex flex-col items-center justify-center text-center pointer-events-none">
              <span
                className={`text-xs sm:text-sm font-black uppercase tracking-widest ${
                  isLeft ? 'text-sky-400/70' : 'text-rose-400/70'
                }`}
              >
                DRAG OR TAP LETTERS IN ORDER
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-center flex-wrap gap-1.5 sm:gap-2 pointer-events-none">
              {placedChars.map((char, idx) => (
                <div
                  key={`placed_${side}_${idx}_${char}`}
                  className={`w-10 h-11 sm:w-12 sm:h-13 rounded-xl font-black text-2xl sm:text-3xl flex items-center justify-center border-2 border-b-4 shadow-lg animate-in zoom-in-75 duration-150 ${
                    isWinner
                      ? 'bg-emerald-400 text-slate-950 border-emerald-200 border-b-emerald-600'
                      : isLeft
                      ? 'bg-sky-400 text-slate-950 border-sky-200 border-b-sky-600'
                      : 'bg-rose-400 text-slate-950 border-rose-200 border-b-rose-600'
                  }`}
                >
                  {char}
                </div>
              ))}

              {/* Subtle next-letter target indicator inside the open box */}
              {placedChars.length < targetWord.length && (
                <div
                  className={`w-10 h-11 sm:w-12 sm:h-13 rounded-xl border-2 border-dashed flex items-center justify-center ${
                    isLeft
                      ? 'border-sky-400/50 bg-sky-500/10 text-sky-300/60'
                      : 'border-rose-400/50 bg-rose-500/10 text-rose-300/60'
                  }`}
                >
                  <span className="text-sm font-black">?</span>
                </div>
              )}
            </div>
          )}

          {/* Feedback Pill when a wrong letter is dragged into the box and springs back */}
          {rejectState.active && (
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-rose-600 text-white text-[10px] sm:text-xs font-black uppercase px-3 py-0.5 rounded-full border border-rose-200 shadow-lg whitespace-nowrap">
              Wrong letter! -10 HP
            </div>
          )}

          {/* Super Combo Banner when word is completed */}
          {isWinner && (
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-emerald-500 text-slate-950 text-[11px] sm:text-xs font-black uppercase px-3.5 py-0.5 rounded-full border border-white shadow-lg flex items-center gap-1 whitespace-nowrap">
              <Flame className="w-3.5 h-3.5 fill-current" />
              WORD COMPLETE! SUPER COMBO!
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="relative w-full h-full flex flex-col justify-center px-2 sm:px-4 py-1.5 select-none">
      {/* Tablet / Smart Board Only Notice if opened on a narrow portrait phone */}
      {isSmallPhoneViewport && !bypassTabletGuard && (
        <div className="absolute inset-0 z-50 bg-slate-950/95 backdrop-blur-md rounded-2xl flex flex-col items-center justify-center p-5 text-center border-2 border-amber-400/60">
          <MonitorSmartphone className="w-12 h-12 text-amber-400 mb-2 animate-pulse" />
          <h3 className="text-lg font-black text-white uppercase tracking-wide mb-1">
            Tablet or Smart Board Required
          </h3>
          <p className="text-xs text-slate-300 max-w-md mb-4">
            1-Word Flashcard Hamster Combat is designed for 2-player head-to-head drag-and-drop on a Tablet or Classroom Smart Board. Rotate your device to landscape or switch to a larger screen.
          </p>
          <button
            type="button"
            onClick={() => setBypassTabletGuard(true)}
            className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider hover:bg-amber-300 transition"
          >
            Continue in Landscape View
          </button>
        </div>
      )}

      {/* 3-Column Layout Matching the Sketch:
          [ Left Player Scrambled Letters + Drop Box ]  [ Center Picture / Clue ]  [ Right Player Scrambled Letters + Drop Box ]
      */}
      <div className="w-full h-full grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5 sm:gap-4">
        {/* LEFT PLAYER (1P) SPELL ZONE */}
        {renderPlayerSpellZone('left')}

        {/* CENTER PICTURE / CLUE ZONE (Between the two players, directly under the fighters) */}
        <div className="w-28 sm:w-40 md:w-44 flex flex-col items-center justify-center bg-slate-900/95 border-2 border-amber-400/60 rounded-2xl p-2 sm:p-3 shadow-[0_0_25px_rgba(251,191,36,0.2)]">
          <div className="text-[10px] sm:text-xs font-black uppercase tracking-widest text-amber-300 mb-1.5 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>
              WORD {wordIndex + 1}/{Math.max(1, totalWords)}
            </span>
          </div>

          {currentItem?.image && !imgError ? (
            /* Picture Clue Mode */
            <div className="relative w-20 h-20 sm:w-28 sm:h-28 rounded-2xl bg-white/95 border-2 border-amber-300 shadow-inner flex items-center justify-center overflow-hidden p-1.5">
              <img
                src={currentItem.image}
                alt="Word Clue"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-contain select-none pointer-events-none"
                draggable={false}
              />
            </div>
          ) : (
            /* No-Picture Mode: Pure Anagram Unscramble + Audio Pronunciation Button */
            <div className="w-full flex-1 flex flex-col items-center justify-center rounded-xl bg-slate-800/90 border border-slate-700 p-2 text-center">
              <button
                type="button"
                onClick={speakCurrentWord}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 border-b-4 border-amber-700 flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition mb-1.5"
                title="Listen to Word"
              >
                <Volume2 className="w-6 h-6 sm:w-7 sm:h-7" />
              </button>
              <span className="text-[10px] sm:text-xs font-black uppercase text-amber-200 tracking-wide">
                UNSCRAMBLE
              </span>
              <span className="text-[10px] font-bold text-slate-400">
                {targetWord.length} Letters
              </span>
              {currentItem?.hintText && (
                <span className="mt-1 text-[10px] font-bold text-sky-300 line-clamp-2">
                  “{currentItem.hintText}”
                </span>
              )}
            </div>
          )}

          {/* Audio helper button even when picture is present + reshuffle helper */}
          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={speakCurrentWord}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-[10px] sm:text-xs font-extrabold flex items-center gap-1 transition"
              title="Hear Pronunciation"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Listen</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const shuffleUnplaced = (prev: ScrambledTile[]) => {
                  const unplaced = prev.filter((t) => !t.placed);
                  for (let i = unplaced.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    const tmp = unplaced[i];
                    unplaced[i] = unplaced[j];
                    unplaced[j] = tmp;
                  }
                  let uIdx = 0;
                  return prev.map((t) => (t.placed ? t : unplaced[uIdx++]));
                };
                setLeftTiles(shuffleUnplaced);
                setRightTiles(shuffleUnplaced);
              }}
              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
              title="Reshuffle Letters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* RIGHT PLAYER (2P) SPELL ZONE */}
        {renderPlayerSpellZone('right')}
      </div>
    </div>
  );
};
