import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronDown,
  Settings,
  Box,
  LayoutGrid,
  HelpCircle,
  Sunrise,
  Volume2,
  VolumeX,
  Sliders,
  RotateCcw,
  Sparkles,
  Check,
  Maximize2,
} from 'lucide-react';
import { FLASHCARD_GAME_MODES, FlashcardPlayMode } from '../flashcardGames/flashcardGameUtils';
import {
  WHATS_MISSING_THEME_OPTIONS,
  WhatsMissingSettings,
  WhatsMissingThemeId,
} from './types';

interface GameModeSelectorProps {
  activeMode: FlashcardPlayMode;
  onSwitchMode: (mode: FlashcardPlayMode) => void;
}

export function GameModeSelector({ activeMode, onSwitchMode }: GameModeSelectorProps) {
  const tabs: Array<{
    id: FlashcardPlayMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'flip', label: 'Classic Flip', icon: <Box className="w-4 h-4 shrink-0" /> },
    { id: 'memory', label: 'Memory Grid', icon: <LayoutGrid className="w-4 h-4 shrink-0" /> },
    {
      id: 'whats-missing',
      label: "What's Missing?",
      icon: <HelpCircle className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <nav
      aria-label="Game modes"
      className="flex items-center gap-1 p-1 rounded-full bg-[#101B58]/85 border border-indigo-400/35 backdrop-blur-md shadow-[0_6px_20px_rgba(8,10,45,0.45)]"
    >
      {tabs.map((tab) => {
        const isActive = activeMode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSwitchMode(tab.id)}
            className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer font-['Nunito',sans-serif] ${
              isActive
                ? 'bg-gradient-to-b from-[#FFC400] via-[#FFB000] to-[#FF7A00] text-white border border-[#FFE57F] shadow-[0_0_16px_rgba(255,196,0,0.65)]'
                : 'text-indigo-100/90 hover:text-white hover:bg-white/10'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

interface GameHeaderProps {
  theme: WhatsMissingThemeId;
  settings: WhatsMissingSettings;
  maxDeckCards: number;
  soundEnabled: boolean;
  soundVolume: number;
  onBackToLobby: () => void;
  onSwitchMode: (mode: FlashcardPlayMode) => void;
  onChangeTheme: (theme: WhatsMissingThemeId) => void;
  onUpdateSettings: (partial: Partial<WhatsMissingSettings>) => void;
  onChangeSoundVolume: (vol: number) => void;
  onToggleSoundMute: () => void;
  onRestartGame: () => void;
}

export function GameHeader({
  theme,
  settings,
  maxDeckCards,
  soundEnabled,
  soundVolume,
  onBackToLobby,
  onSwitchMode,
  onChangeTheme,
  onUpdateSettings,
  onChangeSoundVolume,
  onToggleSoundMute,
  onRestartGame,
}: GameHeaderProps) {
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setShowThemeMenu(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setShowSettings(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentThemeObj =
    WHATS_MISSING_THEME_OPTIONS.find((t) => t.id === theme) || WHATS_MISSING_THEME_OPTIONS[0];

  const cardCountOptions = Array.from(
    new Set([3, 4, 5, 6, 8, 10, 12].filter((n) => n <= Math.max(2, maxDeckCards)))
  );
  if (cardCountOptions.length === 0 && maxDeckCards >= 2) {
    cardCountOptions.push(maxDeckCards);
  }

  const toggleFullscreen = () => {
    const el = document.getElementById('flashcard-game-container') || document.documentElement;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <header className="relative z-40 w-full px-3 sm:px-6 pt-2.5 pb-1 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Lobby Back Button */}
      <button
        type="button"
        onClick={onBackToLobby}
        className="px-3.5 sm:px-4 py-1.5 rounded-full bg-[#101B58]/85 hover:bg-[#192978] border border-indigo-400/40 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 backdrop-blur-md shadow-[0_6px_18px_rgba(8,10,45,0.45)] transition cursor-pointer whitespace-nowrap shrink-0 font-['Nunito',sans-serif]"
      >
        <ChevronLeft className="w-4 h-4 shrink-0" />
        <span>Lobby</span>
      </button>

      {/* Center: 3 Game-Mode Tabs */}
      <div className="hidden md:flex justify-center">
        <GameModeSelector activeMode="whats-missing" onSwitchMode={onSwitchMode} />
      </div>

      {/* Right: Theme Selector ("London Sunset") + Settings Gear */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Theme Dropdown */}
        <div ref={themeMenuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setShowThemeMenu((v) => !v);
              setShowSettings(false);
            }}
            className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#101B58]/85 hover:bg-[#192978] border border-indigo-400/40 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 backdrop-blur-md shadow-[0_6px_18px_rgba(8,10,45,0.45)] transition cursor-pointer whitespace-nowrap font-['Nunito',sans-serif]"
          >
            <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#FFC400] via-orange-500 to-purple-700 flex items-center justify-center shrink-0">
              <Sunrise className="w-3.5 h-3.5 text-white" />
            </span>
            <span>{currentThemeObj.label}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-indigo-200 transition-transform ${
                showThemeMenu ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showThemeMenu && (
            <div className="absolute right-0 top-full mt-2 w-48 rounded-2xl bg-[#101B58]/95 border-2 border-[#54BFFF]/50 backdrop-blur-xl shadow-2xl p-1.5 z-50 space-y-1">
              {WHATS_MISSING_THEME_OPTIONS.map((opt) => {
                const selected = opt.id === theme;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeTheme(opt.id);
                      setShowThemeMenu(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs sm:text-sm font-bold flex items-center justify-between transition cursor-pointer ${
                      selected
                        ? 'bg-gradient-to-r from-[#FFC400] to-[#FF9500] text-[#101B58]'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="w-4 h-4 shrink-0" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Settings Gear Popover */}
        <div ref={settingsRef} className="relative">
          <button
            type="button"
            aria-label="Game Settings"
            title="Game Settings"
            onClick={() => {
              setShowSettings((v) => !v);
              setShowThemeMenu(false);
            }}
            className={`w-9 h-9 rounded-full border flex items-center justify-center backdrop-blur-md shadow-[0_6px_18px_rgba(8,10,45,0.45)] transition cursor-pointer ${
              showSettings
                ? 'bg-[#FFC400] border-white text-[#101B58]'
                : 'bg-[#101B58]/85 hover:bg-[#192978] border-indigo-400/40 text-white'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>

          {showSettings && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-3xl bg-[#140E3B]/96 border-2 border-[#54BFFF]/60 backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.75)] p-4 z-50 text-white space-y-3.5 max-h-[82vh] overflow-y-auto custom-scrollbar"
            >
              <div className="flex items-center justify-between border-b border-white/15 pb-2.5">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#FFC400]" />
                  <h3 className="font-['Fredoka',sans-serif] text-base font-bold text-white">
                    Game Settings
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    title="Toggle Fullscreen"
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-indigo-100 cursor-pointer transition"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onRestartGame();
                      setShowSettings(false);
                    }}
                    title="Restart Game"
                    className="px-2.5 py-1 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Cards per round */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#CBD5FF]">Cards per Round</span>
                <div className="flex flex-wrap gap-1.5">
                  {cardCountOptions.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onUpdateSettings({ cardsPerRound: n })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition ${
                        settings.cardsPerRound === n
                          ? 'bg-[#FFC400] text-[#101B58] shadow'
                          : 'bg-[#101B58] border border-white/15 text-white hover:bg-white/15'
                      }`}
                    >
                      {n} Cards
                    </button>
                  ))}
                </div>
              </div>

              {/* Study Duration */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#CBD5FF]">Memorize Duration</span>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 20, 30, 40, 50, 60].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSettings({ memorizeSeconds: sec })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition ${
                        settings.memorizeSeconds === sec
                          ? 'bg-[#087BFF] text-white border border-[#54BFFF] shadow'
                          : 'bg-[#101B58] border border-white/15 text-white hover:bg-white/15'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Total Rounds */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#CBD5FF]">Total Rounds</span>
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 20].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => onUpdateSettings({ totalRounds: r })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition ${
                        settings.totalRounds === r
                          ? 'bg-[#E91E91] text-white border border-pink-300 shadow'
                          : 'bg-[#101B58] border border-white/15 text-white hover:bg-white/15'
                      }`}
                    >
                      {r} Rounds
                    </button>
                  ))}
                </div>
              </div>

              {/* Points per Answer */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-[#CBD5FF]">Points / Answer</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 10, 25].map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      onClick={() => onUpdateSettings({ pointsPerCorrect: pts })}
                      className={`py-1.5 rounded-xl text-xs font-black tabular-nums cursor-pointer transition ${
                        settings.pointsPerCorrect === pts
                          ? 'bg-emerald-400 text-slate-950 shadow'
                          : 'bg-[#101B58] border border-white/15 text-white hover:bg-white/15'
                      }`}
                    >
                      +{pts}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sound Volume */}
              <div className="space-y-1.5 pt-1 border-t border-white/15">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#CBD5FF]">Sound Effects</span>
                  <span className="text-[#FFC400] tabular-nums">
                    {!soundEnabled || soundVolume === 0 ? 'Muted' : `${soundVolume}%`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleSoundMute}
                    className="w-8 h-8 rounded-lg bg-[#101B58] border border-white/20 flex items-center justify-center cursor-pointer"
                  >
                    {!soundEnabled || soundVolume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#FFC400]" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={!soundEnabled ? 0 : soundVolume}
                    onChange={(e) => onChangeSoundVolume(Number(e.target.value))}
                    className="flex-1 h-2 rounded-full accent-[#FFC400] cursor-pointer"
                  />
                </div>
              </div>

              {/* Mobile / Quick Switch to Other Flashcard Modes */}
              <div className="space-y-1.5 pt-1 border-t border-white/15">
                <span className="text-xs font-bold text-[#CBD5FF] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#FFC400]" />
                  <span>More Flashcard Games</span>
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {FLASHCARD_GAME_MODES.filter((m) => m.id !== 'whats-missing').map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setShowSettings(false);
                        onSwitchMode(m.id);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-[#101B58] hover:bg-[#1a2c85] border border-white/15 text-left text-xs font-bold text-white truncate cursor-pointer transition"
                    >
                      {m.shortTitle}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
