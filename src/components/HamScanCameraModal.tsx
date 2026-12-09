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

  // Live Webcam Computer Vision Processing Loop
  useEffect(() => {
    if (!isOpen || scanSource !== "webcam") return;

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
      setDetections(result.detections);

      if (result.detections.length > 0) {
        const validBatch: ScannedResponse[] = [];
        const now = Date.now();
        result.detections.forEach((d) => {
          if (d.status === "recognized") {
            const matchedStu = students.find((s) => s.cardNumber === d.cardNumber);
            const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
            const existing =
              currentResponses[targetId] ||
              Object.values(currentResponses).find((r) => r.cardNumber === d.cardNumber);
            if (!existing || (allowRescanUpdate && existing.answer !== d.answer)) {
              validBatch.push({
                studentId: targetId,
                cardNumber: d.cardNumber,
                answer: d.answer,
                confidence: d.confidence,
                timestamp: now,
                responseTimeMs: 2000,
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
    students,
    currentResponses,
    allowRescanUpdate,
    onRecordResponses,
    playScanBeep,
  ]);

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
          {/* Left 7 cols: Phone QR Pairing or Live Computer Camera */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {scanSource === "phone-pair" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 flex flex-col gap-6">
                <div className="flex flex-col sm:flex-row items-center gap-6">
                  <div className="bg-white p-4 rounded-2xl shrink-0 shadow-lg">
                    <QRCodeSVG value={pairUrl} size={184} level="M" />
                  </div>
                  <div className="space-y-3 text-center sm:text-left">
                    <div className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
                      Wireless Teacher Phone Scanner
                    </div>
                    <h4 className="text-xl font-bold text-white">
                      Connect Your Phone Camera in 3 Seconds
                    </h4>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-1">
                      <div className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 font-mono text-base font-bold text-white tabular-nums">
                        Room Code: <span className="text-blue-400">{roomCode}</span>
                      </div>
                      <button
                        onClick={() => {
                          navigator.clipboard?.writeText(pairUrl);
                          setCopiedLink(true);
                          window.setTimeout(() => setCopiedLink(false), 2000);
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Copy size={14} />
                        <span>{copiedLink ? "Link Copied!" : "Copy Scanner Link"}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Clear Step-by-Step Guide on How to Connect Phone when Hosting */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
                  <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-xs font-bold text-blue-400 mb-1">
                      01. Scan QR Code
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Open your phone&apos;s camera app and point it at the QR code above, or open the copied link on your phone.
                    </p>
                  </div>
                  <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-xs font-bold text-emerald-400 mb-1">
                      02. Point at Class Cards
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Your phone opens directly in Mobile Scanner Mode and reads students&apos; rotated A/B/C/D cards automatically.
                    </p>
                  </div>
                  <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5">
                    <div className="text-xs font-bold text-amber-400 mb-1">
                      03. Remote Control
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Tap <strong className="text-white">Reveal Answer</strong> or <strong className="text-white">Next Question</strong> right from your phone screen to control the projector.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {scanSource === "webcam" && (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300">
                    Hold printed student cards facing the camera. Green boxes lock onto recognized cards automatically.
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
                          #{det.cardNumber} {det.studentName} → {det.answer}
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
                              Answer {resp.answer} Locked
                            </span>
                          </>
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
