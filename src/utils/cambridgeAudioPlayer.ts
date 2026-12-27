export type CambridgeCourseType = 'flyers' | 'ket' | 'pet' | 'ielts';
export type CambridgeAccentMode = 'auto' | 'uk' | 'au';

export interface CambridgeClipRequest {
  text: string;
  course?: CambridgeCourseType;
  section?: string;
  topic?: string;
  clipId?: string;
  accent?: CambridgeAccentMode;
}

export interface CambridgeVoiceInfo {
  voice: string;
  accentLabel: string;
  speakerLabel: string;
}

interface CachedClientClip {
  objectUrl: string;
  voiceInfo: CambridgeVoiceInfo;
}

const MAX_CLIENT_CACHE = 120;
const clientClipCache = new Map<string, CachedClientClip>();
const inFlightFetches = new Map<string, Promise<CachedClientClip>>();

let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;
let activePlayToken = 0;

export function inferCambridgeCourse(
  deckTitle?: string,
  section?: string,
  clipId?: string
): CambridgeCourseType {
  const combined = `${deckTitle || ''} ${section || ''} ${clipId || ''}`.toLowerCase();
  if (combined.includes('flyers')) return 'flyers';
  if (/\bket\b|a2 key/.test(combined)) return 'ket';
  if (/\bpet\b|b1 preliminary/.test(combined)) return 'pet';
  return 'ielts';
}

function makeCacheKey(req: CambridgeClipRequest): string {
  const course = req.course || inferCambridgeCourse('', req.section, req.clipId);
  const accent = req.accent || 'auto';
  return `${course}|${accent}|${(req.section || '').toLowerCase()}|${req.clipId || ''}|${req.text.trim()}`;
}

function storeClientClip(key: string, entry: CachedClientClip) {
  if (clientClipCache.has(key)) {
    clientClipCache.delete(key);
  }
  clientClipCache.set(key, entry);
  while (clientClipCache.size > MAX_CLIENT_CACHE) {
    const oldestKey = clientClipCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = clientClipCache.get(oldestKey);
    if (oldest) {
      try {
        URL.revokeObjectURL(oldest.objectUrl);
      } catch {}
    }
    clientClipCache.delete(oldestKey);
  }
}

async function fetchCambridgeAudioClip(
  req: CambridgeClipRequest,
  signal?: AbortSignal
): Promise<CachedClientClip> {
  const text = req.text.trim();
  if (!text) {
    throw new Error('No listening script available for this clip.');
  }
  const key = makeCacheKey(req);
  const existing = clientClipCache.get(key);
  if (existing) {
    storeClientClip(key, existing);
    return existing;
  }

  let pending = inFlightFetches.get(key);
  if (!pending) {
    const course = req.course || inferCambridgeCourse('', req.section, req.clipId);
    pending = (async () => {
      const resp = await fetch('/api/listen-up/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          course,
          section: req.section || '',
          topic: req.topic || '',
          clipId: req.clipId || '',
          accent: req.accent || 'auto',
        }),
      });

      if (!resp.ok) {
        let errMsg = 'Unable to load Cambridge studio voice.';
        try {
          const payload = await resp.json();
          if (payload?.error) errMsg = String(payload.error);
        } catch {}
        throw new Error(errMsg);
      }

      const blob = await resp.blob();
      if (!blob || blob.size < 64) {
        throw new Error('Received empty audio from Cambridge voice studio.');
      }

      const objectUrl = URL.createObjectURL(blob);
      const voiceInfo: CambridgeVoiceInfo = {
        voice: resp.headers.get('X-Cambridge-Voice') || 'Cambridge',
        accentLabel: resp.headers.get('X-Cambridge-Accent') || 'British RP',
        speakerLabel: resp.headers.get('X-Cambridge-Speaker') || 'Cambridge Studio Speaker',
      };
      const entry: CachedClientClip = { objectUrl, voiceInfo };
      storeClientClip(key, entry);
      return entry;
    })();

    inFlightFetches.set(key, pending);
    pending.finally(() => {
      inFlightFetches.delete(key);
    });
  }

  if (!signal) {
    return pending;
  }

  return new Promise<CachedClientClip>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    pending!
      .then((res) => {
        signal.removeEventListener('abort', onAbort);
        resolve(res);
      })
      .catch((err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      });
  });
}

