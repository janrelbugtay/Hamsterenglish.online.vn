import React from "react";

// ==========================================
// 1. TYPES
// ==========================================
export interface PhaoDatQuestion {
  id: number | string;
  text: string;
  image?: string;
  options: string[];
  answerIndex: number;
  category?: string;
  difficulty?: string;
  points?: number;
}

export interface PhaoDatGameData {
  id: number | string;
  title?: string;
  folderId?: string;
  topic?: string;
  classLevel?: string;
  questions: PhaoDatQuestion[];
  isPublic?: boolean;
}

export interface PhaoDatCharacterOption {
  id: number;
  key: string;
  name: string;
  subtitle: string;
  badge: string;
  color: string;
  accent: string;
  swatches: [string, string, string, string];
  avatarImg: string;
}

export interface PhaoDatTeam {
  id: string;
  name: string;
  color: string;
  avatarId: number;
  /** Cumulative measured meters across all turns (rounded to 1 decimal, e.g. 12.4) */
  score: number;
  /** Longest single straight-line clay drop record in meters (e.g. 4.9) */
  bestDropMeters: number;
  correct: number;
  wrong: number;
  streak: number;
}

export interface MudType {
  id: "river-light" | "village-balanced" | "red-heavy";
  name: string;
  vietnameseName: string;
  weightLabel: "Light" | "Balanced" | "Heavy";
  moldSpeed: number;
  maxMeters: number;
  windResistance: number; // 0 (very wind-sensitive) -> 1 (immune to wind)
  windStabilityLabel: "Low" | "Medium" | "High";
  moldSpeedLabel: "Fast" | "Steady" | "Slow";
  tagline: string;
  colors: {
    primary: string;
    dark: string;
    light: string;
    rim: string;
    badgeBg: string;
  };
}

export interface WindProfile {
  label: "Calm" | "Breezy" | "Gusty" | "Strong Gale";
  severity: 0 | 1 | 2 | 3;
  textClass: string;
  barGradient: string;
}

export interface WindRiskPreview {
  level: "SAFE" | "CAUTION" | "RISKY" | "DANGER";
  label: string;
  subtext: string;
  colorClass: string;
  driftRatio: number; // 0..1
}

export interface ClayDropOutcome {
  height: number; // 1..10
  windSpeed: number; // km/h
  windDir: 1 | -1;
  mud: MudType;
  moldQuality: number; // 0..100
  driftAmount: number; // 0..1 lateral wind carry
  isStraight: boolean;
  /** Measured straight unbroken length in meters (0.4 .. 5.0, or higher with event bonus) */
  measuredMeters: number;
  /** Any special tile bonus meters added */
  bonusMeters: number;
  /** Total meters awarded to scoreboard */
  totalMetersAwarded: number;
  verdictTitle: string;
  verdictSubtitle: string;
  /** Visual ribbon straightness factor (1.0 = laser straight, 0.15 = heavily curled/snapped) */
  straightnessScore: number;
  /** Deterministic seed for repeatable organic curve rendering */
  curveSeed: number;
}

export interface PopLevel {
  id: string;
  label: string;
  bonusPoints: number;
  color: string;
  meterMin: number;
  badgeBg: string;
}

export interface SpecialClayEvent {
  id: string;
  title: string;
  desc: string;
  bonusMeters: number;
  color: string;
}

export interface BaamboozlePowerUp {
  id: string;
  icon: string;
  title: string;
  desc: string;
  color: string;
  needsTarget: boolean;
}

export interface ClayTile {
  number: number;
  shapeIndex: number;
  slammed: boolean;
  question: PhaoDatQuestion | null;
  specialEvent: SpecialClayEvent | null;
  powerUp: BaamboozlePowerUp | null;
}

// ==========================================
// 2. ACTION SPRITES (TRANSPARENT CUTOUTS)
// ==========================================
export const PHAO_DAT_SPRITES = {
  making: "/images/phaodat/hero-making.png",
  lifting: "/images/phaodat/hero-lifting.png",
  slamming: "/images/phaodat/hero-slamming.png",
  girlChampion: "/images/phaodat/girl-champion.png",
  judgeElder: "/images/phaodat/judge-elder.png",
};

