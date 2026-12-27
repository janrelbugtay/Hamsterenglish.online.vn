import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  Headphones,
  Info,
  Loader2,
  MapPin,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  SkipForward,
  Square,
  Trophy,
  User,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  HoldToConfirmButton,
  LISTENUP_SNAPPY,
  LISTENUP_SOFT,
  LISTENUP_SPRING,
  LiquidHeartButton,
  LiveSoundwaveBars,
  MagneticButton,
  RollingNumber,
  SquashToggleButton,
} from './ListenUpMotion';
import {
  MagicBallCard,
  MagicBallListeningResult,
  scoreDictationWords,
} from '../utils/magicBallTypes';
import { ListenUpWordDiff } from './ListenUpWordDiff';
import {
  CambridgeAccentMode,
  CambridgeVoiceInfo,
  inferCambridgeCourse,
  playCambridgeClip,
  prefetchCambridgeClip,
  stopCambridgePlayback,
  updateCambridgePlaybackRate,
} from '../utils/cambridgeAudioPlayer';
import { ClassroomTeam } from './flashcardGames/flashcardGameUtils';
import { FullscreenButton } from './FullscreenButton';
import listenUpCardImg from '../assets/images/cards/listen-up-card.jpg';

export interface MagicBallListeningSingleDeviceProps {
  brandName?: string;
  cards: MagicBallCard[];
  deckTitle: string;
  teams: ClassroomTeam[];
  activeTeamIndex: number;
  autoRotateTurn: boolean;
  onSelectActiveTeam: (idx: number) => void;
  onAdjustTeamScore: (idx: number, delta: number) => void;
  onRenameTeam: (idx: number, name: string) => void;
  onChangeTeamCount: (count: number) => void;
  onToggleAutoRotate: () => void;
  onResetScores: () => void;
  onOpenPodium: () => void;
  onAdvanceTurn: () => void;
  onBackToSetup: () => void;
  onPlaySfx: (
    type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick'
  ) => void;
}

