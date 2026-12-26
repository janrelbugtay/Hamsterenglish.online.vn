/**
 * Push Wars Dedicated Web Audio Synthesizer
 * Punchy, playful 2D arcade territory-pushing sound effects, head-to-head electric clash audio,
 * multiplayer push-hold charging pulses, and joyous victory fanfare
 * (completely distinct from Hamster Combat — zero fighting voice announcements).
 */

export type PushWarsSfxType =
  | 'round_start'
  | 'push'
  | 'kick_push'
  | 'head_push'
  | 'mega_push'
  | 'clash_together'
  | 'pushed_back'
  | 'charge_tick'
  | 'charge_ready'
  | 'hold_pulse'
  | 'slip'
  | 'select'
  | 'win_celebrate';

let pwAudioCtx: AudioContext | null = null;
let pwMuted = false;
let pwVolume = 0.85;
let lastClashSfxAt = 0;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!pwAudioCtx || (pwAudioCtx.state as string) === 'closed') {
    pwAudioCtx = new AudioCtx();
  }
  if (pwAudioCtx.state !== 'running') {
    pwAudioCtx.resume().catch(() => {});
  }
  return pwAudioCtx;
}

export function setPushWarsAudioMuted(muted: boolean): void {
  pwMuted = muted;
}

export function getPushWarsAudioMuted(): boolean {
  return pwMuted;
}

export function setPushWarsAudioVolume(volumePercent: number): void {
  pwVolume = Math.max(0, Math.min(1, volumePercent / 100));
}

function makeNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

function playTone(
  ctx: AudioContext,
  opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd?: number;
    startTime: number;
    duration: number;
    gain: number;
    attack?: number;
  }
) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(Math.max(20, opts.freqStart), opts.startTime);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.freqEnd),
      opts.startTime + opts.duration
    );
  }
  const atk = opts.attack ?? 0.01;
  const peak = Math.max(0.0001, opts.gain * pwVolume);
  g.gain.setValueAtTime(0.0001, opts.startTime);
  g.gain.linearRampToValueAtTime(peak, opts.startTime + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.025);
}

function playFilteredNoise(
  ctx: AudioContext,
  opts: {
    filterType: BiquadFilterType;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    startTime: number;
    duration: number;
    gain: number;
    attack?: number;
  }
) {
  const src = ctx.createBufferSource();
  src.buffer = makeNoiseBuffer(ctx, opts.duration + 0.02);
  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.setValueAtTime(Math.max(40, opts.freqStart), opts.startTime);
  if (opts.freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.freqEnd),
      opts.startTime + opts.duration
    );
  }
  filter.Q.value = opts.q ?? 1.2;

  const g = ctx.createGain();
  const atk = opts.attack ?? 0.012;
  const peak = Math.max(0.0001, opts.gain * pwVolume);
  g.gain.setValueAtTime(0.0001, opts.startTime);
  g.gain.linearRampToValueAtTime(peak, opts.startTime + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(opts.startTime);
  src.stop(opts.startTime + opts.duration + 0.025);
}

