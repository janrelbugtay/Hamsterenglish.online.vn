import React, { useEffect, useState, useMemo, useRef } from "react";
import { collection, query, where, getDocs, onSnapshot, doc, getDoc, deleteDoc } from "firebase/firestore";
import { db, safeFirestoreWrite } from "../lib/firebase";
import { ViewState } from "../types";
import { GameThumbnail } from "../components/GameThumbnail";
import { extractGamePreviewMedia } from "../utils/gamePreviewMedia";
import { 
  Gamepad2, 
  Play, 
  Search, 
  Users, 
  Filter, 
  Sparkles, 
  RefreshCw, 
  UserCheck, 
  Flame, 
  GraduationCap, 
  ArrowUpDown, 
  X,
  Award,
  BookOpen,
  Trash2,
  ShieldAlert,
  CheckCircle2,
  Layers,
  EyeOff
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { GameModeModal } from "../components/GameModeModal";
import { openGameInNewTab } from "../utils/gameTabLauncher";
import { SUPER_ADMIN_EMAIL } from "../utils/threatDetector";
import {
  mergePublicGames,
  isGameOwnedByUser,
  getCachedPageVisits,
  setCachedPageVisits,
  syncWithServerPlatformCache,
  markGameDeleted,
  unpublishCommunityGame,
  getDeletedGameIds,
  getGamePlayCount,
  logFirestoreError,
  FirestoreOperationType,
  withSaveTimeout,
} from "../utils/platformCache";

import {
  noiseControlCardImg,
  treasureGoCardImg,
  mosquitoSlapCardImg,
  hamsterCombatCardImg,
  pushWarsCardImg,
  phaoDatCardImg,
  nemConCardImg,
  familyHouseCardImg,
  mysteryBoxCardImg,
  bubblePopCardImg,
  rollerCoasterQuizCardImg,
  hamsterPaintballCardImg,
  sharkAttackCardImg,
  flashcardsCardImg,
  bubbleIslandCardImg,
  yogaQuizCardImg,
  familyFeudCardImg,
  videoQuizCardImg,
  namePickerCardImg,
  neonChainCardImg,
  ticTacToeCardImg,
  phonemicMasterCardImg,
  magicBallCardImg,
  listenUpCardImg,
} from "../data/gameCardArt";

export type CambridgeType = 'Starters' | 'Movers' | 'Flyers' | 'KET' | 'PET' | 'IELTS';
export type GradeType = 
  | 'Grade 1' | 'Grade 2' | 'Grade 3' | 'Grade 4' 
  | 'Grade 5' | 'Grade 6' | 'Grade 7' | 'Grade 8' 
  | 'Grade 9' | 'Grade 10' | 'Grade 11' | 'Grade 12';

export const CAMBRIDGE_COURSES: { id: CambridgeType; label: string; badgeClass: string }[] = [
  { id: 'Starters', label: 'Starters', badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700' },
  { id: 'Movers', label: 'Movers', badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border-sky-300 dark:border-sky-700' },
  { id: 'Flyers', label: 'Flyers', badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700' },
  { id: 'KET', label: 'KET', badgeClass: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-300 dark:border-purple-700' },
  { id: 'PET', label: 'PET', badgeClass: 'bg-pink-50 text-pink-700 dark:bg-pink-950/50 dark:text-pink-300 border-pink-300 dark:border-pink-700' },
  { id: 'IELTS', label: 'IELTS', badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-300 dark:border-rose-700' },
];

export const ALL_GRADES: GradeType[] = [
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4',
  'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8',
  'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'
];

export const GLOBAL_SUCCESS_LEVELS = [
  { id: 'Global Success 6', grade: 6, label: 'Global Success 6' },
  { id: 'Global Success 7', grade: 7, label: 'Global Success 7' },
  { id: 'Global Success 8', grade: 8, label: 'Global Success 8' },
  { id: 'Global Success 9', grade: 9, label: 'Global Success 9' },
  { id: 'Global Success 1-5', grade: null, label: 'Global Success 1–5' },
  { id: 'Global Success 10-12', grade: null, label: 'Global Success 10–12' },
];

export function matchGameGlobalSuccess(game: any, gsId: string): boolean {
  if (!game) return false;
  const combined = `${game.topic || ''} ${game.name || ''} ${game.title || ''} ${game.curriculum || ''} ${game.classLevel || ''} ${game.className || ''}`.toLowerCase();
  
  if (gsId === 'Global Success 6') {
    return (combined.includes('global success 6') || combined.includes('gs 6') || (combined.includes('global success') && extractGradeNumber(game) === 6)) || (extractGradeNumber(game) === 6 && combined.includes('tiếng anh 6'));
  }
  if (gsId === 'Global Success 7') {
    return (combined.includes('global success 7') || combined.includes('gs 7') || (combined.includes('global success') && extractGradeNumber(game) === 7)) || (extractGradeNumber(game) === 7 && combined.includes('tiếng anh 7'));
  }
  if (gsId === 'Global Success 8') {
    return (combined.includes('global success 8') || combined.includes('gs 8') || (combined.includes('global success') && extractGradeNumber(game) === 8)) || (extractGradeNumber(game) === 8 && combined.includes('tiếng anh 8'));
  }
  if (gsId === 'Global Success 9') {
    return (combined.includes('global success 9') || combined.includes('gs 9') || (combined.includes('global success') && extractGradeNumber(game) === 9)) || (extractGradeNumber(game) === 9 && combined.includes('tiếng anh 9'));
  }
  if (gsId === 'Global Success 1-5') {
    const gr = extractGradeNumber(game);
    return combined.includes('global success') && gr !== null && gr >= 1 && gr <= 5;
  }
  if (gsId === 'Global Success 10-12') {
    const gr = extractGradeNumber(game);
    return combined.includes('global success') && gr !== null && gr >= 10 && gr <= 12;
  }
  return combined.includes('global success');
}

export type SortMode = 
  | 'media'
  | 'plays-desc'
  | 'latest'
  | 'grade-asc'
  | 'cambridge-asc'
  | 'questions-desc'
  | 'title-asc'
  | 'oldest';

/**
 * Accurately extracts school grade number (1 to 12) from game metadata.
 * NOTE: Lesson units (e.g. "Unit 2") are lessons, NOT grades.
 */
export function extractGradeNumber(game: any): number | null {
  if (!game) return null;
  const classText = `${game.classLevel || ''} ${game.className || ''}`.trim();
  const titleText = `${game.topic || ''} ${game.name || ''} ${game.title || ''}`.trim();

  // 1. Direct match on classLevel / className: e.g. "Grade 9", "Gr 9", "9", "Class 9", "Lớp 9"
  if (/^0?([1-9]|1[0-2])$/.test(classText)) {
    return parseInt(classText, 10);
  }

  const classGradeMatch = classText.match(/\b(?:grade|gr\.?|class|lớp|lop|g)\s*0?([1-9]|1[0-2])\b/i);
  if (classGradeMatch) {
    return parseInt(classGradeMatch[1], 10);
  }

  // 2. Explicit Grade in title/topic: e.g. "Grade 9", "Gr 9", "Class 9", "Lớp 9"
  const titleGradeMatch = titleText.match(/\b(?:grade|gr\.?|class|lớp|lop)\s*0?([1-9]|1[0-2])\b/i);
  if (titleGradeMatch) {
    return parseInt(titleGradeMatch[1], 10);
  }

  // 3. Curriculum textbook series + Grade number in title:
  // e.g. "Global Success 9 Unit 2" -> Grade 9! (Never matches Unit 2 as a grade)
  const curriculumMatch = titleText.match(
    /\b(?:global\s*success|gs|tiếng\s*anh|english|smart\s*start|smart\s*world|family\s*and\s*friends|friends\s*plus|i-?learn(?:\s*smart\s*(?:start|world))?|explore\s*(?:english|our\s*world)?|bright)\s*0?([1-9]|1[0-2])\b/i
  );
  if (curriculumMatch) {
    return parseInt(curriculumMatch[1], 10);
  }

  return null;
}

/**
 * Extracts Cambridge course (Starters, Movers, Flyers, KET, PET, IELTS).
 */
export function extractCambridgeCourse(game: any): CambridgeType | null {
  if (!game) return null;
  const classText = `${game.classLevel || ''} ${game.className || ''}`.toLowerCase();
  const titleText = `${game.topic || ''} ${game.name || ''} ${game.title || ''}`.toLowerCase();
  const combined = `${classText} ${titleText}`;

  if (/\bielts\b/i.test(combined)) return 'IELTS';
  if (/\b(?:pet\b|b1\s*preliminary\b|preliminary\s*english)/i.test(combined)) return 'PET';
  if (/\b(?:ket\b|a2\s*key\b|key\s*english)/i.test(combined)) return 'KET';
  if (/\b(?:flyers?|yle\s*flyers?|a2\s*flyers?)\b/i.test(combined)) return 'Flyers';
  if (/\b(?:movers?|yle\s*movers?|a1\s*movers?)\b/i.test(combined)) return 'Movers';
  if (/\b(?:starters?|yle\s*starters?|pre-?a1)\b/i.test(combined)) return 'Starters';

  return null;
}

export function matchGameGrade(game: any, gradeNumber: number): boolean {
  return extractGradeNumber(game) === gradeNumber;
}

export function matchGameCambridge(game: any, course: CambridgeType): boolean {
  return extractCambridgeCourse(game) === course;
}

export function getGameCambridgeRank(game: any): number {
  const course = extractCambridgeCourse(game);
  if (course === 'Starters') return 1;
  if (course === 'Movers') return 2;
  if (course === 'Flyers') return 3;
  if (course === 'KET') return 4;
  if (course === 'PET') return 5;
  if (course === 'IELTS') return 6;
  return 999;
}

export function getGameQuestionCount(game: any): number {
  return (
    game.customQuestions?.length ||
    game.questions?.length ||
    game.customSentences?.length ||
    game.sentences?.length ||
    0
  );
}

export function getGameDisplayBadge(game: any) {
  const raw = (game.classLevel || game.className || '').trim();

  // 1. Check Cambridge course
  const cambridge = extractCambridgeCourse(game);
  if (cambridge) {
    const info = CAMBRIDGE_COURSES.find(c => c.id === cambridge);
    return {
      label: cambridge,
      badgeClass: info?.badgeClass || 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700',
      type: 'cambridge' as const,
    };
  }

  // 2. Check Grade 1 to 12
  const gradeNum = extractGradeNumber(game);
  if (gradeNum !== null && gradeNum >= 1 && gradeNum <= 12) {
    return {
      label: `Grade ${gradeNum}`,
      badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700',
      type: 'grade' as const,
    };
  }

  // 3. Fallback to raw non-empty classLevel
  if (raw) {
    return {
      label: raw,
      badgeClass: 'bg-brand-yellow/20 text-yellow-800 dark:text-yellow-500 border-yellow-300/40',
      type: 'other' as const,
    };
  }

  return null;
}

export function PublicDashboard({
  onViewChange,
}: {
  onViewChange: (view: ViewState, data?: any) => void;
}) {
  const { user } = useAuth();
  const isAdmin = Boolean(
    user &&
    !user.isAnonymous &&
    user.email?.toLowerCase().trim() === SUPER_ADMIN_EMAIL.toLowerCase()
  );
  const [games, setGames] = useState<any[]>(() => mergePublicGames([], user));
  const [pageVisits, setPageVisits] = useState<number | null>(() => {
    const cached = getCachedPageVisits();
    return cached > 0 ? cached : null;
  });
  const hasLivePageVisitsRef = useRef<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [selectedLevel, setSelectedLevel] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortMode>('media');
  const [onlyMyGames, setOnlyMyGames] = useState(false);
  const [onlyOthersGames, setOnlyOthersGames] = useState(false);
  const [modeModalGame, setModeModalGame] = useState<any | null>(null);
  const [gameToDelete, setGameToDelete] = useState<any | null>(null);
  const [isDeletingGame, setIsDeletingGame] = useState(false);
  const [gameToUnpublish, setGameToUnpublish] = useState<any | null>(null);
  const [isUnpublishingGame, setIsUnpublishingGame] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const sessionRemovedIdsRef = useRef<Set<string>>(new Set());

  const excludeRemovedGames = (list: any[]) => {
    const deletedSet = getDeletedGameIds();
    return list.filter((g) => {
      const id = String(g?.id || '').trim();
      return id && !deletedSet.has(id) && !sessionRemovedIdsRef.current.has(id);
    });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleConfirmAdminDelete = async () => {
    if (!isAdmin || !gameToDelete) return;
    if (isGameOwnedByUser(gameToDelete, user)) {
      setGameToDelete(null);
      return;
    }

    const targetId = String(gameToDelete.id || "").trim();
    const targetTitle = gameToDelete.topic || gameToDelete.name || gameToDelete.title || "Untitled Game";
    const targetCreator = gameToDelete.creatorName || "Community User";

    setIsDeletingGame(true);
    try {
      if (targetId) {
        sessionRemovedIdsRef.current.add(targetId);
        setGames((prev) => prev.filter((g) => String(g.id) !== targetId));
        await markGameDeleted(targetId);
        const delRes = await withSaveTimeout(
          safeFirestoreWrite(() => deleteDoc(doc(db, "mysteryBoxGames", targetId))),
          2500
        );
        const writeErr: any = delRes.error || delRes.value?.error;
        if (!delRes.timedOut && writeErr?.code === 'permission-denied') {
          logFirestoreError(writeErr, FirestoreOperationType.DELETE, `mysteryBoxGames/${targetId}`, user);
        }
      }
      setGameToDelete(null);
      showToast(`Deleted "${targetTitle}" (published by ${targetCreator}) from Community`);
    } finally {
      setIsDeletingGame(false);
    }
  };

  const handleConfirmAdminUnpublish = async () => {
    if (!isAdmin || !gameToUnpublish) return;

    const targetId = String(gameToUnpublish.id || "").trim();
    const targetTitle = gameToUnpublish.topic || gameToUnpublish.name || gameToUnpublish.title || "Untitled Game";

    setIsUnpublishingGame(true);
    try {
      if (targetId) {
        sessionRemovedIdsRef.current.add(targetId);
        setGames((prev) => prev.filter((g) => String(g.id) !== targetId));
        await unpublishCommunityGame(db, user, gameToUnpublish);
      }
      setGameToUnpublish(null);
      showToast(`Unpublished "${targetTitle}" — kept safely as Private in My Games`);
    } finally {
      setIsUnpublishingGame(false);
    }
  };

  const getTime = (val: any) => {
    if (!val) return 0;
    if (val.toMillis) return val.toMillis();
    if (val.seconds) return val.seconds * 1000;
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const parsed = new Date(val).getTime();
      return isNaN(parsed) ? 0 : parsed;
    }
    return 0;
  };

  const getGameTime = (g: any) => {
    return getTime(g.publishedAt) || getTime(g.updatedAt) || getTime(g.createdAt) || 0;
  };

  // Helper to fetch and merge all public games
  const fetchAllPublicGames = async () => {
    try {
      const gamesMap = new Map<string, any>();

      // 1. Primary query: boolean isPublic == true
      try {
        const qBool = query(
          collection(db, "mysteryBoxGames"),
          where("isPublic", "==", true)
        );
        const boolSnap = await getDocs(qBool);
        boolSnap.forEach((doc) => {
          gamesMap.set(doc.id, { id: doc.id, ...doc.data() });
        });
      } catch (e) {
        console.warn("Public games boolean query notice:", e);
      }

      // 2. Secondary query: string isPublic == "true"
      try {
        const qStr = query(
          collection(db, "mysteryBoxGames"),
          where("isPublic", "==", "true")
        );
        const strSnap = await getDocs(qStr);
        strSnap.forEach((doc) => {
          gamesMap.set(doc.id, { id: doc.id, ...doc.data() });
        });
      } catch (e) {
        // String query fallback
      }

      // 3. User's own published games guarantee
      if (user && user.uid) {
        try {
          const qUser = query(
            collection(db, "mysteryBoxGames"),
            where("userId", "==", user.uid)
          );
          const userSnap = await getDocs(qUser);
          userSnap.forEach((doc) => {
            const data = doc.data();
            const isPub = data.isPublic === true || data.isPublic === 'true' || String(data.isPublic).toLowerCase() === 'true';
            if (isPub) {
              gamesMap.set(doc.id, { id: doc.id, ...data });
            }
          });
        } catch (e) {
          console.warn("User own games fetch notice:", e);
        }
      }

      const firestorePublic = Array.from(gamesMap.values());
      const merged = excludeRemovedGames(mergePublicGames(firestorePublic, user));
      setGames(merged);

      // Sync with server cache in background (excluding fallback comm-* games and session-removed IDs)
      const realPublicGames = merged.filter(
        (g: any) =>
          g &&
          g.id &&
          !String(g.id).startsWith('comm-') &&
          !String(g.id).startsWith('sample-') &&
          !sessionRemovedIdsRef.current.has(String(g.id))
      );
      syncWithServerPlatformCache({ games: realPublicGames }).then((serverData) => {
        if (serverData) {
          const playCounts = serverData.gamePlayCounts || {};
          const serverOnlyPublic = Array.isArray(serverData.games)
            ? serverData.games.filter(
                (g: any) => g && (g.isPublic === true || g.isPublic === 'true' || String(g.isPublic).toLowerCase() === 'true')
              )
            : [];
          setGames((prev) =>
            excludeRemovedGames(
              mergePublicGames([...excludeRemovedGames(prev), ...serverOnlyPublic], user)
            ).map((g: any) => {
              const cnt = Math.max(Number(g.playCount) || 0, playCounts[String(g.id)] || 0);
              return cnt > 0 ? { ...g, playCount: cnt } : g;
            })
          );
        }
        if (!hasLivePageVisitsRef.current && serverData && serverData.pageVisits > 0) {
          setPageVisits((prev) => prev ?? setCachedPageVisits(serverData.pageVisits));
        }
      });
    } catch (error) {
      console.warn("Using cached community games:", error);
      setGames((prev) => excludeRemovedGames(mergePublicGames(prev, user)));
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  // Setup real-time listener for public games
  useEffect(() => {
    setGames((prev) => excludeRemovedGames(mergePublicGames(prev, user)));
    fetchAllPublicGames();

    let unsubscribe: (() => void) | null = null;
    try {
      const qLive = query(
        collection(db, "mysteryBoxGames"),
        where("isPublic", "==", true)
      );
      unsubscribe = onSnapshot(qLive, (snapshot) => {
        const snapGames: any[] = [];
        snapshot.forEach((doc) => {
          snapGames.push({ id: doc.id, ...doc.data() });
        });
        setGames((prev) =>
          excludeRemovedGames(mergePublicGames([...excludeRemovedGames(prev), ...snapGames], user))
        );
        setLoading(false);
      }, (err) => {
        if ((err as any)?.code === 'permission-denied') {
          logFirestoreError(err, FirestoreOperationType.LIST, 'mysteryBoxGames', user);
        } else {
          console.warn("Realtime listener notice:", err);
        }
        setGames((prev) => excludeRemovedGames(mergePublicGames(prev, user)));
        setLoading(false);
      });
    } catch (e) {
      console.warn("Failed to attach snapshot listener:", e);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user]);

  // Listen to live platform visits count from Firestore
  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'general'), (docSnap) => {
      if (docSnap.exists()) {
        const rawVisits = docSnap.data().pageVisits;
        if (typeof rawVisits === 'number' && Number.isFinite(rawVisits)) {
          hasLivePageVisitsRef.current = true;
          setPageVisits(setCachedPageVisits(rawVisits, { authoritative: true }));
        }
      }
    }, (err) => {
      console.warn("Public dashboard pageVisits listener notice:", err);
      setPageVisits((prev) => prev ?? getCachedPageVisits());
    });
    return () => unsub();
  }, []);

  // Live optimistic updates whenever any card is launched
  useEffect(() => {
    const handlePlayUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const gid = String(detail?.gameId || '').trim();
      const cnt = Number(detail?.playCount);
      if (!gid || !Number.isFinite(cnt) || cnt <= 0) return;
      setGames((prev) =>
        prev.map((g: any) =>
          g && String(g.id) === gid
            ? { ...g, playCount: Math.max(Number(g.playCount) || 0, cnt) }
            : g
        )
      );
    };
    window.addEventListener('gamePlayCountUpdated', handlePlayUpdated);
    return () => window.removeEventListener('gamePlayCountUpdated', handlePlayUpdated);
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      const snap = await getDoc(doc(db, 'settings', 'general'));
      if (snap.exists()) {
        const rawVisits = snap.data().pageVisits;
        if (typeof rawVisits === 'number' && Number.isFinite(rawVisits)) {
          hasLivePageVisitsRef.current = true;
          setPageVisits(setCachedPageVisits(rawVisits, { authoritative: true }));
        }
      }
    } catch (e) {
      setPageVisits((prev) => prev ?? getCachedPageVisits());
    }
    fetchAllPublicGames();
  };

  const allGameTemplates = [
    { id: "sumo", title: "Hamster Combat", color: "text-red-600", icon: hamsterCombatCardImg },
    { id: "push-wars", title: "Push Wars", color: "text-pink-600", icon: pushWarsCardImg },
    { id: "phao-dat", title: "Pháo Đất", color: "text-red-600", icon: phaoDatCardImg },
    { id: "nem-con", title: "Ném Còn", color: "text-rose-600", icon: nemConCardImg },
    { id: "family-house", title: "Where Is Everyone in the House?", color: "text-emerald-600", icon: familyHouseCardImg },
    { id: "mystery-box", title: "Mystery Box", color: "text-orange-600", icon: mysteryBoxCardImg },
    { id: "bubble-pop", title: "Bubble Pop", color: "text-blue-600", icon: bubblePopCardImg },
    { id: "roller-coaster-quiz", title: "Roller Coaster Quiz", color: "text-amber-600", icon: rollerCoasterQuizCardImg },
    { id: "hamster-paintball", title: "Hamster Paintball", color: "text-orange-600", icon: hamsterPaintballCardImg },
    { id: "listen-up", title: "ListenUp!", color: "text-sky-600", icon: listenUpCardImg },
    { id: "magic-ball", title: "Magic Ball", color: "text-rose-600", icon: magicBallCardImg },
    { id: "treasure-go", title: "TreasureGo", color: "text-amber-600", icon: treasureGoCardImg },
    { id: "slap-and-chop", title: "Mosquito Slap", color: "text-purple-600", icon: mosquitoSlapCardImg },
    { id: "shark-attack", title: "Shark Attack", color: "text-cyan-600", icon: sharkAttackCardImg },
    { id: "flashcards-match", title: "Flashcard", color: "text-indigo-600", icon: flashcardsCardImg },
    { id: "bubble-sentence-pro", title: "Bubble Island", color: "text-sky-600", icon: bubbleIslandCardImg },
    { id: "yoga-quiz", title: "Yoga Quiz", color: "text-emerald-600", icon: yogaQuizCardImg },
    { id: "family-feud", title: "Family Feud", color: "text-yellow-600", icon: familyFeudCardImg },
    { id: "hamster-pop-quiz", title: "Video Quiz", color: "text-pink-600", icon: videoQuizCardImg },
    { id: "squid-game-picker", title: "Name Picker", color: "text-rose-600", icon: namePickerCardImg },
    { id: "neon-chain", title: "Word Chain", color: "text-sky-600", icon: neonChainCardImg },
    { id: "tic-tac-toe", title: "Tic Tac Toe Battle", color: "text-gray-800", icon: ticTacToeCardImg },
    { id: "phonemic-master", title: "Phonemic Master", color: "text-emerald-600", icon: phonemicMasterCardImg },
    { id: "sleeping-hamster", title: "Noise Control", color: "text-purple-600", icon: noiseControlCardImg }
  ];

  const normalizeGameType = (type: string | undefined): string => {
    if (!type) return "unknown";
    const clean = type.toLowerCase().trim().replace(/[-_ ]+/g, "");
    if (clean === "bubblepop") return "bubble-pop";
    if (clean === "mysterybox") return "mystery-box";
    if (clean === "sharkattack") return "shark-attack";
    if (clean === "sumo" || clean === "sumotags" || clean === "hamstercombat") return "sumo";
    if (clean === "pushwars") return "push-wars";
    if (clean === "phaodat") return "phao-dat";
    if (clean === "nemcon") return "nem-con";
    if (clean === "familyhouse" || clean === "whereiseveryone") return "family-house";
    if (clean === "yoga" || clean === "yogaquiz") return "yoga-quiz";
    if (clean === "bubbleisland" || clean === "bubblesentencepro") return "bubble-sentence-pro";
    if (clean === "familyfeud") return "family-feud";
    if (clean === "flashcardsmatch") return "flashcards-match";
    if (clean === "hamsterpopquiz") return "hamster-pop-quiz";
    if (clean === "studentrace") return "student-race";
    if (clean === "squidgamepicker") return "squid-game-picker";
    if (clean === "sleepinghamster") return "sleeping-hamster";
    if (clean === "tictactoe") return "tic-tac-toe";
    if (clean === "treasurego" || clean === "treasureverse") return "treasure-go";
    if (clean === "magicball") return "magic-ball";
    if (clean === "listenup") return "listen-up";
    return type;
  };

  const isInterchangeableGame = (game: any) => {
    if (!game) return false;
    const gameType = typeof game === 'string' ? game : (game.gameType || '');
    const normalized = gameType.toLowerCase().trim().replace(/[-_ ]+/g, '');

    if (['hamsterpopquiz', 'hamsterpop', 'videoquiz'].includes(normalized)) {
      return false;
    }
    if (typeof game === 'object') {
      const origNorm = String(game.originalGameType || '').toLowerCase().trim().replace(/[-_ ]+/g, '');
      if (['hamsterpopquiz', 'hamsterpop', 'videoquiz'].includes(origNorm)) {
        return false;
      }
      if (typeof game.videoUrl === 'string' && game.videoUrl.trim() !== '') {
        return false;
      }
      const qList = game.customQuestions || game.questions;
      if (Array.isArray(qList) && qList.some((q: any) => q && typeof q.timeTrigger === 'number' && q.timeTrigger > 0)) {
        return false;
      }
    }
    
    // Bubble Island: ONLY in multiple-choice game mode!
    if (['bubbleisland', 'bubblesentencepro'].includes(normalized)) {
      if (typeof game === 'object') {
        const mode = game.mode || '';
        if (mode === 'word' || mode === 'anagram') {
          return false;
        }
        if (mode === 'multiple-choice') {
          return true;
        }
        const hasSentences = Array.isArray(game.customSentences) && game.customSentences.length > 0;
        const questions = game.customQuestions || game.questions;
        const hasMcqQuestions = Array.isArray(questions) && questions.some((q: any) => q && Array.isArray(q.options) && q.options.length >= 1);
        return !hasSentences && Boolean(hasMcqQuestions);
      }
      return false;
    }

    if (['bubblepop', 'rollercoasterquiz', 'hamsterpaintball', 'slapandchop', 'sharkattack', 'sumo', 'sumotags', 'hamstercombat', 'pushwars', 'yoga', 'yogaquiz', 'mysterybox', 'tictactoe', 'flashcardsmatch', 'familyfeud'].includes(normalized)) {
      return true;
    }

    if (typeof game === 'object') {
      const title = (game.topic || game.name || game.title || '').toLowerCase();
      if (title.includes('paintball') || title.includes('bubble pop') || title.includes('slap') || title.includes('shark') || title.includes('sumo') || title.includes('hamster combat') || title.includes('push wars') || title.includes('yoga') || title.includes('mystery box') || title.includes('family feud')) {
        return true;
      }
      const questions = game.customQuestions || game.questions;
      if (Array.isArray(questions) && questions.length > 0) {
        const hasOptions = questions.some((q: any) => q && (Array.isArray(q.options) && q.options.length >= 1 || Array.isArray(q.answers) && q.answers.length >= 1));
        const distinctOtherTypes = [
          'squidgamepicker', 'neonchain', 'bubbleisland', 'bubblesentencepro',
          'letterlock', 'phonemicmaster', 'studentrace',
          'hamsterpopquiz', 'hamsterpop', 'videoquiz'
        ];
        if (hasOptions && !distinctOtherTypes.includes(normalized)) {
          return true;
        }
      }
    }

    return false;
  };

  const getTemplateInfo = (templateId: string) => {
    const normalized = normalizeGameType(templateId);
    return allGameTemplates.find(t => t.id === templateId || t.id === normalized) || { title: "Custom Game", color: "text-slate-600", icon: "" };
  };

  // Available game types for select dropdown
  const availableTypes = useMemo(() => {
    const types = new Set<string>();
    games.forEach((g) => {
      if (g.gameType) types.add(normalizeGameType(g.gameType));
    });
    return Array.from(types);
  }, [games]);

  const myGamesCount = useMemo(() => {
    if (!user) return 0;
    return games.filter((g) => isGameOwnedByUser(g, user)).length;
  }, [games, user]);

  const othersGamesCount = useMemo(() => {
    if (!user) return games.length;
    return games.filter((g) => !isGameOwnedByUser(g, user)).length;
  }, [games, user]);

  const totalCommunityPlays = useMemo(() => {
    return games.reduce((sum, g) => sum + getGamePlayCount(g), 0);
  }, [games]);

  // Filtered games
  const filteredGames = useMemo(() => {
    return games.filter((game) => {
      const titleStr = (game.topic || game.name || game.title || "").toLowerCase();
      const creatorStr = (game.creatorName || "").toLowerCase();
      const classStr = (game.className || game.classLevel || "").toLowerCase();
      const q = searchTerm.toLowerCase().trim();

      const matchesSearch = !q || titleStr.includes(q) || creatorStr.includes(q) || classStr.includes(q);
      const matchesType = filterType === "all" || normalizeGameType(game.gameType) === normalizeGameType(filterType);
      const isOwned = isGameOwnedByUser(game, user);
      const matchesMyGames = !onlyMyGames || isOwned;
      const matchesOthersGames = !onlyOthersGames || !isOwned;

      let matchesLevel = true;
      if (selectedLevel !== 'all') {
        if (selectedLevel.startsWith('Global Success')) {
          matchesLevel = matchGameGlobalSuccess(game, selectedLevel);
        } else if (selectedLevel.startsWith('Grade ')) {
          const gradeNum = parseInt(selectedLevel.replace('Grade ', ''), 10);
          matchesLevel = matchGameGrade(game, gradeNum);
        } else {
          matchesLevel = matchGameCambridge(game, selectedLevel as CambridgeType);
        }
      }

      return matchesSearch && matchesType && matchesMyGames && matchesOthersGames && matchesLevel;
    });
  }, [games, searchTerm, filterType, onlyMyGames, onlyOthersGames, selectedLevel, user]);

  // Precompute media display priority: 2 = has GIFs, 1 = has images/pictures, 0 = text/template only
  const mediaPriorityMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of games) {
      const id = String(g?.id || '');
      if (!id) continue;
      const media = extractGamePreviewMedia(g);
      if (media.gifCount > 0 || media.isGif) {
        map.set(id, 2);
      } else if (media.hasMedia) {
        map.set(id, 1);
      } else {
        map.set(id, 0);
      }
    }
    return map;
  }, [games]);

  // Sorted games
  const sortedGames = useMemo(() => {
    const list = [...filteredGames];
    const getMediaPriority = (g: any) => mediaPriorityMap.get(String(g?.id || '')) ?? 0;

    switch (sortBy) {
      case 'media':
        return list.sort((a, b) => {
          const ma = getMediaPriority(a);
          const mb = getMediaPriority(b);
          if (ma !== mb) return mb - ma;
          return getGameTime(b) - getGameTime(a);
        });

      case 'plays-desc':
        return list.sort((a, b) => {
          const pa = getGamePlayCount(a);
          const pb = getGamePlayCount(b);
          if (pa !== pb) return pb - pa;
          const ma = getMediaPriority(a);
          const mb = getMediaPriority(b);
          if (ma !== mb) return mb - ma;
          return getGameTime(b) - getGameTime(a);
        });

      case 'latest':
        return list.sort((a, b) => getGameTime(b) - getGameTime(a));

      case 'grade-asc':
        return list.sort((a, b) => {
          const ga = extractGradeNumber(a) ?? 999;
          const gb = extractGradeNumber(b) ?? 999;
          if (ga !== gb) return ga - gb;
          const ca = getGameCambridgeRank(a);
          const cb = getGameCambridgeRank(b);
          if (ca !== cb) return ca - cb;
          const ma = getMediaPriority(a);
          const mb = getMediaPriority(b);
          if (ma !== mb) return mb - ma;
          return getGameTime(b) - getGameTime(a);
        });

      case 'cambridge-asc':
        return list.sort((a, b) => {
          const ca = getGameCambridgeRank(a);
          const cb = getGameCambridgeRank(b);
          if (ca !== cb) return ca - cb;
          const ga = extractGradeNumber(a) ?? 999;
          const gb = extractGradeNumber(b) ?? 999;
          if (ga !== gb) return ga - gb;
          const ma = getMediaPriority(a);
          const mb = getMediaPriority(b);
          if (ma !== mb) return mb - ma;
          return getGameTime(b) - getGameTime(a);
        });

      case 'questions-desc':
        return list.sort((a, b) => {
          const qa = getGameQuestionCount(a);
          const qb = getGameQuestionCount(b);
          if (qa !== qb) return qb - qa;
          const ma = getMediaPriority(a);
          const mb = getMediaPriority(b);
          if (ma !== mb) return mb - ma;
          return getGameTime(b) - getGameTime(a);
        });

      case 'title-asc':
        return list.sort((a, b) => {
          const ta = (a.topic || a.name || a.title || "").toLowerCase();
          const tb = (b.topic || b.name || b.title || "").toLowerCase();
          return ta.localeCompare(tb);
        });

      case 'oldest':
        return list.sort((a, b) => getGameTime(a) - getGameTime(b));

      default:
        return list.sort((a, b) => {
          const ma = getMediaPriority(a);
          const mb = getMediaPriority(b);
          if (ma !== mb) return mb - ma;
          return getGameTime(b) - getGameTime(a);
        });
    }
  }, [filteredGames, sortBy, mediaPriorityMap]);

  // Freshly published (within last 48 hours)?
  const isRecentGame = (game: any) => {
    const time = getGameTime(game);
    if (!time) return false;
    const fortyEightHoursAgo = Date.now() - 48 * 60 * 60 * 1000;
    return time > fortyEightHoursAgo;
  };

  const hasActiveFilters = Boolean(searchTerm || filterType !== 'all' || selectedLevel !== 'all' || onlyMyGames || onlyOthersGames);

  const clearAllFilters = () => {
    setSearchTerm("");
    setFilterType("all");
    setSelectedLevel("all");
    setOnlyMyGames(false);
    setOnlyOthersGames(false);
  };

  return (
    <div className="max-w-7xl mx-auto py-6 sm:py-8 px-4 flex flex-col gap-6">
      {/* Vibrant Editorial Community Header */}
      <div className="bg-gradient-to-r from-indigo-950 via-indigo-900 to-violet-900 px-6 py-6 sm:px-8 sm:py-7 rounded-2xl border border-indigo-800/60 shadow-md text-white flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="min-w-0">
          <div className="flex items-center gap-3 mb-1.5">
            <div className="w-10 h-10 rounded-xl bg-white/12 border border-white/15 flex items-center justify-center text-amber-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Community Hub
            </h1>
          </div>
          <p className="text-indigo-100/85 text-sm sm:text-[15px] max-w-2xl leading-relaxed">
            Discover, play, and share classroom games created by teachers from around the world.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6 shrink-0">
          <div className="flex items-center gap-5 sm:gap-6 tabular-nums">
            <div>
              <div className="text-2xl font-black text-white leading-none">
                {pageVisits !== null ? pageVisits.toLocaleString() : '…'}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/80 mt-1">
                Visits
              </div>
            </div>

            <div className="w-px h-8 bg-white/15" aria-hidden="true" />

            <div>
              <div className="text-2xl font-black text-white leading-none">
                {games.length.toLocaleString()}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/80 mt-1">
                Public Games
              </div>
            </div>

            <div className="w-px h-8 bg-white/15" aria-hidden="true" />

            <div>
              <div className="text-2xl font-black text-white leading-none">
                {totalCommunityPlays.toLocaleString()}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200/80 mt-1">
                Total Plays
              </div>
            </div>
          </div>

          <button
            onClick={handleManualRefresh}
            title="Refresh Community Hub"
            disabled={isRefreshing}
            className="w-10 h-10 bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl flex items-center justify-center text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={17} className={isRefreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Streamlined Filter and Sort Control Center */}
      <div className="flex flex-col gap-3.5 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] border border-slate-200/90 dark:border-slate-800">
        {/* Row 1: Search & Dropdowns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="relative md:col-span-6">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search topics, game titles, class levels, or creators..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-9 py-2.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition-all font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 text-sm"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="relative md:col-span-3">
            <Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full pl-9 pr-8 py-2.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 appearance-none font-semibold text-slate-700 dark:text-slate-200 cursor-pointer text-sm"
            >
              <option value="all">All Game Types</option>
              {availableTypes.map(type => {
                const info = getTemplateInfo(type);
                return <option key={type} value={type}>{info.title}</option>;
              })}
            </select>
          </div>

          <div className="relative md:col-span-3">
            <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={16} />
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full pl-9 pr-8 py-2.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 appearance-none font-semibold text-slate-700 dark:text-slate-200 cursor-pointer text-sm"
            >
              <option value="all">All Grades & Courses</option>
              <optgroup label="Cambridge Courses">
                {CAMBRIDGE_COURSES.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="School Grades">
                {ALL_GRADES.map(g => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* Row 2: Sort & Ownership Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-[11px] uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
              <ArrowUpDown size={12} /> Sort
            </span>

            <button
              onClick={() => setSortBy('media')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs ${
                sortBy === 'media'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles size={13} className={sortBy === 'media' ? 'text-amber-400' : 'text-slate-400'} />
              <span>GIFs &amp; Images</span>
            </button>

            <button
              onClick={() => setSortBy('plays-desc')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs ${
                sortBy === 'plays-desc'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Play size={12} className={sortBy === 'plays-desc' ? 'text-emerald-400 fill-current' : 'text-slate-400'} />
              <span>Most Played</span>
            </button>

            <button
              onClick={() => setSortBy('latest')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs ${
                sortBy === 'latest'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Flame size={13} className={sortBy === 'latest' ? 'text-amber-400' : 'text-slate-400'} />
              <span>Latest</span>
            </button>

            <button
              onClick={() => setSortBy('grade-asc')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs ${
                sortBy === 'grade-asc'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <GraduationCap size={13} />
              <span>Grade 1–12</span>
            </button>

            <button
              onClick={() => setSortBy('cambridge-asc')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs ${
                sortBy === 'cambridge-asc'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Award size={13} />
              <span>Cambridge</span>
            </button>

            <div className="relative inline-flex items-center">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="pl-2.5 pr-6 py-1.5 bg-slate-100/80 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg font-semibold text-xs text-slate-700 dark:text-slate-200 cursor-pointer appearance-none outline-none border border-slate-200/60 dark:border-slate-700"
              >
                <option value="media">More: GIFs &amp; Images First</option>
                <option value="plays-desc">More: Most Played</option>
                <option value="latest">More: Latest Published</option>
                <option value="grade-asc">More: Grade (1 to 12)</option>
                <option value="cambridge-asc">More: Cambridge (Starters to IELTS)</option>
                <option value="questions-desc">More: Most Questions</option>
                <option value="title-asc">More: Title (A - Z)</option>
                <option value="oldest">More: Oldest Published</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <button
                onClick={clearAllFilters}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
              >
                <X size={13} />
                <span>Reset</span>
              </button>
            )}

            {isAdmin && (
              <button
                onClick={() => {
                  const next = !onlyOthersGames;
                  setOnlyOthersGames(next);
                  if (next) setOnlyMyGames(false);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs tabular-nums border ${
                  onlyOthersGames
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                }`}
                title="Admin filter: Show only games published by other users in the community"
              >
                <ShieldAlert size={13} />
                <span>Others ({othersGamesCount})</span>
              </button>
            )}

            {user && (
              <button
                onClick={() => {
                  const next = !onlyMyGames;
                  setOnlyMyGames(next);
                  if (next) setOnlyOthersGames(false);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer text-xs tabular-nums border ${
                  onlyMyGames
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                }`}
              >
                <UserCheck size={13} />
                <span>My Published ({myGamesCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Quick Filter Chips - Cambridge, Grades & Global Success */}
        <div className="flex flex-col gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1 min-w-[92px]">
              <Award size={12} className="text-indigo-500" /> Cambridge
            </span>
            <button
              onClick={() => setSelectedLevel('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                selectedLevel === 'all'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All
            </button>
            {CAMBRIDGE_COURSES.map((c) => {
              const isSelected = selectedLevel === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedLevel(isSelected ? 'all' : c.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-slate-800/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1 min-w-[92px]">
              <GraduationCap size={12} className="text-amber-500" /> Grades
            </span>
            {ALL_GRADES.map((grade) => {
              const isSelected = selectedLevel === grade;
              return (
                <button
                  key={grade}
                  onClick={() => setSelectedLevel(isSelected ? 'all' : grade)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                    isSelected
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-slate-800/70 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  {grade}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1 min-w-[92px]">
              <BookOpen size={12} className="text-emerald-500" /> Global
            </span>
            {GLOBAL_SUCCESS_LEVELS.map((gs) => {
              const isSelected = selectedLevel === gs.id;
              return (
                <button
                  key={gs.id}
                  onClick={() => setSelectedLevel(isSelected ? 'all' : gs.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 border ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-300 border-slate-200/80 dark:border-slate-700'
                  }`}
                >
                  {gs.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results Header Info */}
      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-500 dark:text-slate-400 px-1 font-medium tabular-nums">
        <div>
          Showing <span className="font-bold text-slate-900 dark:text-white">{sortedGames.length}</span> {sortedGames.length === 1 ? 'game' : 'games'}
          {selectedLevel !== 'all' && (
            <span> in <span className="text-indigo-600 dark:text-indigo-400 font-semibold">{selectedLevel}</span></span>
          )}
          {filterType !== 'all' && (
            <span> · {getTemplateInfo(filterType).title}</span>
          )}
        </div>
        <div className="text-slate-400">
          Sorted by:{' '}
          <span className="text-slate-700 dark:text-slate-200 font-semibold">
            {sortBy === 'media' ? 'GIFs & Images First' :
             sortBy === 'plays-desc' ? 'Most Played' :
             sortBy === 'latest' ? 'Latest Published' :
             sortBy === 'grade-asc' ? 'Grade (1 to 12)' :
             sortBy === 'cambridge-asc' ? 'Cambridge (Starters to IELTS)' :
             sortBy === 'questions-desc' ? 'Most Questions' :
             sortBy === 'title-asc' ? 'Title (A - Z)' : 'Oldest'}
          </span>
        </div>
      </div>

      {/* Games Grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div>
          <p className="mt-4 text-slate-500 text-sm font-semibold">Loading community games...</p>
        </div>
      ) : sortedGames.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-dashed border-slate-200 dark:border-slate-700">
          <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-5">
            <Search className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">No games found</h3>
          <p className="text-slate-500 text-sm max-w-md mx-auto mb-6">
            {onlyMyGames
              ? "You haven't published any games to the Community yet. Go to 'My Games' and toggle 'Publish to Community' to share your work!"
              : selectedLevel !== 'all'
              ? `No games found matching ${selectedLevel}. Try switching to another grade, Cambridge course, or clear filters.`
              : "Try adjusting your search terms or filters to find what you're looking for."}
          </p>
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="px-5 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-sm rounded-xl hover:bg-indigo-600 dark:hover:bg-indigo-500 dark:hover:text-white transition-colors cursor-pointer"
            >
              Show All Community Games
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {sortedGames.map((game) => {
            const info = getTemplateInfo(game.gameType);
            const isOwner = isGameOwnedByUser(game, user);
            const isFresh = isRecentGame(game);
            const badge = getGameDisplayBadge(game);
            const itemCount =
              game.universalItems?.length ||
              game.customQuestions?.length ||
              game.questions?.length ||
              game.customSentences?.length ||
              game.sentences?.length ||
              game.cards?.length ||
              10;
            const itemUnit =
              game.gameType === "bubble-sentence-pro" && (game.customSentences?.length || game.sentences?.length)
                ? "Sentences"
                : game.gameType === "flashcards-match"
                ? "Cards"
                : "Qs";
            const creatorLabel = (game.creatorName || "Community Teacher").trim();
            const creatorInitial = creatorLabel.charAt(0).toUpperCase() || "T";
            const canAdminDeleteOtherGame = isAdmin && !isOwner;
            const canAdminUnpublishOwnGame = isAdmin && isOwner;
            const playCount = getGamePlayCount(game);

            return (
              <div
                key={game.id}
                className="perf-card group bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/60 flex flex-col cursor-pointer relative"
                onClick={() => {
                  openGameInNewTab(game, undefined, { source: 'community', launchedBy: user });
                }}
              >
                {/* Media Showcase Stage — GIF-first question photo or clean game-mode art cover */}
                <div className="aspect-[16/10] bg-slate-100 dark:bg-slate-800 flex items-center justify-center relative overflow-hidden border-b border-slate-100 dark:border-slate-800">
                  <GameThumbnail
                    gameType={game.gameType}
                    info={info}
                    game={game}
                    showGifBadge={true}
                    variant="community"
                  />

                  {/* Clean Hover Play Overlay */}
                  <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-200 z-20">
                    <div className="px-4 py-2 bg-white text-slate-950 rounded-xl flex items-center gap-2 transform scale-95 group-hover:scale-100 transition-transform duration-200 shadow-lg font-bold text-xs tracking-tight">
                      <Play className="fill-current" size={14} />
                      <span>Play Game</span>
                    </div>
                  </div>
                </div>

                {/* Card Content Body — Title-First Clean Unboxed Typographic Hierarchy */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1.5">
                    {/* Prominent 2-line Game Topic / Title */}
                    <h3
                      {...(game.topic || game.name || game.title
                        ? { "data-no-translate": "true", "data-game-topic": "true" }
                        : {})}
                      className="font-extrabold text-[15px] text-slate-900 dark:text-white leading-snug line-clamp-2 min-h-[2.5rem] group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                      title={game.topic || game.name || game.title}
                    >
                      {game.topic || game.name || game.title || "Untitled Game"}
                    </h3>

                    {/* Unboxed Metadata Line (Game Mode · Count · Plays · Level · Status) */}
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex-wrap tabular-nums">
                      <span className="text-indigo-600 dark:text-indigo-400 font-bold truncate max-w-[120px]">
                        {info.title}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span>
                        {itemCount} {itemUnit}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                      <span
                        className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-semibold"
                        title={`Played ${playCount.toLocaleString()} ${playCount === 1 ? 'time' : 'times'}`}
                      >
                        <Play size={10} className="fill-current text-indigo-500 dark:text-indigo-400" />
                        <span>{playCount.toLocaleString()} {playCount === 1 ? 'play' : 'plays'}</span>
                      </span>
                      {badge && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-700 dark:text-slate-300 font-semibold truncate max-w-[95px]">
                            {badge.label}
                          </span>
                        </>
                      )}
                      {isOwner ? (
                        <>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">Yours</span>
                        </>
                      ) : isFresh ? (
                        <>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                          <span className="text-amber-600 dark:text-amber-400 font-bold">New</span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Footer: Creator Attribution & Actions */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                          isOwner
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {creatorInitial}
                      </div>
                      <span
                        data-no-translate="true"
                        className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate"
                        title={`Published by ${creatorLabel}`}
                      >
                        by {creatorLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canAdminUnpublishOwnGame && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGameToUnpublish(game);
                          }}
                          title="Admin Only: Unpublish your game from Community (keeps it Private in My Games)"
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 hover:bg-amber-600 text-amber-700 hover:text-white dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-600 dark:hover:text-white border border-amber-200/80 dark:border-amber-800/60 transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <EyeOff size={12} />
                          <span>Unpublish</span>
                        </button>
                      )}

                      {canAdminDeleteOtherGame && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGameToDelete(game);
                          }}
                          title="Admin Only: Delete game published by others from Community"
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white border border-rose-200/80 dark:border-rose-800/60 transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={12} />
                          <span>Delete</span>
                        </button>
                      )}

                      <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 group-hover:bg-indigo-600 text-slate-700 dark:text-slate-300 group-hover:text-white flex items-center justify-center transition-colors">
                        <Play size={13} className="ml-0.5 fill-current" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin-Only Community Game Deletion Modal */}
      {isAdmin && gameToDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isDeletingGame && setGameToDelete(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 border border-rose-200 dark:border-rose-800/60">
                <Trash2 size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-black uppercase tracking-wider mb-1 border border-rose-200/70 dark:border-rose-800/50">
                  <ShieldAlert size={11} /> Admin Function Only
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
                  Delete Community Game?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  You are removing a game published by another user from the public Community Hub.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/70 rounded-2xl p-3.5 border border-slate-200/70 dark:border-slate-700/70 flex flex-col gap-1">
              <div
                {...(gameToDelete.topic || gameToDelete.name || gameToDelete.title
                  ? { "data-no-translate": "true", "data-game-topic": "true" }
                  : {})}
                className="text-sm font-extrabold text-slate-900 dark:text-white truncate"
              >
                {gameToDelete.topic || gameToDelete.name || gameToDelete.title || "Untitled Game"}
              </div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span>{getTemplateInfo(gameToDelete.gameType).title}</span>
                <span>·</span>
                <span data-no-translate="true">Published by {gameToDelete.creatorName || "Community User"}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDeletingGame}
                onClick={() => setGameToDelete(null)}
                className="px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingGame}
                onClick={handleConfirmAdminDelete}
                className="px-4 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/20 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={15} />
                <span>{isDeletingGame ? "Deleting..." : "Delete Game"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Community Unpublish Own Game Modal */}
      {isAdmin && gameToUnpublish && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !isUnpublishingGame && setGameToUnpublish(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200 dark:border-amber-800/60">
                <EyeOff size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider mb-1 border border-amber-200/70 dark:border-amber-800/50">
                  <ShieldAlert size={11} /> Admin Function Only
                </div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white leading-snug">
                  Unpublish From Community?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  This removes your game from the public Community Hub. It will stay safely saved as Private in your My Games library.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/70 rounded-2xl p-3.5 border border-slate-200/70 dark:border-slate-700/70 flex flex-col gap-1">
              <div
                {...(gameToUnpublish.topic || gameToUnpublish.name || gameToUnpublish.title
                  ? { "data-no-translate": "true", "data-game-topic": "true" }
                  : {})}
                className="text-sm font-extrabold text-slate-900 dark:text-white truncate"
              >
                {gameToUnpublish.topic || gameToUnpublish.name || gameToUnpublish.title || "Untitled Game"}
              </div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span>{getTemplateInfo(gameToUnpublish.gameType).title}</span>
                <span>·</span>
                <span>Will remain Private in My Games</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isUnpublishingGame}
                onClick={() => setGameToUnpublish(null)}
                className="px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUnpublishingGame}
                onClick={handleConfirmAdminUnpublish}
                className="px-4 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm text-white bg-amber-600 hover:bg-amber-700 shadow-md shadow-amber-600/20 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <EyeOff size={15} />
                <span>{isUnpublishingGame ? "Unpublishing..." : "Unpublish Game"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Action Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-slate-700 flex items-center gap-2.5 text-xs sm:text-sm font-bold">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Game Mode Selection Modal */}
      <GameModeModal 
        isOpen={Boolean(modeModalGame)}
        gameData={modeModalGame}
        onClose={() => setModeModalGame(null)}
        onSelectMode={(mode, adaptedData) => {
          setModeModalGame(null);
          openGameInNewTab(adaptedData, mode, { source: 'community', launchedBy: user });
        }}
      />
    </div>
  );
}
