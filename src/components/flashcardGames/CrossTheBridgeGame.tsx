import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Footprints,
  Lightbulb,
  Music,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FlashcardGameSharedProps,
  FlashcardMediaThumb,
  NormalizedFlashcard,
  shuffleArray,
} from './flashcardGameUtils';
import bridgeCharBoyImg from '../../assets/images/bridge_char_boy.jpg';
import bridgeCharGirlImg from '../../assets/images/bridge_char_girl.jpg';
import bridgeCharExplorerImg from '../../assets/images/bridge_char_explorer.jpg';
import bridgeSceneryCleanImg from '../../assets/images/bridge_scenery_clean_1798541978045.jpg';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const HAPPY_CALLOUTS = ['YES!', 'NICE!', 'GREAT!', 'YAY!', 'AWESOME!'];
const SHOCK_CALLOUTS = ['WHOA!!', 'UH-OH!!', 'OOPS!!', 'YIKES!!'];

type CharacterId = 'boy' | 'girl' | 'hamster';

type CharAnimState =
  | 'idle'
  | 'hopping'
  | 'happy'
  | 'jumping-wrong'
  | 'shocked'
  | 'falling'
  | 'respawning'
  | 'crossed';

interface BridgeCharacterOption {
  id: CharacterId;
  label: string;
  src: string;
}

interface BridgeWordEntry {
  id: string;
  word: string;
  letters: string[];
  clueText: string;
  clueMedia: string;
  speakText: string;
}

const BRIDGE_CHARACTERS: BridgeCharacterOption[] = [
  { id: 'boy', label: 'Leo', src: bridgeCharBoyImg },
  { id: 'girl', label: 'Mia', src: bridgeCharGirlImg },
  { id: 'hamster', label: 'Pip', src: bridgeCharExplorerImg },
];

const FALLBACK_ENTRIES: BridgeWordEntry[] = [
  { id: 'fb-apple', word: 'APPLE', letters: 'APPLE'.split(''), clueText: 'A crisp red or green fruit', clueMedia: '', speakText: 'Apple' },
  { id: 'fb-book', word: 'BOOK', letters: 'BOOK'.split(''), clueText: 'Something you read with pages', clueMedia: '', speakText: 'Book' },
  { id: 'fb-star', word: 'STAR', letters: 'STAR'.split(''), clueText: 'Shines brightly in the night sky', clueMedia: '', speakText: 'Star' },
  { id: 'fb-smile', word: 'SMILE', letters: 'SMILE'.split(''), clueText: 'A happy expression on your face', clueMedia: '', speakText: 'Smile' },
  { id: 'fb-train', word: 'TRAIN', letters: 'TRAIN'.split(''), clueText: 'Long vehicle that rides on rails', clueMedia: '', speakText: 'Train' },
];

// ============================================================================
// UNIFIED BRIDGE GEOMETRY (1200x572 viewBox cropped cleanly from 1200x675 16:9 painting)
// Anchors braided rope, knotted hangers, tilted honey-oak planks, character, and
// river splash directly onto the painted glowing lantern posts and shimmering river.
// ============================================================================
const SCENE_W = 1200;
const SCENE_H = 572;
const PAINTING_H = 675; // Full 16:9 painting height (keeps sun, trees, waterfall & river reflections)
const ROPE_LEFT_X = 166;
const ROPE_LEFT_Y = 304; // Tied cleanly to left post's rope wrap right beneath glowing lantern
const ROPE_RIGHT_X = 986;
const ROPE_RIGHT_Y = 368; // Tied cleanly onto right wooden post beside right glowing lantern
const BRIDGE_LEFT_X = 200;
const BRIDGE_RIGHT_X = 954;
const BRIDGE_SPAN_W = BRIDGE_RIGHT_X - BRIDGE_LEFT_X; // 754px
const BRIDGE_SAG_Y = 52;
const HANGER_DROP = 40; // Rope drop from main braided cable down to plank top
const RIVER_SURFACE_Y = 516;
const LEFT_CLIFF_ANCHOR = { x: 112, y: 432 };
const RIGHT_CLIFF_ANCHOR = { x: 1064, y: 434 };

function getBoxDimensions(totalSteps: number): { boxW: number; boxH: number; gap: number; fontSize: number } {
  const safeCount = Math.max(2, totalSteps);
  const gap = safeCount <= 5 ? 12 : safeCount <= 8 ? 9 : safeCount <= 12 ? 6 : 4;
  const maxAllowedW = (BRIDGE_SPAN_W - gap * (safeCount + 1)) / safeCount;
  const boxW = Math.min(138, Math.max(38, maxAllowedW));
  const boxH = safeCount <= 5 ? 82 : safeCount <= 7 ? 70 : safeCount <= 10 ? 58 : safeCount <= 13 ? 48 : 42;
  const fontSize = safeCount <= 5 ? 48 : safeCount <= 7 ? 38 : safeCount <= 10 ? 30 : safeCount <= 13 ? 24 : 19;
  return { boxW, boxH, gap, fontSize };
}

function getMainRopePoint(t: number): { x: number; y: number } {
  const c = Math.max(0, Math.min(1, t));
  const x = ROPE_LEFT_X + c * (ROPE_RIGHT_X - ROPE_LEFT_X);
  const baseLineY = ROPE_LEFT_Y + c * (ROPE_RIGHT_Y - ROPE_LEFT_Y);
  const y = baseLineY + BRIDGE_SAG_Y * 4 * c * (1 - c);
  return { x, y };
}

function getRopePointAtX(x: number): { x: number; y: number } {
  const t = (x - ROPE_LEFT_X) / (ROPE_RIGHT_X - ROPE_LEFT_X);
  return getMainRopePoint(t);
}

function getBoxCenterSvg(index: number, totalSteps: number): { x: number; y: number } {
  const safeCount = Math.max(1, totalSteps);
  const frac = (index + 0.5) / safeCount;
  const x = BRIDGE_LEFT_X + frac * BRIDGE_SPAN_W;
  const rope = getRopePointAtX(x);
  const { boxH } = getBoxDimensions(safeCount);
  return { x, y: rope.y + HANGER_DROP + boxH * 0.48 };
}

function getPlankAngleDeg(index: number, totalSteps: number): number {
  const safeCount = Math.max(1, totalSteps);
  if (safeCount <= 1) return 0;
  const frac = (index + 0.5) / safeCount; // 0..1 across planks
  // Symmetric playful tilt matching the reference photo (+10 deg left -> 0 center -> -10 deg right)
  return Math.max(-11, Math.min(11, (0.5 - frac) * 24));
}

function getCharacterStandAnchor(pos: number, totalSteps: number): { x: number; y: number; onBox: boolean; angleDeg: number } {
  if (pos <= 0) {
    return { x: LEFT_CLIFF_ANCHOR.x, y: LEFT_CLIFF_ANCHOR.y, onBox: false, angleDeg: 0 };
  }
  if (pos > totalSteps) {
    return { x: RIGHT_CLIFF_ANCHOR.x, y: RIGHT_CLIFF_ANCHOR.y, onBox: false, angleDeg: 0 };
  }
  const { boxH } = getBoxDimensions(totalSteps);
  const box = getBoxCenterSvg(pos - 1, totalSteps);
  return {
    x: box.x,
    y: box.y - boxH / 2 + 12,
    onBox: true,
    angleDeg: getPlankAngleDeg(pos - 1, totalSteps) * 0.4,
  };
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
        const maxDim = 420;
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

// ============================================================================
// FLASHCARD WORD & CLUE EXTRACTION
// Exact letter count = exact number of step boxes on the bridge!
// ============================================================================
function extractPlayableBridgeEntries(cards: NormalizedFlashcard[]): BridgeWordEntry[] {
  const seen = new Set<string>();
  const entries: BridgeWordEntry[] = [];

  for (const card of cards) {
    const rawCandidates = [card.displayWord, card.frontText, card.backText];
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

      const lettersOnly = cleaned.replace(/[^A-Za-z]/g, '').toUpperCase();
      if (lettersOnly.length >= 2 && lettersOnly.length <= 16) {
        picked = lettersOnly;
        break;
      }
    }

    if (!picked || seen.has(picked)) continue;
    seen.add(picked);

    const rawClue = (card.clueText || card.backText || '')
      .replace(/\[(?:media|img):[^\]]+\]/gi, '')
      .replace(/https?:\/\/\S+/gi, '')
      .trim();
    const clueClean =
      rawClue && rawClue.replace(/[^A-Za-z]/g, '').toUpperCase() !== picked ? rawClue : '';

    const clueMedia = card.displayMedia || card.frontMedia || card.backMedia || '';

    entries.push({
      id: String(card.id || picked),
      word: picked,
      letters: picked.split(''),
      clueText: clueClean,
      clueMedia,
      speakText: card.speakText || picked.toLowerCase(),
    });
  }

  return entries;
}

