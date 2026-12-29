import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  Flag,
  Home,
  Music,
  Settings,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { ViewState } from "../types";
import { persistUserGameToCloudAndCache } from "../utils/platformCache";
import { FullscreenButton } from "../components/FullscreenButton";
import { GameModeModal } from "../components/GameModeModal";
import { UnifiedStudyMode } from "../components/UnifiedStudyMode";
import {
  ArenaThemeId,
  BoxDifficultyMode,
  MysteryBox3DLobby,
} from "../components/MysteryBox3DLobby";
import {
  calculateThrowPoints,
  DEFAULT_NEM_CON_SETTINGS,
  EthnicCharacterPortraitSVG,
  generateWindCondition,
  getNemConCharacter,
  NEM_CON_ASSETS,
  NEM_CON_CHARACTERS,
  NEM_CON_SAMPLE_QUESTIONS,
  NemConDifficulty,
  NemConGameData,
  NemConPhase,
  NemConQuestion,
  NemConSettings,
  NemConTeam,
  nemConSfx,
  simulateConThrow,
  ThrowSimulationResult,
  WindCondition,
} from "../components/nemCon/nemConData";
import { NemConStageCanvas } from "../components/nemCon/NemConStageCanvas";
import {
  AngleSelector,
  QuestionPanel,
  RandomPowerPanel,
  TeamScoreboard,
  VictoryScreen,
  WindIndicator,
} from "../components/nemCon/NemConControls";
import { NemConGameEditor } from "../components/nemCon/NemConGameEditor";

type ScreenMode = "setup" | "menu" | "study" | "playing";

function normalizeIncomingQuestions(initialGame: any): NemConQuestion[] {
  const rawList =
    Array.isArray(initialGame?.customQuestions) && initialGame.customQuestions.length > 0
      ? initialGame.customQuestions
      : Array.isArray(initialGame?.questions) && initialGame.questions.length > 0
      ? initialGame.questions
      : [];

  if (rawList.length === 0) return NEM_CON_SAMPLE_QUESTIONS;

  return rawList.map((q: any, idx: number) => {
    const rawOpts: string[] =
      Array.isArray(q.options) && q.options.length >= 2
        ? q.options.map((o: any) => String(o ?? "").trim()).filter(Boolean)
        : [
            q.correctAnswer || q.answer || "Option A",
            "Option B",
            "Option C",
            "Option D",
          ];
    while (rawOpts.length < 4) {
      rawOpts.push(`Option ${rawOpts.length + 1}`);
    }
    const opts = rawOpts.slice(0, 4);
    const ansCandidate = String(q.correctAnswer ?? q.answer ?? opts[0]).trim();
    const matched =
      opts.find((o) => o.toLowerCase() === ansCandidate.toLowerCase()) || opts[0];
    return {
      id: q.id ?? idx + 1,
      question: String(q.question ?? q.text ?? `Question ${idx + 1}`),
      options: opts,
      correctAnswer: matched,
      difficulty: (q.difficulty as NemConDifficulty) || "Medium",
      category: q.category || "English",
    };
  });
}

function mapLobbyDifficulty(mode: BoxDifficultyMode): NemConDifficulty {
  if (mode === "normal") return "Easy";
  if (mode === "difficult") return "Hard";
  return "Medium";
}

function mapDifficultyToLobby(diff: NemConDifficulty): BoxDifficultyMode {
  if (diff === "Easy") return "normal";
  if (diff === "Hard") return "difficult";
  return "medium";
}

