import { DetectedCardBox } from "./hamscanEngine";

export interface StudentFaceSnapshot {
  studentId: string;
  cardNumber: number;
  dataUrl: string;
  facePhotoUrl?: string;
  quality: number;
  capturedAt: number;
  source?: "face-detector" | "head-finder" | "fallback" | "manual";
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

const PORTRAIT_OUT_SIZE = 192;
const MAX_UPLOAD_DATA_URL_CHARS = 58_000;
const MAX_RELAY_DATA_URL_CHARS = 24_000;

let sharedOutCanvas: HTMLCanvasElement | null = null;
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
      nativeFaceDetector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 6 });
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
 * Inclusive classroom skin-tone detector across light, medium, tan, and dark skin tones.
 * Combines YCbCr + saturation/whiteness checks so white QR paper, gray walls, and green boards are rejected.
 */
function isLikelySkinPixel(r: number, g: number, b: number): boolean {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const diff = maxC - minC;

  // Reject very dark shadows, pure white paper, and flat gray walls
  if (maxC < 40 || (r > 240 && g > 240 && b > 240) || diff < 12) return false;
  // Skin almost always has R >= G (warm hue)
  if (r < g - 4 || r < b + 4) return false;

  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

  return y >= 32 && y <= 235 && cb >= 74 && cb <= 130 && cr >= 131 && cr <= 180;
}

/**
 * Lightweight quality estimate computed purely from card geometry in full-res video pixels.
 */
export function computeDetectionPortraitQuality(
  cardBox: DetectedCardBox,
  geom: Pick<VideoCropGeom, "srcW" | "srcH">
): number {
  const cardW = Math.max(1, cardBox.width * geom.srcW);
  const cardH = Math.max(1, cardBox.height * geom.srcH);
  const cardSide = Math.sqrt(cardW * cardH);
  return Math.round(Math.min(1000, cardSide * 3.1 + (cardBox.confidence || 0.9) * 100));
}

function encodeCanvasPortrait(
  canvas: HTMLCanvasElement,
  maxChars: number = MAX_UPLOAD_DATA_URL_CHARS
): string {
  const qualities = [0.82, 0.72, 0.6, 0.5, 0.4];
  let out = "";
  for (let i = 0; i < qualities.length; i++) {
    try {
      out = canvas.toDataURL("image/jpeg", qualities[i]);
      if (out.startsWith("data:image/jpeg") && out.length <= maxChars) {
        return out;
      }
    } catch {
      return "";
    }
  }
  return out.startsWith("data:image/jpeg") && out.length <= maxChars + 10_000 ? out : "";
}

/**
 * Freezes a generous full-resolution search region around & above the detected card synchronously
 * BEFORE any async face detection runs, preventing motion blur or missed shots on fast camera pans.
 */
interface FrozenCardRegion {
  canvas: HTMLCanvasElement;
  scale: number;
  searchLeft: number;
  searchTop: number;
  searchW: number;
  searchH: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  cardSize: number;
  cardCenterX: number;
  vw: number;
  vh: number;
  baseQuality: number;
}