// ============================================================================
// WEB AUDIO ADVENTURE BGM + UPGRADED CINEMATIC FALL & EMOTION SFX ENGINE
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

    if (melodyHz) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(melodyHz, now);
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.036, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    if (bassHz) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bassHz, now);
      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(0.042, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    if (stepIdx % 2 === 1) {
      const len = Math.floor(ctx.sampleRate * 0.024);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4300, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
      noise.connect(hp);
      hp.connect(g);
      g.connect(ctx.destination);
      noise.start(now);
    }
  } catch {}
}

type BridgeSfxKind =
  | 'jump'
  | 'step'
  | 'crack'
  | 'fall'
  | 'splash'
  | 'respawn'
  | 'hint'
  | 'word-clear'
  | 'victory';

function playBridgeSfx(kind: BridgeSfxKind, enabled: boolean, stepRatio = 0) {
  if (!enabled) return;
  try {
    const ctx = getBridgeAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'jump') {
      // Springy upward cartoon boing!
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.11);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.19);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.2, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'step') {
      // 1. Sturdy wooden box landing *THOCK*
      const thock = ctx.createOscillator();
      const thockGain = ctx.createGain();
      thock.type = 'triangle';
      thock.frequency.setValueAtTime(205, now);
      thock.frequency.exponentialRampToValueAtTime(86, now + 0.09);
      thockGain.gain.setValueAtTime(0.28, now);
      thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      thock.connect(thockGain);
      thockGain.connect(ctx.destination);
      thock.start(now);
      thock.stop(now + 0.11);

      // 2. Joyful climbing marimba chime!
      const boost = 1 + Math.min(0.5, Math.max(0, stepRatio) * 0.48);
      [523.25 * boost, 659.25 * boost, 783.99 * boost].forEach((freq, i) => {
        const t = now + 0.03 + i * 0.052;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    } else if (kind === 'crack') {
      // 1. Creaky wooden stress groan
      const creak = ctx.createOscillator();
      const creakFilter = ctx.createBiquadFilter();
      const creakGain = ctx.createGain();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(165, now);
      creak.frequency.linearRampToValueAtTime(98, now + 0.14);
      creak.frequency.linearRampToValueAtTime(132, now + 0.2);
      creakFilter.type = 'bandpass';
      creakFilter.frequency.setValueAtTime(620, now);
      creakFilter.Q.setValueAtTime(3.2, now);
      creakGain.gain.setValueAtTime(0.001, now);
      creakGain.gain.linearRampToValueAtTime(0.16, now + 0.03);
      creakGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      creak.connect(creakFilter);
      creakFilter.connect(creakGain);
      creakGain.connect(ctx.destination);
      creak.start(now);
      creak.stop(now + 0.26);

      // 2. Crisp wooden box CRUNCH-SNAP crack!
      [0.02, 0.14].forEach((offset, idx) => {
        const t = now + offset;
        const len = Math.floor(ctx.sampleRate * 0.11);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.022));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 1850 : 1280, t);
        bp.Q.setValueAtTime(1.1, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(idx === 0 ? 0.34 : 0.42, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        src.connect(bp);
        bp.connect(g);
        g.connect(ctx.destination);
        src.start(t);
      });

      // 3. Quick startled cartoon "UH-OH!" high chirp
      const yelp = ctx.createOscillator();
      const yelpGain = ctx.createGain();
      yelp.type = 'triangle';
      yelp.frequency.setValueAtTime(480, now + 0.05);
      yelp.frequency.exponentialRampToValueAtTime(790, now + 0.13);
      yelp.frequency.exponentialRampToValueAtTime(610, now + 0.2);
      yelpGain.gain.setValueAtTime(0.001, now + 0.05);
      yelpGain.gain.linearRampToValueAtTime(0.16, now + 0.08);
      yelpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      yelp.connect(yelpGain);
      yelpGain.connect(ctx.destination);
      yelp.start(now + 0.05);
      yelp.stop(now + 0.23);
    } else if (kind === 'fall') {
      // 1. Classic cartoon descending slide-whistle with lively vibrato!
      const whistle = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const wGain = ctx.createGain();
      whistle.type = 'sine';
      whistle.frequency.setValueAtTime(1180, now);
      whistle.frequency.exponentialRampToValueAtTime(160, now + 0.62);
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(14, now);
      lfoGain.gain.setValueAtTime(24, now);
      lfo.connect(lfoGain);
      lfoGain.connect(whistle.frequency);
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.22, now + 0.04);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
      whistle.connect(wGain);
      wGain.connect(ctx.destination);
      lfo.start(now);
      whistle.start(now);
      lfo.stop(now + 0.66);
      whistle.stop(now + 0.66);

      // 2. Comic vocal descending "WHOA-oa-oa!" formant yelp
      const voice = ctx.createOscillator();
      const formant = ctx.createBiquadFilter();
      const vLfo = ctx.createOscillator();
      const vLfoGain = ctx.createGain();
      const vGain = ctx.createGain();
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(540, now + 0.02);
      voice.frequency.exponentialRampToValueAtTime(215, now + 0.56);
      vLfo.frequency.setValueAtTime(11, now);
      vLfoGain.gain.setValueAtTime(18, now);
      vLfo.connect(vLfoGain);
      vLfoGain.connect(voice.frequency);
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(980, now + 0.02);
      formant.frequency.exponentialRampToValueAtTime(420, now + 0.56);
      formant.Q.setValueAtTime(2.6, now);
      vGain.gain.setValueAtTime(0.001, now + 0.02);
      vGain.gain.linearRampToValueAtTime(0.16, now + 0.08);
      vGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      voice.connect(formant);
      formant.connect(vGain);
      vGain.connect(ctx.destination);
      vLfo.start(now + 0.02);
      voice.start(now + 0.02);
      vLfo.stop(now + 0.6);
      voice.stop(now + 0.6);

      // 3. Rushing wind WHOOSH as the box and character plunge together
      const wLen = Math.floor(ctx.sampleRate * 0.6);
      const wBuf = ctx.createBuffer(1, wLen, ctx.sampleRate);
      const wData = wBuf.getChannelData(0);
      for (let i = 0; i < wLen; i++) {
        wData[i] = (Math.random() * 2 - 1) * Math.sin((i / wLen) * Math.PI);
      }
      const wind = ctx.createBufferSource();
      wind.buffer = wBuf;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(1500, now);
      windFilter.frequency.exponentialRampToValueAtTime(340, now + 0.58);
      windFilter.Q.setValueAtTime(0.8, now);
      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.24, now);
      windGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      wind.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      wind.start(now);
    } else if (kind === 'splash') {
      // 1. Massive frothy river KA-SPLASH!
      const sLen = Math.floor(ctx.sampleRate * 0.72);
      const sBuf = ctx.createBuffer(1, sLen, ctx.sampleRate);
      const sData = sBuf.getChannelData(0);
      for (let i = 0; i < sLen; i++) {
        const env = Math.exp(-i / (ctx.sampleRate * 0.22));
        sData[i] = (Math.random() * 2 - 1) * env;
      }
      const splash = ctx.createBufferSource();
      splash.buffer = sBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, now);
      bp.frequency.exponentialRampToValueAtTime(360, now + 0.65);
      bp.Q.setValueAtTime(0.65, now);
      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.46, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      splash.connect(bp);
      bp.connect(sGain);
      sGain.connect(ctx.destination);
      splash.start(now);

      // 2. Heavy deep bass PLOP impact (box + character hitting the river!)
      const plop = ctx.createOscillator();
      const plopGain = ctx.createGain();
      plop.type = 'sine';
      plop.frequency.setValueAtTime(190, now);
      plop.frequency.exponentialRampToValueAtTime(52, now + 0.26);
      plopGain.gain.setValueAtTime(0.42, now);
      plopGain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
      plop.connect(plopGain);
      plopGain.connect(ctx.destination);
      plop.start(now);
      plop.stop(now + 0.31);

      // 3. Cute bubbly pops rising from the water after impact
      [0.14, 0.24, 0.36, 0.48].forEach((offset, idx) => {
        const t = now + offset;
        const b = ctx.createOscillator();
        const bg = ctx.createGain();
        b.type = 'sine';
        const base = 280 + idx * 75;
        b.frequency.setValueAtTime(base, t);
        b.frequency.exponentialRampToValueAtTime(base * 1.9, t + 0.08);
        bg.gain.setValueAtTime(0.001, t);
        bg.gain.linearRampToValueAtTime(0.11, t + 0.015);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        b.connect(bg);
        bg.connect(ctx.destination);
        b.start(t);
        b.stop(t + 0.11);
      });
    } else if (kind === 'respawn') {
      // Soft comic bounce + dizzy "boing-oop"
      [340, 460].forEach((freq, i) => {
        const t = now + i * 0.09;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.25, t + 0.12);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.18);
      });
    } else if (kind === 'hint') {
      [784, 1046.5].forEach((freq, i) => {
        const t = now + i * 0.08;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.15, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.27);
      });
    } else if (kind === 'word-clear' || kind === 'victory') {
      const notes =
        kind === 'victory'
          ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51]
          : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const t = now + i * (kind === 'victory' ? 0.095 : 0.065);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    }
  } catch {}
}