// ==========================================
// 2B. AUTHENTIC VIETNAMESE MUD TYPES & WIND PHYSICS
// ==========================================
export const MUD_TYPES: MudType[] = [
  {
    id: "river-light",
    name: "River Silt Clay",
    vietnameseName: "Đất Sét Mịn",
    weightLabel: "Light",
    moldSpeed: 1.35,
    maxMeters: 5.0,
    windResistance: 0.18,
    windStabilityLabel: "Low",
    moldSpeedLabel: "Fast",
    tagline:
      "Silky and stretchy! Can reach a legendary 5.0 m in calm air, but strong wind carries it off-line if thrown high.",
    colors: {
      primary: "#8a664b",
      dark: "#543a27",
      light: "#b89072",
      rim: "#d6b59a",
      badgeBg: "from-sky-500 to-cyan-600",
    },
  },
  {
    id: "village-balanced",
    name: "Village Loam Mud",
    vietnameseName: "Đất Thịt Làng",
    weightLabel: "Balanced",
    moldSpeed: 1.0,
    maxMeters: 4.6,
    windResistance: 0.54,
    windStabilityLabel: "Medium",
    moldSpeedLabel: "Steady",
    tagline:
      "Classic village competition mud. Reliable straight ribbon up to 4.6 m in light-to-moderate breezes.",
    colors: {
      primary: "#6e472b",
      dark: "#422715",
      light: "#996946",
      rim: "#bd8d68",
      badgeBg: "from-amber-500 to-orange-600",
    },
  },
  {
    id: "red-heavy",
    name: "Red Iron Clay",
    vietnameseName: "Đất Đỏ Nặng",
    weightLabel: "Heavy",
    moldSpeed: 0.78,
    maxMeters: 4.2,
    windResistance: 0.87,
    windStabilityLabel: "High",
    moldSpeedLabel: "Slow",
    tagline:
      "Dense & heavy! Takes longer to shape and tops at 4.2 m, but slices straight down through strong gusts.",
    colors: {
      primary: "#8f3a21",
      dark: "#571e0d",
      light: "#bd593b",
      rim: "#dc7e60",
      badgeBg: "from-red-600 to-rose-700",
    },
  },
];

export function formatMeters(m: number): string {
  const safe = Math.max(0, Math.round(m * 10) / 10);
  return `${safe.toFixed(1)} m`;
}

export function getWindProfile(windSpeed: number): WindProfile {
  if (windSpeed >= 33) {
    return {
      label: "Strong Gale",
      severity: 3,
      textClass: "text-red-300",
      barGradient: "from-orange-500 via-red-500 to-rose-600",
    };
  }
  if (windSpeed >= 22) {
    return {
      label: "Gusty",
      severity: 2,
      textClass: "text-amber-300",
      barGradient: "from-yellow-400 via-amber-500 to-orange-500",
    };
  }
  if (windSpeed >= 13) {
    return {
      label: "Breezy",
      severity: 1,
      textClass: "text-sky-300",
      barGradient: "from-sky-400 via-cyan-400 to-amber-300",
    };
  }
  return {
    label: "Calm",
    severity: 0,
    textClass: "text-emerald-300",
    barGradient: "from-emerald-400 via-teal-400 to-sky-400",
  };
}

export function estimateWindRisk(
  height: number,
  windSpeed: number,
  mud: MudType
): WindRiskPreview {
  const hFactor = Math.max(0.1, Math.min(1, height / 10));
  const stress = (windSpeed / 42) * Math.pow(hFactor, 1.72) * (1 - mud.windResistance);
  const driftRatio = Math.min(1, Math.max(0, (stress - 0.16) / 0.42));

  if (stress >= 0.42) {
    return {
      level: "DANGER",
      label: "High Wind Carry! Line Will Curve",
      subtext: "Throwing this high in strong wind will blow the mud off-axis!",
      colorClass: "bg-red-600 text-white border-red-900",
      driftRatio,
    };
  }
  if (stress >= 0.28) {
    return {
      level: "RISKY",
      label: "Wind Sway Risk",
      subtext: "Gusts may bend the clay ribbon—lower your height for a cleaner line.",
      colorClass: "bg-orange-500 text-white border-orange-900",
      driftRatio,
    };
  }
  if (stress >= 0.17) {
    return {
      level: "CAUTION",
      label: "Light Breeze Sway",
      subtext: "Mostly straight drop with mild air drift.",
      colorClass: "bg-amber-400 text-amber-950 border-amber-800",
      driftRatio,
    };
  }
  return {
    level: "SAFE",
    label: "Straight Line Ready",
    subtext: "Clean vertical drop—ideal for a long, unbroken clay line!",
    colorClass: "bg-emerald-500 text-white border-emerald-900",
    driftRatio,
  };
}