export function NemCon({
  onViewChange,
  initialGame,
}: {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}) {
  const { user } = useAuth();

  // =========================================================================
  // 1. GAME PACK & LOBBY CONFIGURATION (Exact Same Setup Pattern as Other Games)
  // =========================================================================
  const [activeGame, setActiveGame] = useState<NemConGameData>(() => ({
    id: initialGame?.id,
    title: initialGame?.name || initialGame?.title || "Ném Còn – Spring Festival Challenge",
    topic: initialGame?.topic || "Vietnamese Festival & ESL Quiz",
    classLevel: initialGame?.className || initialGame?.classLevel || "All Levels",
    folderId: initialGame?.folderId || null,
    questions: normalizeIncomingQuestions(initialGame),
  }));

  const [screen, setScreen] = useState<ScreenMode>(() =>
    initialGame?.editMode ? "setup" : "menu"
  );
  const [showModeModal, setShowModeModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Lobby state matching MysteryBox3DLobby contract (2 competing teams)
  const [playerNames, setPlayerNames] = useState<string[]>([
    "Red Dragons",
    "Jade Tigers",
  ]);
  const [teamAvatars, setTeamAvatars] = useState<number[]>([1, 2]); // Lò Văn Hùng (Thái Đen) & Vàng Thị Mai (H'Mông Hoa)
  const [selectedQuestionLimit, setSelectedQuestionLimit] = useState<number>(12); // 6 rounds x 2 teams
  const [timerMinutes, setTimerMinutes] = useState<number>(0); // 0 = no per-question timer; or 15/20/30s mapped
  const [selectedTheme, setSelectedTheme] = useState<ArenaThemeId>("theme-sunset");
  const [settings, setSettings] = useState<NemConSettings>(DEFAULT_NEM_CON_SETTINGS);

  const allQuestionsDB = useMemo(
    () => (activeGame.questions.length > 0 ? activeGame.questions : NEM_CON_SAMPLE_QUESTIONS),
    [activeGame.questions]
  );

  // Sync audio settings with Web Audio engine
  useEffect(() => {
    nemConSfx.setConfig({
      sfxEnabled: settings.sfxEnabled,
      musicEnabled: settings.musicEnabled && screen === "playing",
      volume: settings.volume,
    });
    return () => {
      nemConSfx.stopMusic();
    };
  }, [settings.sfxEnabled, settings.musicEnabled, settings.volume, screen]);

  // =========================================================================
  // 2. STRICT 10-STATE GAME STATE MACHINE
  // LOBBY -> QUESTION -> ANSWER_CHECK -> POWER_GENERATION -> ANGLE_SELECTION
  // -> THROWING -> RESULT -> SCORE_UPDATE -> NEXT_TURN -> GAME_COMPLETE
  // =========================================================================
  const [phase, setPhase] = useState<NemConPhase>("LOBBY");
  const [teams, setTeams] = useState<NemConTeam[]>([]);
  const [activeTeamIdx, setActiveTeamIdx] = useState(0);
  const [turnIndex, setTurnIndex] = useState(0); // 0 .. (totalRounds * 2 - 1)
  const [deck, setDeck] = useState<NemConQuestion[]>([]);

  // Question Phase state
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answerState, setAnswerState] = useState<"IDLE" | "CORRECT" | "WRONG">("IDLE");
  const [questionTimeLeft, setQuestionTimeLeft] = useState<number | null>(null);

  // Wind, Power & Angle state
  const [wind, setWind] = useState<WindCondition>(() => generateWindCondition(true));
  const [generatedPower, setGeneratedPower] = useState<number>(72);
  const [displayPower, setDisplayPower] = useState<number>(72);
  const [selectedAngle, setSelectedAngle] = useState<number>(50);

  // Throw & Result state
  const [simulation, setSimulation] = useState<ThrowSimulationResult | null>(null);
  const [lastPointsBreakdown, setLastPointsBreakdown] = useState<{
    totalPoints: number;
    bonusLabels: string[];
  } | null>(null);
  const [floatingPoints, setFloatingPoints] = useState<{
    text: string;
    subtext?: string;
    key: number;
  } | null>(null);

  // Strict single-fire guards so no throw or turn can double-score or double-advance
  const scoredThrowIdRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      clearScheduledTimers();
      nemConSfx.stopMusic();
    };
  }, [clearScheduledTimers]);

  const totalTurns = Math.max(2, settings.totalRounds * 2);
  const currentRoundNumber = Math.min(
    settings.totalRounds,
    Math.floor(turnIndex / 2) + 1
  );
  const currentQuestion: NemConQuestion =
    deck[turnIndex % Math.max(1, deck.length)] || allQuestionsDB[0];
  const activeTeam = teams[activeTeamIdx] || teams[0];
  const activeCharacter = getNemConCharacter(activeTeam?.avatarId);

  // =========================================================================
  // 3. SAVE CUSTOM QUIZ (Cloud & Local Cache)
  // =========================================================================
  const handleSaveGame = async (updatedGame: NemConGameData) => {
    setActiveGame(updatedGame);
    setScreen("menu");
    if (user && !user.isAnonymous) {
      try {
        const now = new Date().toISOString();
        const gameToSave = JSON.parse(
          JSON.stringify({
            name: updatedGame.topic || updatedGame.title || "Ném Còn Challenge",
            title: updatedGame.title || updatedGame.topic || "Ném Còn Challenge",
            folderId: updatedGame.folderId || "",
            topic: updatedGame.topic || updatedGame.title || "Ném Còn Challenge",
            className: updatedGame.classLevel || "",
            gameType: "nem-con",
            originalGameType: "nem-con",
            customQuestions: updatedGame.questions,
            userId: user.uid,
            creatorName:
              user.displayName || user.email?.split("@")[0] || "Teacher",
            creatorEmail: user.email || "",
            updatedAt: now,
            createdAt: initialGame?.createdAt || now,
            isPublic: false,
          })
        );
        await persistUserGameToCloudAndCache(db, user, gameToSave, {
          existingGame: initialGame,
        });
      } catch (e) {
        console.warn("Could not sync Ném Còn set to cloud:", e);
      }
    }
  };

  // =========================================================================
  // 4. START / RESTART MATCH
  // =========================================================================
  const startNewGame = useCallback(
    (overrideRounds?: number) => {
      clearScheduledTimers();
      scoredThrowIdRef.current = null;

      const rounds = overrideRounds ?? Math.max(2, Math.round(selectedQuestionLimit / 2));
      const nextSettings: NemConSettings = {
        ...settings,
        totalRounds: rounds,
        questionTimerSeconds: timerMinutes > 0 ? Math.min(45, timerMinutes * 15) : settings.questionTimerSeconds,
      };
      setSettings(nextSettings);

      // Build shuffled deck filtered by preferred difficulty (gracefully falling back to all)
      const filtered = allQuestionsDB.filter(
        (q) => !q.difficulty || q.difficulty === nextSettings.difficulty
      );
      const pool = filtered.length >= 6 ? filtered : allQuestionsDB;
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      // Keep the iconic reference question first if using the default deck
      const firstRef = shuffled.findIndex((q) =>
        q.question.toLowerCase().includes("brave")
      );
      if (firstRef > 0) {
        const [item] = shuffled.splice(firstRef, 1);
        shuffled.unshift(item);
      }
      setDeck(shuffled);

      const initialTeams: NemConTeam[] = [
        {
          id: 0,
          name: (playerNames[0] || "Red Dragons").trim() || "Red Dragons",
          avatarId: teamAvatars[0] || 1,
          colorTheme: "crimson",
          totem: "dragon",
          score: 0,
          successfulThrows: 0,
          perfectAngles: 0,
          currentStreak: 0,
          bestStreak: 0,
          questionsAnswered: 0,
          questionsCorrect: 0,
        },
        {
          id: 1,
          name: (playerNames[1] || "Jade Tigers").trim() || "Jade Tigers",
          avatarId: teamAvatars[1] || 2,
          colorTheme: "jade",
          totem: "tiger",
          score: 0,
          successfulThrows: 0,
          perfectAngles: 0,
          currentStreak: 0,
          bestStreak: 0,
          questionsAnswered: 0,
          questionsCorrect: 0,
        },
      ];

      setTeams(initialTeams);
      setActiveTeamIdx(0);
      setTurnIndex(0);
      setSelectedOption(null);
      setAnswerState("IDLE");
      setSimulation(null);
      setLastPointsBreakdown(null);
      setFloatingPoints(null);
      setWind(generateWindCondition(nextSettings.windEnabled));
      setQuestionTimeLeft(
        nextSettings.questionTimerSeconds > 0 ? nextSettings.questionTimerSeconds : null
      );
      setScreen("playing");
      setPhase("QUESTION");
      nemConSfx.playClick();
    },
    [allQuestionsDB, clearScheduledTimers, playerNames, selectedQuestionLimit, settings, teamAvatars, timerMinutes]
  );

  // =========================================================================
  // 5. ADVANCE TO NEXT TURN OR GAME COMPLETE
  // =========================================================================
  const advanceToNextTurn = useCallback(() => {
    clearScheduledTimers();
    setPhase("NEXT_TURN");

    const nextTurn = turnIndex + 1;
    if (nextTurn >= totalTurns) {
      setPhase("GAME_COMPLETE");
      nemConSfx.playVictory();
      return;
    }

    setTurnIndex(nextTurn);
    setActiveTeamIdx(nextTurn % 2);
    setSelectedOption(null);
    setAnswerState("IDLE");
    setSimulation(null);
    setLastPointsBreakdown(null);
    setFloatingPoints(null);
    setWind(generateWindCondition(settings.windEnabled));
    setQuestionTimeLeft(
      settings.questionTimerSeconds > 0 ? settings.questionTimerSeconds : null
    );
    setPhase("QUESTION");
  }, [clearScheduledTimers, settings.questionTimerSeconds, settings.windEnabled, totalTurns, turnIndex]);

  // =========================================================================
  // 6. OPTIONAL QUESTION TIMER
  // =========================================================================
  useEffect(() => {
    if (phase !== "QUESTION" || questionTimeLeft === null || settings.questionTimerSeconds <= 0) {
      return;
    }
    if (questionTimeLeft <= 0) {
      // Time expired -> counts as incorrect, turn passes
      setAnswerState("WRONG");
      setPhase("ANSWER_CHECK");
      nemConSfx.playWrong();
      setTeams((prev) =>
        prev.map((t, idx) =>
          idx === activeTeamIdx
            ? { ...t, questionsAnswered: t.questionsAnswered + 1, currentStreak: 0 }
            : t
        )
      );
      schedule(() => {
        advanceToNextTurn();
      }, 1700);
      return;
    }
    const id = window.setTimeout(() => {
      setQuestionTimeLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [activeTeamIdx, advanceToNextTurn, phase, questionTimeLeft, schedule, settings.questionTimerSeconds]);

  // =========================================================================
  // 7. PHASE A -> B -> C: ANSWER CHECK & RANDOM POWER GENERATOR
  // =========================================================================
  const handleSelectAnswer = (option: string) => {
    if (phase !== "QUESTION" || answerState !== "IDLE") return;

    setSelectedOption(option);
    setPhase("ANSWER_CHECK");

    const isCorrect =
      option.trim().toLowerCase() === currentQuestion.correctAnswer.trim().toLowerCase();

    setTeams((prev) =>
      prev.map((t, idx) =>
        idx === activeTeamIdx
          ? {
              ...t,
              questionsAnswered: t.questionsAnswered + 1,
              questionsCorrect: t.questionsCorrect + (isCorrect ? 1 : 0),
              currentStreak: isCorrect ? t.currentStreak : 0,
            }
          : t
      )
    );

    if (!isCorrect) {
      setAnswerState("WRONG");
      nemConSfx.playWrong();
      schedule(() => {
        advanceToNextTurn();
      }, 1800);
      return;
    }

    // CORRECT! Earn a throw -> transition into animated Random Power Generation (1–100)
    setAnswerState("CORRECT");
    nemConSfx.playCorrect();

    schedule(() => {
      const targetPower = Math.floor(Math.random() * 100) + 1; // 1–100
      setGeneratedPower(targetPower);
      setPhase("POWER_GENERATION");

      // Rapid slot-style animated power counter before locking in
      let step = 0;
      const totalSteps = 16;
      const spinInterval = window.setInterval(() => {
        step++;
        if (step < totalSteps) {
          const fakeVal = Math.floor(Math.random() * 100) + 1;
          setDisplayPower(fakeVal);
          nemConSfx.playPowerTick(step);
        } else {
          window.clearInterval(spinInterval);
          setDisplayPower(targetPower);
          nemConSfx.playPowerLock();

          // Randomize neutral starting angle (25°–75°) so it never reveals the ideal answer
          const neutralStart = 25 + Math.floor(Math.random() * 51);
          setSelectedAngle(neutralStart);

          schedule(() => {
            setPhase("ANGLE_SELECTION");
          }, 520);
        }
      }, 65);
      timersRef.current.push(spinInterval as unknown as number);
    }, 950);
  };

  // =========================================================================
  // 8. PHASE C -> D -> E: ANGLE SELECTION & THROW EXECUTION
  // =========================================================================
  const handleAngleChange = useCallback(
    (nextAngle: number) => {
      if (phase !== "ANGLE_SELECTION") return;
      const clamped = Math.max(1, Math.min(100, Math.round(nextAngle)));
      setSelectedAngle((prev) => {
        if (prev !== clamped) nemConSfx.playAngleTick(clamped);
        return clamped;
      });
    },
    [phase]
  );

  const handleConfirmAndThrow = useCallback(() => {
    if (phase !== "ANGLE_SELECTION") return;
    const sim = simulateConThrow(
      generatedPower,
      selectedAngle,
      wind,
      settings.difficulty
    );
    setSimulation(sim);
    setPhase("THROWING");
    nemConSfx.playThrowWhoosh();
  }, [generatedPower, phase, selectedAngle, settings.difficulty, wind]);

  // Keyboard support during ANGLE_SELECTION (Left/Right arrows, Enter/Space to throw)
  useEffect(() => {
    if (phase !== "ANGLE_SELECTION") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSettingsModal) return;
      const step = e.shiftKey ? 5 : 1;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleAngleChange(selectedAngle - step);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleAngleChange(selectedAngle + step);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        handleConfirmAndThrow();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleAngleChange, handleConfirmAndThrow, phase, selectedAngle, showSettingsModal]);

  // =========================================================================
  // 9. PHASE F: RING IMPACT + SINGLE-FIRE SCORE UPDATE
  // =========================================================================
  const handleRingImpact = useCallback(
    (result: ThrowSimulationResult) => {
      if (result.outcome === "SUCCESS") {
        nemConSfx.playRingHit(result.grade === "PERFECT");
      } else if (result.outcome === "NEAR_MISS") {
        nemConSfx.playNearMiss();
      }
    },
    []
  );

  const handleThrowAnimationComplete = useCallback(
    (result: ThrowSimulationResult) => {
      // Strictly guarantee no duplicate score updates for a single throw
      if (scoredThrowIdRef.current === result.throwId) return;
      scoredThrowIdRef.current = result.throwId;

      if (result.outcome === "MISS") {
        nemConSfx.playMissThud();
      }

      setPhase("RESULT");

      const currentTeam = teams[activeTeamIdx];
      const nextStreak =
        result.outcome === "SUCCESS" ? (currentTeam?.currentStreak || 0) + 1 : 0;

      const breakdown = calculateThrowPoints(
        currentRoundNumber,
        result,
        nextStreak,
        settings
      );
      setLastPointsBreakdown({
        totalPoints: breakdown.totalPoints,
        bonusLabels: breakdown.bonusLabels,
      });

      if (breakdown.totalPoints > 0) {
        setFloatingPoints({
          text: `+${breakdown.totalPoints}`,
          subtext:
            result.grade === "PERFECT"
              ? "PERFECT ANGLE!"
              : breakdown.streakBonus > 0
              ? `${nextStreak}x STREAK!`
              : "THROUGH THE RING!",
          key: Date.now(),
        });
      }

      setPhase("SCORE_UPDATE");
      setTeams((prev) =>
        prev.map((t, idx) => {
          if (idx !== activeTeamIdx) return t;
          const isSuccess = result.outcome === "SUCCESS";
          return {
            ...t,
            score: t.score + breakdown.totalPoints,
            successfulThrows: t.successfulThrows + (isSuccess ? 1 : 0),
            perfectAngles:
              t.perfectAngles + (isSuccess && result.grade === "PERFECT" ? 1 : 0),
            currentStreak: nextStreak,
            bestStreak: Math.max(t.bestStreak, nextStreak),
          };
        })
      );

      // Smooth auto-advance after students celebrate the result (teacher can also click Next Turn)
      schedule(() => {
        advanceToNextTurn();
      }, 2800);
    },
    [activeTeamIdx, advanceToNextTurn, currentRoundNumber, schedule, settings, teams]
  );

  // =========================================================================
  // 10. SPEECH BUBBLE MESSAGE FOR ACTIVE CHARACTER
  // =========================================================================
  const speechInfo = useMemo<{
    text: string | null;
    tone: "success" | "info" | "warn" | "error";
  }>(() => {
    if (phase === "ANSWER_CHECK") {
      if (answerState === "CORRECT") {
        return { text: "Correct! Rolling Power!", tone: "success" };
      }
      if (answerState === "WRONG") {
        return { text: "Oops! Next team's turn!", tone: "error" };
      }
    }
    if (phase === "POWER_GENERATION") {
      return { text: "Feeling the strength!", tone: "info" };
    }
    if (phase === "ANGLE_SELECTION") {
      return { text: "Correct! Choose the Angle!", tone: "success" };
    }
    if (phase === "THROWING") {
      return { text: "Here it goes!!", tone: "info" };
    }
    if ((phase === "RESULT" || phase === "SCORE_UPDATE") && simulation) {
      if (simulation.outcome === "SUCCESS") {
        return {
          text:
            simulation.grade === "PERFECT"
              ? "BULLSEYE!! PERFECT ANGLE!"
              : "THROUGH THE RING!!",
          tone: "success",
        };
      }
      if (simulation.outcome === "NEAR_MISS") {
        return { text: "So close! Grazed the bamboo rim!", tone: "warn" };
      }
      return { text: "Missed the ring — try next round!", tone: "error" };
    }
    return { text: null, tone: "info" };
  }, [answerState, phase, simulation]);

  // =========================================================================
  // RENDER 1: QUESTION EDITOR
  // =========================================================================
  if (screen === "setup") {
    return (
      <NemConGameEditor
        game={activeGame}
        onSave={handleSaveGame}
        onCancel={() => {
          if (activeGame.questions.length > 0 && !initialGame?.editMode) {
            setScreen("menu");
          } else {
            onViewChange("home", { __stepBack: true });
          }
        }}
      />
    );
  }

  // =========================================================================
  // RENDER 2: UNIFIED STUDY MODE
  // =========================================================================
  if (screen === "study") {
    return (
      <UnifiedStudyMode
        questions={allQuestionsDB}
        onClose={() => setScreen("menu")}
        backLabel="Back to Lobby"
        title="Ném Còn Study Mode"
        itemLabel="Question"
        containerId="nem-con-study-container"
        zIndexClass="z-[100]"
        defaultTheme="classroom"
        autoGenerateChoices={true}
      />
    );
  }

  // =========================================================================
  // RENDER 3: PLATFORM GAME LOBBY (Copies Exact Setup of Other Studio Games)
  // =========================================================================
  if (screen === "menu") {
    return (
      <div
        id="game-container"
        className="w-full min-h-full flex-1 relative select-none flex flex-col"
      >
        <MysteryBox3DLobby
          headerBannerSrc={NEM_CON_ASSETS.cardCover}
          headerBannerAlt="Ném Còn – The Ultimate Throwing Challenge"
          headerBannerFramed={true}
          themeVariant="default"
          showModeAndTheme={false}
          optionsSubtitle="Configure Ném Còn teams, Vietnamese ethnic champions, rounds, wind, and difficulty"
          startButtonText="PLAY NÉM CÒN!"
          numPlayers={2}
          onSelectNumPlayers={() => {
            // Ném Còn is a 2-team head-to-head festival championship
          }}
          questionCount={Math.max(10, allQuestionsDB.length)}
          selectedQuestionLimit={selectedQuestionLimit}
          onSelectQuestionLimit={(limit) => {
            const even = Math.max(4, Math.min(20, Math.round(limit / 2) * 2));
            setSelectedQuestionLimit(even);
            setSettings((prev) => ({ ...prev, totalRounds: even / 2 }));
          }}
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
          teamsSubtitle="Pick authentic Vietnamese ethnic group festival champions (Thái Đen, H'Mông Hoa, Tày, Dao Đỏ, Mường, Nùng) in exact traditional attire!"
          customCharacterOptions={NEM_CON_CHARACTERS.map((char) => ({
            id: char.id,
            name: char.name,
            subtitle: char.subtitle,
            badge: char.badge,
            swatches: char.swatches,
            renderAvatar: () => (
              <div className="w-full h-full flex items-end justify-center pt-0.5">
                {char.avatarImg ? (
                  <img
                    src={char.avatarImg}
                    alt={`${char.name} (${char.ethnicGroup})`}
                    referrerPolicy="no-referrer"
                    className="h-[92%] w-auto max-w-[94%] object-contain drop-shadow"
                  />
                ) : (
                  <EthnicCharacterPortraitSVG character={char} className="h-[92%] w-auto" />
                )}
              </div>
            ),
            renderShowcase: () => (
              <div className="w-full h-full flex flex-col items-center justify-center px-2 py-1">
                {char.avatarImg ? (
                  <img
                    src={char.avatarImg}
                    alt={`${char.name} (${char.ethnicGroup})`}
                    referrerPolicy="no-referrer"
                    className="h-[235px] sm:h-[290px] md:h-[330px] max-h-[86%] w-auto max-w-[94%] object-contain drop-shadow-[0_14px_24px_rgba(15,23,42,0.42)] transition-transform duration-200 group-hover:scale-[1.04]"
                  />
                ) : (
                  <EthnicCharacterPortraitSVG
                    character={char}
                    className="h-[235px] sm:h-[290px] md:h-[330px] max-h-[86%] w-auto drop-shadow-[0_14px_24px_rgba(15,23,42,0.42)]"
                  />
                )}
                <p className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 text-center max-w-[260px] leading-tight">
                  {char.ethnicGroup} · {char.region}
                </p>
              </div>
            ),
          }))}
          onChangeTeamAvatar={(teamIndex, avatarId) => {
            setTeamAvatars((prev) => {
              const next = [...prev];
              next[teamIndex] = avatarId;
              return next;
            });
            nemConSfx.playClick();
          }}
          onRandomizeTeamAvatars={() => {
            const pool = NEM_CON_CHARACTERS.map((c) => c.id).sort(
              () => Math.random() - 0.5
            );
            setTeamAvatars([pool[0], pool[1]]);
            nemConSfx.playClick();
          }}
          difficulty={mapDifficultyToLobby(settings.difficulty)}
          onSelectDifficulty={(d) =>
            setSettings((prev) => ({ ...prev, difficulty: mapLobbyDifficulty(d) }))
          }
          answerBonusPoints={settings.perfectAngleBonus > 0}
          onToggleBonus={() =>
            setSettings((prev) => ({
              ...prev,
              perfectAngleBonus: prev.perfectAngleBonus > 0 ? 0 : 2,
            }))
          }
          wrongAnswerPenalty={settings.windEnabled}
          onTogglePenalty={() =>
            setSettings((prev) => ({ ...prev, windEnabled: !prev.windEnabled }))
          }
          isMuted={!settings.sfxEnabled}
          onToggleMute={() =>
            setSettings((prev) => ({ ...prev, sfxEnabled: !prev.sfxEnabled }))
          }
          soundVolume={settings.volume}
          onChangeSoundVolume={(v) =>
            setSettings((prev) => ({ ...prev, sfxEnabled: true, volume: v }))
          }
          selectedTheme={selectedTheme}
          onSelectTheme={(t) => setSelectedTheme(t)}
          onStartGame={() => startNewGame()}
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
            gameType: "nem-con",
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

  // =========================================================================
  // RENDER 4: ACTIVE FULL-SCREEN 16:9 NÉM CÒN ARCADE ARENA
  // =========================================================================
  return (
    <div
      id="nem-con-arena"
      className="relative w-full h-full min-h-[640px] flex-1 bg-[#140C1C] overflow-hidden select-none flex flex-col"
    >
      {/* FULL-BLEED FESTIVAL STAGE CANVAS */}
      <div className="absolute inset-0">
        <NemConStageCanvas
          phase={phase}
          activeCharacter={activeCharacter}
          activeTeamName={activeTeam?.name || "Red Dragons"}
          selectedAngle={selectedAngle}
          wind={wind}
          simulation={simulation}
          speechText={speechInfo.text}
          speechTone={speechInfo.tone}
          floatingPoints={floatingPoints}
          onRingImpact={handleRingImpact}
          onThrowAnimationComplete={handleThrowAnimationComplete}
        />
      </div>

      {/* =============================================================== */}
      {/* TOP NAVIGATION BAR (Matches Reference Top-Left & Top-Right HUD) */}
      {/* =============================================================== */}
      <header className="relative z-30 w-full flex items-center justify-between px-3 md:px-5 pt-2.5 pointer-events-none">
        {/* Left Navigation Buttons: Lobby · Questions · Finish */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              clearScheduledTimers();
              setPhase("LOBBY");
              setScreen("menu");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-[#312E81] to-[#1E1B4B] border-[2.5px] border-[#FBBF24] text-white font-black text-xs md:text-sm shadow-md hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-4 h-4 text-amber-300" />
            <span>Lobby</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearScheduledTimers();
              setScreen("setup");
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-[#FFFBEB] to-[#FDE68A] border-[2.5px] border-[#B45309] text-[#451A03] font-black text-xs md:text-sm shadow-md hover:brightness-105 cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-amber-800" />
            <span>Questions</span>
          </button>

          <button
            type="button"
            onClick={() => {
              clearScheduledTimers();
              setPhase("GAME_COMPLETE");
              nemConSfx.playVictory();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-[#DC2626] to-[#991B1B] border-[2.5px] border-[#FBBF24] text-white font-black text-xs md:text-sm shadow-md hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <Flag className="w-4 h-4 text-amber-300" />
            <span>Finish</span>
          </button>
        </div>

        {/* Right Utility Controls: Sound · Music · Settings · Fullscreen */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, sfxEnabled: !prev.sfxEnabled }))
            }
            aria-label={settings.sfxEnabled ? "Mute sound effects" : "Enable sound effects"}
            title={settings.sfxEnabled ? "Sound FX On" : "Sound FX Off"}
            className={`w-10 h-10 rounded-full border-[2.5px] border-[#FBBF24] flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105 ${
              settings.sfxEnabled
                ? "bg-gradient-to-b from-[#312E81] to-[#1E1B4B] text-amber-300"
                : "bg-slate-800/80 text-slate-400"
            }`}
          >
            {settings.sfxEnabled ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, musicEnabled: !prev.musicEnabled }))
            }
            aria-label={settings.musicEnabled ? "Turn festival music off" : "Turn festival music on"}
            title={settings.musicEnabled ? "Festival Music On" : "Festival Music Off"}
            className={`w-10 h-10 rounded-full border-[2.5px] border-[#FBBF24] flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105 ${
              settings.musicEnabled
                ? "bg-gradient-to-b from-emerald-600 to-emerald-800 text-amber-200"
                : "bg-gradient-to-b from-[#312E81] to-[#1E1B4B] text-amber-300/70"
            }`}
          >
            <Music className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            aria-label="Open game settings"
            title="Game Settings"
            className="w-10 h-10 rounded-full bg-gradient-to-b from-[#312E81] to-[#1E1B4B] border-[2.5px] border-[#FBBF24] text-amber-300 flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105"
          >
            <Settings className="w-5 h-5" />
          </button>

          <FullscreenButton targetId="nem-con-arena" />
        </div>
      </header>

      {/* =============================================================== */}
      {/* TEAM SCOREBOARD ROW (Crimson Dragons Left · Jade Tigers Right)  */}
      {/* =============================================================== */}
      <div className="relative z-20 mt-2 pointer-events-none">
        <TeamScoreboard
          teams={teams}
          activeTeamIndex={activeTeamIdx}
          roundNumber={currentRoundNumber}
          totalRounds={settings.totalRounds}
        />
      </div>

      {/* =============================================================== */}
      {/* CENTER-TOP STAGE OVERLAYS (Strictly Phase-Gated!)               */}
      {/* =============================================================== */}
      <div className="relative z-20 flex-1 flex flex-col justify-between px-3 md:px-6 pb-3 pt-1 pointer-events-none">
        {/* TOP-CENTER: Wind Badge + Question Panel (only during QUESTION / ANSWER_CHECK) */}
        <div className="flex flex-col items-center gap-2">
          <WindIndicator
            wind={wind}
            roundNumber={currentRoundNumber}
            totalRounds={settings.totalRounds}
          />

          {(phase === "QUESTION" || phase === "ANSWER_CHECK") && (
            <QuestionPanel
              question={currentQuestion}
              questionNumber={turnIndex + 1}
              totalQuestions={totalTurns}
              activeTeam={activeTeam}
              selectedOption={selectedOption}
              answerState={answerState}
              timeLeft={questionTimeLeft}
              maxTime={settings.questionTimerSeconds}
              onSelectOption={handleSelectAnswer}
            />
          )}
        </div>

        {/* BOTTOM-CENTER: Strictly Phase-Gated Controls */}
        <div className="w-full flex flex-col items-center justify-end pb-1">
          {/* PHASE B: Animated Random Power Generation */}
          {phase === "POWER_GENERATION" && (
            <div className="mb-4 animate-in zoom-in-95 duration-200">
              <RandomPowerPanel displayPower={displayPower} isSpinning={true} />
            </div>
          )}

          {/* PHASE C: Angle Selector + Power Display + THROW Button */}
          {phase === "ANGLE_SELECTION" && (
            <AngleSelector
              angle={selectedAngle}
              power={generatedPower}
              isAngleConfirmed={false}
              onChangeAngle={handleAngleChange}
              onConfirmAndThrow={handleConfirmAndThrow}
            />
          )}

          {/* PHASE F: Result Summary & Instant Next Turn Override */}
          {(phase === "RESULT" || phase === "SCORE_UPDATE") && simulation && (
            <div className="pointer-events-auto animate-in fade-in slide-in-from-bottom-3 duration-200 mb-2">
              <div
                className={`flex flex-wrap items-center justify-center gap-4 px-5 py-3 rounded-2xl border-[3px] shadow-[0_12px_28px_rgba(0,0,0,0.5)] ${
                  simulation.outcome === "SUCCESS"
                    ? "bg-gradient-to-r from-emerald-900/95 to-emerald-800/95 border-amber-300 text-white"
                    : simulation.outcome === "NEAR_MISS"
                    ? "bg-gradient-to-r from-amber-900/95 to-orange-900/95 border-amber-400 text-white"
                    : "bg-gradient-to-r from-slate-900/95 to-rose-950/95 border-rose-400 text-white"
                }`}
              >
                <div className="text-left">
                  <div className="font-black text-base md:text-lg leading-tight">
                    {simulation.outcome === "SUCCESS"
                      ? simulation.grade === "PERFECT"
                        ? "PERFECT THROW! CLEAN THROUGH THE RING!"
                        : "SUCCESSFUL THROW! THROUGH THE RING!"
                      : simulation.outcome === "NEAR_MISS"
                      ? "NEAR MISS! GRAZED THE RING RIM!"
                      : "MISSED THE RING!"}
                  </div>
                  <div className="text-xs font-bold text-amber-200/95 mt-0.5 tabular-nums">
                    Power {simulation.power} · Your Angle {simulation.selectedAngle}° · Ideal{" "}
                    {simulation.idealAngle}°
                    {lastPointsBreakdown && lastPointsBreakdown.bonusLabels.length > 0 && (
                      <span> · {lastPointsBreakdown.bonusLabels.join(" + ")}</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={advanceToNextTurn}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#451A03] font-black text-sm shadow cursor-pointer whitespace-nowrap"
                >
                  <span>Next Turn</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =============================================================== */}
      {/* GAME COMPLETE: FULL-SCREEN VICTORY CELEBRATION                  */}
      {/* =============================================================== */}
      {phase === "GAME_COMPLETE" && (
        <VictoryScreen
          teams={teams}
          totalRounds={settings.totalRounds}
          onPlayAgain={() => startNewGame(settings.totalRounds)}
          onReturnToLobby={() => {
            clearScheduledTimers();
            setPhase("LOBBY");
            setScreen("menu");
          }}
          onReviewQuestions={() => {
            clearScheduledTimers();
            setScreen("study");
          }}
        />
      )}

      {/* =============================================================== */}
      {/* SETTINGS MODAL (Configure Rounds, Timer, Wind, Bonuses)         */}
      {/* =============================================================== */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#FFFDF2] border-4 border-[#D97706] rounded-3xl p-6 text-[#1E1B4B] shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black">Ném Còn Settings</h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                aria-label="Close settings"
                className="p-1.5 rounded-lg hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm font-bold">
              <div className="flex items-center justify-between">
                <span>Difficulty (Ring Tolerance)</span>
                <select
                  value={settings.difficulty}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      difficulty: e.target.value as NemConDifficulty,
                    }))
                  }
                  className="px-3 py-1.5 rounded-lg border border-amber-900/25 bg-white font-bold"
                >
                  <option value="Easy">Easy (Wide Ring)</option>
                  <option value="Medium">Medium (Standard)</option>
                  <option value="Hard">Hard (Precision)</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span>Wind Physics</span>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((p) => ({ ...p, windEnabled: !p.windEnabled }))
                  }
                  className={`px-3.5 py-1.5 rounded-lg font-black cursor-pointer ${
                    settings.windEnabled
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {settings.windEnabled ? "Enabled" : "Disabled"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span>Question Timer</span>
                <select
                  value={settings.questionTimerSeconds}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      questionTimerSeconds: Number(e.target.value),
                    }))
                  }
                  className="px-3 py-1.5 rounded-lg border border-amber-900/25 bg-white font-bold"
                >
                  <option value={0}>Off (Teacher Paced)</option>
                  <option value={15}>15 seconds</option>
                  <option value={20}>20 seconds</option>
                  <option value={30}>30 seconds</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span>Perfect Angle Bonus</span>
                <select
                  value={settings.perfectAngleBonus}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      perfectAngleBonus: Number(e.target.value),
                    }))
                  }
                  className="px-3 py-1.5 rounded-lg border border-amber-900/25 bg-white font-bold"
                >
                  <option value={0}>Off (+0)</option>
                  <option value={2}>+2 Points</option>
                  <option value={4}>+4 Points</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span>Near-Miss Reward</span>
                <select
                  value={settings.nearMissPoints}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      nearMissPoints: Number(e.target.value),
                    }))
                  }
                  className="px-3 py-1.5 rounded-lg border border-amber-900/25 bg-white font-bold"
                >
                  <option value={0}>0 Points (Official)</option>
                  <option value={1}>+1 Consolation</option>
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span>Sound Volume</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, volume: Number(e.target.value) }))
                  }
                  className="w-32 accent-amber-600"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSettingsModal(false)}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black text-sm cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
