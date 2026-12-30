import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Trophy,
} from "lucide-react";
import {
  ClayDropOutcome,
  formatMeters,
  getCharacterThrowPoseImg,
  getPhaoDatCharacter,
  PHAO_DAT_SPRITES,
  phaoDatSfx,
  PhaoDatTeam,
} from "./phaoDatData";
import { PowerUpIcon2D } from "./PhaoDatAnimations2D";

interface ClayDropAndJudgeStageProps {
  outcome: ClayDropOutcome;
  activeTeam: PhaoDatTeam;
  remainingTilesCount: number;
  onTriggerScreenShake: () => void;
  onMeasurementCommitted: (outcome: ClayDropOutcome) => void;
  onNextTurn: () => void;
}

type StagePhase = "THROW" | "IMPACT" | "PEEL" | "MEASURING" | "CERTIFIED";

interface BurstParticle {
  id: string;
  tx: number;
  ty: number;
  size: number;
  rot: number;
  isDust: boolean;
}

/**
 * Centered courtyard stage coordinates (inside viewBox="0 0 960 430"):
 * - Character stays in the middle (CENTER_X = 480) during throw & impact!
 * - Clay lands left (408) or right (552) depending on courtyard wind direction,
 *   EXPLODES OPEN right there on BÙM!!, and stretches outward in the wind's direction!
 */
const CENTER_X = 480;
const MUD_ANCHOR_Y = 334;
const LANDING_OFFSET_X = 72;

function buildExplodedMudGeometry(outcome: ClayDropOutcome) {
  const dir: 1 | -1 = outcome.windDir === -1 ? -1 : 1;
  const cx = CENTER_X + dir * LANDING_OFFSET_X;
  const cy = MUD_ANCHOR_Y;

  // Measurement starts right at the ruptured explosion lip on the windward side
  const stripStartX = cx + dir * 18;
  // Map 0.5m..5.5m symmetrically to either left (x=44) or right (x=916) of the centered crater
  const maxReachPx = 344;
  const targetLenPx = Math.max(
    58,
    Math.min(maxReachPx, (outcome.measuredMeters / 5.5) * maxReachPx)
  );
  const stripEndX = Math.max(44, Math.min(916, stripStartX + dir * targetLenPx));

  if (outcome.isStraight) {
    const gentleSway = outcome.driftAmount * 5 * dir;
    const mid1X = stripStartX + (stripEndX - stripStartX) * 0.34;
    const mid2X = stripStartX + (stripEndX - stripStartX) * 0.68;
    const stripStartY = cy + 2;
    const stripEndY = cy + gentleSway * 0.35;

    // Continuous exploded pulp body shooting directly out of the burst crater in `dir`
    const explodedStripPath = `M ${cx - dir * 8},${cy + 2} C ${cx + dir * 24},${cy + 2} ${mid1X},${stripStartY + gentleSway * 0.45} ${mid2X},${stripStartY - gentleSway * 0.35} C ${stripEndX - dir * 28},${stripEndY} ${stripEndX - dir * 10},${stripEndY} ${stripEndX},${stripEndY}`;

    return {
      dir,
      cx,
      cy,
      stripStartX,
      stripStartY,
      stripEndX,
      stripEndY,
      explodedStripPath,
      snappedPiecePath: null as string | null,
      slabTiltDeg: gentleSway * 0.3,
      slabOffsetY: 0,
    };
  }

  // Strong wind caught a high throw -> exploded mud blasts out in `dir`, curls & snaps!
  const slabOffsetY = dir * (5 + outcome.driftAmount * 8);
  const slabTiltDeg = dir * (6 + outcome.driftAmount * 8);
  const stripStartY = cy + slabOffsetY;
  const bend1X = stripStartX + dir * (targetLenPx * 0.42);
  const bend2X = stripStartX + dir * (targetLenPx * 0.88);
  const loopY = stripStartY + (40 + outcome.driftAmount * 24);
  const curlBackY = stripStartY - (20 + outcome.driftAmount * 14);
  const stripEndY = curlBackY;

  const explodedStripPath = `M ${cx - dir * 6},${stripStartY} Q ${stripStartX + dir * 8},${stripStartY + 14} ${bend1X},${stripStartY + 22} C ${bend2X + dir * 28},${loopY} ${stripEndX + dir * 32},${loopY - 14} ${stripEndX},${curlBackY}`;

  const pieceX = Math.max(36, Math.min(924, stripEndX + dir * 18));
  const pieceY = curlBackY - 8;
  const snappedPiecePath = `M ${pieceX},${pieceY} Q ${pieceX + dir * 24},${pieceY - 20} ${pieceX + dir * 48},${pieceY + 10} Q ${pieceX + dir * 60},${pieceY + 24} ${pieceX + dir * 44},${pieceY + 30}`;

  return {
    dir,
    cx,
    cy,
    stripStartX,
    stripStartY,
    stripEndX,
    stripEndY,
    explodedStripPath,
    snappedPiecePath,
    slabTiltDeg,
    slabOffsetY,
  };
}

