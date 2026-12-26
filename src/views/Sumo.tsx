import { MediaPickerModal } from "../components/MediaPickerModal";
import { BulkPasteVideoModal } from "../components/BulkPasteVideoModal";
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ViewState } from "../types";
import { FullscreenButton } from "../components/FullscreenButton";
import { ArrowLeft, Edit3, Trash2, Heart, Plus, Sparkles, BookOpen, Search, Save, X, Play, Folder, Image as ImageIcon, Info, ClipboardList, Copy, Trophy, Shuffle, Volume2, VolumeX, Users, Camera, Type, Check, Clock, Lock, Mic } from "lucide-react";
import { FighterVoiceStudioModal } from "../components/FighterVoiceStudioModal";
import { useAuth } from "../contexts/AuthContext";
import { GameModeModal } from "../components/GameModeModal";
import { UnifiedStudyMode } from "../components/UnifiedStudyMode";
import { SetupCurriculumHeader, SmartOptionInput, SmartQuestionInput, convertQuestionsContentMode } from "../components/SetupSmartControls";
import { OptionContentMode, parseOptionContent, formatOptionContent } from "../utils/mediaAndPresets";
import { persistUserGameToCloudAndCache } from "../utils/platformCache";
import {
  MysteryBox3DLobby,
  TransparentCutoutImage,
  CUTE_HAMSTER_ICONS,
  BoxDifficultyMode,
  ArenaThemeId,
} from "../components/MysteryBox3DLobby";
const hamsterCombatBannerImg = "/images/mb3d/hamster-combat-banner-cutout.png";
const pushWarsBannerImg = "/images/mb3d/push-wars-banner-cutout.jpg";
const pushWarsSingleIconImg = "/images/mb3d/push-wars-single-icon.jpg";
const pushWarsMultiIconImg = "/images/mb3d/push-wars-multi-icon.jpg";
import sumoNormalModeIconImg from "../assets/images/hamster_combat_normal_icon_1796662497668.jpg";
import sumoMultiplayerPhonesQrIconImg from "../assets/images/hamster_combat_qr_icon_1796662498774.jpg";
import {
  SumoStadiumEnvironment,
  SumoCharacter,
  CircularSumoArena,
  SumoCharacterPickerModal,
  SUMO_CHARACTER_OPTIONS,
  SUMO_CAMERA_OPTIONS,
  SumoCharacterType,
  SumoCameraMode,
  FightingAttackEvent,
  FightingStrikeStyle,
} from "../components/SumoStadiumEnvironment";
import { preloadSumoModels } from "../components/Sumo3DCharacter";
import {
  PushWarsEnvironment,
  PushWarsArena3D,
  PushWarsEvent,
  PUSH_WARS_CHARACTER_OPTIONS,
  PUSH_WARS_PUSHES_TO_WIN,
  PushWarsAvatarIcon,
  preloadPushWarsSprites,
  getContrastingPushWarsPair,
  isDefaultPushWarsTeamName,
} from "../components/PushWarsArena3D";
import { SumoRoyaleMultiplayer } from "../components/SumoRoyaleMultiplayer";
import {
  announceTekkenVoice,
  playFighterBattleCry,
  playFighterSignatureVoice,
  playFightingSFX,
  preloadCustomFighterVoices,
  setFightingAudioMuted,
  setFightingAudioVolume,
  unlockFightingAudio,
} from "../utils/fightingAudio";
import {
  playPushWarsSFX,
  setPushWarsAudioMuted,
  setPushWarsAudioVolume,
} from "../utils/pushWarsAudio";
import {
  FlashcardWordCombatArena,
  FlashcardWordItem,
  extractSingleWordFlashcardItems,
} from "../components/FlashcardWordCombatArena";
import {
  TournamentAdvancementEvent,
  TournamentBracketState,
  TournamentMatch,
  buildTournamentBracket,
  findMatchById,
  getFighterDisplayName,
  recordTournamentMatchWinner,
  rerollTournamentMatchFighters,
  reshuffleTournamentBracket,
  selectTournamentMatch,
} from "../utils/sumoTournament";
import {
  SumoTournamentBracketStage,
  SumoTournamentVictoryCutscene,
  TournamentClassPickerModal,
} from "../components/SumoTournamentUI";
import {
  SavedTournamentEntry,
  deleteClassTournament,
  loadSavedTournaments,
  readLocalSavedTournaments,
  saveClassTournament,
} from "../lib/sumoTournamentPersistence";
import { YouTubeBgmHandle, YouTubeBgmPlayer } from "../components/YouTubeBgmPlayer";

const HAMSTER_BATTLE_MUSIC_ID = "1ZCmQkKN5tc";
const TOURNAMENT_PAIRING_MUSIC_ID = "CSo5xx27xY4";

let soundMutedGlobal = false;

const playSFX = (type: 'push' | 'stun' | 'win' | 'taiko' | 'clack' | 'freeze' | 'combo' | 'heavy' | 'shield' | 'slash' | 'kick' | 'ko') => {
  if (soundMutedGlobal) return;
  unlockFightingAudio();
  if (type === 'slash' || type === 'kick' || type === 'ko' || type === 'stun' || type === 'freeze' || type === 'win' || type === 'clack') {
    playFightingSFX(type);
    return;
  }
  if (type === 'taiko') {
    playFightingSFX('round_start');
    return;
  }
  if (type === 'combo') {
    playFightingSFX('combo2_finisher');
    return;
  }
  if (type === 'heavy') {
    playFightingSFX('combo3_super');
    return;
  }
  if (type === 'push') {
    playFightingSFX('slash');
    return;
  }
  playFightingSFX('clack');
};

import { doc, getDoc, updateDoc, addDoc, collection, query, where, getDocs, deleteDoc } from "firebase/firestore";
import { db } from "../lib/firebase";

interface Question {
  id: number | string;
  text: string;
  image?: string;
  options: string[];
  answerIndex: number;
}

interface GameData {
  id: number | string;
  title?: string;
  folderId?: string;
  topic?: string;
  classLevel?: string;
  questions: Question[];
  isPublic?: boolean;
}

const BLANK_QUESTION = (): Question => ({
  id: Date.now(),
  text: "",
  options: ["", "", "", ""],
  answerIndex: 0
});

const DEFAULT_QUESTIONS: Question[] = [];


