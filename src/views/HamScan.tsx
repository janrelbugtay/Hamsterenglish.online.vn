import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  SwitchCamera,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Edit3,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GripVertical,
  MoreVertical,
  Search,
  Clock,
  Check,
  X,
  History,
  Minus,
  Pause,
  Flag,
  UserCheck,
  UserX,
  Lock,
  ScanLine,
  ZoomIn,
  FileText,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import Confetti from "react-confetti";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import {
  scanAllLocalClassBackups,
  readClassSnapshotFromIDB,
  writeClassSnapshotToIDB,
  saveClassesToLocalStorage,
  fetchClassSnapshotFromServer,
  fetchClassSnapshotFromFirestore,
  pushClassSnapshotToServerReliable,
  syncClassSnapshotToFirestore,
  pickBestClassSnapshot,
  getLocalClassUpdatedAt,
  getLocalIntentionalEmpty,
} from "../lib/classPersistence";
import {
  BIN_STORAGE_KEY,
  DojoClass,
  getBestSavedClasses,
  isDefaultMockClasses,
  sortClassesByName,
} from "./ClassRecord";
import { ViewState } from "../types";
import {
  adaptCardsToHamScanQuestions,
  AnswerChoice,
  balanceHamScanQuestions,
  DetectedCardBox,
  HamScanClass,
  HamScanQuestion,
  HamScanStudent,
  INITIAL_HAMSCAN_QUESTIONS,
  isCollapsedFlashcardFallback,
  QuestionSessionResult,
  ScannedResponse,
  scanCanvasForHamTags,
} from "../utils/hamscanEngine";
import { HamScanCardGenerator } from "../components/HamScanCardGenerator";
import { HamScanCameraModal } from "../components/HamScanCameraModal";
import { ClassroomRealtimeClient } from "../utils/classroomRealtime";
import {
  HamScanSetupLobby,
  HamScanMatchFormat,
  HamScanQuestionOrder,
} from "../components/HamScanSetupLobby";
import {
  HamScanRevealOverlay,
  HamScanPodiumOverlay,
} from "../components/HamScanRevealAndPodium";
import {
  HamScanHistoryModal,
  saveHamScanQuizHistorySession,
  HamScanQuizHistorySession,
} from "../components/HamScanHistoryModal";
import {
  playCardScannedPopSound,
  playCardsUpBellSound,
  playQuestionChangeSound,
  playRevealCorrectSound,
  playTimerStartSound,
  playTimerTickSound,
  unlockHamScanAudio,
} from "../utils/hamscanAudio";
import {
  DEFAULT_CAMERA_ZOOM,
  HardwareZoomCaps,
  applyHardwareZoomConstraint,
  clampCameraZoom,
  computeZoomSplit,
  computeZoomViewportGeometry,
  formatCameraZoom,
  projectCanvasBoxToViewport,
  readHardwareZoomCaps,
  sliderPosToZoom,
  zoomToSliderPos,
} from "../utils/cameraZoom";
import {
  StudentFaceSnapshot,
  compactFaceDataUrlForRelay,
  computeDetectionPortraitQuality,
  extractStudentFaceSnapshot,
  uploadStudentFaceToServer,
} from "../utils/hamscanFaceCapture";
import cardsUpGirlImg from "../assets/images/hamscan_cards_up_girl.jpg";

type NavSection = "live-session" | "classes" | "answer-cards";
type HostFlowStage = "setup" | "qr-lobby" | "live-quiz";

interface HamScanNavSnapshot {
  activeNav: NavSection;
  hostStage: HostFlowStage;
  classesSubView: "list" | "roster";
  activeFolderId: string | null;
}

interface HamScanProps {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}

const STORAGE_KEYS = {
  selectedClassId: "hamscan_selected_class_id_v2",
  questions: "hamscan_questions_v1",
  classFolders: "hamscan_class_folders_v1",
};

type ClassFolderColor = "blue" | "emerald" | "violet" | "amber" | "rose" | "slate";

interface ClassFolder {
  id: string;
  name: string;
  color: ClassFolderColor;
  createdAt: number;
}

interface ClassFolderStore {
  folders: ClassFolder[];
  assignments: Record<string, string>; // classId -> folderId
}

const FOLDER_COLOR_STYLES: Record<
  ClassFolderColor,
  { label: string; tab: string; iconBg: string; swatch: string; dropRing: string }
> = {
  blue: {
    label: "Blue",
    tab: "bg-blue-500",
    iconBg: "bg-blue-500 text-white",
    swatch: "bg-blue-500",
    dropRing: "border-blue-500 bg-blue-50/70 ring-2 ring-blue-500/25",
  },
  emerald: {
    label: "Emerald",
    tab: "bg-emerald-500",
    iconBg: "bg-emerald-500 text-white",
    swatch: "bg-emerald-500",
    dropRing: "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/25",
  },
  violet: {
    label: "Violet",
    tab: "bg-violet-500",
    iconBg: "bg-violet-500 text-white",
    swatch: "bg-violet-500",
    dropRing: "border-violet-500 bg-violet-50/70 ring-2 ring-violet-500/25",
  },
  amber: {
    label: "Amber",
    tab: "bg-amber-500",
    iconBg: "bg-amber-500 text-white",
    swatch: "bg-amber-500",
    dropRing: "border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/25",
  },
  rose: {
    label: "Rose",
    tab: "bg-rose-500",
    iconBg: "bg-rose-500 text-white",
    swatch: "bg-rose-500",
    dropRing: "border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/25",
  },
  slate: {
    label: "Slate",
    tab: "bg-slate-600",
    iconBg: "bg-slate-600 text-white",
    swatch: "bg-slate-600",
    dropRing: "border-slate-500 bg-slate-100 ring-2 ring-slate-500/20",
  },
};

const PREMADE_QUESTION_IDS = new Set([
  "q-esl-1",
  "q-esl-2",
  "q-sci-3",
  "q-math-4",
  "q-read-5",
  "q-listen-6",
]);

/**
 * Generates an unambiguous 6-character alphanumeric Room Code guaranteed
 * to contain BOTH uppercase letters and digits (e.g. K7M4P9).
 */
function generateHamScanRoomCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const both = letters + digits;
  const chars: string[] = [
    letters[Math.floor(Math.random() * letters.length)],
    letters[Math.floor(Math.random() * letters.length)],
    digits[Math.floor(Math.random() * digits.length)],
    digits[Math.floor(Math.random() * digits.length)],
    both[Math.floor(Math.random() * both.length)],
    both[Math.floor(Math.random() * both.length)],
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}

const FALLBACK_QUICK_POLL_QUESTION: HamScanQuestion = {
  id: "q-quick-poll-1",
  folderId: "General",
  type: "Multiple Choice",
  text: "Hold up your HamTag card to answer (A, B, C, or D)!",
  options: {
    A: "Choice A",
    B: "Choice B",
    C: "Choice C",
    D: "Choice D",
  },
  correctAnswer: "A",
  explanation: "",
  difficulty: "Medium",
  topic: "Quick Poll",
  cefr: "B1",
  timeLimit: 30,
  points: 100,
};

function isMediaUrlValue(val: any): boolean {
  if (!val || typeof val !== "string") return false;
  const t = val.trim();
  if (!t) return false;
  if (
    t.startsWith("http://") ||
    t.startsWith("https://") ||
    t.startsWith("data:image") ||
    t.startsWith("blob:") ||
    t.startsWith("/assets/") ||
    t.startsWith("/images/")
  ) {
    return true;
  }
  return /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(t);
}

function splitEmbeddedMediaString(rawVal: any): { text: string; media: string } {
  if (!rawVal || typeof rawVal !== "string") return { text: "", media: "" };
  const trimmed = rawVal.trim();
  if (!trimmed) return { text: "", media: "" };

  if (trimmed.includes("|||")) {
    const parts = trimmed
      .split("|||")
      .map((p) => p.trim())
      .filter(Boolean);
    let textPart = "";
    let mediaPart = "";
    for (const p of parts) {
      if (isMediaUrlValue(p)) {
        mediaPart = p;
      } else if (!textPart) {
        textPart = p;
      }
    }
    return { text: textPart, media: mediaPart };
  }

  if (isMediaUrlValue(trimmed)) {
    return { text: "", media: trimmed };
  }

  return { text: trimmed, media: "" };
}

/**
 * Converts Class Rewards (DojoClass[]) into HamScanClass[] and HamScanStudent[]
 * so HamScan automatically uses the teacher's exact classes and students from Class Rewards.
 */
function convertDojoClassesToHamScan(dojoList: DojoClass[]): {
  classes: HamScanClass[];
  students: HamScanStudent[];
} {
  const activeDojo = sortClassesByName(
    (Array.isArray(dojoList) ? dojoList : []).filter(
      (c) => c && !c.deletedAt && !isDefaultMockClasses([c])
    )
  );
  const hsClasses: HamScanClass[] = [];
  const hsStudents: HamScanStudent[] = [];

  activeDojo.forEach((cls) => {
    const classId = String(cls.id);
    hsClasses.push({
      id: classId,
      name: String(cls.name || "Class"),
      grade: String(cls.grade || "Class"),
      subject: String(cls.icon || "🌐"),
      room: "",
      color: "#2563EB",
      createdAt: new Date().toISOString().slice(0, 10),
    });

    const rawStudents = Array.isArray(cls.students) ? cls.students : [];
    const usedNums = new Set<number>();
    const resolvedCardNumbers: (number | null)[] = new Array(rawStudents.length).fill(null);

    // Pass 1: Respect explicit host-assigned HamScan card numbers (1..60) first so fallbacks never steal them
    rawStudents.forEach((stu, idx) => {
      const explicit = Number((stu as any)?.hamscanCardNumber);
      if (Number.isInteger(explicit) && explicit >= 1 && explicit <= 60 && !usedNums.has(explicit)) {
        resolvedCardNumbers[idx] = explicit;
        usedNums.add(explicit);
      }
    });

    // Pass 2: Assign remaining students using their existing number (if valid & unused) or lowest free slot (1..60)
    rawStudents.forEach((stu, idx) => {
      let cardNum = resolvedCardNumbers[idx];
      if (cardNum === null) {
        const fallback =
          typeof stu.number === "number" &&
          Number.isInteger(stu.number) &&
          stu.number >= 1 &&
          stu.number <= 60
            ? stu.number
            : Math.min(60, idx + 1);
        if (!usedNums.has(fallback)) {
          cardNum = fallback;
        } else {
          cardNum = fallback;
          for (let candidate = 1; candidate <= 60; candidate++) {
            if (!usedNums.has(candidate)) {
              cardNum = candidate;
              break;
            }
          }
        }
        usedNums.add(cardNum);
      }

      hsStudents.push({
        id: String(stu.id || `stu-${classId}-${cardNum}`),
        name: String(stu.name || `Student ${cardNum}`),
        studentNumber: `S-${String(cardNum).padStart(2, "0")}`,
        classId,
        cardNumber: cardNum,
        avatarColor: "#2563EB",
        xp: (stu.dollars || 0) * 10,
        streak: 0,
        bestStreak: 0,
        badges: [],
        team: "Alpha Hamsters",
        totalAnswered: 0,
        totalCorrect: 0,
        facePhotoUrl:
          typeof (stu as any)?.facePhotoUrl === "string" && (stu as any).facePhotoUrl.trim()
            ? (stu as any).facePhotoUrl.trim()
            : undefined,
        avatarStyle:
          (stu as any)?.avatarStyle === "face" || (stu as any)?.avatarStyle === "classic"
            ? (stu as any).avatarStyle
            : "cute",
      });
    });
  });

  return { classes: hsClasses, students: hsStudents };
}

type HamScanRemoteCommandType =
  | "reveal"
  | "next"
  | "prev"
  | "reset"
  | "podium"
  | "continue"
  | "close-podium"
  | "fullscreen-on"
  | "fullscreen-off"
  | "image-fullscreen-on"
  | "image-fullscreen-off";

interface CloudRoomState {
  roomCode: string;
  classId?: string;
  updatedAt: number;
  questionIndex: number;
  totalQuestions: number;
  activeQuestion: {
    id: string;
    text: string;
    imageUrl?: string;
    options: Record<AnswerChoice, string>;
    optionImages?: Partial<Record<AnswerChoice, string>>;
    correctAnswer: AnswerChoice;
  };
  revealed: boolean;
  showPodium?: boolean;
  questionFullScreen?: boolean;
  fullscreenImageUrl?: string | null;
  fullscreenImageLabel?: string | null;
  students: {
    id: string;
    name: string;
    cardNumber: number;
  }[];
  responses: Record<string, ScannedResponse>;
  faceSnapshots?: Record<string, StudentFaceSnapshot>;
  phoneConnected?: boolean;
  gameStarted?: boolean;
  phoneJoinedAt?: number;
  lastPhonePingAt?: number;
  remoteCommand?: {
    type: HamScanRemoteCommandType;
    nonce: number;
    imageUrl?: string;
    imageLabel?: string;
  } | null;
}

const HAMSCAN_CLASS_COLOR_THEMES = [
  {
    barBg: "bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600",
    chipActive: "bg-indigo-600 text-white border-indigo-600 shadow-xs",
    chipIdle: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100",
    selectBorder: "border-indigo-300 focus:border-indigo-500 text-indigo-950 bg-white",
    badge: "bg-white/20 text-white border-white/30",
    dot: "#4F46E5",
  },
  {
    barBg: "bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600",
    chipActive: "bg-emerald-600 text-white border-emerald-600 shadow-xs",
    chipIdle: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    selectBorder: "border-emerald-300 focus:border-emerald-500 text-emerald-950 bg-white",
    badge: "bg-white/20 text-white border-white/30",
    dot: "#059669",
  },
  {
    barBg: "bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600",
    chipActive: "bg-violet-600 text-white border-violet-600 shadow-xs",
    chipIdle: "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100",
    selectBorder: "border-violet-300 focus:border-violet-500 text-violet-950 bg-white",
    badge: "bg-white/20 text-white border-white/30",
    dot: "#7C3AED",
  },
  {
    barBg: "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500",
    chipActive: "bg-orange-500 text-white border-orange-500 shadow-xs",
    chipIdle: "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100",
    selectBorder: "border-amber-300 focus:border-orange-500 text-amber-950 bg-white",
    badge: "bg-white/20 text-white border-white/30",
    dot: "#EA580C",
  },
  {
    barBg: "bg-gradient-to-r from-rose-600 via-pink-600 to-fuchsia-600",
    chipActive: "bg-rose-600 text-white border-rose-600 shadow-xs",
    chipIdle: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100",
    selectBorder: "border-rose-300 focus:border-rose-500 text-rose-950 bg-white",
    badge: "bg-white/20 text-white border-white/30",
    dot: "#E11D48",
  },
  {
    barBg: "bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600",
    chipActive: "bg-sky-600 text-white border-sky-600 shadow-xs",
    chipIdle: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100",
    selectBorder: "border-sky-300 focus:border-sky-500 text-sky-950 bg-white",
    badge: "bg-white/20 text-white border-white/30",
    dot: "#0284C7",
  },
];

function getHamScanClassTheme(index: number) {
  const safeIdx = Math.abs(index) % HAMSCAN_CLASS_COLOR_THEMES.length;
  return HAMSCAN_CLASS_COLOR_THEMES[safeIdx];
}

