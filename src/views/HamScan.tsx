import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  ArrowLeft,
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
  Trash2,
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
  BookOpen,
  Check,
  X,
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
  AnswerChoice,
  DetectedCardBox,
  HamScanClass,
  HamScanQuestion,
  HamScanStudent,
  INITIAL_HAMSCAN_QUESTIONS,
  QuestionSessionResult,
  ScannedResponse,
  scanCanvasForHamTags,
} from "../utils/hamscanEngine";
import { HamScanCardGenerator } from "../components/HamScanCardGenerator";
import { HamScanCameraModal } from "../components/HamScanCameraModal";

type NavSection = "live-session" | "roster-questions" | "answer-cards";
type HostFlowStage = "pick-class" | "class-roster" | "qr-lobby" | "live-quiz";

interface HamScanProps {
  onViewChange: (view: ViewState) => void;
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
    rawStudents.forEach((stu, idx) => {
      let cardNum =
        typeof stu.number === "number" && stu.number >= 1 && stu.number <= 60
          ? stu.number
          : Math.min(60, idx + 1);
      if (usedNums.has(cardNum)) {
        for (let candidate = 1; candidate <= 60; candidate++) {
          if (!usedNums.has(candidate)) {
            cardNum = candidate;
            break;
          }
        }
      }
      usedNums.add(cardNum);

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
      });
    });
  });

  return { classes: hsClasses, students: hsStudents };
}

