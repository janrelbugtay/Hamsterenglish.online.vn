import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ClayDropOutcome,
  formatMeters,
  getCharacterThrowPoseImg,
  getMudConsistencyTier,
  getPhaoDatCharacter,
  PHAO_DAT_SPRITES,
  phaoDatSfx,
  PhaoDatTeam,
  preloadPhaoDatSpriteUrls,
} from "./phaoDatData";

interface ClayDropAndJudgeStageProps {
  outcome: ClayDropOutcome;
  activeTeam: PhaoDatTeam;
  remainingTilesCount: number;
  onTriggerScreenShake: () => void;
  onMeasurementCommitted: (outcome: ClayDropOutcome) => void;
  onNextTurn: () => void;
}

type StagePhase = "THROW" | "IMPACT" | "PEEL" | "MEASURING" | "CERTIFIED";
type RimFormation = "straight" | "curve" | "curl-around" | "whip-coil";

interface Point2D {
  x: number;
  y: number;
}

interface FlyingClayChunk {
  id: string;
  vx: number;
  vy: number;
  size: number;
  rotSpeed: number;
  rotInit: number;
  poly: string;
  shade: "light" | "mid" | "dark";
}

interface DetachedClayPiece {
  id: string;
  kind: "ribbon" | "chunk";
  startPts: Point2D[];
  endPts: Point2D[];
  thickness: number;
  whipLift: number;
  /** For chunky irregular clay clods/lumps */
  chunkStart?: Point2D;
  chunkEnd?: Point2D;
  chunkPoly?: string;
  chunkScale?: number;
  chunkRot?: number;
}

/**
 * Centered courtyard stage coordinates (inside viewBox="0 0 960 430"):
 * - Character stays in the middle (CENTER_X = 480) during throw & impact!
 * - Clay saucer slams left (412) or right (548) depending on courtyard wind direction,
 *   EXPLODES OPEN right there on BÙM!! with flying jagged clay clods,
 *   and the detached thick clay side-rim ("dây pháo") visibly whips out and forms
 *   a STRAIGHT line, sweeping CURVE, curled HORSESHOE LOOP, or tight WHIP COIL!
 */
const CENTER_X = 480;
const MUD_ANCHOR_Y = 336;
const LANDING_OFFSET_X = 68;

/** Convert a sequence of 2D points into a smooth SVG Catmull-Rom cubic Bezier path */
function pointsToSmoothSvgPath(pts: Point2D[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(
      1
    )} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Ease-out-back for crisp elastic clay whip settling onto courtyard bricks */
function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Dense Catmull-Rom curve sampler for authentic end-to-end Pháo Đất measurement!
 * Evaluates exact cumulative arc-length along the real clay side-rim from true start end -> true far end.
 */
function sampleCurveByArcLength(
  controlPts: Point2D[],
  stepsPerSeg = 8
): { pts: Point2D[]; cumLen: number[]; totalLen: number } {
  if (controlPts.length === 0) return { pts: [], cumLen: [], totalLen: 0 };
  if (controlPts.length === 1) return { pts: [controlPts[0]], cumLen: [0], totalLen: 0 };

  const pts: Point2D[] = [];
  for (let i = 0; i < controlPts.length - 1; i++) {
    const p0 = controlPts[Math.max(0, i - 1)];
    const p1 = controlPts[i];
    const p2 = controlPts[i + 1];
    const p3 = controlPts[Math.min(controlPts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    const sMax = i === controlPts.length - 2 ? stepsPerSeg : stepsPerSeg - 1;
    for (let s = 0; s <= sMax; s++) {
      const t = s / stepsPerSeg;
      const mt = 1 - t;
      const x =
        mt * mt * mt * p1.x +
        3 * mt * mt * t * cp1x +
        3 * mt * t * t * cp2x +
        t * t * t * p2.x;
      const y =
        mt * mt * mt * p1.y +
        3 * mt * mt * t * cp1y +
        3 * mt * t * t * cp2y +
        t * t * t * p2.y;
      pts.push({ x, y });
    }
  }

  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    cumLen.push(total);
  }
  return { pts, cumLen, totalLen: total };
}

/** Extract exact sub-polyline from start end (0) to fraction t (0..1) of true end-to-end arc length */
function sliceCurveByArcFraction(
  sampled: { pts: Point2D[]; cumLen: number[]; totalLen: number },
  t: number
): { pts: Point2D[]; tip: Point2D; mid: Point2D } {
  const { pts, cumLen, totalLen } = sampled;
  if (pts.length === 0) {
    const z = { x: CENTER_X, y: MUD_ANCHOR_Y };
    return { pts: [z], tip: z, mid: z };
  }
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0 || totalLen <= 0.001) {
    return { pts: [pts[0]], tip: pts[0], mid: pts[0] };
  }
  if (clamped >= 1) {
    const midPt = pts[Math.floor(pts.length / 2)];
    return { pts, tip: pts[pts.length - 1], mid: midPt };
  }

  const targetDist = clamped * totalLen;
  const out: Point2D[] = [pts[0]];
  let tip = pts[0];

  for (let i = 1; i < pts.length; i++) {
    if (cumLen[i] <= targetDist) {
      out.push(pts[i]);
      tip = pts[i];
    } else {
      const segLen = Math.max(0.0001, cumLen[i] - cumLen[i - 1]);
      const alpha = (targetDist - cumLen[i - 1]) / segLen;
      tip = {
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * alpha,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * alpha,
      };
      out.push(tip);
      break;
    }
  }

  const mid = out[Math.floor(out.length / 2)] || tip;
  return { pts: out, tip, mid };
}

function polylineToSvgPath(pts: Point2D[]): string {
  if (pts.length === 0) return "";
  let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
  }
  return d;
}

/**
 * Real-time 60fps point-by-point morph from initial saucer-rim position -> whipping airborne wave -> final formation!
 * Points near the clay pad settle first while the outer tip snaps with realistic sinusoidal whip lift!
 */
function morphWhipSpline(
  startPts: Point2D[],
  endPts: Point2D[],
  progress: number,
  whipLiftPx: number
): { pts: Point2D[]; avgAirborne: number } {
  const n = startPts.length;
  const pts: Point2D[] = [];
  let airSum = 0;

  for (let i = 0; i < n; i++) {
    const frac = n > 1 ? i / (n - 1) : 0;
    // Slight wave propagation delay from anchor (0) -> outer tip (1)
    const delay = frac * 0.24;
    const localRaw = Math.max(0, Math.min(1, (progress - delay) / (1 - delay)));
    const eased = easeOutCubic(localRaw);

    // Airborne whip arc peaks mid-unspooling, strongest near the whipping outer half
    const whipWave =
      Math.sin(localRaw * Math.PI) *
      whipLiftPx *
      (0.2 + 0.8 * Math.pow(frac, 1.15)) *
      (1 + 0.28 * Math.sin(frac * Math.PI * 2.2 - progress * Math.PI * 2.4));

    const x = startPts[i].x + (endPts[i].x - startPts[i].x) * eased;
    const y = startPts[i].y + (endPts[i].y - startPts[i].y) * eased - whipWave;
    pts.push({ x, y });
    airSum += Math.max(0, whipWave);
  }

  return { pts, avgAirborne: n > 0 ? airSum / n : 0 };
}

/** Build authentic jagged rock-like clay chunk polygons for the BÙM!! explosion */
function buildExplosionChunks(dir: 1 | -1, windSpeed: number, isPowerThrow: boolean): FlyingClayChunk[] {
  const shapes = [
    "-10,-4 -4,-11 6,-9 12,-2 7,9 -5,10 -11,3",
    "-8,-6 2,-10 11,-3 8,8 -3,11 -10,2",
    "-12,-2 -5,-9 5,-8 10,1 6,8 -6,9",
    "-7,-7 4,-9 9,0 3,8 -8,6",
    "-11,0 -4,-8 7,-6 12,4 2,10 -7,6",
  ];
  const count = isPowerThrow ? 30 : 24;
  return Array.from({ length: count }, (_, idx) => {
    // Fan outward around upper & side hemisphere like an authentic hollow-clay burst!
    const spread = -Math.PI * 0.96 + (idx / Math.max(1, count - 1)) * Math.PI * 1.12;
    const jitter = ((idx * 37) % 19 - 9) * 0.035;
    const angle = spread + jitter;
    const speed = (isPowerThrow ? 115 : 88) + ((idx * 53) % 125);
    return {
      id: `chunk_${idx}`,
      vx: Math.cos(angle) * speed + dir * windSpeed * 1.2,
      vy: Math.sin(angle) * speed - 35 - ((idx * 29) % 48),
      size: 0.65 + ((idx * 17) % 11) * 0.12,
      rotSpeed: ((idx % 2 === 0 ? 1 : -1) * (140 + ((idx * 41) % 220))),
      rotInit: (idx * 63) % 360,
      poly: shapes[idx % shapes.length],
      shade: idx % 3 === 0 ? "light" : idx % 3 === 1 ? "mid" : "dark",
    };
  });
}

