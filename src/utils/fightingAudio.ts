// ============================================================================
// TEKKEN-STYLE FIGHTING ARENA AUDIO ENGINE
// Deep Tournament Announcer Voice + Synthesized Fighter Battle Cries + Layered Combat SFX
// ============================================================================

export type FightingSfxType =
  | 'dash'
  | 'slash'
  | 'kick'
  | 'combo2_hit1'
  | 'combo2_finisher'
  | 'combo3_super'
  | 'ko'
  | 'stun'
  | 'freeze'
  | 'round_start'
  | 'win'
  | 'clack';

let sharedAudioCtx: AudioContext | null = null;
let mutedState = false;
let masterVolume = 0.85;
let preferredVoice: SpeechSynthesisVoice | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function setFightingAudioMuted(muted: boolean): void {
  mutedState = muted;
  if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

export function setFightingAudioVolume(volumePercent: number): void {
  masterVolume = Math.max(0, Math.min(1, volumePercent / 100));
}

function createDistortionCurve(amount = 45): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number, decayRate = 0.03): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * decayRate));
  }
  return buffer;
}

// Pick the deepest, clearest English announcer voice available on the user's browser
function pickAnnouncerVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  if (preferredVoice && voices.includes(preferredVoice)) {
    return preferredVoice;
  }

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const priorityMatchers = [
    /google uk english male/i,
    /daniel|alex|fred|arthur|oliver|george|aaron|guy|ryan|davis|christopher|eric|roger|mark|david/i,
    /male/i,
    /google us english/i,
  ];

  for (const matcher of priorityMatchers) {
    const found = englishVoices.find((v) => matcher.test(v.name));
    if (found) {
      preferredVoice = found;
      return found;
    }
  }

  preferredVoice = englishVoices[0] || voices[0] || null;
  return preferredVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    preferredVoice = null;
    pickAnnouncerVoice();
  };
}

/**
 * Tekken-style booming tournament announcer voice + cinematic stadium synth sting.
 */
export function announceTekkenVoice(
  phrase: string,
  style: 'round' | 'combo' | 'super' | 'ko' | 'win' | 'danger' = 'combo'
): void {
  if (mutedState || masterVolume <= 0.01) return;

  // Cinematic announcer sub-hit bed so every callout feels like a big arcade cabinet
  const ctx = getAudioContext();
  if (ctx) {
    try {
      const now = ctx.currentTime;
      const bedOsc = ctx.createOscillator();
      const bedGain = ctx.createGain();
      bedOsc.type = style === 'ko' || style === 'super' ? 'sawtooth' : 'triangle';

      const baseFreq =
        style === 'ko' ? 88 : style === 'super' ? 110 : style === 'round' ? 98 : 130;
      bedOsc.frequency.setValueAtTime(baseFreq * 1.4, now);
      bedOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, now + 0.36);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(style === 'ko' ? 520 : 420, now);

      bedGain.gain.setValueAtTime(0.22 * masterVolume, now);
      bedGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      bedOsc.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(ctx.destination);
      bedOsc.start(now);
      bedOsc.stop(now + 0.38);
    } catch {}
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    // Cancel older overlapping non-KO chatter so callouts stay crisp and snappy
    if (style === 'ko' || style === 'round' || style === 'win') {
      window.speechSynthesis.cancel();
    } else if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    const utter = new SpeechSynthesisUtterance(phrase);
    const voice = pickAnnouncerVoice();
    if (voice) utter.voice = voice;
    utter.lang = voice?.lang || 'en-US';
    utter.volume = Math.min(1, masterVolume * 1.15);

    if (style === 'ko') {
      utter.pitch = 0.56;
      utter.rate = 0.84;
    } else if (style === 'round') {
      utter.pitch = 0.64;
      utter.rate = 0.94;
    } else if (style === 'super') {
      utter.pitch = 0.68;
      utter.rate = 1.02;
    } else if (style === 'win') {
      utter.pitch = 0.66;
      utter.rate = 0.9;
    } else if (style === 'danger') {
      utter.pitch = 0.62;
      utter.rate = 1.0;
    } else {
      utter.pitch = 0.72;
      utter.rate = 1.06;
    }

    window.speechSynthesis.speak(utter);
  } catch {}
}

/**
 * Synthesized martial-arts battle cry / kiai ("HAAH!", "HIYAH!", "UGH!") using Web Audio formants.
 * Zero latency, works in every browser, distinct timbre for Warrior Mouse vs Fighter.
 */
