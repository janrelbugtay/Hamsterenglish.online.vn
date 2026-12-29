import React, { useEffect, useRef, useState } from "react";
import {
  BAMBOO_TARGET,
  NEM_CON_ASSETS,
  NemConEthnicCharacter,
  NemConPhase,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  THROW_ORIGIN,
  ThrowSimulationResult,
  WindCondition,
} from "./nemConData";

interface NemConStageCanvasProps {
  phase: NemConPhase;
  activeCharacter: NemConEthnicCharacter;
  activeTeamName: string;
  selectedAngle: number;
  wind: WindCondition;
  simulation: ThrowSimulationResult | null;
  speechText?: string | null;
  speechTone?: "success" | "info" | "warn" | "error";
  floatingPoints?: { text: string; subtext?: string; key: number } | null;
  onThrowAnimationComplete?: (result: ThrowSimulationResult) => void;
  onRingImpact?: (result: ThrowSimulationResult) => void;
}

interface BurstParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  kind: "spark" | "confetti" | "petal";
  rot: number;
  vrot: number;
}

const RIBBON_COLORS = ["#EC4899", "#FACC15", "#FFFFFF", "#22C55E", "#38BDF8"];
const FLAG_COLORS = ["#EF4444", "#FACC15", "#22C55E", "#3B82F6", "#EC4899", "#F97316"];

/**
 * Interpolates a trajectory position/velocity at exact time `t`
 */
function samplePointAtTime(sim: ThrowSimulationResult, t: number) {
  const pts = sim.points;
  if (!pts.length) {
    return { x: THROW_ORIGIN.x, y: THROW_ORIGIN.y, vx: 300, vy: -300 };
  }
  if (t <= pts[0].t) return pts[0];
  const last = pts[pts.length - 1];
  if (t >= last.t) return last;

  // Binary search for fast 60fps lookup
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const span = Math.max(1e-6, b.t - a.t);
  const f = (t - a.t) / span;
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    vx: a.vx + (b.vx - a.vx) * f,
    vy: a.vy + (b.vy - a.vy) * f,
  };
}

