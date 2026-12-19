export type WhatsMissingSfxKind =
  | 'deal'
  | 'tap'
  | 'flip'
  | 'revealFlip'
  | 'shuffle'
  | 'tick'
  | 'tock'
  | 'urgentTick'
  | 'timeUp'
  | 'scrub'
  | 'addTime'
  | 'funny'
  | 'correct'
  | 'wrong'
  | 'victory';

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Shared What's Missing? classroom Web Audio SFX engine used by
 * What's Missing?, Reveal & Guess, and Memory Grid.
 */
export function playWhatsMissingSfx(
  kind: WhatsMissingSfxKind,
  soundEnabled: boolean,
  soundVolume: number
): void {
  if (!soundEnabled || soundVolume <= 0 || typeof window === 'undefined') return;
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const vol = Math.max(0.02, (soundVolume / 100) * 0.26);
    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      gainMult: number = 1,
      endFreq?: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, endFreq),
          now + startOffset + duration
        );
      }
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol * gainMult, now + startOffset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    const playNoiseWhoosh = (
      startOffset: number,
      duration: number,
      freq: number,
      gainMult = 0.45
    ) => {
      const sampleRate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / length) * Math.PI);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, now + startOffset);
      filter.Q.setValueAtTime(1.4, now + startOffset);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(
        vol * gainMult,
        now + startOffset + duration * 0.35
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now + startOffset);
    };

    if (kind === 'tick') {
      playTone(1320, 0, 0.032, 'triangle', 0.65, 840);
      playTone(2650, 0, 0.016, 'sine', 0.32);
    } else if (kind === 'tock') {
      playTone(980, 0, 0.036, 'triangle', 0.6, 620);
      playTone(1920, 0, 0.018, 'sine', 0.25);
    } else if (kind === 'urgentTick') {
      playTone(1520, 0, 0.04, 'triangle', 0.85, 960);
      playTone(1180, 0.09, 0.045, 'triangle', 0.65, 760);
      playTone(880, 0, 0.14, 'sine', 0.55);
    } else if (kind === 'timeUp') {
      playTone(783.99, 0, 0.16, 'triangle', 0.9);
      playTone(1046.5, 0.09, 0.28, 'sine', 0.95);
    } else if (kind === 'scrub') {
      playTone(740, 0, 0.028, 'sine', 0.38, 920);
    } else if (kind === 'addTime') {
      playTone(523.25, 0, 0.1, 'triangle', 0.8);
      playTone(659.25, 0.07, 0.1, 'triangle', 0.85);
      playTone(783.99, 0.14, 0.14, 'triangle', 0.9);
      playTone(1046.5, 0.21, 0.22, 'sine', 0.95);
    } else if (kind === 'funny') {
      playTone(340, 0, 0.14, 'sine', 0.75, 680);
      playTone(660, 0.11, 0.14, 'triangle', 0.7, 940);
    } else if (kind === 'deal') {
      playNoiseWhoosh(0, 0.12, 1600, 0.32);
      playTone(523.25, 0, 0.11, 'triangle', 0.75);
      playTone(659.25, 0.07, 0.15, 'triangle', 0.8);
    } else if (kind === 'tap') {
      playTone(620, 0, 0.09, 'sine', 0.65);
    } else if (kind === 'flip') {
      playNoiseWhoosh(0, 0.16, 1850, 0.55);
      playTone(420, 0, 0.08, 'triangle', 0.65, 620);
      playTone(587.33, 0.08, 0.11, 'triangle', 0.7);
    } else if (kind === 'revealFlip') {
      playNoiseWhoosh(0, 0.2, 2100, 0.6);
      playTone(523.25, 0.02, 0.12, 'triangle', 0.8);
      playTone(659.25, 0.09, 0.14, 'triangle', 0.85);
      playTone(783.99, 0.16, 0.16, 'triangle', 0.9);
      playTone(1174.66, 0.23, 0.28, 'sine', 0.85);
    } else if (kind === 'shuffle') {
      playNoiseWhoosh(0, 0.14, 1500, 0.48);
      playTone(392, 0, 0.07, 'sine', 0.55);
      playTone(493.88, 0.08, 0.07, 'sine', 0.55);
      playTone(587.33, 0.16, 0.09, 'sine', 0.55);
    } else if (kind === 'correct') {
      playTone(523.25, 0, 0.12, 'triangle', 1);
      playTone(659.25, 0.09, 0.12, 'triangle', 1);
      playTone(783.99, 0.18, 0.16, 'triangle', 1);
      playTone(1046.5, 0.28, 0.3, 'sine', 1.05);
    } else if (kind === 'wrong') {
      playTone(300, 0, 0.15, 'sawtooth', 0.45, 240);
      playTone(215, 0.14, 0.28, 'sawtooth', 0.45, 160);
    } else if (kind === 'victory') {
      playTone(523.25, 0, 0.14, 'triangle', 1);
      playTone(659.25, 0.11, 0.14, 'triangle', 1);
      playTone(783.99, 0.22, 0.14, 'triangle', 1);
      playTone(1046.5, 0.34, 0.4, 'triangle', 1.15);
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
}