function PlayingStageEnvironment({
  isPushWars,
  battlePos,
  winner,
  winnerSide,
  isRumbling,
  leftCharacter,
  rightCharacter,
  pushEnvContainerRef,
  children,
}: {
  isPushWars: boolean;
  battlePos: number;
  winner: string | null;
  winnerSide?: 'left' | 'right' | null;
  isRumbling: boolean;
  leftCharacter?: SumoCharacterType;
  rightCharacter?: SumoCharacterType;
  pushEnvContainerRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  if (isPushWars) {
    return (
      <PushWarsEnvironment
        pushPos={battlePos}
        winner={winner}
        winnerSide={winnerSide}
        isRumbling={isRumbling}
        leftCharacter={leftCharacter}
        rightCharacter={rightCharacter}
        containerRef={pushEnvContainerRef}
      >
        {children}
      </PushWarsEnvironment>
    );
  }
  return (
    <SumoStadiumEnvironment
      battlePos={battlePos}
      winner={winner}
      isRumbling={isRumbling}
    >
      {children}
    </SumoStadiumEnvironment>
  );
}

export function Sumo({
  onViewChange,
  initialGame,
  variant = 'hamster-combat',
}: {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
  variant?: 'hamster-combat' | 'push-wars';
}) {
  const isPushWars = variant === 'push-wars';
  const gameBrandTitle = isPushWars ? 'Push Wars' : 'Hamster Combat';
  const gameTypeId = isPushWars ? 'push-wars' : 'sumo';
  const { user } = useAuth();
  const flashcardWordItems = React.useMemo<FlashcardWordItem[]>(() => {
    if (Array.isArray(initialGame?.flashcardWordItems) && initialGame.flashcardWordItems.length > 0) {
      return initialGame.flashcardWordItems as FlashcardWordItem[];
    }
    if (
      initialGame?.isFlashcardWordCombat ||
      initialGame?.originalGameType === 'flashcards-match' ||
      initialGame?.gameType === 'flashcards-match' ||
      (Array.isArray(initialGame?.cards) && initialGame.cards.length > 0)
    ) {
      return extractSingleWordFlashcardItems(initialGame);
    }
    return [];
  }, [initialGame]);

  const isFlashcardWordCombat = Boolean(
    (initialGame?.isFlashcardWordCombat ||
      initialGame?.originalGameType === 'flashcards-match' ||
      initialGame?.gameType === 'flashcards-match' ||
      (Array.isArray(initialGame?.cards) &&
        initialGame.cards.length > 0 &&
        (!initialGame.customQuestions || initialGame.customQuestions.length === 0))) &&
      flashcardWordItems.length > 0
  );

  const [flashcardWordIdx, setFlashcardWordIdx] = useState(0);

  const hasLoadedQuestions = Boolean(
    initialGame && (
      (initialGame.customQuestions && initialGame.customQuestions.length > 0) ||
      (initialGame.questions && initialGame.questions.length > 0) ||
      flashcardWordItems.length > 0
    )
  );
  const isInitialStudentJoin = Boolean(initialGame?.roomCode || initialGame?.isStudentJoin);
  const [royaleRole, setRoyaleRole] = useState<'host' | 'student'>(
    isInitialStudentJoin ? 'student' : 'host'
  );
  const [royaleInitialCode, setRoyaleInitialCode] = useState<string | undefined>(
    initialGame?.roomCode ? String(initialGame.roomCode).toUpperCase() : undefined
  );
  const [screen, setScreen] = useState<'menu' | 'playing' | 'end' | 'setup' | 'study' | 'royale' | 'tournament'>(
    isInitialStudentJoin
      ? 'royale'
      : initialGame && !initialGame.editMode && hasLoadedQuestions
      ? 'menu'
      : 'setup'
  );
  const [showModeModal, setShowModeModal] = useState(false);
  const [showCharacterModal, setShowCharacterModal] = useState(false);
  const [showVoiceStudioModal, setShowVoiceStudioModal] = useState(false);
  const [voiceStudioFighter, setVoiceStudioFighter] = useState<SumoCharacterType>('ronaldo');
  const [tournamentBracket, setTournamentBracket] = useState<TournamentBracketState | null>(null);
  const [savedClassTournaments, setSavedClassTournaments] = useState<
    Record<string, SavedTournamentEntry>
  >(() => readLocalSavedTournaments(user?.uid));
  const [showTournamentClassPicker, setShowTournamentClassPicker] = useState(false);
  const [showTournamentPeek, setShowTournamentPeek] = useState(false);
  const [activeTournamentMatchId, setActiveTournamentMatchId] = useState<string | null>(null);
  const [recordedTournamentMatchId, setRecordedTournamentMatchId] = useState<string | null>(null);
  const [pendingAdvancement, setPendingAdvancement] = useState<TournamentAdvancementEvent | null>(null);

  // Hydrate saved per-class tournament pairings whenever active user changes
  useEffect(() => {
    let cancelled = false;
    setSavedClassTournaments(readLocalSavedTournaments(user?.uid));
    loadSavedTournaments(user?.uid)
      .then((merged) => {
        if (!cancelled) {
          setSavedClassTournaments(merged);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  // Automatically save the active class tournament pairing on every creation, match result, reroll, or reshuffle
  useEffect(() => {
    if (!tournamentBracket) return;
    let cancelled = false;
    saveClassTournament(tournamentBracket, user?.uid)
      .then((entry) => {
        if (!cancelled) {
          setSavedClassTournaments((prev) => ({
            ...prev,
            [entry.classKey]: entry,
          }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tournamentBracket, user?.uid]);
  const [leftCharacter, setLeftCharacter] = useState<SumoCharacterType>(
    isPushWars ? 'warrior_mouse' : 'messi'
  );
  const [rightCharacter, setRightCharacter] = useState<SumoCharacterType>(
    isPushWars ? 'ninja_mouse' : 'ronaldo'
  );
  const [cameraMode, setCameraMode] = useState<SumoCameraMode>('dynamic');

  useEffect(() => {
    if (isPushWars) {
      preloadPushWarsSprites();
    } else {
      preloadSumoModels([leftCharacter, rightCharacter]);
    }
  }, [isPushWars, leftCharacter, rightCharacter]);
  const [fontSizeScale, setFontSizeScale] = useState<'small' | 'medium' | 'large'>('medium');
  const [showFontSizePopup, setShowFontSizePopup] = useState(false);

  const cycleCameraMode = useCallback(() => {
    setCameraMode((prev) => {
      const idx = SUMO_CAMERA_OPTIONS.findIndex((c) => c.id === prev);
      return SUMO_CAMERA_OPTIONS[(idx + 1) % SUMO_CAMERA_OPTIONS.length].id;
    });
  }, []);
  const [studyIndex, setStudyIndex] = useState(0);
  const [studySelectedOption, setStudySelectedOption] = useState<number | null>(null); 
  const [folders, setFolders] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (initialGame) {
      if (initialGame.roomCode || initialGame.isStudentJoin) {
        setRoyaleRole('student');
        setRoyaleInitialCode(
          initialGame.roomCode ? String(initialGame.roomCode).toUpperCase() : undefined
        );
        setScreen('royale');
        return;
      }

      const qList = (initialGame.customQuestions && initialGame.customQuestions.length > 0)
        ? initialGame.customQuestions
        : (initialGame.questions && initialGame.questions.length > 0 ? initialGame.questions : [BLANK_QUESTION()]);

      setActiveGame({
        id: initialGame.id || Date.now(),
        title: initialGame.name || initialGame.title || initialGame.topic || "",
        folderId: initialGame.folderId || "",
        topic: initialGame.topic || initialGame.name || "",
        classLevel: initialGame.className || initialGame.classLevel || "",
        questions: qList,
        isPublic: initialGame.isPublic || false
      });

      if (!initialGame.editMode && hasLoadedQuestions) {
        // 1-Word Flashcard Combat is Tablet / Smart Board only (no QR phone multiplayer)
        setShowStartBattleModal(!isFlashcardWordCombat);
        setScreen('menu');
      } else {
        setScreen('setup');
      }
    }
  }, [initialGame, hasLoadedQuestions, isFlashcardWordCombat]);

  useEffect(() => {
    if (user) {
      const fetchFolders = async () => {
        try {
          const qFolders = query(collection(db, 'gameFolders'), where('userId', '==', user.uid));
          const snap = await getDocs(qFolders);
          const fData: { id: string; name: string }[] = [];
          snap.forEach(d => fData.push({ id: d.id, name: d.data().name }));
          setFolders(fData);
        } catch (err) {
          console.error("Error loading folders", err);
        }
      };
      fetchFolders();
    }
  }, [user]);

  const [activeGame, setActiveGame] = useState<GameData | null>(() => {
    if (initialGame) {
      const qList = (initialGame.customQuestions && initialGame.customQuestions.length > 0)
        ? initialGame.customQuestions
        : (initialGame.questions && initialGame.questions.length > 0 ? initialGame.questions : [BLANK_QUESTION()]);
      return {
        id: initialGame.id,
        title: initialGame.name || initialGame.title || initialGame.topic || "",
        folderId: initialGame.folderId || "",
        topic: initialGame.topic || initialGame.name || "",
        classLevel: initialGame.className || initialGame.classLevel || "",
        questions: qList,
        isPublic: initialGame.isPublic || false
      };
    }
    return {
      id: Date.now(),
      title: "",
      folderId: "",
      topic: "",
      classLevel: "",
      questions: [{ id: Date.now(), text: '', options: ['', '', '', ''], answerIndex: 0 }]
    };
  });

  const savingGameRef = useRef(false);
  const saveGame = async (gameData: GameData) => {
    if (savingGameRef.current) return;
    savingGameRef.current = true;
    try {
      const isPublicBool = Boolean(gameData.isPublic);
      const now = new Date().toISOString();

      const gameToSave = JSON.parse(JSON.stringify({
        name: gameData.topic || gameData.title || gameBrandTitle,
        title: gameData.title || gameData.topic || gameBrandTitle,
        folderId: gameData.folderId || "",
        topic: gameData.topic || "",
        className: gameData.classLevel || "",
        gameType: gameTypeId,
        originalGameType: gameTypeId,
        customQuestions: gameData.questions,
        userId: user?.uid || 'local-user',
        creatorName: user?.displayName || user?.email?.split('@')[0] || "Teacher",
        creatorEmail: user?.email || "",
        updatedAt: now,
        publishedAt: isPublicBool ? now : (initialGame?.publishedAt || null),
        createdAt: initialGame?.createdAt || now,
        isPublic: isPublicBool,
      }));

      await persistUserGameToCloudAndCache(db, user, gameToSave, {
        existingGame: initialGame,
      });
      onViewChange("games");
    } catch (e: any) {
      console.error("Error saving game", e);
      onViewChange("games");
    } finally {
      savingGameRef.current = false;
    }
  };

  const allQuestionsDB = (activeGame?.questions && activeGame.questions.length > 0) ? activeGame.questions : DEFAULT_QUESTIONS;
  const [selectedQuestionLimit, setSelectedQuestionLimit] = useState<number | null>(null);
  const effectiveQuestionLimit = Math.max(
    1,
    Math.min(
      Math.max(1, allQuestionsDB.length),
      selectedQuestionLimit ?? Math.max(1, allQuestionsDB.length)
    )
  );
  const questionsDB = allQuestionsDB.slice(0, effectiveQuestionLimit);

  const [timerMinutes, setTimerMinutes] = useState<number>(0);
  const [playerNames, setPlayerNames] = useState<string[]>(
    isPushWars ? ['Blue Team', 'Pink Team'] : ['Team 1', 'Team 2']
  );
  const [teamAvatars, setTeamAvatars] = useState<number[]>(
    isPushWars ? [1, 2] : [4, 3]
  );
  const [lobbyDifficulty, setLobbyDifficulty] = useState<BoxDifficultyMode>('medium');
  const [answerBonusPoints, setAnswerBonusPoints] = useState<boolean>(true);
  const [wrongAnswerPenalty, setWrongAnswerPenalty] = useState<boolean>(true);
  const [soundVolume, setSoundVolume] = useState<number>(75);
  const [selectedTheme, setSelectedTheme] = useState<ArenaThemeId>('theme-sky');

  const activeTournamentMatch =
    tournamentBracket && activeTournamentMatchId
      ? findMatchById(tournamentBracket, activeTournamentMatchId)
      : null;

  const pwColorPair = getContrastingPushWarsPair(leftCharacter, rightCharacter);

  const blueDisplayName =
    activeTournamentMatch?.playerA?.name ||
    (playerNames[0] && playerNames[0].trim()
      ? playerNames[0].trim()
      : isPushWars
      ? pwColorPair.leftMeta.defaultTeamName
      : 'Team 1');
  const redDisplayName =
    activeTournamentMatch?.playerB?.name ||
    (playerNames[1] && playerNames[1].trim()
      ? playerNames[1].trim()
      : isPushWars
      ? pwColorPair.rightMeta.defaultTeamName
      : 'Team 2');

  const [questionMode, setQuestionMode] = useState<'single' | 'split'>('single');
  const [showStartBattleModal, setShowStartBattleModal] = useState(true);
  const questionModeRef = useRef<'single' | 'split'>('single');
  const leftQuestionsRef = useRef<any[]>([]);
  const rightQuestionsRef = useRef<any[]>([]);

  useEffect(() => {
    questionModeRef.current = questionMode;
  }, [questionMode]);

  const generateQuestionObj = (q: any) => {
    if (!q) {
      return { text: "Question", options: ["Option A", "Option B"], correctIndex: 0 };
    }
    
    // Get valid options
    let validOptions = Array.isArray(q.options) 
      ? [...q.options].filter(o => typeof o === 'string' && o.trim() !== "") 
      : [];
    
    const correctOpt = (Array.isArray(q.options) && q.options[q.answerIndex]) || validOptions[0] || "Correct Answer";
    
    // Ensure correct option is included
    if (!validOptions.includes(correctOpt)) {
       validOptions.unshift(correctOpt);
    }
    
    // Preserve natural option count for 2, 3, or 4 options (e.g. True/False or multiple choice)
    if (validOptions.length < 2) {
      validOptions.push("Option B");
    } else if (validOptions.length > 4) {
      // If there are more than 4, keep the correct one and 3 others
      const wrongOpts = validOptions.filter(o => o !== correctOpt).sort(() => Math.random() - 0.5).slice(0, 3);
      validOptions = [correctOpt, ...wrongOpts];
    }
    
    // Shuffle options
    const shuffledOpts = [...validOptions].sort(() => Math.random() - 0.5);
    
    return {
      text: q.text || "Question",
      image: q.image,
      options: shuffledOpts,
      correctIndex: Math.max(0, shuffledOpts.indexOf(correctOpt))
    };
  };

  const generateQuestion = (index: number) => {
    const q = questionsDB[index % questionsDB.length];
    return generateQuestionObj(q);
  };

  const generateQuestionFromList = (list: any[], index: number) => {
    if (!list || list.length === 0) return generateQuestion(index);
    const q = list[index % list.length];
    return generateQuestionObj(q);
  };

  const MAX_HP = 100;
  const HITS_TO_KO = 10;
  const DAMAGE_PER_HIT = MAX_HP / HITS_TO_KO; // 10 HP per hit -> 10 hits = 0 HP K.O.
  const createInitialTeamState = () => ({
    score: 0,
    points: 0,
    wins: 0,
    qIndex: 0,
    q: null,
    stunned: false,
    pushing: false,
    mistakes: 0,
    attempts: 0,
    frozen: false,
    streak: 0,
    maxCombo: 0,
    totalDamage: 0,
    koBonus: 0,
    perfectBonus: 0,
    shield: false,
    rage: 0,
  });
  const [leftTeam, setLeftTeam] = useState<any>(createInitialTeamState);
  const [rightTeam, setRightTeam] = useState<any>(createInitialTeamState);
  const [leftHp, setLeftHp] = useState<number>(MAX_HP);
  const [rightHp, setRightHp] = useState<number>(MAX_HP);
  const [finishReason, setFinishReason] = useState<'ko' | 'perfect' | 'time' | 'draw' | null>(null);
  const [scoreDeltaFlash, setScoreDeltaFlash] = useState<{ left: { val: number; key: number } | null; right: { val: number; key: number } | null }>({ left: null, right: null });
  const [attackEvent, setAttackEvent] = useState<FightingAttackEvent | null>(null);
  const [pushEvent, setPushEvent] = useState<PushWarsEvent | null>(null);
  const attackIdRef = useRef<number>(1);
  const pushIdRef = useRef<number>(1);
  const committedHpRef = useRef<{ left: number; right: number }>({
    left: isPushWars ? 50 : MAX_HP,
    right: isPushWars ? 50 : MAX_HP,
  });
  const committedPushPosRef = useRef<number>(50);
  const pushEnvContainerRef = useRef<HTMLDivElement | null>(null);
  const questionShownAtRef = useRef<{ left: number; right: number }>({ left: Date.now(), right: Date.now() });
  const shieldTimersRef = useRef<{ left: any; right: any }>({ left: null, right: null });
  const [roundWinnerSide, setRoundWinnerSide] = useState<'left' | 'right' | null>(null);
  const [battlePos, setBattlePos] = useState(50);
  const [pushStep, setPushStep] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const [activeKeys, setActiveKeys] = useState<{ left: number | null; right: number | null }>({
    left: null,
    right: null,
  });
  const activeKeyTimersRef = useRef<{ left: any; right: any }>({ left: null, right: null });
  const flashTeamActiveKey = useCallback((team: 'left' | 'right', index: number) => {
    if (activeKeyTimersRef.current[team]) {
      clearTimeout(activeKeyTimersRef.current[team]);
    }
    setActiveKeys((prev) => ({ ...prev, [team]: index }));
    activeKeyTimersRef.current[team] = setTimeout(() => {
      setActiveKeys((prev) => (prev[team] === index ? { ...prev, [team]: null } : prev));
      activeKeyTimersRef.current[team] = null;
    }, 160);
  }, []);
  const [isRumbling, setIsRumbling] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const battleMusicRef = useRef<YouTubeBgmHandle | null>(null);
  const tournamentPairingMusicRef = useRef<YouTubeBgmHandle | null>(null);
  const [powerCallout, setPowerCallout] = useState<string | null>(null);
  const [roundBanner, setRoundBanner] = useState<string | null>(null);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const powerCalloutTimerRef = useRef<any>(null);

  // 3-second countdown timer before subsequent questions appear & anti-spam HP drain controls
  const NEXT_QUESTION_DELAY_SEC = 3;
  const WRONG_ANSWER_HP_DRAIN = DAMAGE_PER_HIT;
  const SPAM_PRESS_HP_DRAIN = DAMAGE_PER_HIT;

  const [nextQuestionCountdown, setNextQuestionCountdown] = useState<{
    single: number;
    left: number;
    right: number;
  }>({ single: 0, left: 0, right: 0 });
  const nextQuestionCountdownRef = useRef<{ single: number; left: number; right: number }>({
    single: 0,
    left: 0,
    right: 0,
  });
  const countdownStartedAtRef = useRef<{ single: number; left: number; right: number }>({
    single: 0,
    left: 0,
    right: 0,
  });
  const questionTimersRef = useRef<{ single: any; left: any; right: any }>({
    single: null,
    left: null,
    right: null,
  });
  const stunTimersRef = useRef<{ left: any; right: any }>({ left: null, right: null });
  const pressTimestampsRef = useRef<{ left: number[]; right: number[] }>({ left: [], right: [] });
  const lastSpamPenaltyAtRef = useRef<{ left: number; right: number }>({ left: 0, right: 0 });
  const lockedAtRef = useRef<{ left: number; right: number }>({ left: 0, right: 0 });

  type TeamPenaltyNotice = {
    title: string;
    subtitle: string;
    hpLost: number;
    reason: 'wrong' | 'spam' | 'early';
    key: number;
  };
  const [teamPenaltyNotice, setTeamPenaltyNotice] = useState<{
    left: TeamPenaltyNotice | null;
    right: TeamPenaltyNotice | null;
  }>({ left: null, right: null });
  const penaltyNoticeTimersRef = useRef<{ left: any; right: any }>({ left: null, right: null });
  const [hpPenaltyFlash, setHpPenaltyFlash] = useState<{
    left: { val: number; key: number } | null;
    right: { val: number; key: number } | null;
  }>({ left: null, right: null });

  const clearAllQuestionTimers = useCallback(() => {
    (['single', 'left', 'right'] as const).forEach((k) => {
      if (questionTimersRef.current[k]) {
        clearInterval(questionTimersRef.current[k]);
        questionTimersRef.current[k] = null;
      }
    });
    nextQuestionCountdownRef.current = { single: 0, left: 0, right: 0 };
    setNextQuestionCountdown({ single: 0, left: 0, right: 0 });
  }, []);

  const clearTeamStunTimers = useCallback(() => {
    (['left', 'right'] as const).forEach((k) => {
      if (stunTimersRef.current[k]) {
        clearTimeout(stunTimersRef.current[k]);
        stunTimersRef.current[k] = null;
      }
      if (penaltyNoticeTimersRef.current[k]) {
        clearTimeout(penaltyNoticeTimersRef.current[k]);
        penaltyNoticeTimersRef.current[k] = null;
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      clearAllQuestionTimers();
      clearTeamStunTimers();
    };
  }, [clearAllQuestionTimers, clearTeamStunTimers]);

  const flashTeamScoreDelta = useCallback((side: 'left' | 'right', val: number) => {
    const key = Date.now() + Math.floor(Math.random() * 1000);
    setScoreDeltaFlash((prev) => ({ ...prev, [side]: { val, key } }));
    setTimeout(() => {
      setScoreDeltaFlash((prev) =>
        prev[side]?.key === key ? { ...prev, [side]: null } : prev
      );
    }, 1100);
  }, []);

  const triggerPowerCallout = useCallback((msg: string) => {
    setPowerCallout(msg);
    if (powerCalloutTimerRef.current) clearTimeout(powerCalloutTimerRef.current);
    powerCalloutTimerRef.current = setTimeout(() => {
      setPowerCallout(null);
    }, 1500);
  }, []);

  useEffect(() => {
    soundMutedGlobal = soundMuted;
    setFightingAudioMuted(soundMuted);
    setPushWarsAudioMuted(soundMuted);
  }, [soundMuted]);

  useEffect(() => {
    setFightingAudioVolume(soundVolume);
    setPushWarsAudioVolume(soundVolume);
  }, [soundVolume]);

  const matchOverRef = useRef(false);
  const stateRef = useRef({ screen, leftTeam, rightTeam, battlePos, pushStep, leftHp, rightHp, roundNumber });
  useEffect(() => {
    stateRef.current = { screen, leftTeam, rightTeam, battlePos, pushStep, leftHp, rightHp, roundNumber };
  }, [screen, leftTeam, rightTeam, battlePos, pushStep, leftHp, rightHp, roundNumber]);

  // Live In-Game Timer: counts down when timerMinutes > 0, otherwise tracks live elapsed match time
  useEffect(() => {
    if (screen !== 'playing' || winner) return;
    const interval = setInterval(() => {
      if (timerMinutes > 0) {
        setRemainingSeconds((prev) => {
          const current = prev === null ? timerMinutes * 60 : prev;
          if (current <= 1) {
            if (!matchOverRef.current) {
              matchOverRef.current = true;
              clearAllQuestionTimers();
              clearTeamStunTimers();
              const st = stateRef.current;
              const curLeftHp = isPushWars
                ? committedPushPosRef.current
                : committedHpRef.current.left;
              const curRightHp = isPushWars
                ? 100 - committedPushPosRef.current
                : committedHpRef.current.right;
              let timeWinner: string = 'Draw';
              if (curLeftHp > curRightHp) {
                timeWinner = 'Blue Team';
                setLeftTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
              } else if (curRightHp > curLeftHp) {
                timeWinner = 'Red Team';
                setRightTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
              } else if ((st.leftTeam.points || 0) > (st.rightTeam.points || 0)) {
                timeWinner = 'Blue Team';
                setLeftTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
              } else if ((st.rightTeam.points || 0) > (st.leftTeam.points || 0)) {
                timeWinner = 'Red Team';
                setRightTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
              } else if (st.leftTeam.score > st.rightTeam.score) {
                timeWinner = 'Blue Team';
                setLeftTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
              } else if (st.rightTeam.score > st.leftTeam.score) {
                timeWinner = 'Red Team';
                setRightTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
              }
              setFinishReason(timeWinner === 'Draw' ? 'draw' : 'time');
              setWinner(timeWinner);
              if (isPushWars) {
                playPushWarsSFX('win_celebrate');
              } else {
                playFightingSFX('win');
                announceTekkenVoice('Time over!', 'round');
                if (timeWinner !== 'Draw') {
                  const winName = timeWinner === 'Blue Team' ? blueDisplayName : redDisplayName;
                  setTimeout(() => announceTekkenVoice(`${winName} wins!`, 'win'), 950);
                }
              }
              setTimeout(() => setScreen('end'), 2900);
            }
            return 0;
          }
          return current - 1;
        });
      } else {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [screen, winner, timerMinutes]);

  const formatTimer = (totalSecs: number) => {
    const clamped = Math.max(0, totalSecs);
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const startGame = (
    continueMatch = false,
    chosenMode?: 'single' | 'split',
    customIntro?: { bannerText?: string; announcementText?: string }
  ) => {
    const activeMode = chosenMode || questionMode;
    if (chosenMode) {
      setQuestionMode(chosenMode);
      questionModeRef.current = chosenMode;
    }

    const nextRoundNum = continueMatch ? stateRef.current.roundNumber + 1 : 1;
    setRoundNumber(nextRoundNum);

    // For Split Mode: each team gets their own independently shuffled deck of questions!
    const shuffledLeft = [...questionsDB].sort(() => Math.random() - 0.5);
    const shuffledRight = [...questionsDB].sort(() => Math.random() - 0.5);
    leftQuestionsRef.current = shuffledLeft;
    rightQuestionsRef.current = shuffledRight;

    setLeftTeam((prev: any) => {
       const nextIndex = continueMatch ? prev.qIndex + 1 : 0;
       const qSource = activeMode === 'split' ? shuffledLeft : questionsDB;
       return {
         ...prev,
         score: continueMatch ? prev.score : 0,
         points: continueMatch ? prev.points : 0,
         wins: continueMatch ? prev.wins : 0,
         qIndex: nextIndex,
         q: generateQuestionFromList(qSource, nextIndex),
         stunned: false,
         pushing: false,
         mistakes: 0,
         attempts: continueMatch ? prev.attempts : 0,
         frozen: false,
         streak: 0,
         maxCombo: continueMatch ? prev.maxCombo : 0,
         totalDamage: continueMatch ? prev.totalDamage : 0,
         koBonus: continueMatch ? prev.koBonus : 0,
         perfectBonus: continueMatch ? prev.perfectBonus : 0,
         shield: false,
         rage: 0,
       };
    });
    setRightTeam((prev: any) => {
       const nextIndex = continueMatch ? prev.qIndex + 1 : 0;
       const qSource = activeMode === 'split' ? shuffledRight : questionsDB;
       return {
         ...prev,
         score: continueMatch ? prev.score : 0,
         points: continueMatch ? prev.points : 0,
         wins: continueMatch ? prev.wins : 0,
         qIndex: nextIndex,
         q: generateQuestionFromList(qSource, nextIndex),
         stunned: false,
         pushing: false,
         mistakes: 0,
         attempts: continueMatch ? prev.attempts : 0,
         frozen: false,
         streak: 0,
         maxCombo: continueMatch ? prev.maxCombo : 0,
         totalDamage: continueMatch ? prev.totalDamage : 0,
         koBonus: continueMatch ? prev.koBonus : 0,
         perfectBonus: continueMatch ? prev.perfectBonus : 0,
         shield: false,
         rage: 0,
       };
    });
    if (shieldTimersRef.current.left) clearTimeout(shieldTimersRef.current.left);
    if (shieldTimersRef.current.right) clearTimeout(shieldTimersRef.current.right);
    clearAllQuestionTimers();
    clearTeamStunTimers();
    pressTimestampsRef.current = { left: [], right: [] };
    lastSpamPenaltyAtRef.current = { left: 0, right: 0 };
    lockedAtRef.current = { left: 0, right: 0 };
    countdownStartedAtRef.current = { single: 0, left: 0, right: 0 };
    setTeamPenaltyNotice({ left: null, right: null });
    setHpPenaltyFlash({ left: null, right: null });
    questionShownAtRef.current = { left: Date.now(), right: Date.now() };
    const initialBarVal = isPushWars ? 50 : MAX_HP;
    setLeftHp(initialBarVal);
    setRightHp(initialBarVal);
    committedHpRef.current = { left: initialBarVal, right: initialBarVal };
    committedPushPosRef.current = 50;
    setFinishReason(null);
    setRoundWinnerSide(null);
    setScoreDeltaFlash({ left: null, right: null });
    setAttackEvent(null);
    setPushEvent(null);
    setPushStep(0);
    setBattlePos(50);
    setElapsedSeconds(0);
    setRemainingSeconds(timerMinutes > 0 ? timerMinutes * 60 : null);
    setWinner(null);
    setPowerCallout(null);
    if (!continueMatch) {
      setFlashcardWordIdx(0);
    } else {
      setFlashcardWordIdx((prev) => prev + 1);
    }
    matchOverRef.current = false;
    setShowStartBattleModal(false);
    setScreen('playing');
    tournamentPairingMusicRef.current?.stop();
    battleMusicRef.current?.play();
    if (isPushWars) {
      playPushWarsSFX('round_start');
    } else {
      playFightingSFX('round_start');
      announceTekkenVoice(
        customIntro?.announcementText ||
          `Round ${nextRoundNum}... Fight!`,
        'round'
      );
    }
    setRoundBanner(
      customIntro?.bannerText || `ROUND ${nextRoundNum}`
    );
    setTimeout(() => setRoundBanner(isPushWars ? 'PUSH!' : 'FIGHT!'), 900);
    setTimeout(() => setRoundBanner(null), 1850);
  };

  // Tournament Mode Handlers
  const openTournamentBracketStage = (
    bracketToOpen: TournamentBracketState,
    announceFirstMatch: boolean
  ) => {
    setTournamentBracket(bracketToOpen);
    setActiveTournamentMatchId(null);
    setRecordedTournamentMatchId(null);
    setPendingAdvancement(null);
    setShowTournamentClassPicker(false);
    setShowTournamentPeek(false);
    setShowStartBattleModal(false);
    setScreen('tournament');
    battleMusicRef.current?.stop();
    if (!bracketToOpen.champion) {
      tournamentPairingMusicRef.current?.play();
    }

    const nextMatch = findMatchById(bracketToOpen, bracketToOpen.activeMatchId);
    if (nextMatch?.fighterA && nextMatch?.fighterB) {
      preloadSumoModels([nextMatch.fighterA, nextMatch.fighterB]);
    }
    if (nextMatch?.playerA && nextMatch?.playerB && !soundMuted) {
      if (isPushWars) {
        playPushWarsSFX('round_start');
      } else {
        playFightingSFX('round_start');
        announceTekkenVoice(
          announceFirstMatch
            ? `First match! ${nextMatch.playerA.name} versus ${nextMatch.playerB.name}`
            : `Next match! ${nextMatch.playerA.name} versus ${nextMatch.playerB.name}`,
          'round'
        );
      }
    }
  };

  const handleConfirmTournamentRoster = (
    studentNames: string[],
    className: string,
    classId?: string
  ) => {
    const built = buildTournamentBracket(studentNames, className, classId);
    openTournamentBracketStage(built, true);
  };

  const handleResumeSavedTournament = (savedBracket: TournamentBracketState) => {
    openTournamentBracketStage(savedBracket, savedBracket.completedPlayableCount === 0);
  };

  const handleDeleteSavedTournament = (classKey: string) => {
    setSavedClassTournaments((prev) => {
      const next = { ...prev };
      delete next[classKey];
      return next;
    });
    deleteClassTournament(classKey, user?.uid).catch(() => {});
  };

  const handleStartTournamentMatch = (match: TournamentMatch) => {
    if (!match.playerA || !match.playerB) return;
    tournamentPairingMusicRef.current?.stop();
    const fA: SumoCharacterType = match.fighterA || 'warrior_mouse';
    const fB: SumoCharacterType = match.fighterB || 'ronaldo';
    setLeftCharacter(fA);
    setRightCharacter(fB);
    preloadSumoModels([fA, fB]);
    setPlayerNames([match.playerA.name, match.playerB.name]);
    setActiveTournamentMatchId(match.id);
    setRecordedTournamentMatchId(null);
    setPendingAdvancement(null);
    setShowTournamentPeek(false);
    startGame(false, 'single', {
      bannerText: `${match.roundLabel.toUpperCase()} · MATCH ${match.matchNumber}`,
      announcementText: `${match.playerA.name} versus ${match.playerB.name}... Fight!`,
    });
  };

  const handleExitTournament = () => {
    battleMusicRef.current?.stop();
    tournamentPairingMusicRef.current?.stop();
    setTournamentBracket(null);
    setActiveTournamentMatchId(null);
    setRecordedTournamentMatchId(null);
    setPendingAdvancement(null);
    setShowTournamentPeek(false);
    setPlayerNames(['Team 1', 'Team 2']);
    setLeftTeam((prev: any) => ({ ...prev, wins: 0 }));
    setRightTeam((prev: any) => ({ ...prev, wins: 0 }));
    setRoundNumber(1);
    setScreen('menu');
  };

  const handleRecordTournamentDecision = useCallback(
    (side: 'left' | 'right') => {
      if (!tournamentBracket || !activeTournamentMatchId) return;
      if (recordedTournamentMatchId === activeTournamentMatchId) return;

      const {
        nextState,
        winnerParticipant,
        nextMatch,
        isTournamentComplete,
        advancementEvent,
      } = recordTournamentMatchWinner(tournamentBracket, activeTournamentMatchId, side, {
        pointsA: leftTeam.points || 0,
        pointsB: rightTeam.points || 0,
        hpA: committedHpRef.current.left,
        hpB: committedHpRef.current.right,
      });

      setTournamentBracket(nextState);
      setRecordedTournamentMatchId(activeTournamentMatchId);
      setPendingAdvancement(advancementEvent);

      if (nextMatch?.fighterA && nextMatch?.fighterB) {
        preloadSumoModels([nextMatch.fighterA, nextMatch.fighterB]);
      }

      if (isTournamentComplete && winnerParticipant && !soundMuted) {
        if (isPushWars) {
          setTimeout(() => playPushWarsSFX('win_celebrate'), 300);
        } else {
          setTimeout(() => {
            announceTekkenVoice(
              `${winnerParticipant.name} is the tournament champion!`,
              'win'
            );
          }, 450);
        }
      }
    },
    [
      tournamentBracket,
      activeTournamentMatchId,
      recordedTournamentMatchId,
      leftTeam.points,
      rightTeam.points,
      soundMuted,
    ]
  );

  // Automatically record decisive tournament match results when entering the end screen
  useEffect(() => {
    if (screen !== 'end' || !tournamentBracket || !activeTournamentMatchId) return;
    if (recordedTournamentMatchId === activeTournamentMatchId) return;
    if (winner === 'Blue Team') {
      handleRecordTournamentDecision('left');
    } else if (winner === 'Red Team') {
      handleRecordTournamentDecision('right');
    }
  }, [
    screen,
    winner,
    tournamentBracket,
    activeTournamentMatchId,
    recordedTournamentMatchId,
    handleRecordTournamentDecision,
  ]);

  const handleEndMatchEarly = useCallback(() => {
    const st = stateRef.current;
    if (st.screen !== 'playing' || matchOverRef.current) return;
    matchOverRef.current = true;
    clearAllQuestionTimers();
    clearTeamStunTimers();

    const curLeftHp = isPushWars
      ? committedPushPosRef.current
      : committedHpRef.current.left;
    const curRightHp = isPushWars
      ? 100 - committedPushPosRef.current
      : committedHpRef.current.right;
    let earlyWinner: string = 'Draw';

    if (curLeftHp > curRightHp) {
      earlyWinner = 'Blue Team';
      setLeftTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
      setRightTeam((p: any) => ({ ...p, pushing: false }));
    } else if (curRightHp > curLeftHp) {
      earlyWinner = 'Red Team';
      setRightTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
      setLeftTeam((p: any) => ({ ...p, pushing: false }));
    } else if ((st.leftTeam.points || 0) > (st.rightTeam.points || 0)) {
      earlyWinner = 'Blue Team';
      setLeftTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
      setRightTeam((p: any) => ({ ...p, pushing: false }));
    } else if ((st.rightTeam.points || 0) > (st.leftTeam.points || 0)) {
      earlyWinner = 'Red Team';
      setRightTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
      setLeftTeam((p: any) => ({ ...p, pushing: false }));
    } else if ((st.leftTeam.score || 0) > (st.rightTeam.score || 0)) {
      earlyWinner = 'Blue Team';
      setLeftTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
      setRightTeam((p: any) => ({ ...p, pushing: false }));
    } else if ((st.rightTeam.score || 0) > (st.leftTeam.score || 0)) {
      earlyWinner = 'Red Team';
      setRightTeam((p: any) => ({ ...p, wins: p.wins + 1, pushing: false }));
      setLeftTeam((p: any) => ({ ...p, pushing: false }));
    } else {
      setLeftTeam((p: any) => ({ ...p, pushing: false }));
      setRightTeam((p: any) => ({ ...p, pushing: false }));
    }

    battleMusicRef.current?.stop();
    setFinishReason(earlyWinner === 'Draw' ? 'draw' : 'time');
    setWinner(earlyWinner);
    if (isPushWars) {
      playPushWarsSFX('win_celebrate');
    } else {
      playFightingSFX('win');
      if (earlyWinner === 'Draw') {
        announceTekkenVoice('Match ended! Draw match!', 'round');
      } else {
        const winName = earlyWinner === 'Blue Team' ? blueDisplayName : redDisplayName;
        announceTekkenVoice(`Match ended! ${winName} wins!`, 'win');
      }
    }
    setScreen('end');
  }, [blueDisplayName, redDisplayName, clearAllQuestionTimers, clearTeamStunTimers]);

  const showTeamPenaltyNotice = useCallback(
    (
      side: 'left' | 'right',
      title: string,
      subtitle: string,
      hpLost: number,
      reason: 'wrong' | 'spam' | 'early'
    ) => {
      const key = Date.now() + Math.floor(Math.random() * 1000);
      setTeamPenaltyNotice((prev) => ({
        ...prev,
        [side]: { title, subtitle, hpLost, reason, key },
      }));
      if (penaltyNoticeTimersRef.current[side]) {
        clearTimeout(penaltyNoticeTimersRef.current[side]);
      }
      penaltyNoticeTimersRef.current[side] = setTimeout(() => {
        setTeamPenaltyNotice((prev) =>
          prev[side]?.key === key ? { ...prev, [side]: null } : prev
        );
      }, 2200);
    },
    []
  );

  const flashTeamHpPenalty = useCallback((side: 'left' | 'right', hpLost: number) => {
    const key = Date.now() + Math.floor(Math.random() * 1000);
    setHpPenaltyFlash((prev) => ({ ...prev, [side]: { val: -hpLost, key } }));
    setTimeout(() => {
      setHpPenaltyFlash((prev) =>
        prev[side]?.key === key ? { ...prev, [side]: null } : prev
      );
    }, 1200);
  }, []);

  // Drains the offending team's character life (HP) on wrong answers or fast/repeated key presses
  const applySelfHpDrain = useCallback(
    (
      side: 'left' | 'right',
      amount: number,
      noticeTitle: string,
      noticeSubtitle: string,
      reason: 'wrong' | 'spam' | 'early'
    ): boolean => {
      if (stateRef.current.screen !== 'playing' || matchOverRef.current) return false;
      const isLeft = side === 'left';
      const offenderName = (isLeft ? blueDisplayName : redDisplayName).toUpperCase();

      if (isPushWars) {
        const slipDelta = 50 / PUSH_WARS_PUSHES_TO_WIN;
        const rawNextPos = isLeft
          ? Math.max(0, committedPushPosRef.current - slipDelta)
          : Math.min(100, committedPushPosRef.current + slipDelta);
        const nextPos = rawNextPos <= 0.1 ? 0 : rawNextPos >= 99.9 ? 100 : Math.round(rawNextPos);
        committedPushPosRef.current = nextPos;
        const nextBluePct = Math.round(nextPos);
        const nextPinkPct = 100 - nextBluePct;
        committedHpRef.current = { left: nextBluePct, right: nextPinkPct };
        setBattlePos(nextPos);
        setLeftHp(nextBluePct);
        setRightHp(nextPinkPct);
        setPushEvent({
          id: pushIdRef.current++,
          pusher: side,
          delta: slipDelta,
          isSelfPenalty: true,
        });
        setIsRumbling(true);
        setTimeout(() => setIsRumbling(false), 180);
        showTeamPenaltyNotice(
          side,
          noticeTitle,
          isLeft
            ? `Slipped! ${redDisplayName} pushes forward!`
            : `Slipped! ${blueDisplayName} pushes forward!`,
          slipDelta,
          reason
        );

        const opponentConquered = isLeft ? nextPos <= 0 : nextPos >= 100;
        if (opponentConquered) {
          matchOverRef.current = true;
          clearAllQuestionTimers();
          clearTeamStunTimers();
          const winnerSide: 'left' | 'right' = isLeft ? 'right' : 'left';
          const winnerNameSpoken = winnerSide === 'left' ? blueDisplayName : redDisplayName;
          const currentRoundNum = stateRef.current.roundNumber;
          if (winnerSide === 'left') {
            setLeftTeam((prev: any) => ({ ...prev, wins: (prev.wins || 0) + 1, pushing: false, stunned: false, frozen: false }));
            setRightTeam((prev: any) => ({ ...prev, pushing: false, stunned: false, frozen: false }));
          } else {
            setRightTeam((prev: any) => ({ ...prev, wins: (prev.wins || 0) + 1, pushing: false, stunned: false, frozen: false }));
            setLeftTeam((prev: any) => ({ ...prev, pushing: false, stunned: false, frozen: false }));
          }
          setFinishReason('ko');
          setWinner(winnerSide === 'left' ? 'Blue Team' : 'Red Team');
          playPushWarsSFX('win_celebrate');
          setTimeout(() => setScreen('end'), 2600);
          return true;
        }
        playPushWarsSFX('slip');
        return false;
      }

      const prevHp = committedHpRef.current[side];
      const nextHp = Math.max(0, prevHp - amount);
      committedHpRef.current[side] = nextHp;

      if (isLeft) {
        setLeftHp(nextHp);
      } else {
        setRightHp(nextHp);
      }

      setIsRumbling(true);
      setTimeout(() => setIsRumbling(false), 180);
      flashTeamHpPenalty(side, amount);
      showTeamPenaltyNotice(side, noticeTitle, noticeSubtitle, amount, reason);

      if (nextHp <= 0) {
        matchOverRef.current = true;
        clearAllQuestionTimers();
        clearTeamStunTimers();

        const winnerSide: 'left' | 'right' = isLeft ? 'right' : 'left';
        const winnerNameSpoken = winnerSide === 'left' ? blueDisplayName : redDisplayName;
        const currentRoundNum = stateRef.current.roundNumber;

        if (winnerSide === 'left') {
          setLeftTeam((prev: any) => ({
            ...prev,
            wins: (prev.wins || 0) + 1,
            pushing: false,
            shield: false,
            stunned: false,
            frozen: false,
          }));
          setRightTeam((prev: any) => ({
            ...prev,
            pushing: false,
            shield: false,
            stunned: false,
            frozen: false,
          }));
        } else {
          setRightTeam((prev: any) => ({
            ...prev,
            wins: (prev.wins || 0) + 1,
            pushing: false,
            shield: false,
            stunned: false,
            frozen: false,
          }));
          setLeftTeam((prev: any) => ({
            ...prev,
            pushing: false,
            shield: false,
            stunned: false,
            frozen: false,
          }));
        }

        setFinishReason('ko');
        setWinner(winnerSide === 'left' ? 'Blue Team' : 'Red Team');
        playFightingSFX('ko');
        announceTekkenVoice(`K. O.! ${winnerNameSpoken} wins Round ${currentRoundNum}!`, 'ko');
        setTimeout(() => setScreen('end'), 2200);
        return true;
      }

      return false;
    },
    [
      isPushWars,
      blueDisplayName,
      redDisplayName,
      flashTeamHpPenalty,
      showTeamPenaltyNotice,
      triggerPowerCallout,
      clearAllQuestionTimers,
      clearTeamStunTimers,
    ]
  );

  // 3-second countdown before the next question appears
  const startNextQuestionCountdown = useCallback(
    (target: 'single' | 'left' | 'right', nextIndex: number) => {
      if (questionTimersRef.current[target]) {
        clearInterval(questionTimersRef.current[target]);
        questionTimersRef.current[target] = null;
      }

      let remaining = NEXT_QUESTION_DELAY_SEC;
      countdownStartedAtRef.current[target] = Date.now();
      nextQuestionCountdownRef.current = {
        ...nextQuestionCountdownRef.current,
        [target]: remaining,
      };
      setNextQuestionCountdown((prev) => ({ ...prev, [target]: remaining }));

      questionTimersRef.current[target] = setInterval(() => {
        if (matchOverRef.current || stateRef.current.screen !== 'playing') {
          if (questionTimersRef.current[target]) {
            clearInterval(questionTimersRef.current[target]);
            questionTimersRef.current[target] = null;
          }
          nextQuestionCountdownRef.current = {
            ...nextQuestionCountdownRef.current,
            [target]: 0,
          };
          setNextQuestionCountdown((prev) => ({ ...prev, [target]: 0 }));
          return;
        }

        remaining -= 1;
        if (remaining > 0) {
          playSFX('clack');
          nextQuestionCountdownRef.current = {
            ...nextQuestionCountdownRef.current,
            [target]: remaining,
          };
          setNextQuestionCountdown((prev) => ({ ...prev, [target]: remaining }));
          return;
        }

        // Countdown finished -> reveal next question
        if (questionTimersRef.current[target]) {
          clearInterval(questionTimersRef.current[target]);
          questionTimersRef.current[target] = null;
        }
        nextQuestionCountdownRef.current = {
          ...nextQuestionCountdownRef.current,
          [target]: 0,
        };
        setNextQuestionCountdown((prev) => ({ ...prev, [target]: 0 }));

        if (target === 'single') {
          const newQ = generateQuestion(nextIndex);
          questionShownAtRef.current = { left: Date.now(), right: Date.now() };
          pressTimestampsRef.current = { left: [], right: [] };
          setLeftTeam((prev: any) => ({
            ...prev,
            pushing: false,
            stunned: false,
            frozen: false,
            qIndex: nextIndex,
            q: newQ,
          }));
          setRightTeam((prev: any) => ({
            ...prev,
            pushing: false,
            stunned: false,
            frozen: false,
            qIndex: nextIndex,
            q: newQ,
          }));
        } else {
          const isLeftTarget = target === 'left';
          const qList = isLeftTarget ? leftQuestionsRef.current : rightQuestionsRef.current;
          const setTargetTeam = isLeftTarget ? setLeftTeam : setRightTeam;
          questionShownAtRef.current[target] = Date.now();
          pressTimestampsRef.current[target] = [];
          setTargetTeam((prev: any) => ({
            ...prev,
            pushing: false,
            stunned: false,
            frozen: false,
            qIndex: nextIndex,
            q: generateQuestionFromList(qList, nextIndex),
          }));
        }
      }, 1000);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [questionsDB]
  );

  const handleAnswer = useCallback(
    (teamStr: string, selectedIndex: number, isKeyRepeat = false) => {
      unlockFightingAudio();
      const state = stateRef.current;
      if (state.screen !== 'playing' || matchOverRef.current) return;

      const isLeft = teamStr === 'left';
      const sideKey: 'left' | 'right' = isLeft ? 'left' : 'right';
      const teamState = isLeft ? state.leftTeam : state.rightTeam;
      const setTeamState = isLeft ? setLeftTeam : setRightTeam;
      const attackerName = isLeft ? blueDisplayName.toUpperCase() : redDisplayName.toUpperCase();

      // 1. Completely block answering until the 3-second countdown timer finishes
      const activeCountdown =
        questionModeRef.current === 'single'
          ? nextQuestionCountdownRef.current.single
          : nextQuestionCountdownRef.current[sideKey];
      if (activeCountdown > 0) {
        return;
      }

      const now = Date.now();
      const history = pressTimestampsRef.current[sideKey].filter((ts) => now - ts <= 1300);
      const prevPressGap = history.length > 0 ? now - history[history.length - 1] : Infinity;
      history.push(now);
      pressTimestampsRef.current[sideKey] = history;

      // 2. Deter repeated/spam pressing while stunned, frozen, or during attack lock (-10 HP!)
      if (teamState.stunned || teamState.frozen || teamState.pushing) {
        if (teamState.pushing && !isKeyRepeat && history.length <= 2) return;
        const sinceLocked = now - lockedAtRef.current[sideKey];
        if (
          (sinceLocked >= 180 || isKeyRepeat || history.length >= 2) &&
          now - lastSpamPenaltyAtRef.current[sideKey] >= 550
        ) {
          lastSpamPenaltyAtRef.current[sideKey] = now;
          playSFX('stun');
          applySelfHpDrain(
            sideKey,
            SPAM_PRESS_HP_DRAIN,
            'STOP SPAMMING!',
            'Repeated pressing drains -10 HP!',
            'spam'
          );
        }
        return;
      }

      // 3. Deter fast repeated pressing even on an active question (-10 HP!)
      if (isKeyRepeat || prevPressGap < 300 || history.length >= 3) {
        if (now - lastSpamPenaltyAtRef.current[sideKey] >= 550) {
          lastSpamPenaltyAtRef.current[sideKey] = now;
          playSFX('stun');
          applySelfHpDrain(
            sideKey,
            SPAM_PRESS_HP_DRAIN,
            'FAST PRESSING DETECTED!',
            'Slow down! Repeated pressing drains -10 HP!',
            'spam'
          );
        }
        return;
      }

      if (!teamState.q) return;

      if (selectedIndex === teamState.q.correctIndex) {
        const defenderKey: 'left' | 'right' = isLeft ? 'right' : 'left';
        const defenderTeam = isLeft ? state.rightTeam : state.leftTeam;
        const setDefenderTeam = isLeft ? setRightTeam : setLeftTeam;
        const defenderName = isLeft ? redDisplayName.toUpperCase() : blueDisplayName.toUpperCase();

        const answerElapsedSec = (Date.now() - questionShownAtRef.current[sideKey]) / 1000;
        const isFastAnswer = answerElapsedSec <= 4.2;

        const nextStreak = (teamState.streak || 0) + 1;
        const nextScoreHits = (teamState.score || 0) + 1;

        // PUSH WARS MODE: Every round is equal — 5 clean pushes from middle to conquer the screen!
        if (isPushWars) {
          const isSuperPush = nextStreak >= 3;
          const pushDelta = 50 / PUSH_WARS_PUSHES_TO_WIN;
          const rawNextPos = isLeft
            ? Math.min(100, committedPushPosRef.current + pushDelta)
            : Math.max(0, committedPushPosRef.current - pushDelta);
          const nextPos = rawNextPos >= 99.9 ? 100 : rawNextPos <= 0.1 ? 0 : Math.round(rawNextPos);
          committedPushPosRef.current = nextPos;
          const nextBluePct = Math.round(nextPos);
          const nextPinkPct = 100 - nextBluePct;
          committedHpRef.current = { left: nextBluePct, right: nextPinkPct };

          const conquered = isLeft ? nextPos >= 100 : nextPos <= 0;
          const fastReflexBonus = isFastAnswer && answerBonusPoints ? 40 : 0;
          const comboPoints = answerBonusPoints
            ? nextStreak >= 4
              ? 250
              : nextStreak === 3
              ? 150
              : nextStreak === 2
              ? 50
              : 0
            : 0;
          const hitPoints = 100 + fastReflexBonus + comboPoints;
          const winBonus = conquered ? 500 : 0;
          const totalAward = hitPoints + winBonus;
          const pushDisplayPct = Math.max(1, Math.round(pushDelta));

          setBattlePos(nextPos);
          setLeftHp(nextBluePct);
          setRightHp(nextPinkPct);
          setPushEvent({
            id: pushIdRef.current++,
            pusher: sideKey,
            delta: pushDelta,
            isSuper: isSuperPush,
          });
          setIsRumbling(true);
          setTimeout(() => setIsRumbling(false), isSuperPush ? 360 : 220);
          flashTeamScoreDelta(sideKey, totalAward);
          playPushWarsSFX(conquered ? 'win_celebrate' : isSuperPush ? 'mega_push' : 'push');

          setTeamState((prev: any) => ({
            ...prev,
            pushing: true,
            score: (prev.score || 0) + 1,
            attempts: (prev.attempts || 0) + 1,
            points: (prev.points || 0) + totalAward,
            totalDamage: (prev.totalDamage || 0) + pushDisplayPct,
            maxCombo: Math.max(prev.maxCombo || 0, nextStreak),
            koBonus: (prev.koBonus || 0) + winBonus,
            mistakes: 0,
            streak: nextStreak,
          }));

          setTimeout(() => {
            setTeamState((prev: any) => ({ ...prev, pushing: false }));
          }, 480);

          if (conquered) {
            matchOverRef.current = true;
            clearAllQuestionTimers();
            clearTeamStunTimers();
            const newWins = (teamState.wins || 0) + 1;
            if (isLeft) {
              setLeftTeam((prev: any) => ({ ...prev, wins: newWins, pushing: false }));
              setRightTeam((prev: any) => ({ ...prev, pushing: false }));
            } else {
              setRightTeam((prev: any) => ({ ...prev, wins: newWins, pushing: false }));
              setLeftTeam((prev: any) => ({ ...prev, pushing: false }));
            }
            setFinishReason('ko');
            setWinner(isLeft ? 'Blue Team' : 'Red Team');
            setTimeout(() => setScreen('end'), 2600);
          } else {
            if (isSuperPush) {
              triggerPowerCallout(`💥 ${attackerName} MEGA PUSH! +${hitPoints}`);
            } else if (isFastAnswer) {
              triggerPowerCallout(`⚡ ${attackerName} TURBO PUSH! +${hitPoints}`);
            } else {
              triggerPowerCallout(`💪 ${attackerName} PUSHED! +${hitPoints}`);
            }
            const nextIndex = teamState.qIndex + 1;
            if (questionModeRef.current === 'split') {
              startNextQuestionCountdown(sideKey, nextIndex);
            } else {
              startNextQuestionCountdown('single', nextIndex);
            }
          }
          return;
        }

        const prevDefenderHp = isLeft ? committedHpRef.current.right : committedHpRef.current.left;
        const attackerHpNow = isLeft ? committedHpRef.current.left : committedHpRef.current.right;
        const currentRage = teamState.rage || 0;

        // Auto-trigger Rage Art Super Ultimate Finisher when Rage Gauge is 100%, HP <= 25%, or 3+ answer streak!
        const isRageArt = currentRage >= 100 || attackerHpNow <= 25 || nextStreak >= 3;

        // Cycle attack style across punch/slash -> power kick -> aerial jump kick -> super combo
        const baseCycle: FightingStrikeStyle[] = ['punch', 'kick', 'jump_kick', 'super_combo'];
        const strikeStyle: FightingStrikeStyle =
          isRageArt || nextStreak >= 3 ? 'super_combo' : baseCycle[(nextScoreHits - 1) % 3];
        const move: 'Attack' | 'Kick' = strikeStyle === 'punch' ? 'Attack' : 'Kick';

        // Exact 10-hit K.O. rule for Single Device & Tournament modes: every landed hit deals 10 HP
        const defenderGuarded = false;
        const damage = DAMAGE_PER_HIT;
        const parriedDamage = 0;
        const isCrit = isRageArt || nextStreak >= 2 || strikeStyle === 'jump_kick';

        const nextDefenderHp = Math.max(0, prevDefenderHp - damage);
        const targetDefeated = nextDefenderHp <= 0;
        const isPerfectKO = targetDefeated && attackerHpNow >= MAX_HP;

        // Update Rage Meter (0-100%): resets after unleashing Rage Art, otherwise builds +40 on fast answers / +28 on normal
        const nextAttackerRage = isRageArt
          ? 0
          : Math.min(100, currentRage + (isFastAnswer ? 40 : 28));
        if (!isRageArt && currentRage < 100 && nextAttackerRage >= 100) {
          playFightingSFX('rage_ignite');
        }

        // Grant Reflex Guard Shield on Fast Answers (<= 4.2s) for 6.5 seconds
        if (isFastAnswer && !targetDefeated) {
          if (shieldTimersRef.current[sideKey]) clearTimeout(shieldTimersRef.current[sideKey]);
          shieldTimersRef.current[sideKey] = setTimeout(() => {
            setTeamState((p: any) => ({ ...p, shield: false }));
          }, 6500);
        }

        // Consume defender's Reflex Guard Shield when it parries an attack and grant defender +25 counter-rage
        if (defenderGuarded) {
          if (shieldTimersRef.current[defenderKey]) clearTimeout(shieldTimersRef.current[defenderKey]);
          setDefenderTeam((prev: any) => ({
            ...prev,
            shield: false,
            rage: Math.min(100, (prev.rage || 0) + 25),
          }));
        }

        // Rich Arcade Scoring: Base 100 + Fast Reflex Bonus + Combo Bonus + K.O. Bonus + Perfect Bonus
        const fastReflexBonus = isFastAnswer && answerBonusPoints ? 40 : 0;
        const comboPoints = answerBonusPoints
          ? nextStreak >= 4
            ? 250
            : nextStreak === 3
            ? 150
            : nextStreak === 2
            ? 50
            : 0
          : 0;
        const hitPoints = 100 + fastReflexBonus + comboPoints;
        const koAward = targetDefeated ? 500 : 0;
        const perfectAward = isPerfectKO ? 300 : 0;
        const totalAward = hitPoints + koAward + perfectAward;

        if (isLeft) {
          committedHpRef.current.right = nextDefenderHp;
        } else {
          committedHpRef.current.left = nextDefenderHp;
        }

        setTeamState((prev: any) => ({
          ...prev,
          pushing: true,
          score: (prev.score || 0) + 1,
          attempts: (prev.attempts || 0) + 1,
          points: (prev.points || 0) + totalAward,
          totalDamage: (prev.totalDamage || 0) + damage,
          maxCombo: Math.max(prev.maxCombo || 0, nextStreak),
          koBonus: (prev.koBonus || 0) + koAward,
          perfectBonus: (prev.perfectBonus || 0) + perfectAward,
          mistakes: 0,
          streak: nextStreak,
          shield: isFastAnswer ? true : prev.shield,
          rage: nextAttackerRage,
        }));

        // Trigger 3D attack event (with Rage Art, Counter-Parry, and Signature Projectile support)
        const nextAttackId = attackIdRef.current++;
        setAttackEvent({
          id: nextAttackId,
          attacker: sideKey,
          move,
          strikeStyle,
          damage,
          comboCount: nextStreak,
          isCrit,
          targetDefeated,
          isRageArt,
          defenderGuarded,
          parriedDamage,
          isRoundKO: targetDefeated,
        });

        if (targetDefeated) {
          matchOverRef.current = true;
          clearAllQuestionTimers();
          clearTeamStunTimers();
        }

        // Sync health bar drop, floating score flash & Tekken announcer voice directly to the finisher impact frame
        const attackerChar = isLeft ? leftCharacter : rightCharacter;
        const isHamsterEnglishAttacker = attackerChar === 'hamster_english';
        const isHamsterLiftThrow =
          isHamsterEnglishAttacker && (targetDefeated || isRageArt || nextStreak >= 2);
        const impactDelayMs = isHamsterLiftThrow
          ? 1480
          : isHamsterEnglishAttacker
            ? 560
            : isRageArt || nextStreak >= 3
              ? 1550
              : nextStreak === 2
                ? 1120
                : 620;

        setTimeout(() => {
          setIsRumbling(true);
          setTimeout(() => setIsRumbling(false), isHamsterLiftThrow || isRageArt || nextStreak >= 2 ? 420 : 260);
          flashTeamScoreDelta(sideKey, totalAward);

          if (isLeft) {
            setRightHp(nextDefenderHp);
          } else {
            setLeftHp(nextDefenderHp);
          }

          if (targetDefeated) {
            const newAttackerWins = (teamState.wins || 0) + 1;
            const winnerNameSpoken = isLeft ? blueDisplayName : redDisplayName;
            const currentRoundNum = stateRef.current.roundNumber;

            if (isLeft) {
              setLeftTeam((prev: any) => ({ ...prev, wins: newAttackerWins, pushing: false, shield: false }));
              setRightTeam((prev: any) => ({ ...prev, pushing: false, shield: false }));
            } else {
              setRightTeam((prev: any) => ({ ...prev, wins: newAttackerWins, pushing: false, shield: false }));
              setLeftTeam((prev: any) => ({ ...prev, pushing: false, shield: false }));
            }

            setFinishReason(isPerfectKO ? 'perfect' : 'ko');
            setWinner(isLeft ? 'Blue Team' : 'Red Team');
            announceTekkenVoice(
              isPerfectKO
                ? `K. O.! Perfect! ${winnerNameSpoken} wins Round ${currentRoundNum}!`
                : `K. O.! ${winnerNameSpoken} wins Round ${currentRoundNum}!`,
              'ko'
            );
            setTimeout(() => setScreen('end'), 2200);
          } else {
            if (defenderGuarded) {
              announceTekkenVoice('Counter Parry!', 'combo');
              triggerPowerCallout(`🛡️ ${defenderName} COUNTER-PARRIED 60%! (-${damage} HP)`);
            } else if (isHamsterLiftThrow) {
              announceTekkenVoice(
                isRageArt ? 'Mega Lift and Throw! Ultimate Slam!' : 'Overhead Lift and Throw!',
                'super'
              );
              triggerPowerCallout(
                `💥 ${attackerName} LIFT & THROW SLAM! (${nextStreak}x) +${hitPoints} PTS`
              );
            } else if (isHamsterEnglishAttacker) {
              announceTekkenVoice('Tackle push!', 'combo');
              triggerPowerCallout(`💪 ${attackerName} TACKLE PUSH! +${hitPoints} PTS`);
            } else if (isRageArt) {
              announceTekkenVoice('Rage Art! Ultimate Finisher!', 'super');
              triggerPowerCallout(`🔥 ${attackerName} RAGE ART ULTIMATE! +${hitPoints} PTS`);
            } else if (nextStreak >= 4) {
              announceTekkenVoice('Unstoppable! Ultra Combo!', 'super');
              triggerPowerCallout(`${attackerName} ${nextStreak}x ULTRA COMBO! +${hitPoints} PTS`);
            } else if (nextStreak === 3) {
              announceTekkenVoice('Excellent! Super Combo!', 'super');
              triggerPowerCallout(`${attackerName} 3x SUPER COMBO! +${hitPoints} PTS`);
            } else if (nextStreak === 2) {
              announceTekkenVoice('Great! Double Combo!', 'combo');
              triggerPowerCallout(`${attackerName} 2x DOUBLE COMBO! +${hitPoints} PTS`);
            } else if (nextDefenderHp <= 25) {
              announceTekkenVoice('Rage Mode ignited!', 'danger');
              triggerPowerCallout(`🔥 ${defenderName} RAGE MODE AWAKENED!`);
            } else if (isFastAnswer) {
              announceTekkenVoice('Fast reflex! Guard ready!', 'combo');
              triggerPowerCallout(`⚡ ${attackerName} FAST REFLEX GUARD READY! +${hitPoints} PTS`);
            } else if (strikeStyle === 'jump_kick') {
              announceTekkenVoice('Flying kick!', 'combo');
              triggerPowerCallout(`${attackerName} FLYING JUMP KICK! +${hitPoints} PTS`);
            } else if (strikeStyle === 'kick') {
              announceTekkenVoice('Power kick!', 'combo');
              triggerPowerCallout(`${attackerName} HIGH POWER KICK! +${hitPoints} PTS`);
            } else {
              announceTekkenVoice('Power strike!', 'combo');
              triggerPowerCallout(`${attackerName} POWER STRIKE! +${hitPoints} PTS`);
            }
          }
        }, impactDelayMs);

        // Start 3-second countdown before the next question appears
        if (!targetDefeated) {
          const nextIndex = teamState.qIndex + 1;
          if (questionModeRef.current === 'split') {
            startNextQuestionCountdown(sideKey, nextIndex);
          } else {
            startNextQuestionCountdown('single', nextIndex);
          }
        }
      } else {
        // Incorrect answer drains character HP, shows warning notice, stuns/freezes player, and applies optional point penalty
        lockedAtRef.current[sideKey] = now;
        const penalty = wrongAnswerPenalty ? 25 : 0;
        if (penalty > 0 && (teamState.points || 0) > 0) {
          flashTeamScoreDelta(sideKey, -Math.min(penalty, teamState.points || 0));
        }

        const knockedOut = applySelfHpDrain(
          sideKey,
          WRONG_ANSWER_HP_DRAIN,
          'WRONG ANSWER!',
          'Read carefully — wrong presses drain your HP!',
          'wrong'
        );

        if (knockedOut) return;

        setTeamState((prev: any) => {
          const nextMistakes = prev.mistakes + 1;
          const nextPoints = Math.max(0, (prev.points || 0) - penalty);
          if (stunTimersRef.current[sideKey]) clearTimeout(stunTimersRef.current[sideKey]);

          if (nextMistakes >= 2) {
            if (!isPushWars) playSFX('freeze');
            stunTimersRef.current[sideKey] = setTimeout(
              () => setTeamState((p: any) => ({ ...p, frozen: false, mistakes: 0 })),
              3000
            );
            return {
              ...prev,
              frozen: true,
              shield: false,
              mistakes: 0,
              attempts: (prev.attempts || 0) + 1,
              points: nextPoints,
              streak: 0,
            };
          }

          if (!isPushWars) playSFX('stun');
          stunTimersRef.current[sideKey] = setTimeout(
            () => setTeamState((p: any) => ({ ...p, stunned: false })),
            1000
          );
          return {
            ...prev,
            stunned: true,
            shield: false,
            mistakes: nextMistakes,
            attempts: (prev.attempts || 0) + 1,
            points: nextPoints,
            streak: 0,
          };
        });
      }
    },
    [
      isPushWars,
      triggerPowerCallout,
      flashTeamScoreDelta,
      blueDisplayName,
      redDisplayName,
      answerBonusPoints,
      wrongAnswerPenalty,
      applySelfHpDrain,
      startNextQuestionCountdown,
      clearAllQuestionTimers,
      clearTeamStunTimers,
      leftCharacter,
      rightCharacter,
    ]
  );

  const getBlueKeyHints = (count: number): string[] => {
    if (count === 2) return ['A', 'D'];
    if (count === 3) return ['A', 'S', 'D'];
    return ['W', 'A', 'S', 'D'];
  };

  const getRedKeyHints = (count: number): string[] => {
    if (count === 2) return ['←', '→'];
    if (count === 3) return ['←', '↓', '→'];
    return ['↑', '←', '↓', '→'];
  };

  // 1-Word Flashcard Combat: 1 Correct Dragged Letter -> Player Above Attacks!
  const handleFlashcardCorrectLetter = useCallback(
    (
      sideKey: 'left' | 'right',
      letter: string,
      placedCount: number,
      totalLetters: number
    ) => {
      const state = stateRef.current;
      if (state.screen !== 'playing' || matchOverRef.current) return;

      const isLeft = sideKey === 'left';
      const teamState = isLeft ? state.leftTeam : state.rightTeam;
      const setTeamState = isLeft ? setLeftTeam : setRightTeam;
      const defenderTeam = isLeft ? state.rightTeam : state.leftTeam;
      const attackerName = isLeft ? blueDisplayName.toUpperCase() : redDisplayName.toUpperCase();

      const nextStreak = (teamState.streak || 0) + 1;
      const nextScoreHits = (teamState.score || 0) + 1;

      if (isPushWars) {
        const pushDelta = 50 / (PUSH_WARS_PUSHES_TO_WIN * 2);
        const rawNextPos = isLeft
          ? Math.min(100, committedPushPosRef.current + pushDelta)
          : Math.max(0, committedPushPosRef.current - pushDelta);
        const nextPos = rawNextPos >= 99.9 ? 100 : rawNextPos <= 0.1 ? 0 : rawNextPos;
        committedPushPosRef.current = nextPos;
        const nextBluePct = Math.round(nextPos);
        const nextPinkPct = 100 - nextBluePct;
        committedHpRef.current = { left: nextBluePct, right: nextPinkPct };
        const conquered = isLeft ? nextPos >= 100 : nextPos <= 0;
        const letterPoints = 50 + (conquered ? 500 : 0);
        const pushDisplayPct = Math.max(1, Math.round(pushDelta));

        setBattlePos(nextPos);
        setLeftHp(nextBluePct);
        setRightHp(nextPinkPct);
        setPushEvent({ id: pushIdRef.current++, pusher: sideKey, delta: pushDelta });
        setIsRumbling(true);
        setTimeout(() => setIsRumbling(false), 220);
        flashTeamScoreDelta(sideKey, letterPoints);
        playPushWarsSFX(conquered ? 'win_celebrate' : 'push');

        setTeamState((prev: any) => ({
          ...prev,
          pushing: true,
          score: (prev.score || 0) + 1,
          attempts: (prev.attempts || 0) + 1,
          points: (prev.points || 0) + letterPoints,
          totalDamage: (prev.totalDamage || 0) + pushDisplayPct,
          maxCombo: Math.max(prev.maxCombo || 0, nextStreak),
          streak: nextStreak,
        }));
        setTimeout(() => setTeamState((prev: any) => ({ ...prev, pushing: false })), 420);

        if (conquered) {
          matchOverRef.current = true;
          const newWins = (teamState.wins || 0) + 1;
          if (isLeft) {
            setLeftTeam((prev: any) => ({ ...prev, wins: newWins, pushing: false }));
            setRightTeam((prev: any) => ({ ...prev, pushing: false }));
          } else {
            setRightTeam((prev: any) => ({ ...prev, wins: newWins, pushing: false }));
            setLeftTeam((prev: any) => ({ ...prev, pushing: false }));
          }
          setFinishReason('ko');
          setWinner(isLeft ? 'Blue Team' : 'Red Team');
          setTimeout(() => setScreen('end'), 2600);
        } else {
          triggerPowerCallout(
            `⚡ ${attackerName} LETTER "${letter}" (${placedCount}/${totalLetters}) PUSH! +${letterPoints}`
          );
        }
        return;
      }

      const prevDefenderHp = isLeft ? committedHpRef.current.right : committedHpRef.current.left;
      const attackerHpNow = isLeft ? committedHpRef.current.left : committedHpRef.current.right;
      const currentRage = teamState.rage || 0;

      // Alternate punch / kick / jump_kick for single letter hits
      const baseCycle: FightingStrikeStyle[] = ['punch', 'kick', 'jump_kick'];
      const strikeStyle: FightingStrikeStyle = baseCycle[(nextScoreHits - 1) % baseCycle.length];
      const move: 'Attack' | 'Kick' = strikeStyle === 'punch' ? 'Attack' : 'Kick';

      const damage = DAMAGE_PER_HIT;
      const nextDefenderHp = Math.max(0, prevDefenderHp - damage);
      const targetDefeated = nextDefenderHp <= 0;
      const isPerfectKO = targetDefeated && attackerHpNow >= MAX_HP;

      const nextAttackerRage = Math.min(100, currentRage + 20);
      const letterPoints = 50;
      const koAward = targetDefeated ? 500 : 0;
      const perfectAward = isPerfectKO ? 300 : 0;
      const totalAward = letterPoints + koAward + perfectAward;

      if (isLeft) {
        committedHpRef.current.right = nextDefenderHp;
      } else {
        committedHpRef.current.left = nextDefenderHp;
      }

      setTeamState((prev: any) => ({
        ...prev,
        pushing: true,
        score: (prev.score || 0) + 1,
        attempts: (prev.attempts || 0) + 1,
        points: (prev.points || 0) + totalAward,
        totalDamage: (prev.totalDamage || 0) + damage,
        maxCombo: Math.max(prev.maxCombo || 0, nextStreak),
        koBonus: (prev.koBonus || 0) + koAward,
        perfectBonus: (prev.perfectBonus || 0) + perfectAward,
        streak: nextStreak,
        rage: nextAttackerRage,
      }));

      const nextAttackId = attackIdRef.current++;
      setAttackEvent({
        id: nextAttackId,
        attacker: sideKey,
        move,
        strikeStyle,
        damage,
        comboCount: 1,
        isCrit: false,
        targetDefeated,
        isRageArt: false,
        defenderGuarded: false,
        parriedDamage: 0,
        isRoundKO: targetDefeated,
      });

      if (targetDefeated) {
        matchOverRef.current = true;
      }

      setTimeout(() => {
        setIsRumbling(true);
        setTimeout(() => setIsRumbling(false), 240);
        flashTeamScoreDelta(sideKey, totalAward);

        if (isLeft) {
          setRightHp(nextDefenderHp);
        } else {
          setLeftHp(nextDefenderHp);
        }

        if (targetDefeated) {
          const newAttackerWins = (teamState.wins || 0) + 1;
          const winnerNameSpoken = isLeft ? blueDisplayName : redDisplayName;
          const currentRoundNum = stateRef.current.roundNumber;

          if (isLeft) {
            setLeftTeam((prev: any) => ({ ...prev, wins: newAttackerWins, pushing: false }));
            setRightTeam((prev: any) => ({ ...prev, pushing: false }));
          } else {
            setRightTeam((prev: any) => ({ ...prev, wins: newAttackerWins, pushing: false }));
            setLeftTeam((prev: any) => ({ ...prev, pushing: false }));
          }

          setFinishReason(isPerfectKO ? 'perfect' : 'ko');
          setWinner(isLeft ? 'Blue Team' : 'Red Team');
          announceTekkenVoice(
            `K. O.! ${winnerNameSpoken} wins Round ${currentRoundNum}!`,
            'ko'
          );
          setTimeout(() => setScreen('end'), 2200);
        } else {
          triggerPowerCallout(
            `⚡ ${attackerName} LETTER "${letter}" (${placedCount}/${totalLetters}) ATTACK! +${letterPoints} PTS`
          );
          setTeamState((prev: any) => ({ ...prev, pushing: false }));
        }
      }, 580);
    },
    [isPushWars, blueDisplayName, redDisplayName, flashTeamScoreDelta, triggerPowerCallout]
  );

  // 1-Word Flashcard Combat: Complete the Full Word -> Super Combo Attack & Load Next Word!
  const handleFlashcardCompleteWord = useCallback(
    (sideKey: 'left' | 'right', completedWord: string) => {
      const state = stateRef.current;
      if (state.screen !== 'playing' || matchOverRef.current) return;

      const isLeft = sideKey === 'left';
      const teamState = isLeft ? state.leftTeam : state.rightTeam;
      const setTeamState = isLeft ? setLeftTeam : setRightTeam;
      const defenderTeam = isLeft ? state.rightTeam : state.leftTeam;
      const attackerName = isLeft ? blueDisplayName.toUpperCase() : redDisplayName.toUpperCase();

      const nextStreak = Math.max(3, (teamState.streak || 0) + 1);

      if (isPushWars) {
        const pushDelta = 50 / PUSH_WARS_PUSHES_TO_WIN;
        const rawNextPos = isLeft
          ? Math.min(100, committedPushPosRef.current + pushDelta)
          : Math.max(0, committedPushPosRef.current - pushDelta);
        const nextPos = rawNextPos >= 99.9 ? 100 : rawNextPos <= 0.1 ? 0 : Math.round(rawNextPos);
        committedPushPosRef.current = nextPos;
        const nextBluePct = Math.round(nextPos);
        const nextPinkPct = 100 - nextBluePct;
        committedHpRef.current = { left: nextBluePct, right: nextPinkPct };
        const conquered = isLeft ? nextPos >= 100 : nextPos <= 0;
        const totalAward = 200 + (conquered ? 500 : 0);
        const pushDisplayPct = Math.max(1, Math.round(pushDelta));

        setBattlePos(nextPos);
        setLeftHp(nextBluePct);
        setRightHp(nextPinkPct);
        setPushEvent({ id: pushIdRef.current++, pusher: sideKey, delta: pushDelta, isSuper: true });
        setIsRumbling(true);
        setTimeout(() => setIsRumbling(false), 360);
        flashTeamScoreDelta(sideKey, totalAward);
        playPushWarsSFX(conquered ? 'win_celebrate' : 'mega_push');

        setTeamState((prev: any) => ({
          ...prev,
          pushing: true,
          score: (prev.score || 0) + 1,
          attempts: (prev.attempts || 0) + 1,
          points: (prev.points || 0) + totalAward,
          totalDamage: (prev.totalDamage || 0) + pushDisplayPct,
          maxCombo: Math.max(prev.maxCombo || 0, nextStreak),
          streak: nextStreak,
        }));
        setTimeout(() => setTeamState((prev: any) => ({ ...prev, pushing: false })), 500);

        if (conquered) {
          matchOverRef.current = true;
          const newWins = (teamState.wins || 0) + 1;
          if (isLeft) {
            setLeftTeam((prev: any) => ({ ...prev, wins: newWins, pushing: false }));
            setRightTeam((prev: any) => ({ ...prev, pushing: false }));
          } else {
            setRightTeam((prev: any) => ({ ...prev, wins: newWins, pushing: false }));
            setLeftTeam((prev: any) => ({ ...prev, pushing: false }));
          }
          setFinishReason('ko');
          setWinner(isLeft ? 'Blue Team' : 'Red Team');
          setTimeout(() => setScreen('end'), 2600);
        } else {
          triggerPowerCallout(
            `🔥 ${attackerName} COMPLETED "${completedWord}"! MEGA PUSH! +${totalAward}`
          );
          setTimeout(() => setFlashcardWordIdx((prev) => prev + 1), 520);
        }
        return;
      }

      const prevDefenderHp = isLeft ? committedHpRef.current.right : committedHpRef.current.left;
      const attackerHpNow = isLeft ? committedHpRef.current.left : committedHpRef.current.right;
      const currentRage = teamState.rage || 0;
      const isRageArt = currentRage >= 80 || attackerHpNow <= 30;

      const damage = DAMAGE_PER_HIT;
      const nextDefenderHp = Math.max(0, prevDefenderHp - damage);
      const targetDefeated = nextDefenderHp <= 0;
      const isPerfectKO = targetDefeated && attackerHpNow >= MAX_HP;

      const wordComboBonus = 200;
      const koAward = targetDefeated ? 500 : 0;
      const perfectAward = isPerfectKO ? 300 : 0;
      const totalAward = wordComboBonus + koAward + perfectAward;

      if (isLeft) {
        committedHpRef.current.right = nextDefenderHp;
      } else {
        committedHpRef.current.left = nextDefenderHp;
      }

      setTeamState((prev: any) => ({
        ...prev,
        pushing: true,
        score: (prev.score || 0) + 1,
        attempts: (prev.attempts || 0) + 1,
        points: (prev.points || 0) + totalAward,
        totalDamage: (prev.totalDamage || 0) + damage,
        maxCombo: Math.max(prev.maxCombo || 0, nextStreak),
        koBonus: (prev.koBonus || 0) + koAward,
        perfectBonus: (prev.perfectBonus || 0) + perfectAward,
        streak: nextStreak,
        rage: isRageArt ? 0 : Math.min(100, currentRage + 40),
      }));

      const nextAttackId = attackIdRef.current++;
      setAttackEvent({
        id: nextAttackId,
        attacker: sideKey,
        move: 'Kick',
        strikeStyle: 'super_combo',
        damage,
        comboCount: nextStreak,
        isCrit: true,
        targetDefeated,
        isRageArt,
        defenderGuarded: false,
        parriedDamage: 0,
        isRoundKO: targetDefeated,
      });

      if (targetDefeated) {
        matchOverRef.current = true;
      }

      setTimeout(() => {
        setIsRumbling(true);
        setTimeout(() => setIsRumbling(false), 380);
        flashTeamScoreDelta(sideKey, totalAward);

        if (isLeft) {
          setRightHp(nextDefenderHp);
        } else {
          setLeftHp(nextDefenderHp);
        }

        if (targetDefeated) {
          const newAttackerWins = (teamState.wins || 0) + 1;
          const winnerNameSpoken = isLeft ? blueDisplayName : redDisplayName;
          const currentRoundNum = stateRef.current.roundNumber;

          if (isLeft) {
            setLeftTeam((prev: any) => ({ ...prev, wins: newAttackerWins, pushing: false }));
            setRightTeam((prev: any) => ({ ...prev, pushing: false }));
          } else {
            setRightTeam((prev: any) => ({ ...prev, wins: newAttackerWins, pushing: false }));
            setLeftTeam((prev: any) => ({ ...prev, pushing: false }));
          }

          setFinishReason(isPerfectKO ? 'perfect' : 'ko');
          setWinner(isLeft ? 'Blue Team' : 'Red Team');
          announceTekkenVoice(
            `K. O.! ${winnerNameSpoken} wins Round ${currentRoundNum}!`,
            'ko'
          );
          setTimeout(() => setScreen('end'), 2200);
        } else {
          announceTekkenVoice(`Super Combo! ${completedWord}!`, 'super');
          triggerPowerCallout(
            `🔥 ${attackerName} COMPLETED "${completedWord}"! SUPER COMBO! +${wordComboBonus} PTS`
          );
          setTeamState((prev: any) => ({ ...prev, pushing: false }));
          // Advance to the next flashcard word after the Super Combo finishes!
          setTimeout(() => {
            setFlashcardWordIdx((prev) => prev + 1);
          }, 520);
        }
      }, 1450);
    },
    [isPushWars, blueDisplayName, redDisplayName, flashTeamScoreDelta, triggerPowerCallout]
  );

  // 1-Word Flashcard Combat: Wrong letter clicked or dropped -> -10 HP to offending character!
  const handleFlashcardWrongLetter = useCallback(
    (sideKey: 'left' | 'right', attemptedLetter: string, _expectedLetter: string) => {
      const state = stateRef.current;
      if (state.screen !== 'playing' || matchOverRef.current) return;

      const isLeft = sideKey === 'left';
      const setTeamState = isLeft ? setLeftTeam : setRightTeam;
      const offenderName = (isLeft ? blueDisplayName : redDisplayName).toUpperCase();

      setTeamState((prev: any) => ({
        ...prev,
        attempts: (prev.attempts || 0) + 1,
        streak: 0,
      }));

      const knockedOut = applySelfHpDrain(
        sideKey,
        10,
        'WRONG LETTER!',
        `"${attemptedLetter}" is incorrect — -10 HP!`,
        'wrong'
      );

      if (!knockedOut) {
        triggerPowerCallout(`✖ ${offenderName} WRONG LETTER "${attemptedLetter}"! -10 HP`);
      }
    },
    [blueDisplayName, redDisplayName, applySelfHpDrain, triggerPowerCallout]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Disable keyboard answering in 1-Word Flashcard Drag-and-Drop mode (Tablet / Smart Board only)
      if (stateRef.current.screen !== 'playing' || isFlashcardWordCombat) return;

      // Ignore key presses while typing inside any input/textarea/editable field
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Prevent stray Enter/Space from activating a previously clicked team button via residual DOM focus
      if (
        (e.code === 'Space' || e.code === 'Enter') &&
        document.activeElement instanceof HTMLButtonElement
      ) {
        e.preventDefault();
        document.activeElement.blur();
        return;
      }

      const code = e.code || '';
      const key = e.key.toLowerCase();

      const leftOptsCount = stateRef.current.leftTeam?.q?.options?.length || 4;
      const rightOptsCount = stateRef.current.rightTeam?.q?.options?.length || 4;

      // STRICTLY DISJOINT physical e.code bindings (immune to CapsLock & Vietnamese Telex/VNI IME):
      // Blue (Left) ONLY: WASD / Q-E / Top-row Digit1-4
      let leftCodeMap: Record<string, number> = {};
      if (leftOptsCount === 2) {
        leftCodeMap = { KeyA: 0, KeyD: 1, KeyQ: 0, KeyE: 1, Digit1: 0, Digit2: 1 };
      } else if (leftOptsCount === 3) {
        leftCodeMap = {
          KeyA: 0,
          KeyS: 1,
          KeyD: 2,
          KeyQ: 0,
          KeyW: 1,
          KeyE: 2,
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
        };
      } else {
        leftCodeMap = {
          KeyW: 0,
          KeyA: 1,
          KeyS: 2,
          KeyD: 3,
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
          Digit4: 3,
        };
      }

      // Red (Right) ONLY: Arrow keys / IJKL / Numpad / Top-row Digit7-0 (ZERO overlap with Left!)
      let rightCodeMap: Record<string, number> = {};
      if (rightOptsCount === 2) {
        rightCodeMap = {
          ArrowLeft: 0,
          ArrowRight: 1,
          KeyJ: 0,
          KeyL: 1,
          Numpad4: 0,
          Numpad6: 1,
          Numpad1: 0,
          Numpad2: 1,
          Digit7: 0,
          Digit8: 1,
        };
      } else if (rightOptsCount === 3) {
        rightCodeMap = {
          ArrowLeft: 0,
          ArrowDown: 1,
          ArrowRight: 2,
          KeyJ: 0,
          KeyK: 1,
          KeyL: 2,
          Numpad4: 0,
          Numpad5: 1,
          Numpad6: 2,
          Numpad1: 0,
          Numpad2: 1,
          Numpad3: 2,
          Digit7: 0,
          Digit8: 1,
          Digit9: 2,
        };
      } else {
        rightCodeMap = {
          ArrowUp: 0,
          ArrowLeft: 1,
          ArrowDown: 2,
          ArrowRight: 3,
          KeyI: 0,
          KeyJ: 1,
          KeyK: 2,
          KeyL: 3,
          Numpad8: 0,
          Numpad4: 1,
          Numpad5: 2,
          Numpad6: 3,
          Numpad1: 0,
          Numpad2: 1,
          Numpad3: 2,
          Numpad0: 3,
          Digit7: 0,
          Digit8: 1,
          Digit9: 2,
          Digit0: 3,
        };
      }

      // Fallback key check ONLY if e.code is unavailable on legacy virtual keyboards (strictly disjoint)
      let leftFallbackKeyMap: Record<string, number> = {};
      let rightFallbackKeyMap: Record<string, number> = {};
      if (!code) {
        leftFallbackKeyMap =
          leftOptsCount === 2
            ? { a: 0, d: 1, q: 0, e: 1 }
            : leftOptsCount === 3
              ? { a: 0, s: 1, d: 2, q: 0, w: 1, e: 2 }
              : { w: 0, a: 1, s: 2, d: 3 };
        rightFallbackKeyMap =
          rightOptsCount === 2
            ? { arrowleft: 0, arrowright: 1, j: 0, l: 1 }
            : rightOptsCount === 3
              ? { arrowleft: 0, arrowdown: 1, arrowright: 2, j: 0, k: 1, l: 2 }
              : { arrowup: 0, arrowleft: 1, arrowdown: 2, arrowright: 3, i: 0, j: 1, k: 2, l: 3 };
      }

      if (code in leftCodeMap || key in leftFallbackKeyMap) {
        const isLeftLocked =
          (questionModeRef.current === 'single'
            ? nextQuestionCountdownRef.current.single
            : nextQuestionCountdownRef.current.left) > 0;
        if (isLeftLocked) return;
        const idx = code in leftCodeMap ? leftCodeMap[code] : leftFallbackKeyMap[key];
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        flashTeamActiveKey('left', idx);
        handleAnswer('left', idx, e.repeat);
      } else if (code in rightCodeMap || key in rightFallbackKeyMap) {
        if (code.startsWith('Arrow') || key.startsWith('arrow')) e.preventDefault();
        const isRightLocked =
          (questionModeRef.current === 'single'
            ? nextQuestionCountdownRef.current.single
            : nextQuestionCountdownRef.current.right) > 0;
        if (isRightLocked) return;
        if (document.activeElement instanceof HTMLButtonElement) {
          document.activeElement.blur();
        }
        const idx = code in rightCodeMap ? rightCodeMap[code] : rightFallbackKeyMap[key];
        flashTeamActiveKey('right', idx);
        handleAnswer('right', idx, e.repeat);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleAnswer, isFlashcardWordCombat, flashTeamActiveKey]);

  const scaleShift = fontSizeScale === 'large' ? -1 : fontSizeScale === 'small' ? 1 : 0;

  const getQuestionFontSize = (text: string, isSplit = false) => {
    const len = (text || "").trim().length;

    if (isSplit) {
      let tier = 0;
      if (len <= 32) tier = 0;
      else if (len <= 60) tier = 1;
      else if (len <= 95) tier = 2;
      else if (len <= 135) tier = 3;
      else tier = 4;

      const idx = Math.max(-1, Math.min(4, tier + scaleShift));
      if (idx <= -1) return "text-lg sm:text-2xl md:text-3xl lg:text-4xl";
      if (idx === 0) return "text-base sm:text-xl md:text-2xl lg:text-3xl";
      if (idx === 1) return "text-sm sm:text-lg md:text-xl lg:text-2xl";
      if (idx === 2) return "text-xs sm:text-base md:text-lg lg:text-xl";
      if (idx === 3) return "text-xs sm:text-sm md:text-base lg:text-lg";
      return "text-[11px] sm:text-xs md:text-sm lg:text-base";
    }

    let tier = 0;
    if (len <= 36) tier = 0;
    else if (len <= 68) tier = 1;
    else if (len <= 105) tier = 2;
    else if (len <= 145) tier = 3;
    else tier = 4;

    const idx = Math.max(-1, Math.min(4, tier + scaleShift));
    if (idx <= -1) return "text-2xl sm:text-4xl md:text-5xl lg:text-[3.25rem]";
    if (idx === 0) return "text-xl sm:text-3xl md:text-4xl lg:text-[2.75rem]";
    if (idx === 1) return "text-lg sm:text-2xl md:text-3xl lg:text-4xl";
    if (idx === 2) return "text-base sm:text-xl md:text-2xl lg:text-3xl";
    if (idx === 3) return "text-sm sm:text-lg md:text-xl lg:text-2xl";
    return "text-xs sm:text-base md:text-lg lg:text-xl";
  };

  const getOptionFontSize = (text: string, count = 4) => {
    const len = (text || "").trim().length;
    let tier = 0;
    if (len <= 8) tier = 0;
    else if (len <= 15) tier = 1;
    else if (len <= 24) tier = 2;
    else if (len <= 36) tier = 3;
    else tier = 4;

    if (count <= 2) tier -= 1;

    const idx = Math.max(-1, Math.min(4, tier + scaleShift));
    if (idx <= -1) return "text-lg sm:text-2xl md:text-3xl lg:text-4xl";
    if (idx === 0) return "text-base sm:text-xl md:text-2xl lg:text-3xl";
    if (idx === 1) return "text-sm sm:text-lg md:text-xl lg:text-2xl";
    if (idx === 2) return "text-xs sm:text-base md:text-lg lg:text-xl";
    if (idx === 3) return "text-[11px] sm:text-sm md:text-base lg:text-lg";
    return "text-[10px] sm:text-xs md:text-sm lg:text-base";
  };

  const renderQuestionText = (text: string) => {
    if (!text) return "";
    const parts = text.split(/_{2,}/);
    if (parts.length === 1) {
      return text;
    }
    return (
      <span>
        {parts.map((part, i) => (
          <React.Fragment key={i}>
            <span>{part}</span>
            {i < parts.length - 1 && (
              <span className="inline-block border-b-4 md:border-b-[5px] border-[#8c5225] min-w-[2.5rem] sm:min-w-[4rem] md:min-w-[5rem] mx-1.5 align-baseline translate-y-[-2px]" />
            )}
          </React.Fragment>
        ))}
      </span>
    );
  };

  const shouldPlayBattleMusic = screen === 'playing' && !winner;
  const shouldPlayPairingMusic =
    screen === 'tournament' && Boolean(tournamentBracket) && !tournamentBracket?.champion;

  const renderScreen = () => {
  if (screen === 'royale') {
    return (
      <SumoRoyaleMultiplayer
        key={`${royaleRole}_${royaleInitialCode || 'host'}_${variant}`}
        role={royaleRole}
        initialRoomCode={royaleInitialCode}
        gameTitle={
          activeGame?.title ||
          activeGame?.topic ||
          (isPushWars ? 'Push Wars Royale' : 'Hamster Combat Royale')
        }
        questions={activeGame?.questions || DEFAULT_QUESTIONS}
        gameVariant={variant}
        onExit={() => {
          if (royaleRole === 'student') {
            try {
              window.history.replaceState({}, document.title, window.location.pathname);
            } catch {}
            onViewChange('home');
          } else {
            setScreen('menu');
          }
        }}
      />
    );
  }

  if (screen === 'setup') {
    return (
      <GameEditor 
        game={activeGame!} 
        onSave={saveGame} 
        onCancel={() => onViewChange('home', { __stepBack: true })}
        folders={folders}
      />
    );
  }

  if (screen === 'study') {
    const studyQuestions = activeGame?.questions || DEFAULT_QUESTIONS;
    return (
      <UnifiedStudyMode
        questions={studyQuestions}
        onClose={() => {
          setScreen('menu');
          setStudyIndex(0);
          setStudySelectedOption(null);
        }}
        backLabel="Back to Menu"
        title="Study Mode"
        itemLabel="Question"
        initialIndex={studyIndex}
        containerId="sumo-study-container"
        zIndexClass="z-[100]"
        defaultTheme="classroom"
        autoGenerateChoices={true}
      />
    );
  }

  if (screen === 'menu') {
    return (
      <div id="game-container" className="w-full min-h-full flex-1 relative select-none flex flex-col">
        <MysteryBox3DLobby
          headerBannerSrc={isPushWars ? pushWarsBannerImg : hamsterCombatBannerImg}
          headerBannerAlt={gameBrandTitle}
          headerBannerFramed={false}
          themeVariant={isPushWars ? 'push-wars' : 'default'}
          showModeAndTheme={false}
          optionsSubtitle={`Adjust ${gameBrandTitle} sound volume, bonus points, and study options`}
          fixedTeamCount={2}
          numPlayers={2}
          onSelectNumPlayers={() => {}}
          questionCount={isFlashcardWordCombat ? flashcardWordItems.length : allQuestionsDB.length}
          selectedQuestionLimit={
            isFlashcardWordCombat
              ? Math.min(effectiveQuestionLimit, Math.max(1, flashcardWordItems.length))
              : effectiveQuestionLimit
          }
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
          teamsSubtitle={
            isPushWars
              ? "Pick from 12 colorful 2D Push Wars champions — each fighter brings their own signature color to the arena!"
              : "Click a fighter portrait to pick from 9 3D fighters — including Warrior Mouse, Ronaldo, Messi GOAT, Mia, Mike, Annie, Finn, Shrimpken, and Hamster English!"
          }
          customCharacterOptions={
            isPushWars
              ? PUSH_WARS_CHARACTER_OPTIONS.map((opt, i) => ({
                  id: i + 1,
                  name: opt.label,
                  subtitle: opt.teamLabel,
                  badge: '2D PUSHER',
                  swatches: opt.swatches,
                  renderAvatar: (teamIdx: number) => (
                    <div className="w-full h-full flex items-end justify-center pt-0.5">
                      <PushWarsAvatarIcon
                        character={opt.id}
                        fallbackSide={teamIdx === 0 ? 'left' : 'right'}
                        pose="ready"
                        fill
                        className="h-[92%] w-auto max-w-[94%]"
                      />
                    </div>
                  ),
                  renderShowcase: (teamIdx: number) => (
                    <div className="w-full h-full flex items-center justify-center px-2 py-1">
                      <PushWarsAvatarIcon
                        character={opt.id}
                        fallbackSide={teamIdx === 0 ? 'left' : 'right'}
                        pose="ready"
                        fill
                        className="h-[255px] sm:h-[325px] md:h-[380px] lg:h-[430px] max-h-[97%] w-auto max-w-[95%] drop-shadow-[0_14px_24px_rgba(15,23,42,0.42)] transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </div>
                  ),
                }))
              : SUMO_CHARACTER_OPTIONS.map((opt, i) => {
                  const swatchMap: Record<string, string[]> = {
                    warrior_mouse: ['#ef4444', '#1e293b', '#f8fafc', '#94a3b8'],
                    ronaldo: ['#10b981', '#dc2626', '#facc15', '#0f172a'],
                    messi: ['#38bdf8', '#facc15', '#ffffff', '#0f172a'],
                    mia: ['#ec4899', '#f472b6', '#ffffff', '#1e293b'],
                    mike: ['#f97316', '#38bdf8', '#facc15', '#0f172a'],
                    annie: ['#a855f7', '#f472b6', '#38bdf8', '#1e293b'],
                    finn: ['#38bdf8', '#f8fafc', '#22c55e', '#1e3a8a'],
                    shrimpken: ['#fb923c', '#ef4444', '#fef3c7', '#7c2d12'],
                    hamster_english: ['#f59e0b', '#2563eb', '#ef4444', '#fef3c7'],
                  };
                  return {
                    id: i + 1,
                    name: opt.name,
                    subtitle: opt.title,
                    badge: '3D FIGHTER',
                    swatches: swatchMap[opt.id] || ['#ef4444', '#f59e0b', '#1e293b'],
                    renderAvatar: (teamIdx: number) => (
                      <SumoCharacter
                        team={teamIdx === 0 ? 'left' : 'right'}
                        character={opt.id}
                        size="library"
                        viewMode="library"
                      />
                    ),
                    renderShowcase: (teamIdx: number, actionTrigger?: number) => (
                      <SumoCharacter
                        team={teamIdx === 0 ? 'left' : 'right'}
                        character={opt.id}
                        size="hero"
                        viewMode="tekken_hero"
                        actionTrigger={actionTrigger}
                      />
                    ),
                  };
                })
          }
          onChangeTeamAvatar={(teamIndex, avatarId) => {
            if (isPushWars) {
              const safeIdx = (avatarId - 1) % PUSH_WARS_CHARACTER_OPTIONS.length;
              const chosen = PUSH_WARS_CHARACTER_OPTIONS[safeIdx] || PUSH_WARS_CHARACTER_OPTIONS[0];
              setTeamAvatars((prev) => {
                const next = [...prev];
                next[teamIndex] = safeIdx + 1;
                return next;
              });
              if (teamIndex === 0) setLeftCharacter(chosen.id);
              if (teamIndex === 1) setRightCharacter(chosen.id);
              setPlayerNames((prev) => {
                const next = [...prev];
                if (!next[teamIndex] || isDefaultPushWarsTeamName(next[teamIndex])) {
                  next[teamIndex] = chosen.defaultTeamName;
                }
                return next;
              });
              if (!soundMuted) playPushWarsSFX('select');
              return;
            }
            setTeamAvatars((prev) => {
              const next = [...prev];
              next[teamIndex] = avatarId;
              return next;
            });
            const mappedEntry =
              SUMO_CHARACTER_OPTIONS[(avatarId - 1) % SUMO_CHARACTER_OPTIONS.length];
            if (mappedEntry) {
              if (teamIndex === 0) setLeftCharacter(mappedEntry.id);
              if (teamIndex === 1) setRightCharacter(mappedEntry.id);
              if (!soundMuted) {
                playFightingSFX('kick');
                if (mappedEntry.id === 'ronaldo' || mappedEntry.id === 'messi') {
                  playFighterSignatureVoice(mappedEntry.id, 'super', { withCrowdRoar: false });
                } else {
                  playFighterBattleCry(mappedEntry.id as SumoCharacterType, 'kick');
                  announceTekkenVoice(mappedEntry.name, 'combo');
                }
              }
            }
          }}
          onRandomizeTeamAvatars={() => {
            if (isPushWars) {
              const pool = Array.from(
                { length: PUSH_WARS_CHARACTER_OPTIONS.length },
                (_, idx) => idx + 1
              ).sort(() => Math.random() - 0.5);
              const a0 = pool[0] ?? 1;
              const a1 = pool[1] ?? 2;
              setTeamAvatars([a0, a1]);
              const c0 = PUSH_WARS_CHARACTER_OPTIONS[(a0 - 1) % PUSH_WARS_CHARACTER_OPTIONS.length];
              const c1 = PUSH_WARS_CHARACTER_OPTIONS[(a1 - 1) % PUSH_WARS_CHARACTER_OPTIONS.length];
              if (c0) setLeftCharacter(c0.id);
              if (c1) setRightCharacter(c1.id);
              setPlayerNames((prev) => [
                !prev[0] || isDefaultPushWarsTeamName(prev[0])
                  ? c0?.defaultTeamName || 'Blue Team'
                  : prev[0],
                !prev[1] || isDefaultPushWarsTeamName(prev[1])
                  ? c1?.defaultTeamName || 'Pink Team'
                  : prev[1],
              ]);
              if (!soundMuted) playPushWarsSFX('select');
              return;
            }
            const pool = Array.from(
              { length: SUMO_CHARACTER_OPTIONS.length },
              (_, idx) => idx + 1
            ).sort(() => Math.random() - 0.5);
            const a0 = pool[0] ?? 1;
            const a1 = pool[1] ?? 2;
            setTeamAvatars([a0, a1]);
            const char0 =
              SUMO_CHARACTER_OPTIONS[(a0 - 1) % SUMO_CHARACTER_OPTIONS.length]?.id;
            const char1 =
              SUMO_CHARACTER_OPTIONS[(a1 - 1) % SUMO_CHARACTER_OPTIONS.length]?.id;
            if (char0) setLeftCharacter(char0);
            if (char1) setRightCharacter(char1);
          }}
          difficulty={lobbyDifficulty}
          onSelectDifficulty={(d) => setLobbyDifficulty(d)}
          answerBonusPoints={answerBonusPoints}
          onToggleBonus={() => setAnswerBonusPoints((v) => !v)}
          wrongAnswerPenalty={wrongAnswerPenalty}
          onTogglePenalty={() => setWrongAnswerPenalty((v) => !v)}
          isMuted={soundMuted}
          onToggleMute={() => setSoundMuted((v) => !v)}
          soundVolume={soundVolume}
          onChangeSoundVolume={(vol) => {
            setSoundVolume(vol);
            if (vol === 0 && !soundMuted) setSoundMuted(true);
            else if (vol > 0 && soundMuted) setSoundMuted(false);
          }}
          selectedTheme={selectedTheme}
          onSelectTheme={(t) => setSelectedTheme(t)}
          onStartGame={() => {
            setTournamentBracket(null);
            setActiveTournamentMatchId(null);
            setRecordedTournamentMatchId(null);
            startGame(false, 'single');
          }}
          onOpenTournament={() => setShowTournamentClassPicker(true)}
          onOpenStudy={() => {
            setStudyIndex(0);
            setStudySelectedOption(null);
            setScreen('study');
          }}
          onBack={() => onViewChange('home', { __stepBack: true })}
          onOpenGameSwitcher={() => setShowModeModal(true)}
          onOpenQuizEditor={() => setScreen('setup')}
        />

        {/* Initial Battle Mode Selection Modal: Normal Mode (Single Questions) vs Multiplayer QR Mode */}
        {showStartBattleModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#072647]/65 backdrop-blur-sm animate-in fade-in duration-200">
            <div
              className={`rounded-[2.4rem] p-6 sm:p-8 md:p-10 max-w-xl w-full text-center border-[5px] border-white relative ${
                isPushWars
                  ? 'bg-gradient-to-r from-[#d5efff] via-[#f6f0ff] to-[#ffdbf0] shadow-[0_24px_55px_rgba(37,99,235,0.28),0_12px_40px_rgba(236,72,153,0.28),inset_0_4px_0_rgba(255,255,255,0.95)]'
                  : 'bg-gradient-to-b from-[#e4f3ff] via-[#cde8ff] to-[#b5dcff] shadow-[0_24px_50px_rgba(9,63,120,0.45),inset_0_4px_0_rgba(255,255,255,0.95)]'
              }`}
            >
              <button
                onClick={() => setShowStartBattleModal(false)}
                className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-[#0d3b66] flex items-center justify-center shadow-sm cursor-pointer transition-transform hover:scale-105"
                title="Close"
              >
                <X size={22} strokeWidth={3} />
              </button>

              <h2
                className="text-2xl sm:text-3xl md:text-4xl font-black text-[#072b4d] uppercase tracking-tight mb-6"
                style={{ fontFamily: "'Fredoka', 'Nunito', sans-serif" }}
              >
                {isPushWars ? 'CHOOSE PUSH MODE' : 'CHOOSE BATTLE MODE'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* SINGLE DEVICE MODE */}
                <button
                  onClick={() => setShowStartBattleModal(false)}
                  className={`group p-5 sm:p-6 rounded-3xl border-[3px] border-white bg-white hover:bg-white transition-all hover:scale-[1.02] active:translate-y-0.5 cursor-pointer flex flex-col items-center justify-between gap-4 ${
                    isPushWars
                      ? 'shadow-[0_6px_0_#60b6ff,0_10px_20px_rgba(37,99,235,0.18)]'
                      : 'shadow-[0_6px_0_#7cb8e8,0_10px_20px_rgba(12,74,138,0.18)]'
                  }`}
                >
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center overflow-hidden">
                      {isPushWars ? (
                        <TransparentCutoutImage
                          src={pushWarsSingleIconImg}
                          alt="Push Wars Single Device"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 select-none pointer-events-none"
                        />
                      ) : (
                        <img
                          src={sumoNormalModeIconImg}
                          alt="Single Device"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 select-none pointer-events-none"
                        />
                      )}
                    </div>
                    <span className="font-black text-xl sm:text-2xl text-[#072b4d] uppercase tracking-tight">
                      Single Device
                    </span>
                  </div>
                  <div className="inline-flex items-center justify-center w-full py-3 rounded-2xl bg-gradient-to-b from-[#4daeff] via-[#2594f5] to-[#1272d4] text-white text-sm font-black uppercase tracking-wider border-b-[4px] border-[#094a94] shadow-sm">
                    Select →
                  </div>
                </button>

                {/* MULTIPLAYER MODE */}
                <button
                  onClick={() => {
                    setShowStartBattleModal(false);
                    setRoyaleRole('host');
                    setRoyaleInitialCode(undefined);
                    setScreen('royale');
                  }}
                  className={`group p-5 sm:p-6 rounded-3xl border-[3px] border-white bg-white hover:bg-white transition-all hover:scale-[1.02] active:translate-y-0.5 cursor-pointer flex flex-col items-center justify-between gap-4 ${
                    isPushWars
                      ? 'shadow-[0_6px_0_#f472b6,0_10px_20px_rgba(236,72,153,0.2)]'
                      : 'shadow-[0_6px_0_#7cb8e8,0_10px_20px_rgba(12,74,138,0.18)]'
                  }`}
                >
                  <div className="flex flex-col items-center gap-2.5">
                    <div className="w-36 h-36 sm:w-40 sm:h-40 flex items-center justify-center overflow-hidden">
                      {isPushWars ? (
                        <TransparentCutoutImage
                          src={pushWarsMultiIconImg}
                          alt="Push Wars Multiplayer"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 select-none pointer-events-none"
                        />
                      ) : (
                        <img
                          src={sumoMultiplayerPhonesQrIconImg}
                          alt="Multiplayer"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 select-none pointer-events-none"
                        />
                      )}
                    </div>
                    <span className="font-black text-xl sm:text-2xl text-[#072b4d] uppercase tracking-tight">
                      Multiplayer
                    </span>
                  </div>
                  <div
                    className={`inline-flex items-center justify-center w-full py-3 rounded-2xl text-white text-sm font-black uppercase tracking-wider border-b-[4px] shadow-sm ${
                      isPushWars
                        ? 'bg-gradient-to-b from-[#ff70b8] via-[#ff58a8] to-[#db2777] border-[#9d174d]'
                        : 'bg-gradient-to-b from-[#f43f5e] via-[#e11d48] to-[#be123c] border-[#881337]'
                    }`}
                  >
                    Host QR →
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 3-Mode Selection Modal */}
        <GameModeModal
          isOpen={showModeModal}
          gameData={{
            id: activeGame?.id,
            name: activeGame?.title,
            topic: activeGame?.topic,
            className: activeGame?.classLevel,
            gameType: gameTypeId,
            customQuestions: activeGame?.questions || DEFAULT_QUESTIONS
          }}
          onClose={() => setShowModeModal(false)}
          onSelectMode={(mode, adaptedData) => {
            onViewChange(mode as ViewState, adaptedData);
          }}
        />

        {/* Tournament Class Picker Modal */}
        <TournamentClassPickerModal
          isOpen={showTournamentClassPicker}
          userId={user?.uid}
          savedTournaments={savedClassTournaments}
          onClose={() => setShowTournamentClassPicker(false)}
          onConfirmRoster={handleConfirmTournamentRoster}
          onResumeSavedTournament={handleResumeSavedTournament}
          onDeleteSavedTournament={handleDeleteSavedTournament}
          onGoToClassRecord={() => onViewChange('class-record')}
        />

        <FighterVoiceStudioModal
          isOpen={showVoiceStudioModal}
          initialFighter={voiceStudioFighter}
          onClose={() => {
            setShowVoiceStudioModal(false);
            preloadCustomFighterVoices([leftCharacter, rightCharacter]);
          }}
        />
      </div>
    );
  }

  if (screen === 'tournament' && tournamentBracket) {
    return (
      <>
        <SumoTournamentBracketStage
          bracket={tournamentBracket}
          advancementEvent={pendingAdvancement}
          soundMuted={soundMuted}
          onToggleSoundMute={() => setSoundMuted((prev) => !prev)}
          onClearAdvancement={() => setPendingAdvancement(null)}
          onSelectMatch={(matchId) => {
            setPendingAdvancement(null);
            setTournamentBracket((prev) =>
              prev ? selectTournamentMatch(prev, matchId) : prev
            );
          }}
          onRerollFighters={(matchId) =>
            setTournamentBracket((prev) => {
              if (!prev) return prev;
              const next = rerollTournamentMatchFighters(prev, matchId);
              const updated = findMatchById(next, matchId);
              if (updated?.fighterA && updated?.fighterB) {
                preloadSumoModels([updated.fighterA, updated.fighterB]);
              }
              return next;
            })
          }
          onSaveTournament={async () => {
            if (!tournamentBracket) return;
            const savedEntry = await saveClassTournament(tournamentBracket, user?.uid, {
              forceCloud: true,
            });
            setSavedClassTournaments((prev) => ({
              ...prev,
              [savedEntry.classKey]: savedEntry,
            }));
          }}
          onShuffleBracket={() => {
            setTournamentBracket((prev) => {
              if (!prev) return prev;
              const next = reshuffleTournamentBracket(prev);
              const first = findMatchById(next, next.activeMatchId);
              if (first?.fighterA && first?.fighterB) {
                preloadSumoModels([first.fighterA, first.fighterB]);
              }
              return next;
            });
            setActiveTournamentMatchId(null);
            setRecordedTournamentMatchId(null);
            setPendingAdvancement(null);
          }}
          onStartMatch={handleStartTournamentMatch}
          onChangeClass={() => setShowTournamentClassPicker(true)}
          onExitTournament={handleExitTournament}
        />

        <TournamentClassPickerModal
          isOpen={showTournamentClassPicker}
          userId={user?.uid}
          savedTournaments={savedClassTournaments}
          onClose={() => setShowTournamentClassPicker(false)}
          onConfirmRoster={handleConfirmTournamentRoster}
          onResumeSavedTournament={handleResumeSavedTournament}
          onDeleteSavedTournament={handleDeleteSavedTournament}
          onGoToClassRecord={() => onViewChange('class-record')}
        />
      </>
    );
  }

  if (screen === 'end') {
    const isTournamentEnd = Boolean(tournamentBracket && activeTournamentMatch);
    const nextTournamentMatch = tournamentBracket
      ? findMatchById(tournamentBracket, tournamentBracket.activeMatchId)
      : null;
    const isTournamentDone = Boolean(tournamentBracket?.champion);

    const isDraw =
      winner === 'Draw' &&
      (!isTournamentEnd || recordedTournamentMatchId !== activeTournamentMatchId);
    const decidedLeft =
      winner === 'Blue Team' ||
      (isTournamentEnd && activeTournamentMatch?.winnerSide === 'left');
    const decidedRight =
      winner === 'Red Team' ||
      (isTournamentEnd && activeTournamentMatch?.winnerSide === 'right');
    const leftWon = decidedLeft;
    const rightWon = decidedRight;
    const winnerLabel = isDraw ? 'Draw Match' : leftWon ? blueDisplayName : redDisplayName;

    // Tournament Mode: Winner-Only Victory Cutscene -> Automatically transitions to Animated Bracket!
    if (isTournamentEnd && !isDraw) {
      const winnerSide: 'left' | 'right' = leftWon ? 'left' : 'right';
      const winnerFighter =
        winnerSide === 'left'
          ? activeTournamentMatch?.fighterA || leftCharacter
          : activeTournamentMatch?.fighterB || rightCharacter;

      return (
        <SumoTournamentVictoryCutscene
          winnerName={winnerLabel}
          winnerSide={winnerSide}
          winnerFighter={winnerFighter}
          roundLabel={activeTournamentMatch?.roundLabel || 'Tournament'}
          isChampion={isTournamentDone}
          onComplete={() => setScreen('tournament')}
        />
      );
    }

    const fighterCards = [
      {
        side: 'left' as const,
        name: blueDisplayName,
        isWinner: leftWon,
        points: leftTeam.points || 0,
        wins: leftTeam.wins || 0,
        accentText: isPushWars ? '' : 'text-sky-400',
        accentHex: isPushWars ? pwColorPair.leftMeta.lightColor : undefined,
        borderClass: leftWon
          ? 'border-amber-400/90 bg-slate-900/95'
          : 'border-white/20 bg-slate-900/80',
      },
      {
        side: 'right' as const,
        name: redDisplayName,
        isWinner: rightWon,
        points: rightTeam.points || 0,
        wins: rightTeam.wins || 0,
        accentText: isPushWars ? '' : 'text-rose-400',
        accentHex: isPushWars ? pwColorPair.rightMeta.lightColor : undefined,
        borderClass: rightWon
          ? 'border-amber-400/90 bg-slate-900/95'
          : 'border-white/20 bg-slate-900/80',
      },
    ];

    const pushWarsEndBgStyle = isPushWars
      ? leftWon
        ? { background: `linear-gradient(135deg, ${pwColorPair.leftMeta.accent} 0%, ${pwColorPair.leftMeta.color} 45%, #0f172a 100%)` }
        : rightWon
        ? { background: `linear-gradient(135deg, ${pwColorPair.rightMeta.accent} 0%, ${pwColorPair.rightMeta.color} 45%, #0f172a 100%)` }
        : { background: `linear-gradient(90deg, ${pwColorPair.leftMeta.color} 0%, #1e293b 50%, ${pwColorPair.rightMeta.color} 100%)` }
      : undefined;

    return (
      <div
        id="game-container"
        style={pushWarsEndBgStyle}
        className={`w-full min-h-full flex-1 text-white flex flex-col items-center justify-center font-sans p-4 sm:p-6 overflow-y-auto relative ${
          isPushWars ? '' : 'bg-slate-950'
        }`}
      >

        {/* Top Navigation Controls */}
        <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-4 relative z-20">
          <div className="flex items-center gap-2">
            {isTournamentEnd ? (
              <button
                onClick={() => setScreen('tournament')}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="View Tournament Bracket"
              >
                <ArrowLeft size={18} />
                <span>Bracket</span>
              </button>
            ) : (
              <button
                onClick={() => onViewChange("home")}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Exit to Home"
              >
                <ArrowLeft size={18} />
                <span>Home</span>
              </button>
            )}
            <FullscreenButton targetId="game-container" />
            {!isTournamentEnd && (
              <button
                onClick={() => setShowModeModal(true)}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Switch Game Mode"
              >
                <Shuffle size={15} className="text-amber-400" />
                <span>Switch Mode</span>
              </button>
            )}
          </div>

          <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300 tabular-nums whitespace-nowrap">
            {isTournamentEnd && activeTournamentMatch && tournamentBracket
              ? `${activeTournamentMatch.roundLabel} · Match ${activeTournamentMatch.matchNumber}/${tournamentBracket.totalPlayableCount}`
              : `Round ${roundNumber}`}
          </div>
        </div>

        {/* Simplified Round / Tournament Match Winner Panel */}
        <div className="w-full max-w-4xl rounded-3xl bg-slate-900/90 border border-amber-400/35 shadow-[0_28px_80px_rgba(0,0,0,0.65)] p-6 sm:p-8 md:p-10 relative z-20 animate-in fade-in zoom-in-95 duration-300">
          {/* Headline */}
          <div className="text-center pb-6 border-b border-white/10">
            <div className="inline-flex items-center justify-center gap-2 text-amber-400 font-black text-xs sm:text-sm uppercase tracking-[0.2em] mb-2">
              <Trophy size={16} className="shrink-0" />
              <span>
                {isTournamentEnd
                  ? isTournamentDone
                    ? 'GRAND CHAMPION CROWNED'
                    : `${activeTournamentMatch?.roundLabel || 'TOURNAMENT'} ${isDraw ? 'TIE' : 'WINNER'}`
                  : `ROUND ${roundNumber} ${isDraw ? 'RESULT' : 'WINNER'}`}
              </span>
            </div>

            <h2
              style={
                isPushWars && !isDraw
                  ? { color: leftWon ? pwColorPair.leftMeta.lightColor : pwColorPair.rightMeta.lightColor }
                  : undefined
              }
              className={`text-4xl sm:text-5xl md:text-6xl font-black italic uppercase tracking-tight leading-none text-balance ${
                isDraw
                  ? 'text-amber-300'
                  : isPushWars
                  ? ''
                  : leftWon
                  ? 'text-sky-300'
                  : 'text-rose-400'
              }`}
            >
              {isDraw ? 'Draw Match!' : isPushWars ? `👑 ${winnerLabel} Wins the Push!` : `${winnerLabel} Wins!`}
            </h2>

            {isTournamentEnd && !isDraw && (
              <p className="text-sm sm:text-base font-bold text-slate-300 mt-2">
                {isTournamentDone
                  ? `${winnerLabel} won the entire ${tournamentBracket?.className} Tournament!`
                  : `${winnerLabel} advances to the next round!`}
              </p>
            )}
          </div>

          {/* Fighter Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-7">
            {fighterCards.map((fc) => (
              <div
                key={fc.side}
                className={`rounded-2xl border p-6 transition-colors ${fc.borderClass}`}
              >
                <div className="flex items-center justify-between gap-2 mb-5">
                  <h3
                    style={fc.accentHex ? { color: fc.accentHex } : undefined}
                    className={`text-xl sm:text-2xl font-black italic uppercase tracking-wide truncate ${fc.accentText}`}
                  >
                    {fc.name}
                  </h3>
                  {fc.isWinner && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-xs font-black uppercase tracking-wider text-amber-300 shrink-0">
                      <Trophy size={14} /> {isTournamentEnd ? 'Advances' : 'Winner'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/10 tabular-nums">
                  <div>
                    <div className="text-3xl sm:text-4xl font-black text-white leading-none">
                      {isTournamentEnd && !isPushWars
                        ? `${fc.side === 'left' ? leftHp : rightHp} HP`
                        : fc.wins}
                    </div>
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-1.5">
                      {isTournamentEnd && !isPushWars
                        ? 'Remaining HP'
                        : fc.wins === 1
                        ? 'Round Won'
                        : 'Rounds Won'}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-3xl sm:text-4xl font-black text-amber-300 leading-none">
                      {fc.points.toLocaleString()}
                    </div>
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-1.5">
                      Total Points
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* TOURNAMENT PROGRESSION vs STANDARD ROUND ACTIONS */}
          {isTournamentEnd ? (
            <div className="flex flex-col gap-5">
              {isDraw ? (
                <div className="rounded-2xl bg-amber-400/10 border border-amber-400/35 p-4 text-center">
                  <p className="text-sm font-bold text-amber-200 mb-3">
                    This match ended in a tie. Play a quick tiebreaker or choose who advances:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      onClick={() => activeTournamentMatch && handleStartTournamentMatch(activeTournamentMatch)}
                      className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-[0_4px_0_#b45309] transition-all cursor-pointer"
                    >
                      Play Tiebreaker
                    </button>
                    <button
                      onClick={() => handleRecordTournamentDecision('left')}
                      className="px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-sm transition-colors cursor-pointer"
                    >
                      Advance {blueDisplayName}
                    </button>
                    <button
                      onClick={() => handleRecordTournamentDecision('right')}
                      className="px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm transition-colors cursor-pointer"
                    >
                      Advance {redDisplayName}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Next Pair Spotlight Preview */}
                  {!isTournamentDone && nextTournamentMatch?.playerA && nextTournamentMatch?.playerB && (
                    <div className="rounded-2xl bg-slate-950/75 border border-white/15 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="text-left">
                        <div className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-300">
                          Up Next · {nextTournamentMatch.roundLabel} (Match {nextTournamentMatch.matchNumber})
                        </div>
                        <div className="text-lg sm:text-xl font-black text-white mt-0.5 flex flex-wrap items-center gap-2">
                          <span className="text-sky-300">{nextTournamentMatch.playerA.name}</span>
                          <span className="text-xs font-black text-slate-400 uppercase">vs</span>
                          <span className="text-rose-400">{nextTournamentMatch.playerB.name}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-400 mt-0.5">
                          Random Fighters: {getFighterDisplayName(nextTournamentMatch.fighterA)} vs{' '}
                          {getFighterDisplayName(nextTournamentMatch.fighterB)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {nextTournamentMatch.fighterA && (
                          <div className="w-11 h-11 rounded-xl bg-sky-500/20 border border-sky-400/50 overflow-hidden flex items-center justify-center">
                            <SumoCharacter
                              team="left"
                              character={nextTournamentMatch.fighterA}
                              size="icon"
                            />
                          </div>
                        )}
                        <span className="text-xs font-black italic text-amber-300">VS</span>
                        {nextTournamentMatch.fighterB && (
                          <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-400/50 overflow-hidden flex items-center justify-center">
                            <SumoCharacter
                              team="right"
                              character={nextTournamentMatch.fighterB}
                              size="icon"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tournament Primary & Secondary Actions */}
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {isTournamentDone ? (
                      <button
                        onClick={() => setScreen('tournament')}
                        className="px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-black text-base sm:text-lg shadow-[0_4px_0_#b45309] transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2"
                      >
                        <Trophy size={20} />
                        <span>View Champion Ceremony</span>
                      </button>
                    ) : nextTournamentMatch ? (
                      <button
                        onClick={() => handleStartTournamentMatch(nextTournamentMatch)}
                        className="px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-black text-base sm:text-lg shadow-[0_4px_0_#b45309] transition-all cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2"
                      >
                        <Play size={18} className="fill-slate-950" />
                        <span>Start Next Pair</span>
                      </button>
                    ) : null}

                    {!isTournamentDone && (
                      <button
                        onClick={() => setScreen('tournament')}
                        className="px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        View Bracket
                      </button>
                    )}

                    <button
                      onClick={handleExitTournament}
                      className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-bold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Lobby
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* Standard 2-Teams Round Actions: Continue, New Match, Lobby */
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => startGame(true)}
                className="px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-black text-base sm:text-lg shadow-[0_4px_0_#b45309] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {isPushWars
                  ? `Round ${roundNumber + 1} →`
                  : 'Continue'}
              </button>
              <button
                onClick={() => {
                  setLeftTeam((prev: any) => ({ ...prev, wins: 0 }));
                  setRightTeam((prev: any) => ({ ...prev, wins: 0 }));
                  startGame(false);
                }}
                className="px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                New Match
              </button>
              <button
                onClick={() => {
                  setLeftTeam((prev: any) => ({ ...prev, wins: 0 }));
                  setRightTeam((prev: any) => ({ ...prev, wins: 0 }));
                  setRoundNumber(1);
                  setScreen('menu');
                }}
                className="px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-bold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Lobby
              </button>
            </div>
          )}
        </div>

        {/* Game Mode Switcher Modal */}
        <GameModeModal
          isOpen={showModeModal}
          gameData={{
            id: activeGame?.id,
            name: activeGame?.title,
            topic: activeGame?.topic,
            className: activeGame?.classLevel,
            gameType: 'sumo',
            customQuestions: activeGame?.questions || DEFAULT_QUESTIONS
          }}
          onClose={() => setShowModeModal(false)}
          onSelectMode={(mode, adaptedData) => {
            onViewChange(mode as ViewState, adaptedData);
          }}
        />
      </div>
    );
  }

    const currentQText = leftTeam.q?.text || rightTeam.q?.text || DEFAULT_QUESTIONS[0].text;
    const currentQImage = leftTeam.q?.image || rightTeam.q?.image;

    return (
      <div id="game-container" className="w-full h-[100dvh] max-h-[100dvh] select-none overflow-hidden font-sans relative flex flex-col">
        <PlayingStageEnvironment
          isPushWars={isPushWars}
          battlePos={battlePos}
          winner={winner}
          winnerSide={winner === 'Blue Team' ? 'left' : winner === 'Red Team' ? 'right' : null}
          isRumbling={isRumbling}
          leftCharacter={leftCharacter}
          rightCharacter={rightCharacter}
          pushEnvContainerRef={pushEnvContainerRef}
        >
          {/* TOP FIGHTING ARENA HUD: Tekken-Inspired Dual Slanted Health Bars, Center Timer, Fighter Portraits & Utility Controls */}
          <div className="w-full flex flex-col gap-0.5 sm:gap-1.5 shrink-0 z-50 relative px-0.5 sm:px-2">
            {/* Compact Corner Controls Strip */}
            <div className="w-full flex items-center justify-between gap-1 sm:gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button 
                  onClick={() => {
                    if (tournamentBracket) {
                      setScreen('tournament');
                    } else {
                      onViewChange("home");
                    }
                  }}
                  className="p-1.5 sm:p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-slate-950/80 hover:bg-slate-900 text-white shadow-md border border-white/20 transition-all cursor-pointer hover:scale-105 active:scale-95 touch-manipulation shrink-0"
                  title={tournamentBracket ? "Back to Tournament Bracket" : "Exit to Games"}
                >
                  <ArrowLeft size={16} className="sm:w-[18px] sm:h-[18px] stroke-[2.5]" />
                </button>

                {tournamentBracket && activeTournamentMatch && (
                  <button
                    onClick={() => setShowTournamentPeek(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400/95 hover:bg-amber-300 text-slate-950 font-black text-[11px] sm:text-xs shadow-md border border-white/70 flex items-center gap-1.5 transition-all cursor-pointer truncate"
                    title="View Live Tournament Bracket"
                  >
                    <Trophy size={14} className="shrink-0" />
                    <span className="truncate">
                      {activeTournamentMatch.roundLabel} · Match {activeTournamentMatch.matchNumber}/
                      {tournamentBracket.totalPlayableCount}
                    </span>
                  </button>
                )}
              </div>

              <div className="relative flex items-center gap-1 sm:gap-1.5 bg-slate-950/80 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg shadow-md border border-white/20 text-white">
                <button
                  onClick={() => setShowCharacterModal(true)}
                  className="px-2 sm:px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] flex items-center gap-1 sm:gap-1.5 transition-all cursor-pointer touch-manipulation"
                  title="Choose Fighters"
                >
                  <Users size={14} />
                  <span className="hidden sm:inline">Fighters</span>
                </button>

                {!isPushWars && (
                  <button
                    onClick={() => {
                      setVoiceStudioFighter(rightCharacter || 'ronaldo');
                      setShowVoiceStudioModal(true);
                    }}
                    className="px-2 sm:px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white font-black text-[11px] flex items-center gap-1 transition-all cursor-pointer touch-manipulation"
                    title="Customize Fighter Voices & Shouts"
                  >
                    <Mic size={14} className="text-amber-300" />
                    <span className="hidden md:inline">Voices</span>
                  </button>
                )}

                {/* FONT SIZE SELECTOR */}
                <div className="relative">
                  <button
                    onClick={() => setShowFontSizePopup((prev) => !prev)}
                    className={`px-2 py-1 rounded-md font-black text-[11px] flex items-center gap-1 transition-all cursor-pointer ${
                      showFontSizePopup
                        ? 'bg-indigo-500 text-white'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                    title="Adjust Question & Option Font Size"
                  >
                    <Type size={14} />
                    <span className="hidden md:inline capitalize">{fontSizeScale}</span>
                  </button>

                  {showFontSizePopup && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowFontSizePopup(false)}
                      />
                      <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-2xl border-2 border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-2.5 py-1">
                          Font Size
                        </div>
                        {([
                          { id: 'small', label: 'Small', badge: 'A' },
                          { id: 'medium', label: 'Medium', badge: 'A+' },
                          { id: 'large', label: 'Large', badge: 'A++' },
                        ] as const).map((item) => {
                          const active = fontSizeScale === item.id;
                          return (
                            <button
                              key={item.id}
                              onClick={() => {
                                setFontSizeScale(item.id);
                                setShowFontSizePopup(false);
                              }}
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl font-black text-xs sm:text-sm transition-all cursor-pointer mb-1 last:mb-0 ${
                                active
                                  ? 'bg-indigo-600 text-white shadow-sm'
                                  : 'text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <span>{item.label}</span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-black ${
                                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {item.badge}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                <FullscreenButton 
                  targetId="game-container" 
                  className="!p-1.5 !rounded-md !bg-white/15 hover:!bg-white/25 !text-white !border-0 !shadow-none cursor-pointer" 
                />
                <button
                  onClick={() => setSoundMuted(!soundMuted)}
                  className="p-1.5 rounded-md hover:bg-white/15 text-white transition-all cursor-pointer"
                  title={soundMuted ? "Unmute Sound" : "Mute Sound"}
                >
                  {soundMuted ? <VolumeX size={17} className="text-rose-400" /> : <Volume2 size={17} className="text-emerald-400" />}
                </button>
                <button
                  onClick={() => setShowModeModal(true)}
                  className="p-1.5 rounded-md hover:bg-white/15 text-white transition-all cursor-pointer"
                  title="Switch Mode"
                >
                  <Shuffle size={17} />
                </button>
                <button
                  onClick={handleEndMatchEarly}
                  disabled={Boolean(winner)}
                  className="px-2 sm:px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black text-[10px] sm:text-[11px] flex items-center gap-1 sm:gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0 touch-manipulation"
                  title="End Match & View Scoreboard"
                >
                  <Trophy size={13} />
                  <span className="hidden sm:inline">End Match</span>
                  <span className="sm:hidden">End</span>
                </button>
              </div>
            </div>

            {/* PUSH WARS SKEWED TEAM HEADER PLATES (SCORE ONLY — NO HEALTH BARS, NO PERCENT, NO PUSHES) */}
            {isPushWars ? (
              <div className="w-full max-w-[1320px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5 px-1 sm:px-3 pt-0.5">
                {/* LEFT TEAM SKEWED SCORE PLATE */}
                <div className="flex items-center justify-start gap-2 sm:gap-3 min-w-0">
                  <button
                    onClick={() => setShowCharacterModal(true)}
                    style={{
                      background: `linear-gradient(135deg, ${pwColorPair.leftMeta.lightColor} 0%, ${pwColorPair.leftMeta.color} 55%, ${pwColorPair.leftMeta.accent} 100%)`,
                      boxShadow: `0 4px 14px ${pwColorPair.leftMeta.accent}70`,
                    }}
                    className="shrink-0 w-9 h-9 sm:w-14 sm:h-14 rounded-xl border-2 border-white flex items-center justify-center overflow-hidden hover:scale-105 transition-transform cursor-pointer touch-manipulation p-0.5"
                    title={`Change ${blueDisplayName} (1P) Character`}
                  >
                    <PushWarsAvatarIcon character={leftCharacter} fallbackSide="left" size={48} className="w-full h-full" />
                  </button>

                  <div className="flex flex-col items-start gap-0.5 min-w-0">
                    <div className="inline-flex items-stretch -skew-x-12 border-[2.5px] border-slate-950 shadow-[4px_4px_0_rgba(15,23,42,0.85)] overflow-hidden rounded-sm">
                      <div className="bg-slate-950 text-white px-2.5 sm:px-4 py-1 sm:py-1.5 flex items-center justify-center font-black tabular-nums text-xs sm:text-xl leading-none min-w-[44px] sm:min-w-[66px]">
                        <span className="skew-x-12">{(leftTeam.points || 0).toLocaleString()}</span>
                      </div>
                      <div
                        style={{
                          background: `linear-gradient(135deg, ${pwColorPair.leftMeta.color} 0%, ${pwColorPair.leftMeta.accent} 100%)`,
                        }}
                        className="text-white px-2.5 sm:px-5 py-1 sm:py-1.5 flex items-center gap-1.5 font-black uppercase tracking-wide text-xs sm:text-lg leading-none max-w-[130px] sm:max-w-[230px]"
                      >
                        <span className="skew-x-12 truncate drop-shadow-[0_1.5px_0_rgba(15,23,42,0.85)]">{blueDisplayName}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2.5 pl-1 text-[10px] sm:text-xs font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950/65 text-amber-300 leading-none">
                        <Trophy size={10} className="shrink-0" /> {leftTeam.wins || 0}
                      </span>
                      {scoreDeltaFlash.left && (
                        <span
                          key={scoreDeltaFlash.left.key}
                          className={`font-black animate-in fade-in slide-in-from-bottom-1 duration-150 ${
                            scoreDeltaFlash.left.val >= 0 ? 'text-yellow-200' : 'text-rose-200'
                          }`}
                        >
                          {scoreDeltaFlash.left.val >= 0 ? `+${scoreDeltaFlash.left.val}` : scoreDeltaFlash.left.val}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* CENTER COMPACT PUSH WARS ROUND & TIMER BADGE */}
                {(() => {
                  const isCountdown = timerMinutes > 0 && remainingSeconds !== null;
                  const displaySecs = isCountdown ? remainingSeconds! : elapsedSeconds;
                  const isUrgent = isCountdown && displaySecs <= 15;
                  return (
                    <div
                      className={`px-3 sm:px-5 py-1 sm:py-1.5 rounded-full border-2 border-white shadow-[0_6px_18px_rgba(15,23,42,0.35)] flex flex-col items-center justify-center min-w-[82px] sm:min-w-[120px] ${
                        isUrgent
                          ? 'bg-gradient-to-r from-[#f43f5e] to-[#db2777] text-white'
                          : 'bg-slate-950/88 text-white'
                      }`}
                      title={`Round ${roundNumber}`}
                    >
                      <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-widest text-amber-300 leading-none whitespace-nowrap">
                        ROUND {roundNumber}
                      </span>
                      <span className="font-black tabular-nums text-sm sm:text-xl leading-tight tracking-tight">
                        {formatTimer(displaySecs)}
                      </span>
                    </div>
                  );
                })()}

                {/* RIGHT TEAM SKEWED SCORE PLATE */}
                <div className="flex items-center justify-end gap-2 sm:gap-3 min-w-0">
                  <div className="flex flex-col items-end gap-0.5 min-w-0">
                    <div className="inline-flex items-stretch skew-x-12 border-[2.5px] border-slate-950 shadow-[-4px_4px_0_rgba(15,23,42,0.85)] overflow-hidden rounded-sm">
                      <div
                        style={{
                          background: `linear-gradient(135deg, ${pwColorPair.rightMeta.color} 0%, ${pwColorPair.rightMeta.accent} 100%)`,
                        }}
                        className="text-white px-2.5 sm:px-5 py-1 sm:py-1.5 flex items-center gap-1.5 font-black uppercase tracking-wide text-xs sm:text-lg leading-none max-w-[130px] sm:max-w-[230px]"
                      >
                        <span className="-skew-x-12 truncate drop-shadow-[0_1.5px_0_rgba(15,23,42,0.85)]">{redDisplayName}</span>
                      </div>
                      <div className="bg-slate-950 text-white px-2.5 sm:px-4 py-1 sm:py-1.5 flex items-center justify-center font-black tabular-nums text-xs sm:text-xl leading-none min-w-[44px] sm:min-w-[66px]">
                        <span className="-skew-x-12">{(rightTeam.points || 0).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2.5 pr-1 text-[10px] sm:text-xs font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                      {scoreDeltaFlash.right && (
                        <span
                          key={scoreDeltaFlash.right.key}
                          className={`font-black animate-in fade-in slide-in-from-bottom-1 duration-150 ${
                            scoreDeltaFlash.right.val >= 0 ? 'text-yellow-200' : 'text-rose-200'
                          }`}
                        >
                          {scoreDeltaFlash.right.val >= 0 ? `+${scoreDeltaFlash.right.val}` : scoreDeltaFlash.right.val}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950/65 text-amber-300 leading-none">
                        <Trophy size={10} className="shrink-0" /> {rightTeam.wins || 0}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowCharacterModal(true)}
                    style={{
                      background: `linear-gradient(135deg, ${pwColorPair.rightMeta.lightColor} 0%, ${pwColorPair.rightMeta.color} 55%, ${pwColorPair.rightMeta.accent} 100%)`,
                      boxShadow: `0 4px 14px ${pwColorPair.rightMeta.accent}70`,
                    }}
                    className="shrink-0 w-9 h-9 sm:w-14 sm:h-14 rounded-xl border-2 border-white flex items-center justify-center overflow-hidden hover:scale-105 transition-transform cursor-pointer touch-manipulation p-0.5"
                    title={`Change ${redDisplayName} (2P) Character`}
                  >
                    <PushWarsAvatarIcon character={rightCharacter} fallbackSide="right" size={48} className="w-full h-full" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="w-full max-w-[1320px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-1 sm:gap-4 px-0.5 sm:px-2">
                {/* LEFT FIGHTER (1P BLUE TEAM) HEALTH BAR */}
                <div className="flex items-center gap-1 sm:gap-3 min-w-0">
                  <button
                    onClick={() => setShowCharacterModal(true)}
                    className="shrink-0 w-8 h-8 sm:w-14 sm:h-14 rounded-md sm:rounded-lg bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#0f172a] border-2 border-[#38bdf8] shadow-[0_0_12px_rgba(37,99,235,0.75)] flex items-center justify-center overflow-hidden hover:scale-105 transition-transform cursor-pointer touch-manipulation"
                    title="Change Blue Team (1P) Fighter"
                  >
                    <SumoCharacter team="left" character={leftCharacter} size="icon" />
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col gap-0.5 sm:gap-1">
                    {/* Blue Team Name, HP & Wins Badge */}
                    <div className="flex items-center justify-between gap-1 sm:gap-2 px-0.5 sm:px-1">
                      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                        <span className="font-black italic text-xs sm:text-lg md:text-xl text-sky-100 uppercase tracking-tight sm:tracking-wider truncate drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)]">
                          {blueDisplayName}
                        </span>
                        <span className="text-[9px] sm:text-xs font-black tabular-nums px-1 sm:px-1.5 py-0.5 rounded bg-[#0f172a]/90 text-sky-300 border border-[#38bdf8]/60 shrink-0 leading-none">
                          {leftHp}<span className="hidden sm:inline"> HP</span>
                        </span>
                        {hpPenaltyFlash.left && (
                          <span
                            key={hpPenaltyFlash.left.key}
                            className="text-[10px] sm:text-sm font-black tabular-nums px-1 sm:px-1.5 py-0.5 rounded bg-rose-600 text-white border border-amber-300 shadow-md animate-bounce shrink-0"
                          >
                            {hpPenaltyFlash.left.val}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-[#0f172a]/90 border border-amber-400/70 text-[9px] sm:text-xs font-black uppercase tracking-wider text-amber-300 tabular-nums shadow-sm leading-none">
                          <Trophy size={10} className="sm:w-3 sm:h-3 text-amber-400 shrink-0" />
                          <span><span className="hidden sm:inline">WINS: </span>{leftTeam.wins || 0}</span>
                        </span>
                      </div>
                    </div>

                    {/* Blue Team Slanted Health Bar Track */}
                    <div className="relative h-4 sm:h-6 md:h-7 w-full bg-slate-950/90 border-2 border-[#38bdf8] -skew-x-12 overflow-hidden shadow-[0_4px_14px_rgba(37,99,235,0.45)]">
                      <div
                        className="absolute inset-y-0 right-0 bg-gradient-to-l from-amber-400 via-yellow-400 to-orange-500 transition-all duration-700 ease-out"
                        style={{ width: `${Math.max(0, Math.min(100, leftHp))}%` }}
                      />
                      <div
                        className={`absolute inset-y-0 right-0 transition-all duration-200 ease-out ${
                          leftHp <= 30
                            ? 'bg-gradient-to-l from-sky-400 via-blue-500 to-indigo-600 animate-pulse'
                            : 'bg-gradient-to-l from-[#38bdf8] via-[#2563eb] to-[#1d4ed8]'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, leftHp))}%` }}
                      />
                      <div className="absolute inset-x-0 top-0 h-1.5 bg-white/30 pointer-events-none" />
                    </div>

                    {/* Clean Live Score & Wins Strip */}
                    <div className="flex items-center justify-between gap-1 sm:gap-2 px-0.5 sm:px-1 text-[10px] sm:text-sm font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <span className="text-sky-300">{(leftTeam.points || 0).toLocaleString()} PTS</span>
                        {scoreDeltaFlash.left && (
                          <span
                            key={scoreDeltaFlash.left.key}
                            className={`font-black animate-in fade-in slide-in-from-bottom-1 duration-150 ${
                              scoreDeltaFlash.left.val >= 0 ? 'text-emerald-300' : 'text-rose-400'
                            }`}
                          >
                            {scoreDeltaFlash.left.val >= 0 ? `+${scoreDeltaFlash.left.val}` : scoreDeltaFlash.left.val}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* CENTER BOLD ARCADE ROUND & TIMER */}
                {(() => {
                  const isCountdown = timerMinutes > 0 && remainingSeconds !== null;
                  const displaySecs = isCountdown ? remainingSeconds! : elapsedSeconds;
                  const isUrgent = isCountdown && displaySecs <= 15;
                  return (
                    <div
                      className={`px-1.5 sm:px-4 py-0.5 sm:py-1.5 rounded-lg sm:rounded-xl border-2 shadow-xl flex flex-col items-center justify-center min-w-[56px] sm:min-w-[96px] ${
                        isUrgent
                          ? 'bg-red-600 text-white border-amber-300'
                          : 'bg-slate-950/90 text-white border-amber-400'
                      }`}
                      title="Current Round & Match Timer"
                    >
                      <span className="text-[7px] sm:text-[10px] font-black uppercase tracking-wider sm:tracking-widest text-amber-300 leading-none">
                        R{roundNumber}
                      </span>
                      <span className="font-black tabular-nums text-sm sm:text-xl md:text-2xl leading-tight tracking-tight">
                        {formatTimer(displaySecs)}
                      </span>
                    </div>
                  );
                })()}

                {/* RIGHT FIGHTER (2P RED TEAM) HEALTH BAR */}
                <div className="flex items-center gap-1 sm:gap-3 min-w-0">
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5 sm:gap-1">
                    <div className="flex items-center justify-between gap-1 sm:gap-2 px-0.5 sm:px-1">
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="inline-flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-[#0f172a]/90 border border-amber-400/70 text-[9px] sm:text-xs font-black uppercase tracking-wider text-amber-300 tabular-nums shadow-sm leading-none">
                          <Trophy size={10} className="sm:w-3 sm:h-3 text-amber-400 shrink-0" />
                          <span><span className="hidden sm:inline">WINS: </span>{rightTeam.wins || 0}</span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2 min-w-0">
                        {hpPenaltyFlash.right && (
                          <span
                            key={hpPenaltyFlash.right.key}
                            className="text-[10px] sm:text-sm font-black tabular-nums px-1 sm:px-1.5 py-0.5 rounded bg-rose-600 text-white border border-amber-300 shadow-md animate-bounce shrink-0"
                          >
                            {hpPenaltyFlash.right.val}
                          </span>
                        )}
                        <span className="text-[9px] sm:text-xs font-black tabular-nums px-1 sm:px-1.5 py-0.5 rounded bg-[#0f172a]/90 text-rose-300 border border-[#ef4444]/60 shrink-0 leading-none">
                          {rightHp}<span className="hidden sm:inline"> HP</span>
                        </span>
                        <span className="font-black italic text-xs sm:text-lg md:text-xl uppercase tracking-tight sm:tracking-wider truncate drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] text-rose-100">
                          {redDisplayName}
                        </span>
                      </div>
                    </div>

                    {/* Red Team Slanted Health Bar Track */}
                    <div className="relative h-4 sm:h-6 md:h-7 w-full bg-slate-950/90 border-2 skew-x-12 overflow-hidden border-[#ef4444] shadow-[0_4px_14px_rgba(239,68,68,0.45)]">
                      <div
                        className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-500 transition-all duration-700 ease-out"
                        style={{ width: `${Math.max(0, Math.min(100, rightHp))}%` }}
                      />
                      <div
                        className={`absolute inset-y-0 left-0 transition-all duration-200 ease-out ${
                          rightHp <= 30
                            ? 'bg-gradient-to-r from-rose-500 via-red-600 to-orange-600 animate-pulse'
                            : 'bg-gradient-to-r from-[#fb7185] via-[#ef4444] to-[#dc2626]'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, rightHp))}%` }}
                      />
                      <div className="absolute inset-x-0 top-0 h-1.5 bg-white/30 pointer-events-none" />
                    </div>

                    <div className="flex items-center justify-end gap-1 sm:gap-2 px-0.5 sm:px-1 text-[10px] sm:text-sm font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        {scoreDeltaFlash.right && (
                          <span
                            key={scoreDeltaFlash.right.key}
                            className={`font-black animate-in fade-in slide-in-from-bottom-1 duration-150 ${
                              scoreDeltaFlash.right.val >= 0 ? 'text-emerald-300' : 'text-rose-400'
                            }`}
                          >
                            {scoreDeltaFlash.right.val >= 0 ? `+${scoreDeltaFlash.right.val}` : scoreDeltaFlash.right.val}
                          </span>
                        )}
                        <span className="text-rose-300">{(rightTeam.points || 0).toLocaleString()} PTS</span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setShowCharacterModal(true)}
                    className="shrink-0 w-8 h-8 sm:w-14 sm:h-14 rounded-md sm:rounded-lg border-2 flex items-center justify-center overflow-hidden hover:scale-105 transition-transform cursor-pointer touch-manipulation bg-gradient-to-br from-[#ef4444] via-[#dc2626] to-[#0f172a] border-[#fb7185] shadow-[0_0_12px_rgba(239,68,68,0.75)]"
                    title="Change Red Team (2P) Fighter"
                  >
                    <SumoCharacter team="right" character={rightCharacter} size="icon" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3D ARENA STAGE: PUSH WARS SPLIT-COLOR TERRITORY OR HAMSTER COMBAT DOHYO */}
          <div className={`flex-1 w-full ${isPushWars ? '' : 'max-w-[1440px] mx-auto'} flex items-center justify-center -mt-2 -mb-1 relative min-h-0 overflow-visible`}>
            {isPushWars ? (
              <PushWarsArena3D
                pushPos={battlePos}
                winner={winner}
                winnerSide={winner === 'Blue Team' ? 'left' : winner === 'Red Team' ? 'right' : null}
                leftPushing={leftTeam.pushing}
                rightPushing={rightTeam.pushing}
                leftStunned={leftTeam.stunned}
                rightStunned={rightTeam.stunned}
                leftFrozen={leftTeam.frozen}
                rightFrozen={rightTeam.frozen}
                leftCharacter={leftCharacter}
                rightCharacter={rightCharacter}
                leftName={blueDisplayName}
                rightName={redDisplayName}
                leftStreak={leftTeam.streak || 0}
                rightStreak={rightTeam.streak || 0}
                pushEvent={pushEvent}
                powerCallout={powerCallout}
                envContainerRef={pushEnvContainerRef}
              />
            ) : (
              <CircularSumoArena
                battlePos={battlePos}
                winner={winner}
                isRumbling={isRumbling}
                leftPushing={leftTeam.pushing}
                rightPushing={rightTeam.pushing}
                leftStunned={leftTeam.stunned}
                rightStunned={rightTeam.stunned}
                leftFrozen={leftTeam.frozen}
                rightFrozen={rightTeam.frozen}
                leftCharacter={leftCharacter}
                rightCharacter={rightCharacter}
                leftName={blueDisplayName}
                rightName={redDisplayName}
                leftStreak={leftTeam.streak || 0}
                rightStreak={rightTeam.streak || 0}
                leftHp={leftHp}
                rightHp={rightHp}
                leftPoints={leftTeam.points || 0}
                rightPoints={rightTeam.points || 0}
                finishReason={finishReason}
                attackEvent={attackEvent}
                useExplicitAttacks={true}
                leftShield={Boolean(leftTeam.shield)}
                rightShield={Boolean(rightTeam.shield)}
                leftRage={leftTeam.rage || 0}
                rightRage={rightTeam.rage || 0}
                leftRageActive={Boolean((leftTeam.rage || 0) >= 100 || (leftHp > 0 && leftHp <= 25) || (leftTeam.streak || 0) >= 3)}
                rightRageActive={Boolean((rightTeam.rage || 0) >= 100 || (rightHp > 0 && rightHp <= 25) || (rightTeam.streak || 0) >= 3)}
                roundWinnerSide={roundWinnerSide}
                currentRound={(leftTeam.wins || 0) + (rightTeam.wins || 0) + (roundWinnerSide ? 0 : 1)}
                powerCallout={powerCallout}
              />
            )}

            {/* Big Floating -10 HP Popup Directly Above Each Character (Hamster Combat only; Push Wars shows clean comic bubble on character) */}
            {!isPushWars && teamPenaltyNotice.left && !winner && (
              <div
                key={`arena-hp-left-${teamPenaltyNotice.left.key}`}
                className="absolute top-[6%] sm:top-[8%] left-[12%] sm:left-[22%] -translate-x-1/2 z-50 pointer-events-none animate-in fade-in zoom-in-75 slide-in-from-bottom-4 duration-150"
              >
                <div
                  className="font-black italic uppercase tracking-tight leading-none text-4xl sm:text-6xl md:text-7xl tabular-nums text-rose-500 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]"
                  style={{ WebkitTextStroke: '3px #ffffff' }}
                >
                  -{teamPenaltyNotice.left.hpLost} HP
                </div>
              </div>
            )}
            {!isPushWars && teamPenaltyNotice.right && !winner && (
              <div
                key={`arena-hp-right-${teamPenaltyNotice.right.key}`}
                className="absolute top-[6%] sm:top-[8%] right-[12%] sm:right-[22%] translate-x-1/2 z-50 pointer-events-none animate-in fade-in zoom-in-75 slide-in-from-bottom-4 duration-150"
              >
                <div
                  className="font-black italic uppercase tracking-tight leading-none text-4xl sm:text-6xl md:text-7xl tabular-nums text-rose-500 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]"
                  style={{ WebkitTextStroke: '3px #ffffff' }}
                >
                  -{teamPenaltyNotice.right.hpLost} HP
                </div>
              </div>
            )}

            {/* Tekken-Style Round Start / FIGHT! Announcement Overlay */}
            {roundBanner && !winner && (
              <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in-75 duration-150">
                <div
                  className={`font-black italic uppercase tracking-tight leading-none text-center px-4 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)] ${
                    roundBanner === 'FIGHT!' || roundBanner === 'PUSH!'
                      ? 'text-6xl sm:text-8xl text-amber-300'
                      : 'text-4xl sm:text-6xl text-white'
                  }`}
                  style={{
                    WebkitTextStroke:
                      roundBanner === 'FIGHT!' || roundBanner === 'PUSH!'
                        ? '3.5px #991b1b'
                        : '3px #0f172a',
                  }}
                >
                  {roundBanner}
                </div>
              </div>
            )}
          </div>

          {isFlashcardWordCombat && flashcardWordItems.length > 0 ? (
            /* 1-WORD FLASHCARD DRAG & DROP COMBAT AREA (TABLET / SMART BOARD) */
            <div className="w-full max-w-[1440px] mx-auto shrink-0 z-30 pb-1">
              <FlashcardWordCombatArena
                currentItem={flashcardWordItems[flashcardWordIdx % flashcardWordItems.length]}
                wordIndex={flashcardWordIdx % flashcardWordItems.length}
                wordSequenceKey={flashcardWordIdx}
                totalWords={flashcardWordItems.length}
                leftTeamName={blueDisplayName}
                rightTeamName={redDisplayName}
                disabled={Boolean(winner) || Boolean(roundWinnerSide)}
                onCorrectLetter={handleFlashcardCorrectLetter}
                onCompleteWord={handleFlashcardCompleteWord}
                onWrongLetter={handleFlashcardWrongLetter}
              />
            </div>
          ) : (
            <>
              {/* DEDICATED NON-OVERLAPPING QUESTION ROW (ABOVE ANSWER CONTAINERS) */}
              {questionMode === 'single' && (
                <div className="w-full max-w-5xl mx-auto my-0.5 sm:my-1.5 px-0.5 sm:px-4 text-center z-30 shrink-0 pointer-events-none">
                  {nextQuestionCountdown.single > 0 && !winner ? (
                    <div className="bg-slate-950/92 rounded-xl sm:rounded-3xl py-2 sm:py-3 px-4 sm:px-8 shadow-2xl border-2 border-amber-400 flex flex-col items-center justify-center gap-1.5 sm:gap-2 animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center justify-center gap-2.5 sm:gap-3">
                        <Clock size={22} className="sm:w-[26px] sm:h-[26px] text-amber-400 animate-spin" style={{ animationDuration: '3s' }} />
                        <span
                          key={nextQuestionCountdown.single}
                          className="inline-flex items-center justify-center w-10 h-10 sm:w-14 sm:h-14 rounded-xl bg-amber-400 text-slate-950 font-black text-2xl sm:text-4xl tabular-nums shadow-[0_3px_0_#b45309] animate-in zoom-in-75 duration-150"
                        >
                          {nextQuestionCountdown.single}
                        </span>
                      </div>
                      <div className="w-40 sm:w-64 h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-1000 ease-linear"
                          style={{ width: `${(nextQuestionCountdown.single / NEXT_QUESTION_DELAY_SEC) * 100}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white/95 rounded-xl sm:rounded-3xl py-1.5 sm:py-2.5 md:py-3 px-3 sm:px-8 shadow-xl border-2 border-amber-900/15 flex flex-row items-center justify-center gap-2.5 sm:gap-4">
                      {(() => {
                        const parsedQ = parseOptionContent(currentQText);
                        const qImg = currentQImage || parsedQ.imageUrl;
                        const qText = currentQImage ? currentQText : (parsedQ.text || currentQText);
                        return (
                          <>
                            {qImg && (
                              <img
                                src={qImg}
                                alt="Question"
                                referrerPolicy="no-referrer"
                                className="shrink-0 max-h-12 sm:max-h-20 md:max-h-24 w-auto object-contain rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:p-1 shadow-sm"
                              />
                            )}
                            {qText && (
                              <div className={`${getQuestionFontSize(qText, false)} font-black text-[#0f172a] leading-snug tracking-tight drop-shadow-xs break-words min-w-0 ${qImg ? 'text-left' : 'text-center'}`}>
                                {renderQuestionText(qText)}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* BOTTOM ANSWER AREA (TWO HORIZONTAL CONTAINERS SIDE BY SIDE) */}
              <div className="w-full flex flex-col md:flex-row gap-1.5 sm:gap-3 md:gap-4 shrink-0 z-30 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
                {/* LEFT TEAM ANSWER CONTAINER */}
                <div
                  style={
                    isPushWars
                      ? {
                          backgroundColor: pwColorPair.leftMeta.accent,
                          borderBottomColor: 'rgba(15,23,42,0.45)',
                        }
                      : undefined
                  }
                  className={`relative flex-1 ${
                    isPushWars ? '' : 'bg-[#0055fe] border-[#0038b3]'
                  } rounded-xl sm:rounded-3xl md:rounded-[2rem] p-1.5 sm:p-3 md:p-4 shadow-2xl border-b-4 md:border-b-6 flex flex-col justify-between transition-all ${
                    teamPenaltyNotice.left ? 'ring-4 ring-rose-500' : ''
                  }`}
                >
                  {/* Split Mode: Blue Question (or 3s Countdown) displayed directly on Blue side */}
                  {questionMode === 'split' && (
                    nextQuestionCountdown.left > 0 && !winner ? (
                      <div className="bg-slate-950/95 rounded-xl sm:rounded-2xl md:rounded-3xl p-2 sm:p-3 mb-1.5 sm:mb-2.5 shadow-lg border-2 border-amber-400 text-center flex items-center justify-center gap-2.5 min-h-[48px] sm:min-h-[72px]">
                        <Clock size={22} className="text-amber-400 shrink-0 animate-spin" style={{ animationDuration: '3s' }} />
                        <span className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-amber-400 text-slate-950 font-black text-xl sm:text-3xl tabular-nums">
                          {nextQuestionCountdown.left}
                        </span>
                      </div>
                    ) : (
                      <div className="bg-white rounded-xl sm:rounded-2xl md:rounded-3xl p-2 sm:p-3 mb-1.5 sm:mb-2.5 shadow-lg border-2 border-blue-400/40 flex flex-row items-center justify-center min-h-[48px] sm:min-h-[72px] gap-2 sm:gap-3">
                        {(() => {
                          const parsedQ = parseOptionContent(leftTeam.q?.text || "");
                          const qImg = leftTeam.q?.image || parsedQ.imageUrl;
                          const qText = leftTeam.q?.image ? leftTeam.q?.text || "" : (parsedQ.text || leftTeam.q?.text || "");
                          return (
                            <>
                              {qImg && (
                                <img
                                  src={qImg}
                                  alt="Question"
                                  referrerPolicy="no-referrer"
                                  className="shrink-0 max-h-11 sm:max-h-16 md:max-h-20 w-auto object-contain rounded-lg border border-slate-200 bg-slate-50 p-1 shadow-sm"
                                />
                              )}
                              {qText && (
                                <div className={`${getQuestionFontSize(qText, true)} font-black text-[#0f172a] leading-snug px-1.5 break-words min-w-0 ${qImg ? 'text-left' : 'text-center'}`}>
                                  {renderQuestionText(qText)}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    )
                  )}

                  {(() => {
                    const leftCountdownActive =
                      (questionMode === 'single' ? nextQuestionCountdown.single : nextQuestionCountdown.left) > 0 && !winner;
                    return (
                      <div className={`grid gap-1.5 sm:gap-2.5 md:gap-3.5 ${
                        (leftTeam.q?.options?.length || 4) === 2 
                          ? 'grid-cols-2' 
                          : (leftTeam.q?.options?.length || 4) === 3 
                            ? 'grid-cols-3' 
                            : 'grid-cols-2 sm:grid-cols-4'
                      }`}>
                        {(() => {
                          const blueKeys = getBlueKeyHints(leftTeam.q?.options?.length || 4);
                          return leftTeam.q?.options.map((opt: string, idx: number) => {
                            const isKeyActive = activeKeys.left === idx;
                            const keyLabel = blueKeys[idx] || '';
                            return (
                              <button
                                key={idx}
                                type="button"
                                tabIndex={-1}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  if (leftCountdownActive || winner) return;
                                  e.currentTarget.blur();
                                  flashTeamActiveKey('left', idx);
                                  handleAnswer('left', idx);
                                }}
                                disabled={Boolean(winner) || leftCountdownActive}
                                aria-disabled={Boolean(winner) || leftCountdownActive}
                                className={`relative rounded-xl sm:rounded-2xl md:rounded-3xl py-2 sm:pt-7 sm:pb-2 px-1.5 sm:px-2 md:px-2.5 flex flex-col items-center justify-center min-h-[48px] sm:min-h-[72px] md:min-h-[86px] lg:min-h-[98px] shadow-[0_3px_0_#cbd5e1] sm:shadow-[0_5px_0_#cbd5e1] md:shadow-[0_6px_0_#94a3b8] transition-all touch-manipulation ${
                                  leftCountdownActive
                                    ? 'bg-slate-100/90 opacity-65 cursor-not-allowed pointer-events-none'
                                    : 'bg-white hover:bg-blue-50 active:translate-y-1 active:shadow-[0_2px_0_#94a3b8] cursor-pointer'
                                } ${
                                  !leftCountdownActive && isKeyActive ? 'translate-y-1.5 shadow-[0_2px_0_#94a3b8] bg-blue-100 ring-4 ring-white' : ''
                                } ${leftTeam.stunned || leftTeam.frozen || winner ? 'opacity-45' : ''}`}
                              >
                                {keyLabel && (
                                  <span
                                    style={
                                      isPushWars
                                        ? {
                                            backgroundColor: pwColorPair.leftMeta.accent,
                                            borderBottomColor: 'rgba(15,23,42,0.45)',
                                          }
                                        : undefined
                                    }
                                    className={`hidden sm:flex absolute top-1.5 left-1.5 sm:top-2 sm:left-2 min-w-[22px] sm:min-w-[26px] h-5 sm:h-6 px-1.5 rounded-md sm:rounded-lg text-white font-black text-[11px] sm:text-xs md:text-sm border-b-2 shadow-sm items-center justify-center leading-none ${
                                      isPushWars ? '' : 'bg-[#0055fe] border-[#0038b3]'
                                    }`}
                                  >
                                    {keyLabel}
                                  </span>
                                )}
                                <div className="flex-1 w-full flex flex-col items-center justify-center px-1 overflow-hidden gap-1">
                                  {leftCountdownActive ? (
                                    <span className="inline-flex items-center gap-1.5 text-lg sm:text-2xl font-black tabular-nums text-slate-400">
                                      <Lock size={15} className="shrink-0 text-slate-400" />
                                      <span>{questionMode === 'single' ? nextQuestionCountdown.single : nextQuestionCountdown.left}</span>
                                    </span>
                                  ) : (
                                    (() => {
                                      const parsedOpt = parseOptionContent(typeof opt === 'string' ? opt : '');
                                      const cleanText = (parsedOpt.text || '').replace(/^[A-Da-d][.)]\s+/, '');
                                      return (
                                        <>
                                          {parsedOpt.imageUrl && (
                                            <img
                                              src={parsedOpt.imageUrl}
                                              alt={cleanText || `Option ${idx + 1}`}
                                              className="max-h-10 sm:max-h-14 w-auto object-contain rounded-lg"
                                            />
                                          )}
                                          {cleanText && (
                                            <span className={`${getOptionFontSize(cleanText, leftTeam.q?.options?.length || 4)} font-black text-[#0f172a] text-center leading-tight break-words whitespace-normal line-clamp-2`}>
                                              {cleanText}
                                            </span>
                                          )}
                                        </>
                                      );
                                    })()
                                  )}
                                </div>
                              </button>
                            );
                          });
                        })()}
                      </div>
                    );
                  })()}
                </div>

                {/* RIGHT TEAM ANSWER CONTAINER */}
                <div
                  style={
                    isPushWars
                      ? {
                          backgroundColor: pwColorPair.rightMeta.accent,
                          borderBottomColor: 'rgba(15,23,42,0.45)',
                        }
                      : undefined
                  }
                  className={`relative flex-1 rounded-xl sm:rounded-3xl md:rounded-[2rem] p-1.5 sm:p-3 md:p-4 shadow-2xl border-b-4 md:border-b-6 flex flex-col justify-between transition-all ${
                    isPushWars
                      ? ''
                      : 'bg-[#cc0000] border-[#990000]'
                  } ${teamPenaltyNotice.right ? 'ring-4 ring-amber-300' : ''}`}
                >
                  {/* Split Mode: Red Question (or 3s Countdown) displayed directly on Red side */}
                  {questionMode === 'split' && (
                    nextQuestionCountdown.right > 0 && !winner ? (
                      <div className="bg-slate-950/95 rounded-xl sm:rounded-2xl md:rounded-3xl p-2 sm:p-3 mb-1.5 sm:mb-2.5 shadow-lg border-2 border-amber-400 text-center flex items-center justify-center gap-2.5 min-h-[48px] sm:min-h-[72px]">
                        <Clock size={22} className="text-amber-400 shrink-0 animate-spin" style={{ animationDuration: '3s' }} />
                        <span className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-amber-400 text-slate-950 font-black text-xl sm:text-3xl tabular-nums">
                          {nextQuestionCountdown.right}
                        </span>
                      </div>
                    ) : (
                      <div className="bg-white rounded-xl sm:rounded-2xl md:rounded-3xl p-2 sm:p-3 mb-1.5 sm:mb-2.5 shadow-lg border-2 border-red-400/40 flex flex-row items-center justify-center min-h-[48px] sm:min-h-[72px] gap-2 sm:gap-3">
                        {(() => {
                          const parsedQ = parseOptionContent(rightTeam.q?.text || "");
                          const qImg = rightTeam.q?.image || parsedQ.imageUrl;
                          const qText = rightTeam.q?.image ? rightTeam.q?.text || "" : (parsedQ.text || rightTeam.q?.text || "");
                          return (
                            <>
                              {qImg && (
                                <img
                                  src={qImg}
                                  alt="Question"
                                  referrerPolicy="no-referrer"
                                  className="shrink-0 max-h-11 sm:max-h-16 md:max-h-20 w-auto object-contain rounded-lg border border-slate-200 bg-slate-50 p-1 shadow-sm"
                                />
                              )}
                              {qText && (
                                <div className={`${getQuestionFontSize(qText, true)} font-black text-[#0f172a] leading-snug px-1.5 break-words min-w-0 ${qImg ? 'text-left' : 'text-center'}`}>
                                  {renderQuestionText(qText)}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    )
                  )}

                  {(() => {
                    const rightCountdownActive =
                      (questionMode === 'single' ? nextQuestionCountdown.single : nextQuestionCountdown.right) > 0 && !winner;
                    return (
                      <div className={`grid gap-1.5 sm:gap-2.5 md:gap-3.5 ${
                        (rightTeam.q?.options?.length || 4) === 2 
                          ? 'grid-cols-2' 
                          : (rightTeam.q?.options?.length || 4) === 3 
                            ? 'grid-cols-3' 
                            : 'grid-cols-2 sm:grid-cols-4'
                      }`}>
                        {(() => {
                          const redKeys = getRedKeyHints(rightTeam.q?.options?.length || 4);
                          return rightTeam.q?.options.map((opt: string, idx: number) => {
                            const isKeyActive = activeKeys.right === idx;
                            const keyLabel = redKeys[idx] || '';
                            return (
                              <button
                                key={idx}
                                type="button"
                                tabIndex={-1}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  if (rightCountdownActive || winner) return;
                                  e.currentTarget.blur();
                                  flashTeamActiveKey('right', idx);
                                  handleAnswer('right', idx);
                                }}
                                disabled={Boolean(winner) || rightCountdownActive}
                                aria-disabled={Boolean(winner) || rightCountdownActive}
                                className={`relative rounded-xl sm:rounded-2xl md:rounded-3xl py-2 sm:pt-7 sm:pb-2 px-1.5 sm:px-2 md:px-2.5 flex flex-col items-center justify-center min-h-[48px] sm:min-h-[72px] md:min-h-[86px] lg:min-h-[98px] shadow-[0_3px_0_#cbd5e1] sm:shadow-[0_5px_0_#cbd5e1] md:shadow-[0_6px_0_#94a3b8] transition-all touch-manipulation ${
                                  rightCountdownActive
                                    ? 'bg-slate-100/90 opacity-65 cursor-not-allowed pointer-events-none'
                                    : 'bg-white hover:bg-red-50 active:translate-y-1 active:shadow-[0_2px_0_#94a3b8] cursor-pointer'
                                } ${
                                  !rightCountdownActive && isKeyActive ? 'translate-y-1.5 shadow-[0_2px_0_#94a3b8] bg-red-100 ring-4 ring-white' : ''
                                } ${rightTeam.stunned || rightTeam.frozen || winner ? 'opacity-45' : ''}`}
                              >
                                {keyLabel && (
                                  <span
                                    style={
                                      isPushWars
                                        ? {
                                            backgroundColor: pwColorPair.rightMeta.accent,
                                            borderBottomColor: 'rgba(15,23,42,0.45)',
                                          }
                                        : undefined
                                    }
                                    className={`hidden sm:flex absolute top-1.5 left-1.5 sm:top-2 sm:left-2 min-w-[22px] sm:min-w-[26px] h-5 sm:h-6 px-1.5 rounded-md sm:rounded-lg text-white font-black text-[11px] sm:text-xs md:text-sm border-b-2 shadow-sm items-center justify-center leading-none ${
                                      isPushWars
                                        ? ''
                                        : 'bg-[#cc0000] border-[#990000]'
                                    }`}
                                  >
                                    {keyLabel}
                                  </span>
                                )}
                                <div className="flex-1 w-full flex flex-col items-center justify-center px-1 overflow-hidden gap-1">
                                  {rightCountdownActive ? (
                                    <span className="inline-flex items-center gap-1.5 text-lg sm:text-2xl font-black tabular-nums text-slate-400">
                                      <Lock size={15} className="shrink-0 text-slate-400" />
                                      <span>{questionMode === 'single' ? nextQuestionCountdown.single : nextQuestionCountdown.right}</span>
                                    </span>
                                  ) : (
                                    (() => {
                                      const parsedOpt = parseOptionContent(typeof opt === 'string' ? opt : '');
                                      const cleanText = (parsedOpt.text || '').replace(/^[A-Da-d][.)]\s+/, '');
                                      return (
                                        <>
                                          {parsedOpt.imageUrl && (
                                            <img
                                              src={parsedOpt.imageUrl}
                                              alt={cleanText || `Option ${idx + 1}`}
                                              className="max-h-10 sm:max-h-14 w-auto object-contain rounded-lg"
                                            />
                                          )}
                                          {cleanText && (
                                            <span className={`${getOptionFontSize(cleanText, rightTeam.q?.options?.length || 4)} font-black text-[#0f172a] text-center leading-tight break-words whitespace-normal line-clamp-2`}>
                                              {cleanText}
                                            </span>
                                          )}
                                        </>
                                      );
                                    })()
                                  )}
                                </div>
                              </button>
                            );
                          });
                        })()}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </>
          )}
        </PlayingStageEnvironment>

        {/* Character Picker Modal: 12 Colorful 2D Champions for Push Wars, Full 3D Roster for Hamster Combat */}
        {isPushWars ? (
          showCharacterModal && (
            <div className="fixed inset-0 z-[120] bg-slate-950/75 flex items-center justify-center p-3 sm:p-4">
              <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-3xl border-4 border-slate-900 shadow-2xl overflow-hidden flex flex-col">
                <div className="bg-gradient-to-r from-[#38bdf8] via-[#a855f7] to-[#f472b6] px-6 py-4 flex items-center justify-between text-white shrink-0">
                  <div>
                    <h3 className="text-xl font-black uppercase tracking-tight">Push Wars Champions</h3>
                    <p className="text-xs font-bold text-white/90">Pick any of the 12 colorful characters and rename both teams</p>
                  </div>
                  <button
                    onClick={() => setShowCharacterModal(false)}
                    className="w-9 h-9 rounded-full bg-slate-950/35 hover:bg-slate-950/55 flex items-center justify-center cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto">
                  {/* Left Side Team */}
                  <div className="rounded-2xl border-2 border-sky-300 bg-sky-50/70 p-3.5 sm:p-4 flex flex-col gap-3">
                    <div className="text-xs font-black uppercase tracking-wider text-sky-800">
                      Left Side Team
                    </div>
                    <input
                      type="text"
                      value={playerNames[0] ?? 'Blue Team'}
                      onChange={(e) => setPlayerNames((prev) => [e.target.value, prev[1] ?? 'Pink Team'])}
                      className="w-full px-3 py-2 rounded-xl border-2 border-sky-300 bg-white font-black text-slate-900 text-sm focus:outline-none focus:border-sky-500"
                      placeholder="Blue Team"
                    />
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[340px] overflow-y-auto pr-1">
                      {PUSH_WARS_CHARACTER_OPTIONS.map((opt, idx) => {
                        const selected = leftCharacter === opt.id;
                        return (
                          <button
                            key={`left-${opt.pwId}`}
                            onClick={() => {
                              setLeftCharacter(opt.id);
                              setTeamAvatars((prev) => [idx + 1, prev[1] ?? 2]);
                              setPlayerNames((prev) => [
                                !prev[0] || isDefaultPushWarsTeamName(prev[0])
                                  ? opt.defaultTeamName
                                  : prev[0],
                                prev[1] ?? pwColorPair.rightMeta.defaultTeamName,
                              ]);
                              if (!soundMuted) playPushWarsSFX('select');
                            }}
                            style={
                              selected
                                ? {
                                    borderColor: opt.accent,
                                    background: `linear-gradient(180deg, ${opt.lightColor} 0%, ${opt.color}55 100%)`,
                                    boxShadow: `0 0 0 2px ${opt.color}`,
                                  }
                                : undefined
                            }
                            className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                              selected
                                ? 'scale-[1.03]'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="h-16 flex items-center justify-center">
                              <PushWarsAvatarIcon character={opt.id} fallbackSide="left" pose="ready" fill className="h-full w-auto" />
                            </div>
                            <span
                              className="w-full text-[11px] font-black text-white rounded-md py-0.5 text-center truncate px-1"
                              style={{ backgroundColor: opt.accent }}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Side Team */}
                  <div className="rounded-2xl border-2 border-pink-300 bg-pink-50/70 p-3.5 sm:p-4 flex flex-col gap-3">
                    <div className="text-xs font-black uppercase tracking-wider text-pink-800">
                      Right Side Team
                    </div>
                    <input
                      type="text"
                      value={playerNames[1] ?? pwColorPair.rightMeta.defaultTeamName}
                      onChange={(e) => setPlayerNames((prev) => [prev[0] ?? pwColorPair.leftMeta.defaultTeamName, e.target.value])}
                      className="w-full px-3 py-2 rounded-xl border-2 border-pink-300 bg-white font-black text-slate-900 text-sm focus:outline-none focus:border-pink-500"
                      placeholder={pwColorPair.rightMeta.defaultTeamName}
                    />
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[340px] overflow-y-auto pr-1">
                      {PUSH_WARS_CHARACTER_OPTIONS.map((opt, idx) => {
                        const selected = rightCharacter === opt.id;
                        return (
                          <button
                            key={`right-${opt.pwId}`}
                            onClick={() => {
                              setRightCharacter(opt.id);
                              setTeamAvatars((prev) => [prev[0] ?? 1, idx + 1]);
                              setPlayerNames((prev) => [
                                prev[0] ?? pwColorPair.leftMeta.defaultTeamName,
                                !prev[1] || isDefaultPushWarsTeamName(prev[1])
                                  ? opt.defaultTeamName
                                  : prev[1],
                              ]);
                              if (!soundMuted) playPushWarsSFX('select');
                            }}
                            style={
                              selected
                                ? {
                                    borderColor: opt.accent,
                                    background: `linear-gradient(180deg, ${opt.lightColor} 0%, ${opt.color}55 100%)`,
                                    boxShadow: `0 0 0 2px ${opt.color}`,
                                  }
                                : undefined
                            }
                            className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                              selected
                                ? 'scale-[1.03]'
                                : 'border-slate-200 bg-white hover:border-slate-400'
                            }`}
                          >
                            <div className="h-16 flex items-center justify-center">
                              <PushWarsAvatarIcon character={opt.id} fallbackSide="right" pose="ready" fill className="h-full w-auto" />
                            </div>
                            <span
                              className="w-full text-[11px] font-black text-white rounded-md py-0.5 text-center truncate px-1"
                              style={{ backgroundColor: opt.accent }}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end shrink-0">
                  <button
                    onClick={() => setShowCharacterModal(false)}
                    className="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-sm cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )
        ) : (
          <SumoCharacterPickerModal
            isOpen={showCharacterModal}
            leftCharacter={leftCharacter}
            rightCharacter={rightCharacter}
            onSelectLeft={setLeftCharacter}
            onSelectRight={setRightCharacter}
            leftTeamName={playerNames[0] ?? 'Team 1'}
            rightTeamName={playerNames[1] ?? 'Team 2'}
            onChangeLeftTeamName={(name) =>
              setPlayerNames((prev) => [name, prev[1] ?? 'Team 2'])
            }
            onChangeRightTeamName={(name) =>
              setPlayerNames((prev) => [prev[0] ?? 'Team 1', name])
            }
            onOpenVoiceStudio={(fighterId) => {
              setVoiceStudioFighter(fighterId || rightCharacter || 'ronaldo');
              setShowVoiceStudioModal(true);
            }}
            onClose={() => setShowCharacterModal(false)}
          />
        )}

        {/* Custom Fighter Voice Upload / Mic Studio Modal */}
        <FighterVoiceStudioModal
          isOpen={showVoiceStudioModal}
          initialFighter={voiceStudioFighter}
          onClose={() => {
            setShowVoiceStudioModal(false);
            preloadCustomFighterVoices([leftCharacter, rightCharacter]);
          }}
        />

        {/* 3-Mode Selection Modal */}
        <GameModeModal
          isOpen={showModeModal}
          gameData={{
            id: activeGame?.id,
            name: activeGame?.title,
            topic: activeGame?.topic,
            className: activeGame?.classLevel,
            gameType: 'sumo',
            customQuestions: activeGame?.questions || DEFAULT_QUESTIONS
          }}
          onClose={() => setShowModeModal(false)}
          onSelectMode={(mode, adaptedData) => {
            onViewChange(mode as ViewState, adaptedData);
          }}
        />

        {/* Live Tournament Bracket Peek Overlay during Gameplay */}
        {showTournamentPeek && tournamentBracket && (
          <div className="fixed inset-0 z-[130] bg-slate-950/95 overflow-y-auto animate-in fade-in duration-150">
            <SumoTournamentBracketStage
              bracket={tournamentBracket}
              isPeekMode
              onSelectMatch={() => {}}
              onRerollFighters={() => {}}
              onShuffleBracket={() => {}}
              onStartMatch={() => {}}
              onChangeClass={() => {}}
              onExitTournament={handleExitTournament}
              onClosePeek={() => setShowTournamentPeek(false)}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {renderScreen()}
      {screen !== 'royale' && (
        <>
          <YouTubeBgmPlayer
            ref={battleMusicRef}
            videoId={HAMSTER_BATTLE_MUSIC_ID}
            shouldPlay={shouldPlayBattleMusic}
            soundEnabled={!soundMuted}
            soundVolume={soundVolume}
          />
          <YouTubeBgmPlayer
            ref={tournamentPairingMusicRef}
            videoId={TOURNAMENT_PAIRING_MUSIC_ID}
            shouldPlay={shouldPlayPairingMusic}
            soundEnabled={!soundMuted}
            soundVolume={soundVolume}
          />
        </>
      )}
    </>
  );
}

function GameEditor({ game, onSave, onCancel, folders }: { game: GameData, onSave: (q: GameData) => void, onCancel: () => void, folders: { id: string; name: string }[] }) {
  const [folderId, setFolderId] = useState(game.folderId || "");
  const [topic, setTopic] = useState(game.topic || "");
  const [classLevel, setClassLevel] = useState(game.classLevel || "");
  const [localFolders, setLocalFolders] = useState<{ id: string; name: string }[]>(folders || []);
  const [contentMode, setContentMode] = useState<OptionContentMode>("words");
  const [autoRecommendPhoto, setAutoRecommendPhoto] = useState<boolean>(false);
  const [questions, setQuestions] = useState<Question[]>(() => {
    return game.questions.map(q => {
        if (!q.options || q.options.length < 2) return { ...q, options: ['', ''], answerIndex: 0 };
        return { ...q, options: [...q.options] };
    });
  });
  const [errorMsg, setErrorMsg] = useState("");
  const [activeGiphyInput, setActiveGiphyInput] = useState<{ qId: number | string, optIndex: number | 'question', initialQuery?: string } | null>(null);

  useEffect(() => {
    setLocalFolders(folders || []);
  }, [folders]);

  const handleContentModeChange = (nextMode: OptionContentMode) => {
    setContentMode(nextMode);
    convertQuestionsContentMode(questions, nextMode, (updated) => {
      setQuestions(updated);
      setToastMsg(
        nextMode === "words"
          ? "📝 Converted options to Words Only!"
          : nextMode === "photos_gifs"
          ? "🎨 Converted options to Cartoon PNGs & GIFs!"
          : "✨ Converted options to Both (Words + Cartoon PNGs)!"
      );
      setTimeout(() => setToastMsg(""), 3000);
    });
  };

  const addQuestion = () => {
    setQuestions([...questions, { id: Date.now(), text: '', options: ['', '', '', ''], answerIndex: 0 }]);
  };

  const updateQuestion = (id: number | string, field: keyof Question, value: any) => {
    setQuestions(questions.map(q => q.id === id ? { ...q, [field]: value } : q));
  };

  const updateOption = (qId: number | string, optIndex: number, value: string) => {
    setQuestions(questions.map(q => {
      if (q.id === qId) {
        const newOptions = [...q.options];
        newOptions[optIndex] = value;
        return { ...q, options: newOptions };
      }
      return q;
    }));
  };

  const addOption = (qId: number | string) => {
    setQuestions(questions.map(q => {
        if (q.id === qId && q.options.length < 6) {
            return { ...q, options: [...q.options, ''] };
        }
        return q;
    }));
  };

  const removeOption = (qId: number | string) => {
    setQuestions(questions.map(q => {
        if (q.id === qId && q.options.length > 2) {
            const newOptions = [...q.options];
            newOptions.pop();
            const newAnswerIndex = q.answerIndex >= newOptions.length ? newOptions.length - 1 : q.answerIndex;
            return { ...q, options: newOptions, answerIndex: newAnswerIndex };
        }
        return q;
    }));
  };

  const removeQuestion = (id: number | string) => {
    setQuestions(prev => {
      if (prev.length > 1) {
        return prev.filter(q => q.id !== id);
      }
      return prev;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (index === questions.length - 1) {
        addQuestion();
        setTimeout(() => {
          const nextInput = document.getElementById(`question-input-${index + 1}`);
          nextInput?.focus();
        }, 50);
      } else {
        const nextInput = document.getElementById(`question-input-${index + 1}`);
        nextInput?.focus();
      }
    }
  };

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showBulkPasteModal, setShowBulkPasteModal] = useState(false);
  const [showVideoGuide, setShowVideoGuide] = useState(false);
  const [copiedPromptInModal, setCopiedPromptInModal] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  const handleCopyAiPrompt = () => {
    const promptText = `Create 50 fill-in-the-blank questions on the topic of Passive Voice. Each question should have 4 multiple-choice options (A, B, C, and D) and include the correct answer.`;
    navigator.clipboard.writeText(promptText);
    setCopiedPromptInModal(true);
    setTimeout(() => setCopiedPromptInModal(false), 2500);
  };

  const handleApplyBulkPaste = (action: 'replace' | 'append') => {
    const parsed = parsePastedQuiz(bulkText);
    if (parsed.length === 0) {
      setErrorMsg("Please enter or paste at least one item.");
      setTimeout(() => setErrorMsg(""), 3000);
      return;
    }

    const newItems: Question[] = parsed.map((item, i) => ({
      id: Date.now() + i + Math.random(),
      text: item.text || "",
      options: item.options || ["", ""],
      answerIndex: item.answerIndex || 0,
    }));

    if (action === 'replace') {
      setQuestions(newItems);
    } else {
      setQuestions(prev => {
        if (prev.length === 1 && !prev[0].text.trim()) {
          return newItems;
        }
        return [...prev, ...newItems];
      });
    }
    
    setShowBulkPasteModal(false);
    setBulkText("");
    setToastMsg(`Successfully added ${newItems.length} items!`);
    setTimeout(() => setToastMsg(""), 3000);
  };

  const handleBulkPaste = (e: React.ClipboardEvent) => {
    const pastedText = e.clipboardData.getData('text');
    if (!pastedText) return;

    const parsedItems = parsePastedQuiz(pastedText);
    
    if (parsedItems.length === 1 && parsedItems[0].text === pastedText && parsedItems[0].options?.every(o => !o)) {
       return;
    }

    if (parsedItems.length > 0) {
      e.preventDefault();
      
      const newItems: Question[] = parsedItems.map((item, i) => ({
        id: Date.now() + i + Math.random(),
        text: item.text || "",
        options: item.options || ["", ""],
        answerIndex: item.answerIndex || 0,
      }));

      setQuestions(prev => {
        if (prev.length === 1 && !prev[0].text.trim()) {
          return newItems;
        }
        return [...prev, ...newItems];
      });
      setToastMsg(`Smart Paste: Added ${newItems.length} items`);
      setTimeout(() => setToastMsg(""), 3000);
    }
  };

  const duplicateQuestion = (index: number) => {
    setQuestions(prev => {
      const newQuestions = [...prev];
      const qToCopy = prev[index];
      const duplicatedQ = {
        ...qToCopy,
        id: Date.now() + Math.random(),
        options: [...qToCopy.options]
      };
      newQuestions.splice(index + 1, 0, duplicatedQ);
      return newQuestions;
    });
  };


  const initiateSave = () => {
    const validQuestions = questions.filter(q => q.text.trim() || q.image);
    if(validQuestions.length === 0) {
      setErrorMsg("Please add at least one complete question.");
      setTimeout(() => setErrorMsg(""), 3000);
      return;
    }
    setShowPublishModal(true);
  };

  const handleSave = (isPublic: boolean) => {
    setShowPublishModal(false);
    const generatedTitle = topic.trim() ? topic.trim() : "Hamster Combat";
    const validQuestions = questions.filter(q => q.text.trim() || q.image);
    
    onSave({
      ...game,
      title: generatedTitle,
      folderId,
      topic,
      classLevel,
      questions: validQuestions,
      isPublic
    });
  };

  return (
    <div className="absolute inset-0 z-40 bg-slate-50 dark:bg-slate-900 overflow-y-auto custom-scrollbar">
      <div className="w-full min-h-full flex flex-col items-center py-8 px-4">
      <div className="w-full max-w-4xl glass-panel rounded-3xl overflow-hidden flex flex-col shadow-2xl mb-8">
  
        {toastMsg && (
          <div className="fixed bottom-6 right-6 bg-slate-800 text-white px-6 py-4 rounded-2xl shadow-2xl font-bold flex items-center gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300 z-50">
            <Sparkles size={18} /> {toastMsg}
          </div>
        )}

        {/* Bulk Paste Modal */}
        {showBulkPasteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl flex flex-col gap-5 transform scale-100 animate-in fade-in zoom-in duration-200 border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 text-cyan-500 flex items-center justify-center font-bold">
                    <ClipboardList size={20} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 dark:text-white">Bulk Add Q&As</h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">Paste text to automatically generate questions</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowVideoGuide(true)}
                    className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-600 dark:text-purple-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Watch Video Tutorial"
                  >
                    <Play size={13} className="fill-current text-purple-500" />
                    <span>Video Guide</span>
                  </button>
                  <button onClick={() => setShowBulkPasteModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Walkthrough Banner: 3 Simple Steps */}
              <div className="bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-blue-500/10 border border-purple-500/20 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                    <Sparkles size={14} /> 3 Simple Steps to Generate 50+ Questions
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyAiPrompt}
                    className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  >
                    {copiedPromptInModal ? (
                      <>
                        <Check size={12} className="text-green-300" />
                        <span>Copied Prompt!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Copy AI Prompt</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="bg-white/80 dark:bg-slate-800/80 p-2.5 rounded-xl border border-purple-500/20 flex flex-col gap-1">
                    <span className="font-bold text-purple-600 dark:text-purple-400">1. Prompt ChatGPT / Claude</span>
                    <span className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">Click &ldquo;Copy AI Prompt&rdquo; above and paste it into ChatGPT, Claude, or Gemini.</span>
                  </div>
                  <div className="bg-white/80 dark:bg-slate-800/80 p-2.5 rounded-xl border border-indigo-500/20 flex flex-col gap-1">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">2. Copy AI Output</span>
                    <span className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">Copy the 50 numbered questions and answer choices directly from the AI.</span>
                  </div>
                  <div className="bg-white/80 dark:bg-slate-800/80 p-2.5 rounded-xl border border-blue-500/20 flex flex-col gap-1">
                    <span className="font-bold text-blue-600 dark:text-blue-400">3. Paste Here &amp; Click Apply</span>
                    <span className="text-[11px] leading-tight text-slate-500 dark:text-slate-400">Paste in the box below and click &ldquo;Append&rdquo; or &ldquo;Replace All&rdquo; to auto-divide!</span>
                  </div>
                </div>
              </div>
              
              <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-100 dark:border-blue-800/30">
                <h4 className="font-bold text-blue-800 dark:text-blue-300 text-sm mb-2">Supported formats:</h4>
                <ul className="text-xs text-blue-600/80 dark:text-blue-400/80 space-y-1 list-disc list-inside">
                  <li><strong>Standard text:</strong> Paste a list of terms/questions, one per line.</li>
                  <li><strong>Excel/Sheets:</strong> Copy cells (Question | Option1 | Option2 | Option3 | Option4).</li>
                  <li><strong>Numbered Q&As:</strong> "1. Question?\nA. Option 1\nB. Option 2".</li>
                </ul>
              </div>

              <textarea 
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={"Example:\n1. What is the capital of France?\nA. London\nB. Paris\nC. Berlin\nD. Madrid\nAnswer: B\n\nOr paste tabular data directly from Excel!"}
                className="w-full h-64 bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-white p-4 rounded-xl focus:border-cyan-500 resize-none font-medium text-sm leading-relaxed"
              ></textarea>

              {bulkText.trim() && (
                <div className="flex items-center gap-2 bg-green-500/10 text-green-600 dark:text-green-400 px-4 py-2 rounded-lg text-sm font-bold animate-in fade-in">
                  <Sparkles size={16} />
                  <p>
                    Found <span className="font-bold text-slate-800 dark:text-white">{parsePastedQuiz(bulkText).length}</span> items. 
                  </p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button 
                  onClick={() => handleApplyBulkPaste('replace')}
                  className="flex-1 py-3 rounded-xl font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                >
                  Replace All
                </button>
                <button 
                  onClick={() => handleApplyBulkPaste('append')}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-blue-500 hover:bg-blue-600 transition-colors shadow-lg shadow-blue-500/30"
                >
                  Append to End
                </button>
              </div>
            </div>
          </div>
        )}

      {showPublishModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div 
            className="bg-white dark:bg-slate-800 rounded-3xl p-8 max-w-md w-full shadow-2xl flex flex-col gap-6 transform scale-100 animate-in fade-in zoom-in-95 duration-150 border border-slate-100 dark:border-slate-700"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-2xl font-black text-slate-800 dark:text-white text-center">Publish Game?</h3>
            <p className="text-slate-600 dark:text-slate-300 text-center font-medium">
              Would you like to publish this game to the Community so other teachers can use it?
            </p>
            <div className="flex flex-col gap-3 mt-4">
              <button 
                onClick={() => handleSave(true)}
                className="w-full py-4 rounded-xl font-bold text-white bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-lg shadow-lg hover:shadow-xl transition-all hover:-translate-y-0.5 cursor-pointer"
              >
                Yes, Publish (Public)
              </button>
              <button 
                onClick={() => handleSave(false)}
                className="w-full py-4 rounded-xl font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-lg transition-colors cursor-pointer"
              >
                No, Keep Private
              </button>
            </div>
            <button 
              onClick={() => setShowPublishModal(false)}
              className="mt-2 text-sm font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer text-center"
            >
              Cancel
            </button>
          </div>
        </div>,
        document.body
      )}
      <div className="bg-white dark:bg-slate-800/80 p-8 flex flex-col gap-6 border-b-2 border-blue-500/50">
            <div className="flex flex-wrap justify-between items-center gap-3">
                <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={onCancel}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-black text-sm transition-colors cursor-pointer border border-slate-300 dark:border-slate-600"
                      title="Go Back"
                    >
                      <ArrowLeft size={18} />
                      <span>Back</span>
                    </button>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-white tracking-wide">GAME SETUP</h2>
                </div>
                <div className="flex gap-3 items-center">
                    <button onClick={initiateSave} className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-500 text-white font-bold hover:bg-blue-600 transition-colors shadow-lg shadow-blue-500/30 cursor-pointer">
                        <Save size={18} /> Save GameData
                    </button>
                </div>
            </div>
            
            <SetupCurriculumHeader
              topic={topic}
              setTopic={setTopic}
              classLevel={classLevel}
              setClassLevel={setClassLevel}
              folderId={folderId}
              setFolderId={setFolderId}
              folders={localFolders}
              onCreateFolder={(name) => {
                const newF = { id: `folder_${Date.now()}`, name };
                setLocalFolders((prev) => [...prev, newF]);
                setFolderId(newF.id);
              }}
              contentMode={contentMode}
              setContentMode={handleContentModeChange}
              autoRecommendPhoto={autoRecommendPhoto}
              setAutoRecommendPhoto={setAutoRecommendPhoto}
              onApplyStarterTopic={(starterQs) => {
                const formatted = starterQs.map((sq, i) => ({
                  id: Date.now() + i + Math.random(),
                  text: sq.text,
                  options: sq.options,
                  answerIndex: sq.answerIndex,
                }));
                setQuestions(formatted);
                convertQuestionsContentMode(formatted, contentMode, (updated) => {
                  setQuestions(updated);
                });
                setToastMsg(`✨ Loaded ${formatted.length} "${topic}" questions with auto Cartoon PNGs!`);
                setTimeout(() => setToastMsg(""), 3500);
              }}
            />
        </div>

        {errorMsg && (
          <div className="bg-red-500/20 text-red-400 p-3 mx-6 mt-6 rounded-lg font-medium text-center border border-red-500/30 animate-pulse">
            {errorMsg}
          </div>
        )}

        <div className="p-6 flex flex-col gap-6 bg-slate-100 dark:bg-slate-900/50" onPaste={handleBulkPaste}>
          <div className="flex items-center justify-end gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowVideoGuide(true)}
              className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-purple-500/25 flex items-center gap-1.5 cursor-pointer border border-purple-400/30"
              title="Watch Video Tutorial: How to Bulk Paste with AI"
            >
              <div className="w-4 h-4 rounded-full bg-white text-purple-700 flex items-center justify-center shrink-0">
                <Play size={10} className="ml-0.5 fill-current" />
              </div>
              <span>How to Bulk Paste</span>
            </button>
            <button
              onClick={() => setShowBulkPasteModal(true)}
              className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList size={14} /> Bulk Paste Modal
            </button>
          </div>

          {questions.map((q, index) => (
            <div key={q.id} className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-300 dark:border-slate-700 shadow-sm relative group">
              <button 
                onClick={() => duplicateQuestion(index)}
                title="Duplicate Question"
                className="absolute right-6 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-blue-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer z-10"
              >
                <Copy size={14} />
              </button>
              <button 
                onClick={() => removeQuestion(q.id)}
                className="absolute -right-3 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer"
              >
                <Trash2 size={14} />
              </button>
              
              <div className="flex gap-4 mb-4 items-start">
                <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 font-bold flex items-center justify-center shrink-0 border border-blue-500/30 mt-2">
                  {index + 1}
                </div>
                <SmartQuestionInput
                  id={`question-input-${index}`}
                  value={q.text}
                  imageUrl={q.image}
                  onChange={(val) => updateQuestion(q.id, 'text', val)}
                  onChangeImage={(url) => updateQuestion(q.id, 'image', url)}
                  onOpenMediaPicker={(initialQuery) => setActiveGiphyInput({ qId: q.id, optIndex: 'question', initialQuery })}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                  placeholder="Type your question here..."
                  autoPhotosEnabled={autoRecommendPhoto}
                />
              </div>

              <div className="ml-12 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {q.options.map((opt, optIndex) => (
                  <SmartOptionInput
                    key={optIndex}
                    value={opt}
                    optionIndex={optIndex}
                    isCorrect={q.answerIndex === optIndex}
                    onSelectCorrect={() => updateQuestion(q.id, 'answerIndex', optIndex)}
                    onChangeValue={(val) => updateOption(q.id, optIndex, val)}
                    onOpenMediaPicker={(initialQuery) => setActiveGiphyInput({ qId: q.id, optIndex, initialQuery })}
                    contentMode={contentMode}
                    autoRecommendPhoto={autoRecommendPhoto}
                    placeholder={`Option ${optIndex + 1} (e.g. apple)`}
                    radioName={`answer-${q.id}`}
                  />
                ))}
              </div>
              <div className="ml-12 mt-3 flex gap-2">
                  <button onClick={() => addOption(q.id)} disabled={q.options.length >= 6} className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1 rounded hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 cursor-pointer">+ Option</button>
                  <button onClick={() => removeOption(q.id)} disabled={q.options.length <= 2} className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1 rounded hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 cursor-pointer">- Option</button>
              </div>
            </div>
          ))}

          <button 
            onClick={addQuestion}
            className="w-full py-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-slate-500 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus size={20} /> Add Another Question
          </button>
        </div>
      </div>
      </div>
      
      <MediaPickerModal 
        isOpen={activeGiphyInput !== null}
        onClose={() => setActiveGiphyInput(null)}
        initialQuery={activeGiphyInput?.initialQuery || ""}
        onSelect={(url) => {
          if (activeGiphyInput) {
            if (activeGiphyInput.optIndex === 'question') {
              updateQuestion(activeGiphyInput.qId, 'image', url);
            } else {
              const targetQ = questions.find((q) => q.id === activeGiphyInput.qId);
              const currentRaw = targetQ?.options[activeGiphyInput.optIndex] || "";
              const parsed = parseOptionContent(currentRaw);
              const nextVal = formatOptionContent(parsed.text, url, contentMode === "words" ? "both" : contentMode);
              updateOption(activeGiphyInput.qId, activeGiphyInput.optIndex, nextVal);
            }
            setActiveGiphyInput(null);
          }
        }}
      />

      <BulkPasteVideoModal
        isOpen={showVideoGuide}
        onClose={() => setShowVideoGuide(false)}
        onOpenBulkPasteWithSample={(sample) => {
          setBulkText(sample);
          setShowBulkPasteModal(true);
        }}
      />
    </div>
  );
}

function parsePastedQuiz(rawText: string): Partial<Question>[] {
  if (!rawText || !rawText.trim()) return [];
  const items: Partial<Question>[] = [];
  
  if (rawText.includes('\t')) {
    const lines = rawText.split(/\r?\n/).filter(line => line.trim());
    lines.forEach(line => {
      const parts = line.split('\t').map(p => p.trim());
      if (parts.length > 0) {
        items.push({
          text: parts[0],
          options: [
            parts[1] || "",
            parts[2] || "",
            parts[3] || "",
            parts[4] || ""
          ],
          answerIndex: 0
        });
      }
    });
    if (items.length > 0) {
      items.forEach(q => {
         if (q.options) {
            while (q.options.length > 2 && q.options[q.options.length - 1] === "") {
                q.options.pop();
            }
         }
      });
      return items;
    }
  }
  
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let currentQ: Partial<Question> | null = null;
  const optionRegex = /^([a-eA-E1-4])[\.\)\:\-]\s+(.*)/;
  
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    
    const ansMatch = line.match(/^answer\s*[:=]?\s*([a-eA-E1-4])/i);
    if (ansMatch) {
       if (currentQ) {
          const val = ansMatch[1].toUpperCase();
          if (/[A-E]/.test(val)) currentQ.answerIndex = val.charCodeAt(0) - 65;
          else if (/[1-4]/.test(val)) currentQ.answerIndex = parseInt(val) - 1;
       }
       continue;
    }

    let inlineAnswerMatch = line.match(/\banswer\s*[:=]?\s*([a-eA-E1-4])\b/i);
    let inlineAnswerIndex = -1;
    if (inlineAnswerMatch) {
       const val = inlineAnswerMatch[1].toUpperCase();
       if (/[A-E]/.test(val)) inlineAnswerIndex = val.charCodeAt(0) - 65;
       else if (/[1-4]/.test(val)) inlineAnswerIndex = parseInt(val) - 1;
       line = line.replace(inlineAnswerMatch[0], '').trim();
    }
    
    if (line === '') continue;
    
    const optMatch = line.match(optionRegex);
    if (optMatch) {
       if (!currentQ) {
          currentQ = { text: "Question", options: ["", "", "", ""], answerIndex: 0 };
          items.push(currentQ);
       }
       
       const optText = optMatch[2].trim();
       const prefix = optMatch[1].toUpperCase();
       let expectedIndex = -1;
       if (/[A-E]/.test(prefix)) expectedIndex = prefix.charCodeAt(0) - 65;
       else if (/[1-4]/.test(prefix)) expectedIndex = parseInt(prefix) - 1;
       
       if (expectedIndex >= 0 && expectedIndex < 4) {
           currentQ.options![expectedIndex] = optText;
       } else {
           const emptyIdx = currentQ.options!.findIndex(o => o === "");
           if (emptyIdx !== -1) currentQ.options![emptyIdx] = optText;
       }
       
       if (inlineAnswerIndex !== -1) {
           currentQ.answerIndex = inlineAnswerIndex;
       }
    } else {
       const hasOptions = currentQ && currentQ.options!.some(o => o !== "");
       const qText = line.replace(/^(?:\d+[\.\)\:\-]|\[\d+\])\s+/, "");
       
       if (!currentQ || hasOptions) {
           currentQ = { text: qText, options: ["", "", "", ""], answerIndex: 0 };
           items.push(currentQ);
           if (inlineAnswerIndex !== -1) {
               currentQ.answerIndex = inlineAnswerIndex;
           }
       } else {
           currentQ.text += " " + qText;
           if (inlineAnswerIndex !== -1) {
               currentQ.answerIndex = inlineAnswerIndex;
           }
       }
    }
  }

  const allEmptyOptions = items.every(q => q.options!.every(o => o === ""));
  
  // Ensure each question has at least 4 options
  items.forEach(q => {
     if (q.options) {
        while (q.options.length < 4) {
            q.options.push("");
        }
     }
  });

  if (allEmptyOptions && items.length > 0) {
     return items; 
  }

  return items;
}
