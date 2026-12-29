import { DetectedCardBox } from "./hamscanEngine";

export interface StudentFaceSnapshot {
  studentId: string;
  cardNumber: number;
  dataUrl: string;
  quality: number;
  capturedAt: number;
}

export interface VideoCropGeom {
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
}

interface NativeFaceDetector {
  detect: (
    image: CanvasImageSource
  ) => Promise<Array<{ boundingBox: { x: number; y: number; width: number; height: number } }>>;
}

const PORTRAIT_OUT_SIZE = 144;
const MAX_DATA_URL_CHARS = 20_000;

let sharedOutCanvas: HTMLCanvasElement | null = null;
let sharedSearchCanvas: HTMLCanvasElement | null = null;
let sharedProbeCanvas: HTMLCanvasElement | null = null;
let nativeFaceDetector: NativeFaceDetector | null | undefined = undefined;
let nativeFaceDetectorDisabled = false;

function getOrCreateCanvas(
  existing: HTMLCanvasElement | null,
  width: number,
  height: number
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const c = existing || document.createElement("canvas");
  if (c.width !== width) c.width = width;
  if (c.height !== height) c.height = height;
  return c;
}

function getNativeFaceDetector(): NativeFaceDetector | null {
  if (nativeFaceDetectorDisabled) return null;
  if (nativeFaceDetector !== undefined) return nativeFaceDetector;
  try {
    const FaceDetectorCtor = (
      window as unknown as {
        FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetector;
      }
    ).FaceDetector;
    if (typeof FaceDetectorCtor === "function") {
      nativeFaceDetector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 5 });
      return nativeFaceDetector;
    }
  } catch {
    nativeFaceDetectorDisabled = true;
  }
  nativeFaceDetector = null;
  return null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Lightweight quality estimate computed purely from card geometry in full-res video pixels.
 * Higher means closer & sharper portrait; used to throttle re-captures and upgrade blurry early shots.
 */
export function computeDetectionPortraitQuality(
  cardBox: DetectedCardBox,
  geom: Pick<VideoCropGeom, "srcW" | "srcH">
): number {
  const cardW = Math.max(1, cardBox.width * geom.srcW);
  const cardH = Math.max(1, cardBox.height * geom.srcH);
  const cardSide = Math.sqrt(cardW * cardH);
  return Math.round(Math.min(1000, cardSide * 3.2 + (cardBox.confidence || 0.9) * 100));
}

/**
 * Extracts a crisp, full-color 144x144 circular-ready face snapshot of the student holding
 * the detected HamScan card directly from the live `<video>` stream.
 *
 * Tier 1: Uses native browser `FaceDetector` (when available) on a generous card-surrounding crop.
 * Tier 2: Universal card-relative framing above the card + fast YCbCr skin-tone centroid nudge
 *         so it works smoothly on iOS Safari, Firefox, and all desktop/mobile browsers.
 */
