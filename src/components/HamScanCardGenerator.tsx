import React, { useMemo, useState } from "react";
import {
  Printer,
  Grid,
  UserCheck,
  RotateCw,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Sliders,
} from "lucide-react";
import {
  AnswerChoice,
  HamScanClass,
  HamScanStudent,
  answerToRotationDeg,
  generateHamTagMatrix,
} from "../utils/hamscanEngine";

interface SingleHamTagCardProps {
  cardNumber: number;
  studentName?: string;
  studentNumber?: string;
  classNameLabel?: string;
  showStudentInfo?: boolean;
  colorMode?: "bw" | "color";
  orientation?: AnswerChoice;
  compact?: boolean;
}

export const SingleHamTagCard: React.FC<SingleHamTagCardProps> = ({
  cardNumber,
  studentName,
  studentNumber,
  classNameLabel,
  showStudentInfo = true,
  colorMode = "bw",
  orientation = "A",
  compact = false,
}) => {
  const matrix = useMemo(() => generateHamTagMatrix(cardNumber), [cardNumber]);
  const rotationDeg = answerToRotationDeg(orientation);

  // Build 8x8 full grid (outer 1-cell solid black border + inner 6x6 asymmetric HamTag matrix)
  const fullGrid = useMemo(() => {
    const grid: number[][] = Array.from({ length: 8 }, () => Array(8).fill(1));
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        grid[r + 1][c + 1] = matrix[r][c];
      }
    }
    return grid;
  }, [matrix]);

  const edgeColors: Record<AnswerChoice, string> =
    colorMode === "color"
      ? {
          A: "#2563EB",
          B: "#7C3AED",
          C: "#059669",
          D: "#D97706",
        }
      : {
          A: "#0F172A",
          B: "#0F172A",
          C: "#0F172A",
          D: "#0F172A",
        };

  return (
    <div
      className={`relative bg-white border-2 border-slate-900 rounded-xl select-none flex flex-col items-center justify-between transition-transform duration-300 ${
        compact ? "p-3" : "p-5"
      }`}
      style={{
        aspectRatio: "1 / 1",
        transform: `rotate(${rotationDeg}deg)`,
      }}
    >
      {/* Corner card number badges in all 4 orientations for instant student reference */}
      <div className="absolute top-2 left-2.5 text-[11px] font-mono font-bold text-slate-700 tabular-nums">
        #{String(cardNumber).padStart(2, "0")}
      </div>
      <div className="absolute top-2 right-2.5 text-[11px] font-mono font-bold text-slate-700 tabular-nums rotate-90">
        #{String(cardNumber).padStart(2, "0")}
      </div>
      <div className="absolute bottom-2 right-2.5 text-[11px] font-mono font-bold text-slate-700 tabular-nums rotate-180">
        #{String(cardNumber).padStart(2, "0")}
      </div>
      <div className="absolute bottom-2 left-2.5 text-[11px] font-mono font-bold text-slate-700 tabular-nums -rotate-90">
        #{String(cardNumber).padStart(2, "0")}
      </div>

      {/* TOP EDGE: Orientation A (0 deg upright) */}
      <div className="w-full flex flex-col items-center">
        <div
          className={`font-mono font-black tracking-widest leading-none flex items-center gap-1 ${
            compact ? "text-base" : "text-2xl"
          }`}
          style={{ color: edgeColors.A }}
        >
          <span>▲</span>
          <span>A</span>
        </div>
      </div>

      {/* MIDDLE ROW: Left Edge (B when rotated 90 CW -> so Left Edge is D when upright, wait:
          If card rotates 90° CW, the LEFT edge moves to the TOP!
          Wait: let's verify!
          When you rotate a square 90° CLOCKWISE:
          - What was on the LEFT edge moves to the TOP!
          - What was on the BOTTOM edge moves to the LEFT, and at 180° moves to the TOP!
          - What was on the RIGHT edge moves to the TOP when rotated 270° CW (90° CCW)!
          Let's label each edge so that when rotated to that angle, the letter at the TOP is upright! */}
      <div className="w-full flex-1 flex items-center justify-between my-1">
        {/* LEFT EDGE -> becomes TOP when rotated 90° CW (Answer B) */}
        <div className="flex items-center justify-center w-7">
          <div
            className={`font-mono font-black tracking-widest leading-none -rotate-90 flex items-center gap-1 ${
              compact ? "text-base" : "text-2xl"
            }`}
            style={{ color: edgeColors.B }}
          >
            <span>▲</span>
            <span>B</span>
          </div>
        </div>

        {/* CENTER 8x8 OPTICAL ARUCO/HAMTAG MATRIX */}
        <div className="flex-1 max-w-[68%] aspect-square p-1.5 bg-white border-2 border-slate-900">
          <svg
            viewBox="0 0 8 8"
            className="w-full h-full block"
            shapeRendering="crispEdges"
          >
            <rect x="0" y="0" width="8" height="8" fill="#FFFFFF" />
            {fullGrid.map((row, rIdx) =>
              row.map((cell, cIdx) =>
                cell === 1 ? (
                  <rect
                    key={`${rIdx}-${cIdx}`}
                    x={cIdx}
                    y={rIdx}
                    width={1}
                    height={1}
                    fill="#0F172A"
                  />
                ) : null
              )
            )}
          </svg>
        </div>

        {/* RIGHT EDGE -> becomes TOP when rotated 270° CW (Answer D) */}
        <div className="flex items-center justify-center w-7">
          <div
            className={`font-mono font-black tracking-widest leading-none rotate-90 flex items-center gap-1 ${
              compact ? "text-base" : "text-2xl"
            }`}
            style={{ color: edgeColors.D }}
          >
            <span>▲</span>
            <span>D</span>
          </div>
        </div>
      </div>

      {/* BOTTOM EDGE -> becomes TOP when rotated 180° (Answer C) */}
      <div className="w-full flex flex-col items-center">
        <div
          className={`font-mono font-black tracking-widest leading-none rotate-180 flex items-center gap-1 ${
            compact ? "text-base" : "text-2xl"
          }`}
          style={{ color: edgeColors.C }}
        >
          <span>▲</span>
          <span>C</span>
        </div>
        {showStudentInfo && (studentName || classNameLabel) && (
          <div className="mt-1 text-center truncate max-w-[82%]">
            <span className="text-[10px] font-semibold text-slate-600">
              {studentName}
              {studentNumber ? ` (${studentNumber})` : ""}
              {classNameLabel ? ` • ${classNameLabel}` : ""}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

interface HamScanCardGeneratorProps {
  classes: HamScanClass[];
  students: HamScanStudent[];
  selectedClassId: string;
  onSelectClassId: (id: string) => void;
}

export const HamScanCardGenerator: React.FC<HamScanCardGeneratorProps> = ({
  classes,
  students,
  selectedClassId,
  onSelectClassId,
}) => {
  const [cardsPerPage, setCardsPerPage] = useState<1 | 2 | 4>(4);
  const [colorMode, setColorMode] = useState<"bw" | "color">("bw");
  const [showStudentNames, setShowStudentNames] = useState(true);
  const [previewOrientation, setPreviewOrientation] = useState<AnswerChoice>("A");
  const [singleCardFilter, setSingleCardFilter] = useState<number | "all">("all");

  const activeClass = classes.find((c) => c.id === selectedClassId) || classes[0];
  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClass?.id)
        .sort((a, b) => a.cardNumber - b.cardNumber),
    [students, activeClass]
  );

  const displayedStudents = useMemo(() => {
    if (singleCardFilter === "all") return classStudents;
    return classStudents.filter((s) => s.cardNumber === singleCardFilter);
  }, [classStudents, singleCardFilter]);

  const handlePrintCards = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Configuration Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Printable Optical Answer Cards (HamTag 6×6 Matrix)
          </h2>
          <p className="text-sm text-slate-600">
            Each card encodes a unique rotation-asymmetric 36-bit pattern. Hold the chosen letter{" "}
            <strong className="text-slate-900">A, B, C, or D</strong> at the top edge to answer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={handlePrintCards}
            className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm flex items-center gap-2 transition cursor-pointer shadow-xs"
          >
            <Printer size={16} />
            <span>Print / Save as PDF ({displayedStudents.length} Cards)</span>
          </button>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 print:hidden">
        {/* Class selector */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Target Class Roster
          </label>
          <select
            value={activeClass?.id || ""}
            onChange={(e) => {
              onSelectClassId(e.target.value);
              setSingleCardFilter("all");
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-900 bg-slate-50 focus:outline-none focus:border-blue-600"
          >
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name} ({cls.grade})
              </option>
            ))}
          </select>
        </div>

        {/* Batch or Single Replacement Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Print Scope
          </label>
          <select
            value={singleCardFilter}
            onChange={(e) =>
              setSingleCardFilter(e.target.value === "all" ? "all" : Number(e.target.value))
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-900 bg-slate-50 focus:outline-none focus:border-blue-600"
          >
            <option value="all">Full Class Batch ({classStudents.length} cards)</option>
            {classStudents.map((s) => (
              <option key={s.id} value={s.cardNumber}>
                Replacement: Card #{s.cardNumber} – {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Cards Per Page */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            A4 Sheet Density
          </label>
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg">
            {([1, 2, 4] as const).map((num) => (
              <button
                key={num}
                onClick={() => setCardsPerPage(num)}
                className={`py-1.5 rounded-md text-xs font-bold transition cursor-pointer tabular-nums ${
                  cardsPerPage === num
                    ? "bg-white text-blue-600 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {num} / Page
              </button>
            ))}
          </div>
        </div>

        {/* Color vs High-Contrast B&W */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Contrast Mode & Privacy
          </label>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setColorMode(colorMode === "bw" ? "color" : "bw")}
              className="flex-1 py-2 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sliders size={14} />
              <span>{colorMode === "bw" ? "High-Contrast B&W" : "Color Coded"}</span>
            </button>
            <button
              onClick={() => setShowStudentNames(!showStudentNames)}
              title="Toggle student names on printed cards"
              className="py-2 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
            >
              {showStudentNames ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>{showStudentNames ? "Names On" : "Anonymous"}</span>
            </button>
          </div>
        </div>

        {/* Rotation Orientation Tester */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Test Rotation Preview
          </label>
          <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-lg">
            {(["A", "B", "C", "D"] as AnswerChoice[]).map((ans) => (
              <button
                key={ans}
                onClick={() => setPreviewOrientation(ans)}
                className={`py-1.5 rounded-md text-xs font-bold font-mono transition cursor-pointer ${
                  previewOrientation === ans
                    ? "bg-blue-600 text-white"
                    : "text-slate-700 hover:bg-white"
                }`}
              >
                {ans} ({answerToRotationDeg(ans)}°)
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Orientation Verification Legend */}
      <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <RotateCw size={18} className="text-blue-400 shrink-0" />
          <span className="text-xs sm:text-sm font-medium">
            <strong>Optical Recognition Rule:</strong> Upright (0°) ={" "}
            <span className="text-blue-400 font-mono font-bold">A</span> • Rotated 90° Clockwise ={" "}
            <span className="text-violet-400 font-mono font-bold">B</span> • Rotated 180° ={" "}
            <span className="text-emerald-400 font-mono font-bold">C</span> • Rotated 270° Clockwise ={" "}
            <span className="text-amber-400 font-mono font-bold">D</span>
          </span>
        </div>
        <span className="text-xs font-mono text-slate-300 tabular-nums">
          Hamming Distance ≥ 6 • Zero Duplicate Collisions
        </span>
      </div>

      {/* Printable Sheet Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 print:border-0 print:p-0">
        <div
          className={`grid gap-6 ${
            cardsPerPage === 1
              ? "grid-cols-1 max-w-md mx-auto"
              : cardsPerPage === 2
              ? "grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {displayedStudents.map((student) => (
            <div
              key={student.id}
              className="flex flex-col border border-dashed border-slate-300 rounded-2xl p-3 bg-slate-50/50 print:break-inside-avoid print:bg-white"
            >
              <SingleHamTagCard
                cardNumber={student.cardNumber}
                studentName={student.name}
                studentNumber={student.studentNumber}
                classNameLabel={activeClass?.name}
                showStudentInfo={showStudentNames}
                colorMode={colorMode}
                orientation={previewOrientation}
                compact={cardsPerPage === 4}
              />
              <div className="mt-2.5 flex items-center justify-between px-1 text-xs text-slate-600 print:hidden">
                <span className="font-semibold text-slate-900 truncate">{student.name}</span>
                <span className="font-mono font-bold text-blue-600 tabular-nums">
                  Marker #{String(student.cardNumber).padStart(2, "0")} → {previewOrientation}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
