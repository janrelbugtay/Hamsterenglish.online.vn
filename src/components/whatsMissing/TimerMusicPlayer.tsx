import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

const YOUTUBE_VIDEO_ID = 'afz8WmqAUM4';

export interface TimerMusicHandle {
  play: () => void;
  pause: () => void;
  stop: () => void;
}

interface TimerMusicPlayerProps {
  shouldPlay: boolean;
  soundEnabled: boolean;
  soundVolume: number;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
  getPlayerState?: () => number;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

// Fallback synthesized "Think" melody notes (used ONLY if YouTube IFrame is blocked/unavailable)
const FALLBACK_THINK_MELODY: Array<[number, number]> = [
  [392.0, 0.45], // G4
  [523.25, 0.45], // C5
  [392.0, 0.45], // G4
  [261.63, 0.45], // C4
  [392.0, 0.45], // G4
  [523.25, 0.45], // C5
  [392.0, 0.9], // G4
  [392.0, 0.45], // G4
  [523.25, 0.45], // C5
  [392.0, 0.45], // G4
  [523.25, 0.45], // C5
  [659.25, 0.68], // E5
  [587.33, 0.22], // D5
  [523.25, 0.22], // C5
  [493.88, 0.22], // B4
  [440.0, 0.22], // A4
  [392.0, 0.45], // G4
];

function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);

  return new Promise((resolve) => {
    const timeoutId = window.setTimeout(() => {
      resolve(window.YT && window.YT.Player ? window.YT : null);
    }, 6500);

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      prevCallback?.();
      resolve(window.YT || null);
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(null);
      };
      document.head.appendChild(tag);
    }
  });
}