export function simulateClayDrop(params: {
  height: number;
  windSpeed: number;
  windDir: 1 | -1;
  mud: MudType;
  moldQuality: number;
  specialEvent?: SpecialClayEvent | null;
  allowBonus?: boolean;
}): ClayDropOutcome {
  const { height, windSpeed, windDir, mud, moldQuality, specialEvent, allowBonus = true } = params;
  const clampedHeight = Math.max(1, Math.min(10, Math.round(height)));
  const hFactor = clampedHeight / 10;
  const moldFactor = 0.78 + (Math.max(0, Math.min(100, moldQuality)) / 100) * 0.22;

  // Potential length increases dramatically with height (1..10) & mud stretchiness
  const basePotential = 0.85 + Math.pow(hFactor, 0.88) * (mud.maxMeters - 0.85) * moldFactor;

  // Wind stress scales steeply with height and drops with heavy mud's windResistance
  const windStress =
    (windSpeed / 42) * Math.pow(hFactor, 1.72) * (1 - mud.windResistance);

  // Subtle natural organic variance (+/- 0.12 m)
  const organicJitter = (Math.random() - 0.45) * 0.22;

  let isStraight = true;
  let straightnessScore = 1.0;
  let driftAmount = Math.min(1, Math.max(0, windStress * 1.15));
  let measured = basePotential + organicJitter;

  if (windStress >= 0.40) {
    // Wind carries the clay strongly off-line! Tilts on impact -> curved / broken ribbon
    isStraight = false;
    const excess = Math.min(1, (windStress - 0.34) / 0.42);
    straightnessScore = Math.max(0.18, 0.56 - excess * 0.36);
    driftAmount = Math.min(1, 0.62 + excess * 0.38);
    // Ribbon curls/snaps early so valid straight length drops sharply (0.7m - 2.1m)
    measured = Math.max(0.6, Math.min(2.2, basePotential * (0.46 - excess * 0.22) + organicJitter));
  } else if (windStress >= 0.27) {
    // Moderate wind sway — slight wobble, either slightly curved or trimmed straight line
    const wobble = (windStress - 0.27) / 0.13; // 0..1
    isStraight = wobble < 0.55;
    straightnessScore = 0.88 - wobble * 0.32;
    driftAmount = 0.34 + wobble * 0.28;
    measured = basePotential * (0.86 - wobble * 0.24) + organicJitter;
  } else {
    // Clean flat impact -> straight unbroken ribbon shooting across the courtyard!
    isStraight = true;
    straightnessScore = Math.max(0.92, 1 - windStress * 0.25);
    driftAmount = Math.min(0.24, windStress * 0.75);
    // Reward height 10 + calm + River Silt + strong molding with true 4.8m - 5.0m potential
    if (clampedHeight === 10 && mud.id === "river-light" && moldQuality >= 88 && windStress < 0.18) {
      measured = Math.max(measured, 4.8 + Math.random() * 0.2);
    }
  }

  measured = Math.round(Math.max(0.5, Math.min(5.0, measured)) * 10) / 10;

  const bonusMeters =
    allowBonus && specialEvent && specialEvent.bonusMeters > 0
      ? specialEvent.bonusMeters
      : 0;

  const totalMetersAwarded = Math.round((measured + bonusMeters) * 10) / 10;

  let verdictTitle = "GOOD CLAY LINE!";
  let verdictSubtitle = "Clean drop with a steady unbroken streak.";

  if (!isStraight) {
    verdictTitle = "WIND CARRIED! NOT STRAIGHT!";
    verdictSubtitle = `Strong ${windSpeed} km/h wind pushed the mud off-axis at height ${clampedHeight}/10—the line curved and broke early.`;
  } else if (measured >= 4.9) {
    verdictTitle = "5-METER FESTIVAL LEGEND!!";
    verdictSubtitle = "Laser-straight, thunderous flat drop—the village crowd goes wild!";
  } else if (measured >= 4.4) {
    verdictTitle = "MASTER STRAIGHT LINE!";
    verdictSubtitle = "Superb flat landing! The clay rim blasted out cleanly across the yard.";
  } else if (measured >= 3.4) {
    verdictTitle = "STRONG STRAIGHT STREAK!";
    verdictSubtitle = "Solid air pocket and balanced height against the breeze.";
  } else if (measured >= 2.2) {
    verdictTitle = "STEADY SAFE DROP!";
    verdictSubtitle = "Controlled height kept the clay straight on the ground.";
  } else {
    verdictTitle = "SHORT CLAY POP!";
    verdictSubtitle = "A low drop stayed straight, though higher elevation gives longer reach.";
  }

  return {
    height: clampedHeight,
    windSpeed,
    windDir,
    mud,
    moldQuality,
    driftAmount,
    isStraight,
    measuredMeters: measured,
    bonusMeters,
    totalMetersAwarded,
    verdictTitle,
    verdictSubtitle,
    straightnessScore,
    curveSeed: Math.random() * 100,
  };
}

