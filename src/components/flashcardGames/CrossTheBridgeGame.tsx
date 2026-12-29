import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Footprints,
  Music,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  FlashcardGameSharedProps,
  NormalizedFlashcard,
  shuffleArray,
} from './flashcardGameUtils';
import bridgeCharBoyImg from '../../assets/images/bridge_char_boy.jpg';
import bridgeCharGirlImg from '../../assets/images/bridge_char_girl.jpg';
import bridgeCharExplorerImg from '../../assets/images/bridge_char_explorer.jpg';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const PLANK_OPTIONS = [8, 12, 16] as const;

type CharacterId = 'boy' | 'girl' | 'hamster';

interface BridgeCharacterOption {
  id: CharacterId;
  label: string;
  src: string;
}

const BRIDGE_CHARACTERS: BridgeCharacterOption[] = [
  { id: 'boy', label: 'Leo', src: bridgeCharBoyImg },
  { id: 'girl', label: 'Mia', src: bridgeCharGirlImg },
  { id: 'hamster', label: 'Pip', src: bridgeCharExplorerImg },
];

// ============================================================================
// UNIFIED BRIDGE GEOMETRY (Single 1200x540 Coordinate Space)
// Guarantees 100% pixel-exact alignment between ropes, hangers, planks,
// plank numbers, cliff landings, and the walking character at every screen size.
// ============================================================================
const SCENE_W = 1200;
const SCENE_H = 540;
const BRIDGE_LEFT_X = 186;
const BRIDGE_RIGHT_X = 1014;
const BRIDGE_DECK_END_Y = 342; // Where bridge deck meets left & right wooden cliff landings
const BRIDGE_SAG_Y = 58; // Natural suspension curve sag at bridge center
const BRIDGE_RAIL_HEIGHT = 64; // Height of handrail rope above each plank

function getDeckPointSvg(t: number): { x: number; y: number } {
  const clamped = Math.max(0, Math.min(1, t));
  const x = BRIDGE_LEFT_X + clamped * (BRIDGE_RIGHT_X - BRIDGE_LEFT_X);
  const y = BRIDGE_DECK_END_Y + BRIDGE_SAG_Y * 4 * clamped * (1 - clamped);
  return { x, y };
}

function getRailPointSvg(t: number): { x: number; y: number } {
  const deck = getDeckPointSvg(t);
  return { x: deck.x, y: deck.y - BRIDGE_RAIL_HEIGHT };
}

function getCharacterAnchorSvg(pos: number, totalPlanks: number): { x: number; y: number } {
  if (pos <= 0) {
    // Standing squarely on the left grassy cliff landing
    return { x: 102, y: 334 };
  }
  if (pos > totalPlanks) {
    // Standing triumphantly on the right finish cliff beside the golden flag
    return { x: 1094, y: 334 };
  }
  const t = (pos - 0.5) / totalPlanks;
  return getDeckPointSvg(t);
}

// ============================================================================
// TRANSPARENT 3D CHARACTER CUTOUT HELPER (Flood-fills pure white backdrop)
// ============================================================================
const transparentSpriteCache = new Map<string, string>();

function useTransparentSprite(src: string): string {
  const [cutoutUrl, setCutoutUrl] = useState<string>(() => transparentSpriteCache.get(src) || src);

  useEffect(() => {
    const cached = transparentSpriteCache.get(src);
    if (cached) {
      setCutoutUrl(cached);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);

        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;

        const isNearWhite = (idx: number) => {
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          const minC = Math.min(r, g, b);
          const maxC = Math.max(r, g, b);
          return minC >= 224 && maxC - minC <= 26;
        };

        const enqueue = (x: number, y: number) => {
          if (x < 0 || x >= w || y < 0 || y >= h) return;
          const idx = y * w + x;
          if (visited[idx]) return;
          if (!isNearWhite(idx)) return;
          visited[idx] = 1;
          queue[tail++] = idx;
        };

        for (let x = 0; x < w; x++) {
          enqueue(x, 0);
          enqueue(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          enqueue(0, y);
          enqueue(w - 1, y);
        }

        while (head < tail) {
          const idx = queue[head++];
          const p = idx * 4;
          data[p + 3] = 0;

          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) enqueue(x - 1, y);
          if (x + 1 < w) enqueue(x + 1, y);
          if (y > 0) enqueue(x, y - 1);
          if (y + 1 < h) enqueue(x, y + 1);
        }

        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            if (visited[idx]) continue;
            const p = idx * 4;
            const touchesBg =
              visited[idx - 1] ||
              visited[idx + 1] ||
              visited[idx - w] ||
              visited[idx + w];
            if (!touchesBg) continue;
            const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
            if (lum > 205) {
              data[p + 3] = Math.round(Math.max(0, (242 - lum) * 4.5));
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const out = canvas.toDataURL('image/png');
        transparentSpriteCache.set(src, out);
        if (!cancelled) setCutoutUrl(out);
      } catch {}
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return cutoutUrl;
}

/**
 * Extracts ONLY clean playable vocabulary words from the flashcard deck.
 */
function extractPlayableBridgeWords(cards: NormalizedFlashcard[]): string[] {
  const seen = new Set<string>();
  const words: string[] = [];

  for (const card of cards) {
    const rawCandidates = [card.frontText, card.displayWord, card.backText];
    let picked = '';
    for (const cand of rawCandidates) {
      if (!cand || typeof cand !== 'string') continue;
      let cleaned = cand
        .replace(/\[(?:media|img):[^\]]+\]/gi, '')
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/\([^)]*\)/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (cleaned.includes(' — ')) cleaned = cleaned.split(' — ')[0].trim();
      else if (cleaned.includes(' - ')) cleaned = cleaned.split(' - ')[0].trim();

      const lettersOnly = cleaned.replace(/[^A-Za-z]/g, '');
      if (lettersOnly.length >= 2 && lettersOnly.length <= 24) {
        picked = cleaned;
        break;
      }
    }

    if (!picked) continue;
    const normalizedKey = picked.toLowerCase();
    if (!seen.has(normalizedKey)) {
      seen.add(normalizedKey);
      words.push(picked);
    }
  }

  return words;
}

// ============================================================================
// WEB AUDIO ADVENTURE MUSIC SEQUENCER + RICH BRIDGE SOUND EFFECTS ENGINE
// ============================================================================
let sharedBridgeAudioCtx: AudioContext | null = null;

function getBridgeAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedBridgeAudioCtx) sharedBridgeAudioCtx = new Ctx();
  if (sharedBridgeAudioCtx.state === 'suspended') {
    sharedBridgeAudioCtx.resume().catch(() => {});
  }
  return sharedBridgeAudioCtx;
}

// Cheerful pentatonic marimba adventure melody (16 eighth-note steps, C major / playful island-bridge feel)
const BGM_MELODY_HZ: Array<number | null> = [
  523.25, 659.25, 783.99, 659.25,
  880.0, null, 783.99, 659.25,
  587.33, 659.25, 783.99, 1046.5,
  880.0, 783.99, 659.25, null,
];
const BGM_BASS_HZ: Array<number | null> = [
  130.81, null, 196.0, null,
  174.61, null, 130.81, null,
  146.83, null, 196.0, null,
  130.81, null, 196.0, null,
];

