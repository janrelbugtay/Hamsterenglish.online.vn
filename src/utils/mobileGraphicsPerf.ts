// Automatic Mobile Graphics Adaptation & Active Match Session Shield
// Adapts 3D quality silently to every phone's GPU, memory, and live FPS with zero extra UI controls,
// and protects active Hamster Combat multiplayer sessions against mobile tab reloads / auth hiccups.

export type MobilePerfTier = 'high_3d' | 'balanced_3d' | 'lite_3d' | 'fallback_2d';

export interface GraphicsPerfProfile {
  tier: MobilePerfTier;
  isMobile: boolean;
  isSoftwareGl: boolean;
  pixelRatioCap: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  maxAnisotropy: number;
  envMapEnabled: boolean;
  vfxDensity: number; // 1.0 = full, 0.5 = medium, 0.2 = minimal, 0 = 2D fallback
  maxSquadPerSide: number;
  maxLiveWebGLContexts: number;
  preloadAllModels: boolean;
  maxCachedModels: number;
  use2DArena: boolean;
}

const PERF_TIER_SESSION_KEY = 'hamster_combat_auto_perf_tier_v1';
const ACTIVE_SUMO_SESSION_KEY = 'sumo_active_student_session_v1';
const ACTIVE_SUMO_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

interface HardwareProbe {
  isMobile: boolean;
  isSoftwareGl: boolean;
  hasWebGL: boolean;
  isLowEndMobileGpu: boolean;
  isUltraLowDevice: boolean;
  prefersReducedMotion: boolean;
  gpuRenderer: string;
}

let cachedProbe: HardwareProbe | null = null;
let currentTier: MobilePerfTier | null = null;
let lastStepDownAt = 0;
let consecutiveLowFpsWindows = 0;
let windowFrameCount = 0;
let windowElapsedMs = 0;
let ignoreFramesUntilMs = 0;
let webglContextLossCount = 0;

const perfListeners = new Set<(profile: GraphicsPerfProfile) => void>();

export function detectIsMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const uaMobile =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet/i.test(ua) ||
    (navigator.platform === 'MacIntel' &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 1);
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const smallViewport = Math.min(window.innerWidth || 1024, window.innerHeight || 1024) <= 900;
  return uaMobile || (coarsePointer && smallViewport);
}

function runHardwareProbe(): HardwareProbe {
  if (cachedProbe) return cachedProbe;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedProbe = {
      isMobile: false,
      isSoftwareGl: false,
      hasWebGL: true,
      isLowEndMobileGpu: false,
      isUltraLowDevice: false,
      prefersReducedMotion: false,
      gpuRenderer: '',
    };
    return cachedProbe;
  }

  const isMobile = detectIsMobileDevice();
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let hasWebGL = false;
  let isSoftwareGl = false;
  let gpuRenderer = '';

  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      hasWebGL = true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpuRenderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRenderer);
    } else {
      hasWebGL = false;
      isSoftwareGl = true;
    }
  } catch {
    hasWebGL = false;
    isSoftwareGl = true;
  }

  const deviceMemory = Number((navigator as any).deviceMemory || 0);
  const cpuCores = Number(navigator.hardwareConcurrency || 0);

  const isAncientGpu =
    /Mali-400|Mali-450|Mali-T6|Mali-T720|Adreno\s*\(TM\)\s*3\d\d|PowerVR\s*SGX|VideoCore/i.test(
      gpuRenderer
    );
  const isLowEndMobileGpu =
    isMobile &&
    (isAncientGpu ||
      /Mali-T[78]\d\d|Mali-G31|Mali-G51|Mali-G52|Mali-G57|Adreno\s*\(TM\)\s*[45]\d\d|Adreno\s*\(TM\)\s*61\d|PowerVR\s*GE8|IMG\s*BXM|Vivante/i.test(
        gpuRenderer
      ) ||
      (deviceMemory > 0 && deviceMemory <= 3) ||
      (cpuCores > 0 && cpuCores <= 4));

  const isUltraLowDevice =
    !hasWebGL ||
    (isMobile &&
      (isAncientGpu ||
        isSoftwareGl ||
        (deviceMemory > 0 && deviceMemory <= 2 && cpuCores > 0 && cpuCores <= 4)));

  cachedProbe = {
    isMobile,
    isSoftwareGl,
    hasWebGL,
    isLowEndMobileGpu,
    isUltraLowDevice,
    prefersReducedMotion,
    gpuRenderer,
  };
  return cachedProbe;
}

