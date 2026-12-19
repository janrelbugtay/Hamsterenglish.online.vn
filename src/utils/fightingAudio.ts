// ============================================================================
// TEKKEN-STYLE FIGHTING ARENA AUDIO ENGINE
// Deep Stadium Echo Convolver + Tournament Announcer Voice + Per-Move Battle Cries + Layered Combat SFX
// + Custom & Built-In Fighter Signature Voices (e.g. Ronaldo "SIUUU!") + Stadium Crowd Roar
// ============================================================================

import {
  FighterVoiceEvent,
  getDecodedCustomFighterVoiceBuffer,
  hydrateFighterVoiceStore,
  preloadFighterVoiceBuffers,
} from './fighterVoiceStore';

export type { FighterVoiceEvent };

export type FightingSfxType =
  | 'dash'
  | 'slash'
  | 'punch'
  | 'kick'
  | 'jump_kick'
  | 'shuriken'
  | 'katana_wave'
  | 'kamehameha_charge'
  | 'kamehameha_beam'
  | 'laser_eyes'
  | 'prop_throw'
  | 'prop_smash'
  | 'sky_launch'
  | 'tackle_push'
  | 'lift_heave'
  | 'ground_slam'
  | 'knockdown'
  | 'parry'
  | 'rage_ignite'
  | 'rage_art'
  | 'combo2_hit1'
  | 'combo2_finisher'
  | 'combo3_super'
  | 'ko'
  | 'stun'
  | 'freeze'
  | 'round_start'
  | 'win'
  | 'clack';

export type FighterBattleCryKind =
  | 'attack'
  | 'punch'
  | 'kick'
  | 'jump_kick'
  | 'heavy'
  | 'hurt'
  | 'ko';

let sharedAudioCtx: AudioContext | null = null;
let sharedStadiumEchoNode: GainNode | null = null;
let mutedState = false;
let masterVolume = 0.85;
let preferredVoice: SpeechSynthesisVoice | null = null;
let hasUnlockedWebAudio = false;
let hasUnlockedSpeech = false;
let globalUnlockListenersAttached = false;

export function getSharedFightingAudioContext(): AudioContext | null {
  return getAudioContext();
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || (sharedAudioCtx.state as string) === 'closed') {
    sharedAudioCtx = new AudioCtx();
    sharedStadiumEchoNode = null;
  }
  if (sharedAudioCtx.state !== 'running') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio API and SpeechSynthesis on iOS Safari, iPadOS, and Android Chrome/tablets.
 * Must be called synchronously inside a user gesture (touchstart, touchend, pointerdown, click, keydown).
 */
export function unlockFightingAudio(): void {
  if (typeof window === 'undefined') return;
  try {
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state !== 'running') {
        ctx.resume().catch(() => {});
      }
      if (!hasUnlockedWebAudio || ctx.state !== 'running') {
        const silentBuffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = silentBuffer;
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0.0001;
        source.connect(silentGain);
        silentGain.connect(ctx.destination);
        source.start(0);
        if (ctx.state === 'running') {
          hasUnlockedWebAudio = true;
        }
      }
    }
  } catch {}

  try {
    hydrateFighterVoiceStore().catch(() => {});
  } catch {}

  try {
    if (!hasUnlockedSpeech && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      const warmUp = new SpeechSynthesisUtterance('');
      warmUp.volume = 0;
      window.speechSynthesis.speak(warmUp);
      hasUnlockedSpeech = true;
    }
  } catch {}
}

function attachGlobalAudioUnlockListeners(): void {
  if (typeof window === 'undefined' || globalUnlockListenersAttached) return;
  globalUnlockListenersAttached = true;

  const handleUserGesture = () => {
    unlockFightingAudio();
  };

  const events = ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'click', 'keydown'];
  events.forEach((evt) => {
    window.addEventListener(evt, handleUserGesture, { passive: true, capture: true });
  });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && sharedAudioCtx && sharedAudioCtx.state !== 'running') {
        sharedAudioCtx.resume().catch(() => {});
      }
    });
  }
}

attachGlobalAudioUnlockListeners();

/**
 * Creates a reusable Tekken tournament stadium slapback delay + stereo arena reverb bus
 * so announcer stingers, K.O. gongs, and heavy battle cries echo across the arena.
 */
function getStadiumEchoInput(ctx: AudioContext): GainNode {
  if (sharedStadiumEchoNode) return sharedStadiumEchoNode;

  const input = ctx.createGain();
  input.gain.value = 1.0;

  // Direct dry path
  const dry = ctx.createGain();
  dry.gain.value = 0.92;
  input.connect(dry);
  dry.connect(ctx.destination);

  // Stadium Tap 1 (115ms arena reflection)
  const delay1 = ctx.createDelay(1.0);
  delay1.delayTime.value = 0.115;
  const filter1 = ctx.createBiquadFilter();
  filter1.type = 'bandpass';
  filter1.frequency.value = 1150;
  filter1.Q.value = 0.85;
  const wet1 = ctx.createGain();
  wet1.gain.value = 0.34;

  // Stadium Tap 2 (240ms deep coliseum tail with feedback)
  const delay2 = ctx.createDelay(1.0);
  delay2.delayTime.value = 0.24;
  const filter2 = ctx.createBiquadFilter();
  filter2.type = 'lowpass';
  filter2.frequency.value = 1650;
  const fb2 = ctx.createGain();
  fb2.gain.value = 0.28;
  const wet2 = ctx.createGain();
  wet2.gain.value = 0.24;

  input.connect(delay1);
  delay1.connect(filter1);
  filter1.connect(wet1);
  wet1.connect(ctx.destination);

  input.connect(delay2);
  delay2.connect(filter2);
  filter2.connect(wet2);
  wet2.connect(ctx.destination);
  filter2.connect(fb2);
  fb2.connect(delay2);

  sharedStadiumEchoNode = input;
  return input;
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

// Pick the deepest, most resonant English tournament announcer voice available on the user's browser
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
    /microsoft guy|microsoft christopher|microsoft eric|microsoft ryan|microsoft davis|microsoft mark|microsoft david/i,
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
 * Synthesizes a booming Tekken tournament stadium vocal formant chord + sub-bass brass drop
 * through the stadium echo bus so every announcer callout has authentic arcade cabinet weight.
 */
function triggerTekkenStadiumVoiceBed(
  ctx: AudioContext,
  style: 'round' | 'combo' | 'super' | 'ko' | 'win' | 'danger'
): void {
  try {
    const now = ctx.currentTime;
    const echoBus = getStadiumEchoInput(ctx);

    // 1. Deep Sub-Bass Cabinet Thump
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = style === 'ko' || style === 'super' ? 'sawtooth' : 'triangle';

    const baseFreq =
      style === 'ko'
        ? 76
        : style === 'super'
          ? 92
          : style === 'round'
            ? 84
            : style === 'win'
              ? 96
              : 112;
    subOsc.frequency.setValueAtTime(baseFreq * 1.55, now);
    subOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.48, now + 0.44);

    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(style === 'ko' ? 560 : 420, now);

    subGain.gain.setValueAtTime(0.28 * masterVolume, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(echoBus);
    subOsc.start(now);
    subOsc.stop(now + 0.48);

    // 2. Tekken Stadium Vocal Formant Resonance ("ROOOUND / K.O.!" chest resonance)
    const chestOsc = ctx.createOscillator();
    chestOsc.type = 'sawtooth';
    chestOsc.frequency.setValueAtTime(baseFreq, now);
    chestOsc.frequency.linearRampToValueAtTime(baseFreq * 0.82, now + 0.32);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 3.8;
    formant.frequency.setValueAtTime(style === 'ko' ? 480 : 620, now);
    formant.frequency.exponentialRampToValueAtTime(340, now + 0.34);

    const chestGain = ctx.createGain();
    chestGain.gain.setValueAtTime(0.16 * masterVolume, now);
    chestGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    chestOsc.connect(formant);
    formant.connect(chestGain);
    chestGain.connect(echoBus);
    chestOsc.start(now);
    chestOsc.stop(now + 0.36);

    // 3. Tournament Arena Metallic Impact Hit on KO / Round / Super
    if (style === 'ko' || style === 'round' || style === 'super' || style === 'win') {
      const chord =
        style === 'ko'
          ? [146.83, 220, 293.66]
          : style === 'win'
            ? [196, 293.66, 392]
            : [130.81, 196, 261.63];
      chord.forEach((freq, i) => {
        const brass = ctx.createOscillator();
        const bg = ctx.createGain();
        brass.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        brass.frequency.setValueAtTime(freq, now + i * 0.018);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1450, now);
        lp.frequency.exponentialRampToValueAtTime(420, now + 0.48);
        bg.gain.setValueAtTime(0.095 * masterVolume, now + i * 0.018);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        brass.connect(lp);
        lp.connect(bg);
        bg.connect(echoBus);
        brass.start(now + i * 0.018);
        brass.stop(now + 0.52);
      });
    }
  } catch {}
}

