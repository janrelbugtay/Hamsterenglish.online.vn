// Classroom-Grade Web Audio Sound Effects Engine for HamScan Live Quiz
// Zero external asset latency, pleasant harmonic synthesis tuned for classroom speakers.

let sharedAudioCtx: AudioContext | null = null;
let lastScanPopAt = 0;
let scanPopStep = 0;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockHamScanAudio() {
  getAudioContext();
}

// 1. Warm sparkling marimba/pop when a student card is scanned
export function playCardScannedPopSound(enabled = true) {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastScanPopAt < 85) return; // Prevent clipping on multi-card bursts
  if (nowMs - lastScanPopAt > 1400) {
    scanPopStep = 0;
  }
  lastScanPopAt = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Playful pentatonic notes (C5, D5, E5, G5, A5, C6)
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = pentatonic[scanPopStep % pentatonic.length];
    scanPopStep++;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.92, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.035);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  } catch {}
}

// 2. Crisp upbeat chime when starting the question timer
export function playTimerStartSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [587.33, 880.0]; // D5 -> A5
    notes.forEach((freq, i) => {
      const start = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.13, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  } catch {}
}

// 3. Rhythmic countdown tick during final 5 seconds
export function playTimerTickSound(secondsLeft: number, enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const urgentBoost = Math.max(0, 6 - secondsLeft) * 65;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(720 + urgentBoost, now);
    osc.frequency.exponentialRampToValueAtTime(420 + urgentBoost * 0.5, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(secondsLeft <= 3 ? 0.16 : 0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  } catch {}
}

// 4. Bright celebratory "CARDS UP!" classroom bell + chord when timer hits 00:00
export function playCardsUpBellSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Double bell ring + bright major chord
    const bellSeq = [
      { freq: 880.0, t: 0.0, dur: 0.32, vol: 0.17 },
      { freq: 1318.51, t: 0.0, dur: 0.32, vol: 0.11 },
      { freq: 1046.5, t: 0.14, dur: 0.34, vol: 0.17 },
      { freq: 1567.98, t: 0.14, dur: 0.34, vol: 0.11 },
      { freq: 1318.51, t: 0.28, dur: 0.55, vol: 0.18 },
      { freq: 1760.0, t: 0.28, dur: 0.55, vol: 0.12 },
    ];
    bellSeq.forEach(({ freq, t, dur, vol }) => {
      const start = now + t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  } catch {}
}

// 5. Light swoosh/chime when navigating to Next / Prev question
export function playQuestionChangeSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  } catch {}
}

// 6. Rich Reward-Style Correct Chime (climbs in pitch with streaks + sparkling overtone)
export function playRevealCorrectSound(correctStreak: number, enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const pitchBoost = Math.pow(1.045, Math.min(correctStreak, 12));
    const f1 = 659.25 * pitchBoost; // E5+
    const f2 = 987.77 * pitchBoost; // B5+
    const f3 = 1318.51 * pitchBoost; // E6+ sparkle

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(f1, now);
    osc1.frequency.exponentialRampToValueAtTime(f2, now + 0.075);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.linearRampToValueAtTime(0.16, now + 0.014);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.26);

    // Shimmering bell sparkle overtone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(f3, now + 0.045);
    gain2.gain.setValueAtTime(0.001, now + 0.045);
    gain2.gain.linearRampToValueAtTime(0.095, now + 0.065);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.045);
    osc2.stop(now + 0.27);
  } catch {}
}

// 7. Distinct Friendly Game-Show Wrong Sound (warm dual-tone descending buzz)
export function playRevealWrongSound(enabled = true) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(580, now);
    filter.connect(ctx.destination);

    // Primary descending buzz
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(245, now);
    osc1.frequency.linearRampToValueAtTime(160, now + 0.18);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.linearRampToValueAtTime(0.095, now + 0.015);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(filter);
    osc1.start(now);
    osc1.stop(now + 0.23);

    // Soft sub-harmony for fuller classroom buzzer tone
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(185, now);
    osc2.frequency.linearRampToValueAtTime(125, now + 0.18);
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc2.connect(gain2);
    gain2.connect(filter);
    osc2.start(now);
    osc2.stop(now + 0.23);
  } catch {}
}

// Helper: Soft filtered noise burst for cymbal shimmer / applause sparkle
function playShimmerBurst(
  ctx: AudioContext,
  startTime: number,
  duration: number,
  volume: number,
  filterFreq: number,
  filterType: BiquadFilterType = "highpass"
) {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(startTime);
  src.stop(startTime + duration + 0.02);
}

