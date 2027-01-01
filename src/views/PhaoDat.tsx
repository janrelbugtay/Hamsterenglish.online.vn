import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Crown,
  Edit3,
  Home,
  Music,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { ViewState } from "../types";
import { persistUserGameToCloudAndCache } from "../utils/platformCache";
import { parseOptionContent } from "../utils/mediaAndPresets";
import { FullscreenButton } from "../components/FullscreenButton";
import { GameModeModal } from "../components/GameModeModal";
import { UnifiedStudyMode } from "../components/UnifiedStudyMode";
import {
  PhaoDatQuestionOrder,
  PhaoDatTreasureLobby,
} from "../components/phaoDat/PhaoDatTreasureLobby";
import { PhaoDatGameEditor } from "../components/phaoDat/PhaoDatGameEditor";
import { ClayDropAndJudgeStage } from "../components/phaoDat/ClayDropAndJudgeStage";
import {
  ActivePowerUpTag,
  CourtyardRoamingDog,
  CourtyardWindLeavesLayer,
  EnhancedWindMeter,
  PowerUpRevealBanner,
  RealCharacterPatting2D,
  RealCharacterThrowPose2D,
} from "../components/phaoDat/PhaoDatAnimations2D";
import {
  BAAMBOOZLE_POWERUPS,
  ClayDropOutcome,
  ClayTile,
  estimateWindRisk,
  formatMeters,
  getPhaoDatCharacter,
  MUD_TYPES,
  MudType,
  PHAO_DAT_CHARACTERS,
  PHAO_DAT_SAMPLE_QUESTIONS,
  PHAO_DAT_SPRITES,
  PhaoDatGameData,
  PhaoDatQuestion,
  PhaoDatTeam,
  phaoDatSfx,
  preloadPhaoDatRoster,
  rollMudQualityPercent,
  rollRandomThrowPowerUp,
  simulateClayDrop,
  SPECIAL_EVENTS,
  ThrowPowerUp,
} from "../components/phaoDat/phaoDatData";
import phaoDatCourtyardBg from "../assets/images/phao_dat_courtyard_bg_1798556940507.jpg";

type ScreenMode = "setup" | "menu" | "study" | "playing" | "end";
type TurnPhase =
  | "IDLE"
  | "QUESTION"
  | "POWERUP"
  | "MAKING"
  | "AIM_HEIGHT"
  | "DROPPING";

interface ClayParticle {
  id: string;
  tx: number;
  ty: number;
  size: number;
  rot: number;
  isDust: boolean;
}

/** Smooth live rolling meter counter with pop highlight whenever a team's score changes */
const LiveMeterScore: React.FC<{ value: number; className?: string }> = ({
  value,
  className = "",
}) => {
  const [displayed, setDisplayed] = useState<number>(value);
  const [popping, setPopping] = useState<boolean>(false);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    if (Math.abs(value - startVal) < 0.01) {
      setDisplayed(value);
      return;
    }
    prevRef.current = value;
    setPopping(true);
    const startTime = performance.now();
    const duration = 560;
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = Math.round((startVal + (value - startVal) * eased) * 10) / 10;
      setDisplayed(cur);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayed(value);
      }
    };
    rafId = window.requestAnimationFrame(step);
    const popTimer = window.setTimeout(() => setPopping(false), 680);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(popTimer);
    };
  }, [value]);

  return (
    <span
      className={`inline-block tabular-nums transition-transform duration-200 ${
        popping ? "scale-125 text-yellow-200" : "scale-100"
      } ${className}`}
    >
      {formatMeters(displayed)}
    </span>
  );
};

function normalizeIncomingQuestions(initialGame: any): PhaoDatQuestion[] {
  const rawList = Array.isArray(initialGame?.customQuestions) && initialGame.customQuestions.length > 0
    ? initialGame.customQuestions
    : Array.isArray(initialGame?.questions) && initialGame.questions.length > 0
    ? initialGame.questions
    : [];

  if (rawList.length > 0) {
    return rawList.map((q: any, idx: number) => {
      const opts: string[] = Array.isArray(q.options) && q.options.length >= 2
        ? q.options.map((o: any) => String(o ?? ""))
        : [
            String(q.answer || q.correctAnswer || "Option A"),
            "Option B",
            "Option C",
            "Option D",
          ];
      let ansIdx = 0;
      if (typeof q.answerIndex === "number" && q.answerIndex >= 0 && q.answerIndex < opts.length) {
        ansIdx = q.answerIndex;
      } else if (typeof q.correct === "number" && q.correct >= 0 && q.correct < opts.length) {
        ansIdx = q.correct;
      } else if (typeof q.correctAnswer === "string") {
        const found = opts.findIndex((o) => o.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase());
        if (found >= 0) ansIdx = found;
      }
      return {
        id: q.id || `q_${Date.now()}_${idx}`,
        text: String(q.text || q.question || ""),
        image: q.image || q.imageUrl || undefined,
        options: opts,
        answerIndex: ansIdx,
        category: q.category || initialGame?.topic || "General English",
        difficulty: q.difficulty || "Medium",
        points: typeof q.points === "number" ? q.points : 100,
      };
    });
  }

  // Fallback for flashcard sets adapted into Pháo Đất
  if (Array.isArray(initialGame?.cards) && initialGame.cards.length > 0) {
    const cards = initialGame.cards;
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
        id: `fc_${Date.now()}_${idx}`,
        text: String(card.definition || card.back || "What matches this card?"),
        image: card.image || card.imageUrl || undefined,
        options: allOpts,
        answerIndex: Math.max(0, allOpts.indexOf(correctText)),
        category: initialGame?.topic || "Vocabulary",
        difficulty: "Medium",
        points: 100,
      };
    });
  }

  return [];
}

