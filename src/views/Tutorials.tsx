import React, { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Loader2 } from "lucide-react";
import { ViewState } from "../types";

export interface TutorialVideo {
  id: string;
  title: string;
  driveId: string;
}

const TUTORIAL_VIDEOS: TutorialVideo[] = [
  {
    id: "name-picker",
    title: "How to Create a Name Picker",
    driveId: "1KBYHjDifhezm5OBBqY3Tw_Ng32YtdThw",
  },
  {
    id: "flashcards",
    title: "How to Create Flashcards",
    driveId: "13PXwON3I6mugEa-govNqmLe6Wl66CQ6y",
  },
  {
    id: "class-rewards",
    title: "How to Set Up Class Rewards",
    driveId: "1PltTvOLdXl9lCRQZHti7PoY_FLXPArlJ",
  },
  {
    id: "noise-control",
    title: "How to Set Up Noise Control",
    driveId: "1h0FdTEFGB2cCp6D4NBqz8-DuHQAWB6eY",
  },
];

interface TutorialsProps {
  onViewChange?: (view: ViewState) => void;
}

export function Tutorials(_props: TutorialsProps) {
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [fullscreenVideo, setFullscreenVideo] = useState<TutorialVideo | null>(null);
  const [isFullscreenFrameLoaded, setIsFullscreenFrameLoaded] = useState(false);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);

  const openFullscreen = (video: TutorialVideo) => {
    setIsFullscreenFrameLoaded(false);
    setFullscreenVideo(video);
  };

  const closeFullscreen = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setFullscreenVideo(null);
  };

  useEffect(() => {
    if (!fullscreenVideo) return;

    let enteredNativeFullscreen = false;
    const el = fullscreenContainerRef.current;
    if (el && el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen()
        .then(() => {
          enteredNativeFullscreen = true;
        })
        .catch(() => {
          // Fallback smoothly to full-viewport overlay if browser blocks fullscreen
        });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFullscreenVideo(null);
      }
    };

    const handleFullscreenChange = () => {
      if (enteredNativeFullscreen && !document.fullscreenElement) {
        setFullscreenVideo(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [fullscreenVideo]);

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-6">
        Tutorials
      </h1>

      {/* All 4 Tutorial Videos Displayed Full Size */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {TUTORIAL_VIDEOS.map((video) => {
          const isLoaded = Boolean(loadedMap[video.id]);
          const embedUrl = `https://drive.google.com/file/d/${video.driveId}/preview`;

          return (
            <article
              key={video.id}
              className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-xs flex flex-col"
            >
              {/* 16:9 Video Player */}
              <div className="relative w-full aspect-video bg-slate-950">
                {!isLoaded && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950 text-slate-300 pointer-events-none">
                    <Loader2 className="w-7 h-7 animate-spin text-brand-purple" />
                  </div>
                )}

                <iframe
                  src={embedUrl}
                  title={video.title}
                  className="w-full h-full border-0"
                  allow="autoplay"
                  onLoad={() =>
                    setLoadedMap((prev) => ({
                      ...prev,
                      [video.id]: true,
                    }))
                  }
                />

                {/* Masks Google Drive's top-right pop-out icon and triggers in-app Fullscreen instead */}
                <button
                  type="button"
                  onClick={() => openFullscreen(video)}
                  aria-label={`Fullscreen ${video.title}`}
                  title="Fullscreen"
                  className="absolute top-1.5 right-1.5 z-20 w-14 h-14 rounded-xl bg-slate-950 hover:bg-brand-purple text-white flex items-center justify-center shadow-md border border-white/15 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Maximize2 size={18} />
                </button>
              </div>

              {/* Clean Title + Fullscreen Row */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {video.title}
                </h2>
                <button
                  type="button"
                  onClick={() => openFullscreen(video)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-brand-purple hover:text-white dark:bg-slate-700/80 dark:hover:bg-brand-purple text-slate-700 dark:text-slate-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
                >
                  <Maximize2 size={15} />
                  <span>Fullscreen</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* In-App Fullscreen Video Overlay (Never opens Google Drive) */}
      {fullscreenVideo && (
        <div
          ref={fullscreenContainerRef}
          role="dialog"
          aria-modal="true"
          aria-label={fullscreenVideo.title}
          className="fixed inset-0 z-[120] bg-black flex flex-col"
        >
          <div className="h-14 px-4 sm:px-6 bg-slate-950 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {fullscreenVideo.title}
            </h2>
            <button
              type="button"
              onClick={closeFullscreen}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Minimize2 size={16} />
              <span>Exit Fullscreen</span>
            </button>
          </div>

          <div className="relative flex-1 w-full bg-black">
            {!isFullscreenFrameLoaded && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black text-slate-300 pointer-events-none">
                <Loader2 className="w-8 h-8 animate-spin text-brand-purple" />
              </div>
            )}

            <iframe
              key={`fs-${fullscreenVideo.driveId}`}
              src={`https://drive.google.com/file/d/${fullscreenVideo.driveId}/preview`}
              title={fullscreenVideo.title}
              className="w-full h-full border-0"
              allow="autoplay"
              onLoad={() => setIsFullscreenFrameLoaded(true)}
            />

            {/* Blocks Google Drive's top-right pop-out icon in fullscreen too */}
            <button
              type="button"
              onClick={closeFullscreen}
              aria-label="Exit fullscreen"
              title="Exit Fullscreen"
              className="absolute top-1.5 right-1.5 z-20 w-14 h-14 rounded-xl bg-black hover:bg-slate-800 text-white flex items-center justify-center border border-white/15 shadow-md transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Minimize2 size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