// Helper: Iconic brassy orchestral "TA-DA!!" chord synthesizer
function playTaDaChord(
  ctx: AudioContext,
  startTime: number,
  freqs: number[],
  duration: number,
  volume: number,
  peakFilterFreq: number
) {
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.setValueAtTime(1.1, startTime);
  filter.frequency.setValueAtTime(680, startTime);
  filter.frequency.exponentialRampToValueAtTime(peakFilterFreq, startTime + 0.055);
  filter.frequency.exponentialRampToValueAtTime(Math.max(1200, peakFilterFreq * 0.58), startTime + duration);
  filter.connect(ctx.destination);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, startTime);
  master.gain.linearRampToValueAtTime(volume, startTime + 0.022);
  master.gain.setValueAtTime(volume * 0.88, startTime + Math.min(0.18, duration * 0.35));
  master.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  master.connect(filter);

  freqs.forEach((freq, i) => {
    // Pair slightly detuned sawtooth + clean triangle for warm full horn ensemble texture
    const detuneCents = i % 2 === 0 ? -5 : 5;
    const saw = ctx.createOscillator();
    saw.type = "sawtooth";
    saw.frequency.setValueAtTime(freq, startTime);
    saw.detune.setValueAtTime(detuneCents, startTime);
    const sawGain = ctx.createGain();
    sawGain.gain.setValueAtTime(0.55 / freqs.length, startTime);
    saw.connect(sawGain);
    sawGain.connect(master);
    saw.start(startTime);
    saw.stop(startTime + duration + 0.04);

    const tri = ctx.createOscillator();
    tri.type = "triangle";
    tri.frequency.setValueAtTime(freq, startTime);
    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(0.65 / freqs.length, startTime);
    tri.connect(triGain);
    triGain.connect(master);
    tri.start(startTime);
    tri.stop(startTime + duration + 0.04);
  });
}

// Helper: Punchy timpani drum accent
function playTimpaniHit(ctx: AudioContext, startTime: number, startFreq: number, endFreq: number, volume: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(startFreq, startTime);
  osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + 0.14);
  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.24);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + 0.26);
}

// 8. Uplifting chord burst when sequential reveal finishes (plays Ta-Da flourish on 100% all correct!)
export function playRevealCompleteSound(hadCorrect: boolean, enabled = true, allCorrect = false) {
  if (!enabled || !hadCorrect) return;
  if (allCorrect) {
    playPodiumVictoryFanfareSound(true, true);
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5]; // C major sparkle
    chord.forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.44);
    });
  } catch {}
}

// 9. Iconic Orchestral "TA-DA!!" Sound Effect for Class Podium (extra sparkling grand celebration on 100% all correct!)
export function playPodiumVictoryFanfareSound(enabled = true, isAllPerfect = false) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // Beat 1 — "TA!" (Crisp dominant-chord pickup hit: G4-B4-D5-G5)
    playTimpaniHit(ctx, now, 138, 92, 0.22);
    playTaDaChord(
      ctx,
      now,
      [392.0, 493.88, 587.33, 783.99],
      0.16,
      0.34,
      2900
    );

    // Beat 2 — "DAAA!!" (Big joyful sustained tonic major chord: C4-G4-C5-E5-G5-C6)
    const daStart = now + 0.145;
    playTimpaniHit(ctx, daStart, 185, 118, isAllPerfect ? 0.3 : 0.25);
    playTaDaChord(
      ctx,
      daStart,
      [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5],
      isAllPerfect ? 1.35 : 1.05,
      isAllPerfect ? 0.44 : 0.38,
      isAllPerfect ? 4200 : 3400
    );

    // Crisp splash cymbal shimmer right on the "DAAA!" hit
    playShimmerBurst(ctx, daStart, isAllPerfect ? 0.95 : 0.65, isAllPerfect ? 0.085 : 0.06, 4800, "highpass");

    // Sparkling bell overtones trailing the Ta-Da chord
    const sparkles = isAllPerfect
      ? [
          { freq: 1046.5, t: 0.28, dur: 0.42, vol: 0.1 },
          { freq: 1318.51, t: 0.36, dur: 0.46, vol: 0.11 },
          { freq: 1567.98, t: 0.45, dur: 0.52, vol: 0.11 },
          { freq: 2093.0, t: 0.55, dur: 0.62, vol: 0.12 },
          { freq: 2637.02, t: 0.66, dur: 0.68, vol: 0.09 },
          // Extra joyful victory accent burst when everyone gets 100%!
          { freq: 1567.98, t: 0.88, dur: 0.42, vol: 0.09 },
          { freq: 2093.0, t: 0.96, dur: 0.65, vol: 0.11 },
        ]
      : [
          { freq: 1318.51, t: 0.34, dur: 0.42, vol: 0.08 },
          { freq: 1567.98, t: 0.44, dur: 0.46, vol: 0.085 },
          { freq: 2093.0, t: 0.56, dur: 0.56, vol: 0.075 },
        ];

    sparkles.forEach(({ freq, t, dur, vol }) => {
      const start = now + t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });

    // Subtle triumphant second "cheer chime" tail for 100% all-correct celebration mode
    if (isAllPerfect) {
      playShimmerBurst(ctx, now + 0.62, 0.72, 0.045, 2200, "bandpass");
    }
  } catch {}
}
