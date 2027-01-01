import React from "react";
import charMinhImg from "../../assets/images/phaodat/char-minh.webp";
import charNamImg from "../../assets/images/phaodat/char-nam.webp";
import charLinhImg from "../../assets/images/phaodat/char-linh.webp";
import charHoaImg from "../../assets/images/phaodat/char-hoa.webp";
import charTuanImg from "../../assets/images/phaodat/char-tuan.webp";
import charBinhImg from "../../assets/images/phaodat/char-binh.webp";

// Eagerly bundle all compressed Pháo Đất WebP sprites (~2.1 MB total) into the
// client build with content-hashed URLs so they never 404 or stall on runtime paths.
const BUNDLED_PHAO_DAT_SPRITE_MAP = import.meta.glob<string>(
  "../../assets/images/phaodat/**/*.webp",
  { eager: true, import: "default" }
);

const BUNDLED_SPRITE_PREFIX = "../../assets/images/phaodat/";

function resolveBundledPhaoDatSprite(relPath: string, fallback: string = charMinhImg): string {
  const cleanRel = relPath.replace(/^\/+/, "");
  return BUNDLED_PHAO_DAT_SPRITE_MAP[`${BUNDLED_SPRITE_PREFIX}${cleanRel}`] || fallback;
}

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
  patImg: string;
  patCharImg: string;
  patMudImg: string;
  /** Exact natural width / height ratio of patCharImg & patMudImg so layered containers never collapse to 0px */
  patAspectRatio: number;
  actionImg: string;
  poseImgs: string[];
  slamImg?: string;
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

export type ThrowPowerUpId =
  | "power-throw"
  | "wind-shield"
  | "lucky-breeze"
  | "double-points";

export interface ThrowPowerUp {
  id: ThrowPowerUpId;
  name: string;
  description: string;
  shortEffect: string;
  cardBg: string;
  borderColor: string;
  badgeBg: string;
  accentHex: string;
}

export const THROW_POWERUPS: ThrowPowerUp[] = [
  {
    id: "power-throw",
    name: "Power Throw",
    description: "Increases throwing force for a longer, stronger mud explosion!",
    shortEffect: "+Force & Extra Distance",
    cardBg: "from-violet-950 via-purple-900 to-indigo-950",
    borderColor: "border-yellow-300",
    badgeBg: "from-purple-700 to-indigo-800",
    accentHex: "#facc15",
  },
  {
    id: "wind-shield",
    name: "Wind Shield",
    description: "Reduces wind interference so even high throws stay straight!",
    shortEffect: "-75% Wind Drift",
    cardBg: "from-sky-600 via-cyan-600 to-blue-700",
    borderColor: "border-cyan-200",
    badgeBg: "from-sky-500 to-blue-600",
    accentHex: "#38bdf8",
  },
  {
    id: "lucky-breeze",
    name: "Lucky Breeze",
    description: "Shifts the courtyard into a gentle, favorable tailwind!",
    shortEffect: "Calm Favorable Wind",
    cardBg: "from-emerald-600 via-green-600 to-teal-700",
    borderColor: "border-lime-200",
    badgeBg: "from-emerald-500 to-green-600",
    accentHex: "#4ade80",
  },
  {
    id: "double-points",
    name: "1.5x Bonus",
    description: "Adds +50% bonus meters to this throw on the scoreboard!",
    shortEffect: "1.5x Throw Score",
    cardBg: "from-amber-500 via-orange-500 to-yellow-600",
    borderColor: "border-yellow-200",
    badgeBg: "from-amber-500 to-orange-600",
    accentHex: "#fbbf24",
  },
];

/**
 * Random bonus chance (~45%) after answering a question correctly (when mud % > 0).
 * Returns one of the 4 throw power-ups or null.
 */
export function rollRandomThrowPowerUp(chance = 0.45): ThrowPowerUp | null {
  if (Math.random() > chance) return null;
  // Slightly reduce 1.5x Bonus frequency so scores stay tight and competitive
  const weighted: ThrowPowerUpId[] = [
    "power-throw",
    "power-throw",
    "wind-shield",
    "wind-shield",
    "lucky-breeze",
    "lucky-breeze",
    "double-points",
  ];
  const pickId = weighted[Math.floor(Math.random() * weighted.length)];
  return THROW_POWERUPS.find((p) => p.id === pickId) || THROW_POWERUPS[0];
}

/**
 * Rolls a balanced random mud shaping quality percentage from 0% to 100% (in 10% steps).
 * Keeps 0% (dog interception!) as a fun rare surprise (~7%, never twice in a row for the same team),
 * and gently narrows extreme streaks so every player stays competitive.
 */
export function rollMudQualityPercent(options?: {
  lastPercent?: number | null;
  deficitFromLeader?: number;
}): number {
  const lastPct = options?.lastPercent ?? null;
  const deficit = Math.max(0, options?.deficitFromLeader ?? 0);
  const r = Math.random();

  // Fun Dog Mode surprise (~11%, never twice in a row for the same team) — hit dog = 0.0 m, dodge dog = x2!
  if (lastPct !== 0 && r < 0.11) {
    return 0;
  }

  // Gentle comeback boost if trailing far behind the leader
  if (deficit >= 6) {
    const comebackPool = [50, 60, 70, 75, 80, 90, 100];
    return comebackPool[Math.floor(Math.random() * comebackPool.length)];
  }
  if (deficit >= 3) {
    const catchupPool = [25, 30, 40, 50, 60, 70, 75, 80, 90];
    return catchupPool[Math.floor(Math.random() * catchupPool.length)];
  }

  // Anti-streak: avoid back-to-back 90-100% jackpots for the same team
  if (lastPct !== null && lastPct >= 90) {
    const cooledPool = [20, 25, 30, 40, 50, 60, 70, 75, 80];
    return cooledPool[Math.floor(Math.random() * cooledPool.length)];
  }

  if (r < 0.30) {
    // Low incomplete percentage (10%, 20%, 25%, 30%)
    const lows = [10, 20, 25, 30];
    return lows[Math.floor(Math.random() * lows.length)];
  }
  if (r < 0.72) {
    // Core mid percentage (40%, 50%, 60%, 70%)
    const mids = [40, 50, 60, 70];
    return mids[Math.floor(Math.random() * mids.length)];
  }
  // High / perfect percentage (75%, 80%, 90%, 100%)
  const highs = [75, 80, 90, 100];
  return highs[Math.floor(Math.random() * highs.length)];
}