export async function extractStudentFaceSnapshot(
  video: HTMLVideoElement,
  cardBox: DetectedCardBox,
  geom: VideoCropGeom,
  studentId: string
): Promise<StudentFaceSnapshot | null> {
  if (!video || video.readyState < 2) return null;
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw < 64 || vh < 64) return null;

  // Map normalized scan-canvas detection box back to native full-resolution <video> coordinates
  const cardX = geom.srcX + cardBox.x * geom.srcW;
  const cardY = geom.srcY + cardBox.y * geom.srcH;
  const cardW = Math.max(12, cardBox.width * geom.srcW);
  const cardH = Math.max(12, cardBox.height * geom.srcH);
  const cardSize = Math.max(24, Math.max(cardW, cardH));
  const cardCenterX = cardX + cardW * 0.5;

  const baseQuality = computeDetectionPortraitQuality(cardBox, geom);

  // Default card-relative square portrait framing (students hold cards at chest/chin level)
  let cropSize = clamp(cardSize * 1.78, 72, Math.min(vw, vh) * 0.65);
  let cropCenterX = cardCenterX;
  let cropCenterY =
    cardY >= cropSize * 0.52
      ? cardY - cropSize * 0.46
      : cardY + cardH * 0.25;
  let faceLockBonus = 0;

  // Define a generous search window around and above the card for face localization
  const searchLeft = clamp(Math.floor(cardCenterX - cardSize * 1.85), 0, vw - 1);
  const searchTop = clamp(Math.floor(cardY - cardSize * 2.5), 0, vh - 1);
  const searchRight = clamp(Math.ceil(cardCenterX + cardSize * 1.85), searchLeft + 16, vw);
  const searchBottom = clamp(Math.ceil(cardY + cardH * 1.05), searchTop + 16, vh);
  const searchW = searchRight - searchLeft;
  const searchH = searchBottom - searchTop;

  // Tier 1: Native FaceDetector (Chromium / Android Chrome / Edge)
  const detector = getNativeFaceDetector();
  let foundNativeFace = false;
  if (detector && searchW >= 48 && searchH >= 48) {
    try {
      const scale = Math.min(1, 320 / Math.max(searchW, searchH));
      const sw = Math.max(32, Math.round(searchW * scale));
      const sh = Math.max(32, Math.round(searchH * scale));
      sharedSearchCanvas = getOrCreateCanvas(sharedSearchCanvas, sw, sh);
      const sCtx = sharedSearchCanvas?.getContext("2d", { willReadFrequently: true });
      if (sharedSearchCanvas && sCtx) {
        sCtx.drawImage(video, searchLeft, searchTop, searchW, searchH, 0, 0, sw, sh);
        const faces = await detector.detect(sharedSearchCanvas);
        if (Array.isArray(faces) && faces.length > 0) {
          // Ideal face center sits directly above the card
          const idealX = cardCenterX;
          const idealY = cardY - cardSize * 0.72;
          let bestFace: { cx: number; cy: number; size: number; score: number } | null = null;

          for (let i = 0; i < faces.length; i++) {
            const box = faces[i]?.boundingBox;
            if (!box || box.width < 8 || box.height < 8) continue;
            const fx = searchLeft + box.x / scale;
            const fy = searchTop + box.y / scale;
            const fw = box.width / scale;
            const fh = box.height / scale;
            const fcx = fx + fw * 0.5;
            const fcy = fy + fh * 0.5;

            // Reject faces unrealistically far horizontally from the held card (e.g., neighboring student)
            const dx = Math.abs(fcx - idealX) / cardSize;
            const dy = (fcy - idealY) / cardSize;
            if (dx > 1.45) continue;

            // Prefer faces above/near the card and reasonably scaled to the card size
            const distPenalty = dx * 1.55 + Math.abs(dy) * 0.95 + (fcy > cardY + cardH * 0.5 ? 1.2 : 0);
            const sizeRatio = Math.max(fw, fh) / cardSize;
            const sizePenalty = sizeRatio < 0.32 || sizeRatio > 2.6 ? 1.5 : 0;
            const score = distPenalty + sizePenalty;

            if (!bestFace || score < bestFace.score) {
              bestFace = { cx: fcx, cy: fcy - fh * 0.06, size: Math.max(fw, fh), score };
            }
          }

          if (bestFace) {
            cropSize = clamp(bestFace.size * 1.72, 68, Math.min(vw, vh) * 0.65);
            cropCenterX = bestFace.cx;
            cropCenterY = bestFace.cy;
            faceLockBonus = 180;
            foundNativeFace = true;
          }
        }
      }
    } catch {
      nativeFaceDetectorDisabled = true;
    }
  }

  // Tier 2: Universal Fast YCbCr Skin-Tone Centroid Nudge (iOS Safari, Firefox, or when FaceDetector missed)
  if (!foundNativeFace && searchW >= 32 && searchH >= 32) {
    try {
      const probeW = 28;
      const probeH = 24;
      sharedProbeCanvas = getOrCreateCanvas(sharedProbeCanvas, probeW, probeH);
      const pCtx = sharedProbeCanvas?.getContext("2d", { willReadFrequently: true });
      if (sharedProbeCanvas && pCtx) {
        // Focus probe window above & immediately beside the card (avoiding distant background)
        const pLeft = clamp(Math.floor(cardCenterX - cardSize * 1.25), 0, vw - 1);
        const pTop = clamp(Math.floor(cardY - cardSize * 1.95), 0, vh - 1);
        const pRight = clamp(Math.ceil(cardCenterX + cardSize * 1.25), pLeft + 16, vw);
        const pBottom = clamp(Math.ceil(cardY + cardH * 0.45), pTop + 16, vh);
        const pW = pRight - pLeft;
        const pH = pBottom - pTop;

        pCtx.drawImage(video, pLeft, pTop, pW, pH, 0, 0, probeW, probeH);
        const imgData = pCtx.getImageData(0, 0, probeW, probeH).data;

        let sumX = 0;
        let sumY = 0;
        let weightSum = 0;

        for (let py = 0; py < probeH; py++) {
          const origY = pTop + ((py + 0.5) / probeH) * pH;
          for (let px = 0; px < probeW; px++) {
            const origX = pLeft + ((px + 0.5) / probeW) * pW;
            // Skip pixels inside the printed paper card itself
            if (
              origX >= cardX - cardW * 0.06 &&
              origX <= cardX + cardW * 1.06 &&
              origY >= cardY - cardH * 0.06 &&
              origY <= cardY + cardH * 1.06
            ) {
              continue;
            }
            const idx = (py * probeW + px) * 4;
            const r = imgData[idx];
            const g = imgData[idx + 1];
            const b = imgData[idx + 2];

            // Inclusive YCbCr skin-tone range across diverse skin tones & classroom lighting
            const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
            const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
            const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

            if (yVal >= 42 && yVal <= 238 && cb >= 75 && cb <= 128 && cr >= 132 && cr <= 176) {
              // Favor pixels closer to center-above-card so neighbors don't pull the crop away
              const nx = Math.abs(origX - cardCenterX) / Math.max(1, cardSize * 1.25);
              const w = Math.max(0.15, 1.15 - nx * 0.7);
              sumX += origX * w;
              sumY += origY * w;
              weightSum += w;
            }
          }
        }

        if (weightSum >= 7) {
          const skinX = sumX / weightSum;
          const skinY = sumY / weightSum;
          // Blend smoothly and clamp so crop stays anchored to the card holder
          const nudgedX = cropCenterX * 0.42 + skinX * 0.58;
          const nudgedY = cropCenterY * 0.42 + skinY * 0.58;
          cropCenterX = clamp(nudgedX, cardCenterX - cardSize * 0.65, cardCenterX + cardSize * 0.65);
          cropCenterY = clamp(nudgedY, cardY - cardSize * 1.35, cardY + cardH * 0.25);
        }
      }
    } catch {
      // Fall back silently to clean card-relative crop
    }
  }

  // Compute clamped square source rect inside the video frame
  const finalSize = Math.min(cropSize, vw, vh);
  const srcX = clamp(Math.round(cropCenterX - finalSize * 0.5), 0, Math.max(0, vw - finalSize));
  const srcY = clamp(Math.round(cropCenterY - finalSize * 0.5), 0, Math.max(0, vh - finalSize));

  sharedOutCanvas = getOrCreateCanvas(sharedOutCanvas, PORTRAIT_OUT_SIZE, PORTRAIT_OUT_SIZE);
  const outCtx = sharedOutCanvas?.getContext("2d");
  if (!sharedOutCanvas || !outCtx) return null;

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(
    video,
    srcX,
    srcY,
    finalSize,
    finalSize,
    0,
    0,
    PORTRAIT_OUT_SIZE,
    PORTRAIT_OUT_SIZE
  );

  let dataUrl = "";
  try {
    dataUrl = sharedOutCanvas.toDataURL("image/jpeg", 0.76);
    if (dataUrl.length > MAX_DATA_URL_CHARS) {
      dataUrl = sharedOutCanvas.toDataURL("image/jpeg", 0.58);
    }
  } catch {
    return null;
  }

  if (!dataUrl || !dataUrl.startsWith("data:image/") || dataUrl.length > MAX_DATA_URL_CHARS + 6000) {
    return null;
  }

  return {
    studentId,
    cardNumber: cardBox.cardNumber,
    dataUrl,
    quality: Math.min(1200, baseQuality + faceLockBonus),
    capturedAt: Date.now(),
  };
}

/**
 * Clean 1-2 character uppercase monogram for students without a captured face photo.
 */
export function getStudentInitials(name: string): string {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    const chars = Array.from(parts[0]);
    return chars.slice(0, 2).join("").toUpperCase();
  }
  const firstChar = Array.from(parts[0])[0] || "";
  const lastChar = Array.from(parts[parts.length - 1])[0] || "";
  return `${firstChar}${lastChar}`.toUpperCase();
}