/**
 * Tekken-style booming tournament announcer voice + layered stadium slapback echo.
 * Uses a primary deep voice + subtle delayed stadium echo double for iconic "K.O.!" / "ROUND 1... FIGHT!" moments.
 */
export function announceTekkenVoice(
  phrase: string,
  style: 'round' | 'combo' | 'super' | 'ko' | 'win' | 'danger' = 'combo'
): void {
  if (mutedState || masterVolume <= 0.01) return;

  const ctx = getAudioContext();
  if (ctx) {
    triggerTekkenStadiumVoiceBed(ctx, style);
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }

    const voice = pickAnnouncerVoice();
    const utter = new SpeechSynthesisUtterance(phrase);
    if (voice) utter.voice = voice;
    utter.lang = voice?.lang || 'en-US';
    utter.volume = Math.min(1, masterVolume * 1.2);

    // Deep authoritative Tekken announcer pitch & cadence
    if (style === 'ko') {
      utter.pitch = 0.42;
      utter.rate = 0.78;
    } else if (style === 'round') {
      utter.pitch = 0.48;
      utter.rate = 0.88;
    } else if (style === 'super') {
      utter.pitch = 0.52;
      utter.rate = 0.94;
    } else if (style === 'win') {
      utter.pitch = 0.46;
      utter.rate = 0.84;
    } else if (style === 'danger') {
      utter.pitch = 0.5;
      utter.rate = 0.92;
    } else {
      utter.pitch = 0.56;
      utter.rate = 0.96;
    }

    window.speechSynthesis.speak(utter);
  } catch {}
}

/**
 * Synthesized martial-arts battle cry / kiai ("HAAH!", "TORYAAH!", "SEIYAAH!", "UWAH!")
 * routed through the stadium echo bus with distinct vocal formants per fighter AND per attack move.
 */
export function playFighterBattleCry(
  fighter:
    | 'warrior_mouse'
    | 'fighter'
    | 'ronaldo'
    | 'messi'
    | 'mia'
    | 'mike'
    | 'annie'
    | 'finn'
    | 'shrimpken'
    | 'hamster_english'
    | 'red_shooter'
    | 'green_shooter'
    | 'hamster_blue'
    | 'hamster_red'
    | 'cyber_bot'
    | 'shadow_ninja'
    | 'dragon_knight'
    | (string & {}),
  kind: FighterBattleCryKind
): void {
  if (mutedState || masterVolume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const echoBus = getStadiumEchoInput(ctx);
    const isMouse = fighter === 'warrior_mouse';
    const isRonaldo = fighter === 'ronaldo';
    const isMessi = fighter === 'messi';
    const isMia = fighter === 'mia';
    const isMike = fighter === 'mike';
    const isAnnie = fighter === 'annie';
    const isFinn = fighter === 'finn';
    const isShrimpken = fighter === 'shrimpken';
    const isHamsterEnglish = fighter === 'hamster_english';
    const isRedShooter = fighter === 'red_shooter';
    const isGreenShooter = fighter === 'green_shooter';
    const isHamster = fighter === 'hamster_blue' || fighter === 'hamster_red' || isHamsterEnglish;
    const isCyber = fighter === 'cyber_bot';
    const isShadow = fighter === 'shadow_ninja';
    const isDragon = fighter === 'dragon_knight';

    const dur =
      kind === 'ko'
        ? 0.56
        : kind === 'heavy'
          ? 0.34
          : kind === 'jump_kick'
            ? 0.3
            : kind === 'kick'
              ? 0.24
              : kind === 'hurt'
                ? 0.22
                : 0.19;

    const osc = ctx.createOscillator();
    osc.type = isCyber ? 'square' : 'sawtooth';

    // Sub-octave throat harmonic for richer Tekken martial-arts kiai
    const subVocal = ctx.createOscillator();
    subVocal.type = 'triangle';

    // Base glottal fundamental frequency per character
    const f0 = isMia
      ? 268
      : isAnnie
        ? 254
        : isShrimpken
          ? 260
          : isHamster
            ? 246
            : isMouse
              ? 235
              : isFinn
                ? 224
                : isShadow
                  ? 212
                  : isMessi
                    ? 198
                    : isGreenShooter
                      ? 192
                      : isRonaldo
                        ? 185
                        : isRedShooter
                          ? 176
                          : isMike
                            ? 168
                            : isCyber
                              ? 128
                              : isDragon
                                ? 118
                                : 142;

    if (kind === 'punch' || kind === 'attack') {
      // Sharp snapping punch kiai ("HAH!")
      osc.frequency.setValueAtTime(f0 * 0.96, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.44, now + dur * 0.38);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.05, now + dur);
    } else if (kind === 'kick') {
      // Whipping roundhouse kick shout ("TORYAH!")
      osc.frequency.setValueAtTime(f0 * 0.88, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.62, now + dur * 0.52);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.18, now + dur);
    } else if (kind === 'jump_kick') {
      // Soaring aerial flying-kick battle cry ("SEIYAAAH!")
      osc.frequency.setValueAtTime(f0 * 1.05, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.82, now + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.24, now + dur);
    } else if (kind === 'heavy') {
      // Fierce Tekken Rage-Combo finisher roar ("DORYAAAH!")
      osc.frequency.setValueAtTime(f0 * 1.08, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.78, now + dur * 0.36);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.86, now + dur);
    } else if (kind === 'hurt') {
      // Impact recoil grunt ("UGH!")
      osc.frequency.setValueAtTime(f0 * 1.2, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.64, now + dur);
    } else {
      // Dramatic K.O. echo scream ("UWAHHH!")
      osc.frequency.setValueAtTime(f0 * 1.25, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.38, now + dur);
    }

    subVocal.frequency.setValueAtTime(f0 * 0.5, now);
    subVocal.frequency.exponentialRampToValueAtTime(
      kind === 'ko' || kind === 'hurt' ? f0 * 0.28 : f0 * 0.65,
      now + dur
    );

    // Parallel vocal tract formants shaped for each move type
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 4.2;
    const f1Start =
      kind === 'kick'
        ? 640
        : kind === 'jump_kick'
          ? 820
          : kind === 'hurt' || kind === 'ko'
            ? 510
            : 740;
    const f1End =
      kind === 'kick'
        ? 980
        : kind === 'jump_kick'
          ? 1120
          : kind === 'hurt' || kind === 'ko'
            ? 360
            : 910;
    f1.frequency.setValueAtTime(f1Start, now);
    f1.frequency.linearRampToValueAtTime(f1End, now + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 5.0;
    const f2Base = isMia
      ? 2150
      : isAnnie
        ? 2080
        : isHamster
          ? 2020
          : isMouse
            ? 1920
            : isShadow
              ? 1780
              : isRonaldo
                ? 1620
                : isMike
                  ? 1540
                  : isCyber
                    ? 1360
                    : isDragon
                      ? 1240
                      : 1420;
    f2.frequency.setValueAtTime(kind === 'hurt' || kind === 'ko' ? 1080 : f2Base, now);
    f2.frequency.linearRampToValueAtTime(
      kind === 'hurt' || kind === 'ko' ? 840 : f2Base * 0.78,
      now + dur
    );

    // Breath aspiration burst at kiai onset
    const breath = ctx.createBufferSource();
    breath.buffer = createNoiseBuffer(ctx, dur * 0.65, 0.04);
    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.frequency.value = f2Base;
    const breathGain = ctx.createGain();
    breathGain.gain.setValueAtTime(0.08 * masterVolume, now);
    breathGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.65);
    breath.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(echoBus);
    breath.start(now);

    const gain = ctx.createGain();
    const peak =
      (kind === 'heavy' || kind === 'ko' || kind === 'jump_kick' ? 0.32 : 0.24) * masterVolume;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(f1);
    osc.connect(f2);
    subVocal.connect(f1);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(echoBus);

    osc.start(now);
    subVocal.start(now);
    osc.stop(now + dur + 0.02);
    subVocal.stop(now + dur + 0.02);
  } catch {}
}

