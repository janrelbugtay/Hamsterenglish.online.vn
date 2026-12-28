import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import Papa from 'papaparse';
import Confetti from 'react-confetti';
import { doc, setDoc, collection, getDocs, query, limit, where } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileQuestion,
  FolderOpen,
  Gamepad2,
  Gift,
  Heart,
  Image as ImageIcon,
  Library,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  Shuffle,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ViewState } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { auth, db, safeFirestoreWrite } from '../lib/firebase';
import {
  getAllLocalUserGames,
  persistUserGameToCloudAndCache,
} from '../utils/platformCache';
import { GameModeModal } from './GameModeModal';
import {
  CHEST_RARITY_CONFIG,
  CLASSROOM_LOCATION_PRESETS,
  DEFAULT_RARITY_MAPPING,
  DEFAULT_TREASURE_SETTINGS,
  DEFAULT_TREASURE_TEAMS,
  EXPLORER_AVATARS,
  GraphicsQualityPreset,
  MovementSafetyMode,
  STARTER_TREASURE_QUESTIONS,
  TreasureChestRarity,
  TreasureGameMode,
  TreasureNode,
  TreasureQuestion,
  TreasureQuestionCategory,
  TreasureQuestionDifficulty,
  TreasureQuestionType,
  TreasureRoomPublicState,
  TreasureSessionReport,
  TreasureSessionSettings,
  TreasureSpecialEventType,
  TreasureVocabPair,
  WrongAnswerPolicy,
  adaptStudioQuestionsToTreasureGo,
  treasureQuestionsToStudioQuestions,
} from '../utils/treasureGoTypes';
import { treasureAudio } from '../utils/treasureGoAudio';
import {
  TreasureGoLocalHostEngine,
  computeLiveRemainingSec,
  fetchTreasureGoApi,
  markTreasureActionProcessed,
  publishTreasureRoomToFirestore,
  subscribeTreasureHostActions,
} from '../utils/treasureGoTransport';
import { TreasureGoStudentView } from './TreasureGoStudentView';
import { TreasureGoLanHostHub } from '../utils/treasureGoLanBoost';
import { TimerMusicHandle, TimerMusicPlayer } from './whatsMissing/TimerMusicPlayer';
import {
  BaamboozleBlueButton,
  BaamboozleSlider,
  GameBackground,
  MainGamePanel,
} from './MysteryBox3DLobby';
import { FullscreenButton } from './FullscreenButton';
import {
  ExpandableSearchBar,
  HoldToConfirmButton,
  LISTENUP_SNAPPY,
  LISTENUP_SOFT,
  LISTENUP_SPRING,
  LiquidHeartButton,
  MagneticButton,
  MorphActionButton,
  RollingNumber,
  SquashToggleButton,
  VelocityTiltCard,
} from './ListenUpMotion';
import treasureCardImg from '../assets/images/treasure_chest_blank_shield_1795603185465.jpg';
import hamsterScannerImg from '../assets/images/gift_hunt_hamster_ar_1798103837942.jpg';
import chestOpenGoldImg from '../assets/images/gift_hunt_magic_box_1798103837670.jpg';
import giftChristmasBoxImg from '../assets/images/gift_hunt_magic_box_1798103837670.jpg';
import treasureGoStageBg from '../assets/images/treasure_go_stage_bg_1798396014123.jpg';

const TreasureGoLogo3D: React.FC = () => (
  <div className="relative inline-flex items-center justify-center select-none pointer-events-none">
    <svg
      viewBox="0 0 380 156"
      className="w-[235px] sm:w-[290px] h-auto drop-shadow-[0_8px_18px_rgba(15,33,82,0.5)]"
      aria-label="TREASURE GO!"
    >
      <defs>
        <linearGradient id="tgGoldTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="48%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id="tgOrangeGo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fed7aa" />
          <stop offset="45%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id="tgShield" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
      </defs>

      {/* Subtle sunlit rays behind badge */}
      <g stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" opacity="0.92">
        <line x1="88" y1="26" x2="70" y2="14" />
        <line x1="292" y1="26" x2="310" y2="14" />
        <line x1="58" y1="48" x2="38" y2="40" />
        <line x1="322" y1="48" x2="342" y2="40" />
        <line x1="130" y1="20" x2="122" y2="6" />
        <line x1="250" y1="20" x2="258" y2="6" />
      </g>

      {/* Golden compass crown perched on top */}
      <g transform="translate(190, 26)">
        <circle cx="0" cy="0" r="20" fill="#172554" stroke="#facc15" strokeWidth="4.5" />
        <circle cx="0" cy="0" r="12" fill="#0284c7" />
        <polygon points="0,-9 4,0 0,3 -4,0" fill="#fde047" />
        <polygon points="0,9 4,0 0,-3 -4,0" fill="#f97316" />
        <circle cx="0" cy="0" r="2.6" fill="#ffffff" />
      </g>

      {/* Backing ribbon shield */}
      <path
        d="M 42 62 Q 190 32 338 62 L 318 110 Q 190 146 62 110 Z"
        fill="url(#tgShield)"
        stroke="#facc15"
        strokeWidth="5"
        strokeLinejoin="round"
      />

      {/* Flanking 5-point stars */}
      <polygon
        points="40,68 45,78 56,79 48,87 50,98 40,92 30,98 32,87 24,79 35,78"
        fill="#fde047"
        stroke="#172554"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <polygon
        points="340,68 345,78 356,79 348,87 350,98 340,92 330,98 332,87 324,79 335,78"
        fill="#fde047"
        stroke="#172554"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* TREASURE text */}
      <text
        x="190"
        y="86"
        textAnchor="middle"
        fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
        fontWeight="900"
        fontSize="46"
        letterSpacing="1.2"
        stroke="#172554"
        strokeWidth="12"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="url(#tgGoldTop)"
      >
        TREASURE
      </text>

      {/* GO! text */}
      <text
        x="190"
        y="134"
        textAnchor="middle"
        fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
        fontWeight="900"
        fontSize="50"
        letterSpacing="2"
        stroke="#172554"
        strokeWidth="13"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="url(#tgOrangeGo)"
      >
        GO!
      </text>
    </svg>
  </div>
);

type HostTab = 'control' | 'map' | 'questions' | 'reports';
type HostViewPhase = 'SETUP' | 'LOBBY' | 'LIVE';
type TreasureDeckSource = 'loaded-game' | 'my-games' | 'custom-setup' | 'starter';

interface DraftTreasureQuizQuestion {
  id: string;
  prompt: string;
  imageUrl: string;
  options: [string, string, string, string];
  correctIndex: number;
}

interface SavedQuestionSet {
  id: string;
  name: string;
  updatedAt: number;
  questions: TreasureQuestion[];
}

export interface TreasureGoHostDashboardProps {
  initialGame?: any;
  onViewChange?: (view: ViewState, data?: any) => void;
  onSwitchToStudentJoin: (roomCode?: string) => void;
  onExit: () => void;
}

const PIN_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateSessionPin(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += PIN_CHARS[Math.floor(Math.random() * PIN_CHARS.length)];
  }
  return code;
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const ALL_CATEGORIES: TreasureQuestionCategory[] = [
  'Vocabulary',
  'Grammar',
  'Reading',
  'Listening',
  'Speaking',
  'Science',
  'Mathematics',
  'General Knowledge',
];

const ALL_DIFFICULTIES: TreasureQuestionDifficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];

const ALL_RARITIES: TreasureChestRarity[] = ['wooden', 'silver', 'golden', 'diamond', 'legendary'];

const QUESTION_TYPE_LABELS: Record<TreasureQuestionType, string> = {
  'multiple-choice': 'Multiple Choice',
  'true-false': 'True or False',
  'fill-blank': 'Fill in the Blank',
  'vocab-match': 'Vocabulary Matching',
  'sentence-order': 'Sentence Arrangement',
  'image-id': 'Image Identification',
  listening: 'Listening Comprehension',
  'grammar-fix': 'Grammar Correction',
  'short-answer': 'Short Answer',
};

const MODE_OPTIONS: Array<{
  id: TreasureGameMode;
  title: string;
  summary: string;
}> = [
  {
    id: 'classroom-hunt',
    title: 'Classroom Treasure Hunt',
    summary: 'Students scan the classroom, open 3D AR chests, and solve challenges to earn gold and badges.',
  },
  {
    id: 'team-race',
    title: 'Team Treasure Race',
    summary: 'Squads race the clock with shared team vaults, bonus drops, and live team standings.',
  },
  {
    id: 'boss-challenge',
    title: 'Treasure Boss Challenge',
    summary: 'All teams unite to defeat the Ancient Treasure Guardian while competing for top damage & gold.',
  },
];

interface LoadedDeckEntry {
  id: string;
  title: string;
  questions: TreasureQuestion[];
  rawGame?: any;
}

const TREASURE_AUTO_LOAD_PREFS_KEY = 'treasure_go_autoload_games_v1';

function readTreasureAutoLoadPrefs(): { enabled: boolean; gameIds: string[] } {
  if (typeof window === 'undefined') return { enabled: true, gameIds: [] };
  try {
    const raw = localStorage.getItem(TREASURE_AUTO_LOAD_PREFS_KEY);
    if (!raw) return { enabled: true, gameIds: [] };
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed?.enabled !== false,
      gameIds: Array.isArray(parsed?.gameIds)
        ? parsed.gameIds.map((id: any) => String(id)).filter(Boolean)
        : [],
    };
  } catch {
    return { enabled: true, gameIds: [] };
  }
}

function writeTreasureAutoLoadPrefs(enabled: boolean, gameIds: string[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      TREASURE_AUTO_LOAD_PREFS_KEY,
      JSON.stringify({ enabled, gameIds })
    );
  } catch {}
}

function buildMergedDeckTitle(entries: LoadedDeckEntry[]): string {
  if (entries.length === 0) return 'Gift Hunt Starter Pack';
  if (entries.length === 1) return entries[0].title;
  if (entries.length === 2) return `${entries[0].title} + ${entries[1].title}`;
  return `${entries[0].title} + ${entries.length - 1} more`;
}