export const ClayDropAndJudgeStage: React.FC<ClayDropAndJudgeStageProps> = ({
  outcome,
  activeTeam,
  remainingTilesCount,
  onTriggerScreenShake,
  onMeasurementCommitted,
  onNextTurn,
}) => {
  const [phase, setPhase] = useState<StagePhase>("THROW");
  const [mudReleased, setMudReleased] = useState<boolean>(false);
  /** 0..1 normalized progress of mud falling from centered hands to left/right ground anchor */
  const [flightT, setFlightT] = useState<number>(0);
  /** 0..1 normalized progress of the BÙM!! explosion ripping the landed mud open */
  const [impactT, setImpactT] = useState<number>(0);
  /** 0..1 normalized progress of the SAME exploded mud stretching out in wind direction & shedding sides */
  const [peelT, setPeelT] = useState<number>(0);
  /** 0..1 normalized progress of the real Village Elder Judge walking & measuring along the exploded mud */
  const [measureT, setMeasureT] = useState<number>(0);
  /** Rhythmic step bob for the real Village Elder Judge */
  const [judgeBob, setJudgeBob] = useState<number>(0);
  const [displayMeters, setDisplayMeters] = useState<number>(0);
  const [particles, setParticles] = useState<BurstParticle[]>([]);

  const committedRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const lastTickStepRef = useRef<number>(0);

  const activeChar = getPhaoDatCharacter(activeTeam.avatarId);
  const geom = useMemo(() => buildExplodedMudGeometry(outcome), [outcome]);
  const powerUpId = outcome.activePowerUp?.id || null;
  const isPowerThrow = powerUpId === "power-throw";
  const isWindShield = powerUpId === "wind-shield";
  const isLuckyBreeze = powerUpId === "lucky-breeze";
  const isDoublePoints = powerUpId === "double-points";

  const stopAllAnimations = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const commitFinalScore = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    setPhase("CERTIFIED");
    setMudReleased(true);
    setFlightT(1);
    setImpactT(1);
    setPeelT(1);
    setMeasureT(1);
    setJudgeBob(0);
    setDisplayMeters(outcome.measuredMeters);

    if (isDoublePoints || (outcome.isStraight && outcome.measuredMeters >= 4.3)) {
      phaoDatSfx.playRecordFanfare();
      phaoDatSfx.playCrowdCheer();
    } else if (outcome.isStraight && outcome.measuredMeters >= 2.6) {
      phaoDatSfx.playCorrect();
    } else {
      phaoDatSfx.playWrong();
    }
    onMeasurementCommitted(outcome);
  };

  useEffect(() => {
    stopAllAnimations();
    committedRef.current = false;
    lastTickStepRef.current = 0;

    setPhase("THROW");
    setMudReleased(false);
    setFlightT(0);
    setImpactT(0);
    setPeelT(0);
    setMeasureT(0);
    setJudgeBob(0);
    setDisplayMeters(0);
    setParticles([]);

    const startTime = performance.now();

    // Timeline milestones (ms)
    const windupEnd = 240;
    const flightDuration = 360 + outcome.height * 34;
    const impactStart = windupEnd + flightDuration;
    const impactDuration = 520;
    const peelStart = impactStart + impactDuration;
    const peelDuration = 720;
    const measureStart = peelStart + peelDuration;
    const measureDuration = Math.max(1220, Math.round(900 + outcome.measuredMeters * 270));
    const certifyAt = measureStart + measureDuration + 240;

    let firedWhoosh = false;
    let firedWind = false;
    let firedImpact = false;
    let firedPeel = false;
    let firedMeasure = false;

    phaoDatSfx.playLiftHeave();

    const tick = (now: number) => {
      const elapsed = now - startTime;

      // 1. CENTERED REAL CHARACTER WINDUP -> MUD RELEASE & ARC LEFT/RIGHT WITH WIND
      if (elapsed < impactStart) {
        if (elapsed < windupEnd) {
          setMudReleased(false);
          setFlightT(0);
        } else {
          if (!firedWhoosh) {
            firedWhoosh = true;
            phaoDatSfx.playWhoosh();
          }
          if (!firedWind && outcome.windSpeed >= 18 && !isWindShield) {
            firedWind = true;
            phaoDatSfx.playWindGust(Math.min(1, outcome.windSpeed / 40));
          }
          setMudReleased(true);
          const ft = Math.min(1, (elapsed - windupEnd) / flightDuration);
          setFlightT(ft);
        }
      }
      // 2. BÙM!! EXPLOSION OF THAT EXACT MUD AT (geom.cx, geom.cy)
      else if (elapsed < peelStart) {
        if (!firedImpact) {
          firedImpact = true;
          setPhase("IMPACT");
          setMudReleased(true);
          setFlightT(1);
          onTriggerScreenShake();
          const powerIdx = isPowerThrow
            ? 4
            : outcome.isStraight
            ? Math.min(4, Math.floor(outcome.measuredMeters))
            : 1;
          phaoDatSfx.playClayExplosion(powerIdx);

          const burstCount = isPowerThrow ? 40 : 32;
          const burst: BurstParticle[] = Array.from({ length: burstCount }, (_, idx) => {
            const angle = (Math.PI * 2 * idx) / burstCount + (Math.random() - 0.5) * 0.25;
            const dist = (isPowerThrow ? 90 : 70) + Math.random() * 155;
            return {
              id: `impact_${Date.now()}_${idx}`,
              tx: Math.cos(angle) * dist + geom.dir * outcome.windSpeed * 1.15,
              ty: Math.sin(angle) * dist - 42,
              size: 8 + Math.random() * 14,
              rot: Math.random() * 520 - 260,
              isDust: idx % 3 === 0,
            };
          });
          setParticles(burst);
        }
        const it = Math.min(1, Math.max(0, (elapsed - impactStart) / impactDuration));
        setImpactT(it);
      }
      // 3. THE SAME EXPLODED MUD BLASTS OUTWARD IN WIND DIRECTION & SHEDS SIDE SCRAPS!
      else if (elapsed < measureStart) {
        if (!firedPeel) {
          firedPeel = true;
          setPhase("PEEL");
          setImpactT(1);
          phaoDatSfx.playMudPeel();
        }
        const pt = Math.min(1, Math.max(0, (elapsed - peelStart) / peelDuration));
        setPeelT(1 - Math.pow(1 - pt, 3));
      }
      // 4. ORIGINAL VILLAGE ELDER JUDGE MOVING ALONG THE EXPLODED MUD PULP TO MEASURE IT!
      else if (elapsed < certifyAt) {
        if (!firedMeasure) {
          firedMeasure = true;
          setPhase("MEASURING");
          setPeelT(1);
        }
        const mt = Math.min(1, Math.max(0, (elapsed - measureStart) / measureDuration));
        setMeasureT(mt);
        setJudgeBob(Math.sin(((elapsed - measureStart) / 140) * Math.PI) * 5);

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
      // 5. CERTIFIED FINAL VERDICT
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
  // Character stays centered at CENTER_X (480); clay falls to left (408) or right (552)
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
  // Character stays right in the center (CENTER_X = 480) with subtle follow-through recoil away from landing side
  const charCenterOffsetX =
    phase === "IMPACT" ? -geom.dir * 26 : mudReleased ? -geom.dir * 16 : 0;
  const charY =
    phase === "IMPACT"
      ? 136
      : mudReleased
      ? 122
      : Math.round(142 - ((outcome.height - 1) / 9) * 58);

  // During IMPACT (0..1): intact mud cracks open & bursts apart from impactT = 0.18 -> 0.86!
  const burstProgress =
    phase === "IMPACT"
      ? Math.min(1, Math.max(0, (impactT - 0.18) / 0.68))
      : phase === "THROW"
      ? 0
      : 1;
  const intactDomeOpacity = Math.max(0, 1 - burstProgress * 1.35);

  // Real Village Elder Judge moves along the exploded mud pulp from start -> tip!
  const judgeProgress = phase === "CERTIFIED" ? 1 : measureT;
  const judgeTipX =
    geom.stripStartX + (geom.stripEndX - geom.stripStartX) * judgeProgress;
  const judgeTipY =
    geom.stripStartY + (geom.stripEndY - geom.stripStartY) * judgeProgress;
  const judgeGroupX = Math.min(
    766,
    Math.max(22, judgeTipX - (geom.dir === 1 ? 66 : 106))
  );
  const judgeGroupY = Math.max(
    42,
    judgeTipY - 228 + (phase === "MEASURING" ? judgeBob : 0)
  );
  // Keep speech bubble safely inside 960px SVG viewport near left/right edges
  const speechShiftX =
    judgeGroupX < 64 ? 46 : judgeGroupX > 710 ? -42 : 0;

  const elderSpeech =
    phase === "MEASURING"
      ? `Measuring... ${formatMeters(displayMeters)}`
      : !outcome.isStraight
      ? `Wind curled it! ${formatMeters(outcome.measuredMeters)}`
      : isDoublePoints
      ? `${formatMeters(outcome.measuredMeters)} × 2 = ${formatMeters(outcome.totalMetersAwarded)}!`
      : outcome.measuredMeters >= 4.7
      ? `${formatMeters(outcome.measuredMeters)}! LEGENDARY!`
      : `${formatMeters(outcome.measuredMeters)} straight!`;

  return (
    <div
      onClick={phase !== "CERTIFIED" ? handleFastForward : undefined}
      className="h-full w-full flex flex-col justify-end relative overflow-visible select-none"
    >
      {/* ===================================================
          SINGLE CONTINUOUS COURTYARD STAGE (NO TOP NOTICE BANNER!)
          Centered Character Throws -> Clay Falls Left/Right with Wind & EXPLODES OPEN ->
          Same Exploded Mud Stretches Outward in Wind Direction ->
          Original Village Elder Judge Measures the Exploded Mud!
      =================================================== */}
      <div className="flex-1 min-h-0 w-full flex flex-col justify-end gap-2 pb-1 relative overflow-visible">
        <div className="flex-1 min-h-0 w-full flex items-end justify-center relative overflow-visible">
          <svg
            viewBox="0 0 960 430"
            className="w-full h-auto max-h-[68vh] select-none overflow-visible"
            role="img"
            aria-label="Centered 2D Phao Dat throw, wind-directional mud explosion, and Village Elder Judge measurement"
          >
            <defs>
              <linearGradient id="continuousMudGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={outcome.mud.colors.light} />
                <stop offset="55%" stopColor={outcome.mud.colors.primary} />
                <stop offset="100%" stopColor={outcome.mud.colors.dark} />
              </linearGradient>
              <radialGradient id="craterHollowGrad" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#3b1d0b" stopOpacity="0.92" />
                <stop offset="68%" stopColor={outcome.mud.colors.dark} stopOpacity="0.88" />
                <stop offset="100%" stopColor={outcome.mud.colors.primary} stopOpacity="1" />
              </radialGradient>
              <radialGradient id="windShieldDomeGrad" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.34" />
                <stop offset="68%" stopColor="#0ea5e9" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.58" />
              </radialGradient>
            </defs>

            {/* 1. REAL ILLUSTRATED CHARACTER SPRITE — STAYS CENTERED IN THE MIDDLE (CENTER_X = 480)! */}
            {showChar && (
              <g
                transform={`translate(${CENTER_X + charCenterOffsetX}, ${charY})`}
                style={{ transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)" }}
              >
                <ellipse cx="0" cy="252" rx="70" ry="12" fill="rgba(35,14,3,0.38)" />
                {/* Power Throw aura ring under feet */}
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
                {/* Mirror sprite cleanly around x=0 when throwing leftward so champion faces wind direction */}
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

            {/* 2. MID-AIR FALLING MUD (Dropping from centered hands left or right with the wind!) */}
            {phase === "THROW" && mudReleased && (
              <g>
                {/* Wind push streaks */}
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

                {/* Lucky Breeze emerald tailwind guide arcs */}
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

                {/* Ground target shadow directly at the windward landing spot */}
                <ellipse
                  cx={geom.cx}
                  cy={geom.cy + 14}
                  rx={Math.round(80 * mudShadowScale)}
                  ry={Math.round(28 * mudShadowScale)}
                  fill="rgba(26, 9, 2, 0.36)"
                />

                {/* Falling 2D Mud Pillow + Active Power-Up Aura */}
                <g transform={`translate(${curMudX}, ${curMudY}) rotate(${curMudRot})`}>
                  {/* Power Throw golden lightning bolts crackling behind falling mud */}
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
                        rx="92"
                        ry="46"
                        fill="rgba(250, 204, 21, 0.24)"
                        stroke="#fde047"
                        strokeWidth="3.5"
                        strokeDasharray="10 6"
                      />
                    </g>
                  )}

                  <line
                    x1="-30"
                    y1="-44"
                    x2="-36"
                    y2="-72"
                    stroke={isPowerThrow ? "#fef08a" : "rgba(255,255,255,0.65)"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1="28"
                    y1="-44"
                    x2="22"
                    y2="-70"
                    stroke={isPowerThrow ? "#fef08a" : "rgba(255,255,255,0.65)"}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M -76,4 C -80,-22 -46,-36 0,-36 C 46,-36 80,-22 76,4 C 73,20 42,24 0,24 C -42,24 -73,20 -76,4 Z"
                    fill="url(#continuousMudGrad)"
                    stroke="#241005"
                    strokeWidth="4.4"
                  />
                  <path
                    d="M -66,4 C -40,14 40,14 66,4"
                    fill="none"
                    stroke={outcome.mud.colors.dark}
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M -44,-20 C -18,-28 18,-28 44,-19"
                    fill="none"
                    stroke={outcome.mud.colors.rim}
                    strokeWidth="5"
                    strokeLinecap="round"
                    opacity="0.58"
                  />

                  {/* Wind Shield glowing cyan protective dome bubble */}
                  {isWindShield && (
                    <g>
                      <ellipse
                        cx="0"
                        cy="-6"
                        rx="96"
                        ry="52"
                        fill="url(#windShieldDomeGrad)"
                        stroke="#7dd3fc"
                        strokeWidth="4.5"
                      />
                      <ellipse
                        cx="0"
                        cy="-6"
                        rx="104"
                        ry="59"
                        fill="none"
                        stroke="#e0f2fe"
                        strokeWidth="2.5"
                        strokeDasharray="14 8"
                        opacity="0.85"
                      />
                      <path
                        d="M -52,-34 Q 0,-48 52,-34"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="4"
                        strokeLinecap="round"
                        opacity="0.72"
                      />
                    </g>
                  )}
                </g>
              </g>
            )}

            {/* 3. SAME MUD EXPLODING OPEN IN-PLACE AT (geom.cx, geom.cy) AND STRETCHING IN WIND DIRECTION! */}
            {phase !== "THROW" && (
              <g>
                {/* 3A. RUPTURED / EXPLODED MUD CRATER BASE (Mirrors cleanly via scale(dir, 1) so open mouth faces wind direction!) */}
                {burstProgress > 0.05 && (
                  <g
                    opacity={Math.min(1, burstProgress * 1.4)}
                    transform={`translate(0, ${geom.slabOffsetY}) rotate(${geom.slabTiltDeg}, ${geom.cx}, ${geom.cy}) translate(${geom.cx}, ${geom.cy}) scale(${geom.dir}, 1) translate(${-geom.cx}, ${-geom.cy})`}
                  >
                    {/* Torn mud splatter shadow */}
                    <ellipse
                      cx={geom.cx + 4}
                      cy={geom.cy + 10}
                      rx="76"
                      ry="32"
                      fill="rgba(26, 9, 2, 0.36)"
                    />

                    {/* Blown-open C-shaped ruptured clay shell crater (OPEN toward wind direction!) */}
                    <path
                      d={`M ${geom.cx + 28},${geom.cy - 28}
                          C ${geom.cx - 8},${geom.cy - 44} ${geom.cx - 64},${geom.cy - 34} ${geom.cx - 72},${geom.cy - 2}
                          C ${geom.cx - 76},${geom.cy + 26} ${geom.cx - 24},${geom.cy + 42} ${geom.cx + 24},${geom.cy + 28}
                          L ${geom.cx + 4},${geom.cy + 16}
                          C ${geom.cx - 28},${geom.cy + 22} ${geom.cx - 48},${geom.cy + 12} ${geom.cx - 46},${geom.cy - 2}
                          C ${geom.cx - 44},${geom.cy - 18} ${geom.cx - 16},${geom.cy - 24} ${geom.cx + 12},${geom.cy - 14} Z`}
                      fill="url(#continuousMudGrad)"
                      stroke="#241005"
                      strokeWidth="4.4"
                      strokeLinejoin="round"
                    />

                    {/* Blown-through dark hollow center crater on the courtyard bricks */}
                    <path
                      d={`M ${geom.cx - 42},${geom.cy - 2}
                          C ${geom.cx - 40},${geom.cy - 16} ${geom.cx - 12},${geom.cy - 20} ${geom.cx + 14},${geom.cy - 12}
                          L ${geom.cx + 16},${geom.cy + 14}
                          C ${geom.cx - 12},${geom.cy + 20} ${geom.cx - 42},${geom.cy + 14} ${geom.cx - 42},${geom.cy - 2} Z`}
                      fill="url(#craterHollowGrad)"
                      opacity="0.72"
                    />

                    {/* Jagged torn clay edge highlights where the mud exploded open */}
                    <path
                      d={`M ${geom.cx - 56},${geom.cy - 18} L ${geom.cx - 46},${geom.cy - 10} M ${geom.cx - 52},${geom.cy + 20} L ${geom.cx - 38},${geom.cy + 12} M ${geom.cx - 18},${geom.cy - 32} L ${geom.cx - 14},${geom.cy - 22}`}
                      stroke={outcome.mud.colors.rim}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      opacity="0.75"
                    />

                    {/* Small scattered exploded clay bits around the ruptured crater */}
                    <circle cx={geom.cx - 82} cy={geom.cy - 18} r="5.5" fill={outcome.mud.colors.primary} stroke="#241005" strokeWidth="2.2" />
                    <circle cx={geom.cx - 64} cy={geom.cy + 38} r="4.5" fill={outcome.mud.colors.dark} stroke="#241005" strokeWidth="2" />
                    <circle cx={geom.cx - 16} cy={geom.cy - 44} r="5" fill={outcome.mud.colors.primary} stroke="#241005" strokeWidth="2.2" />
                    <circle cx={geom.cx + 18} cy={geom.cy + 42} r="4" fill={outcome.mud.colors.dark} stroke="#241005" strokeWidth="2" />
                  </g>
                )}

                {/* 3B. EXPLODED MUD PULP CONTINUOUSLY BLASTING OUTWARD IN WIND DIRECTION! */}
                {(phase === "PEEL" || phase === "MEASURING" || phase === "CERTIFIED") && (
                  <g>
                    {/* Lucky Breeze green shimmer tailwind along the stretching mud strip */}
                    {isLuckyBreeze && phase === "PEEL" && (
                      <path
                        d={geom.explodedStripPath}
                        fill="none"
                        stroke="#4ade80"
                        strokeWidth="34"
                        strokeLinecap="round"
                        opacity={0.35 * (1 - peelT * 0.6)}
                        pathLength={100}
                        style={{
                          strokeDasharray: 100,
                          strokeDashoffset: Math.max(0, 100 - peelT * 100),
                        }}
                      />
                    )}
                    {/* Ground contact shadow under exploded mud strip */}
                    <path
                      d={geom.explodedStripPath}
                      fill="none"
                      stroke="rgba(24, 9, 2, 0.42)"
                      strokeWidth="25"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      transform="translate(0, 7)"
                      pathLength={100}
                      style={{
                        strokeDasharray: 100,
                        strokeDashoffset: Math.max(0, 100 - peelT * 100),
                      }}
                    />
                    {/* Dark clay outline */}
                    <path
                      d={geom.explodedStripPath}
                      fill="none"
                      stroke="#241005"
                      strokeWidth="24"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pathLength={100}
                      style={{
                        strokeDasharray: 100,
                        strokeDashoffset: Math.max(0, 100 - peelT * 100),
                      }}
                    />
                    {/* Main exploded wet clay pulp fill */}
                    <path
                      d={geom.explodedStripPath}
                      fill="none"
                      stroke={outcome.mud.colors.primary}
                      strokeWidth="16"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pathLength={100}
                      style={{
                        strokeDasharray: 100,
                        strokeDashoffset: Math.max(0, 100 - peelT * 100),
                      }}
                    />
                    {/* Glossy inner wet pulp ridge */}
                    <path
                      d={geom.explodedStripPath}
                      fill="none"
                      stroke={outcome.mud.colors.rim}
                      strokeWidth="4.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.78"
                      pathLength={100}
                      style={{
                        strokeDasharray: 100,
                        strokeDashoffset: Math.max(0, 100 - peelT * 100),
                      }}
                    />

                    {/* Torn outer side-rim clay flaps visibly flying off & detaching during PEEL */}
                    {phase === "PEEL" && (
                      <g
                        opacity={Math.max(0, 1 - peelT * 0.9)}
                        transform={`translate(${geom.cx}, ${geom.cy}) scale(${geom.dir}, 1) translate(${-geom.cx}, ${-geom.cy})`}
                      >
                        <path
                          d={`M ${geom.cx - 12},${geom.cy - 24} Q ${geom.cx + 22},${geom.cy - 44} ${geom.cx + 56},${geom.cy - 22}`}
                          fill="none"
                          stroke="#241005"
                          strokeWidth="13"
                          strokeLinecap="round"
                          transform={`translate(${peelT * 28}, ${-peelT * 52}) rotate(${-peelT * 26}, ${geom.cx}, ${geom.cy - 24})`}
                        />
                        <path
                          d={`M ${geom.cx - 12},${geom.cy - 24} Q ${geom.cx + 22},${geom.cy - 44} ${geom.cx + 56},${geom.cy - 22}`}
                          fill="none"
                          stroke={outcome.mud.colors.primary}
                          strokeWidth="8"
                          strokeLinecap="round"
                          transform={`translate(${peelT * 28}, ${-peelT * 52}) rotate(${-peelT * 26}, ${geom.cx}, ${geom.cy - 24})`}
                        />
                        <path
                          d={`M ${geom.cx - 10},${geom.cy + 26} Q ${geom.cx + 24},${geom.cy + 44} ${geom.cx + 54},${geom.cy + 24}`}
                          fill="none"
                          stroke="#241005"
                          strokeWidth="12"
                          strokeLinecap="round"
                          transform={`translate(${peelT * 20}, ${peelT * 42}) rotate(${peelT * 22}, ${geom.cx}, ${geom.cy + 26})`}
                        />
                        <path
                          d={`M ${geom.cx - 10},${geom.cy + 26} Q ${geom.cx + 24},${geom.cy + 44} ${geom.cx + 54},${geom.cy + 24}`}
                          fill="none"
                          stroke={outcome.mud.colors.primary}
                          strokeWidth="7.5"
                          strokeLinecap="round"
                          transform={`translate(${peelT * 20}, ${peelT * 42}) rotate(${peelT * 22}, ${geom.cx}, ${geom.cy + 26})`}
                        />
                      </g>
                    )}

                    {/* Snapped end chunk when strong wind curled & broke the exploded strip */}
                    {geom.snappedPiecePath && peelT > 0.65 && (
                      <g opacity={Math.min(1, (peelT - 0.65) / 0.35)}>
                        <path
                          d={geom.snappedPiecePath}
                          fill="none"
                          stroke="rgba(24, 9, 2, 0.4)"
                          strokeWidth="15"
                          strokeLinecap="round"
                          transform="translate(0, 6)"
                        />
                        <path
                          d={geom.snappedPiecePath}
                          fill="none"
                          stroke="#241005"
                          strokeWidth="15"
                          strokeLinecap="round"
                        />
                        <path
                          d={geom.snappedPiecePath}
                          fill="none"
                          stroke={outcome.mud.colors.primary}
                          strokeWidth="9.5"
                          strokeLinecap="round"
                        />
                      </g>
                    )}
                  </g>
                )}

                {/* 3C. INTACT MUD DOME CRACKING & VIOLENTLY EXPLODING OPEN DURING BÙM!! (Disappears completely!) */}
                {phase === "IMPACT" && (
                  <g>
                    {/* Expanding shockwave rings (supercharged for Power Throw / cyan for Wind Shield / green for Lucky Breeze) */}
                    <ellipse
                      cx={geom.cx}
                      cy={geom.cy + 6}
                      rx={(isPowerThrow ? 105 : 85) + impactT * (isPowerThrow ? 155 : 115)}
                      ry={(isPowerThrow ? 36 : 30) + impactT * (isPowerThrow ? 54 : 42)}
                      fill={
                        isWindShield
                          ? `rgba(56, 189, 248, ${(0.38 * (1 - impactT)).toFixed(2)})`
                          : isLuckyBreeze
                          ? `rgba(74, 222, 128, ${(0.38 * (1 - impactT)).toFixed(2)})`
                          : `rgba(253, 224, 71, ${(0.45 * (1 - impactT)).toFixed(2)})`
                      }
                      stroke={isWindShield ? "#38bdf8" : isLuckyBreeze ? "#4ade80" : "#fde047"}
                      strokeWidth={Math.max(2, (isPowerThrow ? 9 : 7) * (1 - impactT))}
                      opacity={Math.max(0, 1 - impactT * 0.85)}
                    />
                    <ellipse
                      cx={geom.cx}
                      cy={geom.cy + 6}
                      rx={(isPowerThrow ? 125 : 105) + impactT * (isPowerThrow ? 185 : 145)}
                      ry={(isPowerThrow ? 44 : 38) + impactT * (isPowerThrow ? 66 : 52)}
                      fill="none"
                      stroke={isPowerThrow ? "#a855f7" : isWindShield ? "#bae6fd" : "#fb923c"}
                      strokeWidth="5"
                      strokeDasharray="16 10"
                      opacity={Math.max(0, 1 - impactT)}
                    />

                    {/* Comic explosion starburst flash right at the rupturing mud */}
                    <g
                      transform={`translate(${geom.cx}, ${geom.cy - 4}) scale(${(
                        (isPowerThrow ? 0.72 : 0.55) +
                        impactT * (isPowerThrow ? 1.0 : 0.85)
                      ).toFixed(2)})`}
                      opacity={Math.max(0, 1 - Math.max(0, impactT - 0.35) * 1.65)}
                    >
                      <polygon
                        points="0,-82 18,-36 68,-58 38,-16 92,-4 40,18 68,54 18,30 0,72 -22,30 -70,52 -42,16 -92,-6 -40,-18 -68,-56 -18,-34"
                        fill={isPowerThrow ? "#fde047" : "#fef08a"}
                        stroke={isPowerThrow ? "#7e22ce" : "#ea580c"}
                        strokeWidth="4.5"
                        strokeLinejoin="round"
                      />
                    </g>

                    {/* The landed mud dome splitting into exploding halves & vanishing as it bursts open */}
                    {intactDomeOpacity > 0.02 && (
                      <g
                        opacity={intactDomeOpacity}
                        transform={`translate(${geom.cx}, ${geom.cy}) scale(${geom.dir}, 1) translate(${-geom.cx}, ${-geom.cy})`}
                      >
                        <g
                          transform={`translate(${-burstProgress * 22}, ${-burstProgress * 28}) rotate(${-burstProgress * 18}, ${geom.cx}, ${geom.cy})`}
                        >
                          <path
                            d={`M ${geom.cx - 76},${geom.cy + 4} C ${geom.cx - 78},${geom.cy - 32} ${geom.cx - 38},${geom.cy - 44} ${geom.cx + 8},${geom.cy - 40} L ${geom.cx - 6},${geom.cy - 8} L ${geom.cx + 12},${geom.cy + 14} C ${geom.cx - 26},${geom.cy + 26} ${geom.cx - 72},${geom.cy + 22} ${geom.cx - 76},${geom.cy + 4} Z`}
                            fill="url(#continuousMudGrad)"
                            stroke="#241005"
                            strokeWidth="4.6"
                            strokeLinejoin="round"
                          />
                        </g>
                        <g
                          transform={`translate(${burstProgress * 36}, ${-burstProgress * 24}) rotate(${burstProgress * 24}, ${geom.cx}, ${geom.cy})`}
                        >
                          <path
                            d={`M ${geom.cx + 8},${geom.cy - 40} C ${geom.cx + 50},${geom.cy - 36} ${geom.cx + 78},${geom.cy - 18} ${geom.cx + 74},${geom.cy + 6} C ${geom.cx + 70},${geom.cy + 26} ${geom.cx + 42},${geom.cy + 34} ${geom.cx + 12},${geom.cy + 14} L ${geom.cx - 6},${geom.cy - 8} Z`}
                            fill="url(#continuousMudGrad)"
                            stroke="#241005"
                            strokeWidth="4.6"
                            strokeLinejoin="round"
                          />
                        </g>
                        <path
                          d={`M ${geom.cx + 8},${geom.cy - 40} L ${geom.cx - 6},${geom.cy - 8} L ${geom.cx + 12},${geom.cy + 14} L ${geom.cx + 48},${geom.cy + 4}`}
                          fill="none"
                          stroke="#fef08a"
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}

                    {/* Bold BÙM!! Pop Text right over the exploding mud */}
                    <text
                      x={geom.cx}
                      y={geom.cy - 58 - impactT * 18}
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

            {/* 4. REAL GENERATED VILLAGE ELDER JUDGE WALKING & MEASURING DIRECTLY ALONG THE EXPLODED MUD! */}
            {(phase === "MEASURING" || phase === "CERTIFIED") && (
              <g>
                {/* Natural bamboo pegs & measuring cord laid directly along the exploded mud pulp */}
                <line
                  x1={geom.stripStartX}
                  y1={geom.stripStartY - 14}
                  x2={geom.stripStartX}
                  y2={geom.stripStartY + 24}
                  stroke="#facc15"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <line
                  x1={geom.stripStartX}
                  y1={geom.stripStartY + 20}
                  x2={judgeTipX}
                  y2={judgeTipY + 20}
                  stroke={outcome.isStraight ? "#fef08a" : "#fca5a5"}
                  strokeWidth="3.8"
                  strokeDasharray="10 6"
                  strokeLinecap="round"
                />
                <line
                  x1={judgeTipX}
                  y1={judgeTipY - 14}
                  x2={judgeTipX}
                  y2={judgeTipY + 24}
                  stroke={outcome.isStraight ? "#4ade80" : "#ef4444"}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />

                {/* Original Illustrated Village Elder Judge Sprite Gliding & Leaning Along the Actual Mud Strip */}
                <g transform={`translate(${judgeGroupX}, ${judgeGroupY})`}>
                  {/* Speech bubble directly above the Elder Judge (ALWAYS un-flipped for crisp readability!) */}
                  <g transform={`translate(${88 + speechShiftX}, -10)`}>
                    <rect
                      x="-116"
                      y="-38"
                      width="232"
                      height="38"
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
                      y="-13"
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

                  {/* Double Points golden x2 celebration burst floating beside the Elder Judge on certification! */}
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
                          fontSize: 28,
                          fontWeight: 900,
                          fontFamily: "system-ui, sans-serif",
                        }}
                      >
                        ×2
                      </text>
                    </g>
                  )}

                  <ellipse cx="86" cy="222" rx="54" ry="11" fill="rgba(30,12,2,0.38)" />
                  {/* Mirror Elder Judge body cleanly when measuring leftward (dir === -1) */}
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
              </g>
            )}
          </svg>

          {/* Flying Mud & Dust Explosion Particles Anchored Right at the Left/Right Landing Spot */}
          {phase === "IMPACT" &&
            particles.map((p) => (
              <span
                key={p.id}
                className={`absolute bottom-16 ${
                  geom.dir === 1 ? "left-[57%]" : "left-[43%]"
                } z-30 pointer-events-none animate-pd-particle rounded-full`}
                style={{
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.isDust
                    ? isPowerThrow
                      ? "#fde047"
                      : "#fef3c7"
                    : outcome.mud.colors.primary,
                  border: p.isDust
                    ? isPowerThrow
                      ? "2px solid #7e22ce"
                      : "2px solid #f59e0b"
                    : "2px solid #271206",
                  ["--tx" as any]: `${p.tx}px`,
                  ["--ty" as any]: `${p.ty}px`,
                  ["--rot" as any]: `${p.rot}deg`,
                }}
              />
            ))}
        </div>

        {/* SLEEK FLOATING BOTTOM VERDICT & NEXT TURN BAR (Shown once Peel/Measure begins) */}
        {(phase === "PEEL" || phase === "MEASURING" || phase === "CERTIFIED") && (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-amber-950/92 text-amber-50 px-4 py-2.5 rounded-2xl border-[3px] border-amber-400 shadow-[0_6px_0_#270e02] z-30">
            <div className="flex items-center gap-2.5 min-w-0">
              {outcome.activePowerUp && (
                <PowerUpIcon2D
                  id={outcome.activePowerUp.id}
                  className="w-9 h-9 shrink-0 drop-shadow"
                />
              )}
              <div className="px-3 py-1 rounded-xl bg-yellow-300 text-amber-950 font-black text-base sm:text-xl tabular-nums shrink-0 border-2 border-amber-950 flex items-center gap-1.5">
                <span>
                  +{formatMeters(phase === "CERTIFIED" ? outcome.totalMetersAwarded : displayMeters)}
                </span>
                {outcome.multiplier === 2 && phase === "CERTIFIED" && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-950 text-yellow-300 text-xs font-black">
                    ×2
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-amber-100 truncate">
                {outcome.isStraight ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                )}
                <span className="truncate">{outcome.verdictSubtitle}</span>
              </div>
            </div>

            {phase === "CERTIFIED" ? (
              <button
                type="button"
                onClick={onNextTurn}
                className="flex items-center gap-1.5 px-6 py-2 rounded-xl bg-gradient-to-b from-green-500 to-emerald-700 hover:from-green-400 hover:to-emerald-600 text-white font-black text-sm sm:text-base border-b-4 border-emerald-950 shadow-lg cursor-pointer whitespace-nowrap"
              >
                {remainingTilesCount === 0 ? (
                  <>
                    <Trophy className="w-5 h-5" />
                    <span>See Champion Podium</span>
                  </>
                ) : (
                  <>
                    <span>Next Team Turn</span>
                    <ChevronRight className="w-5 h-5" />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFastForward}
                className="px-4 py-1.5 rounded-xl bg-amber-800 hover:bg-amber-700 text-yellow-200 font-black text-xs sm:text-sm border-2 border-amber-400 cursor-pointer whitespace-nowrap"
              >
                Show Final Measure
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