/**
 * Punchy, layered Tekken-style arcade combat SFX (whooshes, heavy punches, roundhouse kicks,
 * soaring jump kicks, 2x/3x electric combos, and stadium K.O. explosions).
 */
export function playFightingSFX(type: FightingSfxType): void {
  if (mutedState || masterVolume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = masterVolume;
    const echoBus = getStadiumEchoInput(ctx);

    if (type === 'dash') {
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

    if (type === 'parry') {
      // Metallic golden shield parry ring + crisp deflection clang
      [1480, 2220, 3120].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.012);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.34);
        g.gain.setValueAtTime((0.28 - i * 0.06) * vol, now + i * 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(g);
        g.connect(echoBus);
        osc.start(now + i * 0.012);
        osc.stop(now + 0.36);
      });
      const spark = ctx.createBufferSource();
      spark.buffer = createNoiseBuffer(ctx, 0.14, 0.025);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.36 * vol, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      spark.connect(hp);
      hp.connect(sg);
      sg.connect(echoBus);
      spark.start(now);
      return;
    }

    if (type === 'shuriken' || type === 'katana_wave') {
      const isKatana = type === 'katana_wave';
      const blade = ctx.createOscillator();
      const bg = ctx.createGain();
      blade.type = 'sawtooth';
      blade.frequency.setValueAtTime(isKatana ? 920 : 1680, now);
      blade.frequency.exponentialRampToValueAtTime(isKatana ? 2450 : 3400, now + 0.14);
      blade.frequency.exponentialRampToValueAtTime(isKatana ? 540 : 1120, now + 0.28);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.6;
      bp.frequency.setValueAtTime(isKatana ? 1450 : 2400, now);
      bg.gain.setValueAtTime(0.28 * vol, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
      blade.connect(bp);
      bp.connect(bg);
      bg.connect(echoBus);
      blade.start(now);
      blade.stop(now + 0.3);
      return;
    }

    if (type === 'kamehameha_charge') {
      // Rising Dragon Ball energy charge hum + high-frequency plasma shimmer
      [180, 360, 720].forEach((baseF, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(baseF, now);
        osc.frequency.exponentialRampToValueAtTime(baseF * 2.45, now + 0.52);
        const lp = ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.setValueAtTime(baseF * 2.1, now);
        lp.frequency.exponentialRampToValueAtTime(baseF * 4.5, now + 0.52);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime((0.18 - idx * 0.04) * vol, now + 0.16);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
        osc.connect(lp);
        lp.connect(g);
        g.connect(echoBus);
        osc.start(now);
        osc.stop(now + 0.58);
      });
      return;
    }

    if (type === 'kamehameha_beam') {
      // Roaring plasma energy beam eruption + electric crackle
      const beam = ctx.createOscillator();
      const beamG = ctx.createGain();
      beam.type = 'sawtooth';
      beam.frequency.setValueAtTime(320, now);
      beam.frequency.exponentialRampToValueAtTime(78, now + 0.58);
      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(62);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2800, now);
      lp.frequency.exponentialRampToValueAtTime(480, now + 0.58);
      beamG.gain.setValueAtTime(0.46 * vol, now);
      beamG.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      beam.connect(shaper);
      shaper.connect(lp);
      lp.connect(beamG);
      beamG.connect(echoBus);
      beam.start(now);
      beam.stop(now + 0.62);

      const roar = ctx.createBufferSource();
      roar.buffer = createNoiseBuffer(ctx, 0.54, 0.18);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(620, now + 0.52);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.42 * vol, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
      roar.connect(bp);
      bp.connect(rg);
      rg.connect(echoBus);
      roar.start(now);
      return;
    }

    if (type === 'laser_eyes') {
      // High-energy twin laser-eye beam whine + searing dual plasma zap!
      [1240, 1860].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.65, now + 0.08);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.48);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 2.4;
        bp.frequency.setValueAtTime(freq * 1.4, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime((idx === 0 ? 0.26 : 0.16) * vol, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.connect(bp);
        bp.connect(g);
        g.connect(echoBus);
        osc.start(now);
        osc.stop(now + 0.52);
      });

      const sizzle = ctx.createBufferSource();
      sizzle.buffer = createNoiseBuffer(ctx, 0.42, 0.12);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.28 * vol, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      sizzle.connect(hp);
      hp.connect(sg);
      sg.connect(echoBus);
      sizzle.start(now);
      return;
    }

    if (type === 'prop_throw') {
      // Tumbling airborne whoosh for thrown book / bag / pen / pencil / chair / table
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = createNoiseBuffer(ctx, 0.24, 0.08);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.0;
      bp.frequency.setValueAtTime(520, now);
      bp.frequency.exponentialRampToValueAtTime(2200, now + 0.12);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.24);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32 * vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      whoosh.connect(bp);
      bp.connect(g);
      g.connect(echoBus);
      whoosh.start(now);
      return;
    }

    if (type === 'prop_smash') {
      // Crisp wooden/classroom prop impact smack + comic clatter
      const thwack = ctx.createOscillator();
      const tg = ctx.createGain();
      thwack.type = 'triangle';
      thwack.frequency.setValueAtTime(340, now);
      thwack.frequency.exponentialRampToValueAtTime(58, now + 0.22);
      tg.gain.setValueAtTime(0.52 * vol, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      thwack.connect(tg);
      tg.connect(echoBus);
      thwack.start(now);
      thwack.stop(now + 0.25);

      const clatter = ctx.createBufferSource();
      clatter.buffer = createNoiseBuffer(ctx, 0.2, 0.035);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1450, now);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.46 * vol, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      clatter.connect(hp);
      hp.connect(cg);
      cg.connect(echoBus);
      clatter.start(now);
      return;
    }

    if (type === 'sky_launch') {
      // High-energy jet liftoff whoosh for Shrimpken flying into the air
      const jet = ctx.createOscillator();
      const jg = ctx.createGain();
      jet.type = 'sawtooth';
      jet.frequency.setValueAtTime(160, now);
      jet.frequency.exponentialRampToValueAtTime(980, now + 0.34);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(600, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.34);
      jg.gain.setValueAtTime(0.28 * vol, now);
      jg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      jet.connect(bp);
      bp.connect(jg);
      jg.connect(echoBus);
      jet.start(now);
      jet.stop(now + 0.38);

      const rush = ctx.createBufferSource();
      rush.buffer = createNoiseBuffer(ctx, 0.34, 0.1);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.32 * vol, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      rush.connect(bp);
      rush.start(now);
      return;
    }

    if (type === 'tackle_push') {
      // Heavy body-check shoulder slam + abrasive sand-skid push
      const impact = ctx.createOscillator();
      const ig = ctx.createGain();
      impact.type = 'triangle';
      impact.frequency.setValueAtTime(195, now);
      impact.frequency.exponentialRampToValueAtTime(38, now + 0.24);
      ig.gain.setValueAtTime(0.62 * vol, now);
      ig.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      impact.connect(ig);
      ig.connect(echoBus);
      impact.start(now);
      impact.stop(now + 0.28);

      // Sustained sliding sand scrape as the opponent is shoved backward
      const skid = ctx.createBufferSource();
      skid.buffer = createNoiseBuffer(ctx, 0.42, 0.16);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(1200, now + 0.03);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.42);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.01, now);
      sg.gain.linearRampToValueAtTime(0.38 * vol, now + 0.05);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      skid.connect(bp);
      bp.connect(sg);
      sg.connect(echoBus);
      skid.start(now);
      return;
    }

    if (type === 'lift_heave') {
      // Rising muscular grapple lift + high-momentum aerial throw whoosh
      const lift = ctx.createOscillator();
      const lg = ctx.createGain();
      lift.type = 'sawtooth';
      lift.frequency.setValueAtTime(125, now);
      lift.frequency.exponentialRampToValueAtTime(520, now + 0.36);
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.Q.value = 1.8;
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(1950, now + 0.36);
      lg.gain.setValueAtTime(0.24 * vol, now);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      lift.connect(lp);
      lp.connect(lg);
      lg.connect(echoBus);
      lift.start(now);
      lift.stop(now + 0.4);

      const whoosh = ctx.createBufferSource();
      whoosh.buffer = createNoiseBuffer(ctx, 0.34, 0.11);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.32 * vol, now + 0.04);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      whoosh.connect(lp);
      whoosh.start(now + 0.02);
      return;
    }

    if (type === 'ground_slam') {
      // Massive seismic shockwave crater slam (sub-bass drop + distorted crunch + sand eruption)
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(165, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.46);
      subG.gain.setValueAtTime(0.75 * vol, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(42);
      sub.connect(shaper);
      shaper.connect(subG);
      subG.connect(echoBus);
      sub.start(now);
      sub.stop(now + 0.5);

      // Seismic shockwave harmonic boom
      const boom = ctx.createOscillator();
      const bg = ctx.createGain();
      boom.type = 'sawtooth';
      boom.frequency.setValueAtTime(98, now);
      boom.frequency.exponentialRampToValueAtTime(34, now + 0.36);
      const boomLp = ctx.createBiquadFilter();
      boomLp.type = 'lowpass';
      boomLp.frequency.setValueAtTime(640, now);
      boomLp.frequency.exponentialRampToValueAtTime(140, now + 0.36);
      bg.gain.setValueAtTime(0.42 * vol, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      boom.connect(boomLp);
      boomLp.connect(bg);
      bg.connect(echoBus);
      boom.start(now);
      boom.stop(now + 0.4);

      // Crater debris & sand geyser burst
      const blast = ctx.createBufferSource();
      blast.buffer = createNoiseBuffer(ctx, 0.38, 0.09);
      const blastLp = ctx.createBiquadFilter();
      blastLp.type = 'lowpass';
      blastLp.frequency.setValueAtTime(1650, now);
      blastLp.frequency.exponentialRampToValueAtTime(320, now + 0.38);
      const blastG = ctx.createGain();
      blastG.gain.setValueAtTime(0.5 * vol, now);
      blastG.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      blast.connect(blastLp);
      blastLp.connect(blastG);
      blastG.connect(echoBus);
      blast.start(now);
      return;
    }

    if (type === 'knockdown') {
      // Heavy body-hits-arena-floor knockdown thud
      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(135, now);
      thud.frequency.exponentialRampToValueAtTime(28, now + 0.28);
      tg.gain.setValueAtTime(0.56 * vol, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      thud.connect(tg);
      tg.connect(echoBus);
      thud.start(now);
      thud.stop(now + 0.32);

      const sand = ctx.createBufferSource();
      sand.buffer = createNoiseBuffer(ctx, 0.22, 0.055);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(950, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.36 * vol, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      sand.connect(lp);
      lp.connect(sg);
      sg.connect(echoBus);
      sand.start(now);
      return;
    }

    if (type === 'rage_ignite' || type === 'rage_art') {
      const isArt = type === 'rage_art';
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sawtooth';
      sub.frequency.setValueAtTime(isArt ? 160 : 95, now);
      sub.frequency.exponentialRampToValueAtTime(isArt ? 32 : 195, now + (isArt ? 0.58 : 0.38));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(980, now);
      sg.gain.setValueAtTime((isArt ? 0.58 : 0.38) * vol, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + (isArt ? 0.6 : 0.4));
      sub.connect(lp);
      lp.connect(sg);
      sg.connect(echoBus);
      sub.start(now);
      sub.stop(now + (isArt ? 0.62 : 0.42));

      [220, 329.63, 440, 587.33].forEach((freq, idx) => {
        const horn = ctx.createOscillator();
        const hg = ctx.createGain();
        horn.type = 'triangle';
        horn.frequency.setValueAtTime(freq, now + idx * 0.03);
        hg.gain.setValueAtTime(0.14 * vol, now + idx * 0.03);
        hg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        horn.connect(hg);
        hg.connect(echoBus);
        horn.start(now + idx * 0.03);
        horn.stop(now + 0.5);
      });
      return;
    }

    if (type === 'jump_kick') {
      // 1. Soaring upward wind vortex whoosh
      const wind = ctx.createBufferSource();
      wind.buffer = createNoiseBuffer(ctx, 0.26, 0.09);
      const windBp = ctx.createBiquadFilter();
      windBp.type = 'bandpass';
      windBp.Q.value = 2.2;
      windBp.frequency.setValueAtTime(380, now);
      windBp.frequency.exponentialRampToValueAtTime(2800, now + 0.16);
      windBp.frequency.exponentialRampToValueAtTime(750, now + 0.26);
      const windG = ctx.createGain();
      windG.gain.setValueAtTime(0.32 * vol, now);
      windG.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      wind.connect(windBp);
      windBp.connect(windG);
      windG.connect(echoBus);
      wind.start(now);

      // 2. Heavy aerial slam impact + sonic boom
      const slam = ctx.createOscillator();
      const slamG = ctx.createGain();
      slam.type = 'sine';
      slam.frequency.setValueAtTime(240, now + 0.03);
      slam.frequency.exponentialRampToValueAtTime(28, now + 0.34);
      slamG.gain.setValueAtTime(0.55 * vol, now + 0.03);
      slamG.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(48);
      slam.connect(shaper);
      shaper.connect(slamG);
      slamG.connect(echoBus);
      slam.start(now + 0.03);
      slam.stop(now + 0.37);

      // 3. Crisp Tekken hit-spark snap
      const snap = ctx.createBufferSource();
      snap.buffer = createNoiseBuffer(ctx, 0.18, 0.03);
      const snapBp = ctx.createBiquadFilter();
      snapBp.type = 'highpass';
      snapBp.frequency.setValueAtTime(1400, now + 0.03);
      const snapG = ctx.createGain();
      snapG.gain.setValueAtTime(0.45 * vol, now + 0.03);
      snapG.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      snap.connect(snapBp);
      snapBp.connect(snapG);
      snapG.connect(echoBus);
      snap.start(now + 0.03);
      return;
    }

    if (
      type === 'slash' ||
      type === 'punch' ||
      type === 'kick' ||
      type === 'combo2_hit1'
    ) {
      const isKick = type === 'kick';
      const isPunch = type === 'punch';
      const isLight = type === 'combo2_hit1';

      // 1. Pre-impact air whip whoosh
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = createNoiseBuffer(ctx, 0.13, 0.048);
      const whooshFilter = ctx.createBiquadFilter();
      whooshFilter.type = 'bandpass';
      whooshFilter.frequency.setValueAtTime(isKick ? 540 : isPunch ? 880 : 1200, now);
      whooshFilter.frequency.exponentialRampToValueAtTime(
        isKick ? 2100 : isPunch ? 2900 : 3800,
        now + 0.09
      );
      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.25 * vol, now);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      whoosh.connect(whooshFilter);
      whooshFilter.connect(whooshGain);
      whooshGain.connect(echoBus);
      whoosh.start(now);

      // 2. Heavy chest-thumping Tekken sub-bass impact (Kick = deep low thud, Punch = tight mid-bass punch)
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = isKick ? 'sine' : 'triangle';
      sub.frequency.setValueAtTime(isKick ? 155 : isPunch ? 195 : 225, now + 0.018);
      sub.frequency.exponentialRampToValueAtTime(isKick ? 30 : 42, now + 0.26);
      subGain.gain.setValueAtTime((isLight ? 0.36 : 0.52) * vol, now + 0.018);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(isKick ? 42 : 34);

      sub.connect(shaper);
      shaper.connect(subGain);
      subGain.connect(echoBus);
      sub.start(now + 0.018);
      sub.stop(now + 0.29);

      // 3. Sharp meaty impact crack
      const crack = ctx.createBufferSource();
      crack.buffer = createNoiseBuffer(ctx, 0.16, 0.026);
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.Q.value = 1.2;
      crackFilter.frequency.setValueAtTime(
        isKick ? 860 : isPunch ? 1650 : 2350,
        now + 0.015
      );
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime((isLight ? 0.32 : 0.46) * vol, now + 0.015);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      crack.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(echoBus);
      crack.start(now + 0.015);

      if (!isKick && !isPunch) {
        // Metallic blade ring harmonic for weapon slash
        const ring = ctx.createOscillator();
        const ringGain = ctx.createGain();
        ring.type = 'sine';
        ring.frequency.setValueAtTime(2850, now + 0.015);
        ring.frequency.exponentialRampToValueAtTime(1650, now + 0.16);
        ringGain.gain.setValueAtTime(0.11 * vol, now + 0.015);
        ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        ring.connect(ringGain);
        ringGain.connect(echoBus);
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
        g.gain.setValueAtTime(0.48 * vol, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.36);

        const shaper = ctx.createWaveShaper();
        shaper.curve = createDistortionCurve(55);
        osc.connect(shaper);
        shaper.connect(g);
        g.connect(echoBus);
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
      bg.connect(echoBus);
      burst.start(now);

      [523.25, 783.99, 1046.5].forEach((freq, idx) => {
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(freq, now + 0.03 + idx * 0.045);
        cg.gain.setValueAtTime(0.18 * vol, now + 0.03 + idx * 0.045);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.03 + idx * 0.045 + 0.25);
        chime.connect(cg);
        cg.connect(echoBus);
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
      boomG.gain.setValueAtTime(0.6 * vol, now);
      boomG.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      const shaper = ctx.createWaveShaper();
      shaper.curve = createDistortionCurve(75);
      boom.connect(shaper);
      shaper.connect(boomG);
      boomG.connect(echoBus);
      boom.start(now);
      boom.stop(now + 0.6);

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
      cg.connect(echoBus);
      crackle.start(now);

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
        bg.connect(echoBus);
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
      subG.gain.setValueAtTime(0.64 * vol, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
      sub.connect(subG);
      subG.connect(echoBus);
      sub.start(now);
      sub.stop(now + 0.9);

      const impact = ctx.createBufferSource();
      impact.buffer = createNoiseBuffer(ctx, 0.42, 0.09);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1800, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.42);
      const ig = ctx.createGain();
      ig.gain.setValueAtTime(0.52 * vol, now);
      ig.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      impact.connect(lp);
      lp.connect(ig);
      ig.connect(echoBus);
      impact.start(now);

      [196, 293.66, 392, 587.33].forEach((freq, idx) => {
        const gOsc = ctx.createOscillator();
        const gg = ctx.createGain();
        gOsc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        gOsc.frequency.setValueAtTime(freq, now + 0.08);
        gg.gain.setValueAtTime(0.15 * vol, now + 0.08);
        gg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
        gOsc.connect(gg);
        gg.connect(echoBus);
        gOsc.start(now + 0.08);
        gOsc.stop(now + 1.18);
      });
      return;
    }

    if (type === 'round_start') {
      [130.81, 196, 261.63].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1100, now);
        g.gain.setValueAtTime(0.15 * vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(lp);
        lp.connect(g);
        g.connect(echoBus);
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
      gain.connect(echoBus);
      osc.start(now);
      osc.stop(now + 0.29);
      return;
    }

    if (type === 'freeze') {
      [1318, 1760, 2093].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.045);
        g.gain.setValueAtTime(0.18 * vol, now + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.35);
        osc.connect(g);
        g.connect(echoBus);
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
        gain.connect(echoBus);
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

// ============================================================================
// SIGNATURE FIGHTER VOICES (CUSTOM MP3/WAV/MIC CLIPS + BUILT-IN SHOUTS)
// + PACKED STADIUM CROWD ROAR SYNTHESIZER
// ============================================================================

export interface FighterSignatureVoicePreset {
  superLabel: string;
  rageLabel: string;
  victoryLabel: string;
  superSpeech: string;
  rageSpeech: string;
  victorySpeech: string;
  pitch: number;
  rate: number;
}

export const FIGHTER_SIGNATURE_SHOUTS: Record<string, FighterSignatureVoicePreset> = {
  ronaldo: {
    superLabel: 'SIUUU!',
    rageLabel: 'CR7 SIUUUU!',
    victoryLabel: 'SIUUUUUUU!',
    superSpeech: 'Siuuu!',
    rageSpeech: 'Siuuuuu!',
    victorySpeech: 'Siuuuuuuu!',
    pitch: 0.68,
    rate: 0.78,
  },
  messi: {
    superLabel: 'VAMOS!',
    rageLabel: 'GOLAZO!',
    victoryLabel: 'CAMPEON! VAMOS!',
    superSpeech: 'Vamos!',
    rageSpeech: 'Golazo!',
    victorySpeech: 'Vamos! Champion!',
    pitch: 0.85,
    rate: 0.94,
  },
  warrior_mouse: {
    superLabel: 'HIYAAH!',
    rageLabel: 'THUNDER STRIKE!',
    victoryLabel: 'VICTORY!',
    superSpeech: 'Hi-yah!',
    rageSpeech: 'Thunder strike!',
    victorySpeech: 'Warrior victory!',
    pitch: 1.25,
    rate: 1.08,
  },
  fighter: {
    superLabel: 'SHORYUU!',
    rageLabel: 'BLADE FURY!',
    victoryLabel: 'UNDEFEATED!',
    superSpeech: 'Shor-yuu!',
    rageSpeech: 'Blade fury!',
    victorySpeech: 'Undefeated!',
    pitch: 0.62,
    rate: 0.88,
  },
  finn: {
    superLabel: 'KAMEHAMEHA!',
    rageLabel: 'SUPER KAMEHAMEHA!',
    victoryLabel: 'ADVENTURE TIME!',
    superSpeech: 'Ka-me-ha-me-haa!',
    rageSpeech: 'Super Ka-me-ha-me-haa!',
    victorySpeech: 'Yeah! Adventure win!',
    pitch: 1.15,
    rate: 1.0,
  },
  shrimpken: {
    superLabel: 'SKY STRIKE!',
    rageLabel: 'METEOR DIVE!',
    victoryLabel: 'FLYING CHAMP!',
    superSpeech: 'Sky strike!',
    rageSpeech: 'Meteor dive!',
    victorySpeech: 'Sky champion!',
    pitch: 1.32,
    rate: 1.08,
  },
  hamster_english: {
    superLabel: 'SUPER HAMSTER!',
    rageLabel: 'MEGA SLAM!',
    victoryLabel: 'HAMSTER POWER!',
    superSpeech: 'Super Hamster!',
    rageSpeech: 'Mega slam!',
    victorySpeech: 'Hamster power!',
    pitch: 1.36,
    rate: 1.06,
  },
  mia: {
    superLabel: 'STAR POWER!',
    rageLabel: 'ULTIMATE SMASH!',
    victoryLabel: 'YES! WE WON!',
    superSpeech: 'Star power!',
    rageSpeech: 'Ultimate smash!',
    victorySpeech: 'Yes! Superstar win!',
    pitch: 1.32,
    rate: 1.04,
  },
  mike: {
    superLabel: 'BOOM! BOOM!',
    rageLabel: 'MEGA CRUSH!',
    victoryLabel: 'TOO EASY!',
    superSpeech: 'Boom! Let us go!',
    rageSpeech: 'Mega crush!',
    victorySpeech: 'Too easy!',
    pitch: 0.78,
    rate: 0.96,
  },
  annie: {
    superLabel: 'WATCH THIS!',
    rageLabel: 'NOVA BLAST!',
    victoryLabel: 'AWESOME WIN!',
    superSpeech: 'Watch this!',
    rageSpeech: 'Nova blast!',
    victorySpeech: 'Awesome win!',
    pitch: 1.28,
    rate: 1.02,
  },
  cyber_bot: {
    superLabel: 'LASER LOCK!',
    rageLabel: 'OVERDRIVE BEAM!',
    victoryLabel: 'MISSION COMPLETE!',
    superSpeech: 'Laser lock!',
    rageSpeech: 'Overdrive beam!',
    victorySpeech: 'Mission complete!',
    pitch: 0.48,
    rate: 0.85,
  },
  shadow_ninja: {
    superLabel: 'SHADOW SLASH!',
    rageLabel: 'PHANTOM BLADE!',
    victoryLabel: 'SILENT VICTORY!',
    superSpeech: 'Shadow slash!',
    rageSpeech: 'Phantom blade!',
    victorySpeech: 'Shadow victory!',
    pitch: 0.72,
    rate: 0.92,
  },
  dragon_knight: {
    superLabel: 'DRAGON ROAR!',
    rageLabel: 'INFERNO SLAM!',
    victoryLabel: 'BOW TO THE KING!',
    superSpeech: 'Dragon roar!',
    rageSpeech: 'Inferno slam!',
    victorySpeech: 'Dragon victory!',
    pitch: 0.45,
    rate: 0.82,
  },
};

export function preloadCustomFighterVoices(fighterIds: string[]): void {
  const ctx = getAudioContext();
  if (!ctx) {
    hydrateFighterVoiceStore().catch(() => {});
    return;
  }
  preloadFighterVoiceBuffers(ctx, fighterIds).catch(() => {});
}

/**
 * Multi-layered packed stadium crowd roar + arena cheer swell routed into the stadium reverb bus.
 */
export function playStadiumCrowdRoar(intensity: 'cheer' | 'mega' | 'victory' = 'cheer'): void {
  if (mutedState || masterVolume <= 0.01) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const vol = masterVolume;
    const echoBus = getStadiumEchoInput(ctx);
    const dur = intensity === 'victory' ? 2.3 : intensity === 'mega' ? 1.75 : 1.15;

    // Generate lush stereo-like pink-filtered crowd murmur noise buffer
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      // Add organic crowd wave modulation
      const swell = 0.84 + 0.16 * Math.sin((i / ctx.sampleRate) * 7.5);
      ch[i] = (b0 + b1 + b2 + white * 0.035) * swell;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    // Two vocal-crowd formant bands ("AAAAH / OOOOH" stadium roar)
    const crowdBandLow = ctx.createBiquadFilter();
    crowdBandLow.type = 'bandpass';
    crowdBandLow.Q.value = 1.3;
    crowdBandLow.frequency.setValueAtTime(520, now);
    crowdBandLow.frequency.linearRampToValueAtTime(
      intensity === 'victory' ? 880 : 760,
      now + dur * 0.32
    );
    crowdBandLow.frequency.linearRampToValueAtTime(480, now + dur);

    const crowdBandHigh = ctx.createBiquadFilter();
    crowdBandHigh.type = 'bandpass';
    crowdBandHigh.Q.value = 1.6;
    crowdBandHigh.frequency.setValueAtTime(1450, now);
    crowdBandHigh.frequency.linearRampToValueAtTime(2200, now + dur * 0.28);
    crowdBandHigh.frequency.linearRampToValueAtTime(1180, now + dur);

    const lowGain = ctx.createGain();
    const highGain = ctx.createGain();
    const peakLow = (intensity === 'victory' ? 0.42 : intensity === 'mega' ? 0.34 : 0.22) * vol;
    const peakHigh = (intensity === 'victory' ? 0.26 : intensity === 'mega' ? 0.2 : 0.13) * vol;

    lowGain.gain.setValueAtTime(0.001, now);
    lowGain.gain.linearRampToValueAtTime(peakLow, now + 0.18);
    lowGain.gain.setValueAtTime(peakLow * 0.92, now + dur * 0.52);
    lowGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    highGain.gain.setValueAtTime(0.001, now);
    highGain.gain.linearRampToValueAtTime(peakHigh, now + 0.14);
    highGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.95);

    src.connect(crowdBandLow);
    src.connect(crowdBandHigh);
    crowdBandLow.connect(lowGain);
    crowdBandHigh.connect(highGain);
    lowGain.connect(echoBus);
    highGain.connect(echoBus);
    src.start(now);

    // Add stadium airhorn / celebration fanfare shimmer on Victory or Mega Rage
    if (intensity === 'victory' || intensity === 'mega') {
      const fanfareFreqs = intensity === 'victory' ? [261.63, 329.63, 392.0, 523.25] : [220, 329.63, 440];
      fanfareFreqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + 0.05 + idx * 0.03);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1500, now);
        lp.frequency.exponentialRampToValueAtTime(520, now + 0.9);
        g.gain.setValueAtTime(0.001, now + 0.05 + idx * 0.03);
        g.gain.linearRampToValueAtTime(0.065 * vol, now + 0.14 + idx * 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        osc.connect(lp);
        lp.connect(g);
        g.connect(echoBus);
        osc.start(now + 0.05 + idx * 0.03);
        osc.stop(now + 0.98);
      });
    }
  } catch {}
}