export function playFighterBattleCry(
  fighter: 'warrior_mouse' | 'fighter',
  kind: 'attack' | 'heavy' | 'hurt' | 'ko'
): void {
  if (mutedState || masterVolume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const isMouse = fighter === 'warrior_mouse';
    const dur = kind === 'ko' ? 0.48 : kind === 'heavy' ? 0.28 : kind === 'hurt' ? 0.2 : 0.19;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';

    // Base glottal fundamental frequency (Warrior Mouse = energetic mid-high, Fighter = deep fierce samurai)
    const f0 = isMouse ? 255 : 155;
    if (kind === 'attack') {
      osc.frequency.setValueAtTime(f0 * 0.95, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.48, now + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.12, now + dur);
    } else if (kind === 'heavy') {
      osc.frequency.setValueAtTime(f0 * 1.1, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.72, now + dur * 0.4);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.9, now + dur);
    } else if (kind === 'hurt') {
      osc.frequency.setValueAtTime(f0 * 1.22, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.68, now + dur);
    } else {
      osc.frequency.setValueAtTime(f0 * 1.15, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.42, now + dur);
    }

    // Two parallel vocal tract formants ("AH" / "YAH" / "UGH")
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4.5;
    f1.frequency.setValueAtTime(kind === 'hurt' || kind === 'ko' ? 520 : 760, now);
    f1.frequency.linearRampToValueAtTime(kind === 'hurt' || kind === 'ko' ? 380 : 940, now + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 5.2;
    f2.frequency.setValueAtTime(kind === 'hurt' || kind === 'ko' ? 1100 : isMouse ? 1950 : 1480, now);
    f2.frequency.linearRampToValueAtTime(kind === 'hurt' || kind === 'ko' ? 880 : isMouse ? 1420 : 1180, now + dur);

    const gain = ctx.createGain();
    const peak = (kind === 'heavy' || kind === 'ko' ? 0.28 : 0.21) * masterVolume;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch {}
}

/**
 * Punchy, layered Tekken-style arcade combat SFX (whooshes, blade slashes, kicks, 2x/3x combos, K.O. boom).
 */
export function playFightingSFX(type: FightingSfxType): void {
  if (mutedState || masterVolume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = masterVolume;

    if (type === 'dash') {
      // Fast wind whoosh + beach sand sprint burst
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.22, 0.09);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(1950, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.22);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28 * vol, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      noise.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      noise.start(now);
      return;
    }

    if (type === 'slash' || type === 'kick' || type === 'combo2_hit1') {
      const isKick = type === 'kick';
      const isLight = type === 'combo2_hit1';

      // 1. Pre-impact air whip whoosh
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = createNoiseBuffer(ctx, 0.12, 0.045);
      const whooshFilter = ctx.createBiquadFilter();
      whooshFilter.type = 'bandpass';
      whooshFilter.frequency.setValueAtTime(isKick ? 680 : 1200, now);
      whooshFilter.frequency.exponentialRampToValueAtTime(isKick ? 2400 : 3800, now + 0.09);
      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.22 * vol, now);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      whoosh.connect(whooshFilter);
      whooshFilter.connect(whooshGain);
      whooshGain.connect(ctx.destination);
      whoosh.start(now);

      // 2. Heavy chest-thumping Tekken sub-bass punch
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = isKick ? 'sine' : 'triangle';
      sub.frequency.setValueAtTime(isKick ? 175 : 225, now + 0.02);
      sub.frequency.exponentialRampToValueAtTime(isKick ? 34 : 46, now + 0.24);
      subGain.gain.setValueAtTime((isLight ? 0.34 : 0.48) * vol, now + 0.02);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(32);

      sub.connect(shaper);
      shaper.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now + 0.02);
      sub.stop(now + 0.27);

      // 3. Sharp meaty impact crack + metallic edge for slashes
      const crack = ctx.createBufferSource();
      crack.buffer = createNoiseBuffer(ctx, 0.16, 0.026);
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.Q.value = 1.2;
      crackFilter.frequency.setValueAtTime(isKick ? 920 : 2350, now + 0.015);
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime((isLight ? 0.3 : 0.44) * vol, now + 0.015);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      crack.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(ctx.destination);
      crack.start(now + 0.015);

      if (!isKick) {
        // Metallic blade ring harmonic
        const ring = ctx.createOscillator();
        const ringGain = ctx.createGain();
        ring.type = 'sine';
        ring.frequency.setValueAtTime(2850, now + 0.015);
        ring.frequency.exponentialRampToValueAtTime(1650, now + 0.16);
        ringGain.gain.setValueAtTime(0.11 * vol, now + 0.015);
        ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        ring.connect(ringGain);
        ringGain.connect(ctx.destination);
        ring.start(now + 0.015);
        ring.stop(now + 0.18);
      }
      return;
    }

    if (type === 'combo2_finisher') {
      // 2x DOUBLE COMBO heavy finisher: twin distorted punch + electric power chime
      [0, 0.055].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(i === 0 ? 280 : 160, now + offset);
        osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.34);
        g.gain.setValueAtTime(0.45 * vol, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.36);

        const shaper = ctx.createWaveShaper();
        shaper.curve = createDistortionCurve(55);
        osc.connect(shaper);
        shaper.connect(g);
        g.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.37);
      });

      const burst = ctx.createBufferSource();
      burst.buffer = createNoiseBuffer(ctx, 0.24, 0.045);
      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.setValueAtTime(1100, now);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.42 * vol, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      burst.connect(bp);
      bp.connect(bg);
      bg.connect(ctx.destination);
      burst.start(now);

      // Rising arcade combo power chime
      [523.25, 783.99, 1046.5].forEach((freq, idx) => {
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(freq, now + 0.03 + idx * 0.045);
        cg.gain.setValueAtTime(0.18 * vol, now + 0.03 + idx * 0.045);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.03 + idx * 0.045 + 0.25);
        chime.connect(cg);
        cg.connect(ctx.destination);
        chime.start(now + 0.03 + idx * 0.045);
        chime.stop(now + 0.03 + idx * 0.045 + 0.26);
      });
      return;
    }

    if (type === 'combo3_super') {
      // 3x+ SUPER / ULTRA COMBO MEGA FINISHER: thunderclap + electric plasma + brass chord!
      const boom = ctx.createOscillator();
      const boomG = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(210, now);
      boom.frequency.exponentialRampToValueAtTime(24, now + 0.56);
      boomG.gain.setValueAtTime(0.58 * vol, now);
      boomG.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(75);
      boom.connect(shaper);
      shaper.connect(boomG);
      boomG.connect(ctx.destination);
      boom.start(now);
      boom.stop(now + 0.6);

      // Electric plasma thunder crackle
      const crackle = ctx.createBufferSource();
      crackle.buffer = createNoiseBuffer(ctx, 0.38, 0.085);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.36);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.48 * vol, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      crackle.connect(bp);
      bp.connect(cg);
      cg.connect(ctx.destination);
      crackle.start(now);

      // Heroic Tekken Rage-Art brass stab chord
      [220, 329.63, 440, 659.25].forEach((freq) => {
        const brass = ctx.createOscillator();
        const bg = ctx.createGain();
        brass.type = 'sawtooth';
        brass.frequency.setValueAtTime(freq, now + 0.02);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1900, now + 0.02);
        lp.frequency.exponentialRampToValueAtTime(620, now + 0.45);
        bg.gain.setValueAtTime(0.12 * vol, now + 0.02);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        brass.connect(lp);
        lp.connect(bg);
        bg.connect(ctx.destination);
        brass.start(now + 0.02);
        brass.stop(now + 0.48);
      });
      return;
    }

    if (type === 'ko') {
      // Dramatic K.O. seismic sub-drop + shatter + reverberating tournament gong
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(185, now);
      sub.frequency.exponentialRampToValueAtTime(22, now + 0.85);
      subG.gain.setValueAtTime(0.62 * vol, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
      sub.connect(subG);
      subG.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.9);

      const impact = ctx.createBufferSource();
      impact.buffer = createNoiseBuffer(ctx, 0.42, 0.09);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.42);
      const ig = ctx.createGain();
      ig.gain.setValueAtTime(0.5 * vol, now);
      ig.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      impact.connect(lp);
      lp.connect(ig);
      ig.connect(ctx.destination);
      impact.start(now);

      // Tournament metallic gong harmonics
      [196, 293.66, 392, 587.33].forEach((freq, idx) => {
        const gOsc = ctx.createOscillator();
        const gg = ctx.createGain();
        gOsc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        gOsc.frequency.setValueAtTime(freq, now + 0.08);
        gg.gain.setValueAtTime(0.14 * vol, now + 0.08);
        gg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
        gOsc.connect(gg);
        gg.connect(ctx.destination);
        gOsc.start(now + 0.08);
        gOsc.stop(now + 1.18);
      });
      return;
    }

    if (type === 'round_start') {
      // Dramatic Tekken round-start gong + brass hit
      [130.81, 196, 261.63].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1100, now);
        g.gain.setValueAtTime(0.14 * vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(lp);
        lp.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.56);
      });
      return;
    }

    if (type === 'stun') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.linearRampToValueAtTime(98, now + 0.28);
      gain.gain.setValueAtTime(0.26 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.29);
      return;
    }

    if (type === 'freeze') {
      // Crystalline ice freeze chime
      [1318, 1760, 2093].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.045);
        g.gain.setValueAtTime(0.18 * vol, now + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.35);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.36);
      });
      return;
    }

    if (type === 'win') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
        gain.gain.setValueAtTime(0.28 * vol, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.52);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.54);
      });
      return;
    }

    if (type === 'clack') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.08);
      gain.gain.setValueAtTime(0.26 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  } catch (e) {
    console.error('Fighting SFX playback failed:', e);
  }
}