function formatSec(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const MagicBallListeningSingleDevice: React.FC<
  MagicBallListeningSingleDeviceProps
> = ({
  brandName = 'ListenUp!',
  cards,
  deckTitle,
  teams,
  activeTeamIndex,
  autoRotateTurn,
  onSelectActiveTeam,
  onAdjustTeamScore,
  onRenameTeam,
  onChangeTeamCount,
  onToggleAutoRotate,
  onResetScores,
  onOpenPodium,
  onAdvanceTurn,
  onBackToSetup,
  onPlaySfx,
}) => {
  const [index, setIndex] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [result, setResult] = useState<MagicBallListeningResult | null>(null);
  const [speed, setSpeed] = useState<0.75 | 1 | 1.25>(1);
  const [accentMode, setAccentMode] = useState<CambridgeAccentMode>('auto');
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [actualDurationSec, setActualDurationSec] = useState<number | null>(null);
  const [activeVoiceInfo, setActiveVoiceInfo] = useState<CambridgeVoiceInfo | null>(null);
  const [audioError, setAudioError] = useState<string>('');
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [editingTeamIdx, setEditingTeamIdx] = useState<number | null>(null);
  const [editingTeamName, setEditingTeamName] = useState('');
  const [timerDurationSec, setTimerDurationSec] = useState<number>(30);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(30);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [slideDir, setSlideDir] = useState<number>(1);
  const [favoriteClipIds, setFavoriteClipIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem('listenup_fav_clips_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const toggleFavoriteClip = useCallback((clipId: string) => {
    if (!clipId) return;
    setFavoriteClipIds((prev) => {
      const next = { ...prev, [clipId]: !prev[clipId] };
      if (!next[clipId]) delete next[clipId];
      try {
        window.localStorage.setItem('listenup_fav_clips_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typedTextRef = useRef<string>('');
  useEffect(() => {
    typedTextRef.current = typedText;
  }, [typedText]);

  const currentCard = cards[index] || cards[0];
  const transcript = String(currentCard?.audioTranscript || currentCard?.word || '').trim();
  const inferredCourse = inferCambridgeCourse(
    deckTitle,
    currentCard?.ieltsSection,
    currentCard?.id
  );
  const maxDurationSec =
    actualDurationSec && actualDurationSec > 0.5
      ? actualDurationSec
      : Math.max(2.5, Number(currentCard?.audioDurationSec) || 4.5);

  const stopAudio = useCallback(() => {
    stopCambridgePlayback();
    setIsLoadingAudio(false);
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  // Prefetch current and next Cambridge studio clips so Play & Next Sentence feel instant
  useEffect(() => {
    if (transcript) {
      prefetchCambridgeClip({
        text: transcript,
        course: inferredCourse,
        section: currentCard?.ieltsSection || '',
        topic: currentCard?.ieltsTopic || '',
        clipId: currentCard?.id || '',
        accent: accentMode,
      });
    }
    if (cards.length > 1) {
      const nextCard = cards[(index + 1) % cards.length];
      const nextTranscript = String(nextCard?.audioTranscript || nextCard?.word || '').trim();
      if (nextTranscript) {
        prefetchCambridgeClip({
          text: nextTranscript,
          course: inferCambridgeCourse(deckTitle, nextCard?.ieltsSection, nextCard?.id),
          section: nextCard?.ieltsSection || '',
          topic: nextCard?.ieltsTopic || '',
          clipId: nextCard?.id || '',
          accent: accentMode,
        });
      }
    }
  }, [accentMode, cards, currentCard, deckTitle, index, inferredCourse, transcript]);

  const playClip = useCallback(
    (overrideSpeed?: 0.75 | 1 | 1.25, overrideAccent?: CambridgeAccentMode) => {
      if (!transcript) return;
      const activeSpeed = overrideSpeed ?? speed;
      const activeAccent = overrideAccent ?? accentMode;
      setAudioError('');
      setElapsedSec(0);

      void playCambridgeClip(
        {
          text: transcript,
          course: inferredCourse,
          section: currentCard?.ieltsSection || '',
          topic: currentCard?.ieltsTopic || '',
          clipId: currentCard?.id || '',
          accent: activeAccent,
        },
        {
          speed: activeSpeed,
          onLoading: (loading) => {
            setIsLoadingAudio(loading);
          },
          onStart: ({ durationSec, voiceInfo }) => {
            setIsLoadingAudio(false);
            setIsPlaying(true);
            setActualDurationSec(durationSec);
            setActiveVoiceInfo(voiceInfo);
          },
          onProgress: (elapsed, dur) => {
            setElapsedSec(elapsed);
            if (dur > 0.5) setActualDurationSec(dur);
          },
          onEnd: () => {
            setIsPlaying(false);
            setIsLoadingAudio(false);
          },
          onError: (message) => {
            setIsPlaying(false);
            setIsLoadingAudio(false);
            setAudioError(message);
          },
        }
      );
    },
    [accentMode, currentCard, inferredCourse, speed, transcript]
  );

  const goToIndex = (nextIdx: number) => {
    setSlideDir(nextIdx >= index ? 1 : -1);
    stopAudio();
    const clamped = ((nextIdx % cards.length) + cards.length) % cards.length;
    setIndex(clamped);
    setTypedText('');
    setResult(null);
    setElapsedSec(0);
    setActualDurationSec(null);
    setActiveVoiceInfo(null);
    setAudioError('');
    setTimerRunning(false);
    setTimerRemainingSec(timerDurationSec);
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleCheck = useCallback(() => {
    if (result) {
      goToIndex(index + 1);
      if (autoRotateTurn) onAdvanceTurn();
      return;
    }
    setTimerRunning(false);
    const graded = scoreDictationWords(typedTextRef.current, transcript);
    setResult(graded);
    if (graded.correctWordsCount > 0) {
      onAdjustTeamScore(activeTeamIndex, graded.correctWordsCount);
      onPlaySfx('match');
    } else {
      onPlaySfx('mismatch');
    }
  }, [activeTeamIndex, autoRotateTurn, index, onAdjustTeamScore, onAdvanceTurn, onPlaySfx, result, transcript]);

  // Countdown tick & auto-submit when time hits 0 in Single Device mode
  useEffect(() => {
    if (!timerRunning || result) return;
    if (timerRemainingSec <= 0) {
      setTimerRunning(false);
      handleCheck();
      return;
    }
    const t = window.setTimeout(() => {
      const next = timerRemainingSec - 1;
      setTimerRemainingSec(next);
      if (next > 0 && next <= 3) {
        onPlaySfx('tick');
      }
      if (next <= 0) {
        setTimerRunning(false);
        handleCheck();
      }
    }, 1000);
    return () => window.clearTimeout(t);
  }, [handleCheck, onPlaySfx, result, timerRemainingSec, timerRunning]);

  const adjustSingleTimer = (nextSec: number) => {
    const clamped = Math.max(5, Math.min(60, Math.round(nextSec)));
    setTimerDurationSec(clamped);
    setTimerRemainingSec(clamped);
  };

  const handleSkip = () => {
    onPlaySfx('flip');
    goToIndex(index + 1);
    if (autoRotateTurn) onAdvanceTurn();
  };

  const commitTeamRename = () => {
    if (editingTeamIdx !== null) {
      const clean = editingTeamName.trim();
      if (clean) onRenameTeam(editingTeamIdx, clean);
      setEditingTeamIdx(null);
      setEditingTeamName('');
    }
  };

  const progressPct = Math.min(100, Math.max(0, (elapsedSec / maxDurationSec) * 100));
  const activeTeam = teams[activeTeamIndex];
  const courseSubtitle = /flyers/i.test(deckTitle)
    ? 'Cambridge A2 Flyers Listening'
    : /\bket\b|a2 key/i.test(deckTitle)
    ? 'Cambridge A2 Key (KET) Listening'
    : /\bpet\b|b1 preliminary/i.test(deckTitle)
    ? 'Cambridge B1 Preliminary (PET) Listening'
    : 'Cambridge IELTS Listening';

  return (
    <MotionConfig reducedMotion="user">
    <div
      id="listen-up-single-stage"
      className="min-h-screen w-full flex flex-col bg-gradient-to-b from-[#d8ebff] via-[#e9f4ff] to-[#cfe5ff] text-[#0f295c] overflow-x-hidden relative select-none"
    >
      {/* Flowing pastel sky-blue wave background artwork matching mockup */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 w-full h-full z-0"
        aria-hidden="true"
      >
        <path
          d="M 0 190 Q 320 320 520 580 T 1050 900 L 0 900 Z"
          fill="#c4e0ff"
          opacity="0.45"
        />
        <path
          d="M 1440 160 Q 1120 340 1040 620 T 680 900 L 1440 900 Z"
          fill="#b9dbff"
          opacity="0.4"
        />
        <path
          d="M 0 540 Q 260 470 460 720 T 860 900 L 0 900 Z"
          fill="#aed5ff"
          opacity="0.32"
        />
        <path
          d="M 1440 580 Q 1240 540 1080 760 T 840 900 L 1440 900 Z"
          fill="#9ecbff"
          opacity="0.3"
        />
      </svg>

      {/* TOP DARK-NAVY HEADER BAR */}
      <header className="relative z-20 w-full bg-gradient-to-r from-[#0e2354] via-[#0c1f4c] to-[#0a1a40] text-white shadow-[0_4px_18px_rgba(10,26,64,0.28)] shrink-0">
        <div className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <MagneticButton
              type="button"
              onClick={() => {
                stopAudio();
                onBackToSetup();
              }}
              className="px-4 py-2 rounded-full bg-[#1d396e] hover:bg-[#264886] border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer shrink-0 shadow-sm"
            >
              <ArrowLeft size={15} />
              <span>Topics &amp; Mode</span>
            </MagneticButton>

            <img
              src={listenUpCardImg}
              alt={brandName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-2xl object-cover border-2 border-sky-300/75 shadow-md shrink-0"
            />

            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-black tracking-tight text-white truncate">
                {brandName} · {deckTitle}
              </h1>
              <p className="text-[11px] sm:text-xs font-medium text-sky-200/85 truncate">
                {courseSubtitle} · +1 pt per correct word · Continuous
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:block h-7 w-px bg-white/20" />
            <div className="hidden sm:flex items-center gap-2 select-none">
              <Headphones size={22} className="text-sky-300" strokeWidth={2.5} />
              <span className="text-lg sm:text-xl font-black tracking-tight">
                <span className="text-white">Listen</span>
                <span className="text-[#fbbf24]">Up!</span>
              </span>
            </div>
            <FullscreenButton
              targetId="listen-up-single-stage"
              className="!p-2 !rounded-full !bg-white/10 hover:!bg-white/20 !border !border-white/20 !text-white"
            />
          </div>
        </div>
      </header>

      {/* BRIGHT MODERN TEAM SCOREBOARD BAR */}
      <div className="relative z-20 w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-3.5 pb-1 flex flex-wrap items-center justify-between gap-3">
        {/* Team Pills with Spring Layout + Rolling Odometer Scores */}
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          {teams.map((team, idx) => {
            const isActive = idx === activeTeamIndex;
            const isEditing = editingTeamIdx === idx;
            return (
              <motion.div
                key={team.id}
                layout
                transition={LISTENUP_SPRING}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onSelectActiveTeam(idx)}
                className={`relative rounded-2xl px-3.5 py-2 flex items-center gap-3 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0c5ed6] to-[#1d74f2] text-white shadow-[0_6px_18px_rgba(12,94,214,0.34)] ring-2 ring-white/85'
                    : 'bg-[#545d87] hover:bg-[#49527a] text-white/95 shadow-sm'
                }`}
              >
                <motion.div
                  animate={isActive ? { rotate: [0, -10, 8, 0], scale: [1, 1.15, 1] } : { rotate: 0, scale: 1 }}
                  transition={{ duration: 0.4 }}
                  className="shrink-0"
                >
                  {isActive ? (
                    <Crown size={20} className="text-[#fcd34d] fill-[#fcd34d]" />
                  ) : (
                    <Users size={19} className="text-indigo-200" />
                  )}
                </motion.div>

                <div className="min-w-[78px] max-w-[140px]">
                  {isEditing ? (
                    <input
                      type="text"
                      value={editingTeamName}
                      autoFocus
                      maxLength={18}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEditingTeamName(e.target.value)}
                      onBlur={commitTeamRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitTeamRename();
                        if (e.key === 'Escape') {
                          setEditingTeamIdx(null);
                          setEditingTeamName('');
                        }
                      }}
                      className="w-full px-1.5 py-0.5 rounded bg-white text-[#0f295c] font-bold text-xs outline-none"
                    />
                  ) : (
                    <p
                      className="font-black text-sm leading-tight truncate"
                      title="Double-click to rename team"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingTeamIdx(idx);
                        setEditingTeamName(team.name);
                      }}
                    >
                      {team.name}
                    </p>
                  )}
                  <p
                    className={`text-[11px] font-semibold leading-tight ${
                      isActive ? 'text-sky-100' : 'text-indigo-200/85'
                    }`}
                  >
                    {isActive ? 'Active Turn' : 'Standby'}
                  </p>
                </div>

                <div
                  className="flex items-center gap-1.5 ml-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.84 }}
                    onClick={() => onAdjustTeamScore(idx, -1)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
                      isActive
                        ? 'bg-[#08449e]/80 hover:bg-[#063680] text-white'
                        : 'bg-[#3e4568] hover:bg-[#323857] text-white'
                    }`}
                    title="Subtract 1 point"
                  >
                    <Minus size={14} strokeWidth={2.8} />
                  </motion.button>
                  <span className="min-w-[26px] text-center font-black text-base tabular-nums">
                    <RollingNumber value={team.score} />
                  </span>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.84 }}
                    onClick={() => onAdjustTeamScore(idx, 1)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${
                      isActive
                        ? 'bg-[#08449e]/80 hover:bg-[#063680] text-white'
                        : 'bg-[#3e4568] hover:bg-[#323857] text-white'
                    }`}
                    title="Add 1 point"
                  >
                    <Plus size={14} strokeWidth={2.8} />
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Right Controls: Team Count, Auto Turn (Squash Toggle), Podium (Magnetic), Reset (Hold to Confirm) */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="hidden lg:block h-7 w-px bg-[#8cb5e6]/60 mx-1" />

          {/* Team Count Stepper */}
          <div className="rounded-2xl bg-[#2a3f6e] text-white px-3 py-2 flex items-center gap-2 shadow-sm">
            <User size={16} className="text-sky-200 shrink-0" />
            <motion.button
              type="button"
              whileTap={{ scale: 0.82 }}
              disabled={teams.length <= 2}
              onClick={() => onChangeTeamCount(Math.max(2, teams.length - 1))}
              className="w-6 h-6 rounded-full hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer transition"
              title="Fewer teams"
            >
              <Minus size={13} strokeWidth={2.8} />
            </motion.button>
            <span className="font-black text-sm tabular-nums min-w-[14px] text-center">
              <RollingNumber value={teams.length} />
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.82 }}
              disabled={teams.length >= 6}
              onClick={() => onChangeTeamCount(Math.min(6, teams.length + 1))}
              className="w-6 h-6 rounded-full hover:bg-white/15 disabled:opacity-35 flex items-center justify-center cursor-pointer transition"
              title="More teams"
            >
              <Plus size={13} strokeWidth={2.8} />
            </motion.button>
          </div>

          {/* Auto Turn Toggle with Elastic Toggle Squash */}
          <SquashToggleButton
            active={autoRotateTurn}
            onClick={onToggleAutoRotate}
            className={`px-4 py-2 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors shadow-sm ${
              autoRotateTurn
                ? 'bg-[#0e936a] hover:bg-[#0b7e5a] text-white'
                : 'bg-[#64748b] hover:bg-[#475569] text-white/90'
            }`}
            title="Automatically rotate turn after each sentence"
          >
            <motion.span
              animate={{ rotate: autoRotateTurn ? 180 : 0 }}
              transition={LISTENUP_SNAPPY}
              className="inline-flex"
            >
              <Shuffle size={15} />
            </motion.span>
            <span>Auto Turn</span>
          </SquashToggleButton>

          {/* Podium Button (Magnetic) */}
          <MagneticButton
            type="button"
            onClick={onOpenPodium}
            className="px-4 py-2 rounded-2xl bg-gradient-to-b from-[#fde047] to-[#facc15] hover:brightness-105 text-[#172554] font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Trophy size={15} strokeWidth={2.5} />
            <span>Podium</span>
          </MagneticButton>

          {/* Reset Scores Button — Hold to Confirm (prevents accidental score reset) */}
          <HoldToConfirmButton
            onConfirm={onResetScores}
            holdDurationMs={700}
            hintText="Hold to reset scores"
            title="Hold to reset all team scores"
            className="w-9 h-9 rounded-full bg-[#2a3f6e] hover:bg-[#1e3159] text-white flex items-center justify-center cursor-pointer shadow-sm"
          >
            <RotateCcw size={16} />
          </HoldToConfirmButton>
        </div>
      </div>

      {/* MAIN CRISP WHITE LISTENING CARD */}
      <main className="relative z-10 flex-1 w-full max-w-[1000px] mx-auto px-4 sm:px-6 py-5 sm:py-8 flex flex-col justify-center">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={LISTENUP_SOFT}
          className="w-full rounded-[28px] bg-white border border-sky-100 shadow-[0_22px_55px_rgba(14,45,105,0.12)] p-5 sm:p-8 space-y-5"
        >
          {/* Card Header Row: Navigation Counter + Context Badges + Liquid Heart */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.88 }}
                transition={LISTENUP_SNAPPY}
                onClick={() => goToIndex(index - 1)}
                className="w-10 h-10 rounded-full bg-[#edf4ff] hover:bg-[#dbeafe] text-[#0f295c] flex items-center justify-center cursor-pointer"
                title="Previous clip"
              >
                <ChevronLeft size={20} strokeWidth={2.5} />
              </motion.button>
              <span className="font-black text-xl sm:text-2xl text-[#0f295c] tabular-nums tracking-tight inline-flex items-center gap-1">
                <RollingNumber value={index + 1} />
                <span>/ {cards.length}</span>
              </span>
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.88 }}
                transition={LISTENUP_SNAPPY}
                onClick={() => goToIndex(index + 1)}
                className="w-10 h-10 rounded-full bg-[#edf4ff] hover:bg-[#dbeafe] text-[#0f295c] flex items-center justify-center cursor-pointer"
                title="Next clip"
              >
                <ChevronRight size={20} strokeWidth={2.5} />
              </motion.button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={currentCard?.id || index}
                  initial={{ opacity: 0, x: slideDir * 16, filter: 'blur(3px)' }}
                  animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: -slideDir * 16, filter: 'blur(3px)' }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-wrap items-center gap-2"
                >
                  {currentCard?.ieltsSection && (
                    <span className="px-4 py-1.5 rounded-full bg-[#1062e6] text-white shadow-xs inline-flex items-center gap-1.5">
                      <Headphones size={14} strokeWidth={2.5} />
                      <span>{currentCard.ieltsSection}</span>
                    </span>
                  )}
                  {currentCard?.ieltsTopic && (
                    <span className="px-4 py-1.5 rounded-full bg-[#eef5ff] border border-[#d6e6ff] text-[#0f295c] inline-flex items-center gap-1.5">
                      <MapPin size={14} className="text-[#1062e6]" />
                      <span>{currentCard.ieltsTopic}</span>
                    </span>
                  )}
                </motion.div>
              </AnimatePresence>
              {activeTeam && (
                <span className="px-4 py-1.5 rounded-full bg-[#fef0b8] border border-[#f5db7b] text-[#172554] inline-flex items-center gap-1.5">
                  <Users size={14} className="text-[#92400e]" />
                  <span>{activeTeam.name}&apos;s Turn</span>
                </span>
              )}
              {currentCard?.id && (
                <LiquidHeartButton
                  liked={Boolean(favoriteClipIds[currentCard.id])}
                  onToggle={() => toggleFavoriteClip(currentCard.id)}
                  size={17}
                  className="w-9 h-9 rounded-full bg-[#eef5ff] hover:bg-rose-50 border border-[#d6e6ff] hover:border-rose-300"
                  title={
                    favoriteClipIds[currentCard.id]
                      ? 'Remove from favorites'
                      : 'Favorite this clip'
                  }
                />
              )}
            </div>
          </div>

          {/* Audio Player Strip (Magnetic Play + Skeleton Handoff + Live Soundwave + Origin-Aware Speed Menu) */}
          <div className="space-y-2">
            <div className="rounded-2xl bg-[#eef5ff] border border-[#d4e5ff] px-4 sm:px-5 py-3.5 flex items-center gap-3.5 sm:gap-4">
              <MagneticButton
                type="button"
                strength={0.28}
                onClick={() => (isPlaying || isLoadingAudio ? stopAudio() : playClip())}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow-[0_6px_16px_rgba(16,98,230,0.34)] ${
                  isPlaying || isLoadingAudio
                    ? 'bg-gradient-to-b from-[#0ea5e9] to-[#0284c7] text-white'
                    : 'bg-gradient-to-b from-[#1a74f6] to-[#0a52cc] hover:brightness-110 text-white'
                }`}
                title={
                  isLoadingAudio
                    ? 'Preparing Cambridge voice...'
                    : isPlaying
                    ? 'Stop audio'
                    : 'Play Cambridge voice'
                }
              >
                <AnimatePresence mode="wait" initial={false}>
                  {isLoadingAudio ? (
                    <motion.span
                      key="load"
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.6, opacity: 0 }}
                      transition={{ duration: 0.14 }}
                    >
                      <Loader2 size={22} className="animate-spin" />
                    </motion.span>
                  ) : isPlaying ? (
                    <motion.span
                      key="stop"
                      initial={{ scale: 0.6, opacity: 0, rotate: -20 }}
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0.6, opacity: 0, rotate: 20 }}
                      transition={LISTENUP_SNAPPY}
                    >
                      <Square size={18} className="fill-white" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="play"
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.6, opacity: 0 }}
                      transition={LISTENUP_SNAPPY}
                    >
                      <Play size={22} className="fill-white ml-0.5" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </MagneticButton>

              {/* Skeleton Handoff: Loading Shimmer Skeleton -> Live Scrubber + Soundwave */}
              <div className="flex-1 flex items-center gap-3.5 min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                  {isLoadingAudio ? (
                    <motion.div
                      key="audio-skeleton"
                      initial={{ opacity: 0, scaleY: 0.8 }}
                      animate={{ opacity: 1, scaleY: 1 }}
                      exit={{ opacity: 0, scaleY: 0.8 }}
                      transition={{ duration: 0.18 }}
                      className="flex-1 flex items-center gap-3"
                    >
                      <LiveSoundwaveBars state="loading" barCount={5} />
                      <div className="relative flex-1 h-2.5 rounded-full bg-sky-200/80 overflow-hidden">
                        <motion.div
                          className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-sky-500/60 to-transparent"
                          animate={{ x: ['-100%', '260%'] }}
                          transition={{ duration: 1.05, repeat: Infinity, ease: 'easeInOut' }}
                        />
                      </div>
                      <span className="text-xs font-black text-[#1062e6] whitespace-nowrap">
                        Preparing...
                      </span>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="audio-live"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="flex-1 flex items-center gap-3.5 min-w-0"
                    >
                      <LiveSoundwaveBars
                        state={isPlaying ? 'playing' : 'idle'}
                        barCount={5}
                        className="hidden sm:inline-flex shrink-0"
                      />
                      <span className="font-bold text-sm sm:text-base text-[#0f295c] shrink-0 tabular-nums">
                        {formatSec(elapsedSec)} / {formatSec(maxDurationSec)}
                      </span>
                      <div className="relative flex-1 h-2 rounded-full bg-[#c5d7ef] overflow-visible">
                        <div
                          className="h-full rounded-full bg-[#1062e6] transition-all duration-75"
                          style={{ width: `${progressPct}%` }}
                        />
                        <motion.div
                          animate={{ scale: isPlaying ? 1.15 : 1 }}
                          transition={LISTENUP_SNAPPY}
                          className="w-5 h-5 rounded-full bg-white border border-sky-200 shadow-[0_2px_8px_rgba(15,41,92,0.28)] absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
                          style={{ left: `${progressPct}%` }}
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <SquashToggleButton
                  active={accentMode !== 'auto'}
                  onClick={() => {
                    const nextAccent: CambridgeAccentMode =
                      accentMode === 'auto' ? 'uk' : accentMode === 'uk' ? 'au' : 'auto';
                    setAccentMode(nextAccent);
                    if (isPlaying) {
                      playClip(speed, nextAccent);
                    }
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sky-50 border border-[#cddff7] text-xs font-extrabold text-[#1e3a8a] shadow-xs cursor-pointer"
                  title="Switch Cambridge exam accent (Auto Exam Mix / British RP / Australian)"
                >
                  <Volume2 size={14} className="text-[#1062e6]" />
                  <span>
                    {accentMode === 'auto'
                      ? activeVoiceInfo?.accentLabel ||
                        (inferredCourse === 'ielts' ? 'Cambridge Auto' : 'British RP')
                      : accentMode === 'uk'
                      ? 'British RP'
                      : 'Australian'}
                  </span>
                </SquashToggleButton>

                {/* Origin-Aware Speed Menu */}
                <div className="relative">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => setShowSpeedMenu((prev) => !prev)}
                    className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-[#cddff7] font-black text-sm text-[#0f295c] shadow-xs cursor-pointer flex items-center gap-1.5 transition"
                  >
                    <span>{speed}x</span>
                    <motion.span
                      animate={{ rotate: showSpeedMenu ? 180 : 0 }}
                      transition={LISTENUP_SNAPPY}
                      className="inline-flex"
                    >
                      <ChevronDown size={15} className="text-[#4b6285]" />
                    </motion.span>
                  </motion.button>
                  <AnimatePresence>
                    {showSpeedMenu && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.65, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.72, y: -6 }}
                        transition={LISTENUP_SNAPPY}
                        style={{ transformOrigin: 'top right' }}
                        className="absolute right-0 mt-1.5 rounded-xl bg-white border border-[#cddff7] shadow-xl py-1 z-30 min-w-[92px] overflow-hidden"
                      >
                        {([0.75, 1, 1.25] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => {
                              setSpeed(s);
                              updateCambridgePlaybackRate(s);
                              setShowSpeedMenu(false);
                            }}
                            className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm font-bold hover:bg-[#eef5ff] cursor-pointer flex items-center justify-between ${
                              speed === s ? 'text-[#1062e6] bg-[#eef5ff]/60' : 'text-[#0f295c]'
                            }`}
                          >
                            <span>{s}x</span>
                            {speed === s && <Check size={13} strokeWidth={3} />}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <AnimatePresence>
              {audioError && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold text-rose-700"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{audioError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => playClip()}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] cursor-pointer shrink-0"
                  >
                    Retry
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Dictation Textarea Box */}
          <div className="space-y-2.5">
            <div className="rounded-2xl bg-[#f1f6fd] border-2 border-[#a8c7f5] focus-within:border-[#1062e6] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(16,98,230,0.1)] px-4 py-3.5 flex items-start gap-3 transition">
              <Pencil size={20} className="text-[#1e3a8a] mt-1 shrink-0" />
              <textarea
                ref={textareaRef}
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleCheck();
                  }
                }}
                disabled={Boolean(result)}
                placeholder="Type what you hear..."
                rows={3}
                className="w-full bg-transparent text-lg sm:text-xl font-semibold text-[#0f295c] placeholder:text-[#7c94b8] placeholder:italic outline-none resize-none disabled:opacity-80"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#4b6285]">
                <Info size={15} className="text-[#4b6285] shrink-0" />
                <span>
                  {typedText.trim()
                    ? `${typedText.trim().split(/\s+/).length} words typed`
                    : 'Click Play to listen, then type every word you hear'}
                </span>
              </div>
              <motion.button
                type="button"
                whileHover={{ x: 1 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => playClip()}
                className="inline-flex items-center gap-1.5 text-[#0e5cd8] hover:text-[#0842a4] font-black text-sm cursor-pointer transition"
              >
                <Volume2 size={17} />
                <span>Replay Clip</span>
              </motion.button>
            </div>
          </div>

          {/* Action Buttons: Magnetic Check, Modifiable Countdown (Rolling Digits), Skip */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <MagneticButton
              type="button"
              onClick={handleCheck}
              className="px-8 py-3 rounded-2xl bg-gradient-to-b from-[#166ef4] to-[#0a51c9] hover:brightness-110 text-white font-black text-base sm:text-lg shadow-[0_6px_18px_rgba(16,98,230,0.3)] cursor-pointer flex items-center gap-2.5"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={result ? 'next' : 'check'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex items-center gap-2.5"
                >
                  {result ? <ArrowRight size={19} strokeWidth={2.8} /> : <Check size={19} strokeWidth={3} />}
                  <span>{result ? 'Next Sentence' : 'Check'}</span>
                </motion.span>
              </AnimatePresence>
            </MagneticButton>

            {!result && (
              <motion.div
                layout
                transition={LISTENUP_SPRING}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border-2 shadow-xs transition-colors ${
                  timerRunning && timerRemainingSec <= 5
                    ? 'bg-rose-50 border-rose-400 text-rose-700'
                    : timerRunning
                    ? 'bg-[#eff6ff] border-[#166ef4] text-[#0f295c]'
                    : 'bg-[#fef9db] border-[#f5d142] text-[#172554]'
                }`}
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.84 }}
                  disabled={timerDurationSec <= 5}
                  onClick={() => adjustSingleTimer(timerDurationSec - 5)}
                  className="w-7 h-7 rounded-xl bg-white/85 hover:bg-white border border-black/10 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  title="Decrease countdown (-5s)"
                >
                  <Minus size={14} strokeWidth={3} />
                </motion.button>
                <span className="inline-flex items-center gap-1.5 px-2 font-mono font-black text-base tabular-nums">
                  <Clock
                    size={15}
                    className={
                      timerRunning && timerRemainingSec <= 5
                        ? 'text-rose-600 animate-pulse'
                        : timerRunning
                        ? 'text-[#1062e6]'
                        : 'text-amber-700'
                    }
                  />
                  <RollingNumber value={formatSec(timerRemainingSec)} />
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.84 }}
                  disabled={timerDurationSec >= 60}
                  onClick={() => adjustSingleTimer(timerDurationSec + 5)}
                  className="w-7 h-7 rounded-xl bg-white/85 hover:bg-white border border-black/10 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                  title="Increase countdown (+5s, max 1:00)"
                >
                  <Plus size={14} strokeWidth={3} />
                </motion.button>
                <SquashToggleButton
                  active={timerRunning}
                  onClick={() => {
                    if (timerRunning) {
                      setTimerRunning(false);
                    } else {
                      if (timerRemainingSec <= 0) setTimerRemainingSec(timerDurationSec);
                      setTimerRunning(true);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1 cursor-pointer transition-colors ${
                    timerRunning
                      ? 'bg-amber-500 hover:bg-amber-600 text-white'
                      : 'bg-[#1062e6] hover:bg-[#0a51c9] text-white'
                  }`}
                >
                  {timerRunning ? (
                    <>
                      <Pause size={13} className="fill-white" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play size={13} className="fill-white" />
                      <span>Start</span>
                    </>
                  )}
                </SquashToggleButton>
              </motion.div>
            )}

            {!result && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.94 }}
                transition={LISTENUP_SNAPPY}
                onClick={handleSkip}
                className="px-7 py-3 rounded-2xl bg-gradient-to-b from-white to-[#eef4fc] hover:from-[#f8fbff] hover:to-[#e3eefc] border-2 border-[#c8dbf5] text-[#0f295c] font-black text-base sm:text-lg shadow-xs cursor-pointer flex items-center gap-2"
              >
                <SkipForward size={18} />
                <span>Skip</span>
              </motion.button>
            )}
          </div>

          {/* Word-by-word Check Result (Spring Unfold Reveal) */}
          <AnimatePresence>
            {result && (
              <motion.div
                key={`result-${index}`}
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={LISTENUP_SPRING}
                className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3 ${
                  result.allCorrect
                    ? 'bg-emerald-50 border-emerald-300'
                    : result.correctWordsCount > 0
                    ? 'bg-sky-50 border-sky-300'
                    : 'bg-rose-50 border-rose-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black text-base">
                    <motion.span
                      initial={{ scale: 0.3, rotate: -25 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={LISTENUP_SNAPPY}
                      className="inline-flex"
                    >
                      {result.allCorrect ? (
                        <Check size={20} className="text-emerald-600" strokeWidth={3} />
                      ) : (
                        <X size={20} className="text-rose-600" strokeWidth={3} />
                      )}
                    </motion.span>
                    <span
                      className={
                        result.allCorrect
                          ? 'text-emerald-800'
                          : result.correctWordsCount > 0
                          ? 'text-[#0f295c]'
                          : 'text-rose-800'
                      }
                    >
                      {result.allCorrect
                        ? 'Perfect! Every word is correct!'
                        : `${result.correctWordsCount} / ${result.totalWordsCount} words correct`}
                    </span>
                  </div>
                  <motion.span
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={LISTENUP_SNAPPY}
                    className="px-3.5 py-1 rounded-full bg-[#fde047] border border-[#eab308] text-[#172554] font-black text-xs shadow-xs"
                  >
                    +{result.correctWordsCount} {result.correctWordsCount === 1 ? 'pt' : 'pts'}
                  </motion.span>
                </div>

                <ListenUpWordDiff result={result} theme="light" />

                <p className="text-xs sm:text-sm font-bold text-[#4b6285] pt-2 border-t border-slate-200/80">
                  Full Sentence: <span className="text-[#0f295c] font-black">{transcript}</span>
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </main>
    </div>
    </MotionConfig>
  );
};

export default MagicBallListeningSingleDevice;
