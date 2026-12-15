import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';

export interface YouTubeBgmHandle {
  play: () => void;
  pause: () => void;
  stop: () => void;
}

interface YouTubeBgmPlayerProps {
  videoId: string;
  shouldPlay: boolean;
  soundEnabled: boolean;
  soundVolume?: number;
  resetOnStop?: boolean;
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

let sharedYtApiPromise: Promise<YTNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const win = window as unknown as {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  };

  if (win.YT && win.YT.Player) {
    return Promise.resolve(win.YT);
  }

  if (sharedYtApiPromise) {
    return sharedYtApiPromise;
  }

  sharedYtApiPromise = new Promise<YTNamespace | null>((resolve) => {
    let settled = false;
    const finish = (yt: YTNamespace | null) => {
      if (settled) return;
      settled = true;
      window.clearInterval(pollId);
      window.clearTimeout(timeoutId);
      if (!yt) {
        sharedYtApiPromise = null;
      }
      resolve(yt);
    };

    const pollId = window.setInterval(() => {
      if (win.YT && win.YT.Player) {
        finish(win.YT);
      }
    }, 150);

    const timeoutId = window.setTimeout(() => {
      finish(win.YT && win.YT.Player ? win.YT : null);
    }, 8000);

    const prevCallback = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      try {
        prevCallback?.();
      } catch {
        // Ignore errors from chained listeners
      }
      finish(win.YT && win.YT.Player ? win.YT : null);
    };

    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => finish(null);
      document.head.appendChild(tag);
    }
  });

  return sharedYtApiPromise;
}