// ==========================================
// 3. PUSH WARS–STYLE CHARACTER ROSTER (10 CHAMPIONS)
// ==========================================
export const PHAO_DAT_CHARACTERS: PhaoDatCharacterOption[] = [
  {
    id: 1,
    key: "minh_festival",
    name: "Minh (Clay Master)",
    subtitle: "Crimson Festival",
    badge: "FESTIVAL HERO",
    color: "#ef4444",
    accent: "#b91c1c",
    swatches: ["#ef4444", "#facc15", "#1e293b", "#7c2d12"],
    avatarImg: "/images/phaodat/hero-slamming.png",
  },
  {
    id: 2,
    key: "linh_festival",
    name: "Linh (Festival Star)",
    subtitle: "Emerald Jade",
    badge: "FESTIVAL HERO",
    color: "#10b981",
    accent: "#047857",
    swatches: ["#10b981", "#facc15", "#ef4444", "#1e293b"],
    avatarImg: "/images/phaodat/girl-champion.png",
  },
  {
    id: 3,
    key: "pw_boy",
    name: "Blue Champion",
    subtitle: "Electric Blue",
    badge: "2D CHAMPION",
    color: "#2563eb",
    accent: "#1d4ed8",
    swatches: ["#38bdf8", "#2563eb", "#facc15", "#0f172a"],
    avatarImg: "/images/pushwars/boy-ready.png",
  },
  {
    id: 4,
    key: "pw_girl",
    name: "Pink Champion",
    subtitle: "Hot Pink",
    badge: "2D CHAMPION",
    color: "#ec4899",
    accent: "#be185d",
    swatches: ["#f472b6", "#db2777", "#fde047", "#ffffff"],
    avatarImg: "/images/pushwars/girl-ready.png",
  },
  {
    id: 5,
    key: "pw_volt",
    name: "Volt",
    subtitle: "Golden Thunder",
    badge: "2D CHAMPION",
    color: "#eab308",
    accent: "#a16207",
    swatches: ["#facc15", "#ca8a04", "#fef08a", "#1e293b"],
    avatarImg: "/images/pushwars/volt-ready.png",
  },
  {
    id: 6,
    key: "pw_blaze",
    name: "Blaze",
    subtitle: "Fire Striker",
    badge: "2D CHAMPION",
    color: "#f97316",
    accent: "#c2410c",
    swatches: ["#f97316", "#ef4444", "#facc15", "#1e293b"],
    avatarImg: "/images/pushwars/blaze-ready.png",
  },
  {
    id: 7,
    key: "pw_jade",
    name: "Jade",
    subtitle: "Bamboo Force",
    badge: "2D CHAMPION",
    color: "#16a34a",
    accent: "#15803d",
    swatches: ["#22c55e", "#15803d", "#a855f7", "#052e16"],
    avatarImg: "/images/pushwars/jade-ready.png",
  },
  {
    id: 8,
    key: "pw_nova",
    name: "Nova",
    subtitle: "Royal Purple",
    badge: "2D CHAMPION",
    color: "#9333ea",
    accent: "#7e22ce",
    swatches: ["#a855f7", "#7e22ce", "#facc15", "#ffffff"],
    avatarImg: "/images/pushwars/nova-ready.png",
  },
  {
    id: 9,
    key: "pw_aqua",
    name: "Aqua",
    subtitle: "River Splash",
    badge: "2D CHAMPION",
    color: "#0d9488",
    accent: "#115e59",
    swatches: ["#14b8a6", "#0f766e", "#99f6e4", "#ffffff"],
    avatarImg: "/images/pushwars/aqua-ready.png",
  },
  {
    id: 10,
    key: "pw_tango",
    name: "Tango",
    subtitle: "Sunset Burst",
    badge: "2D CHAMPION",
    color: "#ea580c",
    accent: "#9a3412",
    swatches: ["#fb923c", "#ea580c", "#fed7aa", "#1e293b"],
    avatarImg: "/images/pushwars/tango-ready.png",
  },
];

export function getPhaoDatCharacter(avatarId?: number): PhaoDatCharacterOption {
  const safeId = ((Math.max(1, avatarId || 1) - 1) % PHAO_DAT_CHARACTERS.length) + 1;
  return PHAO_DAT_CHARACTERS[safeId - 1] || PHAO_DAT_CHARACTERS[0];
}