export function PhaoDat({
  onViewChange,
  initialGame,
}: {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}) {
  const { user } = useAuth();

  // ==========================================
  // 1. GAME DATA & SCREEN ROUTING (Matches Push Wars / Sumo / Mystery Box)
  // ==========================================
  const initialNormalizedQuestions = useMemo(
    () => normalizeIncomingQuestions(initialGame),
    [initialGame]
  );

  const hasInitialQuestions = initialNormalizedQuestions.length > 0;

  const [activeGame, setActiveGame] = useState<PhaoDatGameData>(() => ({
    id: initialGame?.id || `phao_dat_${Date.now()}`,
    title:
      initialGame?.title ||
      initialGame?.name ||
      initialGame?.topic ||
      "",
    folderId: initialGame?.folderId || "",
    topic: initialGame?.topic || initialGame?.title || initialGame?.name || "",
    classLevel: initialGame?.classLevel || initialGame?.className || "",
    questions: hasInitialQuestions ? initialNormalizedQuestions : [],
    isPublic: Boolean(initialGame?.isPublic),
  }));

  const [screen, setScreen] = useState<ScreenMode>(() =>
    initialGame?.editMode ? "setup" : "menu"
  );

  const [questionOrder, setQuestionOrder] = useState<PhaoDatQuestionOrder>("ordered");
  const [hasCustomDeck, setHasCustomDeck] = useState<boolean>(hasInitialQuestions);
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [showModeModal, setShowModeModal] = useState(false);
  const [isCreatingNewGame, setIsCreatingNewGame] = useState(false);
  const [previousGameBeforeNew, setPreviousGameBeforeNew] = useState<{
    game: PhaoDatGameData;
    hasCustomDeck: boolean;
    questionLimit: number;
  } | null>(null);

  // Sync if initialGame changes externally
  useEffect(() => {
    if (!initialGame) return;
    const normalized = normalizeIncomingQuestions(initialGame);
    setActiveGame({
      id: initialGame.id || `phao_dat_${Date.now()}`,
      title:
        initialGame.title ||
        initialGame.name ||
        initialGame.topic ||
        "",
      folderId: initialGame.folderId || "",
      topic: initialGame.topic || initialGame.title || initialGame.name || "",
      classLevel: initialGame.classLevel || initialGame.className || "",
      questions: normalized.length > 0 ? normalized : [],
      isPublic: Boolean(initialGame.isPublic),
    });
    setHasCustomDeck(normalized.length > 0);
    if (normalized.length > 0) {
      setSelectedQuestionLimit(normalized.length);
    }
    if (initialGame.editMode) {
      setScreen("setup");
    } else {
      setScreen("menu");
    }
  }, [initialGame]);

  // Load user folders for Game Setup
  useEffect(() => {
    if (!user?.uid) return;
    let active = true;
    getDoc(doc(db, "users", user.uid))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const userFolders = snap.data()?.folders;
        if (Array.isArray(userFolders)) {
          setFolders(
            userFolders
              .filter((f: any) => f && f.id && f.name)
              .map((f: any) => ({ id: String(f.id), name: String(f.name) }))
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid]);

  const savingGameRef = useRef(false);
  const handleCreateNewGame = () => {
    setPreviousGameBeforeNew({
      game: activeGame,
      hasCustomDeck,
      questionLimit: selectedQuestionLimit,
    });
    setIsCreatingNewGame(true);
    setActiveGame({
      id: `phao_dat_${Date.now()}`,
      title: "",
      folderId: "",
      topic: "",
      classLevel: "",
      questions: [],
      isPublic: false,
    });
    setScreen("setup");
  };

  const handleSaveGame = async (updatedGame: PhaoDatGameData) => {
    const creatingNew = isCreatingNewGame;
    setActiveGame(updatedGame);
    const hasQs = updatedGame.questions.length > 0;
    setHasCustomDeck(hasQs);
    if (hasQs) {
      setSelectedQuestionLimit(updatedGame.questions.length);
    }
    if (savingGameRef.current) {
      setIsCreatingNewGame(false);
      setPreviousGameBeforeNew(null);
      setScreen("menu");
      return;
    }
    savingGameRef.current = true;
    try {
      const isPublicBool = Boolean(updatedGame.isPublic);
      const now = new Date().toISOString();
      const gameToSave = JSON.parse(
        JSON.stringify({
          name: updatedGame.topic || updatedGame.title || "Pháo Đất Challenge",
          title: updatedGame.title || updatedGame.topic || "Pháo Đất Challenge",
          folderId: updatedGame.folderId || "",
          topic: updatedGame.topic || updatedGame.title || "Pháo Đất Challenge",
          className: updatedGame.classLevel || "",
          gameType: "phao-dat",
          originalGameType: "phao-dat",
          customQuestions: updatedGame.questions,
          userId: user?.uid || "local-user",
          creatorName:
            user?.displayName || user?.email?.split("@")[0] || "Teacher",
          creatorEmail: user?.email || "",
          updatedAt: now,
          publishedAt: isPublicBool
            ? now
            : creatingNew
            ? null
            : initialGame?.publishedAt || null,
          createdAt: creatingNew ? now : initialGame?.createdAt || now,
          isPublic: isPublicBool,
        })
      );

      const saved = await persistUserGameToCloudAndCache(db, user, gameToSave, {
        existingGame: creatingNew ? undefined : initialGame,
      });
      if (saved?.id) {
        setActiveGame((prev) => ({
          ...prev,
          id: saved.id,
        }));
      }
    } catch {
      // Offline / permission fallback — local state already updated
    } finally {
      savingGameRef.current = false;
      setIsCreatingNewGame(false);
      setPreviousGameBeforeNew(null);
      setScreen("menu");
    }
  };

  // ==========================================
  // 2. LOBBY & GAME SETTINGS (1-10 Teams, Push Wars–Style Champions)
  // ==========================================
  const [numPlayers, setNumPlayers] = useState<number>(2);
  const [playerNames, setPlayerNames] = useState<string[]>([
    "Red Dragons",
    "Jade Tigers",
    "Blue Lions",
    "Pink Phoenix",
    "Golden Thunder",
    "Sunset Hawks",
    "Lotus Stars",
    "Bamboo Bears",
    "River Otters",
    "Storm Eagles",
  ]);
  const [teamAvatars, setTeamAvatars] = useState<number[]>([
    1, 2, 3, 4, 5, 6, 1, 2, 3, 4,
  ]);
  const [selectedQuestionLimit, setSelectedQuestionLimit] = useState<number>(
    hasInitialQuestions ? initialNormalizedQuestions.length : 0
  );
  const [timerMinutes, setTimerMinutes] = useState<number>(0);
  const [gameSecondsLeft, setGameSecondsLeft] = useState<number>(0);
  const answerBonusPoints = true;
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [soundVolume, setSoundVolume] = useState<number>(0.75);
  const [musicEnabled, setMusicEnabled] = useState<boolean>(true);

  const enablePowerUpTiles = true;
  const enableSpecialEvents = true;

  useEffect(() => {
    phaoDatSfx.muted = soundMuted;
    phaoDatSfx.volume = soundVolume;
    phaoDatSfx.musicEnabled = musicEnabled;
  }, [soundMuted, soundVolume, musicEnabled]);

  // Joyful Vietnamese village festival background music while playing in the arena
  useEffect(() => {
    if (screen === "playing" && musicEnabled && !soundMuted) {
      phaoDatSfx.startFestivalMusic();
    } else {
      phaoDatSfx.stopFestivalMusic();
    }
    return () => {
      phaoDatSfx.stopFestivalMusic();
    };
  }, [screen, musicEnabled, soundMuted]);

  // ==========================================
  // 3. LIVE ARENA STATE (3-STAGE MAKING -> LIFTING -> SLAMMING)
  // ==========================================
  const [teams, setTeams] = useState<PhaoDatTeam[]>([]);
  const [tiles, setTiles] = useState<ClayTile[]>([]);
  const [currentTeamIdx, setCurrentTeamIdx] = useState<number>(0);
  const [turnPhase, setTurnPhase] = useState<TurnPhase>("IDLE");
  const [activeTile, setActiveTile] = useState<ClayTile | null>(null);

  // Stage: Choose Mud & Make (Nặn Pháo)
  const [selectedMud, setSelectedMud] = useState<MudType>(MUD_TYPES[1]);
  const [rolledMudPercent, setRolledMudPercent] = useState<number>(100);
  const lastTeamPercentRef = useRef<Record<number, number>>({});
  const [moldProgress, setMoldProgress] = useState<number>(0);
  const [moldPats, setMoldPats] = useState<number>(0);
  const [patPulse, setPatPulse] = useState<boolean>(false);
  const [clayDroplets, setClayDroplets] = useState<ClayParticle[]>([]);

  // Stage: Throw Height 1-10 & Wind Physics Drop + Automatic Turn Power-Up
  const [throwHeight, setThrowHeight] = useState<number>(6);
  const [activePowerUp, setActivePowerUp] = useState<ThrowPowerUp | null>(null);
  const [dropOutcome, setDropOutcome] = useState<ClayDropOutcome | null>(null);
  const [screenShake, setScreenShake] = useState<boolean>(false);

  // Live Courtyard Wind Simulation (4 - 44 km/h)
  const [windSpeed, setWindSpeed] = useState<number>(14);
  const [windDir, setWindDir] = useState<1 | -1>(1);

  // Shuffled question deck drawn when clicking a standing player icon
  const [questionQueue, setQuestionQueue] = useState<PhaoDatQuestion[]>([]);
  const [questionCursor, setQuestionCursor] = useState<number>(0);
  const [activeQuestion, setActiveQuestion] = useState<PhaoDatQuestion | null>(null);

  // Question / PowerUp resolution
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerStatus, setAnswerStatus] = useState<"CORRECT" | "WRONG" | "REVEALED" | null>(null);
  const [powerUpResolvedMsg, setPowerUpResolvedMsg] = useState<string>("");
  const [confettiActive, setConfettiActive] = useState<boolean>(false);
  const [floatingScore, setFloatingScore] = useState<{ teamIdx: number; label: string } | null>(null);

  const timersRef = useRef<number[]>([]);
  const moldIntervalRef = useRef<number | null>(null);
  const moldEnteredAimRef = useRef<boolean>(false);
  const roamingDogPosRef = useRef<{ x: number; dir: 1 | -1 }>({ x: -0.75, dir: 1 });

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (moldIntervalRef.current) {
      window.clearInterval(moldIntervalRef.current);
      moldIntervalRef.current = null;
    }
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const randomizeWind = useCallback(() => {
    // Rich tactical spread across Calm (5-12), Breezy (13-21), Gusty (22-32), and Strong Gale (33-44)
    const buckets = [
      () => Math.floor(Math.random() * 8) + 5,
      () => Math.floor(Math.random() * 9) + 13,
      () => Math.floor(Math.random() * 11) + 22,
      () => Math.floor(Math.random() * 12) + 33,
    ];
    const pick = buckets[Math.floor(Math.random() * buckets.length)];
    setWindSpeed(pick());
    setWindDir(Math.random() > 0.5 ? 1 : -1);
  }, []);

  const allQuestionsDB = activeGame.questions;

  const effectiveTileCount = useMemo(() => {
    const totalAvailable = allQuestionsDB.length;
    if (totalAvailable <= 0) return 0;
    const desired = selectedQuestionLimit > 0 ? selectedQuestionLimit : totalAvailable;
    return Math.min(Math.max(1, desired), totalAvailable);
  }, [selectedQuestionLimit, allQuestionsDB.length]);

  const startNewGame = useCallback(() => {
    const playableDeck =
      allQuestionsDB.length > 0 ? allQuestionsDB : PHAO_DAT_SAMPLE_QUESTIONS;
    clearAllTimers();
    phaoDatSfx.playSelect();

    const safeCount = Math.min(10, Math.max(1, numPlayers));
    const initialTeams: PhaoDatTeam[] = Array.from({ length: safeCount }, (_, i) => {
      const charMeta = getPhaoDatCharacter(teamAvatars[i] || ((i % 6) + 1));
      return {
        id: `team_${i + 1}`,
        name: playerNames[i]?.trim() || `Team ${i + 1}`,
        color: charMeta.color,
        avatarId: charMeta.id,
        score: 0,
        bestDropMeters: 0,
        correct: 0,
        wrong: 0,
        streak: 0,
      };
    });

    preloadPhaoDatRoster(
      initialTeams.map((t) => t.avatarId),
      { includePoses: true, includeShared: true }
    );

    const orderedDeck =
      questionOrder === "random"
        ? [...playableDeck].sort(() => Math.random() - 0.5)
        : [...playableDeck];
    const tileTotal = Math.max(1, effectiveTileCount || orderedDeck.length);

    // Assign ~15% Baamboozle Mystery Power-Up tiles (meter-based)
    const powerUpTileIndices = new Set<number>();
    if (enablePowerUpTiles) {
      const pCount = Math.max(1, Math.floor(tileTotal * 0.15));
      while (powerUpTileIndices.size < pCount) {
        powerUpTileIndices.add(Math.floor(Math.random() * tileTotal));
      }
    }

    let qPointer = 0;
    const builtTiles: ClayTile[] = Array.from({ length: tileTotal }, (_, i) => {
      if (powerUpTileIndices.has(i)) {
        const powerUp =
          BAAMBOOZLE_POWERUPS[Math.floor(Math.random() * BAAMBOOZLE_POWERUPS.length)];
        return {
          number: i + 1,
          shapeIndex: i % 3,
          slammed: false,
          question: null,
          specialEvent: null,
          powerUp,
        };
      }
      const q = orderedDeck[qPointer % orderedDeck.length];
      qPointer += 1;
      const specialEvent =
        enableSpecialEvents && Math.random() < 0.22
          ? SPECIAL_EVENTS[Math.floor(Math.random() * SPECIAL_EVENTS.length)]
          : null;
      return {
        number: i + 1,
        shapeIndex: i % 3,
        slammed: false,
        question: q,
        specialEvent,
        powerUp: null,
      };
    });

    lastTeamPercentRef.current = {};
    setTeams(initialTeams);
    setTiles(builtTiles);
    setQuestionQueue(orderedDeck);
    setQuestionCursor(0);
    setActiveQuestion(null);
    setCurrentTeamIdx(0);
    setTurnPhase("IDLE");
    setActiveTile(null);
    setActivePowerUp(null);
    setRolledMudPercent(100);
    setDropOutcome(null);
    setSelectedMud(MUD_TYPES[1]);
    setThrowHeight(6);
    setSelectedOption(null);
    setAnswerStatus(null);
    setPowerUpResolvedMsg("");
    setConfettiActive(false);
    setGameSecondsLeft(timerMinutes > 0 ? timerMinutes * 60 : 0);
    randomizeWind();
    setScreen("playing");
  }, [
    allQuestionsDB,
    clearAllTimers,
    effectiveTileCount,
    enablePowerUpTiles,
    enableSpecialEvents,
    numPlayers,
    playerNames,
    questionOrder,
    randomizeWind,
    teamAvatars,
    timerMinutes,
  ]);

  // Overall Match Countdown Timer (when Game Time slider > OFF)
  useEffect(() => {
    if (screen !== "playing" || timerMinutes <= 0) return;
    if (gameSecondsLeft <= 0) {
      clearAllTimers();
      phaoDatSfx.playFanfare();
      setConfettiActive(true);
      setScreen("end");
      return;
    }
    const id = window.setInterval(() => {
      setGameSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, timerMinutes, gameSecondsLeft, clearAllTimers]);

  const activeTeamIdx = currentTeamIdx;
  const activeTeam = teams[activeTeamIdx] || teams[0];

  const teamRankMap = useMemo(() => {
    const sorted = [...teams].sort((a, b) => b.score - a.score || b.bestDropMeters - a.bestDropMeters);
    const map: Record<string, number> = {};
    sorted.forEach((t, i) => {
      map[t.id] = i + 1;
    });
    return map;
  }, [teams]);

  const flashScoreDelta = useCallback((teamIdx: number, label: string) => {
    setFloatingScore({ teamIdx, label });
    window.setTimeout(() => {
      setFloatingScore((prev) => (prev?.teamIdx === teamIdx ? null : prev));
    }, 1800);
  }, []);

  // ==========================================
  // 4. STANDING PLAYER -> QUESTION -> MUD TABLE -> MAKE -> THROW (1-10) -> DROP & JUDGE
  // ==========================================
  const handleStartPlayerQuestion = (teamIdx: number) => {
    if (turnPhase !== "IDLE" || teamIdx !== activeTeamIdx) return;
    clearAllTimers();
    phaoDatSfx.playSelect();

    const deck = questionQueue.length > 0 ? questionQueue : allQuestionsDB;
    const nextQ = deck[questionCursor % deck.length];
    setQuestionCursor((c) => c + 1);
    setCurrentTeamIdx(teamIdx);
    setActiveQuestion(nextQ);
    setActiveTile(null);
    setActivePowerUp(null);
    setDropOutcome(null);
    setSelectedOption(null);
    setAnswerStatus(null);
    setPowerUpResolvedMsg("");
    setTurnPhase("QUESTION");
  };

  const awardQuestionOutcome = (isCorrect: boolean) => {
    if (isCorrect) {
      setAnswerStatus("CORRECT");
      const curTeamScore = teams[activeTeamIdx]?.score ?? 0;
      const leaderScore = teams.reduce((mx, t) => Math.max(mx, t.score), 0);
      const rolledPct = rollMudQualityPercent({
        lastPercent: lastTeamPercentRef.current[activeTeamIdx] ?? null,
        deficitFromLeader: Math.max(0, leaderScore - curTeamScore),
      });
      lastTeamPercentRef.current[activeTeamIdx] = rolledPct;
      setRolledMudPercent(rolledPct);
      // In some cases (~45% when rolledPct > 0), players also win a Power-Up together with the %!
      const wonPowerUp = rolledPct > 0 ? rollRandomThrowPowerUp(0.45) : null;
      setActivePowerUp(wonPowerUp);

      if (rolledPct === 0) {
        phaoDatSfx.playDogBark();
      } else if (wonPowerUp || rolledPct >= 90) {
        phaoDatSfx.playPowerUpReveal();
      } else {
        phaoDatSfx.playCorrect();
      }

      if (wonPowerUp?.id === "lucky-breeze") {
        // Lucky Breeze immediately calms courtyard wind into a favorable gentle tailwind!
        setWindSpeed(Math.floor(Math.random() * 3) + 9);
        setWindDir(Math.random() > 0.5 ? 1 : -1);
      } else {
        randomizeWind();
      }

      setTeams((prev) =>
        prev.map((t, idx) =>
          idx === activeTeamIdx
            ? { ...t, correct: t.correct + 1, streak: t.streak + 1 }
            : t
        )
      );
    } else {
      // Wrong answer ends the turn with 0.0m, next team goes
      setAnswerStatus("WRONG");
      setActivePowerUp(null);
      setRolledMudPercent(0);
      phaoDatSfx.playWrong();
      setTeams((prev) =>
        prev.map((t, idx) =>
          idx === activeTeamIdx
            ? { ...t, wrong: t.wrong + 1, streak: 0 }
            : t
        )
      );
      flashScoreDelta(activeTeamIdx, "0.0 m");
    }
  };

  const handleCheckAnswer = () => {
    if (!activeQuestion || answerStatus !== null) return;
    if (selectedOption !== null) {
      const isCorrect = selectedOption === activeQuestion.answerIndex;
      awardQuestionOutcome(isCorrect);
    } else {
      phaoDatSfx.playSelect();
      setAnswerStatus("REVEALED");
    }
  };

  const handleQuickGrade = (isCorrect: boolean) => {
    awardQuestionOutcome(isCorrect);
  };

  const handleStartShaping = () => {
    clearAllTimers();
    phaoDatSfx.playTilePick();
    // Advance one turn slot automatically without a mud table
    const nextSlot = tiles.find((t) => !t.slammed) || null;
    if (nextSlot) {
      setActiveTile(nextSlot);
      setTiles((prev) =>
        prev.map((t) => (t.number === nextSlot.number ? { ...t, slammed: true } : t))
      );
    } else {
      setActiveTile(null);
    }
    setDropOutcome(null);
    setPowerUpResolvedMsg("");
    startMakingClay();
  };

  const spawnDroplets = useCallback((count = 7) => {
    const drops: ClayParticle[] = Array.from({ length: count }, (_, idx) => {
      const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const dist = 35 + Math.random() * 55;
      return {
        id: `drop_${Date.now()}_${idx}_${Math.random()}`,
        tx: Math.cos(angle) * dist,
        ty: Math.sin(angle) * dist - 15,
        size: 7 + Math.random() * 7,
        rot: Math.random() * 240 - 120,
        isDust: idx % 3 === 0,
      };
    });
    setClayDroplets(drops);
  }, []);

  const enterAimHeightStage = useCallback(() => {
    if (moldEnteredAimRef.current) return;
    moldEnteredAimRef.current = true;
    if (moldIntervalRef.current) {
      window.clearInterval(moldIntervalRef.current);
      moldIntervalRef.current = null;
    }
    phaoDatSfx.playLiftHeave();
    setThrowHeight(6);
    setTurnPhase("AIM_HEIGHT");
  }, []);

  const startMakingClay = useCallback(() => {
    clearAllTimers();
    const defaultMud = MUD_TYPES[1];
    const targetPct = Math.max(0, Math.min(100, rolledMudPercent));
    moldEnteredAimRef.current = false;
    setSelectedMud(defaultMud);
    setMoldProgress(0);
    setMoldPats(0);
    setClayDroplets([]);
    setTurnPhase("MAKING");

    // 0% roll: mud stays unshaped at 0% briefly, then advances straight to throwing!
    if (targetPct <= 0) {
      phaoDatSfx.playDogBark();
      scheduleTimeout(() => enterAimHeightStage(), 950);
      return;
    }

    phaoDatSfx.playMudSquish();
    spawnDroplets(7);

    let step = 1;
    // Scale step size so every target percentage (10%..100%) animates smoothly in ~1.2s–2.2s and stops cleanly at targetPct!
    const autoStep = Math.max(3, Math.ceil(targetPct / 8));
    moldIntervalRef.current = window.setInterval(() => {
      step += 1;
      if (step % 2 === 0) {
        phaoDatSfx.playClayPat(step);
        setPatPulse(true);
        spawnDroplets(5);
        window.setTimeout(() => setPatPulse(false), 140);
      }
      setMoldProgress((prev) => {
        const next = Math.min(targetPct, prev + autoStep);
        if (next >= targetPct) {
          if (moldIntervalRef.current) {
            window.clearInterval(moldIntervalRef.current);
            moldIntervalRef.current = null;
          }
          scheduleTimeout(() => enterAimHeightStage(), 640);
        }
        return next;
      });
    }, 240);
  }, [clearAllTimers, enterAimHeightStage, rolledMudPercent, scheduleTimeout, spawnDroplets]);

  const handlePatClay = useCallback(() => {
    if (turnPhase !== "MAKING") return;
    const targetPct = Math.max(0, Math.min(100, rolledMudPercent));
    if (targetPct <= 0) {
      enterAimHeightStage();
      return;
    }
    setMoldPats((prev) => {
      const next = prev + 1;
      phaoDatSfx.playClayPat(next);
      return next;
    });
    setPatPulse(true);
    spawnDroplets(8);
    window.setTimeout(() => setPatPulse(false), 150);

    const patGain = Math.max(8, Math.ceil(targetPct / 4));
    setMoldProgress((prev) => {
      const next = Math.min(targetPct, prev + patGain);
      if (next >= targetPct) {
        if (moldIntervalRef.current) {
          window.clearInterval(moldIntervalRef.current);
          moldIntervalRef.current = null;
        }
        scheduleTimeout(() => enterAimHeightStage(), 520);
      }
      return next;
    });
  }, [enterAimHeightStage, rolledMudPercent, scheduleTimeout, spawnDroplets, turnPhase]);

  const handleLaunchClayDrop = useCallback(() => {
    if (turnPhase !== "AIM_HEIGHT") return;
    clearAllTimers();
    const outcome = simulateClayDrop({
      height: throwHeight,
      windSpeed,
      windDir,
      mud: selectedMud,
      moldQuality: rolledMudPercent,
      specialEvent: activeTile?.specialEvent || null,
      allowBonus: answerBonusPoints,
      activePowerUp,
      dogPosX: roamingDogPosRef.current.x,
      dogWalkDir: roamingDogPosRef.current.dir,
    });
    setDropOutcome(outcome);
    setTurnPhase("DROPPING");
  }, [
    activePowerUp,
    activeTile?.specialEvent,
    answerBonusPoints,
    clearAllTimers,
    rolledMudPercent,
    selectedMud,
    throwHeight,
    turnPhase,
    windDir,
    windSpeed,
  ]);

  const handleTriggerScreenShake = useCallback(() => {
    setScreenShake(true);
    window.setTimeout(() => setScreenShake(false), 480);
  }, []);

  const handleMeasurementCommitted = useCallback(
    (outcome: ClayDropOutcome) => {
      const awarded = outcome.totalMetersAwarded;
      setTeams((prev) =>
        prev.map((t, idx) =>
          idx === activeTeamIdx
            ? {
                ...t,
                score: Math.round((t.score + awarded) * 10) / 10,
                bestDropMeters: Math.max(t.bestDropMeters, outcome.measuredMeters),
              }
            : t
        )
      );
      flashScoreDelta(
        activeTeamIdx,
        awarded > 0
          ? outcome.dogDodged
            ? `+${formatMeters(awarded)} (×2!)`
            : `+${formatMeters(awarded)}`
          : "0.0 m"
      );
      if (outcome.dogDodged || (outcome.isStraight && outcome.measuredMeters >= 7.5)) {
        setConfettiActive(true);
        window.setTimeout(() => setConfettiActive(false), 2400);
      }
    },
    [activeTeamIdx, flashScoreDelta]
  );

  // Keyboard shortcuts for MAKING (Space pat) and AIM_HEIGHT (1-9, 0=10, arrows, Space drop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== "playing") return;
      if (turnPhase === "MAKING" && e.code === "Space") {
        e.preventDefault();
        handlePatClay();
      } else if (turnPhase === "AIM_HEIGHT") {
        if (e.code === "Space" || e.code === "Enter") {
          e.preventDefault();
          handleLaunchClayDrop();
        } else if (e.key >= "1" && e.key <= "9") {
          const lvl = Number(e.key);
          setThrowHeight(lvl);
          phaoDatSfx.playHeightTick(lvl);
        } else if (e.key === "0") {
          setThrowHeight(10);
          phaoDatSfx.playHeightTick(10);
        } else if (e.key === "ArrowUp" || e.key === "ArrowRight") {
          e.preventDefault();
          setThrowHeight((h) => {
            const next = Math.min(10, h + 1);
            phaoDatSfx.playHeightTick(next);
            return next;
          });
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
          e.preventDefault();
          setThrowHeight((h) => {
            const next = Math.max(1, h - 1);
            phaoDatSfx.playHeightTick(next);
            return next;
          });
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleLaunchClayDrop, handlePatClay, screen, turnPhase]);

  // ==========================================
  // 5. METER POWER-UPS & TURN PROGRESSION
  // ==========================================
  const handleApplyPowerUp = (targetIdx?: number) => {
    const p = activeTile?.powerUp;
    if (!p) return;
    const curTeam = teams[currentTeamIdx];
    if (!curTeam) return;

    const round1 = (n: number) => Math.max(0, Math.round(n * 10) / 10);

    if (p.id === "FREE_METERS") {
      phaoDatSfx.playCorrect();
      setTeams((prev) =>
        prev.map((t, i) => (i === currentTeamIdx ? { ...t, score: round1(t.score + 1.5) } : t))
      );
      flashScoreDelta(currentTeamIdx, "+1.5 m");
      setPowerUpResolvedMsg(`${curTeam.name} earned +1.5 m FREE BONUS!`);
    } else if (p.id === "LOSE_METERS") {
      phaoDatSfx.playWrong();
      setTeams((prev) =>
        prev.map((t, i) => (i === currentTeamIdx ? { ...t, score: round1(t.score - 0.5) } : t))
      );
      flashScoreDelta(currentTeamIdx, "-0.5 m");
      setPowerUpResolvedMsg(`SPLAT! ${curTeam.name} lost 0.5 m!`);
    } else if (p.id === "LUCKY_BOOST") {
      phaoDatSfx.playRecordFanfare();
      setTeams((prev) =>
        prev.map((t, i) => (i === currentTeamIdx ? { ...t, score: round1(t.score + 2.0) } : t))
      );
      flashScoreDelta(currentTeamIdx, "+2.0 m");
      setPowerUpResolvedMsg(`GOLDEN RIBBON! ${curTeam.name} gained +2.0 m!`);
    } else if (p.id === "STEAL_METERS" && targetIdx !== undefined) {
      phaoDatSfx.playCorrect();
      const target = teams[targetIdx];
      const stolen = Math.min(0.8, target.score);
      setTeams((prev) =>
        prev.map((t, i) => {
          if (i === currentTeamIdx) return { ...t, score: round1(t.score + stolen) };
          if (i === targetIdx) return { ...t, score: round1(t.score - stolen) };
          return t;
        })
      );
      flashScoreDelta(currentTeamIdx, `+${formatMeters(stolen)}`);
      setPowerUpResolvedMsg(`${curTeam.name} claimed ${formatMeters(stolen)} from ${target.name}!`);
    } else if (p.id === "SWAP_METERS" && targetIdx !== undefined) {
      phaoDatSfx.playCorrect();
      const target = teams[targetIdx];
      const myScore = curTeam.score;
      const theirScore = target.score;
      setTeams((prev) =>
        prev.map((t, i) => {
          if (i === currentTeamIdx) return { ...t, score: theirScore };
          if (i === targetIdx) return { ...t, score: myScore };
          return t;
        })
      );
      setPowerUpResolvedMsg(`${curTeam.name} swapped total meters with ${target.name}!`);
    } else if (p.id === "GIVE_GIFT" && targetIdx !== undefined) {
      phaoDatSfx.playCorrect();
      const target = teams[targetIdx];
      setTeams((prev) =>
        prev.map((t, i) => (i === targetIdx ? { ...t, score: round1(t.score + 1.0) } : t))
      );
      flashScoreDelta(targetIdx, "+1.0 m");
      setPowerUpResolvedMsg(`${curTeam.name} gifted +1.0 m to ${target.name}!`);
    }
  };

  const handleNextTurn = () => {
    clearAllTimers();
    // If wrong answer skipped shaping, consume one turn slot so game progresses cleanly
    let remainingAfter = tiles.filter((t) => !t.slammed).length;
    if (answerStatus === "WRONG" && !activeTile) {
      const nextSlot = tiles.find((t) => !t.slammed);
      if (nextSlot) {
        remainingAfter -= 1;
        setTiles((prev) =>
          prev.map((t) => (t.number === nextSlot.number ? { ...t, slammed: true } : t))
        );
      }
    }
    if (remainingAfter <= 0) {
      phaoDatSfx.playFanfare();
      setConfettiActive(true);
      setScreen("end");
      return;
    }
    setCurrentTeamIdx((prev) => (prev + 1) % Math.max(1, teams.length));
    setTurnPhase("IDLE");
    setActiveQuestion(null);
    setActiveTile(null);
    setActivePowerUp(null);
    setDropOutcome(null);
    setSelectedOption(null);
    setAnswerStatus(null);
    setPowerUpResolvedMsg("");
    randomizeWind();
  };

  // ==========================================
  // 6. RENDER: SETUP EDITOR (Exact Push Wars / Sumo / Mystery Box Editor)
  // ==========================================
  if (screen === "setup") {
    return (
      <PhaoDatGameEditor
        key={isCreatingNewGame ? `new_${activeGame.id}` : `edit_${activeGame.id}`}
        game={activeGame}
        onSave={handleSaveGame}
        onCancel={() => {
          if (isCreatingNewGame && previousGameBeforeNew) {
            setActiveGame(previousGameBeforeNew.game);
            setHasCustomDeck(previousGameBeforeNew.hasCustomDeck);
            setSelectedQuestionLimit(previousGameBeforeNew.questionLimit);
            setIsCreatingNewGame(false);
            setPreviousGameBeforeNew(null);
            setScreen("menu");
            return;
          }
          if (initialGame?.editMode) {
            onViewChange("home", { __stepBack: true });
          } else {
            setScreen("menu");
          }
        }}
        folders={folders}
      />
    );
  }

  // ==========================================
  // 7. RENDER: UNIFIED STUDY MODE
  // ==========================================
  if (screen === "study") {
    return (
      <UnifiedStudyMode
        questions={allQuestionsDB}
        onClose={() => setScreen("menu")}
        backLabel="Back to Lobby"
        title="Pháo Đất Study Mode"
        itemLabel="Question"
        containerId="phao-dat-study-container"
        zIndexClass="z-[100]"
        defaultTheme="classroom"
        autoGenerateChoices={true}
      />
    );
  }

  // ==========================================
  // 8. RENDER: TREASUREGO-STYLE PHÁO ĐẤT SETUP & TEAM CHARACTER LOBBY
  // ==========================================
  if (screen === "menu") {
    return (
      <div
        id="game-container"
        className="w-full min-h-full flex-1 relative select-none flex flex-col"
      >
        <PhaoDatTreasureLobby
          user={user}
          activeDeckTitle={activeGame.title || activeGame.topic || ""}
          questions={allQuestionsDB}
          hasCustomSelection={hasCustomDeck && allQuestionsDB.length > 0}
          questionOrder={questionOrder}
          onChangeQuestionOrder={setQuestionOrder}
          onChangeQuestionsDeck={(nextQs, nextTitle, isCustom) => {
            setActiveGame((prev) => ({
              ...prev,
              title: nextTitle,
              topic: nextTitle,
              questions: nextQs,
            }));
            setHasCustomDeck(isCustom && nextQs.length > 0);
            setSelectedQuestionLimit(nextQs.length);
          }}
          numPlayers={numPlayers}
          onChangeNumPlayers={(count) =>
            setNumPlayers(Math.min(10, Math.max(1, count)))
          }
          selectedQuestionLimit={effectiveTileCount}
          onChangeQuestionLimit={(limit) => setSelectedQuestionLimit(limit)}
          gameTimeMinutes={timerMinutes}
          onChangeGameTimeMinutes={(mins) => setTimerMinutes(mins)}
          playerNames={playerNames}
          onChangePlayerName={(idx, name) => {
            setPlayerNames((prev) => {
              const next = [...prev];
              while (next.length <= idx) next.push(`Team ${next.length + 1}`);
              next[idx] = name;
              return next;
            });
          }}
          teamAvatars={teamAvatars}
          onChangeTeamAvatar={(teamIndex, avatarId) => {
            setTeamAvatars((prev) => {
              const next = [...prev];
              while (next.length <= teamIndex) next.push((next.length % 6) + 1);
              next[teamIndex] = avatarId;
              return next;
            });
            phaoDatSfx.playSelect();
          }}
          onRandomizeTeamAvatars={() => {
            const ids = PHAO_DAT_CHARACTERS.map((c) => c.id);
            const shuffled1 = [...ids].sort(() => Math.random() - 0.5);
            const shuffled2 = [...ids].sort(() => Math.random() - 0.5);
            setTeamAvatars([...shuffled1, ...shuffled2].slice(0, 10));
            phaoDatSfx.playSelect();
          }}
          onStartGame={startNewGame}
          onBack={() => onViewChange("home", { __stepBack: true })}
          onCreateNewGame={handleCreateNewGame}
          onOpenQuizEditor={() => setScreen("setup")}
        />

        <GameModeModal
          isOpen={showModeModal}
          gameData={{
            id: activeGame.id,
            name: activeGame.title,
            topic: activeGame.topic,
            className: activeGame.classLevel,
            gameType: "phao-dat",
            customQuestions: allQuestionsDB,
          }}
          onClose={() => setShowModeModal(false)}
          onSelectMode={(mode, adaptedData) => {
            onViewChange(mode as ViewState, adaptedData);
          }}
        />
      </div>
    );
  }

  // ==========================================
  // 9. RENDER: CHAMPION PODIUM (CUMULATIVE METERS + LONGEST RECORD)
  // ==========================================
  if (screen === "end") {
    const ranked = [...teams].sort(
      (a, b) => b.score - a.score || b.bestDropMeters - a.bestDropMeters
    );
    const winner = ranked[0];
    const winnerChar = getPhaoDatCharacter(winner?.avatarId);
    const longestRecordTeam = [...teams].sort(
      (a, b) => b.bestDropMeters - a.bestDropMeters
    )[0];

    return (
      <div
        id="phao-dat-arena"
        className="relative w-full min-h-screen overflow-y-auto flex flex-col items-center justify-center p-4 sm:p-8 select-none"
      >
        <img
          src={phaoDatCourtyardBg}
          alt="Vietnamese village courtyard"
          referrerPolicy="no-referrer"
          className="fixed inset-0 w-full h-full object-cover pointer-events-none"
        />
        <div className="fixed inset-0 bg-gradient-to-b from-amber-950/45 via-amber-900/25 to-amber-950/65 pointer-events-none" />

        {confettiActive && (
          <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
            {Array.from({ length: 42 }).map((_, i) => (
              <span
                key={i}
                className="absolute top-[-14px] w-3 h-3 rounded-sm animate-pd-confetti"
                style={{
                  left: `${(i * 2.4) % 100}%`,
                  backgroundColor: ["#facc15", "#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#fb923c"][i % 6],
                  animationDelay: `${(i % 9) * 0.14}s`,
                  animationDuration: `${1.8 + (i % 5) * 0.28}s`,
                }}
              />
            ))}
          </div>
        )}

        <div className="relative z-10 w-full max-w-4xl bg-amber-50/95 rounded-[2.4rem] border-[6px] border-amber-800 shadow-[0_12px_0_#451a03] p-6 sm:p-8 text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-yellow-300 border-2 border-amber-900 text-amber-950 font-black text-sm sm:text-base">
            <Trophy className="w-5 h-5" />
            <span>PHÁO ĐẤT FESTIVAL CHAMPION</span>
          </div>

          {winner && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
              <div className="w-36 h-36 sm:w-44 sm:h-44 flex items-center justify-center animate-pd-float">
                <img
                  src={winnerChar.avatarImg}
                  alt={winner.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain drop-shadow-[0_12px_18px_rgba(69,26,3,0.35)]"
                />
              </div>
              <div className="text-center sm:text-left">
                <h2 className="text-3xl sm:text-5xl font-black text-amber-950">
                  {winner.name} Wins!
                </h2>
                <p className="text-xl sm:text-2xl font-black text-emerald-700 tabular-nums mt-1">
                  Total Distance: {formatMeters(winner.score)}
                </p>
                <p className="text-sm font-bold text-amber-800 tabular-nums mt-0.5">
                  Best Single Line: {formatMeters(winner.bestDropMeters)} · {winner.correct} correct · {winner.wrong} missed
                </p>
              </div>
              <div className="hidden md:flex flex-col items-center">
                <img
                  src={PHAO_DAT_SPRITES.judgeElder}
                  alt="Village Elder Judge"
                  referrerPolicy="no-referrer"
                  className="h-36 w-auto object-contain drop-shadow"
                />
                {longestRecordTeam && longestRecordTeam.bestDropMeters > 0 && (
                  <div className="mt-1 bg-amber-950 text-yellow-300 px-3 py-1 rounded-xl text-xs font-black tabular-nums border border-yellow-400">
                    Longest Shot: {longestRecordTeam.name} ({formatMeters(longestRecordTeam.bestDropMeters)})
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            {ranked.slice(0, 3).map((t, i) => {
              const char = getPhaoDatCharacter(t.avatarId);
              return (
                <div
                  key={t.id}
                  className="p-4 rounded-2xl border-4 border-white shadow-md text-white flex items-center gap-3"
                  style={{ backgroundColor: t.color }}
                >
                  <div className="w-12 h-12 rounded-xl bg-white/90 p-1 shrink-0 flex items-center justify-center">
                    <img
                      src={char.avatarImg}
                      alt={t.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black uppercase opacity-90">
                      #{i + 1} Place
                    </div>
                    <div className="font-black text-lg truncate">{t.name}</div>
                    <div className="font-black text-base tabular-nums">
                      {formatMeters(t.score)}
                    </div>
                    <div className="text-[11px] font-bold opacity-90 tabular-nums">
                      Best line: {formatMeters(t.bestDropMeters)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={startNewGame}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-b from-green-400 to-emerald-600 hover:from-green-300 hover:to-emerald-500 text-white font-black text-base border-b-4 border-emerald-900 shadow cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>Play Again</span>
            </button>
            <button
              type="button"
              onClick={() => setScreen("setup")}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 hover:from-sky-300 hover:to-blue-500 text-white font-black text-base border-b-4 border-blue-900 shadow cursor-pointer"
            >
              <Edit3 className="w-5 h-5" />
              <span>Edit Questions</span>
            </button>
            <button
              type="button"
              onClick={() => setScreen("menu")}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-800 hover:bg-amber-700 text-white font-black text-base border-b-4 border-amber-950 shadow cursor-pointer"
            >
              <Home className="w-5 h-5" />
              <span>Back to Lobby</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 10. RENDER: LIVE PHÁO ĐẤT COURTYARD ARENA
  // ==========================================
  const activeChar = getPhaoDatCharacter(activeTeam?.avatarId);
  const remainingTilesCount = tiles.filter((t) => !t.slammed).length;

  return (
    <div
      id="phao-dat-arena"
      className={`h-screen w-full overflow-hidden flex flex-col relative font-sans select-none ${
        screenShake ? "animate-pd-quake" : ""
      }`}
    >
      {/* Inline Keyframes for Authentic Making / Lifting / Slamming Motion */}
      <style>{`
        @keyframes pd-quake {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          15% { transform: translate(-10px, 7px) rotate(-0.9deg); }
          30% { transform: translate(10px, -6px) rotate(0.9deg); }
          45% { transform: translate(-7px, -5px) rotate(-0.5deg); }
          60% { transform: translate(7px, 5px) rotate(0.5deg); }
          80% { transform: translate(-3px, 2px) rotate(-0.2deg); }
        }
        .animate-pd-quake { animation: pd-quake 0.46s cubic-bezier(0.36, 0.07, 0.19, 0.97) both; }

        @keyframes pd-float {
          0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
          50% { transform: translateY(-9px) rotate(1.5deg); }
        }
        .animate-pd-float { animation: pd-float 1.6s ease-in-out infinite; }

        @keyframes pd-heave {
          0%, 100% { transform: translateY(0px) rotate(-2deg) scale(1); }
          25% { transform: translateY(-4px) rotate(2.5deg) scale(1.02); }
          50% { transform: translateY(2px) rotate(-2.5deg) scale(0.99); }
          75% { transform: translateY(-3px) rotate(2deg) scale(1.02); }
        }
        .animate-pd-heave { animation: pd-heave 0.42s ease-in-out infinite; }

        @keyframes pd-lunge-slam {
          0% { transform: translate(72px, -54px) scale(0.92) rotate(12deg); opacity: 0.9; }
          68% { transform: translate(-8px, 14px) scale(1.08) rotate(-4deg); opacity: 1; }
          84% { transform: translate(0px, 2px) scale(1.03, 0.94) rotate(0deg); }
          100% { transform: translate(0px, 6px) scale(1) rotate(0deg); }
        }
        .animate-pd-lunge-slam { animation: pd-lunge-slam 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

        @keyframes pd-shockwave {
          0% { transform: scale(0.2); opacity: 0.95; }
          100% { transform: scale(2.4); opacity: 0; }
        }
        .animate-pd-shockwave { animation: pd-shockwave 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

        @keyframes pd-particle {
          0% { transform: translate(0, 0) scale(1) rotate(0deg); opacity: 1; }
          100% { transform: translate(var(--tx), var(--ty)) scale(0.32) rotate(var(--rot)); opacity: 0; }
        }
        .animate-pd-particle { animation: pd-particle 0.82s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

        @keyframes pd-confetti {
          0% { transform: translateY(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(105vh) rotate(720deg); opacity: 0.7; }
        }
        .animate-pd-confetti { animation: pd-confetti 2.2s linear forwards; }

        @keyframes pd-wind-right {
          0% { transform: translateX(-25vw); opacity: 0; }
          20% { opacity: 0.75; }
          80% { opacity: 0.75; }
          100% { transform: translateX(115vw); opacity: 0; }
        }
        .animate-pd-wind-right { animation: pd-wind-right 2.4s linear infinite; }

        @keyframes pd-wind-left {
          0% { transform: translateX(115vw); opacity: 0; }
          20% { opacity: 0.75; }
          80% { opacity: 0.75; }
          100% { transform: translateX(-25vw); opacity: 0; }
        }
        .animate-pd-wind-left { animation: pd-wind-left 2.4s linear infinite; }

        @keyframes pd-standby-mold {
          0%, 100% { transform: translateY(0px) scaleX(1) scaleY(1) rotate(0deg); }
          32% { transform: translateY(-4px) scaleX(0.985) scaleY(1.02) rotate(-1.2deg); }
          52% { transform: translateY(4px) scaleX(1.035) scaleY(0.96) rotate(1deg); }
          74% { transform: translateY(-2px) scaleX(0.995) scaleY(1.01) rotate(-0.6deg); }
        }

        @keyframes pd-auto-return-bar {
          0% { transform: scaleX(1); }
          100% { transform: scaleX(0); }
        }
      `}</style>

      {/* Sunlit Vietnamese Village Festival Courtyard Background */}
      <img
        src={phaoDatCourtyardBg}
        alt="Vietnamese village festival courtyard"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-amber-950/30 via-transparent to-amber-950/40 pointer-events-none" />

      {/* 2D Animated Courtyard Blowing Leaves & Wind Gust Streaks (Hidden during Question screen) */}
      {turnPhase !== "QUESTION" && (
        <CourtyardWindLeavesLayer windSpeed={windSpeed} windDir={windDir} />
      )}

      {/* Confetti Celebration Overlay */}
      {confettiActive && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          {Array.from({ length: 34 }).map((_, i) => (
            <span
              key={i}
              className="absolute top-[-12px] w-3 h-3 rounded-sm animate-pd-confetti"
              style={{
                left: `${(i * 2.9) % 100}%`,
                backgroundColor: ["#facc15", "#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#fb923c"][i % 6],
                animationDelay: `${(i % 9) * 0.11}s`,
                animationDuration: `${1.5 + (i % 5) * 0.24}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* TOP FESTIVAL HEADER BAR */}
      <header className="relative z-20 shrink-0 w-full max-w-7xl mx-auto px-3 sm:px-5 pt-2 pb-1 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              clearAllTimers();
              setScreen("menu");
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-900/90 hover:bg-amber-800 text-amber-100 font-black text-xs sm:text-sm border-2 border-amber-950 shadow cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Lobby</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearAllTimers();
              setScreen("setup");
            }}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100/95 hover:bg-white text-amber-950 font-black text-xs border-2 border-amber-900 shadow cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Questions</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearAllTimers();
              phaoDatSfx.playFanfare();
              setConfettiActive(true);
              setScreen("end");
            }}
            className="hidden md:flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600/95 hover:bg-red-500 text-white font-black text-xs border-2 border-red-950 shadow cursor-pointer whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Finish</span>
          </button>
        </div>

        {/* Center Wooden Village Signboard */}
        <div className="bg-gradient-to-b from-amber-700 via-amber-800 to-amber-950 px-5 py-1 rounded-2xl border-[3px] border-amber-300 shadow-[0_4px_0_#451a03] flex items-center gap-2">
          <span className="text-base sm:text-2xl font-black tracking-wider text-yellow-300 drop-shadow-[0_2px_0_#78350f]">
            PHÁO ĐẤT
          </span>
          <span className="hidden sm:inline text-xs font-black text-amber-200 border-l border-amber-500/60 pl-2 truncate max-w-[180px]">
            {activeGame.title}
          </span>
          <span className="text-xs font-black text-amber-950 bg-yellow-300 px-2 py-0.5 rounded-lg tabular-nums">
            {remainingTilesCount}/{tiles.length}
          </span>
        </div>

        {/* Right Controls: Festival Music Toggle, Sound, Volume, Fullscreen */}
        <div className="flex items-center gap-1.5 bg-amber-950/90 px-2 py-1 rounded-2xl border-2 border-amber-400/70 text-amber-100 shadow-md">
          <button
            type="button"
            onClick={() => {
              const next = !musicEnabled;
              setMusicEnabled(next);
              if (next) setSoundMuted(false);
            }}
            title={musicEnabled ? "Turn Off Festival Music" : "Turn On Festival Music"}
            className={`flex items-center gap-1 px-2 py-1 rounded-xl font-black text-xs transition-colors cursor-pointer ${
              musicEnabled && !soundMuted
                ? "bg-amber-600/90 text-yellow-200 border border-yellow-300/60"
                : "hover:bg-amber-800 text-amber-400/75"
            }`}
          >
            <Music className="w-4 h-4" />
            <span className="hidden md:inline">
              {musicEnabled && !soundMuted ? "Music" : "Off"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSoundMuted((m) => !m)}
            title={soundMuted ? "Unmute Sound" : "Mute Sound"}
            className="p-1.5 rounded-xl hover:bg-amber-800 transition-colors cursor-pointer"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4 text-red-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-yellow-300" />
            )}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={soundMuted ? 0 : soundVolume}
            onChange={(e) => {
              setSoundMuted(false);
              setSoundVolume(parseFloat(e.target.value));
            }}
            aria-label="Sound volume"
            className="w-12 sm:w-16 accent-yellow-400 cursor-pointer hidden sm:block"
          />
          <FullscreenButton targetId="phao-dat-arena" />
        </div>
      </header>

      {/* MAIN ARENA CONTENT */}
      <div className="relative z-20 flex-1 min-h-0 w-full max-w-7xl mx-auto px-3 sm:px-5 pb-3 flex flex-col gap-2 overflow-hidden">
        {/* COMPACT CLEAN TEAM SCOREBOARD CARDS (No +/- buttons, no extra clutter, aligned above each character!) */}
        {(() => {
          const teamCols =
            teams.length > 5 ? Math.ceil(teams.length / 2) : Math.max(1, teams.length);
          const hasLeader = teams.some((t) => t.score > 0);
          const isCompact = teams.length >= 5;

          return (
            <div className="shrink-0 w-full px-1 sm:px-4 pt-1">
              <div
                className="grid gap-2 sm:gap-4 justify-items-center items-center"
                style={{
                  gridTemplateColumns: `repeat(${teamCols}, minmax(0, 1fr))`,
                }}
              >
                {teams.map((team, idx) => {
                  const isTurn = activeTeamIdx === idx;
                  const rank = teamRankMap[team.id] || 1;
                  const isLeader = hasLeader && rank === 1;
                  const char = getPhaoDatCharacter(team.avatarId);
                  const isJustScored = floatingScore?.teamIdx === idx;

                  return (
                    <div
                      key={team.id}
                      className={`relative overflow-visible w-full rounded-2xl border-[3px] transition-all duration-200 flex items-center justify-between gap-2 ${
                        isCompact
                          ? "max-w-[195px] px-2.5 py-1.5"
                          : teams.length <= 2
                          ? "max-w-[275px] px-3.5 py-2"
                          : "max-w-[235px] px-3 py-1.5"
                      } ${
                        isTurn
                          ? "ring-4 ring-yellow-300 border-white scale-[1.04] shadow-[0_8px_20px_rgba(0,0,0,0.42)] z-10"
                          : "border-amber-950/90 brightness-[0.94] shadow-[0_5px_12px_rgba(0,0,0,0.3)]"
                      } ${isJustScored ? "ring-4 ring-emerald-300" : ""}`}
                      style={{
                        background: `linear-gradient(135deg, ${team.color} 0%, ${char.accent} 100%)`,
                      }}
                    >
                      {/* Avatar + Leader Crown + Team Name Only */}
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative shrink-0">
                          {isLeader && (
                            <Crown className="w-4 h-4 text-yellow-300 fill-yellow-300 absolute -top-2.5 left-1/2 -translate-x-1/2 drop-shadow-[0_2px_2px_rgba(0,0,0,0.7)] z-20" />
                          )}
                          <div
                            className={`rounded-full bg-white border-[2.5px] border-amber-950 overflow-hidden flex items-center justify-center p-0.5 shadow-sm ${
                              isCompact ? "w-8 h-8" : "w-10 h-10 sm:w-11 sm:h-11"
                            }`}
                          >
                            <img
                              src={char.avatarImg}
                              alt={team.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        </div>

                        <span
                          className={`font-black text-white truncate drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] leading-tight ${
                            isCompact ? "text-xs sm:text-sm" : "text-sm sm:text-lg"
                          }`}
                          title={team.name}
                        >
                          {team.name}
                        </span>
                      </div>

                      {/* Clean Big Live Meter Score */}
                      <div
                        className={`rounded-xl bg-black/38 border-2 border-white/35 shadow-inner flex items-center justify-center shrink-0 ${
                          isCompact ? "px-2 py-0.5" : "px-2.5 sm:px-3 py-1"
                        }`}
                      >
                        <LiveMeterScore
                          value={team.score}
                          className={`font-black text-white tracking-tight drop-shadow-[0_2px_2px_rgba(0,0,0,0.75)] ${
                            isCompact
                              ? "text-sm sm:text-lg"
                              : "text-xl sm:text-2xl md:text-[1.7rem]"
                          }`}
                        />
                      </div>

                      {/* Floating Live Score Burst Badge */}
                      {isJustScored && floatingScore && (
                        <div className="absolute -bottom-7 right-3 z-40 bg-gradient-to-b from-yellow-300 to-amber-400 text-amber-950 font-black text-base sm:text-lg px-3 py-0.5 rounded-full border-[3px] border-amber-950 shadow-xl animate-bounce tabular-nums">
                          {floatingScore.label}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* CENTER PLAY STAGE */}
        <div className="flex-1 min-h-0 flex flex-col justify-center relative">
          {/* ===================================================
              STEP 1 (IDLE / STANDBY): PLAYERS MOLDING THE MUD ON THE COURTYARD FLOOR,
              SPACED DIRECTLY BENEATH THE MIDDLE OF THEIR TEAM CARDS (NO PLAYER 1/2 PLATES!)
          =================================================== */}
          {turnPhase === "IDLE" && (
            <div className="h-full w-full flex flex-col justify-end items-center pb-4 sm:pb-7 px-1 sm:px-4 relative">
              <div
                className="w-full flex-1 min-h-0 grid gap-x-4 sm:gap-x-8 gap-y-4 justify-items-center items-end content-end"
                style={{
                  gridTemplateColumns: `repeat(${
                    teams.length > 5 ? Math.ceil(teams.length / 2) : Math.max(1, teams.length)
                  }, minmax(0, 1fr))`,
                }}
              >
                {teams.map((team, idx) => {
                  const char = getPhaoDatCharacter(team.avatarId);
                  const isActive = idx === activeTeamIdx;
                  const spriteHeightClass =
                    teams.length <= 2
                      ? "h-[230px] sm:h-[300px] md:h-[350px]"
                      : teams.length <= 4
                      ? "h-[180px] sm:h-[240px] md:h-[285px]"
                      : teams.length <= 6
                      ? "h-[145px] sm:h-[195px] md:h-[230px]"
                      : "h-[105px] sm:h-[135px] md:h-[155px]";

                  return (
                    <button
                      key={team.id}
                      type="button"
                      disabled={!isActive}
                      onMouseEnter={() => {
                        if (isActive) phaoDatSfx.playHover();
                      }}
                      onClick={() => {
                        if (isActive) handleStartPlayerQuestion(idx);
                      }}
                      title={isActive ? `Start ${team.name}'s turn` : `Waiting for ${activeTeam?.name || "current team"}'s turn`}
                      className={`group relative flex flex-col items-center justify-end transition-all duration-200 focus:outline-none ${
                        isActive
                          ? "scale-105 z-20 cursor-pointer"
                          : "z-10 cursor-default brightness-[0.95]"
                      }`}
                    >
                      {isActive && (
                        <div className="mb-1.5 px-4 py-1 rounded-xl bg-yellow-300 text-amber-950 font-black text-xs sm:text-sm border-[3px] border-amber-950 shadow-lg animate-bounce whitespace-nowrap">
                          PLAY
                        </div>
                      )}

                      {/* Character Squatting Still While ONLY Their Pháo Đất Mud Saucer Glows & Moves! */}
                      <div
                        className={`relative flex items-end justify-center transition-transform duration-200 ${
                          isActive ? "group-hover:scale-[1.03]" : ""
                        }`}
                      >
                        <RealCharacterPatting2D
                          character={char}
                          teamName={team.name}
                          mode="standby"
                          heightClassName={spriteHeightClass}
                          animDelaySec={idx * 0.23}
                          isHighlighted={isActive}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 2 (QUESTION): FITS CLEANLY ON SCREEN WITH ZERO SCROLL
              (BIG READABLE TEXT/OPTIONS, NO TIMER, NO CHARACTER, NO WIND)
          =================================================== */}
          {turnPhase === "QUESTION" && activeQuestion && (
            <div className="h-full flex flex-col justify-between bg-gradient-to-b from-amber-50/97 to-orange-50/97 rounded-[2rem] border-[5px] border-amber-800 shadow-[0_8px_0_#451a03] px-4 sm:px-6 py-3 sm:py-4 overflow-hidden">
              {/* Top Question Header Row */}
              <div className="flex items-center justify-between gap-2 shrink-0">
                <span
                  className="text-white px-3.5 py-1 rounded-xl border-2 border-amber-950 shadow text-xs sm:text-sm font-black"
                  style={{ backgroundColor: activeTeam?.color || "#ef4444" }}
                >
                  PLAYER {activeTeamIdx + 1} · {activeTeam?.name}
                </span>
              </div>

              {/* Centered Question Prompt + Optional Visual (Auto-sized so everything fits cleanly!) */}
              <div className="flex flex-col items-center justify-center gap-2 my-1.5 shrink-0">
                {activeQuestion.image && (
                  <img
                    src={activeQuestion.image}
                    alt="Question visual"
                    referrerPolicy="no-referrer"
                    className="max-h-24 sm:max-h-32 md:max-h-36 rounded-2xl object-contain border-[3px] border-amber-300 bg-white p-1 shadow-sm"
                  />
                )}
                <h3
                  className={`font-black text-amber-950 text-center leading-tight max-w-4xl ${
                    activeQuestion.text.length > 60
                      ? "text-xl sm:text-2xl md:text-3xl"
                      : activeQuestion.image
                      ? "text-2xl sm:text-4xl md:text-[2.6rem]"
                      : "text-3xl sm:text-4xl md:text-5xl"
                  }`}
                >
                  {activeQuestion.text}
                </h3>
              </div>

              {/* A, B, C, D Answer Choices — Always Fits Cleanly Above Footer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 my-1.5 flex-1 min-h-0 content-center">
                {activeQuestion.options.map((rawOption, optIdx) => {
                  const letter = String.fromCharCode(65 + optIdx);
                  const parsed = parseOptionContent(rawOption);
                  const isImageOnly = Boolean(parsed.imageUrl && !parsed.text);
                  const isLongOption = (parsed.text?.length || 0) > 42;
                  const isSelected = selectedOption === optIdx;
                  const isCorrectOption = activeQuestion.answerIndex === optIdx;
                  const showResult = answerStatus !== null;

                  let btnStyle =
                    "bg-white hover:bg-amber-50 border-sky-200 text-amber-950 shadow-[0_3px_0_#cbd5e1]";
                  let badgeStyle = "bg-blue-600 text-white";

                  if (showResult && isCorrectOption) {
                    btnStyle =
                      "bg-gradient-to-b from-green-300 to-emerald-400 border-emerald-700 text-emerald-950 shadow-[0_3px_0_#065f46] ring-3 ring-green-300";
                    badgeStyle = "bg-emerald-800 text-white";
                  } else if (showResult && isSelected && !isCorrectOption) {
                    btnStyle =
                      "bg-gradient-to-b from-red-200 to-rose-300 border-red-600 text-red-950 shadow-[0_3px_0_#991b1b]";
                    badgeStyle = "bg-red-700 text-white";
                  } else if (isSelected) {
                    btnStyle =
                      "bg-gradient-to-b from-yellow-300 to-amber-400 border-amber-700 text-amber-950 shadow-[0_3px_0_#92400e] ring-3 ring-yellow-200";
                    badgeStyle = "bg-amber-900 text-yellow-200";
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={showResult}
                      onMouseEnter={() => {
                        if (!showResult) phaoDatSfx.playHover();
                      }}
                      onClick={() => {
                        phaoDatSfx.playSelect();
                        setSelectedOption(optIdx);
                      }}
                      className={`flex items-center gap-3 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl border-[3px] text-left font-black transition-all active:translate-y-0.5 ${
                        isLongOption
                          ? "text-base sm:text-lg md:text-xl"
                          : "text-lg sm:text-2xl md:text-[1.65rem]"
                      } ${btnStyle} ${showResult ? "cursor-default" : "cursor-pointer"}`}
                    >
                      <span
                        className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-black text-base sm:text-xl shrink-0 shadow-sm ${badgeStyle}`}
                      >
                        {letter}
                      </span>
                      <div
                        className={`flex-1 flex items-center gap-3 min-w-0 ${
                          isImageOnly ? "justify-center" : ""
                        }`}
                      >
                        {parsed.imageUrl && (
                          <img
                            src={parsed.imageUrl}
                            alt={parsed.text || `Option ${letter}`}
                            referrerPolicy="no-referrer"
                            className={
                              isImageOnly
                                ? "h-20 sm:h-28 md:h-32 w-auto max-w-full rounded-xl object-contain bg-white/90 p-1 shadow-sm"
                                : "w-14 h-14 sm:w-18 sm:h-18 rounded-xl object-contain bg-white/90 p-0.5 shrink-0 shadow-sm"
                            }
                          />
                        )}
                        {parsed.text && (
                          <span className="leading-snug break-words">{parsed.text}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Centered Check Answer Footer (Always Visible on Screen!) */}
              <div className="flex flex-col items-center justify-center gap-1.5 pt-2.5 border-t-2 border-amber-200 shrink-0">
                {answerStatus === "CORRECT" && (
                  <div className="flex flex-wrap items-center justify-center gap-3 w-full">
                    <PowerUpRevealBanner
                      key={`roll-${questionCursor}-${rolledMudPercent}`}
                      mudPercent={rolledMudPercent}
                      powerUp={activePowerUp}
                      rollKey={`${questionCursor}-${rolledMudPercent}`}
                    />
                    <button
                      type="button"
                      onClick={handleStartShaping}
                      className="flex items-center gap-1.5 px-8 py-2.5 rounded-2xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-amber-950 font-black text-base sm:text-lg border-4 border-amber-950 shadow-[0_4px_0_#451a03] cursor-pointer animate-bounce shrink-0"
                    >
                      <span>Shape Mud!</span>
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                )}
                {answerStatus === "WRONG" && (
                  <div className="flex items-center gap-2 text-red-600 font-black text-base sm:text-lg">
                    <XCircle className="w-6 h-6 fill-red-500 text-white shrink-0" />
                    <span>0.0 m</span>
                  </div>
                )}
                {answerStatus === "REVEALED" && (
                  <div className="text-sky-800 font-black text-sm sm:text-base">
                    Answer: {String.fromCharCode(65 + activeQuestion.answerIndex)}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-3">
                  {answerStatus === null && (
                    <button
                      type="button"
                      onMouseEnter={() => phaoDatSfx.playHover()}
                      onClick={handleCheckAnswer}
                      className="px-10 py-2.5 rounded-2xl bg-gradient-to-b from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-black text-base sm:text-lg border-b-4 border-blue-900 shadow-md active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      Check Answer
                    </button>
                  )}

                  {answerStatus === "REVEALED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleQuickGrade(true)}
                        className="px-7 py-2.5 rounded-2xl bg-green-600 hover:bg-green-500 text-white font-black text-base border-b-4 border-green-900 shadow cursor-pointer"
                      >
                        Correct
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickGrade(false)}
                        className="px-7 py-2.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-base border-b-4 border-red-900 shadow cursor-pointer"
                      >
                        Wrong
                      </button>
                    </>
                  )}

                  {answerStatus === "WRONG" && (
                    <button
                      type="button"
                      onClick={handleNextTurn}
                      className="flex items-center gap-1 px-7 py-2.5 rounded-2xl bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-black text-base border-b-4 border-amber-950 shadow cursor-pointer"
                    >
                      <span>{remainingTilesCount === 0 ? "Podium" : "Next Team"}</span>
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 3 (MAKING): REAL CHARACTER WITH CONTINUOUS PATTING
              AND SHAPING MOVEMENT DIRECTLY ON THE COURTYARD FLOOR!
          =================================================== */}
          {turnPhase === "MAKING" && (
            <div className="h-full w-full flex flex-col justify-end items-center py-1 relative overflow-visible">
              {/* BIG Kneeling Real Character Continuously Patting & Shaping the Wet Mud */}
              <div className="flex-1 min-h-0 w-full flex items-end justify-center pb-2 relative">
                {clayDroplets.map((d) => (
                  <span
                    key={d.id}
                    className="absolute bottom-28 left-1/2 z-30 pointer-events-none animate-pd-particle rounded-full"
                    style={{
                      width: d.size,
                      height: d.size,
                      backgroundColor: d.isDust ? "#fde68a" : selectedMud.colors.primary,
                      border: "2px solid #2f1708",
                      ["--tx" as any]: `${d.tx}px`,
                      ["--ty" as any]: `${d.ty}px`,
                      ["--rot" as any]: `${d.rot}deg`,
                    }}
                  />
                ))}

                <RealCharacterPatting2D
                  character={activeChar}
                  teamName={activeTeam?.name || "Champion"}
                  patPulse={patPulse}
                  onPatClick={handlePatClay}
                  moldPercent={moldProgress}
                />
              </div>

              {/* Compact Automatic Shaping Progress Bar (Shapes up to Rolled Percentage 0%..100%) */}
              <div className="shrink-0 w-full max-w-lg mx-auto flex flex-col items-center gap-2 z-20 pb-2">
                <div className="w-full bg-amber-950/92 p-2.5 rounded-2xl border-[3px] border-amber-400 shadow-[0_5px_0_#270e02]">
                  <div className="flex justify-between text-xs font-black text-amber-200 px-1 mb-1 tabular-nums">
                    <span>SHAPING MUD...</span>
                    <span className={rolledMudPercent <= 0 ? "text-rose-300" : "text-yellow-300"}>
                      {moldProgress}%
                    </span>
                  </div>
                  <div className="relative h-3.5 w-full rounded-full bg-amber-900 p-0.5 border border-amber-500 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-150 ${
                        rolledMudPercent <= 0
                          ? "bg-rose-500"
                          : rolledMudPercent <= 30
                          ? "bg-gradient-to-r from-orange-400 to-amber-400"
                          : "bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400"
                      }`}
                      style={{ width: `${moldProgress}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 5 (AIM_HEIGHT): REAL TEAM CHARACTER HOLDING MUD AT
              EVERY DISTINCT POSITION 1 (LOW) -> 10 (FULL HANDS UP)!
          =================================================== */}
          {turnPhase === "AIM_HEIGHT" && (
            <div className="h-full w-full flex flex-col justify-end items-center pt-1 pb-0.5 relative overflow-visible">
              {/* DOG MODE: Village puppy happily walks around the courtyard while player picks 1..10! */}
              {rolledMudPercent <= 0 && <CourtyardRoamingDog posRef={roamingDogPosRef} />}

              {/* REAL Team Character Holding Mud — Feet Planted Firmly on the Courtyard Bricks! */}
              <div className="flex-1 min-h-0 flex flex-col items-center justify-end relative z-20 -mb-2 sm:-mb-11 md:-mb-12 pointer-events-none">
                <div
                  className={`relative flex items-end justify-center ${
                    throwHeight >= 8 &&
                    windSpeed >= 24 &&
                    activePowerUp?.id !== "wind-shield" &&
                    activePowerUp?.id !== "lucky-breeze"
                      ? "animate-pd-heave"
                      : ""
                  }`}
                >
                  <RealCharacterThrowPose2D
                    character={activeChar}
                    mud={selectedMud}
                    heightLevel={throwHeight}
                    moldQuality={rolledMudPercent}
                    windSpeed={windSpeed}
                    windDir={windDir}
                    teamName={activeTeam?.name}
                    activePowerUp={activePowerUp}
                  />
                </div>
              </div>

              {/* REDESIGNED 1 (LOW) TO 10 (HIGH) GLOSSY ARCADE SELECTOR + BIG THROW! BUTTON */}
              <div className="shrink-0 w-full max-w-4xl mx-auto flex flex-col items-center gap-2 z-30 pb-1 px-1 sm:px-2">
                {/* Top Info Badges Row: Royal-Blue 1-LOW (Left) & Crimson 10-HIGH (Right) */}
                <div className="w-full flex items-center justify-between gap-2 px-0.5">
                  {/* 1 - LOW Badge */}
                  <div className="relative overflow-hidden flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-2.5 pr-3.5 sm:pr-5 py-1 sm:py-1.5 rounded-full bg-gradient-to-b from-[#1e90ff] via-[#0e4ec4] to-[#082c7d] border-[2.5px] border-[#fbbf24] shadow-[0_3px_0_#92400e,0_6px_14px_rgba(0,0,0,0.45)]">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-3 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/35 to-transparent"
                    />
                    <svg
                      viewBox="0 0 36 36"
                      className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)] relative z-10"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="pdWindBadgeGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#e0f2fe" />
                          <stop offset="45%" stopColor="#38bdf8" />
                          <stop offset="100%" stopColor="#0284c7" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M4 15.5C9 15.5 19.5 16 23.5 12.2C26.5 9.4 24.4 4.8 20.4 4.8C17.2 4.8 15.4 7.1 16.5 9.4"
                        fill="none"
                        stroke="url(#pdWindBadgeGrad)"
                        strokeWidth="4.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M3 21.5C11 21.5 24 22 28.5 18.2C32.2 15.1 30.8 10 26.8 10"
                        fill="none"
                        stroke="url(#pdWindBadgeGrad)"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M8 27.2C14.5 27.2 21 26.8 23.5 29.3C25.2 31 23.6 33.4 20.8 33.2C18.6 33 17.5 31.3 18.3 29.8"
                        fill="none"
                        stroke="url(#pdWindBadgeGrad)"
                        strokeWidth="3.8"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="relative z-10 flex flex-col items-center text-center leading-none">
                      <span className="text-xs sm:text-[15px] font-black italic tracking-wide text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]">
                        1 - LOW
                      </span>
                      <span className="text-[9px] sm:text-[11px] font-extrabold text-sky-100 mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
                        (Beats Strong Wind)
                      </span>
                    </div>
                  </div>

                  {/* 10 - HIGH Badge */}
                  <div className="relative overflow-hidden flex items-center gap-2 sm:gap-2.5 pl-2.5 sm:pl-3 pr-3.5 sm:pr-5 py-1 sm:py-1.5 rounded-full bg-gradient-to-b from-[#ef4444] via-[#b91c1c] to-[#7f1d1d] border-[2.5px] border-[#fbbf24] shadow-[0_3px_0_#92400e,0_6px_14px_rgba(0,0,0,0.45)]">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-3 top-0.5 h-[42%] rounded-full bg-gradient-to-b from-white/30 to-transparent"
                    />
                    <svg
                      viewBox="0 0 36 36"
                      className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)] relative z-10"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="pdLeafBadgeGrad" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#fef08a" />
                          <stop offset="50%" stopColor="#facc15" />
                          <stop offset="100%" stopColor="#d97706" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M7 29C7.5 16.5 15.5 7 30 5.5C28.8 19.5 20.5 27.8 9.2 28.5L5.5 31.5"
                        fill="url(#pdLeafBadgeGrad)"
                        stroke="#78350f"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M9.5 27.5C15 21.5 21 15.2 27.2 8.8"
                        fill="none"
                        stroke="#92400e"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="relative z-10 flex flex-col items-center text-center leading-none">
                      <span className="text-xs sm:text-[15px] font-black italic tracking-wide text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]">
                        10 - HIGH
                      </span>
                      <span className="text-[9px] sm:text-[11px] font-extrabold text-amber-100 mt-0.5 drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]">
                        (Max Distance in Calm Wind)
                      </span>
                    </div>
                  </div>
                </div>

                {/* 1 to 10 Glossy Cream-Gold-Blue Tiles (Selected Glows Crimson & Gold) */}
                <div className="w-full grid grid-cols-5 sm:grid-cols-10 gap-1.5 sm:gap-2 px-0.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => {
                    const risk = estimateWindRisk(lvl, windSpeed, selectedMud, activePowerUp);
                    const isSelected = throwHeight === lvl;
                    const barClass =
                      risk.level === "DANGER"
                        ? "bg-gradient-to-b from-[#f87171] to-[#dc2626] border-[#7f1d1d]"
                        : risk.level === "RISKY"
                        ? "bg-gradient-to-b from-[#fb923c] to-[#ea580c] border-[#7c2d12]"
                        : risk.level === "CAUTION"
                        ? "bg-gradient-to-b from-[#fde047] to-[#d97706] border-[#78350f]"
                        : "bg-gradient-to-b from-[#34d399] to-[#059669] border-[#064e3b]";
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onMouseEnter={() => phaoDatSfx.playHover()}
                        onClick={() => {
                          setThrowHeight(lvl);
                          phaoDatSfx.playHeightTick(lvl);
                        }}
                        className={`group relative overflow-hidden flex flex-col items-center justify-center py-1.5 sm:py-2 rounded-2xl border-[3px] font-black text-xl sm:text-2xl tabular-nums transition-all duration-150 cursor-pointer active:translate-y-0.5 ${
                          isSelected
                            ? "bg-gradient-to-b from-[#ff3b30] via-[#dc2626] to-[#991b1b] text-white border-[#fde047] ring-1 ring-inset ring-yellow-200/80 -translate-y-0.5 scale-[1.06] z-10 shadow-[0_5px_0_#b45309,0_7px_0_#78350f,0_0_20px_rgba(250,204,21,0.75)]"
                            : "bg-gradient-to-b from-[#fffef6] via-[#fef3d4] to-[#f7dea2] hover:from-[#ffffff] hover:to-[#fde68a] text-[#3c1506] border-[#f59e0b] ring-1 ring-inset ring-yellow-200/90 shadow-[0_5px_0_#1d4ed8,0_7px_0_#0a2566,0_9px_14px_rgba(0,0,0,0.42)]"
                        }`}
                      >
                        {/* Top Glossy Highlight */}
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-x-1.5 top-0.5 h-[38%] rounded-t-xl ${
                            isSelected
                              ? "bg-gradient-to-b from-white/30 to-transparent"
                              : "bg-gradient-to-b from-white/75 to-transparent"
                          }`}
                        />
                        <span
                          className={`relative z-10 leading-none ${
                            isSelected
                              ? "drop-shadow-[0_2px_2px_rgba(127,29,29,0.95)]"
                              : "drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]"
                          }`}
                        >
                          {lvl}
                        </span>
                        <span
                          className={`relative z-10 mt-1.5 w-7 sm:w-8 h-2 rounded-full border shadow-[inset_0_1px_1px_rgba(255,255,255,0.65)] ${
                            isSelected
                              ? "bg-gradient-to-b from-[#fef08a] to-[#facc15] border-[#a16207] shadow-[0_0_8px_rgba(250,204,21,0.9)]"
                              : barClass
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Big Glossy Crimson & Gold THROW! Capsule with Golden Burst Rays */}
                <div className="relative flex items-center justify-center mt-0.5">
                  {/* Left Golden Speed-Burst Rays */}
                  <svg
                    viewBox="0 0 64 48"
                    className="hidden sm:block w-14 h-11 -mr-2 pointer-events-none drop-shadow-[0_0_8px_rgba(250,204,21,0.85)]"
                    aria-hidden="true"
                  >
                    <path d="M58 10 L18 4 L54 15 Z" fill="#fef08a" opacity="0.9" />
                    <path d="M62 24 L6 24 L60 28 Z" fill="#fde047" />
                    <path d="M58 38 L20 44 L54 33 Z" fill="#facc15" opacity="0.9" />
                  </svg>

                  <button
                    type="button"
                    onMouseEnter={() => phaoDatSfx.playHover()}
                    onClick={handleLaunchClayDrop}
                    className="relative overflow-hidden px-12 sm:px-20 py-2.5 sm:py-3 rounded-full bg-gradient-to-b from-[#ff5247] via-[#dc2626] to-[#991b1b] hover:from-[#ff665c] hover:via-[#ef4444] hover:to-[#b91c1c] text-white font-black italic tracking-wider text-2xl sm:text-3xl border-[4px] border-[#fde047] ring-2 ring-[#b45309]/80 shadow-[0_5px_0_#b45309,0_8px_0_#78350f,0_12px_24px_rgba(0,0,0,0.5),0_0_24px_rgba(250,204,21,0.5)] active:translate-y-1 transition-all cursor-pointer flex items-center justify-center gap-2.5"
                  >
                    {/* Top Specular Gloss Arc */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-1 h-[42%] rounded-full bg-gradient-to-b from-white/35 to-transparent"
                    />
                    <Zap className="relative z-10 w-6 h-6 sm:w-7 sm:h-7 fill-[#fde047] text-[#fef08a] drop-shadow-[0_2px_4px_rgba(120,53,15,0.95)]" />
                    <span className="relative z-10 drop-shadow-[0_3px_2px_rgba(127,29,29,0.95)]">
                      THROW!
                    </span>
                  </button>

                  {/* Right Golden Speed-Burst Rays */}
                  <svg
                    viewBox="0 0 64 48"
                    className="hidden sm:block w-14 h-11 -ml-2 pointer-events-none drop-shadow-[0_0_8px_rgba(250,204,21,0.85)]"
                    aria-hidden="true"
                  >
                    <path d="M6 10 L46 4 L10 15 Z" fill="#fef08a" opacity="0.9" />
                    <path d="M2 24 L58 24 L4 28 Z" fill="#fde047" />
                    <path d="M6 38 L44 44 L10 33 Z" fill="#facc15" opacity="0.9" />
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 6 (DROPPING & JUDGE_MEASURE):
              WIND-AFFECTED DROP + STRAIGHT/CURVED RIBBON + VILLAGE ELDER JUDGE
          =================================================== */}
          {turnPhase === "DROPPING" && dropOutcome && activeTeam && (
            <ClayDropAndJudgeStage
              outcome={dropOutcome}
              activeTeam={activeTeam}
              remainingTilesCount={remainingTilesCount}
              onTriggerScreenShake={handleTriggerScreenShake}
              onMeasurementCommitted={handleMeasurementCommitted}
              onNextTurn={handleNextTurn}
            />
          )}

          {/* ===================================================
              MYSTERY METER POWER-UP TILE
          =================================================== */}
          {turnPhase === "POWERUP" && activeTile?.powerUp && (
            <div className="h-full flex flex-col items-center justify-center p-5 text-center space-y-5">
              <div
                className={`inline-block px-8 sm:px-12 py-6 rounded-[2rem] bg-gradient-to-r ${activeTile.powerUp.color} text-white border-[5px] border-white shadow-[0_14px_30px_rgba(45,18,5,0.48)] max-w-xl animate-pd-float`}
              >
                <div className="text-6xl mb-2 drop-shadow">{activeTile.powerUp.icon}</div>
                <h3 className="text-3xl sm:text-4xl font-black tracking-wide drop-shadow">
                  {activeTile.powerUp.title}
                </h3>
                <p className="text-sm sm:text-lg font-extrabold opacity-95 mt-1.5 drop-shadow">
                  {activeTile.powerUp.desc}
                </p>
              </div>

              {!powerUpResolvedMsg ? (
                activeTile.powerUp.needsTarget ? (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {teams.map((t, idx) =>
                      idx !== currentTeamIdx ? (
                        <button
                          key={t.id}
                          type="button"
                          onMouseEnter={() => phaoDatSfx.playHover()}
                          onClick={() => handleApplyPowerUp(idx)}
                          className="px-6 py-2.5 rounded-2xl text-white font-black text-base border-4 border-white shadow-lg hover:scale-105 transition-transform cursor-pointer tabular-nums"
                          style={{ backgroundColor: t.color }}
                        >
                          {t.name} ({formatMeters(t.score)})
                        </button>
                      ) : null
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onMouseEnter={() => phaoDatSfx.playHover()}
                    onClick={() => handleApplyPowerUp()}
                    className="px-10 py-3 rounded-3xl bg-gradient-to-b from-yellow-300 to-amber-500 text-amber-950 font-black text-xl border-4 border-amber-950 shadow-[0_6px_0_#451a03] hover:scale-105 transition-transform cursor-pointer"
                  >
                    Apply
                  </button>
                )
              ) : (
                <div className="space-y-3">
                  <div className="inline-block px-5 py-2 rounded-2xl bg-amber-950/90 text-yellow-300 text-xl sm:text-2xl font-black border-2 border-yellow-300 shadow-lg animate-bounce">
                    {powerUpResolvedMsg}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleNextTurn}
                      className="inline-flex items-center gap-1.5 px-8 py-3 rounded-2xl bg-gradient-to-b from-green-400 to-emerald-600 text-white font-black text-lg border-b-4 border-emerald-900 shadow-lg cursor-pointer"
                    >
                      <span>Next Team</span>
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ACTIVE ROLLED % + OPTIONAL POWER-UP BADGE (Bottom-left during Making, Aiming & Throwing) */}
        {(turnPhase === "MAKING" || turnPhase === "AIM_HEIGHT" || turnPhase === "DROPPING") && (
          <ActivePowerUpTag mudPercent={rolledMudPercent} powerUp={activePowerUp} />
        )}

        {/* LOWER-RIGHT REDESIGNED BAR WIND METER (Hidden on Question & Dropping screens) */}
        {turnPhase !== "DROPPING" && turnPhase !== "QUESTION" && (
          <EnhancedWindMeter
            windSpeed={windSpeed}
            windDir={windDir}
            onShiftWind={randomizeWind}
            interactive={turnPhase === "IDLE" || turnPhase === "AIM_HEIGHT" || turnPhase === "MAKING"}
          />
        )}
      </div>
    </div>
  );
}
