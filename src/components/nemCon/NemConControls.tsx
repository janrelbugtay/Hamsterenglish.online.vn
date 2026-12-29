import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flame,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  Wind,
  XCircle,
  Zap,
} from "lucide-react";
import {
  EthnicCharacterPortraitSVG,
  getNemConCharacter,
  getPostureLabel,
  NemConQuestion,
  NemConTeam,
  WindCondition,
} from "./nemConData";

// ============================================================================
// 1. ANIMATED NUMBER COUNTER HOOK (Smooth Scoreboard Updates)
// ============================================================================

function useAnimatedScore(target: number) {
  const [display, setDisplay] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const startVal = prevRef.current;
    const diff = target - startVal;
    if (diff === 0) return;

    const duration = 450;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(startVal + diff * eased));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = target;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return display;
}

// ============================================================================
// 2. TEAM SCOREBOARD (Matches Reference Crimson Dragon / Jade Tiger Panels)
// ============================================================================

interface TeamScoreBannerProps {
  team: NemConTeam;
  isActive: boolean;
  roundNumber: number;
  totalRounds: number;
  side: "left" | "right";
}

const TeamScoreBanner: React.FC<TeamScoreBannerProps> = ({
  team,
  isActive,
  side,
}) => {
  const animatedScore = useAnimatedScore(team.score);
  const char = getNemConCharacter(team.avatarId);
  const isCrimson = team.colorTheme === "crimson";

  return (
    <div
      className={`relative flex items-center gap-2.5 md:gap-3.5 px-3 md:px-4 py-1.5 md:py-2 rounded-full border-[3px] transition-all duration-200 ${
        isCrimson
          ? "bg-gradient-to-r from-[#8B1519] via-[#B91C1C] to-[#7F1D1D] border-[#FBBF24]"
          : "bg-gradient-to-r from-[#064E3B] via-[#0F766E] to-[#115E59] border-[#FBBF24]"
      } ${
        isActive
          ? "ring-4 ring-amber-300/90 shadow-[0_0_26px_rgba(251,191,36,0.75)] scale-[1.03]"
          : "opacity-90 shadow-[0_6px_16px_rgba(0,0,0,0.35)]"
      }`}
    >
      {/* Ethnic Character Circular Avatar */}
      <div className="relative w-11 h-11 md:w-14 md:h-14 rounded-full bg-[#FEF3C7] border-[3px] border-[#F59E0B] overflow-hidden shrink-0 shadow-inner flex items-center justify-center">
        {char.avatarImg ? (
          <img
            src={char.avatarImg}
            alt={char.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top scale-110"
          />
        ) : (
          <EthnicCharacterPortraitSVG character={char} className="w-full h-full" />
        )}
      </div>

      {/* Team Name + Ethnic Champion + Turn Status */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="font-black text-white text-sm md:text-lg leading-none truncate drop-shadow">
            {team.name}
          </span>
          {team.currentStreak >= 2 && (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-black text-amber-200 shrink-0">
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              {team.currentStreak}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-100/90 mt-0.5 truncate">
          <span className="truncate">{char.name}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{team.successfulThrows} hits</span>
          {isActive && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300 font-black shrink-0">TURN</span>
            </>
          )}
        </div>
      </div>

      {/* Animated Score Value */}
      <div
        className={`pl-2.5 pr-1 text-right shrink-0 border-l border-white/20 ${
          side === "right" ? "min-w-[54px]" : "min-w-[54px]"
        }`}
      >
        <div className="text-2xl md:text-3xl font-black text-white tabular-nums leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]">
          {animatedScore}
        </div>
        <div className="text-[10px] font-bold text-amber-200/90 leading-none mt-0.5">
          PTS
        </div>
      </div>
    </div>
  );
};

export const TeamScoreboard: React.FC<{
  teams: NemConTeam[];
  activeTeamIndex: number;
  roundNumber: number;
  totalRounds: number;
}> = ({ teams, activeTeamIndex, roundNumber, totalRounds }) => {
  if (teams.length < 2) return null;
  return (
    <div className="w-full flex items-center justify-between gap-3 px-3 md:px-6 pointer-events-auto">
      <div className="w-[34%] max-w-[360px]">
        <TeamScoreBanner
          team={teams[0]}
          isActive={activeTeamIndex === 0}
          roundNumber={roundNumber}
          totalRounds={totalRounds}
          side="left"
        />
      </div>
      <div className="w-[34%] max-w-[360px]">
        <TeamScoreBanner
          team={teams[1]}
          isActive={activeTeamIndex === 1}
          roundNumber={roundNumber}
          totalRounds={totalRounds}
          side="right"
        />
      </div>
    </div>
  );
};

// ============================================================================
// 3. WIND SYSTEM INDICATOR
// ============================================================================

export const WindIndicator: React.FC<{
  wind: WindCondition;
  roundNumber: number;
  totalRounds: number;
}> = ({ wind, roundNumber, totalRounds }) => {
  const absSpeed = Math.abs(wind.speedMs).toFixed(1);
  const arrow =
    wind.direction === "RIGHT" ? "→ RIGHT" : wind.direction === "LEFT" ? "← LEFT" : "CALM";

  return (
    <div className="inline-flex items-center gap-3 bg-[#1E1432]/88 backdrop-blur-sm border-2 border-[#F59E0B] rounded-xl px-3.5 py-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.35)] text-white">
      <div className="flex items-center gap-1.5 text-xs md:text-sm font-black text-amber-300 tabular-nums whitespace-nowrap">
        <Target className="w-4 h-4 text-amber-400" />
        <span>
          Round {roundNumber}/{totalRounds}
        </span>
        <span className="text-amber-100/60" aria-hidden="true">·</span>
        <span className="text-emerald-300">+{roundNumber * 2} pts</span>
      </div>
      <div className="h-4 w-px bg-white/20" />
      <div className="flex items-center gap-1.5 text-xs md:text-sm font-black whitespace-nowrap tabular-nums">
        <Wind className="w-4 h-4 text-sky-300" />
        <span className="text-sky-200">WIND:</span>
        <span className="text-white">
          {wind.direction === "CALM" ? "0.0 m/s · CALM" : `${absSpeed} m/s ${arrow}`}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// 4. QUESTION PANEL (Matches Reference Parchment-Gold Framed Quiz Card)
// ============================================================================

interface QuestionPanelProps {
  question: NemConQuestion;
  questionNumber: number;
  totalQuestions: number;
  activeTeam: NemConTeam;
  selectedOption: string | null;
  answerState: "IDLE" | "CORRECT" | "WRONG";
  timeLeft: number | null;
  maxTime: number;
  onSelectOption: (option: string) => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

export const QuestionPanel: React.FC<QuestionPanelProps> = ({
  question,
  questionNumber,
  activeTeam,
  selectedOption,
  answerState,
  timeLeft,
  maxTime,
  onSelectOption,
}) => {
  const locked = answerState !== "IDLE";

  return (
    <div className="w-full max-w-[660px] mx-auto pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
      <div className="relative bg-gradient-to-b from-[#FFFDF2] to-[#FEF3C7] border-[4px] border-[#D97706] rounded-[24px] px-5 pt-6 pb-4 shadow-[0_14px_32px_rgba(30,15,5,0.42)]">
        {/* Top Purple-Gold "Question X" Ribbon Crest (Exact match to reference image) */}
        <div className="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-b from-[#6D28D9] to-[#4C1D95] border-[3px] border-[#FBBF24] rounded-full px-5 py-1 shadow-md flex items-center gap-2 whitespace-nowrap">
          <span className="text-xs md:text-sm font-black text-white tracking-wide">
            Question {questionNumber}
          </span>
          <span className="text-amber-300/70" aria-hidden="true">·</span>
          <span className="text-xs font-extrabold text-amber-200">
            {activeTeam.name}
          </span>
          {timeLeft !== null && maxTime > 0 && (
            <>
              <span className="text-amber-300/70" aria-hidden="true">·</span>
              <span
                className={`text-xs font-black tabular-nums ${
                  timeLeft <= 5 ? "text-rose-300" : "text-emerald-200"
                }`}
              >
                {timeLeft}s
              </span>
            </>
          )}
        </div>

        {/* Optional Timer Progress Bar */}
        {timeLeft !== null && maxTime > 0 && (
          <div className="w-full h-1.5 bg-amber-900/15 rounded-full overflow-hidden mb-2.5">
            <div
              className={`h-full transition-all duration-300 ${
                timeLeft <= 5 ? "bg-rose-500" : "bg-emerald-500"
              }`}
              style={{ width: `${Math.max(0, (timeLeft / maxTime) * 100)}%` }}
            />
          </div>
        )}

        {/* Question Prompt Text */}
        <h2 className="text-center font-black text-[#1E1B4B] text-lg md:text-2xl leading-snug mb-3.5 text-balance">
          {question.question}
        </h2>

        {/* 4 Answer Choices */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {question.options.slice(0, 4).map((opt, idx) => {
            const isSelected = selectedOption === opt;
            const isCorrectOpt =
              opt.trim().toLowerCase() === question.correctAnswer.trim().toLowerCase();

            let btnStyle =
              "bg-white hover:bg-amber-50 border-[#A16207]/50 text-[#1E1B4B] hover:-translate-y-0.5";
            if (locked) {
              if (isCorrectOpt) {
                btnStyle =
                  "bg-gradient-to-b from-emerald-500 to-emerald-600 border-emerald-700 text-white shadow-[0_4px_12px_rgba(16,185,129,0.45)] scale-[1.03]";
              } else if (isSelected && !isCorrectOpt) {
                btnStyle =
                  "bg-gradient-to-b from-rose-500 to-rose-600 border-rose-800 text-white shadow-[0_4px_12px_rgba(225,29,72,0.45)]";
              } else {
                btnStyle = "bg-white/60 border-amber-900/20 text-slate-500 opacity-70";
              }
            }

            return (
              <button
                key={idx}
                type="button"
                disabled={locked}
                onClick={() => onSelectOption(opt)}
                className={`relative flex items-center gap-2 px-3 py-2.5 rounded-full border-[2.5px] font-extrabold text-sm md:text-base transition-all duration-150 cursor-pointer disabled:cursor-default min-h-[44px] ${btnStyle}`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                    locked && isCorrectOpt
                      ? "bg-white text-emerald-700"
                      : locked && isSelected
                      ? "bg-white text-rose-700"
                      : "bg-[#4C1D95] text-white"
                  }`}
                >
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="truncate text-left flex-1">{opt}</span>
                {locked && isCorrectOpt && (
                  <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
                )}
                {locked && isSelected && !isCorrectOpt && (
                  <XCircle className="w-5 h-5 text-white shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {/* Feedback Banner inside Card */}
        {answerState === "CORRECT" && (
          <div className="mt-3 flex items-center justify-center gap-2 text-emerald-700 font-black text-sm md:text-base animate-in zoom-in-95 duration-150">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>CORRECT! YOU EARNED A THROW!</span>
          </div>
        )}
        {answerState === "WRONG" && (
          <div className="mt-3 flex items-center justify-center gap-2 text-rose-700 font-black text-sm md:text-base animate-in zoom-in-95 duration-150">
            <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>
              Incorrect! Correct answer: &ldquo;{question.correctAnswer}&rdquo; — Next Team&apos;s Turn
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 5. RANDOM POWER GENERATOR PANEL (Matches Reference Glowing Purple-Gold Crest)
// ============================================================================

export const RandomPowerPanel: React.FC<{
  displayPower: number;
  isSpinning: boolean;
}> = ({ displayPower, isSpinning }) => {
  return (
    <div
      className={`inline-flex flex-col items-center justify-center px-6 py-2.5 rounded-2xl border-[3.5px] border-[#FBBF24] bg-gradient-to-b from-[#5B21B6] via-[#4C1D95] to-[#2E1065] shadow-[0_0_32px_rgba(251,191,36,0.62)] transition-transform duration-200 ${
        isSpinning ? "scale-105" : "scale-100"
      }`}
    >
      <div className="flex items-center gap-1.5 text-amber-300 text-xs font-black tracking-widest uppercase">
        <Zap className={`w-4 h-4 fill-amber-300 ${isSpinning ? "animate-pulse" : ""}`} />
        <span>{isSpinning ? "GENERATING POWER..." : "POWER"}</span>
      </div>
      <div className="text-4xl md:text-5xl font-black text-amber-200 tabular-nums leading-none mt-0.5 drop-shadow-[0_3px_2px_rgba(0,0,0,0.75)]">
        {displayPower}
      </div>
    </div>
  );
};

// ============================================================================
// 6. SEMICIRCULAR ANGLE SELECTOR + THROW BUTTON (Exact Match to Reference UI)
// ============================================================================

interface AngleSelectorProps {
  angle: number;
  power: number;
  isAngleConfirmed: boolean;
  onChangeAngle: (nextAngle: number) => void;
  onConfirmAndThrow: () => void;
  disabled?: boolean;
}

export const AngleSelector: React.FC<AngleSelectorProps> = ({
  angle,
  power,
  onChangeAngle,
  onConfirmAndThrow,
  disabled = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const posture = getPostureLabel(angle);

  // Convert pointer x/y on the semicircular gauge into [1..100] degrees
  const updateAngleFromPointer = (clientX: number, clientY: number) => {
    if (!svgRef.current || disabled) return;
    const rect = svgRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.92;
    const dx = clientX - cx;
    const dy = cy - clientY; // positive upward
    // Map left (-180° / PI) to 1° and right (0°) to 100°
    let thetaRad = Math.atan2(Math.max(4, dy), dx); // [0..PI]
    const norm = 1 - thetaRad / Math.PI; // 0 at far left, 1 at far right
    const deg = Math.round(1 + Math.max(0, Math.min(1, norm)) * 99);
    onChangeAngle(deg);
  };

  // Pointer geometry in SVG coordinates (viewBox 0 0 420 170, center at 210, 160, radius 132)
  const cx = 210;
  const cy = 158;
  const outerR = 140;
  const innerR = 82;
  const norm = (angle - 1) / 99;
  const pointerRad = Math.PI * (1 - norm); // PI (left) -> 0 (right)
  const needleOuterX = cx + Math.cos(pointerRad) * (outerR + 8);
  const needleOuterY = cy - Math.sin(pointerRad) * (outerR + 8);
  const needleInnerX = cx + Math.cos(pointerRad) * (innerR - 4);
  const needleInnerY = cy - Math.sin(pointerRad) * (innerR - 4);

  const ticks = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  return (
    <div className="w-full max-w-[920px] mx-auto px-3 flex flex-col md:flex-row items-center md:items-end justify-center gap-3 md:gap-6 pointer-events-auto">
      {/* Semicircular Rainbow Gauge + Power Crest */}
      <div className="flex flex-col items-center">
        {/* Power Badge nested cleanly right above the gauge */}
        <div className="-mb-3 z-10">
          <RandomPowerPanel displayPower={power} isSpinning={false} />
        </div>

        <div className="relative flex flex-col items-center">
          <svg
            ref={svgRef}
            viewBox="0 0 420 172"
            className="w-[320px] sm:w-[390px] md:w-[440px] h-auto touch-none cursor-pointer drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]"
            onPointerDown={(e) => {
              if (disabled) return;
              draggingRef.current = true;
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              updateAngleFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current || disabled) return;
              updateAngleFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
            }}
          >
            <defs>
              <linearGradient id="angleArcGrad" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="#1D4ED8" />
                <stop offset="28%" stopColor="#3B82F6" />
                <stop offset="52%" stopColor="#FACC15" />
                <stop offset="76%" stopColor="#F97316" />
                <stop offset="100%" stopColor="#DC2626" />
              </linearGradient>
            </defs>

            {/* Outer Gold Frame Arc */}
            <path
              d={`M ${cx - outerR} ${cy} A ${outerR} ${outerR} 0 0 1 ${cx + outerR} ${cy} L ${cx + innerR} ${cy} A ${innerR} ${innerR} 0 0 0 ${cx - innerR} ${cy} Z`}
              fill="url(#angleArcGrad)"
              stroke="#FBBF24"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            {/* Inner Dark Outline */}
            <path
              d={`M ${cx - outerR - 3} ${cy} A ${outerR + 3} ${outerR + 3} 0 0 1 ${cx + outerR + 3} ${cy}`}
              fill="none"
              stroke="#78350F"
              strokeWidth="2.5"
            />

            {/* Tick Marks & Readable Degree Labels (10° - 100°) */}
            {ticks.map((deg) => {
              const tNorm = (deg - 1) / 99;
              const rad = Math.PI * (1 - tNorm);
              const x1 = cx + Math.cos(rad) * (outerR - 3);
              const y1 = cy - Math.sin(rad) * (outerR - 3);
              const x2 = cx + Math.cos(rad) * (outerR - 14);
              const y2 = cy - Math.sin(rad) * (outerR - 14);
              const lx = cx + Math.cos(rad) * ((outerR + innerR) * 0.5 - 2);
              const ly = cy - Math.sin(rad) * ((outerR + innerR) * 0.5 - 2);
              const isNearSelected = Math.abs(deg - angle) <= 5;

              return (
                <g key={deg}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#FFFFFF"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <text
                    x={lx}
                    y={ly + 4}
                    textAnchor="middle"
                    fill={isNearSelected ? "#FEF08A" : "#FFFFFF"}
                    fontSize={isNearSelected ? "14" : "12"}
                    fontWeight="900"
                    style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}
                  >
                    {deg}°
                  </text>
                </g>
              );
            })}

            {/* Glowing Selected Angle Needle + Golden Triangle Marker */}
            <line
              x1={needleInnerX}
              y1={needleInnerY}
              x2={needleOuterX}
              y2={needleOuterY}
              stroke="#FEF08A"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle
              cx={needleOuterX}
              cy={needleOuterY}
              r="9"
              fill="#F59E0B"
              stroke="#FFFFFF"
              strokeWidth="3"
            />
          </svg>

          {/* Bottom Controls: Left Arrow | Big 60° Readout | Right Arrow */}
          <div className="-mt-12 flex items-center gap-3 z-10">
            <button
              type="button"
              disabled={disabled || angle <= 1}
              onClick={() => onChangeAngle(Math.max(1, angle - 1))}
              aria-label="Decrease throwing angle"
              className="w-11 h-11 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 border-[3px] border-[#78350F] text-[#78350F] hover:brightness-110 active:translate-y-0.5 flex items-center justify-center shadow-md cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-7 h-7 stroke-[3]" />
            </button>

            <div className="min-w-[126px] px-5 py-1.5 rounded-full bg-[#2E1065] border-[3.5px] border-[#FBBF24] text-center shadow-[0_6px_16px_rgba(0,0,0,0.45)]">
              <div className="text-3xl font-black text-white tabular-nums leading-none">
                {angle}°
              </div>
              <div className="text-[10px] font-extrabold text-amber-300 leading-tight mt-0.5 whitespace-nowrap">
                {posture.label}
              </div>
            </div>

            <button
              type="button"
              disabled={disabled || angle >= 100}
              onClick={() => onChangeAngle(Math.min(100, angle + 1))}
              aria-label="Increase throwing angle"
              className="w-11 h-11 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 border-[3px] border-[#78350F] text-[#78350F] hover:brightness-110 active:translate-y-0.5 flex items-center justify-center shadow-md cursor-pointer disabled:opacity-40"
            >
              <ChevronRight className="w-7 h-7 stroke-[3]" />
            </button>
          </div>

          <p className="mt-1.5 text-[11px] font-bold text-white/95 bg-slate-950/65 px-3 py-0.5 rounded-md">
            {posture.hint} · Use ← → keys or drag gauge
          </p>
        </div>
      </div>

      {/* Big Glossy Crimson-Gold THROW Button (Exact Match to Reference Bottom-Right CTA) */}
      <button
        type="button"
        disabled={disabled}
        onClick={onConfirmAndThrow}
        className="group relative w-28 h-28 md:w-32 md:h-32 rounded-full bg-gradient-to-b from-[#EF4444] via-[#DC2626] to-[#991B1B] border-[5px] border-[#FBBF24] shadow-[0_10px_0_#7F1D1D,0_16px_30px_rgba(0,0,0,0.5)] hover:brightness-110 active:translate-y-1.5 active:shadow-[0_4px_0_#7F1D1D] transition-all flex flex-col items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
      >
        <span className="absolute inset-1.5 rounded-full border-2 border-white/30 pointer-events-none" />
        {/* Stylized throwing motion hand icon */}
        <svg viewBox="0 0 64 42" className="w-12 h-8 md:w-14 md:h-9 mb-0.5 drop-shadow">
          <path
            d="M 6 12 Q 20 8 34 10 M 4 20 Q 18 17 32 18 M 8 28 Q 20 26 30 26"
            stroke="#FEF08A"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 32 16 C 39 10 49 12 56 18 C 58 20 56 24 51 24 L 44 24 C 49 26 48 31 43 32 L 31 32 C 26 32 24 27 26 22 Z"
            fill="#FEF08A"
            stroke="#78350F"
            strokeWidth="2.2"
          />
        </svg>
        <span className="text-xl md:text-2xl font-black text-white tracking-wider drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]">
          THROW
        </span>
      </button>
    </div>
  );
};

// ============================================================================
// 7. VICTORY SCREEN (Trophy, Ethnic Champions, Stats & Action Buttons)
// ============================================================================

interface VictoryScreenProps {
  teams: NemConTeam[];
  totalRounds: number;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  onReviewQuestions: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  teams,
  totalRounds,
  onPlayAgain,
  onReturnToLobby,
  onReviewQuestions,
}) => {
  const sorted = [...teams].sort(
    (a, b) =>
      b.score - a.score ||
      b.successfulThrows - a.successfulThrows ||
      b.perfectAngles - a.perfectAngles
  );
  const isTie = sorted.length >= 2 && sorted[0].score === sorted[1].score;
  const winner = sorted[0];
  const winnerChar = getNemConCharacter(winner?.avatarId);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-300 overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-gradient-to-b from-[#FFFDF2] to-[#FEF3C7] border-[5px] border-[#D97706] rounded-[32px] p-6 md:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.65)] text-center">
        {/* Confetti Header Sparkles */}
        <div className="flex items-center justify-center gap-3 mb-2">
          <Sparkles className="w-7 h-7 text-amber-500 animate-pulse" />
          <div className="w-16 h-16 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border-4 border-[#92400E] flex items-center justify-center shadow-lg">
            <Trophy className="w-9 h-9 text-[#78350F]" />
          </div>
          <Sparkles className="w-7 h-7 text-amber-500 animate-pulse" />
        </div>

        <p className="text-xs font-black uppercase tracking-widest text-amber-700">
          Ném Còn Spring Festival Championship · {totalRounds} Rounds Complete
        </p>
        <h2 className="text-3xl md:text-5xl font-black text-[#7C2D12] mt-1 text-balance">
          {isTie ? "It's a Festival Tie!" : `${winner.name} Win!`}
        </h2>

        {/* Winning Champion Portrait */}
        {!isTie && (
          <div className="mt-4 flex flex-col items-center">
            <div className="w-28 h-28 md:w-32 md:h-32 rounded-2xl bg-gradient-to-b from-amber-100 to-orange-100 border-4 border-amber-500 p-1 shadow-md overflow-hidden flex items-center justify-center">
              {winnerChar.avatarImg ? (
                <img
                  src={winnerChar.avatarImg}
                  alt={winnerChar.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <EthnicCharacterPortraitSVG character={winnerChar} className="w-full h-full" />
              )}
            </div>
            <p className="mt-1.5 text-sm font-extrabold text-amber-900">
              Champion Thrower: {winnerChar.name} ({winnerChar.ethnicGroup})
            </p>
          </div>
        )}

        {/* Team Final Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          {sorted.map((t, idx) => {
            const c = getNemConCharacter(t.avatarId);
            const isFirst = idx === 0 && !isTie;
            return (
              <div
                key={t.id}
                className={`rounded-2xl p-4 border-2 text-left transition-all ${
                  isFirst
                    ? "bg-gradient-to-br from-amber-100 to-yellow-50 border-amber-500 shadow-md"
                    : "bg-white/85 border-amber-900/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-amber-50 border-2 border-amber-400 overflow-hidden shrink-0 flex items-center justify-center">
                      {c.avatarImg ? (
                        <img
                          src={c.avatarImg}
                          alt={c.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <EthnicCharacterPortraitSVG character={c} className="w-full h-full" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-lg text-[#1E1B4B] truncate">
                        {t.name}
                      </div>
                      <div className="text-xs font-bold text-amber-800 truncate">
                        {c.name} · {c.ethnicGroup}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-3xl font-black text-[#B91C1C] tabular-nums leading-none">
                      {t.score}
                    </div>
                    <div className="text-[11px] font-bold text-amber-800">POINTS</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-amber-900/15 text-center">
                  <div>
                    <div className="text-base font-black text-slate-900 tabular-nums">
                      {t.successfulThrows}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">Ring Hits</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-emerald-700 tabular-nums">
                      {t.perfectAngles}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">Perfect Angles</div>
                  </div>
                  <div>
                    <div className="text-base font-black text-orange-600 tabular-nums">
                      {t.bestStreak}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">Best Streak</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-700 border-2 border-emerald-300 text-white font-black text-base shadow-[0_4px_0_#065F46] hover:brightness-110 active:translate-y-0.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-5 h-5" />
            Play Again
          </button>
          <button
            type="button"
            onClick={onReviewQuestions}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 border-2 border-amber-700 text-[#451A03] font-black text-base shadow-[0_4px_0_#92400E] hover:brightness-105 active:translate-y-0.5 cursor-pointer whitespace-nowrap"
          >
            <Award className="w-5 h-5" />
            Review Questions
          </button>
          <button
            type="button"
            onClick={onReturnToLobby}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border-2 border-amber-900/30 text-[#451A03] font-extrabold text-base hover:bg-amber-50 cursor-pointer whitespace-nowrap"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
};
