import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Home,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CutawayHouseBoard,
  PlacedCharacter,
} from '../components/familyHouse/CutawayHouseBoard';
import {
  FAMILY_MEMBERS,
  FamilyMemberId,
  GAME_MODES,
  GameModeId,
  HideSpot,
  HouseTask,
  MEMBER_BY_ID,
  PRAISE_MESSAGES,
  ROOMS,
  ROOM_BY_ID,
  RoomId,
  familyHouseAudio,
  generateDragRoundTasks,
  generateHideSeekSpots,
  generateListenRoundTasks,
  generateRushTask,
} from '../components/familyHouse/familyHouseData';
import { familyHouseCardImg } from '../data/gameCardArt';

interface FamilyHouseProps {
  onBack?: () => void;
}

interface DragState {
  memberId: FamilyMemberId;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  isDragging: boolean;
}

interface ConfettiPiece {
  id: number;
  left: number;
  color: string;
  delay: number;
  rotation: number;
  size: number;
}

const CONFETTI_COLORS = [
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
  '#eab308',
];

const RUSH_DURATION_SECONDS = 60;
const HIDE_PEEK_SECONDS = 4;

function createConfetti(count = 24): ConfettiPiece[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: Date.now() + idx,
    left: 6 + Math.random() * 88,
    color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    delay: Math.random() * 0.35,
    rotation: Math.floor(Math.random() * 360),
    size: 8 + Math.floor(Math.random() * 8),
  }));
}