// ============================================================================
// REUSABLE 3D CARVED WOODEN PLANK COMPONENT (Falling Plank + Character Unit)
// Matches the honey-oak wood grain + brass rivets style of the reference photo,
// flashing cracked crimson as the wrong letter drops together with the character.
// ============================================================================
function FallingLetterBox({
  letter,
  aspectRatio,
}: {
  letter: string;
  aspectRatio: string;
}) {
  return (
    <div
      style={{ width: '100%', aspectRatio }}
      className="relative flex items-center justify-center rounded-[14px] border-[3.5px] border-[#5c1414] bg-gradient-to-b from-[#fb7185] via-[#dc2626] to-[#991b1b] shadow-[0_10px_0_#5c1414,0_16px_28px_rgba(0,0,0,0.48)] select-none overflow-hidden"
    >
      {/* Subtle wood plank horizontal seams */}
      <div className="absolute inset-x-0 top-[30%] h-[2px] bg-[#450a0a]/35" />
      <div className="absolute inset-x-0 top-[62%] h-[2px] bg-[#450a0a]/35" />
      {/* Top glossy wood bevel highlight */}
      <div className="absolute inset-x-2 top-1 h-2.5 rounded-full bg-white/30" />
      {/* Four golden-cream corner wooden rivets */}
      <span className="absolute left-2 bottom-2 w-2.5 h-2.5 rounded-full bg-[#fef08a] border border-[#7c2d12] shadow-sm" />
      <span className="absolute right-2 bottom-2 w-2.5 h-2.5 rounded-full bg-[#fef08a] border border-[#7c2d12] shadow-sm" />
      {/* Crack lines across the plank */}
      <svg
        viewBox="0 0 120 72"
        className="absolute inset-0 w-full h-full pointer-events-none opacity-95"
        preserveAspectRatio="none"
      >
        <path
          d="M34 0 L50 24 L40 42 L58 72 M84 0 L70 30 L86 48 L74 72"
          fill="none"
          stroke="#450a0a"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M50 24 L70 30"
          fill="none"
          stroke="#fecaca"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.75"
        />
      </svg>
      <span className="relative z-10 text-white font-black text-2xl sm:text-3xl lg:text-4xl leading-none drop-shadow-[0_3px_0_rgba(69,10,10,0.95)]">
        {letter}
      </span>
    </div>
  );
}