function readPersistedTier(): MobilePerfTier | null {
  try {
    const raw = window.sessionStorage?.getItem(PERF_TIER_SESSION_KEY);
    if (
      raw === 'high_3d' ||
      raw === 'balanced_3d' ||
      raw === 'lite_3d' ||
      raw === 'fallback_2d'
    ) {
      return raw;
    }
  } catch {}
  return null;
}

function persistTier(tier: MobilePerfTier): void {
  try {
    window.sessionStorage?.setItem(PERF_TIER_SESSION_KEY, tier);
  } catch {}
}

function pickInitialTier(): MobilePerfTier {
  const probe = runHardwareProbe();
  if (!probe.hasWebGL) return 'fallback_2d';

  const saved = readPersistedTier();
  if (saved) {
    // Honor a previously stepped-down tier for this browser session so subsequent rounds start smooth
    return saved;
  }

  if (!probe.isMobile) {
    return 'high_3d';
  }
  if (probe.isUltraLowDevice) {
    return 'fallback_2d';
  }
  if (probe.isLowEndMobileGpu || probe.prefersReducedMotion) {
    return 'lite_3d';
  }
  // Start capable modern phones on balanced_3d (crisp 3D, zero costly 2048 shadow map overhead, instant 60 FPS boost)
  return 'balanced_3d';
}

export function buildProfileForTier(tier: MobilePerfTier): GraphicsPerfProfile {
  const probe = runHardwareProbe();
  const isMobile = probe.isMobile;
  const isSoftwareGl = probe.isSoftwareGl;

  if (tier === 'fallback_2d') {
    return {
      tier: 'fallback_2d',
      isMobile,
      isSoftwareGl,
      pixelRatioCap: 1,
      antialias: false,
      shadowsEnabled: false,
      shadowMapSize: 0,
      maxAnisotropy: 1,
      envMapEnabled: false,
      vfxDensity: 0,
      maxSquadPerSide: 1,
      maxLiveWebGLContexts: 0,
      preloadAllModels: false,
      maxCachedModels: 2,
      use2DArena: true,
    };
  }

  if (tier === 'lite_3d') {
    return {
      tier: 'lite_3d',
      isMobile,
      isSoftwareGl,
      pixelRatioCap: isMobile ? 0.85 : 1,
      antialias: false,
      shadowsEnabled: false,
      shadowMapSize: 0,
      maxAnisotropy: 1,
      envMapEnabled: false,
      vfxDensity: 0.2,
      maxSquadPerSide: 1,
      maxLiveWebGLContexts: isMobile ? 1 : 4,
      preloadAllModels: false,
      maxCachedModels: isMobile ? 3 : 8,
      use2DArena: false,
    };
  }

  if (tier === 'balanced_3d') {
    return {
      tier: 'balanced_3d',
      isMobile,
      isSoftwareGl,
      pixelRatioCap: isMobile ? 1.15 : isSoftwareGl ? 1 : 1.5,
      antialias: false, // Saves huge fill-rate & MSAA resolve cost on mobile tile GPUs while staying crisp
      shadowsEnabled: false, // Radial contact shadows ground fighters at zero double-draw cost
      shadowMapSize: 0,
      maxAnisotropy: isMobile ? 2 : 4,
      envMapEnabled: true,
      vfxDensity: isMobile ? 0.55 : 0.8,
      maxSquadPerSide: isMobile ? 2 : 4,
      maxLiveWebGLContexts: isMobile ? 1 : 6,
      preloadAllModels: false,
      maxCachedModels: isMobile ? 4 : 10,
      use2DArena: false,
    };
  }

  // high_3d (desktop / flagship)
  return {
    tier: 'high_3d',
    isMobile,
    isSoftwareGl,
    pixelRatioCap: isSoftwareGl ? 1 : isMobile ? 1.35 : 2,
    antialias: !isSoftwareGl && !isMobile,
    shadowsEnabled: !isSoftwareGl && !isMobile,
    shadowMapSize: isMobile ? 0 : 2048,
    maxAnisotropy: isMobile ? 4 : 8,
    envMapEnabled: true,
    vfxDensity: isMobile ? 0.75 : 1.0,
    maxSquadPerSide: isMobile ? 2 : 4,
    maxLiveWebGLContexts: isMobile ? 1 : 10,
    preloadAllModels: !isMobile,
    maxCachedModels: isMobile ? 4 : 16,
    use2DArena: false,
  };
}

