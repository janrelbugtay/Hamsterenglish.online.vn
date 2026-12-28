// Shared Camera Zoom Engine (0.5x to 24x, Default 1x)
// Combines native hardware optical/sensor zoom (when supported by the device camera)
// with high-resolution centered digital crop zoom so distant classroom HamTag cards
// scan cleanly at up to 24x AND AR overlays align pixel-accurately at every zoom level.

export const MIN_CAMERA_ZOOM = 0.5;
export const MAX_CAMERA_ZOOM = 24;
export const DEFAULT_CAMERA_ZOOM = 1;
export const CAMERA_ZOOM_PRESETS = [0.5, 1, 2, 5, 10, 24] as const;

export interface HardwareZoomCaps {
  supported: boolean;
  min: number;
  max: number;
  step: number;
}

export interface ZoomSplit {
  hwZoom: number | null;
  digitalScale: number;
  wideFactor: number;
}

export interface ZoomViewportGeometry {
  cssScale: number;
  totalScale: number;
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
}

export function clampCameraZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return DEFAULT_CAMERA_ZOOM;
  const clamped = Math.max(MIN_CAMERA_ZOOM, Math.min(MAX_CAMERA_ZOOM, zoom));
  return Math.round(clamped * 100) / 100;
}

export function formatCameraZoom(zoom: number): string {
  const z = clampCameraZoom(zoom);
  if (z < 1) {
    return `${z.toFixed(1)}×`;
  }
  if (z >= 10) {
    return `${Math.round(z)}×`;
  }
  if (Math.abs(z - Math.round(z)) < 0.05) {
    return `${Math.round(z)}×`;
  }
  return `${z.toFixed(1)}×`;
}

// Logarithmic slider mapping (0..100) so fine control near 0.5x..3x feels just as natural as 5x..24x
export function zoomToSliderPos(zoom: number): number {
  const z = clampCameraZoom(zoom);
  const ratio = MAX_CAMERA_ZOOM / MIN_CAMERA_ZOOM;
  return Math.max(0, Math.min(100, (Math.log(z / MIN_CAMERA_ZOOM) / Math.log(ratio)) * 100));
}

export function sliderPosToZoom(pos: number): number {
  const p = Math.max(0, Math.min(100, pos));
  const ratio = MAX_CAMERA_ZOOM / MIN_CAMERA_ZOOM;
  return clampCameraZoom(MIN_CAMERA_ZOOM * Math.pow(ratio, p / 100));
}

export function readHardwareZoomCaps(stream: MediaStream | null): HardwareZoomCaps {
  const fallback: HardwareZoomCaps = { supported: false, min: 1, max: 1, step: 0.1 };
  if (!stream) return fallback;
  try {
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== "function") return fallback;
    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      zoom?: { min?: number; max?: number; step?: number };
    };
    if (
      caps?.zoom &&
      typeof caps.zoom.min === "number" &&
      typeof caps.zoom.max === "number" &&
      caps.zoom.max > caps.zoom.min
    ) {
      return {
        supported: true,
        min: caps.zoom.min,
        max: caps.zoom.max,
        step: typeof caps.zoom.step === "number" && caps.zoom.step > 0 ? caps.zoom.step : 0.1,
      };
    }
  } catch {
    // Some browsers throw when reading unsupported track capabilities
  }
  return fallback;
}

export function computeZoomSplit(targetZoom: number, hwCaps: HardwareZoomCaps): ZoomSplit {
  const z = clampCameraZoom(targetZoom);
  if (hwCaps.supported) {
    const clampedHw = Math.max(hwCaps.min, Math.min(hwCaps.max, z));
    if (z >= 1) {
      const effectiveHw = Math.max(1, clampedHw);
      return {
        hwZoom: clampedHw,
        digitalScale: Math.max(1, z / effectiveHw),
        wideFactor: 1,
      };
    }
    // User wants 0.5x .. 0.99x
    return {
      hwZoom: clampedHw,
      digitalScale: 1,
      wideFactor: clampedHw > z ? Math.max(0.5, z / clampedHw) : 1,
    };
  }

  if (z >= 1) {
    return { hwZoom: null, digitalScale: z, wideFactor: 1 };
  }
  return { hwZoom: null, digitalScale: 1, wideFactor: z };
}

export async function applyHardwareZoomConstraint(
  stream: MediaStream | null,
  hwZoom: number | null
): Promise<boolean> {
  if (!stream || hwZoom === null) return false;
  try {
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== "function") return false;
    await track.applyConstraints({
      advanced: [{ zoom: hwZoom } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function computeZoomViewportGeometry(
  vw: number,
  vh: number,
  viewW: number,
  viewH: number,
  digitalScale: number,
  wideFactor: number
): ZoomViewportGeometry {
  const safeVw = Math.max(1, vw);
  const safeVh = Math.max(1, vh);
  const safeViewW = Math.max(1, viewW);
  const safeViewH = Math.max(1, viewH);

  const containScale = Math.min(safeViewW / safeVw, safeViewH / safeVh);
  const coverScale = Math.max(safeViewW / safeVw, safeViewH / safeVh);

  let totalScale: number;
  if (wideFactor < 0.999) {
    const t = Math.max(0, Math.min(1, (wideFactor - 0.5) / 0.5));
    if (coverScale > containScale * 1.04) {
      // Smoothly reveal the full uncropped camera sensor from cover (1x) down to contain (0.5x)
      totalScale = containScale + (coverScale - containScale) * t;
    } else {
      // Same-aspect viewport (e.g. 16:9 webcam in 16:9 box): smoothly scale out to wide preview
      totalScale = containScale * (0.76 + 0.24 * t);
    }
  } else {
    totalScale = coverScale * Math.max(1, digitalScale);
  }

  const cssScale = totalScale / containScale;

  // Compute the exact centered video pixel region currently visible inside the viewport
  const rawVisW = safeViewW / totalScale;
  const rawVisH = safeViewH / totalScale;
  const srcW = Math.max(Math.min(64, safeVw), Math.min(safeVw, rawVisW));
  const srcH = Math.max(Math.min(64, safeVh), Math.min(safeVh, rawVisH));
  const srcX = Math.max(0, (safeVw - srcW) * 0.5);
  const srcY = Math.max(0, (safeVh - srcH) * 0.5);

  return {
    cssScale,
    totalScale,
    srcX,
    srcY,
    srcW,
    srcH,
  };
}

export function projectCanvasBoxToViewport(
  box: { x: number; y: number; width: number; height: number },
  vw: number,
  vh: number,
  viewW: number,
  viewH: number,
  geom: ZoomViewportGeometry
): { x: number; y: number; width: number; height: number } {
  const vx = geom.srcX + box.x * geom.srcW;
  const vy = geom.srcY + box.y * geom.srcH;
  const vBoxW = box.width * geom.srcW;
  const vBoxH = box.height * geom.srcH;

  const px = (vx - vw * 0.5) * geom.totalScale + viewW * 0.5;
  const py = (vy - vh * 0.5) * geom.totalScale + viewH * 0.5;
  const pw = vBoxW * geom.totalScale;
  const ph = vBoxH * geom.totalScale;

  return {
    x: Math.max(0.01, Math.min(0.92, px / Math.max(1, viewW))),
    y: Math.max(0.03, Math.min(0.88, py / Math.max(1, viewH))),
    width: Math.max(0.06, Math.min(0.96, pw / Math.max(1, viewW))),
    height: Math.max(0.06, Math.min(0.92, ph / Math.max(1, viewH))),
  };
}
