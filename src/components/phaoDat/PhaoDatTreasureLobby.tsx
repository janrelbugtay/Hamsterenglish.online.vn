import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence, MotionConfig } from "motion/react";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Dices,
  Edit3,
  Eye,
  Folder,
  FolderOpen,
  Gamepad2,
  HelpCircle,
  Library,
  Loader2,
  Play,
  Plus,
  Shuffle,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { db } from "../../lib/firebase";
import {
  fetchAllAvailableFolders,
  mergeUserFolders,
  UnifiedFolderItem,
} from "../../lib/gameStore";
import {
  getAllLocalUserGames,
  getGamePlayCount,
  isGameOwnedByUser,
  mergePublicGames,
} from "../../utils/platformCache";
import { extractGamePreviewMedia } from "../../utils/gamePreviewMedia";
import { GameThumbnail } from "../GameThumbnail";
import { getGameDisplayBadge } from "../../views/PublicDashboard";
import { FullscreenButton } from "../FullscreenButton";
import {
  ExpandableSearchBar,
  LISTENUP_SNAPPY,
  LISTENUP_SOFT,
  LISTENUP_SPRING,
  MagneticButton,
  MorphActionButton,
  RollingNumber,
  SquashToggleButton,
  VelocityTiltCard,
} from "../ListenUpMotion";
import {
  getPhaoDatCharacter,
  PHAO_DAT_CHARACTERS,
  PhaoDatQuestion,
  phaoDatSfx,
} from "./phaoDatData";
import phaoDatLobbyBg from "../../assets/images/phao_dat_lobby_mud_bg_1798648490966.jpg";

export type PhaoDatQuestionOrder = "ordered" | "random";

interface LoadedDeckEntry {
  id: string;
  title: string;
  questions: PhaoDatQuestion[];
  rawGame?: any;
}

export interface PhaoDatTreasureLobbyProps {
  user: any;
  activeDeckTitle: string;
  questions: PhaoDatQuestion[];
  hasCustomSelection: boolean;
  questionOrder: PhaoDatQuestionOrder;
  onChangeQuestionOrder: (order: PhaoDatQuestionOrder) => void;
  onChangeQuestionsDeck: (nextQuestions: PhaoDatQuestion[], nextTitle: string, isCustom: boolean) => void;
  numPlayers: number;
  onChangeNumPlayers: (count: number) => void;
  selectedQuestionLimit: number;
  onChangeQuestionLimit: (limit: number) => void;
  gameTimeMinutes: number;
  onChangeGameTimeMinutes: (mins: number) => void;
  playerNames: string[];
  onChangePlayerName: (idx: number, name: string) => void;
  teamAvatars: number[];
  onChangeTeamAvatar: (teamIdx: number, avatarId: number) => void;
  onRandomizeTeamAvatars: () => void;
  onStartGame: () => void;
  onBack: () => void;
  onOpenGameSwitcher: () => void;
  onOpenQuizEditor: () => void;
}

function adaptStudioGameToPhaoDatQuestions(game: any): PhaoDatQuestion[] {
  if (!game || typeof game !== "object") return [];
  const rawList =
    Array.isArray(game.customQuestions) && game.customQuestions.length > 0
      ? game.customQuestions
      : Array.isArray(game.questions) && game.questions.length > 0
      ? game.questions
      : [];

  if (rawList.length > 0) {
    return rawList
      .map((q: any, idx: number): PhaoDatQuestion | null => {
        const text = String(q.text || q.question || q.prompt || "").trim();
        const rawOpts: string[] = Array.isArray(q.options) && q.options.length >= 2
          ? q.options.map((o: any) => String(o ?? ""))
          : q.answer || q.correctAnswer
          ? [String(q.answer || q.correctAnswer), "Option B", "Option C", "Option D"]
          : [];
        if (!text && !q.image && !q.imageUrl) return null;
        if (rawOpts.length < 2) return null;

        let ansIdx = 0;
        if (typeof q.answerIndex === "number" && q.answerIndex >= 0 && q.answerIndex < rawOpts.length) {
          ansIdx = q.answerIndex;
        } else if (typeof q.correct === "number" && q.correct >= 0 && q.correct < rawOpts.length) {
          ansIdx = q.correct;
        } else if (typeof q.correctAnswer === "string") {
          const found = rawOpts.findIndex(
            (o) => o.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase()
          );
          if (found >= 0) ansIdx = found;
        }
        return {
          id: q.id || `${game.id || "g"}_${idx}`,
          text: text || "Choose the correct answer",
          image: q.image || q.imageUrl || undefined,
          options: rawOpts.slice(0, 4),
          answerIndex: ansIdx,
          category: q.category || game.topic || "General English",
          difficulty: q.difficulty || "Medium",
          points: typeof q.points === "number" ? q.points : 100,
        };
      })
      .filter((x: PhaoDatQuestion | null): x is PhaoDatQuestion => Boolean(x));
  }

  // Also support Flashcards sets from My Games!
  if (Array.isArray(game.cards) && game.cards.length >= 2) {
    const cards = game.cards;
    return cards.map((card: any, idx: number) => {
      const correctText = String(card.word || card.term || card.front || `Word ${idx + 1}`);
      const distractors = cards
        .filter((_: any, j: number) => j !== idx)
        .map((c: any) => String(c.word || c.term || c.front || ""))
        .filter(Boolean)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      while (distractors.length < 3) distractors.push(`Choice ${distractors.length + 2}`);
      const allOpts = [correctText, ...distractors].sort(() => Math.random() - 0.5);
      return {
        id: `fc_${game.id || "deck"}_${idx}`,
        text: String(card.definition || card.back || "What matches this picture?"),
        image: card.image || card.imageUrl || undefined,
        options: allOpts,
        answerIndex: Math.max(0, allOpts.indexOf(correctText)),
        category: game.topic || "Vocabulary",
        difficulty: "Medium",
        points: 100,
      };
    });
  }

  return [];
}

function mergeDeckEntries(entries: LoadedDeckEntry[]): PhaoDatQuestion[] {
  const merged: PhaoDatQuestion[] = [];
  entries.forEach((entry, eIdx) => {
    entry.questions.forEach((q, qIdx) => {
      merged.push({
        ...q,
        id: `${entry.id}_${eIdx}_${qIdx}`,
      });
    });
  });
  return merged;
}

const PhaoDatLogo3D: React.FC = () => (
  <div className="relative flex flex-col items-center select-none pointer-events-none">
    {/* Decorative sparkle rays */}
    <div className="relative px-7 sm:px-9 py-2.5 sm:py-3 rounded-full bg-gradient-to-b from-[#1e3a8a] via-[#172554] to-[#0c1a40] border-[3.5px] border-[#fde047] shadow-[0_10px_28px_rgba(12,45,87,0.52),inset_0_2px_6px_rgba(255,255,255,0.28)] flex items-center gap-2.5">
      <span className="text-xl sm:text-2xl drop-shadow">🧨</span>
      <span
        className="font-black text-2xl sm:text-4xl tracking-tight leading-none bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#f97316] bg-clip-text text-transparent"
        style={{
          filter: "drop-shadow(0 3px 0 #7c2d12)",
        }}
      >
        PHÁO ĐẤT
      </span>
      <span className="text-xl sm:text-2xl drop-shadow">✨</span>
    </div>
  </div>
);

