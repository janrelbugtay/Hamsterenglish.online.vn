// ============================================================================
// TREASURE GO GIFT HUNT — 6DoF WORLD TRACKING, AR ANCHORING & GIMBAL ENGINE
// Gimbal-lock-free quaternion SLERP + Gravity-aligned roll stabilization +
// 2-Stage Coarse-to-Fine Optical-Flow VIO (gyro-compensated 6DoF translation)
// ============================================================================

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const DEFAULT_FLOOR_HEIGHT_M = -0.92;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export type ArTrackingMode = 'webxr' | 'vio-6dof' | 'visual-flow' | 'manual';

export interface WorldARAnchor {
  id: string;
  presentId: string;
  position: Vec3;
  floorNormal: Vec3;
  floorHeight: number;
  spawnedAt: number;
  source: 'webxr-hit' | 'floor-plane';
}

export interface EffectiveCameraFov {
  tanHalfH: number;
  tanHalfV: number;
  hFovDeg: number;
  vFovDeg: number;
}

export interface ARAnchorProjection {
  screenX: number;
  screenY: number;
  leftPct: number;
  topPct: number;
  perspectiveScale: number;
  gravityRollDeg: number;
  shadowSquashY: number;
  elevationDeg: number;
  distanceMeters: number;
  inView: boolean;
  edgeSide: 'left' | 'right' | 'top' | 'bottom' | null;
  edgeX: number;
  edgeY: number;
  arrowAngleDeg: number;
  directionCue: string;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function hashStringToUnit(seed: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// ============================================================================
// GIMBAL-LOCK-FREE QUATERNION & VECTOR MATH
// ============================================================================
export function quatIdentity(): Quat {
  return { x: 0, y: 0, z: 0, w: 1 };
}

export function quatNormalize(q: Quat): Quat {
  const len = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / len, y: q.y / len, z: q.z / len, w: q.w / len };
}

export function quatConjugate(q: Quat): Quat {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  return {
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  };
}

export function quatDot(a: Quat, b: Quat): number {
  return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

export function quatAngleRad(a: Quat, b: Quat): number {
  const d = clamp(Math.abs(quatDot(a, b)), 0, 1);
  return 2 * Math.acos(d);
}

/**
 * True Spherical Linear Interpolation (SLERP) with hemisphere sign continuity.
 * Prevents angular speed distortion and quaternion sign-flip jumps.
 */
export function quatSlerp(a: Quat, b: Quat, t: number): Quat {
  let dot = quatDot(a, b);
  let bx = b.x;
  let by = b.y;
  let bz = b.z;
  let bw = b.w;

  if (dot < 0) {
    dot = -dot;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }

  if (dot > 0.9995) {
    return quatNormalize({
      x: a.x + (bx - a.x) * t,
      y: a.y + (by - a.y) * t,
      z: a.z + (bz - a.z) * t,
      w: a.w + (bw - a.w) * t,
    });
  }

  const theta0 = Math.acos(clamp(dot, -1, 1));
  const sinTheta0 = Math.sin(theta0);
  const theta = theta0 * t;
  const sinTheta = Math.sin(theta);

  const s0 = Math.cos(theta) - (dot * sinTheta) / sinTheta0;
  const s1 = sinTheta / sinTheta0;

  return quatNormalize({
    x: a.x * s0 + bx * s1,
    y: a.y * s0 + by * s1,
    z: a.z * s0 + bz * s1,
    w: a.w * s0 + bw * s1,
  });
}

/**
 * Velocity-aware adaptive SLERP:
 * - Tight smoothing when still (kills sensor hand jitter)
 * - Fast response when turning briskly (eliminates lag behind camera video)
 */
export function adaptiveQuatFilter(current: Quat, target: Quat): Quat {
  const angleDeg = quatAngleRad(current, target) * RAD2DEG;
  if (angleDeg < 0.14) return current;
  const t = clamp(0.18 + (angleDeg / 14) * 0.58, 0.2, 0.78);
  return quatSlerp(current, target, t);
}

export function quatFromAxisAngle(axis: Vec3, rad: number): Quat {
  const half = rad * 0.5;
  const s = Math.sin(half);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(half) };
}

/**
 * W3C Z-X'-Y'' DeviceOrientation Euler -> Y-up right-handed AR world camera quaternion.
 * Gimbal-lock free in quaternion space after conversion.
 */
export function deviceOrientationToCameraQuat(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenOrientDeg: number
): Quat {
  const z = alphaDeg * DEG2RAD;
  const x = betaDeg * DEG2RAD;
  const y = gammaDeg * DEG2RAD;

  const c1 = Math.cos(x * 0.5);
  const c2 = Math.cos(y * 0.5);
  const c3 = Math.cos(z * 0.5);
  const s1 = Math.sin(x * 0.5);
  const s2 = Math.sin(y * 0.5);
  const s3 = Math.sin(z * 0.5);

  // Intrinsic Z-X'-Y'' order: qZ * qX * qY
  const qZxy: Quat = {
    x: s1 * c2 * c3 - c1 * s2 * s3,
    y: c1 * s2 * c3 + s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  };

  // Earth Z-up -> AR world Y-up (-90deg around X)
  const qWorldAdjust: Quat = { x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
  // Screen orientation compensation around camera Z axis
  const qScreen = quatFromAxisAngle({ x: 0, y: 0, z: 1 }, -screenOrientDeg * DEG2RAD);

  return quatNormalize(quatMultiply(quatMultiply(qWorldAdjust, qZxy), qScreen));
}

/**
 * Incremental gyroscope rotationRate (deg/s in device frame) integration onto current camera quaternion.
 * Provides smooth, gimbal-lock-free frame-to-frame prediction even near steep floor angles.
 */
export function integrateGyroRotationRate(
  currentQuat: Quat,
  alphaDegPerSec: number,
  betaDegPerSec: number,
  gammaDegPerSec: number,
  dtSec: number,
  screenOrientDeg: number
): Quat {
  if (dtSec <= 0 || dtSec > 0.12) return currentQuat;
  // Convert device angular velocity into screen-aligned camera local frame
  const orientRad = screenOrientDeg * DEG2RAD;
  const cosO = Math.cos(orientRad);
  const sinO = Math.sin(orientRad);

  // Device beta = X (pitch), gamma = Y (yaw when upright), alpha = Z (roll)
  const wx = (betaDegPerSec * cosO - gammaDegPerSec * sinO) * DEG2RAD;
  const wy = (betaDegPerSec * sinO + gammaDegPerSec * cosO) * DEG2RAD;
  const wz = alphaDegPerSec * DEG2RAD;

  const mag = Math.hypot(wx, wy, wz);
  if (mag < 1e-4) return currentQuat;
  const angle = mag * dtSec;
  const dq = quatFromAxisAngle({ x: wx / mag, y: wy / mag, z: wz / mag }, angle);
  return quatNormalize(quatMultiply(currentQuat, dq));
}

export function yawPitchToCameraQuat(yawDeg: number, pitchDeg: number): Quat {
  const qYaw = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, yawDeg * DEG2RAD);
  const qPitch = quatFromAxisAngle({ x: 1, y: 0, z: 0 }, pitchDeg * DEG2RAD);
  return quatNormalize(quatMultiply(qYaw, qPitch));
}

export function rotateVecByQuat(v: Vec3, q: Quat): Vec3 {
  const ux = q.x;
  const uy = q.y;
  const uz = q.z;
  const s = q.w;
  const dotUV = ux * v.x + uy * v.y + uz * v.z;
  const dotUU = ux * ux + uy * uy + uz * uz;
  const cx = uy * v.z - uz * v.y;
  const cy = uz * v.x - ux * v.z;
  const cz = ux * v.y - uy * v.x;
  return {
    x: 2 * dotUV * ux + (s * s - dotUU) * v.x + 2 * s * cx,
    y: 2 * dotUV * uy + (s * s - dotUU) * v.y + 2 * s * cy,
    z: 2 * dotUV * uz + (s * s - dotUU) * v.z + 2 * s * cz,
  };
}

export function getCameraBasis(q: Quat): { right: Vec3; up: Vec3; forward: Vec3 } {
  return {
    right: rotateVecByQuat({ x: 1, y: 0, z: 0 }, q),
    up: rotateVecByQuat({ x: 0, y: 1, z: 0 }, q),
    forward: rotateVecByQuat({ x: 0, y: 0, z: -1 }, q),
  };
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Computes screen-space counter-rotation angle (degrees) so the present stays
 * upright relative to real-world gravity (+Y) when the player tilts/rolls the phone.
 * Smoothly attenuates near vertical nadir/zenith (looking straight down/up) to avoid gimbal spin.
 */
export function computeGravityAlignedRollDeg(basis: {
  right: Vec3;
  up: Vec3;
  forward: Vec3;
}): number {
  // World up = (0, 1, 0) projected into camera screen plane (right, up)
  const upInCamX = basis.right.y;
  const upInCamY = basis.up.y;
  const horizStrength = Math.hypot(upInCamX, upInCamY);

  // When looking nearly straight down or straight up, attenuate smoothly toward 0 to prevent spin
  if (horizStrength < 0.16) return 0;
  const fade = clamp((horizStrength - 0.16) / 0.25, 0, 1);

  // CSS rotate(+) rotates clockwise; if world-up leans right (+upInCamX), rotate clockwise (+) to align
  const rawRollDeg = Math.atan2(upInCamX, upInCamY) * RAD2DEG;
  return clamp(rawRollDeg * fade, -52, 52);
}

/**
 * Computes effective horizontal and vertical camera tan(FOV/2) matched to
 * the actual viewport aspect ratio AND <video> object-cover cropping.
 */
export function computeEffectiveCameraFov(
  stageW: number,
  stageH: number,
  videoW: number,
  videoH: number
): EffectiveCameraFov {
  const safeStageW = Math.max(1, stageW);
  const safeStageH = Math.max(1, stageH);
  const stageAspect = safeStageW / safeStageH;

  // Realistic smartphone/webcam wide-angle camera diagonal FOV ~68°
  // Compute sensor native FOV from video stream aspect if live, else viewport aspect
  const hasVideo = videoW >= 64 && videoH >= 64;
  const videoAspect = hasVideo ? videoW / videoH : stageAspect;

  const diagHalfRad = 34 * DEG2RAD;
  const tanDiag = Math.tan(diagHalfRad);
  const denom = Math.hypot(videoAspect, 1);
  const nativeTanHalfV = tanDiag / denom;
  const nativeTanHalfH = nativeTanHalfV * videoAspect;

  // Account for CSS object-cover cropping of the video stream inside stageW × stageH
  let effTanHalfH = nativeTanHalfH;
  let effTanHalfV = nativeTanHalfV;

  if (hasVideo) {
    if (stageAspect < videoAspect) {
      // Stage is narrower than video (e.g., portrait phone displaying 4:3/16:9 stream) -> horizontal crop
      effTanHalfH = nativeTanHalfV * stageAspect;
      effTanHalfV = nativeTanHalfV;
    } else {
      // Stage is wider than video -> vertical crop
      effTanHalfH = nativeTanHalfH;
      effTanHalfV = nativeTanHalfH / stageAspect;
    }
  } else {
    effTanHalfH = nativeTanHalfV * stageAspect;
    effTanHalfV = nativeTanHalfV;
  }

  return {
    tanHalfH: clamp(effTanHalfH, 0.28, 1.15),
    tanHalfV: clamp(effTanHalfV, 0.28, 1.15),
    hFovDeg: 2 * Math.atan(clamp(effTanHalfH, 0.28, 1.15)) * RAD2DEG,
    vFovDeg: 2 * Math.atan(clamp(effTanHalfV, 0.28, 1.15)) * RAD2DEG,
  };
}

/**
 * Extracts effective tanHalfH/tanHalfV directly from a WebXR 4×4 projection matrix.
 */
export function fovFromProjectionMatrix(projMatrix: Float32Array): EffectiveCameraFov {
  const m0 = Math.abs(projMatrix[0] || 1.73);
  const m5 = Math.abs(projMatrix[5] || 1.73);
  const tanHalfH = clamp(1 / m0, 0.25, 1.25);
  const tanHalfV = clamp(1 / m5, 0.25, 1.25);
  return {
    tanHalfH,
    tanHalfV,
    hFovDeg: 2 * Math.atan(tanHalfH) * RAD2DEG,
    vFovDeg: 2 * Math.atan(tanHalfV) * RAD2DEG,
  };
}

/**
 * Places a world-space AR Anchor on the room floor plane directly ahead of the camera.
 */
export function createFloorWorldAnchor(
  presentId: string,
  cameraPos: Vec3,
  cameraQuat: Quat,
  floorHeight = DEFAULT_FLOOR_HEIGHT_M,
  exactWorldPos?: Vec3 | null
): WorldARAnchor {
  if (exactWorldPos) {
    return {
      id: `anchor_${presentId}_${Date.now()}`,
      presentId,
      position: { ...exactWorldPos },
      floorNormal: { x: 0, y: 1, z: 0 },
      floorHeight: exactWorldPos.y,
      spawnedAt: Date.now(),
      source: 'webxr-hit',
    };
  }

  const basis = getCameraBasis(cameraQuat);
  let fx = basis.forward.x;
  let fz = basis.forward.z;
  const fLen = Math.hypot(fx, fz);
  if (fLen < 0.08) {
    // Camera looking nearly straight up/down -> derive horizontal forward from camera up/down vector
    fx = -basis.up.x;
    fz = -basis.up.z;
    const uLen = Math.hypot(fx, fz);
    if (uLen < 0.08) {
      fx = 0;
      fz = -1;
    } else {
      fx /= uLen;
      fz /= uLen;
    }
  } else {
    fx /= fLen;
    fz /= fLen;
  }

  const rx = -fz;
  const rz = fx;

  // Natural gentle spread (-9° to +9°) so newly generated presents appear cleanly ahead on the floor
  const hSpreadRad = (hashStringToUnit(presentId, 17) * 18 - 9) * DEG2RAD;
  const cosH = Math.cos(hSpreadRad);
  const sinH = Math.sin(hSpreadRad);
  const dirX = fx * cosH + rx * sinH;
  const dirZ = fz * cosH + rz * sinH;

  // Grounded floor distance (2.25m - 2.95m) so the present frames cleanly above the bottom HUD
  const spawnDistMeters = 2.25 + hashStringToUnit(presentId, 53) * 0.7;

  return {
    id: `anchor_${presentId}_${Date.now()}`,
    presentId,
    position: {
      x: cameraPos.x + dirX * spawnDistMeters,
      y: floorHeight,
      z: cameraPos.z + dirZ * spawnDistMeters,
    },
    floorNormal: { x: 0, y: 1, z: 0 },
    floorHeight,
    spawnedAt: Date.now(),
    source: 'floor-plane',
  };
}

/**
 * Projects a fixed 3D WorldARAnchor into live 2D screen coordinates + gimbal roll +
 * floor shadow foreshortening + off-screen directional edge arrow geometry.
 */
export function projectWorldAnchorToScreen(
  anchor: WorldARAnchor,
  cameraPos: Vec3,
  cameraQuat: Quat,
  fov: EffectiveCameraFov,
  stageW: number,
  stageH: number
): ARAnchorProjection {
  const basis = getCameraBasis(cameraQuat);
  const rel: Vec3 = {
    x: anchor.position.x - cameraPos.x,
    y: anchor.position.y - cameraPos.y,
    z: anchor.position.z - cameraPos.z,
  };

  const camX = dotVec3(rel, basis.right);
  const camY = dotVec3(rel, basis.up);
  const camZ = dotVec3(rel, basis.forward);

  const distMeters = Math.max(0.65, Math.hypot(rel.x, rel.y, rel.z));
  const horizDist = Math.max(0.2, Math.hypot(rel.x, rel.z));
  const elevationRad = Math.atan2(Math.abs(cameraPos.y - anchor.position.y), horizDist);
  const elevationDeg = elevationRad * RAD2DEG;
  // Floor contact shadow opens rounder when looking from steeply above, flattens near horizon
  const shadowSquashY = clamp(0.32 + Math.sin(elevationRad) * 0.62, 0.3, 0.94);

  const gravityRollDeg = computeGravityAlignedRollDeg(basis);
  const perspectiveScale = clamp(2.18 / distMeters, 0.42, 1.85);

  const halfW = stageW * 0.5;
  const halfH = stageH * 0.5;

  let ndcX: number;
  let ndcY: number;
  let inFront = camZ > 0.25;

  if (inFront) {
    ndcX = camX / (camZ * fov.tanHalfH);
    ndcY = camY / (camZ * fov.tanHalfV);
  } else {
    // Anchor is behind camera -> project onto outer screen boundary in the true turn direction
    const safeX = Math.abs(camX) < 0.05 && Math.abs(camY) < 0.05 ? 1 : camX;
    ndcX = safeX >= 0 ? 2.6 : -2.6;
    ndcY = clamp(camY / Math.max(0.4, Math.hypot(camX, camY)), -0.8, 0.8) * 1.4;
  }

  const leftPct = 50 + ndcX * 50;
  const topPct = 50 - ndcY * 50;
  const screenX = (leftPct / 100) * stageW;
  const screenY = (topPct / 100) * stageH;

  // Consider in-view while anchor core sits comfortably inside viewport bounds
  const inView =
    inFront &&
    camZ > 0.4 &&
    leftPct >= 4 &&
    leftPct <= 96 &&
    topPct >= 8 &&
    topPct <= 92;

  // Off-screen directional edge arrow calculation
  let edgeSide: ARAnchorProjection['edgeSide'] = null;
  let edgeX = halfW;
  let edgeY = halfH;
  let arrowAngleDeg = 0;
  let directionCue = '';

  if (!inView) {
    // Direction vector in screen space (x right, y down)
    const dirX = inFront ? ndcX : Math.abs(camX) < 0.08 ? 1 : camX;
    const dirY = inFront ? -ndcY : -camY * 0.55;
    const mag = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / mag;
    const uy = dirY / mag;

    arrowAngleDeg = Math.atan2(uy, ux) * RAD2DEG;

    const padX = 44;
    const padTop = 94;
    const padBottom = 148;
    const maxRx = Math.max(40, halfW - padX);
    const maxRyTop = Math.max(40, halfH - padTop);
    const maxRyBot = Math.max(40, halfH - padBottom);

    const tx = Math.abs(ux) > 1e-4 ? maxRx / Math.abs(ux) : Infinity;
    const ty =
      uy < -1e-4
        ? maxRyTop / Math.abs(uy)
        : uy > 1e-4
        ? maxRyBot / Math.abs(uy)
        : Infinity;
    const tEdge = Math.min(tx, ty);

    edgeX = clamp(halfW + ux * tEdge, padX, stageW - padX);
    edgeY = clamp(halfH + uy * tEdge, padTop, stageH - padBottom);

    if (tx <= ty) {
      edgeSide = ux < 0 ? 'left' : 'right';
      directionCue = !inFront
        ? ux < 0
          ? 'Turn left'
          : 'Turn right'
        : ux < 0
        ? 'Turn left'
        : 'Turn right';
    } else {
      edgeSide = uy < 0 ? 'top' : 'bottom';
      directionCue = uy < 0 ? 'Look up' : 'Look down';
    }
  }

  return {
    screenX,
    screenY,
    leftPct,
    topPct,
    perspectiveScale,
    gravityRollDeg,
    shadowSquashY,
    elevationDeg,
    distanceMeters: distMeters,
    inView,
    edgeSide,
    edgeX,
    edgeY,
    arrowAngleDeg,
    directionCue,
  };
}

// ============================================================================
// 2-STAGE COARSE-TO-FINE MULTI-SCALE OPTICAL-FLOW VISUAL TRACKER
// Supports fast pans (±20°/frame), sub-pixel precision, and gyro-subtracted 6DoF
// ============================================================================
export interface OpticalFlowMeasurement {
  valid: boolean;
  /** Median image displacement in fine-pyramid pixels (+X right, +Y down) */
  flowDxFine: number;
  flowDyFine: number;
  /** Normalized image displacement as fraction of frame width/height */
  normDx: number;
  normDy: number;
  /** Radial expansion (+) / contraction (-) in fine pixels for forward/backward 6DoF */
  radialExpandFine: number;
  radialCount: number;
  matchedPatches: number;
  fineWidth: number;
  fineHeight: number;
}

export class MultiScaleOpticalFlowTracker {
  private readonly fineW = 128;
  private readonly fineH = 96;
  private readonly coarseW = 64;
  private readonly coarseH = 48;

  private canvas: HTMLCanvasElement | null = null;
  private prevFine: Uint8Array | null = null;
  private prevCoarse: Uint8Array | null = null;

  public reset(): void {
    this.prevFine = null;
    this.prevCoarse = null;
  }

  public processVideoFrame(video: HTMLVideoElement | null): OpticalFlowMeasurement {
    const empty: OpticalFlowMeasurement = {
      valid: false,
      flowDxFine: 0,
      flowDyFine: 0,
      normDx: 0,
      normDy: 0,
      radialExpandFine: 0,
      radialCount: 0,
      matchedPatches: 0,
      fineWidth: this.fineW,
      fineHeight: this.fineH,
    };

    if (!video || video.readyState < 2 || video.videoWidth < 32) {
      this.reset();
      return empty;
    }

    if (!this.canvas && typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = this.fineW;
      c.height = this.fineH;
      this.canvas = c;
    }
    if (!this.canvas) return empty;

    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return empty;

    ctx.drawImage(video, 0, 0, this.fineW, this.fineH);
    const rgba = ctx.getImageData(0, 0, this.fineW, this.fineH).data;

    // Build fine (128×96) grayscale luma buffer
    const fineLen = this.fineW * this.fineH;
    const fine = new Uint8Array(fineLen);
    for (let i = 0, p = 0; i < fineLen; i++, p += 4) {
      fine[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
    }

    // Downsample 2×2 box filter -> coarse (64×48) pyramid
    const coarse = new Uint8Array(this.coarseW * this.coarseH);
    for (let y = 0; y < this.coarseH; y++) {
      const fy0 = y * 2 * this.fineW;
      const fy1 = fy0 + this.fineW;
      const cRow = y * this.coarseW;
      for (let x = 0; x < this.coarseW; x++) {
        const fx = x * 2;
        coarse[cRow + x] =
          (fine[fy0 + fx] + fine[fy0 + fx + 1] + fine[fy1 + fx] + fine[fy1 + fx + 1]) >> 2;
      }
    }

    const prevF = this.prevFine;
    const prevC = this.prevCoarse;
    this.prevFine = fine;
    this.prevCoarse = coarse;
    if (!prevF || !prevC) return empty;

    // ------------------------------------------------------------------------
    // STAGE 1: Coarse Pass (64×48, ±10px search -> handles fast ~20°/frame pans!)
    // ------------------------------------------------------------------------
    const coarseCols = [16, 26, 32, 38, 48];
    const coarseRows = [14, 24, 34];
    const cHalf = 2;
    const cSearch = 10;
    const cN = (cHalf * 2 + 1) * (cHalf * 2 + 1);

    const coarseDxs: number[] = [];
    const coarseDys: number[] = [];

    for (let r = 0; r < coarseRows.length; r++) {
      for (let c = 0; c < coarseCols.length; c++) {
        const cx = coarseCols[c];
        const cy = coarseRows[r];

        let sum = 0;
        let sumSq = 0;
        for (let py = -cHalf; py <= cHalf; py++) {
          const rowOff = (cy + py) * this.coarseW;
          for (let px = -cHalf; px <= cHalf; px++) {
            const v = prevC[rowOff + cx + px];
            sum += v;
            sumSq += v * v;
          }
        }
        const mean = sum / cN;
        if (sumSq / cN - mean * mean < 18) continue;

        let bestSad = Infinity;
        let bestDx = 0;
        let bestDy = 0;
        // 2px stride coarse sweep followed by 1px local refine for high speed
        for (let sy = -cSearch; sy <= cSearch; sy += 2) {
          for (let sx = -cSearch; sx <= cSearch; sx += 2) {
            let sad = 0;
            for (let py = -cHalf; py <= cHalf; py++) {
              const pRow = (cy + py) * this.coarseW + cx;
              const nRow = (cy + py + sy) * this.coarseW + cx + sx;
              for (let px = -cHalf; px <= cHalf; px++) {
                sad += Math.abs(prevC[pRow + px] - coarse[nRow + px]);
              }
            }
            if (sad < bestSad) {
              bestSad = sad;
              bestDx = sx;
              bestDy = sy;
            }
          }
        }
        // Refine ±1 around coarse winner
        const seedX = bestDx;
        const seedY = bestDy;
        for (let sy = Math.max(-cSearch, seedY - 1); sy <= Math.min(cSearch, seedY + 1); sy++) {
          for (let sx = Math.max(-cSearch, seedX - 1); sx <= Math.min(cSearch, seedX + 1); sx++) {
            let sad = 0;
            for (let py = -cHalf; py <= cHalf; py++) {
              const pRow = (cy + py) * this.coarseW + cx;
              const nRow = (cy + py + sy) * this.coarseW + cx + sx;
              for (let px = -cHalf; px <= cHalf; px++) {
                sad += Math.abs(prevC[pRow + px] - coarse[nRow + px]);
              }
            }
            if (sad < bestSad) {
              bestSad = sad;
              bestDx = sx;
              bestDy = sy;
            }
          }
        }

        if (bestSad / cN < 32) {
          coarseDxs.push(bestDx);
          coarseDys.push(bestDy);
        }
      }
    }

    let globalSeedX = 0;
    let globalSeedY = 0;
    if (coarseDxs.length >= 2) {
      coarseDxs.sort((a, b) => a - b);
      coarseDys.sort((a, b) => a - b);
      globalSeedX = coarseDxs[Math.floor(coarseDxs.length / 2)] * 2;
      globalSeedY = coarseDys[Math.floor(coarseDys.length / 2)] * 2;
    }

    // ------------------------------------------------------------------------
    // STAGE 2: Fine Pass (128×96) with Parabolic Sub-Pixel Refinement
    // ------------------------------------------------------------------------
    const fineCols = [24, 44, 64, 84, 104];
    const fineRows = [20, 36, 48, 60, 76];
    const fHalf = 3;
    const fSearch = 3;
    const fN = (fHalf * 2 + 1) * (fHalf * 2 + 1);

    const fineDxs: number[] = [];
    const fineDys: number[] = [];
    let radialSum = 0;
    let radialCount = 0;

    const computeFineSad = (cx: number, cy: number, sx: number, sy: number): number => {
      let sad = 0;
      for (let py = -fHalf; py <= fHalf; py++) {
        const pRow = (cy + py) * this.fineW + cx;
        const nRow = (cy + py + sy) * this.fineW + cx + sx;
        for (let px = -fHalf; px <= fHalf; px++) {
          sad += Math.abs(prevF[pRow + px] - fine[nRow + px]);
        }
      }
      return sad;
    };

    for (let r = 0; r < fineRows.length; r++) {
      for (let c = 0; c < fineCols.length; c++) {
        const cx = fineCols[c];
        const cy = fineRows[r];

        // Bounds check with global coarse seed
        const minTargetX = cx + globalSeedX - fSearch - fHalf;
        const maxTargetX = cx + globalSeedX + fSearch + fHalf;
        const minTargetY = cy + globalSeedY - fSearch - fHalf;
        const maxTargetY = cy + globalSeedY + fSearch + fHalf;
        if (
          minTargetX < 1 ||
          maxTargetX >= this.fineW - 1 ||
          minTargetY < 1 ||
          maxTargetY >= this.fineH - 1
        ) {
          continue;
        }

        // Low-threshold texture check (works even on subtly textured classroom floors/walls)
        let sum = 0;
        let sumSq = 0;
        for (let py = -fHalf; py <= fHalf; py++) {
          const rowOff = (cy + py) * this.fineW;
          for (let px = -fHalf; px <= fHalf; px++) {
            const v = prevF[rowOff + cx + px];
            sum += v;
            sumSq += v * v;
          }
        }
        const mean = sum / fN;
        if (sumSq / fN - mean * mean < 20) continue;

        let bestSad = Infinity;
        let bestSx = globalSeedX;
        let bestSy = globalSeedY;

        for (let dy = -fSearch; dy <= fSearch; dy++) {
          const sy = globalSeedY + dy;
          for (let dx = -fSearch; dx <= fSearch; dx++) {
            const sx = globalSeedX + dx;
            const sad = computeFineSad(cx, cy, sx, sy);
            if (sad < bestSad) {
              bestSad = sad;
              bestSx = sx;
              bestSy = sy;
            }
          }
        }

        if (bestSad / fN < 28) {
          // 1D Parabolic sub-pixel interpolation around integer minimum
          let subX = 0;
          let subY = 0;
          if (
            cx + bestSx - 1 - fHalf >= 0 &&
            cx + bestSx + 1 + fHalf < this.fineW
          ) {
            const sadL = computeFineSad(cx, cy, bestSx - 1, bestSy);
            const sadR = computeFineSad(cx, cy, bestSx + 1, bestSy);
            const denomX = sadL - 2 * bestSad + sadR;
            if (denomX > 1) {
              subX = clamp((0.5 * (sadL - sadR)) / denomX, -0.5, 0.5);
            }
          }
          if (
            cy + bestSy - 1 - fHalf >= 0 &&
            cy + bestSy + 1 + fHalf < this.fineH
          ) {
            const sadU = computeFineSad(cx, cy, bestSx, bestSy - 1);
            const sadD = computeFineSad(cx, cy, bestSx, bestSy + 1);
            const denomY = sadU - 2 * bestSad + sadD;
            if (denomY > 1) {
              subY = clamp((0.5 * (sadU - sadD)) / denomY, -0.5, 0.5);
            }
          }

          const refinedDx = bestSx + subX;
          const refinedDy = bestSy + subY;
          fineDxs.push(refinedDx);
          fineDys.push(refinedDy);

          const rx = cx - this.fineW * 0.5;
          const ry = cy - this.fineH * 0.5;
          const rLen = Math.hypot(rx, ry);
          if (rLen > 16) {
            radialSum += (refinedDx * rx + refinedDy * ry) / rLen;
            radialCount++;
          }
        }
      }
    }

    if (fineDxs.length < 3) {
      return empty;
    }

    fineDxs.sort((a, b) => a - b);
    fineDys.sort((a, b) => a - b);
    const medDx = fineDxs[Math.floor(fineDxs.length / 2)];
    const medDy = fineDys[Math.floor(fineDys.length / 2)];

    return {
      valid: true,
      flowDxFine: medDx,
      flowDyFine: medDy,
      normDx: medDx / this.fineW,
      normDy: medDy / this.fineH,
      radialExpandFine: radialCount > 0 ? radialSum / radialCount : 0,
      radialCount,
      matchedPatches: fineDxs.length,
      fineWidth: this.fineW,
      fineHeight: this.fineH,
    };
  }
}

/**
 * Predicts expected pure-rotation image displacement (in fine-pyramid pixels)
 * caused by rotating from prevQuat -> currQuat.
 * Subtracting this from measured optical flow isolates pure 3D translational parallax!
 */
export function predictRotationalFlowPixels(
  prevQuat: Quat,
  currQuat: Quat,
  fov: EffectiveCameraFov,
  fineW: number,
  fineH: number
): { rotDxFine: number; rotDyFine: number } {
  // World ray that was at center of previous camera frame
  const prevBasis = getCameraBasis(prevQuat);
  const currBasis = getCameraBasis(currQuat);

  const camX = dotVec3(prevBasis.forward, currBasis.right);
  const camY = dotVec3(prevBasis.forward, currBasis.up);
  const camZ = dotVec3(prevBasis.forward, currBasis.forward);

  if (camZ <= 0.2) {
    return { rotDxFine: 0, rotDyFine: 0 };
  }

  // Where that previous center ray lands in current normalized device coordinates
  const ndcX = camX / (camZ * fov.tanHalfH);
  const ndcY = camY / (camZ * fov.tanHalfV);

  // Image X goes right (+ndcX), Image Y goes down (-ndcY)
  return {
    rotDxFine: ndcX * (fineW * 0.5),
    rotDyFine: -ndcY * (fineH * 0.5),
  };
}