export const YouTubeBgmPlayer = forwardRef<YouTubeBgmHandle, YouTubeBgmPlayerProps>(
  function YouTubeBgmPlayer(
    { videoId, shouldPlay, soundEnabled, soundVolume = 65, resetOnStop = true },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
    const ytReadyRef = useRef(false);
    const wantPlayRef = useRef(shouldPlay);
    const isPlayingRef = useRef(false);

    const soundEnabledRef = useRef(soundEnabled);
    const soundVolumeRef = useRef(soundVolume);
    const resetOnStopRef = useRef(resetOnStop);

    soundEnabledRef.current = soundEnabled;
    soundVolumeRef.current = soundVolume;
    resetOnStopRef.current = resetOnStop;

    const getEffectiveVolume = useCallback(() => {
      if (!soundEnabledRef.current) return 0;
      return Math.max(0, Math.min(100, Math.round(soundVolumeRef.current)));
    }, []);

    const syncVolume = useCallback(() => {
      const player = ytPlayerRef.current;
      if (!player || !ytReadyRef.current) return;
      try {
        const vol = getEffectiveVolume();
        player.setVolume(vol);
        if (vol <= 0) {
          player.mute();
        } else {
          player.unMute();
        }
      } catch {
        // Ignore player state errors
      }
    }, [getEffectiveVolume]);

    const startPlaybackNow = useCallback(() => {
      wantPlayRef.current = true;
      const player = ytPlayerRef.current;
      if (!player || !ytReadyRef.current) return;
      try {
        const vol = getEffectiveVolume();
        player.setVolume(vol);
        if (vol <= 0) {
          player.mute();
        } else {
          player.unMute();
        }
        player.playVideo();
      } catch {
        // Ignore transient YouTube API errors
      }
    }, [getEffectiveVolume]);

    const pausePlaybackNow = useCallback(() => {
      wantPlayRef.current = false;
      isPlayingRef.current = false;
      const player = ytPlayerRef.current;
      if (!player || !ytReadyRef.current) return;
      try {
        player.pauseVideo();
      } catch {
        // Ignore
      }
    }, []);

    const stopPlaybackNow = useCallback(() => {
      wantPlayRef.current = false;
      isPlayingRef.current = false;
      const player = ytPlayerRef.current;
      if (!player || !ytReadyRef.current) return;
      try {
        player.pauseVideo();
        if (resetOnStopRef.current) {
          player.seekTo(0, true);
        }
      } catch {
        // Ignore
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        play: startPlaybackNow,
        pause: pausePlaybackNow,
        stop: stopPlaybackNow,
      }),
      [startPlaybackNow, pausePlaybackNow, stopPlaybackNow]
    );

    // Initialize YouTube IFrame Player once per videoId
    useEffect(() => {
      let cancelled = false;
      ytReadyRef.current = false;
      isPlayingRef.current = false;

      loadYouTubeIframeApi().then((YT) => {
        if (cancelled || !YT || !YT.Player || !containerRef.current) return;

        containerRef.current.innerHTML = '';
        const mountEl = document.createElement('div');
        containerRef.current.appendChild(mountEl);

        try {
          const player = new YT.Player(mountEl, {
            width: '200',
            height: '200',
            videoId,
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              iv_load_policy: 3,
              loop: 1,
              playlist: videoId,
              modestbranding: 1,
              playsinline: 1,
              rel: 0,
              enablejsapi: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: (event) => {
                if (cancelled) return;
                ytPlayerRef.current = event.target;
                ytReadyRef.current = true;
                syncVolume();
                if (wantPlayRef.current) {
                  try {
                    event.target.playVideo();
                  } catch {
                    // Will retry on next user interaction if autoplay blocked
                  }
                }
              },
              onStateChange: (event) => {
                if (cancelled) return;
                if (event.data === 1) {
                  // PLAYING
                  isPlayingRef.current = true;
                  if (!wantPlayRef.current) {
                    try {
                      event.target.pauseVideo();
                      if (resetOnStopRef.current) {
                        event.target.seekTo(0, true);
                      }
                    } catch {
                      // Ignore
                    }
                  } else {
                    syncVolume();
                  }
                } else if (event.data === 0) {
                  // ENDED -> loop cleanly while desired
                  isPlayingRef.current = false;
                  if (wantPlayRef.current) {
                    try {
                      event.target.seekTo(0, true);
                      event.target.playVideo();
                    } catch {
                      // Ignore
                    }
                  }
                } else if (event.data === 2) {
                  // PAUSED
                  isPlayingRef.current = false;
                }
              },
              onError: () => {
                isPlayingRef.current = false;
              },
            },
          });
          ytPlayerRef.current = player;
        } catch {
          // Ignore constructor errors
        }
      });

      return () => {
        cancelled = true;
        ytReadyRef.current = false;
        isPlayingRef.current = false;
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
            ytPlayerRef.current.destroy();
          } catch {
            // Ignore cleanup errors
          }
          ytPlayerRef.current = null;
        }
      };
    }, [videoId, syncVolume]);

    // React to shouldPlay changes
    useEffect(() => {
      if (shouldPlay) {
        startPlaybackNow();
      } else {
        stopPlaybackNow();
      }
    }, [shouldPlay, startPlaybackNow, stopPlaybackNow]);

    // React to mute / volume updates without interrupting playback
    useEffect(() => {
      syncVolume();
    }, [soundEnabled, soundVolume, syncVolume]);

    // If browser autoplay blocks an automatic transition (e.g. returning to pairing bracket),
    // automatically resume on the very next pointer/key interaction.
    useEffect(() => {
      if (!shouldPlay) return;
      const retryOnGesture = () => {
        if (!wantPlayRef.current || isPlayingRef.current) return;
        const player = ytPlayerRef.current;
        if (!player || !ytReadyRef.current) return;
        try {
          const state = player.getPlayerState?.();
          if (state !== 1) {
            syncVolume();
            player.playVideo();
          }
        } catch {
          // Ignore
        }
      };
      window.addEventListener('pointerdown', retryOnGesture, { passive: true });
      window.addEventListener('keydown', retryOnGesture, { passive: true });
      return () => {
        window.removeEventListener('pointerdown', retryOnGesture);
        window.removeEventListener('keydown', retryOnGesture);
      };
    }, [shouldPlay, syncVolume]);

    return (
      <div
        ref={containerRef}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-0 w-1 h-1 opacity-[0.005] overflow-hidden -z-10"
      />
    );
  }
);
