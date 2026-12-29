import React from "react";
import nemConEnvBg from "../../assets/images/nem_con_environment_bg_1798563762464.jpg";
import nemConCardCover from "../../assets/images/nem_con_card_cover_1798563762788.jpg";

// ============================================================================
// NÉM CÒN – THE ULTIMATE THROWING CHALLENGE
// Data Models, Vietnamese Ethnic Roster, Deterministic Physics, Wind & Audio
// ============================================================================

export const NEM_CON_ASSETS = {
  environmentBg: nemConEnvBg,
  cardCover: nemConCardCover,
  charThai: "/images/nemcon/char-thai.png",
  charHmong: "/images/nemcon/char-hmong.png",
  charTay: "/images/nemcon/char-tay.png",
  charDao: "/images/nemcon/char-dao.png",
};

export type NemConDifficulty = "Easy" | "Medium" | "Hard";

export type NemConPhase =
  | "LOBBY"
  | "QUESTION"
  | "ANSWER_CHECK"
  | "POWER_GENERATION"
  | "ANGLE_SELECTION"
  | "THROWING"
  | "RESULT"
  | "SCORE_UPDATE"
  | "NEXT_TURN"
  | "GAME_COMPLETE";

export interface NemConQuestion {
  id: number | string;
  question: string;
  options: string[];
  correctAnswer: string;
  difficulty?: NemConDifficulty;
  category?: string;
  image?: string;
}

export interface NemConGameData {
  id?: string;
  title: string;
  topic: string;
  classLevel: string;
  folderId?: string | null;
  questions: NemConQuestion[];
}

export type EthnicGroupId = "thai" | "hmong" | "tay" | "dao" | "muong" | "nung";

export interface NemConEthnicCharacter {
  id: number;
  ethnicId: EthnicGroupId;
  name: string;
  ethnicGroup: string;
  ethnicGroupEn: string;
  region: string;
  costumeNote: string;
  subtitle: string;
  badge: string;
  gender: "male" | "female";
  avatarImg?: string;
  swatches: [string, string, string];
  /** Palette used by the articulated angle-reactive throwing rig on stage */
  rigPalette: {
    skin: string;
    hair: string;
    tunic: string;
    tunicDark: string;
    trimPrimary: string;
    trimSecondary: string;
    sash: string;
    headwear: string;
    headwearAccent: string;
    pantsOrSkirt: string;
    isSkirt: boolean;
    hasSilverTorque?: boolean;
    hasButterflyClasps?: boolean;
    hasRedWoolCollar?: boolean;
    hasTasselHeadscarf?: boolean;
    hasWhiteYem?: boolean;
  };
}

export interface NemConTeam {
  id: number;
  name: string;
  avatarId: number;
  colorTheme: "crimson" | "jade";
  totem: "dragon" | "tiger";
  score: number;
  successfulThrows: number;
  perfectAngles: number;
  currentStreak: number;
  bestStreak: number;
  questionsAnswered: number;
  questionsCorrect: number;
}

export interface WindCondition {
  /** Signed wind speed in m/s: negative = LEFT, positive = RIGHT */
  speedMs: number;
  direction: "LEFT" | "RIGHT" | "CALM";
  label: "Calm" | "Light Breeze" | "Steady Wind" | "Brisk Gust";
}

export type ThrowOutcomeKind = "SUCCESS" | "NEAR_MISS" | "MISS";
export type ThrowAccuracyGrade = "PERFECT" | "EXCELLENT" | "GOOD" | "WEAK" | "MISS";