export function getGraphicsPerfProfile(): GraphicsPerfProfile {
  if (!currentTier) {
    currentTier = pickInitialTier();
  }
  return buildProfileForTier(currentTier);
}

function notifyPerfListeners(): void {
  const profile = getGraphicsPerfProfile();
  perfListeners.forEach((cb) => {
    try {
      cb(profile);
    } catch {}
  });
}

export function subscribeGraphicsPerfProfile(
  listener: (profile: GraphicsPerfProfile) => void
): () => void {
  perfListeners.add(listener);
  return () => {
    perfListeners.delete(listener);
  };
}

/**
 * Pause FPS measurement briefly right after arena mount, tab wake, or model load
 * so transient warm-up frames never cause a false downgrade.
 */
export function pauseFpsSamplingFor(durationMs = 1800): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  ignoreFramesUntilMs = Math.max(ignoreFramesUntilMs, now + durationMs);
  windowFrameCount = 0;
  windowElapsedMs = 0;
}

function stepDownTier(reason: 'fps' | 'context_lost'): void {
  const now = Date.now();
  const active = currentTier || pickInitialTier();
  let next: MobilePerfTier = active;

  if (reason === 'context_lost') {
    webglContextLossCount += 1;
    // On mobile, context loss immediately moves to 2D fallback (or lite_3d -> fallback_2d) for rock-solid stability
    if (runHardwareProbe().isMobile || webglContextLossCount >= 2 || active === 'lite_3d') {
      next = 'fallback_2d';
    } else if (active === 'high_3d') {
      next = 'balanced_3d';
    } else if (active === 'balanced_3d') {
      next = 'lite_3d';
    }
  } else {
    // Cooldown prevents rapid double-stepping before the new tier settles
    if (now - lastStepDownAt < 3800) return;
    if (active === 'high_3d') next = 'balanced_3d';
    else if (active === 'balanced_3d') next = 'lite_3d';
    else if (active === 'lite_3d') next = 'fallback_2d';
  }

  if (next !== active) {
    currentTier = next;
    lastStepDownAt = now;
    consecutiveLowFpsWindows = 0;
    windowFrameCount = 0;
    windowElapsedMs = 0;
    pauseFpsSamplingFor(2200);
    persistTier(next);
    notifyPerfListeners();
  }
}

/**
 * Called once per rendered 3D frame (zero allocations) to automatically adapt graphics
 * when a phone's sustained FPS dips under load or thermal throttling.
 */