export type MudConsistencyTier = "raw" | "incomplete" | "half" | "formed" | "perfect";

/** Maps shaping % (0..100) to a consistent visual clay stage shared across shaping, holding, and throwing. */
export function getMudConsistencyTier(percent: number): MudConsistencyTier {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  if (p <= 0) return "raw";
  if (p <= 34) return "incomplete";
  if (p <= 64) return "half";
  if (p <= 89) return "formed";
  return "perfect";
}

export type ClayBreakPattern =
  | "unbroken"
  | "one-piece"
  | "two-pieces"
  | "three-pieces"
  | "scattered";

export interface ClayDropOutcome {
  height: number; // 1..10
  windSpeed: number; // km/h
  windDir: 1 | -1;
  mud: MudType;
  moldQuality: number; // 0..100
  /** Effective mud consistency used for throwing visuals (matches moldQuality, or 75 when dog was dodged) */
  effectiveMoldQuality?: number;
  /** True when Dog Mode (0% slot) was active for this throw (either hit for 0m or dodged for x2!) */
  dogEvent?: boolean;
  /** True when the village puppy gets hit by the falling mud (0.0 m, no mud pop!) */
  dogHit: boolean;
  /** True when Dog Mode was active and the player missed the puppy, winning a x2 double measurement! */
  dogDodged?: boolean;
  /** Puppy horizontal position (-1..1) when throw launched, used for continuous safe-dodge animation */
  dogStartPosX?: number;
  /** Puppy travel direction (-1 = left, 1 = right) when throw launched */
  dogWalkDir?: 1 | -1;
  /** Authentic Pháo Đất breakage pattern: unbroken (0 detached), 1, 2, 3, or scattered detached pieces */
  breakPattern: ClayBreakPattern;
  /** Number of detached/broken pieces (never included in measurement!) */
  detachedCount: number;
  driftAmount: number; // 0..1 lateral wind carry
  isStraight: boolean;
  /** Measured length of ONLY the single longest unbroken piece in meters (0.0 .. 10.0) */
  measuredMeters: number;
  /** Any special tile bonus meters added */
  bonusMeters: number;
  /** Active turn power-up applied to this throw (if won together with percentage) */
  activePowerUp: ThrowPowerUp | null;
  /** Score multiplier (1.5 when 1.5x Bonus is active, otherwise 1) */
  multiplier: 1 | 1.5 | 2;
  /** Total meters awarded to scoreboard (includes multiplier) */
  totalMetersAwarded: number;
  verdictTitle: string;
  verdictSubtitle: string;
  /** Visual ribbon straightness factor (1.0 = laser straight, 0.15 = heavily curled/snapped) */
  straightnessScore: number;
  /** Deterministic seed for repeatable organic curve & detached-piece rendering */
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
// 2. ACTION SPRITES (BUNDLED TRANSPARENT WEBP CUTOUTS)
// ==========================================
export const PHAO_DAT_SPRITES = {
  making: resolveBundledPhaoDatSprite("hero-making.webp"),
  lifting: resolveBundledPhaoDatSprite("hero-lifting.webp"),
  slamming: resolveBundledPhaoDatSprite("hero-slamming.webp"),
  girlChampion: resolveBundledPhaoDatSprite("girl-champion.webp"),
  judgeElder: resolveBundledPhaoDatSprite("judge-elder.webp"),
  dogWalk: resolveBundledPhaoDatSprite("dog-walk.webp"),
  dogHitMud: resolveBundledPhaoDatSprite("dog-hit-mud.webp"),
  dogWhimper: resolveBundledPhaoDatSprite("dog-whimper.webp"),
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
    maxMeters: 10.0,
    windResistance: 0.18,
    windStabilityLabel: "Low",
    moldSpeedLabel: "Fast",
    tagline:
      "Silky and stretchy! Can reach a legendary 10.0 m in calm air, but strong wind carries it off-line if thrown high.",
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
    name: "Village Festival Clay",
    vietnameseName: "Đất Pháo Làng",
    weightLabel: "Balanced",
    moldSpeed: 1.08,
    maxMeters: 10.0,
    windResistance: 0.36,
    windStabilityLabel: "Medium",
    moldSpeedLabel: "Steady",
    tagline:
      "Authentic village Pháo Đất river clay! Reaches up to 10.0 m with top shaping quality in calm air.",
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
    maxMeters: 8.5,
    windResistance: 0.87,
    windStabilityLabel: "High",
    moldSpeedLabel: "Slow",
    tagline:
      "Dense & heavy! Tops at 8.5 m, but slices straight down through strong gusts.",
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
  mud: MudType,
  activePowerUp?: ThrowPowerUp | null
): WindRiskPreview {
  const clampedH = Math.max(1, Math.min(10, Math.round(height)));
  const hFactor = clampedH / 10;
  const hasWindShield = activePowerUp?.id === "wind-shield";
  const hasLuckyBreeze = activePowerUp?.id === "lucky-breeze";

  // Wind Shield cuts wind interference by 75%; Lucky Breeze keeps wind calm & favorable
  const effectiveWind = hasWindShield
    ? windSpeed * 0.25
    : hasLuckyBreeze
    ? Math.min(windSpeed, 10)
    : windSpeed;

  const rawStress =
    (effectiveWind / 36) * Math.pow(hFactor, 1.55) * (1 - mud.windResistance * 0.72);
  const guaranteedCurve =
    !hasWindShield &&
    !hasLuckyBreeze &&
    ((effectiveWind >= 24 && clampedH >= 9) ||
      (effectiveWind >= 30 && clampedH >= 8) ||
      (effectiveWind >= 34 && clampedH >= 7));
  const stress = guaranteedCurve ? Math.max(rawStress, 0.56) : rawStress;
  const driftRatio = Math.min(1, Math.max(0, (stress - 0.14) / 0.44));

  if (stress >= 0.44) {
    return {
      level: "DANGER",
      label: "Too High! Wind Will Ruin Straight Line",
      subtext: "Strong wind at this height will curl and snap the mud!",
      colorClass: "bg-red-600 text-white border-red-900",
      driftRatio: Math.max(0.75, driftRatio),
    };
  }
  if (stress >= 0.30) {
    return {
      level: "RISKY",
      label: "Wind Sway Risk",
      subtext: "Gusts may bend the mud strip—lower your height for a cleaner line.",
      colorClass: "bg-orange-500 text-white border-orange-900",
      driftRatio,
    };
  }
  if (stress >= 0.18) {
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
    label: hasWindShield
      ? "Wind Shield Protected!"
      : hasLuckyBreeze
      ? "Lucky Breeze Favorable!"
      : "Straight Line Ready",
    subtext: "Clean vertical drop—ideal for a long, straight mud strip!",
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
  activePowerUp?: ThrowPowerUp | null;
  allowBonus?: boolean;
  /** Live horizontal position (-1..1) of the roaming puppy when THROW! was clicked */
  dogPosX?: number;
  /** Live travel direction (-1 = left, 1 = right) of the roaming puppy when THROW! was clicked */
  dogWalkDir?: 1 | -1;
}): ClayDropOutcome {
  const {
    height,
    windSpeed,
    windDir,
    mud,
    moldQuality,
    specialEvent,
    activePowerUp = null,
    allowBonus = true,
    dogPosX,
    dogWalkDir,
  } = params;
  const clampedHeight = Math.max(1, Math.min(10, Math.round(height)));
  const clampedQuality = Math.max(0, Math.min(100, Math.round(moldQuality)));

  // DOG MODE (0% roll): The village puppy is walking around the courtyard!
  // Depending on where the puppy trots when the mud drops, it might get hit (0.0 m!)
  // OR if the throw misses the puppy, the player scores a real throw with a x2 DOUBLE bonus!
  const isDogEvent = clampedQuality <= 0;
  let isDogDodged = false;
  const startDogX =
    typeof dogPosX === "number" && Number.isFinite(dogPosX)
      ? Math.max(-1, Math.min(1, dogPosX))
      : (Math.random() * 2 - 1) * 0.85;
  const startDogDir: 1 | -1 = dogWalkDir === -1 ? -1 : 1;

  if (isDogEvent) {
    // Predict puppy's position after the saucer's flight time (with edge bounce + playful wander jitter)
    const flightSec = 0.42 + clampedHeight * 0.045;
    const puppySpeed = 0.56;
    let simX = startDogX;
    let simDir: number = startDogDir;
    const steps = 12;
    const dt = flightSec / steps;
    for (let i = 0; i < steps; i++) {
      simX += simDir * puppySpeed * dt;
      if (simX > 1) {
        simX = 2 - simX;
        simDir = -1;
      } else if (simX < -1) {
        simX = -2 - simX;
        simDir = 1;
      }
    }
    const wanderJitter = (Math.random() - 0.5) * 0.28;
    const landingX = windDir * 0.2;
    const predictedDogX = Math.max(-1, Math.min(1, simX + wanderJitter));
    const hitTheDog = Math.abs(predictedDogX - landingX) <= 0.37;

    if (hitTheDog) {
      return {
        height: clampedHeight,
        windSpeed,
        windDir,
        mud,
        moldQuality: 0,
        effectiveMoldQuality: 0,
        dogEvent: true,
        dogHit: true,
        dogDodged: false,
        dogStartPosX: startDogX,
        dogWalkDir: startDogDir,
        breakPattern: "unbroken",
        detachedCount: 0,
        driftAmount: 0,
        isStraight: false,
        measuredMeters: 0,
        bonusMeters: 0,
        activePowerUp: null,
        multiplier: 1,
        totalMetersAwarded: 0,
        verdictTitle: "PUPPY GOT HIT!!",
        verdictSubtitle: "0.0 m — The puppy walked right under the mud! No mud popped out.",
        straightnessScore: 0,
        curveSeed: Math.random() * 100,
      };
    }

    // Missed the puppy! Award a full throw measurement with x2 DOUBLE score!
    isDogDodged = true;
  }

  const hFactor = clampedHeight / 10;
  // When Dog Mode misses the puppy, give the clay a strong live quality (60%..90%) so height & wind determine a real x2 score!
  const effectiveQuality = isDogDodged
    ? 60 + Math.floor(Math.random() * 4) * 10
    : clampedQuality;
  const qualityRatio = effectiveQuality / 100; // 0.10 .. 1.00

  const hasPowerThrow = activePowerUp?.id === "power-throw";
  const hasWindShield = activePowerUp?.id === "wind-shield";
  const hasLuckyBreeze = activePowerUp?.id === "lucky-breeze";
  const hasDoublePoints = activePowerUp?.id === "double-points";

  // Longest single measurement is strictly 10.0 m!
  // Smooth, balanced curve so low rolls stay competitive (~2.0-4.0 m), mid rolls shine (~4.5-7.2 m),
  // and top rolls with good height reach up to 10.0 m.
  const maxCap = 10.0;
  const heightReachFactor = 0.48 + 0.52 * Math.pow(hFactor, 0.85);
  const balancedQuality = 0.28 + 0.72 * Math.pow(qualityRatio, 0.72);
  const basePotentialRaw =
    1.1 + (mud.maxMeters - 1.1) * balancedQuality * heightReachFactor;
  const basePotential = hasPowerThrow
    ? basePotentialRaw * 1.14 + 0.4
    : hasLuckyBreeze
    ? basePotentialRaw + 0.55
    : basePotentialRaw;

  // Wind Shield cuts wind interference by 75%; Lucky Breeze keeps wind gentle & favorable
  const effectiveWind = hasWindShield
    ? windSpeed * 0.25
    : hasLuckyBreeze
    ? Math.min(windSpeed, 10)
    : windSpeed;

  const rawStress =
    (effectiveWind / 36) * Math.pow(hFactor, 1.55) * (1 - mud.windResistance * 0.72);
  const guaranteedCurve =
    !hasWindShield &&
    !hasLuckyBreeze &&
    ((effectiveWind >= 24 && clampedHeight >= 9) ||
      (effectiveWind >= 30 && clampedHeight >= 8) ||
      (effectiveWind >= 34 && clampedHeight >= 7));
  const windStress = guaranteedCurve ? Math.max(rawStress, 0.56) : rawStress;

  // Subtle natural organic variance (+/- 0.14 m)
  const organicJitter = (Math.random() - 0.5) * 0.28;

  let isStraight = true;
  let straightnessScore = 1.0;
  let driftAmount = Math.min(1, Math.max(0, windStress * 1.18));
  let measured = basePotential + organicJitter;

  if (clampedHeight <= 3 || hasWindShield || hasLuckyBreeze) {
    // Low drop OR protected by Wind Shield / Lucky Breeze -> stays straight!
    isStraight = true;
    straightnessScore = Math.max(0.94, 1 - windStress * 0.12);
    driftAmount = Math.min(0.14, windStress * 0.4);
    if (clampedHeight >= 9 && qualityRatio >= 0.9 && (hasWindShield || hasLuckyBreeze)) {
      measured = Math.max(measured, 9.0 + Math.random() * 1.0);
    }
  } else if (guaranteedCurve || windStress >= 0.44) {
    // Strong wind carries high mud off-axis (curled!), while retaining a fair balanced score floor
    isStraight = false;
    const excess = Math.min(1, Math.max(0.15, (windStress - 0.36) / 0.42));
    straightnessScore = Math.max(0.18, 0.48 - excess * 0.28);
    driftAmount = Math.min(1, 0.70 + excess * 0.30);
    measured = Math.max(
      1.8,
      Math.min(4.6, basePotential * (0.62 - excess * 0.10) + organicJitter)
    );
  } else if (windStress >= 0.30) {
    const wobble = (windStress - 0.30) / 0.14;
    isStraight = wobble < 0.48;
    straightnessScore = 0.85 - wobble * 0.35;
    driftAmount = 0.38 + wobble * 0.30;
    measured = isStraight
      ? basePotential * (0.90 - wobble * 0.14) + organicJitter
      : Math.max(2.0, basePotential * (0.68 - wobble * 0.12) + organicJitter);
  } else {
    isStraight = true;
    straightnessScore = Math.max(0.92, 1 - windStress * 0.24);
    driftAmount = Math.min(0.24, windStress * 0.75);
    if (clampedHeight === 10 && clampedQuality >= 90 && effectiveWind <= 14) {
      measured = Math.max(measured, (hasPowerThrow ? 9.5 : 9.0) + Math.random() * 1.0);
    }
  }

  // Determine authentic clay breakage pattern (unbroken vs 1, 2, 3, or scattered detached pieces).
  // Real Pháo Đất rule: ONLY the single longest unbroken portion is ever measured — detached pieces never count!
  const breakRoll = Math.random();
  let breakPattern: ClayBreakPattern = "unbroken";
  let detachedCount = 0;

  if (!isStraight) {
    // Wind-whipped / curled impacts almost always tear off 1 to scattered broken pieces
    if (breakRoll < 0.14) {
      breakPattern = "one-piece";
      detachedCount = 1;
    } else if (breakRoll < 0.38) {
      breakPattern = "two-pieces";
      detachedCount = 2;
    } else if (breakRoll < 0.68) {
      breakPattern = "three-pieces";
      detachedCount = 3;
    } else {
      breakPattern = "scattered";
      detachedCount = 4 + Math.floor(Math.random() * 3); // 4..6 scattered pieces
    }
  } else if (clampedQuality >= 80 && effectiveWind <= 16) {
    // Well-shaped calm throws have the best chance to stay 1 unbroken piece, while still varying naturally
    if (breakRoll < 0.36) {
      breakPattern = "unbroken";
      detachedCount = 0;
    } else if (breakRoll < 0.62) {
      breakPattern = "one-piece";
      detachedCount = 1;
    } else if (breakRoll < 0.80) {
      breakPattern = "two-pieces";
      detachedCount = 2;
    } else if (breakRoll < 0.91) {
      breakPattern = "three-pieces";
      detachedCount = 3;
    } else {
      breakPattern = "scattered";
      detachedCount = 4 + Math.floor(Math.random() * 3);
    }
  } else {
    // Typical throws frequently snap off 1, 2, 3, or scattered pieces so only the longest unbroken piece counts!
    if (breakRoll < 0.16) {
      breakPattern = "unbroken";
      detachedCount = 0;
    } else if (breakRoll < 0.40) {
      breakPattern = "one-piece";
      detachedCount = 1;
    } else if (breakRoll < 0.62) {
      breakPattern = "two-pieces";
      detachedCount = 2;
    } else if (breakRoll < 0.82) {
      breakPattern = "three-pieces";
      detachedCount = 3;
    } else {
      breakPattern = "scattered";
      detachedCount = 4 + Math.floor(Math.random() * 3);
    }
  }

  // Because detached pieces are NEVER included, breaking into more fragments trims the unbroken measured length slightly
  if (breakPattern === "two-pieces") {
    measured *= 0.92;
  } else if (breakPattern === "three-pieces") {
    measured *= 0.85;
  } else if (breakPattern === "scattered") {
    measured *= 0.78;
  }

  measured = Math.round(Math.max(1.2, Math.min(maxCap, measured)) * 10) / 10;

  const bonusMeters =
    allowBonus && specialEvent && specialEvent.bonusMeters > 0
      ? specialEvent.bonusMeters
      : 0;

  const multiplier: 1 | 1.5 | 2 = isDogDodged ? 2 : hasDoublePoints ? 1.5 : 1;
  const totalMetersAwarded = Math.round((measured + bonusMeters) * multiplier * 10) / 10;

  let verdictTitle = "GOOD CLAY LINE!";
  let verdictSubtitle = "Clean drop with a steady straight mud strip.";

  if (isDogDodged) {
    verdictTitle = "MISSED THE PUPPY! ×2!!";
    verdictSubtitle = `Puppy stayed safe! ${formatMeters(measured)} doubled into +${formatMeters(totalMetersAwarded)}!`;
  } else if (!isStraight) {
    verdictTitle = "WIND CURLED THE MUD!";
    verdictSubtitle = `Strong ${windSpeed} km/h wind bent the mud at Height ${clampedHeight}/10.`;
  } else if (hasDoublePoints) {
    verdictTitle = "1.5x BONUS BOOST!!";
    verdictSubtitle = `1.5x Bonus boosted ${formatMeters(measured)} into +${formatMeters(totalMetersAwarded)}!`;
  } else if (hasPowerThrow) {
    verdictTitle = "POWER THROW BLAST!!";
    verdictSubtitle = `Power Throw blasted the clay straight to ${formatMeters(measured)}!`;
  } else if (hasWindShield) {
    verdictTitle = "WIND SHIELD STRAIGHT LINE!";
    verdictSubtitle = `Wind Shield kept the throw straight for ${formatMeters(measured)}!`;
  } else if (hasLuckyBreeze) {
    verdictTitle = "LUCKY BREEZE STREAK!";
    verdictSubtitle = `Lucky Breeze carried the clay cleanly to ${formatMeters(measured)}!`;
  } else if (measured >= 9.4) {
    verdictTitle = "10-METER FESTIVAL LEGEND!!";
    verdictSubtitle = "Incredible straight-line slam right across the courtyard!";
  } else if (measured >= 7.5) {
    verdictTitle = "MASTER STRAIGHT LINE!";
    verdictSubtitle = "Superb flat landing! The clay stretched far and straight.";
  } else if (measured >= 4.8) {
    verdictTitle = "STRONG STRAIGHT STREAK!";
    verdictSubtitle = "Great height matched to the wind—clean straight mud side!";
  } else if (measured >= 2.5) {
    verdictTitle = "STEADY SAFE DROP!";
    verdictSubtitle = "Controlled throw kept the exploded mud straight on the bricks.";
  } else {
    verdictTitle = "SHORT SAFE DROP!";
    verdictSubtitle = "Low shaping % or height kept the mud strip compact.";
  }

  return {
    height: clampedHeight,
    windSpeed,
    windDir,
    mud,
    moldQuality: clampedQuality,
    effectiveMoldQuality: effectiveQuality,
    dogEvent: isDogEvent,
    dogHit: false,
    dogDodged: isDogDodged,
    dogStartPosX: isDogEvent ? startDogX : undefined,
    dogWalkDir: isDogEvent ? startDogDir : undefined,
    breakPattern,
    detachedCount,
    driftAmount,
    isStraight,
    measuredMeters: measured,
    bonusMeters,
    activePowerUp,
    multiplier,
    totalMetersAwarded,
    verdictTitle,
    verdictSubtitle,
    straightnessScore,
    curveSeed: Math.random() * 100,
  };
}

// ==========================================
// 3. MATCHING PHÁO ĐẤT VILLAGE FESTIVAL ROSTER (6 CHAMPIONS)
// ==========================================
function buildCharacterPoseImgs(slug: string, fallback: string): string[] {
  return Array.from({ length: 10 }, (_, idx) =>
    resolveBundledPhaoDatSprite(`poses/${slug}/pose-${idx + 1}.webp`, fallback)
  );
}

export const PHAO_DAT_CHARACTERS: PhaoDatCharacterOption[] = [
  {
    id: 1,
    key: "minh_dragon",
    name: "Minh",
    subtitle: "Red Dragon",
    badge: "VILLAGE HERO",
    color: "#ef4444",
    accent: "#b91c1c",
    swatches: ["#ef4444", "#facc15", "#1e293b", "#7c2d12"],
    avatarImg: charMinhImg,
    patImg: resolveBundledPhaoDatSprite("pat-minh.webp", charMinhImg),
    patCharImg: resolveBundledPhaoDatSprite("pat-minh-char.webp", charMinhImg),
    patMudImg: resolveBundledPhaoDatSprite("pat-minh-mud.webp", ""),
    patAspectRatio: 539 / 600,
    actionImg: resolveBundledPhaoDatSprite("action-minh.webp", charMinhImg),
    poseImgs: buildCharacterPoseImgs("minh", charMinhImg),
  },
  {
    id: 2,
    key: "nam_tiger",
    name: "Nam",
    subtitle: "Jade Tiger",
    badge: "VILLAGE HERO",
    color: "#10b981",
    accent: "#047857",
    swatches: ["#10b981", "#facc15", "#1e293b", "#065f46"],
    avatarImg: charNamImg,
    patImg: resolveBundledPhaoDatSprite("pat-nam.webp", charNamImg),
    patCharImg: resolveBundledPhaoDatSprite("pat-nam-char.webp", charNamImg),
    patMudImg: resolveBundledPhaoDatSprite("pat-nam-mud.webp", ""),
    patAspectRatio: 539 / 600,
    actionImg: resolveBundledPhaoDatSprite("action-nam.webp", charNamImg),
    poseImgs: buildCharacterPoseImgs("nam", charNamImg),
  },
  {
    id: 3,
    key: "linh_phoenix",
    name: "Linh",
    subtitle: "Golden Phoenix",
    badge: "VILLAGE HERO",
    color: "#2563eb",
    accent: "#1d4ed8",
    swatches: ["#38bdf8", "#2563eb", "#facc15", "#1e293b"],
    avatarImg: charLinhImg,
    patImg: resolveBundledPhaoDatSprite("pat-linh.webp", charLinhImg),
    patCharImg: resolveBundledPhaoDatSprite("pat-linh-char.webp", charLinhImg),
    patMudImg: resolveBundledPhaoDatSprite("pat-linh-mud.webp", ""),
    patAspectRatio: 526 / 600,
    actionImg: resolveBundledPhaoDatSprite("action-linh.webp", charLinhImg),
    poseImgs: buildCharacterPoseImgs("linh", charLinhImg),
  },
  {
    id: 4,
    key: "hoa_lotus",
    name: "Hoa",
    subtitle: "Pink Lotus",
    badge: "VILLAGE HERO",
    color: "#ec4899",
    accent: "#be185d",
    swatches: ["#f472b6", "#db2777", "#fde047", "#ffffff"],
    avatarImg: charHoaImg,
    patImg: resolveBundledPhaoDatSprite("pat-hoa.webp", charHoaImg),
    patCharImg: resolveBundledPhaoDatSprite("pat-hoa-char.webp", charHoaImg),
    patMudImg: resolveBundledPhaoDatSprite("pat-hoa-mud.webp", ""),
    patAspectRatio: 520 / 600,
    actionImg: resolveBundledPhaoDatSprite("action-hoa.webp", charHoaImg),
    poseImgs: buildCharacterPoseImgs("hoa", charHoaImg),
  },
  {
    id: 5,
    key: "tuan_carp",
    name: "Tuấn",
    subtitle: "Thunder Carp",
    badge: "VILLAGE HERO",
    color: "#eab308",
    accent: "#a16207",
    swatches: ["#facc15", "#ca8a04", "#fef08a", "#1e293b"],
    avatarImg: charTuanImg,
    patImg: resolveBundledPhaoDatSprite("pat-tuan.webp", charTuanImg),
    patCharImg: resolveBundledPhaoDatSprite("pat-tuan-char.webp", charTuanImg),
    patMudImg: resolveBundledPhaoDatSprite("pat-tuan-mud.webp", ""),
    patAspectRatio: 540 / 584,
    actionImg: resolveBundledPhaoDatSprite("action-tuan.webp", charTuanImg),
    poseImgs: buildCharacterPoseImgs("tuan", charTuanImg),
  },
  {
    id: 6,
    key: "binh_crane",
    name: "Bình",
    subtitle: "Purple Crane",
    badge: "VILLAGE HERO",
    color: "#9333ea",
    accent: "#7e22ce",
    swatches: ["#a855f7", "#7e22ce", "#facc15", "#ffffff"],
    avatarImg: charBinhImg,
    patImg: resolveBundledPhaoDatSprite("pat-binh.webp", charBinhImg),
    patCharImg: resolveBundledPhaoDatSprite("pat-binh-char.webp", charBinhImg),
    patMudImg: resolveBundledPhaoDatSprite("pat-binh-mud.webp", ""),
    patAspectRatio: 540 / 597,
    actionImg: resolveBundledPhaoDatSprite("action-binh.webp", charBinhImg),
    poseImgs: buildCharacterPoseImgs("binh", charBinhImg),
  },
];

export function getPhaoDatCharacter(avatarId?: number): PhaoDatCharacterOption {
  const safeId = ((Math.max(1, avatarId || 1) - 1) % PHAO_DAT_CHARACTERS.length) + 1;
  return PHAO_DAT_CHARACTERS[safeId - 1] || PHAO_DAT_CHARACTERS[0];
}

export function getCharacterThrowPoseImg(
  character: PhaoDatCharacterOption,
  heightLevel: number
): string {
  const idx = Math.max(0, Math.min(9, Math.round(heightLevel) - 1));
  return character.poseImgs?.[idx] || character.actionImg || character.avatarImg;
}

// Deduplicated session-level sprite preloader & decoder so courtyard,
// 1-to-10 throw poses, dog mode, and judge sprites are hot before gameplay starts.
const PRELOADED_PHAO_DAT_URLS = new Set<string>();

export function preloadPhaoDatSpriteUrls(urls: Array<string | undefined | null>): void {
  if (typeof window === "undefined") return;
  for (const url of urls) {
    if (!url || PRELOADED_PHAO_DAT_URLS.has(url)) continue;
    PRELOADED_PHAO_DAT_URLS.add(url);
    const img = new window.Image();
    img.decoding = "async";
    img.src = url;
    if (typeof img.decode === "function") {
      img.decode().catch(() => {
        // Ignore decode rejection (e.g. offscreen abort); renderer still has live fallback
      });
    }
  }
}

export function preloadPhaoDatCharacterSprites(
  character: PhaoDatCharacterOption,
  includePoses = true
): void {
  preloadPhaoDatSpriteUrls([
    character.avatarImg,
    character.patCharImg,
    character.patMudImg,
    character.patImg,
    character.actionImg,
  ]);
  if (includePoses && character.poseImgs?.length) {
    preloadPhaoDatSpriteUrls(character.poseImgs);
  }
}

export function preloadPhaoDatRoster(
  avatarIds: number[],
  options?: { includePoses?: boolean; includeShared?: boolean }
): void {
  const includePoses = options?.includePoses ?? true;
  const includeShared = options?.includeShared ?? true;
  const seenCharIds = new Set<number>();
  const chars: PhaoDatCharacterOption[] = [];

  for (const rawId of avatarIds) {
    const ch = getPhaoDatCharacter(rawId);
    if (!seenCharIds.has(ch.id)) {
      seenCharIds.add(ch.id);
      chars.push(ch);
    }
  }

  // Priority 1: Courtyard patting character + mud layers + avatars + shared dog/judge sprites
  const primaryUrls: string[] = [];
  for (const ch of chars) {
    primaryUrls.push(ch.avatarImg, ch.patCharImg, ch.patMudImg, ch.patImg, ch.actionImg);
  }
  if (includeShared) {
    primaryUrls.push(
      PHAO_DAT_SPRITES.dogWalk,
      PHAO_DAT_SPRITES.dogHitMud,
      PHAO_DAT_SPRITES.dogWhimper,
      PHAO_DAT_SPRITES.judgeElder
    );
  }
  preloadPhaoDatSpriteUrls(primaryUrls);

  // Priority 2: All 1..10 height throw poses for the selected teams
  if (includePoses) {
    const poseUrls: string[] = [];
    for (const ch of chars) {
      if (ch.poseImgs?.length) poseUrls.push(...ch.poseImgs);
    }
    preloadPhaoDatSpriteUrls(poseUrls);
  }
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

  /** Crisp tactile bamboo pop + chime for selections */
  playSelect() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.085);
    gain.gain.setValueAtTime(this.volume * 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    // Subtle crisp wood click overtone
    const click = ctx.createOscillator();
    const cGain = ctx.createGain();
    click.type = "sine";
    click.frequency.setValueAtTime(1180, now);
    click.frequency.exponentialRampToValueAtTime(620, now + 0.04);
    cGain.gain.setValueAtTime(this.volume * 0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    click.connect(cGain);
    cGain.connect(ctx.destination);
    click.start(now);
    click.stop(now + 0.05);
  }

  /** Soft wooden tick on hover */
  playHover() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.03);
    gain.gain.setValueAtTime(this.volume * 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Rich clay knock + rising sparkle when picking a numbered mud tile */
  playTilePick() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(220, now);
    thump.frequency.exponentialRampToValueAtTime(78, now + 0.11);
    tGain.gain.setValueAtTime(this.volume * 0.55, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thump.connect(tGain);
    tGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.13);

    [523.25, 783.99].forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(this.volume * 0.34, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  /** Musical rising marimba pitch when selecting throw height 1 to 10 */
  playHeightTick(level = 5) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 987.77];
    const freq = scale[Math.max(0, Math.min(9, Math.round(level) - 1))];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.06, now + 0.08);
    gain.gain.setValueAtTime(this.volume * 0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Wet clay side-rim peeling off the mud body on the ground */
  playMudPeel() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.42;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + duration);
    filter.Q.value = 2.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.volume * 0.44, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  /** Sparkling festival arpeggio when revealing a bonus power-up tile */
  playPowerUpReveal() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(this.volume * 0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Final countdown tick for question timer */
  playTimerTick(urgent = false) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(urgent ? 940 : 680, now);
    gain.gain.setValueAtTime(this.volume * (urgent ? 0.16 : 0.09), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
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

  /** Playful happy double puppy yip when the dog walks onto the courtyard (0% roll) */
  playDogBark() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    [0, 0.16].forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(idx === 0 ? 520 : 580, t);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 840 : 920, t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.11);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(this.volume * 0.45, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  /** Comedic mud splat + cartoon puppy yelp when the falling mud lands on the dog (0% roll) */
  playDogBonkYelp() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Heavy cartoon wet-mud SPLAT/BONK thump
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = "sine";
    thump.frequency.setValueAtTime(210, now);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.19);
    tGain.gain.setValueAtTime(this.volume * 0.85, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thump.connect(tGain);
    tGain.connect(ctx.destination);
    thump.start(now);
    thump.stop(now + 0.24);

    // 2. Wet mud splat burst
    const len = Math.floor(ctx.sampleRate * 0.15);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.045));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(720, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(this.volume * 0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // 3. Cute cartoon startled puppy yelp ("Arf-whine!")
    const yelpStart = now + 0.06;
    const yelp = ctx.createOscillator();
    const yGain = ctx.createGain();
    yelp.type = "sawtooth";
    const yFilter = ctx.createBiquadFilter();
    yFilter.type = "lowpass";
    yFilter.frequency.setValueAtTime(1400, yelpStart);
    yelp.frequency.setValueAtTime(860, yelpStart);
    yelp.frequency.exponentialRampToValueAtTime(1120, yelpStart + 0.05);
    yelp.frequency.exponentialRampToValueAtTime(360, yelpStart + 0.34);
    yGain.gain.setValueAtTime(0.001, yelpStart);
    yGain.gain.linearRampToValueAtTime(this.volume * 0.34, yelpStart + 0.025);
    yGain.gain.exponentialRampToValueAtTime(0.001, yelpStart + 0.36);
    yelp.connect(yFilter);
    yFilter.connect(yGain);
    yGain.connect(ctx.destination);
    yelp.start(yelpStart);
    yelp.stop(yelpStart + 0.38);
  }

  /** Festival gong + chime when Judge certifies a 7.5m+ straight line record */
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

  // ==========================================
  // LIVELY MULTI-SECTION VIETNAMESE VILLAGE FESTIVAL SOUNDTRACK
  // (4 Distinct Musical Sections: Đàn Tranh Zither + Sáo Trúc Bamboo Flute +
  //  Đàn T'rưng Xylophone Sparkles + Syncopated Trống Hội Drums & Phách Clappers)
  // ==========================================
  public musicEnabled = true;
  private musicInterval: number | null = null;
  private musicStep = 0;

  startFestivalMusic() {
    if (typeof window === "undefined") return;
    if (this.musicInterval !== null) return;

    // Pentatonic frequencies (C major / A minor Vietnamese festival palette)
    const _ = 0;
    const C4 = 261.63, D4 = 293.66, E4 = 329.63, F4 = 349.23, G4 = 392.0, A4 = 440.0;
    const C5 = 523.25, D5 = 587.33, E5 = 659.25, G5 = 783.99, A5 = 880.0;
    const C6 = 1046.5, D6 = 1174.66, E6 = 1318.51;

    // 4 distinct 32-step sections = 128 steps (~23.5 seconds before even repeating, plus cycle ornaments!)
    // Section A: Bright Bouncy Courtyard Zither (C -> G -> Am -> G)
    const secAMelody = [
      C5, E5, G5, _, A5, G5, E5, D5,
      E5, G5, A5, C6, A5, _, G5, _,
      A5, G5, E5, G5, D5, E5, C5, D5,
      E5, _, G5, E5, D5, _, C5, _,
    ];
    // Section B: Soaring Playful Bamboo Flute Dance (F/Dm -> C -> G -> C)
    const secBMelody = [
      G5, A5, C6, _, D6, C6, A5, G5,
      E6, _, D6, C6, A5, G5, E5, _,
      D5, E5, G5, A5, C6, _, A5, G5,
      E5, G5, A5, G5, E5, D5, C5, _,
    ];
    // Section C: Energetic Festival Drum & Xylophone Call-and-Response (Am -> F -> G -> E/G)
    const secCMelody = [
      A5, _, E5, A5, C6, _, A5, G5,
      E5, G5, A5, _, G5, E5, D5, _,
      C5, D5, E5, G5, A5, G5, C6, _,
      D6, C6, A5, G5, A5, _, G5, _,
    ];
    // Section D: Jubilant Lantern Celebration Run (C -> Am -> F -> G -> C)
    const secDMelody = [
      C6, _, A5, G5, E5, G5, A5, C6,
      D6, E6, D6, C6, A5, _, G5, E5,
      G5, A5, C6, A5, G5, E5, D5, E5,
      G5, _, A5, C6, D6, _, C6, _,
    ];

    const fullMelody = [...secAMelody, ...secBMelody, ...secCMelody, ...secDMelody];

    // Complementary lively bass groove across all 4 sections
    const fullBass = [
      // Section A
      C4, _, G4 * 0.5, _, A4 * 0.5, _, G4 * 0.5, _,
      C4, _, E4, _, G4 * 0.5, _, G4 * 0.5, _,
      A4 * 0.5, _, E4, _, D4, _, G4 * 0.5, _,
      C4, _, G4 * 0.5, _, C4, _, G4 * 0.5, _,
      // Section B
      F4 * 0.5, _, C4, _, G4 * 0.5, _, D4, _,
      C4, _, G4 * 0.5, _, A4 * 0.5, _, E4, _,
      D4, _, A4 * 0.5, _, F4 * 0.5, _, C4, _,
      G4 * 0.5, _, D4, _, C4, _, G4 * 0.5, _,
      // Section C
      A4 * 0.5, _, E4, _, A4 * 0.5, _, G4 * 0.5, _,
      F4 * 0.5, _, C4, _, G4 * 0.5, _, D4, _,
      C4, _, E4, _, A4 * 0.5, _, C4, _,
      D4, _, G4 * 0.5, _, G4 * 0.5, _, D4, _,
      // Section D
      C4, _, G4 * 0.5, _, A4 * 0.5, _, E4, _,
      F4 * 0.5, _, C4, _, G4 * 0.5, _, D4, _,
      E4, _, A4 * 0.5, _, D4, _, G4 * 0.5, _,
      C4, _, G4 * 0.5, _, C4, _, _, _,
    ];

    const playBeat = () => {
      if (this.muted || !this.musicEnabled || this.volume <= 0.01) return;
      const ctx = this.ensureCtx();
      if (!ctx || ctx.state !== "running") return;

      const now = ctx.currentTime;
      const totalSteps = fullMelody.length;
      const step = this.musicStep % totalSteps;
      const section = Math.floor(step / 32); // 0=A, 1=B, 2=C, 3=D
      const cycle = Math.floor(this.musicStep / totalSteps);
      const localBeat = step % 8;
      this.musicStep += 1;

      const bgVol = Math.min(0.24, this.volume * 0.22);

      // 1. Primary Lead Voice (switches color by section: Plucked Zither / Bamboo Flute / Xylophone!)
      let freq = fullMelody[step];
      if (freq > 0) {
        // Subtle octave sparkle on alternating cycles so repeats feel fresh and alive
        if (cycle % 2 === 1 && section === 3 && step % 4 === 0 && freq <= A5) {
          freq *= 2;
        }

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        if (section === 1) {
          // Singing Sáo Trúc bamboo flute with airy swell
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.linearRampToValueAtTime(freq * 1.006, now + 0.14);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(bgVol * 0.58, now + 0.032);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
        } else if (section === 2) {
          // Crisp bouncy Đàn T'rưng bamboo xylophone
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(bgVol * 0.68, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
        } else {
          // Bright plucked Đàn Tranh zither
          osc.type = "triangle";
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(bgVol * 0.62, now + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.31);
        }
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);

        // Sparkling fifth/octave shimmer on celebratory accents
        if (localBeat === 0 || (section === 3 && localBeat === 4)) {
          const harm = ctx.createOscillator();
          const hGain = ctx.createGain();
          harm.type = "sine";
          harm.frequency.setValueAtTime(freq * (section === 1 ? 1.5 : 2), now);
          hGain.gain.setValueAtTime(bgVol * 0.14, now);
          hGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.2);
          harm.connect(hGain);
          hGain.connect(ctx.destination);
          harm.start(now);
          harm.stop(now + 0.22);
        }
      }

      // 2. Bouncy Warm Bass / Chord Root
      const bassFreq = fullBass[step];
      if (bassFreq > 0) {
        const bOsc = ctx.createOscillator();
        const bGain = ctx.createGain();
        bOsc.type = "sine";
        bOsc.frequency.setValueAtTime(bassFreq, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(bgVol * 0.42, now + 0.02);
        bGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
        bOsc.connect(bGain);
        bGain.connect(ctx.destination);
        bOsc.start(now);
        bOsc.stop(now + 0.36);
      }

      // 3. Lively Syncopated Trống Hội Festival Drum Groove (changes rhythm per section!)
      const isKick =
        localBeat === 0 ||
        localBeat === 4 ||
        (section >= 2 && localBeat === 6);
      const isRimTap =
        localBeat === 2 ||
        localBeat === 5 ||
        (section === 2 && localBeat === 7) ||
        (section === 3 && (localBeat === 3 || localBeat === 7));

      if (isKick) {
        const drum = ctx.createOscillator();
        const dGain = ctx.createGain();
        drum.type = "sine";
        const downbeat = localBeat === 0;
        drum.frequency.setValueAtTime(downbeat ? 148 : 120, now);
        drum.frequency.exponentialRampToValueAtTime(downbeat ? 56 : 64, now + 0.085);
        dGain.gain.setValueAtTime(bgVol * (downbeat ? 0.56 : 0.36), now);
        dGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
        drum.connect(dGain);
        dGain.connect(ctx.destination);
        drum.start(now);
        drum.stop(now + 0.11);
      }

      // Crisp wooden Phách bamboo clapper on upbeat syncopations
      if (isRimTap) {
        const wood = ctx.createOscillator();
        const wGain = ctx.createGain();
        wood.type = "triangle";
        wood.frequency.setValueAtTime(localBeat === 7 ? 1180 : 940, now);
        wood.frequency.exponentialRampToValueAtTime(480, now + 0.032);
        wGain.gain.setValueAtTime(bgVol * 0.22, now);
        wGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.038);
        wood.connect(wGain);
        wGain.connect(ctx.destination);
        wood.start(now);
        wood.stop(now + 0.045);
      }
    };

    // Lively, upbeat 165 BPM eighth-note festival groove (182ms per step)
    playBeat();
    this.musicInterval = window.setInterval(playBeat, 182);
  }

  stopFestivalMusic() {
    if (this.musicInterval !== null && typeof window !== "undefined") {
      window.clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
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
  { id: "STEAL_METERS", icon: "🦝", title: "STEAL 0.8 m!", desc: "Pick another team and claim 0.8 m from their total!", color: "from-rose-500 to-red-700", needsTarget: true },
  { id: "SWAP_METERS", icon: "🔄", title: "SWAP TOTAL METERS!", desc: "Pick another team and SWAP your total measured meters!", color: "from-purple-500 to-indigo-700", needsTarget: true },
  { id: "LOSE_METERS", icon: "💨", title: "GUSTY CLAY SPLAT!", desc: "A sudden gust collapsed your clay pile! Lose 0.5 m!", color: "from-slate-600 to-slate-800", needsTarget: false },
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