function mergeDeckEntries(entries: LoadedDeckEntry[]): TreasureQuestion[] {
  const seenContent = new Set<string>();
  const seenIds = new Set<string>();
  const merged: TreasureQuestion[] = [];

  entries.forEach((entry, eIdx) => {
    const safePrefix = String(entry.id || `g${eIdx}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 18) || `g${eIdx}`;
    entry.questions.forEach((q, qIdx) => {
      const normPrompt = String(q.prompt || '').trim().toLowerCase();
      const normImg = String(q.imageUrl || '').trim().toLowerCase();
      const normAns = String(q.correctAnswer || '').split('|||')[0].trim().toLowerCase();
      const contentKey = `${normPrompt}||${normImg}||${normAns}`;
      if (contentKey !== '||||' && seenContent.has(contentKey)) return;
      seenContent.add(contentKey);

      let uniqueId = String(q.id || `${safePrefix}_q${qIdx + 1}`);
      if (seenIds.has(uniqueId)) {
        uniqueId = `${safePrefix}_${qIdx + 1}_${merged.length + 1}`;
      }
      seenIds.add(uniqueId);
      merged.push({ ...q, id: uniqueId });
    });
  });

  return merged;
}

function treasureQuestionsToDraftQuestions(
  list: TreasureQuestion[]
): DraftTreasureQuizQuestion[] {
  if (!Array.isArray(list) || list.length === 0) {
    return [
      {
        id: `tg_draft_${Date.now()}_1`,
        prompt: '',
        imageUrl: '',
        options: ['', '', '', ''],
        correctIndex: 0,
      },
    ];
  }
  return list.map((q, idx) => {
    const rawOpts =
      Array.isArray(q.options) && q.options.length > 0
        ? q.options.map((o) => String(o || '').trim())
        : [q.correctAnswer || ''];
    const padded: [string, string, string, string] = [
      rawOpts[0] || '',
      rawOpts[1] || '',
      rawOpts[2] || '',
      rawOpts[3] || '',
    ];
    const cleanTarget = String(q.correctAnswer || '').split('|||')[0].trim().toLowerCase();
    let correctIdx = padded.findIndex(
      (opt) =>
        opt &&
        (opt === q.correctAnswer || opt.split('|||')[0].trim().toLowerCase() === cleanTarget)
    );
    if (correctIdx < 0) correctIdx = 0;
    return {
      id: q.id || `tg_draft_${Date.now()}_${idx + 1}`,
      prompt: q.prompt || '',
      imageUrl: q.imageUrl || '',
      options: padded,
      correctIndex: correctIdx,
    };
  });
}

export const TreasureGoHostDashboard: React.FC<TreasureGoHostDashboardProps> = ({
  initialGame,
  onViewChange,
  onSwitchToStudentJoin,
  onExit,
}) => {
  const { user } = useAuth();
  const [hostViewPhase, setHostViewPhase] = useState<HostViewPhase>('SETUP');
  const [activeTab, setActiveTab] = useState<HostTab>('control');
  const [showLargeQR, setShowLargeQR] = useState<boolean>(false);
  const [showQuestionsModal, setShowQuestionsModal] = useState<boolean>(false);
  const [showGamesPickerModal, setShowGamesPickerModal] = useState<boolean>(false);
  const [showGameSetupModal, setShowGameSetupModal] = useState<boolean>(() =>
    Boolean(initialGame?.editMode)
  );
  const [showModeSwitcherModal, setShowModeSwitcherModal] = useState<boolean>(false);

  // ListenUp-matched UI transition states
  const [hostLaunchStatus, setHostLaunchStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [questionsModalOrigin, setQuestionsModalOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [gamesPickerOrigin, setGamesPickerOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [questionsSearch, setQuestionsSearch] = useState<string>('');
  const [showFavoriteQuestionsOnly, setShowFavoriteQuestionsOnly] = useState<boolean>(false);
  const [favoriteQuestionIds, setFavoriteQuestionIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('treasurego_fav_questions_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [showGraphicsMenu, setShowGraphicsMenu] = useState<boolean>(false);
  const graphicsMenuRef = useRef<HTMLDivElement | null>(null);

  const toggleFavoriteQuestion = useCallback((id: string) => {
    setFavoriteQuestionIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem('treasurego_fav_questions_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const computeTriggerOrigin = useCallback((el: HTMLElement | null) => {
    if (!el || typeof window === 'undefined') return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const rawX = rect.left + rect.width / 2 - window.innerWidth / 2;
    const rawY = rect.top + rect.height / 2 - window.innerHeight / 2;
    return {
      x: Math.max(-280, Math.min(280, rawX)),
      y: Math.max(-220, Math.min(220, rawY)),
    };
  }, []);

  useEffect(() => {
    if (!showGraphicsMenu) return;
    const handleOutside = (ev: MouseEvent) => {
      if (graphicsMenuRef.current && !graphicsMenuRef.current.contains(ev.target as Node)) {
        setShowGraphicsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showGraphicsMenu]);

  const [hostId] = useState<string>(() => {
    const uid = auth.currentUser?.uid;
    if (uid) return uid;
    return `host-${Math.random().toString(36).slice(2, 9)}`;
  });

  const [roomCode, setRoomCode] = useState<string>(() => {
    if (initialGame?.roomCode && !initialGame?.isStudentJoin) {
      return String(initialGame.roomCode).toUpperCase().slice(0, 6);
    }
    return generateSessionPin();
  });

  const adaptedInitialQuestions = useMemo<TreasureQuestion[]>(
    () => adaptStudioQuestionsToTreasureGo(initialGame),
    [initialGame]
  );
  const hasInitialCustomQuestions = adaptedInitialQuestions.length > 0;

  // NEVER pad custom games with unrelated STARTER_TREASURE_QUESTIONS!
  const initialQuestions = useMemo<TreasureQuestion[]>(() => {
    if (adaptedInitialQuestions.length > 0) return adaptedInitialQuestions;
    return [...STARTER_TREASURE_QUESTIONS];
  }, [adaptedInitialQuestions]);

  const initialGameTitle = useMemo(() => {
    const candidate = String(
      initialGame?.topic || initialGame?.title || initialGame?.name || ''
    ).trim();
    if (candidate) return candidate;
    return hasInitialCustomQuestions ? 'Custom Gift Hunt' : 'Gift Hunt Starter Pack';
  }, [hasInitialCustomQuestions, initialGame]);

  const orderedQuestionsRef = useRef<TreasureQuestion[]>(initialQuestions);
  const [questions, setQuestions] = useState<TreasureQuestion[]>(initialQuestions);
  const [deckSource, setDeckSource] = useState<TreasureDeckSource>(() =>
    hasInitialCustomQuestions ? 'loaded-game' : 'starter'
  );
  const [activeDeckTitle, setActiveDeckTitle] = useState<string>(initialGameTitle);
  const [activeSavedGameRef, setActiveSavedGameRef] = useState<any>(() =>
    hasInitialCustomQuestions || initialGame?.editMode ? initialGame : null
  );
  const [loadedDeckEntries, setLoadedDeckEntries] = useState<LoadedDeckEntry[]>(() =>
    hasInitialCustomQuestions
      ? [
          {
            id: String(initialGame?.id || `init_${initialGameTitle}`),
            title: initialGameTitle,
            questions: adaptedInitialQuestions,
            rawGame: initialGame,
          },
        ]
      : []
  );
  const [autoLoadEnabled, setAutoLoadEnabled] = useState<boolean>(
    () => readTreasureAutoLoadPrefs().enabled
  );
  const [savingMergedToMyGames, setSavingMergedToMyGames] = useState<boolean>(false);
  const autoLoadedOnceRef = useRef<boolean>(false);

  const [settings, setSettings] = useState<TreasureSessionSettings>(() => ({
    ...DEFAULT_TREASURE_SETTINGS,
    huntMode: 'gift-hunt',
    matchFormat: 'solo',
    questionOrder: 'random',
    mode: 'classroom-hunt',
    sessionName: initialGameTitle || DEFAULT_TREASURE_SETTINGS.sessionName,
  }));

  const latestQuestionsRef = useRef<TreasureQuestion[]>(questions);
  const latestSettingsRef = useRef<TreasureSessionSettings>(settings);
  useEffect(() => {
    latestQuestionsRef.current = questions;
  }, [questions]);
  useEffect(() => {
    latestSettingsRef.current = settings;
  }, [settings]);

  // Game Setup / Question Builder state (accessible from Home Setup & My Games Edit)
  const [draftGameTitle, setDraftGameTitle] = useState<string>(() =>
    hasInitialCustomQuestions || initialGame?.editMode
      ? String(initialGame?.topic || initialGame?.title || initialGame?.name || 'My Gift Hunt')
      : ''
  );
  const [draftClassLevel, setDraftClassLevel] = useState<string>(() =>
    String(initialGame?.className || initialGame?.classLevel || '')
  );
  const [draftQuestions, setDraftQuestions] = useState<DraftTreasureQuizQuestion[]>(() =>
    hasInitialCustomQuestions || initialGame?.editMode
      ? treasureQuestionsToDraftQuestions(adaptedInitialQuestions)
      : [
          {
            id: `tg_draft_${Date.now()}_1`,
            prompt: '',
            imageUrl: '',
            options: ['', '', '', ''],
            correctIndex: 0,
          },
        ]
  );
  const [setupBuilderError, setSetupBuilderError] = useState<string>('');
  const [savingToMyGames, setSavingToMyGames] = useState<boolean>(false);
  const [setupSaveToast, setSetupSaveToast] = useState<string>('');

  // Connected My Games & Community Picker state
  const [availableStudioGames, setAvailableStudioGames] = useState<any[]>([]);
  const [loadingStudioGames, setLoadingStudioGames] = useState<boolean>(false);
  const [gamesPickerFilter, setGamesPickerFilter] = useState<'all' | 'mine' | 'community'>('all');
  const [gamesPickerSearch, setGamesPickerSearch] = useState<string>('');

  // Always re-sync questions, orderedQuestionsRef, title, and room PIN whenever initialGame changes!
  const lastInitialGameSigRef = useRef<string>(
    `${initialGame?.id || ''}|${initialGame?.updatedAt || ''}|${initialGame?.title || ''}|${adaptedInitialQuestions.length}|${Boolean(initialGame?.editMode)}`
  );
  useEffect(() => {
    const nextSig = `${initialGame?.id || ''}|${initialGame?.updatedAt || ''}|${initialGame?.title || ''}|${adaptedInitialQuestions.length}|${Boolean(initialGame?.editMode)}`;
    if (nextSig === lastInitialGameSigRef.current) return;
    lastInitialGameSigRef.current = nextSig;

    const nextList =
      adaptedInitialQuestions.length > 0
        ? adaptedInitialQuestions
        : [...STARTER_TREASURE_QUESTIONS];
    orderedQuestionsRef.current = nextList;
    setQuestions(nextList);
    setDeckSource(adaptedInitialQuestions.length > 0 ? 'loaded-game' : 'starter');
    setActiveDeckTitle(initialGameTitle);
    setActiveSavedGameRef(
      adaptedInitialQuestions.length > 0 || initialGame?.editMode ? initialGame : null
    );
    setLoadedDeckEntries(
      adaptedInitialQuestions.length > 0
        ? [
            {
              id: String(initialGame?.id || `init_${initialGameTitle}`),
              title: initialGameTitle,
              questions: adaptedInitialQuestions,
              rawGame: initialGame,
            },
          ]
        : []
    );
    setSettings((prev) => ({
      ...prev,
      sessionName: initialGameTitle || DEFAULT_TREASURE_SETTINGS.sessionName,
    }));
    setRoomState(null);
    setRoomCode(
      initialGame?.roomCode && !initialGame?.isStudentJoin
        ? String(initialGame.roomCode).toUpperCase().slice(0, 6)
        : generateSessionPin()
    );
    if (initialGame?.editMode) {
      setDraftGameTitle(
        String(initialGame?.topic || initialGame?.title || initialGame?.name || 'My Gift Hunt')
      );
      setDraftClassLevel(String(initialGame?.className || initialGame?.classLevel || ''));
      setDraftQuestions(treasureQuestionsToDraftQuestions(adaptedInitialQuestions));
      setShowGameSetupModal(true);
    }
  }, [adaptedInitialQuestions, initialGame, initialGameTitle]);

  const [roomState, setRoomState] = useState<TreasureRoomPublicState | null>(null);
  const [activeReport, setActiveReport] = useState<TreasureSessionReport | null>(null);
  const [historyReports, setHistoryReports] = useState<TreasureSessionReport[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const [expandedTeamId, setExpandedTeamId] = useState<string | null>('golden-phoenix');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedPin, setCopiedPin] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => treasureAudio.getMuted());
  const [showStudentPreview, setShowStudentPreview] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);

  const [selectedChestId, setSelectedChestId] = useState<string | null>(null);
  const [placeOnMapClick, setPlaceOnMapClick] = useState<boolean>(false);

  const [questionSearch, setQuestionSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<TreasureQuestionCategory | 'All'>('All');
  const [difficultyFilter, setDifficultyFilter] = useState<TreasureQuestionDifficulty | 'All'>('All');
  const [showAddQuestionModal, setShowAddQuestionModal] = useState<boolean>(false);
  const [newQCategory, setNewQCategory] = useState<TreasureQuestionCategory>('Vocabulary');
  const [newQDifficulty, setNewQDifficulty] = useState<TreasureQuestionDifficulty>('Easy');
  const [newQType, setNewQType] = useState<TreasureQuestionType>('multiple-choice');
  const [newQPrompt, setNewQPrompt] = useState<string>('');
  const [newQOptions, setNewQOptions] = useState<string[]>(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState<string>('');
  const [newQIncorrectSentence, setNewQIncorrectSentence] = useState<string>('');
  const [newQAudioText, setNewQAudioText] = useState<string>('');
  const [newQImageKey, setNewQImageKey] = useState<string>('compass');
  const [newQPairsText, setNewQPairsText] = useState<string>(
    'Compass | Shows North\nArtifact | Ancient historical object\nVault | Secure treasure chamber'
  );
  const [newQExplanation, setNewQExplanation] = useState<string>('');
  const [newQGold, setNewQGold] = useState<number>(50);

  const [savedSets, setSavedSets] = useState<SavedQuestionSet[]>(() => {
    try {
      const raw = localStorage.getItem('treasure_go_saved_question_sets_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });
  const [setNameInput, setSetNameInput] = useState<string>('');

  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return localStorage.getItem('treasure_go_music_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const timerMusicRef = useRef<TimerMusicHandle | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsOpenRef = useRef<boolean>(false);
  const lanHubRef = useRef<TreasureGoLanHostHub | null>(null);
  const lastDiscoveryPublishAtRef = useRef<number>(0);
  const lastPublishedPresentKeyRef = useRef<string>('');
  const archivedReportIdsRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localEngineRef = useRef<TreasureGoLocalHostEngine | null>(null);
  const expressAvailableRef = useRef<boolean | null>(null);
  const roomStateRef = useRef<TreasureRoomPublicState | null>(null);

  useEffect(() => {
    roomStateRef.current = roomState;
  }, [roomState]);

  const getOrCreateLocalEngine = useCallback(
    (code: string) => {
      if (!localEngineRef.current || localEngineRef.current.roomCode !== code) {
        localEngineRef.current = new TreasureGoLocalHostEngine(code, hostId);
      }
      return localEngineRef.current;
    },
    [hostId]
  );

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}${window.location.pathname}?game=treasure-go&room=${roomCode}`;
  }, [roomCode]);

  const syncDiscoveryDoc = useCallback(
    (
      code: string,
      status: string,
      sessionTitle: string,
      stateSnapshot?: TreasureRoomPublicState | null,
      force = false
    ) => {
      if (!code) return;
      const isClosed = status === 'CLOSED';
      const snap = isClosed ? null : stateSnapshot || roomStateRef.current;

      // Always broadcast instantaneously to direct same-WiFi WebRTC LAN peers (<15ms!)
      if (snap && lanHubRef.current) {
        lanHubRef.current.broadcastRoomState(snap);
      }

      const now = Date.now();
      const presentKey = snap?.sharedGiftPresent
        ? `${snap.sharedGiftPresent.id}:${snap.sharedGiftPresent.status}:${snap.sharedGiftPresent.wrapHits || 0}:${snap.sharedGiftPresent.wrappingByPlayerId || ''}:${snap.sharedGiftPresent.stealCount || 0}:${snap.sharedGiftPresent.caughtByPlayerId || ''}:${snap.sharedGiftPresent.isTreasureBox ? 'tb' : 'g'}:${snap.sharedGiftPresent.treasureBoxSurprise?.type || ''}`
        : 'none';
      const criticalPresentChanged = presentKey !== lastPublishedPresentKeyRef.current;

      // Throttle routine Express WS mirrors to protect Firestore quota while pushing spawns/steals/catches immediately
      if (
        !force &&
        !isClosed &&
        !criticalPresentChanged &&
        expressAvailableRef.current === true &&
        now - lastDiscoveryPublishAtRef.current < 900
      ) {
        return;
      }

      lastDiscoveryPublishAtRef.current = now;
      lastPublishedPresentKeyRef.current = presentKey;

      const hasExpress = expressAvailableRef.current === true;
      const origin =
        hasExpress && typeof window !== 'undefined' ? window.location.origin : '';
      void publishTreasureRoomToFirestore(code, snap, {
        closed: isClosed,
        sessionName: sessionTitle,
        hostApiOrigin: origin,
        firestoreMode: !hasExpress,
      });
    },
    []
  );

  const fetchSessionHistory = useCallback(async () => {
    const combined = new Map<string, TreasureSessionReport>();
    try {
      const res = await fetch('/api/treasure-go/history');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.history)) {
          data.history.forEach((r: TreasureSessionReport) => {
            if (r?.sessionId) combined.set(r.sessionId, r);
          });
        }
      }
    } catch {}

    const uid = auth.currentUser?.uid;
    if (uid) {
      try {
        const snap = await getDocs(
          query(collection(db, 'users', uid, 'treasureGoHistory'), limit(25))
        );
        snap.forEach((d) => {
          const item = d.data() as TreasureSessionReport;
          if (item?.sessionId && !combined.has(item.sessionId)) {
            combined.set(item.sessionId, item);
          }
        });
      } catch {}

      try {
        const qSnap = await getDocs(
          query(collection(db, 'users', uid, 'treasureGoQuestionSets'), limit(20))
        );
        const cloudSets: SavedQuestionSet[] = [];
        qSnap.forEach((d) => {
          const s = d.data() as SavedQuestionSet;
          if (s?.id && Array.isArray(s.questions)) cloudSets.push(s);
        });
        if (cloudSets.length > 0) {
          setSavedSets((prev) => {
            const map = new Map<string, SavedQuestionSet>();
            prev.forEach((s) => map.set(s.id, s));
            cloudSets.forEach((s) => map.set(s.id, s));
            return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
          });
        }
      } catch {}
    }

    const sorted = Array.from(combined.values()).sort((a, b) => b.completedAt - a.completedAt);
    setHistoryReports(sorted);
  }, []);

  useEffect(() => {
    fetchSessionHistory();
  }, [fetchSessionHistory]);

  useEffect(() => {
    if (!activeReport || !activeReport.sessionId) return;
    if (archivedReportIdsRef.current.has(activeReport.sessionId)) return;
    archivedReportIdsRef.current.add(activeReport.sessionId);

    setHistoryReports((prev) => {
      const next = [activeReport, ...prev.filter((r) => r.sessionId !== activeReport.sessionId)];
      return next.slice(0, 50);
    });

    const uid = auth.currentUser?.uid;
    if (uid) {
      safeFirestoreWrite(async () => {
        await setDoc(
          doc(db, 'users', uid, 'treasureGoHistory', activeReport.sessionId),
          activeReport,
          { merge: true }
        );
      }).catch(() => {});
    }
  }, [activeReport]);

  const bootstrapRoom = useCallback(
    async (
      targetCode: string,
      overrideSettings?: TreasureSessionSettings,
      overrideQuestions?: TreasureQuestion[]
    ) => {
      const activeSettings = overrideSettings || settings;
      const activeQuestions = overrideQuestions || questions;
      const apiRes = await fetchTreasureGoApi(
        targetCode,
        `/api/treasure-go/room/${targetCode}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hostId,
            settings: activeSettings,
            questions: activeQuestions,
            regenerateTreasures: true,
          }),
        },
        1600
      );

      if (apiRes.ok && apiRes.isJson && apiRes.data?.state) {
        expressAvailableRef.current = true;
        const data = apiRes.data;
        setRoomState(data.state);
        setSettings(data.state.settings);
        // Fire Firestore discovery mirror in parallel so LOBBY opens instantaneously on same WiFi!
        void publishTreasureRoomToFirestore(targetCode, data.state, {
          closed: false,
          sessionName: data.state.settings.sessionName,
          hostApiOrigin: typeof window !== 'undefined' ? window.location.origin : '',
          firestoreMode: false,
        });
        if (Array.isArray(data.questions) && data.questions.length > 0) {
          setQuestions(data.questions);
        }
        if (data.report) {
          setActiveReport(data.report);
        }
        return;
      }

      // Express API unavailable (e.g. static hosting) -> run local authoritative host engine + Firestore + WebRTC LAN boost!
      expressAvailableRef.current = false;
      const engine = getOrCreateLocalEngine(targetCode);
      const localState = engine.initOrUpdate({
        hostId,
        settings: activeSettings,
        questions: activeQuestions,
        regenerateTreasures: true,
      });
      setRoomState(localState);
      setSettings(localState.settings);
      void publishTreasureRoomToFirestore(targetCode, localState, {
        closed: false,
        sessionName: localState.settings.sessionName,
        hostApiOrigin: '',
        firestoreMode: true,
      });
    },
    [getOrCreateLocalEngine, hostId, questions, settings]
  );

    const applyQuestionDeck = useCallback(
    (
      nextQuestions: TreasureQuestion[],
      meta?: {
        title?: string;
        source?: TreasureDeckSource;
        savedGameRef?: any;
        rotatePin?: boolean;
      }
    ) => {
      const clean = Array.isArray(nextQuestions) && nextQuestions.length > 0
        ? nextQuestions
        : [...STARTER_TREASURE_QUESTIONS];
      orderedQuestionsRef.current = clean;
      latestQuestionsRef.current = clean;
      setQuestions(clean);
      if (meta?.source) setDeckSource(meta.source);
      if (meta?.title !== undefined) {
        setActiveDeckTitle(meta.title);
        setSettings((prev) => ({
          ...prev,
          sessionName: meta.title || DEFAULT_TREASURE_SETTINGS.sessionName,
        }));
      }
      if (meta && 'savedGameRef' in meta) {
        setActiveSavedGameRef(meta.savedGameRef);
      }
      if (meta?.rotatePin) {
        setRoomState(null);
        setRoomCode(generateSessionPin());
      }
    },
    []
  );

  const loadStudioGamesForPicker = useCallback(async () => {
    setLoadingStudioGames(true);
    try {
      const localGames = getAllLocalUserGames(user) || [];
      const mergedMap = new Map<string, any>();

      const addIfPlayable = (g: any, isMineFallback = false) => {
        if (!g || typeof g !== 'object') return;
        const adapted = adaptStudioQuestionsToTreasureGo(g);
        if (adapted.length === 0) return;
        const id = String(g.id || `${g.topic || g.title || g.name || 'game'}_${mergedMap.size}`);
        const prev = mergedMap.get(id) || {};
        mergedMap.set(id, {
          ...prev,
          ...g,
          id,
          __adaptedCount: adapted.length,
          __isMine:
            Boolean(prev.__isMine) ||
            isMineFallback ||
            Boolean(user?.uid && g.userId === user.uid) ||
            g.userId === 'local-user' ||
            g.userId === 'teacher-studio-user',
        });
      };

      localGames.forEach((g) => addIfPlayable(g, true));

      if (user?.uid && !user.isAnonymous) {
        try {
          const snap = await getDocs(
            query(
              collection(db, 'mysteryBoxGames'),
              where('userId', '==', user.uid),
              limit(60)
            )
          );
          snap.forEach((d) => addIfPlayable({ id: d.id, ...d.data() }, true));
        } catch {}
      }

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
      return list;
    } finally {
      setLoadingStudioGames(false);
    }
  }, [user]);

  const applyMergedDeckEntries = useCallback(
    (
      nextEntries: LoadedDeckEntry[],
      opts?: { rotatePin?: boolean; persistPrefs?: boolean; silent?: boolean }
    ) => {
      setLoadedDeckEntries(nextEntries);
      if (opts?.persistPrefs !== false) {
        writeTreasureAutoLoadPrefs(
          autoLoadEnabled,
          nextEntries.map((e) => e.id).filter(Boolean)
        );
      }
      if (nextEntries.length === 0) {
        applyQuestionDeck([...STARTER_TREASURE_QUESTIONS], {
          title: 'Gift Hunt Starter Pack',
          source: 'starter',
          savedGameRef: null,
          rotatePin: opts?.rotatePin,
        });
        return;
      }
      const mergedQuestions = mergeDeckEntries(nextEntries);
      const mergedTitle = buildMergedDeckTitle(nextEntries);
      applyQuestionDeck(mergedQuestions, {
        title: mergedTitle,
        source: 'my-games',
        savedGameRef: nextEntries.length === 1 ? nextEntries[0].rawGame || null : null,
        rotatePin: opts?.rotatePin,
      });
    },
    [applyQuestionDeck, autoLoadEnabled]
  );

  // Auto-load previously selected games when opening TreasureGo from Home without a specific initialGame
  useEffect(() => {
    if (autoLoadedOnceRef.current) return;
    if (hasInitialCustomQuestions || initialGame?.editMode) {
      autoLoadedOnceRef.current = true;
      return;
    }
    const prefs = readTreasureAutoLoadPrefs();
    if (!prefs.enabled || prefs.gameIds.length === 0) return;

    autoLoadedOnceRef.current = true;
    const wantedIds = new Set(prefs.gameIds);

    const resolveAndApply = (gamesList: any[]) => {
      const matched: LoadedDeckEntry[] = [];
      prefs.gameIds.forEach((id) => {
        const found = gamesList.find((g) => String(g.id) === String(id));
        if (!found) return;
        const adapted = adaptStudioQuestionsToTreasureGo(found);
        if (adapted.length === 0) return;
        matched.push({
          id: String(found.id),
          title: String(found.topic || found.title || found.name || 'Saved Game').trim(),
          questions: adapted,
          rawGame: found,
        });
      });
      if (matched.length > 0) {
        const mergedQuestions = mergeDeckEntries(matched);
        const mergedTitle = buildMergedDeckTitle(matched);
        setLoadedDeckEntries(matched);
        applyQuestionDeck(mergedQuestions, {
          title: mergedTitle,
          source: 'my-games',
          savedGameRef: matched.length === 1 ? matched[0].rawGame || null : null,
          rotatePin: false,
        });
        showToast(
          matched.length === 1
            ? `Auto-loaded "${matched[0].title}" (${mergedQuestions.length} questions).`
            : `Auto-loaded ${matched.length} merged games (${mergedQuestions.length} questions).`
        );
      }
      return matched.length;
    };

    const localGames = getAllLocalUserGames(user) || [];
    const localMatchCount = localGames.filter((g) => wantedIds.has(String(g.id))).length;
    if (localMatchCount === prefs.gameIds.length) {
      resolveAndApply(localGames);
      return;
    }

    void loadStudioGamesForPicker().then((fetched) => {
      if (Array.isArray(fetched) && fetched.length > 0) {
        resolveAndApply(fetched);
      }
    });
  }, [applyQuestionDeck, hasInitialCustomQuestions, initialGame?.editMode, loadStudioGamesForPicker, user]);

  const openGamesPickerModal = () => {
    setShowGamesPickerModal(true);
    void loadStudioGamesForPicker();
  };

  const handleToggleStudioGame = (game: any) => {
    const gameId = String(game.id);
    const title = String(game.topic || game.title || game.name || 'Saved Game').trim();
    const exists = loadedDeckEntries.some((entry) => entry.id === gameId);

    if (exists) {
      const nextEntries = loadedDeckEntries.filter((entry) => entry.id !== gameId);
      applyMergedDeckEntries(nextEntries, { rotatePin: true });
      if (nextEntries.length === 0) {
        showToast(`Removed "${title}". Reverted to Starter Pack.`);
      } else {
        const mergedCount = mergeDeckEntries(nextEntries).length;
        showToast(`Removed "${title}". ${nextEntries.length} ${nextEntries.length === 1 ? 'game' : 'games'} loaded (${mergedCount} questions).`);
      }
      return;
    }

    const adapted = adaptStudioQuestionsToTreasureGo(game);
    if (adapted.length === 0) {
      showToast('This game has no playable questions yet.');
      return;
    }

    const nextEntries: LoadedDeckEntry[] = [
      ...loadedDeckEntries,
      { id: gameId, title, questions: adapted, rawGame: game },
    ];
    const mergedCount = mergeDeckEntries(nextEntries).length;
    applyMergedDeckEntries(nextEntries, { rotatePin: true });
    showToast(
      nextEntries.length === 1
        ? `Loaded "${title}" (${mergedCount} questions).`
        : `Merged "${title}"! ${nextEntries.length} games loaded (${mergedCount} questions).`
    );
  };

  const handleUseSingleStudioGame = (game: any) => {
    const adapted = adaptStudioQuestionsToTreasureGo(game);
    if (adapted.length === 0) {
      showToast('This game has no playable questions yet.');
      return;
    }
    const gameId = String(game.id);
    const title = String(game.topic || game.title || game.name || 'Saved Game').trim();
    const nextEntries: LoadedDeckEntry[] = [
      { id: gameId, title, questions: adapted, rawGame: game },
    ];
    applyMergedDeckEntries(nextEntries, { rotatePin: true });
    setShowGamesPickerModal(false);
    showToast(`Loaded "${title}" (${adapted.length} questions).`);
  };

  const handleRemoveLoadedDeckEntry = (entryId: string) => {
    const target = loadedDeckEntries.find((e) => e.id === entryId);
    const nextEntries = loadedDeckEntries.filter((e) => e.id !== entryId);
    applyMergedDeckEntries(nextEntries, { rotatePin: true });
    if (target) {
      showToast(
        nextEntries.length === 0
          ? `Removed "${target.title}". Switched to Starter Pack.`
          : `Removed "${target.title}".`
      );
    }
  };

  const handleMergeAllVisibleGames = (visibleGames: any[]) => {
    const nextEntries = [...loadedDeckEntries];
    const existingIds = new Set(nextEntries.map((e) => e.id));
    let addedCount = 0;

    visibleGames.forEach((game) => {
      const gameId = String(game.id);
      if (existingIds.has(gameId)) return;
      const adapted = adaptStudioQuestionsToTreasureGo(game);
      if (adapted.length === 0) return;
      nextEntries.push({
        id: gameId,
        title: String(game.topic || game.title || game.name || 'Saved Game').trim(),
        questions: adapted,
        rawGame: game,
      });
      existingIds.add(gameId);
      addedCount += 1;
    });

    if (addedCount === 0) {
      showToast('All visible games are already loaded.');
      return;
    }
    applyMergedDeckEntries(nextEntries, { rotatePin: true });
    const mergedTotal = mergeDeckEntries(nextEntries).length;
    showToast(`Merged ${addedCount} more ${addedCount === 1 ? 'game' : 'games'} (${mergedTotal} total questions).`);
  };

  const handleClearLoadedGames = () => {
    applyMergedDeckEntries([], { rotatePin: true });
    showToast('Cleared merged games. Using Starter Pack.');
  };

  const handleToggleAutoLoad = () => {
    const next = !autoLoadEnabled;
    setAutoLoadEnabled(next);
    writeTreasureAutoLoadPrefs(
      next,
      next ? loadedDeckEntries.map((e) => e.id).filter(Boolean) : []
    );
    showToast(
      next
        ? 'Auto-load enabled: selected games will load automatically next time.'
        : 'Auto-load turned off.'
    );
  };

  const handleSaveMergedToMyGames = async () => {
    if (loadedDeckEntries.length < 2) return;
    const mergedQuestions = mergeDeckEntries(loadedDeckEntries);
    if (mergedQuestions.length === 0) return;
    const finalTitle = buildMergedDeckTitle(loadedDeckEntries);
    setSavingMergedToMyGames(true);
    try {
      const studioQuestions = treasureQuestionsToStudioQuestions(mergedQuestions);
      const now = new Date().toISOString();
      const result = await persistUserGameToCloudAndCache(
        db,
        user,
        {
          name: finalTitle,
          title: finalTitle,
          topic: finalTitle,
          className: '',
          classLevel: '',
          folderId: '',
          gameType: 'treasure-go',
          originalGameType: 'treasure-go',
          customQuestions: studioQuestions,
          questions: studioQuestions,
          questionCount: studioQuestions.length,
          userId: user?.uid || 'local-user',
          creatorName: user?.displayName || user?.email?.split('@')[0] || 'Teacher',
          creatorEmail: user?.email || '',
          updatedAt: now,
          createdAt: now,
          isPublic: false,
        },
        { existingGame: null, candidateId: null }
      );
      const saved = result.savedGame;
      const savedEntry: LoadedDeckEntry = {
        id: String(saved.id),
        title: finalTitle,
        questions: mergedQuestions,
        rawGame: saved,
      };
      applyMergedDeckEntries([savedEntry], { rotatePin: true });
      void loadStudioGamesForPicker();
      showToast(`Saved merged deck "${finalTitle}" (${mergedQuestions.length} questions) to My Games!`);
    } catch (err: any) {
      showToast(err?.message || 'Could not save merged game.');
    } finally {
      setSavingMergedToMyGames(false);
    }
  };

  const openGameSetupModal = () => {
    setSetupBuilderError('');
    setSetupSaveToast('');
    if (deckSource !== 'starter') {
      setDraftGameTitle(activeDeckTitle || 'My Gift Hunt');
      setDraftClassLevel(
        String(activeSavedGameRef?.className || activeSavedGameRef?.classLevel || '')
      );
      setDraftQuestions(treasureQuestionsToDraftQuestions(orderedQuestionsRef.current));
    } else {
      setDraftGameTitle('');
      setDraftClassLevel('');
      setDraftQuestions([
        {
          id: `tg_draft_${Date.now()}_1`,
          prompt: '',
          imageUrl: '',
          options: ['', '', '', ''],
          correctIndex: 0,
        },
      ]);
    }
    setShowGameSetupModal(true);
  };

  const buildQuestionsFromDraft = (): TreasureQuestion[] | null => {
    const built: TreasureQuestion[] = [];
    const diffCycle: TreasureQuestionDifficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];
    const rewardByDiff: Record<TreasureQuestionDifficulty, number> = {
      Easy: 50,
      Medium: 70,
      Hard: 100,
      Expert: 150,
    };

    for (let i = 0; i < draftQuestions.length; i++) {
      const q = draftQuestions[i];
      const prompt = q.prompt.trim();
      const img = q.imageUrl.trim();
      const nonEmptyPairs = q.options
        .map((opt, origIdx) => ({ text: opt.trim(), origIdx }))
        .filter((p) => p.text.length > 0);

      if (!prompt && !img && nonEmptyPairs.length === 0) continue;
      if (!prompt && !img) {
        setSetupBuilderError(`Question #${i + 1} needs a question prompt or image.`);
        return null;
      }
      if (nonEmptyPairs.length < 2) {
        setSetupBuilderError(`Question #${i + 1} needs at least 2 answer choices.`);
        return null;
      }
      const mappedCorrectIdx = nonEmptyPairs.findIndex((p) => p.origIdx === q.correctIndex);
      const safeCorrectIdx = mappedCorrectIdx >= 0 ? mappedCorrectIdx : 0;
      const cleanOpts = nonEmptyPairs.map((p) => p.text);
      const correctAnswer = cleanOpts[safeCorrectIdx];
      const difficulty = diffCycle[i % diffCycle.length];
      const isTrueFalse =
        cleanOpts.length === 2 &&
        cleanOpts.every((o) => {
          const l = o.toLowerCase();
          return l === 'true' || l === 'false';
        });

      built.push({
        id: q.id || `tg_setup_${Date.now()}_${i + 1}`,
        category: 'General Knowledge',
        difficulty,
        type: isTrueFalse ? 'true-false' : 'multiple-choice',
        prompt: prompt || 'Look at the picture and choose the correct answer:',
        options: cleanOpts,
        correctAnswer,
        acceptedAnswers: [correctAnswer],
        imageUrl: img || undefined,
        explanation: `Correct answer: "${correctAnswer}".`,
        rewardGold: rewardByDiff[difficulty],
      });
    }

    if (built.length === 0) {
      setSetupBuilderError('Add at least 1 complete question with 2+ choices and a correct answer.');
      return null;
    }
    setSetupBuilderError('');
    return built;
  };

  const handleApplySetupQuestions = () => {
    const built = buildQuestionsFromDraft();
    if (!built) return;
    const finalTitle = draftGameTitle.trim() || 'My Gift Hunt';
    applyQuestionDeck(built, {
      title: finalTitle,
      source: 'custom-setup',
      savedGameRef: activeSavedGameRef
        ? { ...activeSavedGameRef, title: finalTitle, topic: finalTitle, name: finalTitle }
        : null,
      rotatePin: true,
    });
    setShowGameSetupModal(false);
    showToast(`Ready to host "${finalTitle}" (${built.length} questions)!`);
  };

  const handleSaveSetupToMyGames = async () => {
    const built = buildQuestionsFromDraft();
    if (!built) return;
    const finalTitle = draftGameTitle.trim() || 'My Gift Hunt';
    const finalClass = draftClassLevel.trim();
    setSavingToMyGames(true);
    setSetupSaveToast('');
    try {
      const studioQuestions = treasureQuestionsToStudioQuestions(built);
      const now = new Date().toISOString();
      const result = await persistUserGameToCloudAndCache(
        db,
        user,
        {
          name: finalTitle,
          title: finalTitle,
          topic: finalTitle,
          className: finalClass,
          classLevel: finalClass,
          folderId: activeSavedGameRef?.folderId || '',
          gameType: 'treasure-go',
          originalGameType: 'treasure-go',
          customQuestions: studioQuestions,
          questions: studioQuestions,
          questionCount: studioQuestions.length,
          userId: user?.uid || 'local-user',
          creatorName: user?.displayName || user?.email?.split('@')[0] || 'Teacher',
          creatorEmail: user?.email || '',
          updatedAt: now,
          createdAt: activeSavedGameRef?.createdAt || now,
          isPublic: Boolean(activeSavedGameRef?.isPublic),
        },
        {
          existingGame: activeSavedGameRef,
          candidateId: activeSavedGameRef?.id || null,
        }
      );
      const savedEntry: LoadedDeckEntry = {
        id: String(result.savedGame.id),
        title: finalTitle,
        questions: built,
        rawGame: result.savedGame,
      };
      setLoadedDeckEntries([savedEntry]);
      writeTreasureAutoLoadPrefs(autoLoadEnabled, [savedEntry.id]);
      applyQuestionDeck(built, {
        title: finalTitle,
        source: 'my-games',
        savedGameRef: result.savedGame,
        rotatePin: true,
      });
      setSetupSaveToast('Saved to My Games! You can now play this in TreasureGo or any connected game.');
    } catch (err: any) {
      setSetupBuilderError(err?.message || 'Could not save to My Games.');
    } finally {
      setSavingToMyGames(false);
    }
  };

  const handleSelectStarterPack = () => {
    setLoadedDeckEntries([]);
    writeTreasureAutoLoadPrefs(autoLoadEnabled, []);
    applyQuestionDeck([...STARTER_TREASURE_QUESTIONS], {
      title: 'Gift Hunt Starter Pack',
      source: 'starter',
      savedGameRef: null,
      rotatePin: true,
    });
    showToast(`Loaded Starter Pack (${STARTER_TREASURE_QUESTIONS.length} questions).`);
  };

  const handleHostNow = useCallback(async () => {
    const huntMode = 'gift-hunt' as const;
    const matchFormat = settings.matchFormat === 'teams' ? 'teams' : 'solo';
    const questionOrder = settings.questionOrder === 'ordered' ? 'ordered' : 'random';
    const mode: TreasureGameMode = matchFormat === 'teams' ? 'team-race' : 'classroom-hunt';

    const baseQuestions =
      orderedQuestionsRef.current.length > 0 ? orderedQuestionsRef.current : questions;
    const finalQuestions =
      questionOrder === 'random'
        ? [...baseQuestions].sort(() => Math.random() - 0.5)
        : [...baseQuestions];

    const finalSettings: TreasureSessionSettings = {
      ...settings,
      sessionName: activeDeckTitle || settings.sessionName || DEFAULT_TREASURE_SETTINGS.sessionName,
      huntMode,
      matchFormat,
      questionOrder,
      mode,
      movementSafetyMode: settings.movementSafetyMode || 'indoor-walk',
      graphicsQuality: settings.graphicsQuality || 'auto',
    };

    latestQuestionsRef.current = finalQuestions;
    latestSettingsRef.current = finalSettings;
    setSettings(finalSettings);
    setQuestions(finalQuestions);
    treasureAudio.unlockAudio();
    treasureAudio.playTreasureDetected();
    // Switch into LOBBY immediately while room registers cleanly in the background for snappy launch
    setHostViewPhase('LOBBY');
    void bootstrapRoom(roomCode, finalSettings, finalQuestions);
    if (!isMuted && musicEnabled) {
      window.setTimeout(() => timerMusicRef.current?.play(), 80);
    }
  }, [activeDeckTitle, bootstrapRoom, isMuted, musicEnabled, questions, roomCode, settings]);

  useEffect(() => {
    if (!roomCode || hostViewPhase === 'SETUP') return;
    let disposed = false;
    let reconnectTimer: number | null = null;
    let bc: BroadcastChannel | null = null;

    // Respond to same-browser room code validation pings immediately
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel(`treasure_go_net_${roomCode}`);
        bc.onmessage = (ev) => {
          if (ev?.data?.type === 'ping_host') {
            bc?.postMessage({ type: 'pong_host', roomCode, state: roomStateRef.current });
          }
        };
      } catch {}
    }

    // Same-WiFi Direct WebRTC LAN Boost Hub (instant <15ms device-to-device sync on shared WiFi!)
    const processLocalAction = (
      actionType: string,
      playerId: string,
      payload: Record<string, any>
    ): Record<string, any> => {
      const engine = getOrCreateLocalEngine(roomCode);
      if (engine.treasures.size === 0) {
        engine.initOrUpdate({
          hostId,
          settings: latestSettingsRef.current,
          questions: latestQuestionsRef.current,
          regenerateTreasures: true,
        });
      }
      let result: Record<string, any> = { ok: false };
      if (actionType === 'join') {
        result = engine.joinOrUpdatePlayer({ playerId, ...payload });
      } else if (actionType === 'gift-spawn') {
        result = engine.triggerGiftSpawn({ playerId, ...payload });
      } else if (actionType === 'gift-question') {
        result = engine.submitGiftQuestion({ playerId, ...payload });
      } else if (actionType === 'gift-throw') {
        result = engine.recordGiftThrow({ playerId, ...payload });
      } else if (actionType === 'answer' || actionType === 'submit') {
        result = engine.submitAnswer({ playerId, ...payload });
      }

      const nextState = result.state || engine.getPublicState();
      setRoomState(nextState);
      if (result.throwEvent) {
        lanHubRef.current?.broadcastGiftThrow(result.throwEvent);
      }
      lanHubRef.current?.broadcastRoomState(nextState);
      void publishTreasureRoomToFirestore(roomCode, nextState, {
        closed: false,
        sessionName: nextState.settings.sessionName,
        hostApiOrigin:
          expressAvailableRef.current === true && typeof window !== 'undefined'
            ? window.location.origin
            : '',
        firestoreMode: expressAvailableRef.current !== true,
      });
      return result;
    };

    const lanHub = new TreasureGoLanHostHub({
      onRpcAction: (action, playerId, payload) => processLocalAction(action, playerId, payload),
      getLatestState: () => roomStateRef.current,
    });
    lanHubRef.current = lanHub;

    // Subscribe to Firestore student actions subcollection (bridges static hosts, same-WiFi WebRTC offers & multi-instance Cloud Run)
    const unsubActions = subscribeTreasureHostActions(roomCode, async (action) => {
      if (disposed) return;

      // Fast-path WebRTC LAN Boost SDP handshake (zero extra rules, works over same classroom WiFi!)
      if (action.type === 'rtc-offer') {
        const offerSdp = String(action.payload?.offerSdp || '');
        const answer = await lanHub.acceptStudentOffer(action.playerId, offerSdp);
        await markTreasureActionProcessed(roomCode, action.id, action.seq, answer);
        return;
      }

      // Path A: Express backend is active on this host -> forward student action into Express & mirror state
      if (expressAvailableRef.current === true) {
        let endpoint = '';
        if (action.type === 'join') endpoint = `/api/treasure-go/room/${roomCode}/player`;
        else if (action.type === 'gift-spawn') endpoint = `/api/treasure-go/room/${roomCode}/gift-spawn`;
        else if (action.type === 'gift-question') endpoint = `/api/treasure-go/room/${roomCode}/gift-question`;
        else if (action.type === 'gift-throw') endpoint = `/api/treasure-go/room/${roomCode}/gift-throw`;
        else if (action.type === 'answer') endpoint = `/api/treasure-go/room/${roomCode}/answer`;

        if (endpoint) {
          const forwarded = await fetchTreasureGoApi(
            roomCode,
            endpoint,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ playerId: action.playerId, ...action.payload }),
            },
            2000
          );
          if (forwarded.ok && forwarded.isJson && forwarded.data) {
            if (forwarded.data.throwEvent) {
              lanHub.broadcastGiftThrow(forwarded.data.throwEvent);
            }
            if (forwarded.data.state) {
              setRoomState(forwarded.data.state);
              syncDiscoveryDoc(
                roomCode,
                forwarded.data.state.status,
                forwarded.data.state.settings.sessionName,
                forwarded.data.state,
                true
              );
            }
            await markTreasureActionProcessed(roomCode, action.id, action.seq, forwarded.data);
            return;
          }
        }
      }

      // Path B: Static host / local authoritative engine -> process action directly & broadcast via LAN + Firestore
      const result = processLocalAction(action.type, action.playerId, action.payload || {});
      await markTreasureActionProcessed(roomCode, action.id, action.seq, result);
    });

    const connectWs = () => {
      if (disposed || expressAvailableRef.current === false) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${proto}//${window.location.host}/ws/treasure-go?room=${encodeURIComponent(
          roomCode
        )}&playerId=${encodeURIComponent(hostId)}&isHost=1`;
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          wsOpenRef.current = true;
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'gift_throw' && msg.throwEvent) {
              lanHub.broadcastGiftThrow(msg.throwEvent);
            } else if (msg.type === 'room_state' && msg.state) {
              setRoomState(msg.state);
              syncDiscoveryDoc(
                roomCode,
                msg.state.status,
                msg.state.settings.sessionName,
                msg.state
              );
              if (Array.isArray(msg.questions) && msg.questions.length > 0) {
                setQuestions(msg.questions);
              }
              if (msg.report) {
                setActiveReport(msg.report);
              }
            }
          } catch {}
        };

        ws.onclose = () => {
          wsOpenRef.current = false;
          if (!disposed && expressAvailableRef.current !== false) {
            reconnectTimer = window.setTimeout(connectWs, 800);
          }
        };
      } catch {}
    };

    if (expressAvailableRef.current !== false) {
      connectWs();
    }

    // Crisp 350ms local lifecycle tick when running in Firestore/Static Host Mode (finalizes steals smoothly!)
    const localTickId = window.setInterval(() => {
      if (disposed || expressAvailableRef.current !== false) return;
      const engine = localEngineRef.current;
      if (!engine || engine.roomCode !== roomCode) return;
      if (engine.status !== 'ACTIVE') return;
      const { changed, endedNow } = engine.tick(Date.now());
      const nextState = engine.getPublicState();
      if (changed) {
        setRoomState(nextState);
        lanHub.broadcastRoomState(nextState);
        if (endedNow) {
          setActiveReport(engine.buildReport());
        }
        void publishTreasureRoomToFirestore(roomCode, nextState, {
          closed: false,
          sessionName: nextState.settings.sessionName,
          hostApiOrigin: '',
          firestoreMode: true,
        });
      } else {
        // Keep local countdown clock smooth without extra Firestore writes
        setRoomState((prev) =>
          prev && prev.remainingSec !== nextState.remainingSec
            ? { ...prev, remainingSec: nextState.remainingSec }
            : prev
        );
      }
    }, 350);

    // Express HTTP fallback poll ONLY when WebSocket is NOT open (eliminates redundant WiFi traffic!)
    const pollId = window.setInterval(async () => {
      if (disposed || expressAvailableRef.current === false || wsOpenRef.current) return;
      const apiRes = await fetchTreasureGoApi(
        roomCode,
        `/api/treasure-go/room/${roomCode}?host=1`,
        undefined,
        2000
      );
      if (apiRes.ok && apiRes.isJson && apiRes.data) {
        if (apiRes.data.exists && apiRes.data.state) {
          setRoomState(apiRes.data.state);
          lanHub.broadcastRoomState(apiRes.data.state);
          if (apiRes.data.report) setActiveReport(apiRes.data.report);
        } else if (!apiRes.data.exists) {
          // Auto-heal: re-register room on server if server restarted while host lobby stayed open
          void bootstrapRoom(roomCode);
        }
      }
    }, 2500);

    return () => {
      disposed = true;
      wsOpenRef.current = false;
      unsubActions();
      lanHub.dispose();
      if (lanHubRef.current === lanHub) {
        lanHubRef.current = null;
      }
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      window.clearInterval(localTickId);
      window.clearInterval(pollId);
      try {
        bc?.close();
      } catch {}
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
    };
  }, [roomCode, hostId, hostViewPhase, bootstrapRoom, getOrCreateLocalEngine, syncDiscoveryDoc]);

  useEffect(() => {
    if (!roomState) return;
    if (
      hostViewPhase === 'LOBBY' &&
      (roomState.status === 'ACTIVE' || roomState.status === 'PAUSED' || roomState.status === 'ENDED')
    ) {
      setHostViewPhase('LIVE');
    }
  }, [hostViewPhase, roomState]);

  const pushRoomUpdate = useCallback(
    async (payload: {
      settings?: Partial<TreasureSessionSettings>;
      questions?: TreasureQuestion[];
      treasures?: TreasureNode[];
      regenerateTreasures?: boolean;
    }) => {
      if (expressAvailableRef.current !== false) {
        const apiRes = await fetchTreasureGoApi(
          roomCode,
          `/api/treasure-go/room/${roomCode}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              hostId,
              ...payload,
            }),
          },
          4000
        );
        if (apiRes.ok && apiRes.isJson && apiRes.data?.state) {
          expressAvailableRef.current = true;
          const data = apiRes.data;
          setRoomState(data.state);
          setSettings(data.state.settings);
          syncDiscoveryDoc(roomCode, data.state.status, data.state.settings.sessionName, data.state);
          if (Array.isArray(data.questions) && data.questions.length > 0) {
            setQuestions(data.questions);
          }
          return;
        }
      }

      expressAvailableRef.current = false;
      const engine = getOrCreateLocalEngine(roomCode);
      const nextState = engine.initOrUpdate({ hostId, ...payload });
      setRoomState(nextState);
      setSettings(nextState.settings);
      syncDiscoveryDoc(roomCode, nextState.status, nextState.settings.sessionName, nextState);
    },
    [getOrCreateLocalEngine, hostId, roomCode, syncDiscoveryDoc]
  );

  const sendHostControl = useCallback(
    async (
      action:
        | 'start'
        | 'pause'
        | 'resume'
        | 'end'
        | 'reset'
        | 'remove-player'
        | 'auto-balance-teams'
        | 'shuffle-teams'
        | 'trigger-event'
        | 'assign-team',
      extra?: {
        eventType?: TreasureSpecialEventType;
        playerId?: string;
        teamId?: string;
      }
    ) => {
      let nextState: TreasureRoomPublicState | null = null;
      let nextReport: TreasureSessionReport | null = null;

      if (expressAvailableRef.current !== false) {
        const apiRes = await fetchTreasureGoApi(
          roomCode,
          `/api/treasure-go/room/${roomCode}/control`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action,
              ...extra,
            }),
          },
          4000
        );
        if (apiRes.ok && apiRes.isJson && apiRes.data?.state) {
          expressAvailableRef.current = true;
          nextState = apiRes.data.state;
          if (apiRes.data.report) nextReport = apiRes.data.report;
        }
      }

      if (!nextState) {
        expressAvailableRef.current = false;
        const engine = getOrCreateLocalEngine(roomCode);
        if (engine.treasures.size === 0) {
          engine.initOrUpdate({ hostId, settings, questions, regenerateTreasures: true });
        }
        const localRes = engine.performControl(action, extra);
        nextState = {
          ...localRes.state,
          remainingSec: computeLiveRemainingSec(localRes.state),
        };
        if (localRes.report) nextReport = localRes.report;
      }

      if (nextState) {
        setRoomState(nextState);
        syncDiscoveryDoc(roomCode, nextState.status, nextState.settings.sessionName, nextState, true);
        if (action === 'start') {
          treasureAudio.playChestOpen('golden');
          setHostViewPhase('LIVE');
          if (!isMuted && musicEnabled) {
            window.setTimeout(() => timerMusicRef.current?.play(), 80);
          }
          showToast('Gift Hunt started for all connected students.');
        } else if (action === 'pause') {
          timerMusicRef.current?.pause();
          showToast('Game paused on all student screens.');
        } else if (action === 'resume') {
          treasureAudio.playTreasureDetected();
          if (!isMuted && musicEnabled) {
            timerMusicRef.current?.play();
          }
          showToast('Game resumed.');
        } else if (action === 'end') {
          timerMusicRef.current?.stop();
          treasureAudio.playVictoryFanfare();
          setActiveTab('reports');
          showToast('Session completed. Final report generated.');
        } else if (action === 'auto-balance-teams' || action === 'shuffle-teams') {
          showToast('Explorers shuffled across active teams.');
        } else if (action === 'remove-player') {
          showToast('Explorer removed from lobby.');
        } else if (action === 'trigger-event') {
          treasureAudio.playBadgeUnlocked();
          showToast('Live classroom bonus event triggered.');
        }
      }
      if (nextReport) {
        setActiveReport(nextReport);
      }
    },
    [getOrCreateLocalEngine, hostId, isMuted, musicEnabled, questions, roomCode, settings, showToast, syncDiscoveryDoc]
  );

  const handleCreateNewSession = useCallback(
    (reuseSettings?: TreasureSessionSettings) => {
      const nextPin = generateSessionPin();
      const baseSettings = reuseSettings ? { ...reuseSettings } : { ...settings };
      timerMusicRef.current?.stop();
      setActiveReport(null);
      setSelectedReportId(null);
      setRoomState(null);
      setSettings(baseSettings);
      setRoomCode(nextPin);
      setActiveTab('control');
      setHostViewPhase('SETUP');
      showToast(`New session PIN ${nextPin} ready.`);
    },
    [settings, showToast]
  );

  const handleCopyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyPin = () => {
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedPin(true);
    window.setTimeout(() => setCopiedPin(false), 2000);
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    treasureAudio.setMuted(next);
    setIsMuted(next);
    if (next) {
      timerMusicRef.current?.pause();
    } else if (musicEnabled && (hostViewPhase === 'LOBBY' || (hostViewPhase === 'LIVE' && roomState?.status === 'ACTIVE'))) {
      timerMusicRef.current?.play();
    }
  };

  const handleToggleMusic = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    try {
      localStorage.setItem('treasure_go_music_enabled', next ? '1' : '0');
    } catch {}
    if (!next) {
      timerMusicRef.current?.pause();
    } else if (!isMuted && (hostViewPhase === 'LOBBY' || (hostViewPhase === 'LIVE' && roomState?.status === 'ACTIVE'))) {
      timerMusicRef.current?.play();
    }
  };

  useEffect(() => {
    if (!roomState?.treasures?.length) return;
    if (!selectedChestId || !roomState.treasures.some((t) => t.id === selectedChestId)) {
      setSelectedChestId(roomState.treasures[0].id);
    }
  }, [roomState?.treasures, selectedChestId]);

  const selectedChest = useMemo(
    () => roomState?.treasures.find((t) => t.id === selectedChestId) || null,
    [roomState?.treasures, selectedChestId]
  );

  const handleUpdateSingleChest = (patch: Partial<TreasureNode>) => {
    if (!roomState || !selectedChest) return;
    const updated = roomState.treasures.map((t) => {
      if (t.id !== selectedChest.id) return t;
      const nextRarity = patch.rarity || t.rarity;
      const rConf = CHEST_RARITY_CONFIG[nextRarity];
      const nextX = patch.x !== undefined ? patch.x : t.x;
      const nextY = patch.y !== undefined ? patch.y : t.y;
      const dx = nextX - 50;
      const dy = 50 - nextY;
      const computedAzimuth =
        patch.azimuthDeg !== undefined
          ? patch.azimuthDeg
          : Math.round(((Math.atan2(dx, dy) * 180) / Math.PI + 360 + settings.roomCalibrationOffsetDeg) % 360);
      const computedDist =
        patch.distanceMeters !== undefined
          ? patch.distanceMeters
          : Number(Math.max(1.2, Math.min(4.2, Math.hypot(dx, dy) / 16)).toFixed(1));

      return {
        ...t,
        ...patch,
        rarity: nextRarity,
        xpReward: rConf.xpReward,
        gemReward: rConf.gemReward,
        rewardGold:
          patch.rewardGold !== undefined
            ? patch.rewardGold
            : patch.rarity
            ? Math.round((rConf.minGold + rConf.maxGold) / 2)
            : t.rewardGold,
        azimuthDeg: computedAzimuth,
        distanceMeters: computedDist,
      };
    });
    pushRoomUpdate({ treasures: updated });
  };

  const handleBlueprintClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placeOnMapClick || !roomState) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(8, Math.min(92, Math.round(((e.clientY - rect.top) / rect.height) * 100)));

    if (selectedChest) {
      handleUpdateSingleChest({ x, y });
      showToast(`Moved "${selectedChest.label}" to (${x}%, ${y}%).`);
    }
  };

  const handleAddManualChest = () => {
    if (!roomState) return;
    const idx = roomState.treasures.length;
    const preset = CLASSROOM_LOCATION_PRESETS[idx % CLASSROOM_LOCATION_PRESETS.length];
    const rConf = CHEST_RARITY_CONFIG.golden;
    const q = questions[idx % Math.max(1, questions.length)] || STARTER_TREASURE_QUESTIONS[0];
    const newId = `chest-custom-${Date.now().toString(36).slice(-4)}`;
    const newNode: TreasureNode = {
      id: newId,
      label: `Custom Spot ${idx + 1}`,
      rarity: 'golden',
      difficulty: q.difficulty,
      rewardGold: Math.round((rConf.minGold + rConf.maxGold) / 2),
      xpReward: rConf.xpReward,
      gemReward: rConf.gemReward,
      x: preset.x,
      y: preset.y,
      azimuthDeg: (preset.azimuthDeg + settings.roomCalibrationOffsetDeg) % 360,
      elevationDeg: 0,
      distanceMeters: 2.2,
      visible: true,
      maxAttempts: settings.maxAttemptsDefault || 2,
      multiTeamCollectible: settings.multiTeamDefault,
      questionId: q.id,
      collectedByPlayerIds: [],
      collectedByTeamIds: [],
      status: 'available',
    };
    const nextList = [...roomState.treasures, newNode];
    setSelectedChestId(newId);
    pushRoomUpdate({ treasures: nextList });
    showToast('Added new custom treasure chest.');
  };

  const handleDeleteSelectedChest = () => {
    if (!roomState || !selectedChest) return;
    if (roomState.treasures.length <= 3) {
      showToast('Keep at least 3 treasure chests in the classroom.');
      return;
    }
    const nextList = roomState.treasures.filter((t) => t.id !== selectedChest.id);
    setSelectedChestId(nextList[0]?.id || null);
    pushRoomUpdate({ treasures: nextList });
    showToast('Removed treasure chest.');
  };

  const filteredQuestions = useMemo(() => {
    const term = questionSearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (categoryFilter !== 'All' && q.category !== categoryFilter) return false;
      if (difficultyFilter !== 'All' && q.difficulty !== difficultyFilter) return false;
      if (!term) return true;
      return (
        q.prompt.toLowerCase().includes(term) ||
        q.correctAnswer.toLowerCase().includes(term) ||
        q.category.toLowerCase().includes(term)
      );
    });
  }, [questions, questionSearch, categoryFilter, difficultyFilter]);

  const handleAddQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = newQPrompt.trim();
    if (!cleanPrompt) return;

    let options: string[] | undefined;
    let correctAnswer = newQCorrect.trim();
    let pairs: TreasureVocabPair[] | undefined;
    let words: string[] | undefined;

    if (newQType === 'multiple-choice' || newQType === 'listening' || newQType === 'image-id') {
      const validOpts = newQOptions.map((o) => o.trim()).filter(Boolean);
      options = validOpts.length >= 2 ? validOpts : ['Option A', 'Option B', 'Option C', 'Option D'];
      if (!correctAnswer || !options.includes(correctAnswer)) {
        correctAnswer = options[0];
      }
    } else if (newQType === 'true-false') {
      options = ['True', 'False'];
      correctAnswer = correctAnswer.toLowerCase() === 'false' ? 'False' : 'True';
    } else if (newQType === 'vocab-match') {
      const parsedPairs: TreasureVocabPair[] = newQPairsText
        .split('\n')
        .map((line) => {
          const [term, definition] = line.split('|').map((s) => (s || '').trim());
          return term && definition ? { term, definition } : null;
        })
        .filter((item): item is TreasureVocabPair => Boolean(item));
      pairs =
        parsedPairs.length >= 2
          ? parsedPairs
          : [
              { term: 'Compass', definition: 'Navigation tool' },
              { term: 'Emerald', definition: 'Precious green gem' },
            ];
      correctAnswer = pairs.map((p) => `${p.term}:${p.definition}`).join('|');
    } else if (newQType === 'sentence-order') {
      if (!correctAnswer) correctAnswer = cleanPrompt;
      words = correctAnswer
        .split(/\s+/)
        .filter(Boolean)
        .sort(() => Math.random() - 0.5);
    }

    if (!correctAnswer) return;

    const created: TreasureQuestion = {
      id: `tg-custom-${Date.now().toString(36)}`,
      category: newQCategory,
      difficulty: newQDifficulty,
      type: newQType,
      prompt: cleanPrompt,
      options,
      correctAnswer,
      acceptedAnswers: [correctAnswer],
      pairs,
      words,
      incorrectSentence: newQType === 'grammar-fix' ? newQIncorrectSentence.trim() || undefined : undefined,
      audioText: newQType === 'listening' ? newQAudioText.trim() || cleanPrompt : undefined,
      imageKey: newQType === 'image-id' ? newQImageKey : undefined,
      explanation: newQExplanation.trim() || `Correct answer: ${correctAnswer}`,
      rewardGold: Math.max(10, Math.min(500, Number(newQGold) || 50)),
    };

    const nextQuestions = [created, ...questions];
    orderedQuestionsRef.current = nextQuestions;
    setQuestions(nextQuestions);
    pushRoomUpdate({ questions: nextQuestions, regenerateTreasures: roomState?.status === 'LOBBY' });
    setNewQPrompt('');
    setNewQOptions(['', '', '', '']);
    setNewQCorrect('');
    setNewQExplanation('');
    setShowAddQuestionModal(false);
    showToast('Question added to bank and synced.');
  };

  const handleDeleteQuestion = (id: string) => {
    if (questions.length <= 1) {
      showToast('Keep at least 1 question in the active bank.');
      return;
    }
    const next = questions.filter((q) => q.id !== id);
    orderedQuestionsRef.current = next;
    setQuestions(next);
    pushRoomUpdate({ questions: next, regenerateTreasures: roomState?.status === 'LOBBY' });
  };

  const handleRandomizeQuestions = () => {
    const shuffled = [...questions].sort(() => Math.random() - 0.5);
    orderedQuestionsRef.current = shuffled;
    setQuestions(shuffled);
    pushRoomUpdate({ questions: shuffled, regenerateTreasures: roomState?.status === 'LOBBY' });
    showToast('Question order randomized.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      let imported: TreasureQuestion[] = [];

      if (file.name.toLowerCase().endsWith('.json')) {
        try {
          const parsed = JSON.parse(content);
          const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : [];
          imported = adaptStudioQuestionsToTreasureGo({ questions: arr });
        } catch {
          showToast('Invalid JSON file format.');
          return;
        }
      } else {
        const csv = Papa.parse<Record<string, string>>(content, {
          header: true,
          skipEmptyLines: true,
        });
        csv.data.forEach((row, idx) => {
          const prompt = (row.prompt || row.question || row.Prompt || row.Question || '').trim();
          const correct = (row.correctAnswer || row.answer || row.Answer || '').trim();
          if (!prompt || !correct) return;
          const rawOpts = (row.options || row.Options || '')
            .split(/[;|]/)
            .map((s) => s.trim())
            .filter(Boolean);
          const catRaw = (row.category || row.Category || 'General Knowledge').trim() as TreasureQuestionCategory;
          const category = ALL_CATEGORIES.includes(catRaw) ? catRaw : 'General Knowledge';
          const diffRaw = (row.difficulty || row.Difficulty || 'Medium').trim() as TreasureQuestionDifficulty;
          const difficulty = ALL_DIFFICULTIES.includes(diffRaw) ? diffRaw : 'Medium';
          const typeRaw = (row.type || row.Type || (rawOpts.length >= 2 ? 'multiple-choice' : 'short-answer')).trim() as TreasureQuestionType;
          const validType: TreasureQuestionType = Object.keys(QUESTION_TYPE_LABELS).includes(typeRaw)
            ? typeRaw
            : rawOpts.length >= 2
            ? 'multiple-choice'
            : 'short-answer';

          imported.push({
            id: `csv-${Date.now().toString(36)}-${idx}`,
            category,
            difficulty,
            type: validType,
            prompt,
            options: rawOpts.length >= 2 ? rawOpts : undefined,
            correctAnswer: correct,
            acceptedAnswers: [correct],
            explanation: (row.explanation || row.Explanation || `Correct answer: ${correct}`).trim(),
            rewardGold: Math.max(15, Number(row.rewardGold || row.gold || 50) || 50),
          });
        });
      }

      if (imported.length === 0) {
        showToast('No valid questions found. Expected prompt & correctAnswer columns.');
        return;
      }

      const merged = [...imported, ...questions];
      orderedQuestionsRef.current = merged;
      setQuestions(merged);
      pushRoomUpdate({ questions: merged, regenerateTreasures: roomState?.status === 'LOBBY' });
      showToast(`Imported ${imported.length} questions.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveQuestionSet = () => {
    const cleanName = setNameInput.trim() || `${settings.sessionName} Set`;
    const setId = `qset-${Date.now().toString(36)}`;
    const record: SavedQuestionSet = {
      id: setId,
      name: cleanName,
      updatedAt: Date.now(),
      questions,
    };
    const next = [record, ...savedSets.filter((s) => s.name !== cleanName)].slice(0, 20);
    setSavedSets(next);
    setSetNameInput('');
    try {
      localStorage.setItem('treasure_go_saved_question_sets_v1', JSON.stringify(next));
    } catch {}

    const uid = auth.currentUser?.uid;
    if (uid) {
      safeFirestoreWrite(async () => {
        await setDoc(doc(db, 'users', uid, 'treasureGoQuestionSets', setId), record, { merge: true });
      }).catch(() => {});
    }
    showToast(`Saved question set "${cleanName}".`);
  };

  const handleLoadQuestionSet = (setItem: SavedQuestionSet) => {
    orderedQuestionsRef.current = setItem.questions;
    setQuestions(setItem.questions);
    setActiveDeckTitle(setItem.name);
    setDeckSource('custom-setup');
    pushRoomUpdate({
      questions: setItem.questions,
      regenerateTreasures: roomState?.status === 'LOBBY',
    });
    showToast(`Loaded "${setItem.name}" (${setItem.questions.length} questions).`);
  };

  const inspectedReport = useMemo<TreasureSessionReport | null>(() => {
    if (selectedReportId) {
      return historyReports.find((r) => r.sessionId === selectedReportId) || activeReport;
    }
    return activeReport || historyReports[0] || null;
  }, [selectedReportId, historyReports, activeReport]);

  const handleExportReportCsv = (report: TreasureSessionReport) => {
    const rows = [
      [
        'Session Name',
        'Room PIN',
        'Game Mode',
        'Student Name',
        'Team',
        'Gold Earned',
        'Gems',
        'XP',
        'Treasures Opened',
        'Correct Answers',
        'Incorrect Answers',
        'Accuracy (%)',
        'Badges Earned',
      ],
      ...report.players.map((p) => [
        report.sessionName,
        report.roomCode,
        report.mode,
        p.displayName,
        p.teamName,
        String(p.gold),
        String(p.gems),
        String(p.xp),
        String(p.treasuresCollected),
        String(p.correctAnswers),
        String(p.incorrectAnswers),
        String(p.accuracyPct),
        p.badges.join('; '),
      ]),
    ];

    const csvContent = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TreasureGo_${report.roomCode}_${new Date(report.completedAt)
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const currentStatus = roomState?.status || 'LOBBY';
  const allPlayers = useMemo(
    () => (roomState?.players || []).filter((p) => !p.isBot),
    [roomState?.players]
  );
  const connectedPlayers = useMemo(
    () => allPlayers.filter((p) => p.connected),
    [allPlayers]
  );
  const teams = roomState?.teams || [];
  const maxTeamGold = useMemo(
    () => Math.max(100, ...teams.map((t) => t.totalGold)),
    [teams]
  );

  const displayHostDomain =
    typeof window !== 'undefined' ? window.location.host : 'treasurego.app';
  const durationMinutes = Math.max(2, Math.min(60, Math.round((settings.durationSec || 360) / 60)));
  const huntMode = 'gift-hunt' as const;
  const isGiftHunt = true;
  const matchFormat = (roomState?.settings.matchFormat || settings.matchFormat) === 'teams' ? 'teams' : 'solo';
  const questionOrder = settings.questionOrder === 'ordered' ? 'ordered' : 'random';
  const durationPaceLabel =
    durationMinutes <= 5
      ? 'Quick Hunt'
      : durationMinutes <= 15
      ? 'Balanced'
      : durationMinutes <= 30
      ? 'Extended'
      : 'Marathon';

  // ============================================================================
  // STAGE 1: LISTENUP-STYLE CLEAN SETUP SCREEN WITH SPRING UI TRANSITIONS
  // ============================================================================
  if (hostViewPhase === 'SETUP') {
    const graphicsLabels: Record<GraphicsQualityPreset, string> = {
      auto: 'Auto',
      low: 'Low',
      medium: 'Balanced',
      high: 'High',
    };
    const currentGraphics = (settings.graphicsQuality || 'auto') as GraphicsQualityPreset;
    const currentMoveMode = (settings.movementSafetyMode || 'indoor-walk') as MovementSafetyMode;

    const triggerHostMorph = () => {
      if (hostLaunchStatus !== 'idle') return;
      setHostLaunchStatus('loading');
      window.setTimeout(() => {
        setHostLaunchStatus('success');
        window.setTimeout(() => {
          setHostLaunchStatus('idle');
          void handleHostNow();
        }, 220);
      }, 160);
    };

    const openQuestionsFromTrigger = (e?: React.MouseEvent<HTMLElement>) => {
      setQuestionsModalOrigin(computeTriggerOrigin(e?.currentTarget || null));
      setShowQuestionsModal(true);
    };

    const openGamesPickerFromTrigger = (e?: React.MouseEvent<HTMLElement>) => {
      setGamesPickerOrigin(computeTriggerOrigin(e?.currentTarget || null));
      openGamesPickerModal();
    };

    const filteredPreviewQuestions = questions.filter((q) => {
      if (showFavoriteQuestionsOnly && !favoriteQuestionIds.includes(q.id)) return false;
      const term = questionsSearch.trim().toLowerCase();
      if (!term) return true;
      return `${q.prompt} ${q.correctAnswer} ${q.category}`.toLowerCase().includes(term);
    });

    return (
      <MotionConfig reducedMotion="user">
      <div
        id="treasure-go-container"
        className="w-full min-h-screen flex-1 flex flex-col items-center justify-between py-3 sm:py-4 px-3 sm:px-6 bg-cover bg-center bg-no-repeat select-none relative overflow-x-hidden"
        style={{ backgroundImage: `url(${treasureGoStageBg})` }}
      >
        {/* Subtle top/bottom ambient scrim so controls stay crisp over sunlit classroom */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-900/15 via-transparent to-amber-950/20" />

        {/* Floating Top Controls Bar (Magnetic Buttons) */}
        <div className="relative z-30 w-full max-w-[1260px] flex items-center justify-between gap-2">
          <MagneticButton
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.22)] border-2 border-white flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
            <span>Back</span>
          </MagneticButton>

          <div className="flex items-center gap-2 shrink-0">
            {onViewChange && (
              <MagneticButton
                type="button"
                onClick={() => setShowModeSwitcherModal(true)}
                className="px-3.5 sm:px-4 py-2 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:brightness-105 text-[#0c2d57] font-black text-xs sm:text-sm border-2 border-white shadow-[0_6px_18px_rgba(180,83,9,0.3)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Switch Game</span>
              </MagneticButton>
            )}

            <MagneticButton
              type="button"
              onClick={openQuestionsFromTrigger}
              className="px-4 py-2 rounded-full bg-gradient-to-b from-[#1e3a8a] to-[#0f1f4b] hover:brightness-110 text-white font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.35)] border-2 border-sky-200/90 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4 text-[#fde047] shrink-0" />
              <span>
                <RollingNumber value={questions.length} /> Questions
              </span>
            </MagneticButton>

            <FullscreenButton
              targetId="treasure-go-container"
              className="!p-2 !rounded-full !bg-white/95 hover:!bg-white !text-[#0f295c] !border-2 !border-white !shadow-[0_6px_18px_rgba(12,45,87,0.22)]"
            />
          </div>
        </div>

        {/* Center Stage: Overlapping 3D TREASURE GO! Logo + Frosted Sky-Blue Glass Panel */}
        <div className="relative z-20 w-full max-w-[770px] xl:max-w-[820px] mx-auto my-auto pt-1 pb-2 flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SPRING}
            className="relative z-30 -mb-8 sm:-mb-10"
          >
            <TreasureGoLogo3D />
          </motion.div>

          <AnimatePresence>
            {statusNotice && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.95 }}
                transition={LISTENUP_SNAPPY}
                className="relative z-30 mb-2 px-4 py-1.5 rounded-full bg-[#0c2d57] text-[#fde047] font-extrabold text-xs sm:text-sm border-2 border-white shadow-lg"
              >
                {statusNotice}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Frosted Sky-Blue Classroom Control Panel */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SOFT}
            className="w-full rounded-[32px] border-[3px] border-white/95 ring-4 ring-sky-300/80 shadow-[0_24px_64px_rgba(12,45,87,0.42),inset_0_2px_12px_rgba(255,255,255,0.88)] bg-gradient-to-b from-[#6ec6ff]/92 via-[#dff3ff]/94 to-[#b6e3ff]/95 backdrop-blur-md px-4 sm:px-6 pt-10 sm:pt-12 pb-5 space-y-3.5"
          >
            {/* 1. Segmented Format Capsule (Solo | Teams) with Tap Pill Glide + Icon Squash */}
            <div className="space-y-2">
              <div className="relative rounded-full p-1 bg-white/95 border-2 border-sky-200 shadow-[inset_0_2px_6px_rgba(14,165,233,0.18)] grid grid-cols-2 gap-1.5">
                {([
                  { id: 'solo', label: 'Solo', icon: User },
                  { id: 'teams', label: 'Teams', icon: Users },
                ] as const).map((item) => {
                  const Icon = item.icon;
                  const isActive = matchFormat === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          matchFormat: item.id,
                          mode: item.id === 'teams' ? 'team-race' : 'classroom-hunt',
                        }))
                      }
                      whileTap={{ scaleX: 1.04, scaleY: 0.94 }}
                      className={`relative z-10 px-3 sm:px-4 py-2 rounded-full font-black text-xs sm:text-base flex items-center justify-center gap-2.5 cursor-pointer transition-colors whitespace-nowrap ${
                        isActive ? 'text-white' : 'text-[#0c2d57] hover:text-[#1e3a8a]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="treasurego-format-pill"
                          transition={LISTENUP_SPRING}
                          className={`absolute inset-0 rounded-full -z-10 ${
                            item.id === 'solo'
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
                            ? item.id === 'solo'
                              ? 'bg-amber-400 text-[#0c2d57] shadow-sm'
                              : 'bg-sky-400 text-[#0c2d57] shadow-sm'
                            : 'bg-sky-100 text-[#0284c7]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </motion.span>
                      <span>{item.label}</span>
                    </motion.button>
                  );
                })}
              </div>

              {/* Inline Teams Count Pill Selector (only when Teams active) */}
              <AnimatePresence initial={false}>
                {matchFormat === 'teams' && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2 flex items-center justify-between gap-2 shadow-sm"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0c2d57]">
                      <Users className="w-4 h-4 text-sky-600" />
                      TEAMS
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[2, 3, 4].map((count) => {
                        const selected = settings.teamCount === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setSettings((prev) => ({ ...prev, teamCount: count }))}
                            className={`relative w-9 h-8 rounded-xl font-black text-xs transition-colors cursor-pointer ${
                              selected ? 'text-white' : 'text-[#0c2d57] hover:bg-sky-50'
                            }`}
                          >
                            {selected && (
                              <motion.span
                                layoutId="treasurego-teamcount-pill"
                                transition={LISTENUP_SPRING}
                                className="absolute inset-0 rounded-xl bg-[#0c2d57] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 2. QUESTION PACKS (3 VelocityTiltCards — zero unnecessary subtext) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-xs font-black uppercase tracking-wider text-[#0c2d57]">
                  QUESTIONS
                </span>
                <motion.button
                  type="button"
                  onClick={openQuestionsFromTrigger}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  transition={LISTENUP_SNAPPY}
                  className="px-3 py-1 rounded-full bg-white/95 hover:bg-white border border-sky-200 text-[#0c2d57] font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 text-sky-600" />
                  <span>
                    Preview (<RollingNumber value={questions.length} />)
                  </span>
                </motion.button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <VelocityTiltCard
                  active={deckSource === 'custom-setup'}
                  onClick={openGameSetupModal}
                  className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer flex items-center gap-3 ${
                    deckSource === 'custom-setup'
                      ? 'bg-gradient-to-r from-[#059669] to-[#047857] text-white border-emerald-200 shadow-[0_8px_20px_rgba(5,150,105,0.34)]'
                      : 'bg-white/95 text-[#0c2d57] border-sky-200/90 hover:border-emerald-400 shadow-sm'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      deckSource === 'custom-setup'
                        ? 'bg-emerald-300 text-[#064e3b]'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    <FileQuestion className="w-4 h-4" />
                  </div>
                  <span className="font-black text-sm leading-tight truncate">Create</span>
                </VelocityTiltCard>

                <VelocityTiltCard
                  active={deckSource === 'my-games' || deckSource === 'loaded-game'}
                  onClick={() => openGamesPickerFromTrigger()}
                  className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer flex items-center gap-3 ${
                    deckSource === 'my-games' || deckSource === 'loaded-game'
                      ? 'bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white border-sky-200 shadow-[0_8px_20px_rgba(37,99,235,0.34)]'
                      : 'bg-white/95 text-[#0c2d57] border-sky-200/90 hover:border-sky-400 shadow-sm'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      deckSource === 'my-games' || deckSource === 'loaded-game'
                        ? 'bg-sky-300 text-[#0c2d57]'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    <Library className="w-4 h-4" />
                  </div>
                  <span className="font-black text-sm leading-tight truncate">
                    My Games{loadedDeckEntries.length > 1 ? ` (${loadedDeckEntries.length})` : ''}
                  </span>
                </VelocityTiltCard>

                <VelocityTiltCard
                  active={deckSource === 'starter'}
                  onClick={handleSelectStarterPack}
                  className={`p-3 rounded-2xl border-2 text-left transition-colors cursor-pointer flex items-center gap-3 ${
                    deckSource === 'starter'
                      ? 'bg-gradient-to-r from-[#d97706] to-[#b45309] text-white border-amber-200 shadow-[0_8px_20px_rgba(217,119,6,0.34)]'
                      : 'bg-white/95 text-[#0c2d57] border-sky-200/90 hover:border-amber-400 shadow-sm'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      deckSource === 'starter'
                        ? 'bg-amber-300 text-[#78350f]'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <span className="font-black text-sm leading-tight truncate">Starter Pack</span>
                </VelocityTiltCard>
              </div>

              {/* Active Loaded Deck Strip */}
              <div className="rounded-2xl bg-white/90 border border-sky-200 px-3.5 py-2 flex flex-col gap-1.5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Gift className="w-4 h-4 text-[#0284c7] shrink-0" />
                    <span className="font-black text-xs sm:text-sm text-[#0c2d57] truncate">
                      {activeDeckTitle}
                    </span>
                    <span className="text-xs font-extrabold text-[#0369a1] shrink-0 tabular-nums">
                      · <RollingNumber value={questions.length} />
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={openGamesPickerFromTrigger}
                      className="px-2.5 py-1 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Merge</span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={openGameSetupModal}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-black inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </motion.button>
                  </div>
                </div>

                {loadedDeckEntries.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-200/80">
                    {loadedDeckEntries.map((entry) => (
                      <span
                        key={entry.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] font-black text-[#0c2d57] max-w-[190px]"
                      >
                        <span className="truncate">{entry.title}</span>
                        <span className="text-[#0369a1] tabular-nums shrink-0">
                          {entry.questions.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveLoadedDeckEntry(entry.id)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                          aria-label={`Remove ${entry.title}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3. TIME & ORDER BAR (Clean slider + SquashToggleButton) */}
            <div className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0c2d57] shrink-0">
                  <Clock className="w-4 h-4 text-sky-600" />
                  TIME
                </span>
                <input
                  type="range"
                  min={2}
                  max={60}
                  value={durationMinutes}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, durationSec: Number(e.target.value) * 60 }))
                  }
                  aria-label="Game duration in minutes"
                  className="flex-1 h-2 rounded-full accent-[#0284c7] cursor-pointer"
                />
                <span className="min-w-[54px] text-right font-black text-xs sm:text-sm text-[#0c2d57] tabular-nums shrink-0">
                  <RollingNumber value={durationMinutes === 60 ? '1 hr' : `${durationMinutes} min`} />
                </span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 sm:pl-3 sm:border-l border-sky-100">
                <SquashToggleButton
                  active={questionOrder === 'random'}
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      questionOrder: questionOrder === 'random' ? 'ordered' : 'random',
                    }))
                  }
                  className={`px-3.5 py-1.5 rounded-full font-black text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    questionOrder === 'random'
                      ? 'bg-[#0284c7] text-white shadow-sm'
                      : 'bg-sky-50 text-[#0c2d57] border border-sky-200 hover:bg-sky-100'
                  }`}
                >
                  {questionOrder === 'random' ? (
                    <Shuffle className="w-3.5 h-3.5" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>{questionOrder === 'random' ? 'Shuffle' : 'Ordered'}</span>
                </SquashToggleButton>
              </div>
            </div>

            {/* 4. MODE & GRAPHICS BAR (Tap Pill Glide + Origin-Aware Menu) */}
            <div className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-[#0c2d57]">
                  MODE
                </span>
                <div className="flex items-center gap-1 bg-sky-50 p-0.5 rounded-full border border-sky-200">
                  {([
                    { id: 'indoor-walk', label: 'Walk' },
                    { id: 'stationary-desk', label: 'Desk 360°' },
                  ] as const).map((m) => {
                    const active = currentMoveMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            movementSafetyMode: m.id as MovementSafetyMode,
                          }))
                        }
                        className={`relative px-3 py-1 rounded-full text-xs font-black cursor-pointer transition-colors whitespace-nowrap ${
                          active ? 'text-white' : 'text-[#0c2d57] hover:text-sky-700'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="treasurego-move-pill"
                            transition={LISTENUP_SPRING}
                            className="absolute inset-0 rounded-full bg-[#0c2d57]"
                          />
                        )}
                        <span className="relative z-10">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative flex items-center gap-2" ref={graphicsMenuRef}>
                <span className="text-xs font-black uppercase tracking-wider text-[#0c2d57]">
                  GRAPHICS
                </span>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setShowGraphicsMenu((prev) => !prev)}
                  className="px-3 py-1.5 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0c2d57] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>{graphicsLabels[currentGraphics]}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showGraphicsMenu ? 'rotate-180' : ''}`}
                  />
                </motion.button>

                <AnimatePresence>
                  {showGraphicsMenu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.72, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.78, y: 4 }}
                      transition={LISTENUP_SNAPPY}
                      style={{ transformOrigin: 'bottom right' }}
                      className="absolute right-0 bottom-full mb-2 w-36 rounded-2xl bg-white border-2 border-sky-200 shadow-xl p-1 z-40"
                    >
                      {(['auto', 'low', 'medium', 'high'] as GraphicsQualityPreset[]).map((preset) => {
                        const active = currentGraphics === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setSettings((prev) => ({ ...prev, graphicsQuality: preset }));
                              setShowGraphicsMenu(false);
                            }}
                            className={`w-full px-3 py-1.5 rounded-xl text-left text-xs font-black flex items-center justify-between cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#0284c7] text-white'
                                : 'text-[#0c2d57] hover:bg-sky-50'
                            }`}
                          >
                            <span>{graphicsLabels[preset]}</span>
                            {active && <Check className="w-3.5 h-3.5" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* 5. PRIMARY CTA (Magnetic + Button-to-Progress Morph) */}
            <div className="flex items-center justify-center pt-1">
              <MorphActionButton
                status={hostLaunchStatus}
                loadingLabel="Starting..."
                successLabel="Ready!"
                onClick={triggerHostMorph}
                idleContent={
                  <>
                    <ArrowRight className="w-5 h-5 stroke-[3]" />
                    <span>Host Now</span>
                  </>
                }
                className="min-w-[230px] sm:min-w-[260px] px-8 py-3 rounded-full bg-gradient-to-b from-[#3b82f6] via-[#1d4ed8] to-[#1e40af] text-white font-black text-base sm:text-lg border-[3px] border-[#fde047] shadow-[0_10px_28px_rgba(29,78,216,0.45),inset_0_2px_4px_rgba(255,255,255,0.4)] cursor-pointer"
              />
            </div>
          </motion.div>
        </div>

        {/* Spacer for balanced vertical framing */}
        <div className="h-1" />

        {/* Questions Preview Modal (Origin-Aware + Search Expand + Liquid Hearts) */}
        <AnimatePresence>
          {showQuestionsModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 bg-[#0c2d57]/70 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowQuestionsModal(false)}
            >
              <motion.div
                initial={{
                  opacity: 0,
                  scale: 0.65,
                  x: questionsModalOrigin.x * 0.45,
                  y: questionsModalOrigin.y * 0.45,
                }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.72,
                  x: questionsModalOrigin.x * 0.35,
                  y: questionsModalOrigin.y * 0.35,
                }}
                transition={LISTENUP_SPRING}
                className="w-full max-w-2xl max-h-[82vh] rounded-[30px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-3.5 bg-gradient-to-r from-[#0284c7] to-[#0369a1] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Trophy className="w-5 h-5 text-[#fde047] shrink-0" />
                    <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                      {activeDeckTitle} (<RollingNumber value={filteredPreviewQuestions.length} />)
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuestionsModal(false);
                        openGameSetupModal();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black cursor-pointer inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowQuestionsModal(false)}
                      className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                      aria-label="Close questions preview"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Search Expand + Favorites Filter */}
                <div className="px-5 py-3 bg-sky-50 border-b border-sky-200 flex items-center justify-between gap-2.5">
                  <ExpandableSearchBar
                    value={questionsSearch}
                    onChange={setQuestionsSearch}
                    placeholder="Search questions..."
                  />
                  <SquashToggleButton
                    active={showFavoriteQuestionsOnly}
                    onClick={() => setShowFavoriteQuestionsOnly((v) => !v)}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      showFavoriteQuestionsOnly
                        ? 'bg-rose-500 border-rose-500 text-white shadow-sm'
                        : 'bg-white border-sky-200 text-[#0c2d57] hover:border-rose-300'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${showFavoriteQuestionsOnly ? 'fill-white' : 'text-rose-500'}`}
                    />
                    <span>Saved</span>
                  </SquashToggleButton>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 bg-sky-50/50">
                  {filteredPreviewQuestions.length === 0 ? (
                    <div className="py-12 text-center text-sm font-bold text-slate-500">
                      No matching questions.
                    </div>
                  ) : (
                    filteredPreviewQuestions.map((q, idx) => (
                      <div
                        key={q.id}
                        className="p-3.5 rounded-2xl bg-white border-2 border-sky-200 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-[#0284c7]">
                            Q{idx + 1} · {q.category}
                          </div>
                          <div className="text-sm font-bold text-[#0c2d57] mt-0.5">{q.prompt}</div>
                          {q.imageUrl && (
                            <img
                              src={q.imageUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="mt-2 h-20 rounded-xl object-cover border border-sky-200"
                            />
                          )}
                          {Array.isArray(q.options) && q.options.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {q.options.map((opt, optIdx) => {
                                const label = opt.split('|||')[0].trim() || `Option ${optIdx + 1}`;
                                const isCorrect =
                                  opt === q.correctAnswer ||
                                  label.toLowerCase() ===
                                    q.correctAnswer.split('|||')[0].trim().toLowerCase();
                                return (
                                  <span
                                    key={optIdx}
                                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                                      isCorrect
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                        : 'bg-slate-50 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {isCorrect ? '✓ ' : ''}
                                    {label}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                          <div className="text-xs font-semibold text-emerald-700 mt-1">
                            Answer: {q.correctAnswer.split('|||')[0].trim() || q.correctAnswer}
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <LiquidHeartButton
                            liked={favoriteQuestionIds.includes(q.id)}
                            onToggle={() => toggleFavoriteQuestion(q.id)}
                            className="w-8 h-8 rounded-full bg-slate-50 hover:bg-rose-50 border border-slate-200"
                            title="Save question"
                          />
                          <span className="text-xs font-black text-amber-700 tabular-nums">
                            +{q.rewardGold}g
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MY GAMES & QUIZZES PICKER MODAL (Origin-Aware + Tap Pill Glide + Search Expand) */}
        <AnimatePresence>
        {showGamesPickerModal && (() => {
          const qTerm = gamesPickerSearch.trim().toLowerCase();
          const filteredGames = availableStudioGames.filter((g) => {
            if (gamesPickerFilter === 'mine' && !g.__isMine) return false;
            if (gamesPickerFilter === 'community' && g.__isMine) return false;
            if (!qTerm) return true;
            const hay = `${g.topic || ''} ${g.title || ''} ${g.name || ''} ${g.className || g.classLevel || ''}`.toLowerCase();
            return hay.includes(qTerm);
          });
          const loadedIdsSet = new Set(loadedDeckEntries.map((e) => e.id));
          const mergedTotalQuestions =
            loadedDeckEntries.length > 0 ? mergeDeckEntries(loadedDeckEntries).length : questions.length;

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 bg-[#0c2d57]/70 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowGamesPickerModal(false)}
            >
              <motion.div
                initial={{
                  opacity: 0,
                  scale: 0.68,
                  x: gamesPickerOrigin.x * 0.4,
                  y: gamesPickerOrigin.y * 0.4,
                }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, scale: 0.74 }}
                transition={LISTENUP_SPRING}
                className="w-full max-w-3xl max-h-[86vh] rounded-[30px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 bg-gradient-to-r from-[#0284c7] to-[#1d4ed8] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Library className="w-5 h-5 text-[#fde047]" />
                    <h2 className="text-lg font-black tracking-tight">My Games</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGamesPickerModal(false)}
                    className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                    aria-label="Close games picker"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Filter (Tap Pill Glide) + Expandable Search + Merge All Visible */}
                <div className="px-5 py-3 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-sky-200">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'mine', label: 'Mine' },
                      { id: 'community', label: 'Community' },
                    ] as const).map((tab) => {
                      const active = gamesPickerFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setGamesPickerFilter(tab.id)}
                          className={`relative px-3 py-1.5 rounded-lg text-xs font-black transition-colors cursor-pointer whitespace-nowrap ${
                            active ? 'text-white' : 'text-[#0c2d57] hover:text-sky-700'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="treasurego-picker-tab"
                              transition={LISTENUP_SPRING}
                              className="absolute inset-0 rounded-lg bg-[#0284c7] shadow-xs"
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <ExpandableSearchBar
                    value={gamesPickerSearch}
                    onChange={setGamesPickerSearch}
                    placeholder="Search saved games..."
                  />
                  {filteredGames.length > 0 && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => handleMergeAllVisibleGames(filteredGames)}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Merge All ({filteredGames.length})</span>
                    </motion.button>
                  )}
                </div>

                {/* Currently Loaded / Merged Strip */}
                {loadedDeckEntries.length > 0 && (
                  <div className="px-5 py-2.5 bg-[#0c2d57]/5 border-b border-sky-200 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-black text-[#0c2d57]">
                      <span className="tabular-nums">
                        Loaded ({loadedDeckEntries.length} · <RollingNumber value={mergedTotalQuestions} /> Q)
                      </span>
                      <HoldToConfirmButton
                        onConfirm={handleClearLoadedGames}
                        hintText="Hold to clear"
                        title="Hold to clear all loaded games"
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-black cursor-pointer"
                      >
                        <span>Clear All</span>
                      </HoldToConfirmButton>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                      {loadedDeckEntries.map((entry) => (
                        <span
                          key={entry.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0c2d57] text-white text-[11px] font-bold max-w-[210px]"
                        >
                          <span className="truncate">{entry.title}</span>
                          <span className="text-amber-300 tabular-nums shrink-0">
                            {entry.questions.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveLoadedDeckEntry(entry.id)}
                            className="text-sky-200 hover:text-rose-300 cursor-pointer shrink-0"
                            aria-label={`Remove ${entry.title}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-5 bg-sky-50/40">
                  {loadingStudioGames ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#0369a1]">
                      <Loader2 className="w-8 h-8 animate-spin" />
                      <span className="text-sm font-bold">Loading your games...</span>
                    </div>
                  ) : filteredGames.length === 0 ? (
                    <div className="py-10 text-center space-y-3">
                      <p className="text-sm font-bold text-slate-600">
                        No saved games found for this filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowGamesPickerModal(false);
                          openGameSetupModal();
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create a Game Now</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredGames.map((g) => {
                        const title = String(g.topic || g.title || g.name || 'Untitled Game');
                        const isSelected = loadedIdsSet.has(String(g.id));
                        return (
                          <div
                            key={g.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleToggleStudioGame(g)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleToggleStudioGame(g);
                              }
                            }}
                            className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center justify-between gap-2.5 ${
                              isSelected
                                ? 'bg-[#0c2d57] text-white border-amber-300 shadow-md'
                                : 'bg-white hover:bg-sky-50 text-[#0c2d57] border-sky-200 hover:border-[#0284c7]'
                            }`}
                          >
                            <div
                              className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                                isSelected
                                  ? 'bg-amber-300 border-amber-300 text-slate-950'
                                  : 'bg-sky-50 border-sky-300 text-transparent'
                              }`}
                            >
                              <Check className="w-4 h-4 stroke-[3.2]" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-black text-sm truncate">{title}</div>
                              <div
                                className={`text-xs font-semibold mt-0.5 flex items-center gap-1.5 ${
                                  isSelected ? 'text-sky-200' : 'text-slate-500'
                                }`}
                              >
                                <span className="tabular-nums">{g.__adaptedCount || 0} questions</span>
                                <span>·</span>
                                <span>{g.__isMine ? 'My Game' : 'Community'}</span>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap ${
                                  isSelected
                                    ? 'bg-amber-300 text-slate-950'
                                    : 'bg-[#0284c7] text-white'
                                }`}
                              >
                                {isSelected ? 'Loaded' : '+ Merge'}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUseSingleStudioGame(g);
                                }}
                                className={`text-[10px] font-extrabold underline cursor-pointer ${
                                  isSelected
                                    ? 'text-sky-200 hover:text-white'
                                    : 'text-[#0369a1] hover:text-[#0c2d57]'
                                }`}
                              >
                                Only this
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Footer: Auto-load toggle + Save Merged + Done */}
                <div className="px-5 py-3.5 bg-white border-t border-sky-200 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-extrabold text-[#0c2d57]">
                    <input
                      type="checkbox"
                      checked={autoLoadEnabled}
                      onChange={handleToggleAutoLoad}
                      className="w-4 h-4 rounded accent-[#0284c7] cursor-pointer"
                    />
                    <span>Auto-load next time</span>
                  </label>

                  <div className="flex items-center gap-2">
                    {loadedDeckEntries.length >= 2 && (
                      <button
                        type="button"
                        disabled={savingMergedToMyGames}
                        onClick={handleSaveMergedToMyGames}
                        className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{savingMergedToMyGames ? 'Saving...' : 'Save Merged'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowGamesPickerModal(false)}
                      className="px-5 py-2 rounded-xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white text-xs sm:text-sm font-black shadow-[0_3px_0_#0369a1] cursor-pointer whitespace-nowrap"
                    >
                      Done · {mergedTotalQuestions} Questions
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
        </AnimatePresence>

        {/* GAME SETUP / QUESTION BUILDER MODAL */}
        <AnimatePresence>
        {showGameSetupModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-[#0c2d57]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
            onClick={() => setShowGameSetupModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={LISTENUP_SPRING}
              className="w-full max-w-3xl max-h-[88vh] rounded-[30px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0284c7] to-[#0369a1] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <FileQuestion className="w-5 h-5 text-[#fde047]" />
                  <h2 className="text-lg font-black tracking-tight">Game Setup</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGameSetupModal(false)}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                  aria-label="Close game setup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-5 sm:px-6 py-3.5 bg-sky-50 border-b border-sky-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-[#0369a1] mb-1">
                    Game Title / Topic
                  </label>
                  <input
                    type="text"
                    value={draftGameTitle}
                    onChange={(e) => setDraftGameTitle(e.target.value)}
                    placeholder="e.g. Unit 4 Vocabulary Review"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border-2 border-sky-200 focus:border-[#0284c7] focus:outline-none text-sm font-black text-[#0c2d57]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-[#0369a1] mb-1">
                    Class Level
                  </label>
                  <input
                    type="text"
                    value={draftClassLevel}
                    onChange={(e) => setDraftClassLevel(e.target.value)}
                    placeholder="e.g. Grade 4"
                    className="w-full px-3.5 py-2 rounded-xl bg-white border-2 border-sky-200 focus:border-[#0284c7] focus:outline-none text-sm font-bold text-[#0c2d57]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-sky-50/40">
                {setupBuilderError && (
                  <div className="p-3 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-700 text-xs font-extrabold">
                    {setupBuilderError}
                  </div>
                )}
                {setupSaveToast && (
                  <div className="p-3 rounded-xl bg-emerald-50 border-2 border-emerald-300 text-emerald-800 text-xs font-extrabold">
                    {setupSaveToast}
                  </div>
                )}

                {draftQuestions.map((dq, qIdx) => (
                  <div
                    key={dq.id}
                    className="p-4 rounded-2xl bg-white border-2 border-sky-200 shadow-xs space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-[#0284c7]">
                        Question {qIdx + 1}
                      </span>
                      {draftQuestions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                          }
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete question"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      value={dq.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIdx ? { ...item, prompt: val } : item))
                        );
                      }}
                      placeholder="Type the question..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-sky-50/60 border-2 border-sky-200 focus:border-[#0284c7] focus:bg-white focus:outline-none text-sm font-bold text-[#0c2d57]"
                    />

                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />
                      <input
                        type="url"
                        value={dq.imageUrl}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx ? { ...item, imageUrl: val } : item
                            )
                          );
                        }}
                        placeholder="Optional image URL..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-sky-200 focus:border-[#0284c7] focus:outline-none text-xs font-semibold text-slate-700"
                      />
                      {dq.imageUrl.trim() && (
                        <img
                          src={dq.imageUrl.trim()}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover border border-sky-200 shrink-0"
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {dq.options.map((optVal, optIdx) => {
                        const isCorrect = dq.correctIndex === optIdx;
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center gap-2 p-2 rounded-xl border-2 transition ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-400'
                                : 'bg-slate-50/80 border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setDraftQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx ? { ...item, correctIndex: optIdx } : item
                                  )
                                )
                              }
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border-2 cursor-pointer transition ${
                                isCorrect
                                  ? 'bg-emerald-600 border-emerald-700 text-white'
                                  : 'bg-white border-slate-300 text-slate-400 hover:border-emerald-400'
                              }`}
                              title="Mark as correct answer"
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                            </button>
                            <input
                              type="text"
                              value={optVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDraftQuestions((prev) =>
                                  prev.map((item, idx) => {
                                    if (idx !== qIdx) return item;
                                    const nextOpts = [...item.options] as [
                                      string,
                                      string,
                                      string,
                                      string
                                    ];
                                    nextOpts[optIdx] = val;
                                    return { ...item, options: nextOpts };
                                  })
                                );
                              }}
                              placeholder={`Choice ${String.fromCharCode(65 + optIdx)}${
                                optIdx < 2 ? ' (required)' : ' (optional)'
                              }`}
                              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-bold text-[#0c2d57] focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setDraftQuestions((prev) => [
                      ...prev,
                      {
                        id: `tg_draft_${Date.now()}_${prev.length + 1}`,
                        prompt: '',
                        imageUrl: '',
                        options: ['', '', '', ''],
                        correctIndex: 0,
                      },
                    ])
                  }
                  className="w-full py-3 rounded-2xl border-2 border-dashed border-sky-400 bg-white/80 hover:bg-sky-50 text-[#0284c7] font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>Add Question</span>
                </button>
              </div>

              <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-sky-200 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveSetupToMyGames}
                  disabled={savingToMyGames}
                  className="px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  {savingToMyGames ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{savingToMyGames ? 'Saving...' : 'Save to My Games'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleApplySetupQuestions}
                  className="px-5 py-2.5 rounded-2xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:brightness-105 text-white font-black text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer shadow-[0_4px_0_#047857]"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Use in TreasureGo</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>

        {/* CONNECTED GAMES MODE SWITCHER MODAL */}
        {onViewChange && (
          <GameModeModal
            isOpen={showModeSwitcherModal}
            gameData={{
              id: activeSavedGameRef?.id,
              name: activeDeckTitle,
              title: activeDeckTitle,
              topic: activeDeckTitle,
              className: activeSavedGameRef?.className || activeSavedGameRef?.classLevel || '',
              classLevel: activeSavedGameRef?.classLevel || activeSavedGameRef?.className || '',
              gameType: 'treasure-go',
              originalGameType: 'treasure-go',
              customQuestions: treasureQuestionsToStudioQuestions(orderedQuestionsRef.current),
              questions: treasureQuestionsToStudioQuestions(orderedQuestionsRef.current),
            }}
            onClose={() => setShowModeSwitcherModal(false)}
            onSelectMode={(mode, adaptedData) => {
              setShowModeSwitcherModal(false);
              onViewChange(mode as ViewState, adaptedData);
            }}
          />
        )}
      </div>
      </MotionConfig>
    );
  }

  // ============================================================================
  // STAGE 2: HAMSTER MULTIPLAYER STYLE QR & GAME ID LOBBY (ZERO BOTS)
  // ============================================================================
  if (hostViewPhase === 'LOBBY') {
    const activeLobbyTeams = (
      teams.length > 0
        ? teams
        : DEFAULT_TREASURE_TEAMS.map((t) => ({
            ...t,
            totalGold: 0,
            totalGems: 0,
            totalXp: 0,
            treasuresCollected: 0,
            memberCount: 0,
          }))
    ).slice(0, settings.teamCount || 2);

    const lobbyTitle = (activeDeckTitle || settings.sessionName || initialGame?.title || 'TREASURE GO').toUpperCase();

    return (
      <div
        id="treasure-go-container"
        className="w-full min-h-screen flex-1 flex flex-col select-none relative"
      >
        <TimerMusicPlayer
          ref={timerMusicRef}
          shouldPlay={isGiftHunt && !isMuted && musicEnabled}
          soundEnabled={!isMuted && musicEnabled}
          soundVolume={0.48}
        />
        <GameBackground>
          {/* Top Glossy Blue Join Header Bar */}
          <div className="relative z-30 w-[96%] max-w-[1280px] mx-auto mt-3 rounded-[28px] bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] border-[4px] border-white shadow-[0_8px_0_#0c2d57,0_16px_32px_rgba(12,45,87,0.3)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-white">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setShowLargeQR(true)}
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
                  <span className="underline font-black decoration-amber-300 decoration-2 break-all">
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
              title="Click to copy Game ID"
              className="px-5 py-1.5 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white text-4xl sm:text-6xl md:text-7xl font-black tracking-wider text-[#fde047] tabular-nums shadow-[0_5px_0_rgba(12,45,87,0.45)] cursor-pointer hover:brightness-110 transition"
            >
              {roomCode}
            </button>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleCopyJoinLink}
                className="px-4 py-2.5 rounded-2xl bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:brightness-105 text-[#0c2d57] font-black text-xs sm:text-sm border-2 border-white shadow-[0_4px_0_#0369a1] flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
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

              <FullscreenButton
                targetId="treasure-go-container"
                className="!p-2.5 !rounded-2xl !bg-[#0c2d57]/60 hover:!bg-[#0c2d57]/80 !text-white !border-2 !border-white/50 !shadow-none cursor-pointer"
              />

              <button
                type="button"
                onClick={handleToggleMusic}
                className={`p-2.5 rounded-2xl border-2 text-white cursor-pointer transition ${
                  musicEnabled && !isMuted
                    ? 'bg-emerald-500/80 hover:bg-emerald-500 border-white/80'
                    : 'bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-white/50 opacity-75'
                }`}
                title={musicEnabled ? 'Mute Music' : 'Play Music'}
                aria-label={musicEnabled ? 'Mute Music' : 'Play Music'}
              >
                <Music className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                className="p-2.5 rounded-2xl bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-2 border-white/50 text-white cursor-pointer"
                title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
              >
                {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={() => setHostViewPhase('SETUP')}
                className="p-2.5 rounded-2xl bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-2 border-white/50 text-white cursor-pointer"
                title="TreasureGo Settings"
              >
                <Settings className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  fetch(`/api/treasure-go/room/${roomCode}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ hostId, closeRoom: true }),
                  }).catch(() => {});
                  syncDiscoveryDoc(roomCode, 'CLOSED', settings.sessionName);
                  onExit();
                }}
                className="p-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 border-2 border-white text-white cursor-pointer shadow"
                title="Close Room"
              >
                <X className="w-5 h-5 stroke-[2.8]" />
              </button>
            </div>
          </div>

          {/* Main Frosted Light-Blue Lobby Panel */}
          <div className="relative z-20 w-[96%] max-w-[1280px] mx-auto my-4 flex-1 flex flex-col">
            <div
              className="w-full flex-1 rounded-[36px] p-5 sm:p-7 border-[6px] border-white ring-4 ring-[#6bc2ff]/85 shadow-[0_24px_60px_rgba(7,48,94,0.42),0_10px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)] flex flex-col justify-between gap-4"
              style={{
                background:
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)',
              }}
            >
              {/* Action & Title Row (Strictly NO Bot Buttons) */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white text-white text-2xl sm:text-3xl font-black tabular-nums shadow-[0_4px_0_rgba(12,45,87,0.3)]">
                    <span>{allPlayers.length}</span>
                    <Users className="w-6 h-6 sm:w-7 sm:h-7 text-[#38bdf8]" />
                  </div>

                  {matchFormat === 'teams' && allPlayers.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => sendHostControl('shuffle-teams')}
                      className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-b from-[#ffd166] via-[#ff8c42] to-[#e04819] text-white border-[3px] border-[#451a03] font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition shadow-[0_4px_0_#451a03] whitespace-nowrap"
                    >
                      <Shuffle className="w-4 h-4" />
                      <span>Shuffle Teams</span>
                    </button>
                  )}

                  {copiedPin && (
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-100 border-2 border-emerald-400 text-emerald-800 text-xs font-black">
                      Game ID Copied!
                    </span>
                  )}

                  {statusNotice && !copiedPin && (
                    <span className="px-3 py-1.5 rounded-xl bg-white/90 border-2 border-[#38bdf8] text-[#0c2d57] text-xs font-extrabold">
                      {statusNotice}
                    </span>
                  )}
                </div>

                <div className="text-center">
                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#0c2d57] uppercase drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                    {lobbyTitle}
                  </h1>
                  <div className="text-xs font-extrabold uppercase tracking-widest text-[#0369a1]">
                    {isGiftHunt
                      ? matchFormat === 'solo'
                        ? `Solo Gift Hunt • ${durationMinutes}:00 • ${questions.length} Questions`
                        : `Team Gift Hunt (${activeLobbyTeams.length} Teams) • ${durationMinutes}:00 • ${questions.length} Questions`
                      : matchFormat === 'solo'
                      ? `Solo Treasure Hunt • ${durationMinutes}:00 • ${questions.length} Questions`
                      : `Team Treasure Race (${activeLobbyTeams.length} Teams) • ${durationMinutes}:00 • ${questions.length} Questions`}
                  </div>
                </div>

                <BaamboozleBlueButton
                  onClick={() => {
                    if (allPlayers.length === 0) {
                      showToast('Wait for at least 1 explorer to scan the QR or enter the Game ID.');
                      return;
                    }
                    sendHostControl('start');
                  }}
                  className={`min-w-[200px] ${
                    allPlayers.length === 0 ? 'opacity-75' : ''
                  }`}
                >
                  {allPlayers.length === 0 ? (
                    <span className="text-base sm:text-lg font-black text-white drop-shadow-[0_2px_0_#035388]">
                      Waiting for Players
                    </span>
                  ) : (
                    <>
                      <Play className="w-6 h-6 text-white fill-white drop-shadow-[0_2px_0_#035388]" />
                      <span className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                        Start Hunting
                      </span>
                    </>
                  )}
                </BaamboozleBlueButton>
              </div>

              {/* Joined Explorers Grid / Teams Organizer */}
              <div className="flex-1 overflow-y-auto py-2">
                {allPlayers.length === 0 ? (
                  <div className="h-56 sm:h-64 flex flex-col items-center justify-center text-center bg-white/75 rounded-3xl border-[3px] border-dashed border-[#38bdf8] p-6">
                    <QrCode className="w-12 h-12 text-[#0284c7] mb-2" />
                    <div className="text-xl sm:text-2xl font-black text-[#0c2d57]">
                      Waiting for Explorers to Join...
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-[#0369a1] mt-1">
                      Scan the QR code, share the join link, or enter Game ID{' '}
                      <span className="font-black text-[#0c2d57] tabular-nums">{roomCode}</span>{' '}
                      above!
                    </p>
                  </div>
                ) : matchFormat === 'solo' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                    {allPlayers.map((p) => {
                      const avatarMeta =
                        EXPLORER_AVATARS.find((a) => a.id === p.avatarId) || EXPLORER_AVATARS[0];
                      return (
                        <div
                          key={p.id}
                          className="group relative bg-white text-[#0c2d57] rounded-3xl p-4 shadow-[0_6px_0_#38bdf8] border-[3px] border-[#7dd3fc] flex flex-col items-center text-center"
                        >
                          <button
                            type="button"
                            onClick={() => sendHostControl('remove-player', { playerId: p.id })}
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center opacity-90 hover:opacity-100 transition cursor-pointer"
                            title="Remove explorer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <div
                            className="w-16 h-16 rounded-full border-[3px] border-white shadow-md flex items-center justify-center text-3xl"
                            style={{ backgroundColor: `${avatarMeta.accentHex}26` }}
                          >
                            {avatarMeta.emoji}
                          </div>

                          <div className="font-black text-sm sm:text-base text-[#0c2d57] truncate w-full mt-2">
                            {p.displayName}
                          </div>
                          <div className="text-[11px] font-bold text-[#0369a1] uppercase tracking-wide mt-0.5">
                            Ready to Hunt
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-1 ${
                      activeLobbyTeams.length === 2
                        ? 'md:grid-cols-2'
                        : activeLobbyTeams.length === 3
                        ? 'md:grid-cols-3'
                        : 'md:grid-cols-2 lg:grid-cols-4'
                    } gap-4`}
                  >
                    {activeLobbyTeams.map((team) => {
                      const members = allPlayers.filter((p) => p.teamId === team.id);
                      return (
                        <div
                          key={team.id}
                          className="rounded-3xl bg-white/85 border-[3px] border-white shadow-[0_8px_18px_rgba(12,45,87,0.14)] overflow-hidden flex flex-col"
                        >
                          <div
                            className="px-4 py-3 flex items-center justify-between text-white"
                            style={{ backgroundColor: team.color }}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xl shrink-0">{team.emblem}</span>
                              <span className="font-black text-sm sm:text-base truncate">
                                {team.name}
                              </span>
                            </div>
                            <span className="px-2.5 py-0.5 rounded-full bg-black/25 text-xs font-black tabular-nums shrink-0">
                              {members.length}
                            </span>
                          </div>

                          <div className="p-3.5 space-y-2 flex-1">
                            {members.length === 0 ? (
                              <div className="py-6 text-center text-xs font-bold text-slate-400">
                                Waiting for explorers...
                              </div>
                            ) : (
                              members.map((p) => {
                                const avatarMeta =
                                  EXPLORER_AVATARS.find((a) => a.id === p.avatarId) ||
                                  EXPLORER_AVATARS[0];
                                return (
                                  <div
                                    key={p.id}
                                    className="px-3 py-2 rounded-2xl bg-sky-50 border-2 border-sky-200 flex items-center justify-between gap-2"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="text-lg shrink-0">{avatarMeta.emoji}</span>
                                      <span className="font-extrabold text-sm text-[#0c2d57] truncate">
                                        {p.displayName}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <select
                                        value={p.teamId}
                                        onChange={(e) =>
                                          sendHostControl('assign-team', {
                                            playerId: p.id,
                                            teamId: e.target.value,
                                          })
                                        }
                                        className="px-2 py-1 rounded-lg bg-white border border-sky-300 text-[11px] font-bold text-[#0c2d57] cursor-pointer"
                                        title="Move explorer to another team"
                                      >
                                        {activeLobbyTeams.map((tOpt) => (
                                          <option key={tOpt.id} value={tOpt.id}>
                                            {tOpt.name}
                                          </option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          sendHostControl('remove-player', { playerId: p.id })
                                        }
                                        className="w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center transition cursor-pointer"
                                        title="Remove explorer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </GameBackground>

        {/* Enlarged QR Code Modal */}
        {showLargeQR && (
          <div
            className="fixed inset-0 z-50 bg-[#0c2d57]/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowLargeQR(false)}
          >
            <div
              className="bg-white rounded-[36px] border-[6px] border-[#38bdf8] shadow-2xl p-6 sm:p-8 max-w-md w-full text-center space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-black uppercase tracking-widest text-[#0284c7]">
                  Scan to Join TreasureGo
                </span>
                <button
                  type="button"
                  onClick={() => setShowLargeQR(false)}
                  className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0c2d57] cursor-pointer"
                  aria-label="Close enlarged QR modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="inline-block p-4 rounded-3xl bg-white border-[3px] border-[#0c2d57] shadow-md">
                <QRCodeSVG value={joinUrl || roomCode} size={260} level="M" />
              </div>

              <div className="px-5 py-2 rounded-2xl bg-[#0c2d57] text-[#fde047] text-4xl sm:text-5xl font-black tracking-widest tabular-nums">
                {roomCode}
              </div>

              <p className="text-xs font-bold text-[#0369a1] break-all">{displayHostDomain}</p>

              <button
                type="button"
                onClick={handleCopyJoinLink}
                className="w-full py-3 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedLink ? 'Join Link Copied!' : 'Copy Join Link'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // STAGE 3: CLEAN REAL-TIME SCOREBOARD ONLY + END ICON + WINNER CELEBRATION
  // ============================================================================
  const sortedSoloPlayers = [...allPlayers].sort(
    (a, b) =>
      b.gold - a.gold ||
      b.treasuresCollected - a.treasuresCollected ||
      b.correctAnswers - a.correctAnswers
  );
  const sortedTeams = [...teams].sort(
    (a, b) => b.totalGold - a.totalGold || b.totalTreasures - a.totalTreasures
  );
  const scoreUnitLabel = isGiftHunt ? 'Coins' : 'Gold';
  const itemUnitLabel = isGiftHunt ? 'Gifts' : 'Chests';
  const isEnded = currentStatus === 'ENDED';
  const isPaused = currentStatus === 'PAUSED';
  const remainingTimeSec = roomState?.remainingSec ?? settings.durationSec;

  const topSoloWinner = sortedSoloPlayers[0] || null;
  const topTeamWinner = sortedTeams[0] || null;
  const maxSoloScore = Math.max(100, sortedSoloPlayers[0]?.gold || 0);
  const maxTeamScore = Math.max(100, sortedTeams[0]?.totalGold || 0);

  if (hostViewPhase === 'LIVE') {
    return (
      <div
        id="treasure-go-container"
        className="w-full min-h-screen flex-1 flex flex-col select-none relative"
      >
        {isEnded && <Confetti recycle={false} numberOfPieces={280} />}
        <TimerMusicPlayer
          ref={timerMusicRef}
          shouldPlay={isGiftHunt && !isMuted && musicEnabled && roomState?.status === 'ACTIVE'}
          soundEnabled={!isMuted && musicEnabled}
          soundVolume={0.52}
        />

        <GameBackground>
          {/* Clean Top Header: Mode + Title | Live Timer | Pause / Mute / End Icons */}
          <div className="relative z-30 w-[96%] max-w-[1200px] mx-auto mt-3 rounded-[26px] bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] border-[4px] border-white shadow-[0_8px_0_#0c2d57,0_14px_28px_rgba(12,45,87,0.3)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#0c2d57] border-2 border-white flex items-center justify-center shrink-0 shadow">
                {isGiftHunt ? (
                  <Gift className="w-6 h-6 text-[#fde047]" />
                ) : (
                  <Trophy className="w-6 h-6 text-[#fde047]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-black uppercase tracking-widest text-sky-100">
                  {isGiftHunt ? 'Gift Hunt · Real-Time Scoreboard' : 'Treasure Hunt · Real-Time Scoreboard'}
                </div>
                <div className="text-lg sm:text-xl font-black tracking-tight text-white truncate">
                  {settings.sessionName || 'TreasureGo'} · PIN {roomCode}
                </div>
              </div>
            </div>

            {/* Prominent Countdown Timer */}
            <div
              className={`px-5 py-1.5 rounded-2xl border-[3px] border-white shadow-[0_4px_0_rgba(12,45,87,0.4)] flex items-center gap-2.5 tabular-nums ${
                isEnded
                  ? 'bg-emerald-600 text-white'
                  : remainingTimeSec <= 20
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-[#0c2d57] text-[#fde047]'
              }`}
            >
              <Clock className="w-5 h-5 shrink-0" />
              <span className="text-2xl sm:text-3xl font-black tracking-wider font-mono">
                {isEnded ? '00:00' : formatClock(remainingTimeSec)}
              </span>
            </div>

            {/* Clean Icon Controls: Pause/Resume, Mute, Fullscreen, END */}
            <div className="flex items-center gap-2">
              {!isEnded && (
                <button
                  type="button"
                  onClick={() => sendHostControl(isPaused ? 'resume' : 'pause')}
                  className="p-2.5 rounded-2xl bg-[#0c2d57]/75 hover:bg-[#0c2d57] border-2 border-white/70 text-white cursor-pointer transition"
                  title={isPaused ? 'Resume Hunting' : 'Pause Hunting'}
                  aria-label={isPaused ? 'Resume Hunting' : 'Pause Hunting'}
                >
                  {isPaused ? <Play className="w-5 h-5 fill-current" /> : <Pause className="w-5 h-5 fill-current" />}
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleMusic}
                className={`p-2.5 rounded-2xl border-2 text-white cursor-pointer transition ${
                  musicEnabled && !isMuted
                    ? 'bg-emerald-500/85 hover:bg-emerald-500 border-white/80'
                    : 'bg-[#0c2d57]/75 hover:bg-[#0c2d57] border-white/70 opacity-75'
                }`}
                title={musicEnabled ? 'Mute Music' : 'Play Music'}
                aria-label={musicEnabled ? 'Mute Music' : 'Play Music'}
              >
                <Music className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                className="p-2.5 rounded-2xl bg-[#0c2d57]/75 hover:bg-[#0c2d57] border-2 border-white/70 text-white cursor-pointer transition"
                title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
                aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
              >
                {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>

              <FullscreenButton
                targetId="treasure-go-container"
                className="!p-2.5 !rounded-2xl !bg-[#0c2d57]/75 hover:!bg-[#0c2d57] !text-white !border-2 !border-white/70 !shadow-none cursor-pointer"
              />

              {!isEnded ? (
                <button
                  type="button"
                  onClick={() => sendHostControl('end')}
                  className="px-3.5 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 border-2 border-white text-white font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-[0_4px_0_#9f1239] active:translate-y-0.5 transition"
                  title="End Game & Show Winner"
                  aria-label="End Game"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>End</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCreateNewSession()}
                  className="px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 border-2 border-white text-[#0c2d57] font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer shadow-[0_4px_0_#b45309] active:translate-y-0.5 transition"
                >
                  <RotateCcw className="w-4 h-4 stroke-[2.8]" />
                  <span>Play Again</span>
                </button>
              )}
            </div>
          </div>

          {/* Main Scoreboard OR Winner Celebration */}
          <div className="relative z-20 w-[96%] max-w-[1200px] mx-auto my-4 flex-1 flex flex-col">
            <div
              className="w-full flex-1 rounded-[36px] p-5 sm:p-7 border-[6px] border-white ring-4 ring-[#6bc2ff]/85 shadow-[0_24px_60px_rgba(7,48,94,0.42),0_10px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)] flex flex-col gap-5"
              style={{
                background:
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)',
              }}
            >
              {isEnded ? (
                /* ================= WINNER DISPLAY ================= */
                <div className="flex-1 flex flex-col items-center justify-center gap-6 py-2">
                  <div className="w-full max-w-2xl rounded-[32px] bg-gradient-to-b from-[#0f2957] via-[#0c2d57] to-[#081b38] border-[5px] border-[#fde047] shadow-[0_14px_36px_rgba(12,45,87,0.4)] p-6 sm:p-8 text-center text-white relative overflow-hidden">
                    <div className="flex items-center justify-center gap-4 mb-3">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-[3px] border-[#fde047] bg-white shadow-lg shrink-0">
                        <img
                          src={isGiftHunt ? giftChristmasBoxImg : chestOpenGoldImg}
                          alt="Champion Trophy Reward"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="text-left">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fde047] text-[#0c2d57] text-xs font-black uppercase tracking-widest">
                          <Crown className="w-3.5 h-3.5" />
                          <span>Champion Winner</span>
                        </div>
                        <h2 className="text-3xl sm:text-5xl font-black tracking-tight text-white mt-1 leading-none">
                          {matchFormat === 'teams'
                            ? topTeamWinner
                              ? `${topTeamWinner.emblem} ${topTeamWinner.name}`
                              : 'No Teams Yet'
                            : topSoloWinner
                            ? topSoloWinner.displayName
                            : 'No Players Yet'}
                        </h2>
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-6 pt-3 border-t border-white/15 tabular-nums">
                      <div>
                        <div className="text-3xl sm:text-4xl font-black text-[#fde047]">
                          {matchFormat === 'teams'
                            ? topTeamWinner?.totalGold ?? 0
                            : topSoloWinner?.gold ?? 0}
                        </div>
                        <div className="text-xs font-bold uppercase tracking-wider text-sky-200">
                          {scoreUnitLabel}
                        </div>
                      </div>
                      <div className="w-px h-10 bg-white/20" />
                      <div>
                        <div className="text-3xl sm:text-4xl font-black text-emerald-400">
                          {matchFormat === 'teams'
                            ? topTeamWinner?.totalTreasures ?? 0
                            : topSoloWinner?.treasuresCollected ?? 0}
                        </div>
                        <div className="text-xs font-bold uppercase tracking-wider text-sky-200">
                          {itemUnitLabel}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Top Standings Podium */}
                  <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-3 gap-3.5 tabular-nums">
                    {(matchFormat === 'teams' ? sortedTeams.slice(0, 3) : sortedSoloPlayers.slice(0, 3)).map(
                      (entry: any, idx) => {
                        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉';
                        const name = matchFormat === 'teams' ? `${entry.emblem} ${entry.name}` : entry.displayName;
                        const score = matchFormat === 'teams' ? entry.totalGold : entry.gold;
                        const count = matchFormat === 'teams' ? entry.totalTreasures : entry.treasuresCollected;
                        return (
                          <div
                            key={entry.id}
                            className={`rounded-3xl p-4 border-[3px] text-center shadow-md ${
                              idx === 0
                                ? 'bg-amber-50 border-amber-400'
                                : 'bg-white/95 border-[#7dd3fc]'
                            }`}
                          >
                            <div className="text-3xl">{medal}</div>
                            <div className="font-black text-lg text-[#0c2d57] truncate mt-1">
                              {name}
                            </div>
                            <div className="text-xl font-black text-amber-600 mt-1">
                              {score} {scoreUnitLabel}
                            </div>
                            <div className="text-xs font-bold text-[#0369a1]">
                              {count} {itemUnitLabel}
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <BaamboozleBlueButton onClick={() => handleCreateNewSession()}>
                      <RotateCcw className="w-5 h-5 text-white stroke-[2.8]" />
                      <span className="text-xl font-black text-white">Play Again</span>
                    </BaamboozleBlueButton>
                    <button
                      type="button"
                      onClick={onExit}
                      className="px-6 py-3.5 rounded-2xl bg-white hover:bg-sky-50 text-[#0c2d57] font-black text-base border-[3px] border-[#38bdf8] shadow-[0_4px_0_#0284c7] cursor-pointer transition"
                    >
                      Back to Studio
                    </button>
                  </div>
                </div>
              ) : (
                /* ================= LIVE REAL-TIME SCOREBOARD ONLY ================= */
                <div className="flex-1 flex flex-col gap-4 overflow-y-auto">
                  {isPaused && (
                    <div className="px-5 py-3 rounded-2xl bg-amber-400 text-[#0c2d57] font-black text-center text-sm sm:text-base border-2 border-white shadow">
                      Game Paused — Click Resume above to continue hunting!
                    </div>
                  )}

                  {matchFormat === 'teams' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums">
                      {sortedTeams.map((team, idx) => {
                        const pct = Math.max(8, Math.round((team.totalGold / maxTeamScore) * 100));
                        const rankBadge = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                        return (
                          <div
                            key={team.id}
                            className="rounded-3xl bg-white border-[3px] border-white shadow-[0_8px_20px_rgba(12,45,87,0.14)] overflow-hidden"
                          >
                            <div
                              className="px-5 py-3.5 flex items-center justify-between text-white"
                              style={{ backgroundColor: team.colorHex }}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-2xl shrink-0">{rankBadge}</span>
                                <span className="text-2xl shrink-0">{team.emblem}</span>
                                <span className="text-lg sm:text-xl font-black truncate">{team.name}</span>
                              </div>
                              <div className="text-right shrink-0">
                                <div className="text-2xl sm:text-3xl font-black leading-none">
                                  {team.totalGold}
                                </div>
                                <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                                  {scoreUnitLabel} · {team.totalTreasures} {itemUnitLabel}
                                </div>
                              </div>
                            </div>
                            <div className="px-5 py-3 bg-sky-50/70">
                              <div className="w-full h-3.5 rounded-full bg-sky-200/80 overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-500"
                                  style={{ width: `${pct}%`, backgroundColor: team.colorHex }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : sortedSoloPlayers.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 bg-white/80 rounded-3xl border-[3px] border-dashed border-[#38bdf8]">
                      <Trophy className="w-12 h-12 text-[#0284c7] mb-2" />
                      <div className="text-xl font-black text-[#0c2d57]">
                        Waiting for Explorers to Score...
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 tabular-nums">
                      {sortedSoloPlayers.map((p, idx) => {
                        const avatarMeta =
                          EXPLORER_AVATARS.find((a) => a.id === p.avatarId) || EXPLORER_AVATARS[0];
                        const pct = Math.max(6, Math.round((p.gold / maxSoloScore) * 100));
                        const isLeader = idx === 0;
                        return (
                          <div
                            key={p.id}
                            className={`rounded-3xl px-5 py-3.5 border-[3px] flex items-center gap-4 transition-all shadow-sm ${
                              isLeader
                                ? 'bg-gradient-to-r from-amber-50 via-white to-amber-50 border-amber-400 shadow-[0_6px_0_#f59e0b]'
                                : 'bg-white border-[#7dd3fc] shadow-[0_4px_0_#38bdf8]'
                            }`}
                          >
                            <div className="w-10 text-center text-2xl font-black text-[#0c2d57] shrink-0">
                              {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                            </div>
                            <div
                              className="w-12 h-12 rounded-2xl border-2 border-white shadow flex items-center justify-center text-2xl shrink-0"
                              style={{ backgroundColor: `${avatarMeta.accentHex}26` }}
                            >
                              {avatarMeta.emoji}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="text-lg sm:text-xl font-black text-[#0c2d57] truncate">
                                  {p.displayName}
                                </span>
                                <span className="text-xs font-extrabold text-[#0369a1] shrink-0">
                                  {p.treasuresCollected} {itemUnitLabel}
                                </span>
                              </div>
                              <div className="w-full h-3 rounded-full bg-sky-100 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isLeader
                                      ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                                      : 'bg-gradient-to-r from-[#38bdf8] to-[#0284c7]'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                            <div className="text-right shrink-0 pl-2">
                              <div className="text-2xl sm:text-3xl font-black text-[#0c2d57] leading-none">
                                {p.gold}
                              </div>
                              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600">
                                {scoreUnitLabel}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </GameBackground>
      </div>
    );
  }

  const renderPrimaryHeaderAction = () => {
    if (currentStatus === 'LOBBY') {
      return (
        <button
          type="button"
          onClick={() => sendHostControl('start')}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 shadow-sm"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Start Hunting</span>
        </button>
      );
    }
    if (currentStatus === 'ACTIVE') {
      return (
        <button
          type="button"
          onClick={() => sendHostControl('pause')}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 shadow-sm"
        >
          <Pause className="w-4 h-4 fill-current" />
          <span>Pause Game</span>
        </button>
      );
    }
    if (currentStatus === 'PAUSED') {
      return (
        <button
          type="button"
          onClick={() => sendHostControl('resume')}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 shadow-sm"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Resume Game</span>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={() => handleCreateNewSession()}
        className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 shadow-sm"
      >
        <RotateCcw className="w-4 h-4" />
        <span>New Session</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#0B1528] text-slate-100 flex flex-col">
      {currentStatus === 'ENDED' && activeTab === 'reports' && (
        <Confetti recycle={false} numberOfPieces={220} />
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-slate-800 bg-[#081020]">
        <button
          type="button"
          onClick={onExit}
          className="text-xl font-extrabold tracking-tight text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
        >
          TreasureGo
        </button>

        <nav className="flex items-center gap-6 text-sm font-semibold overflow-x-auto">
          {(
            [
              { id: 'control', label: 'Control Center' },
              { id: 'map', label: 'Treasure Map' },
              { id: 'questions', label: 'Question Bank' },
              { id: 'reports', label: 'Reports' },
            ] as Array<{ id: HostTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === tab.id
                  ? 'text-amber-400 border-amber-400'
                  : 'text-slate-400 border-transparent hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">{renderPrimaryHeaderAction()}</div>
      </header>

      {/* Secondary Workspace Toolbar */}
      <div className="border-b border-slate-800/80 bg-[#0E1A32] px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 tabular-nums">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white font-medium whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Studio</span>
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-semibold text-white">{settings.sessionName}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              PIN <strong className="text-amber-400 font-mono text-sm">{roomCode}</strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>Status: {currentStatus}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              Timer:{' '}
              <strong className="text-sky-300 font-mono">
                {formatClock(roomState?.remainingSec ?? settings.durationSec)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>{connectedPlayers.length} Connected Explorers</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {statusNotice && (
              <span className="text-xs font-medium text-emerald-300 px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-800/60">
                {statusNotice}
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowStudentPreview(true)}
              className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Test Explorer View</span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchToStudentJoin(roomCode)}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Open Student Screen
            </button>

            {(currentStatus === 'ACTIVE' || currentStatus === 'PAUSED') && (
              <button
                type="button"
                onClick={() => sendHostControl('end')}
                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                End Game
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCreateNewSession()}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Create New PIN
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute game audio' : 'Mute game audio'}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors shrink-0"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6">
        {activeTab === 'control' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Student Join Card */}
              <div className="lg:col-span-5 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-amber-300">Explore. Discover. Learn. Earn!</p>
                    <h1 className="text-2xl font-bold text-white mt-1">Classroom Join Pass</h1>
                    <p className="text-sm text-slate-300 mt-1">
                      Students scan the QR code or enter the 6-character PIN on phones or tablets.
                    </p>
                  </div>
                  {!heroImgFailed ? (
                    <img
                      src={treasureCardImg}
                      alt="TreasureGo glowing chest artwork"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                      <Compass className="w-6 h-6 text-amber-400" />
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-5 py-2">
                  <div className="bg-[#FFFBEB] p-3.5 rounded-2xl shrink-0 shadow-sm">
                    <QRCodeSVG value={joinUrl || roomCode} size={136} level="M" />
                  </div>

                  <div className="flex-1 w-full space-y-3 text-center sm:text-left">
                    <div className="text-xs text-slate-400">Session PIN</div>
                    <div className="flex items-center justify-center sm:justify-start gap-2.5">
                      <span className="text-4xl font-black tracking-widest font-mono tabular-nums text-amber-400">
                        {roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyPin}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                        title="Copy PIN"
                      >
                        {copiedPin ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCopyJoinLink}
                        className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? 'Join Link Copied' : 'Copy Student Link'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-300 tabular-nums">
                    <span>{connectedPlayers.length} Online</span>
                    <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
                    <span>{roomState?.treasures.length ?? settings.totalTreasures} Treasures Placed</span>
                    <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
                    <span>{questions.length} Questions Ready</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {currentStatus === 'LOBBY' && (
                      <button
                        type="button"
                        onClick={() => sendHostControl('start')}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        Start Hunt Now
                      </button>
                    )}
                    {currentStatus === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => sendHostControl('pause')}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        Pause All Screens
                      </button>
                    )}
                    {currentStatus === 'PAUSED' && (
                      <button
                        type="button"
                        onClick={() => sendHostControl('resume')}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        Resume Hunt
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Game Mode & Session Rules Panel */}
              <div className="lg:col-span-7 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 flex flex-col justify-between gap-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Session Name
                    </label>
                    <input
                      type="text"
                      value={settings.sessionName}
                      onChange={(e) => setSettings((s) => ({ ...s, sessionName: e.target.value }))}
                      onBlur={() => pushRoomUpdate({ settings: { sessionName: settings.sessionName } })}
                      className="w-full px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-400"
                      placeholder="e.g., Grade 5 Vocabulary Hunt"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Duration</label>
                      <select
                        value={settings.durationSec}
                        onChange={(e) => {
                          const durationSec = Number(e.target.value);
                          setSettings((s) => ({ ...s, durationSec }));
                          pushRoomUpdate({ settings: { durationSec } });
                        }}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400"
                      >
                        <option value={180}>3 min</option>
                        <option value={300}>5 min</option>
                        <option value={360}>6 min</option>
                        <option value={480}>8 min</option>
                        <option value={600}>10 min</option>
                        <option value={900}>15 min</option>
                        <option value={1200}>20 min</option>
                        <option value={1800}>30 min</option>
                        <option value={2700}>45 min</option>
                        <option value={3600}>60 min (1 hr)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Teams</label>
                      <select
                        value={settings.teamCount}
                        onChange={(e) => {
                          const teamCount = Number(e.target.value);
                          setSettings((s) => ({ ...s, teamCount }));
                          pushRoomUpdate({ settings: { teamCount } });
                        }}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400"
                      >
                        <option value={2}>2 Teams</option>
                        <option value={3}>3 Teams</option>
                        <option value={4}>4 Teams</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">Chests</label>
                      <select
                        value={settings.totalTreasures}
                        onChange={(e) => {
                          const totalTreasures = Number(e.target.value);
                          setSettings((s) => ({ ...s, totalTreasures }));
                          pushRoomUpdate({
                            settings: { totalTreasures },
                            regenerateTreasures: true,
                          });
                        }}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white tabular-nums focus:outline-none focus:border-amber-400"
                      >
                        <option value={5}>5 Chests</option>
                        <option value={10}>10 Chests</option>
                        <option value={15}>15 Chests</option>
                        <option value={20}>20 Chests</option>
                        <option value={30}>30 Chests</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-300 mb-2">Game Mode</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {MODE_OPTIONS.map((m) => {
                      const active = settings.mode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSettings((s) => ({ ...s, mode: m.id }));
                            pushRoomUpdate({ settings: { mode: m.id } });
                          }}
                          className={`text-left p-3.5 rounded-xl border transition-colors ${
                            active
                              ? 'bg-amber-500/15 border-amber-400 text-white'
                              : 'bg-[#0A1325] border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="text-sm font-bold text-white">{m.title}</div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">{m.summary}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Wrong Answer Rule
                    </label>
                    <select
                      value={settings.wrongAnswerPolicy}
                      onChange={(e) => {
                        const wrongAnswerPolicy = e.target.value as WrongAnswerPolicy;
                        setSettings((s) => ({ ...s, wrongAnswerPolicy }));
                        pushRoomUpdate({ settings: { wrongAnswerPolicy } });
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="retry">Allow Retry</option>
                      <option value="reduce">Reduce Gold Reward (-35%)</option>
                      <option value="consume">Lock Chest on Wrong Answer</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Classroom Safety Mode
                    </label>
                    <select
                      value={settings.movementSafetyMode}
                      onChange={(e) => {
                        const movementSafetyMode = e.target.value as 'indoor-walk' | 'stationary-desk';
                        setSettings((s) => ({ ...s, movementSafetyMode }));
                        pushRoomUpdate({ settings: { movementSafetyMode } });
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="indoor-walk">Safe Indoor Exploration</option>
                      <option value="stationary-desk">Seated Desk Mode (360° Scan)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Chest Sharing
                    </label>
                    <select
                      value={settings.multiTeamDefault ? 'multi' : 'exclusive'}
                      onChange={(e) => {
                        const multiTeamDefault = e.target.value === 'multi';
                        setSettings((s) => ({ ...s, multiTeamDefault }));
                        pushRoomUpdate({
                          settings: { multiTeamDefault },
                          regenerateTreasures: currentStatus === 'LOBBY',
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                    >
                      <option value="multi">Every Team Can Collect Once</option>
                      <option value="exclusive">First Finder Claims Chest</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Boss Guardian Panel */}
            {settings.mode === 'boss-challenge' && (
              <div className="rounded-2xl bg-[#111F3B] border border-amber-500/40 p-5 flex flex-col md:flex-row items-center gap-6">
                <div className="w-20 h-20 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
                  <Shield className="w-10 h-10 text-amber-400" />
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-white">
                        Ancient Treasure Guardian {roomState?.bossDefeated ? '(Defeated!)' : ''}
                      </h2>
                      <p className="text-xs text-slate-300">
                        Every solved treasure chest strikes the Guardian. Defeating the boss awards +120 Gold to every contributing explorer.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="text-xs text-slate-300">Boss Health:</label>
                      <select
                        value={settings.bossMaxHp}
                        onChange={(e) => {
                          const bossMaxHp = Number(e.target.value);
                          setSettings((s) => ({ ...s, bossMaxHp }));
                          pushRoomUpdate({ settings: { bossMaxHp } });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white tabular-nums"
                      >
                        <option value={600}>600 HP (Small Class)</option>
                        <option value={1200}>1,200 HP (Standard Class)</option>
                        <option value={2000}>2,000 HP (Large Class)</option>
                        <option value={3200}>3,200 HP (Epic Raid)</option>
                      </select>
                    </div>
                  </div>

                  <div className="w-full h-4 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 via-amber-500 to-emerald-400 transition-transform duration-300 origin-left"
                      style={{
                        transform: `scaleX(${Math.max(
                          0,
                          Math.min(
                            1,
                            (roomState?.bossHp ?? settings.bossMaxHp) /
                              Math.max(1, roomState?.bossMaxHp ?? settings.bossMaxHp)
                          )
                        )})`,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
                    <span>
                      Remaining Health:{' '}
                      <strong className="text-amber-300 font-mono">
                        {roomState?.bossHp ?? settings.bossMaxHp} / {roomState?.bossMaxHp ?? settings.bossMaxHp} HP
                      </strong>
                    </span>
                    <span>Higher rarity chests deal up to 200 Boss Damage per hit</span>
                  </div>
                </div>
              </div>
            )}

            {/* Classroom Special Events Bar */}
            <div className="rounded-2xl bg-[#111F3B] border border-slate-800 p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-white">Live Classroom Surprise Events</h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {roomState?.activeEvent
                    ? `Active Now: ${roomState.activeEvent.title} — ${roomState.activeEvent.subtitle}`
                    : 'Trigger an instant classroom event at any moment to energize teams.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => sendHostControl('trigger-event', { eventType: 'GOLD_RUSH' })}
                  className="px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>2x Gold Rush (45s)</span>
                </button>

                <button
                  type="button"
                  onClick={() => sendHostControl('trigger-event', { eventType: 'MYSTERY_CHEST' })}
                  className="px-3.5 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Spawn Mystery Chest
                </button>

                <button
                  type="button"
                  onClick={() => sendHostControl('trigger-event', { eventType: 'TEAM_BONUS' })}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Team Sprint (+150g)
                </button>

                <button
                  type="button"
                  onClick={() => sendHostControl('trigger-event', { eventType: 'TREASURE_STORM' })}
                  className="px-3.5 py-2 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/50 text-purple-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Treasure Storm (+4 Chests)
                </button>
              </div>
            </div>

            {/* Scoreboard + Activity Monitor */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-white">Real-Time Team Scoreboard</h2>
                    <p className="text-xs text-slate-400">
                      Select any team row to inspect individual explorers or reassign team members.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => sendHostControl('auto-balance-teams')}
                    disabled={allPlayers.length === 0}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Auto-Balance Teams</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {teams.map((team, idx) => {
                    const isExpanded = expandedTeamId === team.id;
                    const teamMembers = allPlayers
                      .filter((p) => p.teamId === team.id)
                      .sort((a, b) => b.gold - a.gold);
                    const totalAttempts = team.correctAnswers + team.incorrectAnswers;
                    const accuracy =
                      totalAttempts > 0 ? Math.round((team.correctAnswers / totalAttempts) * 100) : 100;

                    return (
                      <div
                        key={team.id}
                        className="rounded-xl bg-[#0A1325] border border-slate-800 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedTeamId(isExpanded ? null : team.id)}
                          className="w-full px-4 py-3.5 flex flex-col gap-2.5 text-left hover:bg-slate-900/60 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="text-sm font-bold text-slate-400 font-mono tabular-nums w-5">
                                #{idx + 1}
                              </span>
                              <span className="text-xl" aria-hidden="true">
                                {team.emblem}
                              </span>
                              <span className="font-bold text-sm text-white truncate">
                                {team.name}
                              </span>
                              <span className="text-xs text-slate-400 tabular-nums">
                                · {team.memberCount} {team.memberCount === 1 ? 'explorer' : 'explorers'}
                              </span>
                            </div>

                            <div className="flex items-center gap-5 text-xs tabular-nums shrink-0">
                              <span className="text-slate-300">
                                Chests: <strong className="text-white">{team.totalTreasures}</strong>
                              </span>
                              <span className="hidden sm:inline text-slate-300">
                                Solved: <strong className="text-emerald-300">{team.correctAnswers}</strong> ({accuracy}%)
                              </span>
                              <span className="text-base font-extrabold text-amber-400 font-mono">
                                {team.totalGold} Gold
                              </span>
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                          </div>

                          <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-transform duration-300 origin-left"
                              style={{
                                backgroundColor: team.colorHex,
                                transform: `scaleX(${Math.max(0.03, Math.min(1, team.totalGold / maxTeamGold))})`,
                              }}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-slate-800/80 px-4 py-3 bg-[#081020]">
                            {teamMembers.length === 0 ? (
                              <p className="text-xs text-slate-400 py-2">
                                No students assigned to {team.name} yet. Students are distributed automatically as they join.
                              </p>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-xs text-left">
                                  <thead>
                                    <tr className="text-slate-400 border-b border-slate-800">
                                      <th className="py-2 pr-3 font-medium">Explorer</th>
                                      <th className="py-2 px-3 font-medium text-right">Gold</th>
                                      <th className="py-2 px-3 font-medium text-right">Chests</th>
                                      <th className="py-2 px-3 font-medium text-right">Accuracy</th>
                                      <th className="py-2 pl-3 font-medium text-right">Team Assignment</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-800/60 tabular-nums">
                                    {teamMembers.map((p) => {
                                      const pTotal = p.correctAnswers + p.incorrectAnswers;
                                      const pAcc =
                                        pTotal > 0 ? Math.round((p.correctAnswers / pTotal) * 100) : 100;
                                      return (
                                        <tr key={p.id} className="hover:bg-slate-900/40">
                                          <td className="py-2.5 pr-3 font-semibold text-white">
                                            {p.displayName}
                                            {!p.connected && (
                                              <span className="text-slate-500 font-normal ml-1.5">(Offline)</span>
                                            )}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-300">
                                            {p.gold}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono text-slate-200">
                                            {p.treasuresCollected}
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono text-emerald-300">
                                            {pAcc}%
                                          </td>
                                          <td className="py-2.5 pl-3 text-right">
                                            <select
                                              value={p.teamId}
                                              onChange={(e) =>
                                                sendHostControl('assign-team', {
                                                  playerId: p.id,
                                                  teamId: e.target.value,
                                                })
                                              }
                                              className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-slate-200"
                                            >
                                              {teams.map((tOpt) => (
                                                <option key={tOpt.id} value={tOpt.id}>
                                                  {tOpt.name}
                                                </option>
                                              ))}
                                            </select>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 flex flex-col h-full">
                <div className="mb-4">
                  <h2 className="text-lg font-bold text-white">Live Activity Monitor</h2>
                  <p className="text-xs text-slate-400">
                    Real-time classroom discoveries, solved chests, and team milestones.
                  </p>
                </div>

                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {(roomState?.activities || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      Classroom events will stream here as students join and unlock treasures.
                    </p>
                  ) : (
                    (roomState?.activities || []).map((act) => (
                      <div
                        key={act.id}
                        className="p-3 rounded-xl bg-[#0A1325] border border-slate-800/80 text-xs space-y-1"
                      >
                        <p className="text-slate-100 leading-relaxed">{act.message}</p>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {new Date(act.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                          {act.goldDelta ? ` · +${act.goldDelta} Gold` : ''}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'map' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-[#111F3B] border border-slate-800 p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-white">Classroom Treasure Placement & Calibration</h1>
                <p className="text-xs text-slate-300">
                  Auto-distribute chests around classroom landmarks or click the blueprint to position chests manually.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-slate-300">Auto-Place:</span>
                {[5, 10, 15, 20, 30].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setSettings((s) => ({ ...s, totalTreasures: count }));
                      pushRoomUpdate({
                        settings: { totalTreasures: count },
                        regenerateTreasures: true,
                      });
                      showToast(`Distributed ${count} treasure chests across the classroom.`);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                      (roomState?.treasures.length || settings.totalTreasures) === count
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {count} Chests
                  </button>
                ))}

                <button
                  type="button"
                  onClick={handleAddManualChest}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Custom Chest</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-white">Interactive Classroom Blueprint</h2>
                    <p className="text-xs text-slate-400">
                      Click any chest marker to inspect it, or enable click-to-move to reposition it in the room.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPlaceOnMapClick((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      placeOnMapClick
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {placeOnMapClick ? 'Click Blueprint to Move Selected Chest (Active)' : 'Enable Click-to-Move'}
                  </button>
                </div>

                <div
                  onClick={handleBlueprintClick}
                  className={`relative w-full aspect-[4/3] rounded-2xl bg-[#091224] border-2 ${
                    placeOnMapClick ? 'border-amber-400 cursor-crosshair' : 'border-slate-800'
                  } overflow-hidden select-none`}
                >
                  <div className="absolute inset-x-16 top-3 h-7 rounded-lg bg-slate-800/80 border border-slate-700 flex items-center justify-center text-[11px] font-semibold text-sky-300">
                    Front Whiteboard (0° Reference)
                  </div>
                  <div className="absolute left-3 top-16 w-20 h-10 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-center text-[10px] text-slate-400">
                    Doorway
                  </div>
                  <div className="absolute right-4 top-14 w-24 h-12 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-center text-[10px] text-slate-400">
                    Teacher Desk
                  </div>
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 w-16 h-24 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-center text-[10px] text-slate-400 text-center px-1">
                    Windows
                  </div>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 w-20 h-24 rounded-lg bg-slate-900/80 border border-slate-800 flex items-center justify-center text-[10px] text-slate-400 text-center px-1">
                    Bookshelf
                  </div>
                  <div className="absolute inset-x-28 top-1/2 -translate-y-1/2 h-24 rounded-2xl border border-dashed border-slate-800 flex items-center justify-center text-[11px] text-slate-500">
                    Student Desks & Explorer Zone
                  </div>
                  <div className="absolute inset-x-20 bottom-3 h-7 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-center text-[10px] text-slate-400">
                    Back Bulletin Board & Science Table
                  </div>

                  {(roomState?.treasures || []).map((chest, index) => {
                    const rConf = CHEST_RARITY_CONFIG[chest.rarity];
                    const isSelected = chest.id === selectedChestId;
                    return (
                      <button
                        key={chest.id}
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedChestId(chest.id);
                        }}
                        style={{
                          left: `${chest.x}%`,
                          top: `${chest.y}%`,
                          backgroundColor: chest.visible ? rConf.primaryHex : '#334155',
                          borderColor: isSelected ? '#FFFFFF' : rConf.accentHex,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-xl border-2 flex items-center justify-center text-xs font-extrabold text-white shadow-md transition-transform ${
                          isSelected ? 'scale-125 z-20 ring-2 ring-amber-400' : 'hover:scale-110 z-10'
                        } ${!chest.visible ? 'opacity-50' : ''}`}
                        title={`${chest.label} (${rConf.label} · ${chest.rewardGold}g)`}
                      >
                        {index + 1}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      AR Room Compass Calibration: {settings.roomCalibrationOffsetDeg}°
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Rotate virtual AR chest bearings so 0° aligns with your classroom front whiteboard.
                    </p>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={355}
                    step={5}
                    value={settings.roomCalibrationOffsetDeg}
                    onChange={(e) => {
                      const roomCalibrationOffsetDeg = Number(e.target.value);
                      setSettings((s) => ({ ...s, roomCalibrationOffsetDeg }));
                    }}
                    onMouseUp={() =>
                      pushRoomUpdate({
                        settings: { roomCalibrationOffsetDeg: settings.roomCalibrationOffsetDeg },
                        regenerateTreasures: currentStatus === 'LOBBY',
                      })
                    }
                    onTouchEnd={() =>
                      pushRoomUpdate({
                        settings: { roomCalibrationOffsetDeg: settings.roomCalibrationOffsetDeg },
                        regenerateTreasures: currentStatus === 'LOBBY',
                      })
                    }
                    className="w-full sm:w-52 accent-amber-400"
                  />
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-4">
                {selectedChest ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-white">Selected Chest Settings</h2>
                        <p className="text-xs text-slate-400 tabular-nums">
                          AR Bearing {selectedChest.azimuthDeg}° · Distance {selectedChest.distanceMeters}m
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleDeleteSelectedChest}
                        className="p-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-800/50 transition-colors"
                        title="Remove Chest"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Classroom Location Clue
                        </label>
                        <input
                          type="text"
                          value={selectedChest.label}
                          onChange={(e) => handleUpdateSingleChest({ label: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Chest Rarity
                          </label>
                          <select
                            value={selectedChest.rarity}
                            onChange={(e) =>
                              handleUpdateSingleChest({ rarity: e.target.value as TreasureChestRarity })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white"
                          >
                            {ALL_RARITIES.map((r) => (
                              <option key={r} value={r}>
                                {CHEST_RARITY_CONFIG[r].label} ({CHEST_RARITY_CONFIG[r].minGold}–{CHEST_RARITY_CONFIG[r].maxGold}g)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Gold Reward
                          </label>
                          <input
                            type="number"
                            min={10}
                            max={500}
                            value={selectedChest.rewardGold}
                            onChange={(e) =>
                              handleUpdateSingleChest({ rewardGold: Math.max(10, Number(e.target.value) || 30) })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Assigned Challenge Question
                        </label>
                        <select
                          value={selectedChest.questionId}
                          onChange={(e) => {
                            const q = questions.find((item) => item.id === e.target.value);
                            if (q) {
                              handleUpdateSingleChest({
                                questionId: q.id,
                                difficulty: q.difficulty,
                              });
                            }
                          }}
                          className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                        >
                          {questions.map((q) => (
                            <option key={q.id} value={q.id}>
                              [{q.difficulty} · {q.category}] {q.prompt.slice(0, 62)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Max Attempts
                          </label>
                          <select
                            value={selectedChest.maxAttempts}
                            onChange={(e) =>
                              handleUpdateSingleChest({ maxAttempts: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white tabular-nums"
                          >
                            <option value={1}>1 Attempt</option>
                            <option value={2}>2 Attempts</option>
                            <option value={3}>3 Attempts</option>
                            <option value={5}>5 Attempts</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1">
                            Visibility
                          </label>
                          <button
                            type="button"
                            onClick={() => handleUpdateSingleChest({ visible: !selectedChest.visible })}
                            className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5"
                          >
                            {selectedChest.visible ? (
                              <>
                                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Visible in AR</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                                <span>Hidden</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <label className="flex items-center gap-2.5 pt-1 text-xs text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedChest.multiTeamCollectible}
                          onChange={(e) =>
                            handleUpdateSingleChest({ multiTeamCollectible: e.target.checked })
                          }
                          className="rounded accent-amber-400"
                        />
                        <span>Allow each team to unlock this chest once</span>
                      </label>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400">Select a treasure chest on the map to edit its settings.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'questions' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-[#111F3B] border border-slate-800 p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-bold text-white">Educational Question Bank</h1>
                <p className="text-xs text-slate-300 mt-0.5">
                  {questions.length} active questions across 8 subjects and 9 interactive challenge types.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddQuestionModal(true)}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Question</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload CSV or JSON</span>
                </button>

                <button
                  type="button"
                  onClick={handleRandomizeQuestions}
                  className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Randomize Order</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white">Chest Rarity Question Assignment</h2>
                  <p className="text-xs text-slate-400">
                    Control which difficulty and subject category appears inside each treasure chest tier.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    pushRoomUpdate({
                      settings: { rarityMapping: settings.rarityMapping },
                      regenerateTreasures: true,
                    });
                    showToast('Applied rarity mapping to classroom treasure chests.');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Apply Mapping to Chests</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {ALL_RARITIES.map((rarity) => {
                  const rConf = CHEST_RARITY_CONFIG[rarity];
                  const rule = settings.rarityMapping?.[rarity] || DEFAULT_RARITY_MAPPING[rarity];
                  return (
                    <div
                      key={rarity}
                      className="p-3.5 rounded-xl bg-[#0A1325] border border-slate-800 space-y-2.5"
                    >
                      <div className="font-bold text-xs text-white flex items-center justify-between">
                        <span>{rConf.label}</span>
                        <span className="text-amber-300 font-mono tabular-nums">
                          {rConf.minGold}–{rConf.maxGold}g
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Difficulty</label>
                        <select
                          value={rule.difficulty}
                          onChange={(e) => {
                            const nextMapping = {
                              ...settings.rarityMapping,
                              [rarity]: {
                                ...rule,
                                difficulty: e.target.value as TreasureQuestionDifficulty | 'Any',
                              },
                            };
                            setSettings((s) => ({ ...s, rarityMapping: nextMapping }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                        >
                          <option value="Any">Any Difficulty</option>
                          {ALL_DIFFICULTIES.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Subject</label>
                        <select
                          value={rule.category}
                          onChange={(e) => {
                            const nextMapping = {
                              ...settings.rarityMapping,
                              [rarity]: {
                                ...rule,
                                category: e.target.value as TreasureQuestionCategory | 'All',
                              },
                            };
                            setSettings((s) => ({ ...s, rarityMapping: nextMapping }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-white"
                        >
                          <option value="All">All Subjects</option>
                          {ALL_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#111F3B] border border-slate-800 p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              <div className="flex flex-1 items-center gap-2.5">
                <input
                  type="text"
                  value={setNameInput}
                  onChange={(e) => setSetNameInput(e.target.value)}
                  placeholder="Save current questions as reusable set..."
                  className="flex-1 max-w-sm px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleSaveQuestionSet}
                  className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Question Set</span>
                </button>
              </div>

              {savedSets.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Saved Sets:</span>
                  </span>
                  {savedSets.slice(0, 4).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleLoadQuestionSet(s)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-medium transition-colors"
                    >
                      {s.name} ({s.questions.length})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-4">
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                    placeholder="Search questions or answers..."
                    className="w-full pl-10 pr-4 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as TreasureQuestionCategory | 'All')}
                    className="px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  >
                    <option value="All">All Categories</option>
                    {ALL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    value={difficultyFilter}
                    onChange={(e) => setDifficultyFilter(e.target.value as TreasureQuestionDifficulty | 'All')}
                    className="px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  >
                    <option value="All">All Difficulties</option>
                    {ALL_DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="divide-y divide-slate-800/80">
                {filteredQuestions.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    No questions match your current filter. Clear filters or click "Add Question".
                  </p>
                ) : (
                  filteredQuestions.map((q) => (
                    <div
                      key={q.id}
                      className="py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs text-slate-400 tabular-nums">
                          <span className="text-amber-300 font-semibold">{q.difficulty}</span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{q.category}</span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{QUESTION_TYPE_LABELS[q.type] || q.type}</span>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span>{q.rewardGold} Gold</span>
                        </div>
                        <p className="text-sm font-semibold text-white">{q.prompt}</p>
                        <p className="text-xs text-emerald-300">
                          Answer: <span className="font-medium">{q.correctAnswer}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-rose-950/70 text-slate-400 hover:text-rose-300 transition-colors shrink-0"
                        title="Delete question"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-white">Completed Sessions</h2>
                <p className="text-xs text-slate-400">
                  Select any past session to view standings, export CSV grades, or reuse settings.
                </p>
              </div>

              {historyReports.length === 0 && !activeReport ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-xs text-slate-400">
                    No completed session reports yet. End an active game to generate a full classroom report.
                  </p>
                  {(currentStatus === 'ACTIVE' || currentStatus === 'PAUSED') && (
                    <button
                      type="button"
                      onClick={() => sendHostControl('end')}
                      className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                    >
                      Finish Current Session Now
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                  {historyReports.map((rep) => {
                    const active = inspectedReport?.sessionId === rep.sessionId;
                    return (
                      <button
                        key={rep.sessionId}
                        type="button"
                        onClick={() => setSelectedReportId(rep.sessionId)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                          active
                            ? 'bg-amber-500/15 border-amber-400'
                            : 'bg-[#0A1325] border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-sm font-bold text-white truncate">{rep.sessionName}</div>
                        <div className="text-xs text-slate-400 mt-1 tabular-nums">
                          PIN {rep.roomCode} · {new Date(rep.completedAt).toLocaleDateString()} · Winner:{' '}
                          <span className="text-amber-300">{rep.winningTeamName}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 rounded-2xl bg-[#111F3B] border border-slate-800 p-6 space-y-6">
              {inspectedReport ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
                    <div>
                      <div className="text-xs text-amber-300 tabular-nums">
                        PIN {inspectedReport.roomCode} · Completed{' '}
                        {new Date(inspectedReport.completedAt).toLocaleString()}
                      </div>
                      <h1 className="text-2xl font-extrabold text-white mt-1">
                        {inspectedReport.sessionName}
                      </h1>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleExportReportCsv(inspectedReport)}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download CSV</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCreateNewSession(inspectedReport.settingsSnapshot)}
                        className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors"
                      >
                        Reuse Configuration
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
                    <div className="p-4 rounded-xl bg-[#0A1325] border border-slate-800">
                      <div className="text-xs text-slate-400">Winning Team</div>
                      <div className="text-base font-extrabold text-amber-400 mt-1">
                        {inspectedReport.winningTeamName}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#0A1325] border border-slate-800">
                      <div className="text-xs text-slate-400">Best Explorer</div>
                      <div className="text-base font-extrabold text-white mt-1">
                        {inspectedReport.bestExplorerName}
                      </div>
                      <div className="text-xs text-amber-300">{inspectedReport.bestExplorerGold} Gold</div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#0A1325] border border-slate-800">
                      <div className="text-xs text-slate-400">Most Accurate Team</div>
                      <div className="text-base font-extrabold text-emerald-300 mt-1">
                        {inspectedReport.mostAccurateTeamName}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#0A1325] border border-slate-800">
                      <div className="text-xs text-slate-400">Class Totals</div>
                      <div className="text-base font-extrabold text-sky-300 mt-1">
                        {inspectedReport.totalGoldCollected} Gold
                      </div>
                      <div className="text-xs text-slate-400">
                        {inspectedReport.totalTreasuresDiscovered} Chests · {inspectedReport.totalCorrectAnswers} Correct
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-white">Individual Explorer Breakdown</h3>
                    {inspectedReport.players.length === 0 ? (
                      <p className="text-xs text-slate-400 py-4">
                        No individual student submissions were recorded in this session.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead>
                            <tr className="text-slate-400 border-b border-slate-800">
                              <th className="py-2.5 pr-3 font-medium">Explorer</th>
                              <th className="py-2.5 px-3 font-medium">Team</th>
                              <th className="py-2.5 px-3 font-medium text-right">Gold</th>
                              <th className="py-2.5 px-3 font-medium text-right">Chests</th>
                              <th className="py-2.5 px-3 font-medium text-right">Correct</th>
                              <th className="py-2.5 pl-3 font-medium text-right">Accuracy</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/70 tabular-nums">
                            {inspectedReport.players.map((p) => (
                              <tr key={p.id} className="hover:bg-slate-900/40">
                                <td className="py-2.5 pr-3 font-semibold text-white">{p.displayName}</td>
                                <td className="py-2.5 px-3 text-slate-300">{p.teamName}</td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-300">
                                  {p.gold}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-slate-200">
                                  {p.treasuresCollected}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono text-emerald-300">
                                  {p.correctAnswers}
                                </td>
                                <td className="py-2.5 pl-3 text-right font-mono text-sky-300">
                                  {p.accuracyPct}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="py-16 text-center space-y-2">
                  <h2 className="text-lg font-bold text-white">No Report Selected</h2>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Start and complete a classroom treasure hunt to view podium winners, accuracy analytics, and downloadable CSV grade reports.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {showAddQuestionModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-[#111F3B] border border-slate-700 p-6 space-y-5 my-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Add Treasure Challenge Question</h2>
              <button
                type="button"
                onClick={() => setShowAddQuestionModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddQuestionSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Subject</label>
                  <select
                    value={newQCategory}
                    onChange={(e) => setNewQCategory(e.target.value as TreasureQuestionCategory)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  >
                    {ALL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Difficulty</label>
                  <select
                    value={newQDifficulty}
                    onChange={(e) => setNewQDifficulty(e.target.value as TreasureQuestionDifficulty)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  >
                    {ALL_DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Challenge Type</label>
                  <select
                    value={newQType}
                    onChange={(e) => setNewQType(e.target.value as TreasureQuestionType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  >
                    {(Object.keys(QUESTION_TYPE_LABELS) as TreasureQuestionType[]).map((t) => (
                      <option key={t} value={t}>
                        {QUESTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Question Prompt</label>
                <textarea
                  rows={2}
                  required
                  value={newQPrompt}
                  onChange={(e) => setNewQPrompt(e.target.value)}
                  placeholder="Enter the educational challenge prompt..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-sm text-white"
                />
              </div>

              {newQType === 'listening' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Spoken Audio Passage (Read Aloud to Student)
                  </label>
                  <input
                    type="text"
                    value={newQAudioText}
                    onChange={(e) => setNewQAudioText(e.target.value)}
                    placeholder="e.g., The expedition departs from Dock Seven at sunrise."
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  />
                </div>
              )}

              {newQType === 'grammar-fix' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Sentence With Grammar Error
                  </label>
                  <input
                    type="text"
                    value={newQIncorrectSentence}
                    onChange={(e) => setNewQIncorrectSentence(e.target.value)}
                    placeholder="e.g., They has discovered three golden coins."
                    className="w-full px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  />
                </div>
              )}

              {newQType === 'image-id' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Artifact Illustration
                  </label>
                  <select
                    value={newQImageKey}
                    onChange={(e) => setNewQImageKey(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                  >
                    <option value="compass">Explorer Brass Compass</option>
                    <option value="telescope">Navigator Spyglass Telescope</option>
                    <option value="emerald">Faceted Emerald Crystal</option>
                    <option value="hourglass">Golden Sand Hourglass</option>
                  </select>
                </div>
              )}

              {(newQType === 'multiple-choice' ||
                newQType === 'listening' ||
                newQType === 'image-id') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {newQOptions.map((opt, idx) => (
                    <input
                      key={idx}
                      type="text"
                      required={idx < 2}
                      value={opt}
                      onChange={(e) => {
                        const copy = [...newQOptions];
                        copy[idx] = e.target.value;
                        setNewQOptions(copy);
                      }}
                      placeholder={`Option ${idx + 1}`}
                      className="px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                    />
                  ))}
                </div>
              )}

              {newQType === 'vocab-match' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Vocabulary Pairs (One per line: Term | Definition)
                  </label>
                  <textarea
                    rows={3}
                    value={newQPairsText}
                    onChange={(e) => setNewQPairsText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white font-mono"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      {newQType === 'sentence-order'
                        ? 'Correct Full Sentence (Words auto-shuffle for students)'
                        : 'Correct Answer'}
                    </label>
                    {newQType === 'true-false' ? (
                      <select
                        value={newQCorrect || 'True'}
                        onChange={(e) => setNewQCorrect(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                      >
                        <option value="True">True</option>
                        <option value="False">False</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        value={newQCorrect}
                        onChange={(e) => setNewQCorrect(e.target.value)}
                        placeholder="Exact correct answer..."
                        className="w-full px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Base Gold</label>
                    <input
                      type="number"
                      min={10}
                      max={500}
                      value={newQGold}
                      onChange={(e) => setNewQGold(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Learning Explanation (Shown after student answers)
                </label>
                <input
                  type="text"
                  value={newQExplanation}
                  onChange={(e) => setNewQExplanation(e.target.value)}
                  placeholder="Brief explanation reinforcing the lesson..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0A1325] border border-slate-700 text-xs text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddQuestionModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showStudentPreview && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-6">
          <div className="relative w-full max-w-[430px] h-[88vh] max-h-[840px] rounded-3xl overflow-hidden border-2 border-amber-400/60 bg-[#0B1528] shadow-2xl flex flex-col">
            <div className="px-4 py-2.5 bg-[#081020] border-b border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-300">
                Live Explorer Preview · PIN {roomCode}
              </span>
              <button
                type="button"
                onClick={() => setShowStudentPreview(false)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Close Preview
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <TreasureGoStudentView
                initialRoomCode={roomCode}
                defaultPlayerName="Demo Explorer"
                isEmbeddedPreview={true}
                onExit={() => setShowStudentPreview(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
