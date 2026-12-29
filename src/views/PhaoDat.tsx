import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  Gauge,
  Hand,
  Home,
  RotateCcw,
  Ruler,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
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
  ArenaThemeId,
  BoxDifficultyMode,
  MysteryBox3DLobby,
} from "../components/MysteryBox3DLobby";
import { PhaoDatGameEditor } from "../components/phaoDat/PhaoDatGameEditor";
import { ClayDropAndJudgeStage } from "../components/phaoDat/ClayDropAndJudgeStage";
import {
  BAAMBOOZLE_POWERUPS,
  ClayBoatTileSVG,
  ClayDropOutcome,
  ClayTile,
  estimateWindRisk,
  formatMeters,
  getPhaoDatCharacter,
  getWindProfile,
  MUD_TYPES,
  MudLumpSVG,
  MudType,
  PHAO_DAT_CHARACTERS,
  PHAO_DAT_SAMPLE_QUESTIONS,
  PHAO_DAT_SPRITES,
  PhaoDatGameData,
  PhaoDatQuestion,
  PhaoDatTeam,
  phaoDatSfx,
  simulateClayDrop,
  SPECIAL_EVENTS,
} from "../components/phaoDat/phaoDatData";
import phaoDatCardImg from "../assets/images/phao_dat_card_1798556941097.jpg";
import phaoDatCourtyardBg from "../assets/images/phao_dat_courtyard_bg_1798556940507.jpg";

