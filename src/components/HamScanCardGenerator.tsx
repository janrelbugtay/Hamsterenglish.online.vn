import React, { useMemo, useState } from "react";
import {
  Printer,
  Maximize2,
  X,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  Check,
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
  orientation?: AnswerChoice;
  compact?: boolean;
  fullScreenMode?: boolean;
}

/**
 * Build the 8x8 binary grid for a card (1..60):
 * - Outer 1-cell solid black finder border (1)
 * - Inner 6x6 rotation-asymmetric HamTag optical matrix
 */
export function buildFull8x8HamTagGrid(cardNumber: number): number[][] {
  const matrix = generateHamTagMatrix(cardNumber);
  const grid: number[][] = Array.from({ length: 8 }, () => Array(8).fill(1));
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      grid[r + 1][c + 1] = matrix[r][c];
    }
  }
  return grid;
}

export const SingleHamTagCard: React.FC<SingleHamTagCardProps> = ({
  cardNumber,
  orientation = "A",
  compact = false,
  fullScreenMode = false,
}) => {
  const fullGrid = useMemo(() => buildFull8x8HamTagGrid(cardNumber), [cardNumber]);
  const rotationDeg = answerToRotationDeg(orientation);
  const formattedNum = String(cardNumber).padStart(2, "0");

  return (
    <div
      className={`relative bg-white border-[3px] border-slate-950 rounded-2xl select-none flex flex-col items-center justify-between transition-transform duration-300 shadow-xs ${
        fullScreenMode ? "p-8 sm:p-10" : compact ? "p-4" : "p-6"
      }`}
      style={{
        aspectRatio: "1 / 1",
        transform: `rotate(${rotationDeg}deg)`,
      }}
    >
      {/* Precision Inner Framing Border */}
      <div className="pointer-events-none absolute inset-2 border border-slate-300 rounded-xl" />

      {/* 4 Corner High-Clarity Card Number Badges (Oriented with each side 0°, 90°, 180°, 270°) */}
      {/* Top-Left (Upright A) */}
      <div className="absolute top-3.5 left-4 flex items-center gap-1">
        <span
          className={`px-2.5 py-1 rounded-lg bg-slate-950 text-white font-mono font-black tracking-tight tabular-nums leading-none shadow-2xs ${
            fullScreenMode
              ? "text-2xl sm:text-3xl px-3.5 py-1.5"
              : compact
              ? "text-sm"
              : "text-lg"
          }`}
        >
          #{formattedNum}
        </span>
      </div>

      {/* Top-Right (Rotated 90° CW) */}
      <div className="absolute top-3.5 right-4 rotate-90 origin-center">
        <span
          className={`px-2 py-0.5 rounded-md border-2 border-slate-900 bg-white text-slate-950 font-mono font-black tracking-tight tabular-nums leading-none ${
            fullScreenMode ? "text-xl px-3 py-1" : compact ? "text-xs" : "text-base"
          }`}
        >
          #{formattedNum}
        </span>
      </div>

      {/* Bottom-Right (Rotated 180°) */}
      <div className="absolute bottom-3.5 right-4 rotate-180 origin-center">
        <span
          className={`px-2 py-0.5 rounded-md border-2 border-slate-900 bg-white text-slate-950 font-mono font-black tracking-tight tabular-nums leading-none ${
            fullScreenMode ? "text-xl px-3 py-1" : compact ? "text-xs" : "text-base"
          }`}
        >
          #{formattedNum}
        </span>
      </div>

      {/* Bottom-Left (Rotated 270° CW) */}
      <div className="absolute bottom-3.5 left-4 -rotate-90 origin-center">
        <span
          className={`px-2 py-0.5 rounded-md border-2 border-slate-900 bg-white text-slate-950 font-mono font-black tracking-tight tabular-nums leading-none ${
            fullScreenMode ? "text-xl px-3 py-1" : compact ? "text-xs" : "text-base"
          }`}
        >
          #{formattedNum}
        </span>
      </div>

      {/* TOP EDGE: Choice A (0° Upright) */}
      <div className="w-full flex flex-col items-center z-10">
        <div
          className={`px-3.5 py-1 rounded-lg bg-slate-100 border border-slate-300 font-mono font-black tracking-widest leading-none flex items-center gap-1.5 text-slate-950 ${
            fullScreenMode ? "text-3xl px-5 py-2" : compact ? "text-base" : "text-xl"
          }`}
        >
          <span className="text-xs sm:text-sm">▲</span>
          <span>A</span>
        </div>
      </div>

      {/* MIDDLE ROW: Left Edge (B), Center Precision Optical QR Matrix, Right Edge (D) */}
      <div className="w-full flex-1 flex items-center justify-between my-2 z-10">
        {/* LEFT EDGE -> becomes TOP when rotated 90° CW (Choice B) */}
        <div className="flex items-center justify-center w-9 sm:w-11">
          <div
            className={`px-3 py-1 rounded-lg bg-slate-100 border border-slate-300 font-mono font-black tracking-widest leading-none -rotate-90 flex items-center gap-1.5 text-slate-950 ${
              fullScreenMode ? "text-3xl px-5 py-2" : compact ? "text-base" : "text-xl"
            }`}
          >
            <span className="text-xs sm:text-sm">▲</span>
            <span>B</span>
          </div>
        </div>

        {/* CENTER 8x8 OPTICAL FIDUCIAL MATRIX WITH CORNER REGISTRATION L-BRACKETS */}
        <div className="relative flex-1 max-w-[64%] aspect-square p-2 sm:p-3 bg-white border-2 border-slate-950 rounded-lg shadow-2xs flex items-center justify-center">
          {/* Corner Fiducial Alignment Marks */}
          <div className="pointer-events-none absolute -top-1.5 -left-1.5 w-3.5 h-3.5 border-t-[3px] border-l-[3px] border-slate-950" />
          <div className="pointer-events-none absolute -top-1.5 -right-1.5 w-3.5 h-3.5 border-t-[3px] border-r-[3px] border-slate-950" />
          <div className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 border-b-[3px] border-l-[3px] border-slate-950" />
          <div className="pointer-events-none absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 border-b-[3px] border-r-[3px] border-slate-950" />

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
                    fill="#090D16"
                  />
                ) : null
              )
            )}
          </svg>
        </div>

        {/* RIGHT EDGE -> becomes TOP when rotated 270° CW (Choice D) */}
        <div className="flex items-center justify-center w-9 sm:w-11">
          <div
            className={`px-3 py-1 rounded-lg bg-slate-100 border border-slate-300 font-mono font-black tracking-widest leading-none rotate-90 flex items-center gap-1.5 text-slate-950 ${
              fullScreenMode ? "text-3xl px-5 py-2" : compact ? "text-base" : "text-xl"
            }`}
          >
            <span className="text-xs sm:text-sm">▲</span>
            <span>D</span>
          </div>
        </div>
      </div>

      {/* BOTTOM EDGE -> becomes TOP when rotated 180° (Choice C) */}
      <div className="w-full flex flex-col items-center z-10">
        <div
          className={`px-3.5 py-1 rounded-lg bg-slate-100 border border-slate-300 font-mono font-black tracking-widest leading-none rotate-180 flex items-center gap-1.5 text-slate-950 ${
            fullScreenMode ? "text-3xl px-5 py-2" : compact ? "text-base" : "text-xl"
          }`}
        >
          <span className="text-xs sm:text-sm">▲</span>
          <span>C</span>
        </div>
      </div>
    </div>
  );
};

