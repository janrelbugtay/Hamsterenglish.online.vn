import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  Folder,
  FolderOpen,
  Library,
  Loader2,
  Plus,
  QrCode,
  Shuffle,
  User,
  Users,
  X,
} from "lucide-react";
import { db } from "../lib/firebase";
import {
  fetchAllAvailableFolders,
  mergeUserFolders,
  UnifiedFolderItem,
} from "../lib/gameStore";
import { getAllLocalUserGames } from "../utils/platformCache";
import {
  AnswerChoice,
  HamScanClass,
  HamScanQuestion,
  HamScanStudent,
} from "../utils/hamscanEngine";
import {
  ExpandableSearchBar,
  HoldToConfirmButton,
  LISTENUP_SNAPPY,
  LISTENUP_SOFT,
  LISTENUP_SPRING,
  MorphActionButton,
  RollingNumber,
  SquashToggleButton,
  VelocityTiltCard,
} from "./ListenUpMotion";
import hamscanStageBg from "../assets/images/hamscan_stage_bg_1798476790911.jpg";

export type HamScanMatchFormat = "solo" | "teams";
export type HamScanQuestionOrder = "random" | "ordered";

interface LoadedHamScanDeckEntry {
  id: string;
  title: string;
  questions: HamScanQuestion[];
  rawGame?: any;
}

interface HamScanSetupLobbyProps {
  user: any;
  classes: HamScanClass[];
  students: HamScanStudent[];
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
  excludedStudentIds: string[];
  onToggleExcludeStudent: (studentId: string) => void;
  onSetExcludedStudentIds: (ids: string[]) => void;
  onOpenClassesTab: () => void;
  questions: HamScanQuestion[];
  onChangeQuestions: (nextQuestions: HamScanQuestion[]) => void;
  matchFormat: HamScanMatchFormat;
  onChangeMatchFormat: (fmt: HamScanMatchFormat) => void;
  teamCount: number;
  onChangeTeamCount: (count: number) => void;
  questionOrder: HamScanQuestionOrder;
  onChangeQuestionOrder: (order: HamScanQuestionOrder) => void;
  onConnectToScanner: (preparedQuestions: HamScanQuestion[]) => void;
  initialDeckTitle?: string;
  hasInitialGame?: boolean;
}

const AUTOLOAD_STORAGE_KEY = "hamscan_autoload_games_v1";

function readAutoLoadPrefs(): { enabled: boolean; gameIds: string[] } {
  try {
    const raw = localStorage.getItem(AUTOLOAD_STORAGE_KEY);
    if (!raw) return { enabled: true, gameIds: [] };
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed?.enabled !== false,
      gameIds: Array.isArray(parsed?.gameIds) ? parsed.gameIds.map(String) : [],
    };
  } catch {
    return { enabled: true, gameIds: [] };
  }
}

function writeAutoLoadPrefs(enabled: boolean, gameIds: string[]) {
  try {
    localStorage.setItem(
      AUTOLOAD_STORAGE_KEY,
      JSON.stringify({ enabled, gameIds })
    );
  } catch {}
}

function isMediaUrlValue(val: string): boolean {
  const s = (val || "").trim();
  if (!s) return false;
  if (s.startsWith("data:image/")) return true;
  if (/^https?:\/\/\S+\.(png|jpe?g|gif|webp|svg)(\?\S*)?$/i.test(s)) return true;
  if (/^\/assets\/\S+\.(png|jpe?g|gif|webp|svg)$/i.test(s)) return true;
  return false;
}

function splitEmbeddedMedia(raw: string): { text: string; media: string } {
  const s = (raw || "").trim();
  if (!s) return { text: "", media: "" };
  if (isMediaUrlValue(s)) return { text: "", media: s };
  const urlMatch = s.match(/(https?:\/\/\S+\.(?:png|jpe?g|gif|webp|svg)(?:\?\S*)?|data:image\/\S+)/i);
  if (urlMatch) {
    const media = urlMatch[0];
    const text = s.replace(media, "").trim();
    return { text, media };
  }
  return { text: s, media: "" };
}

// Convert any My Games / Community Studio game object into HamScanQuestion[]
export function adaptStudioGameToHamScanQuestions(game: any): HamScanQuestion[] {
  if (!game || typeof game !== "object") return [];
  const rawList =
    Array.isArray(game.customQuestions) && game.customQuestions.length > 0
      ? game.customQuestions
      : Array.isArray(game.questions) && game.questions.length > 0
      ? game.questions
      : [];

  if (rawList.length === 0) return [];

  const topicTitle = String(game.topic || game.title || game.name || "Saved Game").trim();
  const gameId = String(game.id || "game");
  const letters: AnswerChoice[] = ["A", "B", "C", "D"];
  const adapted: HamScanQuestion[] = [];

  rawList.forEach((q: any, idx: number) => {
    if (!q || typeof q !== "object") return;
    const rawPrompt = String(q.question || q.text || q.prompt || "").trim();
    const parsedPrompt = splitEmbeddedMedia(rawPrompt);
    const promptImage =
      (typeof q.image === "string" && q.image.trim()) ||
      (typeof q.imageUrl === "string" && q.imageUrl.trim()) ||
      (typeof q.mediaUrl === "string" && q.mediaUrl.trim()) ||
      (typeof q.gifUrl === "string" && q.gifUrl.trim()) ||
      parsedPrompt.media ||
      "";
    const text = parsedPrompt.text || (promptImage ? `Question ${idx + 1}` : "");

    // Handle array options OR { A, B, C, D } object options
    let rawOpts: any[] = [];
    if (Array.isArray(q.rawOptions) && q.rawOptions.length > 0) {
      rawOpts = q.rawOptions;
    } else if (Array.isArray(q.options) && q.options.length > 0) {
      rawOpts = q.options;
    } else if (q.options && typeof q.options === "object") {
      rawOpts = letters.map((l) => q.options[l] || "");
    }

    const optImgsArr = Array.isArray(q.optionImages) ? q.optionImages : [];
    const optionsMap: Record<AnswerChoice, string> = { A: "", B: "", C: "", D: "" };
    const optionImagesMap: Partial<Record<AnswerChoice, string>> = {};

    letters.forEach((letter, i) => {
      const rawOpt = rawOpts[i];
      let rawText = "";
      let explicitImg =
        typeof optImgsArr[i] === "string"
          ? optImgsArr[i].trim()
          : q.optionImages && typeof q.optionImages === "object" && typeof q.optionImages[letter] === "string"
          ? q.optionImages[letter].trim()
          : "";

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

      const parsedOpt = splitEmbeddedMedia(rawText);
      const finalImg = explicitImg || parsedOpt.media || "";
      const finalText = parsedOpt.text || "";

      if (finalImg) optionImagesMap[letter] = finalImg;
      optionsMap[letter] = finalText;
    });

    const filledCount = letters.filter((l) => Boolean(optionsMap[l] || optionImagesMap[l])).length;
    if ((!text && !promptImage) || filledCount < 2) return;

    let corr: AnswerChoice = "A";
    if (typeof q.answerIndex === "number" && letters[q.answerIndex]) {
      corr = letters[q.answerIndex];
    } else if (typeof q.correctIndex === "number" && letters[q.correctIndex]) {
      corr = letters[q.correctIndex];
    } else if (typeof q.correct === "number" && letters[q.correct]) {
      corr = letters[q.correct];
    } else if (typeof q.correctAnswer === "string") {
      const up = q.correctAnswer.trim().toUpperCase();
      if (letters.includes(up as AnswerChoice)) {
        corr = up as AnswerChoice;
      } else {
        const matchIdx = rawOpts.findIndex(
          (o: any) =>
            String(typeof o === "string" ? o : o?.text || "").trim().toLowerCase() ===
            q.correctAnswer.trim().toLowerCase()
        );
        if (matchIdx >= 0 && letters[matchIdx]) corr = letters[matchIdx];
      }
    } else if (typeof q.correctAnswerText === "string" && q.correctAnswerText.trim()) {
      const matchIdx = rawOpts.findIndex(
        (o: any) =>
          String(typeof o === "string" ? o : o?.text || "").trim().toLowerCase() ===
          q.correctAnswerText.trim().toLowerCase()
      );
      if (matchIdx >= 0 && letters[matchIdx]) corr = letters[matchIdx];
    }

    adapted.push({
      id: `hs-${gameId}-${idx}`,
      folderId: "General",
      type: "Multiple Choice",
      text,
      imageUrl: promptImage || undefined,
      options: optionsMap,
      optionImages: Object.keys(optionImagesMap).length > 0 ? optionImagesMap : undefined,
      correctAnswer: corr,
      explanation: String(q.explanation || ""),
      difficulty: "Medium",
      topic: topicTitle,
      cefr: "B1",
      timeLimit: 30,
      points: 100,
    });
  });

  return adapted;
}