function playBgmStep(stepIdx: number) {
  try {
    const ctx = getBridgeAudioCtx();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const melodyHz = BGM_MELODY_HZ[stepIdx % BGM_MELODY_HZ.length];
    const bassHz = BGM_BASS_HZ[stepIdx % BGM_BASS_HZ.length];

    // Warm wooden marimba melody voice
    if (melodyHz) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(melodyHz, now);
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.048, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // Soft plucked adventure bass voice
    if (bassHz) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bassHz, now);
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    // Gentle upbeat wooden shaker tick on off-beats
    if (stepIdx % 2 === 1) {
      const len = Math.floor(ctx.sampleRate * 0.028);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.014, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
      noise.connect(hp);
      hp.connect(g);
      g.connect(ctx.destination);
      noise.start(now);
    }
  } catch {}
}

function playBridgeSfx(
  kind: 'key-tap' | 'step' | 'word-clear' | 'fall' | 'respawn' | 'victory',
  enabled: boolean,
  stepRatio = 0
) {
  if (!enabled) return;
  try {
    const ctx = getBridgeAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'key-tap') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } else if (kind === 'step') {
      // 1. Hollow wooden plank footstep *thock*
      const thock = ctx.createOscillator();
      const thockGain = ctx.createGain();
      thock.type = 'triangle';
      thock.frequency.setValueAtTime(195, now);
      thock.frequency.exponentialRampToValueAtTime(92, now + 0.075);
      thockGain.gain.setValueAtTime(0.22, now);
      thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      thock.connect(thockGain);
      thockGain.connect(ctx.destination);
      thock.start(now);
      thock.stop(now + 0.09);

      // 2. Pitch-climbing marimba reward sparkle (gets higher as you approach the finish!)
      const pitchBoost = 1 + Math.min(0.45, Math.max(0, stepRatio) * 0.42);
      const notes = [523.25 * pitchBoost, 659.25 * pitchBoost, 783.99 * pitchBoost];
      notes.forEach((freq, i) => {
        const t = now + 0.03 + i * 0.05;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.21);
      });
    } else if (kind === 'word-clear') {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      chord.forEach((freq, i) => {
        const t = now + i * 0.058;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.2, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    } else if (kind === 'fall') {
      // 1. Sharp wooden plank SNAP crack
      const snapLen = Math.floor(ctx.sampleRate * 0.08);
      const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
      const snapData = snapBuf.getChannelData(0);
      for (let i = 0; i < snapLen; i++) {
        snapData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
      }
      const snapSrc = ctx.createBufferSource();
      snapSrc.buffer = snapBuf;
      const snapFilter = ctx.createBiquadFilter();
      snapFilter.type = 'bandpass';
      snapFilter.frequency.setValueAtTime(1600, now);
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.32, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      snapSrc.connect(snapFilter);
      snapFilter.connect(snapGain);
      snapGain.connect(ctx.destination);
      snapSrc.start(now);

      // 2. Comic cartoon descending fall whistle (starts right after brief hang-time)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(780, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(145, now + 0.56);
      gain.gain.setValueAtTime(0.001, now + 0.12);
      gain.gain.linearRampToValueAtTime(0.21, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + 0.12);
      osc.stop(now + 0.6);

      // 3. Big frothy river water SPLASH + water plop synced to visual impact at t + 0.53s
      const splashTime = now + 0.53;
      const splashLen = Math.floor(ctx.sampleRate * 0.46);
      const splashBuf = ctx.createBuffer(1, splashLen, ctx.sampleRate);
      const splashData = splashBuf.getChannelData(0);
      for (let i = 0; i < splashLen; i++) {
        splashData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.15));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = splashBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1120, splashTime);
      filter.frequency.exponentialRampToValueAtTime(420, splashTime + 0.42);
      filter.Q.setValueAtTime(0.75, splashTime);
      const splashGain = ctx.createGain();
      splashGain.gain.setValueAtTime(0.34, splashTime);
      splashGain.gain.exponentialRampToValueAtTime(0.001, splashTime + 0.45);
      noise.connect(filter);
      filter.connect(splashGain);
      splashGain.connect(ctx.destination);
      noise.start(splashTime);

      // Low water "bloop / plop" impact tone
      const plopOsc = ctx.createOscillator();
      const plopGain = ctx.createGain();
      plopOsc.type = 'sine';
      plopOsc.frequency.setValueAtTime(240, splashTime);
      plopOsc.frequency.exponentialRampToValueAtTime(82, splashTime + 0.18);
      plopGain.gain.setValueAtTime(0.22, splashTime);
      plopGain.gain.exponentialRampToValueAtTime(0.001, splashTime + 0.2);
      plopOsc.connect(plopGain);
      plopGain.connect(ctx.destination);
      plopOsc.start(splashTime);
      plopOsc.stop(splashTime + 0.22);
    } else if (kind === 'respawn') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (kind === 'victory') {
      const fanfare = [
        { f: 523.25, t: 0, d: 0.16 },
        { f: 659.25, t: 0.11, d: 0.16 },
        { f: 783.99, t: 0.22, d: 0.18 },
        { f: 1046.5, t: 0.34, d: 0.55 },
        { f: 1318.51, t: 0.46, d: 0.6 },
        { f: 1567.98, t: 0.58, d: 0.65 },
      ];
      fanfare.forEach(({ f, t, d }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + t);
        gain.gain.setValueAtTime(0.001, now + t);
        gain.gain.linearRampToValueAtTime(0.22, now + t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + t + d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + t);
        osc.stop(now + t + d + 0.03);
      });
    }
  } catch {}
}

type CharacterAnimState = 'idle' | 'hopping' | 'falling' | 'respawning' | 'crossed';