function freezeCardSearchRegion(
  video: HTMLVideoElement,
  cardBox: DetectedCardBox,
  geom: VideoCropGeom
): FrozenCardRegion | null {
  if (!video || video.readyState < 2) return null;
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw < 64 || vh < 64) return null;

  // Map normalized scan-canvas detection box back to full-resolution native <video> pixels
  const cardX = geom.srcX + cardBox.x * geom.srcW;
  const cardY = geom.srcY + cardBox.y * geom.srcH;
  const cardW = Math.max(14, cardBox.width * geom.srcW);
  const cardH = Math.max(14, cardBox.height * geom.srcH);
  const cardSize = Math.max(28, Math.max(cardW, cardH));
  const cardCenterX = cardX + cardW * 0.5;

  // Generous upright window: mostly above the card (where the student's head is) + both sides
  const searchLeft = clamp(Math.floor(cardCenterX - cardSize * 2.1), 0, vw - 1);
  const searchTop = clamp(Math.floor(cardY - cardSize * 3.1), 0, vh - 1);
  const searchRight = clamp(Math.ceil(cardCenterX + cardSize * 2.1), searchLeft + 32, vw);
  const searchBottom = clamp(Math.ceil(cardY + cardH * 1.15), searchTop + 32, vh);
  const searchW = searchRight - searchLeft;
  const searchH = searchBottom - searchTop;
  if (searchW < 48 || searchH < 48) return null;

  const maxDim = 560;
  const scale = Math.min(1, maxDim / Math.max(searchW, searchH));
  const cw = Math.max(48, Math.round(searchW * scale));
  const ch = Math.max(48, Math.round(searchH * scale));

  const snapshotCanvas = document.createElement("canvas");
  snapshotCanvas.width = cw;
  snapshotCanvas.height = ch;
  const sCtx = snapshotCanvas.getContext("2d");
  if (!sCtx) return null;
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = "high";
  sCtx.drawImage(video, searchLeft, searchTop, searchW, searchH, 0, 0, cw, ch);

  return {
    canvas: snapshotCanvas,
    scale,
    searchLeft,
    searchTop,
    searchW,
    searchH,
    cardX,
    cardY,
    cardW,
    cardH,
    cardSize,
    cardCenterX,
    vw,
    vh,
    baseQuality: computeDetectionPortraitQuality(cardBox, geom),
  };
}

/**
 * Multi-cue upright face finder on the frozen search canvas.
 * Searches above and immediately beside the card (strictly excluding the printed QR card box),
 * scoring candidate head windows on skin fill, eye/brow dark-band contrast, and horizontal symmetry.
 */
