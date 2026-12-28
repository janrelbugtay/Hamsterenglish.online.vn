import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Smartphone,
  Volume2,
  VolumeX,
  Users,
  Check,
  Copy,
  Wifi,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  AnswerChoice,
  DetectedCardBox,
  HamScanQuestion,
  HamScanStudent,
  ScannedResponse,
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
  phoneConnected?: boolean;
  lastPhonePingAt?: number | null;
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
  phoneConnected = false,
}) => {
  const [scanSource, setScanSource] = useState<"phone-pair" | "webcam">("phone-pair");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [detections, setDetections] = useState<DetectedCardBox[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastAudioBeepRef = useRef<number>(0);

  const playScanBeep = useCallback(() => {
    if (!soundEnabled) return;
    const now = Date.now();
    if (now - lastAudioBeepRef.current < 180) return;
    lastAudioBeepRef.current = now;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
              "Camera access was blocked or no webcam was found. Switch to 'Connect Phone Scanner' to scan student cards with your smartphone camera."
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

  const studentsRef = useRef(students);
  studentsRef.current = students;
  const currentResponsesRef = useRef(currentResponses);
  currentResponsesRef.current = currentResponses;
  const allowRescanUpdateRef = useRef(allowRescanUpdate);
  allowRescanUpdateRef.current = allowRescanUpdate;
  const onRecordResponsesRef = useRef(onRecordResponses);
  onRecordResponsesRef.current = onRecordResponses;
  const playScanBeepRef = useRef(playScanBeep);
  playScanBeepRef.current = playScanBeep;
  const lastDetectionsSigRef = useRef<string>("");

  // Live Webcam Computer Vision Processing Loop (Zero-reallocation, ref-backed for lag-free scanning)
  useEffect(() => {
    if (!isOpen || scanSource !== "webcam") return;

    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const width = 480;
      const height = 270;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, width, height);
      const currentStudents = studentsRef.current;
      const result = scanCanvasForHamTags(ctx, width, height, currentStudents);

      const sig =
        result.detections.length === 0
          ? ""
          : result.detections
              .map(
                (d) =>
                  `${d.cardNumber}:${d.answer}:${Math.round(d.x * 20)},${Math.round(d.y * 20)}`
              )
              .join("|");
      if (sig !== lastDetectionsSigRef.current) {
        lastDetectionsSigRef.current = sig;
        setDetections(result.detections);
      }

      if (result.detections.length > 0) {
        const validBatch: ScannedResponse[] = [];
        const now = Date.now();
        const responsesMap = currentResponsesRef.current;
        result.detections.forEach((d) => {
          if (d.status === "recognized") {
            const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
            const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
            const existing =
              responsesMap[targetId] ||
              Object.values(responsesMap).find((r) => r.cardNumber === d.cardNumber);
            if (!existing || (allowRescanUpdateRef.current && existing.answer !== d.answer)) {
              validBatch.push({
                studentId: targetId,
                cardNumber: d.cardNumber,
                answer: d.answer,
                confidence: d.confidence,
                timestamp: now,
                responseTimeMs: 1200,
              });
            }
          }
        });
        if (validBatch.length > 0) {
          playScanBeepRef.current();
          onRecordResponsesRef.current(validBatch);
        }
      }
    }, 140);

    return () => window.clearInterval(interval);
  }, [isOpen, scanSource]);

  const [copiedCode, setCopiedCode] = useState(false);

  if (!isOpen) return null;

  const scannedCount = Object.keys(currentResponses).length;
  const totalStudents = students.length;
  const remainingCount = Math.max(0, totalStudents - scannedCount);

  const pairUrl = `${window.location.origin}${window.location.pathname}?game=hamscan&scanRoom=${roomCode}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl text-white shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Top Scanner Header */}
        <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <Smartphone size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                HamScan Camera & Phone Scanner
              </h3>
              <p className="text-xs text-slate-400 truncate max-w-lg">
                Question: <strong className="text-slate-200">{activeQuestion.text}</strong>
              </p>
            </div>
          </div>

          {/* Live Response Counters */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl text-xs font-mono tabular-nums">
              <div>
                <span className="text-slate-400">SCANNED: </span>
                <span className="text-emerald-400 font-bold text-sm">{scannedCount}</span>
              </div>
              <div className="h-3 w-px bg-slate-800" />
              <div>
                <span className="text-slate-400">LEFT: </span>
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
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Check size={16} />
              <span>Done</span>
            </button>
          </div>
        </div>

        {/* Clean 2-Option Mode Bar: Phone QR Scanner vs Computer Camera */}
        <div className="px-5 py-3 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setScanSource("phone-pair")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                scanSource === "phone-pair"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Smartphone size={15} />
              <span>Connect Phone Scanner (QR / Room {roomCode})</span>
            </button>
            <button
              onClick={() => setScanSource("webcam")}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
                scanSource === "webcam"
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <Camera size={15} />
              <span>Use Computer Camera</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <Wifi
              size={14}
              className={phoneConnected ? "text-emerald-400" : "text-slate-400"}
            />
            <span className={phoneConnected ? "text-emerald-300 font-semibold" : "text-slate-400"}>
              {phoneConnected
                ? "Phone Scanner Connected Live"
                : "Scan QR code on your phone to connect"}
            </span>
          </div>
        </div>

        {/* Main Scanner Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Phone QR Pairing (ONLY QR, Room Code, and Link) or Live Computer Camera */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {scanSource === "phone-pair" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center gap-5 h-full">
                {/* 1. QR Code */}
                <div className="bg-white p-4 rounded-2xl shrink-0 shadow-xl">
                  <QRCodeSVG value={pairUrl} size={210} level="M" />
                </div>

                {/* 2. Room Code */}
                <div className="flex items-center gap-2.5 bg-slate-900 border border-slate-700 px-5 py-2.5 rounded-xl">
                  <span className="text-sm font-semibold text-slate-300">Room Code:</span>
                  <span className="font-mono text-xl font-black tracking-widest text-blue-400 tabular-nums">
                    {roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(roomCode);
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 2000);
                    }}
                    className="ml-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                    title="Copy Room Code"
                  >
                    <Copy size={12} />
                    <span>{copiedCode ? "Copied" : "Copy"}</span>
                  </button>
                </div>

                {/* 3. Scanner Link */}
                <div className="w-full max-w-lg flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-900/90 border border-slate-800 p-2 rounded-xl">
                  <a
                    href={pairUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 px-3 py-1.5 font-mono text-xs text-blue-300 hover:text-blue-200 underline truncate text-center sm:text-left"
                    title={pairUrl}
                  >
                    {pairUrl}
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(pairUrl);
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Copy size={13} />
                    <span>{copiedLink ? "Link Copied!" : "Copy Scanner Link"}</span>
                  </button>
                </div>
              </div>
            )}

            {scanSource === "webcam" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Hold printed student cards facing the camera. Green = correct, red = incorrect.
                  </span>
                  <button
                    onClick={() =>
                      setFacingMode(facingMode === "environment" ? "user" : "environment")
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw size={13} />
                    <span>Flip Camera</span>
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

                  {/* Live AR Detection Overlays (Green = Correct, Red = Incorrect) */}
                  {detections.map((det) => {
                    const correctUpper = String(activeQuestion.correctAnswer || "")
                      .trim()
                      .toUpperCase();
                    const isCorrect =
                      Boolean(correctUpper) &&
                      String(det.answer || "").toUpperCase() === correctUpper;
                    const boxColor =
                      det.status === "recognized"
                        ? isCorrect
                          ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_20px_rgba(16,185,129,0.5)]"
                          : "border-rose-500 bg-rose-500/20 shadow-[0_0_20px_rgba(244,63,94,0.5)]"
                        : det.status === "low-confidence"
                        ? "border-amber-400 bg-amber-500/20"
                        : "border-slate-500 bg-slate-500/20";
                    const tagColor =
                      det.status === "recognized"
                        ? isCorrect
                          ? "bg-emerald-600/95 border-emerald-300 text-white"
                          : "bg-rose-600/95 border-rose-300 text-white"
                        : "bg-amber-500/95 border-amber-200 text-slate-950";
                    return (
                      <div
                        key={det.cardNumber}
                        className={`absolute border-2 rounded-lg p-1.5 pointer-events-none transition-all ${boxColor}`}
                        style={{
                          left: `${det.x * 100}%`,
                          top: `${det.y * 100}%`,
                          width: `${det.width * 100}%`,
                          height: `${det.height * 100}%`,
                        }}
                      >
                        <div
                          className={`text-[11px] font-extrabold border px-2 py-0.5 rounded-md inline-flex items-center gap-1 whitespace-nowrap shadow-md ${tagColor}`}
                        >
                          <span>
                            {det.status === "recognized" ? (isCorrect ? "✓" : "✗") : "•"}
                          </span>
                          <span>{det.studentName}</span>
                          <span className="font-mono font-black px-1 rounded bg-black/25">
                            {det.answer}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {/* Scanned Student Names Strip inside Camera View */}
                  {Object.keys(currentResponses).length > 0 && !cameraError && (
                    <div className="absolute inset-x-2.5 bottom-2.5 z-10">
                      <div className="bg-slate-950/75 backdrop-blur-md border border-white/15 rounded-xl p-2 max-h-24 overflow-y-auto flex flex-wrap gap-1.5">
                        {Object.values(currentResponses)
                          .slice()
                          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                          .map((resp) => {
                            const stu =
                              students.find((s) => s.id === resp.studentId) ||
                              students.find((s) => s.cardNumber === resp.cardNumber);
                            const name = stu?.name || `Student #${resp.cardNumber}`;
                            const isCorrect =
                              String(resp.answer || "").toUpperCase() ===
                              String(activeQuestion.correctAnswer || "").trim().toUpperCase();
                            return (
                              <span
                                key={resp.studentId || resp.cardNumber}
                                className={`px-2 py-0.5 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1 ${
                                  isCorrect
                                    ? "bg-emerald-600/90 border-emerald-300/80 text-white"
                                    : "bg-rose-600/90 border-rose-300/80 text-white"
                                }`}
                              >
                                <span>{isCorrect ? "✓" : "✗"}</span>
                                <span className="truncate max-w-[120px]">{name}</span>
                                <span className="font-mono font-black px-1 rounded bg-black/25 text-[10px]">
                                  {resp.answer}
                                </span>
                              </span>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {cameraError && (
                    <div className="absolute inset-0 bg-slate-950/90 p-6 flex flex-col items-center justify-center text-center">
                      <AlertTriangle size={36} className="text-amber-400 mb-3" />
                      <p className="text-sm font-semibold text-white max-w-md mb-4">
                        {cameraError}
                      </p>
                      <button
                        onClick={() => setScanSource("phone-pair")}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                      >
                        Connect Phone Scanner via QR Code
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right 5 cols: Live Student Responses & Quick Tap Override */}
          <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col max-h-[480px]">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Users size={16} className="text-blue-400" />
                  <span>Live Student Responses</span>
                </h4>
                <p className="text-[11px] text-slate-400">
                  Answers appear live as your phone scans cards (or tap A/B/C/D manually)
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-400 tabular-nums">
                {scannedCount}/{totalStudents}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {students.map((student) => {
                const resp = currentResponses[student.id];
                const isRespCorrect =
                  Boolean(resp) &&
                  String(resp.answer || "").toUpperCase() ===
                    String(activeQuestion.correctAnswer || "").trim().toUpperCase();
                return (
                  <div
                    key={student.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                      resp
                        ? isRespCorrect
                          ? "bg-emerald-950/30 border-emerald-500/45"
                          : "bg-rose-950/30 border-rose-500/45"
                        : "bg-slate-900/70 border-slate-800"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono font-bold text-slate-400 tabular-nums">
                          #{String(student.cardNumber).padStart(2, "0")}
                        </span>
                        <span
                          className={`text-xs font-bold truncate ${
                            resp
                              ? isRespCorrect
                                ? "text-emerald-400"
                                : "text-rose-400"
                              : "text-white"
                          }`}
                        >
                          {student.name}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                        {resp ? (
                          isRespCorrect ? (
                            <>
                              <CheckCircle2 size={11} className="text-emerald-400" />
                              <span className="text-emerald-300 font-medium">
                                Answer {resp.answer} · Correct
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle size={11} className="text-rose-400" />
                              <span className="text-rose-300 font-medium">
                                Answer {resp.answer} · Incorrect
                              </span>
                            </>
                          )
                        ) : (
                          <>
                            <XCircle size={11} className="text-slate-500" />
                            <span>Waiting for scan...</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Manual Tap Answer Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                        const isSelected = resp?.answer === letter;
                        const letterIsCorrect =
                          letter === String(activeQuestion.correctAnswer || "").trim().toUpperCase();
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
                            className={`w-7 h-7 rounded-md text-xs font-mono font-bold transition cursor-pointer ${
                              isSelected
                                ? letterIsCorrect
                                  ? "bg-emerald-500 text-slate-950 font-black"
                                  : "bg-rose-500 text-white font-black"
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
