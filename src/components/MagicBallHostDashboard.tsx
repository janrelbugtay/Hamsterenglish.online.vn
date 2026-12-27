import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Confetti from 'react-confetti';
import { doc, setDoc } from 'firebase/firestore';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  FileQuestion,
  Film,
  FolderOpen,
  Gamepad2,
  Headphones,
  Heart,
  Library,
  Link2,
  ListFilter,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Monitor,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Shuffle,
  SkipForward,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Trash2,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  ExpandableSearchBar,
  LISTENUP_SNAPPY,
  LISTENUP_SOFT,
  LISTENUP_SPRING,
  LiquidHeartButton,
  LiveSoundwaveBars,
  MagneticButton,
  MorphActionButton,
  RollingNumber,
  SquashToggleButton,
  VelocityTiltCard,
} from './ListenUpMotion';
import { db, safeFirestoreWrite } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  CambridgeAccentMode,
  CambridgeCourseType,
  CambridgeVoiceInfo,
  inferCambridgeCourse,
  playCambridgeClip,
  prefetchCambridgeClip,
  stopCambridgePlayback,
  updateCambridgePlaybackRate,
} from '../utils/cambridgeAudioPlayer';
import {
  MagicBallTransportMode,
  createHostFirestoreMagicBallRoom,
  dispatchHostFirestoreControl,
  subscribeHostFirestoreMagicBallRoom,
} from '../utils/magicBallFirestoreRelay';
import {
  DEFAULT_MAGIC_BALL_SETTINGS,
  MAGIC_BALL_TEAMS,
  MAGIC_BALL_TOPIC_PRESETS,
  MagicBallCard,
  MagicBallFormat,
  MagicBallOrder,
  MagicBallRoomPublicState,
  MagicBallSettings,
  adaptStudioGameToMagicBallCards,
  hasCustomLoadedDeck,
  isMagicBallListeningDeck,
  isMagicBallQuizDeck,
  isStudioGameMultipleChoice,
  magicBallCardsToStudioQuestions,
} from '../utils/magicBallTypes';
import {
  CAMBRIDGE_IELTS_LISTENING_ITEMS,
  IELTS_SECTION_TABS,
  IeltsSectionId,
  ieltsItemsToMagicBallCards,
} from '../data/cambridgeIeltsListening';
import {
  CAMBRIDGE_FLYERS_LISTENING_ITEMS,
  FLYERS_BOOK_TABS,
  FLYERS_PART_TABS,
  FlyersBookId,
  FlyersPartId,
  flyersItemsToMagicBallCards,
} from '../data/cambridgeFlyersListening';
import {
  CAMBRIDGE_KET_LISTENING_ITEMS,
  KET_PART_TABS,
  KetPartId,
  ketItemsToMagicBallCards,
} from '../data/cambridgeKetListening';
import {
  CAMBRIDGE_PET_LISTENING_ITEMS,
  PET_PART_TABS,
  PetPartId,
  petItemsToMagicBallCards,
} from '../data/cambridgePetListening';
import {
  getAllLocalUserGames,
  persistUserGameToCloudAndCache,
} from '../utils/platformCache';
import {
  BaamboozleBlueButton,
  GameBackground,
  MainGamePanel,
} from './MysteryBox3DLobby';
import { FullscreenButton } from './FullscreenButton';
import { MagicBallGame } from './flashcardGames/MagicBallGame';
import { MagicBallQuizSingleDevice } from './MagicBallQuizSingleDevice';
import { MagicBallListeningSingleDevice } from './MagicBallListeningSingleDevice';
import { ListenUpWordDiff } from './ListenUpWordDiff';
import {
  ClassroomPodiumModal,
  ClassroomTeam,
  ClassroomTeamBar,
  FlashcardMediaThumb,
  NormalizedFlashcard,
  createInitialClassroomTeams,
} from './flashcardGames/flashcardGameUtils';
import magicBallCardArt from '../assets/images/flashcard_magic_ball_1798021015446.jpg';
import listenUpCardArt from '../assets/images/cards/listen-up-card.jpg';
import {
  FlyersBookStackIcon,
  IeltsCapLaurelIcon,
  KetKeyBadgeIcon,
  ListenUpLogo3D,
  PetMedalBadgeIcon,
  listenUpBoyBig,
  listenUpGirlBig,
  listenUpStageBg,
} from './ListenUpArtwork';

export interface MagicBallHostDashboardProps {
  gameVariant?: 'magic-ball' | 'listen-up';
  initialGame?: any;
  onSwitchToStudentJoin?: (pin?: string) => void;
  onExit: () => void;
}

type HostStage = 'SETUP' | 'SINGLE_DEVICE' | 'LOBBY' | 'LIVE';
type PlayMode = 'single' | 'multiplayer';