/**
 * Specialized multi-formant stadium shout for Ronaldo's iconic "SIUUUUU!"
 * Synthesizes S-sibilant -> explosive EE vowel -> prolonged deep reverberating UUUUU chest roar
 * layered with stadium crowd joining in unison.
 */
function playRonaldoSiuuuFormantShout(
  ctx: AudioContext,
  event: FighterVoiceEvent
): void {
  const now = ctx.currentTime;
  const vol = masterVolume;
  const echoBus = getStadiumEchoInput(ctx);
  const totalDur = event === 'victory' ? 1.38 : event === 'rage' ? 1.18 : 0.96;

  // 1. Sharp "S" sibilant attack ("Sss-")
  const sib = ctx.createBufferSource();
  sib.buffer = createNoiseBuffer(ctx, 0.16, 0.075);
  const sibBp = ctx.createBiquadFilter();
  sibBp.type = 'bandpass';
  sibBp.Q.value = 3.2;
  sibBp.frequency.setValueAtTime(5800, now);
  sibBp.frequency.linearRampToValueAtTime(4200, now + 0.14);
  const sibGain = ctx.createGain();
  sibGain.gain.setValueAtTime(0.001, now);
  sibGain.gain.linearRampToValueAtTime(0.32 * vol, now + 0.025);
  sibGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  sib.connect(sibBp);
  sibBp.connect(sibGain);
  sibGain.connect(echoBus);
  sib.start(now);

  // 2. Dual glottal vocal cord source (chest voice + slight stadium vocal grit)
  const vStart = now + 0.075;
  const vDur = totalDur - 0.075;
  const vocalA = ctx.createOscillator();
  const vocalB = ctx.createOscillator();
  const subChest = ctx.createOscillator();
  vocalA.type = 'sawtooth';
  vocalB.type = 'sawtooth';
  subChest.type = 'triangle';

  // Pitch contour: explosive lift on "EE" (185 -> 252Hz), then heroic booming drop on "UUUUU!" (246 -> 124Hz)
  const eePeakAt = vStart + 0.14;
  vocalA.frequency.setValueAtTime(178, vStart);
  vocalA.frequency.exponentialRampToValueAtTime(248, eePeakAt);
  vocalA.frequency.setValueAtTime(242, eePeakAt + 0.05);
  vocalA.frequency.exponentialRampToValueAtTime(126, vStart + vDur);

  // Slight detuned vocal double for stadium power & natural vocal chorus
  vocalB.frequency.setValueAtTime(181, vStart);
  vocalB.frequency.exponentialRampToValueAtTime(252, eePeakAt);
  vocalB.frequency.setValueAtTime(245, eePeakAt + 0.05);
  vocalB.frequency.exponentialRampToValueAtTime(129, vStart + vDur);

  subChest.frequency.setValueAtTime(92, vStart);
  subChest.frequency.exponentialRampToValueAtTime(122, eePeakAt);
  subChest.frequency.exponentialRampToValueAtTime(64, vStart + vDur);

  // Subtle natural human vibrato on the prolonged "UUUU!"
  const vibOsc = ctx.createOscillator();
  const vibGain = ctx.createGain();
  vibOsc.frequency.value = 5.8;
  vibGain.gain.setValueAtTime(0, vStart);
  vibGain.gain.linearRampToValueAtTime(4.5, eePeakAt + 0.16);
  vibOsc.connect(vibGain);
  vibGain.connect(vocalA.frequency);
  vibGain.connect(vocalB.frequency);

  // Parallel Vocal Tract Formants transitioning cleanly from "EE" (/i/) -> "UUU" (/u/)!
  // F1: /i/ ~ 300Hz -> /u/ ~ 330Hz -> deep open /u/ ~ 275Hz
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.Q.value = 5.2;
  f1.frequency.setValueAtTime(310, vStart);
  f1.frequency.linearRampToValueAtTime(350, eePeakAt + 0.06);
  f1.frequency.exponentialRampToValueAtTime(265, vStart + vDur);

  // F2: /i/ ~ 2250Hz -> drops sharply to /u/ ~ 690Hz -> 560Hz (this creates the unmistakable "EE-UUUU!" vowel!)
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.Q.value = 6.0;
  f2.frequency.setValueAtTime(2280, vStart);
  f2.frequency.exponentialRampToValueAtTime(720, eePeakAt + 0.12);
  f2.frequency.exponentialRampToValueAtTime(540, vStart + vDur);

  // F3: /i/ ~ 2950Hz -> /u/ ~ 2250Hz (singer's projection formant so it cuts through the mix)
  const f3 = ctx.createBiquadFilter();
  f3.type = 'bandpass';
  f3.Q.value = 7.5;
  f3.frequency.setValueAtTime(2950, vStart);
  f3.frequency.exponentialRampToValueAtTime(2200, eePeakAt + 0.18);

  const vocalSum = ctx.createGain();
  const f1Gain = ctx.createGain();
  const f2Gain = ctx.createGain();
  const f3Gain = ctx.createGain();
  f1Gain.gain.value = 1.05;
  f2Gain.gain.value = 0.82;
  f3Gain.gain.value = 0.32;

  const masterVoiceGain = ctx.createGain();
  const peak = (event === 'victory' ? 0.56 : 0.48) * vol;
  masterVoiceGain.gain.setValueAtTime(0.001, vStart);
  masterVoiceGain.gain.linearRampToValueAtTime(peak, vStart + 0.045);
  masterVoiceGain.gain.setValueAtTime(peak * 0.94, vStart + vDur * 0.58);
  masterVoiceGain.gain.exponentialRampToValueAtTime(0.001, vStart + vDur);

  const warmthShaper = ctx.createWaveShaper();
  warmthShaper.curve = createDistortionCurve(14);

  vocalA.connect(vocalSum);
  vocalB.connect(vocalSum);
  subChest.connect(f1);
  vocalSum.connect(warmthShaper);
  warmthShaper.connect(f1);
  warmthShaper.connect(f2);
  warmthShaper.connect(f3);

  f1.connect(f1Gain);
  f2.connect(f2Gain);
  f3.connect(f3Gain);
  f1Gain.connect(masterVoiceGain);
  f2Gain.connect(masterVoiceGain);
  f3Gain.connect(masterVoiceGain);
  masterVoiceGain.connect(echoBus);

  vocalA.start(vStart);
  vocalB.start(vStart);
  subChest.start(vStart);
  vibOsc.start(vStart);
  vocalA.stop(vStart + vDur + 0.04);
  vocalB.stop(vStart + vDur + 0.04);
  subChest.stop(vStart + vDur + 0.04);
  vibOsc.stop(vStart + vDur + 0.04);
}