/**
 * Generates an SVG string for a single card (1..60) for crystal-clear A4 printing / PDF export.
 */
function buildPrintableCardSvgHtml(cardNumber: number, sizeMm: number): string {
  const grid = buildFull8x8HamTagGrid(cardNumber);
  const numStr = String(cardNumber).padStart(2, "0");

  let rects = "";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (grid[r][c] === 1) {
        rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#000000" />`;
      }
    }
  }

  return `
    <div class="hamscan-card" style="width:${sizeMm}mm;height:${sizeMm}mm;">
      <div class="card-inner-frame"></div>

      <!-- 4 Corner Card Numbers -->
      <div class="corner-num top-left primary-num">#${numStr}</div>
      <div class="corner-num top-right">#${numStr}</div>
      <div class="corner-num bottom-right">#${numStr}</div>
      <div class="corner-num bottom-left">#${numStr}</div>

      <!-- 4 Edge Answer Labels -->
      <div class="edge-label edge-a">▲ A</div>
      <div class="edge-label edge-b">▲ B</div>
      <div class="edge-label edge-c">▲ C</div>
      <div class="edge-label edge-d">▲ D</div>

      <!-- Central 8x8 Optical Matrix -->
      <div class="matrix-frame">
        <svg viewBox="0 0 8 8" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
          <rect x="0" y="0" width="8" height="8" fill="#FFFFFF" />
          ${rects}
        </svg>
      </div>

      <!-- Footer Universal Tag -->
      <div class="card-footer-tag">HAMSCAN UNIVERSAL CARD #${numStr}</div>
    </div>
  `;
}