export const CrossTheBridgeGame: React.FC<FlashcardGameSharedProps> = ({
  cards,
  teams,
  activeTeamIndex,
  onAwardTeam,
  onNextTurn,
  onSpeakText,
  onTriggerConfetti,
  onShowPodium,
}) => {
  const playableWords = useMemo(() => extractPlayableBridgeWords(cards), [cards]);

  const [totalPlanks, setTotalPlanks] = useState<number>(12);
  const [selectedCharId, setSelectedCharId] = useState<CharacterId>('boy');

  // Music & SFX Controls
  const [musicEnabled, setMusicEnabled] = useState<boolean>(true);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const sfxEnabledRef = useRef<boolean>(true);
  sfxEnabledRef.current = sfxEnabled;
  const bgmStepRef = useRef<number>(0);

  // Word queue cycling endlessly through shuffled flashcard words until the bridge is crossed
  const [wordQueue, setWordQueue] = useState<string[]>(() => shuffleArray(playableWords));
  const [wordCursor, setWordCursor] = useState<number>(0);

  // Bridge & word progression state
  const [plankIndex, setPlankIndex] = useState<number>(0);
  const [guessedLetters, setGuessedLetters] = useState<string[]>([]);
  const [wrongLetterFlash, setWrongLetterFlash] = useState<string | null>(null);
  const [crackedPlankIdx, setCrackedPlankIdx] = useState<number | null>(null);
  const [fallTargetPlank, setFallTargetPlank] = useState<number | null>(null);
  const [showSplashBurst, setShowSplashBurst] = useState<boolean>(false);
  const [recentStepPlank, setRecentStepPlank] = useState<number | null>(null);
  const [charAnim, setCharAnim] = useState<CharacterAnimState>('idle');
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'neutral' | 'good' | 'bad' | 'win';
    text: string;
  } | null>(null);
  const [wordsCompleted, setWordsCompleted] = useState<string[]>([]);
  const [fallsCount, setFallsCount] = useState<number>(0);
  const [isWordSolvedPause, setIsWordSolvedPause] = useState<boolean>(false);
  const [isBridgeCrossed, setIsBridgeCrossed] = useState<boolean>(false);

  const timersRef = useRef<number[]>([]);
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  // Cheerful adventure background music loop (~112 BPM eighth-note pulse = 265ms)
  useEffect(() => {
    if (!musicEnabled || isBridgeCrossed) return;
    const intervalId = window.setInterval(() => {
      playBgmStep(bgmStepRef.current);
      bgmStepRef.current = (bgmStepRef.current + 1) % BGM_MELODY_HZ.length;
    }, 265);
    return () => window.clearInterval(intervalId);
  }, [musicEnabled, isBridgeCrossed]);

  // Reset queue whenever the flashcard deck changes
  useEffect(() => {
    clearAllTimers();
    setWordQueue(shuffleArray(playableWords));
    setWordCursor(0);
    setPlankIndex(0);
    setGuessedLetters([]);
    setWrongLetterFlash(null);
    setCrackedPlankIdx(null);
    setRecentStepPlank(null);
    setCharAnim('idle');
    setStatusBanner(null);
    setWordsCompleted([]);
    setFallsCount(0);
    setIsWordSolvedPause(false);
    setIsBridgeCrossed(false);
  }, [playableWords, clearAllTimers]);

  const currentWord = wordQueue[wordCursor] || playableWords[0] || '';
  const currentWordUpper = currentWord.toUpperCase();

  const requiredLetters = useMemo(() => {
    const set = new Set<string>();
    for (const ch of currentWordUpper) {
      if (ch >= 'A' && ch <= 'Z') set.add(ch);
    }
    return set;
  }, [currentWordUpper]);

  const activeChar =
    BRIDGE_CHARACTERS.find((c) => c.id === selectedCharId) || BRIDGE_CHARACTERS[0];
  const activeCharCutout = useTransparentSprite(activeChar.src);
  const activeTeam = teams[activeTeamIndex] || teams[0];

  const loadNextWord = useCallback(() => {
    if (playableWords.length === 0) return;
    setGuessedLetters([]);
    setWrongLetterFlash(null);
    setIsWordSolvedPause(false);

    setWordCursor((prevCursor) => {
      const nextCursor = prevCursor + 1;
      if (nextCursor < wordQueue.length) {
        return nextCursor;
      }
      const lastWord = wordQueue[prevCursor];
      let fresh = shuffleArray(playableWords);
      if (fresh.length > 1 && fresh[0] === lastWord) {
        fresh = [...fresh.slice(1), fresh[0]];
      }
      setWordQueue(fresh);
      return 0;
    });
  }, [playableWords, wordQueue]);

  const handleRestartBridge = useCallback(
    (nextPlankCount?: number) => {
      clearAllTimers();
      if (typeof nextPlankCount === 'number') {
        setTotalPlanks(nextPlankCount);
      }
      setWordQueue(shuffleArray(playableWords));
      setWordCursor(0);
      setPlankIndex(0);
      setGuessedLetters([]);
      setWrongLetterFlash(null);
      setCrackedPlankIdx(null);
      setRecentStepPlank(null);
      setCharAnim('idle');
      setFallTargetPlank(null);
      setShowSplashBurst(false);
      setStatusBanner(null);
      setWordsCompleted([]);
      setFallsCount(0);
      setIsWordSolvedPause(false);
      setIsBridgeCrossed(false);
    },
    [clearAllTimers, playableWords]
  );

  const handleSelectLetter = useCallback(
    (rawLetter: string) => {
      // Unlock Web Audio context on first user click so BGM + SFX start immediately
      getBridgeAudioCtx();

      const letter = rawLetter.toUpperCase();
      if (!currentWordUpper) return;
      if (charAnim === 'falling' || charAnim === 'respawning' || isWordSolvedPause || isBridgeCrossed) return;
      if (guessedLetters.includes(letter)) return;

      if (requiredLetters.has(letter)) {
        const nextGuessed = [...guessedLetters, letter];
        setGuessedLetters(nextGuessed);
        setWrongLetterFlash(null);

        const nextPlank = plankIndex + 1;
        const allLettersFound = Array.from(requiredLetters).every((l) =>
          nextGuessed.includes(l)
        );
        const reachedGoal = nextPlank > totalPlanks;

        setPlankIndex(Math.min(nextPlank, totalPlanks + 1));
        setRecentStepPlank(nextPlank);
        setCharAnim(reachedGoal ? 'crossed' : 'hopping');

        if (reachedGoal) {
          playBridgeSfx('victory', sfxEnabledRef.current);
          setIsBridgeCrossed(true);
          setGuessedLetters(Array.from(requiredLetters));
          setWordsCompleted((prev) =>
            prev.includes(currentWord) ? prev : [...prev, currentWord]
          );
          setStatusBanner({
            tone: 'win',
            text: `Bridge Crossed! "${currentWord}" completed!`,
          });
          onAwardTeam(activeTeamIndex, 50, 'Bridge Crossed', false);
          onTriggerConfetti('win');
          onSpeakText(currentWord, 0.95);
          return;
        }

        if (allLettersFound) {
          playBridgeSfx('word-clear', sfxEnabledRef.current);
          setIsWordSolvedPause(true);
          setWordsCompleted((prev) => [...prev, currentWord]);
          setStatusBanner({
            tone: 'good',
            text: `Awesome! "${currentWord}" — Next word coming up!`,
          });
          onAwardTeam(activeTeamIndex, 20, currentWord, false);
          onTriggerConfetti('match');
          onSpeakText(currentWord, 0.95);

          scheduleTimer(() => {
            setCharAnim('idle');
            setRecentStepPlank(null);
          }, 360);

          scheduleTimer(() => {
            setStatusBanner(null);
            loadNextWord();
          }, 1250);
        } else {
          playBridgeSfx('step', sfxEnabledRef.current, nextPlank / totalPlanks);
          setStatusBanner({
            tone: 'good',
            text: `Nice! "${letter}" is in the word — Step forward!`,
          });
          scheduleTimer(() => {
            setCharAnim('idle');
            setRecentStepPlank(null);
          }, 340);
          scheduleTimer(() => {
            setStatusBanner((prev) => (prev?.tone === 'good' ? null : prev));
          }, 950);
        }
      } else {
        // WRONG LETTER -> plank snaps in two, character hangs, tumbles into the river with animated splash, then bounces back to start!
        const targetPlank = Math.min(totalPlanks, Math.max(1, plankIndex === 0 ? 1 : plankIndex));
        playBridgeSfx('fall', sfxEnabledRef.current);
        setWrongLetterFlash(letter);
        setCrackedPlankIdx(targetPlank);
        setFallTargetPlank(targetPlank);
        setShowSplashBurst(false);
        setCharAnim('falling');
        setFallsCount((c) => c + 1);
        setStatusBanner({
          tone: 'bad',
          text: `Oh no! "${letter}" is not in the word — Try again from the start!`,
        });

        // Trigger visual water splash burst right when the character hits the river surface
        scheduleTimer(() => {
          setShowSplashBurst(true);
        }, 530);

        // Respawn character back at the left cliff with a playful bounce
        scheduleTimer(() => {
          setPlankIndex(0);
          setFallTargetPlank(null);
          setGuessedLetters([]);
          setWrongLetterFlash(null);
          setCrackedPlankIdx(null);
          setShowSplashBurst(false);
          setRecentStepPlank(null);
          setCharAnim('respawning');
          playBridgeSfx('respawn', sfxEnabledRef.current);
          setStatusBanner({
            tone: 'neutral',
            text: 'Back at the start! Pick a letter to cross the bridge.',
          });
          if (teams.length > 1) {
            onNextTurn();
          }
          scheduleTimer(() => {
            setCharAnim((prev) => (prev === 'respawning' ? 'idle' : prev));
          }, 450);
          scheduleTimer(() => {
            setStatusBanner((prev) => (prev?.tone === 'neutral' ? null : prev));
          }, 1600);
        }, 1380);
      }
    },
    [
      activeTeamIndex,
      charAnim,
      currentWord,
      currentWordUpper,
      guessedLetters,
      isBridgeCrossed,
      isWordSolvedPause,
      loadNextWord,
      onAwardTeam,
      onNextTurn,
      onSpeakText,
      onTriggerConfetti,
      plankIndex,
      requiredLetters,
      scheduleTimer,
      teams.length,
      totalPlanks,
    ]
  );

  // Physical keyboard support (A–Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleSelectLetter(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectLetter]);

  // Exact SVG-to-Percentage coordinates for character & splash (100% locked to the SVG bridge!)
  // During a fall, always lock onto the breaking plank (even from Step 0) so the character plunges straight into the river!
  const effectivePlankIndex =
    charAnim === 'falling' && fallTargetPlank !== null ? fallTargetPlank : plankIndex;
  const charAnchor = getCharacterAnchorSvg(effectivePlankIndex, totalPlanks);
  const charLeftPct = (charAnchor.x / SCENE_W) * 100;
  const charTopPct = (charAnchor.y / SCENE_H) * 100;

  // Build smooth SVG quadratic paths matching our exact catenary formula:
  // For y(t) = y0 + 4*sag*t*(1-t), the quadratic Bezier control point is at y0 + 2*sag!
  const deckRopePath = `M ${BRIDGE_LEFT_X},${BRIDGE_DECK_END_Y} Q ${(BRIDGE_LEFT_X + BRIDGE_RIGHT_X) / 2},${
    BRIDGE_DECK_END_Y + BRIDGE_SAG_Y * 2
  } ${BRIDGE_RIGHT_X},${BRIDGE_DECK_END_Y}`;
  const backDeckRopePath = `M ${BRIDGE_LEFT_X},${BRIDGE_DECK_END_Y - 12} Q ${(BRIDGE_LEFT_X + BRIDGE_RIGHT_X) / 2},${
    BRIDGE_DECK_END_Y - 12 + BRIDGE_SAG_Y * 2
  } ${BRIDGE_RIGHT_X},${BRIDGE_DECK_END_Y - 12}`;
  const topRailRopePath = `M ${BRIDGE_LEFT_X},${BRIDGE_DECK_END_Y - BRIDGE_RAIL_HEIGHT} Q ${(BRIDGE_LEFT_X + BRIDGE_RIGHT_X) / 2},${
    BRIDGE_DECK_END_Y - BRIDGE_RAIL_HEIGHT + BRIDGE_SAG_Y * 2
  } ${BRIDGE_RIGHT_X},${BRIDGE_DECK_END_Y - BRIDGE_RAIL_HEIGHT}`;
  const backRailRopePath = `M ${BRIDGE_LEFT_X},${BRIDGE_DECK_END_Y - BRIDGE_RAIL_HEIGHT - 10} Q ${(BRIDGE_LEFT_X + BRIDGE_RIGHT_X) / 2},${
    BRIDGE_DECK_END_Y - BRIDGE_RAIL_HEIGHT - 10 + BRIDGE_SAG_Y * 2
  } ${BRIDGE_RIGHT_X},${BRIDGE_DECK_END_Y - BRIDGE_RAIL_HEIGHT - 10}`;

  if (playableWords.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border-2 border-sky-200 p-8 text-center shadow-xl space-y-4">
          <Footprints className="w-12 h-12 text-sky-600 mx-auto" />
          <h3 className="text-2xl font-black text-slate-900">No Words Found</h3>
          <p className="text-sm font-semibold text-slate-600">
            Add flashcards with English words (A–Z) to play Cross the Bridge.
          </p>
        </div>
      </div>
    );
  }

  const wordTokens = currentWordUpper.split(' ').filter(Boolean);
  const progressPct = Math.min(100, Math.round((plankIndex / (totalPlanks + 1)) * 100));
  const plankWidthSvg = Math.max(36, Math.min(76, (BRIDGE_RIGHT_X - BRIDGE_LEFT_X) / totalPlanks - 7));

  return (
    <div className="flex-1 w-full max-w-[1680px] mx-auto px-3 sm:px-6 pb-3 flex flex-col gap-2.5 min-h-0 overflow-hidden select-none">
      {/* Compact Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-2 text-white shadow-lg shrink-0">
        <div className="flex items-center gap-3 flex-wrap text-xs sm:text-sm font-bold">
          <span className="font-black text-amber-300 text-sm sm:text-base">
            Cross the Bridge
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-200 tabular-nums">
            Step{' '}
            <span className="text-emerald-300 font-black">
              {Math.min(plankIndex, totalPlanks + 1)}/{totalPlanks + 1}
            </span>
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="text-slate-200 tabular-nums">
            Words <span className="text-sky-300 font-black">{wordsCompleted.length}</span>
          </span>
          {activeTeam && (
            <>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="text-amber-200">{activeTeam.name}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Character Switcher */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-white/15 rounded-xl p-1">
            {BRIDGE_CHARACTERS.map((char) => {
              const active = char.id === selectedCharId;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => {
                    playBridgeSfx('key-tap', sfxEnabled);
                    setSelectedCharId(char.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {char.label}
                </button>
              );
            })}
          </div>

          {/* Bridge Length Selector */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-white/15 rounded-xl p-1">
            {PLANK_OPTIONS.map((count) => {
              const active = totalPlanks === count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => {
                    playBridgeSfx('key-tap', sfxEnabled);
                    handleRestartBridge(count);
                  }}
                  title={`${count} bridge planks`}
                  className={`px-2 py-1 rounded-lg text-xs font-extrabold tabular-nums transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {count} Steps
                </button>
              );
            })}
          </div>

          {/* Adventure Music Toggle */}
          <button
            type="button"
            onClick={() => {
              getBridgeAudioCtx();
              setMusicEnabled((prev) => !prev);
            }}
            title={musicEnabled ? 'Turn background music off' : 'Turn background music on'}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              musicEnabled
                ? 'bg-emerald-600/85 border-emerald-300/60 text-white'
                : 'bg-slate-900/90 border-white/15 text-slate-400 hover:text-white'
            }`}
          >
            <Music size={14} />
            <span className="hidden sm:inline">{musicEnabled ? 'Music On' : 'Music Off'}</span>
          </button>

          {/* Sound Effects Toggle */}
          <button
            type="button"
            onClick={() => {
              getBridgeAudioCtx();
              setSfxEnabled((prev) => !prev);
            }}
            title={sfxEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              sfxEnabled
                ? 'bg-sky-600/85 border-sky-300/60 text-white'
                : 'bg-slate-900/90 border-white/15 text-slate-400 hover:text-white'
            }`}
          >
            {sfxEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span className="hidden md:inline">{sfxEnabled ? 'SFX On' : 'SFX Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentWord) onSpeakText(currentWord, 0.9);
            }}
            title="Hear pronunciation hint"
            className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-sky-300 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Volume2 size={14} />
            <span className="hidden sm:inline">Hint Audio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (charAnim === 'falling' || isBridgeCrossed) return;
              playBridgeSfx('key-tap', sfxEnabled);
              loadNextWord();
            }}
            title="Skip to another word"
            className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-slate-200 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <SkipForward size={14} />
            <span className="hidden sm:inline">Skip Word</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playBridgeSfx('key-tap', sfxEnabled);
              handleRestartBridge();
            }}
            title="Restart from left cliff"
            className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-slate-200 hover:text-white transition cursor-pointer"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* MAIN SCENIC BRIDGE + HIDDEN WORD STAGE (Unified 1200x540 Coordinate Space) */}
      <div
        className={`relative flex-1 min-h-[320px] rounded-3xl border-[3px] border-white/90 shadow-[0_22px_54px_rgba(12,45,87,0.38)] overflow-hidden bg-[#7dd3fc] ${
          charAnim === 'falling' && !showSplashBurst ? 'animate-bridge-stage-shake' : ''
        }`}
      >
        {/* LAYER 1: COMPLETE SCENIC WORLD + PIXEL-LOCKED 3D SUSPENSION BRIDGE + NUMBERED PLANKS */}
        <svg
          viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="cbSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="48%" stopColor="#93ddff" />
              <stop offset="100%" stopColor="#e0f6ff" />
            </linearGradient>
            <radialGradient id="cbSunGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#fde047" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="cbMountainBack" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="cbMountainMid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#16a34a" stopOpacity="0.3" />
            </linearGradient>
            <linearGradient id="cbRiverGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="28%" stopColor="#0ea5e9" />
              <stop offset="72%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#075985" />
            </linearGradient>
            <linearGradient id="cbCliffGrass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#74d85b" />
              <stop offset="55%" stopColor="#3db34a" />
              <stop offset="100%" stopColor="#238636" />
            </linearGradient>
            <linearGradient id="cbCliffRock" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9a643b" />
              <stop offset="45%" stopColor="#7c4d2b" />
              <stop offset="100%" stopColor="#523019" />
            </linearGradient>
            <linearGradient id="cbPostWood" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#c48a54" />
              <stop offset="50%" stopColor="#9c6434" />
              <stop offset="100%" stopColor="#6f431f" />
            </linearGradient>
            <linearGradient id="cbPlankNormal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e3aa72" />
              <stop offset="55%" stopColor="#bd7c44" />
              <stop offset="100%" stopColor="#8d5528" />
            </linearGradient>
            <linearGradient id="cbPlankPassed" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="cbPlankCracked" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
          </defs>

          {/* Sky Backdrop */}
          <rect width={SCENE_W} height={SCENE_H} fill="url(#cbSkyGrad)" />

          {/* Warm Sun & Soft Radiance */}
          <circle cx="1095" cy="76" r="105" fill="url(#cbSunGlow)" />
          <circle cx="1095" cy="76" r="42" fill="#fef08a" />
          <circle cx="1095" cy="76" r="32" fill="#facc15" />

          {/* Fluffy Layered Clouds */}
          <g fill="#ffffff" opacity="0.93">
            <ellipse cx="122" cy="76" rx="52" ry="20" />
            <ellipse cx="156" cy="64" rx="38" ry="22" />
            <ellipse cx="88" cy="72" rx="30" ry="16" />

            <ellipse cx="972" cy="96" rx="58" ry="20" />
            <ellipse cx="1010" cy="84" rx="40" ry="22" />
            <ellipse cx="938" cy="92" rx="32" ry="16" />

            <ellipse cx="320" cy="118" rx="36" ry="13" opacity="0.72" />
            <ellipse cx="346" cy="112" rx="24" ry="13" opacity="0.72" />
          </g>

          {/* Distant Rolling Mountains & Valley */}
          <path
            d="M0,335 Q160,185 350,295 T760,260 T1110,275 L1200,255 L1200,540 L0,540 Z"
            fill="url(#cbMountainBack)"
          />
          <path
            d="M0,360 Q220,245 470,335 T920,315 T1200,340 L1200,540 L0,540 Z"
            fill="url(#cbMountainMid)"
          />

          {/* Sparkling Canyon River Below the Bridge */}
          <rect x="0" y="420" width={SCENE_W} height="120" fill="url(#cbRiverGrad)" />
          {/* Sunlit river shimmer bands */}
          <g stroke="#e0f2fe" strokeLinecap="round" opacity="0.58">
            <line x1="230" y1="444" x2="345" y2="444" strokeWidth="4" />
            <line x1="455" y1="468" x2="615" y2="468" strokeWidth="4.5" />
            <line x1="710" y1="442" x2="845" y2="442" strokeWidth="4" />
            <line x1="875" y1="484" x2="985" y2="484" strokeWidth="3.5" />
            <line x1="275" y1="498" x2="415" y2="498" strokeWidth="3.5" />
            <line x1="560" y1="514" x2="735" y2="514" strokeWidth="4" />
          </g>
          {/* Whitewater foam along cliff edges */}
          <g fill="#e0f2fe" opacity="0.7">
            <ellipse cx="204" cy="436" rx="18" ry="4" />
            <ellipse cx="195" cy="466" rx="14" ry="3.5" />
            <ellipse cx="996" cy="436" rx="18" ry="4" />
            <ellipse cx="1005" cy="466" rx="14" ry="3.5" />
          </g>

          {/* Left Grassy Cliff (Start) + Pine Trees & Flowers */}
          <g>
            {/* Pine trees on left ridge */}
            <polygon points="36,248 16,312 56,312" fill="#1e7e34" />
            <polygon points="36,226 20,278 52,278" fill="#2b9348" />
            <polygon points="68,266 52,316 84,316" fill="#238636" />

            {/* Rocky cliff face */}
            <path
              d="M0,328 C90,322 162,332 204,358 L192,540 L0,540 Z"
              fill="url(#cbCliffRock)"
            />
            {/* Rock texture strata */}
            <path d="M18,410 Q88,396 168,418" stroke="#5c381f" strokeWidth="4" fill="none" opacity="0.5" />
            <path d="M28,468 Q105,454 176,474" stroke="#452714" strokeWidth="4" fill="none" opacity="0.45" />
            {/* Lush grass overhang */}
            <path
              d="M0,324 C92,318 168,328 208,354 C178,369 144,358 112,366 C74,376 36,362 0,368 Z"
              fill="url(#cbCliffGrass)"
              stroke="#1e7e34"
              strokeWidth="3"
            />
            {/* Wildflowers */}
            <circle cx="52" cy="346" r="4" fill="#fef08a" />
            <circle cx="76" cy="350" r="3.5" fill="#fb7185" />
            <circle cx="132" cy="348" r="3.5" fill="#ffffff" />
          </g>

          {/* Right Grassy Cliff (Finish Goal) + Pine Trees & Golden Flag */}
          <g>
            <polygon points="1164,248 1144,312 1184,312" fill="#1e7e34" />
            <polygon points="1164,226 1148,278 1180,278" fill="#2b9348" />

            {/* Rocky cliff face */}
            <path
              d="M1200,328 C1110,322 1038,332 996,358 L1008,540 L1200,540 Z"
              fill="url(#cbCliffRock)"
            />
            <path d="M1182,410 Q1112,396 1032,418" stroke="#5c381f" strokeWidth="4" fill="none" opacity="0.5" />
            <path d="M1172,468 Q1095,454 1024,474" stroke="#452714" strokeWidth="4" fill="none" opacity="0.45" />
            {/* Lush grass overhang */}
            <path
              d="M1200,324 C1108,318 1032,328 992,354 C1022,369 1056,358 1088,366 C1126,376 1164,362 1200,368 Z"
              fill="url(#cbCliffGrass)"
              stroke="#1e7e34"
              strokeWidth="3"
            />
            <circle cx="1146" cy="346" r="4" fill="#fef08a" />
            <circle cx="1076" cy="349" r="3.5" fill="#fb7185" />

            {/* Finish Flag Pole & Pennant */}
            <line
              x1="1132"
              y1="226"
              x2="1132"
              y2="334"
              stroke="#5c381f"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <circle cx="1132" cy="224" r="6" fill="#facc15" stroke="#92400e" strokeWidth="2" />
            <path
              d="M1135,230 Q1164,238 1192,248 Q1162,258 1135,268 Z"
              fill={isBridgeCrossed ? '#facc15' : '#f97316'}
              stroke="#9a3412"
              strokeWidth="2.5"
            />
            <circle cx="1152" cy="249" r="5" fill="#fef9c3" />
          </g>

          {/* ===== SUSPENSION BRIDGE BACK ROPES & BACK HANGERS (Behind Planks) ===== */}
          <path
            d={backRailRopePath}
            fill="none"
            stroke="#8b5a2b"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.75"
          />
          <path
            d={backDeckRopePath}
            fill="none"
            stroke="#6f431f"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* Left & Right Timber Anchor Towers + Coiled Rope Ties */}
          <g stroke="#4a2b13" strokeWidth="3">
            {/* Left Anchor Posts */}
            <rect x="148" y="246" width="24" height="106" rx="9" fill="url(#cbPostWood)" />
            <rect x="176" y="256" width="22" height="102" rx="8" fill="url(#cbPostWood)" />
            {/* Wooden landing deck beam */}
            <rect x="132" y="330" width="76" height="18" rx="6" fill="#b4743e" />
            {/* Rope lashings */}
            <rect x="146" y="272" width="28" height="10" rx="4" fill="#d99b52" strokeWidth="2" />
            <rect x="174" y="278" width="26" height="10" rx="4" fill="#d99b52" strokeWidth="2" />

            {/* Right Anchor Posts */}
            <rect x="1028" y="246" width="24" height="106" rx="9" fill="url(#cbPostWood)" />
            <rect x="1002" y="256" width="22" height="102" rx="8" fill="url(#cbPostWood)" />
            {/* Wooden landing deck beam */}
            <rect x="992" y="330" width="76" height="18" rx="6" fill="#b4743e" />
            {/* Rope lashings */}
            <rect x="1026" y="272" width="28" height="10" rx="4" fill="#d99b52" strokeWidth="2" />
            <rect x="1000" y="278" width="26" height="10" rx="4" fill="#d99b52" strokeWidth="2" />
          </g>

          {/* Vertical Rope Hangers tied directly from upper rail DOWN TO each plank */}
          {Array.from({ length: totalPlanks }).map((_, i) => {
            const t = (i + 0.5) / totalPlanks;
            const deck = getDeckPointSvg(t);
            const rail = getRailPointSvg(t);
            const isCracked = crackedPlankIdx === i + 1 && charAnim === 'falling';
            return (
              <g key={`hanger_${i}`} opacity={isCracked ? 0.35 : 0.92}>
                <line
                  x1={deck.x - plankWidthSvg * 0.36}
                  y1={rail.y}
                  x2={deck.x - plankWidthSvg * 0.36}
                  y2={deck.y + 4}
                  stroke="#9c6633"
                  strokeWidth="3"
                />
                <line
                  x1={deck.x + plankWidthSvg * 0.36}
                  y1={rail.y}
                  x2={deck.x + plankWidthSvg * 0.36}
                  y2={deck.y + 4}
                  stroke="#7c4a21"
                  strokeWidth="3"
                />
              </g>
            );
          })}

          {/* Primary Front Suspension Cables (Top Handrail & Under-Deck Support Rope) */}
          <path
            d={topRailRopePath}
            fill="none"
            stroke="#5c3518"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d={topRailRopePath}
            fill="none"
            stroke="#b67d43"
            strokeWidth="3"
            strokeDasharray="10 6"
            strokeLinecap="round"
          />
          <path
            d={deckRopePath}
            fill="none"
            stroke="#4d2c14"
            strokeWidth="7"
            strokeLinecap="round"
          />

          {/* ===== PIXEL-LOCKED 3D WOODEN PLANKS WITH CARVED STEP NUMBERS ===== */}
          {Array.from({ length: totalPlanks }).map((_, i) => {
            const stepNum = i + 1;
            const t = (i + 0.5) / totalPlanks;
            const pt = getDeckPointSvg(t);
            // Natural slight slope angle matching the derivative of the catenary curve
            const slopeDeg = ((BRIDGE_SAG_Y * 4 * (1 - 2 * t)) / (BRIDGE_RIGHT_X - BRIDGE_LEFT_X)) * 54;
            const isPassed = plankIndex >= stepNum;
            const isCurrent = plankIndex === stepNum && charAnim !== 'falling';
            const isJustStepped = recentStepPlank === stepNum;
            const isCracked = crackedPlankIdx === stepNum && charAnim === 'falling';

            const w = plankWidthSvg;
            const h = 24;

            if (isCracked) {
              const halfW = w / 2;
              return (
                <g
                  key={`svg_plank_broken_${stepNum}_${fallsCount}`}
                  transform={`translate(${pt.x}, ${pt.y}) rotate(${slopeDeg})`}
                >
                  {/* Left Broken Plank Half */}
                  <g className="animate-bridge-plank-left">
                    <path
                      d={`M ${-halfW},${-h / 2 + 5} L -1,${-h / 2 + 5} L 3,1 L -3,8 L 1,${h / 2 + 5} L ${-halfW},${h / 2 + 5} Z`}
                      fill="#881337"
                    />
                    <path
                      d={`M ${-halfW},${-h / 2} L -1,${-h / 2} L 3,-3 L -3,4 L 1,${h / 2} L ${-halfW},${h / 2} Z`}
                      fill="url(#cbPlankCracked)"
                      stroke="#4a2b13"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                    <circle cx={-w * 0.36} cy={0} r={2.4} fill="#4a2b13" opacity="0.7" />
                  </g>

                  {/* Right Broken Plank Half */}
                  <g className="animate-bridge-plank-right">
                    <path
                      d={`M 1,${-h / 2 + 5} L ${halfW},${-h / 2 + 5} L ${halfW},${h / 2 + 5} L 3,${h / 2 + 5} L -1,8 L 5,1 Z`}
                      fill="#881337"
                    />
                    <path
                      d={`M 1,${-h / 2} L ${halfW},${-h / 2} L ${halfW},${h / 2} L 3,${h / 2} L -1,4 L 5,-3 Z`}
                      fill="url(#cbPlankCracked)"
                      stroke="#4a2b13"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />
                    <circle cx={w * 0.36} cy={0} r={2.4} fill="#4a2b13" opacity="0.7" />
                  </g>

                  {/* Flying Wooden Splinter Chips */}
                  <g className="animate-bridge-chip-left">
                    <polygon points="-8,-6 2,-10 -2,-1" fill="#fde68a" stroke="#78350f" strokeWidth="1.2" />
                    <rect x="-14" y="2" width="8" height="4" rx="1" fill="#f59e0b" />
                  </g>
                  <g className="animate-bridge-chip-right">
                    <polygon points="4,-8 13,-4 7,1" fill="#fde68a" stroke="#78350f" strokeWidth="1.2" />
                    <rect x="6" y="3" width="8" height="4" rx="1" fill="#fb7185" />
                  </g>
                </g>
              );
            }

            return (
              <g
                key={`svg_plank_${stepNum}`}
                transform={`translate(${pt.x}, ${pt.y + (isJustStepped ? 4 : 0)}) rotate(${slopeDeg})`}
              >
                {/* Glow aura under active stepped plank */}
                {isCurrent && (
                  <ellipse
                    cx={0}
                    cy={2}
                    rx={w * 0.62}
                    ry={15}
                    fill="#fde047"
                    opacity="0.45"
                  />
                )}

                {/* 3D Plank Thickness / Bottom Edge */}
                <rect
                  x={-w / 2}
                  y={-h / 2 + 5}
                  width={w}
                  height={h}
                  rx={6}
                  fill={isPassed ? '#92400e' : '#523019'}
                />

                {/* Top Wooden Plank Surface */}
                <rect
                  x={-w / 2}
                  y={-h / 2}
                  width={w}
                  height={h}
                  rx={6}
                  fill={isPassed ? 'url(#cbPlankPassed)' : 'url(#cbPlankNormal)'}
                  stroke={isCurrent ? '#fef08a' : '#4a2b13'}
                  strokeWidth={isCurrent ? 3 : 2.2}
                />

                {/* Subtle Wood Grain Highlight */}
                <line
                  x1={-w / 2 + 7}
                  y1={-h / 2 + 5}
                  x2={w / 2 - 7}
                  y2={-h / 2 + 5}
                  stroke="#ffffff"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.32"
                />

                {/* Iron Rope-Tie Rivets on Left & Right Ends */}
                <circle cx={-w * 0.36} cy={0} r={2.4} fill="#4a2b13" opacity="0.7" />
                <circle cx={w * 0.36} cy={0} r={2.4} fill="#4a2b13" opacity="0.7" />

                {/* Crisp Plank Step Number Centered Directly on the Plank */}
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isPassed ? '#451a03' : '#fffbeb'}
                  fontWeight="900"
                  fontSize={totalPlanks >= 16 ? '13' : '15'}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {stepNum}
                </text>
              </g>
            );
          })}

          {/* Animated Multi-Layer River Splash Burst (Synced to Water Impact!) */}
          {charAnim === 'falling' && showSplashBurst && (
            <g key={`splash_${fallsCount}`} transform={`translate(${charAnchor.x}, 454)`}>
              {/* Concentric Expanding River Ripple Rings */}
              <ellipse
                cx={0}
                cy={4}
                rx={48}
                ry={13}
                fill="none"
                stroke="#ffffff"
                strokeWidth="4.5"
                className="animate-bridge-splash-ring"
              />
              <ellipse
                cx={0}
                cy={6}
                rx={64}
                ry={16}
                fill="none"
                stroke="#bae6fd"
                strokeWidth="3.5"
                className="animate-bridge-splash-ring-delay"
              />

              {/* Tall Frothy Splash Crown */}
              <g className="animate-bridge-splash-crown">
                <path
                  d="M -38,2 Q -56,-40 -26,-26 Q -18,-72 -4,-34 Q 4,-84 12,-34 Q 26,-70 30,-24 Q 58,-38 38,2 Z"
                  fill="#e0f2fe"
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <path
                  d="M -22,2 Q -30,-26 -10,-16 Q 0,-46 10,-16 Q 30,-26 22,2 Z"
                  fill="#ffffff"
                  opacity="0.88"
                />
              </g>

              {/* Arcing Water Droplets */}
              <circle cx={-12} cy={-10} r={6.5} fill="#e0f2fe" stroke="#ffffff" strokeWidth="2" className="animate-bridge-drop-left" />
              <circle cx={0} cy={-14} r={7.5} fill="#ffffff" stroke="#bae6fd" strokeWidth="2" className="animate-bridge-drop-center" />
              <circle cx={12} cy={-10} r={6.5} fill="#e0f2fe" stroke="#ffffff" strokeWidth="2" className="animate-bridge-drop-right" />

              {/* Cute Rising River Bubbles */}
              <circle cx={-16} cy={-4} r={5.5} fill="none" stroke="#ffffff" strokeWidth="2.2" className="animate-bridge-bubble-1" />
              <circle cx={8} cy={-2} r={7} fill="none" stroke="#e0f2fe" strokeWidth="2.4" className="animate-bridge-bubble-2" />
              <circle cx={20} cy={-6} r={4.5} fill="none" stroke="#ffffff" strokeWidth="2" className="animate-bridge-bubble-3" />
            </g>
          )}
        </svg>

        {/* LAYER 2: ANIMATED 3D PIXAR CHARACTER (Exact Percentage Position Locked to SVG Anchor!) */}
        <div
          style={{
            left: `${charLeftPct}%`,
            top: `${charTopPct}%`,
            transform: 'translate(-50%, -96%)',
          }}
          className={`pointer-events-none absolute z-20 ${
            charAnim === 'respawning' ? '' : 'transition-[left,top] duration-250 ease-out'
          }`}
        >
          {/* Comic "WHOA!" Starburst Above Character During Hang-Time */}
          {charAnim === 'falling' && !showSplashBurst && (
            <div
              key={`oops_${fallsCount}`}
              className="animate-bridge-oops-pop absolute -top-8 left-1/2 whitespace-nowrap px-3 py-1 rounded-2xl bg-rose-500 text-white font-black text-xs sm:text-sm tracking-wide border-2 border-white shadow-[0_6px_16px_rgba(225,29,72,0.45)]"
            >
              WHOA!
            </div>
          )}

          {/* Character Motion Container (Separated from Anchor so Keyframes Never Fight Positioning) */}
          <div
            key={charAnim === 'falling' ? `fall_${fallsCount}` : charAnim === 'respawning' ? `respawn_${fallsCount}` : 'steady'}
            className={
              charAnim === 'falling'
                ? 'animate-bridge-char-fall'
                : charAnim === 'respawning'
                ? 'animate-bridge-char-respawn'
                : `transition-transform duration-300 ease-out ${
                    charAnim === 'hopping'
                      ? '-translate-y-6 scale-110'
                      : charAnim === 'crossed'
                      ? '-translate-y-4 scale-110'
                      : 'translate-y-0 scale-100'
                  }`
            }
          >
            <img
              src={activeCharCutout}
              alt={`${activeChar.label} crossing the bridge`}
              draggable={false}
              className="w-20 h-20 sm:w-28 sm:h-28 lg:w-32 lg:h-32 object-contain drop-shadow-[0_10px_14px_rgba(15,23,42,0.38)]"
            />
          </div>
        </div>

        {/* LAYER 3: TOP FLOATING HIDDEN WORD CARD + FEEDBACK BANNER (Positioned Cleanly Above the Bridge) */}
        <div className="relative z-30 px-4 pt-3 sm:pt-4 flex flex-col items-center gap-2 pointer-events-none">
          <div className="pointer-events-auto bg-white/95 backdrop-blur-md border-[3px] border-sky-200/95 rounded-3xl px-5 sm:px-8 py-2.5 sm:py-3.5 shadow-[0_14px_34px_rgba(14,116,144,0.2)] max-w-[96%] flex flex-col items-center gap-1.5">
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              {wordTokens.map((token, tokenIdx) => (
                <div
                  key={`tok_${tokenIdx}`}
                  className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap"
                >
                  {token.split('').map((ch, charIdx) => {
                    const isAlpha = ch >= 'A' && ch <= 'Z';
                    const isRevealed = !isAlpha || guessedLetters.includes(ch) || isBridgeCrossed;
                    return (
                      <div
                        key={`ch_${tokenIdx}_${charIdx}`}
                        className={`flex items-center justify-center font-black transition-all duration-200 ${
                          !isAlpha
                            ? 'w-5 sm:w-6 text-2xl sm:text-4xl text-slate-600'
                            : isRevealed
                            ? 'w-10 h-12 sm:w-13 sm:h-15 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-white text-2xl sm:text-4xl border-2 border-emerald-200 border-b-4 border-b-emerald-800 shadow-md scale-105'
                            : 'w-10 h-12 sm:w-13 sm:h-15 rounded-2xl bg-sky-50 text-sky-300 text-2xl sm:text-4xl border-2 border-sky-200 border-b-4 border-b-sky-300 shadow-inner'
                        }`}
                      >
                        {isRevealed ? ch : ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs font-extrabold text-slate-500">
              <span>{requiredLetters.size} unique letters</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-700 tabular-nums">
                {guessedLetters.filter((l) => requiredLetters.has(l)).length}/{requiredLetters.size}{' '}
                found
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums text-emerald-700">{progressPct}% crossed</span>
            </div>
          </div>

          {statusBanner && (
            <div
              className={`px-4 py-1.5 rounded-xl text-xs sm:text-sm font-black shadow-md border flex items-center gap-2 transition-all ${
                statusBanner.tone === 'bad'
                  ? 'bg-rose-600 border-rose-300 text-white'
                  : statusBanner.tone === 'win'
                  ? 'bg-amber-400 border-amber-200 text-slate-950'
                  : statusBanner.tone === 'good'
                  ? 'bg-emerald-600 border-emerald-300 text-white'
                  : 'bg-slate-900/90 border-white/20 text-white'
              }`}
            >
              {statusBanner.tone === 'bad' && <X size={15} strokeWidth={3} />}
              {statusBanner.tone === 'good' && <Check size={15} strokeWidth={3} />}
              {statusBanner.tone === 'win' && <Trophy size={15} />}
              <span>{statusBanner.text}</span>
            </div>
          )}
        </div>

        {/* VICTORY OVERLAY WHEN CHARACTER CROSSES THE BRIDGE */}
        {isBridgeCrossed && (
          <div className="absolute inset-0 z-40 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-3xl border-4 border-amber-400 p-6 text-center shadow-2xl space-y-4">
              <div className="flex items-center justify-center gap-3">
                <img
                  src={activeCharCutout}
                  alt={activeChar.label}
                  className="w-20 h-20 object-contain drop-shadow-md"
                />
                <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                  <Crown size={32} />
                </div>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                  Bridge Crossed!
                </h2>
                <p className="text-sm font-bold text-slate-600">
                  {activeChar.label} made it safely across all {totalPlanks} planks!
                </p>
              </div>

              <div className="flex items-center justify-center gap-4 text-xs sm:text-sm font-extrabold text-slate-700 py-1">
                <span className="tabular-nums">
                  Words Solved:{' '}
                  <strong className="text-emerald-600">{wordsCompleted.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Falls: <strong className="text-rose-600">{fallsCount}</strong>
                </span>
              </div>

              {wordsCompleted.length > 0 && (
                <div className="text-xs font-bold text-slate-500 bg-slate-50 rounded-xl px-3 py-2 border border-slate-200 max-h-20 overflow-y-auto">
                  {wordsCompleted.join(' · ')}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleRestartBridge()}
                  className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw size={16} />
                  <span>Play Again</span>
                </button>
                <button
                  type="button"
                  onClick={onShowPodium}
                  className="py-3 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap"
                >
                  <Sparkles size={16} />
                  <span>Show Podium</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM PART: FULL A–Z ALPHABET KEYBOARD */}
      <div className="bg-slate-950/85 backdrop-blur-md border-2 border-sky-300/35 rounded-2xl p-2.5 sm:p-3.5 shadow-xl shrink-0">
        <div className="grid grid-cols-7 sm:grid-cols-13 gap-1.5 sm:gap-2">
          {ALPHABET.map((letter) => {
            const isGuessedCorrect =
              guessedLetters.includes(letter) && requiredLetters.has(letter);
            const isWrongNow = wrongLetterFlash === letter;
            const disabled =
              isGuessedCorrect || charAnim === 'falling' || isWordSolvedPause || isBridgeCrossed;

            return (
              <button
                key={letter}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectLetter(letter)}
                className={`min-h-[44px] sm:min-h-[50px] rounded-xl font-black text-base sm:text-xl transition-all duration-150 flex items-center justify-center cursor-pointer active:translate-y-0.5 ${
                  isWrongNow
                    ? 'bg-rose-600 text-white border-2 border-rose-300 border-b-4 border-b-rose-900 scale-95'
                    : isGuessedCorrect
                    ? 'bg-emerald-500 text-white border-2 border-emerald-200 border-b-4 border-b-emerald-800 opacity-75 cursor-default'
                    : 'bg-white hover:bg-sky-50 text-slate-900 border-2 border-sky-200 border-b-4 border-b-sky-400 shadow-sm hover:-translate-y-0.5 disabled:opacity-55'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