export function isCambridgeClipCached(req: CambridgeClipRequest): boolean {
  if (!req.text?.trim()) return false;
  return clientClipCache.has(makeCacheKey(req));
}

export function prefetchCambridgeClip(req: CambridgeClipRequest): void {
  if (typeof window === 'undefined' || !req.text?.trim()) return;
  if (isCambridgeClipCached(req)) return;
  void fetchCambridgeAudioClip(req).catch(() => {
    // Silent background prefetch — errors will only surface if user plays the clip
  });
}

export function stopCambridgePlayback(): void {
  activePlayToken += 1;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {}
    activeAbortController = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.ontimeupdate = null;
      activeAudioEl.onloadedmetadata = null;
    } catch {}
    activeAudioEl = null;
  }
}

export function updateCambridgePlaybackRate(speed: 0.75 | 1 | 1.25): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.playbackRate = speed;
    } catch {}
  }
}

export interface PlayCambridgeCallbacks {
  speed?: 0.75 | 1 | 1.25;
  onLoading?: (loading: boolean) => void;
  onStart?: (info: { durationSec: number; voiceInfo: CambridgeVoiceInfo }) => void;
  onProgress?: (elapsedSec: number, durationSec: number) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export async function playCambridgeClip(
  req: CambridgeClipRequest,
  callbacks: PlayCambridgeCallbacks = {}
): Promise<void> {
  if (typeof window === 'undefined' || !req.text?.trim()) return;

  stopCambridgePlayback();
  const token = activePlayToken;
  const controller = new AbortController();
  activeAbortController = controller;

  const rate = callbacks.speed ?? 1;
  const alreadyCached = isCambridgeClipCached(req);
  if (!alreadyCached) {
    callbacks.onLoading?.(true);
  }

  try {
    const clip = await fetchCambridgeAudioClip(req, controller.signal);
    if (token !== activePlayToken) return;

    callbacks.onLoading?.(false);

    const audio = new Audio(clip.objectUrl);
    audio.preload = 'auto';
    audio.playbackRate = rate;
    // Preserve natural pitch when teachers slow down to 0.75x or speed up to 1.25x
    (audio as any).preservesPitch = true;
    (audio as any).webkitPreservesPitch = true;
    activeAudioEl = audio;

    let rafId: number | null = null;
    const stopRaf = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      if (token !== activePlayToken || activeAudioEl !== audio) {
        stopRaf();
        return;
      }
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 4.5;
      callbacks.onProgress?.(Math.min(dur, audio.currentTime || 0), dur);
      if (!audio.paused && !audio.ended) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    audio.onloadedmetadata = () => {
      if (token !== activePlayToken) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 4.5;
      callbacks.onStart?.({ durationSec: dur, voiceInfo: clip.voiceInfo });
    };

    audio.onended = () => {
      stopRaf();
      if (token !== activePlayToken) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 4.5;
      callbacks.onProgress?.(dur, dur);
      if (activeAudioEl === audio) activeAudioEl = null;
      callbacks.onEnd?.();
    };

    audio.onerror = () => {
      stopRaf();
      if (token !== activePlayToken) return;
      if (activeAudioEl === audio) activeAudioEl = null;
      callbacks.onError?.('Audio playback failed. Please try playing the clip again.');
    };

    await audio.play();
    if (token !== activePlayToken) {
      audio.pause();
      return;
    }

    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 4.5;
    callbacks.onStart?.({ durationSec: dur, voiceInfo: clip.voiceInfo });
    rafId = window.requestAnimationFrame(tick);
  } catch (err: any) {
    callbacks.onLoading?.(false);
    if (token !== activePlayToken) return;
    if (err?.name === 'AbortError') return;
    callbacks.onError?.(err?.message || 'Unable to play Cambridge studio voice right now.');
  }
}