// ============================================================================
// MAIN CROSS THE BRIDGE GAME COMPONENT
// ============================================================================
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
  const entries = useMemo(() => {
    const parsed = extractPlayableBridgeEntries(cards);
    return parsed.length > 0 ? parsed : FALLBACK_ENTRIES;
  }, [cards]);

  const [wordOrder, setWordOrder] = useState<number[]>(() =>
    shuffleArray(entries.map((_, i) => i))
  );
  const [wordPointer, setWordPointer] = useState(0);

  // Sync order when deck changes
  useEffect(() => {
    setWordOrder(shuffleArray(entries.map((_, i) => i)));
    setWordPointer(0);
    setPlankIndex(0);
    setCharAnim('idle');
    setFallTargetIdx(null);
    setWrongLetterFlash(null);
    setShowSplash(false);
    setStageShake(false);
    setShowHint(false);
    setEmotionCallout(null);
    setWordsCompleted([]);
    setFallsCount(0);
  }, [entries]);

  const activeEntry = useMemo(() => {
    const idx = wordOrder[wordPointer % Math.max(1, wordOrder.length)] ?? 0;
    return entries[idx] || FALLBACK_ENTRIES[0];
  }, [entries, wordOrder, wordPointer]);

  // EXACT dynamic step count = exact number of letters in the current word!
  const totalSteps = activeEntry.letters.length;

  const [characterId, setCharacterId] = useState<CharacterId>('boy');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [plankIndex, setPlankIndex] = useState(0); // 0 = left cliff, 1..totalSteps = on letter box k, totalSteps+1 = finish cliff
  const [charAnim, setCharAnim] = useState<CharAnimState>('idle');
  const [fallTargetIdx, setFallTargetIdx] = useState<number | null>(null); // 0-indexed box falling together with character
  const [wrongLetterFlash, setWrongLetterFlash] = useState<string | null>(null);
  const [lastCorrectFlash, setLastCorrectFlash] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showSplash, setShowSplash] = useState(false);
  const [stageShake, setStageShake] = useState(false);
  const [emotionCallout, setEmotionCallout] = useState<{ text: string; tone: 'happy' | 'shock' | 'dizzy' | 'win' } | null>(null);
  const [fallsCount, setFallsCount] = useState(0);
  const [wordsCompleted, setWordsCompleted] = useState<string[]>([]);

  const timersRef = useRef<number[]>([]);
  const calloutCounterRef = useRef(0);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const bgmStepRef = useRef(0);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  // Cheerful adventure background music
  useEffect(() => {
    if (!musicEnabled || !soundEnabled) return;
    bgmStepRef.current = 0;
    const interval = window.setInterval(() => {
      playBgmStep(bgmStepRef.current++);
    }, 265);
    return () => window.clearInterval(interval);
  }, [musicEnabled, soundEnabled]);

  const activeChar = useMemo(
    () => BRIDGE_CHARACTERS.find((c) => c.id === characterId) || BRIDGE_CHARACTERS[0],
    [characterId]
  );
  const cutoutCharSrc = useTransparentSprite(activeChar.src);

  const isInputLocked =
    charAnim === 'jumping-wrong' ||
    charAnim === 'shocked' ||
    charAnim === 'falling' ||
    charAnim === 'respawning' ||
    charAnim === 'crossed' ||
    (plankIndex >= totalSteps && charAnim !== 'idle');

  const isBridgeCrossed = charAnim === 'crossed';
  const expectedNextLetter = activeEntry.letters[plankIndex] || '';

  const startWord = useCallback(
    (nextPointer: number, keepStats = true) => {
      clearAllTimers();
      setWordPointer(nextPointer);
      setPlankIndex(0);
      setCharAnim('idle');
      setFallTargetIdx(null);
      setWrongLetterFlash(null);
      setLastCorrectFlash(null);
      setShowSplash(false);
      setStageShake(false);
      setShowHint(false);
      setEmotionCallout(null);
      if (!keepStats) {
        setWordsCompleted([]);
        setFallsCount(0);
      }
    },
    [clearAllTimers]
  );

  const handleRestartCurrentWord = useCallback(() => {
    clearAllTimers();
    setPlankIndex(0);
    setCharAnim('idle');
    setFallTargetIdx(null);
    setWrongLetterFlash(null);
    setLastCorrectFlash(null);
    setShowSplash(false);
    setStageShake(false);
    setShowHint(false);
    setEmotionCallout(null);
  }, [clearAllTimers]);

  const handleNextWord = useCallback(() => {
    const nextPtr = wordPointer + 1;
    if (nextPtr >= wordOrder.length) {
      setWordOrder(shuffleArray(entries.map((_, i) => i)));
      startWord(0, true);
    } else {
      startWord(nextPtr, true);
    }
  }, [wordPointer, wordOrder.length, entries, startWord]);

  const handleHint = useCallback(() => {
    if (isInputLocked || !expectedNextLetter) return;
    playBridgeSfx('hint', soundEnabledRef.current);
    setShowHint(true);
    scheduleTimer(() => setShowHint(false), 1800);
  }, [isInputLocked, expectedNextLetter, scheduleTimer]);

  const handleSelectLetter = useCallback(
    (rawLetter: string) => {
      const letter = rawLetter.toUpperCase();
      if (isInputLocked) return;
      const targetIdx = plankIndex; // 0-indexed next letter box
      const expected = activeEntry.letters[targetIdx];
      if (!expected) return;

      // Unlock Web Audio immediately on user gesture
      getBridgeAudioCtx();

      if (letter === expected) {
        // ================================================================
        // CORRECT LETTER: Character hops onto the gleaming emerald letter box!
        // ================================================================
        setShowHint(false);
        setWrongLetterFlash(null);
        setLastCorrectFlash(letter);
        const nextStep = targetIdx + 1;
        const stepRatio = nextStep / totalSteps;

        playBridgeSfx('jump', soundEnabledRef.current);
        setPlankIndex(nextStep);
        setCharAnim('hopping');

        const calloutText = HAPPY_CALLOUTS[calloutCounterRef.current++ % HAPPY_CALLOUTS.length];
        setEmotionCallout({ text: calloutText, tone: 'happy' });

        scheduleTimer(() => {
          playBridgeSfx('step', soundEnabledRef.current, stepRatio);
          setLastCorrectFlash(null);

          if (nextStep >= totalSteps) {
            // Word complete! Celebrate on the final letter box, then leap onto the finish cliff!
            setCharAnim('happy');
            setEmotionCallout({ text: 'WORD CLEAR!', tone: 'win' });
            playBridgeSfx('word-clear', soundEnabledRef.current);
            setWordsCompleted((prev) =>
              prev.includes(activeEntry.word) ? prev : [...prev, activeEntry.word]
            );
            onAwardTeam?.(activeTeamIndex, 25);
            onSpeakText?.(activeEntry.speakText);
            onTriggerConfetti?.('win');

            scheduleTimer(() => {
              setPlankIndex(totalSteps + 1);
              setCharAnim('crossed');
              setEmotionCallout({ text: 'WE DID IT!', tone: 'win' });
              playBridgeSfx('victory', soundEnabledRef.current);
            }, 640);
          } else {
            setCharAnim('happy');
            scheduleTimer(() => {
              setCharAnim((cur) => (cur === 'happy' ? 'idle' : cur));
              setEmotionCallout((cur) => (cur?.tone === 'happy' ? null : cur));
            }, 620);
          }
        }, 260);
      } else {
        // ================================================================
        // INCORRECT LETTER:
        // 1) Jump directly onto the target box
        // 2) Box turns crimson with the wrong letter & CRACKS (shocked hang-time!)
        // 3) The broken letter box falls straight DOWN TOGETHER with the character!
        // 4) Massive river KA-SPLASH + screen shake + bubbles
        // 5) Respawn dizzy on the left cliff & switch team turn
        // ================================================================
        setShowHint(false);
        setWrongLetterFlash(letter);
        setFallTargetIdx(targetIdx);
        setFallsCount((c) => c + 1);

        const shockWord = SHOCK_CALLOUTS[calloutCounterRef.current++ % SHOCK_CALLOUTS.length];

        // Phase 1: Jump onto the wrong box (0ms -> 230ms)
        playBridgeSfx('jump', soundEnabledRef.current);
        setCharAnim('jumping-wrong');
        setEmotionCallout(null);

        // Phase 2: Land, crack box, SHOCKED hang-time! (230ms -> 620ms)
        scheduleTimer(() => {
          setCharAnim('shocked');
          setEmotionCallout({ text: shockWord, tone: 'shock' });
          setStageShake(true);
          playBridgeSfx('crack', soundEnabledRef.current);
          scheduleTimer(() => setStageShake(false), 300);
        }, 230);

        // Phase 3: Box + Character drop TOGETHER into the river! (620ms -> 1400ms)
        scheduleTimer(() => {
          setCharAnim('falling');
          playBridgeSfx('fall', soundEnabledRef.current);
        }, 620);

        // Water impact splash right as falling box+char hits river surface (~1130ms)
        scheduleTimer(() => {
          setShowSplash(true);
          setStageShake(true);
          playBridgeSfx('splash', soundEnabledRef.current);
          scheduleTimer(() => setStageShake(false), 320);
        }, 1130);

        // Phase 4: Hide splash & respawn dizzy on the left cliff (1680ms)
        scheduleTimer(() => {
          setShowSplash(false);
          setFallTargetIdx(null);
          setWrongLetterFlash(null);
          setPlankIndex(0);
          setCharAnim('respawning');
          setEmotionCallout({ text: 'Phew!', tone: 'dizzy' });
          playBridgeSfx('respawn', soundEnabledRef.current);
          if (teams.length > 1) {
            onNextTurn?.();
          }

          scheduleTimer(() => {
            setCharAnim('idle');
            setEmotionCallout(null);
          }, 720);
        }, 1680);
      }
    },
    [
      isInputLocked,
      plankIndex,
      activeEntry,
      totalSteps,
      activeTeamIndex,
      teams.length,
      onAwardTeam,
      onSpeakText,
      onTriggerConfetti,
      onNextTurn,
      scheduleTimer,
    ]
  );

  // Physical keyboard A–Z support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (/^[a-zA-Z]$/.test(e.key)) {
        e.preventDefault();
        handleSelectLetter(e.key.toUpperCase());
      } else if (e.key === 'Enter' && isBridgeCrossed) {
        e.preventDefault();
        handleNextWord();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectLetter, isBridgeCrossed, handleNextWord]);

  // Precomputed bridge geometry for exact word length
  const { boxW, boxH, fontSize } = useMemo(() => getBoxDimensions(totalSteps), [totalSteps]);

  // Main braided golden suspension rope spanning cleanly between the two painted lantern posts
  const railCablePath = useMemo(() => {
    const pts: string[] = [];
    const segs = 32;
    for (let i = 0; i <= segs; i++) {
      const p = getMainRopePoint(i / segs);
      pts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  // Back horizontal rope strap connecting behind the wooden planks
  const lowerCablePath = useMemo(() => {
    const pts: string[] = [];
    const segs = 32;
    const { boxH } = getBoxDimensions(totalSteps);
    for (let i = 0; i <= segs; i++) {
      const p = getMainRopePoint(i / segs);
      pts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${(p.y + HANGER_DROP + boxH * 0.56).toFixed(1)}`);
    }
    return pts.join(' ');
  }, [totalSteps]);

  // Standing character anchor position in percentages of the 1200x572 stage
  const standAnchor = getCharacterStandAnchor(plankIndex, totalSteps);
  const fallingBoxCenter =
    fallTargetIdx !== null ? getBoxCenterSvg(fallTargetIdx, totalSteps) : null;

  // Big prominent character width relative to the 1200px stage (~250px hero size!)
  const charSizePctW = 20.8;

  const charInnerAnimClass =
    charAnim === 'hopping'
      ? 'animate-bridge-char-hop'
      : charAnim === 'happy' || charAnim === 'crossed'
      ? 'animate-bridge-char-happy'
      : charAnim === 'shocked'
      ? 'animate-bridge-char-shock'
      : charAnim === 'respawning'
      ? 'animate-bridge-char-respawn'
      : charAnim === 'jumping-wrong'
      ? 'animate-bridge-char-hop'
      : 'animate-bridge-char-idle';

  const isFallingTogether =
    fallTargetIdx !== null &&
    (charAnim === 'jumping-wrong' || charAnim === 'shocked' || charAnim === 'falling');

  const splashX = fallingBoxCenter ? fallingBoxCenter.x : BRIDGE_LEFT_X + BRIDGE_SPAN_W / 2;

  return (
    <div className="w-full max-w-[1800px] mx-auto px-2 sm:px-3 pb-2 flex flex-col gap-2 flex-1 min-h-0 select-none">
      {/* TOP COMPACT BAR: Word Clue + Exact Steps Badge + Character & Audio Controls */}
      <div className="bg-slate-950/80 backdrop-blur-md border-2 border-sky-300/35 rounded-2xl px-3 py-1.5 sm:px-4 sm:py-2 shadow-xl flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Flashcard Picture / Clue + Audio + Step Count */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          {activeEntry.clueMedia && (
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border-2 border-white/30 shadow-md shrink-0 bg-white overflow-hidden flex items-center justify-center p-0.5">
              <FlashcardMediaThumb
                media={activeEntry.clueMedia}
                alt="Word clue"
                className="w-full h-full object-cover rounded-lg"
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-sky-500/25 border border-sky-300/40 text-sky-100 text-[11px] sm:text-xs font-black tracking-wide">
                <Footprints size={13} />
                {totalSteps} {totalSteps === 1 ? 'Letter' : 'Letters'} · {totalSteps} {totalSteps === 1 ? 'Step' : 'Steps'}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-slate-300">
                Word {Math.min(wordPointer + 1, wordOrder.length)} / {wordOrder.length}
              </span>
              {fallsCount > 0 && (
                <span className="text-[11px] sm:text-xs font-extrabold text-rose-300">
                  Falls: {fallsCount}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-amber-100 truncate mt-0.5">
              {activeEntry.clueText
                ? activeEntry.clueText
                : 'Tap the correct letters in order to cross every box on the bridge!'}
            </p>
          </div>
        </div>

        {/* Right: Character Selector + Hint + Audio + Skip + Restart */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-900/80 border border-white/15 rounded-xl p-1">
            {BRIDGE_CHARACTERS.map((char) => {
              const selected = char.id === characterId;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => setCharacterId(char.id)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                    selected
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <img
                    src={char.src}
                    alt={char.label}
                    className="w-5 h-5 rounded-full object-cover bg-white"
                  />
                  <span className="hidden sm:inline">{char.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onSpeakText?.(activeEntry.speakText)}
            title="Hear word"
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Volume2 size={15} />
            <span className="hidden md:inline">Listen</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={isInputLocked}
            title="Show next letter hint"
            className="h-9 px-2.5 sm:px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Lightbulb size={15} />
            <span className="hidden md:inline">Hint</span>
          </button>

          <button
            type="button"
            onClick={() => setMusicEnabled((v) => !v)}
            title={musicEnabled ? 'Mute music' : 'Play music'}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              musicEnabled
                ? 'bg-emerald-500/25 border-emerald-300/40 text-emerald-100'
                : 'bg-slate-800 border-white/15 text-slate-400'
            }`}
          >
            <Music size={15} />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            title={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className={`w-9 h-9 rounded-xl border flex items-center justify-center transition cursor-pointer ${
              soundEnabled
                ? 'bg-sky-500/25 border-sky-300/40 text-sky-100'
                : 'bg-slate-800 border-white/15 text-slate-400'
            }`}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>

          <button
            type="button"
            onClick={handleNextWord}
            title="Next word"
            className="w-9 h-9 rounded-xl bg-indigo-500/80 hover:bg-indigo-400 text-white flex items-center justify-center transition cursor-pointer"
          >
            <SkipForward size={15} />
          </button>

          <button
            type="button"
            onClick={handleRestartCurrentWord}
            title="Restart word"
            className="w-9 h-9 rounded-xl bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center transition cursor-pointer"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* FULL-WIDTH RECTANGULAR ILLUSTRATED BRIDGE STAGE — Occupies All Left & Right Space */}
      <div
        className={`relative w-full flex-1 min-h-[270px] rounded-2xl sm:rounded-3xl overflow-hidden border-[3px] border-sky-200/80 shadow-[0_22px_54px_-16px_rgba(2,132,199,0.55)] bg-[#0c8df7] flex items-center justify-center ${
          stageShake ? 'animate-bridge-stage-shake' : ''
        }`}
      >
        {/* SEAMLESS FULL-WIDTH SKY, MOUNTAINS, GRASS & RIVER EXTENSION WINGS (zero empty purple bars!) */}
        <svg
          viewBox="0 0 1800 572"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="cbWingSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0884f5" />
              <stop offset="48%" stopColor="#3cb8fc" />
              <stop offset="100%" stopColor="#94dcff" />
            </linearGradient>
            <linearGradient id="cbWingRiver" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2ab4f7" />
              <stop offset="45%" stopColor="#0b86e3" />
              <stop offset="100%" stopColor="#055eb5" />
            </linearGradient>
            <linearGradient id="cbWingGrass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a3e635" />
              <stop offset="100%" stopColor="#4db612" />
            </linearGradient>
          </defs>
          {/* Full sky */}
          <rect x="0" y="0" width="1800" height="415" fill="url(#cbWingSky)" />
          {/* Soft continuing mountain ridges left & right */}
          <path d="M0 320 Q220 250 480 295 T980 280 T1460 255 Q1640 230 1800 285 L1800 420 L0 420 Z" fill="#59b1f0" opacity="0.65" />
          <path d="M0 355 Q190 315 440 340 T1380 315 Q1600 295 1800 340 L1800 440 L0 440 Z" fill="#32a47c" opacity="0.52" />
          {/* Extending green grassy banks on both outer sides */}
          <path d="M0 398 L420 402 L420 462 L0 468 Z" fill="url(#cbWingGrass)" />
          <path d="M1380 402 L1800 396 L1800 468 L1380 462 Z" fill="url(#cbWingGrass)" />
          {/* Extending cliff rocks beneath grassy banks */}
          <path d="M0 446 Q180 434 390 456 L420 572 L0 572 Z" fill="#6b7f92" />
          <path d="M1800 446 Q1620 434 1410 456 L1380 572 L1800 572 Z" fill="#6b7f92" />
          {/* Extending deep shimmering river across bottom edge */}
          <rect x="0" y="458" width="1800" height="114" fill="url(#cbWingRiver)" />
          <path d="M0 492 Q150 484 300 492 T600 492 T1200 492 T1500 492 T1800 492" fill="none" stroke="#7dd3fc" strokeWidth="4" opacity="0.4" />
          <path d="M0 532 Q180 522 360 532 T1440 532 T1620 532 T1800 532" fill="none" stroke="#38bdf8" strokeWidth="5" opacity="0.35" />
          {/* Framing leafy canopy arcs on extreme far-left & far-right corners */}
          <ellipse cx="32" cy="18" rx="145" ry="62" fill="#4f9d14" opacity="0.92" />
          <ellipse cx="90" cy="48" rx="95" ry="42" fill="#7ec91a" opacity="0.88" />
          <ellipse cx="1768" cy="18" rx="145" ry="62" fill="#4f9d14" opacity="0.92" />
          <ellipse cx="1710" cy="48" rx="95" ry="42" fill="#7ec91a" opacity="0.88" />
        </svg>

        {/* CENTERED EXACT-COORDINATE PLAYABLE STAGE (Blends invisibly into full-width wings!) */}
        <div
          className="relative h-full max-w-full shrink-0"
          style={{ aspectRatio: `${SCENE_W} / ${SCENE_H}` }}
        >
        {/* 1. EXACT PAINTED CANYON BACKGROUND + BRAIDED ROPES + TILTED HONEY-OAK PLANKS */}
        <svg
          viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
          className="absolute inset-0 w-full h-full block"
          preserveAspectRatio="xMidYMid slice"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, black 4.5%, black 95.5%, transparent 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, black 4.5%, black 95.5%, transparent 100%)',
          }}
        >
          <defs>
            <linearGradient id="cbWoodPlankGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbd47" />
              <stop offset="48%" stopColor="#e88d25" />
              <stop offset="100%" stopColor="#bd5b12" />
            </linearGradient>
            <linearGradient id="cbWoodActiveGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff08a" />
              <stop offset="35%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id="cbWoodDepthGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#85380a" />
              <stop offset="100%" stopColor="#4f1e04" />
            </linearGradient>
            <linearGradient id="cbRopeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fce594" />
              <stop offset="50%" stopColor="#d9a143" />
              <stop offset="100%" stopColor="#8d5a14" />
            </linearGradient>
            <linearGradient id="cbKnotGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8d886" />
              <stop offset="100%" stopColor="#a16a1b" />
            </linearGradient>
            <linearGradient id="cbRivetGrad" x1="0.3" y1="0.2" x2="0.8" y2="0.9">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="60%" stopColor="#f5c66c" />
              <stop offset="100%" stopColor="#92400e" />
            </linearGradient>
            <linearGradient id="cbCheckGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="55%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#15803d" />
            </linearGradient>
            <filter id="cbPlankShadow" x="-22%" y="-22%" width="144%" height="164%">
              <feDropShadow dx="0" dy="8" stdDeviation="5" floodColor="#082f49" floodOpacity="0.4" />
            </filter>
            <filter id="cbRopeShadow" x="-10%" y="-25%" width="120%" height="160%">
              <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#0c4a6e" floodOpacity="0.35" />
            </filter>
          </defs>

          {/* FULL ILLUSTRATED CANYON PAINTING (Matched to Reference Photo!) */}
          <image
            href={bridgeSceneryCleanImg}
            x="0"
            y="0"
            width={SCENE_W}
            height={PAINTING_H}
            preserveAspectRatio="none"
          />

          {/* Back horizontal rope connecting plank to plank */}
          <path d={lowerCablePath} fill="none" stroke="#6c3e12" strokeWidth="11" strokeLinecap="round" opacity="0.9" />
          <path
            d={lowerCablePath}
            fill="none"
            stroke="#c88d3a"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="9 7"
            opacity="0.85"
          />

          {/* Main braided golden-tan suspension cable tied cleanly between left & right wooden posts */}
          <g filter="url(#cbRopeShadow)">
            <path d={railCablePath} fill="none" stroke="#6b3e10" strokeWidth="17" strokeLinecap="round" />
            <path d={railCablePath} fill="none" stroke="url(#cbRopeGrad)" strokeWidth="12" strokeLinecap="round" />
            {/* Diagonal rope braid twist sheen */}
            <path
              d={railCablePath}
              fill="none"
              stroke="#fff4c4"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray="11 11"
              opacity="0.58"
            />
            <path
              d={railCablePath}
              fill="none"
              stroke="#8f5716"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="7 15"
              strokeDashoffset="5"
              opacity="0.65"
            />
          </g>

          {/* TILTED 3D CARVED WOODEN STEPPING PLANKS (EXACT count = word length!) */}
          {activeEntry.letters.map((letter, idx) => {
            const center = getBoxCenterSvg(idx, totalSteps);
            const angleDeg = getPlankAngleDeg(idx, totalSteps);
            const isFallingSlot = isFallingTogether && fallTargetIdx === idx;
            const isCompleted = idx < plankIndex;
            const isActiveTarget = idx === plankIndex && !isBridgeCrossed && !isFallingSlot;

            const halfW = boxW / 2;
            const halfH = boxH / 2;
            const topInset = Math.min(10, boxW * 0.08);
            const ropeAttachOffsetX = boxW * 0.34;
            const leftHangerX = center.x - ropeAttachOffsetX;
            const rightHangerX = center.x + ropeAttachOffsetX;
            const leftRopeTop = getRopePointAtX(leftHangerX);
            const rightRopeTop = getRopePointAtX(rightHangerX);

            // Compute top anchor points on the tilted plank so vertical ropes connect seamlessly!
            const rad = (angleDeg * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);
            const localTopY = -halfH + 10;
            const leftPlankTopX = center.x + (-ropeAttachOffsetX) * cosA - localTopY * sinA;
            const leftPlankTopY = center.y + (-ropeAttachOffsetX) * sinA + localTopY * cosA;
            const rightPlankTopX = center.x + ropeAttachOffsetX * cosA - localTopY * sinA;
            const rightPlankTopY = center.y + ropeAttachOffsetX * sinA + localTopY * cosA;

            // Perspective trapezoidal rounded wood plank path
            const makePlankPath = (yOffset: number) =>
              `M ${-halfW + topInset + 10} ${-halfH + yOffset} ` +
              `L ${halfW - topInset - 10} ${-halfH + yOffset} ` +
              `Q ${halfW - topInset} ${-halfH + yOffset} ${halfW - topInset + 2} ${-halfH + 10 + yOffset} ` +
              `L ${halfW - 2} ${halfH - 12 + yOffset} ` +
              `Q ${halfW} ${halfH + yOffset} ${halfW - 14} ${halfH + yOffset} ` +
              `L ${-halfW + 14} ${halfH + yOffset} ` +
              `Q ${-halfW} ${halfH + yOffset} ${-halfW + 2} ${halfH - 12 + yOffset} ` +
              `L ${-halfW + topInset - 2} ${-halfH + 10 + yOffset} ` +
              `Q ${-halfW + topInset} ${-halfH + yOffset} ${-halfW + topInset + 10} ${-halfH + yOffset} Z`;

            // Show snapped dangling golden ropes when the wrong plank falls together with the character!
            if (isFallingSlot) {
              return (
                <g key={`snapped-${idx}`}>
                  {/* Knotted loops left behind on main rope */}
                  <rect x={leftRopeTop.x - 8} y={leftRopeTop.y - 11} width="16" height="22" rx="7" fill="url(#cbKnotGrad)" stroke="#6b3e10" strokeWidth="2.5" />
                  <rect x={rightRopeTop.x - 8} y={rightRopeTop.y - 11} width="16" height="22" rx="7" fill="url(#cbKnotGrad)" stroke="#6b3e10" strokeWidth="2.5" />
                  {/* Dangling frayed broken hanger stubs */}
                  <line x1={leftRopeTop.x} y1={leftRopeTop.y + 10} x2={leftRopeTop.x - 10} y2={leftRopeTop.y + 40} stroke="#c88d3a" strokeWidth="6" strokeLinecap="round" />
                  <line x1={rightRopeTop.x} y1={rightRopeTop.y + 10} x2={rightRopeTop.x + 11} y2={rightRopeTop.y + 44} stroke="#c88d3a" strokeWidth="6" strokeLinecap="round" />
                  {/* Flying wooden splinter chips on snap */}
                  {charAnim === 'shocked' && (
                    <g>
                      <rect x={center.x - boxW * 0.28} y={center.y - 8} width="18" height="8" rx="2" fill="#d97706" stroke="#78350f" strokeWidth="1.5" className="animate-bridge-chip-left" />
                      <rect x={center.x + boxW * 0.14} y={center.y - 5} width="18" height="8" rx="2" fill="#b45309" stroke="#451a03" strokeWidth="1.5" className="animate-bridge-chip-right" />
                    </g>
                  )}
                </g>
              );
            }

            const displayGlyph = isCompleted
              ? letter
              : isActiveTarget && showHint
              ? letter
              : isActiveTarget
              ? '?'
              : '';

            return (
              <g key={`plank-${activeEntry.id}-${idx}`}>
                {/* Twin braided vertical hanger ropes */}
                {[
                  { top: leftRopeTop, botX: leftPlankTopX, botY: leftPlankTopY },
                  { top: rightRopeTop, botX: rightPlankTopX, botY: rightPlankTopY },
                ].map((r, rIdx) => (
                  <g key={`hanger-${rIdx}`}>
                    <line x1={r.top.x} y1={r.top.y + 2} x2={r.botX} y2={r.botY} stroke="#6b3e10" strokeWidth="9" strokeLinecap="round" />
                    <line x1={r.top.x} y1={r.top.y + 2} x2={r.botX} y2={r.botY} stroke="#e6a847" strokeWidth="5.5" strokeLinecap="round" />
                    <line x1={r.top.x} y1={r.top.y + 2} x2={r.botX} y2={r.botY} stroke="#fff3c4" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="6 6" opacity="0.65" />
                  </g>
                ))}

                {/* Tilted 3D Honey-Oak Carved Wooden Plank */}
                <g
                  transform={`translate(${center.x.toFixed(1)}, ${center.y.toFixed(1)}) rotate(${angleDeg.toFixed(2)})`}
                  filter="url(#cbPlankShadow)"
                >
                  {/* Smooth hugging golden-yellow glow outline around the active '?' plank (no boxy crop!) */}
                  {isActiveTarget && (
                    <g className="animate-bridge-active-box">
                      <path
                        d={makePlankPath(4)}
                        fill="none"
                        stroke="#fef08a"
                        strokeWidth="16"
                        strokeLinejoin="round"
                        opacity="0.42"
                      />
                      <path
                        d={makePlankPath(4)}
                        fill="none"
                        stroke="#fef9c3"
                        strokeWidth="8"
                        strokeLinejoin="round"
                        opacity="0.9"
                      />
                    </g>
                  )}

                  {/* Thick 3D mahogany bottom thickness lip */}
                  <path
                    d={makePlankPath(12)}
                    fill="url(#cbWoodDepthGrad)"
                    stroke="#3b1603"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />

                  {/* Main honey-oak wood plank top face */}
                  <path
                    d={makePlankPath(0)}
                    fill={isActiveTarget ? 'url(#cbWoodActiveGrad)' : 'url(#cbWoodPlankGrad)'}
                    stroke={isActiveTarget ? '#fef08a' : '#78350f'}
                    strokeWidth={isActiveTarget ? '3.5' : '3'}
                    strokeLinejoin="round"
                  />

                  {/* Horizontal wood plank seams + soft wood grain highlights */}
                  <line x1={-halfW + topInset + 4} y1={-halfH * 0.34} x2={halfW - topInset - 4} y2={-halfH * 0.34} stroke="#9a4a0c" strokeWidth="2" opacity="0.38" />
                  <line x1={-halfW + 6} y1={halfH * 0.3} x2={halfW - 6} y2={halfH * 0.3} stroke="#9a4a0c" strokeWidth="2.2" opacity="0.42" />
                  <path
                    d={`M ${-halfW + topInset + 14} ${-halfH + 10} L ${halfW - topInset - 14} ${-halfH + 10}`}
                    stroke="#fff7d6"
                    strokeWidth="5"
                    strokeLinecap="round"
                    opacity={isActiveTarget ? '0.62' : '0.35'}
                  />
                  {/* Subtle curved wood grain lines */}
                  <path
                    d={`M ${-halfW * 0.65} ${-halfH * 0.1} Q ${0} ${-halfH * 0.22} ${halfW * 0.65} ${-halfH * 0.08}`}
                    fill="none"
                    stroke="#9a4a0c"
                    strokeWidth="1.6"
                    opacity="0.22"
                  />
                  <path
                    d={`M ${-halfW * 0.6} ${halfH * 0.62} Q ${halfW * 0.05} ${halfH * 0.52} ${halfW * 0.62} ${halfH * 0.66}`}
                    fill="none"
                    stroke="#fef3c7"
                    strokeWidth="1.5"
                    opacity="0.25"
                  />

                  {/* Two glossy cream-gold wooden corner rivets (matching photo!) */}
                  {[
                    { cx: -halfW + 17, cy: halfH - 14 },
                    { cx: halfW - 17, cy: halfH - 14 },
                  ].map((rv, rIdx) => (
                    <g key={`rivet-${rIdx}`}>
                      <circle cx={rv.cx} cy={rv.cy + 2} r="6.2" fill="#4f1e04" opacity="0.55" />
                      <circle cx={rv.cx} cy={rv.cy} r="6" fill="url(#cbRivetGrad)" stroke="#7c2d12" strokeWidth="1.4" />
                      <circle cx={rv.cx - 1.8} cy={rv.cy - 2} r="1.8" fill="#ffffff" opacity="0.85" />
                    </g>
                  ))}

                  {/* Crisp Letter or '?' matching the exact reference photo style! */}
                  {displayGlyph && (
                    <text
                      x="0"
                      y={fontSize * 0.34}
                      textAnchor="middle"
                      fontSize={fontSize}
                      fontWeight="900"
                      fill={isCompleted ? '#ffffff' : isActiveTarget && showHint ? '#ffffff' : '#6c2b08'}
                      stroke={isCompleted ? '#15803d' : isActiveTarget && showHint ? '#92400e' : '#fff7d6'}
                      strokeWidth={isCompleted ? '8' : isActiveTarget && showHint ? '6' : '2'}
                      paintOrder="stroke"
                      strokeLinejoin="round"
                      style={{
                        fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
                        filter: 'drop-shadow(0 3px 0 rgba(69,26,3,0.45))',
                      }}
                    >
                      {displayGlyph}
                    </text>
                  )}

                  {/* Overlapping bright glossy green checkmark badge on completed plank! */}
                  {isCompleted && (
                    <g transform={`translate(${halfW - topInset - 2}, ${-halfH + 4})`}>
                      <circle cx="0" cy="3" r="19" fill="#052e16" opacity="0.28" />
                      <circle cx="0" cy="0" r="18" fill="url(#cbCheckGrad)" stroke="#ffffff" strokeWidth="3.5" />
                      <path
                        d="M-7.5 0.5 L-2 6 L8.5 -5.5"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  )}
                </g>

                {/* Chunky knotted rope loops wrapped tightly AROUND the top main cable */}
                {[leftRopeTop, rightRopeTop].map((rt, kIdx) => (
                  <g key={`knot-${kIdx}`}>
                    <rect x={rt.x - 8} y={rt.y - 11} width="16" height="22" rx="7" fill="url(#cbKnotGrad)" stroke="#6b3e10" strokeWidth="2.4" />
                    <line x1={rt.x - 5} y1={rt.y - 2} x2={rt.x + 5} y2={rt.y - 2} stroke="#8d5a14" strokeWidth="2" opacity="0.7" />
                    <line x1={rt.x - 5} y1={rt.y + 4} x2={rt.x + 5} y2={rt.y + 4} stroke="#8d5a14" strokeWidth="2" opacity="0.7" />
                    <circle cx={rt.x - 2} cy={rt.y - 6} r="2.2" fill="#fff7d6" opacity="0.7" />
                  </g>
                ))}
              </g>
            );
          })}

          {/* HUGE RIVER SPLASH FX (Synced when Box + Character hit the river!) */}
          {showSplash && (
            <g transform={`translate(${splashX}, ${RIVER_SURFACE_Y + 2})`}>
              {/* Expanding splash rings */}
              <ellipse cx="0" cy="6" rx="74" ry="18" fill="none" stroke="#e0f2fe" strokeWidth="6" className="animate-bridge-splash-ring" />
              <ellipse cx="0" cy="8" rx="92" ry="22" fill="none" stroke="#bae6fd" strokeWidth="4" className="animate-bridge-splash-ring-delay" />
              {/* Frothy splash crown */}
              <path
                d="M-68 6 L-52 -58 L-24 -22 L0 -88 L26 -24 L56 -62 L70 6 Z"
                fill="#e0f2fe"
                stroke="#ffffff"
                strokeWidth="3"
                strokeLinejoin="round"
                className="animate-bridge-splash-crown"
              />
              {/* Flying water droplets */}
              <circle cx="-46" cy="-14" r="11" fill="#bae6fd" className="animate-bridge-drop-left" />
              <circle cx="0" cy="-22" r="13" fill="#ffffff" className="animate-bridge-drop-center" />
              <circle cx="48" cy="-14" r="11" fill="#bae6fd" className="animate-bridge-drop-right" />
              {/* Rising water bubbles */}
              <circle cx="-24" cy="4" r="7" fill="#e0f2fe" className="animate-bridge-bubble-1" />
              <circle cx="14" cy="6" r="9" fill="#ffffff" className="animate-bridge-bubble-2" />
              <circle cx="34" cy="2" r="6" fill="#bae6fd" className="animate-bridge-bubble-3" />
            </g>
          )}
        </svg>

        {/* 2. STANDING / HOPPING / HAPPY / RESPAWNING / VICTORY BIG CHARACTER LAYER */}
        {!isFallingTogether && (
          <div
            className="absolute pointer-events-none transition-all duration-300 ease-out"
            style={{
              left: `${(standAnchor.x / SCENE_W) * 100}%`,
              top: `${(standAnchor.y / SCENE_H) * 100}%`,
              width: `${charSizePctW}%`,
              transform: `translate(-50%, -94%) rotate(${standAnchor.angleDeg.toFixed(1)}deg)`,
              zIndex: 20,
            }}
          >
            {/* Grounded soft contact shadow directly on the box/cliff beneath the character's feet */}
            <div
              className="absolute left-1/2 bottom-[3%] -translate-x-1/2 rounded-full bg-slate-950/35 blur-[2px]"
              style={{ width: '58%', height: '9%' }}
            />

            {/* Floating Comic Emotion Bubble */}
            {emotionCallout && (
              <div
                key={`emo-${emotionCallout.text}-${plankIndex}-${charAnim}`}
                className={`absolute left-1/2 -top-6 sm:-top-9 whitespace-nowrap px-2.5 py-0.5 sm:px-3.5 sm:py-1 rounded-full font-black text-xs sm:text-base lg:text-lg border-2 shadow-lg z-30 ${
                  emotionCallout.tone === 'win'
                    ? 'bg-amber-300 text-slate-950 border-white animate-bridge-emotion-hold'
                    : emotionCallout.tone === 'dizzy'
                    ? 'bg-sky-100 text-sky-900 border-sky-400 animate-bridge-emotion-pop'
                    : 'bg-emerald-400 text-slate-950 border-white animate-bridge-emotion-pop'
                }`}
              >
                {emotionCallout.text}
              </div>
            )}

            {/* Victory Golden Crown */}
            {isBridgeCrossed && (
              <div className="absolute left-1/2 -top-1 sm:-top-2 -translate-x-1/2 z-20 animate-bounce">
                <Crown className="w-7 h-7 sm:w-10 sm:h-10 text-amber-400 fill-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" />
              </div>
            )}

            {/* Happy / Victory Sparkling Stars */}
            {(charAnim === 'happy' || charAnim === 'crossed') && (
              <div className="absolute inset-0 pointer-events-none">
                <Sparkles
                  className="absolute -left-2 top-6 w-5 h-5 sm:w-7 sm:h-7 text-amber-300 animate-bridge-sparkle"
                  style={{ '--sx': '-18px' } as React.CSSProperties}
                />
                <Sparkles
                  className="absolute -right-2 top-8 w-5 h-5 sm:w-7 sm:h-7 text-yellow-200 animate-bridge-sparkle"
                  style={{ '--sx': '18px', animationDelay: '0.14s' } as React.CSSProperties}
                />
                <Sparkles
                  className="absolute left-1/2 -top-2 w-4 h-4 sm:w-6 sm:h-6 text-white animate-bridge-sparkle"
                  style={{ '--sx': '4px', animationDelay: '0.08s' } as React.CSSProperties}
                />
              </div>
            )}

            {/* Respawn Orbiting Dizzy Stars */}
            {charAnim === 'respawning' && (
              <div className="absolute left-1/2 top-1 -translate-x-1/2 flex items-center gap-3 z-20">
                <span className="text-lg sm:text-2xl animate-bridge-dizzy-spin">⭐</span>
                <span className="text-base sm:text-xl animate-bridge-dizzy-spin">💫</span>
              </div>
            )}

            {/* BIG Expressive 3D Character Cutout Sprite */}
            <div className={`relative w-full aspect-square ${charInnerAnimClass}`}>
              <img
                src={cutoutCharSrc}
                alt={activeChar.label}
                className="w-full h-full object-contain drop-shadow-[0_10px_14px_rgba(15,23,42,0.35)]"
              />
            </div>
          </div>
        )}

        {/* 3. SYNCHRONIZED WRONG-BOX + CHARACTER UNIT (THEY FALL DOWN TOGETHER!) */}
        {isFallingTogether && fallingBoxCenter && (
          <div
            className={`absolute pointer-events-none flex flex-col items-center z-30 ${
              charAnim === 'falling' ? 'animate-bridge-unit-fall' : ''
            }`}
            style={{
              left: `${(fallingBoxCenter.x / SCENE_W) * 100}%`,
              // Anchor exact vertical center of the crimson letter box directly at its bridge slot
              top: `${((fallingBoxCenter.y + boxH / 2) / SCENE_H) * 100}%`,
              width: `${Math.max(charSizePctW, ((boxW + 10) / SCENE_W) * 100)}%`,
              transform: 'translate(-50%, -100%)',
            }}
          >
            {/* Cartoon wind speed lines shooting upward while plunging */}
            {charAnim === 'falling' && (
              <div className="absolute inset-x-0 -top-10 bottom-0 overflow-visible pointer-events-none">
                <div className="absolute left-[10%] top-2 w-1 h-12 rounded-full bg-white/85 animate-bridge-speed-line" />
                <div className="absolute right-[12%] top-6 w-1 h-14 rounded-full bg-white/85 animate-bridge-speed-line" style={{ animationDelay: '0.12s' }} />
                <div className="absolute left-[46%] -top-4 w-1 h-10 rounded-full bg-sky-100/80 animate-bridge-speed-line" style={{ animationDelay: '0.2s' }} />
              </div>
            )}

            {/* Giant Comic Emotion Bubble (WHOA!! / UH-OH!! / OOPS!!) */}
            {(charAnim === 'shocked' || charAnim === 'falling') && (
              <div className="absolute left-1/2 -top-9 sm:-top-12 whitespace-nowrap px-3 py-1 rounded-full bg-rose-500 text-white border-2 border-yellow-200 font-black text-sm sm:text-lg lg:text-xl shadow-xl animate-bridge-emotion-hold z-40">
                {emotionCallout?.text || 'WHOA!!'}
              </div>
            )}

            {/* Sweat Drops & !! Shock Marks during hang-time */}
            {charAnim === 'shocked' && (
              <>
                <span
                  className="absolute left-[14%] top-[24%] text-sky-300 font-black text-lg sm:text-2xl animate-bridge-sweat"
                  style={{ '--dx': '-24px' } as React.CSSProperties}
                >
                  💦
                </span>
                <span
                  className="absolute right-[14%] top-[22%] text-sky-300 font-black text-lg sm:text-2xl animate-bridge-sweat"
                  style={{ '--dx': '24px', animationDelay: '0.16s' } as React.CSSProperties}
                >
                  💦
                </span>
              </>
            )}

            {/* Spinning Dizzy Stars during plunge */}
            {charAnim === 'falling' && (
              <div className="absolute left-1/2 top-[2%] -translate-x-1/2 flex gap-4 z-40">
                <span className="text-lg sm:text-2xl animate-bridge-dizzy-spin">⭐</span>
                <span className="text-lg sm:text-2xl animate-bridge-dizzy-spin">⭐</span>
              </div>
            )}

            {/* BIG Character standing directly on top of the breaking letter box! */}
            <div
              className={`w-full aspect-square -mb-2 sm:-mb-3 relative z-20 ${
                charAnim === 'jumping-wrong'
                  ? 'animate-bridge-char-hop'
                  : charAnim === 'shocked'
                  ? 'animate-bridge-char-shock'
                  : ''
              }`}
            >
              <img
                src={cutoutCharSrc}
                alt={activeChar.label}
                className="w-full h-full object-contain drop-shadow-[0_10px_14px_rgba(15,23,42,0.45)]"
                style={{
                  filter: charAnim === 'shocked' ? 'saturate(1.15) contrast(1.06)' : undefined,
                }}
              />
            </div>

            {/* THE CRIMSON LETTER BOX — physically locked underneath the character's feet! */}
            <div
              className="relative z-10 flex justify-center"
              style={{
                width: `${(boxW / Math.max(boxW + 10, (charSizePctW / 100) * SCENE_W)) * 100}%`,
              }}
            >
              <FallingLetterBox
                letter={wrongLetterFlash || '?'}
                aspectRatio={`${boxW} / ${boxH}`}
              />
            </div>
          </div>
        )}
        </div>{/* End centered exact-coordinate playable stage */}

        {/* 4. BRIDGE CROSSED CELEBRATION OVERLAY */}
        {isBridgeCrossed && (
          <div className="absolute inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
            <div className="bg-white/95 backdrop-blur-md border-4 border-amber-300 rounded-3xl p-4 sm:p-6 max-w-md w-full shadow-2xl text-center space-y-3">
              <div className="flex items-center justify-center gap-3">
                <img
                  src={cutoutCharSrc}
                  alt={activeChar.label}
                  className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md"
                />
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                  <Trophy size={34} />
                </div>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                  Bridge Crossed!
                </h2>
                <p className="text-sm font-bold text-slate-600">
                  {activeChar.label} spelled{' '}
                  <span className="text-emerald-600 font-black tracking-wider">
                    {activeEntry.word}
                  </span>{' '}
                  across all {totalSteps} steps!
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

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleNextWord}
                  className="col-span-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer whitespace-nowrap"
                >
                  <SkipForward size={16} />
                  <span>Next Word</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestartCurrentWord}
                  className="py-3 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
                  title="Replay this word"
                >
                  <RefreshCw size={16} />
                </button>
              </div>
              <button
                type="button"
                onClick={onShowPodium}
                className="w-full py-2.5 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Sparkles size={16} />
                <span>Show Podium</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM: FULL A–Z ALPHABET KEYBOARD (1 wide row on desktop so all 26 keys fit cleanly!) */}
      <div className="bg-slate-950/85 backdrop-blur-md border-2 border-sky-300/35 rounded-2xl p-2 sm:p-2.5 shadow-xl shrink-0">
        <div className="grid grid-cols-7 sm:grid-cols-[repeat(13,minmax(0,1fr))] xl:grid-cols-[repeat(26,minmax(0,1fr))] gap-1 sm:gap-1.5">
          {ALPHABET.map((letter) => {
            const isWrongNow = wrongLetterFlash === letter;
            const isCorrectNow = lastCorrectFlash === letter;
            const isHintGlow = showHint && expectedNextLetter === letter;
            const disabled = isInputLocked;

            return (
              <button
                key={letter}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectLetter(letter)}
                className={`min-h-[40px] sm:min-h-[44px] xl:min-h-[46px] rounded-lg sm:rounded-xl font-black text-sm sm:text-base xl:text-lg transition-all duration-150 flex items-center justify-center cursor-pointer active:translate-y-0.5 ${
                  isWrongNow
                    ? 'bg-rose-600 text-white border-2 border-rose-200 border-b-4 border-b-rose-900 scale-95'
                    : isCorrectNow
                    ? 'bg-emerald-500 text-white border-2 border-emerald-200 border-b-4 border-b-emerald-800 scale-105'
                    : isHintGlow
                    ? 'bg-amber-300 text-slate-950 border-2 border-white border-b-4 border-b-amber-600 ring-2 ring-amber-300 scale-105'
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