export interface TrajectoryPoint {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface ThrowSimulationResult {
  throwId: string;
  power: number;
  selectedAngle: number;
  idealAngle: number;
  angleDiff: number;
  wind: WindCondition;
  outcome: ThrowOutcomeKind;
  grade: ThrowAccuracyGrade;
  points: TrajectoryPoint[];
  /** Time (seconds) when the ball reaches the ring plane x = RING_X */
  ringCrossTime: number | null;
  /** Signed vertical offset (px) from ring center at ringCrossTime */
  ringOffsetY: number;
  /** Total flight duration (seconds) */
  flightDuration: number;
  /** Closest distance (px) to the ring center along the trajectory */
  minDistToRing: number;
}

export interface NemConSettings {
  totalRounds: number; // Rounds per game (each round = 1 turn per team, or total turns = totalRounds * 2)
  difficulty: NemConDifficulty;
  questionTimerSeconds: number; // 0 = disabled
  windEnabled: boolean;
  perfectAngleBonus: number;
  streak3Bonus: number;
  streak5Bonus: number;
  nearMissPoints: number;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  volume: number;
}

export const DEFAULT_NEM_CON_SETTINGS: NemConSettings = {
  totalRounds: 6,
  difficulty: "Medium",
  questionTimerSeconds: 0,
  windEnabled: true,
  perfectAngleBonus: 2,
  streak3Bonus: 3,
  streak5Bonus: 5,
  nearMissPoints: 0,
  sfxEnabled: true,
  musicEnabled: false,
  volume: 0.75,
};

// ============================================================================
// AUTHENTIC VIETNAMESE ETHNIC GROUP CHARACTERS (Traditional Names & Costumes)
// ============================================================================

export const NEM_CON_CHARACTERS: NemConEthnicCharacter[] = [
  {
    id: 1,
    ethnicId: "thai",
    name: "Lò Văn Hùng",
    ethnicGroup: "Dân tộc Thái Đen",
    ethnicGroupEn: "Black Thai",
    region: "Điện Biên · Sơn La",
    costumeNote: "Indigo jacket with silver butterfly clasps (hàng cúc bướm bạc), red brocade trim & headband",
    subtitle: "Thái Đen · Indigo Tunic & Silver Clasps",
    badge: "Thái Đen",
    gender: "male",
    avatarImg: NEM_CON_ASSETS.charThai,
    swatches: ["#1E2952", "#DC2626", "#F59E0B"],
    rigPalette: {
      skin: "#F4B98B",
      hair: "#2A1B14",
      tunic: "#1F2B56",
      tunicDark: "#141D3D",
      trimPrimary: "#DC2626",
      trimSecondary: "#FBBF24",
      sash: "#DC2626",
      headwear: "#DC2626",
      headwearAccent: "#FBBF24",
      pantsOrSkirt: "#1A2242",
      isSkirt: false,
      hasButterflyClasps: true,
    },
  },
  {
    id: 2,
    ethnicId: "hmong",
    name: "Vàng Thị Mai",
    ethnicGroup: "Dân tộc H'Mông Hoa",
    ethnicGroupEn: "Flower Hmong",
    region: "Lào Cai · Hà Giang",
    costumeNote: "Embroidered pleated váy xòe thổ cẩm skirt, silver neck rings (vòng bạc) & patterned headscarf",
    subtitle: "H'Mông Hoa · Brocade Skirt & Silver Torque",
    badge: "H'Mông Hoa",
    gender: "female",
    avatarImg: NEM_CON_ASSETS.charHmong,
    swatches: ["#DB2777", "#1E3A8A", "#FACC15"],
    rigPalette: {
      skin: "#F8C8A0",
      hair: "#241612",
      tunic: "#222E63",
      tunicDark: "#161E45",
      trimPrimary: "#EC4899",
      trimSecondary: "#FACC15",
      sash: "#E11D48",
      headwear: "#EC4899",
      headwearAccent: "#22C55E",
      pantsOrSkirt: "#6D1D5D",
      isSkirt: true,
      hasSilverTorque: true,
    },
  },
  {
    id: 3,
    ethnicId: "tay",
    name: "Nông Văn Dũng",
    ethnicGroup: "Dân tộc Tày",
    ethnicGroupEn: "Tày",
    region: "Cao Bằng · Lạng Sơn",
    costumeNote: "Deep indigo five-panel áo chàm tunic with cloth frog buttons, turquoise brocade & woven sash",
    subtitle: "Tày · Deep Indigo Áo Chàm & Emerald Sash",
    badge: "Tày",
    gender: "male",
    avatarImg: NEM_CON_ASSETS.charTay,
    swatches: ["#1E3A5F", "#0D9488", "#94A3B8"],
    rigPalette: {
      skin: "#F5C094",
      hair: "#231915",
      tunic: "#1D2F59",
      tunicDark: "#132040",
      trimPrimary: "#14B8A6",
      trimSecondary: "#EAB308",
      sash: "#0F766E",
      headwear: "#334155",
      headwearAccent: "#CBD5E1",
      pantsOrSkirt: "#172342",
      isSkirt: false,
    },
  },
  {
    id: 4,
    ethnicId: "dao",
    name: "Triệu Thị Lan",
    ethnicGroup: "Dân tộc Dao Đỏ",
    ethnicGroupEn: "Red Dao",
    region: "Sa Pa · Yên Bái",
    costumeNote: "Iconic scarlet embroidered headscarf (khăn đội đầu đỏ) with red tassels, wool collar & silver coins",
    subtitle: "Dao Đỏ · Scarlet Headscarf & Silver Coins",
    badge: "Dao Đỏ",
    gender: "female",
    avatarImg: NEM_CON_ASSETS.charDao,
    swatches: ["#B91C1C", "#1E293B", "#F8FAFC"],
    rigPalette: {
      skin: "#F9CCA6",
      hair: "#1F1412",
      tunic: "#1C1F2B",
      tunicDark: "#11131B",
      trimPrimary: "#DC2626",
      trimSecondary: "#FDE047",
      sash: "#E2E8F0",
      headwear: "#DC2626",
      headwearAccent: "#F8FAFC",
      pantsOrSkirt: "#1F2640",
      isSkirt: false,
      hasRedWoolCollar: true,
      hasTasselHeadscarf: true,
    },
  },
  {
    id: 5,
    ethnicId: "muong",
    name: "Quách Thị Hoa",
    ethnicGroup: "Dân tộc Mường",
    ethnicGroupEn: "Mường",
    region: "Hòa Bình · Thanh Hóa",
    costumeNote: "Crisp white headscarf, white silk yếm bodice, short indigo jacket & woven cạp váy waist-band",
    subtitle: "Mường · White Yếm & Woven Cạp Váy",
    badge: "Mường",
    gender: "female",
    swatches: ["#F8FAFC", "#0F766E", "#D97706"],
    rigPalette: {
      skin: "#F8C9A2",
      hair: "#241814",
      tunic: "#1B3B3A",
      tunicDark: "#122928",
      trimPrimary: "#F59E0B",
      trimSecondary: "#10B981",
      sash: "#0D9488",
      headwear: "#F8FAFC",
      headwearAccent: "#CBD5E1",
      pantsOrSkirt: "#16202A",
      isSkirt: true,
      hasWhiteYem: true,
    },
  },
  {
    id: 6,
    ethnicId: "nung",
    name: "Lý Văn Minh",
    ethnicGroup: "Dân tộc Nùng",
    ethnicGroupEn: "Nùng",
    region: "Bắc Kạn · Lạng Sơn",
    costumeNote: "Indigo áo chàm Nùng jacket with silver round buttons, scarlet chest sash & indigo turban",
    subtitle: "Nùng · Indigo Jacket & Scarlet Sash",
    badge: "Nùng",
    gender: "male",
    swatches: ["#172554", "#E11D48", "#E2E8F0"],
    rigPalette: {
      skin: "#F3BA8E",
      hair: "#1F1713",
      tunic: "#182854",
      tunicDark: "#0F1A38",
      trimPrimary: "#E2E8F0",
      trimSecondary: "#F43F5E",
      sash: "#E11D48",
      headwear: "#1E3A8A",
      headwearAccent: "#F43F5E",
      pantsOrSkirt: "#142042",
      isSkirt: false,
      hasButterflyClasps: true,
    },
  },
];

export function getNemConCharacter(avatarId?: number): NemConEthnicCharacter {
  return (
    NEM_CON_CHARACTERS.find((c) => c.id === avatarId) || NEM_CON_CHARACTERS[0]
  );
}

/** Crisp illustrated portrait SVG fallback for Mường & Nùng characters (and image error fallback) */
export function EthnicCharacterPortraitSVG({
  character,
  className = "w-full h-full",
}: {
  character: NemConEthnicCharacter;
  className?: string;
}) {
  const p = character.rigPalette;
  return (
    <svg
      viewBox="0 0 220 260"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`${character.name} (${character.ethnicGroup})`}
    >
      {/* Shadow */}
      <ellipse cx="110" cy="242" rx="48" ry="10" fill="rgba(15,23,42,0.22)" />
      {/* Legs / Shoes */}
      <rect x="82" y="188" width="22" height="44" rx="8" fill={p.pantsOrSkirt} stroke="#1E1B4B" strokeWidth="3.5" />
      <rect x="116" y="188" width="22" height="44" rx="8" fill={p.pantsOrSkirt} stroke="#1E1B4B" strokeWidth="3.5" />
      <ellipse cx="92" cy="234" rx="15" ry="7" fill="#5C3A21" stroke="#1E1B4B" strokeWidth="3" />
      <ellipse cx="128" cy="234" rx="15" ry="7" fill="#5C3A21" stroke="#1E1B4B" strokeWidth="3" />

      {/* Skirt or Tunic Lower */}
      {p.isSkirt ? (
        <path
          d="M72 152 L148 152 L162 212 Q110 222 58 212 Z"
          fill={p.pantsOrSkirt}
          stroke="#1E1B4B"
          strokeWidth="3.5"
        />
      ) : (
        <rect x="74" y="146" width="72" height="50" rx="10" fill={p.tunic} stroke="#1E1B4B" strokeWidth="3.5" />
      )}

      {/* Embroidered Cạp Váy / Hem */}
      <rect x="74" y="146" width="72" height="16" rx="4" fill={p.sash} stroke="#1E1B4B" strokeWidth="3" />
      <line x1="78" y1="154" x2="142" y2="154" stroke={p.trimPrimary} strokeWidth="3" strokeDasharray="6 4" />

      {/* Torso */}
      <path
        d="M72 104 Q110 92 148 104 L144 150 L76 150 Z"
        fill={p.tunic}
        stroke="#1E1B4B"
        strokeWidth="3.5"
      />
      {/* Mường White Yếm */}
      {p.hasWhiteYem && (
        <path
          d="M92 102 L128 102 L122 146 L98 146 Z"
          fill="#FFFFFF"
          stroke="#1E1B4B"
          strokeWidth="2.5"
        />
      )}
      {/* Silver buttons / clasps */}
      {p.hasButterflyClasps && (
        <g fill="#E2E8F0" stroke="#1E1B4B" strokeWidth="1.5">
          <circle cx="110" cy="112" r="4" />
          <circle cx="110" cy="124" r="4" />
          <circle cx="110" cy="136" r="4" />
        </g>
      )}
      {/* Decorative sash for Nùng */}
      {character.ethnicId === "nung" && (
        <path d="M84 102 L138 148 L126 150 L76 110 Z" fill={p.sash} stroke="#1E1B4B" strokeWidth="2.5" />
      )}

      {/* Arms */}
      <path d="M74 108 L46 134 L58 146 L82 124 Z" fill={p.tunic} stroke="#1E1B4B" strokeWidth="3.5" />
      <path d="M146 108 L174 128 L164 142 L138 124 Z" fill={p.tunic} stroke="#1E1B4B" strokeWidth="3.5" />
      <circle cx="48" cy="140" r="9" fill={p.skin} stroke="#1E1B4B" strokeWidth="3" />
      <circle cx="170" cy="134" r="9" fill={p.skin} stroke="#1E1B4B" strokeWidth="3" />

      {/* Con Ball in raised left hand */}
      <g transform="translate(36, 118)">
        <path d="M0 14 L-12 36 M4 14 L-2 38 M8 14 L8 36" stroke="#EC4899" strokeWidth="4" strokeLinecap="round" />
        <path d="M2 14 L-7 37" stroke="#FACC15" strokeWidth="4" strokeLinecap="round" />
        <circle cx="4" cy="4" r="14" fill="#2563EB" stroke="#1E1B4B" strokeWidth="3" />
        <path d="M4 -10 Q14 4 4 18" stroke="#FACC15" strokeWidth="3" fill="none" />
        <path d="M-10 4 Q4 -4 18 4" stroke="#EF4444" strokeWidth="3" fill="none" />
      </g>

      {/* Head */}
      <circle cx="110" cy="68" r="34" fill={p.skin} stroke="#1E1B4B" strokeWidth="3.5" />
      {/* Hair */}
      <path
        d="M76 64 Q80 28 110 30 Q140 28 144 64 Q130 48 110 48 Q90 48 76 64 Z"
        fill={p.hair}
        stroke="#1E1B4B"
        strokeWidth="3"
      />
      {/* Traditional Headwear */}
      {character.ethnicId === "muong" ? (
        <path
          d="M76 52 Q110 22 144 52 L140 36 Q110 18 80 36 Z"
          fill="#FFFFFF"
          stroke="#1E1B4B"
          strokeWidth="3"
        />
      ) : (
        <path
          d="M74 54 Q110 38 146 54 L144 43 Q110 28 76 43 Z"
          fill={p.headwear}
          stroke="#1E1B4B"
          strokeWidth="3"
        />
      )}

      {/* Eyes & Smile */}
      <circle cx="98" cy="68" r="4.5" fill="#1E1B4B" />
      <circle cx="122" cy="68" r="4.5" fill="#1E1B4B" />
      <circle cx="96.5" cy="66.5" r="1.5" fill="#FFFFFF" />
      <circle cx="120.5" cy="66.5" r="1.5" fill="#FFFFFF" />
      <ellipse cx="89" cy="76" rx="5" ry="2.8" fill="#FB7185" opacity="0.55" />
      <ellipse cx="131" cy="76" rx="5" ry="2.8" fill="#FB7185" opacity="0.55" />
      <path d="M100 80 Q110 90 120 80" stroke="#1E1B4B" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

// ============================================================================
// VIRTUAL STAGE GEOMETRY & DETERMINISTIC THROWING PHYSICS ENGINE
// ============================================================================

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;

export const THROW_ORIGIN = {
  x: 248,
  y: 492,
};

export const BAMBOO_TARGET = {
  poleX: 778,
  poleBaseY: 574,
  poleTopY: 326,
  ringCenterX: 778,
  ringCenterY: 282,
  ringOuterRadius: 46,
  /** Aperture radius for a clean pass through the ring (scaled by difficulty) */
  ringInnerRadiusByDifficulty: {
    Easy: 42,
    Medium: 36,
    Hard: 29,
  } as Record<NemConDifficulty, number>,
};

const GRAVITY = 610; // px/s²
const WIND_ACCEL_FACTOR = 26; // px/s² per m/s of wind

/** Maps random power [1..100] to a playable initial velocity [755..1065] px/s */
export function powerToSpeed(power: number): number {
  const clamped = Math.max(1, Math.min(100, power));
  return 755 + ((clamped - 1) / 99) * 310;
}

/** Generate a moderate, readable wind condition before each throw */
export function generateWindCondition(enabled: boolean): WindCondition {
  if (!enabled) {
    return { speedMs: 0, direction: "CALM", label: "Calm" };
  }
  // Range -3.2 to +3.2 m/s, rounded to 0.1
  const raw = (Math.random() * 6.4 - 3.2);
  const rounded = Math.round(raw * 10) / 10;
  const abs = Math.abs(rounded);
  if (abs < 0.3) {
    return { speedMs: 0, direction: "CALM", label: "Calm" };
  }
  const direction = rounded > 0 ? "RIGHT" : "LEFT";
  const label =
    abs < 1.2 ? "Light Breeze" : abs < 2.3 ? "Steady Wind" : "Brisk Gust";
  return { speedMs: rounded, direction, label };
}

/** Deterministic trajectory integration using closed-form kinematics */
function sampleTrajectory(
  power: number,
  angleDeg: number,
  wind: WindCondition
): {
  points: TrajectoryPoint[];
  ringCrossTime: number | null;
  ringOffsetY: number;
  minDistToRing: number;
} {
  const v0 = powerToSpeed(power);
  const rad = (angleDeg * Math.PI) / 180;
  const vx0 = v0 * Math.cos(rad);
  const vy0 = -v0 * Math.sin(rad); // screen Y goes down
  const ax = wind.speedMs * WIND_ACCEL_FACTOR;

  const dt = 0.012;
  const maxT = 3.2;
  const points: TrajectoryPoint[] = [];

  let prevX = THROW_ORIGIN.x;
  let prevY = THROW_ORIGIN.y;
  let prevT = 0;

  let ringCrossTime: number | null = null;
  let ringOffsetY = 9999;
  let minDistToRing = 9999;

  for (let step = 0; step <= Math.ceil(maxT / dt); step++) {
    const t = step * dt;
    const x = THROW_ORIGIN.x + vx0 * t + 0.5 * ax * t * t;
    const y = THROW_ORIGIN.y + vy0 * t + 0.5 * GRAVITY * t * t;
    const vx = vx0 + ax * t;
    const vy = vy0 + GRAVITY * t;

    points.push({ t, x, y, vx, vy });

    const dist = Math.hypot(
      x - BAMBOO_TARGET.ringCenterX,
      y - BAMBOO_TARGET.ringCenterY
    );
    if (dist < minDistToRing) {
      minDistToRing = dist;
    }

    // Check exact crossing of the ring plane (x = ringCenterX)
    if (
      ringCrossTime === null &&
      step > 0 &&
      ((prevX <= BAMBOO_TARGET.ringCenterX && x >= BAMBOO_TARGET.ringCenterX) ||
        (prevX >= BAMBOO_TARGET.ringCenterX && x <= BAMBOO_TARGET.ringCenterX))
    ) {
      const denom = x - prevX;
      const frac = Math.abs(denom) > 1e-6 ? (BAMBOO_TARGET.ringCenterX - prevX) / denom : 0;
      const crossT = prevT + frac * dt;
      const crossY = prevY + frac * (y - prevY);
      ringCrossTime = crossT;
      ringOffsetY = crossY - BAMBOO_TARGET.ringCenterY;
    }

    prevX = x;
    prevY = y;
    prevT = t;

    // Stop once the ball lands on the courtyard floor after ascending
    if (t > 0.25 && y >= BAMBOO_TARGET.poleBaseY + 12) {
      break;
    }
    if (x > STAGE_WIDTH + 90 || x < -90) {
      break;
    }
  }

  return { points, ringCrossTime, ringOffsetY, minDistToRing };
}

/**
 * Computes the deterministic ideal angle in [1..100] that sends the ball
 * cleanly through the center of the Ném Còn ring given power + wind.
 */
export function computeIdealAngle(power: number, wind: WindCondition): number {
  let bestAngle = 52;
  let bestScore = Infinity;

  // Scan all angles in 0.5° steps; prefer classic arc (25°–72°) when two solutions exist
  for (let a = 15; a <= 86; a += 0.5) {
    const sim = sampleTrajectory(power, a, wind);
    if (sim.ringCrossTime !== null) {
      const err = Math.abs(sim.ringOffsetY);
      // Slight tie-break preference for the primary direct/medium arc around 48°
      const arcBias = Math.abs(a - 48) * 0.08;
      if (err + arcBias < bestScore) {
        bestScore = err + arcBias;
        bestAngle = a;
      }
    }
  }

  return Math.round(bestAngle);
}

/**
 * Deterministic full throw simulation & collision detection.
 * Verifies an actual complete pass through the circular ring aperture.
 */
export function simulateConThrow(
  power: number,
  selectedAngle: number,
  wind: WindCondition,
  difficulty: NemConDifficulty
): ThrowSimulationResult {
  const idealAngle = computeIdealAngle(power, wind);
  const angleDiff = Math.abs(selectedAngle - idealAngle);
  const innerR = BAMBOO_TARGET.ringInnerRadiusByDifficulty[difficulty] || 36;
  const nearMissR = BAMBOO_TARGET.ringOuterRadius + 24;

  const base = sampleTrajectory(power, selectedAngle, wind);
  let outcome: ThrowOutcomeKind = "MISS";
  let points = base.points;

  if (base.ringCrossTime !== null && Math.abs(base.ringOffsetY) <= innerR) {
    outcome = "SUCCESS";
  } else if (
    (base.ringCrossTime !== null && Math.abs(base.ringOffsetY) <= nearMissR) ||
    base.minDistToRing <= nearMissR
  ) {
    outcome = "NEAR_MISS";
    // Add a subtle realistic rim-deflection bounce if it hits close to the outer ring rim
    if (base.ringCrossTime !== null) {
      const hitIdx = points.findIndex((p) => p.t >= base.ringCrossTime!);
      if (hitIdx > 2 && hitIdx < points.length - 1) {
        const hitPt = points[hitIdx];
        const deflected: TrajectoryPoint[] = points.slice(0, hitIdx + 1);
        const bounceVx = -Math.abs(hitPt.vx) * 0.34;
        const bounceVy = Math.min(-140, -Math.abs(hitPt.vy) * 0.45);
        const dt = 0.012;
        for (let k = 1; k <= 120; k++) {
          const bt = k * dt;
          const x = hitPt.x + bounceVx * bt;
          const y = hitPt.y + bounceVy * bt + 0.5 * GRAVITY * bt * bt;
          const vx = bounceVx;
          const vy = bounceVy + GRAVITY * bt;
          deflected.push({ t: hitPt.t + bt, x, y, vx, vy });
          if (y >= BAMBOO_TARGET.poleBaseY + 12) break;
        }
        points = deflected;
      }
    }
  } else {
    outcome = "MISS";
  }

  // Classify accuracy grade
  let grade: ThrowAccuracyGrade = "MISS";
  if (outcome === "SUCCESS") {
    if (angleDiff <= 1.5) grade = "PERFECT";
    else if (angleDiff <= 3.5) grade = "EXCELLENT";
    else grade = "GOOD";
  } else if (outcome === "NEAR_MISS") {
    grade = "WEAK";
  } else {
    grade = "MISS";
  }

  const flightDuration = points.length > 0 ? points[points.length - 1].t : 1.1;

  return {
    throwId: `throw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    power,
    selectedAngle,
    idealAngle,
    angleDiff,
    wind,
    outcome,
    grade,
    points,
    ringCrossTime: base.ringCrossTime,
    ringOffsetY: base.ringOffsetY,
    flightDuration,
    minDistToRing: base.minDistToRing,
  };
}

/** Progressive Scoring Manager: Round Points = Round Number × 2 + Bonuses */
export function calculateThrowPoints(
  roundNumber: number,
  result: ThrowSimulationResult,
  nextStreak: number,
  settings: NemConSettings
): {
  basePoints: number;
  perfectBonus: number;
  streakBonus: number;
  totalPoints: number;
  bonusLabels: string[];
} {
  if (result.outcome === "MISS") {
    return {
      basePoints: 0,
      perfectBonus: 0,
      streakBonus: 0,
      totalPoints: 0,
      bonusLabels: [],
    };
  }

  if (result.outcome === "NEAR_MISS") {
    const pts = settings.nearMissPoints;
    return {
      basePoints: pts,
      perfectBonus: 0,
      streakBonus: 0,
      totalPoints: pts,
      bonusLabels: pts > 0 ? [`Near Miss +${pts}`] : [],
    };
  }

  const basePoints = Math.max(1, roundNumber) * 2;
  const perfectBonus =
    result.grade === "PERFECT" ? settings.perfectAngleBonus : 0;
  let streakBonus = 0;
  const bonusLabels: string[] = [`Round ${roundNumber} Hit +${basePoints}`];

  if (perfectBonus > 0) {
    bonusLabels.push(`Perfect Angle +${perfectBonus}`);
  }
  if (nextStreak >= 5 && nextStreak % 5 === 0 && settings.streak5Bonus > 0) {
    streakBonus = settings.streak5Bonus;
    bonusLabels.push(`${nextStreak}x Streak +${streakBonus}`);
  } else if (nextStreak === 3 && settings.streak3Bonus > 0) {
    streakBonus = settings.streak3Bonus;
    bonusLabels.push(`3x Streak +${streakBonus}`);
  }

  return {
    basePoints,
    perfectBonus,
    streakBonus,
    totalPoints: basePoints + perfectBonus + streakBonus,
    bonusLabels,
  };
}

export function getPostureLabel(angleDeg: number): {
  zone: "LOW" | "MEDIUM" | "HIGH";
  label: string;
  hint: string;
} {
  if (angleDeg <= 35) {
    return {
      zone: "LOW",
      label: "Low Drive",
      hint: "Leaning forward · Flat trajectory",
    };
  }
  if (angleDeg <= 65) {
    return {
      zone: "MEDIUM",
      label: "Medium Arc",
      hint: "Upright stance · Balanced flight",
    };
  }
  return {
    zone: "HIGH",
    label: "High Lob",
    hint: "Leaning back · Steep rainbow arc",
  };
}

// ============================================================================
// WEB AUDIO SYNTHESIZED SOUND & TRADITIONAL FESTIVAL MUSIC ENGINE
// ============================================================================

class NemConSoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private musicEnabled = false;
  private volume = 0.75;
  private musicTimer: number | null = null;
  private noteIdx = 0;

  private ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setConfig(opts: { sfxEnabled?: boolean; musicEnabled?: boolean; volume?: number }) {
    if (typeof opts.sfxEnabled === "boolean") this.sfxEnabled = opts.sfxEnabled;
    if (typeof opts.volume === "number") this.volume = Math.max(0, Math.min(1, opts.volume));
    if (typeof opts.musicEnabled === "boolean") {
      this.musicEnabled = opts.musicEnabled;
      if (this.musicEnabled) {
        this.startMusic();
      } else {
        this.stopMusic();
      }
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "triangle",
    gainLevel = 0.18,
    delay = 0,
    endFreq?: number
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel * this.volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(620, 0.06, "triangle", 0.14, 0, 820);
  }

  playCorrect() {
    this.playTone(523.25, 0.14, "triangle", 0.2, 0);
    this.playTone(659.25, 0.14, "triangle", 0.2, 0.09);
    this.playTone(783.99, 0.22, "triangle", 0.24, 0.18);
    this.playTone(1046.5, 0.34, "sine", 0.22, 0.27);
  }

  playWrong() {
    this.playTone(240, 0.18, "sawtooth", 0.14, 0, 180);
    this.playTone(185, 0.26, "sawtooth", 0.14, 0.15, 130);
  }

  playPowerTick(step: number) {
    const freq = 360 + (step % 12) * 35;
    this.playTone(freq, 0.045, "square", 0.08);
  }

  playPowerLock() {
    this.playTone(440, 0.12, "triangle", 0.22, 0);
    this.playTone(660, 0.18, "triangle", 0.22, 0.07);
    this.playTone(880, 0.32, "sine", 0.24, 0.14);
  }

  playAngleTick(angle: number) {
    this.playTone(300 + angle * 4.5, 0.035, "sine", 0.09);
  }

  playThrowWhoosh() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    // Soft filtered wind burst + rising whistle
    const bufferSize = Math.floor(ctx.sampleRate * 0.26);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(1650, ctx.currentTime + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24 * this.volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.005, ctx.currentTime + 0.26);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    this.playTone(260, 0.22, "sine", 0.14, 0, 580);
  }

  playRingHit(isPerfect: boolean) {
    // Vietnamese festival drum + pentatonic celebratory fanfare
    this.playTone(130, 0.22, "sine", 0.32, 0, 65);
    this.playTone(587.33, 0.15, "triangle", 0.22, 0.05);
    this.playTone(783.99, 0.16, "triangle", 0.24, 0.13);
    this.playTone(880.0, 0.18, "triangle", 0.24, 0.21);
    this.playTone(1174.66, 0.42, "sine", 0.26, 0.29);
    if (isPerfect) {
      this.playTone(1567.98, 0.45, "sine", 0.2, 0.38);
    }
  }

  playNearMiss() {
    // Bamboo rim clack
    this.playTone(420, 0.08, "square", 0.18, 0, 190);
    this.playTone(290, 0.2, "triangle", 0.14, 0.08, 210);
  }

  playMissThud() {
    this.playTone(160, 0.18, "sine", 0.2, 0, 75);
    this.playTone(125, 0.22, "triangle", 0.12, 0.1, 80);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 880, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.55 : 0.16, "triangle", 0.22, idx * 0.11);
    });
  }

  startMusic() {
    if (this.musicTimer !== null) return;
    // Gentle Vietnamese pentatonic (C D E G A) plucked đàn tranh ambiance
    const melody = [
      523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0,
      523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25,
    ];
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const freq = melody[this.noteIdx % melody.length];
      this.noteIdx++;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045 * this.volume, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.44);
    }, 460);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const nemConSfx = new NemConSoundEngine();

// ============================================================================
// DEFAULT ESL CLASSROOM QUESTION BANK (With Reference Prompt Question First)
// ============================================================================

export const NEM_CON_SAMPLE_QUESTIONS: NemConQuestion[] = [
  {
    id: 1,
    question: "Which word describes a person who is brave?",
    options: ["kind", "lazy", "brave", "noisy"],
    correctAnswer: "brave",
    difficulty: "Easy",
    category: "Adjectives",
  },
  {
    id: 2,
    question: "Choose the correct past tense: 'Yesterday, we ___ the spring festival.'",
    options: ["visit", "visited", "visiting", "visits"],
    correctAnswer: "visited",
    difficulty: "Easy",
    category: "Grammar",
  },
  {
    id: 3,
    question: "What is the opposite of 'generous'?",
    options: ["selfish", "cheerful", "honest", "polite"],
    correctAnswer: "selfish",
    difficulty: "Medium",
    category: "Vocabulary",
  },
  {
    id: 4,
    question: "In Ném Còn, players throw a colorful cloth ball ___ the ring.",
    options: ["under", "through", "between", "behind"],
    correctAnswer: "through",
    difficulty: "Easy",
    category: "Prepositions",
  },
  {
    id: 5,
    question: "Which sentence is grammatically correct?",
    options: [
      "She don't like rainy days.",
      "She doesn't likes rainy days.",
      "She doesn't like rainy days.",
      "She not like rainy days.",
    ],
    correctAnswer: "She doesn't like rainy days.",
    difficulty: "Easy",
    category: "Grammar",
  },
  {
    id: 6,
    question: "Which word means 'very colorful and lively, like a celebration'?",
    options: ["festive", "gloomy", "silent", "ordinary"],
    correctAnswer: "festive",
    difficulty: "Medium",
    category: "Vocabulary",
  },
  {
    id: 7,
    question: "Complete the sentence: 'If it rains tomorrow, we ___ stay indoors.'",
    options: ["would", "will", "did", "were"],
    correctAnswer: "will",
    difficulty: "Medium",
    category: "Conditionals",
  },
  {
    id: 8,
    question: "Which noun matches the verb 'celebrate'?",
    options: ["celebrating", "celebratory", "celebration", "celebrated"],
    correctAnswer: "celebration",
    difficulty: "Medium",
    category: "Word Forms",
  },
  {
    id: 9,
    question: "Choose the best synonym for 'ancient':",
    options: ["modern", "very old", "tiny", "bright"],
    correctAnswer: "very old",
    difficulty: "Easy",
    category: "Synonyms",
  },
  {
    id: 10,
    question: "Fill in the blank: 'The bamboo pole is ___ than the wooden fence.'",
    options: ["tall", "tallest", "taller", "more tall"],
    correctAnswer: "taller",
    difficulty: "Easy",
    category: "Comparatives",
  },
  {
    id: 11,
    question: "Which word describes a traditional patterned fabric woven by hand?",
    options: ["brocade", "plastic", "concrete", "iron"],
    correctAnswer: "brocade",
    difficulty: "Hard",
    category: "Culture",
  },
  {
    id: 12,
    question: "Choose the correct question tag: 'You enjoyed the game, ___?'",
    options: ["didn't you", "don't you", "weren't you", "haven't you"],
    correctAnswer: "didn't you",
    difficulty: "Medium",
    category: "Grammar",
  },
  {
    id: 13,
    question: "What does the idiom 'hit the bullseye' mean?",
    options: [
      "Miss completely",
      "Reach the exact target",
      "Start a race",
      "Take a rest",
    ],
    correctAnswer: "Reach the exact target",
    difficulty: "Medium",
    category: "Idioms",
  },
  {
    id: 14,
    question: "Choose the correct verb: 'Neither the coach nor the players ___ tired.'",
    options: ["is", "was", "are", "has"],
    correctAnswer: "are",
    difficulty: "Hard",
    category: "Subject-Verb",
  },
  {
    id: 15,
    question: "Which word is an adverb?",
    options: ["graceful", "gracefully", "grace", "gracious"],
    correctAnswer: "gracefully",
    difficulty: "Easy",
    category: "Parts of Speech",
  },
  {
    id: 16,
    question: "Complete the sentence: 'She has lived in Sa Pa ___ 2019.'",
    options: ["for", "since", "during", "until"],
    correctAnswer: "since",
    difficulty: "Medium",
    category: "Present Perfect",
  },
  {
    id: 17,
    question: "Which word means 'working together as a team'?",
    options: ["cooperation", "competition", "isolation", "hesitation"],
    correctAnswer: "cooperation",
    difficulty: "Medium",
    category: "Vocabulary",
  },
  {
    id: 18,
    question: "Choose the passive voice: 'Villagers wrap the bamboo pole in silk.'",
    options: [
      "The bamboo pole wraps in silk.",
      "The bamboo pole is wrapped in silk.",
      "The bamboo pole was wrapping in silk.",
      "The bamboo pole has wrap in silk.",
    ],
    correctAnswer: "The bamboo pole is wrapped in silk.",
    difficulty: "Hard",
    category: "Passive Voice",
  },
  {
    id: 19,
    question: "What is the plural of 'leaf'?",
    options: ["leafs", "leaves", "leavs", "leafes"],
    correctAnswer: "leaves",
    difficulty: "Easy",
    category: "Spelling",
  },
  {
    id: 20,
    question: "Which word best completes: 'A ___ wind pushed the ball slightly to the right.'",
    options: ["gentle", "heavy", "loud", "narrow"],
    correctAnswer: "gentle",
    difficulty: "Easy",
    category: "Collocations",
  },
];
