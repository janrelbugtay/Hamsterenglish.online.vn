import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronRight,
  Ruler,
  Trophy,
  Wind,
} from "lucide-react";
import {
  ClayDropOutcome,
  formatMeters,
  getPhaoDatCharacter,
  getWindProfile,
  PHAO_DAT_SPRITES,
  phaoDatSfx,
  PhaoDatTeam,
} from "./phaoDatData";

interface ClayDropAndJudgeStageProps {
  outcome: ClayDropOutcome;
  activeTeam: PhaoDatTeam;
  remainingTilesCount: number;
  onTriggerScreenShake: () => void;
  onMeasurementCommitted: (outcome: ClayDropOutcome) => void;
  onNextTurn: () => void;
}

type DropSubPhase = "FLIGHT" | "IMPACT" | "MEASURING" | "CERTIFIED";

interface BurstParticle {
  id: string;
  tx: number;
  ty: number;
  size: number;
  rot: number;
  isDust: boolean;
}

/**
 * Generates an SVG path for the unspooling clay side ribbon ("dây pháo")
 * from originX (slab rim at 0m) to targetX (measured length), either laser-straight
 * or dramatically wind-curved/coiled when strong wind carried the clay off-axis.
 */
function buildClayRibbonGeometry(outcome: ClayDropOutcome) {
  const originX = 162;
  const centerY = 166;
  const pxPerMeter = 136; // 5.0m = 680px -> reaches x = 842 inside 920px viewBox
  const endX = Math.min(846, originX + outcome.measuredMeters * pxPerMeter);

  if (outcome.isStraight) {
    // Tiny organic hand-made clay undulation (+/- 2.5px) while staying unmistakably straight!
    const seg1X = originX + (endX - originX) * 0.33;
    const seg2X = originX + (endX - originX) * 0.68;
    const sway = (outcome.driftAmount * 5) * outcome.windDir;
    const mainPath = `M ${originX - 18},${centerY - 22} Q ${originX - 4},${centerY - 4} ${originX + 10},${centerY} C ${seg1X},${centerY + sway * 0.45} ${seg2X},${centerY - sway * 0.35} ${endX},${centerY}`;
    return {
      originX,
      centerY,
      pxPerMeter,
      endX,
      mainPath,
      brokenTailPath: null as string | null,
      slabOffsetY: sway * 0.4,
      slabRotateDeg: sway * 0.35,
    };
  }

  // Wind carried the falling mud! Slab lands tilted/shifted, and the side ribbon
  // snakes, loops, and snaps off the straight line (mirroring real crooked Pháo Đất drops).
  const dir = outcome.windDir;
  const slabOffsetY = dir * (14 + outcome.driftAmount * 18);
  const slabRotateDeg = dir * (9 + outcome.driftAmount * 12);
  const startY = centerY + slabOffsetY;
  const bendX1 = originX + (endX - originX) * 0.42;
  const bendX2 = originX + (endX - originX) * 0.85;
  const curlPeakY = startY + dir * (48 + outcome.driftAmount * 36);
  const snapY = startY - dir * (22 + outcome.driftAmount * 18);

  const mainPath = `M ${originX - 14},${startY - 18} Q ${originX + 6},${startY + dir * 10} ${bendX1},${startY + dir * 18} C ${bendX2},${curlPeakY} ${endX + 36},${curlPeakY - dir * 12} ${endX},${snapY}`;

  // Detached snapped clay tail piece flung sideways by the wind
  const tailStartX = endX + 18;
  const tailStartY = snapY - dir * 10;
  const brokenTailPath = `M ${tailStartX},${tailStartY} Q ${tailStartX + 36},${tailStartY - dir * 24} ${tailStartX + 68},${tailStartY + dir * 14}`;

  return {
    originX,
    centerY,
    pxPerMeter,
    endX,
    mainPath,
    brokenTailPath,
    slabOffsetY,
    slabRotateDeg,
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
  const [subPhase, setSubPhase] = useState<DropSubPhase>("FLIGHT");
  const [flightProgress, setFlightProgress] = useState<"RISE" | "FALL">("RISE");
  const [ribbonExpanded, setRibbonExpanded] = useState<boolean>(false);
  const [judgeVisible, setJudgeVisible] = useState<boolean>(false);
  const [displayMeters, setDisplayMeters] = useState<number>(0);
  const [particles, setParticles] = useState<BurstParticle[]>([]);

  const committedRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const rulerIntervalRef = useRef<number | null>(null);

  const windProfile = getWindProfile(outcome.windSpeed);
  const activeChar = getPhaoDatCharacter(activeTeam.avatarId);
  const geom = useMemo(() => buildClayRibbonGeometry(outcome), [outcome]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rulerIntervalRef.current) {
      window.clearInterval(rulerIntervalRef.current);
      rulerIntervalRef.current = null;
    }
  };

  const commitFinalScore = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    setDisplayMeters(outcome.measuredMeters);
    setSubPhase("CERTIFIED");
    setRibbonExpanded(true);
    setJudgeVisible(true);

    if (outcome.isStraight && outcome.measuredMeters >= 4.4) {
      phaoDatSfx.playRecordFanfare();
      phaoDatSfx.playCrowdCheer();
    } else if (outcome.isStraight && outcome.measuredMeters >= 2.8) {
      phaoDatSfx.playCorrect();
    } else {
      phaoDatSfx.playWrong();
    }
    onMeasurementCommitted(outcome);
  };

  useEffect(() => {
    committedRef.current = false;
    setSubPhase("FLIGHT");
    setFlightProgress("RISE");
    setRibbonExpanded(false);
    setJudgeVisible(false);
    setDisplayMeters(0);

    // 1. Throw rises into the courtyard air; wind gust plays if windy!
    phaoDatSfx.playLiftHeave();
    if (outcome.windSpeed >= 18) {
      const gustId = window.setTimeout(() => {
        phaoDatSfx.playWindGust(Math.min(1, outcome.windSpeed / 42));
      }, 220);
      timersRef.current.push(gustId);
    }

    // 2. Peak -> Fast drop downward
    const fallId = window.setTimeout(() => {
      setFlightProgress("FALL");
      phaoDatSfx.playWhoosh();
    }, 520);
    timersRef.current.push(fallId);

    // 3. Ground Impact -> Thunderous BÙM!! CRACK!!
    const impactId = window.setTimeout(() => {
      setSubPhase("IMPACT");
      onTriggerScreenShake();
      const powerIdx = outcome.isStraight
        ? Math.min(4, Math.floor(outcome.measuredMeters))
        : 1;
      phaoDatSfx.playClayExplosion(powerIdx);

      const burst: BurstParticle[] = Array.from({ length: 24 }, (_, idx) => {
        const angle = (Math.PI * 2 * idx) / 24 + (Math.random() - 0.5) * 0.3;
        const dist = 65 + Math.random() * 110;
        return {
          id: `drop_p_${Date.now()}_${idx}`,
          tx: Math.cos(angle) * dist + outcome.windDir * outcome.windSpeed * 1.3,
          ty: Math.sin(angle) * dist - 30,
          size: 8 + Math.random() * 12,
          rot: Math.random() * 480 - 240,
          isDust: idx % 3 === 0,
        };
      });
      setParticles(burst);
    }, 980);
    timersRef.current.push(impactId);

    // 4. Transition to Courtyard Floor Ribbon + Village Elder Judge Measuring!
    const measureId = window.setTimeout(() => {
      setSubPhase("MEASURING");
      const expandId = window.setTimeout(() => setRibbonExpanded(true), 80);
      const judgeId = window.setTimeout(() => setJudgeVisible(true), 240);
      timersRef.current.push(expandId, judgeId);

      // Animate bamboo measuring rod ticking smoothly from 0.0m -> measuredMeters
      const startTickId = window.setTimeout(() => {
        let cur = 0;
        let step = 0;
        const target = outcome.measuredMeters;
        const increment = Math.max(0.1, Math.round((target / 18) * 10) / 10);

        rulerIntervalRef.current = window.setInterval(() => {
          step += 1;
          cur = Math.min(target, Math.round((cur + increment) * 10) / 10);
          setDisplayMeters(cur);
          if (step % 2 === 1) phaoDatSfx.playRulerTick(step);

          if (cur >= target) {
            if (rulerIntervalRef.current) {
              window.clearInterval(rulerIntervalRef.current);
              rulerIntervalRef.current = null;
            }
            const certId = window.setTimeout(() => commitFinalScore(), 260);
            timersRef.current.push(certId);
          }
        }, 72);
      }, 460);
      timersRef.current.push(startTickId);
    }, 1680);
    timersRef.current.push(measureId);

    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  const handleFastForward = () => {
    if (subPhase === "CERTIFIED") return;
    clearTimers();
    commitFinalScore();
  };

  // Visual climb height for FLIGHT stage (Level 1 = low, Level 10 = very high near top)
  const apexRisePx = 35 + outcome.height * 17;
  const windPushPx = outcome.windDir * Math.round(outcome.driftAmount * 145);
  const tiltDeg = outcome.windDir * Math.round(outcome.driftAmount * 36);

  // Live ruler tip x coordinate in SVG space
  const rulerTipX = Math.min(
    846,
    geom.originX + displayMeters * geom.pxPerMeter
  );

  const elderQuote =
    subPhase === "MEASURING"
      ? "Hold still! Measuring your clay ribbon from the slab..."
      : !outcome.isStraight
      ? `Wind carried the mud off-line! Only ${formatMeters(outcome.measuredMeters)} straight.`
      : outcome.measuredMeters >= 4.8
      ? `EXTRAORDINARY! ${formatMeters(outcome.measuredMeters)} laser-straight festival legend!`
      : outcome.measuredMeters >= 3.8
      ? `Official count: ${formatMeters(outcome.measuredMeters)}! Clean straight ribbon!`
      : `Official measure: ${formatMeters(outcome.measuredMeters)} straight on the courtyard!`;

  return (
    <div
      onClick={subPhase !== "CERTIFIED" ? handleFastForward : undefined}
      className="h-full flex flex-col justify-between bg-gradient-to-b from-amber-50/92 via-amber-50/86 to-amber-100/95 backdrop-blur-[2px] rounded-[2.2rem] border-[6px] border-amber-800 shadow-[0_10px_0_#451a03] p-3.5 sm:p-5 relative overflow-hidden"
    >
      {/* TOP STATUS BAR */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2">
          <div
            className="w-9 h-9 rounded-xl border-2 border-white shadow flex items-center justify-center p-0.5 shrink-0"
            style={{ backgroundColor: activeTeam.color }}
          >
            <img
              src={activeChar.avatarImg}
              alt={activeTeam.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="text-sm sm:text-base font-black text-amber-950 leading-tight">
              {activeTeam.name} · {outcome.mud.name} ({outcome.mud.weightLabel})
            </div>
            <div className="text-xs font-bold text-amber-800 tabular-nums">
              Throw Height {outcome.height}/10 · Wind {outcome.windSpeed} km/h ({windProfile.label}{" "}
              {outcome.windDir === 1 ? "→" : "←"})
            </div>
          </div>
        </div>

        {/* Dynamic Phase Headline */}
        {subPhase === "FLIGHT" && (
          <div className="px-4 py-1 rounded-xl bg-amber-900 text-yellow-300 font-black text-sm sm:text-base border-2 border-amber-950 shadow">
            {flightProgress === "RISE"
              ? `Throwing to Height ${outcome.height}/10...`
              : outcome.driftAmount > 0.42
              ? "STRONG WIND CARRYING MUD!"
              : "Dropping Flat!"}
          </div>
        )}
        {subPhase === "IMPACT" && (
          <div className="px-5 py-1 rounded-xl bg-red-600 text-yellow-200 font-black text-lg sm:text-xl border-2 border-yellow-300 shadow animate-bounce">
            BÙM!! CRACK!!
          </div>
        )}
        {subPhase === "MEASURING" && (
          <div className="flex items-center gap-2 px-4 py-1 rounded-xl bg-amber-800 text-yellow-200 font-black text-sm sm:text-base border-2 border-amber-950 shadow tabular-nums">
            <Ruler className="w-4 h-4" />
            <span>Judge Measuring: {formatMeters(displayMeters)}</span>
          </div>
        )}
        {subPhase === "CERTIFIED" && (
          <div
            className={`flex items-center gap-2 px-4 py-1 rounded-xl font-black text-sm sm:text-lg border-2 shadow ${
              !outcome.isStraight
                ? "bg-red-600 text-white border-red-950"
                : outcome.measuredMeters >= 4.4
                ? "bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-amber-950 border-amber-950"
                : "bg-emerald-600 text-white border-emerald-950"
            }`}
          >
            {outcome.isStraight ? (
              <Award className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
            <span>{outcome.verdictTitle}</span>
          </div>
        )}
      </div>

      {/* ===================================================
          STAGE VIEW 1: FLIGHT & SLAM IMPACT
      =================================================== */}
      {(subPhase === "FLIGHT" || subPhase === "IMPACT") && (
        <div className="flex-1 min-h-0 relative flex items-center justify-center overflow-hidden my-1 rounded-2xl bg-gradient-to-b from-sky-200/70 via-amber-100/50 to-amber-300/70 border-2 border-amber-700/40">
          {/* Vertical 1-10 Height Reference Ladder on Left */}
          <div className="absolute left-3 top-3 bottom-3 w-12 flex flex-col justify-between items-center py-1 bg-amber-950/80 rounded-xl border-2 border-amber-400/70 text-[10px] font-black text-amber-200 tabular-nums z-10">
            {[10, 8, 6, 4, 2, 1].map((h) => (
              <span
                key={h}
                className={
                  Math.abs(h - outcome.height) <= 1
                    ? "text-yellow-300 scale-110"
                    : "opacity-65"
                }
              >
                H{h}
              </span>
            ))}
          </div>

          {/* Active Wind Streaks blowing across flight path */}
          {outcome.windSpeed >= 14 && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className={`absolute h-1.5 rounded-full bg-gradient-to-r from-transparent via-sky-500/70 to-transparent ${
                    outcome.windDir === 1 ? "animate-pd-wind-right" : "animate-pd-wind-left"
                  }`}
                  style={{
                    top: `${14 + i * 16}%`,
                    width: `${90 + outcome.windSpeed * 2}px`,
                    animationDuration: `${Math.max(0.65, 2.2 - outcome.windSpeed / 26)}s`,
                    animationDelay: `${i * 0.16}s`,
                  }}
                />
              ))}
            </div>
          )}

          {/* Wind Drift Warning Callout mid-air */}
          {subPhase === "FLIGHT" && outcome.driftAmount > 0.38 && (
            <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 text-white font-black text-xs sm:text-sm border-2 border-yellow-300 shadow-lg animate-pulse">
              <Wind className="w-4 h-4" />
              <span>
                Wind Pushing {outcome.windDir === 1 ? "Right →" : "← Left"}!
              </span>
            </div>
          )}

          {/* Flying Hollow Clay Boat during FLIGHT */}
          {subPhase === "FLIGHT" && (
            <div
              className="relative z-20 transition-all ease-out"
              style={{
                transitionDuration: flightProgress === "RISE" ? "480ms" : "420ms",
                transform:
                  flightProgress === "RISE"
                    ? `translate(${Math.round(windPushPx * 0.55)}px, -${apexRisePx}px) rotate(${Math.round(
                        tiltDeg * 0.6
                      )}deg) scale(1.08)`
                    : `translate(${windPushPx}px, 95px) rotate(${tiltDeg}deg) scale(0.96)`,
              }}
            >
              <svg viewBox="0 0 180 100" className="w-36 sm:w-44 h-auto drop-shadow-[0_14px_18px_rgba(45,18,5,0.45)]">
                <rect
                  x="16"
                  y="18"
                  width="148"
                  height="64"
                  rx="28"
                  fill={outcome.mud.colors.primary}
                  stroke="#271206"
                  strokeWidth="5"
                />
                <rect
                  x="28"
                  y="28"
                  width="124"
                  height="42"
                  rx="20"
                  fill={outcome.mud.colors.dark}
                  stroke="#271206"
                  strokeWidth="3.5"
                />
                <path
                  d="M 46,24 L 134,24"
                  stroke={outcome.mud.colors.rim}
                  strokeWidth="4"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              </svg>
            </div>
          )}

          {/* Ground Impact Scene */}
          {subPhase === "IMPACT" && (
            <div className="relative flex items-center justify-center">
              <div className="absolute bottom-2 left-1/3 -translate-x-1/2 w-52 h-20 rounded-full border-[6px] border-yellow-300 animate-pd-shockwave pointer-events-none z-20" />
              <div
                className="absolute bottom-2 left-1/3 -translate-x-1/2 w-52 h-20 rounded-full border-[6px] border-orange-500 animate-pd-shockwave pointer-events-none z-20"
                style={{ animationDelay: "0.09s" }}
              />
              {particles.map((p) => (
                <span
                  key={p.id}
                  className="absolute bottom-14 left-1/3 z-30 pointer-events-none animate-pd-particle rounded-full"
                  style={{
                    width: p.size,
                    height: p.size,
                    backgroundColor: p.isDust ? "#fef3c7" : outcome.mud.colors.primary,
                    border: p.isDust ? "2px solid #f59e0b" : "2px solid #271206",
                    ["--tx" as any]: `${p.tx}px`,
                    ["--ty" as any]: `${p.ty}px`,
                    ["--rot" as any]: `${p.rot}deg`,
                  }}
                />
              ))}
              <div className="relative animate-pd-lunge-slam z-10">
                <img
                  src={PHAO_DAT_SPRITES.slamming}
                  alt="Clay slamming onto the courtyard"
                  referrerPolicy="no-referrer"
                  className="h-[210px] sm:h-[265px] w-auto object-contain drop-shadow-[0_14px_22px_rgba(45,18,5,0.45)]"
                />
              </div>
            </div>
          )}

          {/* Courtyard Stone Floor Line */}
          <div className="absolute bottom-0 inset-x-0 h-14 bg-gradient-to-t from-amber-900/45 to-transparent pointer-events-none" />
        </div>
      )}

      {/* ===================================================
          STAGE VIEW 2: COURTYARD CLAY RIBBON & ELDER JUDGE MEASUREMENT
      =================================================== */}
      {(subPhase === "MEASURING" || subPhase === "CERTIFIED") && (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 my-1">
          {/* Interactive Measuring Arena: Courtyard Floor SVG + Elder Judge Sprite */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            {/* LEFT/CENTER: Courtyard Floor Slab, Unspooling Side Ribbon & 0m-5m Ruler */}
            <div className="lg:col-span-9 relative rounded-2xl border-4 border-amber-900 bg-gradient-to-b from-[#d8c4a6] via-[#cbb391] to-[#bfa47e] shadow-inner overflow-hidden flex items-center justify-center p-2">
              <svg
                viewBox="0 0 920 310"
                className="w-full h-full max-h-[340px] select-none overflow-visible"
                role="img"
                aria-label={`Clay ribbon measured at ${formatMeters(displayMeters)}`}
              >
                <defs>
                  <linearGradient id="slabTopGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={outcome.mud.colors.light} />
                    <stop offset="55%" stopColor={outcome.mud.colors.primary} />
                    <stop offset="100%" stopColor={outcome.mud.colors.dark} />
                  </linearGradient>
                  <linearGradient id="bambooRulerGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#fde047" />
                    <stop offset="55%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#b45309" />
                  </linearGradient>
                </defs>

                {/* Courtyard Stone Flagstone Pattern */}
                <g opacity="0.22" stroke="#5c4328" strokeWidth="1.5">
                  <line x1="0" y1="62" x2="920" y2="62" />
                  <line x1="0" y1="124" x2="920" y2="124" />
                  <line x1="0" y1="186" x2="920" y2="186" />
                  <line x1="0" y1="248" x2="920" y2="248" />
                  {[110, 240, 370, 500, 630, 760, 880].map((lx) => (
                    <line key={lx} x1={lx} y1="0" x2={lx} y2="310" />
                  ))}
                </g>

                {/* Official Painted White Chalk Straight-Line Track */}
                <rect
                  x={geom.originX}
                  y={geom.centerY - 38}
                  width={geom.pxPerMeter * 5}
                  height="76"
                  rx="8"
                  fill="rgba(255,251,235,0.22)"
                  stroke="rgba(255,255,255,0.72)"
                  strokeWidth="2.5"
                  strokeDasharray="10 7"
                />
                {/* Center Straight Axis Guide */}
                <line
                  x1={geom.originX}
                  y1={geom.centerY}
                  x2={geom.originX + geom.pxPerMeter * 5}
                  y2={geom.centerY}
                  stroke="rgba(255,255,255,0.58)"
                  strokeWidth="2"
                  strokeDasharray="6 6"
                />

                {/* 0m, 1m, 2m, 3m, 4m, 5m Meter Gridlines & Labels */}
                {[0, 1, 2, 3, 4, 5].map((m) => {
                  const mx = geom.originX + m * geom.pxPerMeter;
                  const reached = displayMeters >= m - 0.05;
                  return (
                    <g key={m}>
                      <line
                        x1={mx}
                        y1="38"
                        x2={mx}
                        y2="255"
                        stroke={m === 5 ? "#b45309" : "rgba(92,51,23,0.38)"}
                        strokeWidth={m === 5 ? "3" : "1.8"}
                        strokeDasharray={m === 0 || m === 5 ? undefined : "5 5"}
                      />
                      {/* Half-meter tick */}
                      {m < 5 && (
                        <line
                          x1={mx + geom.pxPerMeter / 2}
                          y1="236"
                          x2={mx + geom.pxPerMeter / 2}
                          y2="252"
                          stroke="rgba(92,51,23,0.4)"
                          strokeWidth="1.5"
                        />
                      )}
                      <rect
                        x={mx - 24}
                        y="10"
                        width="48"
                        height="24"
                        rx="7"
                        fill={
                          m === 5
                            ? reached
                              ? "#eab308"
                              : "#78350f"
                            : reached
                            ? "#15803d"
                            : "#451a03"
                        }
                        stroke="#fffbeb"
                        strokeWidth="1.8"
                      />
                      <text
                        x={mx}
                        y="26"
                        textAnchor="middle"
                        fill={m === 5 && reached ? "#451a03" : "#fffbeb"}
                        style={{
                          fontSize: 13,
                          fontWeight: 900,
                          fontFamily: "system-ui, sans-serif",
                        }}
                      >
                        {m}m
                      </text>
                    </g>
                  );
                })}

                {/* Dropped Flattened Pháo Đất Clay Slab at 0m Origin */}
                <g
                  transform={`translate(0, ${geom.slabOffsetY}) rotate(${geom.slabRotateDeg}, 100, ${geom.centerY})`}
                >
                  {/* Ground shadow under slab */}
                  <ellipse
                    cx="102"
                    cy={geom.centerY + 8}
                    rx="72"
                    ry="54"
                    fill="rgba(45,18,5,0.28)"
                  />
                  {/* Flat rectangular-oval clay body (like the user's real Pháo Đất photos!) */}
                  <rect
                    x="32"
                    y={geom.centerY - 50}
                    width="136"
                    height="98"
                    rx="38"
                    fill="url(#slabTopGrad)"
                    stroke="#271206"
                    strokeWidth="4.5"
                  />
                  {/* Burst rim bevel & tiny clay air-pop cracks */}
                  <path
                    d={`M 54,${geom.centerY - 12} L 88,${geom.centerY + 4} L 122,${geom.centerY - 18} M 88,${geom.centerY + 4} L 100,${geom.centerY + 26}`}
                    stroke="#271206"
                    strokeWidth="2.8"
                    fill="none"
                    strokeLinecap="round"
                    opacity="0.6"
                  />
                  {/* Clay splash crumbs around the slab */}
                  <circle cx="48" cy={geom.centerY - 60} r="4.5" fill={outcome.mud.colors.dark} />
                  <circle cx="144" cy={geom.centerY + 56} r="5.5" fill={outcome.mud.colors.primary} />
                  <circle cx="24" cy={geom.centerY + 18} r="4" fill={outcome.mud.colors.dark} />
                </g>

                {/* THE CLAY SIDE RIBBON ("DÂY PHÁO" / STREAK) */}
                <g>
                  {/* Soft floor shadow beneath the ribbon */}
                  <path
                    d={geom.mainPath}
                    fill="none"
                    stroke="rgba(35,14,4,0.34)"
                    strokeWidth="20"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(0, 6)"
                    pathLength={100}
                    style={{
                      strokeDasharray: 100,
                      strokeDashoffset: ribbonExpanded ? 0 : 100,
                      transition: "stroke-dashoffset 680ms cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                  />
                  {/* Dark outer cartoon ink outline of the clay ribbon */}
                  <path
                    d={geom.mainPath}
                    fill="none"
                    stroke="#241005"
                    strokeWidth="21"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={100}
                    style={{
                      strokeDasharray: 100,
                      strokeDashoffset: ribbonExpanded ? 0 : 100,
                      transition: "stroke-dashoffset 680ms cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                  />
                  {/* Inner clay color body */}
                  <path
                    d={geom.mainPath}
                    fill="none"
                    stroke={outcome.mud.colors.primary}
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={100}
                    style={{
                      strokeDasharray: 100,
                      strokeDashoffset: ribbonExpanded ? 0 : 100,
                      transition: "stroke-dashoffset 680ms cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                  />
                  {/* Raised glossy clay ridge highlight */}
                  <path
                    d={geom.mainPath}
                    fill="none"
                    stroke={outcome.mud.colors.rim}
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.72"
                    pathLength={100}
                    style={{
                      strokeDasharray: 100,
                      strokeDashoffset: ribbonExpanded ? 0 : 100,
                      transition: "stroke-dashoffset 680ms cubic-bezier(0.16, 1, 0.3, 1)",
                    }}
                  />

                  {/* If wind broke the clay ribbon, show the detached snapped tail piece */}
                  {geom.brokenTailPath && (
                    <g
                      style={{
                        opacity: ribbonExpanded ? 1 : 0,
                        transition: "opacity 450ms ease-out 350ms",
                      }}
                    >
                      <path
                        d={geom.brokenTailPath}
                        fill="none"
                        stroke="#241005"
                        strokeWidth="15"
                        strokeLinecap="round"
                      />
                      <path
                        d={geom.brokenTailPath}
                        fill="none"
                        stroke={outcome.mud.colors.primary}
                        strokeWidth="9.5"
                        strokeLinecap="round"
                      />
                      {/* Red break indicator */}
                      <circle
                        cx={geom.endX + 8}
                        cy={geom.centerY + geom.slabOffsetY - outcome.windDir * 14}
                        r="11"
                        fill="#dc2626"
                        stroke="#fffbeb"
                        strokeWidth="2.5"
                      />
                      <text
                        x={geom.endX + 8}
                        y={geom.centerY + geom.slabOffsetY - outcome.windDir * 14 + 4}
                        textAnchor="middle"
                        fill="#ffffff"
                        style={{ fontSize: 13, fontWeight: 900 }}
                      >
                        ✕
                      </text>
                    </g>
                  )}
                </g>

                {/* ANIMATED GOLDEN BAMBOO MEASURING ROD ALONG THE FLOOR */}
                <g>
                  {/* Rod base rail */}
                  <rect
                    x={geom.originX}
                    y="246"
                    width={Math.max(8, rulerTipX - geom.originX)}
                    height="18"
                    rx="5"
                    fill="url(#bambooRulerGrad)"
                    stroke="#451a03"
                    strokeWidth="2.8"
                  />
                  {/* Wooden graduation ticks along measured rod */}
                  {Array.from({ length: Math.floor(displayMeters * 4) + 1 }).map((_, idx) => {
                    const tx = geom.originX + idx * (geom.pxPerMeter / 4);
                    if (tx > rulerTipX - 4) return null;
                    const isWhole = idx % 4 === 0;
                    return (
                      <line
                        key={idx}
                        x1={tx}
                        y1="247"
                        x2={tx}
                        y2={isWhole ? "262" : "256"}
                        stroke="#451a03"
                        strokeWidth={isWhole ? "2.4" : "1.4"}
                      />
                    );
                  })}

                  {/* Vertical Laser/Plumb Guide from Ruler Tip to Ribbon End */}
                  <line
                    x1={rulerTipX}
                    y1="72"
                    x2={rulerTipX}
                    y2="246"
                    stroke={outcome.isStraight ? "#16a34a" : "#dc2626"}
                    strokeWidth="3"
                    strokeDasharray="6 4"
                  />

                  {/* Live Flag Readout Badge at Ruler Tip */}
                  <g transform={`translate(${Math.min(820, Math.max(210, rulerTipX))}, 270)`}>
                    <rect
                      x="-52"
                      y="0"
                      width="104"
                      height="32"
                      rx="10"
                      fill={outcome.isStraight ? "#15803d" : "#dc2626"}
                      stroke="#fef08a"
                      strokeWidth="3"
                    />
                    <text
                      x="0"
                      y="21"
                      textAnchor="middle"
                      fill="#ffffff"
                      style={{
                        fontSize: 18,
                        fontWeight: 900,
                        fontFamily: "system-ui, sans-serif",
                      }}
                    >
                      {formatMeters(displayMeters)}
                    </text>
                  </g>
                </g>

                {/* On-Floor Status Stamp */}
                {subPhase === "CERTIFIED" && (
                  <g transform="translate(520, 62)">
                    <rect
                      x="-135"
                      y="-20"
                      width="270"
                      height="34"
                      rx="10"
                      fill={outcome.isStraight ? "rgba(21,128,61,0.92)" : "rgba(185,28,28,0.92)"}
                      stroke="#fef08a"
                      strokeWidth="2.5"
                    />
                    <text
                      x="0"
                      y="2"
                      textAnchor="middle"
                      fill="#fffbeb"
                      style={{
                        fontSize: 14,
                        fontWeight: 900,
                        fontFamily: "system-ui, sans-serif",
                      }}
                    >
                      {outcome.isStraight
                        ? `STRAIGHT LINE CERTIFIED · ${formatMeters(outcome.measuredMeters)}`
                        : `WIND CURVED · ONLY ${formatMeters(outcome.measuredMeters)} STRAIGHT`}
                    </text>
                  </g>
                )}
              </svg>
            </div>

            {/* RIGHT PANEL: VILLAGE ELDER JUDGE CHARACTER & OFFICIAL CALLOUT */}
            <div className="lg:col-span-3 flex lg:flex-col items-center justify-between gap-2 bg-gradient-to-b from-amber-100 to-orange-100/95 rounded-2xl border-4 border-amber-800 p-3 shadow-md relative overflow-hidden">
              {/* Speech Bubble */}
              <div className="w-full bg-white rounded-2xl border-[3px] border-amber-900 p-2.5 shadow-sm text-left lg:text-center relative">
                <div className="text-[11px] font-black uppercase tracking-wide text-red-700">
                  Village Elder Judge
                </div>
                <p className="text-xs sm:text-sm font-extrabold text-amber-950 leading-snug mt-0.5">
                  “{elderQuote}”
                </p>
              </div>

              {/* Generated Push Wars-style Traditional Vietnamese Village Elder Judge Sprite */}
              <div
                className={`flex-1 flex items-center justify-center transition-all duration-500 ${
                  judgeVisible
                    ? "translate-y-0 opacity-100 scale-100"
                    : "translate-y-8 opacity-0 scale-90"
                }`}
              >
                <img
                  src={PHAO_DAT_SPRITES.judgeElder}
                  alt="Traditional Vietnamese Village Elder Judge holding a bamboo measuring stick"
                  referrerPolicy="no-referrer"
                  className="h-32 sm:h-40 lg:h-48 w-auto object-contain drop-shadow-[0_10px_14px_rgba(69,26,3,0.38)]"
                />
              </div>

              {/* Certified Big Meter Score Card */}
              <div className="w-full rounded-xl bg-amber-950 text-amber-50 px-3 py-2 text-center border-2 border-yellow-400">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  Official Distance Added
                </div>
                <div className="text-2xl sm:text-3xl font-black text-yellow-300 tabular-nums leading-tight">
                  +{formatMeters(subPhase === "CERTIFIED" ? outcome.totalMetersAwarded : displayMeters)}
                </div>
                {subPhase === "CERTIFIED" && outcome.bonusMeters > 0 && (
                  <div className="text-[11px] font-black text-emerald-300 tabular-nums">
                    ({formatMeters(outcome.measuredMeters)} clay + {formatMeters(outcome.bonusMeters)} bonus)
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* BOTTOM ACTION & BREAKDOWN BAR */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t-2 border-amber-300">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-950">
              {outcome.isStraight ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{outcome.verdictSubtitle}</span>
            </div>

            {subPhase === "CERTIFIED" ? (
              <button
                type="button"
                onClick={onNextTurn}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-2xl bg-gradient-to-b from-green-500 to-emerald-700 hover:from-green-400 hover:to-emerald-600 text-white font-black text-sm sm:text-base border-b-4 border-emerald-950 shadow-lg cursor-pointer whitespace-nowrap"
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
                className="px-4 py-1.5 rounded-xl bg-amber-900/90 hover:bg-amber-800 text-amber-100 font-black text-xs border-2 border-amber-950 cursor-pointer whitespace-nowrap"
              >
                Show Final Measure
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