interface CloudRoomState {
  roomCode: string;
  updatedAt: number;
  questionIndex: number;
  totalQuestions: number;
  activeQuestion: {
    id: string;
    text: string;
    options: Record<AnswerChoice, string>;
    correctAnswer: AnswerChoice;
  };
  revealed: boolean;
  students: {
    id: string;
    name: string;
    cardNumber: number;
  }[];
  responses: Record<string, ScannedResponse>;
  phoneConnected?: boolean;
  gameStarted?: boolean;
  phoneJoinedAt?: number;
  lastPhonePingAt?: number;
  remoteCommand?: {
    type: "reveal" | "next" | "prev" | "reset";
    nonce: number;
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

  const [activeNav, setActiveNav] = useState<NavSection>(
    initialGame?.editMode ? "roster-questions" : "live-session"
  );
  const [hostStage, setHostStage] = useState<HostFlowStage>("pick-class");
  const hostStageRef = useRef<HostFlowStage>("pick-class");
  hostStageRef.current = hostStage;
  const qrLobbyOpenedAtRef = useRef<number>(0);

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

  const [questions, setQuestions] = useState<HamScanQuestion[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.questions);
      const loaded = saved ? JSON.parse(saved) : INITIAL_HAMSCAN_QUESTIONS;
      if (!Array.isArray(loaded)) return INITIAL_HAMSCAN_QUESTIONS;
      return loaded.filter(
        (q: any) => q && typeof q.id === "string" && !PREMADE_QUESTION_IDS.has(q.id)
      );
    } catch {
      return INITIAL_HAMSCAN_QUESTIONS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.questions, JSON.stringify(questions));
    } catch {}
  }, [questions]);

  // Host Live Session State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(0);
  const [hideNamesOnProjector, setHideNamesOnProjector] = useState<boolean>(false);
  const [allowRescanUpdate] = useState<boolean>(true);
  const [isScannerModalOpen, setIsScannerModalOpen] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (initialUrlRoom) return initialUrlRoom;
    return generateHamScanRoomCode();
  });

  const [sessionResults, setSessionResults] = useState<Record<string, QuestionSessionResult>>({});
  const [phoneConnected, setPhoneConnected] = useState<boolean>(false);
  const [lastPhonePingAt, setLastPhonePingAt] = useState<number | null>(null);
  const lastProcessedCommandNonceRef = useRef<number>(0);

  // Roster & Questions Editor State
  const [newClassName, setNewClassName] = useState("");
  const [newStudentName, setNewStudentName] = useState("");
  const [bulkStudentsText, setBulkStudentsText] = useState("");
  const [showBulkAddStudents, setShowBulkAddStudents] = useState(false);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qText, setQText] = useState("");
  const [optA, setOptA] = useState("");
  const [optB, setOptB] = useState("");
  const [optC, setOptC] = useState("");
  const [optD, setOptD] = useState("");
  const [correctAns, setCorrectAns] = useState<AnswerChoice>("A");

  // Import custom questions if launched from Universal Game Creator / Library / GameModeModal
  useEffect(() => {
    const rawCustom = initialGame?.customQuestions || initialGame?.questions;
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
            topic: String(initialGame?.title || initialGame?.name || initialGame?.topic || "Custom"),
            cefr: "B1" as const,
            timeLimit: 30,
            points: 100,
          };
        })
        .filter(Boolean) as HamScanQuestion[];

      if (converted.length > 0) {
        setQuestions(converted);
        setCurrentQuestionIndex(0);
      }
    }
  }, [initialGame]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0],
    [classes, selectedClassId]
  );

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === activeClass?.id)
        .sort((a, b) => a.cardNumber - b.cardNumber),
    [students, activeClass]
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
      setSessionResults((prev) => {
        const existing = prev[activeQuestion.id] || {
          questionId: activeQuestion.id,
          responses: {},
          revealed: false,
          startedAt: Date.now(),
        };
        const nextResponses = { ...existing.responses };
        batch.forEach((item) => {
          const matchedStu = classStudents.find((s) => s.cardNumber === item.cardNumber);
          const targetId = matchedStu ? matchedStu.id : item.studentId || `card_${item.cardNumber}`;
          nextResponses[targetId] = {
            ...item,
            studentId: targetId,
          };
        });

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

  const handleToggleReveal = useCallback(
    (forceState?: boolean) => {
      if (!activeQuestion) return;
      const nextRevealed =
        typeof forceState === "boolean" ? forceState : !currentQuestionResult.revealed;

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
            revealed: nextRevealed,
          },
        };
      });

      if (nextRevealed) {
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 3200);
      }
    },
    [activeQuestion, currentQuestionResult.revealed]
  );

  const handleClearCurrentQuestionResponses = useCallback(() => {
    if (!activeQuestion) return;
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
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomCode,
          clearResponses: true,
          responses: {},
          revealed: false,
        }),
      }).catch(() => {});
      const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
      setDoc(
        roomDocRef,
        {
          responses: {},
          revealed: false,
          updatedAt: Date.now(),
        },
        { merge: true }
      ).catch(() => {});
    }
  }, [activeQuestion, roomCode, isPhoneScannerMode]);

  // ============================================================================
  // HOST REAL-TIME MULTI-CHANNEL SYNC (Server API + BroadcastChannel + Firestore)
  // ============================================================================
  const isPublishingFromHostRef = useRef(false);

  // 1. Host publishes current question, student roster, and responses to Server, BroadcastChannel & Firestore
  useEffect(() => {
    if (isPhoneScannerMode || !activeQuestion || !roomCode) return;

    isPublishingFromHostRef.current = true;
    const payload: Partial<CloudRoomState> = {
      roomCode,
      updatedAt: Date.now(),
      questionIndex: currentQuestionIndex,
      totalQuestions: effectiveQuestions.length,
      activeQuestion: {
        id: activeQuestion.id,
        text: activeQuestion.text,
        options: activeQuestion.options,
        correctAnswer: activeQuestion.correctAnswer,
      },
      revealed: currentQuestionResult.revealed,
      students: classStudents.map((s) => ({
        id: s.id,
        name: s.name,
        cardNumber: s.cardNumber,
      })),
      responses: currentQuestionResult.responses,
      ...(hostStage === "live-quiz" ? { gameStarted: true } : {}),
    };

    // Channel A: Express Server Memory Store (works across all phones/tablets without auth)
    fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        isHostSnapshot: true,
      }),
    }).catch(() => {});

    // Channel B: Same-Browser BroadcastChannel
    if (typeof BroadcastChannel !== "undefined") {
      try {
        const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
        bc.postMessage({ type: "room_state", room: payload });
        bc.close();
      } catch {}
    }

    // Channel C: Firestore
    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    setDoc(roomDocRef, payload, { merge: true }).catch(() => {});
  }, [
    isPhoneScannerMode,
    roomCode,
    hostStage,
    currentQuestionIndex,
    effectiveQuestions.length,
    activeQuestion,
    currentQuestionResult.revealed,
    currentQuestionResult.responses,
    classStudents,
  ]);

  // Helper to apply incoming phone state/responses/commands on the Host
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

      if (
        activeQuestion &&
        (!data.activeQuestion?.id || data.activeQuestion.id === activeQuestion.id) &&
        data.responses
      ) {
        const incomingList = Object.values(data.responses);
        if (incomingList.length > 0) {
          if (hostStageRef.current === "qr-lobby") {
            setHostStage("live-quiz");
            setIsScannerModalOpen(false);
            setIsRosterFullscreenOverlay(false);
          }
          setSessionResults((prev) => {
            const existing = prev[activeQuestion.id] || {
              questionId: activeQuestion.id,
              responses: {},
              revealed: false,
              startedAt: Date.now(),
            };
            let changed = false;
            const merged = { ...existing.responses };
            incomingList.forEach((item) => {
              if (!item || typeof item.cardNumber !== "number") return;
              const matchedStu = classStudents.find((s) => s.cardNumber === item.cardNumber);
              const key = matchedStu ? matchedStu.id : item.studentId || `card_${item.cardNumber}`;
              const curr = merged[key];
              if (!curr || curr.answer !== item.answer || (item.timestamp || 0) > (curr.timestamp || 0)) {
                merged[key] = {
                  ...item,
                  studentId: key,
                };
                changed = true;
              }
            });
            if (!changed) return prev;
            return {
              ...prev,
              [activeQuestion.id]: {
                ...existing,
                responses: merged,
              },
            };
          });
        }
      }

      if (
        data.remoteCommand &&
        data.remoteCommand.nonce > lastProcessedCommandNonceRef.current
      ) {
        lastProcessedCommandNonceRef.current = data.remoteCommand.nonce;
        const cmd = data.remoteCommand.type;
        if (cmd === "reveal") {
          handleToggleReveal(true);
        } else if (cmd === "next") {
          setCurrentQuestionIndex((prev) =>
            Math.min(effectiveQuestions.length - 1, prev + 1)
          );
        } else if (cmd === "prev") {
          setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
        } else if (cmd === "reset") {
          handleClearCurrentQuestionResponses();
        }
      }
    },
    [
      activeQuestion,
      classStudents,
      effectiveQuestions.length,
      handleToggleReveal,
      handleClearCurrentQuestionResponses,
    ]
  );

  // 2. Host listens for scanned responses & remote commands across Server Polling, BroadcastChannel & Firestore
  useEffect(() => {
    if (isPhoneScannerMode || !roomCode) return;

    // A: Firestore listener
    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    const unsub = onSnapshot(
      roomDocRef,
      (snap) => {
        if (!snap.exists()) return;
        applyIncomingPhoneDataOnHost(snap.data() as CloudRoomState);
      },
      () => {}
    );

    // B: Same-browser BroadcastChannel listener (also responds to roomCodeValidator ping_host!)
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
        bc.onmessage = (ev) => {
          if (ev?.data?.type === "ping_host") {
            bc?.postMessage({ type: "pong_host", roomCode });
          } else if (ev?.data?.type === "phone_update" && ev.data.room) {
            applyIncomingPhoneDataOnHost(ev.data.room as CloudRoomState);
          }
        };
      } catch {}
    }

    // C: Fast Server API polling (guarantees unauthenticated phone scans arrive with zero Firestore dependency)
    const pollInterval = window.setInterval(() => {
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.exists && res.room) {
            applyIncomingPhoneDataOnHost(res.room as CloudRoomState);
          }
        })
        .catch(() => {});
    }, 650);

    return () => {
      unsub();
      window.clearInterval(pollInterval);
      try {
        bc?.close();
      } catch {}
    };
  }, [isPhoneScannerMode, roomCode, applyIncomingPhoneDataOnHost]);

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
      setHostStage("class-roster");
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
      if (hostStage === "class-roster") {
        setIsRosterFullscreenOverlay(false);
        setHostStage("pick-class");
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
  }, [classToDelete, folderStore, selectedClassId, hostStage, persistUpdatedDojoClasses]);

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

    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      const existingStudents = Array.isArray(cls.students) ? cls.students : [];
      const usedNumbers = new Set(
        existingStudents
          .map((s) => Number(s.number))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 60)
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
            number: nextNum,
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

    const nextDojo = dojoClassesRef.current.map((cls) => {
      if (String(cls.id) !== activeClass.id) return cls;
      const existingStudents = Array.isArray(cls.students) ? cls.students : [];
      const usedNumbers = new Set(
        existingStudents
          .map((s) => Number(s.number))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= 60)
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
          number: cardNum,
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

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim()) return;

    const parsedPrompt = splitEmbeddedMediaString(qText.trim());
    const rawInputs: Record<AnswerChoice, string> = {
      A: optA.trim(),
      B: optB.trim(),
      C: optC.trim(),
      D: optD.trim(),
    };
    const optionsMap: Record<AnswerChoice, string> = { A: "", B: "", C: "", D: "" };
    const optionImagesMap: Partial<Record<AnswerChoice, string>> = {};

    (["A", "B", "C", "D"] as AnswerChoice[]).forEach((letter) => {
      const parsedOpt = splitEmbeddedMediaString(rawInputs[letter]);
      if (parsedOpt.media) {
        optionImagesMap[letter] = parsedOpt.media;
      }
      optionsMap[letter] = parsedOpt.text;
    });

    const payload: HamScanQuestion = {
      id: editingQuestionId || `q-${Date.now()}`,
      folderId: "General",
      type: "Multiple Choice",
      text: parsedPrompt.text || (parsedPrompt.media ? "Question" : qText.trim()),
      imageUrl: parsedPrompt.media || undefined,
      options: optionsMap,
      optionImages: Object.keys(optionImagesMap).length > 0 ? optionImagesMap : undefined,
      correctAnswer: correctAns,
      explanation: "",
      difficulty: "Medium",
      topic: "General",
      cefr: "B1",
      timeLimit: 30,
      points: 100,
    };

    if (editingQuestionId) {
      setQuestions((prev) => prev.map((q) => (q.id === editingQuestionId ? payload : q)));
    } else {
      setQuestions((prev) => [...prev, payload]);
    }

    setEditingQuestionId(null);
    setQText("");
    setOptA("");
    setOptB("");
    setOptC("");
    setOptD("");
    setCorrectAns("A");
  };

  const handleEditQuestion = (q: HamScanQuestion) => {
    setEditingQuestionId(q.id);
    setQText(q.text);
    setOptA(q.optionImages?.A ? (q.options.A ? `${q.options.A} ||| ${q.optionImages.A}` : q.optionImages.A) : q.options.A);
    setOptB(q.optionImages?.B ? (q.options.B ? `${q.options.B} ||| ${q.optionImages.B}` : q.optionImages.B) : q.options.B);
    setOptC(q.optionImages?.C ? (q.options.C ? `${q.options.C} ||| ${q.optionImages.C}` : q.optionImages.C) : q.options.C);
    setOptD(q.optionImages?.D ? (q.options.D ? `${q.options.D} ||| ${q.optionImages.D}` : q.optionImages.D) : q.options.D);
    setCorrectAns(q.correctAnswer);
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    setCurrentQuestionIndex(0);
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
      {showConfetti && <Confetti recycle={false} numberOfPieces={220} />}

      {/* Camera & Phone QR Pairing Modal */}
      {activeQuestion && (
        <HamScanCameraModal
          isOpen={isScannerModalOpen}
          onClose={() => setIsScannerModalOpen(false)}
          students={classStudents}
          activeQuestion={activeQuestion}
          currentResponses={currentQuestionResult.responses}
          onRecordResponses={handleRecordScannedResponses}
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
        {/* Zone 1: Brand Title */}
        <div className="flex items-center gap-3 shrink-0">
          {!(activeNav === "live-session" && hostStage === "class-roster") && (
            <button
              onClick={() => onViewChange("home")}
              title="Back to Home"
              className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onViewChange("home")}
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
            onClick={() => setActiveNav("roster-questions")}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeNav === "roster-questions"
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            Roster & Questions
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
      <main className="flex-1 w-full px-4 sm:px-6 py-4 flex flex-col">
        {/* ====================================================================
            STAGE 1: CLASSES WORKSPACE — Direct Classes + Custom Folders (Drag & Drop + Move)
           ==================================================================== */}
        {activeNav === "live-session" && hostStage === "pick-class" && (() => {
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
                    setHostStage("class-roster");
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
                        <> · #01–#{String(maxCard).padStart(2, "0")}</>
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
            STAGE 2: CLASS ROSTER — FULL-SCREEN STUDENT FULL NAMES & CARD NUMBERS + START
           ==================================================================== */}
        {activeNav === "live-session" && hostStage === "class-roster" && (() => {
          const activeClassIdx = Math.max(
            0,
            classes.findIndex((c) => c.id === activeClass?.id)
          );
          const theme = getHamScanClassTheme(activeClassIdx);
          const stuCount = classStudents.length;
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
                      setHostStage("pick-class");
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
                        {classStudents.length} {classStudents.length === 1 ? "student" : "students"}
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
                    onClick={handleOpenQrLobby}
                    className="px-7 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <Play size={16} />
                    <span>Start</span>
                  </button>
                </div>
              </div>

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

              {/* Projector-Friendly Student Full Name + Card Number Grid */}
              <div className="flex-1 bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 shadow-2xs flex flex-col justify-between gap-6">
                {classStudents.length === 0 ? (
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
                    {classStudents.map((stu) => (
                      <div
                        key={stu.id}
                        className="group px-4 py-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 flex items-center justify-between gap-2.5 transition"
                      >
                        <div className="text-base sm:text-lg font-bold text-slate-900 break-words leading-snug flex-1 min-w-0">
                          {stu.name}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-mono text-sm sm:text-base font-black tabular-nums shrink-0">
                            #{String(stu.cardNumber).padStart(2, "0")}
                          </span>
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
                    ))}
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
                    onClick={() => setHostStage("class-roster")}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ChevronLeft size={15} />
                    <span>Back to {activeClass?.name || "Student Cards"}</span>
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

          // Calculate dynamic scaling based on middle slider position (questionSplitPct: 32..78)
          const studentPanelPct = 100 - questionSplitPct; // 22..68
          // questionScale: 0.76 at 32%, ~1.0 at 62%, up to 1.28 at 78%
          const questionScale = Math.max(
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
                    onClick={() => setHostStage("class-roster")}
                    className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                    title="View full-screen student card numbers or switch class"
                  >
                    <Users size={14} />
                    <span>Student Cards</span>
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

                  {/* Quick Size Balance Slider synced with the Middle Divider */}
                  <div className="hidden md:flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-1.5">
                    <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                      Students Bigger
                    </span>
                    <input
                      type="range"
                      min={32}
                      max={78}
                      step={1}
                      value={questionSplitPct}
                      onChange={(e) => setQuestionSplitPct(Number(e.target.value))}
                      className="w-28 accent-blue-600 cursor-pointer"
                      title="Slide left to make Student Names bigger, or slide right to make Questions bigger"
                    />
                    <span className="text-[11px] font-bold text-slate-600 whitespace-nowrap">
                      Questions Bigger
                    </span>
                  </div>
                </div>

                {/* Question Navigation & Reveal Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setCurrentQuestionIndex((p) => Math.max(0, p - 1))}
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
                    onClick={() =>
                      setCurrentQuestionIndex((p) => Math.min(effectiveQuestions.length - 1, p + 1))
                    }
                    disabled={currentQuestionIndex >= effectiveQuestions.length - 1}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Next</span>
                    <ChevronRight size={15} />
                  </button>

                  <button
                    onClick={() => handleToggleReveal()}
                    className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                      currentQuestionResult.revealed
                        ? "bg-emerald-600 text-white"
                        : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                    }`}
                  >
                    {currentQuestionResult.revealed ? <EyeOff size={15} /> : <Eye size={15} />}
                    <span>
                      {currentQuestionResult.revealed ? "Hide Answer" : "Reveal Answer"}
                    </span>
                  </button>

                  <button
                    onClick={handleClearCurrentQuestionResponses}
                    title="Reset scanned answers for this question"
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
                  >
                    <RotateCcw size={15} />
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
                {/* Left Panel: Dynamically Scaled Projector Question & Answer Stage */}
                <div
                  style={{ width: `${questionSplitPct}%` }}
                  className="max-xl:!w-full bg-white border border-slate-200 rounded-3xl p-5 sm:p-7 lg:p-9 shadow-2xs flex flex-col justify-between gap-6 transition-[padding] duration-150 min-w-0"
                >
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="px-3.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-mono text-xs sm:text-sm font-bold uppercase tracking-wider">
                          Question {currentQuestionIndex + 1} of {effectiveQuestions.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 px-4 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 font-mono text-sm sm:text-base font-bold text-slate-800 tabular-nums">
                        <span>Scanned:</span>
                        <span className="text-emerald-700 font-black">
                          {totalLiveResponses} / {classStudents.length}
                        </span>
                      </div>
                    </div>

                    {/* Dynamically Scaled Question Prompt + Image/GIF Support */}
                    <div className="py-2 sm:py-3 px-1 space-y-4">
                      {questionImgUrl && (
                        <div className="flex justify-center">
                          <img
                            src={questionImgUrl}
                            alt={questionPromptText || `Question ${currentQuestionIndex + 1}`}
                            style={{ maxHeight: `${Math.round(250 * questionScale)}px` }}
                            className="max-w-full object-contain rounded-2xl border border-slate-100 bg-slate-50/60 p-2 shadow-2xs select-none"
                          />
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
                                  <div className="flex items-center justify-center bg-white/90 border border-slate-200/80 rounded-2xl p-2 shadow-2xs shrink-0">
                                    <img
                                      src={optImageUrl}
                                      alt={optDisplayText || `Option ${letter}`}
                                      style={{
                                        height: `${Math.round(112 * questionScale)}px`,
                                        width: `${Math.round(112 * questionScale)}px`,
                                      }}
                                      className="object-contain select-none"
                                    />
                                  </div>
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
                </div>

                {/* MIDDLE INTERACTIVE SLIDER DIVIDER (Slide Left/Right to Resize Questions vs Student Names) */}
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

                {/* Right Panel: Bigger Top-Right Class Selector Box + All Students Displayed (No Vertical Scrollbar, Scales with Middle Slider) */}
                <div
                  style={{ width: `${studentPanelPct}%` }}
                  className="max-xl:!w-full bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3.5 min-w-0"
                >
                  <div className="space-y-3 flex-1 flex flex-col">
                    {/* COMPACT & COLORFUL TOP-RIGHT CHOOSE CLASS BAR */}
                    {(() => {
                      const activeClassIdx = Math.max(
                        0,
                        classes.findIndex((c) => c.id === activeClass?.id)
                      );
                      const theme = getHamScanClassTheme(activeClassIdx);
                      return (
                        <div className="space-y-1.5 shrink-0">
                          <div
                            className={`px-3 py-2 rounded-xl ${theme.barBg} text-white shadow-xs flex flex-wrap items-center justify-between gap-2`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                                <Users size={13} className="text-white" />
                              </span>
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-white/90 shrink-0">
                                Class:
                              </span>
                              <select
                                value={activeClass?.id || ""}
                                onChange={(e) => setSelectedClassId(e.target.value)}
                                className="min-w-0 flex-1 max-w-[220px] px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs sm:text-sm font-extrabold border border-white/40 focus:outline-none cursor-pointer shadow-2xs"
                              >
                                {classes.length === 0 ? (
                                  <option value="">No classes</option>
                                ) : (
                                  classes.map((c) => {
                                    const count = students.filter((s) => s.classId === c.id).length;
                                    return (
                                      <option key={c.id} value={c.id}>
                                        {c.name} ({count})
                                      </option>
                                    );
                                  })
                                )}
                              </select>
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
                                onClick={() => setHideNamesOnProjector(!hideNamesOnProjector)}
                                className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-bold text-white flex items-center gap-1 cursor-pointer whitespace-nowrap transition"
                              >
                                {hideNamesOnProjector ? <Eye size={12} /> : <EyeOff size={12} />}
                                <span>{hideNamesOnProjector ? "Show" : "Hide"}</span>
                              </button>
                            </div>
                          </div>

                          {/* Compact Colorful Class Quick-Switch Chips */}
                          {classes.length > 1 && (
                            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                              {classes.map((c, idx) => {
                                const cTheme = getHamScanClassTheme(idx);
                                const isSel = c.id === activeClass?.id;
                                const count = students.filter((s) => s.classId === c.id).length;
                                return (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setSelectedClassId(c.id)}
                                    className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 ${
                                      isSel ? cTheme.chipActive : cTheme.chipIdle
                                    }`}
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: isSel ? "#FFFFFF" : cTheme.dot,
                                      }}
                                    />
                                    <span>{c.name}</span>
                                    <span className="opacity-75 font-mono text-[10px]">
                                      ({count})
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Live Scanned Progress Bar */}
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden shrink-0">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{
                          width: `${
                            classStudents.length > 0
                              ? Math.round((totalLiveResponses / classStudents.length) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    {/* All Students Displayed at Once (No Vertical Scrollbar • Size & Columns Adjust with Middle Slider) */}
                    {classStudents.length === 0 ? (
                      <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-slate-200 space-y-3">
                        <p className="text-sm font-semibold text-slate-700">
                          No students in this class yet.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveNav("roster-questions")}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition cursor-pointer"
                        >
                          Manage Roster & Classes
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
                            : currentQuestionResult.revealed
                            ? isCorrect
                              ? "bg-emerald-50 border-emerald-500 text-emerald-950"
                              : "bg-rose-50 border-rose-400 text-rose-950"
                            : "bg-emerald-50 border-emerald-500 text-slate-900";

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
                                className="font-medium break-words flex-1 min-w-0"
                              >
                                {hideNamesOnProjector ? `Student #${stu.cardNumber}` : stu.name}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {resp && (
                                  <span
                                    style={{ fontSize: `${studentCardNumFontPx}px` }}
                                    className="font-mono font-bold px-1.5 py-0.5 rounded bg-white border border-current/20 shadow-2xs"
                                  >
                                    {currentQuestionResult.revealed ? resp.answer : "✓"}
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
              </div>
            </div>
          );
        })()}

        {/* ====================================================================
            TAB 2: SIMPLE ROSTER & QUESTIONS (Synced with Class Rewards)
           ==================================================================== */}
        {activeNav === "roster-questions" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full">
            {/* Left 5 Cols: Class & Student Roster */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 h-fit">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Folder size={18} className="text-blue-600" />
                  <span>Classes</span>
                </h2>
                <div className="flex items-center gap-1.5 shrink-0">
                  {activeClass && (
                    <button
                      type="button"
                      onClick={() => setClassToDelete(activeClass)}
                      title="Delete selected class"
                      className="p-2 rounded-xl border border-slate-200 hover:border-rose-200 hover:bg-rose-50 text-slate-500 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNewClassName("");
                      setNewClassStudentsText("");
                      setAddClassAutoOpenRoster(false);
                      setShowAddClassModal(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus size={14} />
                    <span>Add Class</span>
                  </button>
                </div>
              </div>

              {/* Folder-grouped Class Selector */}
              {(() => {
                const activeClassIdx = Math.max(
                  0,
                  classes.findIndex((c) => c.id === activeClass?.id)
                );
                const theme = getHamScanClassTheme(activeClassIdx);
                return (
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div
                      className={`px-3 py-2 rounded-xl ${theme.barBg} text-white flex flex-wrap items-center justify-between gap-2 shadow-xs`}
                    >
                      <label className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                        <FolderOpen size={14} />
                        <span>Class</span>
                      </label>
                      <select
                        value={activeClass?.id || ""}
                        onChange={(e) => setSelectedClassId(e.target.value)}
                        className="flex-1 max-w-[240px] px-2.5 py-1 rounded-lg bg-white text-slate-900 text-xs sm:text-sm font-extrabold border border-white/40 focus:outline-none cursor-pointer shadow-2xs"
                      >
                        {classes.length === 0 ? (
                          <option value="">No classes</option>
                        ) : (
                          classes.map((c) => {
                            const count = students.filter((s) => s.classId === c.id).length;
                            return (
                              <option key={c.id} value={c.id}>
                                {c.name} ({count})
                              </option>
                            );
                          })
                        )}
                      </select>
                    </div>

                    {classes.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {classes.map((c, idx) => {
                          const cTheme = getHamScanClassTheme(idx);
                          const isSel = c.id === activeClass?.id;
                          const count = students.filter((s) => s.classId === c.id).length;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedClassId(c.id)}
                              className={`px-2.5 py-1 rounded-lg border text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                                isSel ? cTheme.chipActive : cTheme.chipIdle
                              }`}
                            >
                              <Folder size={12} className="shrink-0" />
                              <span>{c.name}</span>
                              <span className="opacity-75 font-mono text-[10px] tabular-nums">
                                ({count})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Add Student Form */}
              <form onSubmit={handleAddStudent} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  placeholder="Add student name..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus size={15} />
                  <span>Add Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkAddStudents(!showBulkAddStudents)}
                  className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Bulk Paste
                </button>
              </form>

              {showBulkAddStudents && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <textarea
                    rows={3}
                    value={bulkStudentsText}
                    onChange={(e) => setBulkStudentsText(e.target.value)}
                    placeholder="Paste student names (one per line or comma-separated)..."
                    className="w-full p-2.5 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBulkAddStudents(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkAddStudents}
                      className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Add All Names
                    </button>
                  </div>
                </div>
              )}

              {/* Student List with Full Names & Small Non-Bold Card Numbers */}
              <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl">
                {classStudents.map((stu) => {
                  return (
                    <div
                      key={stu.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center justify-between gap-3 flex-1 min-w-0">
                        <div className="text-sm font-medium text-slate-900 break-words leading-snug">
                          {stu.name}
                        </div>
                        <span className="text-xs font-mono font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 shrink-0 tabular-nums">
                          #{stu.cardNumber}
                        </span>
                      </div>
                      <button
                        onClick={() => handleDeleteStudent(stu.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                        title="Remove student"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right 7 Cols: Simple Quiz Questions Editor & List */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen size={18} className="text-blue-600" />
                  <span>Questions ({questions.length})</span>
                </h2>
              </div>

              {/* Clean Add / Edit Question Form */}
              <form
                onSubmit={handleSaveQuestion}
                className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    {editingQuestionId ? "Edit Question" : "Add New Question"}
                  </span>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestionId(null);
                        setQText("");
                        setOptA("");
                        setOptB("");
                        setOptC("");
                        setOptD("");
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Enter question prompt (or image/GIF URL)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-blue-600"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      { letter: "A" as AnswerChoice, val: optA, set: setOptA, req: true },
                      { letter: "B" as AnswerChoice, val: optB, set: setOptB, req: true },
                      { letter: "C" as AnswerChoice, val: optC, set: setOptC, req: false },
                      { letter: "D" as AnswerChoice, val: optD, set: setOptD, req: false },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.letter}
                      className={`flex items-center gap-2 p-2 rounded-xl border bg-white ${
                        correctAns === item.letter
                          ? "border-emerald-500 ring-2 ring-emerald-500/20"
                          : "border-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setCorrectAns(item.letter)}
                        title="Click to mark as Correct Answer"
                        className={`w-8 h-8 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 cursor-pointer ${
                          correctAns === item.letter
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {item.letter}
                      </button>
                      <input
                        type="text"
                        required={item.req}
                        value={item.val}
                        onChange={(e) => item.set(e.target.value)}
                        placeholder={
                          item.req
                            ? `Option ${item.letter} (text or image/GIF URL)`
                            : `Option ${item.letter} (optional)`
                        }
                        className="flex-1 text-xs font-medium text-slate-900 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-500">
                    Correct: <strong className="text-emerald-700">{correctAns}</strong>
                  </span>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {editingQuestionId ? "Save Changes" : "+ Add Question"}
                  </button>
                </div>
              </form>

              {/* Questions List with Clean Photo / GIF Previews */}
              {questions.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-slate-200 text-center">
                  <p className="text-sm font-semibold text-slate-600">
                    No questions yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                  {questions.map((q, idx) => {
                    const qIsMedia = isMediaUrlValue(q.text);
                    const qParsed = splitEmbeddedMediaString(q.text);
                    const qImg =
                      q.imageUrl || (qIsMedia ? q.text.trim() : qParsed.media);
                    const qLabel = qIsMedia
                      ? ""
                      : qParsed.media
                      ? qParsed.text
                      : q.text;

                    const activeOptionLetters = (
                      ["A", "B", "C", "D"] as AnswerChoice[]
                    ).filter((l) => {
                      const t = (q.options[l] || "").trim();
                      const img = (q.optionImages?.[l] || "").trim();
                      return Boolean(t || img);
                    });

                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-slate-200 hover:border-slate-300 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-sm font-bold text-slate-900">
                              {idx + 1}. {qLabel}
                            </span>
                            {qImg && (
                              <img
                                src={qImg}
                                alt={qLabel || `Question ${idx + 1}`}
                                className="h-10 w-10 object-contain rounded-lg border border-slate-200 bg-slate-50 p-1"
                              />
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
                            {activeOptionLetters.map((l) => {
                              const rawOpt = (q.options[l] || "").trim();
                              const parsedOpt = splitEmbeddedMediaString(rawOpt);
                              const optImg =
                                (q.optionImages?.[l] || "").trim() ||
                                (isMediaUrlValue(rawOpt)
                                  ? rawOpt
                                  : parsedOpt.media);
                              const optTxt = isMediaUrlValue(rawOpt)
                                ? ""
                                : parsedOpt.media
                                ? parsedOpt.text
                                : rawOpt;

                              return (
                                <span
                                  key={l}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                                    q.correctAnswer === l
                                      ? "font-bold text-emerald-800 bg-emerald-50 border-emerald-300"
                                      : "text-slate-600 bg-slate-50 border-slate-200"
                                  }`}
                                >
                                  <span>{l}:</span>
                                  {optImg && (
                                    <img
                                      src={optImg}
                                      alt={optTxt || `Option ${l}`}
                                      className="h-6 w-6 object-contain rounded bg-white p-0.5 border border-slate-200"
                                    />
                                  )}
                                  {optTxt && <span>{optTxt}</span>}
                                  {q.correctAnswer === l && <span>✓</span>}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleEditQuestion(q)}
                            className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                            title="Edit question"
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            onClick={() => handleDeleteQuestion(q.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Delete question"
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
        )}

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
  const [localResponses, setLocalResponses] = useState<Record<string, ScannedResponse>>({});
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detections, setDetections] = useState<DetectedCardBox[]>([]);
  const [stickyDetections, setStickyDetections] = useState<
    Array<DetectedCardBox & { seenAt: number; resolvedName: string }>
  >([]);
  const [showManualSheet, setShowManualSheet] = useState(false);
  const [lastScannedBanner, setLastScannedBanner] = useState<{
    name: string;
    cardNumber: number;
    answer: AnswerChoice;
    isCorrect: boolean;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastBeepRef = useRef<number>(0);
  const activeQuestionIdRef = useRef<string>("");
  const stickyDetectionsMapRef = useRef<
    Map<number, DetectedCardBox & { seenAt: number; resolvedName: string }>
  >(new Map());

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
    const nextQId = incoming.activeQuestion?.id || "";
    if (nextQId && activeQuestionIdRef.current && nextQId !== activeQuestionIdRef.current) {
      activeQuestionIdRef.current = nextQId;
      setLocalResponses(incoming.responses || {});
      setLastScannedBanner(null);
      stickyDetectionsMapRef.current.clear();
      setStickyDetections([]);
    } else {
      if (nextQId) activeQuestionIdRef.current = nextQId;
      if (incoming.responses) {
        if (Object.keys(incoming.responses).length === 0 && incoming.revealed === false) {
          setLocalResponses({});
          setLastScannedBanner(null);
        } else {
          setLocalResponses((prev) => ({
            ...prev,
            ...incoming.responses,
          }));
        }
      }
    }
  }, []);

  // 1. Multi-Channel Connection (Server API + BroadcastChannel + Firestore) & announce phoneConnected = true & gameStarted = true
  useEffect(() => {
    if (!roomCode) return;
    const now = Date.now();

    // Channel A: Announce & fetch immediately via Express Server API so Host auto-starts immediately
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

    // Poll Server API every 700ms so question changes & roster updates sync immediately
    const pollInterval = window.setInterval(() => {
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res?.exists && res.room) {
            applyIncomingRoomStateOnPhone(res.room as CloudRoomState);
          }
        })
        .catch(() => {});
    }, 700);

    // Channel B: Same-browser BroadcastChannel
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

    // Channel C: Firestore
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
      unsub();
      window.clearInterval(pollInterval);
      try {
        bc?.close();
      } catch {}
    };
  }, [roomCode, applyIncomingRoomStateOnPhone]);

  // 2. Start Rear Smartphone Camera
  useEffect(() => {
    let cancelled = false;
    setCameraError(null);

    navigator.mediaDevices
      ?.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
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
  }, [facingMode]);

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
    options: fallbackQuestion.options,
    correctAnswer: fallbackQuestion.correctAnswer,
  };

  const correctAnswerUpper = String(activeQ.correctAnswer || "").trim().toUpperCase();

  // Refs for zero-lag camera loop (avoids restarting setInterval whenever responses update)
  const activeStudentsRef = useRef<HamScanStudent[]>(activeStudents);
  activeStudentsRef.current = activeStudents;
  const activeResponsesRef = useRef<Record<string, ScannedResponse>>(activeResponses);
  activeResponsesRef.current = activeResponses;
  const correctAnswerRef = useRef<string>(correctAnswerUpper);
  correctAnswerRef.current = correctAnswerUpper;
  const playBeepRef = useRef(playBeep);
  playBeepRef.current = playBeep;
  const lastPhoneDetectionsSigRef = useRef<string>("");

  const pushResponsesToCloud = useCallback(
    (batch: ScannedResponse[]) => {
      if (!roomCode || batch.length === 0) return;
      const nextMap: Record<string, ScannedResponse> = { ...activeResponsesRef.current };
      batch.forEach((item) => {
        nextMap[item.studentId] = item;
      });

      // Instant 0ms optimistic local state update
      activeResponsesRef.current = nextMap;
      setLocalResponses((prev) => {
        const updated = { ...prev };
        batch.forEach((item) => {
          updated[item.studentId] = item;
        });
        return updated;
      });

      const now = Date.now();
      const updatePayload = {
        roomCode,
        responses: nextMap,
        phoneConnected: true,
        lastPhonePingAt: now,
      };

      // 1. Server API
      fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatePayload),
      }).catch(() => {});

      // 2. BroadcastChannel
      if (typeof BroadcastChannel !== "undefined") {
        try {
          const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
          bc.postMessage({ type: "phone_update", room: updatePayload });
          bc.close();
        } catch {}
      }

      // 3. Firestore
      const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
      setDoc(roomDocRef, updatePayload, { merge: true }).catch(() => {});
    },
    [roomCode]
  );

  const pushResponsesToCloudRef = useRef(pushResponsesToCloud);
  pushResponsesToCloudRef.current = pushResponsesToCloud;

  const sendRemoteCommand = (type: "reveal" | "next" | "prev" | "reset") => {
    if (!roomCode) return;
    if (type === "reset") {
      setLocalResponses({});
      activeResponsesRef.current = {};
      setLastScannedBanner(null);
      stickyDetectionsMapRef.current.clear();
      setStickyDetections([]);
    }
    const cmdPayload = {
      roomCode,
      remoteCommand: {
        type,
        nonce: Date.now(),
      },
      phoneConnected: true,
      lastPhonePingAt: Date.now(),
      ...(type === "reset" ? { clearResponses: true, responses: {} } : {}),
    };

    fetch(`/api/hamscan/room/${encodeURIComponent(roomCode)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cmdPayload),
    }).catch(() => {});

    if (typeof BroadcastChannel !== "undefined") {
      try {
        const bc = new BroadcastChannel(`hamscan_net_${roomCode}`);
        bc.postMessage({ type: "phone_update", room: cmdPayload });
        bc.close();
      } catch {}
    }

    const roomDocRef = doc(db, "ttt_rooms", `hamscan_${roomCode}`);
    setDoc(roomDocRef, cmdPayload, { merge: true }).catch(() => {});
  };

  // 3. Real-Time 6x6 HamTag Optical Recognition Loop on Phone Camera (Zero-Lag Ref-Backed Loop)
  useEffect(() => {
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      // Preserve native portrait/landscape camera aspect ratio so square HamTag cards never distort
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const maxSide = 480;
      const scale = maxSide / Math.max(vw, vh);
      const width = Math.max(160, Math.round(vw * scale));
      const height = Math.max(160, Math.round(vh * scale));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, width, height);
      const currentStudents = activeStudentsRef.current;
      const result = scanCanvasForHamTags(ctx, width, height, currentStudents);
      const now = Date.now();

      // Project video-frame normalized coordinates into object-cover viewport coordinates
      const viewW = video.clientWidth || vw;
      const viewH = video.clientHeight || vh;
      const coverScale = Math.max(viewW / vw, viewH / vh);
      const renderedW = vw * coverScale;
      const renderedH = vh * coverScale;
      const cropX = (renderedW - viewW) / 2;
      const cropY = (renderedH - viewH) / 2;

      const mappedDetections = result.detections.map((d) => {
        const px = d.x * renderedW - cropX;
        const py = d.y * renderedH - cropY;
        const pw = d.width * renderedW;
        const ph = d.height * renderedH;
        return {
          ...d,
          x: Math.max(0.02, Math.min(0.88, px / viewW)),
          y: Math.max(0.04, Math.min(0.84, py / viewH)),
          width: Math.max(0.1, Math.min(0.92, pw / viewW)),
          height: Math.max(0.08, Math.min(0.88, ph / viewH)),
        };
      });

      // Update short-hold sticky map so student names don't flicker on a single dropped frame
      const stickyMap = stickyDetectionsMapRef.current;
      mappedDetections.forEach((d) => {
        const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
        const resolvedName = matchedStu?.name || d.studentName || `Card #${d.cardNumber}`;
        stickyMap.set(d.cardNumber, {
          ...d,
          resolvedName,
          seenAt: now,
        });
      });
      stickyMap.forEach((entry, cardNum) => {
        if (now - entry.seenAt > 900) {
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
                  `${d.cardNumber}:${d.answer}:${d.status}:${Math.round(d.x * 20)},${Math.round(d.y * 20)}`
              )
              .join("|");
      if (sig !== lastPhoneDetectionsSigRef.current) {
        lastPhoneDetectionsSigRef.current = sig;
        setDetections(mappedDetections);
        setStickyDetections(activeStickyList);
      }

      if (result.detections.length > 0) {
        const validBatch: ScannedResponse[] = [];
        const currentRespMap = activeResponsesRef.current;
        const expectedCorrect = correctAnswerRef.current;
        let lastBatchCorrect = true;

        result.detections.forEach((d) => {
          if (d.status === "recognized") {
            const matchedStu = currentStudents.find((s) => s.cardNumber === d.cardNumber);
            const targetId = matchedStu?.id || d.studentId || `card_${d.cardNumber}`;
            const targetName = matchedStu?.name || d.studentName || `Student #${d.cardNumber}`;
            const isCorrect =
              Boolean(expectedCorrect) && d.answer.toUpperCase() === expectedCorrect;
            const existing =
              currentRespMap[targetId] ||
              Object.values(currentRespMap).find((r) => r.cardNumber === d.cardNumber);
            if (!existing || existing.answer !== d.answer) {
              validBatch.push({
                studentId: targetId,
                cardNumber: d.cardNumber,
                answer: d.answer,
                confidence: d.confidence,
                timestamp: now,
                responseTimeMs: 1200,
              });
              lastBatchCorrect = isCorrect;
              setLastScannedBanner({
                name: targetName,
                cardNumber: d.cardNumber,
                answer: d.answer,
                isCorrect,
              });
            }
          }
        });
        if (validBatch.length > 0) {
          playBeepRef.current(lastBatchCorrect);
          pushResponsesToCloudRef.current(validBatch);
        }
      }
    }, 130);

    return () => window.clearInterval(interval);
  }, []);

  // Scanned students list sorted newest-first for live in-camera HUD display (green = correct, red = incorrect)
  const scannedStudentBadges = useMemo(() => {
    const byId = new Map<string, HamScanStudent>();
    const byCard = new Map<number, HamScanStudent>();
    activeStudents.forEach((s) => {
      byId.set(s.id, s);
      byCard.set(s.cardNumber, s);
    });
    return Object.values(activeResponses)
      .map((resp) => {
        const stu = byId.get(resp.studentId) || byCard.get(resp.cardNumber);
        const name = stu?.name || `Student #${resp.cardNumber}`;
        const isCorrect =
          Boolean(correctAnswerUpper) &&
          String(resp.answer || "").toUpperCase() === correctAnswerUpper;
        return {
          key: resp.studentId || `card_${resp.cardNumber}`,
          cardNumber: resp.cardNumber,
          name,
          answer: resp.answer,
          isCorrect,
          timestamp: resp.timestamp || 0,
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [activeResponses, activeStudents, correctAnswerUpper]);

  const scannedCount = scannedStudentBadges.length;
  const correctCount = scannedStudentBadges.filter((b) => b.isCorrect).length;
  const incorrectCount = scannedCount - correctCount;
  const totalCount = activeStudents.length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between select-none overflow-hidden">
      {/* Compact Mobile Top Bar */}
      <div className="px-4 py-3 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onExitPhoneMode}
            className="p-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
            title="Exit Mobile Scanner"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-emerald-400">
                ROOM {roomCode}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-mono font-bold text-white tabular-nums">
                Q{(roomState?.questionIndex ?? 0) + 1}/{roomState?.totalQuestions ?? 1}
              </span>
            </div>
            <div className="text-xs font-semibold text-slate-200 truncate">
              {activeQ.text}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 font-mono text-xs font-bold text-white tabular-nums flex items-center gap-1.5">
            <span>{scannedCount}/{totalCount}</span>
            {scannedCount > 0 && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-emerald-400">{correctCount}✓</span>
                <span className="text-rose-400">{incorrectCount}✗</span>
              </>
            )}
          </div>
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            onClick={() =>
              setFacingMode(facingMode === "environment" ? "user" : "environment")
            }
            className="p-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
            title="Flip Camera"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Center Live Camera Viewport */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Aiming Reticle & Top Status Overlay */}
        <div className="pointer-events-none absolute inset-4 border-2 border-white/20 rounded-3xl flex flex-col justify-between p-3">
          <div className="flex items-start justify-between gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-slate-950/75 backdrop-blur-xs text-[11px] font-mono text-slate-200">
              Point camera at student cards
            </span>
            {lastScannedBanner && (
              <span
                className={`px-3 py-1 rounded-lg text-xs font-bold shadow-lg flex items-center gap-1.5 border ${
                  lastScannedBanner.isCorrect
                    ? "bg-emerald-600/95 border-emerald-300 text-white"
                    : "bg-rose-600/95 border-rose-300 text-white"
                }`}
              >
                <span>{lastScannedBanner.isCorrect ? "✓" : "✗"}</span>
                <span className="truncate max-w-[150px]">{lastScannedBanner.name}</span>
                <span className="font-mono font-black px-1.5 py-0.2 rounded bg-black/25">
                  {lastScannedBanner.answer}
                </span>
              </span>
            )}
          </div>
        </div>

        {/* Live AR Bounding Boxes & Floating Student Names (Green = Correct, Red = Incorrect) */}
        {(stickyDetections.length > 0 ? stickyDetections : detections.map((d) => ({ ...d, seenAt: Date.now(), resolvedName: d.studentName }))).map((det) => {
          const isRecognized = det.status === "recognized";
          const isCorrect =
            Boolean(correctAnswerUpper) &&
            String(det.answer || "").toUpperCase() === correctAnswerUpper;

          const boxStyle = isRecognized
            ? isCorrect
              ? "border-emerald-400 bg-emerald-500/20 shadow-[0_0_24px_rgba(16,185,129,0.55)]"
              : "border-rose-500 bg-rose-500/20 shadow-[0_0_24px_rgba(244,63,94,0.55)]"
            : "border-amber-400/85 bg-amber-500/15";

          const nameTagStyle = isRecognized
            ? isCorrect
              ? "bg-emerald-600/95 border-emerald-300 text-white shadow-[0_4px_16px_rgba(16,185,129,0.5)]"
              : "bg-rose-600/95 border-rose-300 text-white shadow-[0_4px_16px_rgba(244,63,94,0.5)]"
            : "bg-amber-500/95 border-amber-200 text-slate-950";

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
                <span className="font-black">
                  {isRecognized ? (isCorrect ? "✓" : "✗") : "•"}
                </span>
                <span className="max-w-[160px] truncate">{det.resolvedName}</span>
                <span className="font-mono font-black px-1.5 py-0.5 rounded bg-black/25 text-[11px] leading-none">
                  {det.answer}
                </span>
              </div>
            </div>
          );
        })}

        {/* Live Scanned Student Names Overlay Inside Camera View (Green = Correct, Red = Incorrect) */}
        {scannedStudentBadges.length > 0 && !cameraError && (
          <div className="absolute inset-x-3 bottom-3 z-10 pointer-events-auto">
            <div className="bg-slate-950/70 backdrop-blur-md border border-white/15 rounded-2xl p-2.5 max-h-[30vh] overflow-y-auto shadow-2xl">
              <div className="flex flex-wrap gap-1.5">
                {scannedStudentBadges.map((item) => (
                  <div
                    key={item.key}
                    className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 shadow-sm ${
                      item.isCorrect
                        ? "bg-emerald-600/90 border-emerald-300/80 text-white"
                        : "bg-rose-600/90 border-rose-300/80 text-white"
                    }`}
                  >
                    <span className="font-black">{item.isCorrect ? "✓" : "✗"}</span>
                    <span className="truncate max-w-[130px]">{item.name}</span>
                    <span className="font-mono font-black px-1.5 py-0.5 rounded bg-black/25 text-[10px] leading-none">
                      {item.answer}
                    </span>
                  </div>
                ))}
              </div>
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

      {/* Bottom Ergonomic Thumb-Zone Remote Control Bar (Reveal Answer + Next Question) */}
      <div className="bg-slate-900 border-t border-slate-800 p-3.5 space-y-2.5 shrink-0">
        <div className="grid grid-cols-3 gap-2.5">
          <button
            onClick={() => sendRemoteCommand("prev")}
            className="min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
          >
            <ChevronLeft size={16} />
            <span>Prev Q</span>
          </button>

          <button
            onClick={() => sendRemoteCommand("reveal")}
            className={`min-h-[48px] rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition ${
              roomState?.revealed
                ? "bg-emerald-600 text-white"
                : "bg-amber-400 text-slate-950"
            }`}
          >
            <Eye size={16} />
            <span>{roomState?.revealed ? "Revealed ✓" : "Reveal Answer"}</span>
          </button>

          <button
            onClick={() => sendRemoteCommand("next")}
            className="min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition"
          >
            <span>Next Q</span>
            <ChevronRight size={16} />
          </button>
        </div>

        <button
          onClick={() => setShowManualSheet(!showManualSheet)}
          className="w-full min-h-[44px] rounded-xl bg-slate-800/90 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Users size={15} className="text-blue-400" />
          <span>
            {showManualSheet
              ? "Hide Student Tap List"
              : `Student Tap Checklist (${scannedCount}/${totalCount} Scanned)`}
          </span>
        </button>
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
    </div>
  );
};

export default HamScan;