/** Deterministic PRNG (0..1) seeded per throw for rich organic variation in detached piece shapes & sizes */
function createSeededRand(seedInit: number): () => number {
  let s = Math.floor(Math.abs(seedInit * 9301 + 49297)) % 233280;
  if (s <= 0) s = 1337;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function buildDetachedPiece(params: {
  id: string;
  archetype: "broken-tip" | "opposite-flank" | "curved-hook" | "bent-elbow" | "splinter" | "chunk";
  cx: number;
  cy: number;
  dir: 1 | -1;
  mainEndPt: Point2D;
  maxAllowedLenPx: number;
  rand: () => number;
  slotIdx: number;
}): DetachedClayPiece {
  const { id, archetype, cx, cy, dir, mainEndPt, maxAllowedLenPx, rand, slotIdx } = params;
  const clampX = (x: number) => Math.max(36, Math.min(924, x));
  const clampY = (y: number) => Math.max(248, Math.min(396, y));

  const chunkPolys = [
    "-15,-7 -6,-14 9,-11 16,-2 11,10 -5,12 -16,4",
    "-18,-3 -8,-12 7,-13 17,-4 12,9 -3,13 -15,7",
    "-13,-9 2,-13 14,-5 11,10 -4,11 -14,2",
    "-17,-5 -4,-11 11,-9 15,3 6,12 -10,10",
  ];

  // Start detached pieces tucked near the clay saucer rim so they visibly snap & fly outward on BÙM!!
  const makeStartPts = (count: number, angleOffset: number): Point2D[] =>
    Array.from({ length: count }, (_, i) => {
      const u = count > 1 ? i / (count - 1) : 0;
      const ang = angleOffset + u * 0.55;
      return {
        x: cx + Math.cos(ang) * 58,
        y: cy + Math.sin(ang) * 18,
      };
    });

  if (archetype === "chunk") {
    const sideSign = rand() > 0.42 ? -dir : dir;
    const distX = 56 + rand() * 145 + slotIdx * 24;
    const distY = (rand() - 0.35) * 68;
    const endX = clampX(cx + sideSign * distX);
    const endY = clampY(cy + 14 + distY);
    return {
      id,
      kind: "chunk",
      startPts: [],
      endPts: [],
      thickness: 12,
      whipLift: 34 + rand() * 24,
      chunkStart: { x: cx + sideSign * 26, y: cy + 2 },
      chunkEnd: { x: endX, y: endY },
      chunkPoly: chunkPolys[Math.floor(rand() * chunkPolys.length)],
      chunkScale: 0.72 + rand() * 0.78,
      chunkRot: (rand() - 0.5) * 140,
    };
  }

  // Strictly guarantee every detached ribbon piece is shorter than the longest unbroken piece!
  const pieceLen = Math.max(26, Math.min(maxAllowedLenPx, 34 + rand() * (maxAllowedLenPx - 30)));
  const thickness = 8.5 + rand() * 5.2;

  if (archetype === "broken-tip") {
    // Clearly detached snapped-off tip sitting past a visible 28..44px gap beyond the far tip of the main piece!
    const gapPx = 28 + rand() * 18;
    const startX = clampX(mainEndPt.x + dir * gapPx);
    const canExtendForward =
      (dir === 1 && startX < 872) || (dir === -1 && startX > 88);
    const travelDir = canExtendForward ? dir : -dir;
    const baseY = clampY(mainEndPt.y + (rand() - 0.5) * 28);
    const arch = (rand() > 0.5 ? 1 : -1) * (10 + rand() * 16);
    const actualLen = Math.min(pieceLen, canExtendForward ? 95 : 58);

    const endPts: Point2D[] = Array.from({ length: 6 }, (_, i) => {
      const u = i / 5;
      return {
        x: clampX(startX + travelDir * (u * actualLen)),
        y: clampY(baseY + Math.sin(u * Math.PI) * arch + u * (rand() - 0.5) * 10),
      };
    });
    return {
      id,
      kind: "ribbon",
      startPts: makeStartPts(6, dir === 1 ? -0.2 : Math.PI - 0.3),
      endPts,
      thickness,
      whipLift: 36 + rand() * 20,
    };
  }

  if (archetype === "opposite-flank") {
    // Detached broken piece resting off the OPPOSITE side of the clay pad with a clear gap from the pad & main piece!
    const startX = clampX(cx - dir * (78 + rand() * 26));
    const startY = clampY(cy + 16 + (rand() - 0.5) * 22);
    const swayY = (rand() - 0.5) * 34;
    const endPts: Point2D[] = Array.from({ length: 6 }, (_, i) => {
      const u = i / 5;
      return {
        x: clampX(startX - dir * (u * pieceLen)),
        y: clampY(startY + swayY * u + Math.sin(u * Math.PI * 1.4) * (9 + rand() * 8)),
      };
    });
    return {
      id,
      kind: "ribbon",
      startPts: makeStartPts(6, dir === 1 ? Math.PI * 0.85 : -0.15),
      endPts,
      thickness: Math.min(13, thickness + 1),
      whipLift: 28 + rand() * 18,
    };
  }

  if (archetype === "curved-hook") {
    // Distinct C-shaped / crescent broken shard curled off to the side
    const sideSign = slotIdx % 2 === 0 ? -dir : dir;
    const anchorX = clampX(cx + sideSign * (92 + rand() * 78));
    const anchorY = clampY(cy + (rand() > 0.5 ? 30 : -34) + (rand() - 0.5) * 16);
    const r = Math.max(18, Math.min(38, pieceLen * 0.34));
    const sweepStart = rand() * Math.PI * 1.4;
    const sweepSpan = 1.6 + rand() * 1.1;
    const endPts: Point2D[] = Array.from({ length: 6 }, (_, i) => {
      const u = i / 5;
      const a = sweepStart + u * sweepSpan;
      return {
        x: clampX(anchorX + Math.cos(a) * r * 1.25),
        y: clampY(anchorY + Math.sin(a) * r * 0.72),
      };
    });
    return {
      id,
      kind: "ribbon",
      startPts: makeStartPts(6, Math.PI * 0.4 + slotIdx),
      endPts,
      thickness,
      whipLift: 40 + rand() * 18,
    };
  }

  if (archetype === "bent-elbow") {
    // Angled L-bent torn clay segment
    const sideSign = rand() > 0.5 ? -dir : dir;
    const ax = clampX(cx + sideSign * (86 + rand() * 96));
    const ay = clampY(cy + 26 + (rand() - 0.4) * 34);
    const leg1 = pieceLen * 0.52;
    const leg2 = pieceLen * 0.44;
    const bendUp = rand() > 0.5 ? -1 : 1;
    const endPts: Point2D[] = [
      { x: ax, y: ay },
      { x: clampX(ax + sideSign * (leg1 * 0.5)), y: clampY(ay + bendUp * 3) },
      { x: clampX(ax + sideSign * leg1), y: clampY(ay + bendUp * 6) },
      { x: clampX(ax + sideSign * (leg1 + 8)), y: clampY(ay + bendUp * (leg2 * 0.45)) },
      { x: clampX(ax + sideSign * (leg1 + 2)), y: clampY(ay + bendUp * leg2) },
    ];
    return {
      id,
      kind: "ribbon",
      startPts: makeStartPts(5, Math.PI * 0.25 + slotIdx * 0.7),
      endPts,
      thickness: Math.max(8.5, thickness - 0.6),
      whipLift: 34 + rand() * 18,
    };
  }

  // "splinter": compact tapered curved shard flung outward
  const angle = -Math.PI * 0.85 + rand() * Math.PI * 1.7;
  const radius = 84 + rand() * 135;
  const sx = clampX(cx + Math.cos(angle) * radius);
  const sy = clampY(cy + Math.sin(angle) * (radius * 0.36) + 12);
  const len = Math.max(22, Math.min(54, pieceLen * 0.65));
  const dirAngle = angle + (rand() - 0.5) * 1.1;
  const endPts: Point2D[] = Array.from({ length: 4 }, (_, i) => {
    const u = i / 3;
    return {
      x: clampX(sx + Math.cos(dirAngle) * len * u),
      y: clampY(sy + Math.sin(dirAngle) * len * u * 0.55 + Math.sin(u * Math.PI) * 6),
    };
  });
  return {
    id,
    kind: "ribbon",
    startPts: makeStartPts(4, angle),
    endPts,
    thickness: 7.5 + rand() * 3.5,
    whipLift: 44 + rand() * 22,
  };
}

function buildExplodedMudGeometry(outcome: ClayDropOutcome) {
  const dir: 1 | -1 = outcome.windDir === -1 ? -1 : 1;
  const cx = CENTER_X + dir * LANDING_OFFSET_X;
  const cy = MUD_ANCHOR_Y;
  const rand = createSeededRand(outcome.curveSeed);

  // Determine which of the 4 authentic Pháo Đất side-rim formations occurs!
  let formation: RimFormation = "straight";
  if (!outcome.isStraight) {
    formation = Math.floor(outcome.curveSeed) % 2 === 0 ? "curl-around" : "whip-coil";
  } else if (outcome.straightnessScore < 0.87 && outcome.windSpeed >= 18) {
    formation = "curve";
  } else {
    formation = "straight";
  }

  // Measurement start right at the outer rim of the exploded clay pad on the windward side
  const stripStartX = cx + dir * 28;
  const stripStartY = cy + 8;

  // Map 0.5m..10.0m symmetrically to either left (x=46) or right (x=914) of the centered crater
  const maxReachPx = 336;
  const targetLenPx = Math.max(
    68,
    Math.min(maxReachPx, (outcome.measuredMeters / 10.0) * maxReachPx)
  );
  const clampX = (x: number) => Math.max(42, Math.min(918, x));
  const stripEndX = clampX(stripStartX + dir * targetLenPx);

  // Starting control points for the MAIN UNBROKEN side-rim (hugged tightly around the exploding clay saucer edge!)
  const primaryStartPts: Point2D[] = Array.from({ length: 12 }, (_, i) => {
    const u = i / 11;
    const ang = -Math.PI * 0.25 + u * Math.PI * 0.72;
    return {
      x: cx + dir * (Math.cos(ang) * 76 - 8 + u * 26),
      y: cy + Math.sin(ang) * 26 + 4,
    };
  });

  let primaryEndPts: Point2D[] = [];
  let stripEndY = stripStartY;
  let formationLabel = "Straight Stretched Side";

  const seedWave = ((outcome.curveSeed % 10) / 10 - 0.5) * 2; // -1..1

  if (formation === "straight") {
    formationLabel = "Straight Line Clay Side";
    const gentleSway = (outcome.driftAmount * 7 + seedWave * 3.5) * dir;
    stripEndY = stripStartY - 4 + gentleSway * 0.25;
    // Single continuous unbroken clay ribbon starting cleanly at the clay pad edge -> outer tip!
    primaryEndPts = Array.from({ length: 12 }, (_, i) => {
      const u = i / 11;
      const x = clampX(stripStartX + (stripEndX - stripStartX) * u);
      const organicWiggle =
        Math.sin(u * Math.PI * 2.2 + seedWave) * (3.2 + outcome.driftAmount * 4.2);
      const y = stripStartY + (stripEndY - stripStartY) * u + organicWiggle * (1 - u * 0.35);
      return { x, y };
    });
  } else if (formation === "curve") {
    formationLabel = "Curved Wave Clay Side";
    const archAmp = (26 + outcome.driftAmount * 20) * (seedWave >= 0 ? 1 : -1);
    stripEndY = stripStartY + archAmp * 0.3;
    primaryEndPts = Array.from({ length: 12 }, (_, i) => {
      const u = i / 11;
      const x = clampX(stripStartX + (stripEndX - stripStartX) * u);
      const wave = Math.sin(u * Math.PI * 1.85) * archAmp + Math.sin(u * Math.PI * 3.1) * 5.5;
      return { x, y: stripStartY + wave };
    });
  } else if (formation === "curl-around") {
    formationLabel = "Wind-Curled Clay Loop";
    stripEndY = cy - 26;
    const loopWide = 104 + outcome.driftAmount * 24;
    const loopPtsLocal: Array<[number, number]> = [
      [dir * -26, -42],
      [dir * 28, -48],
      [dir * 82, -38],
      [dir * (loopWide * 0.96), -16],
      [dir * loopWide, 14],
      [dir * (loopWide * 0.76), 36],
      [dir * 22, 44],
      [dir * -42, 40],
      [dir * -94, 24],
      [dir * -108, -4],
      [dir * -84, -30],
      [dir * -44, -40],
    ];
    primaryEndPts = loopPtsLocal.map(([dx, dy]) => ({
      x: clampX(cx + dx),
      y: cy + dy,
    }));
  } else {
    formationLabel = "Wind-Whipped Clay Coil";
    const reach = Math.max(92, targetLenPx * 1.02);
    stripEndY = cy - 22;
    const coilLocal: Array<[number, number]> = [
      [dir * 16, 22],
      [dir * (reach * 0.34), 32],
      [dir * (reach * 0.66), 42],
      [dir * (reach * 0.96), 34],
      [dir * (reach * 1.12), 10],
      [dir * (reach * 1.02), -18],
      [dir * (reach * 0.76), -32],
      [dir * (reach * 0.52), -20],
      [dir * (reach * 0.58), 2],
      [dir * (reach * 0.78), 8],
      [dir * (reach * 0.92), -6],
      [dir * (reach * 0.84), -16],
    ];
    primaryEndPts = coilLocal.map(([dx, dy]) => ({
      x: clampX(cx + dx),
      y: cy + dy,
    }));
  }

  // Compute exact true end-to-end arc length of the primary unbroken clay piece
  const primarySampled = sampleCurveByArcLength(primaryEndPts, 10);
  const mainEndPt = primaryEndPts[primaryEndPts.length - 1] || { x: stripEndX, y: stripEndY };

  // Build VARIED DETACHED / BROKEN PIECES according to outcome.breakPattern (0, 1, 2, 3, or scattered 4–6 pieces!)
  // Every detached piece is strictly shorter than the main unbroken piece & separated by a clear visible gap,
  // and is NEVER included in the measurement!
  const detachedPieces: DetachedClayPiece[] = [];
  const maxDetachedLenPx = Math.max(36, Math.min(120, primarySampled.totalLen * 0.62));
  const pattern = outcome.breakPattern || "unbroken";

  if (!outcome.dogHit && pattern !== "unbroken") {
    const pickFrom = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
    let archetypes: Array<
      "broken-tip" | "opposite-flank" | "curved-hook" | "bent-elbow" | "splinter" | "chunk"
    > = [];

    if (pattern === "one-piece") {
      archetypes = [pickFrom(["broken-tip", "opposite-flank", "curved-hook", "bent-elbow"])];
    } else if (pattern === "two-pieces") {
      const sets: Array<typeof archetypes> = [
        ["broken-tip", "opposite-flank"],
        ["opposite-flank", "curved-hook"],
        ["broken-tip", "chunk"],
        ["bent-elbow", "opposite-flank"],
      ];
      archetypes = pickFrom(sets);
    } else if (pattern === "three-pieces") {
      const sets: Array<typeof archetypes> = [
        ["broken-tip", "opposite-flank", "chunk"],
        ["opposite-flank", "curved-hook", "splinter"],
        ["broken-tip", "bent-elbow", "splinter"],
        ["curved-hook", "opposite-flank", "chunk"],
      ];
      archetypes = pickFrom(sets);
    } else {
      // "scattered": 4 to 6 broken pieces of wildly varied shapes & sizes!
      const scatteredCount = Math.max(4, Math.min(6, outcome.detachedCount || 5));
      const pool: typeof archetypes = [
        "broken-tip",
        "opposite-flank",
        "curved-hook",
        "bent-elbow",
        "splinter",
        "chunk",
      ];
      archetypes = Array.from({ length: scatteredCount }, (_, idx) =>
        idx < 2 ? pool[idx] : pickFrom(pool.slice(2))
      );
    }

    archetypes.forEach((arch, idx) => {
      detachedPieces.push(
        buildDetachedPiece({
          id: `detached_${idx}`,
          archetype: arch,
          cx,
          cy,
          dir,
          mainEndPt,
          maxAllowedLenPx: maxDetachedLenPx * (idx === 0 ? 0.92 : 0.72),
          rand,
          slotIdx: idx,
        })
      );
    });
  }

  // AUTHENTIC REAL PHÁO ĐẤT MEASUREMENT RULE:
  // ONLY measure the SINGLE LONGEST UNBROKEN PIECE with a STRICTLY STRAIGHT LINE
  // from its exact start tip to its exact far tip (never following curves or bridging detached pieces!).
  let longestCurve = primarySampled;
  let longestPieceId = "primary";

  for (const piece of detachedPieces) {
    if (piece.kind === "ribbon" && piece.endPts.length >= 2) {
      const sampled = sampleCurveByArcLength(piece.endPts, 10);
      if (sampled.totalLen > longestCurve.totalLen) {
        longestCurve = sampled;
        longestPieceId = piece.id;
      }
    }
  }

  // Build pure straight-line segment between the two extreme tips of the longest unbroken piece
  const straightStart = longestCurve.pts[0] || { x: stripStartX, y: stripStartY };
  const straightEnd =
    longestCurve.pts[longestCurve.pts.length - 1] || { x: stripEndX, y: stripEndY };
  const straightDist = Math.hypot(straightEnd.x - straightStart.x, straightEnd.y - straightStart.y);
  const measureCurve = {
    pts: [straightStart, straightEnd],
    cumLen: [0, straightDist],
    totalLen: straightDist,
  };

  return {
    dir,
    cx,
    cy,
    formation,
    formationLabel: outcome.dogHit ? "Puppy Interception!" : formationLabel,
    isCrackedBowl: formation === "curl-around" || formation === "whip-coil",
    stripStartX,
    stripStartY,
    stripEndX,
    stripEndY,
    primaryStartPts,
    primaryEndPts,
    detachedPieces,
    longestPieceId,
    measureCurve,
    chunks: buildExplosionChunks(dir, outcome.windSpeed, outcome.activePowerUp?.id === "power-throw"),
  };
}

/** Multi-layered 3D sculpted twisted Pháo Đất clay side-rim ("dây pháo") */
const SculptedClayRope: React.FC<{
  pathD: string;
  thickness: number;
  airborneOffset: number;
  mudColors: ClayDropOutcome["mud"]["colors"];
  greenGlowOpacity?: number;
}> = ({ pathD, thickness, airborneOffset, mudColors, greenGlowOpacity = 0 }) => {
  if (!pathD) return null;
  const shadowY = 6 + Math.min(22, airborneOffset * 0.65);
  const shadowOpacity = Math.max(0.16, 0.44 - airborneOffset * 0.008);

  return (
    <g>
      {greenGlowOpacity > 0.02 && (
        <path
          d={pathD}
          fill="none"
          stroke="#4ade80"
          strokeWidth={thickness + 14}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={greenGlowOpacity}
        />
      )}
      {/* Soft courtyard brick contact shadow */}
      <path
        d={pathD}
        fill="none"
        stroke={`rgba(24, 9, 2, ${shadowOpacity.toFixed(2)})`}
        strokeWidth={thickness + 5}
        strokeLinecap="round"
        strokeLinejoin="round"
        transform={`translate(0, ${shadowY.toFixed(1)})`}
      />
      {/* Deep earthy clay outer contour */}
      <path
        d={pathD}
        fill="none"
        stroke="#271206"
        strokeWidth={thickness + 4.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Main shaded cylindrical wet clay body */}
      <path
        d={pathD}
        fill="none"
        stroke={mudColors.dark}
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Mid terracotta clay volume slightly shifted upward */}
      <path
        d={pathD}
        fill="none"
        stroke={mudColors.primary}
        strokeWidth={thickness * 0.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0, -1.2)"
      />
      {/* Hand-rolled twisted clay texture striations along the rope */}
      <path
        d={pathD}
        fill="none"
        stroke={mudColors.dark}
        strokeWidth={thickness * 0.42}
        strokeLinecap="round"
        strokeDasharray="6 14 3 11"
        opacity="0.46"
        transform="translate(0, 1.4)"
      />
      {/* Sunlit wet clay specular upper ridge */}
      <path
        d={pathD}
        fill="none"
        stroke={mudColors.rim}
        strokeWidth={Math.max(2.6, thickness * 0.28)}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.72"
        transform="translate(0, -3.2)"
      />
    </g>
  );
};