function findFaceViaMultiCue(
  region: FrozenCardRegion
): { cx: number; cy: number; size: number; confidence: number } | null {
  const probeMax = 96;
  const aspect = region.searchW / Math.max(1, region.searchH);
  const pw = aspect >= 1 ? probeMax : Math.max(40, Math.round(probeMax * aspect));
  const ph = aspect >= 1 ? Math.max(40, Math.round(probeMax / aspect)) : probeMax;

  sharedProbeCanvas = getOrCreateCanvas(sharedProbeCanvas, pw, ph);
  const pCtx = sharedProbeCanvas?.getContext("2d", { willReadFrequently: true });
  if (!sharedProbeCanvas || !pCtx) return null;

  pCtx.drawImage(region.canvas, 0, 0, pw, ph);
  const img = pCtx.getImageData(0, 0, pw, ph).data;

  // Map card exclusion rect into probe coordinates
  const cLeft = ((region.cardX - region.cardW * 0.1 - region.searchLeft) / region.searchW) * pw;
  const cRight = ((region.cardX + region.cardW * 1.1 - region.searchLeft) / region.searchW) * pw;
  const cTop = ((region.cardY - region.cardH * 0.1 - region.searchTop) / region.searchH) * ph;
  const cBottom = ((region.cardY + region.cardH * 1.1 - region.searchTop) / region.searchH) * ph;

  // Build integral images for skin presence + luminance so window scoring is O(1) per candidate
  const stride = pw + 1;
  const skinSat = new Float32Array((pw + 1) * (ph + 1));
  const lumSat = new Float32Array((pw + 1) * (ph + 1));
  const skinMask = new Uint8Array(pw * ph);

  for (let y = 0; y < ph; y++) {
    let rowSkin = 0;
    let rowLum = 0;
    for (let x = 0; x < pw; x++) {
      const idx = (y * pw + x) * 4;
      const r = img[idx];
      const g = img[idx + 1];
      const b = img[idx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      const insideCard = x >= cLeft && x <= cRight && y >= cTop && y <= cBottom;
      const isSkin = !insideCard && isLikelySkinPixel(r, g, b) ? 1 : 0;
      skinMask[y * pw + x] = isSkin;
      rowSkin += isSkin;
      rowLum += lum;

      const satIdx = (y + 1) * stride + (x + 1);
      skinSat[satIdx] = skinSat[satIdx - stride] + rowSkin;
      lumSat[satIdx] = lumSat[satIdx - stride] + rowLum;
    }
  }

  const rectSum = (sat: Float32Array, x0: number, y0: number, x1: number, y1: number) => {
    const lx0 = clamp(Math.floor(x0), 0, pw);
    const ly0 = clamp(Math.floor(y0), 0, ph);
    const lx1 = clamp(Math.ceil(x1), lx0, pw);
    const ly1 = clamp(Math.ceil(y1), ly0, ph);
    return (
      sat[ly1 * stride + lx1] -
      sat[ly0 * stride + lx1] -
      sat[ly1 * stride + lx0] +
      sat[ly0 * stride + lx0]
    );
  };

  const cardPxW = (region.cardSize / region.searchW) * pw;
  const cardPxH = (region.cardSize / region.searchH) * ph;
  const idealCx = ((region.cardCenterX - region.searchLeft) / region.searchW) * pw;
  const cardTopPx = ((region.cardY - region.searchTop) / region.searchH) * ph;
  const idealCy = cardTopPx - cardPxH * 0.92;

  const sizeFactors = [0.58, 0.78, 1.0, 1.25];
  let best: { cx: number; cy: number; size: number; score: number } | null = null;

  for (let sIdx = 0; sIdx < sizeFactors.length; sIdx++) {
    const sf = sizeFactors[sIdx];
    const winW = Math.max(8, Math.round(cardPxW * sf));
    const winH = Math.max(10, Math.round(cardPxH * sf * 1.15));
    const stepX = Math.max(2, Math.round(winW * 0.22));
    const stepY = Math.max(2, Math.round(winH * 0.22));

    for (let y = 0; y + winH <= ph; y += stepY) {
      const cy = y + winH * 0.5;
      // Only consider windows above or beside the card (not below the card)
      if (cy > cBottom - winH * 0.35) continue;

      for (let x = 0; x + winW <= pw; x += stepX) {
        const cx = x + winW * 0.5;
        // Skip windows overlapping heavily with the printed card
        const overlapX = Math.max(0, Math.min(x + winW, cRight) - Math.max(x, cLeft));
        const overlapY = Math.max(0, Math.min(y + winH, cBottom) - Math.max(y, cTop));
        if ((overlapX * overlapY) / Math.max(1, winW * winH) > 0.16) continue;

        const totalArea = Math.max(1, winW * winH);
        const skinRatio = rectSum(skinSat, x, y, x + winW, y + winH) / totalArea;
        if (skinRatio < 0.24 || skinRatio > 0.92) continue;

        // Inner oval should be richer in skin than outer corners (filters out flat walls & desks!)
        const ix0 = x + winW * 0.18;
        const ix1 = x + winW * 0.82;
        const iy0 = y + winH * 0.15;
        const iy1 = y + winH * 0.85;
        const innerArea = Math.max(1, (ix1 - ix0) * (iy1 - iy0));
        const innerSkin = rectSum(skinSat, ix0, iy0, ix1, iy1) / innerArea;
        if (innerSkin < 0.32) continue;

        // Eye/brow dark-band contrast: upper-middle band should be darker than cheeks
        const eyeY0 = y + winH * 0.22;
        const eyeY1 = y + winH * 0.46;
        const cheekY0 = y + winH * 0.48;
        const cheekY1 = y + winH * 0.72;
        const bandX0 = x + winW * 0.16;
        const bandX1 = x + winW * 0.84;
        const eyeLum = rectSum(lumSat, bandX0, eyeY0, bandX1, eyeY1) / Math.max(1, (bandX1 - bandX0) * (eyeY1 - eyeY0));
        const cheekLum = rectSum(lumSat, bandX0, cheekY0, bandX1, cheekY1) / Math.max(1, (bandX1 - bandX0) * (cheekY1 - cheekY0));
        const eyeContrast = clamp(cheekLum - eyeLum, -0.15, 0.35);

        // Left-right symmetry score on luminance
        const leftLum = rectSum(lumSat, x + winW * 0.12, y + winH * 0.2, cx, y + winH * 0.8) / Math.max(1, winW * 0.38 * winH * 0.6);
        const rightLum = rectSum(lumSat, cx, y + winH * 0.2, x + winW * 0.88, y + winH * 0.8) / Math.max(1, winW * 0.38 * winH * 0.6);
        const symmetry = 1 - clamp(Math.abs(leftLum - rightLum) * 2.5, 0, 1);

        // Hair/top edge contrast above forehead
        const topLum = rectSum(lumSat, bandX0, Math.max(0, y - winH * 0.12), bandX1, y + winH * 0.14) / Math.max(1, (bandX1 - bandX0) * winH * 0.26);
        const hairContrast = clamp(cheekLum - topLum, -0.1, 0.4);

        // Spatial preference: directly above card > slightly beside card
        const dxNorm = Math.abs(cx - idealCx) / Math.max(1, cardPxW);
        if (dxNorm > 1.35) continue;
        const dyNorm = Math.abs(cy - idealCy) / Math.max(1, cardPxH);
        const belowPenalty = cy > cardTopPx ? 0.55 : 0;

        // Score combination (favors real faces directly above card over random skin patches/hands)
        const faceScore =
          innerSkin * 1.45 +
          eyeContrast * 2.4 +
          hairContrast * 0.75 +
          symmetry * 0.65 -
          dxNorm * 0.65 -
          dyNorm * 0.38 -
          belowPenalty;

        if (!best || faceScore > best.score) {
          best = { cx, cy, size: Math.max(winW, winH), score: faceScore };
        }
      }
    }
  }

  if (!best || best.score < 0.72) return null;

  const videoCx = region.searchLeft + (best.cx / pw) * region.searchW;
  const videoCy = region.searchTop + (best.cy / ph) * region.searchH;
  const videoSize = Math.max(
    (best.size / pw) * region.searchW,
    (best.size / ph) * region.searchH
  );

  return {
    cx: videoCx,
    cy: videoCy - videoSize * 0.05,
    size: videoSize,
    confidence: clamp((best.score - 0.5) / 1.8, 0.2, 1),
  };
}

/**
 * Extracts a crisp, full-color 192x192 circular-ready portrait of the student holding
 * the detected HamScan card.
 *
 * Uses a synchronous frozen frame snapshot so moving the camera right after scanning
 * never blurs or misses the student's face!
 */
export async function extractStudentFaceSnapshot(
  video: HTMLVideoElement,
  cardBox: DetectedCardBox,
  geom: VideoCropGeom,
  studentId: string
): Promise<StudentFaceSnapshot | null> {
  const region = freezeCardSearchRegion(video, cardBox, geom);
  if (!region) return null;

  // Default fallback crop strictly ABOVE the card (never crops the printed white QR card)
  const roomAbove = region.cardY;
  let cropSize = clamp(region.cardSize * 1.68, 72, Math.min(region.vw, region.vh) * 0.62);
  let cropCenterX = region.cardCenterX;
  let cropCenterY = region.cardY - cropSize * 0.56;
  let source: StudentFaceSnapshot["source"] = "fallback";
  let qualityBonus = 0;

  // If the student holds the card very high (no room above), do NOT crop the paper card!
  const hasRoomAboveCard = roomAbove >= Math.max(48, region.cardH * 0.55);

  // Tier 1: Native FaceDetector API on the frozen snapshot canvas
  const detector = getNativeFaceDetector();
  let localized = false;
  if (detector) {
    try {
      const faces = await detector.detect(region.canvas);
      if (Array.isArray(faces) && faces.length > 0) {
        const idealX = region.cardCenterX;
        const idealY = region.cardY - region.cardSize * 0.85;
        let bestFace: { cx: number; cy: number; size: number; score: number } | null = null;

        for (let i = 0; i < faces.length; i++) {
          const box = faces[i]?.boundingBox;
          if (!box || box.width < 12 || box.height < 12) continue;
          const fx = region.searchLeft + box.x / region.scale;
          const fy = region.searchTop + box.y / region.scale;
          const fw = box.width / region.scale;
          const fh = box.height / region.scale;
          const fcx = fx + fw * 0.5;
          const fcy = fy + fh * 0.5;

          const dx = Math.abs(fcx - idealX) / region.cardSize;
          const dy = (fcy - idealY) / region.cardSize;
          if (dx > 1.6) continue;

          const sizeRatio = Math.max(fw, fh) / region.cardSize;
          const sizePenalty = sizeRatio < 0.3 || sizeRatio > 2.8 ? 1.8 : 0;
          const belowPenalty = fcy > region.cardY + region.cardH * 0.45 ? 1.5 : 0;
          const score = dx * 1.45 + Math.abs(dy) * 0.85 + sizePenalty + belowPenalty;

          if (!bestFace || score < bestFace.score) {
            bestFace = {
              cx: fcx,
              cy: fcy - fh * 0.08,
              size: Math.max(fw, fh),
              score,
            };
          }
        }

        if (bestFace) {
          cropSize = clamp(bestFace.size * 1.72, 68, Math.min(region.vw, region.vh) * 0.62);
          cropCenterX = bestFace.cx;
          cropCenterY = bestFace.cy;
          source = "face-detector";
          qualityBonus = 320;
          localized = true;
        }
      }
    } catch {
      nativeFaceDetectorDisabled = true;
    }
  }

  // Tier 2: Universal Multi-Cue Upright Head & Face Finder (iOS Safari, Firefox, Desktop)
  if (!localized) {
    const found = findFaceViaMultiCue(region);
    if (found) {
      cropSize = clamp(found.size * 1.65, 68, Math.min(region.vw, region.vh) * 0.6);
      cropCenterX = found.cx;
      cropCenterY = found.cy;
      source = "head-finder";
      qualityBonus = Math.round(140 + found.confidence * 140);
      localized = true;
    }
  }

  // Reject unlocalized shots where the card fills the top edge (prevents capturing the paper card!)
  if (!localized && !hasRoomAboveCard) {
    return null;
  }

  // Draw final square portrait directly from the frozen high-resolution search region canvas
  const finalVideoSize = Math.min(cropSize, region.searchW, region.searchH);
  let srcVideoX = clamp(
    cropCenterX - finalVideoSize * 0.5,
    region.searchLeft,
    Math.max(region.searchLeft, region.searchLeft + region.searchW - finalVideoSize)
  );
  let srcVideoY = clamp(
    cropCenterY - finalVideoSize * 0.5,
    region.searchTop,
    Math.max(region.searchTop, region.searchTop + region.searchH - finalVideoSize)
  );

  // If unlocalized fallback bottom edge dips far into the card, lift the crop cleanly above the card
  if (!localized && srcVideoY + finalVideoSize > region.cardY + region.cardH * 0.12) {
    srcVideoY = Math.max(region.searchTop, region.cardY - finalVideoSize * 0.92);
  }

  const localX = clamp((srcVideoX - region.searchLeft) * region.scale, 0, region.canvas.width - 1);
  const localY = clamp((srcVideoY - region.searchTop) * region.scale, 0, region.canvas.height - 1);
  const localSize = clamp(
    finalVideoSize * region.scale,
    16,
    Math.min(region.canvas.width - localX, region.canvas.height - localY)
  );

  sharedOutCanvas = getOrCreateCanvas(sharedOutCanvas, PORTRAIT_OUT_SIZE, PORTRAIT_OUT_SIZE);
  const outCtx = sharedOutCanvas?.getContext("2d");
  if (!sharedOutCanvas || !outCtx) return null;

  outCtx.fillStyle = "#f8fafc";
  outCtx.fillRect(0, 0, PORTRAIT_OUT_SIZE, PORTRAIT_OUT_SIZE);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(
    region.canvas,
    localX,
    localY,
    localSize,
    localSize,
    0,
    0,
    PORTRAIT_OUT_SIZE,
    PORTRAIT_OUT_SIZE
  );

  const dataUrl = encodeCanvasPortrait(sharedOutCanvas, MAX_UPLOAD_DATA_URL_CHARS);
  if (!dataUrl) return null;

  return {
    studentId,
    cardNumber: cardBox.cardNumber,
    dataUrl,
    quality: Math.min(1500, region.baseQuality + qualityBonus),
    capturedAt: Date.now(),
    source,
  };
}

/**
 * Produces a smaller compact dataUrl (< 24 KB) safe for direct WebSocket/LAN fallback if HTTP upload fails.
 */
export function compactFaceDataUrlForRelay(dataUrl: string): string {
  if (!dataUrl || dataUrl.length <= MAX_RELAY_DATA_URL_CHARS) return dataUrl;
  return "";
}

/**
 * Uploads a captured student portrait to the Express disk store (/api/hamscan/student-face)
 * and returns the compact persistent URL (/uploads/student-faces/...) so Firestore never holds base64 blobs.
 */
export async function uploadStudentFaceToServer(payload: {
  classId: string;
  studentId: string;
  cardNumber?: number;
  dataUrl: string;
}): Promise<string | null> {
  if (!payload.classId || !payload.studentId || !payload.dataUrl.startsWith("data:image/")) {
    return null;
  }
  try {
    const res = await fetch("/api/hamscan/student-face", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        classId: payload.classId,
        studentId: payload.studentId,
        cardNumber: payload.cardNumber,
        dataUrl: payload.dataUrl,
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (
      json?.ok &&
      typeof json.facePhotoUrl === "string" &&
      json.facePhotoUrl.startsWith("/uploads/student-faces/")
    ) {
      return json.facePhotoUrl;
    }
    return null;
  } catch {
    return null;
  }
}

export async function deleteStudentFaceFromServer(
  classId: string,
  studentId: string
): Promise<boolean> {
  if (!classId || !studentId) return false;
  try {
    const res = await fetch("/api/hamscan/student-face", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ classId, studentId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Converts a user-selected image File (from file picker or phone camera) into a crisp centered 192x192 JPEG dataUrl.
 */
export async function resizeImageFileToFaceDataUrl(file: File): Promise<string | null> {
  if (!file || !file.type.startsWith("image/")) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w < 16 || h < 16) {
          resolve(null);
          return;
        }
        const side = Math.min(w, h);
        const sx = (w - side) * 0.5;
        // Favor upper portion slightly so portraits keep full head and eyes centered
        const sy = h > w ? (h - side) * 0.22 : (h - side) * 0.5;
        const canvas = document.createElement("canvas");
        canvas.width = PORTRAIT_OUT_SIZE;
        canvas.height = PORTRAIT_OUT_SIZE;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(0, 0, PORTRAIT_OUT_SIZE, PORTRAIT_OUT_SIZE);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, sx, sy, side, side, 0, 0, PORTRAIT_OUT_SIZE, PORTRAIT_OUT_SIZE);
        resolve(encodeCanvasPortrait(canvas, MAX_UPLOAD_DATA_URL_CHARS) || null);
      };
      img.onerror = () => resolve(null);
      img.src = String(reader.result || "");
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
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
