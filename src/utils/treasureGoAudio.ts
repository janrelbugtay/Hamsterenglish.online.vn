import { TreasureChestRarity } from './treasureGoTypes';

class TreasureGoAudioEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.muted = localStorage.getItem('treasure_go_muted') === '1';
      } catch {}
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlockAudio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public getMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('treasure_go_muted', mute ? '1' : '0');
        if (mute && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {}
    }
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'triangle',
    peakGain = 0.14
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playPitchSlide(
    startFreq: number,
    endFreq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = 'sine',
    peakGain = 0.14
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playFilteredNoise(
    startOffset: number,
    duration: number,
    startFilterHz: number,
    endFilterHz: number,
    q = 1.6,
    peakGain = 0.14,
    filterType: BiquadFilterType = 'bandpass'
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(60, startFilterHz), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFilterHz), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + Math.min(0.035, duration * 0.28));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  public playScanPulse(): void {
    this.playTone(580, 0, 0.11, 'sine', 0.06);
    this.playTone(880, 0.06, 0.14, 'sine', 0.05);
  }

  public playTreasureDetected(): void {
    this.playTone(523.25, 0, 0.12, 'triangle', 0.11);
    this.playTone(659.25, 0.08, 0.14, 'triangle', 0.12);
    this.playTone(783.99, 0.16, 0.22, 'sine', 0.13);
  }

  // ============================================================================
  // GIFT HUNT AR PROCEDURAL SOUND EFFECTS (SPAWN, THROW, MISS, HIT, BOUNCE, CATCH)
  // ============================================================================
  public playGiftSpawn(rarity: 'common' | 'rare' | 'epic' | 'legendary' = 'common'): void {
    const isHigh = rarity === 'epic' || rarity === 'legendary';
    const baseNotes =
      rarity === 'legendary'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rarity === 'epic'
        ? [493.88, 659.25, 783.99, 1174.66]
        : rarity === 'rare'
        ? [523.25, 659.25, 880, 1046.5]
        : [523.25, 659.25, 783.99];

    // Soft airy pop on floor appearance
    this.playPitchSlide(260, 580, 0, 0.11, 'sine', 0.09);
    baseNotes.forEach((n, idx) => {
      this.playTone(n, 0.04 + idx * 0.065, isHigh ? 0.34 : 0.24, 'triangle', 0.11);
      if (isHigh) {
        this.playTone(n * 2, 0.06 + idx * 0.065, 0.22, 'sine', 0.045);
      }
    });
  }

  public playGiftThrowWhoosh(power = 0.9): void {
    const clamped = Math.max(0.35, Math.min(1.5, power));
    const lowHz = 360 + clamped * 240;
    const highHz = 1250 + clamped * 950;
    const vol = 0.11 + clamped * 0.06;
    // Layered airy swoosh + subtle spinning whistle
    this.playFilteredNoise(0, 0.26, lowHz, highHz, 1.8, vol, 'bandpass');
    this.playFilteredNoise(0.06, 0.22, highHz * 0.9, lowHz * 0.75, 2.4, vol * 0.65, 'bandpass');
    this.playPitchSlide(290 + clamped * 90, 590 + clamped * 160, 0.01, 0.16, 'sine', 0.065);
  }

  public playGiftMiss(): void {
    // Playful descending cartoon whiff followed by soft muffled floor thud
    this.playPitchSlide(520, 195, 0, 0.22, 'triangle', 0.1);
    this.playPitchSlide(240, 115, 0.12, 0.2, 'sine', 0.09);
    // Soft muted thud as wrap hits the floor and tumbles away
    this.playPitchSlide(135, 58, 0.18, 0.13, 'sine', 0.14);
    this.playFilteredNoise(0.18, 0.12, 420, 140, 1.1, 0.1, 'lowpass');
  }

  public playGiftHitImpact(isRareWrap = false): void {
    // Crisp tactile pop + bright contact chime
    this.playPitchSlide(180, 620, 0, 0.085, 'triangle', 0.18);
    this.playFilteredNoise(0, 0.07, 1600, 700, 1.4, 0.12, 'bandpass');
    this.playTone(isRareWrap ? 1174.66 : 987.77, 0.02, 0.22, 'sine', 0.13);
    this.playTone(isRareWrap ? 1567.98 : 1318.5, 0.06, 0.25, 'triangle', 0.1);
  }

  public playGiftShieldBounce(): void {
    // Metallic ricochet clang + descending spark ping for Epic/Legendary deflection
    this.playPitchSlide(920, 410, 0, 0.16, 'sawtooth', 0.1);
    this.playPitchSlide(1340, 580, 0.01, 0.18, 'triangle', 0.11);
    this.playTone(1760, 0.01, 0.14, 'sine', 0.075);
    this.playFilteredNoise(0, 0.11, 2400, 900, 3.0, 0.1, 'bandpass');
  }

  public playGiftWrappingSwirl(isRareWrap = false): void {
    // Swirling silky ribbon rustle + rising crystalline arpeggio
    this.playFilteredNoise(0, 0.42, 900, 2600, 2.2, 0.07, 'bandpass');
    const notes = isRareWrap
      ? [587.33, 739.99, 880, 1174.66, 1479.98, 1760]
      : [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.05 + idx * 0.075, 0.24, 'triangle', 0.11);
      this.playTone(n * 1.5, 0.07 + idx * 0.075, 0.16, 'sine', 0.04);
    });
  }

  public playGiftCatchCelebration(rarity: 'common' | 'rare' | 'epic' | 'legendary' = 'common'): void {
    // Festive confetti cannon pop
    this.playFilteredNoise(0, 0.14, 1800, 520, 0.9, 0.15, 'bandpass');
    this.playPitchSlide(210, 90, 0, 0.11, 'sine', 0.15);

    const melody =
      rarity === 'legendary'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093]
        : rarity === 'epic'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : rarity === 'rare'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [523.25, 659.25, 783.99, 1046.5];

    melody.forEach((n, idx) => {
      const t = 0.05 + idx * 0.075;
      this.playTone(n, t, 0.34, 'triangle', 0.14);
      if (rarity === 'epic' || rarity === 'legendary') {
        this.playTone(n * 0.5, t, 0.3, 'sine', 0.08);
      }
    });

    // Sparkling coin cascade tail
    const coinStart = 0.08 + melody.length * 0.07;
    this.playTone(1318.5, coinStart, 0.11, 'sine', 0.1);
    this.playTone(1760, coinStart + 0.07, 0.16, 'sine', 0.11);
    this.playTone(2093, coinStart + 0.14, 0.22, 'sine', 0.09);
  }

  public playWrapRevealTick(stepIndex = 0): void {
    const freq = 520 + stepIndex * 115;
    this.playTone(freq, 0, 0.065, 'triangle', 0.09);
  }

  public playWrapRevealUnlock(isRareWrap = false): void {
    this.playFilteredNoise(0, 0.12, 2200, 750, 1.1, 0.12, 'bandpass');
    const chord = isRareWrap
      ? [587.33, 739.99, 880, 1174.66, 1479.98, 1760]
      : [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((n, idx) => {
      this.playTone(n, idx * 0.055, 0.32, 'triangle', 0.13);
      this.playTone(n * 2, idx * 0.055 + 0.02, 0.2, 'sine', 0.04);
    });
  }

  public playChestOpen(rarity: TreasureChestRarity = 'golden'): void {
    const pitchBoost =
      rarity === 'legendary'
        ? 1.25
        : rarity === 'diamond'
        ? 1.15
        : rarity === 'golden'
        ? 1.05
        : rarity === 'silver'
        ? 0.98
        : 0.92;
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, idx) => {
      this.playTone(n * pitchBoost, idx * 0.065, 0.24, 'triangle', 0.13);
    });
  }

  public playCorrectAnswer(): void {
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((n, idx) => {
      this.playTone(n, idx * 0.07, 0.22, 'triangle', 0.15);
    });
  }

  public playCoinCollect(): void {
    this.playTone(1318.5, 0.05, 0.09, 'sine', 0.11);
    this.playTone(1760, 0.11, 0.16, 'sine', 0.12);
  }

  public playIncorrectAnswer(): void {
    this.playTone(240, 0, 0.16, 'sawtooth', 0.09);
    this.playTone(185, 0.12, 0.24, 'sawtooth', 0.09);
  }

  public playBadgeUnlocked(): void {
    const chord = [587.33, 739.99, 880, 1174.66, 1479.98];
    chord.forEach((n, idx) => {
      this.playTone(n, idx * 0.06, 0.28, 'sine', 0.13);
    });
  }

  public playBossHit(): void {
    this.playTone(150, 0, 0.18, 'sawtooth', 0.15);
    this.playTone(440, 0.05, 0.14, 'triangle', 0.12);
  }

  public playCountdownTick(urgent = false): void {
    this.playTone(urgent ? 940 : 700, 0, 0.06, 'sine', urgent ? 0.09 : 0.05);
  }

  public playVictoryFanfare(): void {
    const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    seq.forEach((n, idx) => {
      this.playTone(n, idx * 0.09, 0.3, 'triangle', 0.15);
    });
  }
}

export const treasureAudio = new TreasureGoAudioEngine();

export function speakTreasurePrompt(text: string, slow = false): void {
  if (treasureAudio.getMuted() || typeof window === 'undefined') return;
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = slow ? 0.78 : 0.96;
    utter.pitch = 1.02;
    window.speechSynthesis.speak(utter);
  } catch {}
}