/**
 * Prints or saves as PDF all 60 cards (1..60) in either 1 Card per Sheet or 2 Cards per Sheet
 * using an isolated A4 print iframe so the output is 100% vector-crisp with exact page breaks.
 */
function triggerDedicatedA4Print(cardsPerSheet: 1 | 2) {
  const allNumbers = Array.from({ length: 60 }, (_, i) => i + 1);
  let pagesHtml = "";

  if (cardsPerSheet === 1) {
    allNumbers.forEach((num) => {
      pagesHtml += `
        <div class="print-page single-card-page">
          ${buildPrintableCardSvgHtml(num, 172)}
        </div>
      `;
    });
  } else {
    for (let i = 0; i < allNumbers.length; i += 2) {
      const first = allNumbers[i];
      const second = allNumbers[i + 1];
      pagesHtml += `
        <div class="print-page two-cards-page">
          ${buildPrintableCardSvgHtml(first, 124)}
          <div class="cut-guide">✂<span>CUT ALONG DASHED LINE</span>✂</div>
          ${second ? buildPrintableCardSvgHtml(second, 124) : ""}
        </div>
      `;
    }
  }

  const htmlDoc = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>HamScan Cards #01-#60 (${cardsPerSheet} Per Sheet)</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #000000;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    }
    .print-page {
      width: 100%;
      height: 278mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      page-break-after: always;
      break-after: page;
    }
    .print-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .two-cards-page {
      justify-content: space-evenly;
    }
    .cut-guide {
      width: 92%;
      border-top: 1.5px dashed #94A3B8;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 9pt;
      font-weight: 700;
      color: #64748B;
      letter-spacing: 0.12em;
      padding-top: 1mm;
    }
    .hamscan-card {
      position: relative;
      background: #FFFFFF;
      border: 3.5px solid #000000;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .card-inner-frame {
      position: absolute;
      inset: 3.5mm;
      border: 1px solid #CBD5E1;
      border-radius: 11px;
      pointer-events: none;
    }
    .corner-num {
      position: absolute;
      font-weight: 900;
      font-size: ${cardsPerSheet === 1 ? "20pt" : "15pt"};
      padding: 1.5mm 3mm;
      border-radius: 7px;
      border: 2px solid #000000;
      background: #FFFFFF;
      color: #000000;
      line-height: 1;
    }
    .corner-num.primary-num {
      background: #000000;
      color: #FFFFFF;
      font-size: ${cardsPerSheet === 1 ? "22pt" : "16pt"};
    }
    .top-left {
      top: 6mm;
      left: 6.5mm;
    }
    .top-right {
      top: 6mm;
      right: 6.5mm;
      transform: rotate(90deg);
    }
    .bottom-right {
      bottom: 6mm;
      right: 6.5mm;
      transform: rotate(180deg);
    }
    .bottom-left {
      bottom: 6mm;
      left: 6.5mm;
      transform: rotate(-90deg);
    }
    .edge-label {
      position: absolute;
      font-weight: 900;
      font-size: ${cardsPerSheet === 1 ? "22pt" : "16pt"};
      padding: 1.5mm 4.5mm;
      border-radius: 8px;
      background: #F1F5F9;
      border: 1.5px solid #94A3B8;
      color: #000000;
      letter-spacing: 0.08em;
      line-height: 1;
    }
    .edge-a {
      top: 6.5mm;
      left: 50%;
      transform: translateX(-50%);
    }
    .edge-b {
      left: 6.5mm;
      top: 50%;
      transform: translateY(-50%) rotate(-90deg);
    }
    .edge-d {
      right: 6.5mm;
      top: 50%;
      transform: translateY(-50%) rotate(90deg);
    }
    .edge-c {
      bottom: 8.5mm;
      left: 50%;
      transform: translateX(-50%) rotate(180deg);
    }
    .matrix-frame {
      width: 58%;
      height: 58%;
      padding: 3.5mm;
      border: 2.5px solid #000000;
      border-radius: 8px;
      background: #FFFFFF;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .matrix-frame svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .card-footer-tag {
      position: absolute;
      bottom: 2.2mm;
      left: 50%;
      transform: translateX(-50%);
      font-size: 7.5pt;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #475569;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>`;

  let iframe = document.getElementById("hamscan-dedicated-print-iframe") as HTMLIFrameElement | null;
  if (!iframe) {
    iframe = document.createElement("iframe");
    iframe.id = "hamscan-dedicated-print-iframe";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);
  }

  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(htmlDoc);
    doc.close();
    window.setTimeout(() => {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    }, 250);
  } else {
    window.print();
  }
}