export const NemConStageCanvas: React.FC<NemConStageCanvasProps> = ({
  phase,
  activeCharacter,
  selectedAngle,
  wind,
  simulation,
  speechText,
  speechTone = "info",
  floatingPoints,
  onThrowAnimationComplete,
  onRingImpact,
}) => {
  const [animTime, setAnimTime] = useState(0);
  // Throw animation sub-timeline (in seconds since THROW clicked)
  // 0.00 -> 0.22: Wind-up
  // 0.22 -> 0.34: Forward swing & ball release at t = 0.30
  // 0.30 -> 0.30 + flightDuration: Con ball flight + follow-through
  const [throwElapsed, setThrowElapsed] = useState<number | null>(null);
  const [ringFlash, setRingFlash] = useState<"none" | "success" | "nearmiss">("none");
  const [particles, setParticles] = useState<BurstParticle[]>([]);

  const impactFiredRef = useRef<string | null>(null);
  const completeFiredRef = useRef<string | null>(null);
  const onRingImpactRef = useRef(onRingImpact);
  const onCompleteRef = useRef(onThrowAnimationComplete);
  onRingImpactRef.current = onRingImpact;
  onCompleteRef.current = onThrowAnimationComplete;

  // Ambient 60fps animation clock (flags, wind petals, gentle idle breathing)
  useEffect(() => {
    let raf = 0;
    let start = performance.now();
    const tick = (now: number) => {
      const dt = (now - start) / 1000;
      setAnimTime(dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Throw animation loop
  useEffect(() => {
    if (phase !== "THROWING" || !simulation) {
      if (phase === "QUESTION" || phase === "POWER_GENERATION" || phase === "ANGLE_SELECTION") {
        setThrowElapsed(null);
        setRingFlash("none");
        setParticles([]);
      }
      return;
    }

    impactFiredRef.current = null;
    completeFiredRef.current = null;
    setRingFlash("none");
    setThrowElapsed(0);

    const RELEASE_TIME = 0.3;
    const totalDuration = RELEASE_TIME + simulation.flightDuration + 0.35;
    let startTs = performance.now();
    let raf = 0;
    let localParticles: BurstParticle[] = [];

    const spawnRingBurst = (isSuccess: boolean) => {
      const count = isSuccess ? 42 : 14;
      const created: BurstParticle[] = Array.from({ length: count }, (_, idx) => {
        const ang = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.3;
        const speed = isSuccess ? 140 + Math.random() * 250 : 90 + Math.random() * 140;
        return {
          id: idx,
          x: BAMBOO_TARGET.ringCenterX,
          y: BAMBOO_TARGET.ringCenterY,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - (isSuccess ? 70 : 20),
          color: isSuccess
            ? ["#22C55E", "#FACC15", "#F97316", "#EC4899", "#38BDF8", "#FFFFFF"][idx % 6]
            : ["#FDE047", "#FB923C", "#FFFFFF"][idx % 3],
          size: isSuccess ? 5 + Math.random() * 6 : 3 + Math.random() * 4,
          life: 0,
          maxLife: isSuccess ? 1.15 : 0.6,
          kind: isSuccess && idx % 2 === 0 ? "confetti" : "spark",
          rot: Math.random() * 360,
          vrot: (Math.random() - 0.5) * 520,
        };
      });
      localParticles = created;
      setParticles(created);
    };

    let prevTs = startTs;
    const step = (now: number) => {
      const elapsed = (now - startTs) / 1000;
      const dt = Math.min(0.05, (now - prevTs) / 1000);
      prevTs = now;
      setThrowElapsed(elapsed);

      const flightT = elapsed - RELEASE_TIME;

      // Fire ring impact precisely when the ball crosses the ring plane
      if (
        simulation.ringCrossTime !== null &&
        flightT >= simulation.ringCrossTime &&
        impactFiredRef.current !== simulation.throwId
      ) {
        impactFiredRef.current = simulation.throwId;
        if (simulation.outcome === "SUCCESS") {
          setRingFlash("success");
          spawnRingBurst(true);
        } else if (simulation.outcome === "NEAR_MISS") {
          setRingFlash("nearmiss");
          spawnRingBurst(false);
        }
        onRingImpactRef.current?.(simulation);
      }

      // Advance celebration particles
      if (localParticles.length > 0) {
        localParticles = localParticles
          .map((p) => ({
            ...p,
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vy: p.vy + 420 * dt,
            rot: p.rot + p.vrot * dt,
            life: p.life + dt,
          }))
          .filter((p) => p.life < p.maxLife);
        setParticles(localParticles);
      }

      if (elapsed >= totalDuration) {
        if (completeFiredRef.current !== simulation.throwId) {
          completeFiredRef.current = simulation.throwId;
          onCompleteRef.current?.(simulation);
        }
        return;
      }
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [phase, simulation]);

  // =========================================================================
  // COMPUTE CHARACTER POSTURE FROM SELECTED ANGLE + THROW ANIMATION PHASE
  // =========================================================================
  const RELEASE_TIME = 0.3;
  const isThrowing = phase === "THROWING" && throwElapsed !== null;
  const isResultOrScore = phase === "RESULT" || phase === "SCORE_UPDATE" || phase === "NEXT_TURN";

  // Angle normalized 0 (1°) -> 1 (100°)
  const angleNorm = Math.max(0, Math.min(1, (selectedAngle - 1) / 99));

  // Base posture driven by angle:
  // Low (1-35°): leans forward (+13°), medium (36-65°): upright (~0°), high (66-100°): leans back (-14°)
  let torsoLeanDeg = 13 - angleNorm * 27;
  let headTiltDeg = 6 - angleNorm * 24;
  // Throwing arm angle in SVG rotation degrees (0 = pointing right, negative = upward)
  let throwArmDeg = -selectedAngle * 0.92;
  let offArmDeg = 152 + angleNorm * 24;
  let legSpreadScale = 1 + (1 - angleNorm) * 0.14;
  let bodyBobY = Math.sin(animTime * 2.8) * 2.4;

  let ballInHand = true;
  let ballPos = { x: THROW_ORIGIN.x, y: THROW_ORIGIN.y, vx: 1, vy: -1 };
  let trailPoints: Array<{ x: number; y: number }> = [];

  if (isThrowing && throwElapsed !== null && simulation) {
    bodyBobY = 0;
    if (throwElapsed < 0.2) {
      // Stage 1: WIND-UP (pull arm back & coil torso)
      const p = throwElapsed / 0.2;
      const ease = 1 - Math.pow(1 - p, 2);
      torsoLeanDeg -= ease * 18;
      throwArmDeg = -selectedAngle * 0.45 - 110 * ease;
      offArmDeg = 120 - ease * 30;
      ballInHand = true;
    } else if (throwElapsed < RELEASE_TIME) {
      // Stage 2: EXPLOSIVE FORWARD ROTATION TO RELEASE
      const p = (throwElapsed - 0.2) / (RELEASE_TIME - 0.2);
      const ease = p * p * (3 - 2 * p);
      torsoLeanDeg = (torsoLeanDeg - 18) + ease * 26;
      throwArmDeg = (-selectedAngle * 0.45 - 110) * (1 - ease) + (-selectedAngle * 0.98) * ease;
      offArmDeg = 90 + ease * 78;
      ballInHand = true;
    } else {
      // Stage 3: BALL RELEASED + FOLLOW-THROUGH
      ballInHand = false;
      const flightT = throwElapsed - RELEASE_TIME;
      const followEase = Math.min(1, flightT / 0.28);
      torsoLeanDeg += 10 * followEase;
      throwArmDeg = -selectedAngle * 0.98 - 10 * followEase;
      offArmDeg = 172;
      ballPos = samplePointAtTime(simulation, flightT);

      // Build sparkling curved trail behind ball
      const trailSamples = 18;
      for (let i = 0; i < trailSamples; i++) {
        const st = Math.max(0, flightT - (i / trailSamples) * 0.34);
        const sp = samplePointAtTime(simulation, st);
        trailPoints.push({ x: sp.x, y: sp.y });
      }
    }
  } else if (isResultOrScore && simulation) {
    ballInHand = false;
    const last = simulation.points[simulation.points.length - 1];
    if (last) ballPos = last;
    if (simulation.outcome === "SUCCESS") {
      // Joyful celebration arms raised!
      bodyBobY = -Math.abs(Math.sin(animTime * 9)) * 12;
      torsoLeanDeg = -4;
      throwArmDeg = -118 + Math.sin(animTime * 11) * 10;
      offArmDeg = -62 - Math.sin(animTime * 11) * 10;
    } else {
      torsoLeanDeg = 6;
      throwArmDeg = 28;
      offArmDeg = 152;
    }
  }

  // Compute exact hand release coordinates on the character rig so the ball sits cleanly in hand
  const charRootX = 186;
  const charRootY = 588 + bodyBobY;
  const shoulderOffsetX = 24;
  const shoulderOffsetY = -124;
  const torsoRad = (torsoLeanDeg * Math.PI) / 180;
  const shoulderWorldX =
    charRootX +
    shoulderOffsetX * Math.cos(torsoRad) -
    shoulderOffsetY * Math.sin(torsoRad);
  const shoulderWorldY =
    charRootY +
    shoulderOffsetX * Math.sin(torsoRad) +
    shoulderOffsetY * Math.cos(torsoRad);
  const armLength = 78;
  const totalArmRad = ((throwArmDeg + torsoLeanDeg) * Math.PI) / 180;
  const handWorldX = shoulderWorldX + Math.cos(totalArmRad) * armLength;
  const handWorldY = shoulderWorldY + Math.sin(totalArmRad) * armLength;

  if (ballInHand) {
    ballPos = {
      x: handWorldX,
      y: handWorldY,
      vx: Math.cos((-selectedAngle * Math.PI) / 180) * 300,
      vy: Math.sin((-selectedAngle * Math.PI) / 180) * 300,
    };
  }

  // Determine whether the flying ball has already passed the ring plane (for true 3D front/back ring layering!)
  const ballPastRing = !ballInHand && ballPos.x >= BAMBOO_TARGET.ringCenterX;

  // Wind sway for bamboo pole flags & ribbons
  const windSway =
    Math.sin(animTime * (2.6 + Math.abs(wind.speedMs) * 0.7)) *
      (4 + Math.abs(wind.speedMs) * 3.2) +
    wind.speedMs * 5.2;

  const ringShudderX =
    ringFlash === "nearmiss" ? Math.sin(animTime * 60) * 4.5 : 0;

  // Helper to render triangular festival flags along a guy-rope
  const renderFlagRope = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    count: number,
    sag: number,
    keyPrefix: string
  ) => {
    const midX = (x1 + x2) / 2 + windSway * 0.35;
    const midY = (y1 + y2) / 2 + sag;
    const flags = [];
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const inv = 1 - t;
      const fx = inv * inv * x1 + 2 * inv * t * midX + t * t * x2;
      const fy = inv * inv * y1 + 2 * inv * t * midY + t * t * y2;
      const nextT = Math.min(1, t + 0.055);
      const nInv = 1 - nextT;
      const nx = nInv * nInv * x1 + 2 * nInv * nextT * midX + nextT * nextT * x2;
      const ny = nInv * nInv * y1 + 2 * nInv * nextT * midY + nextT * nextT * y2;
      const flutter = Math.sin(animTime * 5 + i * 1.1) * (3 + Math.abs(wind.speedMs) * 1.5);
      const tipX = (fx + nx) / 2 + windSway * 0.45 + flutter;
      const tipY = (fy + ny) / 2 + 22;
      flags.push(
        <polygon
          key={`${keyPrefix}-f-${i}`}
          points={`${fx},${fy} ${nx},${ny} ${tipX},${tipY}`}
          fill={FLAG_COLORS[i % FLAG_COLORS.length]}
          stroke="#1E1B4B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      );
    }
    return (
      <g key={keyPrefix}>
        {/* Wooden stake */}
        <line
          x1={x2}
          y1={y2 - 8}
          x2={x2}
          y2={y2 + 12}
          stroke="#5C3A21"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {/* Guy rope */}
        <path
          d={`M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`}
          stroke="#FDE68A"
          strokeWidth="2.8"
          fill="none"
        />
        {flags}
      </g>
    );
  };

  // Render the authentic fabric Con Ball with flowing ribbons
  const renderConBall = () => {
    const speed = Math.hypot(ballPos.vx, ballPos.vy) || 1;
    // Ribbons trail opposite the velocity vector (or hang gently downward when held in hand)
    const trailAngleRad = ballInHand
      ? Math.PI * 0.62 + Math.sin(animTime * 4) * 0.08
      : Math.atan2(-ballPos.vy, -ballPos.vx);
    const spinDeg = ballInHand ? -18 : (throwElapsed || 0) * 520;
    const radius = ballInHand ? 19 : 21;

    return (
      <g>
        {/* Golden glowing flight trail */}
        {!ballInHand && trailPoints.length > 2 && (
          <g>
            <polyline
              points={trailPoints.map((pt) => `${pt.x},${pt.y}`).join(" ")}
              fill="none"
              stroke="url(#conTrailGrad)"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.82"
            />
            {trailPoints
              .filter((_, i) => i % 3 === 1)
              .map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x}
                  cy={pt.y}
                  r={Math.max(2, 5.5 - idx * 0.8)}
                  fill="#FEF08A"
                  opacity={Math.max(0.2, 0.9 - idx * 0.14)}
                />
              ))}
          </g>
        )}

        {/* Flowing multi-colored silk ribbons */}
        <g transform={`translate(${ballPos.x}, ${ballPos.y})`}>
          {RIBBON_COLORS.map((col, idx) => {
            const spread = (idx - 2) * 0.18;
            const a = trailAngleRad + spread;
            const len = (ballInHand ? 46 : 62) + (idx % 2) * 14;
            const wave =
              Math.sin(animTime * 14 + idx * 1.4) * (ballInHand ? 5 : 10);
            const perpX = -Math.sin(a);
            const perpY = Math.cos(a);
            const midX = Math.cos(a) * (len * 0.52) + perpX * wave;
            const midY = Math.sin(a) * (len * 0.52) + perpY * wave;
            const endX = Math.cos(a) * len - perpX * (wave * 0.7);
            const endY = Math.sin(a) * len - perpY * (wave * 0.7);
            return (
              <path
                key={idx}
                d={`M 0 0 Q ${midX} ${midY} ${endX} ${endY}`}
                stroke={col}
                strokeWidth={idx === 2 ? 5.5 : 5}
                strokeLinecap="round"
                fill="none"
                opacity="0.96"
              />
            );
          })}

          {/* Cloth Con Ball body */}
          <g transform={`rotate(${spinDeg})`}>
            <circle
              cx="0"
              cy="0"
              r={radius}
              fill="#1E3A8A"
              stroke="#1E1B4B"
              strokeWidth="3.2"
            />
            <path
              d={`M 0 ${-radius} A ${radius} ${radius} 0 0 1 ${radius} 0 L 0 0 Z`}
              fill="#EF4444"
            />
            <path
              d={`M 0 ${radius} A ${radius} ${radius} 0 0 1 ${-radius} 0 L 0 0 Z`}
              fill="#22C55E"
            />
            <path
              d={`M ${-radius} 0 Q 0 ${-radius * 0.55} ${radius} 0`}
              stroke="#FACC15"
              strokeWidth="3.2"
              fill="none"
            />
            <path
              d={`M 0 ${-radius} Q ${radius * 0.55} 0 0 ${radius}`}
              stroke="#FACC15"
              strokeWidth="3.2"
              fill="none"
            />
            <circle cx="0" cy="0" r="4.5" fill="#FDE047" stroke="#1E1B4B" strokeWidth="1.6" />
            {/* Specular highlight */}
            <ellipse cx="-6" cy="-7" rx="5" ry="3" fill="rgba(255,255,255,0.4)" transform="rotate(-30 -6 -7)" />
          </g>
        </g>
      </g>
    );
  };

  // Render the authentic Vietnamese ethnic group throwing character (foreground-left facing the pole)
  const p = activeCharacter.rigPalette;

  // Short launch direction guide (only during ANGLE_SELECTION, strictly short so it doesn't spoil the target)
  const aimRad = (-selectedAngle * Math.PI) / 180;
  const showAimGuide = phase === "ANGLE_SELECTION";

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* 1. EXACT ILLUSTRATED VIETNAMESE FESTIVAL COURTYARD BACKDROP */}
      <img
        src={NEM_CON_ASSETS.environmentBg}
        alt="Vietnamese Ném Còn Spring Festival Courtyard"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* 2. INTERACTIVE 2.5D VECTOR GAME STAGE (1280x720 virtual coordinates) */}
      <svg
        viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id="conTrailGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
            <stop offset="60%" stopColor="#FBBF24" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="poleWrapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FACC15" />
            <stop offset="35%" stopColor="#EF4444" />
            <stop offset="70%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#FACC15" />
          </linearGradient>
          <radialGradient id="ringSuccessGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.85" />
            <stop offset="60%" stopColor="#FACC15" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#22C55E" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* A. ANIMATED WIND STREAKS & FLOATING PEACH BLOSSOM PETALS */}
        {Math.abs(wind.speedMs) > 0.25 && (
          <g opacity={Math.min(0.65, 0.2 + Math.abs(wind.speedMs) * 0.14)}>
            {[0, 1, 2, 3, 4].map((i) => {
              const dir = wind.speedMs >= 0 ? 1 : -1;
              const spd = 95 + Math.abs(wind.speedMs) * 58;
              const rawX = (animTime * spd * dir + i * 290) % (STAGE_WIDTH + 240);
              const x = rawX < -120 ? rawX + STAGE_WIDTH + 240 : rawX;
              const y = 185 + i * 56 + Math.sin(animTime * 2.5 + i) * 14;
              return (
                <path
                  key={`wind-${i}`}
                  d={`M ${x} ${y} Q ${x + 48 * dir} ${y - 6} ${x + 96 * dir} ${y}`}
                  stroke="#FFFFFF"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  fill="none"
                />
              );
            })}
          </g>
        )}

        {/* Drifting pink peach petals */}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const driftX = (wind.speedMs * 35 + 24) * animTime;
          const px = ((i * 210 + driftX) % (STAGE_WIDTH + 80) + STAGE_WIDTH + 80) % (STAGE_WIDTH + 80) - 40;
          const py = ((i * 115 + animTime * (28 + (i % 3) * 10)) % 560) + 50;
          const rot = animTime * 70 + i * 55;
          return (
            <ellipse
              key={`petal-${i}`}
              cx={px}
              cy={py}
              rx="6"
              ry="3.2"
              fill="#F9A8D4"
              opacity="0.72"
              transform={`rotate(${rot} ${px} ${py})`}
            />
          );
        })}

        {/* B. BAMBOO TARGET POLE + GUY ROPES + SWAYING FESTIVAL FLAGS */}
        <g transform={`translate(${ringShudderX}, 0)`}>
          {/* Courtyard shadow beneath pole */}
          <ellipse
            cx={BAMBOO_TARGET.poleX}
            cy={BAMBOO_TARGET.poleBaseY + 6}
            rx="62"
            ry="13"
            fill="rgba(45, 24, 12, 0.34)"
          />

          {/* 4 Guy ropes with colorful triangular flags (matching reference image) */}
          {renderFlagRope(BAMBOO_TARGET.poleX - 6, BAMBOO_TARGET.poleTopY + 12, 470, 560, 7, 26, "rope-fl")}
          {renderFlagRope(BAMBOO_TARGET.poleX - 4, BAMBOO_TARGET.poleTopY + 18, 608, 535, 5, 18, "rope-bl")}
          {renderFlagRope(BAMBOO_TARGET.poleX + 6, BAMBOO_TARGET.poleTopY + 12, 1020, 564, 7, 26, "rope-fr")}
          {renderFlagRope(BAMBOO_TARGET.poleX + 4, BAMBOO_TARGET.poleTopY + 18, 922, 538, 5, 18, "rope-br")}

          {/* Main Bamboo Pole wrapped in spiral festive fabric */}
          <rect
            x={BAMBOO_TARGET.poleX - 11}
            y={BAMBOO_TARGET.poleTopY}
            width="22"
            height={BAMBOO_TARGET.poleBaseY - BAMBOO_TARGET.poleTopY}
            rx="7"
            fill="url(#poleWrapGrad)"
            stroke="#2B140C"
            strokeWidth="3.2"
          />
          {/* Spiral fabric stripes on pole */}
          {Array.from({ length: 12 }, (_, idx) => {
            const sy = BAMBOO_TARGET.poleTopY + 14 + idx * 19;
            return (
              <path
                key={`stripe-${idx}`}
                d={`M ${BAMBOO_TARGET.poleX - 10} ${sy} L ${BAMBOO_TARGET.poleX + 10} ${sy + 11}`}
                stroke={idx % 2 === 0 ? "#FEF08A" : "#38BDF8"}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            );
          })}

          {/* Festive fabric skirt at base of bamboo pole */}
          <path
            d={`M ${BAMBOO_TARGET.poleX - 16} ${BAMBOO_TARGET.poleBaseY - 36}
                L ${BAMBOO_TARGET.poleX + 16} ${BAMBOO_TARGET.poleBaseY - 36}
                L ${BAMBOO_TARGET.poleX + 36} ${BAMBOO_TARGET.poleBaseY + 4}
                Q ${BAMBOO_TARGET.poleX} ${BAMBOO_TARGET.poleBaseY + 14}
                  ${BAMBOO_TARGET.poleX - 36} ${BAMBOO_TARGET.poleBaseY + 4} Z`}
            fill="#DC2626"
            stroke="#2B140C"
            strokeWidth="3"
          />
          <path
            d={`M ${BAMBOO_TARGET.poleX - 8} ${BAMBOO_TARGET.poleBaseY - 34} L ${BAMBOO_TARGET.poleX - 16} ${BAMBOO_TARGET.poleBaseY + 6}
                M ${BAMBOO_TARGET.poleX + 4} ${BAMBOO_TARGET.poleBaseY - 34} L ${BAMBOO_TARGET.poleX + 14} ${BAMBOO_TARGET.poleBaseY + 6}`}
            stroke="#FACC15"
            strokeWidth="6"
          />
          <rect
            x={BAMBOO_TARGET.poleX - 18}
            y={BAMBOO_TARGET.poleBaseY - 40}
            width="36"
            height="10"
            rx="5"
            fill="#FACC15"
            stroke="#2B140C"
            strokeWidth="2.5"
          />

          {/* Dangling rainbow tassels on the left side of the target ring */}
          <g
            transform={`translate(${BAMBOO_TARGET.ringCenterX - BAMBOO_TARGET.ringOuterRadius + 4}, ${BAMBOO_TARGET.ringCenterY - 8})`}
          >
            {RIBBON_COLORS.map((col, idx) => (
              <path
                key={`ring-tassel-${idx}`}
                d={`M 0 0 Q ${-22 + windSway * 0.65 - idx * 3} ${24 + idx * 4} ${-46 + windSway * 1.15 + idx * 6} ${46 + idx * 5}`}
                stroke={col}
                strokeWidth="5.5"
                strokeLinecap="round"
                fill="none"
              />
            ))}
            <circle cx="0" cy="0" r="6" fill="#FACC15" stroke="#2B140C" strokeWidth="2.2" />
          </g>

          {/* Subtle golden target beacon pulse during ANGLE_SELECTION */}
          {phase === "ANGLE_SELECTION" && (
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={BAMBOO_TARGET.ringOuterRadius + 10 + Math.sin(animTime * 4.5) * 4}
              fill="none"
              stroke="#FEF08A"
              strokeWidth="3"
              strokeDasharray="10 8"
              opacity="0.72"
            />
          )}

          {/* Success radiant ring halo */}
          {ringFlash === "success" && (
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={95 + Math.sin(animTime * 16) * 10}
              fill="url(#ringSuccessGlow)"
            />
          )}

          {/* BACK HALF OF TARGET RING (renders behind the flying ball) */}
          <g>
            {/* Subtle paper-center glow inside ring */}
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={BAMBOO_TARGET.ringOuterRadius - 8}
              fill={
                ringFlash === "success"
                  ? "rgba(74, 222, 128, 0.35)"
                  : "rgba(255, 255, 255, 0.14)"
              }
            />
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={BAMBOO_TARGET.ringOuterRadius - 3}
              fill="none"
              stroke="#2B140C"
              strokeWidth="14"
            />
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={BAMBOO_TARGET.ringOuterRadius - 3}
              fill="none"
              stroke="#FACC15"
              strokeWidth="9"
            />
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={BAMBOO_TARGET.ringOuterRadius - 3}
              fill="none"
              stroke="#EF4444"
              strokeWidth="9"
              strokeDasharray="14 28"
            />
            <circle
              cx={BAMBOO_TARGET.ringCenterX}
              cy={BAMBOO_TARGET.ringCenterY}
              r={BAMBOO_TARGET.ringOuterRadius - 3}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="9"
              strokeDasharray="14 28"
              strokeDashoffset="14"
            />
          </g>
        </g>

        {/* C. SHORT LAUNCH DIRECTION INDICATOR (Angle Selection only) */}
        {showAimGuide && (
          <g opacity="0.88">
            {[1, 2, 3, 4, 5].map((step) => {
              const dist = step * 28;
              const gx = handWorldX + Math.cos(aimRad) * dist;
              const gy = handWorldY + Math.sin(aimRad) * dist;
              return (
                <circle
                  key={`aim-${step}`}
                  cx={gx}
                  cy={gy}
                  r={Math.max(3, 7 - step * 0.8)}
                  fill="#FEF08A"
                  stroke="#B45309"
                  strokeWidth="1.6"
                />
              );
            })}
          </g>
        )}

        {/* D. CON BALL (Rendered behind front rim before crossing, or in front after) */}
        {!ballPastRing && renderConBall()}

        {/* FRONT ARC OF TARGET RING (Right-side overlay so ball visibly flies THROUGH!) */}
        <g transform={`translate(${ringShudderX}, 0)`}>
          <path
            d={`M ${BAMBOO_TARGET.ringCenterX} ${BAMBOO_TARGET.ringCenterY - (BAMBOO_TARGET.ringOuterRadius - 3)}
                A ${BAMBOO_TARGET.ringOuterRadius - 3} ${BAMBOO_TARGET.ringOuterRadius - 3} 0 0 1
                ${BAMBOO_TARGET.ringCenterX} ${BAMBOO_TARGET.ringCenterY + (BAMBOO_TARGET.ringOuterRadius - 3)}`}
            fill="none"
            stroke="#2B140C"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d={`M ${BAMBOO_TARGET.ringCenterX} ${BAMBOO_TARGET.ringCenterY - (BAMBOO_TARGET.ringOuterRadius - 3)}
                A ${BAMBOO_TARGET.ringOuterRadius - 3} ${BAMBOO_TARGET.ringOuterRadius - 3} 0 0 1
                ${BAMBOO_TARGET.ringCenterX} ${BAMBOO_TARGET.ringCenterY + (BAMBOO_TARGET.ringOuterRadius - 3)}`}
            fill="none"
            stroke="#FACC15"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d={`M ${BAMBOO_TARGET.ringCenterX} ${BAMBOO_TARGET.ringCenterY - (BAMBOO_TARGET.ringOuterRadius - 3)}
                A ${BAMBOO_TARGET.ringOuterRadius - 3} ${BAMBOO_TARGET.ringOuterRadius - 3} 0 0 1
                ${BAMBOO_TARGET.ringCenterX} ${BAMBOO_TARGET.ringCenterY + (BAMBOO_TARGET.ringOuterRadius - 3)}`}
            fill="none"
            stroke="#EC4899"
            strokeWidth="9"
            strokeDasharray="12 24"
            strokeLinecap="round"
          />
        </g>

        {/* CON BALL after passing through ring */}
        {ballPastRing && renderConBall()}

        {/* E. ARTICULATED VIETNAMESE ETHNIC GROUP THROWING CHARACTER (Foreground Left) */}
        <g transform={`translate(${charRootX}, ${charRootY})`}>
          {/* Ground contact shadow */}
          <ellipse cx="4" cy="76" rx="74" ry="16" fill="rgba(35, 18, 8, 0.35)" />

          {/* LEGS / STANCE (adjusts spread slightly by angle) */}
          <g transform={`scale(${legSpreadScale}, 1)`}>
            {/* Back leg */}
            <path
              d="M -22 -18 L -42 66 L -12 72 L 4 -12 Z"
              fill={p.pantsOrSkirt}
              stroke="#1E130F"
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
            <ellipse cx="-26" cy="70" rx="22" ry="9" fill="#4A2E1B" stroke="#1E130F" strokeWidth="3.5" />
            {/* Front leg */}
            <path
              d="M 12 -18 L 40 66 L 10 72 L -6 -10 Z"
              fill={p.pantsOrSkirt}
              stroke="#1E130F"
              strokeWidth="4.2"
              strokeLinejoin="round"
            />
            <ellipse cx="28" cy="70" rx="22" ry="9" fill="#4A2E1B" stroke="#1E130F" strokeWidth="3.5" />
          </g>

          {/* UPPER BODY GROUP (Leans forward for low angle, upright for medium, leans back for high angle!) */}
          <g transform={`rotate(${torsoLeanDeg}, 0, -24)`}>
            {/* FAR / THROWING ARM (Reaches toward the target pole at exact selectedAngle!) */}
            <g transform={`translate(${shoulderOffsetX}, ${shoulderOffsetY}) rotate(${throwArmDeg})`}>
              {/* Tunic sleeve */}
              <path
                d="M -8 -14 L 58 -12 L 58 12 L -8 14 Z"
                fill={p.tunic}
                stroke="#1E130F"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              {/* Authentic ethnic embroidered sleeve cuff */}
              <rect x="44" y="-12" width="14" height="24" fill={p.trimPrimary} stroke="#1E130F" strokeWidth="2.5" />
              <line x1="51" y1="-10" x2="51" y2="10" stroke={p.trimSecondary} strokeWidth="3" strokeDasharray="4 3" />
              {/* Hand */}
              <ellipse cx="70" cy="0" rx="14" ry="11" fill={p.skin} stroke="#1E130F" strokeWidth="3.5" />
            </g>

            {/* PLEATED ETHNIC SKIRT (H'Mông / Mường) OR TUNIC HEM */}
            {p.isSkirt ? (
              <g>
                <path
                  d="M -46 -32 L 46 -32 L 72 48 Q 0 64 -72 48 Z"
                  fill={p.pantsOrSkirt}
                  stroke="#1E130F"
                  strokeWidth="4.2"
                  strokeLinejoin="round"
                />
                {/* Brocade horizontal embroidered hem bands */}
                <path d="M -64 26 Q 0 40 64 26" stroke={p.trimPrimary} strokeWidth="7" fill="none" />
                <path d="M -68 38 Q 0 52 68 38" stroke={p.trimSecondary} strokeWidth="4.5" strokeDasharray="8 6" fill="none" />
              </g>
            ) : (
              <g>
                <path
                  d="M -44 -34 L 44 -34 L 54 34 Q 0 44 -54 34 Z"
                  fill={p.tunic}
                  stroke="#1E130F"
                  strokeWidth="4.2"
                  strokeLinejoin="round"
                />
                {/* Embroidered hem border */}
                <path d="M -51 22 Q 0 32 51 22" stroke={p.trimPrimary} strokeWidth="6" fill="none" />
                <path d="M -51 22 Q 0 32 51 22" stroke={p.trimSecondary} strokeWidth="2.5" strokeDasharray="6 5" fill="none" />
              </g>
            )}

            {/* TORSO / AUTHENTIC ETHNIC TUNIC */}
            <path
              d="M -44 -140 Q 0 -154 44 -140 L 46 -30 L -46 -30 Z"
              fill={p.tunic}
              stroke="#1E130F"
              strokeWidth="4.4"
              strokeLinejoin="round"
            />
            {/* Embroidered collar V-panel */}
            <path
              d="M -18 -144 L 18 -144 L 30 -92 L 0 -76 L -30 -92 Z"
              fill={p.trimPrimary}
              stroke="#1E130F"
              strokeWidth="3.2"
            />
            <path
              d="M -10 -140 L 10 -140 L 18 -98 L 0 -86 L -18 -98 Z"
              fill={p.hasWhiteYem ? "#FFFFFF" : p.tunicDark}
              stroke={p.trimSecondary}
              strokeWidth="2.5"
            />

            {/* Ethnic-Specific Iconic Details */}
            {p.hasRedWoolCollar && (
              <path
                d="M -28 -144 Q -36 -108 -18 -84 L 18 -84 Q 36 -108 28 -144"
                fill="none"
                stroke="#DC2626"
                strokeWidth="12"
                strokeLinecap="round"
              />
            )}
            {p.hasSilverTorque && (
              <g fill="none" stroke="#E2E8F0" strokeWidth="4.5">
                <path d="M -24 -138 Q 0 -116 24 -138" />
                <path d="M -28 -132 Q 0 -106 28 -132" />
              </g>
            )}
            {p.hasButterflyClasps && (
              <g fill="#E2E8F0" stroke="#1E130F" strokeWidth="1.8">
                <ellipse cx="10" cy="-118" rx="6" ry="3.5" />
                <ellipse cx="10" cy="-100" rx="6" ry="3.5" />
                <ellipse cx="10" cy="-82" rx="6" ry="3.5" />
              </g>
            )}

            {/* WOVEN WAIST SASH + FLOWING SASH TAILS */}
            <rect
              x="-48"
              y="-46"
              width="96"
              height="19"
              rx="6"
              fill={p.sash}
              stroke="#1E130F"
              strokeWidth="3.6"
            />
            <line x1="-42" y1="-36" x2="42" y2="-36" stroke={p.trimSecondary} strokeWidth="3" strokeDasharray="7 5" />
            {/* Sash tail */}
            <path
              d={`M -34 -32 Q ${-58 + windSway * 0.4} -6 ${-50 + windSway * 0.6} 24`}
              stroke={p.sash}
              strokeWidth="12"
              strokeLinecap="round"
              fill="none"
            />

            {/* HEAD (Tilts to look toward the target ring!) */}
            <g transform={`translate(4, -184) rotate(${headTiltDeg})`}>
              {/* Flowing headband / headscarf tails behind head */}
              <path
                d={`M -34 -4 Q ${-68 + windSway * 0.5} ${8 + Math.sin(animTime * 5) * 4} ${-84 + windSway * 0.8} ${26}`}
                stroke={p.headwear}
                strokeWidth="11"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={`M -32 4 Q ${-62 + windSway * 0.4} ${22 - Math.sin(animTime * 5) * 3} ${-76 + windSway * 0.7} ${42}`}
                stroke={p.headwear}
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
              />

              {/* Face in energetic 3/4 profile looking right toward target */}
              <circle cx="0" cy="0" r="44" fill={p.skin} stroke="#1E130F" strokeWidth="4.2" />
              {/* Hair */}
              <path
                d="M -44 6 C -48 -34 -18 -54 22 -46 C 36 -43 44 -28 42 -12 C 26 -24 6 -24 -10 -12 C -24 -2 -34 12 -44 6 Z"
                fill={p.hair}
                stroke="#1E130F"
                strokeWidth="3.8"
                strokeLinejoin="round"
              />
              {/* Spiky hair tuft for boys or bun for girls */}
              {activeCharacter.gender === "male" ? (
                <path
                  d="M -28 -38 L -40 -54 L -12 -46 L -14 -60 L 10 -48 L 24 -58 L 24 -40"
                  fill={p.hair}
                  stroke="#1E130F"
                  strokeWidth="3.6"
                  strokeLinejoin="round"
                />
              ) : (
                <circle cx="-38" cy="2" r="14" fill={p.hair} stroke="#1E130F" strokeWidth="3.5" />
              )}

              {/* AUTHENTIC ETHNIC HEADWEAR */}
              {p.hasTasselHeadscarf ? (
                // Red Dao iconic tall crimson embroidered headscarf + silver beads + red tassels
                <g>
                  <path
                    d="M -46 -12 Q -42 -58 6 -56 Q 44 -54 44 -16 Q 0 -24 -46 -12 Z"
                    fill="#DC2626"
                    stroke="#1E130F"
                    strokeWidth="3.8"
                  />
                  <path d="M -38 -20 Q 4 -30 40 -20" stroke="#F8FAFC" strokeWidth="4" strokeDasharray="5 5" fill="none" />
                  <path d="M -42 -10 L -48 22 M -36 -8 L -40 24" stroke="#DC2626" strokeWidth="5" strokeLinecap="round" />
                </g>
              ) : (
                // Traditional patterned ethnic headband / headscarf
                <g>
                  <path
                    d="M -44 -10 Q 0 -30 44 -12 L 42 -26 Q 0 -44 -42 -24 Z"
                    fill={p.headwear}
                    stroke="#1E130F"
                    strokeWidth="3.6"
                  />
                  <path
                    d="M -38 -18 Q 0 -34 38 -18"
                    stroke={p.headwearAccent}
                    strokeWidth="4"
                    strokeDasharray="7 5"
                    fill="none"
                  />
                </g>
              )}

              {/* Eye, rosy cheek & joyful smile facing right */}
              <circle cx="24" cy="-2" r="5.5" fill="#1E130F" />
              <circle cx="26" cy="-4" r="2" fill="#FFFFFF" />
              <ellipse cx="18" cy="11" rx="6.5" ry="3.5" fill="#FB7185" opacity="0.55" />
              <path
                d="M 22 18 Q 32 24 38 14"
                stroke="#1E130F"
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
              {/* Ear */}
              <circle cx="-8" cy="6" r="8" fill={p.skin} stroke="#1E130F" strokeWidth="3.2" />
            </g>

            {/* NEAR / BALANCE ARM */}
            <g transform={`translate(-32, -118) rotate(${offArmDeg})`}>
              <path
                d="M -8 -13 L 52 -11 L 52 11 L -8 13 Z"
                fill={p.tunic}
                stroke="#1E130F"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <rect x="38" y="-11" width="14" height="22" fill={p.trimPrimary} stroke="#1E130F" strokeWidth="2.5" />
              <ellipse cx="62" cy="0" rx="13" ry="10.5" fill={p.skin} stroke="#1E130F" strokeWidth="3.5" />
            </g>
          </g>
        </g>

        {/* F. CELEBRATION CONFETTI & SPARK PARTICLES */}
        {particles.map((pt) => {
          const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
          if (pt.kind === "confetti") {
            return (
              <rect
                key={`p-${pt.id}`}
                x={pt.x - pt.size / 2}
                y={pt.y - pt.size / 2}
                width={pt.size * 1.4}
                height={pt.size * 0.8}
                rx="1.5"
                fill={pt.color}
                opacity={alpha}
                transform={`rotate(${pt.rot} ${pt.x} ${pt.y})`}
              />
            );
          }
          return (
            <circle
              key={`p-${pt.id}`}
              cx={pt.x}
              cy={pt.y}
              r={pt.size * alpha}
              fill={pt.color}
              opacity={alpha}
            />
          );
        })}
      </svg>

      {/* 3. CONTEXTUAL SPEECH BUBBLE ABOVE CHARACTER (Matches reference "Correct! Choose the Angle!") */}
      {speechText && (
        <div className="absolute left-[14%] bottom-[38%] z-20 pointer-events-none animate-in fade-in zoom-in-95 duration-200">
          <div className="relative bg-[#FFFDF2] border-[3px] border-[#D97706] rounded-[24px] px-4 py-2.5 shadow-[0_8px_20px_rgba(30,15,5,0.32)] max-w-[240px] text-center">
            {speechTone === "success" && (
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-emerald-500 border-2 border-white shadow flex items-center justify-center text-white font-black text-base">
                ✓
              </div>
            )}
            <p
              className={`font-black text-sm md:text-base leading-tight ${
                speechTone === "error"
                  ? "text-rose-700"
                  : speechTone === "warn"
                  ? "text-amber-700"
                  : "text-amber-950"
              }`}
            >
              {speechText}
            </p>
            {/* Ethnic character nameplate */}
            <p className="text-[11px] font-bold text-amber-700/90 mt-0.5 truncate">
              {activeCharacter.name} · {activeCharacter.ethnicGroup}
            </p>
            {/* Speech bubble pointer tail */}
            <div className="absolute -bottom-2.5 left-8 w-5 h-5 bg-[#FFFDF2] border-r-[3px] border-b-[3px] border-[#D97706] rotate-45" />
          </div>
        </div>
      )}

      {/* 4. FLOATING SCORE NOTIFICATION NEAR TARGET RING */}
      {floatingPoints && (
        <div
          key={floatingPoints.key}
          className="absolute left-[60%] top-[24%] -translate-x-1/2 z-30 pointer-events-none animate-bounce"
        >
          <div className="bg-gradient-to-b from-emerald-500 to-emerald-700 border-[3px] border-amber-300 rounded-2xl px-5 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.45)] text-center">
            <div className="text-2xl md:text-4xl font-black text-amber-200 drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)] tabular-nums whitespace-nowrap">
              {floatingPoints.text}
            </div>
            {floatingPoints.subtext && (
              <div className="text-xs font-extrabold text-white tracking-wide whitespace-nowrap">
                {floatingPoints.subtext}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