function mergeHamScanDeckEntries(entries: LoadedHamScanDeckEntry[]): HamScanQuestion[] {
  const merged: HamScanQuestion[] = [];
  const seen = new Set<string>();
  entries.forEach((entry, eIdx) => {
    entry.questions.forEach((q, qIdx) => {
      const sig = `${(q.text || "").trim().toLowerCase()}|${q.imageUrl || ""}|${q.options.A}|${q.options.B}|${q.correctAnswer}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      merged.push({
        ...q,
        id: `${q.id}_${eIdx}_${qIdx}`,
      });
    });
  });
  return merged;
}

function buildMergedTitle(entries: LoadedHamScanDeckEntry[]): string {
  if (entries.length === 0) return "";
  if (entries.length === 1) return entries[0].title;
  return `${entries[0].title} + ${entries.length - 1} more`;
}

// 3D Arcade Logo matching Treasure Go / Listen Up / Word Chain aesthetic
const HamScanLogo3D: React.FC = () => (
  <div className="relative inline-flex items-center justify-center select-none pointer-events-none">
    <svg
      viewBox="0 0 380 148"
      className="w-[235px] sm:w-[290px] h-auto drop-shadow-[0_8px_18px_rgba(15,33,82,0.5)]"
      aria-label="HAMSCAN!"
    >
      <defs>
        <linearGradient id="hsGoldTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="48%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
        <linearGradient id="hsCyanAccent" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="45%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="hsShield" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1d4ed8" />
          <stop offset="100%" stopColor="#172554" />
        </linearGradient>
      </defs>

      {/* Sunlit rays behind badge */}
      <g stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" opacity="0.92">
        <line x1="88" y1="24" x2="70" y2="12" />
        <line x1="292" y1="24" x2="310" y2="12" />
        <line x1="58" y1="46" x2="38" y2="38" />
        <line x1="322" y1="46" x2="342" y2="38" />
        <line x1="130" y1="18" x2="122" y2="5" />
        <line x1="250" y1="18" x2="258" y2="5" />
      </g>

      {/* Top QR / Optical Card Emblem Crown */}
      <g transform="translate(190, 25)">
        <rect
          x="-20"
          y="-20"
          width="40"
          height="40"
          rx="10"
          fill="#172554"
          stroke="#facc15"
          strokeWidth="4.2"
        />
        <rect x="-11" y="-11" width="9" height="9" rx="1.5" fill="#38bdf8" />
        <rect x="2" y="-11" width="9" height="9" rx="1.5" fill="#fde047" />
        <rect x="-11" y="2" width="9" height="9" rx="1.5" fill="#fde047" />
        <rect x="2" y="2" width="4" height="4" rx="1" fill="#ffffff" />
        <rect x="7" y="7" width="4" height="4" rx="1" fill="#38bdf8" />
      </g>

      {/* Backing ribbon shield */}
      <path
        d="M 42 58 Q 190 28 338 58 L 318 106 Q 190 142 62 106 Z"
        fill="url(#hsShield)"
        stroke="#facc15"
        strokeWidth="5"
        strokeLinejoin="round"
      />

      {/* Flanking 5-point stars */}
      <polygon
        points="40,64 45,74 56,75 48,83 50,94 40,88 30,94 32,83 24,75 35,74"
        fill="#fde047"
        stroke="#172554"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <polygon
        points="340,64 345,74 356,75 348,83 350,94 340,88 330,94 332,83 324,75 335,74"
        fill="#fde047"
        stroke="#172554"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* HAMSCAN text */}
      <text
        x="190"
        y="94"
        textAnchor="middle"
        fontFamily="'Fredoka', 'Nunito', 'Arial Black', sans-serif"
        fontWeight="900"
        fontSize="48"
        letterSpacing="1.2"
        stroke="#172554"
        strokeWidth="12"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="url(#hsGoldTop)"
      >
        HAMSCAN!
      </text>

      {/* Subtle subtitle pill inside bottom curve */}
      <text
        x="190"
        y="120"
        textAnchor="middle"
        fontFamily="'Fredoka', 'Nunito', sans-serif"
        fontWeight="900"
        fontSize="15"
        letterSpacing="2.4"
        stroke="#172554"
        strokeWidth="5.5"
        strokeLinejoin="round"
        paintOrder="stroke"
        fill="url(#hsCyanAccent)"
      >
        LIVE QUIZ
      </text>
    </svg>
  </div>
);

export const HamScanSetupLobby: React.FC<HamScanSetupLobbyProps> = ({
  user,
  classes,
  students,
  selectedClassId,
  onSelectClassId,
  excludedStudentIds,
  onToggleExcludeStudent,
  onSetExcludedStudentIds,
  onOpenClassesTab,
  questions,
  onChangeQuestions,
  matchFormat,
  onChangeMatchFormat,
  teamCount,
  onChangeTeamCount,
  questionOrder,
  onChangeQuestionOrder,
  onConnectToScanner,
  initialDeckTitle,
  hasInitialGame = false,
}) => {
  const [showClassPicker, setShowClassPicker] = useState(false);
  const [showStudentChecklist, setShowStudentChecklist] = useState(true);
  const [showGamesPickerModal, setShowGamesPickerModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [gamesPickerFilter, setGamesPickerFilter] = useState<"all" | "mine" | "community">("mine");
  const [gamesPickerSearch, setGamesPickerSearch] = useState("");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [studioFolders, setStudioFolders] = useState<UnifiedFolderItem[]>(() =>
    mergeUserFolders(user?.uid)
  );
  const [availableStudioGames, setAvailableStudioGames] = useState<any[]>([]);
  const [loadingStudioGames, setLoadingStudioGames] = useState(false);
  const [loadedDeckEntries, setLoadedDeckEntries] = useState<LoadedHamScanDeckEntry[]>([]);
  const [autoLoadEnabled, setAutoLoadEnabled] = useState<boolean>(() => readAutoLoadPrefs().enabled);
  const [statusNotice, setStatusNotice] = useState<string>("");
  const [launchStatus, setLaunchStatus] = useState<"idle" | "loading" | "success">("idle");
  const [pickerOrigin, setPickerOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [previewOrigin, setPreviewOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const autoLoadedOnceRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const classPickerRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusNotice(""), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Close class dropdown when clicking outside
  useEffect(() => {
    if (!showClassPicker) return;
    const onDocClick = (e: MouseEvent) => {
      if (classPickerRef.current && !classPickerRef.current.contains(e.target as Node)) {
        setShowClassPicker(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [showClassPicker]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  const excludedStudentSet = useMemo(
    () => new Set(excludedStudentIds),
    [excludedStudentIds]
  );

  const activeClassStudents = useMemo(
    () =>
      activeClass
        ? students
            .filter((s) => s.classId === activeClass.id)
            .sort((a, b) => a.cardNumber - b.cardNumber)
        : [],
    [students, activeClass]
  );

  const includedActiveClassCount = useMemo(
    () => activeClassStudents.filter((s) => !excludedStudentSet.has(s.id)).length,
    [activeClassStudents, excludedStudentSet]
  );

  const studentCountByClass = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((s) => {
      map.set(s.classId, (map.get(s.classId) || 0) + 1);
    });
    return map;
  }, [students]);

  const loadStudioGamesForPicker = useCallback(async () => {
    setLoadingStudioGames(true);
    try {
      const localGames = getAllLocalUserGames(user) || [];
      const mergedMap = new Map<string, any>();

      const addIfPlayable = (g: any, isMineFallback = false) => {
        if (!g || typeof g !== "object") return;
        const adapted = adaptStudioGameToHamScanQuestions(g);
        if (adapted.length === 0) return;
        const id = String(g.id || `${g.topic || g.title || g.name || "game"}_${mergedMap.size}`);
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
            g.userId === "local-user" ||
            g.userId === "teacher-studio-user",
        });
      };

      localGames.forEach((g) => addIfPlayable(g, true));

      if (user?.uid && !user.isAnonymous) {
        try {
          const snap = await getDocs(
            query(
              collection(db, "mysteryBoxGames"),
              where("userId", "==", user.uid),
              limit(60)
            )
          );
          snap.forEach((d) => addIfPlayable({ id: d.id, ...d.data() }, true));
        } catch {}
      }

      try {
        const res = await fetch("/api/platform-cache");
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

      // Load actual My Games folders (Firestore + platform-cache + local cache + inferred from user games)
      const fetchedFolders = user?.uid
        ? await fetchAllAvailableFolders(db, user.uid).catch(() => mergeUserFolders(user.uid))
        : mergeUserFolders(undefined);

      const inferredFromGames: UnifiedFolderItem[] = [];
      const seenInferred = new Set<string>();
      list.forEach((g) => {
        if (!g.__isMine) return;
        const fid = g?.folderId ? String(g.folderId).trim() : "";
        if (!fid || seenInferred.has(fid)) return;
        seenInferred.add(fid);
        const explicitName = g?.folderName ? String(g.folderName).trim() : "";
        // Only infer readable folder names or explicit folderName
        if (explicitName || (!/^[A-Za-z0-9]{16,}$/.test(fid) && fid !== "General")) {
          inferredFromGames.push({
            id: fid,
            name: explicitName || fid,
            parentId: null,
            userId: user?.uid,
            inferred: true,
          });
        }
      });

      const combinedFolders = mergeUserFolders(user?.uid, fetchedFolders, inferredFromGames);
      setStudioFolders(combinedFolders);

      return list;
    } finally {
      setLoadingStudioGames(false);
    }
  }, [user]);

  const applyMergedDeckEntries = useCallback(
    (nextEntries: LoadedHamScanDeckEntry[], persistPrefs = true) => {
      setLoadedDeckEntries(nextEntries);
      if (persistPrefs) {
        writeAutoLoadPrefs(
          autoLoadEnabled,
          nextEntries.map((e) => e.id).filter(Boolean)
        );
      }
      if (nextEntries.length === 0) {
        onChangeQuestions([]);
        return;
      }
      const merged = mergeHamScanDeckEntries(nextEntries);
      onChangeQuestions(merged);
    },
    [autoLoadEnabled, onChangeQuestions]
  );

  // Auto-load previously selected My Games when opening HamScan without a specific initialGame
  useEffect(() => {
    if (autoLoadedOnceRef.current) return;
    if (hasInitialGame) {
      autoLoadedOnceRef.current = true;
      return;
    }
    const prefs = readAutoLoadPrefs();
    if (!prefs.enabled || prefs.gameIds.length === 0) {
      autoLoadedOnceRef.current = true;
      return;
    }
    autoLoadedOnceRef.current = true;

    const wantedIds = new Set(prefs.gameIds);
    const resolveAndApply = (gamesList: any[]) => {
      const matched: LoadedHamScanDeckEntry[] = [];
      prefs.gameIds.forEach((id) => {
        const found = gamesList.find((g) => String(g.id) === String(id));
        if (!found) return;
        const adapted = adaptStudioGameToHamScanQuestions(found);
        if (adapted.length === 0) return;
        matched.push({
          id: String(found.id),
          title: String(found.topic || found.title || found.name || "Saved Game").trim(),
          questions: adapted,
          rawGame: found,
        });
      });
      if (matched.length > 0) {
        setLoadedDeckEntries(matched);
        const merged = mergeHamScanDeckEntries(matched);
        onChangeQuestions(merged);
      }
    };

    const localGames = getAllLocalUserGames(user) || [];
    const localMatches = localGames.filter((g) => wantedIds.has(String(g.id))).length;
    if (localMatches === prefs.gameIds.length) {
      resolveAndApply(localGames);
      return;
    }
    void loadStudioGamesForPicker().then((fetched) => {
      if (Array.isArray(fetched) && fetched.length > 0) {
        resolveAndApply(fetched);
      }
    });
  }, [hasInitialGame, loadStudioGamesForPicker, onChangeQuestions, user]);

  const computeOriginOffset = (e?: React.MouseEvent<HTMLElement>) => {
    if (!e || typeof window === "undefined") return { x: 0, y: 0 };
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2 - window.innerWidth / 2,
      y: rect.top + rect.height / 2 - window.innerHeight / 2,
    };
  };

  const openGamesPickerFromTrigger = (e?: React.MouseEvent<HTMLElement>) => {
    setPickerOrigin(computeOriginOffset(e));
    setShowGamesPickerModal(true);
    void loadStudioGamesForPicker();
  };

  const openPreviewFromTrigger = (e?: React.MouseEvent<HTMLElement>) => {
    if (questions.length === 0) {
      openGamesPickerFromTrigger(e);
      return;
    }
    setPreviewOrigin(computeOriginOffset(e));
    setShowPreviewModal(true);
  };

  const handleToggleStudioGame = (game: any) => {
    const gameId = String(game.id);
    const title = String(game.topic || game.title || game.name || "Saved Game").trim();
    const exists = loadedDeckEntries.some((entry) => entry.id === gameId);

    if (exists) {
      const nextEntries = loadedDeckEntries.filter((entry) => entry.id !== gameId);
      applyMergedDeckEntries(nextEntries);
      showToast(
        nextEntries.length === 0
          ? `Removed "${title}".`
          : `Removed "${title}" (${mergeHamScanDeckEntries(nextEntries).length} questions).`
      );
      return;
    }

    const adapted = adaptStudioGameToHamScanQuestions(game);
    if (adapted.length === 0) {
      showToast("This game has no playable multiple-choice questions yet.");
      return;
    }

    const nextEntries: LoadedHamScanDeckEntry[] = [
      ...loadedDeckEntries,
      { id: gameId, title, questions: adapted, rawGame: game },
    ];
    const totalQ = mergeHamScanDeckEntries(nextEntries).length;
    applyMergedDeckEntries(nextEntries);
    showToast(
      nextEntries.length === 1
        ? `Selected "${title}" (${totalQ} questions).`
        : `Selected ${nextEntries.length} games (${totalQ} questions total).`
    );
  };

  const handleRemoveDeckEntry = (entryId: string) => {
    const nextEntries = loadedDeckEntries.filter((e) => e.id !== entryId);
    applyMergedDeckEntries(nextEntries);
  };

  const handleClearLoadedGames = () => {
    applyMergedDeckEntries([]);
    showToast("Cleared selected games.");
  };

  const handleToggleAutoLoad = () => {
    const next = !autoLoadEnabled;
    setAutoLoadEnabled(next);
    writeAutoLoadPrefs(
      next,
      next ? loadedDeckEntries.map((e) => e.id).filter(Boolean) : []
    );
  };

  const handleConnectClick = () => {
    if (questions.length === 0) {
      showToast("Select a game from My Games first.");
      openGamesPickerFromTrigger();
      return;
    }
    if (activeClass && activeClassStudents.length > 0 && includedActiveClassCount === 0) {
      showToast("Select at least 1 student in this class.");
      setShowStudentChecklist(true);
      return;
    }
    if (launchStatus !== "idle") return;
    setLaunchStatus("loading");
    const prepared =
      questionOrder === "random"
        ? [...questions].sort(() => Math.random() - 0.5)
        : [...questions];

    window.setTimeout(() => {
      setLaunchStatus("success");
      window.setTimeout(() => {
        setLaunchStatus("idle");
        onConnectToScanner(prepared);
      }, 240);
    }, 260);
  };

  const activeDeckTitle = useMemo(() => {
    if (loadedDeckEntries.length > 0) return buildMergedTitle(loadedDeckEntries);
    if (questions.length > 0) return initialDeckTitle || questions[0]?.topic || "Selected Questions";
    return "My Games";
  }, [initialDeckTitle, loadedDeckEntries, questions]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative flex-1 w-full min-h-[calc(100vh-58px)] flex flex-col items-center justify-center p-3 sm:p-5 overflow-hidden bg-cover bg-center select-none"
        style={{
          backgroundImage: `url(${hamscanStageBg})`,
          backgroundColor: "#b8e1ff",
        }}
      >
        {/* Subtle ambient scrim for crisp contrast over sunlit classroom backdrop */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-900/15 via-transparent to-amber-950/20" />

        {/* Center Stage: Overlapping 3D HAMSCAN! Emblem + Frosted Sky-Blue Control Panel */}
        <div className="relative z-20 w-full max-w-[740px] xl:max-w-[790px] mx-auto my-auto pt-1 pb-3 flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SPRING}
            className="relative z-30 -mb-7 sm:-mb-9"
          >
            <HamScanLogo3D />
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

          {/* Frosted Sky-Blue Glass Setup Panel */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SOFT}
            className="w-full rounded-[32px] border-[3px] border-white/95 ring-4 ring-sky-300/80 shadow-[0_24px_64px_rgba(12,45,87,0.42),inset_0_2px_12px_rgba(255,255,255,0.88)] bg-gradient-to-b from-[#6ec6ff]/92 via-[#dff3ff]/94 to-[#b6e3ff]/95 backdrop-blur-md px-4 sm:px-6 pt-10 sm:pt-11 pb-5 space-y-3.5"
          >
            {/* 1. FORMAT CAPSULE (Solo | Teams) + CHOOSE A CLASS */}
            <div className="space-y-2.5">
              <div className="relative rounded-full p-1 bg-white/95 border-2 border-sky-200 shadow-[inset_0_2px_6px_rgba(14,165,233,0.18)] grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "solo", label: "Solo", icon: User },
                    { id: "teams", label: "Teams", icon: Users },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const isActive = matchFormat === item.id;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChangeMatchFormat(item.id);
                        if (item.id === "solo") {
                          setShowClassPicker(true);
                        }
                      }}
                      whileTap={{ scaleX: 1.04, scaleY: 0.94 }}
                      className={`relative z-10 px-3 sm:px-4 py-2 rounded-full font-black text-xs sm:text-base flex items-center justify-center gap-2.5 cursor-pointer transition-colors whitespace-nowrap ${
                        isActive ? "text-white" : "text-[#0c2d57] hover:text-[#1e3a8a]"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="hamscan-format-pill"
                          transition={LISTENUP_SPRING}
                          className={`absolute inset-0 rounded-full -z-10 ${
                            item.id === "solo"
                              ? "bg-gradient-to-b from-[#0f4596] via-[#0c357a] to-[#082458] shadow-[0_4px_14px_rgba(8,36,88,0.42)]"
                              : "bg-gradient-to-b from-[#1d4ed8] via-[#1e3a8a] to-[#172554] shadow-[0_4px_14px_rgba(23,37,84,0.42)]"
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
                            ? item.id === "solo"
                              ? "bg-amber-400 text-[#0c2d57] shadow-sm"
                              : "bg-sky-400 text-[#0c2d57] shadow-sm"
                            : "bg-sky-100 text-[#0284c7]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </motion.span>
                      <span>{item.label}</span>
                    </motion.button>
                  );
                })}
              </div>

              {/* CHOOSE A CLASS Bar + Selected Class Student Checklist */}
              <div ref={classPickerRef} className="relative space-y-2">
                <div className="rounded-2xl bg-white/95 border border-sky-200 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-sm">
                  <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#0c2d57] shrink-0">
                    <FolderOpen className="w-4 h-4 text-sky-600" />
                    CHOOSE A CLASS
                  </span>

                  <div className="flex items-center gap-2 min-w-0">
                    {classes.length === 0 ? (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={onOpenClassesTab}
                        className="px-3 py-1.5 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Class</span>
                      </motion.button>
                    ) : (
                      <>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => setShowClassPicker((prev) => !prev)}
                          className="px-3.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0c2d57] text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer max-w-[260px]"
                        >
                          <span className="truncate">
                            {activeClass ? activeClass.name : "Select Class"}
                          </span>
                          {activeClass && (
                            <span className="text-[11px] font-extrabold text-[#0369a1] tabular-nums shrink-0">
                              · {includedActiveClassCount}/{activeClassStudents.length}
                            </span>
                          )}
                          <ChevronDown
                            className={`w-4 h-4 text-sky-600 shrink-0 transition-transform ${
                              showClassPicker ? "rotate-180" : ""
                            }`}
                          />
                        </motion.button>

                        {activeClass && activeClassStudents.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowStudentChecklist((prev) => !prev)}
                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                              showStudentChecklist
                                ? "bg-[#0c2d57] text-white border-[#0c2d57]"
                                : "bg-white hover:bg-sky-50 text-[#0c2d57] border-sky-200"
                            }`}
                            title="Show or hide student selection list"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>Students</span>
                          </button>
                        )}
                      </>
                    )}

                    {matchFormat === "teams" && (
                      <div className="flex items-center gap-1 pl-2 border-l border-sky-200">
                        {[2, 3, 4].map((count) => {
                          const selected = teamCount === count;
                          return (
                            <button
                              key={count}
                              type="button"
                              onClick={() => onChangeTeamCount(count)}
                              className={`relative w-8 h-7 rounded-lg font-black text-xs transition-colors cursor-pointer ${
                                selected ? "text-white" : "text-[#0c2d57] hover:bg-sky-50"
                              }`}
                              title={`${count} Teams`}
                            >
                              {selected && (
                                <motion.span
                                  layoutId="hamscan-teamcount-pill"
                                  transition={LISTENUP_SPRING}
                                  className="absolute inset-0 rounded-lg bg-[#0c2d57] shadow-sm"
                                />
                              )}
                              <span className="relative z-10">{count}T</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Origin-Aware Class Picker Grid */}
                <AnimatePresence>
                  {showClassPicker && classes.length > 0 && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.92, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94, y: -6 }}
                      transition={LISTENUP_SNAPPY}
                      style={{ transformOrigin: "top center" }}
                      className="rounded-2xl bg-white/98 border-2 border-sky-300 shadow-xl p-2.5 max-h-[165px] overflow-y-auto"
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {classes.map((cls) => {
                          const isSelected = activeClass?.id === cls.id;
                          const stuCount = studentCountByClass.get(cls.id) || 0;
                          return (
                            <motion.button
                              key={cls.id}
                              type="button"
                              whileTap={{ scale: 0.95 }}
                              onClick={() => {
                                onSelectClassId(cls.id);
                                setShowClassPicker(false);
                                setShowStudentChecklist(true);
                              }}
                              className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-1.5 ${
                                isSelected
                                  ? "bg-[#0c2d57] text-white border-[#0c2d57] shadow-sm"
                                  : "bg-sky-50/70 hover:bg-sky-100 text-[#0c2d57] border-sky-200"
                              }`}
                            >
                              <span className="font-black text-xs truncate">{cls.name}</span>
                              <span
                                className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                                  isSelected ? "text-amber-300" : "text-[#0369a1]"
                                }`}
                              >
                                {stuCount}
                              </span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Selected Class Students List (All selected by default; unselect to exclude) */}
                <AnimatePresence>
                  {!showClassPicker &&
                    showStudentChecklist &&
                    activeClass &&
                    activeClassStudents.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={LISTENUP_SNAPPY}
                        className="rounded-2xl bg-white/95 border border-sky-200 p-2.5 shadow-sm space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 px-1">
                          <span className="text-[11px] font-extrabold text-[#0c2d57] tabular-nums">
                            {activeClass.name} Students ·{" "}
                            <span className="text-[#0284c7]">
                              {includedActiveClassCount}/{activeClassStudents.length} selected
                            </span>
                            {includedActiveClassCount < activeClassStudents.length && (
                              <span className="text-rose-600 ml-1.5">
                                ({activeClassStudents.length - includedActiveClassCount} excluded)
                              </span>
                            )}
                          </span>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {includedActiveClassCount < activeClassStudents.length && (
                              <button
                                type="button"
                                onClick={() => onSetExcludedStudentIds([])}
                                className="px-2 py-0.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-[#0c2d57] text-[10px] font-black cursor-pointer transition"
                              >
                                Select All
                              </button>
                            )}
                            {includedActiveClassCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSetExcludedStudentIds(activeClassStudents.map((s) => s.id))
                                }
                                className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-extrabold cursor-pointer transition"
                              >
                                Unselect All
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[150px] overflow-y-auto pr-0.5">
                          {activeClassStudents.map((stu) => {
                            const isIncluded = !excludedStudentSet.has(stu.id);
                            return (
                              <button
                                key={stu.id}
                                type="button"
                                onClick={() => onToggleExcludeStudent(stu.id)}
                                className={`px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2 min-w-0 ${
                                  isIncluded
                                    ? "bg-sky-50/90 hover:bg-sky-100 border-sky-300 text-[#0c2d57]"
                                    : "bg-slate-50/80 hover:bg-slate-100 border-slate-200 text-slate-400"
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition ${
                                    isIncluded
                                      ? "bg-[#0284c7] border-[#0284c7] text-white"
                                      : "bg-white border-slate-300 text-transparent"
                                  }`}
                                >
                                  <Check className="w-3 h-3 stroke-[3.2]" />
                                </span>
                                <span
                                  className={`text-[11px] font-extrabold truncate ${
                                    isIncluded ? "" : "line-through opacity-75"
                                  }`}
                                >
                                  {stu.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                </AnimatePresence>
              </div>
            </div>

            {/* 2. QUESTIONS (Single Clean My Games Card — Automatic Multi-Selection) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-xs font-black uppercase tracking-wider text-[#0c2d57]">
                  QUESTIONS
                </span>
                <div className="flex items-center gap-1.5">
                  <SquashToggleButton
                    active={questionOrder === "random"}
                    onClick={() =>
                      onChangeQuestionOrder(questionOrder === "random" ? "ordered" : "random")
                    }
                    className={`px-3 py-1 rounded-full font-black text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shadow-sm ${
                      questionOrder === "random"
                        ? "bg-[#0284c7] text-white"
                        : "bg-white/95 text-[#0c2d57] border border-sky-200 hover:bg-white"
                    }`}
                  >
                    {questionOrder === "random" ? (
                      <Shuffle className="w-3.5 h-3.5" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-sky-600" />
                    )}
                    <span>{questionOrder === "random" ? "Shuffle" : "Ordered"}</span>
                  </SquashToggleButton>

                  <motion.button
                    type="button"
                    onClick={openPreviewFromTrigger}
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
              </div>

              <VelocityTiltCard
                active={questions.length > 0}
                onClick={openGamesPickerFromTrigger}
                className={`w-full p-3.5 rounded-2xl border-2 text-left transition-colors cursor-pointer flex flex-col gap-2.5 ${
                  questions.length > 0
                    ? "bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] text-white border-sky-200 shadow-[0_8px_20px_rgba(37,99,235,0.34)]"
                    : "bg-white/95 text-[#0c2d57] border-sky-200/90 hover:border-sky-400 shadow-sm"
                }`}
              >
                <div className="flex items-center justify-between gap-3 w-full">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        questions.length > 0
                          ? "bg-sky-300 text-[#0c2d57]"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      <Library className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-sm sm:text-base leading-tight truncate">
                        {questions.length > 0 ? activeDeckTitle : "My Games"}
                      </div>
                      <div
                        className={`text-xs font-bold truncate ${
                          questions.length > 0 ? "text-sky-100" : "text-slate-500"
                        }`}
                      >
                        {questions.length > 0
                          ? `${questions.length} ${questions.length === 1 ? "question" : "questions"}${
                              loadedDeckEntries.length > 1
                                ? ` · ${loadedDeckEntries.length} games selected`
                                : ""
                            }`
                          : "All · My Games · Community"}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap shrink-0 ${
                      questions.length > 0
                        ? "bg-white/20 text-white"
                        : "bg-[#0284c7] text-white"
                    }`}
                  >
                    {questions.length > 0 ? "Change" : "Browse"}
                  </span>
                </div>

                {loadedDeckEntries.length > 1 && (
                  <div
                    className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/20"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {loadedDeckEntries.map((entry) => (
                      <span
                        key={entry.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/15 border border-white/25 text-[11px] font-bold text-white max-w-[200px]"
                      >
                        <span className="truncate">{entry.title}</span>
                        <span className="text-amber-300 tabular-nums shrink-0">
                          {entry.questions.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDeckEntry(entry.id)}
                          className="text-sky-100 hover:text-rose-200 cursor-pointer shrink-0"
                          aria-label={`Remove ${entry.title}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </VelocityTiltCard>
            </div>

            {/* 4. PRIMARY CTA: CONNECT TO SCANNER (Magnetic + Button-to-Progress Morph) */}
            <div className="flex items-center justify-center pt-1">
              <MorphActionButton
                status={launchStatus}
                loadingLabel="Connecting..."
                successLabel="Ready!"
                onClick={handleConnectClick}
                idleContent={
                  <>
                    <QrCode className="w-5 h-5 stroke-[2.6]" />
                    <span>Connect to Scanner</span>
                  </>
                }
                className="min-w-[250px] sm:min-w-[285px] px-8 py-3 rounded-full bg-gradient-to-b from-[#3b82f6] via-[#1d4ed8] to-[#1e40af] text-white font-black text-base sm:text-lg border-[3px] border-[#fde047] shadow-[0_10px_28px_rgba(29,78,216,0.45),inset_0_2px_4px_rgba(255,255,255,0.4)] cursor-pointer"
              />
            </div>
          </motion.div>
        </div>

        {/* MY GAMES & COMMUNITY PICKER MODAL (Actual Folders + Automatic Multi-Select) */}
        <AnimatePresence>
          {showGamesPickerModal &&
            (() => {
              const qTerm = gamesPickerSearch.trim().toLowerCase();
              const loadedIdsSet = new Set(loadedDeckEntries.map((e) => e.id));

              const doesGameBelongToFolder = (g: any, folder: UnifiedFolderItem): boolean => {
                const gf = g?.folderId ? String(g.folderId).trim() : "";
                if (!gf) return false;
                return (
                  gf === folder.id ||
                  gf.toLowerCase() === String(folder.name || "").trim().toLowerCase()
                );
              };

              const getFolderNameForGame = (g: any): string | null => {
                const gf = g?.folderId ? String(g.folderId).trim() : "";
                if (!gf) return null;
                const matched = studioFolders.find(
                  (f) =>
                    f.id === gf ||
                    String(f.name || "").trim().toLowerCase() === gf.toLowerCase()
                );
                return matched ? matched.name : g?.folderName ? String(g.folderName) : null;
              };

              // Recursively count playable games (and selected games) in a folder + its subfolders
              const getFolderStats = (
                folder: UnifiedFolderItem,
                pool: any[],
                visited = new Set<string>()
              ): { total: number; selected: number } => {
                if (visited.has(folder.id)) return { total: 0, selected: 0 };
                visited.add(folder.id);
                let total = 0;
                let selected = 0;
                pool.forEach((g) => {
                  if (doesGameBelongToFolder(g, folder)) {
                    total++;
                    if (loadedIdsSet.has(String(g.id))) selected++;
                  }
                });
                const children = studioFolders.filter((f) => (f.parentId || null) === folder.id);
                children.forEach((child) => {
                  const sub = getFolderStats(child, pool, visited);
                  total += sub.total;
                  selected += sub.selected;
                });
                return { total, selected };
              };

              const tabFilteredGames = availableStudioGames.filter((g) => {
                if (gamesPickerFilter === "mine" && !g.__isMine) return false;
                if (gamesPickerFilter === "community" && g.__isMine) return false;
                return true;
              });

              const showFoldersView = gamesPickerFilter !== "community" && !qTerm;
              const activeFolderObj =
                showFoldersView && activeFolderId
                  ? studioFolders.find((f) => f.id === activeFolderId) || null
                  : null;

              // Build breadcrumb chain for nested folders
              const breadcrumbs: UnifiedFolderItem[] = [];
              if (activeFolderObj) {
                const seen = new Set<string>();
                let curr: UnifiedFolderItem | null = activeFolderObj;
                while (curr && !seen.has(curr.id)) {
                  seen.add(curr.id);
                  breadcrumbs.unshift(curr);
                  curr = curr.parentId
                    ? studioFolders.find((f) => f.id === curr!.parentId) || null
                    : null;
                }
              }

              const currentLevelFolders = showFoldersView
                ? studioFolders
                    .filter((f) => (f.parentId || null) === (activeFolderObj?.id || null))
                    .sort((a, b) => a.name.localeCompare(b.name))
                : [];

              const visibleGames = qTerm
                ? tabFilteredGames.filter((g) => {
                    const folderLabel = getFolderNameForGame(g) || "";
                    const hay =
                      `${g.topic || ""} ${g.title || ""} ${g.name || ""} ${g.className || g.classLevel || ""} ${folderLabel}`.toLowerCase();
                    return hay.includes(qTerm);
                  })
                : showFoldersView
                ? activeFolderObj
                  ? tabFilteredGames.filter((g) => doesGameBelongToFolder(g, activeFolderObj))
                  : tabFilteredGames.filter((g) => {
                      const gf = g?.folderId ? String(g.folderId).trim() : "";
                      if (!gf) return true;
                      // If the game belongs to a visible folder, show it inside that folder instead of duplicating at root
                      const inRealFolder = studioFolders.some((f) => doesGameBelongToFolder(g, f));
                      return !inRealFolder;
                    })
                : tabFilteredGames;

              const mergedTotalQuestions =
                loadedDeckEntries.length > 0
                  ? mergeHamScanDeckEntries(loadedDeckEntries).length
                  : questions.length;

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
                      x: pickerOrigin.x * 0.4,
                      y: pickerOrigin.y * 0.4,
                    }}
                    animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                    exit={{ opacity: 0, scale: 0.74 }}
                    transition={LISTENUP_SPRING}
                    className="w-full max-w-3xl max-h-[86vh] rounded-[30px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Header */}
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

                    {/* Filter Tabs (All | My Games | Community) + Search */}
                    <div className="px-5 py-3 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-sky-200">
                        {(
                          [
                            { id: "all", label: "All" },
                            { id: "mine", label: "My Games" },
                            { id: "community", label: "Community" },
                          ] as const
                        ).map((tab) => {
                          const active = gamesPickerFilter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                setGamesPickerFilter(tab.id);
                                if (tab.id === "community") setActiveFolderId(null);
                              }}
                              className={`relative px-3 py-1.5 rounded-lg text-xs font-black transition-colors cursor-pointer whitespace-nowrap ${
                                active ? "text-white" : "text-[#0c2d57] hover:text-sky-700"
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="hamscan-picker-tab"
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
                    </div>

                    {/* Folder Breadcrumb Bar when inside a My Games Folder */}
                    {activeFolderObj && showFoldersView && (
                      <div className="px-5 py-2.5 bg-white border-b border-sky-200 flex items-center gap-2 overflow-x-auto">
                        <button
                          type="button"
                          onClick={() => setActiveFolderId(activeFolderObj.parentId || null)}
                          className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0c2d57] text-xs font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Back</span>
                        </button>
                        <div className="flex items-center gap-1 text-xs font-extrabold text-slate-500 min-w-0">
                          <button
                            type="button"
                            onClick={() => setActiveFolderId(null)}
                            className="hover:text-[#0284c7] cursor-pointer shrink-0"
                          >
                            My Games
                          </button>
                          {breadcrumbs.map((crumb) => (
                            <React.Fragment key={crumb.id}>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <button
                                type="button"
                                onClick={() => setActiveFolderId(crumb.id)}
                                className={`truncate max-w-[160px] cursor-pointer ${
                                  crumb.id === activeFolderObj.id
                                    ? "text-[#0c2d57] font-black"
                                    : "hover:text-[#0284c7]"
                                }`}
                              >
                                {crumb.name}
                              </button>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Selected Games Summary Strip */}
                    {loadedDeckEntries.length > 0 && (
                      <div className="px-5 py-2.5 bg-[#0c2d57]/5 border-b border-sky-200 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs font-black text-[#0c2d57]">
                          <span className="tabular-nums">
                            Selected ({loadedDeckEntries.length} ·{" "}
                            <RollingNumber value={mergedTotalQuestions} /> Q)
                          </span>
                          <HoldToConfirmButton
                            onConfirm={handleClearLoadedGames}
                            hintText="Hold to clear"
                            title="Hold to clear all selected games"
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
                                onClick={() => handleRemoveDeckEntry(entry.id)}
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

                    {/* Actual Folders + Games Grid */}
                    <div className="flex-1 overflow-y-auto p-5 bg-sky-50/40 space-y-4">
                      {loadingStudioGames ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#0369a1]">
                          <Loader2 className="w-8 h-8 animate-spin" />
                          <span className="text-sm font-bold">Loading your games...</span>
                        </div>
                      ) : currentLevelFolders.length === 0 && visibleGames.length === 0 ? (
                        <div className="py-10 text-center">
                          <p className="text-sm font-bold text-slate-600">
                            {activeFolderObj
                              ? `No games inside "${activeFolderObj.name}" yet.`
                              : "No saved games found for this filter."}
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Actual My Games Folders */}
                          {currentLevelFolders.length > 0 && (
                            <div className="space-y-2">
                              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-0.5">
                                Folders ({currentLevelFolders.length})
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                {currentLevelFolders.map((folder) => {
                                  const stats = getFolderStats(folder, tabFilteredGames);
                                  return (
                                    <button
                                      key={folder.id}
                                      type="button"
                                      onClick={() => setActiveFolderId(folder.id)}
                                      className="p-3 rounded-2xl bg-white hover:bg-amber-50/70 border-2 border-sky-200 hover:border-amber-400 text-left transition cursor-pointer flex items-center gap-2.5 shadow-2xs group"
                                    >
                                      <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-600 group-hover:bg-amber-200 flex items-center justify-center shrink-0 transition">
                                        <Folder className="w-5 h-5 fill-amber-300/70" />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="font-black text-xs sm:text-sm text-[#0c2d57] truncate">
                                          {folder.name}
                                        </div>
                                        <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5 tabular-nums">
                                          <span>
                                            {stats.total} {stats.total === 1 ? "game" : "games"}
                                          </span>
                                          {stats.selected > 0 && (
                                            <span className="px-1.5 py-0.2 rounded-md bg-[#0284c7] text-white text-[10px] font-black">
                                              {stats.selected} selected
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-amber-600 shrink-0" />
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Playable Games (Tap to Select / Deselect — Multiple Auto-Combine) */}
                          {visibleGames.length > 0 && (
                            <div className="space-y-2">
                              {currentLevelFolders.length > 0 && (
                                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-0.5">
                                  Games ({visibleGames.length})
                                </div>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {visibleGames.map((g) => {
                                  const title = String(
                                    g.topic || g.title || g.name || "Untitled Game"
                                  );
                                  const isSelected = loadedIdsSet.has(String(g.id));
                                  const folderBadge = qTerm ? getFolderNameForGame(g) : null;
                                  return (
                                    <div
                                      key={g.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => handleToggleStudioGame(g)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                          e.preventDefault();
                                          handleToggleStudioGame(g);
                                        }
                                      }}
                                      className={`p-3.5 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-3 ${
                                        isSelected
                                          ? "bg-[#0c2d57] text-white border-amber-300 shadow-md"
                                          : "bg-white hover:bg-sky-50 text-[#0c2d57] border-sky-200 hover:border-[#0284c7]"
                                      }`}
                                    >
                                      <div
                                        className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                                          isSelected
                                            ? "bg-amber-300 border-amber-300 text-slate-950"
                                            : "bg-sky-50 border-sky-300 text-transparent"
                                        }`}
                                      >
                                        <Check className="w-4 h-4 stroke-[3.2]" />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="font-black text-sm truncate">{title}</div>
                                        <div
                                          className={`text-xs font-semibold mt-0.5 flex flex-wrap items-center gap-1.5 ${
                                            isSelected ? "text-sky-200" : "text-slate-500"
                                          }`}
                                        >
                                          <span className="tabular-nums">
                                            {g.__adaptedCount || 0} questions
                                          </span>
                                          <span>·</span>
                                          <span>{g.__isMine ? "My Games" : "Community"}</span>
                                          {folderBadge && (
                                            <>
                                              <span>·</span>
                                              <span className="inline-flex items-center gap-0.5">
                                                <Folder className="w-3 h-3" />
                                                {folderBadge}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {/* Footer */}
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

                      <button
                        type="button"
                        onClick={() => setShowGamesPickerModal(false)}
                        className="px-5 py-2 rounded-xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white text-xs sm:text-sm font-black shadow-[0_3px_0_#0369a1] cursor-pointer whitespace-nowrap"
                      >
                        Done · {mergedTotalQuestions} Questions
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              );
            })()}
        </AnimatePresence>

        {/* QUESTIONS PREVIEW MODAL (Origin-Aware) */}
        <AnimatePresence>
          {showPreviewModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 bg-[#0c2d57]/70 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowPreviewModal(false)}
            >
              <motion.div
                initial={{
                  opacity: 0,
                  scale: 0.68,
                  x: previewOrigin.x * 0.4,
                  y: previewOrigin.y * 0.4,
                }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, scale: 0.74 }}
                transition={LISTENUP_SPRING}
                className="w-full max-w-2xl max-h-[82vh] rounded-[28px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 bg-gradient-to-r from-[#0284c7] to-[#1d4ed8] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Eye className="w-5 h-5 text-[#fde047]" />
                    <h2 className="text-base sm:text-lg font-black">
                      Questions Preview ({questions.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(false)}
                    className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-2.5 bg-sky-50/40">
                  {questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-2xl bg-white border border-sky-200 space-y-2"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="px-2 py-0.5 rounded-lg bg-[#0c2d57] text-white font-mono text-xs font-black shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-sm font-extrabold text-slate-900">
                            {q.text}
                          </div>
                          {q.imageUrl && (
                            <img
                              src={q.imageUrl}
                              alt={`Question ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="h-16 w-auto object-contain rounded-lg border border-slate-200 bg-slate-50 p-1"
                            />
                          )}
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {(["A", "B", "C", "D"] as AnswerChoice[]).map((letter) => {
                              const txt = (q.options[letter] || "").trim();
                              const img = (q.optionImages?.[letter] || "").trim();
                              if (!txt && !img) return null;
                              const isCorrect = q.correctAnswer === letter;
                              return (
                                <span
                                  key={letter}
                                  className={`px-2 py-0.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1 ${
                                    isCorrect
                                      ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                                      : "bg-slate-50 border-slate-200 text-slate-600"
                                  }`}
                                >
                                  <span className="font-mono font-black">{letter}:</span>
                                  {txt && <span>{txt}</span>}
                                  {isCorrect && <span>✓</span>}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-3 bg-white border-t border-sky-200 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(false)}
                    className="px-5 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-black cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