type ScreenMode = "setup" | "menu" | "study" | "playing" | "end";
type TurnPhase =
  | "IDLE"
  | "QUESTION"
  | "POWERUP"
  | "CHOOSE_MUD"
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
    title: initialGame?.title || initialGame?.name || initialGame?.topic || "Pháo Đất Challenge",
    folderId: initialGame?.folderId || "",
    topic: initialGame?.topic || initialGame?.title || initialGame?.name || "",
    classLevel: initialGame?.classLevel || initialGame?.className || "",
    questions: hasInitialQuestions
      ? initialNormalizedQuestions
      : PHAO_DAT_SAMPLE_QUESTIONS.map((q) => ({ ...q, options: [...q.options] })),
    isPublic: Boolean(initialGame?.isPublic),
  }));

  const [screen, setScreen] = useState<ScreenMode>(() =>
    initialGame?.editMode
      ? "setup"
      : initialGame && hasInitialQuestions
      ? "menu"
      : "setup"
  );

  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);
  const [showModeModal, setShowModeModal] = useState(false);

  // Sync if initialGame changes externally
  useEffect(() => {
    if (!initialGame) return;
    const normalized = normalizeIncomingQuestions(initialGame);
    setActiveGame({
      id: initialGame.id || `phao_dat_${Date.now()}`,
      title: initialGame.title || initialGame.name || initialGame.topic || "Pháo Đất Challenge",
      folderId: initialGame.folderId || "",
      topic: initialGame.topic || initialGame.title || initialGame.name || "",
      classLevel: initialGame.classLevel || initialGame.className || "",
      questions:
        normalized.length > 0
          ? normalized
          : PHAO_DAT_SAMPLE_QUESTIONS.map((q) => ({ ...q, options: [...q.options] })),
      isPublic: Boolean(initialGame.isPublic),
    });
    if (initialGame.editMode) {
      setScreen("setup");
    } else if (normalized.length > 0) {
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
  const handleSaveGame = async (updatedGame: PhaoDatGameData) => {
    setActiveGame(updatedGame);
    if (savingGameRef.current) {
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
          publishedAt: isPublicBool ? now : initialGame?.publishedAt || null,
          createdAt: initialGame?.createdAt || now,
          isPublic: isPublicBool,
        })
      );

      await persistUserGameToCloudAndCache(db, user, gameToSave, {
        existingGame: initialGame,
      });
    } catch {
      // Offline / permission fallback — local state already updated
    } finally {
      savingGameRef.current = false;
      setScreen("menu");
    }
  };

  // ==========================================
  // 2. LOBBY & GAME SETTINGS (2-6 Teams, Push Wars–Style Champions)
  // ==========================================
  const [numPlayers, setNumPlayers] = useState<number>(2);
  const [playerNames, setPlayerNames] = useState<string[]>([
    "Red Dragons",
    "Jade Tigers",
    "Blue Lions",
    "Pink Phoenix",
    "Golden Thunder",
    "Sunset Hawks",
  ]);
  const [teamAvatars, setTeamAvatars] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [selectedQuestionLimit, setSelectedQuestionLimit] = useState<number>(10);
  const [timerMinutes, setTimerMinutes] = useState<number>(0);
  const [lobbyDifficulty, setLobbyDifficulty] = useState<BoxDifficultyMode>("normal");
  const [answerBonusPoints, setAnswerBonusPoints] = useState<boolean>(true);
  const [wrongAnswerPenalty, setWrongAnswerPenalty] = useState<boolean>(false);
  const [selectedTheme, setSelectedTheme] = useState<ArenaThemeId>("theme-sunset");
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const [soundVolume, setSoundVolume] = useState<number>(0.75);

  const [enablePowerUpTiles, setEnablePowerUpTiles] = useState<boolean>(true);
  const [enableSpecialEvents, setEnableSpecialEvents] = useState<boolean>(true);
  const [enableQuestionTimer, setEnableQuestionTimer] = useState<boolean>(true);
  const questionTimerSeconds = lobbyDifficulty === "difficult" ? 15 : lobbyDifficulty === "medium" ? 20 : 25;

  useEffect(() => {
    phaoDatSfx.muted = soundMuted;
    phaoDatSfx.volume = soundVolume;
  }, [soundMuted, soundVolume]);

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
  const [moldProgress, setMoldProgress] = useState<number>(0);
  const [moldPats, setMoldPats] = useState<number>(0);
  const [patPulse, setPatPulse] = useState<boolean>(false);
  const [clayDroplets, setClayDroplets] = useState<ClayParticle[]>([]);

  // Stage: Throw Height 1-10 & Wind Physics Drop
  const [throwHeight, setThrowHeight] = useState<number>(6);
  const [dropOutcome, setDropOutcome] = useState<ClayDropOutcome | null>(null);
  const [screenShake, setScreenShake] = useState<boolean>(false);

  // Live Courtyard Wind Simulation (4 - 44 km/h)
  const [windSpeed, setWindSpeed] = useState<number>(14);
  const [windDir, setWindDir] = useState<1 | -1>(1);

  // Question / PowerUp resolution
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answerStatus, setAnswerStatus] = useState<"CORRECT" | "WRONG" | "REVEALED" | null>(null);
  const [powerUpResolvedMsg, setPowerUpResolvedMsg] = useState<string>("");
  const [timeLeft, setTimeLeft] = useState<number>(25);
  const [timerPaused, setTimerPaused] = useState<boolean>(false);
  const [confettiActive, setConfettiActive] = useState<boolean>(false);
  const [floatingScore, setFloatingScore] = useState<{ teamIdx: number; label: string } | null>(null);

  const timersRef = useRef<number[]>([]);
  const moldIntervalRef = useRef<number | null>(null);
  const moldEnteredAimRef = useRef<boolean>(false);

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

  const allQuestionsDB =
    activeGame.questions.length > 0 ? activeGame.questions : PHAO_DAT_SAMPLE_QUESTIONS;

  const effectiveTileCount = useMemo(() => {
    const desired = selectedQuestionLimit > 0 ? selectedQuestionLimit : 10;
    return Math.min(Math.max(6, desired), 30);
  }, [selectedQuestionLimit]);

  const startNewGame = useCallback(() => {
    clearAllTimers();
    phaoDatSfx.playSelect();

    const safeCount = Math.min(6, Math.max(2, numPlayers));
    const initialTeams: PhaoDatTeam[] = Array.from({ length: safeCount }, (_, i) => {
      const charMeta = getPhaoDatCharacter(teamAvatars[i] || i + 1);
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

    const shuffledQs = [...allQuestionsDB].sort(() => Math.random() - 0.5);
    const tileTotal = effectiveTileCount;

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
      const q = shuffledQs[qPointer % shuffledQs.length];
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

    setTeams(initialTeams);
    setTiles(builtTiles);
    setCurrentTeamIdx(0);
    setTurnPhase("IDLE");
    setActiveTile(null);
    setDropOutcome(null);
    setSelectedMud(MUD_TYPES[1]);
    setThrowHeight(6);
    setSelectedOption(null);
    setAnswerStatus(null);
    setPowerUpResolvedMsg("");
    setConfettiActive(false);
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
    randomizeWind,
    teamAvatars,
  ]);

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
  // 4. QUESTION-FIRST -> CHOOSE MUD -> MOLD -> HEIGHT 1-10 -> DROP & JUDGE
  // ==========================================
  const handleSelectTile = (tile: ClayTile) => {
    if (tile.slammed || turnPhase !== "IDLE") return;
    clearAllTimers();
    phaoDatSfx.playSelect();

    setActiveTile(tile);
    setTiles((prev) =>
      prev.map((t) => (t.number === tile.number ? { ...t, slammed: true } : t))
    );
    setDropOutcome(null);
    setSelectedOption(null);
    setAnswerStatus(null);
    setPowerUpResolvedMsg("");

    if (tile.powerUp) {
      setTurnPhase("POWERUP");
    } else {
      setTimeLeft(questionTimerSeconds);
      setTimerPaused(false);
      setTurnPhase("QUESTION");
    }
  };

  const awardQuestionOutcome = (isCorrect: boolean) => {
    if (isCorrect) {
      setAnswerStatus("CORRECT");
      phaoDatSfx.playCorrect();
      randomizeWind();
      setTeams((prev) =>
        prev.map((t, idx) =>
          idx === activeTeamIdx
            ? { ...t, correct: t.correct + 1, streak: t.streak + 1 }
            : t
        )
      );
    } else {
      // Confirmed rule: Wrong answer ends the turn with 0.0m, next team goes
      setAnswerStatus("WRONG");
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

  const handleSubmitAnswer = () => {
    if (selectedOption === null || !activeTile?.question || answerStatus !== null) return;
    const isCorrect = selectedOption === activeTile.question.answerIndex;
    awardQuestionOutcome(isCorrect);
  };

  const handleTeacherReveal = () => {
    phaoDatSfx.playSelect();
    setAnswerStatus("REVEALED");
  };

  const handleQuickGrade = (isCorrect: boolean) => {
    awardQuestionOutcome(isCorrect);
  };

  const handleProceedToChooseMud = () => {
    phaoDatSfx.playSelect();
    setTurnPhase("CHOOSE_MUD");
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
    // Default suggested starting height in the middle so players consciously choose 1..10
    setThrowHeight(6);
    setTurnPhase("AIM_HEIGHT");
  }, []);

  const handleChooseMud = (mud: MudType) => {
    clearAllTimers();
    moldEnteredAimRef.current = false;
    setSelectedMud(mud);
    setMoldProgress(15);
    setMoldPats(0);
    setClayDroplets([]);
    setTurnPhase("MAKING");
    phaoDatSfx.playMudSquish();
    spawnDroplets(7);

    // Gentle rhythmic shaping assisted by active patting (faster for Light clay, slower for Heavy clay)
    let step = 1;
    const autoStep = Math.max(4, Math.round(7 * mud.moldSpeed));
    moldIntervalRef.current = window.setInterval(() => {
      step += 1;
      if (step % 2 === 0) {
        phaoDatSfx.playClayPat(step);
        setPatPulse(true);
        spawnDroplets(5);
        window.setTimeout(() => setPatPulse(false), 140);
      }
      setMoldProgress((prev) => {
        const next = Math.min(100, prev + autoStep);
        if (next >= 100) {
          if (moldIntervalRef.current) {
            window.clearInterval(moldIntervalRef.current);
            moldIntervalRef.current = null;
          }
          scheduleTimeout(() => enterAimHeightStage(), 240);
        }
        return next;
      });
    }, 340);
  };

  const handlePatClay = useCallback(() => {
    if (turnPhase !== "MAKING") return;
    setMoldPats((prev) => {
      const next = prev + 1;
      phaoDatSfx.playClayPat(next);
      return next;
    });
    setPatPulse(true);
    spawnDroplets(8);
    window.setTimeout(() => setPatPulse(false), 150);

    const patGain = Math.round(18 * selectedMud.moldSpeed);
    setMoldProgress((prev) => {
      const next = Math.min(100, prev + patGain);
      if (next >= 100) {
        scheduleTimeout(() => enterAimHeightStage(), 180);
      }
      return next;
    });
  }, [enterAimHeightStage, scheduleTimeout, selectedMud.moldSpeed, spawnDroplets, turnPhase]);

  const handleLaunchClayDrop = useCallback(() => {
    if (turnPhase !== "AIM_HEIGHT") return;
    clearAllTimers();
    const outcome = simulateClayDrop({
      height: throwHeight,
      windSpeed,
      windDir,
      mud: selectedMud,
      moldQuality: moldProgress,
      specialEvent: activeTile?.specialEvent || null,
      allowBonus: answerBonusPoints,
    });
    setDropOutcome(outcome);
    setTurnPhase("DROPPING");
  }, [
    activeTile?.specialEvent,
    answerBonusPoints,
    clearAllTimers,
    moldProgress,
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
      flashScoreDelta(activeTeamIdx, `+${formatMeters(awarded)}`);
      if (outcome.isStraight && outcome.measuredMeters >= 4.2) {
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
          setThrowHeight(Number(e.key));
          phaoDatSfx.playSelect();
        } else if (e.key === "0") {
          setThrowHeight(10);
          phaoDatSfx.playSelect();
        } else if (e.key === "ArrowUp" || e.key === "ArrowRight") {
          e.preventDefault();
          setThrowHeight((h) => Math.min(10, h + 1));
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
          e.preventDefault();
          setThrowHeight((h) => Math.max(1, h - 1));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleLaunchClayDrop, handlePatClay, screen, turnPhase]);

  // Question countdown timer (times out -> 0.0m, turn over)
  useEffect(() => {
    if (
      screen !== "playing" ||
      turnPhase !== "QUESTION" ||
      !enableQuestionTimer ||
      timerPaused ||
      answerStatus !== null
    ) {
      return;
    }
    if (timeLeft <= 0) {
      awardQuestionOutcome(false);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answerStatus, enableQuestionTimer, screen, turnPhase, timeLeft, timerPaused]);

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
        prev.map((t, i) => (i === currentTeamIdx ? { ...t, score: round1(t.score - 0.8) } : t))
      );
      flashScoreDelta(currentTeamIdx, "-0.8 m");
      setPowerUpResolvedMsg(`SPLAT! ${curTeam.name} lost 0.8 m!`);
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
      const stolen = Math.min(1.0, target.score);
      setTeams((prev) =>
        prev.map((t, i) => {
          if (i === currentTeamIdx) return { ...t, score: round1(t.score + 1.0) };
          if (i === targetIdx) return { ...t, score: round1(t.score - stolen) };
          return t;
        })
      );
      flashScoreDelta(currentTeamIdx, "+1.0 m");
      setPowerUpResolvedMsg(`${curTeam.name} claimed 1.0 m from ${target.name}!`);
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
    const allDone = tiles.every((t) => t.slammed);
    if (allDone) {
      phaoDatSfx.playFanfare();
      setConfettiActive(true);
      setScreen("end");
      return;
    }
    setCurrentTeamIdx((prev) => (prev + 1) % Math.max(1, teams.length));
    setTurnPhase("IDLE");
    setActiveTile(null);
    setDropOutcome(null);
    setSelectedOption(null);
    setAnswerStatus(null);
    setPowerUpResolvedMsg("");
    randomizeWind();
  };

  const adjustTeamScore = (teamIdx: number, deltaMeters: number) => {
    setTeams((prev) =>
      prev.map((t, idx) =>
        idx === teamIdx
          ? { ...t, score: Math.max(0, Math.round((t.score + deltaMeters) * 10) / 10) }
          : t
      )
    );
    flashScoreDelta(
      teamIdx,
      deltaMeters >= 0 ? `+${deltaMeters.toFixed(1)} m` : `${deltaMeters.toFixed(1)} m`
    );
  };

  // ==========================================
  // 6. RENDER: SETUP EDITOR (Exact Push Wars / Sumo / Mystery Box Editor)
  // ==========================================
  if (screen === "setup") {
    return (
      <PhaoDatGameEditor
        game={activeGame}
        onSave={handleSaveGame}
        onCancel={() => {
          if (activeGame.questions.length > 0 && initialGame && !initialGame.editMode) {
            setScreen("menu");
          } else {
            onViewChange("home", { __stepBack: true });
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
  // 8. RENDER: PLATFORM GAME LOBBY (MysteryBox3DLobby with Push Wars–style Characters)
  // ==========================================
  if (screen === "menu") {
    return (
      <div
        id="game-container"
        className="w-full min-h-full flex-1 relative select-none flex flex-col"
      >
        <MysteryBox3DLobby
          headerBannerSrc={phaoDatCardImg}
          headerBannerAlt="Pháo Đất Challenge"
          headerBannerFramed={true}
          themeVariant="default"
          showModeAndTheme={false}
          optionsSubtitle="Configure Pháo Đất teams, clay tiles, pop bonus points, and sound"
          startButtonText="PLAY PHÁO ĐẤT!"
          numPlayers={numPlayers}
          onSelectNumPlayers={(count) => setNumPlayers(Math.min(6, Math.max(2, count)))}
          questionCount={Math.max(10, allQuestionsDB.length)}
          selectedQuestionLimit={effectiveTileCount}
          onSelectQuestionLimit={(limit) => setSelectedQuestionLimit(limit)}
          gameTimeMinutes={timerMinutes}
          onSelectGameTime={(mins) => setTimerMinutes(mins)}
          playerNames={playerNames}
          onChangePlayerName={(idx, name) => {
            setPlayerNames((prev) => {
              const next = [...prev];
              next[idx] = name;
              return next;
            });
          }}
          teamAvatars={teamAvatars}
          teamsSubtitle="Pick from 10 vibrant Push Wars–style festival champions — mold the clay, hoist it high, and slam it for a thunderous POP!"
          customCharacterOptions={PHAO_DAT_CHARACTERS.map((char) => ({
            id: char.id,
            name: char.name,
            subtitle: char.subtitle,
            badge: char.badge,
            swatches: char.swatches,
            renderAvatar: () => (
              <div className="w-full h-full flex items-end justify-center pt-0.5">
                <img
                  src={char.avatarImg}
                  alt={char.name}
                  referrerPolicy="no-referrer"
                  className="h-[92%] w-auto max-w-[94%] object-contain drop-shadow"
                />
              </div>
            ),
            renderShowcase: () => (
              <div className="w-full h-full flex items-center justify-center px-2 py-1">
                <img
                  src={char.avatarImg}
                  alt={char.name}
                  referrerPolicy="no-referrer"
                  className="h-[245px] sm:h-[310px] md:h-[360px] max-h-[96%] w-auto max-w-[94%] object-contain drop-shadow-[0_14px_24px_rgba(15,23,42,0.42)] transition-transform duration-200 group-hover:scale-[1.04]"
                />
              </div>
            ),
          }))}
          onChangeTeamAvatar={(teamIndex, avatarId) => {
            setTeamAvatars((prev) => {
              const next = [...prev];
              next[teamIndex] = avatarId;
              return next;
            });
            phaoDatSfx.playSelect();
          }}
          onRandomizeTeamAvatars={() => {
            const pool = PHAO_DAT_CHARACTERS.map((c) => c.id).sort(
              () => Math.random() - 0.5
            );
            setTeamAvatars(pool.slice(0, 6));
            phaoDatSfx.playSelect();
          }}
          difficulty={lobbyDifficulty}
          onSelectDifficulty={(d) => setLobbyDifficulty(d)}
          answerBonusPoints={answerBonusPoints}
          onToggleBonus={() => setAnswerBonusPoints((b) => !b)}
          wrongAnswerPenalty={wrongAnswerPenalty}
          onTogglePenalty={() => setWrongAnswerPenalty((p) => !p)}
          isMuted={soundMuted}
          onToggleMute={() => setSoundMuted((m) => !m)}
          soundVolume={soundVolume}
          onChangeSoundVolume={(v) => {
            setSoundMuted(false);
            setSoundVolume(v);
          }}
          selectedTheme={selectedTheme}
          onSelectTheme={(t) => setSelectedTheme(t)}
          onStartGame={startNewGame}
          onOpenStudy={() => setScreen("study")}
          onBack={() => onViewChange("home", { __stepBack: true })}
          onOpenGameSwitcher={() => setShowModeModal(true)}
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
  const windPercent = Math.min(100, Math.round((windSpeed / 44) * 100));
  const windProfile = getWindProfile(windSpeed);
  const windLabel = windProfile.label;
  const windAnimSec = Math.max(0.9, (52 - windSpeed) / 11);
  const activeChar = getPhaoDatCharacter(activeTeam?.avatarId);
  const remainingTilesCount = tiles.filter((t) => !t.slammed).length;
  const currentWindRisk = estimateWindRisk(throwHeight, windSpeed, selectedMud);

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
      `}</style>

      {/* Sunlit Vietnamese Village Festival Courtyard Background */}
      <img
        src={phaoDatCourtyardBg}
        alt="Vietnamese village festival courtyard"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-amber-950/30 via-transparent to-amber-950/40 pointer-events-none" />

      {/* Subtle Courtyard Wind Gust Lines */}
      <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={`gust-${i}`}
            className={`absolute h-1 rounded-full bg-gradient-to-r from-transparent via-white/65 to-transparent ${
              windDir === 1 ? "animate-pd-wind-right" : "animate-pd-wind-left"
            }`}
            style={{
              top: `${16 + i * 16}%`,
              width: `${100 + (i % 3) * 50}px`,
              animationDuration: `${windAnimSec + (i % 3) * 0.45}s`,
              animationDelay: `${i * 0.6}s`,
              opacity: 0.35 + windPercent / 280,
            }}
          />
        ))}
      </div>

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
          <span className="hidden sm:inline text-xs font-black text-amber-200 border-l border-amber-500/60 pl-2 truncate max-w-[200px]">
            {activeGame.title}
          </span>
        </div>

        {/* Right Controls: Power-Ups Toggle, Timer Toggle, Sound, Fullscreen */}
        <div className="flex items-center gap-1.5 bg-amber-950/90 px-2 py-1 rounded-2xl border-2 border-amber-400/70 text-amber-100 shadow-md">
          <button
            type="button"
            onClick={() => setEnableQuestionTimer((v) => !v)}
            title={enableQuestionTimer ? "Disable Question Timer" : "Enable Question Timer"}
            className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
              enableQuestionTimer ? "bg-amber-700 text-yellow-300" : "hover:bg-amber-800 text-amber-400"
            }`}
          >
            <Clock className="w-4 h-4" />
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
        {/* TOP TEAM CUMULATIVE METER SCOREBOARD BAR */}
        <div className="shrink-0 bg-gradient-to-b from-amber-800/95 to-amber-950/95 p-1.5 sm:p-2 rounded-2xl border-[3px] border-amber-300 shadow-[0_4px_0_#451a03]">
          <div
            className="grid gap-1.5 sm:gap-2"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, teams.length)}, minmax(0, 1fr))` }}
          >
            {teams.map((team, idx) => {
              const isTurn = activeTeamIdx === idx;
              const rank = teamRankMap[team.id] || 1;
              const char = getPhaoDatCharacter(team.avatarId);
              return (
                <div
                  key={team.id}
                  onClick={() => {
                    if (turnPhase === "IDLE") setCurrentTeamIdx(idx);
                  }}
                  className={`cursor-pointer relative flex items-center justify-between gap-1.5 px-2 sm:px-3 py-1 rounded-xl border-2 transition-all ${
                    isTurn
                      ? "ring-3 ring-yellow-300 border-white scale-[1.02] shadow-lg"
                      : "border-amber-950 opacity-85 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: team.color }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border-2 border-amber-950 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                      <img
                        src={char.avatarImg}
                        alt={team.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-black text-yellow-200 tabular-nums">
                          #{rank}
                        </span>
                        <span className="font-black text-white text-xs sm:text-sm truncate drop-shadow">
                          {team.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] font-black">
                        {isTurn && (
                          <span className="bg-yellow-300 text-amber-950 px-1.5 rounded leading-tight">
                            TURN
                          </span>
                        )}
                        {team.bestDropMeters > 0 && (
                          <span className="text-yellow-100 tabular-nums">
                            Best {formatMeters(team.bestDropMeters)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-black text-white text-base sm:text-xl tracking-tight tabular-nums drop-shadow-[0_2px_1px_rgba(0,0,0,0.6)]">
                      {formatMeters(team.score)}
                    </span>
                    <div
                      className="hidden sm:flex flex-col gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => adjustTeamScore(idx, 0.5)}
                        className="text-[9px] leading-none bg-black/30 hover:bg-black/50 text-white font-black px-1 py-0.5 rounded cursor-pointer"
                        title="+0.5 m"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustTeamScore(idx, -0.5)}
                        className="text-[9px] leading-none bg-black/30 hover:bg-black/50 text-white font-black px-1 py-0.5 rounded cursor-pointer"
                        title="-0.5 m"
                      >
                        -
                      </button>
                    </div>
                  </div>

                  {floatingScore?.teamIdx === idx && (
                    <div className="absolute -bottom-6 right-2 z-40 bg-yellow-300 text-amber-950 font-black text-sm px-2.5 py-0.5 rounded-full border-2 border-amber-950 shadow-lg animate-bounce tabular-nums">
                      {floatingScore.label}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* CENTER PLAY STAGE */}
        <div className="flex-1 min-h-0 flex flex-col justify-center relative">
          {/* ===================================================
              STEP 1 (IDLE): PICK A TILE ON THE BAMBOO MAT
          =================================================== */}
          {turnPhase === "IDLE" && (
            <div className="h-full flex flex-col justify-center gap-2 sm:gap-3">
              {/* Active Turn Prompt */}
              <div className="shrink-0 flex items-center justify-center gap-3">
                <div
                  className="px-5 py-1.5 rounded-full font-black text-sm sm:text-lg text-white border-[3px] border-white shadow-lg flex items-center gap-2"
                  style={{ backgroundColor: activeTeam?.color || "#ef4444" }}
                >
                  <Flame className="w-5 h-5 fill-yellow-300 text-yellow-300" />
                  <span>
                    {activeTeam?.name}: Pick a Tile (1 – {tiles.length}) to Answer First!
                  </span>
                </div>
                <span className="hidden sm:inline-block text-xs font-black text-amber-950 bg-white/95 px-3 py-1 rounded-full border-2 border-amber-400 tabular-nums">
                  {remainingTilesCount} / {tiles.length} left
                </span>
              </div>

              {/* Left Active Team Champion + Right Bamboo Mat Grid */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                <div className="hidden lg:flex lg:col-span-3 flex-col items-center justify-center">
                  <div className="w-48 h-48 xl:w-56 xl:h-56 flex items-center justify-center animate-pd-float">
                    <img
                      src={activeChar.avatarImg}
                      alt={activeTeam?.name || "Active Champion"}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain drop-shadow-[0_14px_20px_rgba(45,18,5,0.48)]"
                    />
                  </div>
                  <div className="mt-1 bg-amber-50/95 px-4 py-1.5 rounded-2xl border-[3px] border-amber-800 text-center shadow">
                    <div className="text-xs font-black text-amber-950 uppercase">
                      {activeChar.name}
                    </div>
                    <div className="text-[11px] font-bold text-amber-700">
                      Answer · Pick Mud · Drop · Measure!
                    </div>
                  </div>
                </div>

                {/* Woven Bamboo Mat with Hollow Clay Boat Tiles */}
                <div
                  className="lg:col-span-9 h-full max-h-[60vh] flex flex-col justify-center p-3 sm:p-5 rounded-[2rem] border-[6px] border-amber-800 shadow-[0_8px_0_#5c2d0c]"
                  style={{
                    background:
                      "repeating-linear-gradient(90deg, #f3d098 0px, #f3d098 38px, #e4b874 38px, #e4b874 42px)",
                  }}
                >
                  <div
                    className={`grid gap-2.5 sm:gap-3.5 h-full items-center ${
                      tiles.length <= 10
                        ? "grid-cols-2 sm:grid-cols-5"
                        : tiles.length <= 12
                        ? "grid-cols-3 sm:grid-cols-4"
                        : tiles.length <= 20
                        ? "grid-cols-4 sm:grid-cols-5"
                        : "grid-cols-5 sm:grid-cols-6"
                    }`}
                  >
                    {tiles.map((tile) => (
                      <button
                        key={tile.number}
                        type="button"
                        disabled={tile.slammed}
                        onClick={() => handleSelectTile(tile)}
                        className={`group relative w-full h-full max-h-36 rounded-2xl p-1 transition-all flex items-center justify-center ${
                          tile.slammed
                            ? "opacity-55 cursor-not-allowed"
                            : "cursor-pointer hover:bg-amber-400/35 hover:scale-105 active:scale-95"
                        }`}
                      >
                        <ClayBoatTileSVG
                          number={tile.number}
                          shapeIndex={tile.shapeIndex}
                          slammed={tile.slammed}
                          isPowerUp={Boolean(tile.powerUp)}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 2 (QUESTION FIRST): ANSWER TO EARN YOUR CLAY DROP!
          =================================================== */}
          {turnPhase === "QUESTION" && activeTile?.question && (
            <div className="h-full flex flex-col justify-between bg-gradient-to-b from-amber-50/96 to-orange-50/96 rounded-[2.2rem] border-[6px] border-amber-800 shadow-[0_8px_0_#451a03] p-4 sm:p-6 overflow-y-auto">
              {/* Top Question Metadata Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-amber-900 flex-wrap">
                  <span className="bg-gradient-to-b from-purple-600 to-purple-800 text-white px-3.5 py-1 rounded-xl border-2 border-amber-950 shadow tabular-nums">
                    Step 1 · Tile #{activeTile.number}
                  </span>
                  <span className="text-amber-800">
                    Answer right to earn a Pháo Đất mud drop!
                  </span>
                  {activeTile.question.category && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-900">{activeTile.question.category}</span>
                    </>
                  )}
                </div>

                {enableQuestionTimer && (
                  <button
                    type="button"
                    onClick={() => setTimerPaused((p) => !p)}
                    title={timerPaused ? "Resume Timer" : "Pause Timer"}
                    className={`flex items-center gap-1.5 px-3.5 py-1 rounded-xl border-2 border-amber-950 font-black text-sm sm:text-base shadow cursor-pointer tabular-nums ${
                      timerPaused
                        ? "bg-slate-700 text-amber-200"
                        : timeLeft <= 5
                        ? "bg-red-600 text-white animate-bounce"
                        : "bg-amber-800 text-yellow-300"
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>{timerPaused ? "Paused" : `${timeLeft}s`}</span>
                  </button>
                )}
              </div>

              {/* Special Meter Bonus Banner */}
              {activeTile.specialEvent && (
                <div
                  className={`my-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r ${activeTile.specialEvent.color} text-white flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-black shadow shrink-0`}
                >
                  <span>
                    {activeTile.specialEvent.title} — {activeTile.specialEvent.desc}
                  </span>
                </div>
              )}

              {/* Question Prompt + Optional Question Image + Team Champion */}
              <div className="flex items-center justify-center gap-4 my-1.5">
                <div className="hidden md:flex w-20 h-20 rounded-2xl bg-white/80 border-2 border-amber-300 p-1 items-center justify-center shrink-0">
                  <img
                    src={activeChar.avatarImg}
                    alt={activeTeam?.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex flex-col items-center gap-2 max-w-3xl">
                  {activeTile.question.image && (
                    <img
                      src={activeTile.question.image}
                      alt="Question visual"
                      referrerPolicy="no-referrer"
                      className="max-h-32 sm:max-h-40 rounded-xl object-contain border-2 border-amber-300 bg-white p-1 shadow-sm"
                    />
                  )}
                  <h3 className="text-xl sm:text-3xl font-black text-amber-950 text-center leading-snug">
                    {activeTile.question.text}
                  </h3>
                </div>
              </div>

              {/* A, B, C, D Answer Choices (Supports Text + Pictures/GIFs) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 my-1.5">
                {activeTile.question.options.map((rawOption, optIdx) => {
                  const letter = String.fromCharCode(65 + optIdx);
                  const parsed = parseOptionContent(rawOption);
                  const isSelected = selectedOption === optIdx;
                  const isCorrectOption = activeTile.question?.answerIndex === optIdx;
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
                      onClick={() => {
                        phaoDatSfx.playSelect();
                        setSelectedOption(optIdx);
                      }}
                      className={`flex items-center gap-3 p-2.5 sm:p-3.5 rounded-2xl border-[3px] text-left font-black text-sm sm:text-lg transition-all active:translate-y-0.5 ${btnStyle} ${
                        showResult ? "cursor-default" : "cursor-pointer"
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-sm shrink-0 shadow-sm ${badgeStyle}`}
                      >
                        {letter}
                      </span>
                      <div className="flex-1 flex items-center gap-2.5 min-w-0">
                        {parsed.imageUrl && (
                          <img
                            src={parsed.imageUrl}
                            alt={parsed.text || `Option ${letter}`}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg object-contain bg-white/80 shrink-0"
                          />
                        )}
                        {parsed.text && (
                          <span className="leading-tight break-words">{parsed.text}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Feedback & Teacher Grading Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-amber-200 shrink-0">
                <div className="flex-1 min-w-[200px]">
                  {answerStatus === "CORRECT" && (
                    <div className="flex items-center gap-2 text-emerald-700 font-black text-base sm:text-xl">
                      <CheckCircle2 className="w-6 h-6 fill-green-500 text-white shrink-0" />
                      <span>Correct! Ready to choose your mud and drop!</span>
                    </div>
                  )}
                  {answerStatus === "WRONG" && (
                    <div className="flex items-center gap-2 text-red-600 font-black text-base sm:text-lg">
                      <XCircle className="w-6 h-6 fill-red-500 text-white shrink-0" />
                      <span>0.0 m — Missed! Turn passes to the next team.</span>
                    </div>
                  )}
                  {answerStatus === "REVEALED" && (
                    <div className="text-sky-800 font-black text-sm sm:text-base">
                      Correct Answer: Option{" "}
                      {String.fromCharCode(65 + activeTile.question.answerIndex)} — Grade{" "}
                      {activeTeam?.name}
                    </div>
                  )}
                  {answerStatus === null && (
                    <div className="text-xs font-bold text-amber-800">
                      Pick A–D and click Submit, or click Check Answer for teacher grading.
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {answerStatus === null && (
                    <>
                      <button
                        type="button"
                        onClick={handleSubmitAnswer}
                        disabled={selectedOption === null}
                        className={`px-4 py-2 rounded-xl font-black text-sm sm:text-base border-b-4 transition-all ${
                          selectedOption !== null
                            ? "bg-green-600 hover:bg-green-500 text-white border-green-900 shadow cursor-pointer"
                            : "bg-gray-300 text-gray-500 border-gray-400 cursor-not-allowed"
                        }`}
                      >
                        Submit
                      </button>
                      <button
                        type="button"
                        onClick={handleTeacherReveal}
                        className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-sm border-b-4 border-sky-900 shadow cursor-pointer"
                      >
                        Check Answer
                      </button>
                    </>
                  )}

                  {answerStatus === "REVEALED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleQuickGrade(true)}
                        className="px-4 py-2 rounded-xl bg-green-600 hover:bg-green-500 text-white font-black text-sm sm:text-base border-b-4 border-green-900 shadow cursor-pointer"
                      >
                        Correct (Drop Clay!)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickGrade(false)}
                        className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-sm sm:text-base border-b-4 border-red-900 shadow cursor-pointer"
                      >
                        Wrong (0.0 m)
                      </button>
                    </>
                  )}

                  {answerStatus === "CORRECT" && (
                    <button
                      type="button"
                      onClick={handleProceedToChooseMud}
                      className="flex items-center gap-1.5 px-6 py-2.5 rounded-2xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-amber-950 font-black text-base sm:text-lg border-4 border-amber-950 shadow-[0_4px_0_#451a03] cursor-pointer animate-bounce"
                    >
                      <span>Choose Your Mud</span>
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  )}

                  {answerStatus === "WRONG" && (
                    <button
                      type="button"
                      onClick={handleNextTurn}
                      className="flex items-center gap-1 px-5 py-2.5 rounded-xl bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-black text-sm sm:text-base border-b-4 border-amber-950 shadow cursor-pointer"
                    >
                      <span>{remainingTilesCount === 0 ? "See Podium" : "Next Team Turn"}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 3 (CHOOSE_MUD): READ THE WIND & PICK CLAY WEIGHT
          =================================================== */}
          {turnPhase === "CHOOSE_MUD" && (
            <div className="h-full flex flex-col justify-between bg-gradient-to-b from-amber-50/94 via-amber-50/90 to-orange-100/95 backdrop-blur-[2px] rounded-[2.2rem] border-[6px] border-amber-800 shadow-[0_10px_0_#451a03] p-4 sm:p-6 overflow-y-auto">
              {/* Top Stepper + Live Courtyard Wind Briefing */}
              <div className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 pb-2 border-b-2 border-amber-300/80">
                <div>
                  <div className="text-xs font-black uppercase tracking-wide text-amber-700">
                    Step 2 of 4 · {activeTeam?.name}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-amber-950 leading-tight">
                    Choose Your Mud Weight!
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-amber-800">
                    Check the courtyard wind below — light mud stretches to 5.0 m in calm air, heavy clay resists strong gusts!
                  </p>
                </div>

                {/* Live Wind Forecast Box */}
                <div className="shrink-0 bg-amber-950 text-amber-50 px-4 py-2.5 rounded-2xl border-[3px] border-amber-400 shadow-md min-w-[235px]">
                  <div className="flex items-center justify-between gap-2 text-xs font-black uppercase">
                    <span className="flex items-center gap-1.5 text-sky-300">
                      <Wind className="w-4 h-4" />
                      Live Wind Meter
                    </span>
                    <span className={`tabular-nums ${windProfile.textClass}`}>
                      {windDir === 1 ? "→" : "←"} {windSpeed} km/h
                    </span>
                  </div>
                  <div className="relative h-2.5 w-full rounded-full bg-amber-900 my-1.5 overflow-hidden border border-amber-600">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${windProfile.barGradient} transition-all duration-500`}
                      style={{ width: `${windPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold">
                    <span className={windProfile.textClass}>{windProfile.label}</span>
                    <span className="text-amber-200">
                      {windProfile.severity >= 2
                        ? "Heavy clay recommended!"
                        : "Great for high throws!"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3 Clay Weight Selection Cards */}
              <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 my-3 items-stretch">
                {MUD_TYPES.map((mud) => {
                  const isRecommended =
                    (windProfile.severity >= 2 && mud.id === "red-heavy") ||
                    (windProfile.severity === 0 && mud.id === "river-light") ||
                    (windProfile.severity === 1 && mud.id === "village-balanced");

                  return (
                    <button
                      key={mud.id}
                      type="button"
                      onClick={() => handleChooseMud(mud)}
                      className={`group relative flex flex-col justify-between text-left bg-white hover:bg-amber-50/90 rounded-3xl border-4 p-4 transition-all duration-150 hover:-translate-y-1 hover:shadow-xl cursor-pointer ${
                        isRecommended
                          ? "border-amber-600 ring-4 ring-yellow-300/80 shadow-lg"
                          : "border-amber-900/70 shadow-md"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-lg sm:text-xl font-black text-amber-950 leading-tight">
                            {mud.name}
                          </div>
                          <div className="text-xs font-bold text-amber-700">
                            {mud.vietnameseName} · {mud.weightLabel} Weight
                          </div>
                        </div>
                        {isRecommended && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wide shrink-0">
                            Best Fit
                          </span>
                        )}
                      </div>

                      {/* Hand-crafted Mud Lump SVG */}
                      <div className="h-24 sm:h-28 w-full flex items-center justify-center my-1 transition-transform duration-150 group-hover:scale-105">
                        <div className="w-40 h-24">
                          <MudLumpSVG mud={mud} />
                        </div>
                      </div>

                      {/* Trade-Off Stat Bars */}
                      <div className="space-y-2 text-xs font-extrabold text-amber-950">
                        <div>
                          <div className="flex justify-between tabular-nums mb-0.5">
                            <span className="flex items-center gap-1">
                              <Ruler className="w-3.5 h-3.5 text-amber-700" />
                              Max Straight Line
                            </span>
                            <span className="text-emerald-700 font-black">
                              Up to {mud.maxMeters.toFixed(1)} m
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-amber-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${(mud.maxMeters / 5) * 100}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between mb-0.5">
                            <span className="flex items-center gap-1">
                              <Shield className="w-3.5 h-3.5 text-sky-700" />
                              Wind Resistance
                            </span>
                            <span
                              className={
                                mud.windResistance >= 0.75
                                  ? "text-emerald-700 font-black"
                                  : mud.windResistance >= 0.45
                                  ? "text-amber-700 font-black"
                                  : "text-red-600 font-black"
                              }
                            >
                              {mud.windStabilityLabel}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-amber-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                mud.windResistance >= 0.75
                                  ? "bg-sky-600"
                                  : mud.windResistance >= 0.45
                                  ? "bg-amber-500"
                                  : "bg-red-500"
                              }`}
                              style={{ width: `${Math.round(mud.windResistance * 100)}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-0.5 text-[11px] text-amber-800">
                          <span>Mold Speed: {mud.moldSpeedLabel}</span>
                        </div>
                      </div>

                      <p className="text-[11px] font-bold text-amber-800/90 leading-snug mt-2">
                        {mud.tagline}
                      </p>

                      <div
                        className={`mt-3 w-full py-2 rounded-xl bg-gradient-to-b ${mud.colors.badgeBg} text-white text-center font-black text-sm border-b-4 border-black/25 shadow-sm`}
                      >
                        Pick {mud.weightLabel} Mud →
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 4 (MAKING): MOLD THE HOLLOW CLAY BOAT (NẶN PHÁO)
          =================================================== */}
          {turnPhase === "MAKING" && (
            <div className="h-full flex flex-col justify-between bg-gradient-to-b from-amber-50/92 via-amber-50/84 to-amber-100/94 backdrop-blur-[2px] rounded-[2.2rem] border-[6px] border-amber-800 shadow-[0_10px_0_#451a03] p-4 sm:p-5 relative overflow-hidden">
              {/* Stepper Header */}
              <div className="shrink-0 flex flex-col items-center gap-1.5 z-20">
                <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-black">
                  <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white border-2 border-emerald-900">
                    ✓ 1. Question
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white border-2 border-emerald-900">
                    ✓ 2. {selectedMud.name}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-red-600 text-white border-2 border-yellow-300 shadow">
                    3. Make Clay (Nặn Pháo)
                  </span>
                  <span className="hidden sm:inline-block px-3 py-1 rounded-xl bg-white/80 text-amber-900/70 border-2 border-amber-300">
                    4. Throw Height 1–10
                  </span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-amber-950 text-center">
                  {activeTeam?.name}: Pat &amp; Shape your {selectedMud.name} to seal the air pocket!
                </div>
              </div>

              {/* Center Character Molding Sprite */}
              <div className="flex-1 min-h-0 relative flex items-center justify-center my-1">
                {clayDroplets.map((d) => (
                  <span
                    key={d.id}
                    className="absolute bottom-14 right-1/3 z-30 pointer-events-none animate-pd-particle rounded-full"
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

                <div
                  onClick={handlePatClay}
                  className={`relative cursor-pointer transition-transform duration-150 ${
                    patPulse ? "scale-[1.06] -translate-y-1.5" : "scale-100"
                  }`}
                  title="Click or press Space to pat and hollow the clay!"
                >
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-56 h-8 rounded-full bg-amber-950/25 blur-sm pointer-events-none" />
                  <img
                    src={PHAO_DAT_SPRITES.making}
                    alt="Shaping the hollow Pháo Đất clay boat"
                    referrerPolicy="no-referrer"
                    className="h-[220px] sm:h-[280px] md:h-[310px] w-auto object-contain relative z-10 drop-shadow-[0_12px_18px_rgba(45,18,5,0.35)]"
                  />
                  {patPulse && (
                    <div className="absolute top-6 right-2 z-20 bg-yellow-300 text-amber-950 font-black text-sm px-3 py-1 rounded-xl border-2 border-amber-950 rotate-6 shadow">
                      PAT! +SEAL
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Molding Meter & Buttons */}
              <div className="shrink-0 w-full max-w-lg mx-auto flex flex-col items-center gap-2 z-20">
                <div className="w-full bg-gradient-to-b from-amber-800 to-amber-950 p-2.5 rounded-2xl border-4 border-amber-950 shadow">
                  <div className="flex justify-between text-xs font-black text-amber-200 px-1 mb-1 tabular-nums">
                    <span>
                      AIR-POCKET SEAL ({selectedMud.weightLabel} · Pats: {moldPats})
                    </span>
                    <span>{moldProgress}%</span>
                  </div>
                  <div className="relative h-5 w-full rounded-full bg-amber-950 p-0.5 border-2 border-amber-500 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 transition-all duration-150"
                      style={{ width: `${moldProgress}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handlePatClay}
                    className="flex items-center gap-2 px-7 py-2.5 rounded-2xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-amber-950 font-black text-base sm:text-lg border-4 border-amber-950 shadow-[0_5px_0_#451a03] active:translate-y-0.5 transition-all cursor-pointer"
                  >
                    <Hand className="w-5 h-5" />
                    <span>PAT &amp; SHAPE CLAY! (SPACE)</span>
                  </button>
                  <button
                    type="button"
                    onClick={enterAimHeightStage}
                    className="px-4 py-2.5 rounded-2xl bg-amber-900 hover:bg-amber-800 text-amber-100 font-black text-sm border-2 border-amber-950 cursor-pointer"
                  >
                    Lift Now →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================
              STEP 5 (AIM_HEIGHT): LIFT & CHOOSE THROW HEIGHT 1 TO 10
          =================================================== */}
          {turnPhase === "AIM_HEIGHT" && (
            <div className="h-full flex flex-col justify-between bg-gradient-to-b from-amber-50/92 via-amber-50/86 to-orange-100/95 backdrop-blur-[2px] rounded-[2.2rem] border-[6px] border-amber-800 shadow-[0_10px_0_#451a03] p-4 sm:p-5 relative overflow-hidden">
              {/* Top Header */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-amber-300/80 z-20">
                <div>
                  <div className="text-xs font-black uppercase text-amber-700">
                    Step 4 of 4 · {activeTeam?.name} · {selectedMud.name} ({moldProgress}% Seal)
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-amber-950">
                    Choose Throw Height (1 – 10) &amp; Watch the Wind!
                  </h2>
                </div>
                <div className="flex items-center gap-2 bg-amber-950 text-amber-50 px-3.5 py-1.5 rounded-xl border-2 border-amber-400 text-xs sm:text-sm font-black tabular-nums">
                  <Wind className="w-4 h-4 text-sky-300" />
                  <span>
                    Wind: {windSpeed} km/h ({windProfile.label} {windDir === 1 ? "→" : "←"})
                  </span>
                </div>
              </div>

              {/* Center Split: Left Hoisting Character + Right 1-10 Height Selector & Wind Physics */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center my-2 z-20">
                {/* Left: Character Lifting Clay with Visual Height Lift */}
                <div className="lg:col-span-5 flex flex-col items-center justify-center relative h-full">
                  <div
                    className="relative transition-transform duration-200 ease-out"
                    style={{
                      transform: `translateY(${-(throwHeight - 5) * 4}px) scale(${
                        0.94 + throwHeight * 0.012
                      })`,
                    }}
                  >
                    <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-48 h-7 rounded-full bg-amber-950/25 blur-sm pointer-events-none" />
                    <img
                      src={PHAO_DAT_SPRITES.lifting}
                      alt="Hoisting the molded Pháo Đất clay dome"
                      referrerPolicy="no-referrer"
                      className="h-[205px] sm:h-[260px] md:h-[295px] w-auto object-contain relative z-10 drop-shadow-[0_14px_20px_rgba(45,18,5,0.42)] animate-pd-heave"
                    />
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs font-black text-amber-900 bg-white/90 px-3.5 py-1 rounded-xl border-2 border-amber-700 tabular-nums">
                    <ArrowUp className="w-4 h-4 text-red-600" />
                    <span>Selected Height: {throwHeight} / 10</span>
                    <span>·</span>
                    <span>Max Reach: {selectedMud.maxMeters.toFixed(1)} m</span>
                  </div>
                </div>

                {/* Right: 1-10 Height Buttons, Slider & Live Wind Carry Warning */}
                <div className="lg:col-span-7 flex flex-col justify-center gap-3 bg-white/90 rounded-3xl border-[3px] border-amber-800/80 p-4 shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-black text-amber-950 flex items-center gap-1.5">
                      <Gauge className="w-5 h-5 text-red-600" />
                      Throw Height (1 = Low &amp; Safe · 10 = Sky-High Power)
                    </span>
                    <span className="text-2xl font-black text-red-600 tabular-nums">
                      {throwHeight}/10
                    </span>
                  </div>

                  {/* 1 to 10 Tactile Rung Grid */}
                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lvl) => {
                      const risk = estimateWindRisk(lvl, windSpeed, selectedMud);
                      const isSelected = throwHeight === lvl;
                      const dotColor =
                        risk.level === "DANGER"
                          ? "bg-red-500"
                          : risk.level === "RISKY"
                          ? "bg-orange-400"
                          : risk.level === "CAUTION"
                          ? "bg-amber-400"
                          : "bg-emerald-500";
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            setThrowHeight(lvl);
                            phaoDatSfx.playSelect();
                          }}
                          className={`relative flex flex-col items-center justify-center py-2.5 rounded-xl border-[3px] font-black text-base sm:text-lg tabular-nums transition-all cursor-pointer ${
                            isSelected
                              ? "bg-red-600 text-white border-yellow-300 scale-105 shadow-lg ring-2 ring-amber-950"
                              : "bg-amber-50 hover:bg-amber-100 text-amber-950 border-amber-300"
                          }`}
                        >
                          <span>{lvl}</span>
                          <span
                            className={`mt-1 w-4 h-1.5 rounded-full ${
                              isSelected ? "bg-yellow-300" : dotColor
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {/* Smooth Range Slider */}
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={throwHeight}
                    onChange={(e) => setThrowHeight(Number(e.target.value))}
                    aria-label="Throw height from 1 to 10"
                    className="w-full accent-red-600 cursor-pointer h-2.5"
                  />

                  {/* Live Wind Drift & Straight-Line Forecast Box */}
                  <div
                    className={`rounded-2xl border-[3px] p-3 flex items-start gap-3 transition-colors ${currentWindRisk.colorClass}`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {currentWindRisk.level === "DANGER" || currentWindRisk.level === "RISKY" ? (
                        <AlertTriangle className="w-6 h-6" />
                      ) : (
                        <CheckCircle2 className="w-6 h-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-sm sm:text-base leading-tight">
                        {currentWindRisk.label}
                      </div>
                      <div className="text-xs font-bold opacity-95 mt-0.5">
                        {currentWindRisk.subtext}
                      </div>
                    </div>
                  </div>

                  {/* Primary Drop Action */}
                  <button
                    type="button"
                    onClick={handleLaunchClayDrop}
                    className="w-full py-3 rounded-2xl bg-gradient-to-b from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 text-white font-black text-lg sm:text-xl border-4 border-yellow-300 shadow-[0_6px_0_#7f1d1d] active:translate-y-0.5 transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Zap className="w-6 h-6 fill-yellow-300 text-yellow-300" />
                    <span>THROW &amp; DROP CLAY! (Height {throwHeight}/10 · SPACE)</span>
                  </button>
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
            <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-amber-50/95 to-orange-50/95 rounded-[2.2rem] border-[6px] border-amber-800 shadow-[0_8px_0_#451a03] p-5 text-center space-y-5">
              <div
                className={`inline-block px-8 py-5 rounded-3xl bg-gradient-to-r ${activeTile.powerUp.color} text-white border-4 border-white shadow-xl max-w-xl`}
              >
                <div className="text-5xl mb-1 animate-bounce">{activeTile.powerUp.icon}</div>
                <h3 className="text-2xl sm:text-4xl font-black tracking-wide drop-shadow">
                  {activeTile.powerUp.title}
                </h3>
                <p className="text-sm sm:text-base font-bold opacity-95 mt-1">
                  {activeTile.powerUp.desc}
                </p>
              </div>

              {!powerUpResolvedMsg ? (
                activeTile.powerUp.needsTarget ? (
                  <div className="space-y-2.5">
                    <div className="text-sm font-black text-amber-950 uppercase">
                      Choose a target team:
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {teams.map((t, idx) =>
                        idx !== currentTeamIdx ? (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleApplyPowerUp(idx)}
                            className="px-5 py-2.5 rounded-2xl text-white font-black text-base border-4 border-white shadow-md hover:scale-105 transition-transform cursor-pointer tabular-nums"
                            style={{ backgroundColor: t.color }}
                          >
                            {t.name} ({formatMeters(t.score)})
                          </button>
                        ) : null
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleApplyPowerUp()}
                    className="px-8 py-3 rounded-3xl bg-gradient-to-b from-yellow-300 to-amber-500 text-amber-950 font-black text-xl border-4 border-amber-950 shadow-[0_5px_0_#451a03] hover:scale-105 transition-transform cursor-pointer"
                  >
                    Apply Power-Up
                  </button>
                )
              ) : (
                <div className="space-y-3">
                  <div className="text-xl sm:text-2xl font-black text-amber-950 animate-bounce">
                    {powerUpResolvedMsg}
                  </div>
                  <button
                    type="button"
                    onClick={handleNextTurn}
                    className="inline-flex items-center gap-1.5 px-7 py-3 rounded-2xl bg-gradient-to-b from-green-400 to-emerald-600 text-white font-black text-lg border-b-4 border-emerald-900 shadow-md cursor-pointer"
                  >
                    <span>Next Team Turn</span>
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* LOWER-LEFT COURTYARD WIND METER */}
        {turnPhase !== "DROPPING" && (
          <button
            type="button"
            onClick={randomizeWind}
            title="Click to shift courtyard wind"
            className="fixed bottom-3 left-3 z-30 text-left cursor-pointer select-none bg-gradient-to-b from-amber-800/95 to-amber-950/95 px-3 py-2 rounded-2xl border-[3px] border-amber-300 shadow-[0_5px_0_#270e02] w-44 sm:w-52 hover:scale-105 transition-transform"
          >
            <div className="flex items-center justify-between gap-1.5 mb-1">
              <div className="flex items-center gap-1.5">
                <Wind className="w-4 h-4 text-sky-300" />
                <span className="font-black text-white text-[11px] sm:text-xs tracking-wide uppercase">
                  Wind Meter
                </span>
              </div>
              <span className="text-[11px] font-black text-yellow-300 tabular-nums">
                {windDir === 1 ? "→" : "←"} {windSpeed} km/h
              </span>
            </div>
            <div className="relative h-2.5 w-full rounded-full bg-amber-950 p-0.5 border border-amber-500 overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${windProfile.barGradient} transition-all duration-500`}
                style={{ width: `${windPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between mt-1 text-[10px] font-extrabold text-amber-200">
              <span className={windProfile.textClass}>{windLabel}</span>
              <span>{windDir === 1 ? "East Gust" : "West Gust"}</span>
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