export const HamScan: React.FC<HamScanProps> = ({ onViewChange, initialGame }) => {
  const { user } = useAuth();

  // Detect if launched via QR code (?game=hamscan&scanRoom=XXXXXX) or Room Code Join
  const initialUrlRoom = useMemo(() => {
    if (initialGame?.scanRoom) {
      return String(initialGame.scanRoom).replace(/[^0-9A-Za-z]/g, "").toUpperCase().slice(0, 6);
    }
    if (initialGame?.roomCode) {
      return String(initialGame.roomCode).replace(/[^0-9A-Za-z]/g, "").toUpperCase().slice(0, 6);
    }
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const r =
        params.get("scanRoom") ||
        (params.get("game") === "hamscan" ? params.get("room") || params.get("roomCode") : null);
      if (r) return r.replace(/[^0-9A-Za-z]/g, "").toUpperCase().slice(0, 6);
    }
    return "";
  }, [initialGame]);

  const [activeNav, setActiveNav] = useState<NavSection>("live-session");
  const [classesSubView, setClassesSubView] = useState<"list" | "roster">("list");
  const [hostStage, setHostStage] = useState<HostFlowStage>("setup");
  const hostStageRef = useRef<HostFlowStage>("setup");
  hostStageRef.current = hostStage;
  const qrLobbyOpenedAtRef = useRef<number>(0);

  // Treasure Go–style Live Quiz Setup State
  const [matchFormat, setMatchFormat] = useState<HamScanMatchFormat>("solo");
  const [teamCount, setTeamCount] = useState<number>(2);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(0); // 0 = Off, up to 60 = 1 hr
  const [questionOrder, setQuestionOrder] = useState<HamScanQuestionOrder>("ordered");
  const [remainingTimeSec, setRemainingTimeSec] = useState<number | null>(null);

  // Per-Question Countdown Timer & "Cards Up!" Notice State
  const [questionTimerDurationSec, setQuestionTimerDurationSec] = useState<number>(20);
  const [questionTimerRemainingSec, setQuestionTimerRemainingSec] = useState<number>(20);
  const [isQuestionTimerRunning, setIsQuestionTimerRunning] = useState<boolean>(false);
  const [isCardsUpNoticeVisible, setIsCardsUpNoticeVisible] = useState<boolean>(false);

  // Class Quiz History Modal & Active Live Session Tracking
  const [showClassHistoryModal, setShowClassHistoryModal] = useState<boolean>(false);
  const liveQuizSessionIdRef = useRef<string>(
    `hs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  );
  const liveQuizSessionCreatedAtRef = useRef<number>(Date.now());

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isRosterFullscreenOverlay, setIsRosterFullscreenOverlay] = useState<boolean>(false);
  const [isPhoneScannerMode, setIsPhoneScannerMode] = useState<boolean>(Boolean(initialUrlRoom));
  const [phoneRoomInput, setPhoneRoomInput] = useState<string>(initialUrlRoom);
  const [activePhoneRoomCode, setActivePhoneRoomCode] = useState<string>(initialUrlRoom);
  const [showJoinPhoneModal, setShowJoinPhoneModal] = useState<boolean>(false);
  const [copiedLobbyCode, setCopiedLobbyCode] = useState<boolean>(false);
  const [copiedLobbyLink, setCopiedLobbyLink] = useState<boolean>(false);
  const [newClassStudentsText, setNewClassStudentsText] = useState<string>("");
  const [showAddClassModal, setShowAddClassModal] = useState<boolean>(false);
  const [addClassAutoOpenRoster, setAddClassAutoOpenRoster] = useState<boolean>(true);
  const [editingCardStudentId, setEditingCardStudentId] = useState<string | null>(null);
  const [editingCardValue, setEditingCardValue] = useState<string>("");
  const [cardEditNotice, setCardEditNotice] = useState<{
    tone: "saved" | "error";
    text: string;
  } | null>(null);
  const cardEditNoticeTimerRef = useRef<number | null>(null);
  const cancelCardEditRef = useRef<boolean>(false);
  useEffect(() => {
    return () => {
      if (cardEditNoticeTimerRef.current) {
        window.clearTimeout(cardEditNoticeTimerRef.current);
      }
    };
  }, []);
  const [folderStore, setFolderStore] = useState<ClassFolderStore>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.classFolders);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.folders) && parsed.assignments && typeof parsed.assignments === "object") {
          return {
            folders: parsed.folders,
            assignments: parsed.assignments,
          };
        }
      }
    } catch {}
    return { folders: [], assignments: {} };
  });
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [classSearchQuery, setClassSearchQuery] = useState<string>("");

  // Internal step-back navigation history stack so the Back arrow returns to the previous HamScan action instead of exiting out
  const navHistoryStackRef = useRef<HamScanNavSnapshot[]>([]);
  const lastNavSnapshotRef = useRef<HamScanNavSnapshot>({
    activeNav: "live-session",
    hostStage: "setup",
    classesSubView: "list",
    activeFolderId: null,
  });
  const isRestoringNavBackRef = useRef<boolean>(false);

  useEffect(() => {
    const nextSnap: HamScanNavSnapshot = {
      activeNav,
      hostStage,
      classesSubView,
      activeFolderId,
    };
    const prevSnap = lastNavSnapshotRef.current;
    const same =
      prevSnap.activeNav === nextSnap.activeNav &&
      prevSnap.hostStage === nextSnap.hostStage &&
      prevSnap.classesSubView === nextSnap.classesSubView &&
      prevSnap.activeFolderId === nextSnap.activeFolderId;

    if (same) return;

    if (isRestoringNavBackRef.current) {
      isRestoringNavBackRef.current = false;
      lastNavSnapshotRef.current = nextSnap;
      return;
    }

    navHistoryStackRef.current.push(prevSnap);
    if (navHistoryStackRef.current.length > 30) {
      navHistoryStackRef.current.shift();
    }
    lastNavSnapshotRef.current = nextSnap;
  }, [activeNav, hostStage, classesSubView, activeFolderId]);
  const [showFolderModal, setShowFolderModal] = useState<boolean>(false);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [folderNameInput, setFolderNameInput] = useState<string>("");
  const [folderColorInput, setFolderColorInput] = useState<ClassFolderColor>("blue");
  const [folderSelectedClassIds, setFolderSelectedClassIds] = useState<string[]>([]);
  const [draggedClassId, setDraggedClassId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);
  const [openMoveMenuClassId, setOpenMoveMenuClassId] = useState<string | null>(null);
  const [openFolderMenuId, setOpenFolderMenuId] = useState<string | null>(null);
  const [folderToast, setFolderToast] = useState<{
    message: string;
    prevStore: ClassFolderStore;
    restoreClass?: DojoClass;
    restoreBinEntryId?: string;
    restoreStudent?: { classId: string; student: any };
    prevSelectedClassId?: string;
  } | null>(null);
  const [classToDelete, setClassToDelete] = useState<HamScanClass | null>(null);
  const folderToastTimerRef = useRef<number | null>(null);
  const lastLocalSaveTimeRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.classFolders, JSON.stringify(folderStore));
    } catch {}
  }, [folderStore]);

  useEffect(() => {
    if (!openMoveMenuClassId && !openFolderMenuId) return;
    const handleGlobalClick = () => {
      setOpenMoveMenuClassId(null);
      setOpenFolderMenuId(null);
    };
    window.addEventListener("click", handleGlobalClick);
    return () => window.removeEventListener("click", handleGlobalClick);
  }, [openMoveMenuClassId, openFolderMenuId]);

  // If initialUrlRoom updates dynamically (e.g. entering Room Code from top bar), enter phone scanner mode immediately
  useEffect(() => {
    if (initialUrlRoom) {
      setActivePhoneRoomCode(initialUrlRoom);
      setPhoneRoomInput(initialUrlRoom);
      setIsPhoneScannerMode(true);
    }
  }, [initialUrlRoom]);

  // Load initial Class Rewards classes synchronously (never fall back to hardcoded 6A2/7A1/8B mock classes)
  const initialDojoClasses = useMemo(() => {
    const saved = getBestSavedClasses(user?.uid).filter(
      (c) => c && !c.deletedAt && !isDefaultMockClasses([c])
    );
    return saved;
  }, [user?.uid]);

  const [dojoClassesList, setDojoClassesList] = useState<DojoClass[]>(initialDojoClasses);
  const dojoClassesRef = useRef<DojoClass[]>(initialDojoClasses);

  const initialConverted = useMemo(
    () => convertDojoClassesToHamScan(initialDojoClasses),
    [initialDojoClasses]
  );

  const [classes, setClasses] = useState<HamScanClass[]>(initialConverted.classes);
  const [students, setStudents] = useState<HamScanStudent[]>(initialConverted.students);

  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    try {
      const savedId = localStorage.getItem(STORAGE_KEYS.selectedClassId);
      if (savedId && initialConverted.classes.some((c) => c.id === savedId)) {
        return savedId;
      }
    } catch {}
    return initialConverted.classes[0]?.id || "";
  });

  // Helper to apply authoritative DojoClass updates into HamScan state
  const applyDojoClassesToState = useCallback((rawList: DojoClass[]) => {
    const resolvedDojo = sortClassesByName<DojoClass>(
      rawList.filter((c) => c && !c.deletedAt && !isDefaultMockClasses([c]))
    );
    dojoClassesRef.current = resolvedDojo;
    setDojoClassesList(resolvedDojo);
    const converted = convertDojoClassesToHamScan(resolvedDojo);
    setClasses(converted.classes);
    setStudents(converted.students);
    setSelectedClassId((prev) => {
      if (prev && converted.classes.some((c) => c.id === prev)) {
        return prev;
      }
      try {
        const savedId = localStorage.getItem(STORAGE_KEYS.selectedClassId);
        if (savedId && converted.classes.some((c) => c.id === savedId)) {
          return savedId;
        }
      } catch {}
      return converted.classes[0]?.id || "";
    });
  }, []);

  // Synchronize with Class Rewards across LocalStorage, IndexedDB, Server, Firestore (real-time), and BroadcastChannel
  useEffect(() => {
    let cancelled = false;

    const syncFromClassRewards = async () => {
      const uid = user?.uid;
      const email = user?.email;

      const localScan = scanAllLocalClassBackups<DojoClass>(uid, isDefaultMockClasses);
      const localIntentionalEmpty = getLocalIntentionalEmpty(uid);
      const localUpdatedAt = Math.max(
        localScan?.updatedAt || 0,
        getLocalClassUpdatedAt(uid)
      );
      const localSnapshot =
        localScan && Array.isArray(localScan.classes) && localScan.classes.length > 0
          ? {
              userId: uid || undefined,
              email: email || undefined,
              classes: localScan.classes,
              updatedAt: localUpdatedAt,
              intentionalEmptyReset: false,
            }
          : localIntentionalEmpty
          ? {
              userId: uid || undefined,
              email: email || undefined,
              classes: [],
              updatedAt: localUpdatedAt,
              intentionalEmptyReset: true,
            }
          : null;

      const [idbSnap, serverSnap, cloudResult] = await Promise.all([
        readClassSnapshotFromIDB(uid).catch(() => null),
        uid || email ? fetchClassSnapshotFromServer(uid, email).catch(() => null) : Promise.resolve(null),
        uid ? fetchClassSnapshotFromFirestore(uid, 3500).catch(() => null) : Promise.resolve(null),
      ]);

      if (cancelled) return;

      const winner = pickBestClassSnapshot<DojoClass>(
        [
          { source: "firestore", snapshot: (cloudResult?.snapshot as any) || null },
          { source: "server", snapshot: (serverSnap as any) || null },
          { source: "idb", snapshot: (idbSnap as any) || null },
          { source: "local", snapshot: localSnapshot },
        ],
        isDefaultMockClasses
      );

      if (winner) {
        const winningTime = Number(winner.snapshot.updatedAt) || 0;
        if (winningTime > 0 && winningTime < lastLocalSaveTimeRef.current - 500) {
          return;
        }
        lastLocalSaveTimeRef.current = Math.max(lastLocalSaveTimeRef.current, winningTime);
        if (
          winner.snapshot.classes.length === 0 &&
          winner.snapshot.intentionalEmptyReset
        ) {
          applyDojoClassesToState([]);
        } else {
          applyDojoClassesToState(winner.snapshot.classes);
        }
      } else {
        const savedFallback = getBestSavedClasses(uid);
        applyDojoClassesToState(savedFallback);
      }
    };

    syncFromClassRewards();

    // Real-time BroadcastChannel listener for instant two-way sync with Class Rewards
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel("hamster_classes_sync");
        bc.onmessage = (ev) => {
          if (cancelled || !ev?.data || ev.data.source === "hamscan") return;
          const incoming = Array.isArray(ev.data.classes) ? (ev.data.classes as DojoClass[]) : null;
          if (!incoming) return;
          const incomingTime = Number(ev.data.updatedAt) || Date.now();
          if (incomingTime + 500 < lastLocalSaveTimeRef.current) return;
          lastLocalSaveTimeRef.current = Math.max(lastLocalSaveTimeRef.current, incomingTime);
          applyDojoClassesToState(incoming);
        };
      } catch {}
    }

    // Real-time Firestore listener so additions/edits/deletions in Class Rewards reflect immediately
    let unsubFirestore: (() => void) | null = null;
    if (user?.uid) {
      const userDocRef = doc(db, "userClassData", user.uid);
      unsubFirestore = onSnapshot(
        userDocRef,
        (snap) => {
          if (cancelled || !snap.exists()) return;
          const data = snap.data();
          if (!data || !Array.isArray(data.classes)) return;

          const remoteUpdatedAt = Number(data.updatedAt) || 0;
          const remoteIntentionalEmpty = Boolean(data.intentionalEmptyReset);
          const remoteClasses = data.classes as DojoClass[];

          if (remoteClasses.length === 0 && !remoteIntentionalEmpty) return;
          if (
            remoteClasses.length > 0 &&
            isDefaultMockClasses(remoteClasses) &&
            dojoClassesRef.current.length > 0 &&
            !isDefaultMockClasses(dojoClassesRef.current)
          ) {
            return;
          }
          if (
            dojoClassesRef.current.length > 0 &&
            remoteUpdatedAt > 0 &&
            remoteUpdatedAt + 500 < lastLocalSaveTimeRef.current
          ) {
            return;
          }

          lastLocalSaveTimeRef.current = Math.max(
            lastLocalSaveTimeRef.current,
            remoteUpdatedAt || Date.now()
          );
          applyDojoClassesToState(remoteClasses);
        },
        () => {}
      );
    }

    return () => {
      cancelled = true;
      unsubFirestore?.();
      try {
        bc?.close();
      } catch {}
    };
  }, [user?.uid, user?.email, applyDojoClassesToState]);

  useEffect(() => {
    if (!selectedClassId) return;
    try {
      localStorage.setItem(STORAGE_KEYS.selectedClassId, selectedClassId);
    } catch {}
  }, [selectedClassId]);

  // Persist any class/student additions or deletions made inside HamScan back to Class Rewards
  const persistUpdatedDojoClasses = useCallback(
    (
      nextDojoList: DojoClass[],
      options?: { intentionalEmptyReset?: boolean; deletedClass?: DojoClass }
    ) => {
      const sorted = sortClassesByName<DojoClass>(nextDojoList);
      const isIntentionalEmpty = Boolean(
        sorted.length === 0 && options?.intentionalEmptyReset
      );
      const now = Date.now();
      lastLocalSaveTimeRef.current = now;

      dojoClassesRef.current = sorted;
      setDojoClassesList(sorted);
      const converted = convertDojoClassesToHamScan(sorted);
      setClasses(converted.classes);
      setStudents(converted.students);

      // Keep Class Rewards Bin in sync when a class is deleted from HamScan
      let nextDeletedClasses: any[] | undefined;
      if (options?.deletedClass) {
        try {
          const rawBin = localStorage.getItem(BIN_STORAGE_KEY);
          const parsedBin = rawBin ? JSON.parse(rawBin) : [];
          const existingBin = Array.isArray(parsedBin) ? parsedBin : [];
          nextDeletedClasses = [
            { ...options.deletedClass, deletedAt: now },
            ...existingBin.filter((c: any) => c && c.id !== options.deletedClass!.id),
          ];
          localStorage.setItem(BIN_STORAGE_KEY, JSON.stringify(nextDeletedClasses));
        } catch {}
      }

      const uid = user?.uid;
      const email = user?.email;
      saveClassesToLocalStorage(sorted, uid, now, isIntentionalEmpty);
      writeClassSnapshotToIDB(uid, {
        userId: uid || undefined,
        email: email || undefined,
        classes: sorted,
        ...(nextDeletedClasses ? { deletedClasses: nextDeletedClasses } : {}),
        updatedAt: now,
        intentionalEmptyReset: isIntentionalEmpty,
      }).catch(() => {});

      // Notify Class Rewards immediately in same browser/other tabs
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel("hamster_classes_sync");
          bc.postMessage({
            source: "hamscan",
            classes: sorted,
            updatedAt: now,
            intentionalEmptyReset: isIntentionalEmpty,
            ...(nextDeletedClasses ? { deletedClasses: nextDeletedClasses } : {}),
          });
          bc.close();
        } catch {}
      }

      if (uid && !user?.isAnonymous) {
        pushClassSnapshotToServerReliable(uid, {
          email,
          classes: sorted,
          ...(nextDeletedClasses ? { deletedClasses: nextDeletedClasses } : {}),
          updatedAt: now,
          intentionalEmptyReset: isIntentionalEmpty,
        }).catch(() => {});
        syncClassSnapshotToFirestore(uid, {
          classes: sorted,
          ...(nextDeletedClasses ? { deletedClasses: nextDeletedClasses } : {}),
          updatedAt: now,
          intentionalEmptyReset: isIntentionalEmpty,
        }).catch(() => {});
      }
    },
    [user?.uid, user?.email, user?.isAnonymous]
  );

  // Track native Fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  // Interactive Middle Split Slider between Questions Panel and Student Roster Panel (32% to 78%)
  const [questionSplitPct, setQuestionSplitPct] = useState<number>(62);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDraggingSplit) return;

    const handlePointerMove = (e: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(78, Math.max(32, Math.round(rawPct * 2) / 2));
      setQuestionSplitPct(clamped);
    };

    const handlePointerUp = () => {
      setIsDraggingSplit(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isDraggingSplit]);

  // Do not preload previous quiz questions when opening HamScan (start fresh unless launched with initialGame)
  const [questions, setQuestions] = useState<HamScanQuestion[]>([]);

  // Host Live Session State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [hideStudentAnswers, setHideStudentAnswers] = useState<boolean>(true);
  const [showRevealOverlay, setShowRevealOverlay] = useState<boolean>(false);
  const showRevealOverlayRef = useRef<boolean>(false);
  showRevealOverlayRef.current = showRevealOverlay;
  const [studentAnswersRevealedByQ, setStudentAnswersRevealedByQ] = useState<
    Record<string, boolean>
  >({});
  const [showPodiumOverlay, setShowPodiumOverlay] = useState<boolean>(false);
  const [isQuizEndedForPodium, setIsQuizEndedForPodium] = useState<boolean>(false);
  const [isQuestionOnlyFullScreen, setIsQuestionOnlyFullScreen] = useState<boolean>(false);
  const [hostFullscreenImage, setHostFullscreenImage] = useState<{
    url: string;
    label?: string;
  } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const soundEnabledRef = useRef<boolean>(true);
  soundEnabledRef.current = soundEnabled;
  const [excludedStudentIds, setExcludedStudentIds] = useState<string[]>([]);
  const [allowRescanUpdate] = useState<boolean>(false);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [confettiMode, setConfettiMode] = useState<"normal" | "mega">("normal");
  const [confettiRecycling, setConfettiRecycling] = useState<boolean>(false);
  const confettiRecycleTimerRef = useRef<number | null>(null);
  const confettiHideTimerRef = useRef<number | null>(null);
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (initialUrlRoom) return initialUrlRoom;
    return generateHamScanRoomCode();
  });

  // Reset student exclusions & session-only face snapshots whenever teacher selects a different class
  const prevSelectedClassIdRef = useRef<string>(selectedClassId);
  useEffect(() => {
    if (prevSelectedClassIdRef.current !== selectedClassId) {
      prevSelectedClassIdRef.current = selectedClassId;
      setExcludedStudentIds([]);
      setFaceSnapshots({});
    }
  }, [selectedClassId]);

  const handleToggleExcludeStudent = useCallback((studentId: string) => {
    setExcludedStudentIds((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  }, []);

  const [sessionResults, setSessionResults] = useState<Record<string, QuestionSessionResult>>({});
  // Session-only student face portraits (in memory only — never written to Firestore or localStorage)
  const [faceSnapshots, setFaceSnapshots] = useState<Record<string, StudentFaceSnapshot>>({});
  const [phoneConnected, setPhoneConnected] = useState<boolean>(false);
  const [lastPhonePingAt, setLastPhonePingAt] = useState<number | null>(null);
  const lastProcessedCommandNonceRef = useRef<number>(0);

  // Class Roster Inline Add Student State
  const [newClassName, setNewClassName] = useState("");
  const [newStudentName, setNewStudentName] = useState("");
  const [bulkStudentsText, setBulkStudentsText] = useState("");
  const [showBulkAddStudents, setShowBulkAddStudents] = useState(false);

  // Reset per-question timer cleanly whenever switching questions or leaving Live Quiz
  useEffect(() => {
    setIsQuestionTimerRunning(false);
    setQuestionTimerRemainingSec(questionTimerDurationSec);
    setIsCardsUpNoticeVisible(false);
  }, [currentQuestionIndex, hostStage, activeNav]); // eslint-disable-line react-hooks/exhaustive-deps

  // Per-Question Countdown Loop -> ticks on final 5s and plays bell + shows "Cards Up!" notice at 00:00
  useEffect(() => {
    if (
      activeNav !== "live-session" ||
      hostStage !== "live-quiz" ||
      !isQuestionTimerRunning
    ) {
      return;
    }
    const timerId = window.setInterval(() => {
      setQuestionTimerRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          setIsQuestionTimerRunning(false);
          setIsCardsUpNoticeVisible(true);
          playCardsUpBellSound(soundEnabledRef.current);
          return 0;
        }
        const nextSec = prev - 1;
        if (nextSec <= 5) {
          playTimerTickSound(nextSec, soundEnabledRef.current);
        }
        return nextSec;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [activeNav, hostStage, isQuestionTimerRunning]);

  // Adjust timer via Host + / - controls (works before, during, or after countdown)
  const handleAdjustQuestionTimer = useCallback(
    (deltaSec: number) => {
      if (isQuestionTimerRunning) {
        setQuestionTimerRemainingSec((prev) => Math.max(1, Math.min(600, prev + deltaSec)));
        if (deltaSec > 0) setIsCardsUpNoticeVisible(false);
        return;
      }
      if (isCardsUpNoticeVisible && deltaSec > 0) {
        setIsCardsUpNoticeVisible(false);
        setQuestionTimerRemainingSec(deltaSec);
        return;
      }
      setQuestionTimerDurationSec((prevDur) => {
        const nextDur = Math.max(5, Math.min(600, prevDur + deltaSec));
        setQuestionTimerRemainingSec(nextDur);
        return nextDur;
      });
    },
    [isQuestionTimerRunning, isCardsUpNoticeVisible]
  );

  // Live Quiz Session Timer (kept for compatibility if timeLimitMinutes is ever set)
  useEffect(() => {
    if (activeNav !== "live-session" || hostStage !== "live-quiz" || timeLimitMinutes <= 0) {
      return;
    }
    setRemainingTimeSec((prev) => (prev === null ? timeLimitMinutes * 60 : prev));
    const timerId = window.setInterval(() => {
      setRemainingTimeSec((prev) => {
        if (prev === null) return timeLimitMinutes * 60;
        return prev > 0 ? prev - 1 : 0;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [activeNav, hostStage, timeLimitMinutes]);

  // Import custom questions if launched from Universal Game Creator / Library / GameModeModal
  useEffect(() => {
    const rawCustom = initialGame?.customQuestions || initialGame?.questions;
    const rawCards = Array.isArray(initialGame?.cards) ? initialGame.cards : [];
    const topicTitle = String(
      initialGame?.title || initialGame?.name || initialGame?.topic || "Custom"
    );

    if (
      rawCards.length > 0 &&
      (!Array.isArray(rawCustom) ||
        rawCustom.length === 0 ||
        isCollapsedFlashcardFallback(rawCustom, rawCards))
    ) {
      const fromCards = adaptCardsToHamScanQuestions(
        rawCards,
        topicTitle,
        String(initialGame?.id || "cards")
      );
      if (fromCards.length > 0) {
        setQuestions(fromCards);
        setCurrentQuestionIndex(0);
        return;
      }
    }

    if (Array.isArray(rawCustom) && rawCustom.length > 0) {
      const converted: HamScanQuestion[] = rawCustom
        .map((q: any, idx: number) => {
          const rawPrompt = String(q?.question || q?.text || q?.prompt || "").trim();
          const parsedPrompt = splitEmbeddedMediaString(rawPrompt);
          const promptImage =
            (typeof q?.image === "string" && q.image.trim()) ||
            (typeof q?.imageUrl === "string" && q.imageUrl.trim()) ||
            (typeof q?.mediaUrl === "string" && q.mediaUrl.trim()) ||
            (typeof q?.gifUrl === "string" && q.gifUrl.trim()) ||
            parsedPrompt.media ||
            "";
          const text = parsedPrompt.text || (promptImage ? `Question ${idx + 1}` : "");

          const rawOpts =
            Array.isArray(q?.rawOptions) && q.rawOptions.length > 0
              ? q.rawOptions
              : Array.isArray(q?.options)
              ? q.options
              : [];
          const optImgsArr = Array.isArray(q?.optionImages) ? q.optionImages : [];

          const letters: AnswerChoice[] = ["A", "B", "C", "D"];
          const optionsMap: Record<AnswerChoice, string> = { A: "", B: "", C: "", D: "" };
          const optionImagesMap: Partial<Record<AnswerChoice, string>> = {};

          letters.forEach((letter, i) => {
            const rawOpt = rawOpts[i];
            let rawText = "";
            let explicitImg = typeof optImgsArr[i] === "string" ? optImgsArr[i].trim() : "";

            if (typeof rawOpt === "string") {
              rawText = rawOpt.trim();
            } else if (rawOpt && typeof rawOpt === "object") {
              rawText = String(rawOpt.text || "").trim();
              if (!explicitImg) {
                explicitImg = String(
                  rawOpt.image || rawOpt.imageUrl || rawOpt.media || rawOpt.gifUrl || ""
                ).trim();
              }
            }

            const parsedOpt = splitEmbeddedMediaString(rawText);
            const finalImg = explicitImg || parsedOpt.media || "";
            const finalText = parsedOpt.text || "";

            if (finalImg) {
              optionImagesMap[letter] = finalImg;
            }
            optionsMap[letter] = finalText;
          });

          if (
            !text &&
            !promptImage &&
            !optionsMap.A &&
            !optionsMap.B &&
            !optionImagesMap.A &&
            !optionImagesMap.B
          ) {
            return null;
          }

          let corr: AnswerChoice = "A";
          if (typeof q?.answerIndex === "number" && letters[q.answerIndex]) {
            corr = letters[q.answerIndex];
          } else if (typeof q?.correctIndex === "number" && letters[q.correctIndex]) {
            corr = letters[q.correctIndex];
          } else if (typeof q?.correct === "number" && letters[q.correct]) {
            corr = letters[q.correct];
          } else if (typeof q?.correctAnswer === "string") {
            const up = q.correctAnswer.trim().toUpperCase();
            if (letters.includes(up as AnswerChoice)) {
              corr = up as AnswerChoice;
            } else {
              const matchIdx = rawOpts.findIndex(
                (o: any) =>
                  String(typeof o === "string" ? o : o?.text || "").trim() ===
                  q.correctAnswer.trim()
              );
              if (matchIdx >= 0 && letters[matchIdx]) corr = letters[matchIdx];
            }
          } else if (typeof q?.correctAnswerText === "string" && q.correctAnswerText.trim()) {
            const matchIdx = rawOpts.findIndex(
              (o: any) =>
                String(typeof o === "string" ? o : o?.text || "").trim() ===
                q.correctAnswerText.trim()
            );
            if (matchIdx >= 0 && letters[matchIdx]) corr = letters[matchIdx];
          }

          return {
            id: `q-custom-${idx}-${Date.now()}`,
            folderId: "General",
            type: "Multiple Choice" as const,
            text,
            imageUrl: promptImage || undefined,
            options: optionsMap,
            optionImages: Object.keys(optionImagesMap).length > 0 ? optionImagesMap : undefined,
            correctAnswer: corr,
            explanation: "",
            difficulty: "Medium" as const,
            topic: topicTitle,
            cefr: "B1" as const,
            timeLimit: 30,
            points: 100,
          };
        })
        .filter(Boolean) as HamScanQuestion[];

      if (converted.length > 0) {
        setQuestions(balanceHamScanQuestions(converted));
        setCurrentQuestionIndex(0);
      }
    }
  }, [initialGame]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const excludedStudentSet = useMemo(
    () => new Set(excludedStudentIds),
    [excludedStudentIds]
  );

  const allClassStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClass?.id)
        .sort((a, b) => a.cardNumber - b.cardNumber),
    [students, activeClass]
  );

  // Active Live Quiz roster (respects teacher's per-student inclusion/exclusion selection)
  const classStudents = useMemo(
    () => allClassStudents.filter((s) => !excludedStudentSet.has(s.id)),
    [allClassStudents, excludedStudentSet]
  );

  const effectiveQuestions = useMemo(
    () => (questions.length > 0 ? questions : [FALLBACK_QUICK_POLL_QUESTION]),
    [questions]
  );

  const activeQuestion =
    effectiveQuestions[
      Math.min(currentQuestionIndex, Math.max(0, effectiveQuestions.length - 1))
    ] || FALLBACK_QUICK_POLL_QUESTION;

  const currentQuestionResult: QuestionSessionResult = useMemo(() => {
    if (!activeQuestion) {
      return { questionId: "", responses: {}, revealed: false, startedAt: Date.now() };
    }
    return (
      sessionResults[activeQuestion.id] || {
        questionId: activeQuestion.id,
        responses: {},
        revealed: false,
        startedAt: Date.now(),
      }
    );
  }, [sessionResults, activeQuestion]);

  const handleRecordScannedResponses = useCallback(
    (batch: ScannedResponse[]) => {
      if (!activeQuestion) return;
      let playedPop = false;
      setSessionResults((prev) => {
        const existing = prev[activeQuestion.id] || {
          questionId: activeQuestion.id,
          responses: {},
          revealed: false,
          startedAt: Date.now(),
        };
        const nextResponses = { ...existing.responses };
        let changed = false;
        batch.forEach((item) => {
          const matchedStu = classStudents.find((s) => s.cardNumber === item.cardNumber);
          const targetId = matchedStu ? matchedStu.id : item.studentId || `card_${item.cardNumber}`;
          const curr =
            nextResponses[targetId] ||
            Object.values(nextResponses).find((r) => r.cardNumber === item.cardNumber);
          // First-scan lock: once a student's card is scanned, re-scanning cannot change the answer
          if (curr && !item.isManualOverride) {
            return;
          }
          if (!curr || curr.answer !== item.answer) {
            changed = true;
          }
          nextResponses[targetId] = {
            ...item,
            studentId: targetId,
          };
        });

        if (!changed) return prev;
        if (!playedPop) {
          playedPop = true;
          playCardScannedPopSound(soundEnabledRef.current);
        }

        return {
          ...prev,
          [activeQuestion.id]: {
            ...existing,
            responses: nextResponses,
          },
        };
      });
    },
    [activeQuestion, classStudents]
  );

  // Persist scored quiz session into the selected class's Quiz History (Firestore + localStorage)
  const persistCurrentQuizHistorySnapshot = useCallback(
    (resultsOverride?: Record<string, QuestionSessionResult>) => {
      if (!activeClass || classStudents.length === 0) return;
      const resultsMap = resultsOverride || sessionResults;

      const scoredQuestions = effectiveQuestions
        .map((q, idx) => ({ q, idx }))
        .filter(({ q }) => {
          const r = resultsMap[q.id];
          if (!r) return false;
          return r.revealed || Object.keys(r.responses || {}).length > 0;
        });

      if (scoredQuestions.length === 0) return;

      const quizTitle =
        (typeof initialGame?.title === "string" && initialGame.title.trim()) ||
        (effectiveQuestions[0]?.type
          ? `${effectiveQuestions[0].type} Quiz`
          : "Live Quiz");

      const historySession: HamScanQuizHistorySession = {
        id: liveQuizSessionIdRef.current,
        classId: activeClass.id,
        className: activeClass.name,
        quizTitle,
        createdAt: liveQuizSessionCreatedAtRef.current,
        updatedAt: Date.now(),
        questions: scoredQuestions.map(({ q, idx }) => ({
          id: q.id,
          index: idx,
          text: q.text || `Question ${idx + 1}`,
          correctAnswer: q.correctAnswer,
        })),
        students: classStudents.map((stu) => {
          const answers: Record<string, AnswerChoice | null> = {};
          scoredQuestions.forEach(({ q }) => {
            const respMap = resultsMap[q.id]?.responses || {};
            const resp =
              respMap[stu.id] ||
              Object.values(respMap).find((r) => r.cardNumber === stu.cardNumber);
            answers[q.id] = resp ? resp.answer : null;
          });
          return {
            studentId: stu.id,
            studentName: stu.name,
            cardNumber: stu.cardNumber,
            answers,
          };
        }),
      };

      void saveHamScanQuizHistorySession(user?.uid, historySession);
    },
    [activeClass, classStudents, effectiveQuestions, initialGame?.title, sessionResults, user?.uid]
  );

  const isCurrentStudentAnswersRevealed = Boolean(
    activeQuestion && studentAnswersRevealedByQ[activeQuestion.id]
  );

  const handleToggleReveal = useCallback(
    (forceState?: boolean) => {
      if (!activeQuestion) return;
      const isCurrentlyRevealed = currentQuestionResult.revealed;
      const nextRevealed =
        typeof forceState === "boolean" ? forceState : !isCurrentlyRevealed;

      if (!nextRevealed) {
        setSessionResults((prev) => {
          const existing = prev[activeQuestion.id] || {
            questionId: activeQuestion.id,
            responses: {},
            revealed: false,
            startedAt: Date.now(),
          };
          return {
            ...prev,
            [activeQuestion.id]: {
              ...existing,
              revealed: false,
            },
          };
        });
        setStudentAnswersRevealedByQ((prev) => {
          if (!prev[activeQuestion.id]) return prev;
          const next = { ...prev };
          delete next[activeQuestion.id];
          return next;
        });
        setShowRevealOverlay(false);
        setShowPodiumOverlay(false);
        return;
      }

      // Step 2: If A/B/C/D options are already revealed, reveal the students' answers next!
      if (isCurrentlyRevealed && !showRevealOverlayRef.current) {
        setIsQuestionTimerRunning(false);
        setIsCardsUpNoticeVisible(false);
        setShowPodiumOverlay(false);
        setIsQuizEndedForPodium(false);
        setStudentAnswersRevealedByQ((prev) => ({
          ...prev,
          [activeQuestion.id]: true,
        }));
        setShowRevealOverlay(true);
        return;
      }

      // Step 1: First reveal highlights the correct option in A/B/C/D ONLY (keep student answers hidden until next click)
      if (!isCurrentlyRevealed) {
        let updatedResultsSnapshot: Record<string, QuestionSessionResult> | null = null;
        setSessionResults((prev) => {
          const existing = prev[activeQuestion.id] || {
            questionId: activeQuestion.id,
            responses: {},
            revealed: false,
            startedAt: Date.now(),
          };
          const nextMap = {
            ...prev,
            [activeQuestion.id]: {
              ...existing,
              revealed: true,
            },
          };
          updatedResultsSnapshot = nextMap;
          return nextMap;
        });
        setStudentAnswersRevealedByQ((prev) => {
          if (!prev[activeQuestion.id]) return prev;
          const next = { ...prev };
          delete next[activeQuestion.id];
          return next;
        });
        setIsQuestionTimerRunning(false);
        setIsCardsUpNoticeVisible(false);
        setShowPodiumOverlay(false);
        setIsQuizEndedForPodium(false);
        setShowRevealOverlay(false);
        playRevealCorrectSound(1, soundEnabledRef.current);
        // Save quiz history table snapshot immediately on reveal
        window.setTimeout(() => {
          persistCurrentQuizHistorySnapshot(updatedResultsSnapshot || undefined);
        }, 50);
      }
    },
    [activeQuestion, currentQuestionResult.revealed, persistCurrentQuizHistorySnapshot]
  );

  const triggerHostConfetti = useCallback((mode: "normal" | "mega" = "normal") => {
    if (confettiRecycleTimerRef.current) {
      window.clearTimeout(confettiRecycleTimerRef.current);
    }
    if (confettiHideTimerRef.current) {
      window.clearTimeout(confettiHideTimerRef.current);
    }
    setConfettiMode(mode);
    setConfettiRecycling(mode === "mega");
    setShowConfetti(true);
    if (mode === "mega") {
      confettiRecycleTimerRef.current = window.setTimeout(() => {
        setConfettiRecycling(false);
      }, 6000);
      confettiHideTimerRef.current = window.setTimeout(() => {
        setShowConfetti(false);
      }, 10500);
    } else {
      confettiHideTimerRef.current = window.setTimeout(() => {
        setShowConfetti(false);
      }, 3600);
    }
  }, []);

  const handleOpenPodiumOverlay = useCallback(() => {
    setShowRevealOverlay(false);
    setShowPodiumOverlay(true);
    setShowConfetti(false);
    persistCurrentQuizHistorySnapshot();
  }, [persistCurrentQuizHistorySnapshot]);

  const handleEndQuizToPodium = useCallback(() => {
    unlockHamScanAudio();
    setIsQuestionTimerRunning(false);
    setIsCardsUpNoticeVisible(false);
    setIsQuizEndedForPodium(true);
    handleOpenPodiumOverlay();
  }, [handleOpenPodiumOverlay]);

  const handleContinueToNextQuestion = useCallback(() => {
    persistCurrentQuizHistorySnapshot();
    setShowRevealOverlay(false);
    setShowPodiumOverlay(false);
    setIsQuizEndedForPodium(false);
    setIsCardsUpNoticeVisible(false);
    playQuestionChangeSound(soundEnabledRef.current);
    setCurrentQuestionIndex((prev) =>
      Math.min(effectiveQuestions.length - 1, prev + 1)
    );
  }, [effectiveQuestions.length, persistCurrentQuizHistorySnapshot]);

  const hostRealtimeRef = useRef<ClassroomRealtimeClient | null>(null);
  const hostPeerIdRef = useRef<string>(
    `host_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`
  );

  // Stable refs so realtime socket/P2P never tears down when questions or reveal state change
  const activeQuestionRef = useRef<HamScanQuestion | undefined>(activeQuestion);
  activeQuestionRef.current = activeQuestion;
  const classStudentsRef = useRef<HamScanStudent[]>(classStudents);
  classStudentsRef.current = classStudents;
  const effectiveQuestionsLenRef = useRef<number>(effectiveQuestions.length);
  effectiveQuestionsLenRef.current = effectiveQuestions.length;
  const currentQuestionIndexRef = useRef<number>(currentQuestionIndex);
  currentQuestionIndexRef.current = currentQuestionIndex;
  const currentQuestionResultRef = useRef<QuestionSessionResult>(currentQuestionResult);
  currentQuestionResultRef.current = currentQuestionResult;
  const showPodiumOverlayRef = useRef<boolean>(showPodiumOverlay);
  showPodiumOverlayRef.current = showPodiumOverlay;
  const isQuestionOnlyFullScreenRef = useRef<boolean>(isQuestionOnlyFullScreen);
  isQuestionOnlyFullScreenRef.current = isQuestionOnlyFullScreen;
  const hostFullscreenImageRef = useRef<{ url: string; label?: string } | null>(hostFullscreenImage);
  hostFullscreenImageRef.current = hostFullscreenImage;
  const handleToggleRevealRef = useRef(handleToggleReveal);
  handleToggleRevealRef.current = handleToggleReveal;
  const handleOpenPodiumRef = useRef(handleOpenPodiumOverlay);
  handleOpenPodiumRef.current = handleOpenPodiumOverlay;
  const handleContinueNextRef = useRef(handleContinueToNextQuestion);
  handleContinueNextRef.current = handleContinueToNextQuestion;

  // Clear host full-screen image lightbox when switching questions or opening overlays
  useEffect(() => {
    setHostFullscreenImage(null);
  }, [currentQuestionIndex, showRevealOverlay, showPodiumOverlay, hostStage]);

  // Allow Escape key to dismiss host full-screen image or exit full-screen question presentation
  useEffect(() => {
    if (isPhoneScannerMode) return;
    if (!hostFullscreenImage && !isQuestionOnlyFullScreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (hostFullscreenImageRef.current) {
        setHostFullscreenImage(null);
      } else if (isQuestionOnlyFullScreenRef.current) {
        setIsQuestionOnlyFullScreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPhoneScannerMode, hostFullscreenImage, isQuestionOnlyFullScreen]);

  const activeClassIdRef = useRef<string>("");
  activeClassIdRef.current = activeClass?.id || selectedClassId || "";

  const buildHostSnapshotPayload = useCallback(
    (override?: Partial<CloudRoomState>): Partial<CloudRoomState> | null => {
      const q = activeQuestionRef.current;
      if (!q || !roomCode) return null;
      const cleanOptionImages: Partial<Record<AnswerChoice, string>> = {};
      if (q.optionImages) {
        (["A", "B", "C", "D"] as AnswerChoice[]).forEach((letter) => {
          const val = q.optionImages?.[letter];
          if (typeof val === "string" && val.trim()) {
            cleanOptionImages[letter] = val.trim();
          }
        });
      }
      const cleanQuestionImg =
        typeof q.imageUrl === "string" && q.imageUrl.trim() ? q.imageUrl.trim() : "";

      return {
        roomCode,
        classId: activeClassIdRef.current || undefined,
        updatedAt: Date.now(),
        questionIndex: currentQuestionIndexRef.current,
        totalQuestions: effectiveQuestionsLenRef.current,
        activeQuestion: {
          id: q.id,
          text: q.text,
          ...(cleanQuestionImg ? { imageUrl: cleanQuestionImg } : {}),
          options: q.options,
          ...(Object.keys(cleanOptionImages).length > 0
            ? { optionImages: cleanOptionImages }
            : {}),
          correctAnswer: q.correctAnswer,
        },
        revealed: currentQuestionResultRef.current.revealed,
        showPodium: showPodiumOverlayRef.current,
        questionFullScreen: isQuestionOnlyFullScreenRef.current,
        fullscreenImageUrl: hostFullscreenImageRef.current?.url || null,
        fullscreenImageLabel: hostFullscreenImageRef.current?.label || null,
        students: classStudentsRef.current.map((s) => ({
          id: s.id,
          name: s.name,
          cardNumber: s.cardNumber,
        })),
        responses: currentQuestionResultRef.current.responses,
        ...(hostStageRef.current === "live-quiz" ? { gameStarted: true } : {}),
        ...override,
      };
    },
    [roomCode]
  );

  const pushHostStateToPeers = useCallback(
    (opts?: { clearResponses?: boolean; includeHttpFallback?: boolean; override?: Partial<CloudRoomState> }) => {
      if (isPhoneScannerMode || !roomCode) return;
      const payload = buildHostSnapshotPayload(opts?.override);
      if (!payload) return;

      // 1. Instant Direct Wi-Fi / 4G-5G Hotspot P2P (~1-6ms) + TCP_NODELAY WebSocket (~15-35ms)
      hostRealtimeRef.current?.broadcastFromHost({
        type: "host_state",
        roomCode,
        room: payload,
        ...(opts?.clearResponses ? { clearResponses: true } : {}),
      });

      // 2. Same-browser BroadcastChannel
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
          bc.postMessage({ type: "room_state", room: payload });
          bc.close();
        } catch {}
      }

      // 3. Authoritative Express memory warm-up (runs on question/roster/reveal change, never on every scan)
      if (opts?.includeHttpFallback !== false) {
        fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            isHostSnapshot: true,
            ...(opts?.clearResponses ? { clearResponses: true, forceEmptyResponses: true } : {}),
          }),
        }).catch(() => {});

        // Persist room metadata to Firestore only on question/roster/reveal transitions (prevents scan write storms)
        const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
        setDoc(roomDocRef, payload, { merge: true }).catch(() => {});
      }
    },
    [isPhoneScannerMode, roomCode, buildHostSnapshotPayload]
  );
  const pushHostStateToPeersRef = useRef(pushHostStateToPeers);
  pushHostStateToPeersRef.current = pushHostStateToPeers;

  const handleClearCurrentQuestionResponses = useCallback(() => {
    if (!activeQuestion) return;
    setShowRevealOverlay(false);
    setShowPodiumOverlay(false);
    setStudentAnswersRevealedByQ((prev) => {
      if (!prev[activeQuestion.id]) return prev;
      const next = { ...prev };
      delete next[activeQuestion.id];
      return next;
    });
    setSessionResults((prev) => ({
      ...prev,
      [activeQuestion.id]: {
        questionId: activeQuestion.id,
        responses: {},
        revealed: false,
        startedAt: Date.now(),
      },
    }));
    if (roomCode && !isPhoneScannerMode) {
      pushHostStateToPeersRef.current({
        clearResponses: true,
        includeHttpFallback: true,
        override: { responses: {}, revealed: false, showPodium: false },
      });
    }
  }, [activeQuestion, roomCode, isPhoneScannerMode]);
  const handleClearResponsesRef = useRef(handleClearCurrentQuestionResponses);
  handleClearResponsesRef.current = handleClearCurrentQuestionResponses;

  // ============================================================================
  // HOST REAL-TIME MULTI-TIER SYNC (Direct Wi-Fi / 4G-5G Hotspot P2P -> /ws/hamscan -> HTTP/Firestore Fallback)
  // ============================================================================
  // 1. Host publishes question, roster, stage, reveal, full-screen, or podium changes (NEVER triggered by incoming scans to prevent write storms!)
  useEffect(() => {
    if (isPhoneScannerMode || !activeQuestion || !roomCode) return;
    pushHostStateToPeers({ includeHttpFallback: true });
  }, [
    isPhoneScannerMode,
    roomCode,
    hostStage,
    currentQuestionIndex,
    effectiveQuestions.length,
    activeQuestion,
    currentQuestionResult.revealed,
    showPodiumOverlay,
    isQuestionOnlyFullScreen,
    hostFullscreenImage,
    classStudents,
    pushHostStateToPeers,
  ]);

  // Fast O(batch.length) delta merger for instant card appearance on Host screen
  const applyScanBatchOnHost = useCallback(
    (incomingList: ScannedResponse[], questionId?: string, pingTime?: number) => {
      if (!incomingList || incomingList.length === 0) return;
      const activeQ = activeQuestionRef.current;
      if (!activeQ) return;
      if (questionId && questionId !== activeQ.id) return;

      setPhoneConnected(true);
      if (pingTime) setLastPhonePingAt(pingTime);
      if (hostStageRef.current === "qr-lobby") {
        setHostStage("live-quiz");
        setIsScannerModalOpen(false);
        setIsRosterFullscreenOverlay(false);
      }

      const studentsList = classStudentsRef.current;
      setSessionResults((prev) => {
        const existing = prev[activeQ.id] || {
          questionId: activeQ.id,
          responses: {},
          revealed: false,
          startedAt: Date.now(),
        };
        let changed = false;
        const merged = { ...existing.responses };
        for (let i = 0; i < incomingList.length; i++) {
          const item = incomingList[i];
          if (!item || typeof item.cardNumber !== "number") continue;
          const matchedStu = studentsList.find((s) => s.cardNumber === item.cardNumber);
          const key = matchedStu ? matchedStu.id : item.studentId || `card_${item.cardNumber}`;
          const curr =
            merged[key] ||
            Object.values(merged).find((r) => r.cardNumber === item.cardNumber);
          // First-scan lock: never overwrite an already scanned card unless teacher manually overrides
          if (curr && !item.isManualOverride) {
            continue;
          }
          if (
            !curr ||
            curr.answer !== item.answer ||
            (item.timestamp || 0) > (curr.timestamp || 0)
          ) {
            merged[key] = {
              ...item,
              studentId: key,
            };
            changed = true;
          }
        }
        if (!changed) return prev;
        playCardScannedPopSound(soundEnabledRef.current);
        return {
          ...prev,
          [activeQ.id]: {
            ...existing,
            responses: merged,
          },
        };
      });
    },
    []
  );

  // Debounced batch persistence so scanning 30 cards saves all face URLs into Class Rewards in one clean write
  const pendingFaceUrlSavesRef = useRef<
    Map<string, { classId: string; studentId: string; cardNumber: number; facePhotoUrl: string }>
  >(new Map());
  const facePersistTimerRef = useRef<number | null>(null);
  const persistUpdatedDojoClassesRef = useRef(persistUpdatedDojoClasses);
  persistUpdatedDojoClassesRef.current = persistUpdatedDojoClasses;

  const flushPendingFaceUrlSaves = useCallback(() => {
    if (facePersistTimerRef.current) {
      window.clearTimeout(facePersistTimerRef.current);
      facePersistTimerRef.current = null;
    }
    const pending = Array.from(pendingFaceUrlSavesRef.current.values());
    if (pending.length === 0) return;
    pendingFaceUrlSavesRef.current.clear();

    const currentDojo = dojoClassesRef.current;
    if (!Array.isArray(currentDojo) || currentDojo.length === 0) return;

    let changed = false;
    const nextDojo = currentDojo.map((cls) => {
      const relevant = pending.filter((p) => String(cls.id) === p.classId);
      if (relevant.length === 0) return cls;
      const studentsArr = Array.isArray(cls.students) ? cls.students : [];
      let clsChanged = false;
      const nextStudents = studentsArr.map((st) => {
        const match =
          relevant.find((p) => String(st.id) === p.studentId) ||
          relevant.find(
            (p) =>
              Number(st.hamscanCardNumber || 0) === p.cardNumber ||
              (!st.hamscanCardNumber && Number(st.number) === p.cardNumber)
          );
        if (match && st.facePhotoUrl !== match.facePhotoUrl) {
          clsChanged = true;
          return {
            ...st,
            facePhotoUrl: match.facePhotoUrl,
          };
        }
        return st;
      });
      if (!clsChanged) return cls;
      changed = true;
      return { ...cls, students: nextStudents };
    });

    if (changed) {
      persistUpdatedDojoClassesRef.current(nextDojo);
    }
  }, []);

  const queuePersistFaceUrlToClassRewards = useCallback(
    (classId: string, studentId: string, cardNumber: number, facePhotoUrl: string) => {
      if (!classId || !studentId || !facePhotoUrl.startsWith("/uploads/student-faces/")) return;
      pendingFaceUrlSavesRef.current.set(`${classId}:${studentId}`, {
        classId,
        studentId,
        cardNumber,
        facePhotoUrl,
      });
      if (facePersistTimerRef.current) {
        window.clearTimeout(facePersistTimerRef.current);
      }
      facePersistTimerRef.current = window.setTimeout(() => {
        flushPendingFaceUrlSaves();
      }, 950);
    },
    [flushPendingFaceUrlSaves]
  );

  useEffect(() => {
    return () => {
      if (facePersistTimerRef.current) {
        window.clearTimeout(facePersistTimerRef.current);
      }
    };
  }, []);

  // Merge incoming student face snapshots on Host (shows instantly on Podium & saves URL to Class Rewards)
  const mergeFaceSnapshotsOnHost = useCallback(
    (incomingList: StudentFaceSnapshot[]) => {
      if (!incomingList || incomingList.length === 0) return;
      const studentsList = classStudentsRef.current;
      const hostClassId = activeClassIdRef.current;

      const acceptedEntries: Array<{
        key: string;
        cardNumber: number;
        snap: StudentFaceSnapshot;
        validDataUrl: string;
        validPhotoUrl: string;
      }> = [];

      for (let i = 0; i < incomingList.length; i++) {
        const snap = incomingList[i];
        if (!snap || typeof snap.cardNumber !== "number") continue;
        const validDataUrl =
          typeof snap.dataUrl === "string" && snap.dataUrl.startsWith("data:image/")
            ? snap.dataUrl
            : "";
        const validPhotoUrl =
          typeof snap.facePhotoUrl === "string" &&
          snap.facePhotoUrl.startsWith("/uploads/student-faces/")
            ? snap.facePhotoUrl
            : "";
        if (!validDataUrl && !validPhotoUrl) continue;

        const matchedStu = studentsList.find((s) => s.cardNumber === snap.cardNumber);
        const key = matchedStu ? matchedStu.id : snap.studentId || `card_${snap.cardNumber}`;
        acceptedEntries.push({
          key,
          cardNumber: snap.cardNumber,
          snap,
          validDataUrl,
          validPhotoUrl,
        });
      }

      if (acceptedEntries.length === 0) return;

      setFaceSnapshots((prev) => {
        let changed = false;
        const next = { ...prev };
        for (let i = 0; i < acceptedEntries.length; i++) {
          const { key, snap, validDataUrl, validPhotoUrl } = acceptedEntries[i];
          const existing = next[key];
          const shouldReplace =
            !existing ||
            (snap.quality || 0) >= (existing.quality || 0) ||
            (Boolean(validPhotoUrl) && !existing.facePhotoUrl);
          if (shouldReplace) {
            next[key] = {
              ...snap,
              studentId: key,
              dataUrl: validDataUrl || existing?.dataUrl || "",
              facePhotoUrl: validPhotoUrl || existing?.facePhotoUrl,
            };
            changed = true;
          }
        }
        return changed ? next : prev;
      });

      if (!hostClassId) return;

      // Persist disk URLs into Class Rewards outside the state updater
      for (let i = 0; i < acceptedEntries.length; i++) {
        const { key, cardNumber, validDataUrl, validPhotoUrl } = acceptedEntries[i];
        if (validPhotoUrl) {
          queuePersistFaceUrlToClassRewards(hostClassId, key, cardNumber, validPhotoUrl);
        } else if (validDataUrl) {
          void uploadStudentFaceToServer({
            classId: hostClassId,
            studentId: key,
            cardNumber,
            dataUrl: validDataUrl,
          }).then((savedUrl) => {
            if (!savedUrl) return;
            setFaceSnapshots((curr) => {
              const prevEntry = curr[key];
              if (!prevEntry) return curr;
              return {
                ...curr,
                [key]: {
                  ...prevEntry,
                  facePhotoUrl: savedUrl,
                },
              };
            });
            queuePersistFaceUrlToClassRewards(hostClassId, key, cardNumber, savedUrl);
          });
        }
      }
    },
    [queuePersistFaceUrlToClassRewards]
  );

  // Helper to apply incoming phone state/responses/commands on the Host (ref-backed, zero effect churn)
  const applyIncomingPhoneDataOnHost = useCallback(
    (data: CloudRoomState | null | undefined) => {
      if (!data) return;

      const pingTime = Math.max(data.lastPhonePingAt || 0, data.phoneJoinedAt || 0);
      const isFreshJoin =
        Boolean(data.gameStarted) ||
        (Boolean(data.phoneConnected) &&
          (qrLobbyOpenedAtRef.current === 0 || pingTime >= qrLobbyOpenedAtRef.current - 1500));

      if (data.phoneConnected || data.gameStarted) {
        if (isFreshJoin) {
          setPhoneConnected(true);
          if (pingTime) setLastPhonePingAt(pingTime);
          if (hostStageRef.current === "qr-lobby") {
            setHostStage("live-quiz");
            setIsScannerModalOpen(false);
            setIsRosterFullscreenOverlay(false);
          }
        }
      }

      const activeQ = activeQuestionRef.current;
      if (
        activeQ &&
        (!data.activeQuestion?.id || data.activeQuestion.id === activeQ.id) &&
        data.responses
      ) {
        const incomingList = Object.values(data.responses);
        if (incomingList.length > 0) {
          applyScanBatchOnHost(incomingList, data.activeQuestion?.id, pingTime || Date.now());
        }
      }

      if (data.faceSnapshots && typeof data.faceSnapshots === "object") {
        const incomingFaces = Object.values(data.faceSnapshots);
        if (incomingFaces.length > 0) {
          mergeFaceSnapshotsOnHost(incomingFaces);
        }
      }

      if (
        data.remoteCommand &&
        data.remoteCommand.nonce > lastProcessedCommandNonceRef.current
      ) {
        lastProcessedCommandNonceRef.current = data.remoteCommand.nonce;
        const cmd = data.remoteCommand.type;
        if (cmd === "reveal") {
          setHostFullscreenImage(null);
          handleToggleRevealRef.current(true);
        } else if (cmd === "podium") {
          setHostFullscreenImage(null);
          handleOpenPodiumRef.current();
        } else if (cmd === "close-podium") {
          setShowPodiumOverlay(false);
        } else if (cmd === "continue") {
          setHostFullscreenImage(null);
          handleContinueNextRef.current();
        } else if (cmd === "next") {
          setHostFullscreenImage(null);
          setShowRevealOverlay(false);
          setShowPodiumOverlay(false);
          setCurrentQuestionIndex((prev) =>
            Math.min(effectiveQuestionsLenRef.current - 1, prev + 1)
          );
        } else if (cmd === "prev") {
          setHostFullscreenImage(null);
          setShowRevealOverlay(false);
          setShowPodiumOverlay(false);
          setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
        } else if (cmd === "reset") {
          setHostFullscreenImage(null);
          handleClearResponsesRef.current();
        } else if (cmd === "fullscreen-on") {
          if (hostStageRef.current === "qr-lobby") {
            setHostStage("live-quiz");
            setIsScannerModalOpen(false);
            setIsRosterFullscreenOverlay(false);
          }
          setIsQuestionOnlyFullScreen(true);
        } else if (cmd === "fullscreen-off") {
          setIsQuestionOnlyFullScreen(false);
        } else if (cmd === "image-fullscreen-on") {
          const imgUrl =
            typeof data.remoteCommand.imageUrl === "string"
              ? data.remoteCommand.imageUrl.trim()
              : "";
          if (imgUrl) {
            if (hostStageRef.current === "qr-lobby") {
              setHostStage("live-quiz");
              setIsScannerModalOpen(false);
              setIsRosterFullscreenOverlay(false);
            }
            setHostFullscreenImage({
              url: imgUrl,
              label: data.remoteCommand.imageLabel || undefined,
            });
          }
        } else if (cmd === "image-fullscreen-off") {
          setHostFullscreenImage(null);
        }
      }
    },
    [applyScanBatchOnHost, mergeFaceSnapshotsOnHost]
  );

  // 2. Persistent Host Realtime Client: Direct Wi-Fi / 4G-5G Hotspot P2P + /ws/hamscan + Adaptive HTTP/Firestore Fallback
  useEffect(() => {
    if (isPhoneScannerMode || !roomCode) return;

    const rtClient = new ClassroomRealtimeClient({
      wsPath: "/ws/hamscan",
      roomCode,
      peerId: hostPeerIdRef.current,
      isHost: true,
      onMessage: (msg) => {
        if (!msg || typeof msg !== "object") return;
        const now = Date.now();
        if (msg.type === "peer_joined") {
          setPhoneConnected(true);
          setLastPhonePingAt(msg.lastPhonePingAt || now);
          if (hostStageRef.current === "qr-lobby") {
            setHostStage("live-quiz");
            setIsScannerModalOpen(false);
            setIsRosterFullscreenOverlay(false);
          }
          // Push authoritative question & student list immediately to the newly connected phone
          pushHostStateToPeersRef.current({ includeHttpFallback: false });
          return;
        }
        if (msg.type === "scan_delta" && Array.isArray(msg.batch)) {
          applyScanBatchOnHost(
            msg.batch as ScannedResponse[],
            typeof msg.questionId === "string" ? msg.questionId : undefined,
            msg.lastPhonePingAt || now
          );
          return;
        }
        if (msg.type === "face_snapshots" && Array.isArray(msg.snapshots)) {
          mergeFaceSnapshotsOnHost(msg.snapshots as StudentFaceSnapshot[]);
          return;
        }
        if (msg.type === "remote_cmd" && msg.remoteCommand) {
          applyIncomingPhoneDataOnHost({
            roomCode,
            phoneConnected: true,
            lastPhonePingAt: msg.lastPhonePingAt || now,
            remoteCommand: msg.remoteCommand,
          } as CloudRoomState);
          return;
        }
        if ((msg.type === "snapshot" || msg.type === "phone_update") && msg.room) {
          applyIncomingPhoneDataOnHost(msg.room as CloudRoomState);
        }
      },
      onConnectionChange: ({ wsOpen, lanPeers }) => {
        if (wsOpen || lanPeers > 0) {
          pushHostStateToPeersRef.current({ includeHttpFallback: false });
        }
      },
    });
    hostRealtimeRef.current = rtClient;
    rtClient.connect();

    // Backup Channel A: Same-browser BroadcastChannel (also responds to roomCodeValidator ping_host!)
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
        bc.onmessage = (ev) => {
          if (ev?.data?.type === "ping_host") {
            bc?.postMessage({ type: "pong_host", roomCode });
          } else if (ev?.data?.type === "scan_delta" && Array.isArray(ev.data.batch)) {
            applyScanBatchOnHost(ev.data.batch as ScannedResponse[], ev.data.questionId, Date.now());
          } else if (ev?.data?.type === "face_snapshots" && Array.isArray(ev.data.snapshots)) {
            mergeFaceSnapshotsOnHost(ev.data.snapshots as StudentFaceSnapshot[]);
          } else if (ev?.data?.type === "phone_update" && ev.data.room) {
            applyIncomingPhoneDataOnHost(ev.data.room as CloudRoomState);
          }
        };
      } catch {}
    }

    // Backup Channel B: Firestore listener (only processes changes if P2P/WS missed anything)
    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    const unsub = onSnapshot(
      roomDocRef,
      (snap) => {
        if (!snap.exists()) return;
        applyIncomingPhoneDataOnHost(snap.data() as CloudRoomState);
      },
      () => {}
    );

    // Backup Channel C: Adaptive HTTP fallback poll — COMPLETELY IDLE while P2P or WebSocket is healthy!
    const pollInterval = window.setInterval(() => {
      if (rtClient.isHealthy()) return;
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.exists && res.room) {
            applyIncomingPhoneDataOnHost(res.room as CloudRoomState);
          }
        })
        .catch(() => {});
    }, 1600);

    return () => {
      rtClient.destroy();
      if (hostRealtimeRef.current === rtClient) {
        hostRealtimeRef.current = null;
      }
      unsub();
      window.clearInterval(pollInterval);
      try {
        bc?.close();
      } catch {}
    };
  }, [isPhoneScannerMode, roomCode, applyScanBatchOnHost, applyIncomingPhoneDataOnHost]);

  // ============================================================================
  // ROSTER & QUESTIONS MANAGEMENT HANDLERS (Two-Way Synced with Class Rewards)
  // ============================================================================
  const handleAddClass = (e: React.FormEvent, autoOpenRoster = false) => {
    e.preventDefault();
    const trimmed = newClassName.trim();
    if (!trimmed) return;
    const newId = `class_${Date.now()}`;
    const parsedInitialStudents = newClassStudentsText
      .split(/\r?\n|,/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 60)
      .map((name, idx) => ({
        id: `stu_${Date.now()}_${idx}`,
        name,
        dollars: 0,
        number: idx + 1,
        hamscanCardNumber: idx + 1,
      }));
    const createdDojo: DojoClass = {
      id: newId,
      name: trimmed,
      icon: "🌟",
      grade: "Class",
      students: parsedInitialStudents,
    };
    const nextDojo = [...dojoClassesRef.current, createdDojo];
    persistUpdatedDojoClasses(nextDojo);
    if (activeFolderId && autoOpenRoster) {
      setFolderStore((prev) => ({
        ...prev,
        assignments: { ...prev.assignments, [newId]: activeFolderId },
      }));
    }
    setSelectedClassId(newId);
    setNewClassName("");
    setNewClassStudentsText("");
    setShowAddClassModal(false);
    if (autoOpenRoster) {
      setActiveNav("classes");
      setClassesSubView("roster");
    }
  };

  const showFolderUndoToast = useCallback((message: string, prevStore: ClassFolderStore) => {
    setFolderToast({ message, prevStore });
    if (folderToastTimerRef.current) {
      window.clearTimeout(folderToastTimerRef.current);
    }
    folderToastTimerRef.current = window.setTimeout(() => {
      setFolderToast(null);
      folderToastTimerRef.current = null;
    }, 4500);
  }, []);

  const handleSaveFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderNameInput.trim();
    if (!trimmed) return;
    if (editingFolderId) {
      setFolderStore((prev) => ({
        ...prev,
        folders: prev.folders.map((f) =>
          f.id === editingFolderId ? { ...f, name: trimmed, color: folderColorInput } : f
        ),
      }));
    } else {
      const newFolderId = `folder_${Date.now()}`;
      const newFolder: ClassFolder = {
        id: newFolderId,
        name: trimmed,
        color: folderColorInput,
        createdAt: Date.now(),
      };
      setFolderStore((prev) => {
        const nextAssignments = { ...prev.assignments };
        folderSelectedClassIds.forEach((cid) => {
          nextAssignments[cid] = newFolderId;
        });
        return {
          folders: [...prev.folders, newFolder],
          assignments: nextAssignments,
        };
      });
    }
    setShowFolderModal(false);
    setEditingFolderId(null);
    setFolderNameInput("");
    setFolderSelectedClassIds([]);
  };

  const handleMoveClassToFolder = useCallback(
    (classId: string, targetFolderId: string | null) => {
      const cls = classes.find((c) => c.id === classId);
      const targetFolder = targetFolderId
        ? folderStore.folders.find((f) => f.id === targetFolderId)
        : null;
      const currentFolderId = folderStore.assignments[classId] || null;
      if (currentFolderId === targetFolderId) {
        setOpenMoveMenuClassId(null);
        return;
      }
      const prevSnapshot: ClassFolderStore = {
        folders: [...folderStore.folders],
        assignments: { ...folderStore.assignments },
      };
      setFolderStore((prev) => {
        const nextAssignments = { ...prev.assignments };
        if (targetFolderId) {
          nextAssignments[classId] = targetFolderId;
        } else {
          delete nextAssignments[classId];
        }
        return { ...prev, assignments: nextAssignments };
      });
      setOpenMoveMenuClassId(null);
      if (cls) {
        showFolderUndoToast(
          targetFolder
            ? `Moved ${cls.name} to ${targetFolder.name}`
            : `Moved ${cls.name} to Classes`,
          prevSnapshot
        );
      }
    },
    [classes, folderStore, showFolderUndoToast]
  );

  const handleDeleteFolder = useCallback(
    (folderId: string) => {
      const target = folderStore.folders.find((f) => f.id === folderId);
      if (!target) return;
      const prevSnapshot: ClassFolderStore = {
        folders: [...folderStore.folders],
        assignments: { ...folderStore.assignments },
      };
      setFolderStore((prev) => {
        const nextAssignments: Record<string, string> = {};
        Object.entries(prev.assignments).forEach(([cid, fid]) => {
          if (fid !== folderId) nextAssignments[cid] = fid;
        });
        return {
          folders: prev.folders.filter((f) => f.id !== folderId),
          assignments: nextAssignments,
        };
      });
      if (activeFolderId === folderId) {
        setActiveFolderId(null);
      }
      setOpenFolderMenuId(null);
      showFolderUndoToast(`Deleted ${target.name} · classes kept`, prevSnapshot);
    },
    [folderStore, activeFolderId, showFolderUndoToast]
  );

  const handleConfirmDeleteClass = useCallback(() => {
    if (!classToDelete) return;
    const targetDojo = dojoClassesRef.current.find(
      (c) => String(c.id) === classToDelete.id
    );
    const nextDojo = dojoClassesRef.current.filter(
      (c) => String(c.id) !== classToDelete.id
    );
    const prevStoreSnapshot: ClassFolderStore = {
      folders: [...folderStore.folders],
      assignments: { ...folderStore.assignments },
    };
    const prevSelected = selectedClassId;

    persistUpdatedDojoClasses(nextDojo, {
      intentionalEmptyReset: nextDojo.length === 0,
      deletedClass: targetDojo,
    });

    setFolderStore((prev) => {
      if (!prev.assignments[classToDelete.id]) return prev;
      const nextAssignments = { ...prev.assignments };
      delete nextAssignments[classToDelete.id];
      return { ...prev, assignments: nextAssignments };
    });

    if (selectedClassId === classToDelete.id) {
      setSelectedClassId(nextDojo[0] ? String(nextDojo[0].id) : "");
      if (classesSubView === "roster") {
        setIsRosterFullscreenOverlay(false);
        setClassesSubView("list");
      }
    }

    setOpenMoveMenuClassId(null);
    setClassToDelete(null);

    if (folderToastTimerRef.current) {
      window.clearTimeout(folderToastTimerRef.current);
    }
    setFolderToast({
      message: `Moved ${classToDelete.name} to Recycle Bin`,
      prevStore: prevStoreSnapshot,
      restoreClass: targetDojo,
      restoreBinEntryId: classToDelete.id,
      prevSelectedClassId: prevSelected,
    });
    folderToastTimerRef.current = window.setTimeout(() => {
      setFolderToast(null);
      folderToastTimerRef.current = null;
    }, 5500);
  }, [classToDelete, folderStore, selectedClassId, classesSubView, persistUpdatedDojoClasses]);

  const handleUndoFolderAction = useCallback(() => {
    if (!folderToast) return;
    setFolderStore(folderToast.prevStore);
    if (folderToast.restoreClass) {
      const restored = folderToast.restoreClass;
      if (folderToast.restoreBinEntryId) {
        try {
          const rawBin = localStorage.getItem(BIN_STORAGE_KEY);
          const parsedBin = rawBin ? JSON.parse(rawBin) : [];
          if (Array.isArray(parsedBin)) {
            const nextBin = parsedBin.filter(
              (c: any) => c && c.id !== folderToast.restoreBinEntryId
            );
            localStorage.setItem(BIN_STORAGE_KEY, JSON.stringify(nextBin));
          }
        } catch {}
      }
      const nextDojo = [
        ...dojoClassesRef.current.filter((c) => String(c.id) !== String(restored.id)),
        restored,
      ];
      persistUpdatedDojoClasses(nextDojo);
      if (folderToast.prevSelectedClassId) {
        setSelectedClassId(folderToast.prevSelectedClassId);
      }
    }
    if (folderToast.restoreStudent) {
      const { classId, student } = folderToast.restoreStudent;
      const nextDojo = dojoClassesRef.current.map((cls) => {
        if (String(cls.id) !== classId) return cls;
        const list = Array.isArray(cls.students) ? cls.students : [];
        if (list.some((s) => String(s.id) === String(student.id))) return cls;
        return {
          ...cls,
          students: [...list, student].sort(
            (a, b) => (Number(a.number) || 999) - (Number(b.number) || 999)
          ),
        };
      });
      persistUpdatedDojoClasses(nextDojo);
    }
    setFolderToast(null);
    if (folderToastTimerRef.current) {
      window.clearTimeout(folderToastTimerRef.current);
      folderToastTimerRef.current = null;
    }
  }, [folderToast, persistUpdatedDojoClasses]);

  const handleOpenQrLobby = useCallback(() => {
    const freshCode = generateHamScanRoomCode();
    qrLobbyOpenedAtRef.current = Date.now();
    setPhoneConnected(false);
    setLastPhonePingAt(null);
    setIsRosterFullscreenOverlay(false);
    setRoomCode(freshCode);
    setHostStage("qr-lobby");
  }, []);

  const handleAddStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStudentName.trim();
    if (!trimmed || !activeClass) return;

    const currentResolvedMap = new Map<string, number>();
    allClassStudents.forEach((s) => currentResolvedMap.set(String(s.id), s.cardNumber));

    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      const existingStudents = Array.isArray(cls.students) ? cls.students : [];
      const usedNumbers = new Set<number>(
        existingStudents
          .map((s) =>
            Number.isInteger(Number(s.hamscanCardNumber))
              ? Number(s.hamscanCardNumber)
              : currentResolvedMap.get(String(s.id)) ?? Number(s.number)
          )
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 60)
      );
      let nextNum = Math.min(60, existingStudents.length + 1);
      for (let candidate = 1; candidate <= 60; candidate++) {
        if (!usedNumbers.has(candidate)) {
          nextNum = candidate;
          break;
        }
      }
      return {
        ...cls,
        students: [
          ...existingStudents,
          {
            id: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: trimmed,
            dollars: 0,
            number: Math.min(50, nextNum),
            hamscanCardNumber: nextNum,
          },
        ],
      };
    });

    persistUpdatedDojoClasses(nextDojo);
    setNewStudentName("");
  };

  const handleBulkAddStudents = () => {
    if (!activeClass || !bulkStudentsText.trim()) return;
    const lines = bulkStudentsText
      .split(/\r?\n|,/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const currentResolvedMap = new Map<string, number>();
    allClassStudents.forEach((s) => currentResolvedMap.set(String(s.id), s.cardNumber));

    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      const existingStudents = Array.isArray(cls.students) ? cls.students : [];
      const usedNumbers = new Set<number>(
        existingStudents
          .map((s) =>
            Number.isInteger(Number(s.hamscanCardNumber))
              ? Number(s.hamscanCardNumber)
              : currentResolvedMap.get(String(s.id)) ?? Number(s.number)
          )
          .filter((n) => Number.isInteger(n) && n >= 1 && n <= 60)
      );
      const added = lines.map((name, idx) => {
        let cardNum = Math.min(60, existingStudents.length + idx + 1);
        for (let candidate = 1; candidate <= 60; candidate++) {
          if (!usedNumbers.has(candidate)) {
            cardNum = candidate;
            break;
          }
        }
        usedNumbers.add(cardNum);
        return {
          id: `stu_${Date.now()}_${idx}`,
          name,
          dollars: 0,
          number: Math.min(50, cardNum),
          hamscanCardNumber: cardNum,
        };
      });
      return {
        ...cls,
        students: [...existingStudents, ...added],
      };
    });

    persistUpdatedDojoClasses(nextDojo);
    setBulkStudentsText("");
    setShowBulkAddStudents(false);
  };

  const showCardEditNotice = useCallback((tone: "saved" | "error", text: string) => {
    if (cardEditNoticeTimerRef.current) {
      window.clearTimeout(cardEditNoticeTimerRef.current);
    }
    setCardEditNotice({ tone, text });
    cardEditNoticeTimerRef.current = window.setTimeout(() => {
      setCardEditNotice(null);
      cardEditNoticeTimerRef.current = null;
    }, tone === "error" ? 4200 : 2600);
  }, []);

  const handleCommitStudentCardNumber = useCallback(
    (studentId: string, rawValue: string) => {
      setEditingCardStudentId(null);
      if (!activeClass) return;

      const targetStu = allClassStudents.find((s) => s.id === studentId);
      if (!targetStu) return;

      const cleaned = rawValue.replace(/[^0-9]/g, "").trim();
      if (!cleaned) {
        return;
      }
      const parsedNum = parseInt(cleaned, 10);
      if (!Number.isInteger(parsedNum) || parsedNum < 1 || parsedNum > 60) {
        showCardEditNotice(
          "error",
          `Card number must be between #01 and #60. Kept ${targetStu.name} on #${String(targetStu.cardNumber).padStart(2, "0")}.`
        );
        return;
      }

      if (parsedNum === targetStu.cardNumber) {
        return;
      }

      // Enforce strict uniqueness within the class — no two students can share the same card number
      const duplicateStu = allClassStudents.find(
        (s) => s.id !== studentId && s.cardNumber === parsedNum
      );
      if (duplicateStu) {
        showCardEditNotice(
          "error",
          `Card #${String(parsedNum).padStart(2, "0")} is already assigned to ${duplicateStu.name}. No two students can share the same number.`
        );
        return;
      }

      // Lock every student's current resolved cardNumber in this class while updating the edited student
      const resolvedCardMap = new Map<string, number>();
      allClassStudents.forEach((s) => {
        resolvedCardMap.set(String(s.id), s.id === studentId ? parsedNum : s.cardNumber);
      });

      const nextDojo = dojoClassesRef.current.map((cls) => {
        if (String(cls.id) !== activeClass.id) return cls;
        const updatedStudents = (cls.students || []).map((s, idx) => {
          const fallbackId = `stu-${String(cls.id)}-${
            typeof s.number === "number" && s.number >= 1 && s.number <= 60
              ? s.number
              : Math.min(60, idx + 1)
          }`;
          const resolvedNum =
            resolvedCardMap.get(String(s.id || fallbackId)) ??
            (Number.isInteger(Number(s.hamscanCardNumber))
              ? Number(s.hamscanCardNumber)
              : s.number);
          return {
            ...s,
            hamscanCardNumber: resolvedNum,
          };
        });
        return {
          ...cls,
          students: updatedStudents,
        };
      });

      persistUpdatedDojoClasses(nextDojo);

      // Keep any in-progress quiz responses for this student aligned with their new card number
      setSessionResults((prev) => {
        let changed = false;
        const nextResults: Record<string, QuestionSessionResult> = {};
        Object.entries(prev).forEach(([qId, qRes]) => {
          const existingResp = qRes.responses?.[studentId];
          if (existingResp && existingResp.cardNumber !== parsedNum) {
            changed = true;
            nextResults[qId] = {
              ...qRes,
              responses: {
                ...qRes.responses,
                [studentId]: {
                  ...existingResp,
                  cardNumber: parsedNum,
                },
              },
            };
          } else {
            nextResults[qId] = qRes;
          }
        });
        return changed ? nextResults : prev;
      });

      showCardEditNotice(
        "saved",
        `Saved ${targetStu.name} → Card #${String(parsedNum).padStart(2, "0")}`
      );
    },
    [activeClass, allClassStudents, persistUpdatedDojoClasses, showCardEditNotice]
  );

  const handleDeleteStudent = (studentId: string) => {
    if (!activeClass) return;
    const currentClass = dojoClassesRef.current.find(
      (cls) => String(cls.id) === activeClass.id
    );
    const removedStu = (currentClass?.students || []).find(
      (s) => String(s.id) === studentId
    );
    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      return {
        ...cls,
        students: (cls.students || []).filter((s) => String(s.id) !== studentId),
      };
    });
    persistUpdatedDojoClasses(nextDojo);
    if (removedStu) {
      if (folderToastTimerRef.current) {
        window.clearTimeout(folderToastTimerRef.current);
      }
      setFolderToast({
        message: `Removed ${removedStu.name}`,
        prevStore: {
          folders: [...folderStore.folders],
          assignments: { ...folderStore.assignments },
        },
        restoreStudent: { classId: activeClass.id, student: removedStu },
      });
      folderToastTimerRef.current = window.setTimeout(() => {
        setFolderToast(null);
        folderToastTimerRef.current = null;
      }, 4500);
    }
  };

  // Connect any scanned card number (1..60) automatically to the student with that cardNumber in the active class
  const getStudentResponse = useCallback(
    (stu: HamScanStudent): ScannedResponse | undefined => {
      const direct = currentQuestionResult.responses[stu.id];
      if (direct) return direct;
      return Object.values(currentQuestionResult.responses).find(
        (r) => r.cardNumber === stu.cardNumber
      );
    },
    [currentQuestionResult.responses]
  );

  const matchedClassResponses = useMemo(() => {
    const list: ScannedResponse[] = [];
    classStudents.forEach((stu) => {
      const resp = getStudentResponse(stu);
      if (resp) list.push(resp);
    });
    return list;
  }, [classStudents, getStudentResponse]);

  const liveAnswerDistribution = useMemo(() => {
    const counts: Record<AnswerChoice, number> = { A: 0, B: 0, C: 0, D: 0 };
    matchedClassResponses.forEach((r) => {
      counts[r.answer] = (counts[r.answer] || 0) + 1;
    });
    return counts;
  }, [matchedClassResponses]);

  const totalLiveResponses = matchedClassResponses.length;

  // ============================================================================
  // FULL-SCREEN MOBILE PHONE SCANNER MODE (When opened on Teacher's Smartphone)
  // ============================================================================
  if (isPhoneScannerMode && activePhoneRoomCode) {
    return (
      <MobilePhoneScannerHUD
        roomCode={activePhoneRoomCode}
        fallbackStudents={classStudents}
        fallbackQuestion={activeQuestion}
        onExitPhoneMode={() => {
          setIsPhoneScannerMode(false);
          setActivePhoneRoomCode("");
        }}
      />
    );
  }

  return (
    <div className="min-h-screen w-full bg-slate-100 text-slate-900 flex flex-col font-sans">
      {showConfetti && (
        <div className="fixed inset-0 z-[70] pointer-events-none overflow-hidden">
          <Confetti
            width={typeof window !== "undefined" ? window.innerWidth : 1280}
            height={typeof window !== "undefined" ? window.innerHeight : 720}
            recycle={confettiMode === "mega" ? confettiRecycling : false}
            numberOfPieces={confettiMode === "mega" ? 680 : 240}
            gravity={confettiMode === "mega" ? 0.16 : 0.22}
          />
          {confettiMode === "mega" && (
            <>
              <Confetti
                width={typeof window !== "undefined" ? window.innerWidth : 1280}
                height={typeof window !== "undefined" ? window.innerHeight : 720}
                recycle={confettiRecycling}
                numberOfPieces={160}
                gravity={0.2}
                confettiSource={{
                  x: 0,
                  y: (typeof window !== "undefined" ? window.innerHeight : 720) * 0.72,
                  w: 12,
                  h: 12,
                }}
                initialVelocityX={{ min: 5, max: 18 }}
                initialVelocityY={{ min: -19, max: -7 }}
              />
              <Confetti
                width={typeof window !== "undefined" ? window.innerWidth : 1280}
                height={typeof window !== "undefined" ? window.innerHeight : 720}
                recycle={confettiRecycling}
                numberOfPieces={160}
                gravity={0.2}
                confettiSource={{
                  x: Math.max(0, (typeof window !== "undefined" ? window.innerWidth : 1280) - 12),
                  y: (typeof window !== "undefined" ? window.innerHeight : 720) * 0.72,
                  w: 12,
                  h: 12,
                }}
                initialVelocityX={{ min: -18, max: -5 }}
                initialVelocityY={{ min: -19, max: -7 }}
              />
            </>
          )}
        </div>
      )}

      {/* Camera & Phone QR Pairing Modal */}
      {activeQuestion && (
        <HamScanCameraModal
          isOpen={isScannerModalOpen}
          onClose={() => setIsScannerModalOpen(false)}
          students={classStudents}
          activeQuestion={activeQuestion}
          currentResponses={currentQuestionResult.responses}
          onRecordResponses={handleRecordScannedResponses}
          onCaptureFaceSnapshots={mergeFaceSnapshotsOnHost}
          allowRescanUpdate={allowRescanUpdate}
          roomCode={roomCode}
          phoneConnected={phoneConnected}
          lastPhonePingAt={lastPhonePingAt}
        />
      )}

      {/* Modal to manually type Room Code on a Phone */}
      {showJoinPhoneModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Use This Device as Phone Scanner
              </h3>
              <button
                onClick={() => setShowJoinPhoneModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Enter the 6-character <strong>Room Code</strong> displayed on your computer or smartboard screen to connect this phone&apos;s camera as a wireless scanner and remote.
            </p>
            <div className="space-y-3">
              <input
                type="text"
                value={phoneRoomInput}
                onChange={(e) => setPhoneRoomInput(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="Enter 6-digit Room Code (e.g. K7M9P2)"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 font-mono text-lg font-bold uppercase tracking-widest text-center text-slate-900 focus:outline-none focus:border-blue-600"
              />
              <button
                onClick={() => {
                  const clean = phoneRoomInput.trim().toUpperCase();
                  if (!clean) return;
                  setActivePhoneRoomCode(clean);
                  setIsPhoneScannerMode(true);
                  setShowJoinPhoneModal(false);
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition cursor-pointer"
              >
                Launch Mobile Camera Scanner
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD CLASS MODAL (opened from inside Classes) */}
      {showAddClassModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAddClassModal(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <FolderPlus size={18} />
                </span>
                <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                  Add Class
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddClassModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={(e) => handleAddClass(e, addClassAutoOpenRoster)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Class Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="e.g. Grade 5A"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Students <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  rows={4}
                  value={newClassStudentsText}
                  onChange={(e) => setNewClassStudentsText(e.target.value)}
                  placeholder={"One name per line\nAlice Johnson\nBenjamin Lee"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddClassModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus size={15} />
                  <span>Create Class</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / RENAME FOLDER MODAL */}
      {showFolderModal && (() => {
        const selectableClasses = editingFolderId
          ? []
          : classes.filter((c) => !folderStore.assignments[c.id]);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => {
              setShowFolderModal(false);
              setEditingFolderId(null);
            }}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <FolderPlus size={18} />
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                    {editingFolderId ? "Rename Folder" : "New Folder"}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowFolderModal(false);
                    setEditingFolderId(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveFolder} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Folder Name
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={folderNameInput}
                    onChange={(e) => setFolderNameInput(e.target.value)}
                    placeholder="e.g. Grade 6"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Color
                  </label>
                  <div className="flex items-center gap-2">
                    {(Object.keys(FOLDER_COLOR_STYLES) as ClassFolderColor[]).map((colorKey) => {
                      const style = FOLDER_COLOR_STYLES[colorKey];
                      const active = folderColorInput === colorKey;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => setFolderColorInput(colorKey)}
                          title={style.label}
                          className={`w-8 h-8 rounded-full ${style.swatch} flex items-center justify-center cursor-pointer transition-transform ${
                            active ? "ring-2 ring-offset-2 ring-slate-900 scale-105" : "hover:scale-105"
                          }`}
                        >
                          {active && <Check size={14} className="text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!editingFolderId && selectableClasses.length > 0 && (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Add Classes <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <div className="max-h-44 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 rounded-xl border border-slate-200 bg-slate-50/60">
                      {selectableClasses.map((cls) => {
                        const checked = folderSelectedClassIds.includes(cls.id);
                        return (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() =>
                              setFolderSelectedClassIds((prev) =>
                                prev.includes(cls.id)
                                  ? prev.filter((id) => id !== cls.id)
                                  : [...prev, cls.id]
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition text-left ${
                              checked
                                ? "bg-blue-600 border-blue-600 text-white"
                                : "bg-white border-slate-200 text-slate-700 hover:border-blue-300"
                            }`}
                          >
                            <span className="truncate flex-1">{cls.name}</span>
                            {checked && <Check size={12} className="shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowFolderModal(false);
                      setEditingFolderId(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {editingFolderId ? <Check size={15} /> : <Plus size={15} />}
                    <span>{editingFolderId ? "Save" : "Create Folder"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* DELETE CLASS CONFIRMATION MODAL */}
      {classToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setClassToDelete(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 size={18} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 truncate">
                  Move {classToDelete.name} to Recycle Bin?
                </h2>
                <p className="text-xs text-slate-500">
                  You can restore it anytime from Class Rewards.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClassToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteClass}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Move to Recycle Bin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UNDO TOAST */}
      {folderToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-4 text-xs font-semibold">
          <span>{folderToast.message}</span>
          <button
            type="button"
            onClick={handleUndoFolderAction}
            className="text-blue-400 hover:text-blue-300 font-bold cursor-pointer whitespace-nowrap"
          >
            Undo
          </button>
        </div>
      )}

      {/* FULL-WIDTH 3-ZONE TOP BAR */}
      <header className="bg-white border-b border-slate-200 px-5 sm:px-8 py-3 flex items-center justify-between gap-4 print:hidden shrink-0">
        {/* Zone 1: Brand Title + Smart Step-Back Button */}
        <div className="flex items-center gap-3 shrink-0">
          {!(activeNav === "classes" && classesSubView === "roster" && isRosterFullscreenOverlay) && (
            <button
              type="button"
              onClick={() => {
                // 1. Close any open overlay / modal / focused mode first
                if (showPodiumOverlay) {
                  setShowPodiumOverlay(false);
                  setIsQuizEndedForPodium(false);
                  return;
                }
                if (showRevealOverlay) {
                  setShowRevealOverlay(false);
                  return;
                }
                if (isScannerModalOpen) {
                  setIsScannerModalOpen(false);
                  return;
                }
                if (showJoinPhoneModal) {
                  setShowJoinPhoneModal(false);
                  return;
                }
                if (showClassHistoryModal) {
                  setShowClassHistoryModal(false);
                  return;
                }
                if (showAddClassModal) {
                  setShowAddClassModal(false);
                  return;
                }
                if (showFolderModal) {
                  setShowFolderModal(false);
                  setEditingFolderId(null);
                  return;
                }
                if (classToDelete) {
                  setClassToDelete(null);
                  return;
                }
                if (isRosterFullscreenOverlay) {
                  setIsRosterFullscreenOverlay(false);
                  return;
                }
                if (isCardsUpNoticeVisible) {
                  setIsCardsUpNoticeVisible(false);
                  return;
                }
                if (isQuestionOnlyFullScreen) {
                  setIsQuestionOnlyFullScreen(false);
                  return;
                }

                // 2. Pop previous internal HamScan step if available
                const prevSnap = navHistoryStackRef.current.pop();
                if (prevSnap) {
                  isRestoringNavBackRef.current = true;
                  setIsQuestionTimerRunning(false);
                  setIsCardsUpNoticeVisible(false);
                  setIsQuestionOnlyFullScreen(false);
                  setActiveNav(prevSnap.activeNav);
                  setHostStage(prevSnap.hostStage);
                  setClassesSubView(prevSnap.classesSubView);
                  setActiveFolderId(prevSnap.activeFolderId);
                  return;
                }

                // 3. Fallback logical parent step inside HamScan
                if (activeNav === "live-session" && hostStage === "live-quiz") {
                  setIsQuestionTimerRunning(false);
                  setIsCardsUpNoticeVisible(false);
                  setIsQuestionOnlyFullScreen(false);
                  setHostStage("setup");
                  return;
                }
                if (activeNav === "live-session" && hostStage === "qr-lobby") {
                  setHostStage("setup");
                  return;
                }
                if (activeNav === "classes" && classesSubView === "roster") {
                  setClassesSubView("list");
                  return;
                }
                if (activeNav === "classes" && activeFolderId !== null) {
                  setActiveFolderId(null);
                  return;
                }
                if (activeNav === "classes" || activeNav === "answer-cards") {
                  setActiveNav("live-session");
                  return;
                }

                // 4. At HamScan root -> step back to previous app view
                onViewChange("home", { __stepBack: true });
              }}
              title={
                activeNav === "live-session" &&
                hostStage === "setup" &&
                navHistoryStackRef.current.length === 0
                  ? "Back to previous page"
                  : "Back to previous step"
              }
              className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (activeNav !== "live-session" || hostStage !== "setup") {
                setIsQuestionTimerRunning(false);
                setIsCardsUpNoticeVisible(false);
                setIsQuestionOnlyFullScreen(false);
                setActiveNav("live-session");
                setHostStage("setup");
              } else {
                onViewChange("home", { __stepBack: true });
              }
            }}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            HamScan
          </button>
        </div>

        {/* Zone 2: 3 Essential Single-Line Navigation Links */}
        <nav className="flex items-center gap-6 text-sm font-bold">
          <button
            onClick={() => setActiveNav("live-session")}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "live-session"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Live Quiz
          </button>
          <button
            onClick={() => {
              setActiveNav("classes");
              setClassesSubView("list");
            }}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "classes"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Classes
          </button>
          <button
            onClick={() => setActiveNav("answer-cards")}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "answer-cards"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Print Cards
          </button>
        </nav>

        {/* Zone 3: Phone Scanner Pairing & Full-Screen Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          {activeNav === "live-session" && hostStage === "live-quiz" ? (
            <button
              onClick={() => {
                setActiveNav("live-session");
                setIsScannerModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
            >
              <QrCode size={15} />
              <span>Scanner ({roomCode})</span>
            </button>
          ) : (
            <button
              onClick={() => {
                setPhoneRoomInput("");
                setShowJoinPhoneModal(true);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Smartphone size={15} />
              <span>Enter Room Code</span>
            </button>
          )}
          <button
            onClick={toggleFullScreen}
            title={isFullscreen ? "Exit Full Screen" : "Full Screen Mode"}
            className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span className="hidden sm:inline">
              {isFullscreen ? "Exit Full Screen" : "Full Screen"}
            </span>
          </button>
        </div>
      </header>

      {/* FULL-SCREEN MAIN WORKSPACE */}
      <main
        className={
          activeNav === "live-session" && hostStage === "setup"
            ? "flex-1 w-full flex flex-col p-0"
            : "flex-1 w-full px-4 sm:px-6 py-4 flex flex-col"
        }
      >
        {/* ====================================================================
            LIVE QUIZ SETUP LOBBY (Treasure Go–Style Classroom Scanner Stage)
           ==================================================================== */}
        {activeNav === "live-session" && hostStage === "setup" && (
          <HamScanSetupLobby
            user={user}
            classes={classes}
            students={students}
            selectedClassId={selectedClassId}
            onSelectClassId={setSelectedClassId}
            excludedStudentIds={excludedStudentIds}
            onToggleExcludeStudent={handleToggleExcludeStudent}
            onSetExcludedStudentIds={setExcludedStudentIds}
            onOpenClassesTab={() => {
              setActiveNav("classes");
              setClassesSubView("list");
            }}
            questions={questions}
            onChangeQuestions={(nextQs) => {
              setQuestions(nextQs);
              setCurrentQuestionIndex(0);
              setSessionResults({});
              setStudentAnswersRevealedByQ({});
              setShowRevealOverlay(false);
              setShowPodiumOverlay(false);
            }}
            matchFormat={matchFormat}
            onChangeMatchFormat={setMatchFormat}
            teamCount={teamCount}
            onChangeTeamCount={setTeamCount}
            questionOrder={questionOrder}
            onChangeQuestionOrder={setQuestionOrder}
            onConnectToScanner={(preparedQuestions) => {
              liveQuizSessionIdRef.current = `hs_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
              liveQuizSessionCreatedAtRef.current = Date.now();
              setQuestions(preparedQuestions);
              setCurrentQuestionIndex(0);
              setSessionResults({});
              setStudentAnswersRevealedByQ({});
              setShowRevealOverlay(false);
              setShowPodiumOverlay(false);
              setIsQuizEndedForPodium(false);
              setIsQuestionOnlyFullScreen(false);
              setIsCardsUpNoticeVisible(false);
              setIsQuestionTimerRunning(false);
              setQuestionTimerRemainingSec(questionTimerDurationSec);
              setRemainingTimeSec(null);
              handleOpenQrLobby();
            }}
            initialDeckTitle={
              typeof initialGame?.title === "string" && initialGame.title.trim()
                ? initialGame.title.trim()
                : undefined
            }
            hasInitialGame={Boolean(
              Array.isArray(initialGame?.customQuestions || initialGame?.questions) &&
                (initialGame?.customQuestions || initialGame?.questions).length > 0
            )}
          />
        )}

        {/* ====================================================================
            TAB 2: CLASSES WORKSPACE — Direct Classes + Custom Folders (Relocated from Live Quiz)
           ==================================================================== */}
        {activeNav === "classes" && classesSubView === "list" && (() => {
          const validFolderIds = new Set(folderStore.folders.map((f) => f.id));
          const activeFolder = activeFolderId
            ? folderStore.folders.find((f) => f.id === activeFolderId) || null
            : null;
          const query = classSearchQuery.trim().toLowerCase();

          const getFolderIdForClass = (classId: string): string | null => {
            const fid = folderStore.assignments[classId];
            return fid && validFolderIds.has(fid) ? fid : null;
          };

          const rootClasses = classes.filter((c) => !getFolderIdForClass(c.id));
          const visibleClasses = (activeFolder
            ? classes.filter((c) => getFolderIdForClass(c.id) === activeFolder.id)
            : query
            ? classes
            : rootClasses
          ).filter((c) => !query || c.name.toLowerCase().includes(query));

          const visibleFolders = activeFolder
            ? []
            : folderStore.folders.filter(
                (f) => !query || f.name.toLowerCase().includes(query)
              );

          const scopeClassesCount = activeFolder ? visibleClasses.length : classes.length;
          const scopeStudentsCount = activeFolder
            ? students.filter((s) =>
                visibleClasses.some((c) => c.id === s.classId)
              ).length
            : students.length;
          const metaLabel =
            scopeClassesCount === 0
              ? "Empty"
              : `${scopeClassesCount} ${scopeClassesCount === 1 ? "class" : "classes"} · ${scopeStudentsCount} ${scopeStudentsCount === 1 ? "student" : "students"}`;

          const openAddClass = () => {
            setNewClassName("");
            setNewClassStudentsText("");
            setAddClassAutoOpenRoster(true);
            setShowAddClassModal(true);
          };

          const openNewFolderModal = (preselectClassIds: string[] = []) => {
            setEditingFolderId(null);
            setFolderNameInput("");
            setFolderColorInput("blue");
            setFolderSelectedClassIds(preselectClassIds);
            setShowFolderModal(true);
          };

          const openRenameFolderModal = (folder: ClassFolder) => {
            setEditingFolderId(folder.id);
            setFolderNameInput(folder.name);
            setFolderColorInput(folder.color);
            setFolderSelectedClassIds([]);
            setOpenFolderMenuId(null);
            setShowFolderModal(true);
          };

          const renderClassCard = (cls: HamScanClass) => {
            const themeIdx = Math.max(0, classes.findIndex((c) => c.id === cls.id));
            const theme = getHamScanClassTheme(themeIdx);
            const stuList = students.filter((s) => s.classId === cls.id);
            const minCard =
              stuList.length > 0 ? Math.min(...stuList.map((s) => s.cardNumber)) : 0;
            const maxCard =
              stuList.length > 0 ? Math.max(...stuList.map((s) => s.cardNumber)) : 0;
            const currentFid = getFolderIdForClass(cls.id);
            const currentFolderObj = currentFid
              ? folderStore.folders.find((f) => f.id === currentFid)
              : null;
            const isDragging = draggedClassId === cls.id;
            const isMenuOpen = openMoveMenuClassId === cls.id;

            return (
              <div
                key={cls.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", cls.id);
                  e.dataTransfer.effectAllowed = "move";
                  setDraggedClassId(cls.id);
                  setOpenMoveMenuClassId(null);
                }}
                onDragEnd={() => {
                  setDraggedClassId(null);
                  setDragOverTarget(null);
                }}
                className={`group relative bg-white border rounded-2xl transition-all flex items-center gap-2 pr-2 pl-2.5 py-3.5 ${
                  isDragging
                    ? "opacity-45 scale-[0.98] border-blue-400"
                    : "border-slate-200 hover:border-blue-400 hover:shadow-xs"
                }`}
              >
                {/* Subtle Drag Grip */}
                <span
                  className="text-slate-300 group-hover:text-slate-400 cursor-grab active:cursor-grabbing shrink-0 -ml-0.5"
                  title="Drag into a folder"
                >
                  <GripVertical size={15} />
                </span>

                {/* Main Click Area -> Open Class Roster */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClassId(cls.id);
                    setClassesSubView("roster");
                  }}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus:outline-none"
                >
                  <span
                    className={`w-10 h-10 rounded-xl ${theme.barBg} text-white flex items-center justify-center shrink-0`}
                  >
                    <Users size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-extrabold text-slate-900 tracking-tight truncate">
                      {cls.name}
                    </h2>
                    <div className="text-xs text-slate-500 font-medium tabular-nums truncate">
                      {stuList.length} {stuList.length === 1 ? "student" : "students"}
                      {stuList.length > 0 && (
                        <> · #{String(minCard).padStart(2, "0")}–#{String(maxCard).padStart(2, "0")}</>
                      )}
                      {query && currentFolderObj && !activeFolder && (
                        <> · {currentFolderObj.name}</>
                      )}
                    </div>
                  </div>
                </button>

                {/* Move to Folder Button */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenFolderMenuId(null);
                      setOpenMoveMenuClassId(isMenuOpen ? null : cls.id);
                    }}
                    title="Move to folder"
                    className={`p-2 rounded-xl transition cursor-pointer ${
                      isMenuOpen
                        ? "bg-blue-50 text-blue-600"
                        : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <FolderInput size={16} />
                  </button>

                  {isMenuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-full mt-1.5 w-52 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-30"
                    >
                      <div className="px-3 py-1 text-[11px] font-bold text-slate-400">
                        Move to folder
                      </div>

                      {folderStore.folders.map((folder) => {
                        const isHere = currentFid === folder.id;
                        const style = FOLDER_COLOR_STYLES[folder.color];
                        return (
                          <button
                            key={folder.id}
                            type="button"
                            onClick={() => handleMoveClassToFolder(cls.id, folder.id)}
                            className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                          >
                            <span className={`w-2.5 h-2.5 rounded-full ${style.swatch} shrink-0`} />
                            <span className="truncate flex-1">{folder.name}</span>
                            {isHere && <Check size={14} className="text-blue-600 shrink-0" />}
                          </button>
                        );
                      })}

                      {currentFid && (
                        <button
                          type="button"
                          onClick={() => handleMoveClassToFolder(cls.id, null)}
                          className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer border-t border-slate-100 mt-1 pt-2"
                        >
                          <ChevronLeft size={14} className="text-slate-400 shrink-0" />
                          <span>Move to Classes</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setOpenMoveMenuClassId(null);
                          openNewFolderModal([cls.id]);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-bold text-blue-600 hover:bg-blue-50/70 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1 pt-2"
                      >
                        <FolderPlus size={14} className="shrink-0" />
                        <span>New folder &amp; move</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setOpenMoveMenuClassId(null);
                          setClassToDelete(cls);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1 pt-2"
                      >
                        <Trash2 size={14} className="shrink-0" />
                        <span>Delete class</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          };

          const handleRootDrop = (e: React.DragEvent) => {
            e.preventDefault();
            const cid = e.dataTransfer.getData("text/plain") || draggedClassId;
            setDragOverTarget(null);
            setDraggedClassId(null);
            if (cid) handleMoveClassToFolder(cid, null);
          };

          const handleFolderDrop = (e: React.DragEvent, folderId: string) => {
            e.preventDefault();
            const cid = e.dataTransfer.getData("text/plain") || draggedClassId;
            setDragOverTarget(null);
            setDraggedClassId(null);
            if (cid) handleMoveClassToFolder(cid, folderId);
          };

          return (
            <div className="flex-1 max-w-6xl w-full mx-auto py-3 sm:py-5 flex flex-col gap-5">
              {/* Top Workspace Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Left: Title or Breadcrumb (Classes is also a drop target when inside a folder) */}
                <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                  {activeFolder ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(null)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverTarget("root");
                        }}
                        onDragLeave={() => {
                          if (dragOverTarget === "root") setDragOverTarget(null);
                        }}
                        onDrop={handleRootDrop}
                        className={`px-3 py-1.5 rounded-xl border text-sm font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                          dragOverTarget === "root"
                            ? "border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-500/25"
                            : "border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                        }`}
                      >
                        <ChevronLeft size={15} />
                        <span>{dragOverTarget === "root" ? "Drop to remove" : "Classes"}</span>
                      </button>
                      <ChevronRight size={15} className="text-slate-300 shrink-0" />
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl ${FOLDER_COLOR_STYLES[activeFolder.color].iconBg} flex items-center justify-center shrink-0`}
                        >
                          <FolderOpen size={16} />
                        </span>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight truncate">
                          {activeFolder.name}
                        </h1>
                      </div>
                    </>
                  ) : (
                    <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                      Classes
                    </h1>
                  )}
                  <span className="text-xs font-medium text-slate-500 tabular-nums pl-1">
                    {metaLabel}
                  </span>
                </div>

                {/* Right: Search + Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {classes.length >= 8 && !activeFolder && (
                    <div className="relative">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                      <input
                        type="text"
                        value={classSearchQuery}
                        onChange={(e) => setClassSearchQuery(e.target.value)}
                        placeholder="Search..."
                        className="w-40 sm:w-48 pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  {activeFolder ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openRenameFolderModal(activeFolder)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Edit3 size={14} />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(activeFolder.id)}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        title="Delete folder (classes are kept)"
                      >
                        <Trash2 size={14} />
                        <span>Delete Folder</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openNewFolderModal([])}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition"
                    >
                      <FolderPlus size={15} className="text-blue-600" />
                      <span>New Folder</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={openAddClass}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus size={15} />
                    <span>Add Class</span>
                  </button>
                </div>
              </div>

              {/* CUSTOM FOLDERS SECTION (only shown when folders exist at root) */}
              {visibleFolders.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold text-slate-500">
                      Folders
                    </h2>
                    {draggedClassId && (
                      <span className="text-xs font-semibold text-blue-600">
                        Drop class on a folder
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {visibleFolders.map((folder) => {
                      const style = FOLDER_COLOR_STYLES[folder.color];
                      const memberClasses = classes.filter(
                        (c) => getFolderIdForClass(c.id) === folder.id
                      );
                      const memberStudentsCount = students.filter((s) =>
                        memberClasses.some((c) => c.id === s.classId)
                      ).length;
                      const isOver = dragOverTarget === folder.id;
                      const isMenuOpen = openFolderMenuId === folder.id;

                      return (
                        <div
                          key={folder.id}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                            if (dragOverTarget !== folder.id) {
                              setDragOverTarget(folder.id);
                            }
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                              setDragOverTarget(null);
                            }
                          }}
                          onDrop={(e) => handleFolderDrop(e, folder.id)}
                          className="relative flex flex-col"
                        >
                          {/* Folder Tab */}
                          <div
                            className={`w-16 h-2.5 rounded-t-lg ${style.tab} translate-y-[1px] ml-0.5 transition-opacity ${
                              isOver ? "opacity-100" : "opacity-85"
                            }`}
                          />
                          <div
                            className={`border rounded-2xl rounded-tl-none px-4 py-3.5 transition-all flex items-center justify-between gap-2 ${
                              isOver
                                ? `${style.dropRing} scale-[1.01] shadow-md`
                                : "bg-white border-slate-200 hover:border-blue-400 hover:shadow-xs"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setActiveFolderId(folder.id)}
                              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus:outline-none"
                            >
                              <span
                                className={`w-10 h-10 rounded-xl ${style.iconBg} flex items-center justify-center shrink-0`}
                              >
                                {isOver ? <FolderOpen size={18} /> : <Folder size={18} />}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-slate-900 truncate">
                                  {folder.name}
                                </div>
                                <div className="text-xs font-medium text-slate-500 tabular-nums truncate">
                                  {isOver
                                    ? "Drop here"
                                    : memberClasses.length === 0
                                    ? "Empty"
                                    : `${memberClasses.length} ${memberClasses.length === 1 ? "class" : "classes"} · ${memberStudentsCount}`}
                                </div>
                              </div>
                            </button>

                            <div className="relative shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMoveMenuClassId(null);
                                  setOpenFolderMenuId(isMenuOpen ? null : folder.id);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                                aria-label="Folder options"
                              >
                                <MoreVertical size={15} />
                              </button>

                              {isMenuOpen && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 top-full mt-1.5 w-40 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-30"
                                >
                                  <button
                                    type="button"
                                    onClick={() => openRenameFolderModal(folder)}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Edit3 size={13} />
                                    <span>Rename</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteFolder(folder.id)}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* CLASSES GRID */}
              <section className="space-y-2.5">
                {visibleFolders.length > 0 && !activeFolder && (
                  <h2 className="text-xs font-bold text-slate-500">
                    {query ? "Matching Classes" : "Unfiled"}
                  </h2>
                )}

                {visibleClasses.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {visibleClasses.map((cls) => renderClassCard(cls))}
                  </div>
                ) : activeFolder ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center flex flex-col items-center gap-3">
                    <FolderOpen size={28} className="text-slate-300" />
                    <div className="text-sm font-bold text-slate-700">
                      Empty folder
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(null)}
                        className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        Back to Classes
                      </button>
                      <button
                        type="button"
                        onClick={openAddClass}
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                      >
                        Add Class
                      </button>
                    </div>
                  </div>
                ) : classes.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center flex flex-col items-center gap-3">
                    <Users size={28} className="text-slate-300" />
                    <div className="text-sm font-bold text-slate-700">
                      No classes yet
                    </div>
                    <button
                      type="button"
                      onClick={openAddClass}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={15} />
                      <span>Add Class</span>
                    </button>
                  </div>
                ) : query ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm font-semibold text-slate-500">
                    No matching classes
                  </div>
                ) : null}
              </section>
            </div>
          );
        })()}

        {/* ====================================================================
            TAB 2 SUBVIEW: CLASS ROSTER — STUDENT FULL NAMES & CARD NUMBERS
           ==================================================================== */}
        {activeNav === "classes" && classesSubView === "roster" && (() => {
          const activeClassIdx = Math.max(
            0,
            classes.findIndex((c) => c.id === activeClass?.id)
          );
          const theme = getHamScanClassTheme(activeClassIdx);
          const stuCount = allClassStudents.length;
          const rosterColsClass =
            stuCount <= 8
              ? "grid-cols-1 sm:grid-cols-2"
              : stuCount <= 18
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              : stuCount <= 32
              ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4"
              : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";

          return (
            <div
              className={
                isRosterFullscreenOverlay
                  ? "fixed inset-0 z-50 bg-slate-100 p-4 sm:p-8 flex flex-col gap-5 overflow-y-auto"
                  : "flex-1 w-full flex flex-col gap-4"
              }
            >
              {/* Top Action Header: Change Class • Class Title • Full Screen • Start */}
              <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-2xs shrink-0">
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRosterFullscreenOverlay(false);
                      setClassesSubView("list");
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft size={15} />
                    <span>
                      {activeFolderId
                        ? folderStore.folders.find((f) => f.id === activeFolderId)?.name || "Classes"
                        : "Classes"}
                    </span>
                  </button>

                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-10 h-10 rounded-xl ${theme.barBg} text-white flex items-center justify-center shrink-0`}>
                      <Users size={18} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                        {activeClass?.name || "Class"}
                      </h2>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {allClassStudents.length} {allClassStudents.length === 1 ? "student" : "students"} · Click any <span className="font-mono font-bold text-blue-600">#</span> badge to edit card number (1–60)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowBulkAddStudents(!showBulkAddStudents)}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus size={15} />
                    <span>Add Students</span>
                  </button>

                  {activeClass && (
                    <button
                      type="button"
                      onClick={() => setClassToDelete(activeClass)}
                      title="Move class to Recycle Bin"
                      className="p-2.5 rounded-xl border border-slate-200 hover:border-rose-200 hover:bg-rose-50 text-slate-500 hover:text-rose-600 transition cursor-pointer shrink-0"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowClassHistoryModal(true)}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                    title="View saved quiz history table for this class"
                  >
                    <History size={16} />
                    <span>History</span>
                  </button>
                </div>
              </div>

              {/* Live Validation / Auto-Save Status Banner for Card Number Edits */}
              {(() => {
                let liveWarning: string | null = null;
                if (editingCardStudentId) {
                  const cleaned = editingCardValue.replace(/[^0-9]/g, "");
                  if (cleaned) {
                    const num = parseInt(cleaned, 10);
                    if (num < 1 || num > 60) {
                      liveWarning = "Card number must be between #01 and #60.";
                    } else {
                      const conflict = allClassStudents.find(
                        (s) => s.id !== editingCardStudentId && s.cardNumber === num
                      );
                      if (conflict) {
                        liveWarning = `Card #${String(num).padStart(2, "0")} is already assigned to ${conflict.name} — choose a different number.`;
                      }
                    }
                  }
                }
                const bannerTone = liveWarning ? "error" : cardEditNotice?.tone;
                const bannerText = liveWarning || cardEditNotice?.text;
                if (!bannerText) return null;
                return (
                  <div
                    className={`rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-between gap-3 border shadow-2xs shrink-0 ${
                      bannerTone === "error"
                        ? "bg-rose-50 border-rose-200 text-rose-700"
                        : "bg-emerald-50 border-emerald-200 text-emerald-700"
                    }`}
                  >
                    <span>{bannerText}</span>
                    {!liveWarning && (
                      <button
                        type="button"
                        onClick={() => setCardEditNotice(null)}
                        className="p-0.5 rounded-lg hover:bg-black/5 cursor-pointer"
                        aria-label="Dismiss notice"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Optional Inline Add Student / Bulk Paste Bar */}
              {showBulkAddStudents && (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs shrink-0">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <form onSubmit={handleAddStudent} className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        value={newStudentName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                        placeholder="Enter student full name (e.g. Sophia Nguyen)..."
                        className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus size={15} />
                        <span>Add One</span>
                      </button>
                    </form>
                    <button
                      type="button"
                      onClick={() => setShowBulkAddStudents(false)}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
                    <textarea
                      rows={2}
                      value={bulkStudentsText}
                      onChange={(e) => setBulkStudentsText(e.target.value)}
                      placeholder="Or paste multiple full names (one per line or comma-separated)..."
                      className="flex-1 p-2.5 rounded-xl border border-slate-200 text-xs bg-slate-50/60 focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={handleBulkAddStudents}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Add All Names
                    </button>
                  </div>
                </div>
              )}

              {/* Projector-Friendly Student Full Name + Editable Card Number Grid */}
              <div className="flex-1 bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 shadow-2xs flex flex-col justify-between gap-6">
                {allClassStudents.length === 0 ? (
                  <div className="flex-1 py-12 flex flex-col items-center justify-center text-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                      <Users size={26} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">
                      No students yet
                    </h3>
                    <form onSubmit={handleAddStudent} className="w-full max-w-md flex items-center gap-2">
                      <input
                        type="text"
                        value={newStudentName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                        placeholder="Student full name..."
                        className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        + Add Student
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className={`grid ${rosterColsClass} gap-3 sm:gap-4 content-start`}>
                    {allClassStudents.map((stu) => {
                      const isEditingCard = editingCardStudentId === stu.id;
                      const parsedDraft = parseInt(editingCardValue.replace(/[^0-9]/g, ""), 10);
                      const isDraftInvalid =
                        isEditingCard &&
                        editingCardValue.trim() !== "" &&
                        (!Number.isInteger(parsedDraft) ||
                          parsedDraft < 1 ||
                          parsedDraft > 60 ||
                          allClassStudents.some(
                            (other) => other.id !== stu.id && other.cardNumber === parsedDraft
                          ));

                      return (
                        <div
                          key={stu.id}
                          className={`group px-4 py-3.5 rounded-2xl border flex items-center justify-between gap-2.5 transition ${
                            isEditingCard
                              ? isDraftInvalid
                                ? "border-rose-400 bg-rose-50/40 ring-2 ring-rose-200"
                                : "border-blue-500 bg-blue-50/30 ring-2 ring-blue-200"
                              : "border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="text-base sm:text-lg font-bold text-slate-900 break-words leading-snug flex-1 min-w-0">
                            {stu.name}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isEditingCard ? (
                              <div
                                className={`flex items-center px-2 py-1 rounded-xl border-2 bg-white shadow-xs ${
                                  isDraftInvalid ? "border-rose-500" : "border-blue-600"
                                }`}
                              >
                                <span
                                  className={`font-mono text-sm sm:text-base font-black select-none ${
                                    isDraftInvalid ? "text-rose-600" : "text-blue-600"
                                  }`}
                                >
                                  #
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  maxLength={2}
                                  autoFocus
                                  value={editingCardValue}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onChange={(e) => {
                                    const digitsOnly = e.target.value.replace(/[^0-9]/g, "").slice(0, 2);
                                    setEditingCardValue(digitsOnly);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      cancelCardEditRef.current = true;
                                      handleCommitStudentCardNumber(stu.id, editingCardValue);
                                    } else if (e.key === "Escape") {
                                      e.preventDefault();
                                      cancelCardEditRef.current = true;
                                      setEditingCardStudentId(null);
                                    }
                                  }}
                                  onBlur={() => {
                                    if (cancelCardEditRef.current) {
                                      cancelCardEditRef.current = false;
                                      return;
                                    }
                                    handleCommitStudentCardNumber(stu.id, editingCardValue);
                                  }}
                                  aria-label={`Edit card number for ${stu.name}`}
                                  className={`w-8 text-center font-mono text-sm sm:text-base font-black tabular-nums focus:outline-none bg-transparent ${
                                    isDraftInvalid ? "text-rose-700" : "text-slate-900"
                                  }`}
                                />
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  cancelCardEditRef.current = false;
                                  setEditingCardStudentId(stu.id);
                                  setEditingCardValue(String(stu.cardNumber));
                                }}
                                title={`Click to edit card number for ${stu.name} (1–60)`}
                                aria-label={`Edit card number ${stu.cardNumber} for ${stu.name}`}
                                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-mono text-sm sm:text-base font-black tabular-nums shrink-0 flex items-center gap-1 transition cursor-pointer shadow-2xs"
                              >
                                <span>#{String(stu.cardNumber).padStart(2, "0")}</span>
                                <Edit3 size={12} className="opacity-0 group-hover:opacity-90 transition-opacity -mr-0.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(stu.id)}
                              title={`Remove ${stu.name}`}
                              aria-label={`Remove ${stu.name}`}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ====================================================================
            STAGE 3: QR CODE & 6-CHAR ALPHANUMERIC ROOM CODE LOBBY (AUTO-STARTS ON SCAN / CODE ENTRY)
           ==================================================================== */}
        {activeNav === "live-session" && hostStage === "qr-lobby" && (() => {
          const pairUrl =
            typeof window !== "undefined"
              ? `${window.location.origin}${window.location.pathname}?game=hamscan&scanRoom=${roomCode}`
              : `?game=hamscan&scanRoom=${roomCode}`;

          return (
            <div className="flex-1 flex items-center justify-center py-4">
              <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full p-6 sm:p-10 shadow-sm flex flex-col gap-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <button
                    type="button"
                    onClick={() => setHostStage("setup")}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft size={15} />
                    <span>Back to Setup</span>
                  </button>

                  <div className="text-xs font-semibold text-slate-500 tabular-nums">
                    {activeClass ? `${activeClass.name} · ${classStudents.length} Students` : "Ready to Connect"}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                  {/* Left: Large Smartboard QR Code */}
                  <div className="md:col-span-5 flex flex-col items-center justify-center">
                    <div className="p-5 rounded-3xl bg-white border-2 border-slate-200 shadow-sm">
                      <QRCodeSVG value={pairUrl} size={240} level="M" />
                    </div>
                  </div>

                  {/* Right: 6-Character Letters & Numbers Room Code + Auto-Start Notice */}
                  <div className="md:col-span-7 space-y-5 text-center md:text-left">
                    <div className="space-y-1">
                      <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                        Connect Scanner
                      </h2>
                      <p className="text-sm text-slate-500">
                        Scan QR or enter room code.
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-2">
                      <div className="text-xs font-semibold text-slate-400">
                        Room Code
                      </div>
                      <div className="flex flex-wrap items-center justify-center md:justify-between gap-3">
                        <span className="font-mono text-4xl sm:text-5xl font-black tracking-[0.22em] text-amber-400 tabular-nums">
                          {roomCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(roomCode);
                            setCopiedLobbyCode(true);
                            window.setTimeout(() => setCopiedLobbyCode(false), 2000);
                          }}
                          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Copy size={14} />
                          <span>{copiedLobbyCode ? "Copied" : "Copy Code"}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(pairUrl);
                          setCopiedLobbyLink(true);
                          window.setTimeout(() => setCopiedLobbyLink(false), 2000);
                        }}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Copy size={14} />
                        <span>{copiedLobbyLink ? "Scanner Link Copied" : "Copy Scanner Link"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHostStage("live-quiz");
                          setIsScannerModalOpen(true);
                        }}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Camera size={14} />
                        <span>Use Webcam</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ====================================================================
            STAGE 4: LIVE QUIZ (Full-Screen Smartboard Stage + Live Class Roster)
           ==================================================================== */}
        {activeNav === "live-session" && hostStage === "live-quiz" && activeQuestion && (() => {
          const qHasMediaUrl = isMediaUrlValue(activeQuestion.text);
          const qParsed = splitEmbeddedMediaString(activeQuestion.text);
          const questionImgUrl =
            activeQuestion.imageUrl ||
            (qHasMediaUrl ? activeQuestion.text.trim() : qParsed.media);
          const questionPromptText = qHasMediaUrl
            ? ""
            : qParsed.media
            ? qParsed.text
            : activeQuestion.text;

          const allLetters: AnswerChoice[] = ["A", "B", "C", "D"];
          const nonEmptyLetters = allLetters.filter((letter) => {
            const rawText = (activeQuestion.options[letter] || "").trim();
            const rawImg = (activeQuestion.optionImages?.[letter] || "").trim();
            return Boolean(rawText || rawImg);
          });
          const visibleLetters =
            nonEmptyLetters.length > 0 ? nonEmptyLetters : allLetters;

          // Calculate dynamic scaling based on middle slider position (or boosted scale in Full Screen mode)
          const studentPanelPct = 100 - questionSplitPct; // 22..68
          // questionScale: 0.76 at 32%, ~1.0 at 62%, up to 1.28 at 78% (and 1.22 in Full Screen)
          const questionScale = isQuestionOnlyFullScreen
            ? 1.22
            : Math.max(
                0.76,
                Math.min(1.28, 0.76 + ((questionSplitPct - 32) / 46) * 0.52)
              );
          // studentScale: 0.72 at 22% width, ~1.0 at 38% width, up to 1.48 at 68% width
          const studentScale = Math.max(
            0.72,
            Math.min(1.48, 0.72 + ((studentPanelPct - 22) / 46) * 0.76)
          );

          const stuCount = classStudents.length;
          const studentGridCols =
            stuCount <= 10
              ? studentPanelPct >= 46
                ? 2
                : 1
              : stuCount <= 22
              ? studentPanelPct >= 52
                ? 3
                : 2
              : stuCount <= 34
              ? studentPanelPct >= 54
                ? 4
                : studentPanelPct >= 34
                ? 3
                : 2
              : studentPanelPct >= 48
              ? 4
              : 3;

          const baseStuFontPx =
            stuCount <= 14
              ? 15.5
              : stuCount <= 24
              ? 13.5
              : stuCount <= 34
              ? 12.2
              : 11;
          const studentNameFontPx = Math.round(baseStuFontPx * studentScale * 10) / 10;
          const studentCardNumFontPx = Math.max(
            9.5,
            Math.round((baseStuFontPx - 2) * studentScale * 10) / 10
          );
          const studentTilePadY = Math.max(4, Math.round(7 * studentScale));
          const studentTilePadX = Math.max(6, Math.round(10 * studentScale));

          const promptFontPx = Math.round(38 * questionScale);
          const optionFontPx = Math.round(28 * questionScale);
          const optionBadgeSizePx = Math.round(56 * questionScale);
          const optionBadgeFontPx = Math.round(25 * questionScale);
          const optionCardPadPx = Math.round(22 * questionScale);
          const optionCardMinHeightPx = Math.round(145 * questionScale);

          return (
            <div className="flex-1 flex flex-col gap-4">
              {/* Top Controls Bar (Change Class, Phone Room Code & Panel Size Slider on Left, Question Navigation on Right) */}
              <div className="bg-white border border-slate-200 rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-4 shadow-2xs shrink-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuestionOnlyFullScreen(false);
                      setHostStage("setup");
                    }}
                    className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                    title="Back to Live Quiz setup"
                  >
                    <ChevronLeft size={14} />
                    <span>Setup</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenQrLobby}
                    className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                    title="Show QR code and 6-character Room Code"
                  >
                    <QrCode size={14} />
                    <span>QR & Code ({roomCode})</span>
                  </button>

                  {/* Interactive Host Question Timer (Add / Minus + Start/Pause -> Triggers Cards Up Notice at 00:00) */}
                  <div
                    className={`flex items-center gap-1.5 rounded-xl border-2 px-2.5 py-1 transition shadow-2xs ${
                      isCardsUpNoticeVisible || questionTimerRemainingSec === 0
                        ? "bg-rose-50 border-rose-400 text-rose-800"
                        : isQuestionTimerRunning && questionTimerRemainingSec <= 5
                        ? "bg-amber-50 border-amber-400 text-amber-900"
                        : "bg-indigo-50/80 border-indigo-200 text-slate-800"
                    }`}
                  >
                    <Clock
                      size={15}
                      className={
                        isCardsUpNoticeVisible || questionTimerRemainingSec === 0
                          ? "text-rose-600 animate-pulse shrink-0"
                          : isQuestionTimerRunning
                          ? "text-indigo-600 shrink-0"
                          : "text-indigo-500 shrink-0"
                      }
                    />
                    <button
                      type="button"
                      onClick={() => handleAdjustQuestionTimer(-5)}
                      title="Subtract 5 seconds"
                      className="w-6 h-6 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
                    >
                      <Minus size={12} />
                    </button>

                    <span className="min-w-[50px] text-center font-mono text-xs sm:text-sm font-black tabular-nums">
                      {String(Math.floor(questionTimerRemainingSec / 60)).padStart(2, "0")}:
                      {String(questionTimerRemainingSec % 60).padStart(2, "0")}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleAdjustQuestionTimer(5)}
                      title="Add 5 seconds"
                      className="w-6 h-6 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-200 text-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
                    >
                      <Plus size={12} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        unlockHamScanAudio();
                        if (isQuestionTimerRunning) {
                          setIsQuestionTimerRunning(false);
                        } else {
                          if (questionTimerRemainingSec <= 0) {
                            setQuestionTimerRemainingSec(questionTimerDurationSec);
                          }
                          setIsCardsUpNoticeVisible(false);
                          setIsQuestionTimerRunning(true);
                          playTimerStartSound(soundEnabled);
                        }
                      }}
                      title={isQuestionTimerRunning ? "Pause timer" : "Start countdown timer"}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0 ${
                        isQuestionTimerRunning
                          ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                          : "bg-indigo-600 hover:bg-indigo-500 text-white"
                      }`}
                    >
                      {isQuestionTimerRunning ? <Pause size={12} /> : <Play size={12} />}
                      <span>{isQuestionTimerRunning ? "Pause" : "Start"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsQuestionTimerRunning(false);
                        setIsCardsUpNoticeVisible(false);
                        setQuestionTimerRemainingSec(questionTimerDurationSec);
                      }}
                      title="Reset question timer"
                      className="w-6 h-6 rounded-lg hover:bg-indigo-200/70 text-slate-500 hover:text-slate-800 flex items-center justify-center transition cursor-pointer shrink-0"
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>

                  {/* Sound Effects On / Off Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      unlockHamScanAudio();
                      setSoundEnabled((prev) => {
                        const next = !prev;
                        if (next) playCardScannedPopSound(true);
                        return next;
                      });
                    }}
                    title={soundEnabled ? "Mute quiz sound effects" : "Enable quiz sound effects"}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      soundEnabled
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                        : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                    }`}
                  >
                    {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                    <span>{soundEnabled ? "Sound On" : "Muted"}</span>
                  </button>
                </div>

                {/* Question Navigation, Reveal & End Quiz Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      persistCurrentQuizHistorySnapshot();
                      setShowRevealOverlay(false);
                      setShowPodiumOverlay(false);
                      setIsQuizEndedForPodium(false);
                      playQuestionChangeSound(soundEnabled);
                      setCurrentQuestionIndex((p) => Math.max(0, p - 1));
                    }}
                    disabled={currentQuestionIndex === 0}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft size={15} />
                    <span>Prev</span>
                  </button>

                  <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-mono font-bold text-slate-800 tabular-nums">
                    Question {currentQuestionIndex + 1} / {effectiveQuestions.length}
                  </span>

                  <button
                    onClick={() => {
                      persistCurrentQuizHistorySnapshot();
                      setShowRevealOverlay(false);
                      setShowPodiumOverlay(false);
                      setIsQuizEndedForPodium(false);
                      playQuestionChangeSound(soundEnabled);
                      setCurrentQuestionIndex((p) => Math.min(effectiveQuestions.length - 1, p + 1));
                    }}
                    disabled={currentQuestionIndex >= effectiveQuestions.length - 1}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Next</span>
                    <ChevronRight size={15} />
                  </button>

                  <button
                    onClick={() => {
                      unlockHamScanAudio();
                      handleToggleReveal(true);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      currentQuestionResult.revealed
                        ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm"
                        : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                    }`}
                  >
                    <Eye size={15} />
                    <span>
                      {!currentQuestionResult.revealed
                        ? "Reveal Answer"
                        : !isCurrentStudentAnswersRevealed
                        ? "Show Student Answers"
                        : "Student Answers"}
                    </span>
                  </button>

                  {currentQuestionResult.revealed && (
                    <button
                      onClick={() => {
                        setIsQuizEndedForPodium(false);
                        handleOpenPodiumOverlay();
                      }}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                    >
                      <Trophy size={15} />
                      <span>Show Podium</span>
                    </button>
                  )}

                  {/* End Quiz Button (Replaces Reset Scan icon -> Shows Final Podium) */}
                  <button
                    type="button"
                    onClick={handleEndQuizToPodium}
                    title="End quiz now and show class podium"
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                  >
                    <Flag size={14} />
                    <span>End Quiz</span>
                  </button>
                </div>
              </div>

              {/* FULL-VIEWPORT RESIZABLE SPLIT STAGE (QUESTIONS ON LEFT • SLIDER IN MIDDLE • STUDENTS ON RIGHT) */}
              <div
                ref={splitContainerRef}
                className={`flex-1 flex flex-col xl:flex-row items-stretch gap-3 xl:gap-0 ${
                  isDraggingSplit ? "select-none cursor-col-resize" : ""
                }`}
              >
                {/* Left Panel: Dynamically Scaled Projector Question & Answer Stage (True Full-Screen Viewport Mode when toggled from Host or Scanning Phone) */}
                <div
                  style={
                    isQuestionOnlyFullScreen
                      ? undefined
                      : { width: `${questionSplitPct}%` }
                  }
                  className={
                    isQuestionOnlyFullScreen
                      ? "fixed inset-0 z-40 w-screen h-screen bg-white p-5 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 overflow-y-auto"
                      : "max-xl:!w-full bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 lg:p-9 shadow-2xs flex flex-col justify-between gap-6 transition-[padding,width] duration-150 min-w-0"
                  }
                >
                  <div className="flex-1 flex flex-col justify-between gap-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs sm:text-sm font-bold uppercase tracking-wider">
                          Question {currentQuestionIndex + 1} of {effectiveQuestions.length}
                        </span>
                        {isQuestionOnlyFullScreen && (
                          <div className="hidden sm:flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                persistCurrentQuizHistorySnapshot();
                                setShowRevealOverlay(false);
                                setShowPodiumOverlay(false);
                                setIsQuizEndedForPodium(false);
                                playQuestionChangeSound(soundEnabled);
                                setCurrentQuestionIndex((p) => Math.max(0, p - 1));
                              }}
                              disabled={currentQuestionIndex === 0}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                            >
                              <ChevronLeft size={14} />
                              <span>Prev</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                unlockHamScanAudio();
                                handleToggleReveal(true);
                              }}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                currentQuestionResult.revealed
                                  ? "bg-emerald-600 hover:bg-emerald-500 text-white"
                                  : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                              }`}
                            >
                              <Eye size={14} />
                              <span>
                                {!currentQuestionResult.revealed
                                  ? "Reveal Answer"
                                  : "Student Answers"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                persistCurrentQuizHistorySnapshot();
                                setShowRevealOverlay(false);
                                setShowPodiumOverlay(false);
                                setIsQuizEndedForPodium(false);
                                playQuestionChangeSound(soundEnabled);
                                setCurrentQuestionIndex((p) =>
                                  Math.min(effectiveQuestions.length - 1, p + 1)
                                );
                              }}
                              disabled={currentQuestionIndex >= effectiveQuestions.length - 1}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                            >
                              <span>Next</span>
                              <ChevronRight size={14} />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2 px-4 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-mono text-sm sm:text-base font-bold text-slate-800 tabular-nums">
                          <span>Scanned:</span>
                          <span className="text-emerald-700 font-black">
                            {totalLiveResponses} / {classStudents.length}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsQuestionOnlyFullScreen((prev) => !prev)}
                          title={
                            isQuestionOnlyFullScreen
                              ? "Exit Full Screen and show student list"
                              : "Full Screen questions & options (hide student list)"
                          }
                          className={`px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                            isQuestionOnlyFullScreen
                              ? "bg-blue-600 hover:bg-blue-500 border-blue-600 text-white shadow-xs"
                              : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
                          }`}
                        >
                          {isQuestionOnlyFullScreen ? (
                            <Minimize2 size={15} />
                          ) : (
                            <Maximize2 size={15} />
                          )}
                          <span>
                            {isQuestionOnlyFullScreen ? "Exit Full Screen" : "Full Screen"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Question & Options — Replaced with "CARDS UP!" Notice & Girl Illustration when Timer Hits 00:00 */}
                    {isCardsUpNoticeVisible ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center py-4 sm:py-6 px-3 gap-5">
                        <div className="relative max-w-[460px] w-full rounded-3xl overflow-hidden border-4 border-amber-400 shadow-[0_14px_40px_rgba(245,158,11,0.28)] bg-amber-50">
                          <img
                            src={cardsUpGirlImg}
                            alt="Girl holding answer card up"
                            className="w-full h-auto max-h-[340px] object-cover block select-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <h2 className="text-3xl sm:text-5xl font-black tracking-tight text-amber-600 uppercase">
                            Cards Up!
                          </h2>
                          <p className="text-base sm:text-xl font-extrabold text-slate-700">
                            Time&apos;s up — hold your answer cards high for scanning!
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setIsCardsUpNoticeVisible(false)}
                            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-extrabold flex items-center gap-2 shadow-sm transition cursor-pointer"
                          >
                            <Eye size={16} />
                            <span>Show Question</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsCardsUpNoticeVisible(false);
                              setQuestionTimerRemainingSec(10);
                              setIsQuestionTimerRunning(true);
                            }}
                            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                          >
                            <Plus size={16} />
                            <span>+10s More Time</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Dynamically Scaled Question Prompt + Image/GIF Support */}
                        <div className="py-2 sm:py-3 px-1 space-y-4">
                          {questionImgUrl && (
                            <div className="flex justify-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setHostFullscreenImage({
                                    url: questionImgUrl,
                                    label:
                                      questionPromptText ||
                                      `Question ${currentQuestionIndex + 1}`,
                                  })
                                }
                                title="Click to view image full screen"
                                className="group relative rounded-2xl border border-slate-200/90 hover:border-blue-400 bg-slate-50/70 p-2 shadow-2xs transition cursor-zoom-in"
                              >
                                <img
                                  src={questionImgUrl}
                                  alt={questionPromptText || `Question ${currentQuestionIndex + 1}`}
                                  referrerPolicy="no-referrer"
                                  style={{ maxHeight: `${Math.round(250 * questionScale)}px` }}
                                  className="max-w-full object-contain rounded-xl select-none"
                                />
                                <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-xs font-bold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <ZoomIn size={13} />
                                  <span>Full Screen</span>
                                </span>
                              </button>
                            </div>
                          )}
                          {questionPromptText && (
                            <h2
                              style={{
                                fontSize: `clamp(1.35rem, ${promptFontPx}px, 3.6rem)`,
                                lineHeight: 1.18,
                              }}
                              className="font-extrabold text-slate-900 tracking-tight break-words"
                            >
                              {questionPromptText}
                            </h2>
                          )}
                        </div>

                        {/* Dynamically Scaled Classroom Answer Choices Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-5 my-auto">
                          {visibleLetters.map((letter) => {
                            const isCorrect = activeQuestion.correctAnswer === letter;
                            const count = liveAnswerDistribution[letter] || 0;
                            const pct =
                              totalLiveResponses > 0
                                ? Math.round((count / totalLiveResponses) * 100)
                                : 0;

                            const rawOptVal = (activeQuestion.options[letter] || "").trim();
                            const parsedOpt = splitEmbeddedMediaString(rawOptVal);
                            const optImageUrl =
                              (activeQuestion.optionImages?.[letter] || "").trim() ||
                              (isMediaUrlValue(rawOptVal) ? rawOptVal : parsedOpt.media);
                            const optDisplayText = isMediaUrlValue(rawOptVal)
                              ? ""
                              : parsedOpt.media
                              ? parsedOpt.text
                              : rawOptVal;

                            const badgeColor =
                              currentQuestionResult.revealed && isCorrect
                                ? "bg-emerald-600 text-white"
                                : letter === "A"
                                ? "bg-blue-600 text-white"
                                : letter === "B"
                                ? "bg-violet-600 text-white"
                                : letter === "C"
                                ? "bg-teal-600 text-white"
                                : "bg-amber-600 text-white";

                            const cardStyle = currentQuestionResult.revealed
                              ? isCorrect
                                ? "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20"
                                : "border-slate-200 bg-slate-50/70 opacity-75"
                              : "border-slate-200 bg-slate-50/50 hover:bg-white hover:border-blue-300";

                            return (
                              <div
                                key={letter}
                                style={{
                                  padding: `${optionCardPadPx}px`,
                                  minHeight: `${optionCardMinHeightPx}px`,
                                }}
                                className={`rounded-2xl border-2 transition flex flex-col justify-center gap-3.5 ${cardStyle}`}
                              >
                                <div className="flex items-center justify-between gap-3.5">
                                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                                    <span
                                      style={{
                                        width: `${optionBadgeSizePx}px`,
                                        height: `${optionBadgeSizePx}px`,
                                        fontSize: `${optionBadgeFontPx}px`,
                                      }}
                                      className={`rounded-2xl font-mono font-black flex items-center justify-center shrink-0 shadow-2xs ${badgeColor}`}
                                    >
                                      {letter}
                                    </span>

                                    <div className="flex-1 min-w-0 flex flex-col sm:flex-row items-center gap-3">
                                      {optImageUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setHostFullscreenImage({
                                              url: optImageUrl,
                                              label: optDisplayText
                                                ? `Option ${letter} · ${optDisplayText}`
                                                : `Option ${letter}`,
                                            })
                                          }
                                          title={`Click to view Option ${letter} image full screen`}
                                          className="group relative flex items-center justify-center bg-white/90 border border-slate-200/80 hover:border-blue-400 rounded-2xl p-2 shadow-2xs shrink-0 transition cursor-zoom-in"
                                        >
                                          <img
                                            src={optImageUrl}
                                            alt={optDisplayText || `Option ${letter}`}
                                            referrerPolicy="no-referrer"
                                            style={{
                                              height: `${Math.round(112 * questionScale)}px`,
                                              width: `${Math.round(112 * questionScale)}px`,
                                            }}
                                            className="object-contain select-none"
                                          />
                                          <span className="absolute bottom-1.5 right-1.5 p-1 rounded-md bg-slate-900/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                            <ZoomIn size={12} />
                                          </span>
                                        </button>
                                      )}
                                      {optDisplayText && (
                                        <div
                                          style={{
                                            fontSize: `clamp(1.15rem, ${optionFontPx}px, 2.75rem)`,
                                            lineHeight: 1.22,
                                          }}
                                          className="font-extrabold text-slate-900 break-words"
                                        >
                                          {optDisplayText}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {currentQuestionResult.revealed && (
                                    <div className="text-right font-mono shrink-0 tabular-nums">
                                      <div className="text-lg sm:text-xl font-black text-slate-900">
                                        {count} ({pct}%)
                                      </div>
                                      {isCorrect && (
                                        <div className="text-xs font-bold text-emerald-700">
                                          ✓ Correct
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {currentQuestionResult.revealed && (
                                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full transition-all duration-500 ${
                                        isCorrect ? "bg-emerald-500" : "bg-slate-400"
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {currentQuestionResult.revealed && !showRevealOverlay && (
                          <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                unlockHamScanAudio();
                                handleToggleReveal(true);
                              }}
                              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black flex items-center gap-2 shadow-sm transition cursor-pointer"
                            >
                              <Users size={16} />
                              <span>Show Student Answers</span>
                              <ArrowRight size={16} />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* MIDDLE INTERACTIVE SLIDER DIVIDER (Hidden in Question Full Screen mode) */}
                {!isQuestionOnlyFullScreen && (
                  <div
                    onPointerDown={(e) => {
                      e.preventDefault();
                      setIsDraggingSplit(true);
                    }}
                    onDoubleClick={() => setQuestionSplitPct(62)}
                    title="Drag left or right to make Questions bigger or Student Names bigger (Double-click to reset)"
                    className="hidden xl:flex w-6 shrink-0 flex-col items-center justify-center cursor-col-resize group select-none relative"
                  >
                    <div
                      className={`w-1.5 h-full rounded-full transition-colors ${
                        isDraggingSplit
                          ? "bg-blue-500"
                          : "bg-slate-200/80 group-hover:bg-blue-400/70"
                      }`}
                    />
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 w-6 h-16 rounded-full border shadow-sm flex flex-col items-center justify-center gap-0.5 transition-all ${
                        isDraggingSplit
                          ? "bg-blue-600 border-blue-600 text-white scale-110"
                          : "bg-white border-slate-300 text-slate-500 group-hover:border-blue-500 group-hover:text-blue-600"
                      }`}
                    >
                      <div className="flex items-center -space-x-1">
                        <ChevronLeft size={12} />
                        <ChevronRight size={12} />
                      </div>
                    </div>
                  </div>
                )}

                {/* Right Panel: Locked Selected Class Header + All Included Students (Hidden in Question Full Screen mode) */}
                {!isQuestionOnlyFullScreen && (
                  <div
                    style={{ width: `${studentPanelPct}%` }}
                    className="max-xl:!w-full bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3.5 min-w-0"
                  >
                  <div className="space-y-3 flex-1 flex flex-col">
                    {/* LOCKED SELECTED CLASS HEADER (Cannot be changed during Live Quiz) + HIDE / SHOW ANSWERS */}
                    {(() => {
                      const activeClassIdx = Math.max(
                        0,
                        classes.findIndex((c) => c.id === activeClass?.id)
                      );
                      const theme = getHamScanClassTheme(activeClassIdx);
                      return (
                        <div className="shrink-0">
                          <div
                            className={`px-3.5 py-2.5 rounded-xl ${theme.barBg} text-white shadow-xs flex flex-wrap items-center justify-between gap-2`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                                <Users size={13} className="text-white" />
                              </span>
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-white/90 shrink-0">
                                Class:
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-white/95 text-slate-900 text-xs sm:text-sm font-extrabold truncate max-w-[220px] shadow-2xs">
                                {activeClass ? activeClass.name : "No Class"} ({classStudents.length})
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${theme.badge}`}
                                title="Scanned responses in this class"
                              >
                                {totalLiveResponses}/{classStudents.length}
                              </span>
                              <button
                                type="button"
                                onClick={() => setHideStudentAnswers((prev) => !prev)}
                                title={
                                  hideStudentAnswers
                                    ? "Show scanned student answers"
                                    : "Hide scanned student answers"
                                }
                                className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer whitespace-nowrap transition"
                              >
                                {hideStudentAnswers ? <Eye size={12} /> : <EyeOff size={12} />}
                                <span>{hideStudentAnswers ? "Show" : "Hide"}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Live Scanned Progress Bar */}
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isCurrentStudentAnswersRevealed ? "bg-emerald-500" : "bg-amber-400"
                        }`}
                        style={{
                          width: `${
                            classStudents.length > 0
                              ? Math.round((totalLiveResponses / classStudents.length) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    {/* All Included Students Displayed at Once (Yellow Highlight When Scanned) */}
                    {classStudents.length === 0 ? (
                      <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-slate-200 space-y-3">
                        <p className="text-sm font-semibold text-slate-700">
                          No students selected for this class.
                        </p>
                        <button
                          type="button"
                          onClick={() => setHostStage("setup")}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition cursor-pointer"
                        >
                          Back to Setup
                        </button>
                      </div>
                    ) : (
                      <div
                        style={{
                          gridTemplateColumns: `repeat(${studentGridCols}, minmax(0, 1fr))`,
                        }}
                        className="grid gap-1.5 content-start flex-1"
                      >
                        {classStudents.map((stu) => {
                          const resp = getStudentResponse(stu);
                          const isCorrect =
                            resp && resp.answer === activeQuestion.correctAnswer;

                          const tileClass = !resp
                            ? "bg-slate-50/90 border-slate-200 text-slate-800"
                            : isCurrentStudentAnswersRevealed
                            ? isCorrect
                              ? "bg-emerald-50 border-emerald-500 text-emerald-950"
                              : "bg-rose-50 border-rose-400 text-rose-950"
                            : "bg-amber-50 border-amber-400 text-amber-950 shadow-[0_0_10px_rgba(251,191,36,0.28)]";

                          return (
                            <div
                              key={stu.id}
                              style={{
                                paddingTop: `${studentTilePadY}px`,
                                paddingBottom: `${studentTilePadY}px`,
                                paddingLeft: `${studentTilePadX}px`,
                                paddingRight: `${studentTilePadX}px`,
                              }}
                              className={`rounded-xl border flex items-center justify-between gap-2 transition ${tileClass}`}
                            >
                              <div
                                style={{
                                  fontSize: `${studentNameFontPx}px`,
                                  lineHeight: 1.25,
                                }}
                                className="font-semibold break-words flex-1 min-w-0"
                              >
                                {stu.name}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {resp && (isCurrentStudentAnswersRevealed || !hideStudentAnswers) && (
                                  <span
                                    style={{ fontSize: `${studentCardNumFontPx}px` }}
                                    className={`font-mono font-extrabold px-1.5 py-0.5 rounded border shadow-2xs ${
                                      isCurrentStudentAnswersRevealed
                                        ? isCorrect
                                          ? "bg-emerald-600 text-white border-emerald-500"
                                          : "bg-rose-600 text-white border-rose-500"
                                        : "bg-amber-400 text-slate-950 border-amber-500"
                                    }`}
                                  >
                                    {resp.answer}
                                  </span>
                                )}
                                <span
                                  style={{ fontSize: `${studentCardNumFontPx}px` }}
                                  className="font-mono font-normal text-slate-500 bg-white/90 px-1.5 py-0.5 rounded border border-slate-200/90 tabular-nums"
                                >
                                  #{stu.cardNumber}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                )}
              </div>

              {/* FULL-SCREEN SEQUENTIAL REVEAL ANSWER OVERLAY (First -> Last Student Glow + Sound FX) */}
              {showRevealOverlay && activeQuestion && (
                <HamScanRevealOverlay
                  classNameLabel={activeClass?.name || "Class"}
                  questionIndex={currentQuestionIndex}
                  totalQuestions={effectiveQuestions.length}
                  question={activeQuestion}
                  students={classStudents}
                  getStudentResponse={getStudentResponse}
                  onShowPodium={() => {
                    setIsQuizEndedForPodium(false);
                    handleOpenPodiumOverlay();
                  }}
                  onContinue={handleContinueToNextQuestion}
                  onClose={() => setShowRevealOverlay(false)}
                  onSequenceComplete={(hadCorrect, allCorrect) => {
                    if (allCorrect) {
                      triggerHostConfetti("mega");
                    } else if (hadCorrect) {
                      triggerHostConfetti("normal");
                    }
                  }}
                  hasNextQuestion={currentQuestionIndex < effectiveQuestions.length - 1}
                  soundEnabled={soundEnabled}
                  onToggleSound={() => setSoundEnabled((prev) => !prev)}
                />
              )}

              {/* FULL-SCREEN PODIUM & STUDENT PERCENTAGE SCORES OVERLAY */}
              {showPodiumOverlay && (
                <HamScanPodiumOverlay
                  classNameLabel={activeClass?.name || "Class"}
                  students={classStudents}
                  questions={effectiveQuestions}
                  sessionResults={sessionResults}
                  faceSnapshots={faceSnapshots}
                  onContinue={() => {
                    if (isQuizEndedForPodium) {
                      setShowPodiumOverlay(false);
                      setIsQuizEndedForPodium(false);
                      setIsQuestionOnlyFullScreen(false);
                      setHostStage("setup");
                    } else {
                      handleContinueToNextQuestion();
                    }
                  }}
                  onClose={() => {
                    setShowPodiumOverlay(false);
                    setIsQuizEndedForPodium(false);
                  }}
                  hasNextQuestion={
                    !isQuizEndedForPodium &&
                    currentQuestionIndex < effectiveQuestions.length - 1
                  }
                  isQuizEnded={isQuizEndedForPodium}
                  soundEnabled={soundEnabled}
                />
              )}
              {/* FULL-SCREEN IMAGE LIGHTBOX ON HOST LAPTOP (Triggered from Host click OR Scanning Phone tap) */}
              {hostFullscreenImage && (
                <div
                  onClick={() => setHostFullscreenImage(null)}
                  className="fixed inset-0 z-[60] bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-8 select-none"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between gap-4 shrink-0"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400">
                        Question {currentQuestionIndex + 1} of {effectiveQuestions.length}
                      </div>
                      {hostFullscreenImage.label && (
                        <div className="text-base sm:text-xl font-extrabold text-white truncate">
                          {hostFullscreenImage.label}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setHostFullscreenImage(null)}
                      className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-bold flex items-center gap-2 transition cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <X size={18} />
                      <span>Close Image</span>
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 flex items-center justify-center py-4">
                    <img
                      src={hostFullscreenImage.url}
                      alt={hostFullscreenImage.label || "Full screen question image"}
                      referrerPolicy="no-referrer"
                      onClick={(e) => e.stopPropagation()}
                      className="max-w-[94vw] max-h-[82vh] w-auto h-auto object-contain rounded-2xl shadow-2xl bg-black/30"
                    />
                  </div>

                  <div className="text-center text-xs font-medium text-slate-400 shrink-0">
                    Click outside or press Esc to return to the question
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* ====================================================================
            TAB 3: PRINT CARDS (6x6 HamTag Printable Answer Cards)
           ==================================================================== */}
        {activeNav === "answer-cards" && (
          <HamScanCardGenerator
            classes={classes}
            students={students}
            selectedClassId={selectedClassId}
            onSelectClassId={setSelectedClassId}
          />
        )}

        {/* CLASS QUIZ HISTORY TABLE MODAL */}
        {showClassHistoryModal && activeClass && (
          <HamScanHistoryModal
            classId={activeClass.id}
            className={activeClass.name}
            uid={user?.uid}
            onClose={() => setShowClassHistoryModal(false)}
          />
        )}
      </main>
    </div>
  );
};

/* ============================================================================
 * MOBILE PHONE SCANNER HUD — Full-Screen Teacher Smartphone Camera + Remote
 * ============================================================================ */
interface MobilePhoneScannerHUDProps {
  roomCode: string;
  fallbackStudents: HamScanStudent[];
  fallbackQuestion: HamScanQuestion;
  onExitPhoneMode: () => void;
}

const MobilePhoneScannerHUD: React.FC<MobilePhoneScannerHUDProps> = ({
  roomCode,
  fallbackStudents,
  fallbackQuestion,
  onExitPhoneMode,
}) => {
  const [roomState, setRoomState] = useState<CloudRoomState | null>(null);
  const [phoneViewMode, setPhoneViewMode] = useState<"question" | "camera">("question");
  const [localHostFullScreen, setLocalHostFullScreen] = useState<boolean>(false);
  const [phoneFullscreenImage, setPhoneFullscreenImage] = useState<{
    url: string;
    label?: string;
  } | null>(null);
  const [phoneImageZoomed, setPhoneImageZoomed] = useState<boolean>(false);
  const [localResponses, setLocalResponses] = useState<Record<string, ScannedResponse>>({});
  const [localRevealed, setLocalRevealed] = useState<boolean>(false);
  const [localStudentsRevealed, setLocalStudentsRevealed] = useState<boolean>(false);
  const [localShowPodium, setLocalShowPodium] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraReloadKey, setCameraReloadKey] = useState(0);
  const [isRefreshingCamera, setIsRefreshingCamera] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hideNamesOnScanner, setHideNamesOnScanner] = useState(false);
  const [faceCaptureEnabled] = useState(true);
  const [, setCapturedFacesCount] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detections, setDetections] = useState<DetectedCardBox[]>([]);
  const [stickyDetections, setStickyDetections] = useState<
    Array<DetectedCardBox & { seenAt: number; resolvedName: string }>
  >([]);
  const [showManualSheet, setShowManualSheet] = useState(false);
  const [cameraZoom, setCameraZoom] = useState<number>(DEFAULT_CAMERA_ZOOM);
  const [hwZoomCaps, setHwZoomCaps] = useState<HardwareZoomCaps>({
    supported: false,
    min: 1,
    max: 1,
    step: 0.1,
  });
  const [showZoomToast, setShowZoomToast] = useState<boolean>(false);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [viewportDims, setViewportDims] = useState<{ w: number; h: number }>({ w: 390, h: 640 });
  const [lastScannedBanner, setLastScannedBanner] = useState<{
    name: string;
    cardNumber: number;
    answer: AnswerChoice;
    isCorrect: boolean;
    faceUrl?: string;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastBeepRef = useRef<number>(0);
  const activeQuestionIdRef = useRef<string>("");
  const lastLocalFsToggleAtRef = useRef<number>(0);
  const lastLocalImageToggleAtRef = useRef<number>(0);
  const cameraZoomRef = useRef<number>(DEFAULT_CAMERA_ZOOM);
  cameraZoomRef.current = cameraZoom;
  const hwZoomCapsRef = useRef<HardwareZoomCaps>(hwZoomCaps);
  hwZoomCapsRef.current = hwZoomCaps;
  const pinchStateRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: DEFAULT_CAMERA_ZOOM,
  });
  const lastTapTimeRef = useRef<number>(0);
  const zoomToastTimerRef = useRef<number | null>(null);
  const stickyDetectionsMapRef = useRef<
    Map<number, DetectedCardBox & { seenAt: number; resolvedName: string }>
  >(new Map());
  const confirmBufferRef = useRef<
    Map<number, { answer: AnswerChoice; count: number; seenAt: number }>
  >(new Map());
  const bannerTimeoutRef = useRef<number | null>(null);
  const faceCaptureEnabledRef = useRef<boolean>(faceCaptureEnabled);
  faceCaptureEnabledRef.current = faceCaptureEnabled;
  const activeClassIdOnPhoneRef = useRef<string>("");
  activeClassIdOnPhoneRef.current = roomState?.classId || "";
  const capturedFaceQualityRef = useRef<
    Map<string, { quality: number; capturedAt: number; dataUrl: string; facePhotoUrl?: string }>
  >(new Map());
  const faceCaptureInFlightRef = useRef<boolean>(false);

  const updateZoomWithToast = useCallback((nextZoom: number) => {
    const clamped = clampCameraZoom(nextZoom);
    setCameraZoom(clamped);
    setShowZoomToast(true);
    if (zoomToastTimerRef.current) {
      window.clearTimeout(zoomToastTimerRef.current);
    }
    zoomToastTimerRef.current = window.setTimeout(() => {
      setShowZoomToast(false);
      zoomToastTimerRef.current = null;
    }, 1100);
  }, []);

  const playBeep = useCallback(
    (isCorrect = true) => {
      if (!soundEnabled) return;
      const now = Date.now();
      if (now - lastBeepRef.current < 160) return;
      lastBeepRef.current = now;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        if (isCorrect) {
          osc.frequency.setValueAtTime(920, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(1380, ctx.currentTime + 0.08);
        } else {
          osc.frequency.setValueAtTime(460, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.09);
        }
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
      } catch {}
    },
    [soundEnabled]
  );

  const applyIncomingRoomStateOnPhone = useCallback((incoming: CloudRoomState | null | undefined) => {
    if (!incoming) return;
    setRoomState((prev) => {
      if (prev && incoming.updatedAt && prev.updatedAt && incoming.updatedAt < prev.updatedAt) {
        return prev;
      }
      return incoming;
    });
    if (typeof incoming.revealed === "boolean") {
      setLocalRevealed(incoming.revealed);
    }
    if (typeof incoming.showPodium === "boolean") {
      setLocalShowPodium(incoming.showPodium);
    }
    if (
      typeof incoming.questionFullScreen === "boolean" &&
      Date.now() - lastLocalFsToggleAtRef.current > 850
    ) {
      setLocalHostFullScreen(incoming.questionFullScreen);
    }
    if (
      "fullscreenImageUrl" in incoming &&
      Date.now() - lastLocalImageToggleAtRef.current > 850
    ) {
      if (typeof incoming.fullscreenImageUrl === "string" && incoming.fullscreenImageUrl.trim()) {
        setPhoneFullscreenImage({
          url: incoming.fullscreenImageUrl.trim(),
          label: incoming.fullscreenImageLabel || undefined,
        });
      } else {
        setPhoneFullscreenImage(null);
        setPhoneImageZoomed(false);
      }
    }
    const nextQId = incoming.activeQuestion?.id || "";
    if (nextQId && activeQuestionIdRef.current && nextQId !== activeQuestionIdRef.current) {
      activeQuestionIdRef.current = nextQId;
      setLocalResponses(incoming.responses || {});
      setLocalRevealed(Boolean(incoming.revealed));
      setLocalStudentsRevealed(false);
      setLocalShowPodium(Boolean(incoming.showPodium));
      setPhoneFullscreenImage(null);
      setPhoneImageZoomed(false);
      setPhoneViewMode("question");
      setLastScannedBanner(null);
      stickyDetectionsMapRef.current.clear();
      confirmBufferRef.current.clear();
      setStickyDetections([]);
    } else {
      if (nextQId) activeQuestionIdRef.current = nextQId;
      if (incoming.responses) {
        if (Object.keys(incoming.responses).length === 0 && incoming.revealed === false) {
          setLocalResponses({});
          setLastScannedBanner(null);
          confirmBufferRef.current.clear();
        } else {
          setLocalResponses((prev) => ({
            ...prev,
            ...incoming.responses,
          }));
        }
      }
    }
  }, []);

  const phoneRealtimeRef = useRef<ClassroomRealtimeClient | null>(null);
  const phonePeerIdRef = useRef<string>(
    `phone_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`
  );

  // 1. Multi-Tier Ultra-Low-Latency Connection:
  //    Tier 1: Direct Same-Wi-Fi / 4G-5G Phone Hotspot WebRTC DataChannel (~1-6ms, zero cloud round-trip!)
  //    Tier 2: Persistent TCP_NODELAY /ws/hamscan WebSocket (~15-35ms)
  //    Tier 3: Adaptive HTTP / Firestore fallback ONLY when Tier 1 & Tier 2 are unavailable
  useEffect(() => {
    if (!roomCode) return;
    const now = Date.now();

    const rtClient = new ClassroomRealtimeClient({
      wsPath: "/ws/hamscan",
      roomCode,
      peerId: phonePeerIdRef.current,
      isHost: false,
      onMessage: (msg) => {
        if (!msg || typeof msg !== "object") return;
        if ((msg.type === "snapshot" || msg.type === "host_state") && msg.room) {
          applyIncomingRoomStateOnPhone(msg.room as CloudRoomState);
        }
      },
    });
    phoneRealtimeRef.current = rtClient;
    rtClient.connect();

    // Initial fast HTTP handshake to warm room state immediately even before WS finishes TLS upgrade
    fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomCode,
        phoneConnected: true,
        gameStarted: true,
        phoneJoinedAt: now,
        lastPhonePingAt: now,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.room) {
          applyIncomingRoomStateOnPhone(res.room as CloudRoomState);
        }
      })
      .catch(() => {});

    // Adaptive fallback poll — COMPLETELY PAUSED whenever Direct P2P or WebSocket is active!
    const pollInterval = window.setInterval(() => {
      if (rtClient.isHealthy()) return;
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.exists && res.room) {
            applyIncomingRoomStateOnPhone(res.room as CloudRoomState);
          }
        })
        .catch(() => {});
    }, 1600);

    // Same-browser BroadcastChannel
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
        bc.postMessage({
          type: "phone_update",
          room: {
            roomCode,
            phoneConnected: true,
            gameStarted: true,
            phoneJoinedAt: now,
            lastPhonePingAt: now,
          },
        });
        bc.onmessage = (ev) => {
          if (ev?.data?.type === "room_state" && ev.data.room) {
            applyIncomingRoomStateOnPhone(ev.data.room as CloudRoomState);
          }
        };
      } catch {}
    }

    // Firestore initial presence & backup listener
    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    setDoc(
      roomDocRef,
      {
        roomCode,
        phoneConnected: true,
        gameStarted: true,
        phoneJoinedAt: now,
        lastPhonePingAt: now,
      },
      { merge: true }
    ).catch(() => {});

    const unsub = onSnapshot(
      roomDocRef,
      (snap) => {
        if (snap.exists()) {
          applyIncomingRoomStateOnPhone(snap.data() as CloudRoomState);
        }
      },
      () => {}
    );

    return () => {
      rtClient.destroy();
      if (phoneRealtimeRef.current === rtClient) {
        phoneRealtimeRef.current = null;
      }
      unsub();
      window.clearInterval(pollInterval);
      try {
        bc?.close();
      } catch {}
    };
  }, [roomCode, applyIncomingRoomStateOnPhone]);

  // 2. Start Rear Smartphone Camera ONLY when teacher clicks Scan (phoneViewMode === "camera")
  useEffect(() => {
    if (phoneViewMode !== "camera") {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setCameraError(null);
      setDetections([]);
      setStickyDetections([]);
      stickyDetectionsMapRef.current.clear();
      confirmBufferRef.current.clear();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setCameraZoom(DEFAULT_CAMERA_ZOOM);

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        // Request continuous autofocus when supported so distant classroom cards stay sharp
        try {
          const videoTrack = stream.getVideoTracks()[0];
          const trackCaps = videoTrack?.getCapabilities?.() as Record<string, unknown> | undefined;
          if (
            videoTrack &&
            trackCaps &&
            Array.isArray(trackCaps.focusMode) &&
            trackCaps.focusMode.includes("continuous")
          ) {
            void videoTrack
              .applyConstraints({
                advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
              })
              .catch(() => {});
          }
        } catch {}
        const caps = readHardwareZoomCaps(stream);
        setHwZoomCaps(caps);
        if (caps.supported) {
          const split = computeZoomSplit(DEFAULT_CAMERA_ZOOM, caps);
          void applyHardwareZoomConstraint(stream, split.hwZoom);
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setCameraError(
            err?.message ||
              "Please allow camera access on your phone to scan student cards, or tap 'Student Checklist' below to mark answers manually."
          );
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [phoneViewMode, facingMode, cameraReloadKey]);

  // Apply native hardware optical/sensor zoom whenever cameraZoom changes
  useEffect(() => {
    const split = computeZoomSplit(cameraZoom, hwZoomCaps);
    if (split.hwZoom !== null && streamRef.current) {
      void applyHardwareZoomConstraint(streamRef.current, split.hwZoom);
    }
  }, [cameraZoom, hwZoomCaps]);

  // Track viewport size for exact video transform & AR overlay alignment across all zoom levels
  useEffect(() => {
    if (phoneViewMode !== "camera") return;
    const el = viewportRef.current;
    if (!el) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportDims({ w: rect.width, h: rect.height });
      }
    };
    syncSize();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", syncSize);
    return () => window.removeEventListener("resize", syncSize);
  }, [phoneViewMode]);

  useEffect(() => {
    return () => {
      if (zoomToastTimerRef.current) {
        window.clearTimeout(zoomToastTimerRef.current);
      }
    };
  }, []);

  const activeStudents: HamScanStudent[] = useMemo(() => {
    if (roomState?.students && roomState.students.length > 0) {
      return roomState.students.map((s) => ({
        id: s.id,
        name: s.name,
        studentNumber: `S-${s.cardNumber}`,
        classId: "live",
        cardNumber: s.cardNumber,
        avatarColor: "#2563EB",
        xp: 0,
        streak: 0,
        bestStreak: 0,
        badges: [],
        team: "Alpha Hamsters",
        totalAnswered: 0,
        totalCorrect: 0,
      }));
    }
    return fallbackStudents;
  }, [roomState?.students, fallbackStudents]);

  const activeResponses = useMemo(
    () => ({
      ...(roomState?.responses || {}),
      ...localResponses,
    }),
    [roomState?.responses, localResponses]
  );

  const activeQ = roomState?.activeQuestion || {
    id: fallbackQuestion.id,
    text: fallbackQuestion.text,
    imageUrl: fallbackQuestion.imageUrl,
    options: fallbackQuestion.options,
    optionImages: fallbackQuestion.optionImages,
    correctAnswer: fallbackQuestion.correctAnswer,
  };

  const correctAnswerUpper = String(activeQ.correctAnswer || "").trim().toUpperCase();

  // Refs for zero-lag camera loop (avoids restarting scanner whenever responses update)
  const activeStudentsRef = useRef<HamScanStudent[]>(activeStudents);
  activeStudentsRef.current = activeStudents;
  const activeResponsesRef = useRef<Record<string, ScannedResponse>>(activeResponses);
  activeResponsesRef.current = activeResponses;
  const activeQIdRef = useRef<string>(activeQ.id);
  activeQIdRef.current = activeQ.id;
  const correctAnswerRef = useRef<string>(correctAnswerUpper);
  correctAnswerRef.current = correctAnswerUpper;
  const playBeepRef = useRef(playBeep);
  playBeepRef.current = playBeep;
  const lastPhoneDetectionsSigRef = useRef<string>("");

  const pushResponsesToCloud = useCallback(
    (batch: ScannedResponse[]) => {
      if (!roomCode || batch.length === 0) return;
      const nextMap: Record<string, ScannedResponse> = { ...activeResponsesRef.current };
      const acceptedBatch: ScannedResponse[] = [];
      batch.forEach((item) => {
        const existing =
          nextMap[item.studentId] ||
          Object.values(nextMap).find((r) => r.cardNumber === item.cardNumber);
        // First-scan lock: ignore re-scans for students already recorded on this question
        if (existing && !item.isManualOverride) return;
        nextMap[item.studentId] = item;
        acceptedBatch.push(item);
      });

      if (acceptedBatch.length === 0) return;

      // Instant 0ms optimistic local state update on phone camera
      activeResponsesRef.current = nextMap;
      setLocalResponses((prev) => {
        const updated = { ...prev };
        acceptedBatch.forEach((item) => {
          updated[item.studentId] = item;
        });
        return updated;
      });

      const now = Date.now();
      const deltaPacket = {
        type: "scan_delta",
        roomCode,
        questionId: activeQIdRef.current,
        batch: acceptedBatch,
        phoneConnected: true,
        lastPhonePingAt: now,
      };

      // Tier 1 & 2: Tiny delta packet over Direct Wi-Fi / 4G-5G Hotspot P2P (~1-6ms) -> /ws/hamscan (~15-35ms)
      const sentRealtime = Boolean(
        phoneRealtimeRef.current?.sendFromStudent(deltaPacket, {
          mirrorToServer: true,
          queueIfOffline: true,
        })
      );

      // Same-browser BroadcastChannel (instant local tab sync)
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
          bc.postMessage(deltaPacket);
          bc.close();
        } catch {}
      }

      // Tier 3: Only use HTTP + Firestore fallback if BOTH P2P and WebSocket are offline (eliminates 4G/5G congestion!)
      if (!sentRealtime) {
        const updatePayload = {
          roomCode,
          responses: nextMap,
          phoneConnected: true,
          lastPhonePingAt: now,
        };
        fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatePayload),
        }).catch(() => {});
        const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
        setDoc(roomDocRef, updatePayload, { merge: true }).catch(() => {});
      }
    },
    [roomCode]
  );

  const pushResponsesToCloudRef = useRef(pushResponsesToCloud);
  pushResponsesToCloudRef.current = pushResponsesToCloud;

  // Send captured student portraits to Host via compact packets (disk URLs preferred so WebRTC never drops packets!)
  const pushFaceSnapshotsToHost = useCallback(
    (batch: StudentFaceSnapshot[]) => {
      if (!roomCode || batch.length === 0) return;
      const now = Date.now();

      for (let i = 0; i < batch.length; i++) {
        const s = batch[i];
        const compactSnap: StudentFaceSnapshot = s.facePhotoUrl
          ? {
              studentId: s.studentId,
              cardNumber: s.cardNumber,
              dataUrl: "",
              facePhotoUrl: s.facePhotoUrl,
              quality: s.quality,
              capturedAt: s.capturedAt,
              source: s.source,
            }
          : {
              ...s,
              dataUrl: compactFaceDataUrlForRelay(s.dataUrl),
            };
        if (!compactSnap.facePhotoUrl && !compactSnap.dataUrl) continue;

        const facePacket = {
          type: "face_snapshots",
          roomCode,
          snapshots: [compactSnap],
          phoneConnected: true,
          lastPhonePingAt: now,
        };

        const sentRealtime = Boolean(
          phoneRealtimeRef.current?.sendFromStudent(facePacket, {
            mirrorToServer: true,
            queueIfOffline: true,
          })
        );

        if (typeof BroadcastChannel !== "undefined") {
          try {
            const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
            bc.postMessage(facePacket);
            bc.close();
          } catch {}
        }

        // Always mirror compact URL snapshots to HTTP room memory for guaranteed delivery to Host Podium
        if (!sentRealtime || Boolean(compactSnap.facePhotoUrl)) {
          fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomCode,
              faceSnapshots: { [compactSnap.studentId]: compactSnap },
              phoneConnected: true,
              lastPhonePingAt: now,
            }),
          }).catch(() => {});
        }
      }
    },
    [roomCode]
  );
  const pushFaceSnapshotsToHostRef = useRef(pushFaceSnapshotsToHost);
  pushFaceSnapshotsToHostRef.current = pushFaceSnapshotsToHost;

  const sendRemoteCommand = (
    type: HamScanRemoteCommandType,
    extra?: { imageUrl?: string; imageLabel?: string }
  ) => {
    if (!roomCode) return;
    const now = Date.now();
    if (type === "reveal") {
      if (localRevealed) {
        setLocalStudentsRevealed(true);
      } else {
        setLocalRevealed(true);
        setLocalStudentsRevealed(false);
      }
      setLocalShowPodium(false);
      setPhoneFullscreenImage(null);
      setPhoneImageZoomed(false);
    } else if (type === "podium") {
      setLocalShowPodium(true);
      setPhoneFullscreenImage(null);
      setPhoneImageZoomed(false);
    } else if (type === "close-podium") {
      setLocalShowPodium(false);
    } else if (type === "continue" || type === "next" || type === "prev") {
      setLocalRevealed(false);
      setLocalStudentsRevealed(false);
      setLocalShowPodium(false);
      setPhoneFullscreenImage(null);
      setPhoneImageZoomed(false);
      setPhoneViewMode("question");
    } else if (type === "reset") {
      setLocalRevealed(false);
      setLocalStudentsRevealed(false);
      setLocalShowPodium(false);
      setPhoneFullscreenImage(null);
      setPhoneImageZoomed(false);
      setLocalResponses({});
      activeResponsesRef.current = {};
      setLastScannedBanner(null);
      stickyDetectionsMapRef.current.clear();
      setStickyDetections([]);
    } else if (type === "fullscreen-on") {
      lastLocalFsToggleAtRef.current = now;
      setLocalHostFullScreen(true);
    } else if (type === "fullscreen-off") {
      lastLocalFsToggleAtRef.current = now;
      setLocalHostFullScreen(false);
    } else if (type === "image-fullscreen-on" && extra?.imageUrl) {
      lastLocalImageToggleAtRef.current = now;
      setPhoneImageZoomed(false);
      setPhoneFullscreenImage({
        url: extra.imageUrl,
        label: extra.imageLabel,
      });
    } else if (type === "image-fullscreen-off") {
      lastLocalImageToggleAtRef.current = now;
      setPhoneFullscreenImage(null);
      setPhoneImageZoomed(false);
    }

    const remoteCommand: NonNullable<CloudRoomState["remoteCommand"]> = {
      type,
      nonce: now,
      ...(extra?.imageUrl ? { imageUrl: extra.imageUrl } : {}),
      ...(extra?.imageLabel ? { imageLabel: extra.imageLabel } : {}),
    };

    // Tier 1 & 2: Instant P2P / WebSocket remote control
    const sentRealtime = Boolean(
      phoneRealtimeRef.current?.sendFromStudent(
        {
          type: "remote_cmd",
          roomCode,
          remoteCommand,
          phoneConnected: true,
          lastPhonePingAt: now,
        },
        { mirrorToServer: true, queueIfOffline: true }
      )
    );

    const cmdPayload = {
      roomCode,
      remoteCommand,
      phoneConnected: true,
      lastPhonePingAt: now,
      ...(type === "reset" ? { clearResponses: true, responses: {} } : {}),
    };

    if (typeof BroadcastChannel !== "undefined") {
      try {
        const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
        bc.postMessage({ type: "phone_update", room: cmdPayload });
        bc.close();
      } catch {}
    }

    if (!sentRealtime) {
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cmdPayload),
      }).catch(() => {});

      const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
      setDoc(roomDocRef, cmdPayload, { merge: true }).catch(() => {});
    }
  };

  const handleToggleHostFullScreen = () => {
    sendRemoteCommand(localHostFullScreen ? "fullscreen-off" : "fullscreen-on");
  };

  const handleOpenFullscreenImage = (url: string, label?: string) => {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    sendRemoteCommand("image-fullscreen-on", {
      imageUrl: cleanUrl,
      imageLabel: label,
    });
  };

  const handleCloseFullscreenImage = () => {
    sendRemoteCommand("image-fullscreen-off");
  };

  const handleOpenCameraScanner = () => {
    if (phoneFullscreenImage) {
      sendRemoteCommand("image-fullscreen-off");
    }
    setShowManualSheet(false);
    setPhoneViewMode("camera");
  };

  // 3. Real-Time 6x6 HamTag Optical Recognition Loop (Runs ONLY while Camera Scanner is open)
  useEffect(() => {
    if (phoneViewMode !== "camera") return;
    let cancelled = false;
    let rafId = 0;
    let lastScanTs = 0;
    const MIN_SCAN_INTERVAL_MS = 85;

    const tick = (ts: number) => {
      if (cancelled) return;
      if (ts - lastScanTs >= MIN_SCAN_INTERVAL_MS) {
        lastScanTs = ts;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const viewportEl = viewportRef.current;
        if (video && canvas && video.readyState >= 2) {
          // Preserve native portrait/landscape camera aspect ratio AND crop exact zoomed region.
          // Use up to 960px resolution for wide classroom views so multiple far-away cards stay sharp,
          // while capping unnecessary upscaling on deep digital zoom.
          const vw = video.videoWidth || 1280;
          const vh = video.videoHeight || 720;
          const viewW = viewportEl?.clientWidth || video.clientWidth || vw;
          const viewH = viewportEl?.clientHeight || video.clientHeight || vh;
          const zoomSplit = computeZoomSplit(cameraZoomRef.current, hwZoomCapsRef.current);
          const geom = computeZoomViewportGeometry(
            vw,
            vh,
            viewW,
            viewH,
            zoomSplit.digitalScale,
            zoomSplit.wideFactor
          );

          const srcMax = Math.max(geom.srcW, geom.srcH);
          const maxSide = Math.min(960, Math.max(520, srcMax));
          const scale = maxSide / srcMax;
          const width = Math.max(160, Math.round(geom.srcW * scale));
          const height = Math.max(160, Math.round(geom.srcH * scale));
          if (canvas.width !== width) canvas.width = width;
          if (canvas.height !== height) canvas.height = height;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(
              video,
              geom.srcX,
              geom.srcY,
              geom.srcW,
              geom.srcH,
              0,
              0,
              width,
              height
            );
            const currentStudents = activeStudentsRef.current;
            const result = scanCanvasForHamTags(ctx, width, height, currentStudents, {
              skipDiagnostics: true,
            });
            const now = Date.now();

            // Temporal confirmation: exact 36/36 bit match confirms immediately on frame 1;
            // 1-2 bit error matches on very distant cards confirm on 2 consistent frames within 900ms
            const confirmBuf = confirmBufferRef.current;
            const confirmedDetections: DetectedCardBox[] = [];
            for (let i = 0; i < result.detections.length; i++) {
              const d = result.detections[i];
              if (d.status !== "recognized") continue;
              // Never show or emit detections outside the active class roster
              if (
                currentStudents.length > 0 &&
                !currentStudents.some((s) => s.cardNumber === d.cardNumber)
              ) {
                continue;
              }
              if (d.confidence >= 0.999) {
                confirmBuf.set(d.cardNumber, { answer: d.answer, count: 2, seenAt: now });
                confirmedDetections.push(d);
              } else {
                const prev = confirmBuf.get(d.cardNumber);
                if (prev && prev.answer === d.answer && now - prev.seenAt <= 900) {
                  const nextCount = prev.count + 1;
                  confirmBuf.set(d.cardNumber, { answer: d.answer, count: nextCount, seenAt: now });
                  if (nextCount >= 2) {
                    confirmedDetections.push(d);
                  }
                } else {
                  confirmBuf.set(d.cardNumber, { answer: d.answer, count: 1, seenAt: now });
                }
              }
            }
            confirmBuf.forEach((entry, cardNum) => {
              if (now - entry.seenAt > 1000) confirmBuf.delete(cardNum);
            });

            // Project zoomed canvas-space boxes back to exact viewport coordinates (0.5x to 24x)
            const mappedDetections = confirmedDetections.map((d) => {
              const projected = projectCanvasBoxToViewport(d, vw, vh, viewW, viewH, geom);
              return {
                ...d,
                x: projected.x,
                y: projected.y,
                width: projected.width,
                height: projected.height,
              };
            });

            // Short-hold sticky map (650ms) so AR tags on multiple distant cards stay steady without flickering
            const stickyMap = stickyDetectionsMapRef.current;
            mappedDetections.forEach((d) => {
              const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
              if (currentStudents.length > 0 && !matchedStu) return;
              const resolvedName = matchedStu?.name || "Student";
              stickyMap.set(d.cardNumber, {
                ...d,
                resolvedName,
                seenAt: now,
              });
            });
            stickyMap.forEach((entry, cardNum) => {
              if (now - entry.seenAt > 650) {
                stickyMap.delete(cardNum);
              }
            });

            const activeStickyList = Array.from(stickyMap.values());
            const sig =
              activeStickyList.length === 0
                ? ""
                : activeStickyList
                    .map(
                      (d) =>
                        `${d.cardNumber}:${d.answer}:${Math.round(d.x * 20)},${Math.round(d.y * 20)}`
                    )
                    .join("|");
            if (sig !== lastPhoneDetectionsSigRef.current) {
              lastPhoneDetectionsSigRef.current = sig;
              setDetections(mappedDetections);
              setStickyDetections(activeStickyList);
            }

            if (confirmedDetections.length > 0) {
              const validBatch: ScannedResponse[] = [];
              const currentRespMap = activeResponsesRef.current;
              const expectedCorrect = correctAnswerRef.current;
              let lastBatchCorrect = true;

              confirmedDetections.forEach((d) => {
                const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
                // Only record responses for actual students in the active class roster
                if (currentStudents.length > 0 && !matchedStu) return;
                const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
                const targetName = matchedStu?.name || "Student";
                const isCorrect =
                  Boolean(expectedCorrect) && d.answer.toUpperCase() === expectedCorrect;
                const existing =
                  currentRespMap[targetId] ||
                  Object.values(currentRespMap).find((r) => r.cardNumber === d.cardNumber);
                // First-scan lock: once scanned, scanning this card again cannot change the answer
                if (!existing) {
                  validBatch.push({
                    studentId: targetId,
                    cardNumber: d.cardNumber,
                    answer: d.answer,
                    confidence: d.confidence,
                    timestamp: now,
                    responseTimeMs: 1200,
                  });
                  lastBatchCorrect = isCorrect;
                  const cachedFaceUrl = capturedFaceQualityRef.current.get(targetId)?.dataUrl;
                  setLastScannedBanner({
                    name: targetName,
                    cardNumber: d.cardNumber,
                    answer: d.answer,
                    isCorrect,
                    faceUrl: cachedFaceUrl,
                  });
                  if (bannerTimeoutRef.current) {
                    window.clearTimeout(bannerTimeoutRef.current);
                  }
                  bannerTimeoutRef.current = window.setTimeout(() => {
                    setLastScannedBanner(null);
                  }, 2200);
                }
              });
              if (validBatch.length > 0) {
                playBeepRef.current(lastBatchCorrect);
                pushResponsesToCloudRef.current(validBatch);
              }

              // Podium + Class Rewards Face Cam: freeze exact detection frame, crop real face, upload to disk, and relay tiny URL
              if (faceCaptureEnabledRef.current && !faceCaptureInFlightRef.current) {
                const candidates: Array<{ det: DetectedCardBox; studentId: string }> = [];
                const qualityMap = capturedFaceQualityRef.current;
                for (let i = 0; i < confirmedDetections.length && candidates.length < 4; i++) {
                  const d = confirmedDetections[i];
                  const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
                  if (currentStudents.length > 0 && !matchedStu) continue;
                  const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
                  const estQuality = computeDetectionPortraitQuality(d, geom);
                  const prevCap = qualityMap.get(targetId);
                  if (
                    !prevCap ||
                    !prevCap.facePhotoUrl ||
                    (estQuality >= prevCap.quality * 1.12 && now - prevCap.capturedAt >= 1400)
                  ) {
                    candidates.push({ det: d, studentId: targetId });
                  }
                }
                if (candidates.length > 0) {
                  faceCaptureInFlightRef.current = true;
                  const geomCopy = {
                    srcX: geom.srcX,
                    srcY: geom.srcY,
                    srcW: geom.srcW,
                    srcH: geom.srcH,
                  };
                  const classIdForUpload = activeClassIdOnPhoneRef.current || roomCode || "default";
                  void (async () => {
                    try {
                      // Step 1: Capture all candidate crops IMMEDIATELY from the frozen video frame
                      const rawSnaps: StudentFaceSnapshot[] = [];
                      for (let i = 0; i < candidates.length; i++) {
                        if (cancelled) break;
                        const { det, studentId } = candidates[i];
                        const snap = await extractStudentFaceSnapshot(
                          video,
                          det,
                          geomCopy,
                          studentId
                        );
                        if (snap) {
                          const prevCap = capturedFaceQualityRef.current.get(studentId);
                          if (!prevCap || !prevCap.facePhotoUrl || snap.quality >= prevCap.quality) {
                            rawSnaps.push(snap);
                          }
                        }
                      }

                      // Step 2: Upload each portrait to /api/hamscan/student-face so Firestore never holds base64
                      const readyToSend: StudentFaceSnapshot[] = [];
                      for (let i = 0; i < rawSnaps.length; i++) {
                        if (cancelled) break;
                        const snap = rawSnaps[i];
                        const savedUrl = await uploadStudentFaceToServer({
                          classId: classIdForUpload,
                          studentId: snap.studentId,
                          cardNumber: snap.cardNumber,
                          dataUrl: snap.dataUrl,
                        });
                        const enriched: StudentFaceSnapshot = savedUrl
                          ? { ...snap, facePhotoUrl: savedUrl }
                          : snap;
                        capturedFaceQualityRef.current.set(snap.studentId, {
                          quality: enriched.quality,
                          capturedAt: enriched.capturedAt,
                          dataUrl: enriched.dataUrl,
                          facePhotoUrl: enriched.facePhotoUrl,
                        });
                        readyToSend.push(enriched);
                      }

                      if (!cancelled && readyToSend.length > 0) {
                        setCapturedFacesCount(capturedFaceQualityRef.current.size);
                        pushFaceSnapshotsToHostRef.current(readyToSend);
                        const latestSnap = readyToSend[readyToSend.length - 1];
                        setLastScannedBanner((prev) =>
                          prev && prev.cardNumber === latestSnap.cardNumber
                            ? {
                                ...prev,
                                faceUrl: latestSnap.facePhotoUrl || latestSnap.dataUrl,
                              }
                            : prev
                        );
                      }
                    } finally {
                      faceCaptureInFlightRef.current = false;
                    }
                  })();
                }
              }
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      if (bannerTimeoutRef.current) {
        window.clearTimeout(bannerTimeoutRef.current);
        bannerTimeoutRef.current = null;
      }
    };
  }, [phoneViewMode]);

  // Compact top-bar scan counters (only counting assigned class students when roster is loaded)
  const { scannedCount, correctCount, incorrectCount } = useMemo(() => {
    const byId = new Map<string, HamScanStudent>();
    const byCard = new Map<number, HamScanStudent>();
    activeStudents.forEach((s) => {
      byId.set(s.id, s);
      byCard.set(s.cardNumber, s);
    });
    let total = 0;
    let correct = 0;
    Object.values(activeResponses).forEach((resp) => {
      const stu = byId.get(resp.studentId) || byCard.get(resp.cardNumber);
      if (activeStudents.length > 0 && !stu) return;
      total++;
      if (
        Boolean(correctAnswerUpper) &&
        String(resp.answer || "").toUpperCase() === correctAnswerUpper
      ) {
        correct++;
      }
    });
    return {
      scannedCount: total,
      correctCount: correct,
      incorrectCount: total - correct,
    };
  }, [activeResponses, activeStudents, correctAnswerUpper]);
  const totalCount = activeStudents.length;

  // Parse question & option media identically to Host stage
  const phoneQHasMediaUrl = isMediaUrlValue(activeQ.text);
  const phoneQParsed = splitEmbeddedMediaString(activeQ.text);
  const phoneQuestionImgUrl =
    activeQ.imageUrl || (phoneQHasMediaUrl ? activeQ.text.trim() : phoneQParsed.media);
  const phoneQuestionPromptText = phoneQHasMediaUrl
    ? ""
    : phoneQParsed.media
    ? phoneQParsed.text
    : activeQ.text;
  const phoneAllLetters: AnswerChoice[] = ["A", "B", "C", "D"];
  const phoneNonEmptyLetters = phoneAllLetters.filter((letter) => {
    const rawText = (activeQ.options?.[letter] || "").trim();
    const rawImg = (activeQ.optionImages?.[letter] || "").trim();
    return Boolean(rawText || rawImg);
  });
  const phoneVisibleLetters =
    phoneNonEmptyLetters.length > 0 ? phoneNonEmptyLetters : phoneAllLetters;

  const phoneAnswerCounts = useMemo(() => {
    const counts: Record<AnswerChoice, number> = { A: 0, B: 0, C: 0, D: 0 };
    Object.values(activeResponses).forEach((r) => {
      const a = String(r.answer || "").toUpperCase() as AnswerChoice;
      if (a in counts) counts[a]++;
    });
    return counts;
  }, [activeResponses]);

  const currentQNumber = (roomState?.questionIndex ?? 0) + 1;
  const totalQNumber = roomState?.totalQuestions ?? 1;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between select-none overflow-hidden">
      {/* Compact Mobile Top Bar */}
      <div className="px-3.5 py-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {phoneViewMode === "camera" ? (
            <button
              type="button"
              onClick={() => setPhoneViewMode("question")}
              className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              title="Back to Question View"
            >
              <ArrowLeft size={16} />
              <span>Question</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onExitPhoneMode}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              title="Exit Mobile Scanner"
              aria-label="Exit Mobile Scanner"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold">
              <span className="text-emerald-400">ROOM {roomCode}</span>
              <span className="text-slate-500">·</span>
              <span className="text-white tabular-nums">
                Q{currentQNumber}/{totalQNumber}
              </span>
            </div>
            <div className="text-[11px] font-medium text-slate-400 tabular-nums truncate">
              {scannedCount}/{totalCount} scanned
              {phoneViewMode === "camera" && phoneQuestionPromptText
                ? ` · ${phoneQuestionPromptText}`
                : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Host Laptop Full-Screen Question Toggle */}
          <button
            type="button"
            onClick={handleToggleHostFullScreen}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
              localHostFullScreen
                ? "bg-blue-600 hover:bg-blue-500 border-blue-400 text-white shadow-sm"
                : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-100"
            }`}
            title={
              localHostFullScreen
                ? "Exit Full Screen on Host Laptop"
                : "Show Question Full Screen on Host Laptop"
            }
          >
            {localHostFullScreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            <span>{localHostFullScreen ? "Exit Full" : "Full Screen"}</span>
          </button>

          {phoneViewMode === "camera" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCameraError(null);
                  setIsRefreshingCamera(true);
                  setCameraReloadKey((k) => k + 1);
                  window.setTimeout(() => setIsRefreshingCamera(false), 600);
                }}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center transition cursor-pointer"
                title="Refresh camera"
                aria-label="Refresh camera"
              >
                <RefreshCw size={16} className={isRefreshingCamera ? "animate-spin" : ""} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
                }
                className="min-w-[40px] min-h-[40px] px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                title={
                  facingMode === "environment" ? "Switch to front camera" : "Switch to back camera"
                }
                aria-label={
                  facingMode === "environment" ? "Switch to front camera" : "Switch to back camera"
                }
              >
                <SwitchCamera size={16} className="text-sky-400" />
              </button>
              <button
                type="button"
                onClick={() => setHideNamesOnScanner((prev) => !prev)}
                className={`min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition cursor-pointer ${
                  hideNamesOnScanner
                    ? "bg-amber-400/20 border-amber-400/60 text-amber-300"
                    : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                }`}
                title={
                  hideNamesOnScanner
                    ? "Show student names"
                    : "Hide student names (show only card number and answer)"
                }
                aria-label={hideNamesOnScanner ? "Show student names" : "Hide student names"}
              >
                {hideNamesOnScanner ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center transition cursor-pointer"
            title={soundEnabled ? "Mute scan sound" : "Enable scan sound"}
            aria-label={soundEnabled ? "Mute scan sound" : "Enable scan sound"}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </div>

      {/* CENTER STAGE: QUESTIONS FIRST VIEW OR LIVE CAMERA SCANNER */}
      {phoneViewMode === "question" ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 bg-slate-950">
          {/* Question Card (Clickable to open full-screen image when question contains an image) */}
          <div
            onClick={() => {
              if (phoneQuestionImgUrl) {
                handleOpenFullscreenImage(
                  phoneQuestionImgUrl,
                  phoneQuestionPromptText || `Question ${currentQNumber}`
                );
              }
            }}
            role={phoneQuestionImgUrl ? "button" : undefined}
            tabIndex={phoneQuestionImgUrl ? 0 : undefined}
            onKeyDown={(e) => {
              if (phoneQuestionImgUrl && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                handleOpenFullscreenImage(
                  phoneQuestionImgUrl,
                  phoneQuestionPromptText || `Question ${currentQNumber}`
                );
              }
            }}
            className={`rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3.5 transition ${
              phoneQuestionImgUrl
                ? "cursor-pointer active:scale-[0.99] hover:border-blue-500/70"
                : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="font-mono font-bold text-sky-400">
                Question {currentQNumber} of {totalQNumber}
              </span>
              {phoneQuestionImgUrl && (
                <span className="inline-flex items-center gap-1 text-blue-400 font-semibold">
                  <ZoomIn size={13} />
                  <span>Tap image for Full Screen</span>
                </span>
              )}
            </div>

            {phoneQuestionImgUrl && (
              <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center p-2">
                <img
                  src={phoneQuestionImgUrl}
                  alt={phoneQuestionPromptText || `Question ${currentQNumber}`}
                  referrerPolicy="no-referrer"
                  className="max-h-56 w-auto max-w-full object-contain rounded-lg select-none"
                />
                <span className="absolute bottom-2.5 right-2.5 p-2 rounded-xl bg-slate-950/80 border border-white/20 text-white shadow-lg">
                  <Maximize2 size={15} />
                </span>
              </div>
            )}

            {phoneQuestionPromptText && (
              <h2 className="text-lg sm:text-xl font-extrabold text-white leading-snug break-words">
                {phoneQuestionPromptText}
              </h2>
            )}
          </div>

          {/* Answer Options List (Options containing images also open full-screen when tapped) */}
          <div className="space-y-2.5 pb-2">
            {phoneVisibleLetters.map((letter) => {
              const rawOptVal = (activeQ.options?.[letter] || "").trim();
              const parsedOpt = splitEmbeddedMediaString(rawOptVal);
              const optImgUrl =
                (activeQ.optionImages?.[letter] || "").trim() ||
                (isMediaUrlValue(rawOptVal) ? rawOptVal : parsedOpt.media);
              const optDisplayText = isMediaUrlValue(rawOptVal)
                ? ""
                : parsedOpt.media
                ? parsedOpt.text
                : rawOptVal;
              const isCorrect = Boolean(correctAnswerUpper) && letter === correctAnswerUpper;
              const letterCount = phoneAnswerCounts[letter] || 0;
              const letterPct =
                scannedCount > 0 ? Math.round((letterCount / scannedCount) * 100) : 0;

              const badgeColor =
                localRevealed && isCorrect
                  ? "bg-emerald-500 text-slate-950"
                  : letter === "A"
                  ? "bg-blue-600 text-white"
                  : letter === "B"
                  ? "bg-violet-600 text-white"
                  : letter === "C"
                  ? "bg-teal-600 text-white"
                  : "bg-amber-500 text-slate-950";

              return (
                <div
                  key={letter}
                  onClick={() => {
                    if (optImgUrl) {
                      handleOpenFullscreenImage(
                        optImgUrl,
                        optDisplayText ? `Option ${letter} · ${optDisplayText}` : `Option ${letter}`
                      );
                    }
                  }}
                  role={optImgUrl ? "button" : undefined}
                  tabIndex={optImgUrl ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (optImgUrl && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      handleOpenFullscreenImage(
                        optImgUrl,
                        optDisplayText ? `Option ${letter} · ${optDisplayText}` : `Option ${letter}`
                      );
                    }
                  }}
                  className={`rounded-2xl border p-3.5 transition space-y-2 ${
                    localRevealed && isCorrect
                      ? "bg-emerald-950/45 border-emerald-500/70"
                      : isCorrect
                      ? "bg-slate-900 border-emerald-500/35"
                      : "bg-slate-900 border-slate-800"
                  } ${optImgUrl ? "cursor-pointer active:scale-[0.99] hover:border-blue-500/70" : ""}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`w-10 h-10 rounded-xl font-mono text-base font-black flex items-center justify-center shrink-0 ${badgeColor}`}
                      >
                        {letter}
                      </span>

                      {optImgUrl && (
                        <div className="relative w-16 h-16 rounded-xl bg-slate-950 border border-slate-700/80 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                          <img
                            src={optImgUrl}
                            alt={optDisplayText || `Option ${letter}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain rounded-lg select-none"
                          />
                          <span className="absolute bottom-1 right-1 p-0.5 rounded bg-slate-950/85 text-white">
                            <ZoomIn size={11} />
                          </span>
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        {optDisplayText ? (
                          <div className="text-sm sm:text-base font-bold text-slate-100 leading-snug break-words">
                            {optDisplayText}
                          </div>
                        ) : optImgUrl ? (
                          <div className="text-xs font-semibold text-blue-400">
                            Tap to view Option {letter} full screen
                          </div>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-0.5 shrink-0 font-mono tabular-nums">
                      {isCorrect && (
                        <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-0.5">
                          <Check size={12} />
                          <span>Answer</span>
                        </span>
                      )}
                      {scannedCount > 0 && (
                        <span className="text-xs font-bold text-slate-300">
                          {letterCount} ({letterPct}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {scannedCount > 0 && (
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isCorrect ? "bg-emerald-500" : "bg-sky-500/70"
                        }`}
                        style={{ width: `${letterPct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (() => {
        const zoomSplit = computeZoomSplit(cameraZoom, hwZoomCaps);
        const renderGeom = computeZoomViewportGeometry(
          videoDims.w,
          videoDims.h,
          viewportDims.w,
          viewportDims.h,
          zoomSplit.digitalScale,
          zoomSplit.wideFactor
        );

        const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchStateRef.current = {
              active: true,
              startDist: Math.max(12, Math.hypot(dx, dy)),
              startZoom: cameraZoomRef.current,
            };
          } else if (e.touches.length === 1) {
            const target = e.target as HTMLElement | null;
            if (target?.closest("[data-zoom-control='true']")) return;
            const nowTs = Date.now();
            if (nowTs - lastTapTimeRef.current < 280) {
              lastTapTimeRef.current = 0;
              updateZoomWithToast(
                Math.abs(cameraZoomRef.current - DEFAULT_CAMERA_ZOOM) > 0.15
                  ? DEFAULT_CAMERA_ZOOM
                  : 2
              );
            } else {
              lastTapTimeRef.current = nowTs;
            }
          }
        };

        const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
          if (e.touches.length === 2 && pinchStateRef.current.active) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const ratio = dist / Math.max(12, pinchStateRef.current.startDist);
            updateZoomWithToast(pinchStateRef.current.startZoom * ratio);
          }
        };

        const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
          if (e.touches.length < 2) {
            pinchStateRef.current.active = false;
          }
        };

        const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
          if (Math.abs(e.deltaY) < 1) return;
          const factor = e.deltaY < 0 ? 1.12 : 0.89;
          updateZoomWithToast(cameraZoomRef.current * factor);
        };

        return (
          <div
            ref={viewportRef}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onWheel={handleWheel}
            className="relative flex-1 bg-black flex items-center justify-center overflow-hidden touch-none"
          >
            <video
              ref={videoRef}
              playsInline
              muted
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  setVideoDims({ w: v.videoWidth, h: v.videoHeight });
                }
              }}
              className="w-full h-full object-contain origin-center will-change-transform"
              style={{
                transform: `scale(${renderGeom.cssScale})`,
              }}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Aiming Reticle & Top Status Overlay */}
            <div className="pointer-events-none absolute inset-4 border-2 border-white/20 rounded-3xl flex flex-col justify-between p-3">
              <div className="flex items-start justify-between gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-xs text-[11px] font-mono text-slate-200">
                  Point camera at student cards · Pinch to zoom
                </span>
                {lastScannedBanner && (
                  <span
                    className={`px-3 py-1 rounded-lg text-xs font-bold shadow-lg flex items-center gap-1.5 border ${
                      lastScannedBanner.isCorrect
                        ? "bg-emerald-600/95 border-emerald-300 text-white"
                        : "bg-rose-600/95 border-rose-300 text-white"
                    }`}
                  >
                    {!hideNamesOnScanner && lastScannedBanner.faceUrl && (
                      <img
                        src={lastScannedBanner.faceUrl}
                        alt={lastScannedBanner.name}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover border border-white/80 shrink-0"
                      />
                    )}
                    <span>{lastScannedBanner.isCorrect ? "✓" : "✗"}</span>
                    {hideNamesOnScanner ? (
                      <span className="font-mono font-black tabular-nums">
                        #{String(lastScannedBanner.cardNumber).padStart(2, "0")}
                      </span>
                    ) : (
                      <span className="truncate max-w-[140px]">{lastScannedBanner.name}</span>
                    )}
                    <span className="font-mono font-black px-1.5 py-0.2 rounded bg-black/25">
                      {lastScannedBanner.answer}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Live Center Zoom Indicator Toast while Pinching or Sliding */}
            {showZoomToast && (
              <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/85 border border-white/25 backdrop-blur-md text-amber-300 font-mono text-sm font-black tracking-tight shadow-xl">
                {formatCameraZoom(cameraZoom)}
              </div>
            )}

            {/* Live AR Bounding Boxes & Floating Student Tags (Displays Locked First-Scan Answer) */}
            {stickyDetections.map((det) => {
              const lockedResp =
                Object.values(activeResponses).find((r) => r.cardNumber === det.cardNumber) ||
                undefined;
              const displayedAnswer = lockedResp ? lockedResp.answer : det.answer;
              const isLocked = Boolean(lockedResp);
              const isCorrect =
                Boolean(correctAnswerUpper) &&
                String(displayedAnswer || "").toUpperCase() === correctAnswerUpper;

              const boxStyle = isCorrect
                ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_rgba(16,185,129,0.55)]"
                : "border-rose-500 bg-rose-500/20 shadow-[0_0_24px_rgba(244,63,94,0.55)]";

              const nameTagStyle = isCorrect
                ? "bg-emerald-600/95 border-emerald-300 text-white shadow-[0_4px_16px_rgba(16,185,129,0.5)]"
                : "bg-rose-600/95 border-rose-300 text-white shadow-[0_4px_16px_rgba(244,63,94,0.5)]";

              return (
                <div
                  key={det.cardNumber}
                  className={`absolute border-2 rounded-xl pointer-events-none transition-all duration-100 ${boxStyle}`}
                  style={{
                    left: `${det.x * 100}%`,
                    top: `${det.y * 100}%`,
                    width: `${det.width * 100}%`,
                    height: `${det.height * 100}%`,
                  }}
                >
                  <div
                    className={`absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-lg border text-xs font-extrabold tracking-tight flex items-center gap-1.5 ${nameTagStyle}`}
                  >
                    <span className="font-black">{isCorrect ? "✓" : "✗"}</span>
                    {hideNamesOnScanner ? (
                      <span className="font-mono font-black tabular-nums">
                        #{String(det.cardNumber).padStart(2, "0")}
                      </span>
                    ) : (
                      <span className="max-w-[180px] truncate">{det.resolvedName}</span>
                    )}
                    <span className="font-mono font-black px-1.5 py-0.5 rounded bg-black/25 text-[11px] leading-none inline-flex items-center gap-1">
                      <span>{displayedAnswer}</span>
                      {isLocked && <Lock size={10} className="opacity-90" />}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Automatic Camera Zoom Slider (always visible, no preset buttons) */}
            {!cameraError && (
              <div
                data-zoom-control="true"
                className="absolute bottom-3 inset-x-3 z-20 flex justify-center pointer-events-none"
              >
                <div className="pointer-events-auto w-full max-w-xs px-3.5 py-2.5 rounded-full bg-slate-950/80 border border-white/15 backdrop-blur-md flex items-center gap-3 shadow-xl">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={0.5}
                    value={zoomToSliderPos(cameraZoom)}
                    onChange={(e) => updateZoomWithToast(sliderPosToZoom(Number(e.target.value)))}
                    aria-label="Camera Zoom Level"
                    className="flex-1 accent-amber-400 cursor-pointer h-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => updateZoomWithToast(DEFAULT_CAMERA_ZOOM)}
                    className="font-mono text-xs font-black text-amber-300 min-w-[40px] text-right tabular-nums cursor-pointer"
                    title="Reset zoom to default"
                  >
                    {formatCameraZoom(cameraZoom)}
                  </button>
                </div>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 bg-slate-950/90 p-6 flex flex-col items-center justify-center text-center">
                <p className="text-sm font-semibold text-white max-w-sm mb-4">
                  {cameraError}
                </p>
                <button
                  onClick={() => setShowManualSheet(true)}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                >
                  Open Student Tap Checklist
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Bottom Ergonomic Thumb-Zone Remote Control Bar (Prominent Scan Button Under Question + Remote Controls) */}
      <div className="bg-slate-900 border-t border-slate-800 px-3.5 pt-3 pb-3.5 space-y-2.5 shrink-0">
        {phoneViewMode === "question" && (
          <button
            type="button"
            onClick={handleOpenCameraScanner}
            className="w-full min-h-[54px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-base flex items-center justify-center gap-2.5 shadow-[0_8px_24px_rgba(16,185,129,0.32)] active:scale-[0.98] transition cursor-pointer"
          >
            <ScanLine size={22} />
            <span>Scan Cards</span>
            <Camera size={19} className="opacity-85" />
          </button>
        )}

        {localShowPodium ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => sendRemoteCommand("close-podium")}
              className="min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
            >
              <ChevronLeft size={16} />
              <span>Back</span>
            </button>

            <button
              onClick={() => sendRemoteCommand("continue")}
              className="min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition shadow-md"
            >
              <span>Continue</span>
              <ArrowRight size={16} />
            </button>
          </div>
        ) : localRevealed && !localStudentsRevealed ? (
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => sendRemoteCommand("reveal")}
              className="min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition shadow-md px-1"
            >
              <Users size={15} />
              <span>Students</span>
            </button>

            <button
              onClick={() => sendRemoteCommand("podium")}
              className="min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition shadow-md px-1"
            >
              <Trophy size={15} />
              <span>Podium</span>
            </button>

            <button
              onClick={() => sendRemoteCommand("continue")}
              className="min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition shadow-md px-1"
            >
              <span>Next</span>
              <ArrowRight size={15} />
            </button>
          </div>
        ) : localRevealed ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => sendRemoteCommand("podium")}
              className="min-h-[48px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition shadow-md"
            >
              <Trophy size={16} />
              <span>Show Podium</span>
            </button>

            <button
              onClick={() => sendRemoteCommand("continue")}
              className="min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition shadow-md"
            >
              <span>Continue</span>
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => sendRemoteCommand("prev")}
              className="min-h-[46px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
            >
              <ChevronLeft size={16} />
              <span>Prev Q</span>
            </button>

            <button
              onClick={() => sendRemoteCommand("reveal")}
              className="min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
            >
              <Eye size={16} />
              <span>Reveal</span>
            </button>

            <button
              onClick={() => sendRemoteCommand("next")}
              className="min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
            >
              <span>Next Q</span>
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          {phoneViewMode === "camera" && (
            <button
              type="button"
              onClick={() => setPhoneViewMode("question")}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <FileText size={15} className="text-sky-400" />
              <span>Question</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowManualSheet(!showManualSheet)}
            className="flex-1 min-h-[44px] rounded-xl bg-slate-800/90 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Users size={15} className="text-blue-400" />
            <span>
              {showManualSheet
                ? "Hide Student Tap List"
                : `Student Tap Checklist (${scannedCount}/${totalCount} Scanned)`}
            </span>
          </button>
        </div>
      </div>

      {/* Slide-Up Student Manual Tap Drawer */}
      {showManualSheet && (
        <div className="fixed inset-x-0 bottom-0 z-50 bg-slate-900 border-t border-slate-700 rounded-t-3xl max-h-[68vh] flex flex-col shadow-2xl">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <span className="text-sm font-bold text-white">
              Tap A/B/C/D for Any Student ({scannedCount}/{totalCount})
            </span>
            <button
              onClick={() => setShowManualSheet(false)}
              className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {activeStudents.map((stu) => {
              const resp = activeResponses[stu.id];
              const isRespCorrect =
                resp &&
                Boolean(correctAnswerUpper) &&
                String(resp.answer || "").toUpperCase() === correctAnswerUpper;
              return (
                <div
                  key={stu.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    resp
                      ? isRespCorrect
                        ? "bg-emerald-950/35 border-emerald-500/50"
                        : "bg-rose-950/35 border-rose-500/50"
                      : "bg-slate-950 border-slate-800"
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-400 tabular-nums shrink-0">
                      #{String(stu.cardNumber).padStart(2, "0")}
                    </span>
                    {!hideNamesOnScanner && (
                      <span
                        className={`text-xs font-bold truncate ${
                          resp
                            ? isRespCorrect
                              ? "text-emerald-400"
                              : "text-rose-400"
                            : "text-white"
                        }`}
                      >
                        {stu.name}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                      const isSel = resp?.answer === letter;
                      const letterIsCorrect =
                        Boolean(correctAnswerUpper) && letter === correctAnswerUpper;
                      return (
                        <button
                          key={letter}
                          onClick={() => {
                            playBeep(letterIsCorrect);
                            setLastScannedBanner({
                              name: stu.name,
                              cardNumber: stu.cardNumber,
                              answer: letter,
                              isCorrect: letterIsCorrect,
                            });
                            pushResponsesToCloud([
                              {
                                studentId: stu.id,
                                cardNumber: stu.cardNumber,
                                answer: letter,
                                confidence: 1,
                                timestamp: Date.now(),
                                responseTimeMs: 1000,
                                isManualOverride: true,
                              },
                            ]);
                          }}
                          className={`w-9 h-9 rounded-lg font-mono text-xs font-black cursor-pointer ${
                            isSel
                              ? letterIsCorrect
                                ? "bg-emerald-500 text-slate-950"
                                : "bg-rose-500 text-white"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {letter}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Screen Image Lightbox on Scanning Device (Also mirrored full-screen on Host Laptop) */}
      {phoneFullscreenImage && (
        <div
          onClick={handleCloseFullscreenImage}
          className="fixed inset-0 z-[70] bg-black/95 backdrop-blur-md flex flex-col justify-between p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-3 shrink-0"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-bold text-emerald-400">
                Full Screen on Host · Q{currentQNumber}/{totalQNumber}
              </div>
              {phoneFullscreenImage.label && (
                <div className="text-sm font-bold text-white truncate">
                  {phoneFullscreenImage.label}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleCloseFullscreenImage}
              className="min-w-[44px] min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              aria-label="Close full screen image"
            >
              <X size={18} />
              <span>Close</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto py-4">
            <img
              src={phoneFullscreenImage.url}
              alt={phoneFullscreenImage.label || "Full screen question image"}
              referrerPolicy="no-referrer"
              onClick={(e) => {
                e.stopPropagation();
                setPhoneImageZoomed((z) => !z);
              }}
              className={`max-w-full max-h-full object-contain rounded-xl transition-transform duration-200 cursor-zoom-in ${
                phoneImageZoomed ? "scale-150 cursor-zoom-out" : "scale-100"
              }`}
            />
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="grid grid-cols-2 gap-2.5 shrink-0"
          >
            <button
              type="button"
              onClick={handleCloseFullscreenImage}
              className="min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Minimize2 size={16} />
              <span>Back to Question</span>
            </button>
            <button
              type="button"
              onClick={handleOpenCameraScanner}
              className="min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ScanLine size={18} />
              <span>Scan Cards</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default HamScan;