// ==========================================
// 4. WEB AUDIO SYNTHESIZER (MAKING -> LIFTING -> SLAMMING + QUIZ)
// ==========================================
class PhaoDatSoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.75;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Stage 1: Wet clay pat & squish while molding the Pháo Đất boat */
  playClayPat(step = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Soft fleshy pat thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const baseFreq = 135 + (step % 4) * 24;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.09);

    gain.gain.setValueAtTime(this.volume * 0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);

    // Wet clay slap noise burst
    const len = Math.floor(ctx.sampleRate * 0.07);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.02));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520 + (step % 3) * 140, now);
    filter.Q.value = 2.2;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(this.volume * 0.35, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  /** Stage 1 -> 2 transition: Heavy hoist lift sound */
  playLiftHeave() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.28);
    gain.gain.setValueAtTime(this.volume * 0.52, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  /** Stage 2: Countdown drum tick */
  playCountdownTick(final = false) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(final ? 760 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(final ? 540 : 280, now + 0.12);
    gain.gain.setValueAtTime(this.volume * 0.52, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Stage 3A: Fast downward swing whoosh */
  playWhoosh() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.2);
    gain.gain.setValueAtTime(this.volume * 0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  /** Stage 3B: Thunderous authentic Pháo Đất air-pocket CRACK + BOOM! */
  playClayExplosion(powerIndex = 2) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Sub-bass courtyard ground impact thud
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(165 + powerIndex * 38, now);
    subOsc.frequency.exponentialRampToValueAtTime(24, now + 0.36 + powerIndex * 0.05);
    subGain.gain.setValueAtTime(this.volume * 1.15, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42 + powerIndex * 0.06);
    subOsc.connect(subGain);
    subGain.connect(ctx.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.48 + powerIndex * 0.06);

    // 2. Sharp firecracker air-pocket CRACK snap
    const snapLen = Math.floor(ctx.sampleRate * (0.28 + powerIndex * 0.07));
    const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
    const snapData = snapBuf.getChannelData(0);
    for (let i = 0; i < snapLen; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * (0.045 + powerIndex * 0.018)));
      snapData[i] = (Math.random() * 2 - 1) * env;
    }
    const snapSrc = ctx.createBufferSource();
    snapSrc.buffer = snapBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(750 + powerIndex * 220, now);
    filter.Q.value = 0.9;

    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(this.volume * (0.9 + powerIndex * 0.14), now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + powerIndex * 0.07);

    snapSrc.connect(filter);
    filter.connect(snapGain);
    snapGain.connect(ctx.destination);
    snapSrc.start(now);
  }

  playSelect() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.13);
    gain.gain.setValueAtTime(this.volume * 0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  playCorrect() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(this.volume * 0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  playWrong() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [300, 268, 232, 175];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      if (idx === 3) osc.frequency.linearRampToValueAtTime(125, now + 0.35);
      gain.gain.setValueAtTime(this.volume * 0.34, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (idx === 3 ? 0.38 : 0.14));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (idx === 3 ? 0.4 : 0.15));
    });
  }

  playCrowdCheer() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.85;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.linearRampToValueAtTime(1500, now + duration * 0.5);
    filter.Q.value = 1.3;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(this.volume * 0.35, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  playFanfare() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const melody = [
      { f: 523.25, d: 0.12, t: 0 },
      { f: 523.25, d: 0.12, t: 0.14 },
      { f: 523.25, d: 0.12, t: 0.28 },
      { f: 659.25, d: 0.28, t: 0.42 },
      { f: 587.33, d: 0.22, t: 0.72 },
      { f: 659.25, d: 0.22, t: 0.96 },
      { f: 783.99, d: 0.55, t: 1.2 },
    ];
    melody.forEach((n) => {
      const now = ctx.currentTime + n.t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, now);
      gain.gain.setValueAtTime(this.volume * 0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + n.d + 0.02);
    });
  }

  /** Deep wet clay scoop sound when selecting mud weight */
  playMudSquish() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    gain.gain.setValueAtTime(this.volume * 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Sweeping courtyard wind gust during high throw */
  playWindGust(intensity = 0.6) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.55;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(320 + intensity * 260, now);
    filter.frequency.exponentialRampToValueAtTime(740 + intensity * 420, now + duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(280, now + duration);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(this.volume * (0.28 + intensity * 0.36), now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  /** Crisp wooden bamboo measuring stick tick as Judge measures 0m -> 5m */
  playRulerTick(step = 0) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const pitch = 520 + Math.min(20, step) * 28;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.045);
    gain.gain.setValueAtTime(this.volume * 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Festival gong + chime when Judge certifies a 4.5m+ straight line record */
  playRecordFanfare() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(this.volume * 0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }
}

export const phaoDatSfx = new PhaoDatSoundEngine();

// ==========================================
// 5. POP LEVELS, SPECIAL EVENTS & POWER-UPS
// ==========================================
export const POP_LEVELS: PopLevel[] = [
  { id: "SMALL", label: "SMALL POP!", bonusPoints: 0, color: "#84cc16", meterMin: 0, badgeBg: "from-lime-500 to-green-600" },
  { id: "GOOD", label: "GOOD POP!", bonusPoints: 25, color: "#eab308", meterMin: 35, badgeBg: "from-yellow-400 to-amber-500" },
  { id: "BIG", label: "BIG POP!", bonusPoints: 50, color: "#f97316", meterMin: 60, badgeBg: "from-orange-500 to-red-500" },
  { id: "MEGA", label: "MEGA POP!!", bonusPoints: 100, color: "#ef4444", meterMin: 80, badgeBg: "from-red-500 to-rose-600" },
  { id: "LEGENDARY", label: "LEGENDARY POP!!!", bonusPoints: 150, color: "#a855f7", meterMin: 92, badgeBg: "from-purple-500 via-pink-500 to-amber-500" },
];

export const SPECIAL_EVENTS: SpecialClayEvent[] = [
  { id: "BONUS_POP", title: "GOLDEN CLAY BONUS!", desc: "+0.6 m bonus added to your measured line!", bonusMeters: 0.6, color: "from-orange-500 to-red-600" },
  { id: "CLAY_MASTER", title: "CLAY MASTER!", desc: "+0.5 m extra ribbon stretch on this drop!", bonusMeters: 0.5, color: "from-amber-400 to-yellow-600" },
  { id: "LUCKY_POP", title: "LUCKY FESTIVAL LINE!", desc: "+0.8 m festival bonus if answered right!", bonusMeters: 0.8, color: "from-emerald-400 to-green-600" },
  { id: "SUPER_SLAM", title: "SUPER SLAM BONUS!", desc: "+1.0 m epic length boost on this turn!", bonusMeters: 1.0, color: "from-fuchsia-500 to-purple-700" },
];

export const BAAMBOOZLE_POWERUPS: BaamboozlePowerUp[] = [
  { id: "FREE_METERS", icon: "🎁", title: "+1.5 m FREE BONUS!", desc: "Lucky festival clay! Instantly add +1.5 m to your team total!", color: "from-emerald-400 to-green-600", needsTarget: false },
  { id: "STEAL_METERS", icon: "🦝", title: "STEAL 1.0 m!", desc: "Pick another team and claim 1.0 m from their total!", color: "from-rose-500 to-red-700", needsTarget: true },
  { id: "SWAP_METERS", icon: "🔄", title: "SWAP TOTAL METERS!", desc: "Pick another team and SWAP your total measured meters!", color: "from-purple-500 to-indigo-700", needsTarget: true },
  { id: "LOSE_METERS", icon: "💨", title: "GUSTY CLAY SPLAT!", desc: "A sudden gust collapsed your clay pile! Lose 0.8 m!", color: "from-slate-600 to-slate-800", needsTarget: false },
  { id: "LUCKY_BOOST", icon: "🌟", title: "+2.0 m GOLDEN RIBBON!", desc: "Festival blessing! Instantly boost your team by +2.0 m!", color: "from-amber-400 to-orange-600", needsTarget: false },
  { id: "GIVE_GIFT", icon: "🏮", title: "LANTERN GIFT (+1.0 m)", desc: "Pick another team to gift +1.0 m of festival goodwill!", color: "from-pink-400 to-rose-600", needsTarget: true },
];

// ==========================================
// 6. 30 DEFAULT SAMPLE ESL QUESTIONS
// ==========================================
export const PHAO_DAT_SAMPLE_QUESTIONS: PhaoDatQuestion[] = [
  { id: "pd_q1", text: 'What is the past tense of "BUY"?', options: ["Buyed", "Bought", "Buying", "Buys"], answerIndex: 1, category: "Cambridge Movers", difficulty: "Easy", points: 100 },
  { id: "pd_q2", text: "Fill in the blank: She ___ to school by bus every morning.", options: ["go", "going", "goes", "gone"], answerIndex: 2, category: "Cambridge Starters", difficulty: "Easy", points: 100 },
  { id: "pd_q3", text: 'True or False: "An elephant is smaller than a mouse."', options: ["True", "False", "Sometimes", "Both"], answerIndex: 1, category: "Cambridge Starters", difficulty: "Easy", points: 100 },
  { id: "pd_q4", text: 'Which word means "very big"?', options: ["Tiny", "Enormous", "Quiet", "Rapid"], answerIndex: 1, category: "Cambridge Flyers", difficulty: "Medium", points: 200 },
  { id: "pd_q5", text: "Choose the correct sentence:", options: ["He don't like apples.", "He doesn't likes apples.", "He doesn't like apples.", "He not like apples."], answerIndex: 2, category: "KET / A2", difficulty: "Medium", points: 200 },
  { id: "pd_q6", text: "If it ___ tomorrow, we will stay inside and play board games.", options: ["rains", "rained", "will rain", "raining"], answerIndex: 0, category: "PET / B1", difficulty: "Medium", points: 200 },
  { id: "pd_q7", text: 'What is the opposite of "GENEROUS"?', options: ["Kind", "Selfish", "Polite", "Brave"], answerIndex: 1, category: "PET / B1", difficulty: "Medium", points: 200 },
  { id: "pd_q8", text: "Look at the dark clouds! It ___ rain soon.", options: ["is going to", "was", "did", "shall be"], answerIndex: 0, category: "Cambridge Flyers", difficulty: "Medium", points: 200 },
  { id: "pd_q9", text: 'Which word is a synonym for "ESSENTIAL"?', options: ["Optional", "Crucial", "Trivial", "Temporary"], answerIndex: 1, category: "IELTS", difficulty: "Hard", points: 300 },
  { id: "pd_q10", text: 'Identify the correct passive form: "The chef prepared a delicious feast."', options: ["A delicious feast is prepared by the chef.", "A delicious feast was prepared by the chef.", "A delicious feast had prepared the chef.", "The chef was prepared by a feast."], answerIndex: 1, category: "PET / B1", difficulty: "Hard", points: 300 },
  { id: "pd_q11", text: 'How many syllables are in the word "WONDERFUL"?', options: ["One", "Two", "Three", "Four"], answerIndex: 2, category: "General English", difficulty: "Easy", points: 100 },
  { id: "pd_q12", text: 'Complete the sentence: "Have you ever ___ to Ha Long Bay?"', options: ["be", "been", "went", "going"], answerIndex: 1, category: "KET / A2", difficulty: "Medium", points: 200 },
  { id: "pd_q13", text: 'Find the mistake: "Despite of the heavy rain, the festival continued."', options: ["Despite of -> Despite", "heavy -> heavily", "continued -> continue", "No mistake"], answerIndex: 0, category: "IELTS", difficulty: "Hard", points: 500 },
  { id: "pd_q14", text: "Which animal lives both on land and in water?", options: ["Eagle", "Frog", "Hamster", "Kangaroo"], answerIndex: 1, category: "Cambridge Movers", difficulty: "Easy", points: 100 },
  { id: "pd_q15", text: "She has been studying English ___ five years.", options: ["since", "for", "during", "from"], answerIndex: 1, category: "KET / A2", difficulty: "Medium", points: 200 },
  { id: "pd_q16", text: 'True or False: "Bought" and "Brought" have the exact same meaning.', options: ["True", "False", "Only in UK", "Only in US"], answerIndex: 1, category: "General English", difficulty: "Easy", points: 100 },
  { id: "pd_q17", text: 'Choose the best word: "The village festival was ___ with colorful lanterns."', options: ["decorated", "invented", "borrowed", "whispered"], answerIndex: 0, category: "Cambridge Flyers", difficulty: "Medium", points: 300 },
  { id: "pd_q18", text: "Hardly had I arrived at the station ___ the train departed.", options: ["than", "when", "after", "then"], answerIndex: 1, category: "IELTS", difficulty: "Hard", points: 500 },
  { id: "pd_q19", text: "Which plural noun is SPELLED CORRECTLY?", options: ["Childs", "Mouses", "Teeth", "Sheeps"], answerIndex: 2, category: "Cambridge Movers", difficulty: "Easy", points: 100 },
  { id: "pd_q20", text: "What do you say when someone sneezes?", options: ["Congratulations!", "Bless you!", "Good luck!", "Excuse me!"], answerIndex: 1, category: "General English", difficulty: "Easy", points: 100 },
  { id: "pd_q21", text: "By this time next year, I ___ my university degree.", options: ["will finish", "will have finished", "finished", "am finishing"], answerIndex: 1, category: "IELTS", difficulty: "Hard", points: 500 },
  { id: "pd_q22", text: 'Which preposition fits best? "The puppy is hiding ___ the wooden table."', options: ["under", "between", "into", "among"], answerIndex: 0, category: "Cambridge Starters", difficulty: "Easy", points: 100 },
  { id: "pd_q23", text: 'Select the correct comparative form of "GOOD":', options: ["Gooder", "More good", "Better", "Best"], answerIndex: 2, category: "Cambridge Movers", difficulty: "Easy", points: 100 },
  { id: "pd_q24", text: "If I ___ wings, I would fly over the rice fields.", options: ["have", "had", "will have", "having"], answerIndex: 1, category: "PET / B1", difficulty: "Medium", points: 300 },
  { id: "pd_q25", text: 'What does the idiom "A piece of cake" mean?', options: ["Something very delicious", "Something very easy", "A birthday party", "Something expensive"], answerIndex: 1, category: "General English", difficulty: "Medium", points: 200 },
  { id: "pd_q26", text: 'Which word has a silent "K"?', options: ["Kite", "Knight", "Kangaroo", "Kitchen"], answerIndex: 1, category: "Cambridge Flyers", difficulty: "Easy", points: 100 },
  { id: "pd_q27", text: 'Correct the sentence: "There is too many cars on the street today."', options: ["There are too many cars", "There is too much cars", "Their are too many cars", "There is many car"], answerIndex: 0, category: "KET / A2", difficulty: "Medium", points: 200 },
  { id: "pd_q28", text: 'Which word means "to delay doing something you should do"?', options: ["Accelerate", "Procrastinate", "Collaborate", "Illuminate"], answerIndex: 1, category: "IELTS", difficulty: "Hard", points: 500 },
  { id: "pd_q29", text: "My brother is very keen ___ playing traditional games.", options: ["at", "in", "on", "with"], answerIndex: 2, category: "PET / B1", difficulty: "Medium", points: 300 },
  { id: "pd_q30", text: 'What is the superlative form of "EXCITING"?', options: ["Excitingest", "More exciting", "The most exciting", "Exciteful"], answerIndex: 2, category: "KET / A2", difficulty: "Easy", points: 200 },
];

// ==========================================
// 7. AUTHENTIC HOLLOW CLAY BOAT TILE SVG
// (Mirrors real Vietnamese Pháo Đất rectangular-oval clay tray with raised rim & clay balls)
// ==========================================
export const ClayBoatTileSVG: React.FC<{
  number: number;
  shapeIndex?: number;
  slammed?: boolean;
  isPowerUp?: boolean;
}> = ({ number, shapeIndex = 0, slammed = false, isPowerUp = false }) => {
  const gradId = `clayBoat-${number}-${slammed ? "s" : "a"}`;
  const innerGradId = `clayInner-${number}-${slammed ? "s" : "a"}`;
  const rimWidth = shapeIndex % 3 === 1 ? 10 : shapeIndex % 3 === 2 ? 12 : 11;

  return (
    <svg viewBox="0 0 160 104" className="w-full h-full overflow-visible select-none">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={slammed ? "#94a3b8" : "#a87049"} />
          <stop offset="50%" stopColor={slammed ? "#64748b" : "#78492a"} />
          <stop offset="100%" stopColor={slammed ? "#334155" : "#4b2c17"} />
        </linearGradient>
        <radialGradient id={innerGradId} cx="45%" cy="35%" r="65%">
          <stop offset="0%" stopColor={slammed ? "#64748b" : "#6c4226"} />
          <stop offset="100%" stopColor={slammed ? "#334155" : "#3f2210"} />
        </radialGradient>
      </defs>

      {/* Soft ground shadow on bamboo mat */}
      <ellipse cx="80" cy="88" rx="68" ry="12" fill="rgba(45,18,5,0.34)" />

      {slammed ? (
        <g>
          {/* Flattened split Pháo Đất after slamming */}
          <path
            d="M 14,68 C 10,48 36,42 80,42 C 124,42 150,48 146,68 C 142,84 114,90 80,90 C 46,90 18,84 14,68 Z"
            fill={`url(#${gradId})`}
            stroke="#1e293b"
            strokeWidth="3.5"
          />
          <path
            d="M 46,56 L 76,68 L 114,52 M 76,68 L 82,84 M 58,76 L 76,68"
            stroke="#0f172a"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
          <text
            x="80"
            y="74"
            textAnchor="middle"
            fill="#f1f5f9"
            style={{ fontSize: 22, fontWeight: 900, fontFamily: "system-ui, sans-serif" }}
          >
            {isPowerUp ? "⚡" : "✓"}
          </text>
        </g>
      ) : (
        <g className="transition-transform duration-200 group-hover:scale-105 group-hover:-translate-y-1">
          {/* Small traditional clay balls tucked around the rim (like real Pháo Đất!) */}
          <circle cx="22" cy="70" r="7.5" fill="#6b3e22" stroke="#2f1708" strokeWidth="3" />
          <circle cx="52" cy="86" r="8" fill="#6b3e22" stroke="#2f1708" strokeWidth="3" />
          <circle cx="108" cy="86" r="8" fill="#6b3e22" stroke="#2f1708" strokeWidth="3" />
          <circle cx="138" cy="70" r="7.5" fill="#6b3e22" stroke="#2f1708" strokeWidth="3" />

          {/* Outer chunky hollow rectangular-oval clay boat body */}
          <rect
            x="16"
            y="16"
            width="128"
            height="68"
            rx="30"
            ry="28"
            fill={`url(#${gradId})`}
            stroke="#2f1708"
            strokeWidth="4.5"
          />

          {/* Raised rounded rim highlight */}
          <rect
            x="22"
            y="21"
            width="116"
            height="54"
            rx="25"
            ry="23"
            fill="none"
            stroke="#d4a077"
            strokeWidth="3"
            opacity="0.6"
          />

          {/* Deep hollow inner air-pocket cavity */}
          <rect
            x={16 + rimWidth}
            y={16 + rimWidth}
            width={128 - rimWidth * 2}
            height={68 - rimWidth * 2 - 4}
            rx="20"
            ry="18"
            fill={`url(#${innerGradId})`}
            stroke="#2f1708"
            strokeWidth="3.2"
          />

          {/* Crisp bold tile number */}
          <text
            x="80"
            y="60"
            textAnchor="middle"
            fill="#fffbeb"
            stroke="#2f1708"
            strokeWidth="6"
            paintOrder="stroke"
            style={{ fontSize: 34, fontWeight: 900, fontFamily: "system-ui, sans-serif" }}
          >
            {number}
          </text>
        </g>
      )}
    </svg>
  );
};

// ==========================================
// 8. RAW MUD MOUND SVG (FOR CHOOSE-YOUR-MUD CARDS)
// ==========================================
export const MudLumpSVG: React.FC<{ mud: MudType }> = ({ mud }) => {
  const gradId = `mudGrad-${mud.id}`;
  return (
    <svg viewBox="0 0 180 105" className="w-full h-full overflow-visible select-none">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={mud.colors.light} />
          <stop offset="55%" stopColor={mud.colors.primary} />
          <stop offset="100%" stopColor={mud.colors.dark} />
        </linearGradient>
      </defs>
      {/* Shadow */}
      <ellipse cx="90" cy="89" rx="74" ry="12" fill="rgba(45,18,5,0.28)" />
      {/* Clay pile silhouette varies slightly by weight */}
      {mud.id === "river-light" ? (
        <path
          d="M 24,80 C 20,52 46,24 90,22 C 134,24 160,52 156,80 C 152,90 124,92 90,92 C 56,92 28,90 24,80 Z"
          fill={`url(#${gradId})`}
          stroke="#271206"
          strokeWidth="4.5"
        />
      ) : mud.id === "red-heavy" ? (
        <path
          d="M 16,80 C 14,42 36,16 90,14 C 144,16 166,42 164,80 C 160,92 128,94 90,94 C 52,94 20,92 16,80 Z"
          fill={`url(#${gradId})`}
          stroke="#271206"
          strokeWidth="5"
        />
      ) : (
        <path
          d="M 20,80 C 18,46 42,18 90,18 C 138,18 162,46 160,80 C 156,91 126,93 90,93 C 54,93 24,91 20,80 Z"
          fill={`url(#${gradId})`}
          stroke="#271206"
          strokeWidth="4.5"
        />
      )}
      {/* Glossy wet-clay sheen */}
      <path
        d="M 52,36 C 64,28 84,26 104,29"
        fill="none"
        stroke={mud.colors.rim}
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.72"
      />
      {/* Small side lumps */}
      <circle cx="30" cy="82" r="9" fill={mud.colors.primary} stroke="#271206" strokeWidth="3.5" />
      <circle cx="150" cy="82" r="10" fill={mud.colors.dark} stroke="#271206" strokeWidth="3.5" />
      <circle cx="136" cy="88" r="6" fill={mud.colors.light} stroke="#271206" strokeWidth="3" />
    </svg>
  );
};