interface HamScanCardGeneratorProps {
  classes?: HamScanClass[];
  students?: HamScanStudent[];
  selectedClassId?: string;
  onSelectClassId?: (id: string) => void;
}

export const HamScanCardGenerator: React.FC<HamScanCardGeneratorProps> = () => {
  const [cardsPerPage, setCardsPerPage] = useState<1 | 2>(2);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [fullScreenCardNumber, setFullScreenCardNumber] = useState<number | null>(null);

  // Universal reusable card deck #01 to #60 (no student or class names printed on cards)
  const universalCards = useMemo(
    () => Array.from({ length: 60 }, (_, idx) => idx + 1),
    []
  );

  const handleConfirmPrint = (layout: 1 | 2) => {
    setCardsPerPage(layout);
    setShowPrintModal(false);
    triggerDedicatedA4Print(layout);
  };

  return (
    <div className="space-y-5 w-full">
      {/* FULL-SCREEN SINGLE CARD MODAL */}
      {fullScreenCardNumber !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-xs flex flex-col items-center justify-between p-4 sm:p-8 select-none">
          {/* Top Bar */}
          <div className="w-full max-w-5xl flex items-center justify-between gap-4 text-white">
            <div className="flex items-center gap-3">
              <span className="px-4 py-1.5 rounded-xl bg-blue-600 text-white font-mono text-xl sm:text-2xl font-black tabular-nums">
                CARD #{String(fullScreenCardNumber).padStart(2, "0")}
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-300">
                Universal Optical Answer Card (1 of 60)
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  setFullScreenCardNumber((prev) =>
                    prev && prev > 1 ? prev - 1 : 60
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft size={16} />
                <span>Prev Card</span>
              </button>
              <button
                onClick={() =>
                  setFullScreenCardNumber((prev) =>
                    prev && prev < 60 ? prev + 1 : 1
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Next Card</span>
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => setFullScreenCardNumber(null)}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-rose-600 text-white transition cursor-pointer"
                title="Close Full Screen Card"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Center Giant Card */}
          <div className="w-full max-w-[540px] my-auto">
            <SingleHamTagCard
              cardNumber={fullScreenCardNumber}
              orientation="A"
              fullScreenMode={true}
            />
          </div>

          {/* Bottom Caption */}
          <div className="text-xs font-mono text-slate-400">
            Automatically connects to Student #{String(fullScreenCardNumber).padStart(2, "0")} in whichever class is selected during scanning.
          </div>
        </div>
      )}

      {/* PRINT / SAVE AS PDF CHOICE MODAL (1 Card per Sheet vs 2 Cards per Sheet) */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Print / Save as PDF (Cards #01–#60)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose your preferred sheet layout. In the print dialog, select your printer or choose <strong>&ldquo;Save as PDF&rdquo;</strong>.
                </p>
              </div>
              <button
                onClick={() => setShowPrintModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Option 1: 2 Cards Per Sheet */}
              <button
                onClick={() => handleConfirmPrint(2)}
                className={`p-5 rounded-2xl border-2 text-left transition flex flex-col justify-between gap-3 cursor-pointer ${
                  cardsPerPage === 2
                    ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20"
                    : "border-slate-200 hover:border-blue-400 bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                    <Layers size={20} />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-800 font-mono text-xs font-bold">
                    Recommended
                  </span>
                </div>
                <div>
                  <div className="text-base font-extrabold text-slate-900">
                    2 Cards per Sheet
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Prints 2 half-page cards per A4 sheet with a cut guide (30 pages total for 60 cards).
                  </div>
                </div>
                <div className="pt-2 flex items-center gap-1.5 text-xs font-bold text-blue-600">
                  <Printer size={14} />
                  <span>Print / Save 2 per Sheet</span>
                </div>
              </button>

              {/* Option 2: 1 Card Per Sheet */}
              <button
                onClick={() => handleConfirmPrint(1)}
                className={`p-5 rounded-2xl border-2 text-left transition flex flex-col justify-between gap-3 cursor-pointer ${
                  cardsPerPage === 1
                    ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20"
                    : "border-slate-200 hover:border-blue-400 bg-white"
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                    <FileText size={20} />
                  </div>
                  <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-bold">
                    Extra Large
                  </span>
                </div>
                <div>
                  <div className="text-base font-extrabold text-slate-900">
                    1 Card per Sheet
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    Prints 1 large full-page card per A4 sheet for maximum distance scanning (60 pages total).
                  </div>
                </div>
                <div className="pt-2 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Printer size={14} />
                  <span>Print / Save 1 per Sheet</span>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Clean Header Bar (No Class, No Print Scope, No Student Names on Cards) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 print:hidden shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-slate-900">
              Universal Optical Answer Cards (#01 – #60)
            </h2>
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-xs font-bold">
              Works with All Classes
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Reusable numbered cards <strong>1 to 60</strong> without student or class names. When scanning, each card number automatically connects to the matching student number in your active class.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Quick Preview Layout Toggle: 1 Card vs 2 Cards per Sheet */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setCardsPerPage(1)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer tabular-nums flex items-center gap-1.5 ${
                cardsPerPage === 1
                  ? "bg-white text-blue-600 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText size={14} />
              <span>1 Card / Sheet</span>
            </button>
            <button
              onClick={() => setCardsPerPage(2)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer tabular-nums flex items-center gap-1.5 ${
                cardsPerPage === 2
                  ? "bg-white text-blue-600 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers size={14} />
              <span>2 Cards / Sheet</span>
            </button>
          </div>

          {/* Primary Print / Save as PDF Button (Opens choice of 1 or 2 cards per sheet) */}
          <button
            onClick={() => setShowPrintModal(true)}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm flex items-center gap-2 transition cursor-pointer shadow-xs"
          >
            <Printer size={16} />
            <span>Print / Save as PDF (60 Cards)</span>
          </button>
        </div>
      </div>

      {/* Cards #01 to #60 Preview Grid */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-2xs">
        <div
          className={`grid gap-6 ${
            cardsPerPage === 1
              ? "grid-cols-1 max-w-xl mx-auto"
              : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
          }`}
        >
          {universalCards.map((cardNum) => {
            const formatted = String(cardNum).padStart(2, "0");
            return (
              <div
                key={cardNum}
                className="group flex flex-col border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-3xl p-4 bg-slate-50/60 transition"
              >
                {/* Card Header Bar with Prominent Number & Full-Screen Button */}
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-xl bg-slate-950 text-white font-mono text-base font-black tabular-nums">
                      CARD #{formatted}
                    </span>
                    <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                      <Check size={13} className="text-emerald-600" />
                      <span>Student #{formatted}</span>
                    </span>
                  </div>
                  <button
                    onClick={() => setFullScreenCardNumber(cardNum)}
                    className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 hover:text-blue-600 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    title={`View Card #${formatted} in Full Screen`}
                  >
                    <Maximize2 size={14} />
                    <span>Full Screen</span>
                  </button>
                </div>

                {/* Professional Universal HamTag Card */}
                <div
                  onClick={() => setFullScreenCardNumber(cardNum)}
                  className="cursor-pointer"
                >
                  <SingleHamTagCard
                    cardNumber={cardNum}
                    orientation="A"
                    compact={cardsPerPage === 2}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
