import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  RotateCw,
  Sun,
  Maximize2,
  X,
  Play,
  Square,
  Users,
  Check,
  Sliders,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  AnswerChoice,
  DetectedCardBox,
  FrameDiagnostics,
  HamScanQuestion,
  HamScanStudent,
  ScannedResponse,
  answerToRotationDeg,
  decodeObserved6x6Matrix,
  generateHamTagMatrix,
  rotateMatrix90CW,
  scanCanvasForHamTags,
} from "../utils/hamscanEngine";

interface HamScanCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: HamScanStudent[];
  activeQuestion: HamScanQuestion;
  currentResponses: Record<string, ScannedResponse>;
  onRecordResponses: (batch: ScannedResponse[]) => void;
  allowRescanUpdate: boolean;
  roomCode: string;
  bannerImageUrl: string;
}

export const HamScanCameraModal: React.FC<HamScanCameraModalProps> = ({
  isOpen,
  onClose,
  students,
  activeQuestion,
  currentResponses,
  onRecordResponses,
  allowRescanUpdate,
  roomCode,
  bannerImageUrl,
}) => {
  const [scanSource, setScanSource] = useState<"simulator" | "webcam" | "phone-pair">("simulator");
  const [isScanningActive, setIsScanningActive] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");

  // Simulator state: each student holds their card at an orientation A, B, C, or D
  const [simulatedOrientations, setSimulatedOrientations] = useState<Record<string, AnswerChoice>>(
    () => {
      const map: Record<string, AnswerChoice> = {};
      const choices: AnswerChoice[] = ["A", "B", "C", "D"];
      students.forEach((s, idx) => {
        // Default 75% of students to the correct answer and 25% to varied distractors
        map[s.id] = idx % 4 === 3 ? choices[(idx + 1) % 4] : activeQuestion.correctAnswer;
      });
      return map;
    }
  );
  const [simulatedLightLevel, setSimulatedLightLevel] = useState<number>(92); // 20..100
  const [simulatedNoiseBits, setSimulatedNoiseBits] = useState<number>(0); // 0..6 bit flips
  const [detections, setDetections] = useState<DetectedCardBox[]>([]);
  const [diagnostics, setDiagnostics] = useState<FrameDiagnostics>({
    brightness: 168,
    sharpness: 84,
    isLowLight: false,
    isBlurry: false,
    fps: 60,
  });

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastAudioBeepRef = useRef<number>(0);

  // Subtle Web Audio API scan confirmation tone
  const playScanBeep = useCallback(() => {
    if (!soundEnabled) return;
    const now = Date.now();
    if (now - lastAudioBeepRef.current < 180) return;
    lastAudioBeepRef.current = now;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } catch {
      // Ignore audio context restrictions
    }
  }, [soundEnabled]);

  // Synchronize simulated orientations when question changes
  useEffect(() => {
    const choices: AnswerChoice[] = ["A", "B", "C", "D"];
    setSimulatedOrientations((prev) => {
      const next: Record<string, AnswerChoice> = { ...prev };
      students.forEach((s, idx) => {
        if (!next[s.id]) {
          next[s.id] = idx % 4 === 2 ? choices[(idx + 1) % 4] : activeQuestion.correctAnswer;
        }
      });
      return next;
    });
  }, [activeQuestion.id, activeQuestion.correctAnswer, students]);

  // Start / Stop real WebRTC camera when scanSource === "webcam"
  useEffect(() => {
    if (!isOpen || scanSource !== "webcam") {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setCameraError(null);

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCameraError(
            err?.message ||
              "Camera access was blocked or no webcam was found. Use the Interactive Multi-Card Optical Simulator tab to test instant classroom scanning."
          );
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, scanSource, facingMode]);

  // Live Webcam Computer Vision Processing Loop
  useEffect(() => {
    if (!isOpen || scanSource !== "webcam" || !isScanningActive) return;

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const width = 480;
      const height = 270;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, width, height);
      const result = scanCanvasForHamTags(ctx, width, height, students);
      setDiagnostics(result.diagnostics);
      setDetections(result.detections);

      if (result.detections.length > 0) {
        const validBatch: ScannedResponse[] = [];
        const now = Date.now();
        result.detections.forEach((d) => {
          if (d.status === "recognized" && d.studentId) {
            const existing = currentResponses[d.studentId];
            if (!existing || (allowRescanUpdate && existing.answer !== d.answer)) {
              validBatch.push({
                studentId: d.studentId,
                cardNumber: d.cardNumber,
                answer: d.answer,
                confidence: d.confidence,
                timestamp: now,
                responseTimeMs: 2400,
              });
            }
          }
        });
        if (validBatch.length > 0) {
          playScanBeep();
          onRecordResponses(validBatch);
        }
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [
    isOpen,
    scanSource,
    isScanningActive,
    students,
    currentResponses,
    allowRescanUpdate,
    onRecordResponses,
    playScanBeep,
  ]);

  // Real-time Multi-Card Optical Matrix Decoder in Simulator Mode
  const runOpticalSimulationScan = useCallback(
    (commitToSession: boolean) => {
      const rotMap: Record<AnswerChoice, number> = { A: 0, B: 1, C: 2, D: 3 };
      const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(students.length))));
      const rows = Math.ceil(students.length / cols);

      const newDetections: DetectedCardBox[] = [];
      const batchToCommit: ScannedResponse[] = [];
      const now = Date.now();

      students.forEach((student, idx) => {
        const heldOrientation = simulatedOrientations[student.id] || "A";
        const rotSteps = rotMap[heldOrientation];

        // Generate the student's actual 6x6 matrix rotated by their physical card orientation
        const baseMatrix = generateHamTagMatrix(student.cardNumber);
        const rotatedMatrix = rotateMatrix90CW(baseMatrix, rotSteps);

        // Apply optional simulated optical interference (bit flips from extreme blur/low light)
        const observedMatrix = rotatedMatrix.map((row) => [...row]);
        for (let n = 0; n < simulatedNoiseBits; n++) {
          const r = (student.cardNumber + n * 2) % 6;
          const c = (idx + n * 3) % 6;
          observedMatrix[r][c] = observedMatrix[r][c] === 1 ? 0 : 1;
        }

        // Run the real rotation-invariant Hamming decoder on the observed 6x6 matrix
        const decoded = decodeObserved6x6Matrix(observedMatrix, 60);
        const col = idx % cols;
        const row = Math.floor(idx / cols);

        const lightFactor = simulatedLightLevel / 100;
        const effectiveConfidence = decoded
          ? Math.max(0.55, Math.min(0.99, decoded.confidence * (0.75 + 0.25 * lightFactor)))
          : 0.4;

        const status: DetectedCardBox["status"] =
          !decoded || simulatedLightLevel < 32
            ? "unrecognized"
            : effectiveConfidence >= 0.84
            ? "recognized"
            : "low-confidence";

        const det: DetectedCardBox = {
          cardNumber: decoded?.cardNumber ?? student.cardNumber,
          studentId: student.id,
          studentName: student.name,
          answer: decoded?.answer ?? heldOrientation,
          confidence: effectiveConfidence,
          status,
          x: (col + 0.15) / cols,
          y: (row + 0.15) / rows,
          width: 0.7 / cols,
          height: 0.7 / rows,
          rotationDeg: answerToRotationDeg(heldOrientation),
        };
        newDetections.push(det);

        if (commitToSession && status === "recognized") {
          const existing = currentResponses[student.id];
          if (!existing || (allowRescanUpdate && existing.answer !== det.answer)) {
            batchToCommit.push({
              studentId: student.id,
              cardNumber: student.cardNumber,
              answer: det.answer,
              confidence: det.confidence,
              timestamp: now,
              responseTimeMs: 1200 + idx * 95,
            });
          }
        }
      });

      setDetections(newDetections);
      setDiagnostics({
        brightness: Math.round((simulatedLightLevel / 100) * 210),
        sharpness: Math.max(8, 92 - simulatedNoiseBits * 13),
        isLowLight: simulatedLightLevel < 40,
        isBlurry: simulatedNoiseBits >= 5,
        fps: 60,
      });

      if (commitToSession && batchToCommit.length > 0) {
        playScanBeep();
        onRecordResponses(batchToCommit);
      }
    },
    [
      students,
      simulatedOrientations,
      simulatedNoiseBits,
      simulatedLightLevel,
      currentResponses,
      allowRescanUpdate,
      onRecordResponses,
      playScanBeep,
    ]
  );

  // Continuously run optical matrix decoding while simulator scanner is active
  useEffect(() => {
    if (!isOpen || scanSource !== "simulator") return;
    runOpticalSimulationScan(isScanningActive);
  }, [
    isOpen,
    scanSource,
    isScanningActive,
    simulatedOrientations,
    simulatedLightLevel,
    simulatedNoiseBits,
    runOpticalSimulationScan,
  ]);

  if (!isOpen) return null;

  const scannedCount = Object.keys(currentResponses).length;
  const totalStudents = students.length;
  const remainingCount = Math.max(0, totalStudents - scannedCount);

  const pairUrl = `${window.location.origin}${window.location.pathname}?game=hamscan&scanRoom=${roomCode}`;

  const cycleStudentOrientation = (studentId: string) => {
    const order: AnswerChoice[] = ["A", "B", "C", "D"];
    const curr = simulatedOrientations[studentId] || "A";
    const next = order[(order.indexOf(curr) + 1) % 4];
    setSimulatedOrientations((prev) => ({ ...prev, [studentId]: next }));
  };

  const randomizeAllCards = (highAccuracy: boolean) => {
    const order: AnswerChoice[] = ["A", "B", "C", "D"];
    const next: Record<string, AnswerChoice> = {};
    students.forEach((s, idx) => {
      if (highAccuracy) {
        next[s.id] =
          idx % 5 === 4
            ? order[(order.indexOf(activeQuestion.correctAnswer) + 1) % 4]
            : activeQuestion.correctAnswer;
      } else {
        next[s.id] = order[(idx * 3 + Math.floor(Math.random() * 4)) % 4];
      }
    });
    setSimulatedOrientations(next);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-6xl text-white shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Top Scanner Header */}
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <Camera size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">
                  HamScan Multi-Card Optical Recognition Engine
                </h3>
                <span className="px-2 py-0.5 text-[11px] font-mono font-bold uppercase rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  6×6 HamTag CV Active
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate max-w-xl">
                Scanning for: <strong className="text-slate-200">{activeQuestion.text}</strong>
              </p>
            </div>
          </div>

          {/* Live Response Counters */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-4 bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl text-xs font-mono tabular-nums">
              <div>
                <span className="text-slate-400">SCANNED: </span>
                <span className="text-emerald-400 font-bold text-sm">{scannedCount}</span>
              </div>
              <div className="h-3 w-px bg-slate-800" />
              <div>
                <span className="text-slate-400">REMAINING: </span>
                <span className="text-amber-400 font-bold text-sm">{remainingCount}</span>
              </div>
              <div className="h-3 w-px bg-slate-800" />
              <div>
                <span className="text-slate-400">TOTAL: </span>
                <span className="text-white font-bold text-sm">{totalStudents}</span>
              </div>
            </div>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              title="Toggle scan confirmation audio beep"
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            >
              {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>

            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Check size={16} />
              <span>Done Scanning</span>
            </button>
          </div>
        </div>

        {/* Mode Switcher Bar + Diagnostics */}
        <div className="px-5 py-3 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setScanSource("simulator")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                scanSource === "simulator"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Sparkles size={15} />
              <span>Interactive Classroom Card Simulator (Multi-Card CV)</span>
            </button>
            <button
              onClick={() => setScanSource("webcam")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                scanSource === "webcam"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Camera size={15} />
              <span>Live Webcam / USB Camera</span>
            </button>
            <button
              onClick={() => setScanSource("phone-pair")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                scanSource === "phone-pair"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Smartphone size={15} />
              <span>Pair Smartphone Scanner ({roomCode})</span>
            </button>
          </div>

          {/* Optical Diagnostics & Bounding Box Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
              Green = Recognized
            </span>
            <span className="flex items-center gap-1.5 text-amber-400 font-medium">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
              Yellow = Low Confidence
            </span>
            <span className="flex items-center gap-1.5 text-rose-400 font-medium">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
              Red = Unrecognized
            </span>
            {diagnostics.isLowLight && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 font-semibold flex items-center gap-1">
                <AlertTriangle size={12} /> Low Light Warning
              </span>
            )}
            {diagnostics.isBlurry && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold flex items-center gap-1">
                <AlertTriangle size={12} /> Motion Blur Detected
              </span>
            )}
          </div>
        </div>

        {/* Main Scanner Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 8 cols: Active Camera / Classroom Optical Viewport */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {scanSource === "simulator" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col gap-4">
                {/* Simulator Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsScanningActive(!isScanningActive)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                        isScanningActive
                          ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                          : "bg-slate-800 hover:bg-slate-700 text-slate-200"
                      }`}
                    >
                      {isScanningActive ? <Square size={14} /> : <Play size={14} />}
                      <span>{isScanningActive ? "Auto-Scan Active" : "Resume Auto-Scan"}</span>
                    </button>
                    <button
                      onClick={() => randomizeAllCards(true)}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                      Simulate High-Accuracy Class
                    </button>
                    <button
                      onClick={() => randomizeAllCards(false)}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition cursor-pointer"
                    >
                      Shuffle All Rotations
                    </button>
                  </div>

                  {/* Environmental Sliders (Lighting & Focus/Noise) */}
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="flex items-center gap-2 text-slate-300">
                      <Sun size={14} className="text-amber-400" />
                      <span>Lighting: {simulatedLightLevel}%</span>
                      <input
                        type="range"
                        min={25}
                        max={100}
                        value={simulatedLightLevel}
                        onChange={(e) => setSimulatedLightLevel(Number(e.target.value))}
                        className="w-20 accent-blue-500"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-slate-300">
                      <Sliders size={14} className="text-violet-400" />
                      <span>Blur/Tilt Noise: {simulatedNoiseBits} bits</span>
                      <input
                        type="range"
                        min={0}
                        max={6}
                        value={simulatedNoiseBits}
                        onChange={(e) => setSimulatedNoiseBits(Number(e.target.value))}
                        className="w-20 accent-violet-500"
                      />
                    </label>
                  </div>
                </div>

                {/* Classroom Hamster Banner + Multi-Card Optical Detection Grid */}
                <div
                  className="relative rounded-xl overflow-hidden border border-slate-800 bg-slate-900 p-4"
                  style={{
                    filter: `brightness(${Math.max(0.35, simulatedLightLevel / 100)}) blur(${
                      simulatedNoiseBits >= 5 ? "1.5px" : "0px"
                    })`,
                  }}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={bannerImageUrl}
                        alt="HamScan Classroom"
                        className="w-12 h-8 object-cover rounded-lg border border-slate-700"
                      />
                      <div>
                        <div className="text-xs font-bold text-white">
                          Virtual Classroom Field of View ({students.length} Student Hamsters)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Click any student&apos;s card below to rotate their physical orientation (0°=A, 90°=B, 180°=C, 270°=D)
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-blue-400 tabular-nums">
                      {detections.filter((d) => d.status === "recognized").length}/{students.length}{" "}
                      LOCKED
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                    {students.map((student) => {
                      const det = detections.find((d) => d.studentId === student.id);
                      const heldAns = simulatedOrientations[student.id] || "A";
                      const matrix = generateHamTagMatrix(student.cardNumber);
                      const status = det?.status || "recognized";

                      const borderClass =
                        status === "recognized"
                          ? "border-emerald-500 bg-emerald-950/30"
                          : status === "low-confidence"
                          ? "border-amber-500 bg-amber-950/30"
                          : "border-rose-500 bg-rose-950/30";

                      const badgeClass =
                        status === "recognized"
                          ? "bg-emerald-500 text-slate-950"
                          : status === "low-confidence"
                          ? "bg-amber-500 text-slate-950"
                          : "bg-rose-500 text-white";

                      return (
                        <div
                          key={student.id}
                          onClick={() => cycleStudentOrientation(student.id)}
                          title="Click to rotate this student's card 90° clockwise"
                          className={`group relative rounded-xl border-2 p-2.5 transition cursor-pointer select-none flex flex-col items-center ${borderClass}`}
                        >
                          {/* Bounding Box Status Header */}
                          <div className="w-full flex items-center justify-between mb-1.5">
                            <span className="text-[10px] font-mono font-bold text-slate-300 tabular-nums">
                              #{String(student.cardNumber).padStart(2, "0")}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded-xs text-[10px] font-mono font-black ${badgeClass}`}
                            >
                              {status === "unrecognized" ? "ERR" : `ANS: ${det?.answer || heldAns}`}
                            </span>
                          </div>

                          {/* Rotatable Mini HamTag Optical Card */}
                          <div
                            className="w-16 h-16 bg-white p-1.5 rounded-md border border-slate-900 shadow-sm transition-transform duration-300 flex items-center justify-center"
                            style={{
                              transform: `rotate(${answerToRotationDeg(heldAns)}deg)`,
                            }}
                          >
                            <svg
                              viewBox="0 0 8 8"
                              className="w-full h-full block"
                              shapeRendering="crispEdges"
                            >
                              <rect x="0" y="0" width="8" height="8" fill="#0F172A" />
                              <rect x="1" y="1" width="6" height="6" fill="#FFFFFF" />
                              {matrix.map((row, rIdx) =>
                                row.map((cell, cIdx) =>
                                  cell === 1 ? (
                                    <rect
                                      key={`${rIdx}-${cIdx}`}
                                      x={cIdx + 1}
                                      y={rIdx + 1}
                                      width={1}
                                      height={1}
                                      fill="#0F172A"
                                    />
                                  ) : null
                                )
                              )}
                            </svg>
                          </div>

                          {/* Student Name & Confidence */}
                          <div className="mt-2 w-full text-center">
                            <div className="text-xs font-bold text-white truncate">
                              {student.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400 flex items-center justify-center gap-1 tabular-nums">
                              <RotateCw size={10} />
                              <span>{answerToRotationDeg(heldAns)}°</span>
                              <span>•</span>
                              <span>{Math.round((det?.confidence || 0.96) * 100)}%</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {scanSource === "webcam" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">
                    Hold printed HamTag cards facing the webcam. Optical boundary boxes lock onto 6×6 matrices automatically.
                  </span>
                  <button
                    onClick={() =>
                      setFacingMode(facingMode === "environment" ? "user" : "environment")
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    <span>Flip Camera ({facingMode === "environment" ? "Rear" : "Front"})</span>
                  </button>
                </div>

                <div className="relative aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <canvas ref={canvasRef} className="hidden" />

                  {/* Live AR Detection Overlays */}
                  {detections.map((det) => {
                    const color =
                      det.status === "recognized"
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : det.status === "low-confidence"
                        ? "border-amber-400 bg-amber-500/20 text-amber-200"
                        : "border-rose-500 bg-rose-500/20 text-rose-200";
                    return (
                      <div
                        key={det.cardNumber}
                        className={`absolute border-2 rounded-lg p-1.5 pointer-events-none transition-all ${color}`}
                        style={{
                          left: `${det.x * 100}%`,
                          top: `${det.y * 100}%`,
                          width: `${det.width * 100}%`,
                          height: `${det.height * 100}%`,
                        }}
                      >
                        <div className="text-[11px] font-mono font-black bg-slate-950/90 px-1.5 py-0.5 rounded-xs inline-block">
                          #{det.cardNumber} {det.studentName} → {det.answer} (
                          {Math.round(det.confidence * 100)}%)
                        </div>
                      </div>
                    );
                  })}

                  {cameraError && (
                    <div className="absolute inset-0 bg-slate-950/90 p-6 flex flex-col items-center justify-center text-center">
                      <AlertTriangle size={36} className="text-amber-400 mb-3" />
                      <p className="text-sm font-semibold text-white max-w-md mb-4">
                        {cameraError}
                      </p>
                      <button
                        onClick={() => setScanSource("simulator")}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                      >
                        Switch to Interactive Multi-Card Optical Simulator
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {scanSource === "phone-pair" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row items-center gap-6">
                <div className="bg-white p-4 rounded-2xl shrink-0">
                  <QRCodeSVG value={pairUrl} size={176} level="M" />
                </div>
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-blue-500/20 text-blue-300 text-xs font-mono font-bold">
                    <Smartphone size={14} />
                    <span>REMOTE MOBILE SCANNER BRIDGE</span>
                  </div>
                  <h4 className="text-lg font-bold text-white">
                    Scan with Teacher Smartphone to Transmit Live Answers
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Open this QR link on your iPhone or Android device while keeping the classroom
                    projector screen open on your computer. Every student card scanned by your phone
                    transmits directly into this session.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <div className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 font-mono text-sm font-bold text-white tabular-nums">
                      Room Code: <span className="text-blue-400">{roomCode}</span>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(pairUrl);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                    >
                      Copy Mobile Scanner Link
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right 4 cols: Live Student Recognition & Manual Teacher Override Roster */}
          <div className="lg:col-span-4 bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col max-h-[540px]">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Users size={16} className="text-blue-400" />
                  <span>Live Recognition Feed</span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Click A/B/C/D next to any student for manual teacher override
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                {Math.round((scannedCount / Math.max(1, totalStudents)) * 100)}%
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {students.map((student) => {
                const resp = currentResponses[student.id];
                return (
                  <div
                    key={student.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                      resp
                        ? "bg-emerald-950/25 border-emerald-500/40"
                        : "bg-slate-900/70 border-slate-800"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                          #{String(student.cardNumber).padStart(2, "0")}
                        </span>
                        <span className="text-xs font-bold text-white truncate">
                          {student.name}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                        {resp ? (
                          <>
                            <CheckCircle2 size={11} className="text-emerald-400" />
                            <span className="text-emerald-300 font-medium">
                              Locked ({Math.round(resp.confidence * 100)}%)
                              {resp.isManualOverride ? " • Override" : ""}
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle size={11} className="text-slate-500" />
                            <span>Waiting for card...</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Manual Override / Answer Indicator Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                        const isSelected = resp?.answer === letter;
                        return (
                          <button
                            key={letter}
                            onClick={() => {
                              onRecordResponses([
                                {
                                  studentId: student.id,
                                  cardNumber: student.cardNumber,
                                  answer: letter,
                                  confidence: 1,
                                  timestamp: Date.now(),
                                  responseTimeMs: 1000,
                                  isManualOverride: true,
                                },
                              ]);
                            }}
                            className={`w-6 h-6 rounded-md text-[11px] font-mono font-bold transition cursor-pointer ${
                              isSelected
                                ? "bg-emerald-500 text-slate-950 font-black"
                                : "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white"
                            }`}
                          >
                            {letter}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
