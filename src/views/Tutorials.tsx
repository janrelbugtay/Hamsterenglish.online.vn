import React, { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { ViewState } from "../types";

export interface TutorialVideo {
  id: string;
  order: string;
  title: string;
  driveId: string;
}

const TUTORIAL_VIDEOS: TutorialVideo[] = [
  {
    id: "name-picker",
    order: "01",
    title: "How to Create a Name Picker",
    driveId: "1KBYHjDifhezm5OBBqY3Tw_Ng32YtdThw",
  },
  {
    id: "flashcards",
    order: "02",
    title: "How to Create Flashcards",
    driveId: "13PXwON3I6mugEa-govNqmLe6Wl66CQ6y",
  },
  {
    id: "class-rewards",
    order: "03",
    title: "How to Set Up Class Rewards",
    driveId: "1PltTvOLdXl9lCRQZHti7PoY_FLXPArlJ",
  },
  {
    id: "noise-control",
    order: "04",
    title: "How to Set Up Noise Control",
    driveId: "1h0FdTEFGB2cCp6D4NBqz8-DuHQAWB6eY",
  },
];

interface TutorialsProps {
  onViewChange?: (view: ViewState) => void;
}

export function Tutorials(_props: TutorialsProps) {
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const [isFullscreenFrameLoaded, setIsFullscreenFrameLoaded] = useState(false);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);

  const fullscreenVideo =
    fullscreenIndex !== null ? TUTORIAL_VIDEOS[fullscreenIndex] ?? null : null;

  const openFullscreen = (index: number) => {
    setIsFullscreenFrameLoaded(false);
    setFullscreenIndex(index);
  };

  const closeFullscreen = () => {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    setFullscreenIndex(null);
  };

  const stepFullscreen = (delta: number) => {
    setIsFullscreenFrameLoaded(false);
    setFullscreenIndex((prev) => {
      if (prev === null) return null;
      return (prev + delta + TUTORIAL_VIDEOS.length) % TUTORIAL_VIDEOS.length;
    });
  };

  useEffect(() => {
    if (fullscreenIndex === null) return;

    let enteredNativeFullscreen = false;
    const el = fullscreenContainerRef.current;
    if (el && el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen()
        .then(() => {
          enteredNativeFullscreen = true;
        })
        .catch(() => {
          // Gracefully remain in full-viewport overlay if browser blocks native fullscreen
        });
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFullscreenIndex(null);
      } else if (e.key === "ArrowLeft") {
        stepFullscreen(-1);
      } else if (e.key === "ArrowRight") {
        stepFullscreen(1);
      }
    };

    const handleFullscreenChange = () => {
      if (enteredNativeFullscreen && !document.fullscreenElement) {
        setFullscreenIndex(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [fullscreenIndex !== null]);

  return (
    <div className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      {/* Clean Minimal Studio Header */}
      <div className="pb-5 mb-7 border-b border-slate-200/90 dark:border-slate-800">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Tutorials
        </h1>
      </div>

      {/* Clean 2x2 Studio Cards with Title on Top & Framed Dark Video Stage */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 lg:gap-7">
        {TUTORIAL_VIDEOS.map((video, index) => {
          const isLoaded = Boolean(loadedMap[video.id]);
          const embedUrl = `https://drive.google.com/file/d/${video.driveId}/preview`;

          return (
            <article
              key={video.id}
              className="group bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-2xl shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col"
            >
              {/* Top Title Bar: Numbered Title + Fullscreen Button */}
              <header className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-bold tabular-nums text-brand-purple dark:text-purple-400 shrink-0 select-none">
                    {video.order}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0"
                  />
                  <h2 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                    {video.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => openFullscreen(index)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-brand-purple hover:text-white dark:bg-slate-800 dark:hover:bg-brand-purple text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-purple"
                >
                  <Maximize2 size={14} />
                  <span>Fullscreen</span>
                </button>
              </header>

              {/* Framed Dark Studio Video Stage */}
              <div className="p-2 sm:p-2.5 bg-slate-950">
                <div className="relative w-full aspect-video rounded-[10px] overflow-hidden bg-black ring-1 ring-white/10">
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

                  {/* Sleek corner shield seamlessly hides Google Drive's pop-out icon & opens in-app Fullscreen */}
                  <button
                    type="button"
                    onClick={() => openFullscreen(index)}
                    aria-label={`Open ${video.title} in fullscreen`}
                    title="Fullscreen"
                    className="absolute top-1.5 right-1.5 z-20 w-13 h-13 rounded-lg bg-slate-950/95 hover:bg-brand-purple text-slate-300 hover:text-white flex items-center justify-center ring-1 ring-white/10 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Maximize2 size={16} />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* In-App Fullscreen Studio Theater */}
      {fullscreenVideo && fullscreenIndex !== null && (
        <div
          ref={fullscreenContainerRef}
          role="dialog"
          aria-modal="true"
          aria-label={fullscreenVideo.title}
          className="fixed inset-0 z-[120] bg-slate-950 flex flex-col"
        >
          {/* Fullscreen Top Control Bar */}
          <div className="h-14 px-4 sm:px-6 bg-slate-950 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-xs font-semibold tabular-nums text-purple-400 shrink-0">
                {fullscreenVideo.order} / 0{TUTORIAL_VIDEOS.length}
              </span>
              <span aria-hidden="true" className="text-slate-600 shrink-0">
                ·
              </span>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                {fullscreenVideo.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={() => stepFullscreen(-1)}
                  aria-label="Previous tutorial"
                  title="Previous tutorial"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => stepFullscreen(1)}
                  aria-label="Next tutorial"
                  title="Next tutorial"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 hover:text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <button
                type="button"
                onClick={closeFullscreen}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Minimize2 size={15} />
                <span>Exit Fullscreen</span>
              </button>
            </div>
          </div>

          {/* Framed Full-Viewport Video Stage */}
          <div className="flex-1 p-2 sm:p-3 bg-slate-950 min-h-0">
            <div className="relative w-full h-full rounded-xl overflow-hidden bg-black ring-1 ring-white/10">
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

              {/* Blocks Google Drive's top-right pop-out icon in fullscreen mode */}
              <button
                type="button"
                onClick={closeFullscreen}
                aria-label="Exit fullscreen"
                title="Exit Fullscreen"
                className="absolute top-1.5 right-1.5 z-20 w-13 h-13 rounded-lg bg-black/95 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center ring-1 ring-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <Minimize2 size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