function generateRoomPin(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function magicCardsToNormalizedFlashcards(cards: MagicBallCard[]): NormalizedFlashcard[] {
  return cards.map((card, idx) => ({
    id: card.id || `mb_sd_${idx + 1}`,
    frontText: card.word,
    frontMedia: card.media || '',
    backText: card.clueText || '',
    backMedia: '',
    displayWord: card.word,
    clueText: card.clueText || '',
    displayMedia: card.media || '',
    speakText: card.speakText || card.word,
  }));
}

interface DraftQuizQuestion {
  id: string;
  questionText: string;
  questionImage: string;
  options: string[];
  correctOptionIndex: number;
}

function cardsToDraftQuestions(cards: MagicBallCard[]): DraftQuizQuestion[] {
  const quizCards = cards.filter((c) => c.isQuestionCard || (c.customOptions && c.customOptions.length >= 2));
  if (quizCards.length === 0) {
    return [
      {
        id: `mb_q_${Date.now()}_1`,
        questionText: '',
        questionImage: '',
        options: ['', '', '', ''],
        correctOptionIndex: 0,
      },
    ];
  }
  return quizCards.map((c, idx) => {
    const opts =
      Array.isArray(c.customOptions) && c.customOptions.length >= 2
        ? [...c.customOptions]
        : [c.word || '', '', '', ''];
    while (opts.length < 2) opts.push('');
    let ansIdx =
      typeof c.correctOptionIndex === 'number' &&
      c.correctOptionIndex >= 0 &&
      c.correctOptionIndex < opts.length
        ? c.correctOptionIndex
        : opts.findIndex((o) => o.trim().toLowerCase() === (c.word || '').trim().toLowerCase());
    if (ansIdx < 0) ansIdx = 0;
    return {
      id: c.id || `mb_q_${Date.now()}_${idx + 1}`,
      questionText: c.questionText || c.clueText || '',
      questionImage: c.questionImage || '',
      options: opts,
      correctOptionIndex: ansIdx,
    };
  });
}

export const MagicBallHostDashboard: React.FC<MagicBallHostDashboardProps> = ({
  gameVariant = 'magic-ball',
  initialGame,
  onSwitchToStudentJoin,
  onExit,
}) => {
  const isListenUp = gameVariant === 'listen-up';
  const brandTitle = isListenUp ? 'ListenUp!' : 'Magic Ball';
  const brandCardArt = isListenUp ? listenUpCardArt : magicBallCardArt;
  const { user } = useAuth();
  const hasLoadedCustom = useMemo(
    () => !isListenUp && hasCustomLoadedDeck(initialGame),
    [isListenUp, initialGame]
  );
  const loadedDeckCards = useMemo(
    () => (hasLoadedCustom ? adaptStudioGameToMagicBallCards(initialGame) : []),
    [hasLoadedCustom, initialGame]
  );

  const [hostStage, setHostStage] = useState<HostStage>('SETUP');
  const [playMode, setPlayMode] = useState<PlayMode>(() => (isListenUp ? 'single' : 'multiplayer'));
  const [selectedTopicId, setSelectedTopicId] = useState<string>(() =>
    isListenUp
      ? 'flyers_all'
      : hasLoadedCustom
      ? 'loaded-deck'
      : MAGIC_BALL_TOPIC_PRESETS[0].id
  );
  const [cards, setCards] = useState<MagicBallCard[]>(() =>
    isListenUp
      ? flyersItemsToMagicBallCards(CAMBRIDGE_FLYERS_LISTENING_ITEMS)
      : hasLoadedCustom
      ? loadedDeckCards
      : MAGIC_BALL_TOPIC_PRESETS[0].cards
  );
  const [deckTitle, setDeckTitle] = useState<string>(() =>
    isListenUp
      ? 'Cambridge A2 Flyers Listening (Books 1–4)'
      : hasLoadedCustom
      ? String(initialGame?.title || 'Custom Magic Ball')
      : MAGIC_BALL_TOPIC_PRESETS[0].title
  );
  const [activeSavedGameRef, setActiveSavedGameRef] = useState<any>(
    hasLoadedCustom ? initialGame : null
  );

  const isQuizDeck = useMemo(() => !isListenUp && isMagicBallQuizDeck(cards), [isListenUp, cards]);
  const isListeningDeck = useMemo(
    () => isListenUp || isMagicBallListeningDeck(cards),
    [isListenUp, cards]
  );

  const [singleTeamCount, setSingleTeamCount] = useState<number>(2);
  const [classroomTeams, setClassroomTeams] = useState<ClassroomTeam[]>(() =>
    createInitialClassroomTeams(2)
  );
  const [activeTeamIndex, setActiveTeamIndex] = useState<number>(0);
  const [autoRotateTurn, setAutoRotateTurn] = useState<boolean>(true);
  const [showPodiumModal, setShowPodiumModal] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [confettiPieces, setConfettiPieces] = useState<number>(0);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  // Single Preloaded Topics Folder + Connected Games Library + Question Setup + IELTS Listening modals
  const [showTopicsFolder, setShowTopicsFolder] = useState<boolean>(false);
  const [showGamesPicker, setShowGamesPicker] = useState<boolean>(false);
  const [gamesPickerTab, setGamesPickerTab] = useState<'my' | 'all'>('my');
  const [gamesSearch, setGamesSearch] = useState<string>('');
  const [availableStudioGames, setAvailableStudioGames] = useState<any[]>([]);
  const [loadingStudioGames, setLoadingStudioGames] = useState<boolean>(false);

  const [showIeltsPicker, setShowIeltsPicker] = useState<boolean>(false);
  const [clipModalOrigin, setClipModalOrigin] = useState<{ x: number; y: number } | null>(null);
  const browseClipsBtnRef = useRef<HTMLButtonElement | null>(null);
  const [singleLaunchStatus, setSingleLaunchStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [favoriteClipIds, setFavoriteClipIds] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem('listenup_fav_clips_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [showFavoritesOnly, setShowFavoritesOnly] = useState<boolean>(false);
  const toggleFavoriteClip = useCallback((clipId: string) => {
    setFavoriteClipIds((prev) => {
      const next = { ...prev, [clipId]: !prev[clipId] };
      if (!next[clipId]) delete next[clipId];
      try {
        window.localStorage.setItem('listenup_fav_clips_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  const openBrowseClipsFromTrigger = useCallback((triggerEl?: HTMLElement | null) => {
    const el = triggerEl || browseClipsBtnRef.current;
    if (el && typeof window !== 'undefined') {
      const rect = el.getBoundingClientRect();
      setClipModalOrigin({
        x: rect.left + rect.width / 2 - window.innerWidth / 2,
        y: rect.top + rect.height / 2 - window.innerHeight / 2,
      });
    } else {
      setClipModalOrigin(null);
    }
    setShowIeltsPicker(true);
  }, []);
  const [listeningExamPack, setListeningExamPack] = useState<'flyers' | 'ket' | 'pet' | 'ielts'>('flyers');
  const [flyersBookFilter, setFlyersBookFilter] = useState<FlyersBookId>('all');
  const [flyersPartFilter, setFlyersPartFilter] = useState<FlyersPartId>('all');
  const [ketPartFilter, setKetPartFilter] = useState<KetPartId>('all');
  const [petPartFilter, setPetPartFilter] = useState<PetPartId>('all');
  const [ieltsSectionFilter, setIeltsSectionFilter] = useState<IeltsSectionId>('all');
  const [ieltsSearch, setIeltsSearch] = useState<string>('');
  const [previewPlayingId, setPreviewPlayingId] = useState<string | null>(null);

  const [audioPlaying, setAudioPlaying] = useState<boolean>(false);
  const [audioLoading, setAudioLoading] = useState<boolean>(false);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [audioElapsedSec, setAudioElapsedSec] = useState<number>(0);
  const [audioActualDurationSec, setAudioActualDurationSec] = useState<number | null>(null);
  const [audioVoiceInfo, setAudioVoiceInfo] = useState<CambridgeVoiceInfo | null>(null);
  const [audioError, setAudioError] = useState<string>('');
  const [cambridgeAccent, setCambridgeAccent] = useState<CambridgeAccentMode>('auto');
  const [audioSpeed, setAudioSpeed] = useState<0.75 | 1 | 1.25>(1);
  const [showHostSpeedMenu, setShowHostSpeedMenu] = useState<boolean>(false);
  const [showHostTranscript, setShowHostTranscript] = useState<boolean>(false);
  const [revealedSubmissionIds, setRevealedSubmissionIds] = useState<Record<string, boolean>>({});
  const [showTimerMenu, setShowTimerMenu] = useState<boolean>(false);
  const [customTimerInput, setCustomTimerInput] = useState<string>('30');
  const [hostDisplayTimerSec, setHostDisplayTimerSec] = useState<number>(30);
  const hostClockOffsetRef = useRef<number>(0);
  const prevHostTickSecRef = useRef<number>(-1);
  const prevHostTimeUpRef = useRef<boolean>(false);
  const [roomTransport, setRoomTransport] = useState<MagicBallTransportMode>('express');
  const roomTransportRef = useRef<MagicBallTransportMode>('express');

  const [showQuestionSetup, setShowQuestionSetup] = useState<boolean>(false);
  const [draftQuizTitle, setDraftQuizTitle] = useState<string>('');
  const [draftQuestions, setDraftQuestions] = useState<DraftQuizQuestion[]>([]);
  const [questionBuilderError, setQuestionBuilderError] = useState<string>('');
  const [savingToMyGames, setSavingToMyGames] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<string>('');

  const [showCardEditor, setShowCardEditor] = useState<boolean>(false);
  const [newWord, setNewWord] = useState('');
  const [newMedia, setNewMedia] = useState('✨');
  const [newClue, setNewClue] = useState('');

  const [settings, setSettings] = useState<MagicBallSettings>(() =>
    isListenUp
      ? {
          ...DEFAULT_MAGIC_BALL_SETTINGS,
          gameMode: 'listening',
          matchFormat: 'solo',
          maxRounds: 0,
          autoAdvanceScoreboard: false,
          autoRevealWhenAllAnswered: false,
        }
      : {
          ...DEFAULT_MAGIC_BALL_SETTINGS,
          gameMode: hasLoadedCustom && isMagicBallQuizDeck(loadedDeckCards) ? 'quiz' : 'guess',
        }
  );
  const [roomCode, setRoomCode] = useState<string>('');
  const [roomState, setRoomState] = useState<MagicBallRoomPublicState | null>(null);
  const [isHosting, setIsHosting] = useState<boolean>(false);
  const [hostError, setHostError] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedPin, setCopiedPin] = useState<boolean>(false);
  const [showQrModal, setShowQrModal] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioStopTimerRef = useRef<number | null>(null);
  const audioTickRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevCountdownRef = useRef<number>(0);

  useEffect(() => {
    const update = () => {
      if (typeof window !== 'undefined') {
        setViewport({ width: window.innerWidth, height: window.innerHeight });
      }
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const playSfx = useCallback(
    (type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick') => {
      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;

        const playTone = (
          freq: number,
          duration: number,
          delay = 0,
          wave: OscillatorType = 'triangle',
          gainVal = 0.16
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, now + delay);
          gain.gain.setValueAtTime(0.001, now + delay);
          gain.gain.linearRampToValueAtTime(gainVal, now + delay + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + delay);
          osc.stop(now + delay + duration + 0.02);
        };

        if (type === 'tick') {
          playTone(620, 0.09, 0, 'sine', 0.14);
        } else if (type === 'deal' || type === 'flip') {
          playTone(460, 0.08, 0, 'triangle', 0.12);
          playTone(680, 0.1, 0.05, 'triangle', 0.12);
        } else if (type === 'shuffle') {
          playTone(420, 0.07, 0, 'sine', 0.1);
          playTone(540, 0.07, 0.06, 'sine', 0.1);
          playTone(660, 0.08, 0.12, 'sine', 0.1);
        } else if (type === 'match') {
          playTone(523.25, 0.14, 0, 'triangle', 0.16);
          playTone(659.25, 0.14, 0.09, 'triangle', 0.16);
          playTone(783.99, 0.24, 0.18, 'triangle', 0.18);
          playTone(1046.5, 0.34, 0.28, 'sine', 0.16);
        } else if (type === 'mismatch') {
          playTone(230, 0.16, 0, 'sawtooth', 0.1);
          playTone(175, 0.24, 0.12, 'sawtooth', 0.1);
        } else if (type === 'victory') {
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
            playTone(f, 0.28, idx * 0.09, 'triangle', 0.15);
          });
        }
      } catch {}
    },
    [soundEnabled]
  );

  const speakText = useCallback(
    (text: string, rate = 0.94) => {
      if (!soundEnabled || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = rate;
        window.speechSynthesis.speak(utter);
      } catch {}
    },
    [soundEnabled]
  );

  const stopListeningAudio = useCallback(() => {
    if (audioStopTimerRef.current) {
      window.clearTimeout(audioStopTimerRef.current);
      audioStopTimerRef.current = null;
    }
    if (audioTickRef.current) {
      window.clearInterval(audioTickRef.current);
      audioTickRef.current = null;
    }
    stopCambridgePlayback();
    setAudioPlaying(false);
    setAudioLoading(false);
    setPreviewPlayingId(null);
    setPreviewLoadingId(null);
  }, []);

  useEffect(() => {
    return () => stopListeningAudio();
  }, [stopListeningAudio]);

  // Prefetch the active Multiplayer listening round clip so Host Play is instantaneous
  useEffect(() => {
    const liveTranscript = roomState?.listeningTranscript || roomState?.hostSpeakText || '';
    if (hostStage === 'LIVE' && roomState?.gameMode === 'listening' && liveTranscript) {
      setAudioActualDurationSec(null);
      setAudioElapsedSec(0);
      setAudioVoiceInfo(null);
      setAudioError('');
      prefetchCambridgeClip({
        text: liveTranscript,
        course: inferCambridgeCourse(
          roomState.title,
          roomState.ieltsSection,
          roomState.revealedCard?.id
        ),
        section: roomState.ieltsSection || '',
        topic: roomState.ieltsTopic || '',
        clipId: roomState.revealedCard?.id || `round_${roomState.roundIndex}`,
        accent: cambridgeAccent,
      });
    }
  }, [
    cambridgeAccent,
    hostStage,
    roomState?.gameMode,
    roomState?.hostSpeakText,
    roomState?.ieltsSection,
    roomState?.ieltsTopic,
    roomState?.listeningTranscript,
    roomState?.revealedCard?.id,
    roomState?.roundIndex,
    roomState?.title,
  ]);

  const playListeningAudio = useCallback(
    (
      text: string,
      durationSec = 4.5,
      overrideSpeed?: 0.75 | 1 | 1.25,
      previewId?: string,
      meta?: {
        course?: CambridgeCourseType;
        section?: string;
        topic?: string;
        clipId?: string;
        accent?: CambridgeAccentMode;
      }
    ) => {
      if (!soundEnabled || !text) {
        return;
      }
      stopListeningAudio();
      const activeSpeed = overrideSpeed ?? audioSpeed;
      const activeAccent = meta?.accent ?? cambridgeAccent;
      const resolvedCourse =
        meta?.course ||
        inferCambridgeCourse(
          roomState?.title || deckTitle,
          meta?.section || roomState?.ieltsSection,
          meta?.clipId || previewId
        );
      setAudioError('');
      if (!previewId) {
        setAudioElapsedSec(0);
        setAudioActualDurationSec(Math.max(2.5, Number(durationSec) || 4.5));
      }

      void playCambridgeClip(
        {
          text,
          course: resolvedCourse,
          section: meta?.section || roomState?.ieltsSection || '',
          topic: meta?.topic || roomState?.ieltsTopic || '',
          clipId: meta?.clipId || previewId || `round_${roomState?.roundIndex ?? 0}`,
          accent: activeAccent,
        },
        {
          speed: activeSpeed,
          onLoading: (loading) => {
            if (previewId) {
              setPreviewLoadingId(loading ? previewId : null);
            } else {
              setAudioLoading(loading);
            }
          },
          onStart: ({ durationSec: realDur, voiceInfo }) => {
            if (previewId) {
              setPreviewLoadingId(null);
              setPreviewPlayingId(previewId);
            } else {
              setAudioLoading(false);
              setAudioPlaying(true);
              setAudioActualDurationSec(realDur);
              setAudioVoiceInfo(voiceInfo);
            }
          },
          onProgress: (elapsed, realDur) => {
            if (!previewId) {
              setAudioElapsedSec(elapsed);
              if (realDur > 0.5) setAudioActualDurationSec(realDur);
            }
          },
          onEnd: () => {
            if (previewId) {
              setPreviewPlayingId(null);
              setPreviewLoadingId(null);
            } else {
              setAudioPlaying(false);
              setAudioLoading(false);
            }
          },
          onError: (msg) => {
            setAudioPlaying(false);
            setAudioLoading(false);
            setPreviewPlayingId(null);
            setPreviewLoadingId(null);
            setAudioError(msg);
          },
        }
      );
    },
    [
      audioSpeed,
      cambridgeAccent,
      deckTitle,
      roomState?.ieltsSection,
      roomState?.ieltsTopic,
      roomState?.roundIndex,
      roomState?.title,
      soundEnabled,
      stopListeningAudio,
    ]
  );

  const triggerConfetti = useCallback((mode: 'match' | 'win') => {
    setConfettiPieces(mode === 'win' ? 280 : 120);
    window.setTimeout(() => setConfettiPieces(0), mode === 'win' ? 4200 : 2200);
  }, []);

  // Keep settings.gameMode automatically aligned with Listening, Quiz, or Guess deck
  useEffect(() => {
    setSettings((prev) => {
      const targetMode = isListeningDeck ? 'listening' : isQuizDeck ? 'quiz' : 'guess';
      return prev.gameMode === targetMode ? prev : { ...prev, gameMode: targetMode };
    });
  }, [isListeningDeck, isQuizDeck]);

  const loadStudioGamesForPicker = useCallback(async () => {
    setLoadingStudioGames(true);
    try {
      const localGames = getAllLocalUserGames(user) || [];
      const mergedMap = new Map<string, any>();

      const addIfPlayable = (g: any, isMineFallback = false) => {
        if (!g || typeof g !== 'object') return;
        const hasQs = isStudioGameMultipleChoice(g);
        const hasCards = Array.isArray(g.cards) && g.cards.length >= 2;
        if (!hasQs && !hasCards) return;
        const id = String(g.id || `${g.title || 'game'}_${mergedMap.size}`);
        const prev = mergedMap.get(id) || {};
        mergedMap.set(id, {
          ...prev,
          ...g,
          id,
          __isMine:
            Boolean(prev.__isMine) ||
            isMineFallback ||
            Boolean(user?.uid && g.userId === user.uid) ||
            g.userId === 'local-user' ||
            g.userId === 'teacher-studio-user',
          __isMultipleChoice: hasQs,
        });
      };

      localGames.forEach((g) => addIfPlayable(g, true));

      try {
        const res = await fetch('/api/platform-cache');
        if (res.ok) {
          const data = await res.json();
          const serverGames = Array.isArray(data?.games)
            ? data.games
            : Array.isArray(data?.publicGames)
            ? data.publicGames
            : [];
          serverGames.forEach((g: any) => addIfPlayable(g, false));
          if (Array.isArray(data?.userGames)) {
            data.userGames.forEach((g: any) => addIfPlayable(g, false));
          }
        }
      } catch {}

      const list = Array.from(mergedMap.values()).sort((a, b) => {
        const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime() || 0;
        const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime() || 0;
        return bTime - aTime;
      });
      setAvailableStudioGames(list);
    } finally {
      setLoadingStudioGames(false);
    }
  }, [user]);

  const openGamesPickerModal = () => {
    setShowGamesPicker(true);
    void loadStudioGamesForPicker();
  };

  const handleSelectStudioGame = (game: any) => {
    const adapted = adaptStudioGameToMagicBallCards(game);
    setSelectedTopicId(`game_${game.id || Date.now()}`);
    setCards(adapted);
    setDeckTitle(String(game.title || game.name || game.topic || 'Loaded Quiz'));
    setActiveSavedGameRef(game);
    setShowGamesPicker(false);
    setHostError('');
    playSfx('deal');
  };

  const openQuestionSetupModal = () => {
    setQuestionBuilderError('');
    setSaveToast('');
    if (isQuizDeck) {
      setDraftQuizTitle(deckTitle || 'My Magic Ball Quiz');
      setDraftQuestions(cardsToDraftQuestions(cards));
    } else {
      setDraftQuizTitle('My Magic Ball Quiz');
      setDraftQuestions([
        {
          id: `mb_q_${Date.now()}_1`,
          questionText: '',
          questionImage: '',
          options: ['', '', '', ''],
          correctOptionIndex: 0,
        },
      ]);
    }
    setShowQuestionSetup(true);
  };

  const buildCardsFromDraft = (): MagicBallCard[] | null => {
    const built: MagicBallCard[] = [];
    for (let i = 0; i < draftQuestions.length; i++) {
      const q = draftQuestions[i];
      const qText = q.questionText.trim();
      const nonEmptyPairs = q.options
        .map((opt, idx) => ({ text: opt.trim(), origIdx: idx }))
        .filter((p) => p.text.length > 0);
      if (!qText && nonEmptyPairs.length === 0) continue;
      if (!qText) {
        setQuestionBuilderError(`Question #${i + 1} needs a question prompt.`);
        return null;
      }
      if (nonEmptyPairs.length < 2) {
        setQuestionBuilderError(`Question #${i + 1} needs at least 2 answer choices.`);
        return null;
      }
      const mappedCorrectIdx = nonEmptyPairs.findIndex((p) => p.origIdx === q.correctOptionIndex);
      const safeCorrectIdx = mappedCorrectIdx >= 0 ? mappedCorrectIdx : 0;
      const cleanOpts = nonEmptyPairs.map((p) => p.text);
      const correctWord = cleanOpts[safeCorrectIdx];
      built.push({
        id: q.id || `mb_custom_q_${Date.now()}_${i + 1}`,
        word: correctWord,
        media: q.questionImage.trim() || '',
        clueText: qText,
        questionText: qText,
        questionImage: q.questionImage.trim() || '',
        speakText: qText,
        customOptions: cleanOpts,
        correctOptionIndex: safeCorrectIdx,
        isQuestionCard: true,
      });
    }
    if (built.length === 0) {
      setQuestionBuilderError('Add at least 1 complete multiple-choice question with a correct answer.');
      return null;
    }
    setQuestionBuilderError('');
    return built;
  };

  const handleApplyDraftQuestions = () => {
    const built = buildCardsFromDraft();
    if (!built) return;
    const finalTitle = draftQuizTitle.trim() || 'My Magic Ball Quiz';
    setCards(built);
    setDeckTitle(finalTitle);
    setSelectedTopicId('custom-quiz');
    setShowQuestionSetup(false);
    setHostError('');
    playSfx('match');
  };

  const handleSaveDraftToMyGames = async () => {
    const built = buildCardsFromDraft();
    if (!built) return;
    const finalTitle = draftQuizTitle.trim() || 'My Magic Ball Quiz';
    setSavingToMyGames(true);
    setSaveToast('');
    try {
      const studioQuestions = magicBallCardsToStudioQuestions(built);
      const result = await persistUserGameToCloudAndCache(
        db,
        user,
        {
          title: finalTitle,
          topic: finalTitle,
          gameType: 'magic-ball',
          originalGameType: 'magic-ball',
          customQuestions: studioQuestions,
          questions: studioQuestions,
          questionCount: studioQuestions.length,
          isPublic: false,
        },
        {
          existingGame: activeSavedGameRef,
          candidateId: activeSavedGameRef?.id || null,
        }
      );
      setActiveSavedGameRef(result.savedGame);
      setCards(built);
      setDeckTitle(finalTitle);
      setSelectedTopicId(`game_${result.id}`);
      setSaveToast('Saved to My Games! You can also play this in any multiple-choice game.');
      playSfx('match');
    } catch (err: any) {
      setQuestionBuilderError(err?.message || 'Could not save to My Games.');
    } finally {
      setSavingToMyGames(false);
    }
  };

  const handleSelectTopic = (topicId: string) => {
    if (topicId === 'loaded-deck' && hasLoadedCustom) {
      setSelectedTopicId('loaded-deck');
      setCards(loadedDeckCards);
      setDeckTitle(String(initialGame?.title || 'Custom Magic Ball'));
      setActiveSavedGameRef(initialGame);
      setShowTopicsFolder(false);
      return;
    }
    const preset = MAGIC_BALL_TOPIC_PRESETS.find((t) => t.id === topicId);
    if (!preset) return;
    setSelectedTopicId(preset.id);
    setCards(preset.cards);
    setDeckTitle(preset.title);
    setActiveSavedGameRef(null);
    setShowTopicsFolder(false);
    setHostError('');
  };

  const handleChangeClassroomTeamCount = (count: number) => {
    const safe = Math.max(2, Math.min(6, count));
    setSingleTeamCount(safe);
    setClassroomTeams((prev) => {
      if (prev.length === safe) return prev;
      if (prev.length > safe) return prev.slice(0, safe);
      const next = [...prev];
      while (next.length < safe) {
        const idx = next.length;
        next.push({
          id: `team_${idx + 1}`,
          name: `Team ${idx + 1}`,
          score: 0,
          streak: 0,
          colorIdx: idx % 6,
        });
      }
      return next;
    });
    setActiveTeamIndex((idx) => Math.min(idx, safe - 1));
  };

  const handleStartSingleDevice = () => {
    setClassroomTeams(createInitialClassroomTeams(singleTeamCount));
    setActiveTeamIndex(0);
    setShowPodiumModal(false);
    setHostStage('SINGLE_DEVICE');
    playSfx('deal');
  };

  const syncFirestoreMarker = useCallback((code: string, active: boolean, title: string) => {
    if (!code) return;
    void safeFirestoreWrite(() =>
      setDoc(
        doc(db, 'ttt_rooms', `magic_ball_${code}`),
        {
          roomCode: code,
          gameType: isListenUp ? 'listen-up' : 'magic-ball',
          title,
          active,
          updatedAt: Date.now(),
        },
        { merge: true }
      )
    );
  }, [isListenUp]);

  const sendControlAction = useCallback(
    async (action: string, payload?: Record<string, any>) => {
      if (!roomCode) return;
      if (roomTransportRef.current === 'firestore') {
        try {
          const nextState = await dispatchHostFirestoreControl(roomCode, action, payload);
          if (nextState) setRoomState(nextState);
        } catch {}
        return;
      }
      try {
        const res = await fetch(`/api/magic-ball/room/${roomCode}/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.state) {
            setRoomState(data.state);
          }
        }
      } catch {}
    },
    [roomCode]
  );

  const handleHostMultiplayer = async () => {
    const minRequired = isQuizDeck || isListeningDeck ? 1 : 2;
    if (cards.length < minRequired) {
      setHostError(
        isListeningDeck
          ? 'Load at least 1 listening clip before hosting!'
          : isQuizDeck
          ? 'Add at least 1 question before hosting Magic Ball!'
          : 'Add at least 2 cards before hosting Magic Ball!'
      );
      return;
    }
    setHostError('');
    setIsHosting(true);
    const code = generateRoomPin();
    try {
      const payloadSettings: MagicBallSettings = {
        ...settings,
        gameMode: isListeningDeck ? 'listening' : isQuizDeck ? 'quiz' : 'guess',
        ...(isListeningDeck
          ? {
              matchFormat: 'solo',
              autoAdvanceScoreboard: false,
              autoRevealWhenAllAnswered: false,
            }
          : {}),
      };
      const reqBody = JSON.stringify({
        title: deckTitle || brandTitle,
        cards,
        settings: payloadSettings,
      });

      let data: any = null;
      let shouldFallbackToFirestore = false;
      let lastErrMsg = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(`/api/magic-ball/room/${code}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: reqBody,
          });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            data = await res.json();
            break;
          }
          // Static hosting (e.g. teacherjanenglish.com) returns 404 or HTML fallback for /api/*
          if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
            shouldFallbackToFirestore = true;
            break;
          }
          const rawText = await res.text().catch(() => '');
          let parsedErr = '';
          try {
            const parsed = JSON.parse(rawText);
            parsedErr = parsed?.error || '';
          } catch {}
          lastErrMsg =
            parsedErr ||
            (res.status >= 500
              ? `Server error (${res.status}). Please try again.`
              : `Could not start ${brandTitle} room (HTTP ${res.status})`);
          if (attempt === 0 && (res.status === 502 || res.status === 503 || res.status === 504)) {
            await new Promise((r) => window.setTimeout(r, 450));
            continue;
          }
          shouldFallbackToFirestore = res.status >= 500;
          break;
        } catch (netErr: any) {
          lastErrMsg = netErr?.message || 'Network error while creating room';
          shouldFallbackToFirestore = true;
          if (attempt === 0) {
            await new Promise((r) => window.setTimeout(r, 350));
            continue;
          }
        }
      }

      if (data?.state) {
        roomTransportRef.current = 'express';
        setRoomTransport('express');
        setRoomCode(code);
        setRoomState(data.state);
        setHostStage('LOBBY');
        syncFirestoreMarker(code, true, deckTitle || brandTitle);
        playSfx('deal');
        return;
      }

      if (shouldFallbackToFirestore) {
        const localState = await createHostFirestoreMagicBallRoom({
          code,
          title: deckTitle || brandTitle,
          gameType: isListenUp ? 'listen-up' : 'magic-ball',
          cards,
          settings: payloadSettings,
        });
        roomTransportRef.current = 'firestore';
        setRoomTransport('firestore');
        setRoomCode(code);
        setRoomState(localState);
        setHostStage('LOBBY');
        playSfx('deal');
        return;
      }

      throw new Error(lastErrMsg || `Could not start ${brandTitle} room`);
    } catch (e: any) {
      setHostError(e?.message || 'Failed to create multiplayer room');
    } finally {
      setIsHosting(false);
    }
  };

  useEffect(() => {
    if (!roomCode || (hostStage !== 'LOBBY' && hostStage !== 'LIVE')) return;

    let cancelled = false;

    try {
      const bc = new BroadcastChannel(`magic_ball_net_${roomCode}`);
      bcRef.current = bc;
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'ping_host') {
          bc.postMessage({ type: 'pong_host', roomCode });
        }
      };
    } catch {}

    if (roomTransport === 'firestore') {
      const unsubFirestore = subscribeHostFirestoreMagicBallRoom(roomCode, (nextState) => {
        if (!cancelled) {
          setRoomState(nextState);
        }
      });
      return () => {
        cancelled = true;
        unsubFirestore();
        try {
          bcRef.current?.close();
        } catch {}
        bcRef.current = null;
      };
    }

    const connectWs = () => {
      if (cancelled || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/magic-ball?room=${encodeURIComponent(
        roomCode
      )}&role=host`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg?.type === 'state' && msg.state) {
              setRoomState(msg.state);
            }
          } catch {}
        };
        ws.onclose = () => {
          if (!cancelled) {
            window.setTimeout(connectWs, 1800);
          }
        };
      } catch {}
    };
    connectWs();

    const pollInterval = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`/api/magic-ball/room/${roomCode}?role=host`);
        if (res.ok) {
          const data = await res.json();
          if (data?.state && !cancelled) {
            setRoomState(data.state);
          }
        }
      } catch {}
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(pollInterval);
      try {
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
      try {
        bcRef.current?.close();
      } catch {}
      bcRef.current = null;
    };
  }, [hostStage, roomCode, roomTransport]);

  useEffect(() => {
    if (!roomState) return;
    if (roomState.phase === 'LOBBY' && hostStage === 'LIVE') {
      setHostStage('LOBBY');
    } else if (roomState.phase !== 'LOBBY' && hostStage === 'LOBBY') {
      setHostStage('LIVE');
    }

    const prevPhase = prevPhaseRef.current;
    if (prevPhase !== roomState.phase) {
      const isListeningPhase = roomState.gameMode === 'listening';
      if (isListeningPhase) {
        stopListeningAudio();
        setAudioElapsedSec(0);
      }
      if (roomState.phase === 'QUESTION') {
        playSfx('deal');
      } else if (roomState.phase === 'COUNTDOWN') {
        playSfx('tick');
      } else if (roomState.phase === 'REVEAL') {
        const hasWinner =
          roomState.roundTeamWinnerIds.length > 0 || roomState.roundWinnerIds.length > 0;
        playSfx(hasWinner ? 'match' : 'mismatch');
        if (hasWinner && !isListeningPhase) {
          triggerConfetti('match');
        }
        if (!isListeningPhase && (roomState.revealedCard?.speakText || roomState.revealedCard?.word)) {
          speakText(roomState.revealedCard.speakText || roomState.revealedCard.word);
        }
      } else if (roomState.phase === 'SCOREBOARD') {
        playSfx('flip');
      } else if (roomState.phase === 'CHAMPION') {
        playSfx('victory');
        triggerConfetti('win');
      }
      prevPhaseRef.current = roomState.phase;
    }

    if (
      roomState.phase === 'COUNTDOWN' &&
      roomState.countdownSecondsLeft !== prevCountdownRef.current
    ) {
      if (roomState.countdownSecondsLeft > 0) {
        playSfx('tick');
      }
      prevCountdownRef.current = roomState.countdownSecondsLeft;
    }
  }, [hostStage, playSfx, roomState, speakText, stopListeningAudio, triggerConfetti]);

  // Reset per-student Show/Hide state (default: hidden) on every new round or lobby reset
  useEffect(() => {
    setRevealedSubmissionIds({});
    setShowTimerMenu(false);
    setShowHostTranscript(false);
  }, [roomState?.roundIndex, roomState?.phase === 'LOBBY']);

  // Track clock offset and run smooth local 200ms display countdown for ListenUp! Host timer
  useEffect(() => {
    if (!roomState || roomState.gameMode !== 'listening') return;
    if (typeof roomState.serverNow === 'number' && roomState.serverNow > 0) {
      hostClockOffsetRef.current = roomState.serverNow - Date.now();
    }

    const durationSec = Math.max(5, Math.min(60, roomState.listeningTimerDurationSec ?? 30));
    setCustomTimerInput(String(durationSec));

    if (roomState.listeningTimeUp && !prevHostTimeUpRef.current) {
      playSfx('mismatch');
    }
    prevHostTimeUpRef.current = Boolean(roomState.listeningTimeUp);

    if (roomState.phase !== 'QUESTION' || !roomState.listeningTimerRunning || !roomState.phaseEndsAt) {
      const staticSec = roomState.listeningTimeUp
        ? 0
        : Math.max(0, Math.min(60, roomState.listeningTimerRemainingSec ?? durationSec));
      setHostDisplayTimerSec(staticSec);
      prevHostTickSecRef.current = staticSec;
      return;
    }

    const updateCountdown = () => {
      const syncedNow = Date.now() + hostClockOffsetRef.current;
      const secsLeft = Math.max(0, Math.ceil((roomState.phaseEndsAt - syncedNow) / 1000));
      setHostDisplayTimerSec(secsLeft);
      if (secsLeft > 0 && secsLeft <= 3 && secsLeft !== prevHostTickSecRef.current) {
        playSfx('tick');
      }
      prevHostTickSecRef.current = secsLeft;
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 200);
    return () => window.clearInterval(interval);
  }, [
    playSfx,
    roomState?.gameMode,
    roomState?.phase,
    roomState?.phaseEndsAt,
    roomState?.listeningTimerDurationSec,
    roomState?.listeningTimerRunning,
    roomState?.listeningTimerRemainingSec,
    roomState?.listeningTimeUp,
    roomState?.serverNow,
  ]);

  useEffect(() => {
    if (hostStage !== 'LIVE' || !roomState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (roomState.phase === 'QUESTION') {
          e.preventDefault();
          sendControlAction(
            roomState.gameMode === 'listening' ? 'check_listening' : 'show_ball'
          );
        } else if (roomState.phase === 'SCOREBOARD') {
          e.preventDefault();
          sendControlAction('next_round');
        } else if (roomState.phase === 'REVEAL') {
          e.preventDefault();
          sendControlAction('show_scoreboard');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hostStage, roomState, sendControlAction]);

  const handleCloseMultiplayerAndBack = async () => {
    if (roomCode) {
      syncFirestoreMarker(roomCode, false, deckTitle || brandTitle);
      await sendControlAction('close_room');
    }
    setRoomCode('');
    setRoomState(null);
    setHostStage('SETUP');
  };

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined' || !roomCode) return '';
    return `${window.location.origin}/?game=${isListenUp ? 'listen-up' : 'magic-ball'}&room=${roomCode}`;
  }, [roomCode, isListenUp]);

  const handleCopyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCopyPin = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedPin(true);
    window.setTimeout(() => setCopiedPin(false), 1800);
  };

  const normalizedSingleCards = useMemo(() => magicCardsToNormalizedFlashcards(cards), [cards]);

  // STAGE 1: SINGLE DEVICE MODE
  // - If ListenUp! / Listening Deck -> Cambridge IELTS dictation mode
  // - If structured Multiple-Choice Questions -> strict correct answers + Magic Ball Mystery Score
  // - If Preloaded Topic -> classic Magic Ball guessing game
  if (hostStage === 'SINGLE_DEVICE') {
    if (isListeningDeck) {
      return (
        <>
          <MagicBallListeningSingleDevice
            brandName={brandTitle}
            cards={cards}
            deckTitle={deckTitle}
            teams={classroomTeams}
            activeTeamIndex={activeTeamIndex}
            autoRotateTurn={autoRotateTurn}
            onSelectActiveTeam={(idx) => setActiveTeamIndex(idx)}
            onAdjustTeamScore={(idx, delta) =>
              setClassroomTeams((prev) =>
                prev.map((t, i) =>
                  i === idx
                    ? {
                        ...t,
                        score: t.score + delta,
                        streak: delta > 0 ? t.streak + 1 : 0,
                      }
                    : t
                )
              )
            }
            onRenameTeam={(idx, name) =>
              setClassroomTeams((prev) => prev.map((t, i) => (i === idx ? { ...t, name } : t)))
            }
            onChangeTeamCount={handleChangeClassroomTeamCount}
            onToggleAutoRotate={() => setAutoRotateTurn((prev) => !prev)}
            onResetScores={() =>
              setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
            }
            onOpenPodium={() => setShowPodiumModal(true)}
            onAdvanceTurn={() =>
              setActiveTeamIndex((prev) => (prev + 1) % Math.max(1, classroomTeams.length))
            }
            onBackToSetup={() => setHostStage('SETUP')}
            onPlaySfx={playSfx}
          />
          {showPodiumModal && (
            <ClassroomPodiumModal
              teams={classroomTeams}
              topic={deckTitle}
              onClose={() => setShowPodiumModal(false)}
              onResetScores={() =>
                setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
              }
            />
          )}
        </>
      );
    }

    if (isQuizDeck) {
      return (
        <>
          {confettiPieces > 0 && (
            <Confetti
              width={viewport.width}
              height={viewport.height}
              numberOfPieces={confettiPieces}
              recycle={false}
              style={{ position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none' }}
            />
          )}
          <MagicBallQuizSingleDevice
            cards={cards}
            deckTitle={deckTitle}
            teams={classroomTeams}
            activeTeamIndex={activeTeamIndex}
            autoRotateTurn={autoRotateTurn}
            onSelectActiveTeam={(idx) => setActiveTeamIndex(idx)}
            onAdjustTeamScore={(idx, delta) =>
              setClassroomTeams((prev) =>
                prev.map((t, i) =>
                  i === idx
                    ? {
                        ...t,
                        score: t.score + delta,
                        streak: delta > 0 ? t.streak + 1 : 0,
                      }
                    : t
                )
              )
            }
            onRenameTeam={(idx, name) =>
              setClassroomTeams((prev) => prev.map((t, i) => (i === idx ? { ...t, name } : t)))
            }
            onChangeTeamCount={handleChangeClassroomTeamCount}
            onToggleAutoRotate={() => setAutoRotateTurn((prev) => !prev)}
            onResetScores={() =>
              setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
            }
            onOpenPodium={() => setShowPodiumModal(true)}
            onAdvanceTurn={() =>
              setActiveTeamIndex((prev) => (prev + 1) % Math.max(1, classroomTeams.length))
            }
            onBackToSetup={() => setHostStage('SETUP')}
            onPlaySfx={playSfx}
            onSpeakText={speakText}
            onTriggerConfetti={triggerConfetti}
          />
          {showPodiumModal && (
            <ClassroomPodiumModal
              teams={classroomTeams}
              topic={deckTitle}
              onClose={() => setShowPodiumModal(false)}
              onResetScores={() =>
                setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
              }
            />
          )}
        </>
      );
    }

    return (
      <div className="min-h-screen w-full flex flex-col bg-gradient-to-br from-[#070d20] via-[#0d193d] to-[#11153a] text-white overflow-x-hidden">
        {confettiPieces > 0 && (
          <Confetti
            width={viewport.width}
            height={viewport.height}
            numberOfPieces={confettiPieces}
            recycle={false}
            style={{ position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none' }}
          />
        )}

        <header className="w-full max-w-[1720px] mx-auto px-3 sm:px-6 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setHostStage('SETUP')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft size={15} />
              <span>Topics & Mode</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={magicBallCardArt}
                alt="Magic Ball"
                className="w-9 h-9 rounded-xl object-cover border-2 border-amber-300 shadow shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-black tracking-tight truncate">
                  Magic Ball · {deckTitle}
                </h1>
                <p className="text-[11px] font-bold text-sky-300 truncate">
                  Single Device Classroom Mode · {cards.length} Cards
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPlayMode('multiplayer');
                setHostStage('SETUP');
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:brightness-110 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer transition whitespace-nowrap"
            >
              <Smartphone size={14} />
              <span>Switch to Multiplayer</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition"
              title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            <FullscreenButton className="!px-2.5 !py-2 !rounded-xl !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white" />
          </div>
        </header>

        <ClassroomTeamBar
          teams={classroomTeams}
          activeTeamIndex={activeTeamIndex}
          autoRotateTurn={autoRotateTurn}
          onSelectTeam={(idx) => setActiveTeamIndex(idx)}
          onChangeTeamCount={handleChangeClassroomTeamCount}
          onRenameTeam={(idx, name) =>
            setClassroomTeams((prev) => prev.map((t, i) => (i === idx ? { ...t, name } : t)))
          }
          onAdjustScore={(idx, delta) =>
            setClassroomTeams((prev) =>
              prev.map((t, i) => (i === idx ? { ...t, score: Math.max(0, t.score + delta) } : t))
            )
          }
          onToggleAutoRotate={() => setAutoRotateTurn((prev) => !prev)}
          onResetScores={() =>
            setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
          }
          onShowPodium={() => setShowPodiumModal(true)}
        />

        <div className="flex-1 flex flex-col min-h-0">
          <MagicBallGame
            cards={normalizedSingleCards}
            cardSides={1}
            teams={classroomTeams}
            activeTeamIndex={activeTeamIndex}
            onSelectTeam={(idx) => setActiveTeamIndex(idx)}
            onAwardTeam={(teamIdx, points, _label, advanceTurn) => {
              setClassroomTeams((prev) =>
                prev.map((t, i) =>
                  i === teamIdx ? { ...t, score: t.score + points, streak: t.streak + 1 } : t
                )
              );
              if (advanceTurn && autoRotateTurn) {
                setActiveTeamIndex((prev) => (prev + 1) % Math.max(1, classroomTeams.length));
              }
            }}
            onNextTurn={() => {
              if (autoRotateTurn) {
                setActiveTeamIndex((prev) => (prev + 1) % Math.max(1, classroomTeams.length));
              }
            }}
            onResetTeamScores={() =>
              setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
            }
            onSpeakText={speakText}
            onPlaySfx={playSfx}
            onTriggerConfetti={triggerConfetti}
            onShowPodium={() => setShowPodiumModal(true)}
            onSwitchMode={() => {}}
            soundEnabled={soundEnabled}
            soundVolume={soundEnabled ? 75 : 0}
          />
        </div>

        {showPodiumModal && (
          <ClassroomPodiumModal
            teams={classroomTeams}
            topic={deckTitle}
            onClose={() => setShowPodiumModal(false)}
            onResetScores={() =>
              setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
            }
          />
        )}
      </div>
    );
  }

  // STAGE 2: MULTIPLAYER LOBBY (HAMSTER COMBAT STYLE — QR + PIN + LIVE ROSTER)
  if (hostStage === 'LOBBY' && roomState) {
    const isLobbyListening = roomState.gameMode === 'listening';
    const isLobbyTeams = roomState.settings.matchFormat === 'teams' && !isLobbyListening;
    const activeTeams = roomState.teams;
    const players = roomState.players;
    const displayHostDomain =
      typeof window !== 'undefined' ? window.location.host : 'teacherjanenglish.com';

    const lobbyBody = (
      <>
          {/* Top Glossy Blue Join Header Bar */}
          <div className="relative z-30 w-[96%] max-w-[1280px] mx-auto mt-3 rounded-[28px] bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] border-[4px] border-white shadow-[0_8px_0_#0c2d57,0_16px_32px_rgba(12,45,87,0.3)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-white">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="bg-white p-2 rounded-2xl shadow-md hover:scale-105 transition cursor-pointer shrink-0 border-2 border-[#0c2d57]"
                title="Click to enlarge QR Code"
              >
                <QRCodeSVG value={joinUrl || roomCode} size={76} level="M" />
              </button>

              <div className="text-left">
                <div className="text-xs font-black uppercase tracking-widest text-sky-100 mb-0.5">
                  Scan QR or Join Online
                </div>
                <div className="text-sm sm:text-lg font-extrabold text-white leading-snug">
                  Go to{' '}
                  <span className="underline font-black decoration-amber-300 decoration-2">
                    {displayHostDomain}
                  </span>
                </div>
                <div className="text-sm sm:text-lg font-extrabold text-sky-100 leading-snug">
                  and enter Game ID:
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCopyPin}
              title="Click to copy Game PIN"
              className="px-5 py-1.5 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white text-4xl sm:text-6xl md:text-7xl font-black tracking-wider text-[#fde047] tabular-nums shadow-[0_5px_0_rgba(12,45,87,0.45)] flex items-center gap-2.5 cursor-pointer hover:brightness-110 transition"
            >
              <span>{roomCode}</span>
              {copiedPin && <Check className="w-7 h-7 text-emerald-400 stroke-[3]" />}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyJoinLink}
                className="px-4 py-2.5 rounded-2xl bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:brightness-105 text-[#0c2d57] font-black text-xs sm:text-sm border-2 border-white shadow-[0_4px_0_#0369a1] flex items-center gap-1.5 cursor-pointer transition"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700 stroke-[3]" />
                    <span>Copied Link!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 stroke-[2.5]" />
                    <span>Copy Join Link</span>
                  </>
                )}
              </button>

              {onSwitchToStudentJoin && (
                <button
                  type="button"
                  onClick={() => onSwitchToStudentJoin(roomCode)}
                  className="p-2.5 rounded-2xl bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-2 border-white/50 text-white cursor-pointer"
                  title="Test Student View"
                >
                  <Smartphone className="w-5 h-5" />
                </button>
              )}

              <FullscreenButton
                targetId="magic-ball-lobby-container"
                className="!p-2.5 !rounded-2xl !bg-[#0c2d57]/60 hover:!bg-[#0c2d57]/80 !text-white !border-2 !border-white/50 !shadow-none cursor-pointer"
              />

              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className="p-2.5 rounded-2xl bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-2 border-white/50 text-white cursor-pointer"
                title={soundEnabled ? 'Mute Sound' : 'Unmute Sound'}
              >
                {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={handleCloseMultiplayerAndBack}
                className="p-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 border-2 border-white text-white cursor-pointer shadow"
                title="Back to Setup"
              >
                <X className="w-5 h-5 stroke-[2.8]" />
              </button>
            </div>
          </div>

          {/* Main Frosted Light-Blue Lobby Panel */}
          <div className="relative z-20 w-[96%] max-w-[1280px] mx-auto my-4 flex-1 flex flex-col">
            <div
              className="w-full flex-1 rounded-[36px] p-5 sm:p-7 border-[6px] border-white ring-4 ring-[#6bc2ff]/85 shadow-[0_24px_60px_rgba(7,48,94,0.42),0_10px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)] flex flex-col justify-between gap-4 backdrop-blur-md"
              style={{
                background: isListenUp || isLobbyListening
                  ? 'linear-gradient(180deg, rgba(184,225,255,0.92) 0%, rgba(223,242,255,0.94) 30%, rgba(242,250,255,0.94) 60%, rgba(181,222,255,0.93) 100%)'
                  : 'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)',
              }}
            >
              {/* Action & Title Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white text-white text-2xl sm:text-3xl font-black tabular-nums shadow-[0_4px_0_rgba(12,45,87,0.3)]">
                    <span>{players.length}</span>
                    <Users className="w-6 h-6 sm:w-7 sm:h-7 text-[#38bdf8]" />
                  </div>
                </div>

                <div className="text-center flex flex-col items-center">
                  {(isListenUp || isLobbyListening) && (
                    <div className="-mt-2 mb-0.5">
                      <ListenUpLogo3D compact />
                    </div>
                  )}
                  <h1 className="text-xl sm:text-3xl font-black tracking-tight text-[#0c2d57] uppercase drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                    {isListenUp || isLobbyListening ? roomState.title : `${brandTitle} · ${roomState.title}`}
                  </h1>
                  <div className="text-xs font-extrabold uppercase tracking-widest text-[#0369a1]">
                    {isLobbyListening
                      ? `Listening Dictation • ${
                          roomState.settings.maxRounds === 0
                            ? `${roomState.totalRounds} Clips (Until Host Ends)`
                            : `${roomState.totalRounds} Clips`
                        } • +1 Pt Per Correct Word`
                      : `${
                          isLobbyTeams
                            ? `${roomState.settings.teamCount} Teams`
                            : 'Solo Mode'
                        } • ${roomState.totalRounds} Rounds • Host Clicks Show`}
                  </div>
                </div>

                {players.length > 0 ? (
                  <BaamboozleBlueButton
                    onClick={() => sendControlAction('start_game')}
                    className="min-w-[210px]"
                  >
                    <Play className="w-6 h-6 text-white fill-white drop-shadow-[0_2px_0_#035388]" />
                    <span className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                      Start Game
                    </span>
                  </BaamboozleBlueButton>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="min-w-[210px] px-6 py-3.5 rounded-full bg-slate-300/90 text-slate-600 border-[4px] border-white font-black text-base sm:text-lg shadow-[0_5px_0_#94a3b8] cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Waiting for Players...</span>
                  </button>
                )}
              </div>

              {/* Joined Students / Teams Area */}
              <div className="flex-1 overflow-y-auto py-2">
                {players.length === 0 ? (
                  isListenUp || isLobbyListening ? (
                    <div className="min-h-[270px] flex flex-col md:flex-row items-center justify-between gap-5 bg-white/80 rounded-3xl border-[3px] border-dashed border-[#38bdf8] p-5 sm:p-6">
                      <div className="w-36 sm:w-44 md:w-48 aspect-[3/4] rounded-[26px] overflow-hidden border-[4px] border-white shadow-[0_12px_28px_rgba(12,45,87,0.28)] ring-3 ring-sky-300 shrink-0">
                        <img
                          src={listenUpBoyBig}
                          alt="ListenUp! student listener"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 flex flex-col items-center justify-center text-center px-2">
                        <QrCode className="w-12 h-12 text-[#0284c7] mb-2" />
                        <div className="text-xl sm:text-2xl font-black text-[#0c2d57]">
                          Waiting for Students to Join...
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-[#0369a1] mt-1.5 max-w-md">
                          Scan the QR code, share the join link, or enter Game ID{' '}
                          <span className="font-mono font-black text-[#0c2d57]">{roomCode}</span>.
                          Host plays audio &amp; students type what they hear!
                        </p>
                      </div>
                      <div className="w-36 sm:w-44 md:w-48 aspect-[3/4] rounded-[26px] overflow-hidden border-[4px] border-white shadow-[0_12px_28px_rgba(12,45,87,0.28)] ring-3 ring-pink-300 shrink-0">
                        <img
                          src={listenUpGirlBig}
                          alt="ListenUp! student listener"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="h-56 flex flex-col items-center justify-center text-center bg-white/75 rounded-3xl border-[3px] border-dashed border-[#38bdf8] p-6">
                      <QrCode className="w-12 h-12 text-[#0284c7] mb-2" />
                      <div className="text-xl sm:text-2xl font-black text-[#0c2d57]">
                        Waiting for Students to Join...
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[#0369a1] mt-1">
                        Scan the QR code, share the join link, or enter Game ID {roomCode}. Host shows Magic Ball &amp; student devices answer live!
                      </p>
                    </div>
                  )
                ) : isLobbyTeams ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeTeams.map((team) => {
                      const members = players.filter((p) => p.teamId === team.id);
                      const teamCfg = MAGIC_BALL_TEAMS.find((t) => t.id === team.id);
                      return (
                        <div
                          key={team.id}
                          className="bg-white text-[#0c2d57] rounded-3xl overflow-hidden shadow-[0_6px_0_#38bdf8] border-[3px] border-[#7dd3fc] flex flex-col"
                        >
                          <div
                            className={`bg-gradient-to-r ${
                              teamCfg?.bgClass || 'from-sky-500 to-blue-600'
                            } text-white px-4 py-2.5 flex items-center justify-between gap-2`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xl">{team.emoji}</span>
                              <span className="font-black text-base sm:text-lg truncate">
                                {team.name}
                              </span>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-black/20 text-white text-xs font-black shrink-0">
                              {members.length} {members.length === 1 ? 'player' : 'players'}
                            </span>
                          </div>

                          <div className="p-3.5 flex-1">
                            {members.length === 0 ? (
                              <p className="text-xs font-bold text-[#0369a1]/70 italic py-2 text-center">
                                Waiting for teammates...
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {members.map((player) => (
                                  <div
                                    key={player.id}
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-sky-50 border-2 border-[#bae6fd] text-[#0c2d57] text-xs sm:text-sm font-black shadow-xs"
                                  >
                                    <span className="text-base">{player.avatar}</span>
                                    <span className="max-w-[130px] truncate">{player.name}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        sendControlAction('remove_player', { playerId: player.id })
                                      }
                                      title="Remove player"
                                      className="ml-0.5 text-rose-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                    {players.map((player) => (
                      <div
                        key={player.id}
                        className="group relative bg-white text-[#0c2d57] rounded-3xl p-4 shadow-[0_6px_0_#38bdf8] border-[3px] border-[#7dd3fc] flex flex-col items-center text-center animate-in zoom-in-95 duration-150"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            sendControlAction('remove_player', { playerId: player.id })
                          }
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center opacity-90 hover:opacity-100 transition cursor-pointer shadow-xs"
                          title="Remove student"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="text-4xl my-1">{player.avatar}</div>
                        <div className="font-black text-sm sm:text-base text-[#0c2d57] truncate w-full mt-1">
                          {player.name}
                        </div>
                        <span className="mt-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                          Ready
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {showQrModal && (
            <div
              className="fixed inset-0 z-[150] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
              onClick={() => setShowQrModal(false)}
            >
              <div
                className="bg-white text-[#0c2d57] rounded-[32px] p-8 max-w-md w-full flex flex-col items-center gap-5 shadow-2xl border-4 border-[#38bdf8]"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-2xl font-black uppercase">Scan to Join {brandTitle}</h3>
                <QRCodeSVG value={joinUrl || roomCode} size={300} level="M" />
                <div className="font-mono text-4xl font-black tracking-[0.22em] text-[#0284c7]">
                  {roomCode}
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  className="px-6 py-2.5 rounded-2xl bg-[#0c2d57] hover:bg-[#1e3a8a] text-white font-black cursor-pointer transition"
                >
                  Close
                </button>
              </div>
            </div>
          )}
      </>
    );

    return (
      <div
        id="magic-ball-lobby-container"
        className="w-full min-h-screen flex-1 flex flex-col select-none relative"
      >
        {isListenUp || isLobbyListening ? (
          <div
            className="w-full min-h-screen flex-1 flex flex-col relative bg-cover bg-center bg-no-repeat"
            style={{ backgroundImage: `url(${listenUpStageBg})` }}
          >
            <div className="absolute inset-0 bg-gradient-to-b from-sky-950/25 via-transparent to-sky-950/35 pointer-events-none" />
            {lobbyBody}
          </div>
        ) : (
          <GameBackground>{lobbyBody}</GameBackground>
        )}
      </div>
    );
  }

  // STAGE 3: MULTIPLAYER LIVE ARENA (HOST SHOWS MAGIC BALL / LISTENING AUDIO + LIVE SCOREBOARD)
  if (hostStage === 'LIVE' && roomState) {
    const isQuizLive = roomState.gameMode === 'quiz';
    const isListeningLive = roomState.gameMode === 'listening';
    const isTeams = roomState.settings.matchFormat === 'teams' && !isListeningLive;
    const isOpened = roomState.phase === 'REVEAL';
    const isCountdown = roomState.phase === 'COUNTDOWN';
    const isQuestion = roomState.phase === 'QUESTION';
    const isScoreboard = roomState.phase === 'SCOREBOARD';
    const isChampion = roomState.phase === 'CHAMPION';

    const rankedUnits = isTeams
      ? [...roomState.teams].sort((a, b) => b.score - a.score)
      : [...roomState.players].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount);
    const rankedPlayers = [...roomState.players].sort(
      (a, b) => b.score - a.score || b.correctCount - a.correctCount
    );
    const maxScore = Math.max(1, rankedUnits[0]?.score || 1);
    const optLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const clipDurationSec =
      audioActualDurationSec && audioActualDurationSec > 0.5
        ? audioActualDurationSec
        : Math.max(2.5, Number(roomState.audioDurationSec) || 4.5);
    const clipProgressPct = Math.min(100, Math.max(0, (audioElapsedSec / clipDurationSec) * 100));
    const formatClipSec = (s: number) => {
      const total = Math.max(0, Math.floor(s));
      const mins = Math.floor(total / 60);
      const secs = total % 60;
      return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    };

    const isBrightListenStage = isListeningLive && (isQuestion || isOpened);

    return (
      <div
        id="magic-ball-live-container"
        className={`min-h-screen w-full flex flex-col overflow-x-hidden select-none relative ${
          isBrightListenStage
            ? 'bg-gradient-to-b from-[#d8ebff] via-[#e9f4ff] to-[#cfe5ff] text-[#0f295c]'
            : 'bg-gradient-to-br from-[#060b1c] via-[#0f1d45] to-[#1a113b] text-white'
        }`}
      >
        {isBrightListenStage && (
          <svg
            viewBox="0 0 1440 900"
            preserveAspectRatio="none"
            className="pointer-events-none fixed inset-0 w-full h-full z-0"
            aria-hidden="true"
          >
            <path d="M 0 190 Q 320 320 520 580 T 1050 900 L 0 900 Z" fill="#c4e0ff" opacity="0.45" />
            <path d="M 1440 160 Q 1120 340 1040 620 T 680 900 L 1440 900 Z" fill="#b9dbff" opacity="0.4" />
            <path d="M 0 540 Q 260 470 460 720 T 860 900 L 0 900 Z" fill="#aed5ff" opacity="0.32" />
            <path d="M 1440 580 Q 1240 540 1080 760 T 840 900 L 1440 900 Z" fill="#9ecbff" opacity="0.3" />
          </svg>
        )}
        {confettiPieces > 0 && (
          <Confetti
            width={viewport.width}
            height={viewport.height}
            numberOfPieces={confettiPieces}
            recycle={isChampion}
            style={{ position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none' }}
          />
        )}

        <style>{`
          @keyframes mbHostFloat {
            0%, 100% { transform: translate3d(0, 0px, 0); }
            50% { transform: translate3d(0, -12px, 0); }
          }
          @keyframes mbHostRock {
            0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
            18% { transform: translate3d(-15px, -6px, 0) rotate(-18deg) scale(1.06); }
            46% { transform: translate3d(15px, -6px, 0) rotate(18deg) scale(1.07); }
            72% { transform: translate3d(-7px, -2px, 0) rotate(-8deg) scale(1.03); }
            100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
          }
          @keyframes mbHostCardPop {
            0% { transform: translate3d(0, 74px, 0) scale(0.18) rotate(-10deg); opacity: 0; }
            56% { transform: translate3d(0, -16px, 0) scale(1.12) rotate(3deg); opacity: 1; }
            100% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); opacity: 1; }
          }
          @keyframes mbHostBurst {
            0% { transform: rotate(0deg) scale(0.84); opacity: 0.78; }
            50% { transform: rotate(180deg) scale(1.06); opacity: 1; }
            100% { transform: rotate(360deg) scale(0.84); opacity: 0.78; }
          }
        `}</style>

        <header
          className={`relative z-20 w-full shrink-0 ${
            isBrightListenStage
              ? 'bg-gradient-to-r from-[#0e2354] via-[#0c1f4c] to-[#0a1a40] text-white shadow-[0_4px_18px_rgba(10,26,64,0.28)]'
              : 'border-b border-white/10'
          }`}
        >
          <div className="w-full max-w-[1620px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono text-sm sm:text-base font-black tracking-widest px-3 py-1 rounded-xl bg-amber-400 text-slate-950 shadow shrink-0">
                PIN {roomCode}
              </span>
              {isBrightListenStage && (
                <img
                  src={listenUpCardArt}
                  alt={brandTitle}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover border-2 border-sky-300/75 shadow shrink-0"
                />
              )}
              <span className="font-mono tabular-nums font-black text-amber-300 text-base sm:text-lg shrink-0">
                {isListeningLive ? 'Clip' : isQuizLive ? 'Q' : 'Ball'}{' '}
                {Math.min(roomState.roundIndex + 1, roomState.totalRounds)} / {roomState.totalRounds}
              </span>
              {isListeningLive && (
                <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-black uppercase hidden md:inline-flex items-center gap-1 shrink-0">
                  <Headphones size={12} />
                  <span>+1 pt / correct word · Until Host Ends</span>
                </span>
              )}
              {isQuizLive && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-black uppercase hidden md:inline-flex items-center gap-1 shrink-0">
                  <Zap size={12} />
                  <span>Fastest Correct +100</span>
                </span>
              )}
              <span className="text-white/30 hidden sm:inline">·</span>
              <span className="text-sm font-extrabold text-slate-200 hidden sm:inline truncate max-w-[240px]">
                {roomState.title}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isQuestion && !isListeningLive && roomState.hostSpeakText && (
                <button
                  type="button"
                  onClick={() => speakText(roomState.hostSpeakText!)}
                  className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-sky-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Volume2 size={14} className="text-amber-300" />
                  <span>{isQuizLive ? 'Read Question' : 'Word Hint'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer transition"
              >
                {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
              <button
                type="button"
                onClick={() => sendControlAction('back_to_lobby')}
                className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-xs cursor-pointer transition"
              >
                Lobby
              </button>
              <button
                type="button"
                onClick={handleCloseMultiplayerAndBack}
                className="px-3.5 py-1.5 rounded-full bg-rose-600/90 hover:bg-rose-500 font-bold text-xs cursor-pointer transition"
              >
                End
              </button>
              {isBrightListenStage && (
                <div className="hidden md:flex items-center gap-1.5 pl-2 ml-1 border-l border-white/20">
                  <Headphones size={19} className="text-sky-300" strokeWidth={2.5} />
                  <span className="text-base font-black tracking-tight">
                    <span className="text-white">Listen</span>
                    <span className="text-[#fbbf24]">Up!</span>
                  </span>
                </div>
              )}
              <FullscreenButton
                targetId="magic-ball-live-container"
                className="!px-2.5 !py-1.5 !rounded-full !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white"
              />
            </div>
          </div>
        </header>

        {isListeningLive && (isQuestion || isOpened) && (
          <main className="relative z-10 flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT / MAIN: Crisp White Dictation Player & Student Checks */}
            <div className="lg:col-span-8 space-y-5">
              <div className="rounded-[28px] bg-white border border-sky-100 shadow-[0_22px_55px_rgba(14,45,105,0.12)] p-5 sm:p-7 space-y-5 text-[#0f295c]">
                {/* Top nav row matching bright classroom mockup */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={roomState.roundIndex <= 0}
                      onClick={() => sendControlAction('prev_round')}
                      className="w-10 h-10 rounded-full bg-[#edf4ff] hover:bg-[#dbeafe] text-[#0f295c] disabled:opacity-35 flex items-center justify-center cursor-pointer transition"
                      title="Previous clip"
                    >
                      <ChevronLeft size={20} strokeWidth={2.5} />
                    </button>
                    <span className="font-black text-xl sm:text-2xl text-[#0f295c] tabular-nums tracking-tight">
                      {roomState.roundIndex + 1} / {roomState.totalRounds}
                    </span>
                    <button
                      type="button"
                      onClick={() => sendControlAction('skip_round')}
                      className="w-10 h-10 rounded-full bg-[#edf4ff] hover:bg-[#dbeafe] text-[#0f295c] flex items-center justify-center cursor-pointer transition"
                      title="Next clip"
                    >
                      <ChevronRight size={20} strokeWidth={2.5} />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold">
                    {roomState.ieltsSection && (
                      <span className="px-4 py-1.5 rounded-full bg-[#1062e6] text-white shadow-xs inline-flex items-center gap-1.5">
                        <Headphones size={14} strokeWidth={2.5} />
                        <span>{roomState.ieltsSection}</span>
                      </span>
                    )}
                    {roomState.ieltsTopic && (
                      <span className="px-4 py-1.5 rounded-full bg-[#eef5ff] border border-[#d6e6ff] text-[#0f295c] inline-flex items-center gap-1.5">
                        <MapPin size={14} className="text-[#1062e6]" />
                        <span>{roomState.ieltsTopic}</span>
                      </span>
                    )}
                    <span className="px-4 py-1.5 rounded-full bg-[#fef0b8] border border-[#f5db7b] text-[#172554] inline-flex items-center gap-1.5 tabular-nums">
                      <Users size={14} className="text-[#92400e]" />
                      <span>
                        {roomState.players.filter((p) => p.hasAnsweredCurrentRound).length} /{' '}
                        {roomState.players.length} typed
                      </span>
                    </span>
                  </div>
                </div>

                {/* Audio Play Button + Scrubber + Accent + Speed Control */}
                <div className="space-y-2">
                  <div className="rounded-2xl bg-[#eef5ff] border border-[#d4e5ff] px-4 sm:px-5 py-3.5 flex items-center gap-3.5 sm:gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        const clipText = roomState.listeningTranscript || roomState.hostSpeakText || '';
                        if (audioPlaying || audioLoading) {
                          stopListeningAudio();
                        } else if (clipText) {
                          playListeningAudio(clipText, clipDurationSec, audioSpeed, undefined, {
                            course: inferCambridgeCourse(
                              roomState.title,
                              roomState.ieltsSection,
                              roomState.revealedCard?.id
                            ),
                            section: roomState.ieltsSection || '',
                            topic: roomState.ieltsTopic || '',
                            clipId: roomState.revealedCard?.id || `round_${roomState.roundIndex}`,
                          });
                          void sendControlAction('play_audio', { speed: audioSpeed });
                        }
                      }}
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition shadow-[0_6px_16px_rgba(16,98,230,0.34)] ${
                        audioPlaying || audioLoading
                          ? 'bg-gradient-to-b from-[#0ea5e9] to-[#0284c7] text-white scale-105'
                          : 'bg-gradient-to-b from-[#1a74f6] to-[#0a52cc] hover:brightness-110 text-white'
                      }`}
                      title={
                        audioLoading
                          ? 'Preparing Cambridge studio voice...'
                          : audioPlaying
                          ? 'Stop audio'
                          : 'Play Cambridge studio voice'
                      }
                    >
                      {audioLoading ? (
                        <Loader2 size={22} className="animate-spin" />
                      ) : audioPlaying ? (
                        <Square size={18} className="fill-white" />
                      ) : (
                        <Play size={22} className="fill-white ml-0.5" />
                      )}
                    </button>

                    <div className="flex-1 flex items-center gap-3.5">
                      <span className="font-bold text-sm sm:text-base text-[#0f295c] shrink-0 tabular-nums">
                        {formatClipSec(audioElapsedSec)} / {formatClipSec(clipDurationSec)}
                      </span>
                      <div className="relative flex-1 h-2 rounded-full bg-[#c5d7ef] overflow-visible">
                        <div
                          className="h-full rounded-full bg-[#1062e6] transition-all duration-75"
                          style={{ width: `${clipProgressPct}%` }}
                        />
                        <div
                          className="w-5 h-5 rounded-full bg-white border border-sky-200 shadow-[0_2px_8px_rgba(15,41,92,0.28)] absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
                          style={{ left: `${clipProgressPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const nextAccent: CambridgeAccentMode =
                            cambridgeAccent === 'auto'
                              ? 'uk'
                              : cambridgeAccent === 'uk'
                              ? 'au'
                              : 'auto';
                          setCambridgeAccent(nextAccent);
                          const clipText =
                            roomState.listeningTranscript || roomState.hostSpeakText || '';
                          if (audioPlaying && clipText) {
                            playListeningAudio(clipText, clipDurationSec, audioSpeed, undefined, {
                              accent: nextAccent,
                            });
                          }
                        }}
                        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sky-50 border border-[#cddff7] text-xs font-extrabold text-[#1e3a8a] shadow-xs cursor-pointer transition"
                        title="Switch Cambridge exam accent (Auto Exam Mix / British RP / Australian)"
                      >
                        <Volume2 size={14} className="text-[#1062e6]" />
                        <span>
                          {cambridgeAccent === 'auto'
                            ? audioVoiceInfo?.accentLabel || 'Cambridge Auto'
                            : cambridgeAccent === 'uk'
                            ? 'British RP'
                            : 'Australian'}
                        </span>
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowHostSpeedMenu((prev) => !prev)}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-[#cddff7] font-black text-sm text-[#0f295c] shadow-xs cursor-pointer flex items-center gap-1.5 transition"
                        >
                          <span>{audioSpeed}x</span>
                          <ChevronDown size={15} className="text-[#4b6285]" />
                        </button>
                        {showHostSpeedMenu && (
                          <div className="absolute right-0 mt-1.5 rounded-xl bg-white border border-[#cddff7] shadow-xl py-1 z-30 min-w-[84px]">
                            {([0.75, 1, 1.25] as const).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => {
                                  setAudioSpeed(s);
                                  updateCambridgePlaybackRate(s);
                                  setShowHostSpeedMenu(false);
                                }}
                                className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm font-bold hover:bg-[#eef5ff] cursor-pointer ${
                                  audioSpeed === s ? 'text-[#1062e6]' : 'text-[#0f295c]'
                                }`}
                              >
                                {s}x
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {audioError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold text-rose-700">
                      <div className="flex items-center gap-2">
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{audioError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const clipText =
                            roomState.listeningTranscript || roomState.hostSpeakText || '';
                          if (clipText) playListeningAudio(clipText, clipDurationSec, audioSpeed);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] cursor-pointer shrink-0"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                </div>

                {/* Host-only Answer Sentence Box */}
                <div className="rounded-2xl bg-[#f1f6fd] border-2 border-[#a8c7f5] p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-[#1062e6]">
                      {isOpened ? 'Correct Sentence (Shown to All Students)' : 'Host Audio Script'}
                    </span>
                    {!isOpened && (
                      <button
                        type="button"
                        onClick={() => setShowHostTranscript((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-sky-50 border border-[#cddff7] text-xs font-bold text-[#0f295c] cursor-pointer shadow-xs"
                      >
                        {showHostTranscript ? <EyeOff size={13} /> : <Eye size={13} />}
                        <span>{showHostTranscript ? 'Hide Answer' : 'Show Answer'}</span>
                      </button>
                    )}
                  </div>
                  <p
                    className={`text-lg sm:text-2xl leading-snug ${
                      isOpened || showHostTranscript
                        ? 'font-black text-[#0f295c]'
                        : 'font-semibold italic text-[#7c94b8]'
                    }`}
                  >
                    {isOpened || showHostTranscript
                      ? roomState.listeningTranscript || roomState.hostSpeakText || 'Audio sentence ready'
                      : 'Hidden — Click "Show Answer" or "Check & Show Answer"'}
                  </p>
                </div>

                {/* Host Controls: Check & Show Answer, Modifiable Countdown Timer (up to 1:00), Skip */}
                <div className="flex flex-wrap items-center gap-3">
                  {isQuestion ? (
                    <>
                      <button
                        type="button"
                        onClick={() => sendControlAction('check_listening')}
                        className={`px-7 py-3 rounded-2xl bg-gradient-to-b from-[#166ef4] to-[#0a51c9] hover:brightness-110 text-white font-black text-base shadow-[0_6px_18px_rgba(16,98,230,0.3)] cursor-pointer transition flex items-center gap-2 ${
                          roomState.listeningTimeUp ? 'ring-4 ring-amber-300/80 animate-pulse' : ''
                        }`}
                      >
                        <Check size={18} strokeWidth={3} />
                        <span>Check &amp; Show Answer</span>
                      </button>

                      {/* Countdown Timer (modifiable 5s–60s / max 1 minute) between Check & Show Answer and Skip */}
                      {(() => {
                        const timerDurationSec = Math.max(
                          5,
                          Math.min(60, roomState.listeningTimerDurationSec ?? 30)
                        );
                        const isTimerRunning = Boolean(roomState.listeningTimerRunning);
                        const isTimeUp = Boolean(roomState.listeningTimeUp);
                        const shownSec = isTimeUp ? 0 : hostDisplayTimerSec;
                        const isUrgent = isTimerRunning && shownSec > 0 && shownSec <= 5;
                        const isWarning = isTimerRunning && shownSec > 5 && shownSec <= 10;
                        const isPausedMidway =
                          !isTimerRunning && !isTimeUp && shownSec > 0 && shownSec < timerDurationSec;

                        const applyTimerSeconds = (nextSec: number) => {
                          const clamped = Math.max(5, Math.min(60, Math.round(nextSec)));
                          setCustomTimerInput(String(clamped));
                          void sendControlAction('set_listening_timer', { seconds: clamped });
                        };

                        return (
                          <div className="relative">
                            <div
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl border-2 shadow-xs transition ${
                                isTimeUp
                                  ? 'bg-rose-50 border-rose-400 text-rose-800'
                                  : isUrgent
                                  ? 'bg-rose-50 border-rose-400 text-rose-700'
                                  : isWarning
                                  ? 'bg-amber-50 border-amber-400 text-amber-900'
                                  : isTimerRunning
                                  ? 'bg-[#eff6ff] border-[#166ef4] text-[#0f295c]'
                                  : 'bg-[#fef9db] border-[#f5d142] text-[#172554]'
                              }`}
                            >
                              <button
                                type="button"
                                disabled={timerDurationSec <= 5}
                                onClick={() => applyTimerSeconds(timerDurationSec - 5)}
                                className="w-7 h-7 rounded-xl bg-white/85 hover:bg-white border border-black/10 flex items-center justify-center disabled:opacity-35 cursor-pointer transition"
                                title="Decrease timer by 5 seconds (min 5s)"
                              >
                                <Minus size={14} strokeWidth={3} />
                              </button>

                              <button
                                type="button"
                                onClick={() => setShowTimerMenu((prev) => !prev)}
                                className="px-2 py-1 rounded-xl hover:bg-black/5 flex items-center gap-1.5 cursor-pointer transition"
                                title="Click to modify countdown (up to 1:00)"
                              >
                                <Clock
                                  size={15}
                                  className={
                                    isTimeUp || isUrgent
                                      ? 'text-rose-600 animate-pulse'
                                      : isTimerRunning
                                      ? 'text-[#1062e6]'
                                      : 'text-amber-700'
                                  }
                                />
                                <span className="font-mono font-black text-base tabular-nums min-w-[46px] text-center">
                                  {isTimeUp ? "0:00" : formatClipSec(shownSec)}
                                </span>
                                {isTimeUp && (
                                  <span className="text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-rose-600 text-white">
                                    Time&apos;s Up
                                  </span>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={timerDurationSec >= 60}
                                onClick={() => applyTimerSeconds(timerDurationSec + 5)}
                                className="w-7 h-7 rounded-xl bg-white/85 hover:bg-white border border-black/10 flex items-center justify-center disabled:opacity-35 cursor-pointer transition"
                                title="Increase timer by 5 seconds (max 1:00)"
                              >
                                <Plus size={14} strokeWidth={3} />
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  sendControlAction(
                                    isTimerRunning ? 'pause_listening_timer' : 'start_listening_timer',
                                    { seconds: timerDurationSec }
                                  )
                                }
                                className={`px-3 py-1.5 rounded-xl font-black text-xs flex items-center gap-1 cursor-pointer transition shadow-xs ${
                                  isTimerRunning
                                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                    : 'bg-[#1062e6] hover:bg-[#0a51c9] text-white'
                                }`}
                                title={
                                  isTimerRunning
                                    ? 'Pause countdown'
                                    : isTimeUp
                                    ? 'Restart countdown'
                                    : isPausedMidway
                                    ? 'Resume countdown'
                                    : 'Start countdown'
                                }
                              >
                                {isTimerRunning ? (
                                  <>
                                    <Pause size={13} className="fill-white" />
                                    <span>Pause</span>
                                  </>
                                ) : (
                                  <>
                                    <Play size={13} className="fill-white" />
                                    <span>{isPausedMidway ? 'Resume' : 'Start'}</span>
                                  </>
                                )}
                              </button>

                              {(isTimerRunning || isPausedMidway || isTimeUp) && (
                                <button
                                  type="button"
                                  onClick={() => sendControlAction('reset_listening_timer')}
                                  className="w-7 h-7 rounded-xl bg-white/85 hover:bg-white border border-black/10 text-[#0f295c] flex items-center justify-center cursor-pointer transition"
                                  title="Reset countdown"
                                >
                                  <RotateCcw size={13} strokeWidth={2.5} />
                                </button>
                              )}
                            </div>

                            {showTimerMenu && (
                              <div className="absolute left-0 mt-2 w-60 rounded-2xl bg-white border-2 border-[#c8dbf5] shadow-2xl p-3 z-40 space-y-2.5 text-[#0f295c]">
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-black uppercase tracking-wider text-[#1062e6]">
                                    Countdown (Max 1:00)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setShowTimerMenu(false)}
                                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    <X size={14} />
                                  </button>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5">
                                  {[15, 30, 45, 60].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => {
                                        applyTimerSeconds(preset);
                                        setShowTimerMenu(false);
                                      }}
                                      className={`py-1.5 rounded-xl font-black text-xs border cursor-pointer transition ${
                                        timerDurationSec === preset
                                          ? 'bg-[#1062e6] border-[#1062e6] text-white'
                                          : 'bg-[#f4f8ff] border-[#d4e5ff] text-[#0f295c] hover:bg-[#e5f0ff]'
                                      }`}
                                    >
                                      {preset === 60 ? '1:00' : `${preset}s`}
                                    </button>
                                  ))}
                                </div>
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const parsed = Number(customTimerInput);
                                    if (Number.isFinite(parsed)) {
                                      applyTimerSeconds(parsed);
                                    }
                                    setShowTimerMenu(false);
                                  }}
                                  className="flex items-center gap-1.5 pt-1 border-t border-slate-100"
                                >
                                  <input
                                    type="number"
                                    min={5}
                                    max={60}
                                    value={customTimerInput}
                                    onChange={(e) => setCustomTimerInput(e.target.value)}
                                    className="w-20 px-2.5 py-1.5 rounded-xl bg-[#f4f8ff] border border-[#c8dbf5] font-mono font-black text-sm text-[#0f295c] outline-none focus:border-[#1062e6]"
                                  />
                                  <span className="text-xs font-bold text-[#4b6285]">sec (5–60)</span>
                                  <button
                                    type="submit"
                                    className="ml-auto px-2.5 py-1.5 rounded-xl bg-[#1062e6] hover:bg-[#0a51c9] text-white font-black text-xs cursor-pointer"
                                  >
                                    Set
                                  </button>
                                </form>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => sendControlAction('skip_round')}
                        className="px-6 py-3 rounded-2xl bg-gradient-to-b from-white to-[#eef4fc] hover:from-[#f8fbff] hover:to-[#e3eefc] border-2 border-[#c8dbf5] text-[#0f295c] font-black text-sm shadow-xs cursor-pointer transition flex items-center gap-1.5"
                      >
                        <SkipForward size={16} />
                        <span>Skip</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => sendControlAction('show_scoreboard')}
                        className="px-7 py-3 rounded-2xl bg-gradient-to-b from-[#fde047] to-[#facc15] hover:brightness-105 text-[#172554] font-black text-base shadow-md cursor-pointer transition flex items-center gap-2"
                      >
                        <Trophy size={18} />
                        <span>Show Leaderboard</span>
                        <ArrowRight size={18} strokeWidth={3} />
                      </button>
                      <button
                        type="button"
                        onClick={() => sendControlAction('next_round')}
                        className="px-6 py-3 rounded-2xl bg-gradient-to-b from-[#166ef4] to-[#0a51c9] hover:brightness-110 text-white font-black text-sm shadow-sm cursor-pointer transition flex items-center gap-1.5"
                      >
                        <span>
                          {roomState.settings.maxRounds > 0 &&
                          roomState.roundIndex + 1 >= roomState.totalRounds
                            ? 'Final Results'
                            : 'Skip to Next Sentence'}
                        </span>
                        <ArrowRight size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => sendControlAction('end_game')}
                        className="px-5 py-3 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm cursor-pointer transition shadow-xs"
                      >
                        End Game
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Student Submissions / Graded Word-by-Word Breakdown */}
              <div className="rounded-[28px] bg-white border border-sky-100 p-5 sm:p-6 space-y-3 shadow-[0_14px_38px_rgba(14,45,105,0.09)] text-[#0f295c]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                    <Users size={19} className="text-[#1062e6]" />
                    <span>
                      {isOpened ? 'Student Word-by-Word Corrections' : 'Student Submissions'}
                    </span>
                  </h3>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isOpened &&
                      roomState.players.some((p) => p.hasAnsweredCurrentRound) && (() => {
                        const submittedPlayers = roomState.players.filter(
                          (p) => p.hasAnsweredCurrentRound
                        );
                        const allShown = submittedPlayers.every(
                          (p) => Boolean(revealedSubmissionIds[p.id])
                        );
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              if (allShown) {
                                setRevealedSubmissionIds({});
                              } else {
                                const next: Record<string, boolean> = {};
                                submittedPlayers.forEach((p) => {
                                  next[p.id] = true;
                                });
                                setRevealedSubmissionIds(next);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#eef5ff] hover:bg-[#dbeafe] border border-[#c8dbf5] text-[11px] font-black text-[#0f295c] cursor-pointer transition"
                          >
                            {allShown ? <EyeOff size={12} /> : <Eye size={12} />}
                            <span>{allShown ? 'Hide All' : 'Show All'}</span>
                          </button>
                        );
                      })()}

                    <span className="text-xs font-bold text-[#4b6285]">
                      {roomState.players.filter((p) => p.hasAnsweredCurrentRound).length} /{' '}
                      {roomState.players.length} submitted
                    </span>
                  </div>
                </div>

                {isOpened && roomState.players.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#4b6285] bg-[#f6faff] border border-[#dce9fa] rounded-xl px-3 py-1.5">
                    <span className="inline-flex items-center gap-1">
                      <span className="px-1.5 py-0.2 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-black">
                        word
                      </span>
                      <span>Correct</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="px-1.5 py-0.2 rounded bg-rose-50 border border-rose-300 text-rose-700 font-black">
                        <span className="line-through">wrong</span> →{' '}
                        <span className="text-emerald-800">correct</span>
                      </span>
                      <span>Correction</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="px-1.5 py-0.2 rounded bg-amber-50 border border-dashed border-amber-400 text-amber-900 font-black">
                        + word
                      </span>
                      <span>Missing</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="px-1.5 py-0.2 rounded bg-rose-100 border border-rose-300 text-rose-800 line-through font-black">
                        extra
                      </span>
                      <span>Extra word</span>
                    </span>
                  </div>
                )}

                {roomState.players.length === 0 ? (
                  <p className="text-sm font-bold text-[#64748b] py-5 text-center">
                    No students in room yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {roomState.players.map((p) => {
                      const res = p.listeningResult;
                      const isStudentShown = Boolean(revealedSubmissionIds[p.id]);
                      return (
                        <div
                          key={p.id}
                          className={`rounded-2xl border-2 p-3 space-y-2 ${
                            isOpened
                              ? res?.allCorrect
                                ? 'bg-emerald-50 border-emerald-300'
                                : (res?.correctWordsCount || 0) > 0
                                ? 'bg-sky-50 border-sky-300'
                                : 'bg-rose-50 border-rose-300'
                              : p.hasAnsweredCurrentRound
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-[#f6faff] border-[#dce9fa]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-lg">{p.avatar}</span>
                              <div className="min-w-0">
                                <p className="font-black text-sm text-[#0f295c] truncate flex items-center gap-1.5">
                                  <span>{p.name}</span>
                                  {p.isBot && (
                                    <span className="text-[10px] font-black text-amber-700 bg-amber-100 px-1.5 rounded">
                                      BOT
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] font-bold text-[#0e5cd8] font-mono">
                                  Total Score: {p.score} pts
                                </p>
                              </div>
                            </div>
                            {isOpened ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#fde047] border border-[#eab308] text-[#172554] font-black text-[11px] shrink-0">
                                +{res?.correctWordsCount || 0} / {res?.totalWordsCount || 0} pts
                              </span>
                            ) : p.hasAnsweredCurrentRound ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-black text-[11px] flex items-center gap-1">
                                  <Check size={11} />
                                  <span>Submitted</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedSubmissionIds((prev) => ({
                                      ...prev,
                                      [p.id]: !prev[p.id],
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-black cursor-pointer transition ${
                                    isStudentShown
                                      ? 'bg-[#0f295c] border-[#0f295c] text-white'
                                      : 'bg-white hover:bg-sky-50 border-[#c8dbf5] text-[#0f295c]'
                                  }`}
                                  title={
                                    isStudentShown
                                      ? `Hide ${p.name}'s answer`
                                      : `Show ${p.name}'s answer`
                                  }
                                >
                                  {isStudentShown ? <EyeOff size={11} /> : <Eye size={11} />}
                                  <span>{isStudentShown ? 'Hide' : 'Show'}</span>
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] font-bold text-[#64748b] shrink-0">
                                {roomState.listeningTimeUp ? 'No answer' : 'Typing...'}
                              </span>
                            )}
                          </div>

                          {!isOpened && p.hasAnsweredCurrentRound && (
                            <div
                              className={`rounded-xl px-3 py-2 border text-xs ${
                                isStudentShown
                                  ? 'bg-white border-emerald-300 text-[#0f295c] font-bold'
                                  : 'bg-white/70 border-emerald-200/80 text-[#64748b] italic font-semibold'
                              }`}
                            >
                              {isStudentShown
                                ? p.typedAnswer || '(Empty submission)'
                                : 'Answer hidden — click Show to view'}
                            </div>
                          )}

                          {isOpened && res ? (
                            <ListenUpWordDiff
                              result={res}
                              theme="light"
                              compact
                              showStudentRawLine
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT SIDEBAR: Crisp White Host Leaderboard */}
            <aside className="lg:col-span-4 rounded-[28px] bg-white border border-sky-100 p-5 sm:p-6 shadow-[0_20px_50px_rgba(14,45,105,0.11)] space-y-3 lg:sticky lg:top-4 text-[#0f295c]">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-sky-100">
                <h3 className="font-black text-lg flex items-center gap-2 text-[#0f295c]">
                  <Trophy size={20} className="text-amber-500" />
                  <span>Leaderboard</span>
                </h3>
                <span className="text-[11px] font-black uppercase text-[#4b6285]">
                  Student Standings
                </span>
              </div>

              <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
                {rankedPlayers.length === 0 ? (
                  <p className="text-xs font-bold text-[#64748b] text-center py-6">
                    Waiting for students to join...
                  </p>
                ) : (
                  rankedPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border-2 ${
                        idx === 0 && p.score > 0
                          ? 'bg-[#fef9db] border-[#facc15]'
                          : 'bg-[#f6faff] border-[#dce9fa]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-black text-[#1062e6] w-6">
                          #{idx + 1}
                        </span>
                        <span className="text-lg">{p.avatar}</span>
                        <div className="min-w-0">
                          <p className="font-black text-sm text-[#0f295c] truncate">{p.name}</p>
                          <p className="text-[11px] font-bold text-[#64748b]">
                            {p.correctCount} correct words
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-black text-base text-[#0e5cd8]">
                          {p.score} pts
                        </p>
                        {isOpened && (p.lastRoundPoints || 0) > 0 && (
                          <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black">
                            +{p.lastRoundPoints}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </aside>
          </main>
        )}

        {!isListeningLive && (isQuestion || isCountdown || isOpened) && (
          <main className="flex-1 w-full max-w-[1540px] mx-auto px-4 sm:px-6 py-3 flex flex-col items-center justify-between gap-3">
            {/* ALWAYS-VISIBLE LIVE SCORES BAR EVERY TIME A QUESTION APPEARS */}
            <div className="w-full rounded-2xl bg-slate-950/75 border border-amber-400/25 px-3.5 py-2 flex items-center gap-2.5 overflow-x-auto shadow-lg">
              <div className="flex items-center gap-1.5 text-amber-300 font-black text-xs uppercase tracking-wider shrink-0 pr-1 border-r border-white/15">
                <Trophy size={14} />
                <span>Live Scores</span>
              </div>
              <div className="flex items-center gap-2 flex-nowrap">
                {rankedUnits.length === 0 ? (
                  <span className="text-xs font-bold text-slate-400">Waiting for players...</span>
                ) : (
                  rankedUnits.slice(0, 12).map((unit: any, idx: number) => {
                    const won = isOpened && Boolean(unit.wonLastRound);
                    const earned =
                      unit.lastRoundPoints || (won ? (isQuizLive ? 100 : 1) : 0);
                    const answeredNow =
                      isQuestion &&
                      (isTeams ? Boolean(unit.isTeamReady) : Boolean(unit.hasAnsweredCurrentRound));
                    return (
                      <div
                        key={unit.id}
                        className={`px-3 py-1.5 rounded-xl border-2 flex items-center gap-2 transition-all shrink-0 ${
                          won
                            ? 'bg-emerald-500/25 border-emerald-300 shadow-[0_0_18px_rgba(16,185,129,0.5)] scale-105'
                            : answeredNow
                            ? 'bg-sky-500/20 border-sky-300/75'
                            : idx === 0 && unit.score > 0
                            ? 'bg-amber-400/15 border-amber-300/55'
                            : 'bg-slate-900/80 border-white/15'
                        }`}
                      >
                        <span className="font-mono text-[11px] font-black text-amber-300">
                          #{idx + 1}
                        </span>
                        <span className="text-base leading-none">
                          {unit.emoji || unit.avatar}
                        </span>
                        <span className="font-black text-xs max-w-[100px] truncate">
                          {unit.name}
                        </span>
                        <span className="font-mono font-black text-xs sm:text-sm text-amber-300">
                          {unit.score}
                        </span>
                        {won && earned > 0 ? (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-400 text-slate-950 text-[10px] font-black">
                            {isQuizLive ? `⚡ +${earned}` : `+${earned}`}
                          </span>
                        ) : answeredNow ? (
                          <Check size={13} className="text-emerald-400" />
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Question Heading / Prompt */}
            <div className="text-center space-y-1.5 max-w-4xl mx-auto">
              <p className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300">
                {isOpened
                  ? isQuizLive
                    ? 'Correct Answer Revealed!'
                    : 'Magic Ball Opened!'
                  : isCountdown
                  ? `Opening Magic Ball... ${Math.max(1, roomState.countdownSecondsLeft)}!`
                  : isQuizLive
                  ? 'Fastest Correct Answer Earns +100 · Wrong Gets 0'
                  : 'Options Sent to All Student Devices'}
              </p>
              <div className="flex items-center justify-center gap-3 flex-wrap">
                {isQuizLive && roomState.roundQuestionImage && !isOpened && (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border-2 border-sky-200 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-md">
                    <FlashcardMediaThumb
                      media={roomState.roundQuestionImage}
                      alt={roomState.roundQuestionText || 'Question'}
                      className="w-full h-full object-contain"
                      emojiStyle={{ fontSize: '2.5rem' }}
                    />
                  </div>
                )}
                <h2 className="text-xl sm:text-3xl lg:text-4xl font-black tracking-tight leading-snug">
                  {isQuizLive
                    ? isOpened
                      ? `Answer: ${roomState.revealedCard?.word || 'Revealed!'}`
                      : roomState.roundQuestionText || 'Choose the correct answer!'
                    : isOpened
                    ? roomState.revealedCard?.word || 'Revealed!'
                    : 'What is inside the Magic Ball?'}
                </h2>
              </div>
              {!isQuizLive && isQuestion && roomState.roundClueText && (
                <p className="text-sm sm:text-base font-bold text-sky-200/90 max-w-2xl mx-auto">
                  Hint: {roomState.roundClueText}
                </p>
              )}
            </div>

            {/* Center Stage: Quiz Choices (left) + Magic Ball (center/right) */}
            <div
              className={`w-full flex-1 flex flex-col ${
                isQuizLive ? 'lg:grid lg:grid-cols-12 items-center gap-5' : 'items-center justify-center'
              }`}
            >
              {isQuizLive && (
                <div className="lg:col-span-6 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  {roomState.roundOptions.map((opt, idx) => {
                    const isCorrectOpt = isOpened && roomState.correctOptionId === opt.id;
                    const optColors = [
                      'from-rose-500/90 to-red-600/90 border-rose-300/60',
                      'from-sky-500/90 to-blue-600/90 border-sky-300/60',
                      'from-amber-400/95 to-orange-500/95 border-amber-200/70 text-slate-950',
                      'from-emerald-500/90 to-teal-600/90 border-emerald-300/60',
                      'from-fuchsia-500/90 to-purple-600/90 border-fuchsia-300/60',
                      'from-indigo-500/90 to-violet-600/90 border-indigo-300/60',
                    ];
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-2xl border-2 px-4 py-3.5 flex items-center gap-3 shadow-lg transition-all ${
                          isOpened
                            ? isCorrectOpt
                              ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 border-white text-slate-950 ring-4 ring-emerald-300/80 scale-[1.02]'
                              : 'bg-slate-900/60 border-white/10 text-slate-400 opacity-50'
                            : `bg-gradient-to-b ${optColors[idx % optColors.length]}`
                        }`}
                      >
                        <span className="w-9 h-9 rounded-xl bg-black/25 text-white font-mono font-black text-base flex items-center justify-center shrink-0">
                          {optLetters[idx] || idx + 1}
                        </span>
                        {opt.image && (
                          <div className="w-10 h-10 rounded-lg bg-white p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                            <FlashcardMediaThumb
                              media={opt.image}
                              alt={opt.label}
                              className="w-full h-full object-contain"
                              emojiStyle={{ fontSize: '1.5rem' }}
                            />
                          </div>
                        )}
                        <span className="font-black text-base sm:text-lg leading-tight flex-1 break-words">
                          {opt.label}
                        </span>
                        {isCorrectOpt && (
                          <span className="w-7 h-7 rounded-full bg-white text-emerald-700 flex items-center justify-center shrink-0">
                            <Check size={16} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div
                className={`${
                  isQuizLive ? 'lg:col-span-6' : ''
                } relative flex flex-col items-center justify-center py-2`}
              >
                {isOpened && (
                  <div
                    className="pointer-events-none absolute w-[340px] h-[340px] sm:w-[420px] sm:h-[420px] rounded-full"
                    style={{
                      background:
                        'conic-gradient(from 0deg, transparent 0deg 22deg, rgba(250,204,21,0.38) 22deg 45deg, transparent 45deg 68deg, rgba(56,189,248,0.3) 68deg 90deg, transparent 90deg 112deg, rgba(250,204,21,0.38) 112deg 135deg, transparent 135deg 158deg, rgba(56,189,248,0.3) 158deg 180deg, transparent 180deg 202deg, rgba(250,204,21,0.38) 202deg 225deg, transparent 225deg 248deg, rgba(56,189,248,0.3) 248deg 270deg, transparent 270deg 292deg, rgba(250,204,21,0.38) 292deg 315deg, transparent 315deg 338deg, rgba(56,189,248,0.3) 338deg 360deg)',
                      filter: 'blur(3px)',
                      animation: 'mbHostBurst 9s linear infinite',
                    }}
                  />
                )}

                {isCountdown && (
                  <div className="pointer-events-none absolute -top-10 z-40">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-4 border-white shadow-[0_0_40px_rgba(250,204,21,0.95)] flex items-center justify-center font-mono tabular-nums text-5xl sm:text-6xl font-black text-slate-950 animate-bounce">
                      {Math.max(1, roomState.countdownSecondsLeft)}
                    </div>
                  </div>
                )}

                <div
                  onClick={() => {
                    if (isQuestion) sendControlAction('show_ball');
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && isQuestion) {
                      e.preventDefault();
                      sendControlAction('show_ball');
                    }
                  }}
                  className={`relative ${
                    isQuizLive
                      ? 'w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72'
                      : 'w-64 h-64 sm:w-80 sm:h-80 lg:w-[320px] lg:h-[320px]'
                  } flex items-center justify-center cursor-pointer`}
                  style={{
                    animation: isCountdown
                      ? 'mbHostRock 0.85s ease-in-out infinite'
                      : isQuestion
                      ? 'mbHostFloat 3.1s ease-in-out infinite'
                      : undefined,
                  }}
                >
                  <div
                    className="absolute inset-0 rounded-full transition-all duration-500 ease-out"
                    style={{
                      clipPath: 'inset(50% 0 0 0)',
                      transform: isOpened
                        ? 'translate3d(0, 26%, 0) scale(0.94)'
                        : 'translate3d(0, 0, 0)',
                      background:
                        'radial-gradient(circle at 38% 66%, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)',
                      boxShadow:
                        'inset 0 -18px 28px rgba(15, 23, 42, 0.28), 0 18px 36px rgba(0, 0, 0, 0.5)',
                      border: '8px solid #0f172a',
                    }}
                  >
                    <div className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-slate-900" />
                  </div>

                  <div
                    className="absolute inset-0 rounded-full transition-all duration-500 ease-out pointer-events-none"
                    style={{
                      clipPath: 'inset(0 0 49.5% 0)',
                      transformOrigin: '50% 50%',
                      transform: isOpened
                        ? 'translate3d(-12%, -54%, 0) rotate(-26deg) scale(0.9)'
                        : 'translate3d(0, 0, 0) rotate(0deg)',
                      background:
                        'radial-gradient(circle at 32% 24%, #ff6b6b 0%, #ef4444 42%, #b91c1c 86%, #7f1d1d 100%)',
                      border: '8px solid #0f172a',
                      boxShadow:
                        'inset 0 16px 26px rgba(255,255,255,0.34), inset 0 -10px 18px rgba(127,29,29,0.45)',
                    }}
                  >
                    <div
                      className="absolute top-[11%] left-[15%] w-[34%] h-[18%] rounded-full"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.08) 100%)',
                        transform: 'rotate(-26deg)',
                      }}
                    />
                    <div className="absolute top-[25%] left-[11%] w-[9%] h-[8%] rounded-full bg-white/75" />
                  </div>

                  <div
                    className={`absolute inset-x-1 top-1/2 -translate-y-1/2 flex items-center justify-center transition-all duration-400 pointer-events-none ${
                      isOpened ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
                    }`}
                  >
                    <div className="w-full h-6 sm:h-7 bg-slate-950 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.55)]" />
                    <div className="absolute w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-slate-950 flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
                      <div
                        className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full border-[3px] flex items-center justify-center transition-all duration-200 ${
                          isCountdown
                            ? 'bg-amber-300 border-white shadow-[0_0_32px_rgba(250,204,21,1)] scale-110'
                            : roomState.allUnitsAnswered
                            ? 'bg-emerald-300 border-white shadow-[0_0_28px_rgba(16,185,129,0.95)] animate-pulse'
                            : 'bg-gradient-to-b from-white via-slate-100 to-slate-200 border-slate-400 shadow-[0_0_18px_rgba(56,189,248,0.55)]'
                        }`}
                      >
                        <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 bg-white border-slate-300" />
                      </div>
                    </div>
                  </div>

                  {isOpened && roomState.revealedCard && (
                    <div
                      className="relative z-30 flex flex-col items-center justify-center"
                      style={{
                        animation: 'mbHostCardPop 0.54s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                      }}
                    >
                      <div className="w-52 h-52 sm:w-64 sm:h-64 rounded-[2rem] bg-white border-[5px] border-amber-300 shadow-[0_0_52px_rgba(250,204,21,0.8),0_20px_42px_rgba(0,0,0,0.58)] p-4 flex flex-col items-center justify-center gap-2 text-center">
                        {roomState.revealedCard.media ? (
                          <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                            <FlashcardMediaThumb
                              media={roomState.revealedCard.media}
                              alt={roomState.revealedCard.word}
                              className="w-full h-full object-contain"
                              emojiStyle={{ fontSize: '5.5rem' }}
                            />
                          </div>
                        ) : (
                          <Sparkles size={44} className="text-amber-500" />
                        )}
                        <div className="w-full text-center pt-1.5 border-t border-slate-100">
                          {isQuizLive && (
                            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                              Correct Answer
                            </p>
                          )}
                          <p className="text-lg sm:text-xl font-black text-slate-900 leading-tight break-words">
                            {roomState.revealedCard.word}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className={`mt-3 w-48 sm:w-60 h-5 rounded-full transition-all duration-300 ${
                    isOpened
                      ? 'bg-amber-400/35 shadow-[0_0_38px_rgba(250,204,21,0.75)] scale-110'
                      : roomState.allUnitsAnswered
                      ? 'bg-emerald-400/35 shadow-[0_0_34px_rgba(16,185,129,0.75)]'
                      : 'bg-sky-400/25 shadow-[0_0_28px_rgba(56,189,248,0.45)]'
                  }`}
                />

                <div className="mt-4 flex flex-col items-center gap-2">
                  {isQuestion && (
                    <>
                      <button
                        type="button"
                        onClick={() => sendControlAction('show_ball')}
                        className={`px-8 sm:px-10 py-3.5 rounded-2xl font-black text-lg sm:text-xl border-2 border-b-[6px] flex items-center gap-3 shadow-2xl cursor-pointer transition active:translate-y-0.5 ${
                          roomState.allUnitsAnswered
                            ? 'bg-gradient-to-b from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 border-white border-b-emerald-800 shadow-[0_0_40px_rgba(16,185,129,0.65)] animate-pulse'
                            : 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 border-yellow-100 border-b-orange-800 shadow-[0_12px_32px_rgba(251,191,36,0.45)]'
                        }`}
                      >
                        <Eye size={24} strokeWidth={2.8} />
                        <span>
                          {roomState.allUnitsAnswered
                            ? 'All Answered! Show Magic Ball'
                            : 'Show Magic Ball'}
                        </span>
                      </button>
                      <p className="text-xs sm:text-sm font-bold text-slate-300">
                        <span className="font-mono text-amber-300 font-black">
                          {roomState.answeredUnitsCount} / {roomState.totalActiveUnitsCount}
                        </span>{' '}
                        {isTeams ? 'teams' : 'players'} locked in · Click{' '}
                        <span className="text-white font-black">Show</span> anytime to reveal
                      </p>
                    </>
                  )}

                  {isCountdown && (
                    <div className="px-6 py-3 rounded-2xl bg-amber-400/15 border border-amber-300/40 text-amber-200 font-black text-lg flex items-center gap-2">
                      <Sparkles size={18} className="animate-spin text-amber-300" />
                      <span>Opening Magic Ball...</span>
                    </div>
                  )}

                  {isOpened && (
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <div className="px-5 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-black text-sm sm:text-base flex items-center gap-2">
                        {isQuizLive ? (
                          <Zap size={18} className="fill-amber-300 text-amber-300" />
                        ) : (
                          <Star size={18} className="fill-amber-300 text-amber-300" />
                        )}
                        <span>
                          {isQuizLive
                            ? roomState.fastestWinnerName
                              ? `Fastest Correct: ${roomState.fastestWinnerName} (+100 PTS${
                                  roomState.fastestAnswerMs != null
                                    ? ` · ${(roomState.fastestAnswerMs / 1000).toFixed(1)}s`
                                    : ''
                                })`
                              : 'No correct answer this round (0 pts)'
                            : isTeams
                            ? roomState.roundTeamWinnerIds.length > 0
                              ? `${roomState.roundTeamWinnerIds.length} Winning ${
                                  roomState.roundTeamWinnerIds.length === 1 ? 'Team' : 'Teams'
                                } Earned +1 PT!`
                              : 'No team caught it this round!'
                            : roomState.roundWinnerIds.length > 0
                            ? `${roomState.roundWinnerIds.length} ${
                                roomState.roundWinnerIds.length === 1 ? 'Player' : 'Players'
                              } Earned +1 PT!`
                            : 'No one caught it this round!'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => sendControlAction('show_scoreboard')}
                        className="px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center gap-1.5 cursor-pointer transition shadow"
                      >
                        <span>Live Scoreboard</span>
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </main>
        )}

        {isScoreboard && (
          <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 flex flex-col justify-center gap-6">
            <div className="text-center space-y-1.5">
              <p className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300">
                Live Scoring · After {isListeningLive ? 'Clip' : isQuizLive ? 'Question' : 'Ball'}{' '}
                {roomState.roundIndex + 1} of {roomState.totalRounds}
              </p>
              <h2 className="text-3xl sm:text-5xl font-black tracking-tight flex items-center justify-center gap-3">
                <Trophy size={36} className="text-amber-300" />
                <span>Live Standings</span>
              </h2>
            </div>

            <div className="space-y-3">
              {rankedUnits.map((unit: any, idx: number) => {
                const pct = Math.max(8, Math.round((unit.score / maxScore) * 100));
                const wonRound = Boolean(unit.wonLastRound);
                const earned =
                  unit.lastRoundPoints || (wonRound ? (isQuizLive ? 100 : 1) : 0);
                return (
                  <div
                    key={unit.id}
                    className={`rounded-2xl p-4 border-2 transition-all ${
                      wonRound
                        ? 'bg-emerald-500/15 border-emerald-400/70 shadow-[0_0_24px_rgba(16,185,129,0.25)]'
                        : idx === 0 && unit.score > 0
                        ? 'bg-amber-400/10 border-amber-300/60'
                        : 'bg-slate-900/80 border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-xl font-mono font-black text-base flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-950'
                              : idx === 2
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="text-2xl shrink-0">{unit.emoji || unit.avatar}</span>
                        <span className="font-black text-lg sm:text-xl truncate">{unit.name}</span>
                        {idx === 0 && unit.score > 0 && (
                          <Crown size={18} className="text-amber-300 shrink-0" />
                        )}
                        {earned > 0 && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-xs shrink-0">
                            {isListeningLive
                              ? `+${earned} ${earned === 1 ? 'WORD' : 'WORDS'}`
                              : isQuizLive
                              ? `⚡ FASTEST +${earned} PTS`
                              : `+${earned} PT`}
                          </span>
                        )}
                      </div>
                      <div className="font-mono tabular-nums font-black text-2xl sm:text-3xl text-amber-300 shrink-0">
                        {unit.score}{' '}
                        <span className="text-xs font-bold text-slate-400">
                          pt{unit.score === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    <div className="h-3 w-full rounded-full bg-slate-950/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${pct}%`,
                          background:
                            unit.color ||
                            (idx === 0 ? '#fbbf24' : idx === 1 ? '#38bdf8' : '#a855f7'),
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {roomState.settings.autoAdvanceScoreboard && (
                <button
                  type="button"
                  onClick={() => sendControlAction('toggle_pause_auto')}
                  className="px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 font-black text-sm flex items-center gap-2 cursor-pointer transition"
                >
                  {roomState.autoPaused ? <Play size={16} /> : <Pause size={16} />}
                  <span>
                    {roomState.autoPaused
                      ? 'Resume Auto-Next'
                      : `Next Ball in ${roomState.scoreboardSecondsLeft}s`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => sendControlAction('next_round')}
                className="px-8 py-4 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 font-black text-lg border-2 border-yellow-100 border-b-[6px] border-b-orange-700 flex items-center gap-2.5 shadow-xl cursor-pointer transition"
              >
                <span>
                  {isListeningLive && roomState.settings.maxRounds === 0
                    ? 'Next Sentence'
                    : roomState.roundIndex + 1 >= roomState.totalRounds
                    ? 'Show Final Champions'
                    : isListeningLive
                    ? 'Next Sentence'
                    : 'Next Magic Ball'}
                </span>
                <ArrowRight size={20} strokeWidth={3} />
              </button>
              {isListeningLive && (
                <button
                  type="button"
                  onClick={() => sendControlAction('end_game')}
                  className="px-6 py-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-base border-b-[6px] border-rose-800 shadow-xl cursor-pointer transition"
                >
                  End Game
                </button>
              )}
            </div>
          </main>
        )}

        {isChampion && (
          <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 flex flex-col items-center justify-center gap-6 text-center">
            <div className="w-24 h-24 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-4 border-white shadow-[0_0_45px_rgba(250,204,21,0.85)] flex items-center justify-center">
              <Trophy size={48} className="text-slate-950" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-black uppercase tracking-[0.22em] text-amber-300">
                {brandTitle} Champions!
              </p>
              <h2 className="text-4xl sm:text-5xl font-black tracking-tight">
                {rankedUnits[0]
                  ? `${'emoji' in rankedUnits[0] ? rankedUnits[0].emoji : rankedUnits[0].avatar || ''} ${
                      rankedUnits[0].name
                    } Wins!`
                  : 'Game Complete!'}
              </h2>
            </div>

            <div className="w-full max-w-2xl space-y-2.5 text-left">
              {rankedUnits.map((unit: any, idx: number) => (
                <div
                  key={unit.id}
                  className={`flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl border-2 ${
                    idx === 0
                      ? 'bg-amber-400/20 border-amber-300 shadow-lg'
                      : 'bg-slate-900/80 border-white/15'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-black text-lg text-amber-300 w-8">
                      #{idx + 1}
                    </span>
                    <span className="text-2xl">{unit.emoji || unit.avatar}</span>
                    <span className="font-black text-lg truncate">{unit.name}</span>
                  </div>
                  <span className="font-mono tabular-nums font-black text-2xl text-amber-300">
                    {unit.score} pts
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => sendControlAction('play_again')}
                className="px-7 py-4 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-110 text-slate-950 font-black text-lg border-b-[6px] border-emerald-800 flex items-center gap-2 shadow-xl cursor-pointer transition"
              >
                <RotateCcw size={20} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => sendControlAction('back_to_lobby')}
                className="px-6 py-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 font-black text-base cursor-pointer transition"
              >
                Back to Lobby
              </button>
              <button
                type="button"
                onClick={handleCloseMultiplayerAndBack}
                className="px-6 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-base cursor-pointer transition"
              >
                Change Topic
              </button>
            </div>
          </main>
        )}
      </div>
    );
  }

  // STAGE 0: SETUP SCREEN (SINGLE DEVICE + MULTIPLAYER + 12+ TOPICS)
  return (
    <>
      {isListenUp ? (
        <MotionConfig reducedMotion="user">
        <div
          id="listen-up-setup-stage"
          className="min-h-screen w-full relative overflow-x-hidden flex flex-col items-center justify-between py-3 sm:py-4 px-3 sm:px-6 bg-cover bg-center bg-no-repeat select-none"
          style={{ backgroundImage: `url(${listenUpStageBg})` }}
        >
          {/* Subtle top/bottom ambient vignette so controls always pop over sunlit classroom */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-900/15 via-transparent to-amber-950/20" />

          {/* Floating Top Controls Bar (Magnetic Buttons) */}
          <div className="relative z-30 w-full max-w-[1260px] flex items-center justify-between gap-2">
            <MagneticButton
              type="button"
              onClick={onExit}
              className="px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.22)] border-2 border-white flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft size={15} strokeWidth={2.8} />
              <span>Back</span>
            </MagneticButton>

            <div className="flex items-center gap-2 shrink-0">
              {onSwitchToStudentJoin && (
                <MagneticButton
                  type="button"
                  onClick={() => onSwitchToStudentJoin('')}
                  className="px-4 py-2 rounded-full bg-gradient-to-b from-[#1e3a8a] to-[#0f1f4b] hover:brightness-110 text-white font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.35)] border-2 border-sky-200/90 flex items-center gap-1.5 cursor-pointer"
                >
                  <Smartphone size={14} />
                  <span>Join with PIN</span>
                </MagneticButton>
              )}
              <FullscreenButton
                targetId="listen-up-setup-stage"
                className="!p-2 !rounded-full !bg-white/95 hover:!bg-white !text-[#0f295c] !border-2 !border-white !shadow-[0_6px_18px_rgba(12,45,87,0.22)]"
              />
            </div>
          </div>

          {/* Center Stage: Overlapping 3D LISTEN UP! Logo + Frosted Sky-Blue Glass Panel */}
          <div className="relative z-20 w-full max-w-[770px] xl:max-w-[820px] mx-auto my-auto pt-1 pb-2 flex flex-col items-center">
            {/* Overlapping 3D Logo Badge */}
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={LISTENUP_SPRING}
              className="relative z-30 -mb-8 sm:-mb-10"
            >
              <ListenUpLogo3D />
            </motion.div>

            {/* Frosted Sky-Blue Classroom Control Panel */}
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={LISTENUP_SOFT}
              className="w-full rounded-[32px] border-[3px] border-white/95 ring-4 ring-sky-300/80 shadow-[0_24px_64px_rgba(12,45,87,0.42),inset_0_2px_12px_rgba(255,255,255,0.88)] bg-gradient-to-b from-[#6ec6ff]/92 via-[#dff3ff]/94 to-[#b6e3ff]/95 backdrop-blur-md px-4 sm:px-6 pt-10 sm:pt-12 pb-5 space-y-3.5"
            >
              {/* Segmented Mode Capsule with Tap Pill Glide + Toggle Squash */}
              <div className="relative rounded-full p-1 bg-white/95 border-2 border-sky-200 shadow-[inset_0_2px_6px_rgba(14,165,233,0.18)] grid grid-cols-2 gap-1.5">
                {(['single', 'multiplayer'] as const).map((mode) => {
                  const isActive = playMode === mode;
                  return (
                    <motion.button
                      key={mode}
                      type="button"
                      onClick={() => setPlayMode(mode)}
                      whileTap={{ scaleX: 1.04, scaleY: 0.94 }}
                      className={`relative z-10 px-3 sm:px-4 py-2 rounded-full font-black text-xs sm:text-base flex items-center justify-center gap-2.5 cursor-pointer transition-colors ${
                        isActive ? 'text-white' : 'text-[#0c2d57] hover:text-[#1e3a8a]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="listenup-mode-pill"
                          transition={LISTENUP_SPRING}
                          className={`absolute inset-0 rounded-full -z-10 ${
                            mode === 'single'
                              ? 'bg-gradient-to-b from-[#0f4596] via-[#0c357a] to-[#082458] shadow-[0_4px_14px_rgba(8,36,88,0.42)]'
                              : 'bg-gradient-to-b from-[#1d4ed8] via-[#1e3a8a] to-[#172554] shadow-[0_4px_14px_rgba(23,37,84,0.42)]'
                          }`}
                        />
                      )}
                      <motion.span
                        animate={
                          isActive
                            ? { scale: [1, 1.18, 0.95, 1], rotate: [0, -6, 4, 0] }
                            : { scale: 1, rotate: 0 }
                        }
                        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isActive
                            ? mode === 'single'
                              ? 'bg-amber-400 text-[#0c2d57] shadow-sm'
                              : 'bg-sky-300 text-[#0c2d57] shadow-sm'
                            : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {mode === 'single' ? (
                          <Monitor size={16} strokeWidth={2.6} />
                        ) : (
                          <Users size={16} strokeWidth={2.6} />
                        )}
                      </motion.span>
                      <span className="truncate">
                        {mode === 'single' ? 'Single Device' : 'Multiplayer (QR & PIN)'}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {/* Section 1: COURSES */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-[#0c2d57]">
                    Courses
                  </h2>
                  <motion.button
                    ref={browseClipsBtnRef}
                    type="button"
                    whileHover={{ scale: 1.04, y: -1 }}
                    whileTap={{ scale: 0.94 }}
                    transition={LISTENUP_SNAPPY}
                    onClick={(e) => openBrowseClipsFromTrigger(e.currentTarget)}
                    className="px-3.5 py-1 rounded-full bg-white hover:bg-sky-50 border-2 border-sky-300 text-[#0c2d57] font-black text-xs shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Film size={13} className="text-[#1e3a8a]" />
                    <span>
                      Browse Clips (<RollingNumber value={cards.length} />)
                    </span>
                  </motion.button>
                </div>

                {/* 4 Illustrated Cambridge Course Cards with 3D Velocity Tilt + Specular Sheen */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* 1. Cambridge A2 Flyers */}
                  <VelocityTiltCard
                    active={listeningExamPack === 'flyers'}
                    onClick={() => {
                      setListeningExamPack('flyers');
                      setFlyersBookFilter('all');
                      setFlyersPartFilter('all');
                      const deckCards = flyersItemsToMagicBallCards(CAMBRIDGE_FLYERS_LISTENING_ITEMS);
                      setCards(deckCards);
                      setDeckTitle('Cambridge A2 Flyers Listening (Books 1–4)');
                      setSelectedTopicId('flyers_all');
                      setActiveSavedGameRef(null);
                      setSettings((s) => ({
                        ...s,
                        gameMode: 'listening',
                        matchFormat: 'solo',
                        maxRounds: 0,
                        autoAdvanceScoreboard: false,
                        autoRevealWhenAllAnswered: false,
                      }));
                      setHostError('');
                      playSfx('deal');
                    }}
                    className={`px-3.5 py-2.5 rounded-2xl border-[2.5px] text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      listeningExamPack === 'flyers'
                        ? 'bg-gradient-to-r from-[#059669] via-[#047857] to-[#065f46] text-white border-emerald-300 shadow-[0_8px_22px_rgba(4,120,87,0.38)] ring-2 ring-emerald-200/75'
                        : 'bg-gradient-to-b from-white to-sky-50/95 text-[#0c2d57] border-sky-200 hover:border-emerald-400 shadow-xs'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-black text-xs shadow-sm ${
                        listeningExamPack === 'flyers'
                          ? 'bg-lime-300 text-emerald-950'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      A2
                    </div>
                    <p className="font-black text-sm leading-tight truncate flex-1 min-w-0">
                      Cambridge A2 Flyers
                    </p>
                    <FlyersBookStackIcon className="w-11 h-10 shrink-0 -my-1 drop-shadow-md" />
                  </VelocityTiltCard>

                  {/* 2. Cambridge A2 Key (KET) */}
                  <VelocityTiltCard
                    active={listeningExamPack === 'ket'}
                    onClick={() => {
                      setListeningExamPack('ket');
                      setKetPartFilter('all');
                      const deckCards = ketItemsToMagicBallCards(CAMBRIDGE_KET_LISTENING_ITEMS);
                      setCards(deckCards);
                      setDeckTitle('Cambridge A2 Key (KET) Listening');
                      setSelectedTopicId('ket_all');
                      setActiveSavedGameRef(null);
                      setSettings((s) => ({
                        ...s,
                        gameMode: 'listening',
                        matchFormat: 'solo',
                        maxRounds: 0,
                        autoAdvanceScoreboard: false,
                        autoRevealWhenAllAnswered: false,
                      }));
                      setHostError('');
                      playSfx('deal');
                    }}
                    className={`px-3.5 py-2.5 rounded-2xl border-[2.5px] text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      listeningExamPack === 'ket'
                        ? 'bg-gradient-to-r from-[#d97706] via-[#ea580c] to-[#b45309] text-white border-amber-300 shadow-[0_8px_22px_rgba(217,119,6,0.38)] ring-2 ring-amber-200/75'
                        : 'bg-gradient-to-b from-white to-sky-50/95 text-[#0c2d57] border-sky-200 hover:border-amber-400 shadow-xs'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-black text-xs shadow-sm ${
                        listeningExamPack === 'ket'
                          ? 'bg-amber-200 text-amber-950'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      KET
                    </div>
                    <p className="font-black text-sm leading-tight truncate flex-1 min-w-0">
                      Cambridge A2 Key (KET)
                    </p>
                    <KetKeyBadgeIcon className="w-11 h-10 shrink-0 -my-1 drop-shadow-md" />
                  </VelocityTiltCard>

                  {/* 3. Cambridge B1 Preliminary (PET) */}
                  <VelocityTiltCard
                    active={listeningExamPack === 'pet'}
                    onClick={() => {
                      setListeningExamPack('pet');
                      setPetPartFilter('all');
                      const deckCards = petItemsToMagicBallCards(CAMBRIDGE_PET_LISTENING_ITEMS);
                      setCards(deckCards);
                      setDeckTitle('Cambridge B1 Preliminary (PET) Listening');
                      setSelectedTopicId('pet_all');
                      setActiveSavedGameRef(null);
                      setSettings((s) => ({
                        ...s,
                        gameMode: 'listening',
                        matchFormat: 'solo',
                        maxRounds: 0,
                        autoAdvanceScoreboard: false,
                        autoRevealWhenAllAnswered: false,
                      }));
                      setHostError('');
                      playSfx('deal');
                    }}
                    className={`px-3.5 py-2.5 rounded-2xl border-[2.5px] text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      listeningExamPack === 'pet'
                        ? 'bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#4f46e5] text-white border-violet-300 shadow-[0_8px_22px_rgba(109,40,217,0.38)] ring-2 ring-violet-200/75'
                        : 'bg-gradient-to-b from-white to-sky-50/95 text-[#0c2d57] border-sky-200 hover:border-violet-400 shadow-xs'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-black text-xs shadow-sm ${
                        listeningExamPack === 'pet'
                          ? 'bg-violet-200 text-violet-950'
                          : 'bg-violet-100 text-violet-800'
                      }`}
                    >
                      PET
                    </div>
                    <p className="font-black text-sm leading-tight truncate flex-1 min-w-0">
                      Cambridge B1 Preliminary (PET)
                    </p>
                    <PetMedalBadgeIcon className="w-11 h-10 shrink-0 -my-1 drop-shadow-md" />
                  </VelocityTiltCard>

                  {/* 4. Cambridge IELTS */}
                  <VelocityTiltCard
                    active={listeningExamPack === 'ielts'}
                    onClick={() => {
                      setListeningExamPack('ielts');
                      setIeltsSectionFilter('all');
                      const deckCards = ieltsItemsToMagicBallCards(CAMBRIDGE_IELTS_LISTENING_ITEMS);
                      setCards(deckCards);
                      setDeckTitle('Cambridge IELTS Listening');
                      setSelectedTopicId('ielts_all');
                      setActiveSavedGameRef(null);
                      setSettings((s) => ({
                        ...s,
                        gameMode: 'listening',
                        matchFormat: 'solo',
                        maxRounds: 0,
                        autoAdvanceScoreboard: false,
                        autoRevealWhenAllAnswered: false,
                      }));
                      setHostError('');
                      playSfx('deal');
                    }}
                    className={`px-3.5 py-2.5 rounded-2xl border-[2.5px] text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                      listeningExamPack === 'ielts'
                        ? 'bg-gradient-to-r from-[#1e3a8a] via-[#1d4ed8] to-[#0369a1] text-white border-sky-300 shadow-[0_8px_22px_rgba(30,58,138,0.38)] ring-2 ring-sky-200/75'
                        : 'bg-gradient-to-b from-white to-sky-50/95 text-[#0c2d57] border-sky-200 hover:border-sky-400 shadow-xs'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-sm ${
                        listeningExamPack === 'ielts'
                          ? 'bg-sky-300 text-[#0c2d57]'
                          : 'bg-sky-100 text-sky-700'
                      }`}
                    >
                      <Headphones size={18} strokeWidth={2.5} />
                    </div>
                    <p className="font-black text-sm leading-tight truncate flex-1 min-w-0">
                      Cambridge IELTS
                    </p>
                    <IeltsCapLaurelIcon className="w-11 h-10 shrink-0 -my-1 drop-shadow-md" />
                  </VelocityTiltCard>
                </div>

                {/* Section 2: Course Books / Parts / Sections with Smooth Morph & Tap Pill Glide */}
                <AnimatePresence mode="wait" initial={false}>
                  {listeningExamPack === 'flyers' ? (
                    <motion.div
                      key="pack-flyers"
                      initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-2.5 pt-0.5"
                    >
                      <div className="space-y-1.5">
                        <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-[#0c2d57]">
                          Books
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {FLYERS_BOOK_TABS.map((bk) => {
                            const bookItems = CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((it) => {
                              if (bk.id !== 'all' && it.book !== bk.id) return false;
                              if (flyersPartFilter !== 'all' && it.part !== flyersPartFilter) return false;
                              return true;
                            });
                            const topicKey = `flyers_${bk.id.replace(/\s+/g, '_').toLowerCase()}`;
                            const isSelected = selectedTopicId === topicKey;
                            return (
                              <motion.button
                                key={bk.id}
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={() => {
                                  const deckCards = flyersItemsToMagicBallCards(bookItems);
                                  setCards(deckCards);
                                  const partSuffix =
                                    flyersPartFilter === 'all' ? '' : ` · ${flyersPartFilter}`;
                                  setDeckTitle(
                                    bk.id === 'all'
                                      ? `Cambridge A2 Flyers (Books 1–4${partSuffix})`
                                      : `Cambridge A2 ${bk.id}${partSuffix}`
                                  );
                                  setSelectedTopicId(topicKey);
                                  setFlyersBookFilter(bk.id);
                                  setActiveSavedGameRef(null);
                                  setSettings((s) => ({
                                    ...s,
                                    gameMode: 'listening',
                                    matchFormat: 'solo',
                                    maxRounds: 0,
                                    autoAdvanceScoreboard: false,
                                    autoRevealWhenAllAnswered: false,
                                  }));
                                  setHostError('');
                                  playSfx('deal');
                                }}
                                className={`relative px-3 py-2 rounded-2xl border-2 text-center font-black text-xs transition-colors cursor-pointer whitespace-nowrap ${
                                  isSelected
                                    ? 'text-white border-transparent'
                                    : 'bg-white/95 text-[#0c2d57] border-emerald-200 hover:border-emerald-400 shadow-xs'
                                }`}
                              >
                                {isSelected && (
                                  <motion.span
                                    layoutId="listenup-flyers-book-pill"
                                    transition={LISTENUP_SPRING}
                                    className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#047857] to-[#065f46] border-2 border-lime-300 shadow-md ring-2 ring-lime-200/80"
                                  />
                                )}
                                <span className="relative z-10">
                                  {bk.id === 'all' ? 'All Books' : bk.label}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-[#0c2d57]">
                          Parts
                        </span>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                          {FLYERS_PART_TABS.map((pt) => {
                            const active = flyersPartFilter === pt.id;
                            return (
                              <motion.button
                                key={pt.id}
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={() => {
                                  setFlyersPartFilter(pt.id);
                                  const filtered = CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((it) => {
                                    if (flyersBookFilter !== 'all' && it.book !== flyersBookFilter)
                                      return false;
                                    if (pt.id !== 'all' && it.part !== pt.id) return false;
                                    return true;
                                  });
                                  if (filtered.length === 0) return;
                                  setCards(flyersItemsToMagicBallCards(filtered));
                                  const partSuffix = pt.id === 'all' ? '' : ` · ${pt.id}`;
                                  setDeckTitle(
                                    flyersBookFilter === 'all'
                                      ? `Cambridge A2 Flyers (Books 1–4${partSuffix})`
                                      : `Cambridge A2 ${flyersBookFilter}${partSuffix}`
                                  );
                                  playSfx('deal');
                                }}
                                className={`relative px-2.5 py-1.5 rounded-full font-black text-xs border-2 cursor-pointer transition-colors whitespace-nowrap text-center ${
                                  active
                                    ? 'text-white border-transparent'
                                    : 'bg-white/95 text-[#0c2d57] border-emerald-200 hover:border-emerald-400'
                                }`}
                              >
                                {active && (
                                  <motion.span
                                    layoutId="listenup-flyers-part-pill"
                                    transition={LISTENUP_SPRING}
                                    className="absolute inset-0 rounded-full bg-gradient-to-b from-[#059669] to-[#065f46] border-2 border-emerald-400 shadow-sm"
                                  />
                                )}
                                <span className="relative z-10">
                                  {pt.id === 'all' ? 'All Parts' : pt.id}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  ) : listeningExamPack === 'ket' ? (
                    <motion.div
                      key="pack-ket"
                      initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-1.5 pt-0.5"
                    >
                      <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-[#0c2d57]">
                        Parts
                      </span>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                        {KET_PART_TABS.map((pt) => {
                          const partItems =
                            pt.id === 'all'
                              ? CAMBRIDGE_KET_LISTENING_ITEMS
                              : CAMBRIDGE_KET_LISTENING_ITEMS.filter((it) => it.part === pt.id);
                          const topicKey = `ket_${pt.id.replace(/\s+/g, '_').toLowerCase()}`;
                          const isSelected = ketPartFilter === pt.id && selectedTopicId.startsWith('ket_');
                          return (
                            <motion.button
                              key={pt.id}
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() => {
                                setKetPartFilter(pt.id);
                                setCards(ketItemsToMagicBallCards(partItems));
                                setDeckTitle(
                                  pt.id === 'all'
                                    ? 'Cambridge A2 Key (KET) Listening'
                                    : `Cambridge A2 Key (KET) · ${pt.id}`
                                );
                                setSelectedTopicId(topicKey);
                                setActiveSavedGameRef(null);
                                setSettings((s) => ({
                                  ...s,
                                  gameMode: 'listening',
                                  matchFormat: 'solo',
                                  maxRounds: 0,
                                  autoAdvanceScoreboard: false,
                                  autoRevealWhenAllAnswered: false,
                                }));
                                setHostError('');
                                playSfx('deal');
                              }}
                              className={`relative px-3 py-2 rounded-2xl border-2 text-center font-black text-xs transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'text-white border-transparent'
                                  : 'bg-white/95 text-[#0c2d57] border-amber-200 hover:border-amber-400 shadow-xs'
                              }`}
                            >
                              {isSelected && (
                                <motion.span
                                  layoutId="listenup-ket-part-pill"
                                  transition={LISTENUP_SPRING}
                                  className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#d97706] to-[#b45309] border-2 border-amber-300 shadow-md ring-2 ring-amber-200/80"
                                />
                              )}
                              <span className="relative z-10">
                                {pt.id === 'all' ? 'All Parts' : pt.id}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : listeningExamPack === 'pet' ? (
                    <motion.div
                      key="pack-pet"
                      initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-1.5 pt-0.5"
                    >
                      <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-[#0c2d57]">
                        Parts
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {PET_PART_TABS.map((pt) => {
                          const partItems =
                            pt.id === 'all'
                              ? CAMBRIDGE_PET_LISTENING_ITEMS
                              : CAMBRIDGE_PET_LISTENING_ITEMS.filter((it) => it.part === pt.id);
                          const topicKey = `pet_${pt.id.replace(/\s+/g, '_').toLowerCase()}`;
                          const isSelected = petPartFilter === pt.id && selectedTopicId.startsWith('pet_');
                          return (
                            <motion.button
                              key={pt.id}
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() => {
                                setPetPartFilter(pt.id);
                                setCards(petItemsToMagicBallCards(partItems));
                                setDeckTitle(
                                  pt.id === 'all'
                                    ? 'Cambridge B1 Preliminary (PET) Listening'
                                    : `Cambridge B1 Preliminary (PET) · ${pt.id}`
                                );
                                setSelectedTopicId(topicKey);
                                setActiveSavedGameRef(null);
                                setSettings((s) => ({
                                  ...s,
                                  gameMode: 'listening',
                                  matchFormat: 'solo',
                                  maxRounds: 0,
                                  autoAdvanceScoreboard: false,
                                  autoRevealWhenAllAnswered: false,
                                }));
                                setHostError('');
                                playSfx('deal');
                              }}
                              className={`relative px-3 py-2 rounded-2xl border-2 text-center font-black text-xs transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'text-white border-transparent'
                                  : 'bg-white/95 text-[#0c2d57] border-violet-200 hover:border-violet-400 shadow-xs'
                              }`}
                            >
                              {isSelected && (
                                <motion.span
                                  layoutId="listenup-pet-part-pill"
                                  transition={LISTENUP_SPRING}
                                  className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#6d28d9] to-[#4f46e5] border-2 border-violet-300 shadow-md ring-2 ring-violet-200/80"
                                />
                              )}
                              <span className="relative z-10">
                                {pt.id === 'all' ? 'All Parts' : pt.id}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="pack-ielts"
                      initial={{ opacity: 0, y: 8, filter: 'blur(3px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -6, filter: 'blur(3px)' }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-1.5 pt-0.5"
                    >
                      <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-[#0c2d57]">
                        Sections
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {IELTS_SECTION_TABS.map((sec) => {
                          const secItems =
                            sec.id === 'all'
                              ? CAMBRIDGE_IELTS_LISTENING_ITEMS
                              : CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((it) => it.section === sec.id);
                          const topicKey = `ielts_${sec.id.replace(/\s+/g, '_').toLowerCase()}`;
                          const isSelected = selectedTopicId === topicKey;
                          return (
                            <motion.button
                              key={sec.id}
                              type="button"
                              whileTap={{ scale: 0.94 }}
                              onClick={() => {
                                const deckCards = ieltsItemsToMagicBallCards(secItems);
                                setCards(deckCards);
                                setDeckTitle(
                                  sec.id === 'all'
                                    ? 'Cambridge IELTS Listening'
                                    : `Cambridge IELTS ${sec.id}`
                                );
                                setSelectedTopicId(topicKey);
                                setIeltsSectionFilter(sec.id);
                                setActiveSavedGameRef(null);
                                setSettings((s) => ({
                                  ...s,
                                  gameMode: 'listening',
                                  matchFormat: 'solo',
                                  maxRounds: 0,
                                  autoAdvanceScoreboard: false,
                                  autoRevealWhenAllAnswered: false,
                                }));
                                setHostError('');
                                playSfx('deal');
                              }}
                              className={`relative px-3 py-2 rounded-2xl border-2 text-center font-black text-xs transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'text-white border-transparent'
                                  : 'bg-white/95 text-[#0c2d57] border-sky-200 hover:border-sky-400 shadow-xs'
                              }`}
                            >
                              {isSelected && (
                                <motion.span
                                  layoutId="listenup-ielts-sec-pill"
                                  transition={LISTENUP_SPRING}
                                  className="absolute inset-0 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0f1f4b] border-2 border-sky-300 shadow-md ring-2 ring-sky-200/80"
                                />
                              )}
                              <span className="relative z-10">
                                {sec.id === 'all' ? 'All Sections' : sec.id}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Teams (Single Device) OR Rounds & Order (Multiplayer) with Smooth Cross-Morph */}
              <AnimatePresence mode="wait" initial={false}>
                {playMode === 'single' ? (
                  <motion.div
                    key="setup-teams"
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-full bg-white/95 border-2 border-sky-200/90 shadow-xs px-4 py-2 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2">
                      <Users size={17} className="text-violet-700 shrink-0" />
                      <span className="font-black text-xs sm:text-sm text-[#0c2d57] uppercase tracking-wide">
                        Teams
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[2, 3, 4, 5, 6].map((cnt) => {
                        const isSelected = singleTeamCount === cnt;
                        return (
                          <motion.button
                            key={cnt}
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => setSingleTeamCount(cnt)}
                            className={`relative w-9 h-8 sm:w-10 sm:h-9 rounded-xl font-black text-sm border-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'text-amber-300 border-transparent'
                                : 'bg-white text-[#0c2d57] border-sky-300 hover:border-sky-500'
                            }`}
                          >
                            {isSelected && (
                              <motion.span
                                layoutId="listenup-teams-pill"
                                transition={LISTENUP_SPRING}
                                className="absolute inset-0 rounded-xl bg-[#0c2d57] shadow-md"
                              />
                            )}
                            <span className="relative z-10">{cnt}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="setup-rounds"
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-2xl sm:rounded-full bg-white/95 border-2 border-sky-200/90 px-4 py-2 shadow-xs flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <span className="text-[11px] sm:text-xs font-black uppercase tracking-wide text-[#0c2d57] shrink-0">
                      Rounds &amp; Order
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[10, 15, 0].map((r) => {
                        const isSelected = settings.maxRounds === r;
                        return (
                          <motion.button
                            key={r}
                            type="button"
                            whileTap={{ scale: 0.93 }}
                            onClick={() => setSettings((s) => ({ ...s, maxRounds: r }))}
                            className={`relative py-1.5 px-3.5 rounded-full font-black text-xs border-2 cursor-pointer whitespace-nowrap transition-colors ${
                              isSelected
                                ? 'text-amber-300 border-transparent'
                                : 'bg-white text-[#0c2d57] border-sky-300 hover:border-sky-500'
                            }`}
                          >
                            {isSelected && (
                              <motion.span
                                layoutId="listenup-rounds-pill"
                                transition={LISTENUP_SPRING}
                                className="absolute inset-0 rounded-full bg-[#0c2d57] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">
                              {r === 0 ? 'Until Host Ends' : r}
                            </span>
                          </motion.button>
                        );
                      })}
                      <SquashToggleButton
                        active={settings.questionOrder === 'random'}
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            questionOrder: s.questionOrder === 'random' ? 'ordered' : 'random',
                          }))
                        }
                        className={`py-1.5 px-3.5 rounded-full font-black text-xs border-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          settings.questionOrder === 'random'
                            ? 'bg-sky-600 text-white border-sky-700'
                            : 'bg-white text-slate-600 border-sky-300 hover:border-sky-500'
                        }`}
                      >
                        <motion.span
                          animate={{ rotate: settings.questionOrder === 'random' ? 180 : 0 }}
                          transition={LISTENUP_SNAPPY}
                          className="inline-flex"
                        >
                          <Shuffle size={12} />
                        </motion.span>
                        <span>{settings.questionOrder === 'random' ? 'Shuffle' : 'Ordered'}</span>
                      </SquashToggleButton>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {hostError && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.97 }}
                    className="px-3 py-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold text-center"
                  >
                    {hostError}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Hero Gold-Rimmed Royal-Blue Play / Host CTA (Magnetic + Button-to-Progress) */}
              <div className="flex justify-center pt-1">
                {playMode === 'single' ? (
                  <MorphActionButton
                    status={singleLaunchStatus}
                    loadingLabel="Launching..."
                    successLabel="Let's Go!"
                    onClick={() => {
                      if (singleLaunchStatus !== 'idle') return;
                      setSingleLaunchStatus('success');
                      window.setTimeout(() => {
                        setSingleLaunchStatus('idle');
                        handleStartSingleDevice();
                      }, 220);
                    }}
                    idleContent={
                      <>
                        <Play size={20} className="fill-white shrink-0" />
                        <span>Play Now</span>
                      </>
                    }
                    className="px-10 sm:px-14 py-3 rounded-full bg-gradient-to-b from-[#38a3ff] via-[#1d64ec] to-[#0d3b9c] hover:brightness-110 text-white font-black text-base sm:text-lg border-[3px] border-amber-300 ring-4 ring-amber-400/40 shadow-[0_10px_28px_rgba(12,45,87,0.45),inset_0_2px_6px_rgba(255,255,255,0.55)] flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
                  />
                ) : (
                  <MorphActionButton
                    status={isHosting ? 'loading' : 'idle'}
                    disabled={isHosting}
                    loadingLabel="Creating Room..."
                    successLabel="Room Ready!"
                    onClick={() => {
                      if (!isHosting) void handleHostMultiplayer();
                    }}
                    idleContent={
                      <>
                        <ArrowRight size={20} className="shrink-0" />
                        <span>Host Now</span>
                      </>
                    }
                    className="px-10 sm:px-14 py-3 rounded-full bg-gradient-to-b from-[#38a3ff] via-[#1d64ec] to-[#0d3b9c] hover:brightness-110 text-white font-black text-base sm:text-lg border-[3px] border-amber-300 ring-4 ring-amber-400/40 shadow-[0_10px_28px_rgba(12,45,87,0.45),inset_0_2px_6px_rgba(255,255,255,0.55)] flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
                  />
                )}
              </div>
            </motion.div>

            {/* Mobile/Tablet Big Character Portrait Showcase (when widescreen backdrop edges crop) */}
            <div className="lg:hidden grid grid-cols-2 gap-3 w-full max-w-[420px] mt-4">
              <div className="aspect-[3/4] rounded-[24px] overflow-hidden border-[3px] border-white shadow-[0_10px_24px_rgba(12,45,87,0.35)] ring-2 ring-sky-300/80">
                <img
                  src={listenUpBoyBig}
                  alt="ListenUp! boy listener"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="aspect-[3/4] rounded-[24px] overflow-hidden border-[3px] border-white shadow-[0_10px_24px_rgba(12,45,87,0.35)] ring-2 ring-pink-300/80">
                <img
                  src={listenUpGirlBig}
                  alt="ListenUp! girl listener"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="h-1" />
        </div>
        </MotionConfig>
      ) : (
        <GameBackground>
          <div className="min-h-screen w-full flex flex-col items-center justify-center py-2.5 sm:py-3 px-3 sm:px-5">
            <div className="w-full max-w-[1040px] flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
          <button
            type="button"
            onClick={onExit}
            className="px-3.5 py-1.5 rounded-xl bg-white/90 hover:bg-white text-[#1e3a8a] font-black text-xs sm:text-sm shadow-md border-2 border-sky-200 flex items-center gap-1.5 cursor-pointer transition shrink-0"
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </button>

          <div className="flex items-center justify-center gap-2.5 min-w-0">
            <img
              src={brandCardArt}
              alt={brandTitle}
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl object-cover border-2 border-white shadow-lg -rotate-3 shrink-0"
            />
            <h1
              className={`text-2xl sm:text-4xl font-black tracking-tight uppercase whitespace-nowrap leading-none ${
                isListenUp ? 'text-sky-300' : 'text-amber-300'
              }`}
              style={{
                WebkitTextStroke: '1.5px #172554',
                textShadow: '0 3px 0 #172554',
              }}
            >
              {isListenUp ? 'LISTEN UP!' : 'MAGIC BALL'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSwitchToStudentJoin && (
              <button
                type="button"
                onClick={() => onSwitchToStudentJoin('')}
                className="px-3 py-1.5 rounded-xl bg-[#1e3a8a] hover:bg-[#172e6e] text-white font-black text-xs shadow-md border-2 border-sky-300 flex items-center gap-1.5 cursor-pointer transition"
              >
                <Smartphone size={14} />
                <span className="hidden sm:inline">Join with PIN</span>
              </button>
            )}
            <FullscreenButton className="!px-2.5 !py-1.5 !rounded-xl !bg-white/90 !text-[#1e3a8a] !border-2 !border-sky-200 !shadow-md" />
          </div>
        </div>

        <MainGamePanel compact>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPlayMode('single')}
                className={`px-3.5 py-2.5 rounded-2xl border-2 text-left flex items-center gap-3 transition cursor-pointer ${
                  playMode === 'single'
                    ? 'bg-[#172554] text-white border-[#172554] shadow-md'
                    : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-sky-500'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    playMode === 'single' ? 'bg-amber-400 text-slate-950' : 'bg-sky-100 text-sky-700'
                  }`}
                >
                  <Monitor size={19} />
                </div>
                <span className="font-black text-sm sm:text-base leading-tight truncate">
                  Single Device
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPlayMode('multiplayer')}
                className={`px-3.5 py-2.5 rounded-2xl border-2 text-left flex items-center gap-3 transition cursor-pointer ${
                  playMode === 'multiplayer'
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white border-rose-700 shadow-md'
                    : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-rose-400'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    playMode === 'multiplayer'
                      ? 'bg-amber-300 text-slate-950'
                      : 'bg-rose-100 text-rose-600'
                  }`}
                >
                  <Smartphone size={19} />
                </div>
                <span className="font-black text-sm sm:text-base leading-tight truncate">
                  Multiplayer (QR & PIN)
                </span>
              </button>
            </div>

            {/* DECK SOURCE FOLDERS: Single Preloaded Topics Folder + My Games Library + Question Setup */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles size={15} className="text-rose-600" />
                  <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-[#172554]">
                    Game Deck &amp; Questions
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    isListeningDeck
                      ? setShowIeltsPicker(true)
                      : isQuizDeck
                      ? openQuestionSetupModal()
                      : setShowCardEditor(true)
                  }
                  className="px-3 py-1 rounded-xl bg-white hover:bg-sky-50 border-2 border-sky-300 text-[#1e3a8a] font-black text-xs flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Edit3 size={12} />
                  <span>
                    {isListeningDeck
                      ? `Browse Clips (${cards.length})`
                      : isQuizDeck
                      ? `Edit Questions (${cards.length})`
                      : `Edit Cards (${cards.length})`}
                  </span>
                </button>
              </div>

              {isListenUp ? (
                /* LISTENUP! CAMBRIDGE A2 FLYERS (BOOKS 1-4) & CAMBRIDGE IELTS LISTENING PICKER */
                <div className="space-y-2.5">
                  {/* Exam Pack Switcher: Cambridge A2 Flyers vs Cambridge IELTS */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setListeningExamPack('flyers');
                        setFlyersBookFilter('all');
                        setFlyersPartFilter('all');
                        const deckCards = flyersItemsToMagicBallCards(CAMBRIDGE_FLYERS_LISTENING_ITEMS);
                        setCards(deckCards);
                        setDeckTitle('Cambridge A2 Flyers Listening (Books 1–4)');
                        setSelectedTopicId('flyers_all');
                        setActiveSavedGameRef(null);
                        setSettings((s) => ({
                          ...s,
                          gameMode: 'listening',
                          matchFormat: 'solo',
                          maxRounds: 0,
                          autoAdvanceScoreboard: false,
                          autoRevealWhenAllAnswered: false,
                        }));
                        setHostError('');
                        playSfx('deal');
                      }}
                      className={`p-2.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-2.5 ${
                        listeningExamPack === 'flyers'
                          ? 'bg-emerald-700 text-white border-emerald-400 shadow-md ring-2 ring-emerald-300'
                          : 'bg-white/95 text-[#172554] border-emerald-200 hover:border-emerald-500'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-xs ${
                          listeningExamPack === 'flyers'
                            ? 'bg-lime-300 text-emerald-950'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        A2
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-xs sm:text-sm leading-tight truncate">
                          Cambridge A2 Flyers
                        </p>
                        <p
                          className={`text-[11px] font-bold truncate mt-0.5 ${
                            listeningExamPack === 'flyers' ? 'text-lime-200' : 'text-slate-500'
                          }`}
                        >
                          Books 1–4 · Parts 1–5 · {CAMBRIDGE_FLYERS_LISTENING_ITEMS.length} clips
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setListeningExamPack('ielts');
                        setIeltsSectionFilter('all');
                        const deckCards = ieltsItemsToMagicBallCards(CAMBRIDGE_IELTS_LISTENING_ITEMS);
                        setCards(deckCards);
                        setDeckTitle('Cambridge IELTS Listening');
                        setSelectedTopicId('ielts_all');
                        setActiveSavedGameRef(null);
                        setSettings((s) => ({
                          ...s,
                          gameMode: 'listening',
                          matchFormat: 'solo',
                          maxRounds: 0,
                          autoAdvanceScoreboard: false,
                          autoRevealWhenAllAnswered: false,
                        }));
                        setHostError('');
                        playSfx('deal');
                      }}
                      className={`p-2.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-2.5 ${
                        listeningExamPack === 'ielts'
                          ? 'bg-[#172554] text-white border-sky-400 shadow-md ring-2 ring-sky-300'
                          : 'bg-white/95 text-[#172554] border-sky-200 hover:border-sky-500'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          listeningExamPack === 'ielts'
                            ? 'bg-gradient-to-br from-sky-400 to-pink-500 text-white'
                            : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        <Headphones size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-xs sm:text-sm leading-tight truncate">
                          Cambridge IELTS
                        </p>
                        <p
                          className={`text-[11px] font-bold truncate mt-0.5 ${
                            listeningExamPack === 'ielts' ? 'text-sky-300' : 'text-slate-500'
                          }`}
                        >
                          Sections 1–4 · {CAMBRIDGE_IELTS_LISTENING_ITEMS.length} clips
                        </p>
                      </div>
                    </button>
                  </div>

                  {listeningExamPack === 'flyers' ? (
                    <div className="space-y-2">
                      {/* 5 Book Cards: All Flyers Books, Flyers 1, Flyers 2, Flyers 3, Flyers 4 */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                        {FLYERS_BOOK_TABS.map((bk) => {
                          const bookItems = CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((it) => {
                            if (bk.id !== 'all' && it.book !== bk.id) return false;
                            if (flyersPartFilter !== 'all' && it.part !== flyersPartFilter) return false;
                            return true;
                          });
                          const topicKey = `flyers_${bk.id.replace(/\s+/g, '_').toLowerCase()}`;
                          const isSelected = selectedTopicId === topicKey;
                          return (
                            <button
                              key={bk.id}
                              type="button"
                              onClick={() => {
                                const deckCards = flyersItemsToMagicBallCards(bookItems);
                                setCards(deckCards);
                                const partSuffix = flyersPartFilter === 'all' ? '' : ` · ${flyersPartFilter}`;
                                setDeckTitle(
                                  bk.id === 'all'
                                    ? `Cambridge A2 Flyers (Books 1–4${partSuffix})`
                                    : `Cambridge A2 ${bk.id}${partSuffix}`
                                );
                                setSelectedTopicId(topicKey);
                                setFlyersBookFilter(bk.id);
                                setActiveSavedGameRef(null);
                                setSettings((s) => ({
                                  ...s,
                                  gameMode: 'listening',
                                  matchFormat: 'solo',
                                  maxRounds: 0,
                                  autoAdvanceScoreboard: false,
                                  autoRevealWhenAllAnswered: false,
                                }));
                                setHostError('');
                                playSfx('deal');
                              }}
                              className={`p-2.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-2 ${
                                isSelected
                                  ? 'bg-emerald-800 text-white border-lime-300 shadow-md ring-2 ring-lime-200'
                                  : 'bg-white/95 text-[#172554] border-emerald-200 hover:border-emerald-500'
                              }`}
                            >
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-xs ${
                                  isSelected
                                    ? 'bg-lime-300 text-emerald-950'
                                    : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {bk.id === 'all' ? '1-4' : bk.id.replace('Flyers ', 'B')}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-black text-xs leading-tight truncate">
                                  {bk.id === 'all' ? 'All Books' : bk.label}
                                </p>
                                <p
                                  className={`text-[10px] font-bold truncate mt-0.5 ${
                                    isSelected ? 'text-lime-200' : 'text-slate-500'
                                  }`}
                                >
                                  {bookItems.length} clips
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Part Filter Row (Part 1 - Part 5) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {FLYERS_PART_TABS.map((pt) => {
                          const active = flyersPartFilter === pt.id;
                          return (
                            <button
                              key={pt.id}
                              type="button"
                              onClick={() => {
                                setFlyersPartFilter(pt.id);
                                const filtered = CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((it) => {
                                  if (flyersBookFilter !== 'all' && it.book !== flyersBookFilter) return false;
                                  if (pt.id !== 'all' && it.part !== pt.id) return false;
                                  return true;
                                });
                                if (filtered.length === 0) return;
                                setCards(flyersItemsToMagicBallCards(filtered));
                                const partSuffix = pt.id === 'all' ? '' : ` · ${pt.id}`;
                                setDeckTitle(
                                  flyersBookFilter === 'all'
                                    ? `Cambridge A2 Flyers (Books 1–4${partSuffix})`
                                    : `Cambridge A2 ${flyersBookFilter}${partSuffix}`
                                );
                                playSfx('deal');
                              }}
                              className={`px-2.5 py-1 rounded-xl font-black text-[11px] border-2 cursor-pointer transition ${
                                active
                                  ? 'bg-emerald-700 text-lime-200 border-emerald-700 shadow-sm'
                                  : 'bg-white/90 text-emerald-900 border-emerald-200 hover:border-emerald-400'
                              }`}
                            >
                              {pt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* 5 IELTS Section Cards */
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {IELTS_SECTION_TABS.map((sec) => {
                        const secItems =
                          sec.id === 'all'
                            ? CAMBRIDGE_IELTS_LISTENING_ITEMS
                            : CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((it) => it.section === sec.id);
                        const topicKey = `ielts_${sec.id.replace(/\s+/g, '_').toLowerCase()}`;
                        const isSelected = selectedTopicId === topicKey;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => {
                              const deckCards = ieltsItemsToMagicBallCards(secItems);
                              setCards(deckCards);
                              setDeckTitle(
                                sec.id === 'all'
                                  ? 'Cambridge IELTS Listening'
                                  : `Cambridge IELTS ${sec.id}`
                              );
                              setSelectedTopicId(topicKey);
                              setIeltsSectionFilter(sec.id);
                              setActiveSavedGameRef(null);
                              setSettings((s) => ({
                                ...s,
                                gameMode: 'listening',
                                matchFormat: 'solo',
                                maxRounds: 0,
                                autoAdvanceScoreboard: false,
                                autoRevealWhenAllAnswered: false,
                              }));
                              setHostError('');
                              playSfx('deal');
                            }}
                            className={`p-2.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-2 ${
                              isSelected
                                ? 'bg-[#172554] text-white border-sky-400 shadow-md ring-2 ring-sky-300'
                                : 'bg-white/95 text-[#172554] border-sky-200 hover:border-sky-500'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-gradient-to-br from-sky-400 to-pink-500 text-white'
                                  : 'bg-sky-100 text-sky-700'
                              }`}
                            >
                              <Headphones size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-black text-xs leading-tight truncate">
                                {sec.id === 'all' ? 'All Sections' : sec.id}
                              </p>
                              <p
                                className={`text-[10px] font-bold truncate mt-0.5 ${
                                  isSelected ? 'text-sky-300' : 'text-slate-500'
                                }`}
                              >
                                {secItems.length} clips
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* 3 Compact Source Folder Cards for Magic Ball (Cambridge IELTS relocated to ListenUp!) */
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {/* 1. SINGLE FOLDER FOR ALL 12 PRELOADED TOPICS */}
                  <button
                    type="button"
                    onClick={() => setShowTopicsFolder(true)}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                      !isQuizDeck &&
                      MAGIC_BALL_TOPIC_PRESETS.some((t) => t.id === selectedTopicId)
                        ? 'bg-[#172554] text-white border-amber-400 shadow-md ring-2 ring-amber-300'
                        : 'bg-white/95 text-[#172554] border-sky-200 hover:border-sky-400'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        !isQuizDeck &&
                        MAGIC_BALL_TOPIC_PRESETS.some((t) => t.id === selectedTopicId)
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      <FolderOpen size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black text-sm leading-tight truncate">
                        Preloaded Topics ({MAGIC_BALL_TOPIC_PRESETS.length})
                      </p>
                      <p
                        className={`text-[11px] font-bold truncate mt-0.5 ${
                          !isQuizDeck &&
                          MAGIC_BALL_TOPIC_PRESETS.some((t) => t.id === selectedTopicId)
                            ? 'text-amber-300'
                            : 'text-slate-500'
                        }`}
                      >
                        {!isQuizDeck &&
                        MAGIC_BALL_TOPIC_PRESETS.some((t) => t.id === selectedTopicId)
                          ? `Selected: ${deckTitle}`
                          : 'Guessing topics'}
                      </p>
                    </div>
                  </button>

                  {/* 2. CONNECTED GAMES LIBRARY (MY GAMES + MULTIPLE-CHOICE QUIZZES) */}
                  <button
                    type="button"
                    onClick={openGamesPickerModal}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                      selectedTopicId.startsWith('game_') || selectedTopicId === 'loaded-deck'
                        ? 'bg-[#172554] text-white border-amber-400 shadow-md ring-2 ring-amber-300'
                        : 'bg-white/95 text-[#172554] border-sky-200 hover:border-indigo-400'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        selectedTopicId.startsWith('game_') || selectedTopicId === 'loaded-deck'
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      <Library size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black text-sm leading-tight truncate">
                        My Games &amp; Quizzes
                      </p>
                      <p
                        className={`text-[11px] font-bold truncate mt-0.5 ${
                          selectedTopicId.startsWith('game_') || selectedTopicId === 'loaded-deck'
                            ? 'text-sky-300'
                            : 'text-slate-500'
                        }`}
                      >
                        Multiple-choice decks
                      </p>
                    </div>
                  </button>

                  {/* 3. QUESTION SETUP / BUILDER */}
                  <button
                    type="button"
                    onClick={openQuestionSetupModal}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                      selectedTopicId === 'custom-quiz'
                        ? 'bg-[#172554] text-white border-amber-400 shadow-md ring-2 ring-amber-300'
                        : 'bg-white/95 text-[#172554] border-sky-200 hover:border-emerald-400'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                        selectedTopicId === 'custom-quiz'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      <FileQuestion size={22} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black text-sm leading-tight truncate">
                        Question Setup
                      </p>
                      <p
                        className={`text-[11px] font-bold truncate mt-0.5 ${
                          selectedTopicId === 'custom-quiz' ? 'text-emerald-300' : 'text-slate-500'
                        }`}
                      >
                        Make Q&amp;A sets
                      </p>
                    </div>
                  </button>
                </div>
              )}

              {/* Active Deck Summary Bar */}
              <div className="rounded-xl bg-white/90 border-2 border-sky-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg shrink-0">
                    {isListeningDeck
                      ? '🎧'
                      : isQuizDeck
                      ? '📝'
                      : MAGIC_BALL_TOPIC_PRESETS.find((t) => t.id === selectedTopicId)?.emoji ||
                        '🔮'}
                  </span>
                  <span className="font-black text-xs sm:text-sm text-[#172554] truncate">
                    {deckTitle}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 shrink-0">
                    ({cards.length} {isListeningDeck ? 'clips' : isQuizDeck ? 'questions' : 'items'})
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black shrink-0 ${
                    isListeningDeck
                      ? 'bg-sky-100 text-sky-900 border border-sky-300'
                      : isQuizDeck
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                  }`}
                >
                  {isListeningDeck
                    ? 'Listening Dictation · Continuous · +1 pt / word'
                    : isQuizDeck
                    ? playMode === 'single'
                      ? 'Strict Answer · Magic Ball +/- Mystery Score'
                      : 'Strict Answer · Fastest Correct +100 / Wrong 0'
                    : 'Preloaded Topic · Guessing Mode'}
                </span>
              </div>
            </div>

            {playMode === 'single' ? (
              <div className="rounded-2xl bg-white/80 border-2 border-sky-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <p className="font-black text-xs sm:text-sm text-[#172554] uppercase">
                  Teams
                </p>
                <div className="flex items-center gap-1.5">
                  {[2, 3, 4, 5, 6].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setSingleTeamCount(cnt)}
                      className={`w-9 h-9 rounded-xl font-black text-sm border-2 transition cursor-pointer ${
                        singleTeamCount === cnt
                          ? 'bg-[#172554] text-amber-300 border-[#172554] shadow'
                          : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-sky-500'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2.5 rounded-2xl bg-white/80 border-2 border-sky-200 px-3.5 py-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-wide text-[#172554]">
                    {isListeningDeck ? 'Leaderboard' : 'Format'}
                  </label>
                  {isListeningDeck ? (
                    <div className="flex items-center gap-2 py-1.5 px-3 rounded-xl bg-[#172554] text-white border-2 border-[#172554] font-black text-xs">
                      <Users size={14} className="text-sky-300 shrink-0" />
                      <span>Individual Student Names (+1 pt / correct word)</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                      {(['teams', 'solo'] as MagicBallFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, matchFormat: fmt }))}
                          className={`py-1.5 px-3 rounded-xl font-black text-xs border-2 cursor-pointer transition whitespace-nowrap ${
                            settings.matchFormat === fmt
                              ? 'bg-[#172554] text-white border-[#172554]'
                              : 'bg-white text-[#1e3a8a] border-sky-300'
                          }`}
                        >
                          {fmt === 'teams' ? 'Teams' : 'Solo'}
                        </button>
                      ))}
                      {settings.matchFormat === 'teams' && (
                        <div className="flex items-center gap-1 ml-auto">
                          {[2, 3, 4, 5, 6].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setSettings((s) => ({ ...s, teamCount: n }))}
                              className={`w-7 h-7 rounded-lg font-black text-xs border-2 cursor-pointer ${
                                settings.teamCount === n
                                  ? 'bg-rose-600 text-white border-rose-700'
                                  : 'bg-white text-[#1e3a8a] border-sky-200'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-wide text-[#172554]">
                    Rounds & Order
                  </label>
                  <div className="flex items-center gap-1">
                    {(isListeningDeck ? [10, 15, 0] : [5, 10, 15, 0]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, maxRounds: r }))}
                        className={`flex-1 py-1.5 px-1.5 rounded-xl font-black text-xs border-2 cursor-pointer whitespace-nowrap ${
                          settings.maxRounds === r
                            ? 'bg-[#172554] text-amber-300 border-[#172554]'
                            : 'bg-white text-[#1e3a8a] border-sky-300'
                        }`}
                      >
                        {r === 0
                          ? isListeningDeck
                            ? 'Until Host Ends'
                            : `All (${cards.length})`
                          : r}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          questionOrder: s.questionOrder === 'random' ? 'ordered' : 'random',
                        }))
                      }
                      className={`py-1.5 px-2.5 rounded-xl font-black text-xs border-2 cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                        settings.questionOrder === 'random'
                          ? 'bg-sky-600 text-white border-sky-700'
                          : 'bg-white text-slate-600 border-sky-300'
                      }`}
                    >
                      <Shuffle size={12} />
                      <span>{settings.questionOrder === 'random' ? 'Shuffle' : 'Ordered'}</span>
                    </button>
                  </div>
                </div>

                {isListeningDeck ? (
                  <div className="md:col-span-2 flex flex-wrap items-center gap-2 pt-0.5 text-xs font-black text-sky-900">
                    <span className="px-3 py-1.5 rounded-xl bg-sky-100 border border-sky-300">
                      ∞ Continues Until Host Ends
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900">
                      ✓ Students type &amp; submit (+1 pt / correct word)
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900">
                      🏆 Leaderboard shown before next sentence
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase tracking-wide text-[#172554]">
                        Reveal
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({ ...s, autoRevealWhenAllAnswered: false }))
                          }
                          className={`flex-1 py-1.5 px-2.5 rounded-xl font-black text-xs border-2 cursor-pointer whitespace-nowrap ${
                            !settings.autoRevealWhenAllAnswered
                              ? 'bg-[#172554] text-amber-300 border-[#172554]'
                              : 'bg-white text-[#1e3a8a] border-sky-300'
                          }`}
                        >
                          Host Clicks
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({ ...s, autoRevealWhenAllAnswered: true }))
                          }
                          className={`flex-1 py-1.5 px-2.5 rounded-xl font-black text-xs border-2 cursor-pointer whitespace-nowrap ${
                            settings.autoRevealWhenAllAnswered
                              ? 'bg-[#172554] text-amber-300 border-[#172554]'
                              : 'bg-white text-[#1e3a8a] border-sky-300'
                          }`}
                        >
                          Auto All Answer
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-black uppercase tracking-wide text-[#172554]">
                        Options & Next
                      </label>
                      <div className="flex items-center gap-1.5">
                        {([4, 6] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setSettings((s) => ({ ...s, optionCount: cnt }))}
                            className={`px-2.5 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer whitespace-nowrap ${
                              settings.optionCount === cnt
                                ? 'bg-[#172554] text-white border-[#172554]'
                                : 'bg-white text-[#1e3a8a] border-sky-300'
                            }`}
                          >
                            {cnt} Choices
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              autoAdvanceScoreboard: !s.autoAdvanceScoreboard,
                            }))
                          }
                          className={`flex-1 py-1.5 px-2 rounded-xl font-black text-xs border-2 cursor-pointer whitespace-nowrap ${
                            settings.autoAdvanceScoreboard
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-white text-[#1e3a8a] border-sky-300'
                          }`}
                        >
                          {settings.autoAdvanceScoreboard ? 'Auto Next (5s)' : 'Manual Next'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {hostError && (
              <div className="px-3 py-2 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold text-center">
                {hostError}
              </div>
            )}

            <div className="flex justify-center pt-0.5">
              {playMode === 'single' ? (
                <BaamboozleBlueButton
                  onClick={handleStartSingleDevice}
                  className="!px-8 !py-3 !text-base sm:!text-lg"
                >
                  <Play size={20} className="fill-current" />
                  <span>Play · {deckTitle}</span>
                </BaamboozleBlueButton>
              ) : (
                <BaamboozleBlueButton
                  onClick={() => {
                    if (!isHosting) void handleHostMultiplayer();
                  }}
                  className={`!px-8 !py-3 !text-base sm:!text-lg ${isHosting ? 'opacity-60 pointer-events-none' : ''}`}
                >
                  <ArrowRight size={20} />
                  <span>{isHosting ? 'Creating Room...' : `Host Now · ${deckTitle}`}</span>
                </BaamboozleBlueButton>
              )}
            </div>
          </div>
        </MainGamePanel>
      </div>
        </GameBackground>
      )}

      {/* MODAL 1: SINGLE PRELOADED TOPICS FOLDER */}
      {showTopicsFolder && (
        <div
          className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowTopicsFolder(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-amber-300 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center">
                  <FolderOpen size={20} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black">
                    Preloaded Topics Folder ({MAGIC_BALL_TOPIC_PRESETS.length})
                  </h3>
                  <p className="text-xs font-bold text-amber-300">
                    Students guess what is hidden inside the Magic Ball
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTopicsFolder(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {MAGIC_BALL_TOPIC_PRESETS.map((topic) => {
                const active = selectedTopicId === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSelectTopic(topic.id)}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                      active
                        ? 'bg-[#172554] text-white border-amber-400 shadow-md ring-2 ring-amber-300'
                        : 'bg-sky-50/70 hover:bg-sky-100/80 text-[#172554] border-sky-200'
                    }`}
                  >
                    <span className="text-2xl shrink-0 leading-none">{topic.emoji}</span>
                    <div className="min-w-0">
                      <p className="font-black text-sm truncate">{topic.title}</p>
                      <p
                        className={`text-[11px] font-bold ${
                          active ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {topic.cards.length} items
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CONNECTED MY GAMES & MULTIPLE-CHOICE GAMES PICKER */}
      {showGamesPicker && (
        <div
          className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowGamesPicker(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-indigo-300 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-400 text-slate-950 flex items-center justify-center">
                  <Library size={20} />
                </div>
                <div>
                  <h3 className="text-lg sm:text-xl font-black">
                    Load Game Into Magic Ball
                  </h3>
                  <p className="text-xs font-bold text-sky-300">
                    Any multiple-choice game from your library plays here with strict correct answers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGamesPicker(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setGamesPickerTab('my')}
                  className={`px-3.5 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition ${
                    gamesPickerTab === 'my'
                      ? 'bg-[#172554] text-white border-[#172554]'
                      : 'bg-white text-[#1e3a8a] border-sky-300'
                  }`}
                >
                  My Games
                </button>
                <button
                  type="button"
                  onClick={() => setGamesPickerTab('all')}
                  className={`px-3.5 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition ${
                    gamesPickerTab === 'all'
                      ? 'bg-[#172554] text-white border-[#172554]'
                      : 'bg-white text-[#1e3a8a] border-sky-300'
                  }`}
                >
                  All Studio Quizzes
                </button>
              </div>
              <div className="relative flex-1 min-w-[180px]">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={gamesSearch}
                  onChange={(e) => setGamesSearch(e.target.value)}
                  placeholder="Search games or topics..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border-2 border-sky-200 bg-white font-bold text-sm outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowGamesPicker(false);
                  openQuestionSetupModal();
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1 cursor-pointer"
              >
                <Plus size={14} />
                <span>Create New</span>
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1">
              {loadingStudioGames ? (
                <p className="text-center py-10 font-bold text-slate-500">Loading games...</p>
              ) : (
                (() => {
                  const q = gamesSearch.trim().toLowerCase();
                  const filtered = availableStudioGames.filter((g) => {
                    if (gamesPickerTab === 'my' && !g.__isMine) return false;
                    if (!q) return true;
                    const titleStr = String(g.title || g.name || g.topic || '').toLowerCase();
                    return titleStr.includes(q);
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="text-center py-10 space-y-3">
                        <p className="font-black text-slate-600">
                          {gamesPickerTab === 'my'
                            ? 'No saved multiple-choice games found yet.'
                            : 'No matching games found.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setShowGamesPicker(false);
                            openQuestionSetupModal();
                          }}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm cursor-pointer"
                        >
                          + Create Your First Magic Ball Question Set
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filtered.slice(0, 60).map((game) => {
                        const qCount = Array.isArray(game.customQuestions)
                          ? game.customQuestions.length
                          : Array.isArray(game.questions)
                          ? game.questions.length
                          : Array.isArray(game.cards)
                          ? game.cards.length
                          : 0;
                        return (
                          <button
                            key={game.id}
                            type="button"
                            onClick={() => handleSelectStudioGame(game)}
                            className="p-3.5 rounded-2xl border-2 border-slate-200 hover:border-sky-500 hover:bg-sky-50/70 bg-white text-left transition cursor-pointer flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="font-black text-sm text-[#172554] truncate">
                                {game.title || game.name || game.topic || 'Untitled Game'}
                              </p>
                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                                    game.__isMultipleChoice
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {game.__isMultipleChoice ? 'Multiple Choice' : 'Flashcards'}
                                </span>
                                <span className="text-[11px] font-bold text-slate-500">
                                  {qCount} {game.__isMultipleChoice ? 'questions' : 'cards'}
                                </span>
                              </div>
                            </div>
                            <span className="px-3 py-1.5 rounded-xl bg-[#172554] text-amber-300 font-black text-xs shrink-0">
                              Select
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: QUESTION SETUP / MULTIPLE-CHOICE BUILDER */}
      {showQuestionSetup && (
        <div
          className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowQuestionSetup(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-emerald-300 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#172554] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0">
                  <FileQuestion size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-black truncate">
                    Magic Ball Question Setup
                  </h3>
                  <p className="text-xs font-bold text-emerald-300 truncate">
                    Mark the correct answer for each question · Single Device: Magic Ball +/- Score · Multiplayer: Fastest +100
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQuestionSetup(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-3 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center gap-3">
              <label className="text-xs font-black uppercase text-[#172554] shrink-0">
                Game Title
              </label>
              <input
                type="text"
                value={draftQuizTitle}
                onChange={(e) => setDraftQuizTitle(e.target.value)}
                placeholder="e.g. Unit 4 Vocabulary Quiz"
                className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border-2 border-sky-300 bg-white font-black text-sm text-[#172554] outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={() =>
                  setDraftQuestions((prev) => [
                    ...prev,
                    {
                      id: `mb_q_${Date.now()}_${prev.length + 1}`,
                      questionText: '',
                      questionImage: '',
                      options: ['', '', '', ''],
                      correctOptionIndex: 0,
                    },
                  ])
                }
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus size={15} />
                <span>Add Question</span>
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
              {draftQuestions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/80 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#172554] text-amber-300 font-black text-xs">
                      Question #{qIdx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={draftQuestions.length <= 1}
                      onClick={() =>
                        setDraftQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                      }
                      className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-30 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      <span>Remove</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={q.questionText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, questionText: val } : item
                          )
                        );
                      }}
                      placeholder="Enter your question prompt..."
                      className="md:col-span-2 px-3.5 py-2.5 rounded-xl border-2 border-sky-200 bg-white font-bold text-sm outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      value={q.questionImage}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, questionImage: val } : item
                          )
                        );
                      }}
                      placeholder="Optional Emoji or Image URL"
                      className="px-3.5 py-2.5 rounded-xl border-2 border-sky-200 bg-white font-bold text-sm outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-black uppercase text-slate-500">
                        Choices (click the circle to mark the correct answer)
                      </p>
                      {q.options.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx
                                  ? { ...item, options: [...item.options, ''] }
                                  : item
                              )
                            )
                          }
                          className="text-xs font-black text-sky-700 hover:text-sky-900 cursor-pointer"
                        >
                          + Add Choice
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const isCorrect = q.correctOptionIndex === oIdx;
                        return (
                          <div
                            key={`${q.id}_o_${oIdx}`}
                            className={`flex items-center gap-2 p-2 rounded-xl border-2 transition ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-500'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              title="Mark as correct answer"
                              onClick={() =>
                                setDraftQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx ? { ...item, correctOptionIndex: oIdx } : item
                                  )
                                )
                              }
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition ${
                                isCorrect
                                  ? 'bg-emerald-600 text-white shadow'
                                  : 'bg-slate-200 text-slate-500 hover:bg-emerald-200'
                              }`}
                            >
                              <CheckCircle2 size={16} />
                            </button>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? {
                                          ...item,
                                          options: item.options.map((o, i) =>
                                            i === oIdx ? val : o
                                          ),
                                        }
                                      : item
                                  )
                                );
                              }}
                              placeholder={`Option ${String.fromCharCode(65 + oIdx)}${
                                isCorrect ? ' (Correct Answer)' : ''
                              }`}
                              className="flex-1 min-w-0 bg-transparent font-bold text-sm outline-none"
                            />
                            {q.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftQuestions((prev) =>
                                    prev.map((item, idx) => {
                                      if (idx !== qIdx) return item;
                                      const nextOpts = item.options.filter((_, i) => i !== oIdx);
                                      const nextAns =
                                        item.correctOptionIndex >= nextOpts.length
                                          ? 0
                                          : item.correctOptionIndex > oIdx
                                          ? item.correctOptionIndex - 1
                                          : item.correctOptionIndex;
                                      return {
                                        ...item,
                                        options: nextOpts,
                                        correctOptionIndex: nextAns,
                                      };
                                    })
                                  )
                                }
                                className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                {questionBuilderError && (
                  <p className="text-xs font-black text-rose-600">{questionBuilderError}</p>
                )}
                {saveToast && (
                  <p className="text-xs font-black text-emerald-700">{saveToast}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingToMyGames}
                  onClick={() => void handleSaveDraftToMyGames()}
                  className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save size={15} />
                  <span>{savingToMyGames ? 'Saving...' : 'Save to My Games'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleApplyDraftQuestions}
                  className="px-5 py-2.5 rounded-xl bg-[#172554] hover:bg-slate-800 text-amber-300 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Check size={15} />
                  <span>Use Questions Now</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showCardEditor && (
        <div
          className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowCardEditor(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-sky-300 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-black">
                  Edit Magic Ball Deck ({cards.length} Cards)
                </h3>
                <p className="text-xs font-bold text-sky-300">{deckTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCardEditor(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-sky-50 border-b border-sky-200 flex flex-wrap gap-2 items-center">
              <input
                type="text"
                placeholder="Word (e.g. Snowman)"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border-2 border-sky-200 font-bold text-sm"
              />
              <input
                type="text"
                placeholder="Emoji or Image URL"
                value={newMedia}
                onChange={(e) => setNewMedia(e.target.value)}
                className="w-36 px-3 py-2 rounded-xl border-2 border-sky-200 font-bold text-sm"
              />
              <input
                type="text"
                placeholder="Optional clue"
                value={newClue}
                onChange={(e) => setNewClue(e.target.value)}
                className="flex-1 min-w-[150px] px-3 py-2 rounded-xl border-2 border-sky-200 font-bold text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const word = newWord.trim();
                  if (!word) return;
                  setCards((prev) => [
                    ...prev,
                    {
                      id: `custom_${Date.now()}`,
                      word,
                      media: newMedia.trim() || '✨',
                      clueText: newClue.trim(),
                      speakText: word,
                    },
                  ]);
                  setNewWord('');
                  setNewClue('');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center gap-1 cursor-pointer"
              >
                <Plus size={16} />
                <span>Add</span>
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cards.map((card, idx) => (
                <div
                  key={`${card.id}_${idx}`}
                  className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex items-center gap-3"
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                    <FlashcardMediaThumb
                      media={card.media}
                      alt={card.word}
                      className="w-full h-full object-contain p-1"
                      emojiStyle={{ fontSize: '1.75rem' }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-sm truncate">{card.word}</p>
                    {card.clueText && (
                      <p className="text-xs font-semibold text-slate-500 truncate">
                        {card.clueText}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={cards.length <= 2}
                    onClick={() => setCards((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowCardEditor(false)}
                className="px-6 py-2.5 rounded-xl bg-[#172554] text-white font-black text-sm cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 4: CAMBRIDGE LISTENING PICKER (Origin-Aware Menu + Search Expand + Liquid Heart) */}
      <AnimatePresence>
      {showIeltsPicker && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={() => {
            stopListeningAudio();
            setShowIeltsPicker(false);
          }}
        >
          <motion.div
            initial={{
              opacity: 0,
              scale: 0.26,
              x: clipModalOrigin?.x ?? 0,
              y: clipModalOrigin?.y ?? -40,
            }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{
              opacity: 0,
              scale: 0.26,
              x: clipModalOrigin?.x ?? 0,
              y: clipModalOrigin?.y ?? -40,
            }}
            transition={LISTENUP_SPRING}
            className="w-full max-w-4xl max-h-[88vh] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-sky-300 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-5 py-4 text-white flex items-center justify-between gap-3 transition-colors ${
                listeningExamPack === 'flyers'
                  ? 'bg-emerald-800'
                  : listeningExamPack === 'ket'
                  ? 'bg-amber-700'
                  : listeningExamPack === 'pet'
                  ? 'bg-violet-800'
                  : 'bg-[#172554]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    listeningExamPack === 'flyers'
                      ? 'bg-lime-300 text-emerald-950'
                      : listeningExamPack === 'ket'
                      ? 'bg-amber-200 text-amber-950'
                      : listeningExamPack === 'pet'
                      ? 'bg-violet-200 text-violet-950'
                      : 'bg-sky-400 text-slate-950'
                  }`}
                >
                  <Headphones size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-black truncate">
                    {listeningExamPack === 'flyers'
                      ? `Cambridge A2 Flyers Listening (${CAMBRIDGE_FLYERS_LISTENING_ITEMS.length} Clips)`
                      : listeningExamPack === 'ket'
                      ? `Cambridge A2 Key (KET) Listening (${CAMBRIDGE_KET_LISTENING_ITEMS.length} Clips)`
                      : listeningExamPack === 'pet'
                      ? `Cambridge B1 Preliminary (PET) Listening (${CAMBRIDGE_PET_LISTENING_ITEMS.length} Clips)`
                      : `Cambridge IELTS Listening (${CAMBRIDGE_IELTS_LISTENING_ITEMS.length} Clips)`}
                  </h3>
                  <p className="text-xs font-bold text-white/85 truncate">
                    Preview Cambridge audio · Heart favorites · Select clips for your session
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileHover={{ rotate: 90, scale: 1.06 }}
                whileTap={{ scale: 0.9 }}
                transition={LISTENUP_SNAPPY}
                onClick={() => {
                  stopListeningAudio();
                  setShowIeltsPicker(false);
                }}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X size={18} />
              </motion.button>
            </div>

            <div className="p-4 bg-sky-50 border-b border-sky-200 space-y-2.5">
              {/* Course Switch Tabs inside Modal with Tap Pill Glide */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    {
                      id: 'flyers' as const,
                      label: `A2 Flyers (${CAMBRIDGE_FLYERS_LISTENING_ITEMS.length})`,
                      activeCls: 'bg-emerald-700 text-lime-200 border-emerald-700 shadow',
                      idleCls: 'bg-white text-emerald-900 border-emerald-300 hover:border-emerald-500',
                    },
                    {
                      id: 'ket' as const,
                      label: `A2 Key · KET (${CAMBRIDGE_KET_LISTENING_ITEMS.length})`,
                      activeCls: 'bg-amber-600 text-white border-amber-700 shadow',
                      idleCls: 'bg-white text-amber-900 border-amber-300 hover:border-amber-500',
                    },
                    {
                      id: 'pet' as const,
                      label: `B1 Preliminary · PET (${CAMBRIDGE_PET_LISTENING_ITEMS.length})`,
                      activeCls: 'bg-violet-700 text-white border-violet-800 shadow',
                      idleCls: 'bg-white text-violet-900 border-violet-300 hover:border-violet-500',
                    },
                    {
                      id: 'ielts' as const,
                      label: `IELTS (${CAMBRIDGE_IELTS_LISTENING_ITEMS.length})`,
                      activeCls: 'bg-[#172554] text-amber-300 border-[#172554] shadow',
                      idleCls: 'bg-white text-[#1e3a8a] border-sky-300 hover:border-sky-500',
                    },
                  ] as const
                ).map((tab) => {
                  const active = listeningExamPack === tab.id;
                  return (
                    <motion.button
                      key={tab.id}
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => {
                        stopListeningAudio();
                        setListeningExamPack(tab.id);
                      }}
                      className={`relative px-3.5 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition-colors ${
                        active ? 'border-transparent' : tab.idleCls
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="listenup-modal-course-pill"
                          transition={LISTENUP_SPRING}
                          className={`absolute inset-0 rounded-xl ${tab.activeCls}`}
                        />
                      )}
                      <span
                        className={`relative z-10 ${
                          active
                            ? tab.id === 'flyers'
                              ? 'text-lime-200'
                              : tab.id === 'ielts'
                              ? 'text-amber-300'
                              : 'text-white'
                            : ''
                        }`}
                      >
                        {tab.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              {listeningExamPack === 'flyers' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {FLYERS_BOOK_TABS.map((tab) => {
                      const active = flyersBookFilter === tab.id;
                      return (
                        <motion.button
                          key={tab.id}
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => setFlyersBookFilter(tab.id)}
                          className={`px-3 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition flex items-center gap-1.5 ${
                            active
                              ? 'bg-emerald-700 text-lime-200 border-emerald-700'
                              : 'bg-white text-emerald-900 border-emerald-300 hover:border-emerald-500'
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className="px-1.5 py-0.2 rounded-md bg-black/15 text-[10px]">
                            {tab.badge}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {FLYERS_PART_TABS.map((pt) => {
                      const active = flyersPartFilter === pt.id;
                      return (
                        <motion.button
                          key={pt.id}
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => setFlyersPartFilter(pt.id)}
                          className={`px-2.5 py-1 rounded-lg font-black text-[11px] border cursor-pointer transition ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-white text-emerald-800 border-emerald-200 hover:border-emerald-400'
                          }`}
                        >
                          {pt.label}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              ) : listeningExamPack === 'ket' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {KET_PART_TABS.map((pt) => {
                    const active = ketPartFilter === pt.id;
                    return (
                      <motion.button
                        key={pt.id}
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setKetPartFilter(pt.id)}
                        className={`px-3 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition ${
                          active
                            ? 'bg-amber-600 text-white border-amber-700'
                            : 'bg-white text-amber-900 border-amber-300 hover:border-amber-500'
                        }`}
                      >
                        {pt.label}
                      </motion.button>
                    );
                  })}
                </div>
              ) : listeningExamPack === 'pet' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {PET_PART_TABS.map((pt) => {
                    const active = petPartFilter === pt.id;
                    return (
                      <motion.button
                        key={pt.id}
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setPetPartFilter(pt.id)}
                        className={`px-3 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition ${
                          active
                            ? 'bg-violet-700 text-white border-violet-800'
                            : 'bg-white text-violet-900 border-violet-300 hover:border-violet-500'
                        }`}
                      >
                        {pt.label}
                      </motion.button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {IELTS_SECTION_TABS.map((tab) => {
                    const active = ieltsSectionFilter === tab.id;
                    return (
                      <motion.button
                        key={tab.id}
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={() => setIeltsSectionFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-xl font-black text-xs border-2 cursor-pointer transition flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#172554] text-amber-300 border-[#172554]'
                            : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-sky-500'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="px-1.5 py-0.2 rounded-md bg-black/15 text-[10px]">
                          {tab.badge}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              )}

              {/* Search Expand + Favorites Squash Toggle + Apply Button */}
              <div className="flex flex-wrap items-center gap-2">
                <ExpandableSearchBar
                  value={ieltsSearch}
                  onChange={setIeltsSearch}
                  placeholder="Search topic, part, or sentence..."
                />

                <SquashToggleButton
                  active={showFavoritesOnly}
                  onClick={() => setShowFavoritesOnly((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-xl font-black text-xs border-2 cursor-pointer flex items-center gap-1.5 shrink-0 transition-colors ${
                    showFavoritesOnly
                      ? 'bg-rose-500 text-white border-rose-600 shadow-sm'
                      : 'bg-white text-rose-600 border-rose-200 hover:border-rose-400'
                  }`}
                  title="Filter hearted favorite clips"
                >
                  <Heart
                    size={14}
                    className={showFavoritesOnly ? 'fill-white text-white' : 'text-rose-500'}
                  />
                  <span>Favorites ({Object.keys(favoriteClipIds).length})</span>
                </SquashToggleButton>

                <MagneticButton
                  type="button"
                  onClick={() => {
                    const q = ieltsSearch.trim().toLowerCase();
                    const matchesFav = (id: string) => !showFavoritesOnly || Boolean(favoriteClipIds[id]);
                    if (listeningExamPack === 'flyers') {
                      const filtered = CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (flyersBookFilter !== 'all' && item.book !== flyersBookFilter) return false;
                        if (flyersPartFilter !== 'all' && item.part !== flyersPartFilter) return false;
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.book.toLowerCase().includes(q) ||
                          item.part.toLowerCase().includes(q)
                        );
                      });
                      if (filtered.length === 0) return;
                      stopListeningAudio();
                      const deckCards = flyersItemsToMagicBallCards(filtered);
                      const partSuffix = flyersPartFilter === 'all' ? '' : ` · ${flyersPartFilter}`;
                      const label =
                        flyersBookFilter === 'all'
                          ? q || showFavoritesOnly
                            ? `Cambridge A2 Flyers (${filtered.length})`
                            : `Cambridge A2 Flyers (Books 1–4${partSuffix})`
                          : `Cambridge A2 ${flyersBookFilter}${partSuffix}`;
                      setCards(deckCards);
                      setDeckTitle(label);
                      setSelectedTopicId(`flyers_${flyersBookFilter.replace(/\s+/g, '_').toLowerCase()}`);
                    } else if (listeningExamPack === 'ket') {
                      const filtered = CAMBRIDGE_KET_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (ketPartFilter !== 'all' && item.part !== ketPartFilter) return false;
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.part.toLowerCase().includes(q)
                        );
                      });
                      if (filtered.length === 0) return;
                      stopListeningAudio();
                      setCards(ketItemsToMagicBallCards(filtered));
                      setDeckTitle(
                        ketPartFilter === 'all'
                          ? q || showFavoritesOnly
                            ? `Cambridge A2 Key (KET) (${filtered.length})`
                            : 'Cambridge A2 Key (KET) Listening'
                          : `Cambridge A2 Key (KET) · ${ketPartFilter}`
                      );
                      setSelectedTopicId(`ket_${ketPartFilter.replace(/\s+/g, '_').toLowerCase()}`);
                    } else if (listeningExamPack === 'pet') {
                      const filtered = CAMBRIDGE_PET_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (petPartFilter !== 'all' && item.part !== petPartFilter) return false;
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.part.toLowerCase().includes(q)
                        );
                      });
                      if (filtered.length === 0) return;
                      stopListeningAudio();
                      setCards(petItemsToMagicBallCards(filtered));
                      setDeckTitle(
                        petPartFilter === 'all'
                          ? q || showFavoritesOnly
                            ? `Cambridge B1 Preliminary (PET) (${filtered.length})`
                            : 'Cambridge B1 Preliminary (PET) Listening'
                          : `Cambridge B1 Preliminary (PET) · ${petPartFilter}`
                      );
                      setSelectedTopicId(`pet_${petPartFilter.replace(/\s+/g, '_').toLowerCase()}`);
                    } else {
                      const filtered = CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (ieltsSectionFilter !== 'all' && item.section !== ieltsSectionFilter) {
                          return false;
                        }
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.section.toLowerCase().includes(q)
                        );
                      });
                      if (filtered.length === 0) return;
                      stopListeningAudio();
                      const deckCards = ieltsItemsToMagicBallCards(filtered);
                      const label =
                        ieltsSectionFilter === 'all'
                          ? q || showFavoritesOnly
                            ? `Cambridge IELTS (${filtered.length})`
                            : 'Cambridge IELTS Listening'
                          : `Cambridge IELTS ${ieltsSectionFilter}`;
                      setCards(deckCards);
                      setDeckTitle(label);
                      setSelectedTopicId(`ielts_${ieltsSectionFilter.replace(/\s+/g, '_').toLowerCase()}`);
                    }
                    setActiveSavedGameRef(null);
                    setSettings((s) => ({
                      ...s,
                      gameMode: 'listening',
                      matchFormat: 'solo',
                      maxRounds: 0,
                      autoAdvanceScoreboard: false,
                      autoRevealWhenAllAnswered: false,
                    }));
                    setShowIeltsPicker(false);
                    setHostError('');
                    playSfx('deal');
                  }}
                  className={`ml-auto px-4 py-2 rounded-xl text-white font-black text-xs sm:text-sm cursor-pointer shadow flex items-center gap-1.5 shrink-0 ${
                    listeningExamPack === 'flyers'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : listeningExamPack === 'ket'
                      ? 'bg-amber-600 hover:bg-amber-500'
                      : listeningExamPack === 'pet'
                      ? 'bg-violet-600 hover:bg-violet-500'
                      : 'bg-sky-600 hover:bg-sky-500'
                  }`}
                >
                  <Check size={15} strokeWidth={3} />
                  <span>
                    Use{' '}
                    {showFavoritesOnly
                      ? 'Favorites'
                      : listeningExamPack === 'flyers'
                      ? flyersBookFilter === 'all'
                        ? 'All Flyers'
                        : flyersBookFilter
                      : listeningExamPack === 'ket'
                      ? ketPartFilter === 'all'
                        ? 'All KET'
                        : `KET ${ketPartFilter}`
                      : listeningExamPack === 'pet'
                      ? petPartFilter === 'all'
                        ? 'All PET'
                        : `PET ${petPartFilter}`
                      : ieltsSectionFilter === 'all'
                      ? 'All IELTS'
                      : ieltsSectionFilter}
                  </span>
                </MagneticButton>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              {(() => {
                const q = ieltsSearch.trim().toLowerCase();
                const matchesFav = (id: string) => !showFavoritesOnly || Boolean(favoriteClipIds[id]);
                const displayItems =
                  listeningExamPack === 'flyers'
                    ? CAMBRIDGE_FLYERS_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (flyersBookFilter !== 'all' && item.book !== flyersBookFilter) return false;
                        if (flyersPartFilter !== 'all' && item.part !== flyersPartFilter) return false;
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.book.toLowerCase().includes(q) ||
                          item.part.toLowerCase().includes(q)
                        );
                      }).map((item) => ({
                        id: item.id,
                        badge: `${item.book} · ${item.part}`,
                        topic: item.topic,
                        transcript: item.transcript,
                        durationSec: item.durationSec,
                      }))
                    : listeningExamPack === 'ket'
                    ? CAMBRIDGE_KET_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (ketPartFilter !== 'all' && item.part !== ketPartFilter) return false;
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.part.toLowerCase().includes(q)
                        );
                      }).map((item) => ({
                        id: item.id,
                        badge: `KET · ${item.part}`,
                        topic: item.topic,
                        transcript: item.transcript,
                        durationSec: item.durationSec,
                      }))
                    : listeningExamPack === 'pet'
                    ? CAMBRIDGE_PET_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (petPartFilter !== 'all' && item.part !== petPartFilter) return false;
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.part.toLowerCase().includes(q)
                        );
                      }).map((item) => ({
                        id: item.id,
                        badge: `PET · ${item.part}`,
                        topic: item.topic,
                        transcript: item.transcript,
                        durationSec: item.durationSec,
                      }))
                    : CAMBRIDGE_IELTS_LISTENING_ITEMS.filter((item) => {
                        if (!matchesFav(item.id)) return false;
                        if (ieltsSectionFilter !== 'all' && item.section !== ieltsSectionFilter) {
                          return false;
                        }
                        if (!q) return true;
                        return (
                          item.topic.toLowerCase().includes(q) ||
                          item.transcript.toLowerCase().includes(q) ||
                          item.section.toLowerCase().includes(q)
                        );
                      }).map((item) => ({
                        id: item.id,
                        badge: item.section,
                        topic: item.topic,
                        transcript: item.transcript,
                        durationSec: item.durationSec,
                      }));

                if (displayItems.length === 0) {
                  return (
                    <p className="text-center py-10 font-bold text-slate-500">
                      {showFavoritesOnly
                        ? 'No favorite clips yet — tap the heart on any clip to save it.'
                        : 'No listening sentences match your search.'}
                    </p>
                  );
                }
                return displayItems.map((item, idx) => {
                  const isPreviewing = previewPlayingId === item.id;
                  const isPreviewLoading = previewLoadingId === item.id;
                  const isLiked = Boolean(favoriteClipIds[item.id]);
                  return (
                    <motion.div
                      key={item.id}
                      layout="position"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, delay: Math.min(idx * 0.012, 0.16) }}
                      className="p-3 rounded-2xl border-2 border-slate-200 hover:border-sky-400 bg-slate-50/70 flex items-center gap-3 transition-colors"
                    >
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        onClick={() => {
                          if (isPreviewing || isPreviewLoading) {
                            stopListeningAudio();
                          } else {
                            playListeningAudio(item.transcript, item.durationSec, 1, item.id, {
                              course: listeningExamPack,
                              section: item.badge,
                              topic: item.topic,
                              clipId: item.id,
                            });
                          }
                        }}
                        className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 cursor-pointer transition ${
                          isPreviewing || isPreviewLoading
                            ? 'bg-sky-500 border-sky-600 text-white shadow-sm'
                            : 'bg-white border-sky-300 text-sky-600 hover:bg-sky-50'
                        }`}
                        title="Preview Cambridge voice"
                      >
                        {isPreviewLoading ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : isPreviewing ? (
                          <Square size={14} className="fill-current" />
                        ) : (
                          <Play size={15} className="fill-current ml-0.5" />
                        )}
                      </motion.button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-black text-slate-400 font-mono">
                            #{idx + 1}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              listeningExamPack === 'flyers'
                                ? 'bg-emerald-100 text-emerald-800'
                                : listeningExamPack === 'ket'
                                ? 'bg-amber-100 text-amber-900'
                                : listeningExamPack === 'pet'
                                ? 'bg-violet-100 text-violet-900'
                                : 'bg-sky-100 text-sky-800'
                            }`}
                          >
                            {item.badge}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {item.topic}
                          </span>
                          <span className="text-[10px] font-mono font-bold text-emerald-700">
                            ~{item.durationSec}s
                          </span>
                          {(isPreviewing || isPreviewLoading) && (
                            <LiveSoundwaveBars
                              state={isPreviewLoading ? 'loading' : 'playing'}
                              barCount={4}
                              className="h-3.5 ml-1"
                            />
                          )}
                        </div>
                        <p className="font-bold text-sm text-[#172554] mt-0.5">
                          {item.transcript}
                        </p>
                      </div>

                      <LiquidHeartButton
                        liked={isLiked}
                        onToggle={() => toggleFavoriteClip(item.id)}
                        size={17}
                        className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:border-rose-300 shrink-0"
                        title={isLiked ? 'Remove from favorites' : 'Save favorite clip'}
                      />
                    </motion.div>
                  );
                });
              })()}
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
};

export default MagicBallHostDashboard;