/**
 * Plays a character's signature shout for big moments (Super Combos, Rage Arts, K.O. / Victory):
 * 1. If the user uploaded or mic-recorded a custom clip for this fighter/event, plays it through the
 *    stadium echo bus with zero latency.
 * 2. Otherwise plays the fighter's upgraded built-in signature voice (such as Ronaldo's "SIUUUU!")
 *    layered with packed stadium crowd roar!
 */
export function playFighterSignatureVoice(
  fighter: string,
  event: FighterVoiceEvent,
  options?: { withCrowdRoar?: boolean; skipSpeechFallback?: boolean }
): void {
  if (mutedState || masterVolume <= 0.01) return;
  const ctx = getAudioContext();
  const withCrowd = options?.withCrowdRoar ?? true;

  if (withCrowd) {
    playStadiumCrowdRoar(
      event === 'victory' ? 'victory' : event === 'rage' ? 'mega' : 'cheer'
    );
  }

  const playBuiltInFallback = () => {
    if (ctx) {
      if (fighter === 'ronaldo') {
        playRonaldoSiuuuFormantShout(ctx, event);
      } else {
        playFighterBattleCry(
          fighter,
          event === 'victory' ? 'heavy' : event === 'rage' ? 'heavy' : 'jump_kick'
        );
      }
    }

    // Layer expressive spoken catchphrase for non-custom shouts
    if (
      !options?.skipSpeechFallback &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        const preset = FIGHTER_SIGNATURE_SHOUTS[fighter];
        if (preset) {
          const text =
            event === 'victory'
              ? preset.victorySpeech
              : event === 'rage'
                ? preset.rageSpeech
                : preset.superSpeech;
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          // Cancel older announcer speech only for dramatic K.O./victory or Ronaldo shout so it hits cleanly
          if (event === 'victory' || event === 'rage' || fighter === 'ronaldo') {
            window.speechSynthesis.cancel();
          }
          const voice = pickAnnouncerVoice();
          const utter = new SpeechSynthesisUtterance(text);
          if (voice) utter.voice = voice;
          utter.lang = voice?.lang || 'en-US';
          utter.volume = Math.min(1, masterVolume * 1.15);
          utter.pitch = preset.pitch;
          utter.rate = preset.rate;
          window.speechSynthesis.speak(utter);
        }
      } catch {}
    }
  };

  if (!ctx) {
    playBuiltInFallback();
    return;
  }

  // Try custom user-uploaded / recorded clip for exact event, or fall back to victory/super clip for that fighter
  (async () => {
    try {
      let buffer = await getDecodedCustomFighterVoiceBuffer(ctx, fighter, event);
      if (!buffer && event !== 'victory') {
        buffer = await getDecodedCustomFighterVoiceBuffer(ctx, fighter, 'victory');
      }
      if (!buffer && event !== 'super') {
        buffer = await getDecodedCustomFighterVoiceBuffer(ctx, fighter, 'super');
      }

      if (buffer && !mutedState && masterVolume > 0.01) {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const gain = ctx.createGain();
        gain.gain.value = Math.min(1.4, masterVolume * 1.18);
        const echoBus = getStadiumEchoInput(ctx);
        src.connect(gain);
        gain.connect(echoBus);
        src.start(ctx.currentTime);
        return;
      }
    } catch {}

    playBuiltInFallback();
  })();
}

