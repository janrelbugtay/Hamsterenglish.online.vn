import { TreasureChestRarity } from './treasureGoTypes';

class TreasureGoAudioEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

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
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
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

  public playScanPulse(): void {
    this.playTone(580, 0, 0.11, 'sine', 0.06);
    this.playTone(880, 0.06, 0.14, 'sine', 0.05);
  }

  public playTreasureDetected(): void {
    this.playTone(523.25, 0, 0.12, 'triangle', 0.11);
    this.playTone(659.25, 0.08, 0.14, 'triangle', 0.12);
    this.playTone(783.99, 0.16, 0.22, 'sine', 0.13);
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