export const FamilyHouse: React.FC<FamilyHouseProps> = ({ onBack }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastHoveredRoomRef = useRef<RoomId | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);

  const [screen, setScreen] = useState<'menu' | 'play'>('menu');
  const [mode, setMode] = useState<GameModeId>('drag');

  // Shared game progress
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [roundNumber, setRoundNumber] = useState(1);
  const [roundComplete, setRoundComplete] = useState(false);
  const [placedCharacters, setPlacedCharacters] = useState<PlacedCharacter[]>([]);

  // Mode 1 (Drag & Drop) & Mode 4 (Listen & Find)
  const [tasks, setTasks] = useState<HouseTask[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);

  // Mode 2 (Hide & Seek memory game)
  const [hideSpots, setHideSpots] = useState<HideSpot[]>([]);
  const [hidePhase, setHidePhase] = useState<'peek' | 'find'>('peek');
  const [peekCountdown, setPeekCountdown] = useState(HIDE_PEEK_SECONDS);
  const [targetSpotIndex, setTargetSpotIndex] = useState(0);

  // Mode 3 (Speed Rush 60s arcade)
  const [rushQueue, setRushQueue] = useState<HouseTask[]>([]);
  const [rushTimeLeft, setRushTimeLeft] = useState(RUSH_DURATION_SECONDS);
  const [rushFoundCount, setRushFoundCount] = useState(0);

  // Audio & UI state
  const [muted, setMuted] = useState(false);
  const [slowSpeech, setSlowSpeech] = useState(false);
  const [revealListenHint, setRevealListenHint] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Drag & click selection
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoveredRoomId, setHoveredRoomId] = useState<RoomId | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<FamilyMemberId | null>(null);
  const [bouncingBackMemberId, setBouncingBackMemberId] = useState<FamilyMemberId | null>(null);

  // Feedback
  const [recentSuccessRoomId, setRecentSuccessRoomId] = useState<RoomId | null>(null);
  const [recentWrongRoomId, setRecentWrongRoomId] = useState<RoomId | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'retry';
    text: string;
  } | null>(null);
  const [confettiPieces, setConfettiPieces] = useState<ConfettiPiece[]>([]);

  const currentModeDef = useMemo(
    () => GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0],
    [mode],
  );

  const activeTask =
    mode === 'drag' || mode === 'listen' ? tasks[currentIndex] : undefined;

  const activeHideSpot =
    mode === 'hide-seek' && hidePhase === 'find'
      ? hideSpots[targetSpotIndex]
      : undefined;

  const placedMemberMap = useMemo(() => {
    const map = new Map<FamilyMemberId, RoomId>();
    placedCharacters.forEach((p) => map.set(p.memberId, p.roomId));
    return map;
  }, [placedCharacters]);

  // For Hide & Seek: close curtains over rooms whose hiding member is not yet found
  const curtainClosedRoomIds = useMemo<RoomId[]>(() => {
    if (mode !== 'hide-seek' || hidePhase !== 'find') return [];
    return ROOMS.map((r) => r.id).filter((roomId) => {
      const spot = hideSpots.find((s) => s.roomId === roomId);
      return !spot || !spot.found;
    });
  }, [mode, hidePhase, hideSpots]);

  const clearTimers = useCallback(() => {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    familyHouseAudio.muted = muted;
    if (muted) familyHouseAudio.stopSpeech();
  }, [muted]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      clearTimers();
      familyHouseAudio.stopSpeech();
    };
  }, [clearTimers]);

  const triggerConfetti = useCallback((count = 20) => {
    setConfettiPieces(createConfetti(count));
    window.setTimeout(() => setConfettiPieces([]), 1600);
  }, []);

  const showTempFeedback = useCallback(
    (type: 'success' | 'retry', text: string, ms = 1100) => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      setFeedbackBanner({ type, text });
      feedbackTimerRef.current = window.setTimeout(() => setFeedbackBanner(null), ms);
    },
    [],
  );

  // Start / restart any of the 4 distinct modes
  const startMode = useCallback(
    (selectedMode: GameModeId, keepScore = false) => {
      clearTimers();
      familyHouseAudio.stopSpeech();
      setMode(selectedMode);
      setRoundComplete(false);
      setRevealListenHint(false);
      setSelectedMemberId(null);
      setDragState(null);
      setHoveredRoomId(null);
      setFeedbackBanner(null);
      setRecentSuccessRoomId(null);
      setRecentWrongRoomId(null);
      setConfettiPieces([]);
      setStreak(0);
      setCompletedCount(0);
      setCurrentIndex(0);

      const nextRound = keepScore ? roundNumber + 1 : 1;
      if (!keepScore) {
        setScore(0);
        setRoundNumber(1);
      } else {
        setRoundNumber(nextRound);
      }

      if (selectedMode === 'drag') {
        setPlacedCharacters([]);
        setTasks(generateDragRoundTasks(6));
      } else if (selectedMode === 'hide-seek') {
        const spotCount = Math.min(3 + nextRound, 6);
        const spots = generateHideSeekSpots(spotCount);
        setHideSpots(spots);
        setHidePhase('peek');
        setPeekCountdown(HIDE_PEEK_SECONDS);
        setTargetSpotIndex(0);
        setPlacedCharacters(
          spots.map((s) => ({
            memberId: s.memberId,
            roomId: s.roomId,
            placedAt: Date.now(),
          })),
        );
        familyHouseAudio.playPeek();
      } else if (selectedMode === 'rush') {
        setPlacedCharacters([]);
        setRushTimeLeft(RUSH_DURATION_SECONDS);
        setRushFoundCount(0);
        const used = new Set<FamilyMemberId>();
        const initial: HouseTask[] = [];
        for (let i = 0; i < 3; i++) {
          const t = generateRushTask(used);
          used.add(t.memberId);
          initial.push(t);
        }
        setRushQueue(initial);
      } else if (selectedMode === 'listen') {
        setPlacedCharacters([]);
        setTasks(generateListenRoundTasks(6));
      }

      setScreen('play');
    },
    [clearTimers, roundNumber],
  );

  // Auto-speak prompts for Drag, Listen, and Hide & Seek find phase
  useEffect(() => {
    if (screen !== 'play' || roundComplete) return;

    if ((mode === 'drag' || mode === 'listen') && activeTask) {
      const t = window.setTimeout(() => {
        familyHouseAudio.speak(activeTask.spokenText, { slow: slowSpeech });
      }, 220);
      return () => window.clearTimeout(t);
    }

    if (mode === 'hide-seek' && hidePhase === 'find' && activeHideSpot) {
      const m = MEMBER_BY_ID[activeHideSpot.memberId];
      const t = window.setTimeout(() => {
        familyHouseAudio.speak(`Where is ${m.speakName}?`, { slow: slowSpeech });
      }, 220);
      return () => window.clearTimeout(t);
    }
  }, [
    screen,
    roundComplete,
    mode,
    activeTask?.id,
    hidePhase,
    activeHideSpot?.memberId,
    slowSpeech,
  ]);

  // Hide & Seek peek countdown timer
  useEffect(() => {
    if (screen !== 'play' || mode !== 'hide-seek' || hidePhase !== 'peek' || roundComplete) {
      return;
    }
    if (peekCountdown <= 0) {
      setHidePhase('find');
      familyHouseAudio.playPeek();
      return;
    }
    const timer = window.setTimeout(() => {
      familyHouseAudio.playTick(peekCountdown <= 2);
      setPeekCountdown((c) => c - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [screen, mode, hidePhase, peekCountdown, roundComplete]);

  // Speed Rush 60s countdown timer
  useEffect(() => {
    if (screen !== 'play' || mode !== 'rush' || roundComplete) return;
    if (rushTimeLeft <= 0) {
      setRoundComplete(true);
      familyHouseAudio.playVictory();
      triggerConfetti(42);
      familyHouseAudio.speak(`Time's up! You placed ${rushFoundCount} family members!`);
      return;
    }
    const timer = window.setTimeout(() => {
      if (rushTimeLeft <= 5) {
        familyHouseAudio.playTick(true);
      }
      setRushTimeLeft((t) => t - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [screen, mode, rushTimeLeft, roundComplete, rushFoundCount, triggerConfetti]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore iframe fullscreen errors
    }
  };

  // Handle tapping a room (primary mechanic in Hide & Seek, accessibility fallback elsewhere)
  const handleRoomTap = useCallback(
    (roomId: RoomId) => {
      if (roundComplete) return;

      if (mode === 'hide-seek') {
        if (hidePhase !== 'find' || !activeHideSpot) return;

        if (activeHideSpot.roomId === roomId) {
          const praise =
            PRAISE_MESSAGES[Math.floor(Math.random() * PRAISE_MESSAGES.length)];
          const updatedSpots = hideSpots.map((s, idx) =>
            idx === targetSpotIndex ? { ...s, found: true } : s,
          );
          const nextUnfoundIdx = updatedSpots.findIndex((s) => !s.found);
          const newStreak = streak + 1;
          const bonus = newStreak >= 3 ? 5 : 0;

          familyHouseAudio.playSuccess();
          setHideSpots(updatedSpots);
          setStreak(newStreak);
          setScore((prev) => prev + 10 + bonus);
          setRecentSuccessRoomId(roomId);
          triggerConfetti(18);
          showTempFeedback('success', bonus > 0 ? `${praise} +${10 + bonus}` : praise);

          window.setTimeout(() => {
            setRecentSuccessRoomId((cur) => (cur === roomId ? null : cur));
          }, 950);

          if (nextUnfoundIdx === -1) {
            advanceTimerRef.current = window.setTimeout(() => {
              setScore((prev) => prev + 20);
              setRoundComplete(true);
              familyHouseAudio.playVictory();
              triggerConfetti(45);
              familyHouseAudio.speak('You found everyone!');
            }, 850);
          } else {
            advanceTimerRef.current = window.setTimeout(() => {
              setTargetSpotIndex(nextUnfoundIdx);
            }, 700);
          }
        } else {
          familyHouseAudio.playTryAgain();
          setStreak(0);
          setRecentWrongRoomId(roomId);
          showTempFeedback('retry', 'Try again!');
          window.setTimeout(() => {
            setRecentWrongRoomId((cur) => (cur === roomId ? null : cur));
          }, 500);
        }
        return;
      }

      // Click-to-place fallback when a character is selected in Drag/Rush/Listen modes
      if (selectedMemberId) {
        evaluatePlacement(selectedMemberId, roomId);
      }
    },
    [
      roundComplete,
      mode,
      hidePhase,
      activeHideSpot,
      hideSpots,
      targetSpotIndex,
      streak,
      selectedMemberId,
      triggerConfetti,
      showTempFeedback,
    ],
  );

  // Evaluate dragging a character into a room (Drag, Speed Rush, Listen)
  const evaluatePlacement = useCallback(
    (memberId: FamilyMemberId, roomId: RoomId) => {
      if (roundComplete || mode === 'hide-seek') return;

      // Speed Rush: match ANY of the 3 active tickets!
      if (mode === 'rush') {
        const matched = rushQueue.find(
          (t) => t.memberId === memberId && t.roomId === roomId,
        );
        if (matched) {
          const newStreak = streak + 1;
          const points = 10 + Math.min(newStreak - 1, 4) * 5;
          const praise =
            PRAISE_MESSAGES[Math.floor(Math.random() * PRAISE_MESSAGES.length)];

          familyHouseAudio.playSuccess();
          setStreak(newStreak);
          setScore((prev) => prev + points);
          setRushFoundCount((c) => c + 1);
          setSelectedMemberId(null);
          setRecentSuccessRoomId(roomId);
          triggerConfetti(14);
          showTempFeedback('success', `${praise} +${points}`, 850);

          // Briefly show placed character, keep house fresh if crowded
          setPlacedCharacters((prev) => {
            const next = [
              ...prev.filter((p) => p.memberId !== memberId),
              { memberId, roomId, placedAt: Date.now() },
            ];
            return next.length > 5 ? next.slice(next.length - 4) : next;
          });

          // Replace matched ticket with a brand-new random one
          const remaining = rushQueue.filter((t) => t.id !== matched.id);
          const used = new Set(remaining.map((t) => t.memberId));
          used.add(memberId);
          setRushQueue([...remaining, generateRushTask(used)]);

          window.setTimeout(() => {
            setRecentSuccessRoomId((cur) => (cur === roomId ? null : cur));
          }, 700);
        } else {
          familyHouseAudio.playTryAgain();
          setStreak(0);
          setRecentWrongRoomId(roomId);
          setBouncingBackMemberId(memberId);
          showTempFeedback('retry', 'Try again!', 800);
          window.setTimeout(() => {
            setRecentWrongRoomId((cur) => (cur === roomId ? null : cur));
            setBouncingBackMemberId((cur) => (cur === memberId ? null : cur));
          }, 480);
        }
        return;
      }

      // Drag & Drop or Listen & Find
      if (!activeTask) return;
      if (activeTask.memberId === memberId && activeTask.roomId === roomId) {
        const praise =
          PRAISE_MESSAGES[Math.floor(Math.random() * PRAISE_MESSAGES.length)];

        familyHouseAudio.playSuccess();
        setPlacedCharacters((prev) => [
          ...prev.filter((p) => p.memberId !== memberId),
          { memberId, roomId, placedAt: Date.now() },
        ]);
        const nextCount = completedCount + 1;
        setCompletedCount(nextCount);
        setStreak((s) => s + 1);
        setScore((prev) => prev + 10);
        setSelectedMemberId(null);
        setRevealListenHint(false);
        setRecentSuccessRoomId(roomId);
        triggerConfetti(18);
        showTempFeedback('success', praise, 1000);

        window.setTimeout(() => {
          setRecentSuccessRoomId((cur) => (cur === roomId ? null : cur));
        }, 900);

        if (nextCount >= tasks.length) {
          advanceTimerRef.current = window.setTimeout(() => {
            setScore((prev) => prev + 20);
            setRoundComplete(true);
            familyHouseAudio.playVictory();
            triggerConfetti(44);
            familyHouseAudio.speak('Amazing! Everyone is in the house!');
          }, 800);
        } else {
          advanceTimerRef.current = window.setTimeout(() => {
            setCurrentIndex((idx) => idx + 1);
          }, 820);
        }
      } else {
        familyHouseAudio.playTryAgain();
        setStreak(0);
        setRecentWrongRoomId(roomId);
        setBouncingBackMemberId(memberId);
        showTempFeedback('retry', 'Try again!', 950);
        window.setTimeout(() => {
          setRecentWrongRoomId((cur) => (cur === roomId ? null : cur));
          setBouncingBackMemberId((cur) => (cur === memberId ? null : cur));
        }, 500);
      }
    },
    [
      roundComplete,
      mode,
      rushQueue,
      streak,
      activeTask,
      completedCount,
      tasks.length,
      triggerConfetti,
      showTempFeedback,
    ],
  );

  const findRoomAtPoint = useCallback((clientX: number, clientY: number): RoomId | null => {
    const roomEls = document.querySelectorAll<HTMLElement>('[data-room-id]');
    for (const el of roomEls) {
      const rect = el.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return el.dataset.roomId as RoomId;
      }
    }
    return null;
  }, []);

  const handleCharacterPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    memberId: FamilyMemberId,
  ) => {
    if (roundComplete || mode === 'hide-seek') return;
    if (mode !== 'rush' && placedMemberMap.has(memberId)) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    familyHouseAudio.playPickup();

    setDragState({
      memberId,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      isDragging: false,
    });
  };

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerId !== dragState.pointerId) return;
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      const nowDragging = dragState.isDragging || dist > 6;

      setDragState((prev) =>
        prev ? { ...prev, x: e.clientX, y: e.clientY, isDragging: nowDragging } : null,
      );

      if (nowDragging) {
        const hitRoom = findRoomAtPoint(e.clientX, e.clientY);
        setHoveredRoomId(hitRoom);
        if (hitRoom && hitRoom !== lastHoveredRoomRef.current) {
          familyHouseAudio.playHover();
        }
        lastHoveredRoomRef.current = hitRoom;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerId !== dragState.pointerId) return;
      const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
      const droppedRoom = findRoomAtPoint(e.clientX, e.clientY);

      if ((dragState.isDragging || dist > 6) && droppedRoom) {
        evaluatePlacement(dragState.memberId, droppedRoom);
      } else if (!dragState.isDragging && dist <= 6) {
        setSelectedMemberId((prev) =>
          prev === dragState.memberId ? null : dragState.memberId,
        );
      } else if (dragState.isDragging && !droppedRoom) {
        setBouncingBackMemberId(dragState.memberId);
        window.setTimeout(() => {
          setBouncingBackMemberId((cur) => (cur === dragState.memberId ? null : cur));
        }, 420);
      }

      lastHoveredRoomRef.current = null;
      setHoveredRoomId(null);
      setDragState(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragState, findRoomAtPoint, evaluatePlacement]);

  const progressCurrent =
    mode === 'hide-seek'
      ? hideSpots.filter((s) => s.found).length
      : mode === 'rush'
        ? rushFoundCount
        : completedCount;
  const progressTotal =
    mode === 'hide-seek' ? hideSpots.length : mode === 'rush' ? 0 : tasks.length;
  const progressPercent =
    progressTotal > 0 ? Math.round((progressCurrent / progressTotal) * 100) : 0;

  // ===================== CLEAN, MINIMAL MENU SCREEN =====================
  if (screen === 'menu') {
    return (
      <div
        ref={containerRef}
        className="relative min-h-screen lg:h-[100dvh] lg:overflow-hidden w-full overflow-x-hidden bg-gradient-to-b from-sky-300 via-sky-100 to-emerald-100 flex flex-col"
      >
        <style>{`
          @keyframes fhCloudDrift {
            0%, 100% { transform: translateX(0px); }
            50% { transform: translateX(18px); }
          }
          @keyframes fhFloatSlow {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-5px); }
          }
        `}</style>

        <div className="pointer-events-none absolute top-10 left-8 w-28 h-10 rounded-full bg-white/80 blur-[1px] animate-[fhCloudDrift_9s_ease-in-out_infinite]" />
        <div className="pointer-events-none absolute top-16 right-12 w-36 h-12 rounded-full bg-white/75 blur-[1px] animate-[fhCloudDrift_11s_ease-in-out_infinite]" />

        {/* Always-Visible Top Bar */}
        <header className="relative z-10 w-full max-w-6xl mx-auto px-4 pt-3 pb-1 flex items-center justify-between shrink-0">
          {onBack ? (
            <button
              onClick={onBack}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-white/95 hover:bg-white text-slate-800 font-extrabold text-sm shadow-md border-2 border-sky-200 transition-transform active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMuted((m) => !m)}
              className="p-2.5 rounded-2xl bg-white/95 hover:bg-white text-slate-700 shadow-md border-2 border-sky-200 transition-transform active:scale-95 cursor-pointer"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? (
                <VolumeX className="w-5 h-5 text-rose-500" />
              ) : (
                <Volume2 className="w-5 h-5 text-emerald-600" />
              )}
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-2.5 rounded-2xl bg-white/95 hover:bg-white text-slate-700 shadow-md border-2 border-sky-200 transition-transform active:scale-95 cursor-pointer"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="w-5 h-5" />
              ) : (
                <Maximize2 className="w-5 h-5" />
              )}
            </button>
          </div>
        </header>

        {/* Streamlined Hero + 4 Distinct Mode Cards */}
        <main className="relative z-10 flex-1 min-h-0 w-full max-w-6xl mx-auto px-4 py-2 flex flex-col justify-center gap-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center bg-white/92 backdrop-blur-sm rounded-[2rem] border-4 border-amber-300 shadow-[0_14px_34px_rgba(14,116,144,0.16)] p-4 sm:p-5">
            <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border-4 border-amber-200 shadow-lg aspect-[4/3] max-h-[290px] w-full mx-auto">
              <img
                src={familyHouseCardImg}
                alt="Where Is Everyone in the House?"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="lg:col-span-7 flex flex-col gap-4">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 leading-[1.08] tracking-tight">
                Where Is Everyone{' '}
                <span className="text-orange-600">in the House?</span>
              </h1>

              <div className="flex items-end justify-between gap-1 sm:gap-2 bg-sky-50/90 rounded-2xl border-2 border-sky-200 px-3 pt-3 pb-2">
                {FAMILY_MEMBERS.map((member, idx) => (
                  <div
                    key={member.id}
                    style={{ animationDelay: `${idx * 120}ms` }}
                    className="flex flex-col items-center flex-1 animate-[fhFloatSlow_3.6s_ease-in-out_infinite]"
                  >
                    <img
                      src={member.image}
                      alt={member.name}
                      className="h-14 sm:h-16 md:h-20 w-auto object-contain drop-shadow"
                    />
                    <span className="mt-1 text-[10px] sm:text-xs font-black text-slate-700">
                      {member.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Distinct, Clean Mode Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {GAME_MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => startMode(m.id)}
                className="group bg-white hover:bg-amber-50/60 rounded-3xl border-[3px] border-white hover:border-amber-300 shadow-[0_10px_24px_rgba(15,23,42,0.12)] hover:shadow-[0_14px_30px_rgba(15,23,42,0.18)] p-4 flex flex-col items-center text-center gap-2 transition-all duration-200 hover:-translate-y-1 active:scale-[0.98] cursor-pointer"
              >
                <div
                  style={{
                    background: `linear-gradient(135deg, ${m.accentFrom}, ${m.accentTo})`,
                  }}
                  className="w-14 h-14 rounded-2xl shadow-md flex items-center justify-center text-3xl group-hover:scale-105 transition-transform"
                >
                  {m.icon}
                </div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-tight mt-0.5">
                  {m.title}
                </h2>
                <span className="text-xs font-extrabold text-slate-500">
                  {m.tag}
                </span>
                <div
                  style={{
                    background: `linear-gradient(135deg, ${m.accentFrom}, ${m.accentTo})`,
                  }}
                  className="mt-2 w-full py-2.5 rounded-2xl text-white font-black text-sm flex items-center justify-center gap-2 shadow-md group-hover:brightness-105"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play
                </div>
              </button>
            ))}
          </div>
        </main>
      </div>
    );
  }

  // ===================== MAIN INTERACTIVE GAMEPLAY SCREEN =====================
  const draggingMember = dragState ? MEMBER_BY_ID[dragState.memberId] : null;
  const activeRushUsed = new Set(rushQueue.map((t) => t.memberId));

  return (
    <div
      ref={containerRef}
      className="relative min-h-screen lg:h-[100dvh] lg:overflow-hidden w-full overflow-x-hidden bg-gradient-to-b from-sky-300 via-sky-100 to-emerald-100 flex flex-col select-none"
    >
      <style>{`
        @keyframes fhLandBounce {
          0% { transform: translateX(-50%) scale(0.55) translateY(-26px); opacity: 0.3; }
          65% { transform: translateX(-50%) scale(1.08) translateY(3px); opacity: 1; }
          100% { transform: translateX(-50%) scale(1) translateY(0); opacity: 1; }
        }
        @keyframes fhPopIn {
          0% { transform: scale(0.5); opacity: 0; }
          70% { transform: scale(1.12); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes fhStarFloat {
          0% { transform: translateY(0) scale(0.6) rotate(0deg); opacity: 1; }
          100% { transform: translateY(-70px) scale(1.25) rotate(140deg); opacity: 0; }
        }
        @keyframes fhWobble {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-6px); }
          50% { transform: translateX(6px); }
          75% { transform: translateX(-4px); }
        }
        @keyframes fhSpringBack {
          0% { transform: scale(0.86) translateY(-10px); }
          50% { transform: scale(1.08) translateY(3px); }
          100% { transform: scale(1) translateY(0); }
        }
        @keyframes fhConfettiFall {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(105vh) rotate(560deg); opacity: 0.15; }
        }
      `}</style>

      {/* Confetti Layer */}
      {confettiPieces.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          {confettiPieces.map((piece) => (
            <div
              key={piece.id}
              style={{
                left: `${piece.left}%`,
                top: '-18px',
                width: `${piece.size}px`,
                height: `${Math.round(piece.size * 0.6)}px`,
                backgroundColor: piece.color,
                animationDelay: `${piece.delay}s`,
                transform: `rotate(${piece.rotation}deg)`,
              }}
              className="absolute rounded-sm animate-[fhConfettiFall_1.55s_ease-in_forwards]"
            />
          ))}
        </div>
      )}

      {/* Compact Top HUD */}
      <header className="relative z-20 w-full max-w-[1160px] mx-auto px-3 pt-2 pb-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              familyHouseAudio.stopSpeech();
              setScreen('menu');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 font-black text-xs sm:text-sm shadow border-2 border-white active:scale-95 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Modes
          </button>

          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 border border-white text-slate-800 font-black text-xs">
            <span>{currentModeDef.icon}</span>
            {currentModeDef.title}
          </div>
        </div>

        {/* Center Stats */}
        <div className="flex items-center gap-2.5 bg-white/95 px-3.5 py-1.5 rounded-2xl shadow border-2 border-sky-200">
          {mode === 'rush' ? (
            <div
              className={`flex items-center gap-1 font-black text-sm ${
                rushTimeLeft <= 10 ? 'text-rose-600 animate-pulse' : 'text-emerald-700'
              }`}
            >
              <Clock className="w-4 h-4" />
              {rushTimeLeft}s
            </div>
          ) : (
            <>
              <span className="text-xs font-black text-slate-600 whitespace-nowrap">
                {progressCurrent} / {progressTotal}
              </span>
              <div className="w-20 sm:w-28 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  style={{ width: `${progressPercent}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-green-500 transition-all duration-300"
                />
              </div>
            </>
          )}

          {streak >= 2 && (
            <div className="flex items-center gap-0.5 pl-2 border-l border-slate-200 text-orange-600 font-black text-xs">
              <Flame className="w-4 h-4 fill-orange-400" />
              {streak}
            </div>
          )}

          <div className="flex items-center gap-1 pl-2 border-l border-slate-200">
            <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
            <span className="text-sm font-black text-amber-700">{score}</span>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => startMode(mode, false)}
            className="p-2 rounded-xl bg-white/95 hover:bg-white text-slate-700 shadow border-2 border-sky-200 active:scale-95 cursor-pointer"
            aria-label="Restart"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-xl bg-white/95 hover:bg-white text-slate-700 shadow border-2 border-sky-200 active:scale-95 cursor-pointer"
            aria-label={muted ? 'Unmute' : 'Mute'}
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-600" />
            )}
          </button>
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-white/95 hover:bg-white text-slate-700 shadow border-2 border-sky-200 active:scale-95 cursor-pointer"
            aria-label="Fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Clean, Minimal Prompt Banner */}
      <section className="relative z-20 w-full max-w-[1120px] mx-auto px-3 pb-1.5 shrink-0">
        <div className="relative bg-white/95 backdrop-blur rounded-2xl border-[3px] border-amber-300 shadow-[0_8px_20px_rgba(14,116,144,0.12)] px-3.5 py-2 sm:px-5 sm:py-2.5">
          {/* MODE 1: Drag & Drop (Direct + Clue + Buddy!) */}
          {mode === 'drag' && activeTask && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() =>
                    familyHouseAudio.speak(activeTask.spokenText, { slow: slowSpeech })
                  }
                  className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-orange-400 to-amber-500 hover:brightness-105 text-white shadow-md flex items-center justify-center active:scale-95 cursor-pointer"
                  aria-label="Speak"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
                <div className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 leading-tight truncate flex items-center gap-2">
                  {activeTask.clueIcon && (
                    <span className="text-2xl leading-none">{activeTask.clueIcon}</span>
                  )}
                  <span className="truncate">{activeTask.instructionText}</span>
                </div>
              </div>

              <button
                onClick={() => setSlowSpeech((s) => !s)}
                className={`shrink-0 px-3 py-1.5 rounded-xl font-black text-xs border-2 transition cursor-pointer ${
                  slowSpeech
                    ? 'bg-sky-100 border-sky-400 text-sky-900'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {slowSpeech ? '🐢' : '🐇'}
              </button>
            </div>
          )}

          {/* MODE 2: Hide & Seek Memory */}
          {mode === 'hide-seek' && (
            <div className="flex items-center justify-between gap-3">
              {hidePhase === 'peek' ? (
                <div className="w-full flex items-center justify-center gap-3 py-0.5">
                  <span className="text-xl sm:text-2xl font-black text-violet-900">
                    Remember where everyone is!
                  </span>
                  <span className="w-10 h-10 rounded-full bg-violet-600 text-white font-black text-xl flex items-center justify-center shadow-md border-2 border-white animate-pulse">
                    {peekCountdown}
                  </span>
                </div>
              ) : (
                activeHideSpot && (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="shrink-0 w-11 h-11 rounded-2xl bg-violet-50 border-2 border-violet-300 flex items-center justify-center p-1 overflow-hidden">
                        <img
                          src={MEMBER_BY_ID[activeHideSpot.memberId].image}
                          alt={MEMBER_BY_ID[activeHideSpot.memberId].name}
                          className="h-full w-auto object-contain"
                        />
                      </div>
                      <div className="text-xl sm:text-2xl md:text-3xl font-black text-violet-950 truncate">
                        Where is {MEMBER_BY_ID[activeHideSpot.memberId].speakName}?
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        familyHouseAudio.speak(
                          `Where is ${MEMBER_BY_ID[activeHideSpot.memberId].speakName}?`,
                          { slow: slowSpeech },
                        )
                      }
                      className="shrink-0 p-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white shadow active:scale-95 cursor-pointer"
                      aria-label="Replay"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  </>
                )
              )}
            </div>
          )}

          {/* MODE 3: Speed Rush (3 live targets at once!) */}
          {mode === 'rush' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {rushQueue.map((task) => {
                const m = MEMBER_BY_ID[task.memberId];
                const r = ROOM_BY_ID[task.roomId];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onPointerDown={(e) => handleCharacterPointerDown(e, task.memberId)}
                    style={{ touchAction: 'none' }}
                    className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border-2 border-emerald-300 transition cursor-grab active:cursor-grabbing text-left shadow-sm"
                  >
                    <img
                      src={m.image}
                      alt={m.name}
                      draggable={false}
                      className="h-9 w-auto object-contain shrink-0 pointer-events-none"
                    />
                    <span className="font-black text-sm sm:text-base text-slate-900 truncate pointer-events-none flex items-center gap-1.5">
                      {task.variant === 'clue' ? (
                        <>
                          <span>{r.icon}</span>
                          <span className="truncate">{task.instructionText}</span>
                        </>
                      ) : (
                        <>
                          <span style={{ color: m.accentColor }}>{m.name}</span>
                          <span className="text-slate-400">→</span>
                          <span>{r.icon} {r.name}</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* MODE 4: Listen & Find */}
          {mode === 'listen' && activeTask && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() =>
                    familyHouseAudio.speak(activeTask.spokenText, { slow: slowSpeech })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-105 text-white font-black text-base shadow-md active:scale-95 cursor-pointer shrink-0"
                >
                  <Volume2 className="w-5 h-5 animate-pulse" />
                  Listen
                </button>
                {revealListenHint && (
                  <div className="text-lg sm:text-2xl font-black text-slate-900 truncate">
                    {activeTask.instructionText}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setSlowSpeech((s) => !s)}
                  className={`px-3 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer ${
                    slowSpeech
                      ? 'bg-sky-100 border-sky-400 text-sky-900'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {slowSpeech ? '🐢' : '🐇'}
                </button>
                <button
                  onClick={() => setRevealListenHint((v) => !v)}
                  className="p-2 rounded-xl bg-amber-50 hover:bg-amber-100 border-2 border-amber-300 text-amber-900 cursor-pointer"
                  aria-label="Toggle text hint"
                >
                  {revealListenHint ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Compact Feedback Pop */}
          {feedbackBanner && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 -bottom-10 z-40 px-5 py-1.5 rounded-2xl border-[3px] shadow-xl flex items-center gap-1.5 whitespace-nowrap animate-[fhPopIn_0.25s_ease-out] ${
                feedbackBanner.type === 'success'
                  ? 'bg-emerald-500 border-white text-white'
                  : 'bg-amber-400 border-white text-amber-950'
              }`}
            >
              {feedbackBanner.type === 'success' && (
                <Sparkles className="w-4 h-4 text-yellow-200 shrink-0" />
              )}
              <span className="font-black text-base">{feedbackBanner.text}</span>
            </div>
          )}
        </div>
      </section>

      {/* Main Cutaway House */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center py-0.5">
        <CutawayHouseBoard
          placedCharacters={placedCharacters}
          hoveredRoomId={hoveredRoomId}
          recentSuccessRoomId={recentSuccessRoomId}
          recentWrongRoomId={recentWrongRoomId}
          draggingMemberId={dragState?.isDragging ? dragState.memberId : null}
          selectedMemberId={selectedMemberId}
          curtainClosedRoomIds={curtainClosedRoomIds}
          clickableRooms={mode === 'hide-seek' && hidePhase === 'find'}
          onRoomClick={handleRoomTap}
        />
      </main>

      {/* Clean Family Dock (hidden during Hide & Seek since kids tap rooms directly!) */}
      {mode !== 'hide-seek' && (
        <footer className="relative z-20 w-full max-w-[1120px] mx-auto px-3 pt-1 pb-2.5 shrink-0">
          <div className="bg-white/92 backdrop-blur rounded-3xl border-[3px] border-emerald-400 shadow-[0_8px_24px_rgba(15,23,42,0.14)] px-2.5 py-2 sm:px-3.5">
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
              {FAMILY_MEMBERS.map((member) => {
                const placedRoomId = placedMemberMap.get(member.id);
                const isPlaced = mode !== 'rush' && Boolean(placedRoomId);
                const isBeingDragged =
                  dragState?.isDragging && dragState.memberId === member.id;
                const isSelected = selectedMemberId === member.id;
                const isBouncingBack = bouncingBackMemberId === member.id;
                const isRushTarget = mode === 'rush' && activeRushUsed.has(member.id);

                return (
                  <button
                    key={member.id}
                    type="button"
                    disabled={isPlaced}
                    onPointerDown={(e) => handleCharacterPointerDown(e, member.id)}
                    style={{
                      backgroundColor: isPlaced ? '#f1f5f9' : member.cardBg,
                      borderColor: isSelected
                        ? '#f59e0b'
                        : isRushTarget
                          ? '#10b981'
                          : isPlaced
                            ? '#cbd5e1'
                            : member.cardBorder,
                      touchAction: 'none',
                    }}
                    className={`relative rounded-2xl border-[2.5px] p-1.5 flex flex-col items-center justify-end transition-all duration-150 ${
                      isPlaced
                        ? 'opacity-45 cursor-default'
                        : 'cursor-grab active:cursor-grabbing hover:-translate-y-1 hover:shadow-md'
                    } ${isBeingDragged ? 'opacity-25 scale-95' : ''} ${
                      isSelected ? 'ring-4 ring-amber-300 -translate-y-1 shadow-lg' : ''
                    } ${isRushTarget ? 'ring-2 ring-emerald-400 shadow-md' : ''} ${
                      isBouncingBack ? 'animate-[fhSpringBack_0.42s_ease-out]' : ''
                    }`}
                  >
                    {isPlaced && (
                      <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    )}

                    <div className="h-12 sm:h-14 md:h-16 flex items-end justify-center pointer-events-none">
                      <img
                        src={member.image}
                        alt={member.name}
                        draggable={false}
                        style={{
                          height: `${Math.round(100 * Math.max(0.76, member.heightRatio))}%`,
                        }}
                        className="w-auto object-contain drop-shadow-[0_3px_4px_rgba(0,0,0,0.18)]"
                      />
                    </div>

                    <span
                      style={{ color: isPlaced ? '#64748b' : member.accentColor }}
                      className="mt-0.5 font-black text-[10px] sm:text-xs leading-tight truncate max-w-full pointer-events-none"
                    >
                      {member.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </footer>
      )}

      {/* Floating Dragged Character */}
      {dragState?.isDragging && draggingMember && (
        <div
          style={{
            left: dragState.x,
            top: dragState.y,
            transform: 'translate(-50%, -62%) scale(1.12) rotate(-3deg)',
          }}
          className="fixed z-50 pointer-events-none flex flex-col items-center"
        >
          <span
            style={{ backgroundColor: draggingMember.accentColor }}
            className="mb-1 px-2.5 py-0.5 rounded-full text-xs font-black text-white shadow-md border-2 border-white"
          >
            {draggingMember.name}
          </span>
          <img
            src={draggingMember.image}
            alt={draggingMember.name}
            draggable={false}
            className="h-28 sm:h-32 w-auto object-contain drop-shadow-[0_14px_16px_rgba(15,23,42,0.36)]"
          />
        </div>
      )}

      {/* Round Complete Modal */}
      {roundComplete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-[2rem] border-4 border-amber-300 shadow-2xl p-6 text-center animate-[fhPopIn_0.35s_ease-out]">
            <div className="mx-auto w-20 h-20 rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-white flex items-center justify-center shadow-lg mb-3">
              <Trophy className="w-11 h-11" />
            </div>

            <div className="flex items-center justify-center gap-1.5 mb-2">
              {[0, 1, 2].map((i) => (
                <Star
                  key={i}
                  className="w-7 h-7 text-amber-400 fill-amber-400 drop-shadow"
                />
              ))}
            </div>

            <h2 className="text-3xl font-black text-slate-900">
              {mode === 'rush' ? `${rushFoundCount} Placed!` : `Round ${roundNumber}!`}
            </h2>

            <div className="my-4 py-3 px-4 rounded-2xl bg-amber-50 border-2 border-amber-200 flex items-center justify-around">
              <div>
                <div className="text-xs font-extrabold uppercase text-amber-700">
                  Score
                </div>
                <div className="text-3xl font-black text-amber-600">{score}</div>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => startMode(mode, true)}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 hover:brightness-105 text-white font-black text-base shadow-lg flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Again
              </button>
              <button
                onClick={() => {
                  setRoundComplete(false);
                  setScreen('menu');
                }}
                className="flex-1 py-3 rounded-2xl bg-sky-100 hover:bg-sky-200 text-sky-900 font-black text-base border-2 border-sky-300 flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Modes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