function getCommunityTypeTitle(gameType?: string): string {
  const clean = String(gameType || "").toLowerCase().trim().replace(/[-_ ]+/g, "");
  if (clean === "flashcardsmatch") return "Flashcard";
  if (clean === "mysterybox") return "Mystery Box";
  if (clean === "bubblepop") return "Bubble Pop";
  if (clean === "pushwars") return "Push Wars";
  if (clean === "sumo" || clean === "sumotags" || clean === "hamstercombat") return "Hamster Combat";
  if (clean === "sharkattack") return "Shark Attack";
  if (clean === "phaodat") return "Pháo Đất";
  if (clean === "nemcon") return "Ném Còn";
  if (clean === "treasurego" || clean === "treasureverse") return "Treasure Go";
  if (clean === "familyfeud") return "Family Feud";
  if (clean === "yoga" || clean === "yogaquiz") return "Yoga Quiz";
  if (clean === "rollercoasterquiz") return "Roller Coaster";
  if (clean === "hamsterpaintball") return "Paintball";
  if (clean === "listenup") return "Listen Up";
  if (clean === "tictactoe") return "Tic Tac Toe";
  return "Custom Game";
}

interface GlossySliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  bubbleLabel: string;
  onChange: (val: number) => void;
  ariaLabel: string;
  disabled?: boolean;
}

const GlossyOrangeSlider: React.FC<GlossySliderProps> = ({
  value,
  min,
  max,
  step = 1,
  bubbleLabel,
  onChange,
  ariaLabel,
  disabled = false,
}) => {
  const pct = disabled
    ? 0
    : max > min
    ? Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))
    : 100;

  return (
    <div
      className={`relative flex-1 pt-6 pb-1.5 select-none ${
        disabled ? "opacity-55" : ""
      }`}
    >
      {/* Floating Navy Value Bubble */}
      <div
        className="absolute top-0 -translate-x-1/2 pointer-events-none transition-all duration-100"
        style={{ left: `${pct}%` }}
      >
        <div className="relative px-2.5 py-0.5 rounded-lg bg-[#0f295c] text-white font-black text-xs shadow-md whitespace-nowrap tabular-nums">
          {bubbleLabel}
          <span className="absolute left-1/2 -bottom-1 -translate-x-1/2 w-2 h-2 bg-[#0f295c] rotate-45" />
        </div>
      </div>

      {/* Track */}
      <div className="relative h-3 rounded-full bg-[#bae6fd] border border-sky-300/90 shadow-inner">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#fbbf24] via-[#f97316] to-[#ea580c]"
          style={{ width: `${pct}%` }}
        />

        {/* Glossy 3D Orange Knob */}
        <div
          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-gradient-to-b from-[#fb923c] via-[#ea580c] to-[#9a3412] border-[2.5px] border-[#431407] shadow-[0_3px_8px_rgba(124,45,18,0.45),inset_0_2px_4px_rgba(255,255,255,0.65)] pointer-events-none transition-all duration-75"
          style={{ left: `${pct}%` }}
        >
          <span className="block w-2.5 h-1.5 rounded-full bg-white/55 ml-1.5 mt-1" />
        </div>

        {/* Native accessible range input overlay */}
        <input
          type="range"
          min={min}
          max={Math.max(min, max)}
          step={step}
          value={Math.min(Math.max(min, max), Math.max(min, value))}
          disabled={disabled}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={ariaLabel}
          className={`absolute inset-0 -top-2 h-8 w-full opacity-0 z-10 ${
            disabled ? "cursor-not-allowed" : "cursor-pointer"
          }`}
        />
      </div>
    </div>
  );
};

