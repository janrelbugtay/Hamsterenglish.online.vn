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
  UserCheck,
  UserX,
  Lock,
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
import {
  CAMERA_ZOOM_PRESETS,
  DEFAULT_CAMERA_ZOOM,
  HardwareZoomCaps,
  applyHardwareZoomConstraint,
  clampCameraZoom,
  computeZoomSplit,
  computeZoomViewportGeometry,
  formatCameraZoom,
  projectCanvasBoxToViewport,
  readHardwareZoomCaps,
  sliderPosToZoom,
  zoomToSliderPos,
} from "../utils/cameraZoom";
import {
  StudentFaceSnapshot,
  computeDetectionPortraitQuality,
  extractStudentFaceSnapshot,
} from "../utils/hamscanFaceCapture";

interface HamScanCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: HamScanStudent[];
  activeQuestion: HamScanQuestion;
  currentResponses: Record<string, ScannedResponse>;
  onRecordResponses: (batch: ScannedResponse[]) => void;
  onCaptureFaceSnapshots?: (batch: StudentFaceSnapshot[]) => void;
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
  onCaptureFaceSnapshots,
  allowRescanUpdate,
  roomCode,
  phoneConnected = false,
}) => {
  const [scanSource, setScanSource] = useState<"phone-pair" | "webcam">("phone-pair");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [faceCaptureEnabled, setFaceCaptureEnabled] = useState(true);
  const [capturedFacesCount, setCapturedFacesCount] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [detections, setDetections] = useState<DetectedCardBox[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [cameraZoom, setCameraZoom] = useState<number>(DEFAULT_CAMERA_ZOOM);
  const [hwZoomCaps, setHwZoomCaps] = useState<HardwareZoomCaps>({
    supported: false,
    min: 1,
    max: 1,
    step: 0.1,
  });
  const [videoDims, setVideoDims] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [viewportDims, setViewportDims] = useState<{ w: number; h: number }>({ w: 640, h: 360 });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastAudioBeepRef = useRef<number>(0);
  const cameraZoomRef = useRef<number>(DEFAULT_CAMERA_ZOOM);
  cameraZoomRef.current = cameraZoom;
  const hwZoomCapsRef = useRef<HardwareZoomCaps>(hwZoomCaps);
  hwZoomCapsRef.current = hwZoomCaps;
  const pinchStateRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: DEFAULT_CAMERA_ZOOM,
  });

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
    setCameraZoom(DEFAULT_CAMERA_ZOOM);

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        // Request continuous autofocus when supported so distant classroom cards stay sharp
        try {
          const videoTrack = stream.getVideoTracks()[0];
          const trackCaps = videoTrack?.getCapabilities?.() as Record<string, unknown> | undefined;
          if (
            videoTrack &&
            trackCaps &&
            Array.isArray(trackCaps.focusMode) &&
            trackCaps.focusMode.includes("continuous")
          ) {
            void videoTrack
              .applyConstraints({
                advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
              })
              .catch(() => {});
          }
        } catch {}
        const caps = readHardwareZoomCaps(stream);
        setHwZoomCaps(caps);
        if (caps.supported) {
          const split = computeZoomSplit(DEFAULT_CAMERA_ZOOM, caps);
          void applyHardwareZoomConstraint(stream, split.hwZoom);
        }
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

  useEffect(() => {
    const split = computeZoomSplit(cameraZoom, hwZoomCaps);
    if (split.hwZoom !== null && streamRef.current) {
      void applyHardwareZoomConstraint(streamRef.current, split.hwZoom);
    }
  }, [cameraZoom, hwZoomCaps]);

  useEffect(() => {
    if (!isOpen || scanSource !== "webcam") return;
    const el = viewportRef.current;
    if (!el) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportDims({ w: rect.width, h: rect.height });
      }
    };
    syncSize();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", syncSize);
    return () => window.removeEventListener("resize", syncSize);
  }, [isOpen, scanSource]);

  const studentsRef = useRef(students);
  studentsRef.current = students;
  const currentResponsesRef = useRef(currentResponses);
  currentResponsesRef.current = currentResponses;
  const allowRescanUpdateRef = useRef(allowRescanUpdate);
  allowRescanUpdateRef.current = allowRescanUpdate;
  const onRecordResponsesRef = useRef(onRecordResponses);
  onRecordResponsesRef.current = onRecordResponses;
  const onCaptureFaceSnapshotsRef = useRef(onCaptureFaceSnapshots);
  onCaptureFaceSnapshotsRef.current = onCaptureFaceSnapshots;
  const faceCaptureEnabledRef = useRef(faceCaptureEnabled);
  faceCaptureEnabledRef.current = faceCaptureEnabled;
  const capturedFaceQualityRef = useRef<Map<string, { quality: number; capturedAt: number }>>(
    new Map()
  );
  const faceCaptureInFlightRef = useRef<boolean>(false);
  const playScanBeepRef = useRef(playScanBeep);
  playScanBeepRef.current = playScanBeep;
  const lastDetectionsSigRef = useRef<string>("");
  const confirmBufferRef = useRef<
    Map<number, { answer: AnswerChoice; count: number; seenAt: number }>
  >(new Map());

  useEffect(() => {
    confirmBufferRef.current.clear();
    setDetections([]);
    lastDetectionsSigRef.current = "";
  }, [activeQuestion.id]);

  // Live Webcam Computer Vision Processing Loop (Non-overlapping rAF-paced fast scanner)
  useEffect(() => {
    if (!isOpen || scanSource !== "webcam") return;

    let cancelled = false;
    let rafId = 0;
    let lastScanTs = 0;
    const MIN_SCAN_INTERVAL_MS = 85;

    const tick = (ts: number) => {
      if (cancelled) return;
      if (ts - lastScanTs >= MIN_SCAN_INTERVAL_MS) {
        lastScanTs = ts;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const viewportEl = viewportRef.current;
        if (video && canvas && video.readyState >= 2) {
          const vw = video.videoWidth || 1280;
          const vh = video.videoHeight || 720;
          const viewW = viewportEl?.clientWidth || video.clientWidth || vw;
          const viewH = viewportEl?.clientHeight || video.clientHeight || vh;
          const zoomSplit = computeZoomSplit(cameraZoomRef.current, hwZoomCapsRef.current);
          const geom = computeZoomViewportGeometry(
            vw,
            vh,
            viewW,
            viewH,
            zoomSplit.digitalScale,
            zoomSplit.wideFactor
          );

          const srcMax = Math.max(geom.srcW, geom.srcH);
          const maxSide = Math.min(960, Math.max(520, srcMax));
          const scale = maxSide / srcMax;
          const width = Math.max(160, Math.round(geom.srcW * scale));
          const height = Math.max(160, Math.round(geom.srcH * scale));
          if (canvas.width !== width) canvas.width = width;
          if (canvas.height !== height) canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(
              video,
              geom.srcX,
              geom.srcY,
              geom.srcW,
              geom.srcH,
              0,
              0,
              width,
              height
            );
            const currentStudents = studentsRef.current;
            const result = scanCanvasForHamTags(ctx, width, height, currentStudents, {
              skipDiagnostics: true,
            });
            const now = Date.now();

            // Temporal confirmation: exact 36/36 bit match confirms immediately on frame 1;
            // 1-2 bit error matches on distant cards require 2 consistent frames within 900ms
            const confirmBuf = confirmBufferRef.current;
            const confirmedDetections: DetectedCardBox[] = [];
            for (let i = 0; i < result.detections.length; i++) {
              const d = result.detections[i];
              if (d.status !== "recognized") continue;
              if (
                currentStudents.length > 0 &&
                !currentStudents.some((s) => s.cardNumber === d.cardNumber)
              ) {
                continue;
              }
              if (d.confidence >= 0.999) {
                confirmBuf.set(d.cardNumber, { answer: d.answer, count: 2, seenAt: now });
                confirmedDetections.push(d);
              } else {
                const prev = confirmBuf.get(d.cardNumber);
                if (prev && prev.answer === d.answer && now - prev.seenAt <= 900) {
                  const nextCount = prev.count + 1;
                  confirmBuf.set(d.cardNumber, { answer: d.answer, count: nextCount, seenAt: now });
                  if (nextCount >= 2) {
                    confirmedDetections.push(d);
                  }
                } else {
                  confirmBuf.set(d.cardNumber, { answer: d.answer, count: 1, seenAt: now });
                }
              }
            }
            confirmBuf.forEach((entry, cardNum) => {
              if (now - entry.seenAt > 1000) confirmBuf.delete(cardNum);
            });

            const projectedDetections = confirmedDetections.map((d) => {
              const p = projectCanvasBoxToViewport(d, vw, vh, viewW, viewH, geom);
              return { ...d, x: p.x, y: p.y, width: p.width, height: p.height };
            });

            const sig =
              projectedDetections.length === 0
                ? ""
                : projectedDetections
                    .map(
                      (d) =>
                        `${d.cardNumber}:${d.answer}:${Math.round(d.x * 20)},${Math.round(d.y * 20)}`
                    )
                    .join("|");
            if (sig !== lastDetectionsSigRef.current) {
              lastDetectionsSigRef.current = sig;
              setDetections(projectedDetections);
            }

            if (confirmedDetections.length > 0) {
              const validBatch: ScannedResponse[] = [];
              const responsesMap = currentResponsesRef.current;
              confirmedDetections.forEach((d) => {
                const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
                if (currentStudents.length > 0 && !matchedStu) return;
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
              });
              if (validBatch.length > 0) {
                playScanBeepRef.current();
                onRecordResponsesRef.current(validBatch);
              }

              // Session-only Podium Face Cam: capture crisp portrait of card holders (non-blocking)
              if (
                faceCaptureEnabledRef.current &&
                onCaptureFaceSnapshotsRef.current &&
                !faceCaptureInFlightRef.current
              ) {
                const candidates: Array<{ det: DetectedCardBox; studentId: string }> = [];
                const qualityMap = capturedFaceQualityRef.current;
                for (let i = 0; i < confirmedDetections.length && candidates.length < 3; i++) {
                  const d = confirmedDetections[i];
                  const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
                  if (currentStudents.length > 0 && !matchedStu) continue;
                  const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
                  const estQuality = computeDetectionPortraitQuality(d, geom);
                  const prevCap = qualityMap.get(targetId);
                  if (
                    !prevCap ||
                    (estQuality >= prevCap.quality * 1.12 && now - prevCap.capturedAt >= 1400)
                  ) {
                    candidates.push({ det: d, studentId: targetId });
                  }
                }
                if (candidates.length > 0) {
                  faceCaptureInFlightRef.current = true;
                  const geomCopy = {
                    srcX: geom.srcX,
                    srcY: geom.srcY,
                    srcW: geom.srcW,
                    srcH: geom.srcH,
                  };
                  void (async () => {
                    try {
                      const snapped: StudentFaceSnapshot[] = [];
                      for (let i = 0; i < candidates.length; i++) {
                        if (cancelled) break;
                        const { det, studentId } = candidates[i];
                        const snap = await extractStudentFaceSnapshot(
                          video,
                          det,
                          geomCopy,
                          studentId
                        );
                        if (snap) {
                          const prevCap = capturedFaceQualityRef.current.get(studentId);
                          if (!prevCap || snap.quality >= prevCap.quality) {
                            capturedFaceQualityRef.current.set(studentId, {
                              quality: snap.quality,
                              capturedAt: snap.capturedAt,
                            });
                            snapped.push(snap);
                          }
                        }
                      }
                      if (!cancelled && snapped.length > 0) {
                        setCapturedFacesCount(capturedFaceQualityRef.current.size);
                        onCaptureFaceSnapshotsRef.current?.(snapped);
                      }
                    } finally {
                      faceCaptureInFlightRef.current = false;
                    }
                  })();
                }
              }
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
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
              type="button"
              onClick={() => setFaceCaptureEnabled((prev) => !prev)}
              title={
                faceCaptureEnabled
                  ? "Face Cam On — automatically captures student faces for this session's podium"
                  : "Face Cam Off — click to capture student faces for the podium"
              }
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 border ${
                faceCaptureEnabled
                  ? "bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
              }`}
            >
              {faceCaptureEnabled ? <UserCheck size={15} /> : <UserX size={15} />}
              <span>
                {faceCaptureEnabled
                  ? capturedFacesCount > 0
                    ? `Faces (${capturedFacesCount})`
                    : "Faces On"
                  : "Faces Off"}
              </span>
            </button>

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

            {scanSource === "webcam" && (() => {
              const zoomSplit = computeZoomSplit(cameraZoom, hwZoomCaps);
              const renderGeom = computeZoomViewportGeometry(
                videoDims.w,
                videoDims.h,
                viewportDims.w,
                viewportDims.h,
                zoomSplit.digitalScale,
                zoomSplit.wideFactor
              );

              return (
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-300">
                      Hold printed student cards facing the camera. Pinch or slide to zoom 0.5×–24×.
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

                  <div
                    ref={viewportRef}
                    onTouchStart={(e) => {
                      if (e.touches.length === 2) {
                        const dx = e.touches[0].clientX - e.touches[1].clientX;
                        const dy = e.touches[0].clientY - e.touches[1].clientY;
                        pinchStateRef.current = {
                          active: true,
                          startDist: Math.max(12, Math.hypot(dx, dy)),
                          startZoom: cameraZoomRef.current,
                        };
                      }
                    }}
                    onTouchMove={(e) => {
                      if (e.touches.length === 2 && pinchStateRef.current.active) {
                        const dx = e.touches[0].clientX - e.touches[1].clientX;
                        const dy = e.touches[0].clientY - e.touches[1].clientY;
                        const ratio =
                          Math.hypot(dx, dy) / Math.max(12, pinchStateRef.current.startDist);
                        setCameraZoom(clampCameraZoom(pinchStateRef.current.startZoom * ratio));
                      }
                    }}
                    onTouchEnd={(e) => {
                      if (e.touches.length < 2) pinchStateRef.current.active = false;
                    }}
                    onWheel={(e) => {
                      if (Math.abs(e.deltaY) < 1) return;
                      const factor = e.deltaY < 0 ? 1.12 : 0.89;
                      setCameraZoom(clampCameraZoom(cameraZoomRef.current * factor));
                    }}
                    className="relative aspect-video bg-black rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center touch-none"
                  >
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        if (v.videoWidth > 0 && v.videoHeight > 0) {
                          setVideoDims({ w: v.videoWidth, h: v.videoHeight });
                        }
                      }}
                      className="w-full h-full object-contain origin-center will-change-transform"
                      style={{
                        transform: `scale(${renderGeom.cssScale})`,
                      }}
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {/* Live AR Detection Overlays (Shows Locked First-Scan Answer) */}
                    {detections.map((det) => {
                      const matchedStu = students.find((s) => s.cardNumber === det.cardNumber);
                      if (students.length > 0 && !matchedStu) return null;
                      const displayName = matchedStu?.name || "Student";
                      const lockedResp =
                        (matchedStu ? currentResponses[matchedStu.id] : undefined) ||
                        Object.values(currentResponses).find((r) => r.cardNumber === det.cardNumber);
                      const displayedAnswer = lockedResp ? lockedResp.answer : det.answer;
                      const isLocked = Boolean(lockedResp);
                      const correctUpper = String(activeQuestion.correctAnswer || "")
                        .trim()
                        .toUpperCase();
                      const isCorrect =
                        Boolean(correctUpper) &&
                        String(displayedAnswer || "").toUpperCase() === correctUpper;
                      const boxColor = isCorrect
                        ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_20px_rgba(16,185,129,0.5)]"
                        : "border-rose-500 bg-rose-500/20 shadow-[0_0_20px_rgba(244,63,94,0.5)]";
                      const tagColor = isCorrect
                        ? "bg-emerald-600/95 border-emerald-300 text-white"
                        : "bg-rose-600/95 border-rose-300 text-white";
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
                            <span>{isCorrect ? "✓" : "✗"}</span>
                            <span>{displayName}</span>
                            <span className="font-mono font-black px-1 rounded bg-black/25 inline-flex items-center gap-0.5">
                              <span>{displayedAnswer}</span>
                              {isLocked && <Lock size={9} className="opacity-90" />}
                            </span>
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

                  {/* Camera Zoom Bar (0.5x – 24x, Default 1x) */}
                  {!cameraError && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
                      <div className="flex items-center gap-1">
                        {CAMERA_ZOOM_PRESETS.map((preset) => {
                          const isActive = Math.abs(cameraZoom - preset) < 0.08;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setCameraZoom(preset)}
                              className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer tabular-nums ${
                                isActive
                                  ? "bg-amber-400 text-slate-950 font-black"
                                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                              }`}
                            >
                              {preset}×
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={0.5}
                          value={zoomToSliderPos(cameraZoom)}
                          onChange={(e) => setCameraZoom(sliderPosToZoom(Number(e.target.value)))}
                          aria-label="Camera Zoom Level"
                          className="flex-1 accent-amber-400 cursor-pointer h-1.5"
                        />
                        <span className="font-mono text-xs font-black text-amber-300 w-11 text-right tabular-nums">
                          {formatCameraZoom(cameraZoom)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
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