export const ClayDropAndJudgeStage: React.FC<ClayDropAndJudgeStageProps> = ({
  outcome,
  activeTeam,
  onTriggerScreenShake,
  onMeasurementCommitted,
  onNextTurn,
}) => {
  const [phase, setPhase] = useState<StagePhase>("THROW");
  const [mudReleased, setMudReleased] = useState<boolean>(false);
  /** 0..1 normalized progress of mud saucer falling from centered hands to left/right ground anchor */
  const [flightT, setFlightT] = useState<number>(0);
  /** 0..1 normalized walk progress of the 0% village puppy trotting right into the landing spot */
  const [dogWalkT, setDogWalkT] = useState<number>(0);
  /** 0..1 normalized progress of the BÙM!! split-shell explosion (or dog SPLAT impact) */
  const [impactT, setImpactT] = useState<number>(0);
  /** 0..1 normalized progress of the detached clay side-rim whipping out (or dog shaking mud off) */
  const [peelT, setPeelT] = useState<number>(0);
  /** 0..1 normalized progress of the real Village Elder Judge walking & measuring along the mud side */
  const [measureT, setMeasureT] = useState<number>(0);
  /** Rhythmic step bob for the real Village Elder Judge */
  const [judgeBob, setJudgeBob] = useState<number>(0);
  const [displayMeters, setDisplayMeters] = useState<number>(0);

  const committedRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const autoNextTimerRef = useRef<number | null>(null);
  const lastTickStepRef = useRef<number>(0);
  const onNextTurnRef = useRef(onNextTurn);
  onNextTurnRef.current = onNextTurn;

  const activeChar = getPhaoDatCharacter(activeTeam.avatarId);
  const geom = useMemo(() => buildExplodedMudGeometry(outcome), [outcome]);
  const isDogHit = Boolean(outcome.dogHit);
  const isDogDodged = Boolean(outcome.dogDodged);
  const visualMoldQuality = outcome.effectiveMoldQuality ?? outcome.moldQuality;
  const mudTier = getMudConsistencyTier(visualMoldQuality);
  const mudBodyScale =
    mudTier === "raw" || mudTier === "incomplete"
      ? 0.72
      : mudTier === "half"
      ? 0.86
      : mudTier === "formed"
      ? 0.95
      : 1.04;
  const powerUpId = outcome.activePowerUp?.id || null;
  const isPowerThrow = powerUpId === "power-throw";
  const isWindShield = powerUpId === "wind-shield";
  const isLuckyBreeze = powerUpId === "lucky-breeze";
  const isDoublePoints = powerUpId === "double-points" || outcome.multiplier >= 2;

  // Preload dog & judge sprites via the deduplicated decoder so impact & judge swaps have zero flicker
  useEffect(() => {
    preloadPhaoDatSpriteUrls([
      PHAO_DAT_SPRITES.dogWalk,
      PHAO_DAT_SPRITES.dogHitMud,
      PHAO_DAT_SPRITES.dogWhimper,
      PHAO_DAT_SPRITES.judgeElder,
    ]);
  }, []);

  const stopAllAnimations = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  };

  const commitFinalScore = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    setPhase("CERTIFIED");
    setMudReleased(true);
    setFlightT(1);
    setDogWalkT(1);
    setImpactT(1);
    setPeelT(1);
    setMeasureT(1);
    setJudgeBob(0);
    setDisplayMeters(outcome.measuredMeters);

    if (isDogHit) {
      phaoDatSfx.playWrong();
    } else if (isDoublePoints || (outcome.isStraight && outcome.measuredMeters >= 7.5)) {
      phaoDatSfx.playRecordFanfare();
      phaoDatSfx.playCrowdCheer();
    } else if (outcome.isStraight && outcome.measuredMeters >= 4.0) {
      phaoDatSfx.playCorrect();
    } else {
      phaoDatSfx.playWrong();
    }
    onMeasurementCommitted(outcome);

    // Automatically return to the players' standby courtyard ~3 seconds after certifying!
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
    }
    autoNextTimerRef.current = window.setTimeout(() => {
      autoNextTimerRef.current = null;
      onNextTurnRef.current();
    }, 3000);
  };

  useEffect(() => {
    stopAllAnimations();
    committedRef.current = false;
    lastTickStepRef.current = 0;

    setPhase("THROW");
    setMudReleased(false);
    setFlightT(0);
    setDogWalkT(0);
    setImpactT(0);
    setPeelT(0);
    setMeasureT(0);
    setJudgeBob(0);
    setDisplayMeters(0);

    const startTime = performance.now();

    // Timeline milestones (ms) — gives the 0% puppy a clear comic trot-in & bonk beat!
    const windupEnd = isDogHit ? 420 : 240;
    const flightDuration = isDogHit ? 620 + outcome.height * 26 : 360 + outcome.height * 34;
    const impactStart = windupEnd + flightDuration;
    const impactDuration = isDogHit ? 820 : 580;
    const peelStart = impactStart + impactDuration;
    const peelDuration = isDogHit ? 1020 : 880;
    const measureStart = peelStart + peelDuration;
    const measureDuration = isDogHit
      ? 860
      : Math.max(1220, Math.round(900 + outcome.measuredMeters * 175));
    const certifyAt = measureStart + measureDuration + 240;

    let firedWhoosh = false;
    let firedWind = false;
    let firedDogBark = false;
    let firedImpact = false;
    let firedPeel = false;
    let firedMeasure = false;

    phaoDatSfx.playLiftHeave();

    const tick = (now: number) => {
      const elapsed = now - startTime;

      // 1. CENTERED REAL CHARACTER WINDUP -> PHÁO ĐẤT SAUCER RELEASE & WIND ARC (plus Dog Trot-In or Safe Scamper!)
      if (elapsed < impactStart) {
        if (isDogHit || isDogDodged) {
          setDogWalkT(Math.min(1, elapsed / impactStart));
          if (!firedDogBark && elapsed >= 150) {
            firedDogBark = true;
            phaoDatSfx.playDogBark();
          }
        }
        if (elapsed < windupEnd) {
          setMudReleased(false);
          setFlightT(0);
        } else {
          if (!firedWhoosh) {
            firedWhoosh = true;
            phaoDatSfx.playWhoosh();
          }
          if (!firedWind && !isDogHit && outcome.windSpeed >= 18 && !isWindShield) {
            firedWind = true;
            phaoDatSfx.playWindGust(Math.min(1, outcome.windSpeed / 40));
          }
          setMudReleased(true);
          const ft = Math.min(1, (elapsed - windupEnd) / flightDuration);
          setFlightT(ft);
        }
      }
      // 2. BÙM!! SPLIT-SHELL EXPLOSION (OR 0% DOG SPLAT HIT — NO MUD POPS OUT!)
      else if (elapsed < peelStart) {
        if (!firedImpact) {
          firedImpact = true;
          setPhase("IMPACT");
          setMudReleased(true);
          setFlightT(1);
          setDogWalkT(1);
          onTriggerScreenShake();
          if (isDogHit) {
            phaoDatSfx.playDogBonkYelp();
          } else {
            const powerIdx = isPowerThrow
              ? 4
              : outcome.isStraight
              ? Math.min(4, Math.floor(outcome.measuredMeters / 2))
              : 1;
            phaoDatSfx.playClayExplosion(powerIdx);
          }
        }
        const it = Math.min(1, Math.max(0, (elapsed - impactStart) / impactDuration));
        setImpactT(it);
      }
      // 3. DETACHED CLAY SIDE-RIM WHIPPING OUT (OR 0% PUPPY SHAKING MUD OFF INTO WHIMPER!)
      else if (elapsed < measureStart) {
        if (!firedPeel) {
          firedPeel = true;
          setPhase("PEEL");
          setImpactT(1);
          if (!isDogHit) {
            phaoDatSfx.playMudPeel();
          }
        }
        const pt = Math.min(1, Math.max(0, (elapsed - peelStart) / peelDuration));
        setPeelT(pt);
      }
      // 4. ORIGINAL VILLAGE ELDER JUDGE WALKING & MEASURING ALONG THE SETTLED CLAY SIDE!
      else if (elapsed < certifyAt) {
        if (!firedMeasure) {
          firedMeasure = true;
          setPhase("MEASURING");
          setPeelT(1);
        }
        const mt = Math.min(1, Math.max(0, (elapsed - measureStart) / measureDuration));
        setMeasureT(mt);
        setJudgeBob(Math.sin(((elapsed - measureStart) / 140) * Math.PI) * 5);

        if (isDogHit) {
          setDisplayMeters(0);
        } else {
          const curMeters = Math.min(
            outcome.measuredMeters,
            Math.round(mt * outcome.measuredMeters * 10) / 10
          );
          setDisplayMeters(curMeters);

          const tickStep = Math.floor(mt * 14);
          if (tickStep > lastTickStepRef.current && mt < 0.99) {
            lastTickStepRef.current = tickStep;
            phaoDatSfx.playRulerTick(tickStep);
          }
        }
      }
      // 5. CERTIFIED FINAL VERDICT (auto-returns to players' turn after 3 seconds)
      else {
        commitFinalScore();
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => stopAllAnimations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  const handleFastForward = () => {
    if (phase === "CERTIFIED") return;
    stopAllAnimations();
    commitFinalScore();
  };

  // ==========================================
  // CENTERED THROW & WIND-DIRECTIONAL FLIGHT COORDINATES (960 x 430)
  // ==========================================
  const dropStartY = Math.round(284 - ((outcome.height - 1) / 9) * 230);
  const midAirWindPush =
    Math.sin(flightT * Math.PI) *
    geom.dir *
    (isWindShield ? 8 : outcome.isStraight ? 16 : 56 + outcome.driftAmount * 38);
  const curMudX = CENTER_X + (geom.cx - CENTER_X) * flightT + midAirWindPush;
  const curMudY = dropStartY + (geom.cy - dropStartY) * (flightT * flightT);
  const curMudRot = isWindShield
    ? Math.sin(flightT * Math.PI) * 4 * geom.dir
    : outcome.isStraight
    ? Math.sin(flightT * Math.PI) * 10 * geom.dir
    : geom.dir * flightT * (26 + outcome.driftAmount * 32);
  const mudShadowScale = 0.35 + flightT * 0.65;

  const showChar = phase === "THROW" || phase === "IMPACT";
  const charCenterOffsetX =
    phase === "IMPACT" ? -geom.dir * 26 : mudReleased ? -geom.dir * 16 : 0;
  const charY =
    phase === "IMPACT"
      ? 136
      : mudReleased
      ? 122
      : Math.round(142 - ((outcome.height - 1) / 9) * 58);

  // Combine IMPACT late burst + PEEL whip into one seamless 0..1 rim animation progress!
  // During IMPACT (0.25..1.0), the side rim starts tearing loose & shooting out (0 -> 0.24)
  // During PEEL (0..1.0), it whips dynamically to its exact final formation (0.24 -> 1.0)!
  const combinedRimT =
    phase === "THROW"
      ? 0
      : phase === "IMPACT"
      ? Math.max(0, (impactT - 0.22) / 0.78) * 0.24
      : phase === "PEEL"
      ? 0.24 + peelT * 0.76
      : 1;

  const primaryMorphed = useMemo(
    () =>
      morphWhipSpline(
        geom.primaryStartPts,
        geom.primaryEndPts,
        combinedRimT,
        geom.formation === "straight" ? 42 : geom.formation === "curve" ? 54 : 64
      ),
    [geom, combinedRimT]
  );

  const primaryRopePath = useMemo(
    () => pointsToSmoothSvgPath(primaryMorphed.pts),
    [primaryMorphed.pts]
  );

  const detachedRenderables = useMemo(() => {
    return geom.detachedPieces.map((piece) => {
      if (piece.kind === "chunk" && piece.chunkStart && piece.chunkEnd) {
        const eased = easeOutCubic(combinedRimT);
        const arc = Math.sin(combinedRimT * Math.PI) * piece.whipLift;
        const x = piece.chunkStart.x + (piece.chunkEnd.x - piece.chunkStart.x) * eased;
        const y = piece.chunkStart.y + (piece.chunkEnd.y - piece.chunkStart.y) * eased - arc;
        const rot = (piece.chunkRot || 0) * eased;
        return {
          piece,
          kind: "chunk" as const,
          x,
          y,
          rot,
          airborne: arc,
        };
      }
      const morphed = morphWhipSpline(piece.startPts, piece.endPts, combinedRimT, piece.whipLift);
      return {
        piece,
        kind: "ribbon" as const,
        pathD: pointsToSmoothSvgPath(morphed.pts),
        airborne: morphed.avgAirborne,
      };
    });
  }, [geom.detachedPieces, combinedRimT]);

  // Split-shell explosion progress (0 -> 1 during IMPACT)
  const splitProg = phase === "IMPACT" ? easeOutCubic(Math.min(1, impactT * 1.15)) : 1;
  const settledBodyOpacity =
    phase === "THROW"
      ? 0
      : phase === "IMPACT"
      ? Math.max(0, (impactT - 0.48) / 0.52)
      : 1;

  // Authentic strictly STRAIGHT end-to-end live measurement slice!
  const judgeProgress = phase === "CERTIFIED" ? 1 : measureT;
  const liveMeasureSlice = useMemo(
    () => sliceCurveByArcFraction(geom.measureCurve, judgeProgress),
    [geom.measureCurve, judgeProgress]
  );
  const measureStartPt = geom.measureCurve.pts[0] || { x: geom.stripStartX, y: geom.stripStartY };
  const measureTipPt = liveMeasureSlice.tip;

  // Real Village Elder Judge walks right behind/above the live end-to-end measuring tip!
  const judgeTipX = isDogHit
    ? geom.cx - geom.dir * (170 - 52 * judgeProgress)
    : measureTipPt.x;
  const judgeTipY = isDogHit ? geom.cy + 12 : measureTipPt.y;
  const judgeGroupX = Math.min(
    766,
    Math.max(22, judgeTipX - (geom.dir === 1 ? 76 : 96))
  );
  const judgeGroupY = Math.max(
    26,
    judgeTipY - 246 + (phase === "MEASURING" ? judgeBob : 0)
  );
  const speechShiftX =
    judgeGroupX < 64 ? 46 : judgeGroupX > 710 ? -42 : 0;

  // Position the BIG live measurement number right next to the active measurement line (never clipped!)
  const liveReadoutX = isDogHit
    ? Math.max(120, Math.min(840, geom.cx))
    : Math.max(115, Math.min(845, liveMeasureSlice.mid.x));
  const liveReadoutY = isDogHit
    ? Math.min(416, geom.cy + 78)
    : Math.min(416, Math.max(liveMeasureSlice.mid.y, measureTipPt.y) + 56);

  const elderSpeech = isDogHit
    ? phase === "MEASURING"
      ? "Oh no! The puppy!!"
      : "Hit the puppy! 0.0 m!"
    : isDogDodged
    ? phase === "MEASURING"
      ? "Missed the puppy!"
      : "Safe puppy! ×2!!"
    : phase === "MEASURING"
    ? geom.detachedPieces.length > 0
      ? "Longest piece only..."
      : "Measuring..."
    : geom.detachedPieces.length > 0
    ? outcome.measuredMeters >= 8.5
      ? "Huge unbroken piece!"
      : "Longest unbroken!"
    : !outcome.isStraight
    ? "Wind curled it!"
    : outcome.measuredMeters >= 9.0
    ? "LEGENDARY!"
    : "Clean unbroken!";

  // Dog Mode puppy walking & impact/dodge cartoon animation transforms
  const dogStartX = geom.dir === 1 ? 885 : 75;
  const dogCurX = dogStartX + (geom.cx - dogStartX) * dogWalkT;
  const dogWalkHopY = -Math.abs(Math.sin(dogWalkT * Math.PI * 5.5)) * 13;
  const dogWalkTilt = Math.sin(dogWalkT * Math.PI * 5.5) * 6;
  // dog-walk.png naturally faces LEFT; when walking RIGHT (geom.dir === -1), flip horizontally!
  const dogFaceScaleX = geom.dir === 1 ? 1 : -1;

  // When the player MISSED the puppy (isDogDodged), the puppy trots safely AWAY from the drop zone onto the clear side!
  const dogSafeEndX = geom.dir === 1 ? 92 : 868;
  const rawDodgeStartX =
    typeof outcome.dogStartPosX === "number"
      ? 480 + outcome.dogStartPosX * 360
      : geom.dir === 1
      ? 240
      : 720;
  const dogDodgeStartX =
    Math.abs(rawDodgeStartX - geom.cx) < 150
      ? geom.dir === 1
        ? 250
        : 710
      : Math.max(85, Math.min(875, rawDodgeStartX));
  const dogDodgeX =
    phase === "THROW"
      ? dogDodgeStartX + (dogSafeEndX - dogDodgeStartX) * easeOutCubic(dogWalkT)
      : dogSafeEndX;
  const dogDodgeFaceScaleX = dogSafeEndX < dogDodgeStartX ? 1 : -1;
  const dogDodgeHopY =
    phase === "THROW"
      ? -Math.abs(Math.sin(dogWalkT * Math.PI * 5)) * 12
      : phase === "IMPACT"
      ? -Math.abs(Math.sin(impactT * Math.PI * 2)) * 16
      : 0;

  // Impact squash-and-stretch on the puppy under the mud mound
  let dogImpactScaleX = 1;
  let dogImpactScaleY = 1;
  let dogShakeX = 0;
  if (isDogHit && phase === "IMPACT") {
    if (impactT < 0.22) {
      const k = Math.sin((impactT / 0.22) * Math.PI * 0.5);
      dogImpactScaleX = 1 + 0.24 * k;
      dogImpactScaleY = 1 - 0.26 * k;
    } else {
      const k = (impactT - 0.22) / 0.78;
      const rebound = Math.sin(k * Math.PI * 2.2) * Math.exp(-k * 3.2);
      dogImpactScaleX = 1 - rebound * 0.14;
      dogImpactScaleY = 1 + rebound * 0.16;
      dogShakeX = Math.sin(k * Math.PI * 10) * (1 - k) * 6;
    }
  } else if (isDogHit && phase === "PEEL" && peelT < 0.52) {
    // Puppy wiggles hard trying to shake the mud pile off!
    dogShakeX = Math.sin(peelT * Math.PI * 16) * 7;
    dogImpactScaleX = 1 + Math.sin(peelT * Math.PI * 8) * 0.04;
    dogImpactScaleY = 1 - Math.sin(peelT * Math.PI * 8) * 0.04;
  }
  const showDogWhimper =
    isDogHit &&
    ((phase === "PEEL" && peelT >= 0.52) || phase === "MEASURING" || phase === "CERTIFIED");
  const dogWhimperShiverX = showDogWhimper
    ? Math.sin((phase === "PEEL" ? peelT : measureT) * Math.PI * 14) *
      (phase === "CERTIFIED" ? 0 : 2.5)
    : 0;

  return (
    <div
      onClick={phase !== "CERTIFIED" ? handleFastForward : undefined}
      className="h-full w-full flex flex-col justify-end relative overflow-visible select-none"
    >
      <div className="flex-1 min-h-0 w-full flex flex-col justify-end gap-2 pb-1 relative overflow-visible">
        <div className="flex-1 min-h-0 w-full flex items-end justify-center relative overflow-visible">
          <svg
            viewBox="0 0 960 430"
            className="w-full h-auto max-h-[68vh] select-none overflow-visible"
            role="img"
            aria-label="Authentic 2D Phao Dat throw, split-shell clay explosion, whipping clay side-rim formation, and Village Elder Judge measurement"
          >
            <defs>
              <linearGradient id="claySaucerOuter" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={outcome.mud.colors.rim} />
                <stop offset="32%" stopColor={outcome.mud.colors.light} />
                <stop offset="70%" stopColor={outcome.mud.colors.primary} />
                <stop offset="100%" stopColor={outcome.mud.colors.dark} />
              </linearGradient>
              <radialGradient id="clayFlatPadGrad" cx="44%" cy="38%" r="62%">
                <stop offset="0%" stopColor={outcome.mud.colors.rim} />
                <stop offset="52%" stopColor={outcome.mud.colors.light} />
                <stop offset="86%" stopColor={outcome.mud.colors.primary} />
                <stop offset="100%" stopColor={outcome.mud.colors.dark} />
              </radialGradient>
              <radialGradient id="crackedBowlInterior" cx="46%" cy="54%" r="58%">
                <stop offset="0%" stopColor={outcome.mud.colors.light} />
                <stop offset="58%" stopColor={outcome.mud.colors.primary} />
                <stop offset="100%" stopColor="#32190a" />
              </radialGradient>
              <linearGradient id="crackedBowlExterior" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={outcome.mud.colors.primary} />
                <stop offset="65%" stopColor={outcome.mud.colors.dark} />
                <stop offset="100%" stopColor="#241005" />
              </linearGradient>
              <radialGradient id="windShieldDomeGrad" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.34" />
                <stop offset="68%" stopColor="#0ea5e9" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.58" />
              </radialGradient>
            </defs>

            {/* 1. REAL ILLUSTRATED CHARACTER SPRITE — STAYS CENTERED (CENTER_X = 480) */}
            {showChar && (
              <g
                transform={`translate(${CENTER_X + charCenterOffsetX}, ${charY})`}
                style={{ transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)" }}
              >
                <ellipse cx="0" cy="252" rx="70" ry="12" fill="rgba(35,14,3,0.38)" />
                {isPowerThrow && (
                  <ellipse
                    cx="0"
                    cy="250"
                    rx="82"
                    ry="16"
                    fill="none"
                    stroke="#facc15"
                    strokeWidth="4"
                    strokeDasharray="12 8"
                    opacity="0.85"
                  />
                )}
                <g transform={`scale(${geom.dir}, 1)`}>
                  <image
                    href={
                      !mudReleased
                        ? getCharacterThrowPoseImg(activeChar, outcome.height)
                        : activeChar.avatarImg
                    }
                    x="-105"
                    y="0"
                    width="210"
                    height="252"
                    preserveAspectRatio="xMidYMax meet"
                  />
                </g>
              </g>
            )}

            {/* 1B. 0% SPECIAL EVENT: VILLAGE PUPPY HAPPILY WALKING INTO THE THROW TARGET! */}
            {isDogHit && phase === "THROW" && (
              <g transform={`translate(${dogCurX.toFixed(1)}, ${(geom.cy + 16).toFixed(1)})`}>
                <ellipse
                  cx="0"
                  cy="16"
                  rx="62"
                  ry="14"
                  fill="rgba(26, 9, 2, 0.34)"
                />
                <g
                  transform={`translate(0, ${dogWalkHopY.toFixed(1)}) rotate(${(
                    dogWalkTilt * dogFaceScaleX
                  ).toFixed(1)}) scale(${dogFaceScaleX}, 1)`}
                >
                  <image
                    href={PHAO_DAT_SPRITES.dogWalk}
                    x="-82"
                    y="-124"
                    width="164"
                    height="136"
                    preserveAspectRatio="xMidYMax meet"
                  />
                </g>
                {/* Cheerful clueless puppy bark bubble while trotting right under the falling mud */}
                {dogWalkT > 0.14 && dogWalkT < 0.9 && (
                  <g transform="translate(0, -138)">
                    <rect
                      x="-48"
                      y="-28"
                      width="96"
                      height="30"
                      rx="12"
                      fill="#fffbeb"
                      stroke="#78350f"
                      strokeWidth="2.8"
                    />
                    <text
                      x="0"
                      y="-8"
                      textAnchor="middle"
                      fill="#b45309"
                      style={{ fontSize: 15, fontWeight: 900, fontFamily: "system-ui, sans-serif" }}
                    >
                      Arf! Arf!
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* 1C. DOG MODE DODGED (×2!): PUPPY SCAMPERS SAFELY OUT OF THE DROP ZONE AND CHEERS! */}
            {isDogDodged && (
              <g transform={`translate(${dogDodgeX.toFixed(1)}, ${(geom.cy + 16).toFixed(1)})`}>
                <ellipse
                  cx="0"
                  cy="16"
                  rx="54"
                  ry="12"
                  fill="rgba(26, 9, 2, 0.30)"
                />
                <g
                  transform={`translate(0, ${dogDodgeHopY.toFixed(1)}) scale(${
                    phase === "THROW" ? dogDodgeFaceScaleX : geom.dir === 1 ? -1 : 1
                  }, 1)`}
                >
                  <image
                    href={PHAO_DAT_SPRITES.dogWalk}
                    x="-74"
                    y="-112"
                    width="148"
                    height="122"
                    preserveAspectRatio="xMidYMax meet"
                  />
                </g>
                {phase !== "THROW" && (
                  <g transform="translate(0, -126)">
                    <rect
                      x="-54"
                      y="-28"
                      width="108"
                      height="30"
                      rx="12"
                      fill="#fef08a"
                      stroke="#78350f"
                      strokeWidth="2.8"
                    />
                    <text
                      x="0"
                      y="-8"
                      textAnchor="middle"
                      fill="#7c2d12"
                      style={{ fontSize: 15, fontWeight: 900, fontFamily: "system-ui, sans-serif" }}
                    >
                      Safe! ×2!
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* 2. MID-AIR FALLING HOLLOW-RIMMED PHÁO ĐẤT CLAY SAUCER */}
            {phase === "THROW" && mudReleased && (
              <g>
                {outcome.windSpeed >= 18 && (
                  <g opacity={isWindShield ? "0.45" : "0.75"}>
                    {[0, 1, 2].map((idx) => (
                      <path
                        key={idx}
                        d={
                          geom.dir === 1
                            ? `M ${curMudX - 165 - idx * 20},${curMudY - 18 + idx * 20} Q ${curMudX - 105},${curMudY - 26 + idx * 20} ${curMudX - 66},${curMudY - 14 + idx * 20}`
                            : `M ${curMudX + 165 + idx * 20},${curMudY - 18 + idx * 20} Q ${curMudX + 105},${curMudY - 26 + idx * 20} ${curMudX + 66},${curMudY - 14 + idx * 20}`
                        }
                        fill="none"
                        stroke={isLuckyBreeze ? "#86efac" : "#e0f2fe"}
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeDasharray="16 9"
                      />
                    ))}
                  </g>
                )}

                {isLuckyBreeze && (
                  <g opacity="0.88">
                    <path
                      d={`M ${curMudX - geom.dir * 130},${curMudY - 24} Q ${curMudX - geom.dir * 70},${curMudY - 40} ${curMudX - geom.dir * 20},${curMudY - 10}`}
                      fill="none"
                      stroke="#4ade80"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      d={`M ${curMudX - geom.dir * 115},${curMudY + 18} Q ${curMudX - geom.dir * 55},${curMudY + 4} ${curMudX - geom.dir * 15},${curMudY + 20}`}
                      fill="none"
                      stroke="#86efac"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {/* Ground landing shadow */}
                <ellipse
                  cx={geom.cx}
                  cy={geom.cy + 16}
                  rx={Math.round(86 * mudShadowScale)}
                  ry={Math.round(28 * mudShadowScale)}
                  fill="rgba(26, 9, 2, 0.36)"
                />

                {/* Authentic Upside-Down Hollow-Rimmed Pháo Đất Clay Saucer Dropping Fast */}
                <g transform={`translate(${curMudX}, ${curMudY}) rotate(${curMudRot})`}>
                  {isPowerThrow && (
                    <g>
                      <path
                        d="M -38,-46 L -22,-82 L -36,-80 L -16,-116"
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M 36,-44 L 22,-78 L 36,-76 L 18,-112"
                        fill="none"
                        stroke="#facc15"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <ellipse
                        cx="0"
                        cy="-6"
                        rx="96"
                        ry="46"
                        fill="rgba(250, 204, 21, 0.24)"
                        stroke="#fde047"
                        strokeWidth="3.5"
                        strokeDasharray="10 6"
                      />
                    </g>
                  )}

                  {/* Fast downward motion lines */}
                  <line
                    x1="-36"
                    y1="-40"
                    x2="-42"
                    y2="-68"
                    stroke={isPowerThrow ? "#fef08a" : "rgba(255,255,255,0.7)"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1="34"
                    y1="-40"
                    x2="28"
                    y2="-66"
                    stroke={isPowerThrow ? "#fef08a" : "rgba(255,255,255,0.7)"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />

                  {/* Pháo Đất Mud in Mid-Air — Exact Consistency Match (25% Incomplete Lumpy Mud -> 100% Perfect Saucer!) */}
                  <g transform={`scale(${mudBodyScale})`}>
                    {mudTier === "raw" || mudTier === "incomplete" ? (
                      /* INCOMPLETE / RAW MUD (e.g. 25%): Asymmetric jagged lump with missing right wall, deep cracks & falling clay crumbs! */
                      <g>
                        {/* Trailing loose mud crumbs crumbling off in mid-air */}
                        <circle cx="-48" cy="-34" r="5" fill={outcome.mud.colors.dark} stroke="#241005" strokeWidth="2.2" />
                        <circle cx="38" cy="-42" r="4.5" fill={outcome.mud.colors.primary} stroke="#241005" strokeWidth="2" />
                        <circle cx="-12" cy="-52" r="4" fill={outcome.mud.colors.dark} stroke="#241005" strokeWidth="1.8" />
                        <circle cx="56" cy="-18" r="5.5" fill={outcome.mud.colors.primary} stroke="#241005" strokeWidth="2.2" />
                        <circle cx="-66" cy="-12" r="3.8" fill={outcome.mud.colors.dark} stroke="#241005" strokeWidth="1.8" />

                        {/* Asymmetric incomplete half-shaped clay body with missing broken bite on right side */}
                        <path
                          d="M -78,6 C -80,-22 -42,-36 -4,-34 C 24,-33 44,-24 54,-12 L 66,-18 C 78,-10 82,4 72,16 L 56,10 L 44,24 C 12,30 -44,29 -78,6 Z"
                          fill="url(#claySaucerOuter)"
                          stroke="#241005"
                          strokeWidth="4.6"
                          strokeLinejoin="round"
                        />
                        {/* Lumpy unfinished clay bulge on top */}
                        <path
                          d="M 10,-22 Q 30,-34 50,-20 Q 54,-4 30,2 Q 10,0 10,-22 Z"
                          fill={outcome.mud.colors.primary}
                          stroke="#241005"
                          strokeWidth="3.2"
                        />
                        {/* Broken ragged incomplete rim (only partial left side formed) */}
                        <path
                          d="M -72,9 C -56,22 -14,26 26,21"
                          fill="none"
                          stroke={outcome.mud.colors.dark}
                          strokeWidth="7.5"
                          strokeLinecap="round"
                        />
                        {/* Deep dark cracks splitting across the incomplete mud */}
                        <path
                          d="M -42,-16 L -22,2 L -30,20 M 6,-18 L 16,4 L 2,22 M 40,-10 L 48,8"
                          fill="none"
                          stroke="#241005"
                          strokeWidth="3.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    ) : mudTier === "half" ? (
                      /* HALF-FORMED MUD (35%..64%, e.g. 50%): Bumpy uneven saucer with hairline cracks & rough rim */
                      <g>
                        <circle cx="-42" cy="-36" r="4" fill={outcome.mud.colors.primary} stroke="#241005" strokeWidth="1.8" />
                        <circle cx="34" cy="-42" r="3.6" fill={outcome.mud.colors.dark} stroke="#241005" strokeWidth="1.8" />
                        <path
                          d="M -82,6 C -84,-22 -46,-35 -4,-33 C 38,-35 80,-22 82,4 C 82,20 44,28 0,27 C -46,28 -82,22 -82,6 Z"
                          fill="url(#claySaucerOuter)"
                          stroke="#241005"
                          strokeWidth="4.4"
                        />
                        {/* Patchy uneven side-rim */}
                        <ellipse
                          cx="0"
                          cy="8"
                          rx="78"
                          ry="16"
                          fill="none"
                          stroke={outcome.mud.colors.dark}
                          strokeWidth="7"
                          strokeDasharray="46 8 34 6"
                        />
                        <path
                          d="M -36,-14 L -22,4 L -28,18 M 24,-12 L 34,6"
                          fill="none"
                          stroke="#241005"
                          strokeWidth="3.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.88"
                        />
                      </g>
                    ) : (
                      /* FORMED (75%) & PERFECT (90%..100%): Full symmetrical Pháo Đất saucer — Perfect glows with golden sparkles! */
                      <g>
                        {mudTier === "perfect" && (
                          <ellipse
                            cx="0"
                            cy="-2"
                            rx="92"
                            ry="38"
                            fill="rgba(250, 204, 21, 0.16)"
                            stroke="#fde047"
                            strokeWidth="2.8"
                            strokeDasharray="12 8"
                            opacity="0.85"
                          />
                        )}
                        <path
                          d="M -84,6 C -84,-24 -44,-34 0,-34 C 44,-34 84,-24 84,6 C 84,22 46,28 0,28 C -46,28 -84,22 -84,6 Z"
                          fill="url(#claySaucerOuter)"
                          stroke="#241005"
                          strokeWidth="4.2"
                        />
                        {/* Thick rolled clay side-rim ("dây pháo") wrapping the bottom edge */}
                        <ellipse
                          cx="0"
                          cy="8"
                          rx="80"
                          ry="17"
                          fill="none"
                          stroke={outcome.mud.colors.dark}
                          strokeWidth="8"
                        />
                        <ellipse
                          cx="0"
                          cy="6"
                          rx="76"
                          ry="14"
                          fill="none"
                          stroke={mudTier === "perfect" ? "#fde68a" : outcome.mud.colors.rim}
                          strokeWidth={mudTier === "perfect" ? "4.2" : "3.6"}
                          opacity={mudTier === "perfect" ? "0.9" : "0.72"}
                        />
                        {/* Smooth sculpted top highlight */}
                        <path
                          d="M -48,-18 C -20,-26 20,-26 48,-18"
                          fill="none"
                          stroke={mudTier === "perfect" ? "#fef9c3" : outcome.mud.colors.rim}
                          strokeWidth={mudTier === "perfect" ? "5.2" : "4.5"}
                          strokeLinecap="round"
                          opacity={mudTier === "perfect" ? "0.85" : "0.6"}
                        />
                        {mudTier === "perfect" && (
                          <g>
                            {[
                              { x: -64, y: -36, s: 0.9 },
                              { x: 0, y: -46, s: 1.05 },
                              { x: 64, y: -34, s: 0.85 },
                            ].map((st, idx) => (
                              <path
                                key={idx}
                                d="M 0,-10 L 2.8,-2.8 L 10,0 L 2.8,2.8 L 0,10 L -2.8,2.8 L -10,0 L -2.8,-2.8 Z"
                                transform={`translate(${st.x}, ${st.y}) scale(${st.s})`}
                                fill="#fef9c3"
                                stroke="#ca8a04"
                                strokeWidth="1.4"
                              />
                            ))}
                          </g>
                        )}
                      </g>
                    )}
                  </g>

                  {isWindShield && (
                    <g>
                      <ellipse
                        cx="0"
                        cy="-4"
                        rx="102"
                        ry="52"
                        fill="url(#windShieldDomeGrad)"
                        stroke="#7dd3fc"
                        strokeWidth="4.5"
                      />
                      <ellipse
                        cx="0"
                        cy="-4"
                        rx="110"
                        ry="58"
                        fill="none"
                        stroke="#e0f2fe"
                        strokeWidth="2.5"
                        strokeDasharray="14 8"
                        opacity="0.85"
                      />
                    </g>
                  )}
                </g>
              </g>
            )}

            {/* 3-DOG. 0% SPECIAL EVENT: PUPPY HIT BY MUD -> SHAKES OFF -> WHIMPERS (ZERO MUD POP-OUT!) */}
            {isDogHit && phase !== "THROW" && (
              <g>
                {!showDogWhimper ? (
                  /* Puppy Squished Under Giant Mud Mound with Juicy Squash-and-Stretch & Comic Burst! */
                  <g
                    transform={`translate(${(geom.cx + dogShakeX).toFixed(1)}, ${(
                      geom.cy + 26
                    ).toFixed(1)})`}
                  >
                    <ellipse cx="0" cy="14" rx="108" ry="22" fill="rgba(26, 9, 2, 0.38)" />
                    <g
                      transform={`scale(${(dogFaceScaleX * dogImpactScaleX).toFixed(
                        3
                      )}, ${dogImpactScaleY.toFixed(3)})`}
                    >
                      <image
                        href={PHAO_DAT_SPRITES.dogHitMud}
                        x="-126"
                        y="-154"
                        width="252"
                        height="168"
                        preserveAspectRatio="xMidYMax meet"
                      />
                    </g>

                    {/* Playful comic BONK!! / WOOF?! pop text during impact */}
                    {phase === "IMPACT" && (
                      <text
                        x="0"
                        y={-158 - impactT * 22}
                        textAnchor="middle"
                        fill="#fef08a"
                        stroke="#991b1b"
                        strokeWidth="6.5"
                        paintOrder="stroke"
                        opacity={Math.max(0, 1 - Math.max(0, impactT - 0.58) * 2.4)}
                        style={{
                          fontSize: Math.round(38 + impactT * 10),
                          fontWeight: 900,
                          fontFamily: "system-ui, sans-serif",
                        }}
                      >
                        BONK!! WOOF?!
                      </text>
                    )}
                  </g>
                ) : (
                  /* Dazed Puppy Flat & Whimpering Beside an Unexploded Mud Lump (NO Side-Rim Popped Out!) */
                  <g>
                    {/* Small unpopped dull clay lump slid harmlessly aside (no ribbon!) */}
                    <g transform={`translate(${(geom.cx + geom.dir * 116).toFixed(1)}, ${(geom.cy + 24).toFixed(1)})`}>
                      <ellipse cx="0" cy="12" rx="46" ry="13" fill="rgba(24, 9, 2, 0.32)" />
                      <path
                        d="M -42,4 C -40,-16 -18,-26 4,-24 C 28,-22 44,-10 42,6 C 38,16 18,20 -2,20 C -24,20 -42,14 -42,4 Z"
                        fill="url(#clayFlatPadGrad)"
                        stroke="#261105"
                        strokeWidth="3.2"
                      />
                      <path
                        d="M -18,-6 L -4,0 L 12,-8"
                        fill="none"
                        stroke="#3b1d0a"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </g>

                    {/* Whimpering puppy flat on the courtyard bricks */}
                    <g
                      transform={`translate(${(geom.cx + dogWhimperShiverX).toFixed(1)}, ${(
                        geom.cy + 26
                      ).toFixed(1)})`}
                    >
                      <ellipse cx="0" cy="12" rx="92" ry="18" fill="rgba(26, 9, 2, 0.36)" />
                      <g transform={`scale(${dogFaceScaleX}, 1)`}>
                        <image
                          href={PHAO_DAT_SPRITES.dogWhimper}
                          x="-106"
                          y="-132"
                          width="212"
                          height="144"
                          preserveAspectRatio="xMidYMax meet"
                        />
                      </g>

                      {/* Floating comic dizzy stars & whimper cue above puppy */}
                      <g transform="translate(0, -132)">
                        <text
                          x="-36"
                          y="4"
                          textAnchor="middle"
                          fill="#facc15"
                          stroke="#78350f"
                          strokeWidth="3"
                          paintOrder="stroke"
                          style={{ fontSize: 22, fontWeight: 900 }}
                        >
                          ★
                        </text>
                        <text
                          x="0"
                          y="-10"
                          textAnchor="middle"
                          fill="#fef08a"
                          stroke="#78350f"
                          strokeWidth="3"
                          paintOrder="stroke"
                          style={{ fontSize: 18, fontWeight: 900 }}
                        >
                          ✦
                        </text>
                        <text
                          x="36"
                          y="2"
                          textAnchor="middle"
                          fill="#fb923c"
                          stroke="#78350f"
                          strokeWidth="3"
                          paintOrder="stroke"
                          style={{ fontSize: 20, fontWeight: 900 }}
                        >
                          ★
                        </text>
                      </g>
                    </g>
                  </g>
                )}
              </g>
            )}

            {/* 3. AUTHENTIC PHÁO ĐẤT EXPLOSION + SETTLED CLAY BODY + WHIPPING DETACHED SIDE-RIM! (Skipped on 0% Dog Hit) */}
            {!isDogHit && phase !== "THROW" && (
              <g>
                {/* 3A. SETTLED CENTER CLAY BODY (Flattened Oval Pad for Straight/Curve OR Cracked Hollow Bowl for Curl/Coil!) */}
                {settledBodyOpacity > 0.02 && (
                  <g opacity={settledBodyOpacity}>
                    {geom.isCrackedBowl ? (
                      /* CRACKED DARK HOLLOW CLAY BOWL SHELL (Matches Reference Image 3!) */
                      <g transform={`translate(${geom.cx}, ${geom.cy})`}>
                        {/* Soft ground shadow under cracked bowl */}
                        <ellipse cx="0" cy="22" rx="86" ry="26" fill="rgba(20, 8, 2, 0.42)" />
                        {/* Outer curved cracked bowl base */}
                        <path
                          d="M -78,-4 C -74,26 -42,36 0,36 C 42,36 74,24 78,-6 C 68,-14 54,-28 36,-32 C 12,-24 -16,-24 -42,-30 C -60,-24 -72,-14 -78,-4 Z"
                          fill="url(#crackedBowlExterior)"
                          stroke="#1f0d04"
                          strokeWidth="3.8"
                          strokeLinejoin="round"
                        />
                        {/* Hollow concave cracked interior bowl wall */}
                        <path
                          d="M -72,-6 L -60,-18 L -46,-26 L -28,-22 L -10,-28 L 10,-24 L 28,-32 L 46,-26 L 62,-20 L 72,-8 C 58,12 30,22 0,22 C -32,22 -58,12 -72,-6 Z"
                          fill="url(#crackedBowlInterior)"
                          stroke="#2b1407"
                          strokeWidth="3"
                          strokeLinejoin="round"
                        />
                        {/* Jagged torn clay rim highlights (rough fractured clay edge) */}
                        <path
                          d="M -72,-6 L -60,-18 L -46,-26 L -28,-22 L -10,-28 L 10,-24 L 28,-32 L 46,-26 L 62,-20 L 72,-8"
                          fill="none"
                          stroke={outcome.mud.colors.rim}
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.82"
                        />
                        {/* Branching natural drying/impact clay cracks inside & outside the shell */}
                        <path
                          d="M -42,-8 L -28,2 L -14,-4 M -28,2 L -20,14 M 18,-14 L 28,-2 L 42,-8 M 6,10 L 18,18 M -10,24 L -4,32 M 34,14 L 46,20"
                          fill="none"
                          stroke="#1e0c03"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          opacity="0.78"
                        />
                      </g>
                    ) : (
                      /* FLATTENED PRESSED OVAL CLAY PANCAKE PAD (Matches Reference Image 2!) */
                      <g transform={`translate(${geom.cx}, ${geom.cy})`}>
                        {/* Soft ground shadow */}
                        <ellipse cx="0" cy="14" rx="84" ry="34" fill="rgba(22, 9, 2, 0.36)" />
                        {/* Thick flattened oval clay slab */}
                        <path
                          d="M -76,2 C -78,-22 -48,-36 -4,-36 C 42,-36 78,-20 76,6 C 74,26 42,36 -2,36 C -48,36 -74,24 -76,2 Z"
                          fill="url(#clayFlatPadGrad)"
                          stroke="#261105"
                          strokeWidth="3.8"
                          strokeLinejoin="round"
                        />
                        {/* Pressed lower bevel lip */}
                        <path
                          d="M -72,8 C -56,26 -24,33 2,33 C 34,33 62,24 72,10"
                          fill="none"
                          stroke={outcome.mud.colors.dark}
                          strokeWidth="4.2"
                          strokeLinecap="round"
                          opacity="0.65"
                        />
                        {/* Subtle pressed surface highlights & hairline clay fissures */}
                        <path
                          d="M -46,-16 C -18,-24 18,-22 44,-14"
                          fill="none"
                          stroke={outcome.mud.colors.rim}
                          strokeWidth="4"
                          strokeLinecap="round"
                          opacity="0.48"
                        />
                        <path
                          d="M -48,4 L -32,8 L -20,2 M 18,-10 L 34,-4 L 44,-8 M -10,16 L 8,19"
                          fill="none"
                          stroke="#3b1d0a"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          opacity="0.55"
                        />
                      </g>
                    )}
                  </g>
                )}

                {/* 3B. REAL-TIME 60FPS WHIPPING CLAY SIDE-RIM + VARIED DETACHED PIECES!
                    Only the SINGLE LONGEST UNBROKEN piece is ever measured; broken/detached pieces are clearly separated and never counted! */}
                {combinedRimT > 0.01 && (
                  <g>
                    {/* Varied detached / broken pieces (0, 1, 2, 3, or scattered chunks/hooks/splinters) — dimmed slightly during measuring so students clearly see they are excluded! */}
                    {detachedRenderables.map((item) => {
                      const isExcludedDim =
                        (phase === "MEASURING" || phase === "CERTIFIED") &&
                        item.piece.id !== geom.longestPieceId;
                      if (item.kind === "chunk") {
                        const shadowY = 5 + Math.min(18, item.airborne * 0.55);
                        return (
                          <g
                            key={item.piece.id}
                            opacity={isExcludedDim ? 0.68 : 1}
                            style={{ transition: "opacity 280ms ease-out" }}
                          >
                            <g
                              transform={`translate(${item.x.toFixed(1)}, ${(
                                item.y + shadowY
                              ).toFixed(1)}) rotate(${item.rot.toFixed(1)}) scale(${(
                                item.piece.chunkScale || 1
                              ).toFixed(2)})`}
                            >
                              <polygon
                                points={item.piece.chunkPoly}
                                fill="rgba(24, 9, 2, 0.36)"
                              />
                            </g>
                            <g
                              transform={`translate(${item.x.toFixed(1)}, ${item.y.toFixed(
                                1
                              )}) rotate(${item.rot.toFixed(1)}) scale(${(
                                item.piece.chunkScale || 1
                              ).toFixed(2)})`}
                            >
                              <polygon
                                points={item.piece.chunkPoly}
                                fill={outcome.mud.colors.primary}
                                stroke="#271206"
                                strokeWidth="3.2"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M -8,-5 Q 0,-9 8,-4"
                                fill="none"
                                stroke={outcome.mud.colors.rim}
                                strokeWidth="2.4"
                                strokeLinecap="round"
                                opacity="0.68"
                              />
                            </g>
                          </g>
                        );
                      }

                      return (
                        <g
                          key={item.piece.id}
                          opacity={isExcludedDim ? 0.72 : 1}
                          style={{ transition: "opacity 280ms ease-out" }}
                        >
                          <SculptedClayRope
                            pathD={item.pathD}
                            thickness={item.piece.thickness}
                            airborneOffset={item.airborne}
                            mudColors={outcome.mud.colors}
                          />
                        </g>
                      );
                    })}

                    {/* Single longest unbroken clay side-rim (measured end-to-end!) */}
                    <SculptedClayRope
                      pathD={primaryRopePath}
                      thickness={geom.formation === "curl-around" ? 15.5 : 15}
                      airborneOffset={primaryMorphed.avgAirborne}
                      mudColors={outcome.mud.colors}
                      greenGlowOpacity={
                        isLuckyBreeze && phase === "PEEL"
                          ? 0.34 * (1 - peelT * 0.65)
                          : (phase === "MEASURING" || phase === "CERTIFIED") &&
                            geom.detachedPieces.length > 0 &&
                            geom.longestPieceId === "primary"
                          ? 0.22
                          : 0
                      }
                    />
                  </g>
                )}

                {/* 3C. AUTHENTIC SPLIT-SHELL CLAY EXPLOSION & FLYING JAGGED CLAY SHARDS (Matches Ref Image 1!) */}
                {phase === "IMPACT" && (
                  <g>
                    {/* Expanding air-blast shockwave rings */}
                    <ellipse
                      cx={geom.cx}
                      cy={geom.cy + 6}
                      rx={(isPowerThrow ? 105 : 85) + impactT * (isPowerThrow ? 160 : 120)}
                      ry={(isPowerThrow ? 36 : 30) + impactT * (isPowerThrow ? 56 : 44)}
                      fill={
                        isWindShield
                          ? `rgba(56, 189, 248, ${(0.36 * (1 - impactT)).toFixed(2)})`
                          : isLuckyBreeze
                          ? `rgba(74, 222, 128, ${(0.36 * (1 - impactT)).toFixed(2)})`
                          : `rgba(253, 224, 71, ${(0.42 * (1 - impactT)).toFixed(2)})`
                      }
                      stroke={isWindShield ? "#38bdf8" : isLuckyBreeze ? "#4ade80" : "#fde047"}
                      strokeWidth={Math.max(2, (isPowerThrow ? 9 : 7) * (1 - impactT))}
                      opacity={Math.max(0, 1 - impactT * 0.85)}
                    />
                    <ellipse
                      cx={geom.cx}
                      cy={geom.cy + 6}
                      rx={(isPowerThrow ? 128 : 106) + impactT * (isPowerThrow ? 190 : 150)}
                      ry={(isPowerThrow ? 44 : 38) + impactT * (isPowerThrow ? 68 : 52)}
                      fill="none"
                      stroke={isPowerThrow ? "#a855f7" : isWindShield ? "#bae6fd" : "#fb923c"}
                      strokeWidth="4.5"
                      strokeDasharray="16 10"
                      opacity={Math.max(0, 1 - impactT)}
                    />

                    {/* Split-Open Ragged Upper & Lower Clay Halves Bursting Apart (Matches Ref Image 1!) */}
                    {impactT < 0.88 && (
                      <g
                        opacity={Math.max(0, 1 - Math.max(0, impactT - 0.5) * 2.5)}
                        transform={`translate(${geom.cx}, ${geom.cy})`}
                      >
                        {/* Upper ragged exploding clay half blowing upward & tilting */}
                        <g
                          transform={`translate(${(-splitProg * 14 * geom.dir).toFixed(1)}, ${(-splitProg * 36).toFixed(
                            1
                          )}) rotate(${(-splitProg * 14 * geom.dir).toFixed(1)})`}
                        >
                          <path
                            d="M -78,-6 C -64,-44 -24,-62 12,-58 C 46,-54 68,-34 74,-8 L 44,-2 L 18,-10 L -14,2 L -46,-8 Z"
                            fill="url(#clayFlatPadGrad)"
                            stroke="#261105"
                            strokeWidth="3.8"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M -42,-30 L -14,-18 L 12,-34 M 18,-10 L 34,-26"
                            fill="none"
                            stroke="#3b1d0a"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                        </g>

                        {/* Lower cracked clay bowl half rebounding downward */}
                        <g
                          transform={`translate(${(splitProg * 10 * geom.dir).toFixed(1)}, ${(splitProg * 14).toFixed(
                            1
                          )}) rotate(${(splitProg * 10 * geom.dir).toFixed(1)})`}
                        >
                          <path
                            d="M -72,4 L -38,14 L -6,6 L 28,16 L 76,2 C 66,34 32,46 -2,44 C -36,42 -62,28 -72,4 Z"
                            fill="url(#crackedBowlExterior)"
                            stroke="#241005"
                            strokeWidth="3.8"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M -22,12 L -10,30 M 18,14 L 30,28"
                            fill="none"
                            stroke="#1f0d04"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                        </g>

                        {/* Golden air-pocket crack flash right through the split seam */}
                        {impactT < 0.45 && (
                          <path
                            d="M -68,-2 L -36,8 L -8,-4 L 24,6 L 64,-4"
                            fill="none"
                            stroke="#fef08a"
                            strokeWidth={Math.max(2, 8 * (1 - impactT * 2.1))}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </g>
                    )}

                    {/* 24+ Sculpted Jagged Polygonal Clay Chunks & Clods Exploding Radially (Matches Ref Image 1!) */}
                    <g opacity={Math.max(0, 1 - Math.max(0, impactT - 0.62) * 2.6)}>
                      {geom.chunks.map((c) => {
                        const t = impactT;
                        const x = geom.cx + c.vx * t;
                        const y = geom.cy - 6 + c.vy * t + 145 * t * t;
                        const rot = c.rotInit + c.rotSpeed * t;
                        const fill =
                          c.shade === "light"
                            ? outcome.mud.colors.rim
                            : c.shade === "mid"
                            ? outcome.mud.colors.light
                            : outcome.mud.colors.primary;
                        return (
                          <g
                            key={c.id}
                            transform={`translate(${x.toFixed(1)}, ${y.toFixed(
                              1
                            )}) rotate(${rot.toFixed(1)}) scale(${c.size.toFixed(2)})`}
                          >
                            <polygon
                              points={c.poly}
                              fill={fill}
                              stroke="#261105"
                              strokeWidth="2.2"
                              strokeLinejoin="round"
                            />
                          </g>
                        );
                      })}
                    </g>

                    {/* Bold BÙM!! Pop Text right over the exploding mud */}
                    <text
                      x={geom.cx}
                      y={geom.cy - 64 - impactT * 18}
                      textAnchor="middle"
                      fill="#fef08a"
                      stroke={isPowerThrow ? "#581c87" : "#7f1d1d"}
                      strokeWidth="6.5"
                      paintOrder="stroke"
                      opacity={Math.max(0, 1 - Math.max(0, impactT - 0.55) * 2.2)}
                      style={{
                        fontSize: Math.round((isPowerThrow ? 46 : 40) + impactT * 10),
                        fontWeight: 900,
                        fontFamily: "system-ui, sans-serif",
                      }}
                    >
                      {isPowerThrow ? "POWER BÙM!!" : "BÙM!!"}
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* 4. REAL GENERATED VILLAGE ELDER JUDGE & ACCURATE END-TO-END LIVE PHÁO ĐẤT MEASUREMENT! */}
            {(phase === "MEASURING" || phase === "CERTIFIED") && (
              <g>
                {/* Authentic strictly STRAIGHT end-to-end measuring line (never follows curves, omitted on 0% dog hit!) */}
                {!isDogHit && (
                  <g>
                    {/* Soft dark halo underneath straight measuring line for crisp contrast on mud & bricks */}
                    <line
                      x1={measureStartPt.x.toFixed(1)}
                      y1={measureStartPt.y.toFixed(1)}
                      x2={measureTipPt.x.toFixed(1)}
                      y2={measureTipPt.y.toFixed(1)}
                      stroke="rgba(35, 14, 3, 0.78)"
                      strokeWidth="9.5"
                      strokeLinecap="round"
                    />
                    {/* Crisp straight bamboo measuring line directly from end tip to end tip */}
                    <line
                      x1={measureStartPt.x.toFixed(1)}
                      y1={measureStartPt.y.toFixed(1)}
                      x2={measureTipPt.x.toFixed(1)}
                      y2={measureTipPt.y.toFixed(1)}
                      stroke={outcome.isStraight ? "#fef08a" : "#fda4af"}
                      strokeWidth="5"
                      strokeDasharray="12 7"
                      strokeLinecap="round"
                    />

                    {/* True START END bamboo stake */}
                    <g transform={`translate(${measureStartPt.x.toFixed(1)}, ${measureStartPt.y.toFixed(1)})`}>
                      <line
                        x1="0"
                        y1="-18"
                        x2="0"
                        y2="18"
                        stroke="#270e02"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                      />
                      <line
                        x1="0"
                        y1="-18"
                        x2="0"
                        y2="18"
                        stroke="#facc15"
                        strokeWidth="4.8"
                        strokeLinecap="round"
                      />
                      <circle cx="0" cy="-18" r="5.5" fill="#fef08a" stroke="#270e02" strokeWidth="2.4" />
                    </g>

                    {/* Live moving END TIP bamboo stake (reaches exact far tip at 100%) */}
                    <g transform={`translate(${measureTipPt.x.toFixed(1)}, ${measureTipPt.y.toFixed(1)})`}>
                      <line
                        x1="0"
                        y1="-20"
                        x2="0"
                        y2="18"
                        stroke="#270e02"
                        strokeWidth="8.5"
                        strokeLinecap="round"
                      />
                      <line
                        x1="0"
                        y1="-20"
                        x2="0"
                        y2="18"
                        stroke={outcome.isStraight ? "#4ade80" : "#ef4444"}
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                      <circle
                        cx="0"
                        cy="-20"
                        r="6.2"
                        fill={outcome.isStraight ? "#86efac" : "#fca5a5"}
                        stroke="#270e02"
                        strokeWidth="2.4"
                      />
                    </g>
                  </g>
                )}

                {/* Original Illustrated Village Elder Judge Sprite Gliding & Leaning Along the Actual Mud Strip */}
                <g transform={`translate(${judgeGroupX}, ${judgeGroupY})`}>
                  <g transform={`translate(${88 + speechShiftX}, -10)`}>
                    <rect
                      x="-96"
                      y="-36"
                      width="192"
                      height="36"
                      rx="14"
                      fill="#fffbeb"
                      stroke="#451a03"
                      strokeWidth="3.2"
                    />
                    <path
                      d={`M ${-8 - speechShiftX * 0.4},0 L ${4 - speechShiftX * 0.4},0 L ${-2 - speechShiftX * 0.4},10 Z`}
                      fill="#fffbeb"
                      stroke="#451a03"
                      strokeWidth="2.5"
                    />
                    <text
                      x="0"
                      y="-12"
                      textAnchor="middle"
                      fill={
                        phase === "CERTIFIED"
                          ? outcome.isStraight
                            ? "#15803d"
                            : "#b91c1c"
                          : "#451a03"
                      }
                      style={{
                        fontSize: 15,
                        fontWeight: 900,
                        fontFamily: "system-ui, sans-serif",
                      }}
                    >
                      {elderSpeech}
                    </text>
                  </g>

                  {isDoublePoints && phase === "CERTIFIED" && (
                    <g transform={`translate(${geom.dir === 1 ? -46 : 216}, 46)`}>
                      <polygon
                        points="0,-40 11,-14 38,-12 17,6 24,33 0,18 -24,33 -17,6 -38,-12 -11,-14"
                        fill="#facc15"
                        stroke="#78350f"
                        strokeWidth="4"
                        strokeLinejoin="round"
                      />
                      <text
                        x="0"
                        y="11"
                        textAnchor="middle"
                        fill="#ffffff"
                        stroke="#78350f"
                        strokeWidth="6"
                        paintOrder="stroke"
                        style={{
                          fontSize: 21,
                          fontWeight: 900,
                          fontFamily: "system-ui, sans-serif",
                        }}
                      >
                        ×{outcome.multiplier}
                      </text>
                    </g>
                  )}

                  <ellipse cx="86" cy="222" rx="54" ry="11" fill="rgba(30,12,2,0.38)" />
                  <g
                    transform={
                      geom.dir === -1
                        ? `translate(86, 0) scale(-1, 1) translate(-86, 0) ${
                            phase === "MEASURING" ? "rotate(-10, 86, 220)" : ""
                          }`
                        : phase === "MEASURING"
                        ? "rotate(-10, 86, 220)"
                        : undefined
                    }
                    style={{ transition: "transform 260ms ease-out" }}
                  >
                    <image
                      href={PHAO_DAT_SPRITES.judgeElder}
                      x="0"
                      y="0"
                      width="172"
                      height="226"
                      preserveAspectRatio="xMidYMax meet"
                    />
                  </g>
                </g>

                {/* BIG LIVE MEASUREMENT NUMBER RIGHT NEXT TO THE MEASUREMENT LINE (Zero Unnecessary Words!) */}
                <g transform={`translate(${liveReadoutX.toFixed(1)}, ${liveReadoutY.toFixed(1)})`}>
                  <text
                    x="0"
                    y="0"
                    textAnchor="middle"
                    fill={
                      isDogHit
                        ? "#fda4af"
                        : phase === "CERTIFIED"
                        ? outcome.isStraight
                          ? "#fef08a"
                          : "#fed7aa"
                        : "#ffffff"
                    }
                    stroke="#270e02"
                    strokeWidth="12"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    style={{
                      fontSize: phase === "CERTIFIED" ? 56 : 50,
                      fontWeight: 900,
                      fontFamily: "system-ui, sans-serif",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {isDogHit
                      ? "0.0 m"
                      : formatMeters(
                          phase === "CERTIFIED" && outcome.multiplier > 1
                            ? outcome.totalMetersAwarded
                            : displayMeters
                        )}
                  </text>
                  {!isDogHit && outcome.multiplier > 1 && phase === "CERTIFIED" && (
                    <g transform="translate(114, -18)">
                      <rect
                        x="-32"
                        y="-20"
                        width="64"
                        height="34"
                        rx="10"
                        fill="#facc15"
                        stroke="#270e02"
                        strokeWidth="3.5"
                      />
                      <text
                        x="0"
                        y="5"
                        textAnchor="middle"
                        fill="#270e02"
                        style={{
                          fontSize: 20,
                          fontWeight: 900,
                          fontFamily: "system-ui, sans-serif",
                        }}
                      >
                        ×{outcome.multiplier}
                      </text>
                    </g>
                  )}
                </g>
              </g>
            )}
          </svg>
        </div>

        {/* Subtle 3-second auto-return progress bar along bottom edge once certified (no wordy bottom bar!) */}
        {phase === "CERTIFIED" && (
          <div className="shrink-0 w-full max-w-md mx-auto h-1.5 rounded-full bg-amber-950/60 overflow-hidden mb-1">
            <div
              className="h-full bg-gradient-to-r from-yellow-300 via-amber-300 to-emerald-400"
              style={{
                width: "100%",
                transformOrigin: "left center",
                animation: "pd-auto-return-bar 3s linear forwards",
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
