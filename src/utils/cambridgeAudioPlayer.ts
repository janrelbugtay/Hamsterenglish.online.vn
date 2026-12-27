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
let activeSpeechTimer: number | null = null;
let activeSpeechTick: number | null = null;
let ttsBackendPermanentOff = false;
let ttsCooldownUntil = 0;
let lastTtsFallbackMessage = '';

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {}
    });
  } catch {}
}

function isTtsBackendPaused(): boolean {
  return ttsBackendPermanentOff || Date.now() < ttsCooldownUntil;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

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
  if (isTtsBackendPaused()) {
    throw new Error('USE_BROWSER_FALLBACK');
  }

  let pending = inFlightFetches.get(key);
  if (!pending) {
    const course = req.course || inferCambridgeCourse('', req.section, req.clipId);
    pending = (async () => {
      try {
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

        const contentType = resp.headers.get('content-type') || '';
        if (resp.status === 404 || resp.status === 405 || (resp.ok && !contentType.includes('audio/'))) {
          ttsBackendPermanentOff = true;
          lastTtsFallbackMessage = 'Studio voice endpoint unavailable.';
          throw new Error('USE_BROWSER_FALLBACK');
        }

        if (!resp.ok) {
          let errMsg = 'Unable to load Cambridge studio voice.';
          let errCode = '';
          try {
            const payload = await resp.json();
            if (payload?.error) errMsg = String(payload.error);
            if (payload?.code) errCode = String(payload.code);
          } catch {}
          lastTtsFallbackMessage = errMsg;

          if (resp.status === 402 || errCode === 'CREDITS_DEPLETED') {
            ttsCooldownUntil = Date.now() + 10 * 60 * 1000;
          } else if (resp.status === 429 || errCode === 'RATE_LIMITED') {
            ttsCooldownUntil = Date.now() + 60 * 1000;
          } else if (resp.status === 401 || resp.status === 403 || resp.status === 503) {
            ttsCooldownUntil = Date.now() + 5 * 60 * 1000;
          } else if (resp.status >= 500) {
            ttsCooldownUntil = Date.now() + 30 * 1000;
          }

          throw new Error('USE_BROWSER_FALLBACK');
        }

        const blob = await resp.blob();
        if (!blob || blob.size < 64) {
          lastTtsFallbackMessage = 'Received empty audio from Cambridge voice studio.';
          throw new Error('USE_BROWSER_FALLBACK');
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
      } finally {
        inFlightFetches.delete(key);
      }
    })();

    inFlightFetches.set(key, pending);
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
  if (typeof window === 'undefined' || !req.text?.trim() || isTtsBackendPaused()) return;
  if (isCambridgeClipCached(req)) return;
  void fetchCambridgeAudioClip(req).catch(() => {
    // Silent background prefetch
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
  if (activeSpeechTimer !== null) {
    window.clearTimeout(activeSpeechTimer);
    activeSpeechTimer = null;
  }
  if (activeSpeechTick !== null) {
    window.clearInterval(activeSpeechTick);
    activeSpeechTick = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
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

function playWithBrowserBritishFallback(
  req: CambridgeClipRequest,
  rate: 0.75 | 1 | 1.25,
  token: number,
  callbacks: PlayCambridgeCallbacks
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    const cleanText = req.text.trim();
    const course = req.course || inferCambridgeCourse('', req.section, req.clipId);
    const seed = stableHash(`${course}:${req.clipId || cleanText}`);
    const utter = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices() || [];
    const preferAu =
      req.accent === 'au' ||
      (req.accent !== 'uk' &&
        course === 'ielts' &&
        (/\bdollars?\b/i.test(cleanText) || seed % 3 === 0));

    const qualityRegex =
      /Natural|Online|Google|Libby|Sonia|Ryan|Maisie|Daniel|Serena|Kate|Martha|Arthur|Karen|Natasha|William|Catherine/i;

    const auNatural = voices.filter((v) => /^en[-_]AU/i.test(v.lang) && qualityRegex.test(v.name));
    const auAll = voices.filter((v) => /^en[-_]AU/i.test(v.lang) || /Australian/i.test(v.name));
    const ukNatural = voices.filter((v) => /^en[-_]GB/i.test(v.lang) && qualityRegex.test(v.name));
    const ukAll = voices.filter((v) => /^en[-_]GB/i.test(v.lang) || /British|UK/i.test(v.name));
    const enAll = voices.filter((v) => /^en/i.test(v.lang));

    const pool = preferAu
      ? auNatural.length
        ? auNatural
        : auAll.length
          ? auAll
          : ukNatural.length
            ? ukNatural
            : ukAll.length
              ? ukAll
              : enAll
      : ukNatural.length
        ? ukNatural
        : ukAll.length
          ? ukAll
          : enAll;

    const pickedVoice = pool.length > 0 ? pool[seed % pool.length] : undefined;
    if (pickedVoice) utter.voice = pickedVoice;
    utter.lang = pickedVoice?.lang || (preferAu ? 'en-AU' : 'en-GB');

    const courseBasePace =
      course === 'flyers' ? 0.9 : course === 'ket' ? 0.94 : course === 'pet' ? 0.96 : 0.98;
    utter.rate = Math.max(0.7, Math.min(1.3, rate * courseBasePace));

    const wordCount = cleanText.split(/\s+/).filter(Boolean).length;
    const estDuration = Math.max(2.4, Math.min(8.5, wordCount * 0.42));
    const startedAt = Date.now();
    const isAuPicked = /^en[-_]AU/i.test(utter.lang);

    callbacks.onStart?.({
      durationSec: estDuration,
      voiceInfo: {
        voice: pickedVoice?.name || (isAuPicked ? 'Australian Voice' : 'British Voice'),
        accentLabel: isAuPicked ? 'Australian' : 'British RP',
        speakerLabel: pickedVoice?.name || (isAuPicked ? 'Cambridge AU Voice' : 'Cambridge UK Voice'),
      },
    });

    activeSpeechTick = window.setInterval(() => {
      if (token !== activePlayToken) return;
      const secs = ((Date.now() - startedAt) / 1000) * rate;
      callbacks.onProgress?.(Math.min(estDuration, secs), estDuration);
    }, 80);

    utter.onend = () => {
      if (token !== activePlayToken) return;
      if (activeSpeechTick !== null) {
        window.clearInterval(activeSpeechTick);
        activeSpeechTick = null;
      }
      if (activeSpeechTimer !== null) {
        window.clearTimeout(activeSpeechTimer);
        activeSpeechTimer = null;
      }
      callbacks.onProgress?.(estDuration, estDuration);
      callbacks.onEnd?.();
    };

    utter.onerror = (ev) => {
      if (token !== activePlayToken) return;
      if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
      stopCambridgePlayback();
      callbacks.onEnd?.();
    };

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    window.speechSynthesis.speak(utter);

    activeSpeechTimer = window.setTimeout(() => {
      if (token !== activePlayToken) return;
      stopCambridgePlayback();
      callbacks.onEnd?.();
    }, Math.max(10000, Math.round((estDuration / rate) * 2400)));

    return true;
  } catch {
    return false;
  }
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

  if (!alreadyCached && isTtsBackendPaused()) {
    const ok = playWithBrowserBritishFallback(req, rate, token, callbacks);
    if (!ok) {
      callbacks.onError?.(lastTtsFallbackMessage || 'Audio playback is unavailable in this browser.');
    }
    return;
  }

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
      const ok = playWithBrowserBritishFallback(req, rate, token, callbacks);
      if (!ok) {
        callbacks.onError?.('Audio playback failed. Please try playing the clip again.');
      }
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
    const ok = playWithBrowserBritishFallback(req, rate, token, callbacks);
    if (ok) return;
    callbacks.onError?.(
      lastTtsFallbackMessage || err?.message || 'Unable to play Cambridge voice right now.'
    );
  }
}