export const PhaoDatTreasureLobby: React.FC<PhaoDatTreasureLobbyProps> = ({
  user,
  activeDeckTitle,
  questions,
  hasCustomSelection,
  questionOrder,
  onChangeQuestionOrder,
  onChangeQuestionsDeck,
  numPlayers,
  onChangeNumPlayers,
  selectedQuestionLimit,
  onChangeQuestionLimit,
  gameTimeMinutes,
  onChangeGameTimeMinutes,
  playerNames,
  onChangePlayerName,
  teamAvatars,
  onChangeTeamAvatar,
  onRandomizeTeamAvatars,
  onStartGame,
  onBack,
  onOpenGameSwitcher,
  onOpenQuizEditor,
}) => {
  const [step, setStep] = useState<"setup" | "characters">("setup");
  const [activeTeamSlot, setActiveTeamSlot] = useState<number>(0);
  const [launchStatus, setLaunchStatus] = useState<"idle" | "loading" | "success">("idle");
  const [chooseQuestionsWarning, setChooseQuestionsWarning] = useState(false);

  // Select Questions Modal state (My Games & Community Library)
  const [showGamesPickerModal, setShowGamesPickerModal] = useState(false);
  const [loadingStudioGames, setLoadingStudioGames] = useState(false);
  const [availableStudioGames, setAvailableStudioGames] = useState<any[]>([]);
  const [studioFolders, setStudioFolders] = useState<UnifiedFolderItem[]>([]);
  const [gamesPickerFilter, setGamesPickerFilter] = useState<"mine" | "community">("mine");
  const [gamesPickerSearch, setGamesPickerSearch] = useState("");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [loadedDeckEntries, setLoadedDeckEntries] = useState<LoadedDeckEntry[]>([]);
  const [pickerOrigin, setPickerOrigin] = useState({ x: 0, y: 0 });
  const userManuallySwitchedTabRef = useRef(false);

  // Preview Questions Modal state
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewSearch, setPreviewSearch] = useState("");
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const hasQuestionsSelected = questions.length > 0;

  useEffect(() => {
    if (hasQuestionsSelected) {
      setChooseQuestionsWarning(false);
    }
  }, [hasQuestionsSelected]);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  useEffect(() => {
    if (activeTeamSlot >= numPlayers) {
      setActiveTeamSlot(Math.max(0, numPlayers - 1));
    }
  }, [numPlayers, activeTeamSlot]);

  const loadStudioGamesForPicker = useCallback(async () => {
    setLoadingStudioGames(true);
    try {
      const localGames = getAllLocalUserGames(user) || [];
      const cachedCommunity = mergePublicGames([], user) || [];
      const mergedMap = new Map<string, any>();

      const addIfPlayable = (g: any, isMineFallback = false) => {
        if (!g || typeof g !== "object") return;
        const adapted = adaptStudioGameToPhaoDatQuestions(g);
        if (adapted.length === 0) return;
        const id = String(g.id || `${g.topic || g.title || g.name || "game"}_${mergedMap.size}`);
        const prev = mergedMap.get(id) || {};
        const owned =
          Boolean(prev.__isMine) ||
          isMineFallback ||
          isGameOwnedByUser(g, user);
        const isPub =
          Boolean(prev.__isCommunity) ||
          g.isPublic === true ||
          g.isPublic === "true" ||
          String(g.isPublic || "").toLowerCase() === "true";

        mergedMap.set(id, {
          ...prev,
          ...g,
          id,
          __adaptedCount: adapted.length,
          __isMine: owned,
          __isCommunity: isPub,
        });
      };

      // 1. Local My Games + cached Community games
      localGames.forEach((g) => addIfPlayable(g, true));
      cachedCommunity.forEach((g) => addIfPlayable({ ...g, isPublic: true }, false));

      // 2. Firestore My Games (if signed in)
      if (user?.uid && !user.isAnonymous) {
        try {
          const snap = await getDocs(
            query(
              collection(db, "mysteryBoxGames"),
              where("userId", "==", user.uid),
              limit(80)
            )
          );
          snap.forEach((d) => addIfPlayable({ id: d.id, ...d.data() }, true));
        } catch {}
      }

      // 3. Firestore Public Community Games
      try {
        const pubSnap = await getDocs(
          query(
            collection(db, "mysteryBoxGames"),
            where("isPublic", "==", true),
            limit(220)
          )
        );
        pubSnap.forEach((d) => addIfPlayable({ id: d.id, ...d.data(), isPublic: true }, false));
      } catch {}

      // 4. Server platform cache (includes authoritative play counts & public games)
      try {
        const res = await fetch("/api/platform-cache");
        if (res.ok) {
          const data = await res.json();
          const playCounts: Record<string, number> = data?.gamePlayCounts || {};
          const serverGames = Array.isArray(data?.games)
            ? data.games
            : Array.isArray(data?.publicGames)
            ? data.publicGames
            : [];
          serverGames.forEach((g: any) => {
            const cnt = Math.max(Number(g?.playCount) || 0, playCounts[String(g?.id)] || 0);
            addIfPlayable(cnt > 0 ? { ...g, playCount: cnt } : g, false);
          });
          if (Array.isArray(data?.userGames)) {
            data.userGames.forEach((g: any) => {
              const cnt = Math.max(Number(g?.playCount) || 0, playCounts[String(g?.id)] || 0);
              addIfPlayable(cnt > 0 ? { ...g, playCount: cnt } : g, false);
            });
          }
          // Merge playCounts onto already-collected games
          if (Object.keys(playCounts).length > 0) {
            mergedMap.forEach((g, id) => {
              const cnt = Math.max(Number(g.playCount) || 0, playCounts[id] || 0);
              if (cnt > (Number(g.playCount) || 0)) {
                mergedMap.set(id, { ...g, playCount: cnt });
              }
            });
          }
        }
      } catch {}

      const list = Array.from(mergedMap.values()).sort((a, b) => {
        const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime() || 0;
        const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime() || 0;
        return bTime - aTime;
      });
      setAvailableStudioGames(list);

      // Show My Games first if user has created games, otherwise Community first!
      const userHasOwnGames = list.some((g) => Boolean(g.__isMine));
      if (!userManuallySwitchedTabRef.current) {
        setGamesPickerFilter(userHasOwnGames ? "mine" : "community");
      }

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
    } finally {
      setLoadingStudioGames(false);
    }
  }, [user]);

  const openGamesPicker = (e?: React.MouseEvent<HTMLElement>) => {
    if (e && typeof window !== "undefined") {
      const rect = e.currentTarget.getBoundingClientRect();
      setPickerOrigin({
        x: rect.left + rect.width / 2 - window.innerWidth / 2,
        y: rect.top + rect.height / 2 - window.innerHeight / 2,
      });
    }
    userManuallySwitchedTabRef.current = false;
    setShowGamesPickerModal(true);
    void loadStudioGamesForPicker();
  };

  const applyDeckEntries = useCallback(
    (nextEntries: LoadedDeckEntry[]) => {
      setLoadedDeckEntries(nextEntries);
      if (nextEntries.length === 0) {
        onChangeQuestionsDeck([], "", false);
        onChangeQuestionLimit(0);
        return;
      }
      const merged = mergeDeckEntries(nextEntries);
      const title =
        nextEntries.length === 1
          ? nextEntries[0].title
          : `${nextEntries[0].title} + ${nextEntries.length - 1} more`;
      onChangeQuestionsDeck(merged, title, true);
      onChangeQuestionLimit(merged.length);
    },
    [onChangeQuestionsDeck, onChangeQuestionLimit]
  );

  const handleToggleStudioGame = (game: any) => {
    const gameId = String(game.id);
    const title = String(game.topic || game.title || game.name || "Saved Game").trim();
    const exists = loadedDeckEntries.some((entry) => entry.id === gameId);

    if (exists) {
      const next = loadedDeckEntries.filter((entry) => entry.id !== gameId);
      applyDeckEntries(next);
      showToast(`Removed "${title}".`);
      return;
    }

    const adapted = adaptStudioGameToPhaoDatQuestions(game);
    if (adapted.length === 0) {
      showToast("No playable questions found in this game.");
      return;
    }

    const next: LoadedDeckEntry[] = [
      ...loadedDeckEntries,
      { id: gameId, title, questions: adapted, rawGame: game },
    ];
    applyDeckEntries(next);
    phaoDatSfx.playSelect();
    showToast(`Loaded "${title}" (${adapted.length} questions)`);
  };

  const handleRemoveDeckEntry = (entryId: string) => {
    applyDeckEntries(loadedDeckEntries.filter((e) => e.id !== entryId));
  };

  const handleClearLoadedGames = () => {
    applyDeckEntries([]);
    showToast("Cleared selection.");
  };

  // Folder helper matching HamScanSetupLobby
  const doesGameBelongToFolder = useCallback(
    (g: any, folder: UnifiedFolderItem) => {
      const gf = g?.folderId ? String(g.folderId).trim() : "";
      const gName = g?.folderName ? String(g.folderName).trim().toLowerCase() : "";
      if (!gf && !gName) return false;
      return (
        gf === folder.id ||
        gf.toLowerCase() === folder.name.toLowerCase() ||
        gName === folder.name.toLowerCase()
      );
    },
    []
  );

  const maxQuestionSlider = hasQuestionsSelected ? Math.max(1, questions.length) : 0;
  const clampedQuestionLimit = hasQuestionsSelected
    ? Math.min(maxQuestionSlider, Math.max(1, selectedQuestionLimit || maxQuestionSlider))
    : 0;
  const perTeamCount = hasQuestionsSelected
    ? Math.max(1, Math.round(clampedQuestionLimit / Math.max(1, numPlayers)))
    : 0;

  const triggerPlayMorph = () => {
    if (launchStatus !== "idle") return;
    setLaunchStatus("loading");
    phaoDatSfx.playSelect();
    window.setTimeout(() => {
      setLaunchStatus("success");
      window.setTimeout(() => {
        setLaunchStatus("idle");
        onStartGame();
      }, 220);
    }, 150);
  };

  const filteredPreviewQuestions = useMemo(() => {
    const term = previewSearch.trim().toLowerCase();
    if (!term) return questions;
    return questions.filter(
      (q) =>
        q.text.toLowerCase().includes(term) ||
        q.options.some((o) => o.toLowerCase().includes(term))
    );
  }, [questions, previewSearch]);

  const hasUserCreatedGames = useMemo(
    () => availableStudioGames.some((g) => Boolean(g.__isMine)),
    [availableStudioGames]
  );

  const orderedPickerTabs = useMemo(
    () =>
      hasUserCreatedGames
        ? ([
            { id: "mine", label: "My Games" },
            { id: "community", label: "Community" },
          ] as const)
        : ([
            { id: "community", label: "Community" },
            { id: "mine", label: "My Games" },
          ] as const),
    [hasUserCreatedGames]
  );

  // Modal filtered list
  const tabFilteredGames = useMemo(() => {
    return availableStudioGames.filter((g) => {
      if (gamesPickerFilter === "mine") return Boolean(g.__isMine);
      return Boolean(g.__isCommunity) || !g.__isMine;
    });
  }, [availableStudioGames, gamesPickerFilter]);

  const activeFolderObj = useMemo(
    () => (activeFolderId ? studioFolders.find((f) => f.id === activeFolderId) || null : null),
    [activeFolderId, studioFolders]
  );

  const showFoldersView = gamesPickerFilter !== "community" && !gamesPickerSearch.trim();

  const breadcrumbs = useMemo(() => {
    const list: UnifiedFolderItem[] = [];
    const seen = new Set<string>();
    let curr: UnifiedFolderItem | null = activeFolderObj;
    while (curr && !seen.has(curr.id)) {
      seen.add(curr.id);
      list.unshift(curr);
      curr = curr.parentId
        ? studioFolders.find((f) => f.id === curr!.parentId) || null
        : null;
    }
    return list;
  }, [activeFolderObj, studioFolders]);

  const currentLevelFolders = useMemo(() => {
    if (!showFoldersView) return [];
    return studioFolders
      .filter((f) => (f.parentId || null) === (activeFolderObj?.id || null))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [showFoldersView, studioFolders, activeFolderObj]);

  const visibleGames = useMemo(() => {
    const qTerm = gamesPickerSearch.trim().toLowerCase();
    let list = tabFilteredGames;
    if (qTerm) {
      list = tabFilteredGames.filter((g) => {
        const hay = `${g.topic || ""} ${g.title || ""} ${g.name || ""} ${g.className || g.classLevel || ""} ${g.creatorName || ""}`.toLowerCase();
        return hay.includes(qTerm);
      });
    } else if (showFoldersView) {
      if (activeFolderObj) {
        list = tabFilteredGames.filter((g) => doesGameBelongToFolder(g, activeFolderObj));
      } else {
        list = tabFilteredGames.filter((g) => {
          const gf = g?.folderId ? String(g.folderId).trim() : "";
          if (!gf) return true;
          const inRealFolder = studioFolders.some((f) => doesGameBelongToFolder(g, f));
          return !inRealFolder;
        });
      }
    }

    if (gamesPickerFilter === "community") {
      return [...list].sort((a, b) => {
        const mediaA = extractGamePreviewMedia(a);
        const mediaB = extractGamePreviewMedia(b);
        const rankA = mediaA.isGif ? 2 : mediaA.hasMedia ? 1 : 0;
        const rankB = mediaB.isGif ? 2 : mediaB.hasMedia ? 1 : 0;
        if (rankA !== rankB) return rankB - rankA;
        const playsA = getGamePlayCount(a);
        const playsB = getGamePlayCount(b);
        if (playsA !== playsB) return playsB - playsA;
        const timeA = new Date(a.publishedAt || a.updatedAt || a.createdAt || 0).getTime() || 0;
        const timeB = new Date(b.publishedAt || b.updatedAt || b.createdAt || 0).getTime() || 0;
        return timeB - timeA;
      });
    }

    return list;
  }, [
    gamesPickerSearch,
    tabFilteredGames,
    showFoldersView,
    activeFolderObj,
    studioFolders,
    doesGameBelongToFolder,
    gamesPickerFilter,
  ]);

  // Preload all 6 Pháo Đất character cutouts immediately on Step 1 so Step 2 character cards appear instantly!
  useEffect(() => {
    if (typeof window === "undefined") return;
    PHAO_DAT_CHARACTERS.forEach((c) => {
      const img = new window.Image();
      img.decoding = "async";
      img.src = c.avatarImg;
    });
  }, []);

  const handleCharImgError = (e: React.SyntheticEvent<HTMLImageElement>, baseSrc: string) => {
    if (!baseSrc || baseSrc.startsWith("data:")) return;
    const img = e.currentTarget;
    const retries = Number(img.dataset.retries || "0");
    if (retries >= 3) return;
    img.dataset.retries = String(retries + 1);
    const delayMs = 350 * (retries + 1);
    window.setTimeout(() => {
      const sep = baseSrc.includes("?") ? "&" : "?";
      img.src = `${baseSrc}${sep}retry=${retries + 1}&t=${Date.now()}`;
    }, delayMs);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="phao-dat-lobby-container"
        className="w-full min-h-screen flex-1 flex flex-col items-center justify-between py-3 sm:py-4 px-3 sm:px-6 bg-cover bg-center bg-no-repeat select-none relative overflow-x-hidden"
        style={{ backgroundImage: `url(${phaoDatLobbyBg})` }}
      >
        {/* Subtle scrim so controls stay crisp over sunlit village festival */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-950/20 via-transparent to-amber-950/25" />

        {/* Floating Top Controls Bar (TreasureGo style) */}
        <div className="relative z-30 w-full max-w-[1260px] flex items-center justify-between gap-2">
          <MagneticButton
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.22)] border-2 border-white flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
            <span>Back</span>
          </MagneticButton>

          <div className="flex items-center gap-2 shrink-0">
            <MagneticButton
              type="button"
              onClick={onOpenGameSwitcher}
              className="px-3.5 sm:px-4 py-2 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:brightness-105 text-[#0c2d57] font-black text-xs sm:text-sm border-2 border-white shadow-[0_6px_18px_rgba(180,83,9,0.3)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Switch Game</span>
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={(e) => {
                if (!hasQuestionsSelected) {
                  openGamesPicker(e);
                  return;
                }
                setShowPreviewModal(true);
              }}
              className="px-4 py-2 rounded-full bg-gradient-to-b from-[#1e3a8a] to-[#0f1f4b] hover:brightness-110 text-white font-black text-xs sm:text-sm shadow-[0_6px_18px_rgba(12,45,87,0.35)] border-2 border-sky-200/90 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4 text-[#fde047] shrink-0" />
              <span>
                <RollingNumber value={questions.length} /> Questions
              </span>
            </MagneticButton>

            <FullscreenButton
              targetId="phao-dat-lobby-container"
              className="!p-2 !rounded-full !bg-white/95 hover:!bg-white !text-[#0f295c] !border-2 !border-white !shadow-[0_6px_18px_rgba(12,45,87,0.22)]"
            />
          </div>
        </div>

        {/* Center Stage: Overlapping 3D PHÁO ĐẤT Emblem + Frosted Sky-Blue Glass Panel */}
        <div
          className={`relative z-20 w-full mx-auto my-auto pt-2 pb-2 flex flex-col items-center transition-all duration-300 ${
            step === "characters"
              ? "max-w-[980px] xl:max-w-[1060px]"
              : "max-w-[740px] xl:max-w-[780px]"
          }`}
        >
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SPRING}
            className="relative z-30 -mb-6 sm:-mb-7"
          >
            <PhaoDatLogo3D />
          </motion.div>

          <AnimatePresence>
            {statusToast && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.95 }}
                transition={LISTENUP_SNAPPY}
                className="relative z-30 mb-2 px-4 py-1 rounded-full bg-[#0c2d57] text-[#fde047] font-extrabold text-xs sm:text-sm border-2 border-white shadow-lg"
              >
                {statusToast}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Frosted Sky-Blue TreasureGo Glass Panel */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LISTENUP_SOFT}
            className="w-full rounded-[32px] border-[3px] border-white/95 ring-4 ring-sky-300/80 shadow-[0_24px_64px_rgba(12,45,87,0.42),inset_0_2px_12px_rgba(255,255,255,0.88)] bg-gradient-to-b from-[#6ec6ff]/92 via-[#dff3ff]/94 to-[#b6e3ff]/95 backdrop-blur-md px-4 sm:px-6 pt-9 sm:pt-11 pb-5"
          >
            <AnimatePresence mode="wait">
              {step === "setup" ? (
                <motion.div
                  key="step-setup"
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -18 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {/* 1. NOTICEABLE SELECT QUESTIONS BANNER (No CHOOSE QUESTIONS label, no icon) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-end gap-1.5 px-0.5">
                      <SquashToggleButton
                        active={questionOrder === "random"}
                        onClick={() =>
                          onChangeQuestionOrder(
                            questionOrder === "random" ? "ordered" : "random"
                          )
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
                        onClick={(e) => {
                          if (!hasQuestionsSelected) {
                            openGamesPicker(e);
                            return;
                          }
                          setShowPreviewModal(true);
                        }}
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

                    <motion.div
                      animate={
                        chooseQuestionsWarning
                          ? { x: [0, -8, 8, -6, 6, 0] }
                          : { x: 0 }
                      }
                      transition={{ duration: 0.4 }}
                    >
                      <VelocityTiltCard
                        active={hasQuestionsSelected}
                        onClick={openGamesPicker}
                        className={`w-full px-5 sm:px-6 py-4 sm:py-5 rounded-[22px] border-[3px] text-left transition-all cursor-pointer flex flex-col gap-2.5 ${
                          hasQuestionsSelected
                            ? "bg-gradient-to-r from-[#2563eb] via-[#1d4ed8] to-[#1e40af] text-white border-[#fde047] shadow-[0_10px_28px_rgba(29,78,216,0.42),inset_0_2px_6px_rgba(255,255,255,0.28)]"
                            : chooseQuestionsWarning
                            ? "bg-gradient-to-r from-[#ef4444] via-[#f97316] to-[#f59e0b] text-white border-[#fef08a] ring-4 ring-rose-400/70 shadow-[0_12px_30px_rgba(239,68,68,0.48)]"
                            : "bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#f59e0b] hover:brightness-105 text-white border-white shadow-[0_12px_28px_rgba(234,88,12,0.42),inset_0_2px_8px_rgba(255,255,255,0.42)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 w-full">
                          <div className="min-w-0">
                            <div className="font-black text-lg sm:text-xl leading-tight tracking-tight truncate drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]">
                              {hasQuestionsSelected
                                ? activeDeckTitle || "Selected Questions"
                                : "Select Questions"}
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-white/90 truncate mt-0.5">
                              {hasQuestionsSelected
                                ? `${questions.length} ${
                                    questions.length === 1 ? "question" : "questions"
                                  } ready${
                                    loadedDeckEntries.length > 1
                                      ? ` · ${loadedDeckEntries.length} games merged`
                                      : ""
                                  }`
                                : chooseQuestionsWarning
                                ? "Choose questions to continue"
                                : "Tap to pick from My Games or Community"}
                            </div>
                          </div>
                          <span
                            className={`px-4 sm:px-5 py-2 rounded-xl text-sm font-black whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 shadow-sm ${
                              hasQuestionsSelected
                                ? "bg-white/20 hover:bg-white/30 text-white border border-white/35"
                                : "bg-white text-[#c2410c] border-b-[3px] border-amber-200"
                            }`}
                          >
                            <span>{hasQuestionsSelected ? "Change" : "Browse"}</span>
                            <ArrowRight className="w-4 h-4 stroke-[3]" />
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
                    </motion.div>
                  </div>

                  {/* 2. GLOSSY SLIDERS PANEL (TEAMS 1-10, QUESTIONS dynamic max + Edit, GAME TIME) */}
                  <div className="rounded-[24px] bg-white/90 border-2 border-white shadow-[inset_0_2px_10px_rgba(14,165,233,0.12)] px-4 sm:px-6 py-4 space-y-3">
                    {/* TEAMS Slider (1 to 10) */}
                    <div className="flex items-center gap-3 sm:gap-5">
                      <div className="w-[122px] sm:w-[144px] flex items-center gap-2.5 shrink-0">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white shadow-sm flex items-center justify-center shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                        <span className="font-black text-xs sm:text-sm tracking-wide text-[#0f295c] uppercase">
                          TEAMS
                        </span>
                      </div>

                      <GlossyOrangeSlider
                        value={numPlayers}
                        min={1}
                        max={10}
                        bubbleLabel={String(numPlayers)}
                        onChange={(v) => {
                          onChangeNumPlayers(v);
                          phaoDatSfx.playSelect();
                        }}
                        ariaLabel="Number of teams"
                      />
                    </div>

                    {/* QUESTIONS Slider (Dynamic 1..questions.length, maxed on selection) + Edit button */}
                    <div className="flex items-center gap-3 sm:gap-5">
                      <div className="w-[122px] sm:w-[144px] flex items-center gap-2.5 shrink-0">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white shadow-sm flex items-center justify-center shrink-0">
                          <HelpCircle className="w-4 h-4" />
                        </div>
                        <div className="leading-tight">
                          <div className="font-black text-xs sm:text-sm tracking-wide text-[#0f295c] uppercase">
                            QUESTIONS
                          </div>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-sky-100 text-[#0369a1] font-extrabold text-[10px] tabular-nums">
                            {hasQuestionsSelected ? `${perTeamCount} each` : "None selected"}
                          </span>
                        </div>
                      </div>

                      <GlossyOrangeSlider
                        value={clampedQuestionLimit}
                        min={hasQuestionsSelected ? 1 : 0}
                        max={Math.max(1, maxQuestionSlider)}
                        disabled={!hasQuestionsSelected}
                        bubbleLabel={hasQuestionsSelected ? String(clampedQuestionLimit) : "0"}
                        onChange={(v) => onChangeQuestionLimit(v)}
                        ariaLabel="Number of questions"
                      />

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.94 }}
                        onClick={onOpenQuizEditor}
                        className="shrink-0 px-3.5 py-2 rounded-xl bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] hover:brightness-105 text-white font-black text-xs sm:text-sm border-b-[3px] border-[#0c4a6e] shadow-md inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </motion.button>
                    </div>
                  </div>

                  {/* 3. PRIMARY CTA: NEXT -> CHOOSE TEAM CHARACTERS (Blocked if no questions selected) */}
                  <div className="flex flex-col items-center justify-center gap-2 pt-1">
                    {chooseQuestionsWarning && !hasQuestionsSelected && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-rose-600 text-white font-black text-xs sm:text-sm shadow-md border-2 border-white"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Choose questions</span>
                      </motion.div>
                    )}

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        if (!hasQuestionsSelected) {
                          phaoDatSfx.playWrong();
                          setChooseQuestionsWarning(true);
                          showToast("Choose questions");
                          return;
                        }
                        phaoDatSfx.playSelect();
                        setActiveTeamSlot(0);
                        setStep("characters");
                      }}
                      className={`min-w-[220px] sm:min-w-[250px] px-8 py-3 rounded-full font-black text-base sm:text-lg border-[3px] inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                        hasQuestionsSelected
                          ? "bg-gradient-to-b from-[#3b82f6] via-[#1d4ed8] to-[#1e40af] text-white border-[#fde047] shadow-[0_10px_28px_rgba(29,78,216,0.45),inset_0_2px_4px_rgba(255,255,255,0.4)]"
                          : "bg-gradient-to-b from-slate-400 to-slate-500 text-white/95 border-white/80 shadow-md"
                      }`}
                    >
                      <ArrowRight className="w-5 h-5 stroke-[3]" />
                      <span>Next</span>
                    </motion.button>
                  </div>
                </motion.div>
              ) : (
                /* ================= STEP 2: BIGGER TEAM CHARACTER SELECTION ================= */
                <motion.div
                  key="step-characters"
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 18 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4 sm:space-y-5"
                >
                  {/* Step 2 Header */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        phaoDatSfx.playSelect();
                        setStep("setup");
                      }}
                      className="px-4 sm:px-5 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-sm border-2 border-sky-200 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
                      <span>Setup</span>
                    </button>

                    <h2 className="font-black text-lg sm:text-2xl uppercase tracking-wider text-[#0c2d57] text-center">
                      Choose Team Characters
                    </h2>

                    <button
                      type="button"
                      onClick={onRandomizeTeamAvatars}
                      className="px-4 sm:px-5 py-2 rounded-full bg-white/95 hover:bg-white text-[#0f295c] font-black text-sm border-2 border-sky-200 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Dices className="w-4 h-4 text-orange-500" />
                      <span>Random</span>
                    </button>
                  </div>

                  {/* Bigger Team Selector Cards + Editable Names (1 to 10 teams) */}
                  <div
                    className={`grid gap-2.5 sm:gap-3 ${
                      numPlayers === 1
                        ? "grid-cols-1 max-w-sm mx-auto"
                        : numPlayers === 2
                        ? "grid-cols-2"
                        : numPlayers === 3
                        ? "grid-cols-3"
                        : numPlayers === 4
                        ? "grid-cols-2 sm:grid-cols-4"
                        : numPlayers <= 6
                        ? "grid-cols-2 sm:grid-cols-3"
                        : "grid-cols-2 sm:grid-cols-5"
                    }`}
                  >
                    {Array.from({ length: numPlayers }, (_, idx) => {
                      const char = getPhaoDatCharacter(teamAvatars[idx] || ((idx % 6) + 1));
                      const isActive = activeTeamSlot === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            setActiveTeamSlot(idx);
                            phaoDatSfx.playSelect();
                          }}
                          className={`rounded-2xl p-2.5 sm:p-3.5 border-[3px] transition-all cursor-pointer flex items-center gap-3 ${
                            isActive
                              ? "bg-[#0f295c] text-white border-[#fde047] shadow-[0_8px_22px_rgba(15,41,92,0.4)] scale-[1.02]"
                              : "bg-white/92 text-[#0c2d57] border-white hover:border-sky-300 shadow-sm"
                          }`}
                        >
                          <div
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-end justify-center shrink-0 overflow-hidden border-2 border-white/80 shadow-inner"
                            style={{ backgroundColor: `${char.color}28` }}
                          >
                            <img
                              src={char.avatarImg}
                              alt={char.name}
                              decoding="async"
                              fetchPriority="high"
                              onError={(e) => handleCharImgError(e, char.avatarImg)}
                              className="h-11 sm:h-13 w-auto object-contain"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-xs font-black uppercase tracking-wider ${
                                isActive ? "text-amber-300" : "text-sky-600"
                              }`}
                            >
                              Team {idx + 1}
                            </div>
                            <input
                              type="text"
                              value={playerNames[idx] || `Team ${idx + 1}`}
                              onChange={(e) => onChangePlayerName(idx, e.target.value)}
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveTeamSlot(idx);
                              }}
                              maxLength={18}
                              aria-label={`Team ${idx + 1} name`}
                              className={`w-full text-sm sm:text-base font-black bg-transparent focus:outline-none truncate mt-0.5 ${
                                isActive
                                  ? "text-white placeholder-sky-200"
                                  : "text-[#0f295c]"
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* BIGGER 6 Authentic Pháo Đất Characters Grid */}
                  <div className="rounded-[26px] bg-white/90 border-2 border-white p-3.5 sm:p-5 shadow-inner">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 sm:gap-4">
                      {PHAO_DAT_CHARACTERS.map((char) => {
                        const isPickedByActive =
                          (teamAvatars[activeTeamSlot] || ((activeTeamSlot % 6) + 1)) === char.id;
                        const ownerIndices = Array.from({ length: numPlayers }, (_, i) => i).filter(
                          (i) => (teamAvatars[i] || ((i % 6) + 1)) === char.id
                        );

                        return (
                          <motion.button
                            key={char.id}
                            type="button"
                            whileHover={{ y: -4, scale: 1.04 }}
                            whileTap={{ scale: 0.96 }}
                            onClick={() => {
                              onChangeTeamAvatar(activeTeamSlot, char.id);
                              if (activeTeamSlot < numPlayers - 1) {
                                setActiveTeamSlot((prev) => prev + 1);
                              }
                            }}
                            className={`relative rounded-[22px] p-3 sm:p-3.5 border-[3px] flex flex-col items-center transition-all cursor-pointer ${
                              isPickedByActive
                                ? "bg-gradient-to-b from-amber-100 to-orange-100 border-[#f97316] ring-3 ring-[#fde047] shadow-lg"
                                : ownerIndices.length > 0
                                ? "bg-sky-50 border-sky-400 shadow-sm"
                                : "bg-white hover:bg-sky-50/80 border-sky-100 hover:border-sky-300"
                            }`}
                          >
                            {ownerIndices.length > 0 && (
                              <span
                                className="absolute -top-2.5 right-1.5 px-2 py-0.5 rounded-full text-[11px] font-black text-white shadow-md max-w-[92%] truncate border border-white"
                                style={{ backgroundColor: char.color }}
                              >
                                {ownerIndices.map((i) => `T${i + 1}`).join("·")}
                              </span>
                            )}
                            <div className="h-32 sm:h-40 md:h-44 flex items-end justify-center">
                              <img
                                src={char.avatarImg}
                                alt={char.name}
                                decoding="async"
                                fetchPriority="high"
                                onError={(e) => handleCharImgError(e, char.avatarImg)}
                                className="h-full w-auto object-contain drop-shadow-[0_8px_12px_rgba(15,23,42,0.24)]"
                              />
                            </div>
                            <span className="mt-2 font-black text-sm sm:text-base text-[#0f295c] truncate max-w-full">
                              {char.name}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* BIGGER PLAY CTA */}
                  <div className="flex items-center justify-center pt-1">
                    <MorphActionButton
                      status={launchStatus}
                      loadingLabel="Starting..."
                      successLabel="Ready!"
                      onClick={triggerPlayMorph}
                      idleContent={
                        <>
                          <Play className="w-5 h-5 fill-current" />
                          <span>Play Pháo Đất!</span>
                        </>
                      }
                      className="min-w-[235px] sm:min-w-[270px] px-8 py-3 rounded-full bg-gradient-to-b from-[#22c55e] via-[#16a34a] to-[#15803d] text-white font-black text-base sm:text-lg border-[3px] border-[#fde047] shadow-[0_10px_28px_rgba(21,128,61,0.45),inset_0_2px_4px_rgba(255,255,255,0.4)] cursor-pointer"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        <div className="h-1" />

        {/* ================= SELECT QUESTIONS MODAL (LARGE + COMMUNITY STYLE) ================= */}
        <AnimatePresence>
          {showGamesPickerModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 bg-[#0c2d57]/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3"
              onClick={() => setShowGamesPickerModal(false)}
            >
              <motion.div
                initial={{
                  opacity: 0,
                  scale: 0.72,
                  x: pickerOrigin.x * 0.35,
                  y: pickerOrigin.y * 0.35,
                }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, scale: 0.78 }}
                transition={LISTENUP_SPRING}
                className="w-[96vw] max-w-[1460px] h-[93vh] sm:h-[94vh] rounded-[28px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="px-6 sm:px-8 py-4 sm:py-5 bg-gradient-to-r from-[#0284c7] to-[#1d4ed8] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Library className="w-6 h-6 text-[#fde047]" />
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                      Select Questions
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGamesPickerModal(false)}
                    className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                    aria-label="Close select questions modal"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                {/* Filter Tabs (Auto-ordered: My Games first if user has games, Community first otherwise) + Search */}
                <div className="px-6 sm:px-8 py-3.5 bg-sky-50 border-b border-sky-200 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-sky-200">
                    {orderedPickerTabs.map((tab) => {
                      const active = gamesPickerFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            userManuallySwitchedTabRef.current = true;
                            setGamesPickerFilter(tab.id);
                            if (tab.id === "community") setActiveFolderId(null);
                          }}
                          className={`relative px-4 py-2 rounded-xl text-sm font-black transition-colors cursor-pointer whitespace-nowrap ${
                            active ? "text-white" : "text-[#0c2d57] hover:text-sky-700"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="phaodat-picker-tab"
                              transition={LISTENUP_SPRING}
                              className="absolute inset-0 rounded-xl bg-[#0284c7] shadow-xs"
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
                    placeholder={
                      gamesPickerFilter === "community"
                        ? "Search community games..."
                        : "Search my games..."
                    }
                  />
                </div>

                {/* Folder Breadcrumb Bar */}
                {activeFolderObj && showFoldersView && (
                  <div className="px-6 sm:px-8 py-3 bg-white border-b border-sky-200 flex items-center gap-2.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(activeFolderObj.parentId || null)}
                      className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0c2d57] text-sm font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-500 min-w-0">
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(null)}
                        className="hover:text-[#0284c7] cursor-pointer shrink-0"
                      >
                        My Games
                      </button>
                      {breadcrumbs.map((crumb) => (
                        <React.Fragment key={crumb.id}>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          <button
                            type="button"
                            onClick={() => setActiveFolderId(crumb.id)}
                            className={`truncate max-w-[180px] cursor-pointer ${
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

                {/* Selected Games Strip */}
                {loadedDeckEntries.length > 0 && (
                  <div className="px-6 sm:px-8 py-3.5 bg-[#0c2d57]/5 border-b border-sky-200 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-3 font-black text-[#0c2d57]">
                      <span className="text-sm sm:text-base tabular-nums">
                        Selected ({loadedDeckEntries.length} ·{" "}
                        <RollingNumber value={questions.length} /> Q)
                      </span>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleClearLoadedGames}
                          className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 active:scale-95 text-rose-600 border-2 border-rose-200 text-sm font-black cursor-pointer transition-all"
                        >
                          Clear All
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowGamesPickerModal(false)}
                          className="px-6 py-2.5 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-600 active:scale-95 text-white text-sm sm:text-base font-black border-b-[3px] border-emerald-800 shadow-md inline-flex items-center gap-2 cursor-pointer transition-all"
                        >
                          <Check className="w-5 h-5 stroke-[3]" />
                          <span>Done</span>
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 max-h-20 overflow-y-auto">
                      {loadedDeckEntries.map((entry) => (
                        <span
                          key={entry.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#0c2d57] text-white text-xs font-bold max-w-[240px]"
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
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Folders & Games List */}
                <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-slate-50/80 space-y-5">
                  {loadingStudioGames ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-[#0369a1]">
                      <Loader2 className="w-9 h-9 animate-spin" />
                      <span className="text-base font-bold">Loading games...</span>
                    </div>
                  ) : gamesPickerFilter === "community" ? (
                    /* ================= COMMUNITY LIBRARY CARD STYLE ================= */
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
                        <div>
                          Showing{" "}
                          <span className="font-extrabold text-slate-900 tabular-nums">
                            {visibleGames.length}
                          </span>{" "}
                          {visibleGames.length === 1 ? "game" : "games"}
                        </div>
                        <div className="text-slate-400">
                          Sorted by:{" "}
                          <span className="text-slate-700 font-bold">
                            GIFs &amp; Images First
                          </span>
                        </div>
                      </div>

                      {visibleGames.length === 0 ? (
                        <div className="py-14 text-center">
                          <p className="text-base font-bold text-slate-600">
                            No community games found matching your search.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                          {visibleGames.map((g) => {
                            const title = String(
                              g.topic || g.title || g.name || "Untitled Game"
                            ).trim();
                            const selected = loadedDeckEntries.some(
                              (e) => e.id === String(g.id)
                            );
                            const count = g.__adaptedCount || 0;
                            const isFlashcard =
                              String(g.gameType || "").toLowerCase() === "flashcards-match" ||
                              (Array.isArray(g.cards) && g.cards.length > 0 && !g.customQuestions?.length);
                            const typeTitle = getCommunityTypeTitle(g.gameType);
                            const itemUnit = isFlashcard ? "Cards" : "Qs";
                            const playCount = getGamePlayCount(g);
                            const badge = getGameDisplayBadge(g);
                            const isOwner = Boolean(g.__isMine);
                            const creatorLabel = String(
                              g.creatorName || "Community Teacher"
                            ).trim();
                            const creatorInitial =
                              creatorLabel.charAt(0).toUpperCase() || "T";

                            return (
                              <div
                                key={g.id}
                                onClick={() => handleToggleStudioGame(g)}
                                className={`group bg-white rounded-2xl overflow-hidden transition-all duration-200 flex flex-col cursor-pointer relative ${
                                  selected
                                    ? "border-2 border-[#2563eb] ring-4 ring-[#3b82f6]/25 shadow-lg -translate-y-0.5"
                                    : "border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] hover:shadow-lg hover:-translate-y-0.5 hover:border-indigo-300"
                                }`}
                              >
                                {/* 16:10 GIF / Image Media Stage */}
                                <div className="aspect-[16/10] bg-slate-100 flex items-center justify-center relative overflow-hidden border-b border-slate-100">
                                  <GameThumbnail
                                    gameType={g.gameType || "phao-dat"}
                                    info={{ title: typeTitle }}
                                    game={g}
                                    showGifBadge={true}
                                    variant="community"
                                  />
                                  {selected && (
                                    <span className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-lg bg-[#2563eb] text-white text-xs font-black inline-flex items-center gap-1 shadow-md">
                                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                                      <span>Selected</span>
                                    </span>
                                  )}
                                </div>

                                {/* Card Body */}
                                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                  <div className="flex flex-col gap-1.5">
                                    <h3
                                      className="font-extrabold text-[15px] text-slate-900 leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-indigo-600 transition-colors"
                                      title={title}
                                    >
                                      {title}
                                    </h3>

                                    {/* Metadata line matching Community Library */}
                                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 flex-wrap tabular-nums">
                                      <span className="text-indigo-600 font-bold truncate max-w-[115px]">
                                        {typeTitle}
                                      </span>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span>
                                        {count} {itemUnit}
                                      </span>
                                      {playCount > 0 && (
                                        <>
                                          <span className="text-slate-300" aria-hidden="true">
                                            ·
                                          </span>
                                          <span className="inline-flex items-center gap-1 text-slate-600 font-semibold">
                                            <Play className="w-2.5 h-2.5 fill-current text-indigo-500" />
                                            <span>
                                              {playCount.toLocaleString()}{" "}
                                              {playCount === 1 ? "play" : "plays"}
                                            </span>
                                          </span>
                                        </>
                                      )}
                                      {badge && (
                                        <>
                                          <span className="text-slate-300" aria-hidden="true">
                                            ·
                                          </span>
                                          <span className="text-slate-700 font-semibold truncate max-w-[95px]">
                                            {badge.label}
                                          </span>
                                        </>
                                      )}
                                      {isOwner && (
                                        <>
                                          <span className="text-slate-300" aria-hidden="true">
                                            ·
                                          </span>
                                          <span className="text-emerald-600 font-bold">
                                            Yours
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  {/* Card Footer: Creator + Select Toggle */}
                                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <div
                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                          isOwner
                                            ? "bg-emerald-100 text-emerald-700"
                                            : "bg-slate-100 text-slate-700"
                                        }`}
                                      >
                                        {creatorInitial}
                                      </div>
                                      <span
                                        className="text-xs font-medium text-slate-500 truncate"
                                        title={`by ${creatorLabel}`}
                                      >
                                        by {creatorLabel}
                                      </span>
                                    </div>

                                    <span
                                      className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1 transition-colors ${
                                        selected
                                          ? "bg-[#2563eb] text-white shadow-xs"
                                          : "bg-slate-100 group-hover:bg-indigo-600 text-slate-700 group-hover:text-white"
                                      }`}
                                    >
                                      {selected ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                                          <span>Added</span>
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="w-3.5 h-3.5 stroke-[3]" />
                                          <span>Select</span>
                                        </>
                                      )}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    /* ================= MY GAMES (FOLDERS + LIST) ================= */
                    <>
                      {/* Folders Grid */}
                      {currentLevelFolders.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                          {currentLevelFolders.map((folder) => {
                            const countInFolder = tabFilteredGames.filter((g) =>
                              doesGameBelongToFolder(g, folder)
                            ).length;
                            return (
                              <button
                                key={folder.id}
                                type="button"
                                onClick={() => setActiveFolderId(folder.id)}
                                className="p-4 rounded-2xl bg-white hover:bg-amber-50 border-2 border-amber-200/80 hover:border-amber-400 text-left flex items-center gap-3 shadow-xs transition cursor-pointer"
                              >
                                <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                                  {countInFolder > 0 ? (
                                    <FolderOpen className="w-6 h-6" />
                                  ) : (
                                    <Folder className="w-6 h-6" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-black text-sm text-[#0c2d57] truncate">
                                    {folder.name}
                                  </div>
                                  <div className="text-xs font-bold text-slate-500">
                                    {countInFolder} {countInFolder === 1 ? "game" : "games"}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Playable Games Grid */}
                      {visibleGames.length === 0 && currentLevelFolders.length === 0 ? (
                        <div className="py-12 text-center">
                          <p className="text-base font-bold text-slate-600">
                            No saved games found here yet.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {visibleGames.map((g) => {
                            const title = String(
                              g.topic || g.title || g.name || "Untitled Game"
                            ).trim();
                            const selected = loadedDeckEntries.some(
                              (e) => e.id === String(g.id)
                            );
                            const count = g.__adaptedCount || 0;
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => handleToggleStudioGame(g)}
                                className={`p-4 rounded-2xl border-2 text-left transition flex items-center justify-between gap-3 cursor-pointer ${
                                  selected
                                    ? "bg-[#eff6ff] border-[#2563eb] shadow-md"
                                    : "bg-white hover:bg-sky-50/70 border-sky-200/80 hover:border-sky-400 shadow-xs"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-black text-base text-[#0c2d57] truncate">
                                    {title}
                                  </div>
                                  <div className="text-xs sm:text-sm font-bold text-slate-500 mt-0.5 flex items-center gap-2">
                                    <span>{count} Q</span>
                                    {g.className || g.classLevel ? (
                                      <span>· {g.className || g.classLevel}</span>
                                    ) : null}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 px-4 py-2 rounded-xl text-sm font-black flex items-center gap-1.5 ${
                                    selected
                                      ? "bg-[#2563eb] text-white"
                                      : "bg-sky-100 text-[#0369a1]"
                                  }`}
                                >
                                  {selected ? (
                                    <>
                                      <Check className="w-4 h-4 stroke-[3]" />
                                      <span>Added</span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-4 h-4 stroke-[3]" />
                                      <span>Select</span>
                                    </>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ================= QUESTION PREVIEW MODAL ================= */}
        <AnimatePresence>
          {showPreviewModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#0c2d57]/70 backdrop-blur-sm flex items-center justify-center p-4"
              onClick={() => setShowPreviewModal(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={LISTENUP_SPRING}
                className="w-full max-w-2xl max-h-[84vh] rounded-[28px] bg-white border-[4px] border-[#38bdf8] shadow-2xl flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-6 py-4 bg-gradient-to-r from-[#1e3a8a] to-[#0284c7] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Eye className="w-5 h-5 text-[#fde047] shrink-0" />
                    <h3 className="font-black text-base sm:text-lg truncate">
                      {activeDeckTitle} ({questions.length})
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowPreviewModal(false);
                        onOpenQuizEditor();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPreviewModal(false)}
                      className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                      aria-label="Close preview"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="px-5 py-2.5 bg-sky-50 border-b border-sky-200">
                  <ExpandableSearchBar
                    value={previewSearch}
                    onChange={setPreviewSearch}
                    placeholder="Filter questions..."
                  />
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-sky-50/40">
                  {filteredPreviewQuestions.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="p-3.5 rounded-2xl bg-white border border-sky-200 shadow-xs space-y-2"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="w-6 h-6 rounded-lg bg-[#0c2d57] text-white font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="font-black text-sm text-[#0f295c]">
                            {q.text}
                          </div>
                          {q.image && (
                            <img
                              src={q.image}
                              alt=""
                              className="mt-2 h-20 w-auto rounded-lg object-cover border border-sky-100"
                            />
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 pl-8">
                        {q.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold truncate ${
                              oIdx === q.answerIndex
                                ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                                : "bg-slate-50 text-slate-600 border border-slate-200"
                            }`}
                          >
                            {String.fromCharCode(65 + oIdx)}. {opt}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