export const TimerMusicPlayer = forwardRef<TimerMusicHandle, TimerMusicPlayerProps>(
  function TimerMusicPlayer({ shouldPlay, soundEnabled, soundVolume }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const ytReadyRef = useRef(false);
    const ytPlayingConfirmedRef = useRef(false);
    const [useFallbackSynth, setUseFallbackSynth] = useState(false);

    const shouldPlayRef = useRef(shouldPlay);
    const soundEnabledRef = useRef(soundEnabled);
    const soundVolumeRef = useRef(soundVolume);
    shouldPlayRef.current = shouldPlay;
    soundEnabledRef.current = soundEnabled;
    soundVolumeRef.current = soundVolume;

    const fallbackCtxRef = useRef<AudioContext | null>(null);
    const fallbackTimerRef = useRef<number | null>(null);
    const fallbackStepRef = useRef<number>(0);

    const stopFallbackSynth = useCallback(() => {
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    }, []);

    const startFallbackSynth = useCallback(() => {
      stopFallbackSynth();
      if (
        !shouldPlayRef.current ||
        !soundEnabledRef.current ||
        soundVolumeRef.current <= 0 ||
        typeof window === 'undefined'
      ) {
        return;
      }
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        if (!fallbackCtxRef.current) {
          fallbackCtxRef.current = new Ctx();
        }
        const ctx = fallbackCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const scheduleNext = () => {
          if (
            !shouldPlayRef.current ||
            !soundEnabledRef.current ||
            soundVolumeRef.current <= 0
          ) {
            return;
          }
          const [freq, dur] =
            FALLBACK_THINK_MELODY[fallbackStepRef.current % FALLBACK_THINK_MELODY.length];
          fallbackStepRef.current += 1;

          const now = ctx.currentTime;
          const vol = Math.max(0.01, (soundVolumeRef.current / 100) * 0.12);
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(vol, now + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.9);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + dur);

          fallbackTimerRef.current = window.setTimeout(scheduleNext, dur * 1000);
        };

        scheduleNext();
      } catch {
        // Ignore fallback audio failures
      }
    }, [stopFallbackSynth]);

    const applyVolumeToYt = useCallback((player: YTPlayerInstance) => {
      try {
        if (!soundEnabledRef.current || soundVolumeRef.current <= 0) {
          player.mute();
        } else {
          player.unMute();
          player.setVolume(Math.max(0, Math.min(100, soundVolumeRef.current)));
        }
      } catch {
        // Ignore YT bridge errors
      }
    }, []);

    const playNow = useCallback(() => {
      const player = ytPlayerRef.current;
      if (player && ytReadyRef.current && !useFallbackSynth) {
        try {
          applyVolumeToYt(player);
          player.playVideo();
          return;
        } catch {
          // Fall through to synth if YT call fails
        }
      }
      if (useFallbackSynth) {
        startFallbackSynth();
      }
    }, [applyVolumeToYt, startFallbackSynth, useFallbackSynth]);

    const pauseNow = useCallback(() => {
      stopFallbackSynth();
      const player = ytPlayerRef.current;
      if (player && ytReadyRef.current) {
        try {
          player.pauseVideo();
        } catch {
          // Ignore
        }
      }
    }, [stopFallbackSynth]);

    const stopNow = useCallback(() => {
      stopFallbackSynth();
      fallbackStepRef.current = 0;
      const player = ytPlayerRef.current;
      if (player && ytReadyRef.current) {
        try {
          player.pauseVideo();
          player.seekTo(0, true);
        } catch {
          // Ignore
        }
      }
    }, [stopFallbackSynth]);

    useImperativeHandle(
      ref,
      () => ({
        play: playNow,
        pause: pauseNow,
        stop: stopNow,
      }),
      [playNow, pauseNow, stopNow]
    );

    // Mount YouTube IFrame API player for video afz8WmqAUM4
    useEffect(() => {
      let mounted = true;
      let fallbackDetectTimer: number | null = null;

      loadYouTubeIframeApi().then((YT) => {
        if (!mounted || !containerRef.current) return;
        if (!YT || !YT.Player) {
          setUseFallbackSynth(true);
          return;
        }

        const mountEl = document.createElement('div');
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        ytPlayerRef.current = new YT.Player(mountEl, {
          width: '120',
          height: '90',
          videoId: YOUTUBE_VIDEO_ID,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            loop: 1,
            playlist: YOUTUBE_VIDEO_ID,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (!mounted) return;
              ytReadyRef.current = true;
              applyVolumeToYt(event.target);
              if (shouldPlayRef.current) {
                try {
                  event.target.playVideo();
                } catch {
                  // Wait for user interaction
                }
              }
            },
            onStateChange: (event) => {
              if (!mounted) return;
              // 1 === PLAYING, 0 === ENDED
              if (event.data === 1) {
                ytPlayingConfirmedRef.current = true;
                stopFallbackSynth();
                setUseFallbackSynth(false);
              } else if (event.data === 0 && shouldPlayRef.current) {
                event.target.seekTo(0, true);
                event.target.playVideo();
              }
            },
            onError: () => {
              if (!mounted) return;
              setUseFallbackSynth(true);
            },
          },
        });

        // If YouTube fails to load in a restricted iframe/network after 5s while playing, allow fallback
        fallbackDetectTimer = window.setTimeout(() => {
          if (mounted && !ytReadyRef.current) {
            setUseFallbackSynth(true);
          }
        }, 5000);
      });

      return () => {
        mounted = false;
        if (fallbackDetectTimer !== null) {
          window.clearTimeout(fallbackDetectTimer);
        }
        stopFallbackSynth();
        try {
          ytPlayerRef.current?.destroy();
        } catch {
          // Ignore destroy errors
        }
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      };
    }, [applyVolumeToYt, stopFallbackSynth]);

    // Sync Play/Stop with timer state
    useEffect(() => {
      if (shouldPlay) {
        playNow();
      } else {
        pauseNow();
      }
    }, [shouldPlay, playNow, pauseNow]);

    // Sync sound volume / mute state
    useEffect(() => {
      const player = ytPlayerRef.current;
      if (player && ytReadyRef.current) {
        applyVolumeToYt(player);
      }
      if (!soundEnabled || soundVolume <= 0) {
        stopFallbackSynth();
      } else if (useFallbackSynth && shouldPlay) {
        startFallbackSynth();
      }
    }, [
      soundEnabled,
      soundVolume,
      useFallbackSynth,
      shouldPlay,
      applyVolumeToYt,
      stopFallbackSynth,
      startFallbackSynth,
    ]);

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-0 w-1 h-1 opacity-[0.005] overflow-hidden -z-10"
      >
        <div ref={containerRef} />
      </div>
    );
  }
);