export function playPushWarsSFX(type: PushWarsSfxType, intensity = 1): void {
  if (pwMuted || pwVolume <= 0.001) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const clampedIntensity = Math.max(0.2, Math.min(2, intensity));

    if (type === 'select') {
      playTone(ctx, {
        type: 'triangle',
        freqStart: 540,
        freqEnd: 820,
        startTime: now,
        duration: 0.085,
        gain: 0.22,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: 920,
        freqEnd: 1240,
        startTime: now + 0.038,
        duration: 0.085,
        gain: 0.16,
      });
      return;
    }

    if (type === 'kick_push') {
      // Crisp martial whoosh + punchy boot thwack
      playFilteredNoise(ctx, {
        filterType: 'bandpass',
        freqStart: 1800,
        freqEnd: 520,
        q: 1.8,
        startTime: now,
        duration: 0.11,
        gain: 0.24 * clampedIntensity,
      });
      playTone(ctx, {
        type: 'triangle',
        freqStart: 280,
        freqEnd: 78,
        startTime: now + 0.03,
        duration: 0.14,
        gain: 0.34 * clampedIntensity,
        attack: 0.004,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: 620,
        freqEnd: 940,
        startTime: now + 0.045,
        duration: 0.09,
        gain: 0.16 * clampedIntensity,
      });
      return;
    }

    if (type === 'head_push') {
      // Playful cartoon boing/bonk head-ram impact
      playTone(ctx, {
        type: 'sine',
        freqStart: 190,
        freqEnd: 420,
        startTime: now,
        duration: 0.12,
        gain: 0.3 * clampedIntensity,
        attack: 0.005,
      });
      playTone(ctx, {
        type: 'triangle',
        freqStart: 360,
        freqEnd: 115,
        startTime: now + 0.025,
        duration: 0.15,
        gain: 0.28 * clampedIntensity,
        attack: 0.005,
      });
      return;
    }

    if (type === 'round_start') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const t = now + i * 0.07;
        const isLast = i === notes.length - 1;
        playTone(ctx, {
          type: 'triangle',
          freqStart: freq,
          freqEnd: freq * 1.015,
          startTime: t,
          duration: isLast ? 0.38 : 0.13,
          gain: isLast ? 0.3 : 0.21,
        });
        playTone(ctx, {
          type: 'sine',
          freqStart: freq * 2,
          startTime: t,
          duration: isLast ? 0.3 : 0.1,
          gain: isLast ? 0.12 : 0.08,
        });
      });
      playFilteredNoise(ctx, {
        filterType: 'bandpass',
        freqStart: 900,
        freqEnd: 2600,
        q: 2.0,
        startTime: now + 0.18,
        duration: 0.16,
        gain: 0.14,
      });
      return;
    }

    if (type === 'push') {
      playTone(ctx, {
        type: 'sine',
        freqStart: 165,
        freqEnd: 48,
        startTime: now,
        duration: 0.18,
        gain: 0.42 * Math.min(1.2, clampedIntensity),
        attack: 0.005,
      });
      playTone(ctx, {
        type: 'triangle',
        freqStart: 320,
        freqEnd: 680,
        startTime: now + 0.012,
        duration: 0.13,
        gain: 0.26,
        attack: 0.007,
      });
      playFilteredNoise(ctx, {
        filterType: 'bandpass',
        freqStart: 580,
        freqEnd: 2300,
        q: 1.3,
        startTime: now,
        duration: 0.17,
        gain: 0.24,
        attack: 0.014,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: 1460,
        freqEnd: 920,
        startTime: now + 0.055,
        duration: 0.095,
        gain: 0.09,
        attack: 0.008,
      });
      return;
    }

    if (type === 'mega_push') {
      playTone(ctx, {
        type: 'sine',
        freqStart: 195,
        freqEnd: 38,
        startTime: now,
        duration: 0.32,
        gain: 0.48,
        attack: 0.005,
      });
      playTone(ctx, {
        type: 'sawtooth',
        freqStart: 120,
        freqEnd: 55,
        startTime: now,
        duration: 0.2,
        gain: 0.15,
        attack: 0.006,
      });
      const chord = [440, 554.37, 659.25, 880, 1108.73, 1318.5];
      chord.forEach((f, idx) => {
        playTone(ctx, {
          type: idx % 2 === 0 ? 'triangle' : 'sine',
          freqStart: f * 0.9,
          freqEnd: f * 1.07,
          startTime: now + idx * 0.024,
          duration: 0.3,
          gain: 0.17,
        });
      });
      playFilteredNoise(ctx, {
        filterType: 'bandpass',
        freqStart: 420,
        freqEnd: 3200,
        q: 1.0,
        startTime: now,
        duration: 0.28,
        gain: 0.3,
        attack: 0.018,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: 1620,
        freqEnd: 880,
        startTime: now + 0.07,
        duration: 0.14,
        gain: 0.1,
      });
      return;
    }

    if (type === 'clash_together') {
      const wallNow = Date.now();
      if (wallNow - lastClashSfxAt < 260) return;
      lastClashSfxAt = wallNow;

      playTone(ctx, {
        type: 'sawtooth',
        freqStart: 112,
        freqEnd: 92,
        startTime: now,
        duration: 0.28,
        gain: 0.2,
        attack: 0.008,
      });
      playTone(ctx, {
        type: 'sawtooth',
        freqStart: 124,
        freqEnd: 100,
        startTime: now,
        duration: 0.28,
        gain: 0.18,
        attack: 0.008,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: 210,
        freqEnd: 52,
        startTime: now,
        duration: 0.24,
        gain: 0.42,
        attack: 0.004,
      });
      [0, 0.065, 0.135].forEach((offset, i) => {
        playFilteredNoise(ctx, {
          filterType: 'bandpass',
          freqStart: 2200 + i * 550,
          freqEnd: 4600 - i * 400,
          q: 3.2,
          startTime: now + offset,
          duration: 0.07,
          gain: 0.26 - i * 0.04,
          attack: 0.004,
        });
        playTone(ctx, {
          type: 'square',
          freqStart: 780 + i * 210,
          freqEnd: 440 + i * 160,
          startTime: now + offset,
          duration: 0.065,
          gain: 0.11,
          attack: 0.003,
        });
      });
      playTone(ctx, {
        type: 'triangle',
        freqStart: 520,
        freqEnd: 1040,
        startTime: now + 0.03,
        duration: 0.24,
        gain: 0.16,
      });
      return;
    }

    if (type === 'pushed_back') {
      playTone(ctx, {
        type: 'sine',
        freqStart: 1550,
        freqEnd: 820,
        startTime: now,
        duration: 0.13,
        gain: 0.14,
        attack: 0.006,
      });
      playFilteredNoise(ctx, {
        filterType: 'highpass',
        freqStart: 1100,
        freqEnd: 500,
        q: 1.0,
        startTime: now,
        duration: 0.14,
        gain: 0.15,
      });
      return;
    }

    if (type === 'charge_tick') {
      const step = Math.max(1, Math.min(3, Math.round(intensity)));
      const baseFreqs = [587.33, 739.99, 987.77];
      const freq = baseFreqs[step - 1] || 659.25;
      playTone(ctx, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq * 1.12,
        startTime: now,
        duration: 0.14,
        gain: 0.26,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: freq * 2,
        startTime: now + 0.02,
        duration: 0.12,
        gain: 0.11,
      });
      return;
    }

    if (type === 'charge_ready') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, idx) => {
        playTone(ctx, {
          type: 'triangle',
          freqStart: f,
          startTime: now + idx * 0.045,
          duration: idx === notes.length - 1 ? 0.34 : 0.12,
          gain: idx === notes.length - 1 ? 0.3 : 0.2,
        });
      });
      return;
    }

    if (type === 'hold_pulse') {
      const prog = Math.max(0, Math.min(1, intensity));
      const freq = 320 + prog * 680;
      playTone(ctx, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq * 1.14,
        startTime: now,
        duration: 0.075,
        gain: 0.16 + prog * 0.12,
        attack: 0.006,
      });
      playTone(ctx, {
        type: 'sine',
        freqStart: 110 + prog * 80,
        freqEnd: 75 + prog * 40,
        startTime: now,
        duration: 0.08,
        gain: 0.18 + prog * 0.1,
        attack: 0.005,
      });
      return;
    }

    if (type === 'slip') {
      playTone(ctx, {
        type: 'sine',
        freqStart: 380,
        freqEnd: 165,
        startTime: now,
        duration: 0.2,
        gain: 0.24,
      });
      playTone(ctx, {
        type: 'triangle',
        freqStart: 270,
        freqEnd: 135,
        startTime: now + 0.07,
        duration: 0.16,
        gain: 0.16,
      });
      return;
    }

    if (type === 'win_celebrate') {
      [0, 0.15, 0.32].forEach((offset, idx) => {
        playFilteredNoise(ctx, {
          filterType: 'highpass',
          freqStart: 1500 + idx * 250,
          startTime: now + offset,
          duration: 0.09,
          gain: 0.3,
          attack: 0.005,
        });
        playTone(ctx, {
          type: 'sine',
          freqStart: 230 + idx * 25,
          freqEnd: 70,
          startTime: now + offset,
          duration: 0.11,
          gain: 0.28,
          attack: 0.004,
        });
      });

      const fanfare: Array<{ f: number; t: number; d: number; v: number }> = [
        { f: 523.25, t: 0.05, d: 0.16, v: 0.25 },
        { f: 659.25, t: 0.17, d: 0.16, v: 0.26 },
        { f: 783.99, t: 0.29, d: 0.18, v: 0.28 },
        { f: 1046.5, t: 0.43, d: 0.6, v: 0.34 },
        { f: 783.99, t: 0.43, d: 0.6, v: 0.21 },
        { f: 659.25, t: 0.43, d: 0.6, v: 0.19 },
        { f: 1318.5, t: 0.62, d: 0.62, v: 0.24 },
      ];
      fanfare.forEach((n) => {
        playTone(ctx, {
          type: 'triangle',
          freqStart: n.f,
          startTime: now + n.t,
          duration: n.d,
          gain: n.v,
        });
        playTone(ctx, {
          type: 'sine',
          freqStart: n.f * 2,
          startTime: now + n.t,
          duration: n.d * 0.78,
          gain: n.v * 0.36,
        });
      });

      const sparkles = [1567.98, 1760, 2093, 2349.32, 2637.02, 3135.96];
      sparkles.forEach((sf, i) => {
        playTone(ctx, {
          type: 'sine',
          freqStart: sf,
          startTime: now + 0.5 + i * 0.07,
          duration: 0.28,
          gain: 0.11,
        });
      });
    }
  } catch {
    // Ignore audio context errors gracefully
  }
}