export function reportArenaFrameDeltaMs(dtMs: number): void {
  const probe = runHardwareProbe();
  // Never downgrade software-WebGL headless environments via FPS monitor (they pace frames intentionally)
  if (probe.isSoftwareGl) return;
  const active = currentTier || pickInitialTier();
  if (active === 'fallback_2d') return;
  if (typeof document !== 'undefined' && document.hidden) return;

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now < ignoreFramesUntilMs) return;

  // Ignore extreme single-frame stalls (>400ms from OS interruption / alert)
  if (dtMs <= 0 || dtMs > 400) return;

  windowFrameCount += 1;
  windowElapsedMs += dtMs;

  if (windowElapsedMs < 2000) return;

  const avgFps = (windowFrameCount * 1000) / Math.max(1, windowElapsedMs);
  windowFrameCount = 0;
  windowElapsedMs = 0;

  const threshold =
    active === 'high_3d'
      ? probe.isMobile
        ? 36
        : 24
      : active === 'balanced_3d'
        ? probe.isMobile
          ? 27
          : 20
        : probe.isMobile
          ? 20
          : 15;

  if (avgFps < threshold) {
    consecutiveLowFpsWindows += 1;
    // Require 2 consecutive low-FPS windows (4 seconds sustained struggle) before stepping down
    // unless FPS is severely stalled (< 13 FPS) where 1 window is enough
    if (consecutiveLowFpsWindows >= 2 || avgFps < 13) {
      stepDownTier('fps');
    }
  } else {
    consecutiveLowFpsWindows = 0;
  }
}

export function reportWebGLContextLost(): void {
  stepDownTier('context_lost');
}

// ============================================================================
// ACTIVE MATCH SESSION PERSISTENCE & AUTH SHIELD
// Prevents mobile browsers from kicking active Hamster Combat players to Login!
// ============================================================================
export interface ActiveSumoStudentSession {
  roomCode: string;
  studentId: string;
  studentName: string;
  studentCharacter: string;
  hostApiOrigin?: string;
  joinedAt: number;
  lastActiveAt: number;
}

let activeMatchAuthShieldCount = 0;

export function setActiveMatchAuthShield(active: boolean): void {
  if (active) {
    activeMatchAuthShieldCount += 1;
  } else {
    activeMatchAuthShieldCount = Math.max(0, activeMatchAuthShieldCount - 1);
  }
}

export function isActiveMatchAuthShieldActive(): boolean {
  if (activeMatchAuthShieldCount > 0) return true;
  const saved = readActiveSumoStudentSession();
  return Boolean(saved);
}

export function saveActiveSumoStudentSession(
  session: Omit<ActiveSumoStudentSession, 'lastActiveAt'>
): void {
  if (typeof window === 'undefined' || !session.roomCode) return;
  const payload: ActiveSumoStudentSession = {
    ...session,
    roomCode: session.roomCode.toUpperCase(),
    lastActiveAt: Date.now(),
  };
  const serialized = JSON.stringify(payload);
  try {
    window.localStorage?.setItem(ACTIVE_SUMO_SESSION_KEY, serialized);
  } catch {}
  try {
    window.sessionStorage?.setItem(ACTIVE_SUMO_SESSION_KEY, serialized);
  } catch {}
}

export function touchActiveSumoStudentSession(): void {
  const existing = readActiveSumoStudentSession();
  if (!existing) return;
  saveActiveSumoStudentSession(existing);
}

export function readActiveSumoStudentSession(): ActiveSumoStudentSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.sessionStorage?.getItem(ACTIVE_SUMO_SESSION_KEY) ||
      window.localStorage?.getItem(ACTIVE_SUMO_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveSumoStudentSession;
    if (
      !parsed ||
      typeof parsed.roomCode !== 'string' ||
      !parsed.roomCode.trim() ||
      typeof parsed.lastActiveAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.lastActiveAt > ACTIVE_SUMO_SESSION_TTL_MS) {
      clearActiveSumoStudentSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveSumoStudentSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(ACTIVE_SUMO_SESSION_KEY);
  } catch {}
  try {
    window.sessionStorage?.removeItem(ACTIVE_SUMO_SESSION_KEY);
  } catch {}
}
