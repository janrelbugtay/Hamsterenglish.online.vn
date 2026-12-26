import React, { useState, useEffect, useRef, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  Copy,
  Check,
  QrCode,
  Users,
  Zap,
  Trophy,
  Play,
  Shuffle,
  Volume2,
  VolumeX,
  Settings,
  X,
  Bot,
  Shield,
  Swords,
  Clock,
  Crown,
  RotateCcw,
  Eye,
  ArrowRight,
  Plus,
  Trash2,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  BarChart3,
  ListChecks
} from 'lucide-react';
import {
  SumoCharacter,
  CircularSumoArena,
  SumoStadiumEnvironment,
  SUMO_CHARACTER_OPTIONS,
  AI_ONLY_CHARACTER_OPTIONS,
  SumoCharacterType,
  ArenaTeamMember
} from './SumoStadiumEnvironment';
import {
  PushWarsEnvironment,
  PushWarsArena3D,
  PushWarsEvent,
  PUSH_WARS_CHARACTER_OPTIONS,
  PUSH_WARS_PUSHES_TO_WIN,
  PushWarsAvatarIcon,
  preloadPushWarsSprites,
  getContrastingPushWarsPair
} from './PushWarsArena3D';
import { preloadSumoModels, resolveSumoFighterKey } from './Sumo3DCharacter';
import {
  detectIsMobileDevice,
  setActiveMatchAuthShield,
  saveActiveSumoStudentSession,
  touchActiveSumoStudentSession,
  clearActiveSumoStudentSession
} from '../utils/mobileGraphicsPerf';
import { ClassroomRealtimeClient } from '../utils/classroomRealtime';
import { FullscreenButton } from './FullscreenButton';
import {
  announceTekkenVoice,
  playFighterBattleCry,
  playFightingSFX,
  setFightingAudioMuted,
  unlockFightingAudio
} from '../utils/fightingAudio';
import {
  playPushWarsSFX,
  setPushWarsAudioMuted
} from '../utils/pushWarsAudio';
import { parseOptionContent } from '../utils/mediaAndPresets';
import {
  db,
  isFirestoreQuotaExhausted,
  isFirestoreQuotaError,
  markFirestoreQuotaExhausted
} from '../lib/firebase';
import { doc, setDoc, getDoc, collection, getDocs, onSnapshot } from 'firebase/firestore';
import {
  GameBackground,
  GameLogo,
  MainGamePanel,
  BaamboozleBlueButton,
  BaamboozleSlider
} from './MysteryBox3DLobby';
import { YouTubeBgmHandle, YouTubeBgmPlayer } from './YouTubeBgmPlayer';

const ROYALE_HOST_BATTLE_MUSIC_ID = '1ZCmQkKN5tc';

export interface SumoRoyaleQuestion {
  id: number | string;
  text: string;
  image?: string;
  options: string[];
  answerIndex: number;
}

export interface SumoRoyaleAnswerRecord {
  id: string;
  round: number;
  questionId: string | number;
  questionText: string;
  selectedAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  timestamp: number;
}

export interface SumoRoyalePlayer {
  id: string;
  name: string;
  character: SumoCharacterType;
  energy: number;
  maxEnergy: number;
  teamId?: string | null;
  eliminated: boolean;
  eliminatedRound?: number;
  wins: number;
  correctCount: number;
  wrongCount?: number;
  answerHistory?: SumoRoyaleAnswerRecord[];
  totalTimeMs: number;
  isBot?: boolean;
  kicked?: boolean;
  lastByeRound?: number;
  // Current 1-minute live-action round tug-of-war state
  answeredRound?: number;
  roundPushes?: number;
  roundWrong?: number;
  roundSpam?: number;
  lastPushAt?: number;
  streak?: number;
  shield?: boolean;
  answerIndex?: number | null;
  answerTimeMs?: number | null;
  isCorrect?: boolean | null;
  characterUpdatedAt?: number;
  updatedAt?: number;
}

function mergePlayerAnswerHistory(
  existing?: SumoRoyaleAnswerRecord[],
  incoming?: SumoRoyaleAnswerRecord[]
): SumoRoyaleAnswerRecord[] {
  const byId = new Map<string, SumoRoyaleAnswerRecord>();
  if (Array.isArray(existing)) {
    existing.forEach((rec) => {
      if (rec && rec.id) byId.set(String(rec.id), rec);
    });
  }
  if (Array.isArray(incoming)) {
    incoming.forEach((rec) => {
      if (rec && rec.id) byId.set(String(rec.id), rec);
    });
  }
  return Array.from(byId.values())
    .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
    .slice(-100);
}

function computePlayerAnswerStats(
  p: SumoRoyalePlayer,
  fallbackHistory?: SumoRoyaleAnswerRecord[]
): {
  correct: number;
  wrong: number;
  total: number;
  accuracy: number;
  history: SumoRoyaleAnswerRecord[];
} {
  const history = mergePlayerAnswerHistory(p.answerHistory, fallbackHistory);
  const histCorrect = history.reduce((sum, r) => sum + (r.isCorrect ? 1 : 0), 0);
  const histWrong = history.reduce((sum, r) => sum + (r.isCorrect ? 0 : 1), 0);
  const correct = Math.max(Number(p.correctCount || 0), histCorrect);
  const wrong = Math.max(Number(p.wrongCount || 0), histWrong);
  const total = correct + wrong;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { correct, wrong, total, accuracy, history };
}

export interface SumoRoyaleTeam {
  id: string;
  name: string;
  character: SumoCharacterType;
  colorHex: string;
  bgClass: string;
  borderClass: string;
  energy: number;
  maxEnergy: number;
  eliminated: boolean;
  eliminatedRound?: number;
  wins: number;
  lastByeRound?: number;
}

export interface SumoRoyaleMatchup {
  id: string;
  leftId: string; // playerId in solo mode, teamId in teams mode
  rightId: string | null; // null if isBye
  isBye?: boolean;
  // Live 1-minute fighting Dohyo Arena state
  battlePos?: number; // 15..85 (50 = center; >= 84 = Left KO; <= 16 = Right KO)
  leftHp?: number; // 0..100 direct HP remaining (deducted on every opponent hit!)
  rightHp?: number; // 0..100 direct HP remaining (deducted on every opponent hit!)
  leftPushes?: number;
  rightPushes?: number;
  lastPusher?: 'left' | 'right' | null;
  lastPushAt?: number;
  ringOutWinnerId?: string | null;
  // Resolved results during CLASH_RESULT (Winner Showcase)
  winnerId?: string | null;
  loserId?: string | null;
  isDraw?: boolean;
  reason?:
    | 'ring_out'
    | 'time_dominance'
    | 'faster_push'
    | 'both_idle'
    | 'bye'
    | 'faster_correct'
    | 'correct_vs_wrong'
    | 'both_wrong';
  leftCorrect?: boolean;
  rightCorrect?: boolean;
  leftTimeMs?: number | null;
  rightTimeMs?: number | null;
  leftAnswerIndex?: number | null;
  rightAnswerIndex?: number | null;
}

export type SumoRoyalePhase =
  | 'SETTINGS'
  | 'LOBBY'
  | 'VS_INTRO'
  | 'QUESTION'
  | 'CLASH_RESULT'
  | 'CHAMPION';

export interface SumoRoyaleRoomState {
  roomCode: string;
  title: string;
  matchType: 'solo' | 'teams';
  startingEnergy: number;
  questionOrder: 'random' | 'ordered';
  phase: SumoRoyalePhase;
  roundNumber: number;
  roundDurationMs: number;
  roundStartedAt?: number;
  roundServerStartedAt?: number;
  currentQuestion?: SumoRoyaleQuestion | null;
  questionPool?: SumoRoyaleQuestion[];
  matchups: SumoRoyaleMatchup[];
  nextMatchups?: SumoRoyaleMatchup[];
  resultEndsAt?: number;
  teams: SumoRoyaleTeam[];
  serverNow?: number;
  hostUpdatedAt?: number;
  hostClosed?: boolean;
  hostApiOrigin?: string;
}

const SOLO_HITS_TO_KO = 10; // Solo 1v1: 10 hits = 0 HP K.O. (-10 HP per hit)
const TEAM_HITS_TO_KO = 10; // Team Mode: 10 hits = 0 HP K.O. (-10 HP per hit)
const SOLO_PUSH_STEP_PERCENT = 3.5; // Visual momentum step per net hit in Solo Mode
const TEAM_PUSH_STEP_PERCENT = 3.5; // Visual momentum step per net hit in Team Mode
const MATCH_DURATION_MS = 60000; // 1-minute (60s) live-action Sumo match
const RESULT_AUTO_CONTINUE_MS = 7000; // 7s Winner Showcase + Next Match Pair preview before auto-starting next round

function computeRemainingHp(hitsTaken: number, mode: 'solo' | 'teams'): number {
  const hitsToKo = mode === 'teams' ? TEAM_HITS_TO_KO : SOLO_HITS_TO_KO;
  const safeHits = Math.max(0, hitsTaken || 0);
  if (safeHits >= hitsToKo) return 0;
  return Math.max(0, Math.min(100, Math.round(100 - (safeHits / hitsToKo) * 100)));
}

function getPushStepPercent(mode: 'solo' | 'teams'): number {
  return mode === 'teams' ? TEAM_PUSH_STEP_PERCENT : SOLO_PUSH_STEP_PERCENT;
}

function buildMatchupsForNextRound(
  nextRound: number,
  playersList: SumoRoyalePlayer[],
  teamsList: SumoRoyaleTeam[],
  mode: 'solo' | 'teams'
): { matchups: SumoRoyaleMatchup[]; byeId: string | null; aliveCount: number } {
  const createdMatchups: SumoRoyaleMatchup[] = [];
  if (mode === 'solo') {
    const alive = playersList.filter((p) => !p.eliminated && p.energy > 0);
    if (alive.length <= 1) {
      return { matchups: [], byeId: null, aliveCount: alive.length };
    }

    const shuffled = [...alive].sort(() => Math.random() - 0.5);
    let byeId: string | null = null;
    if (shuffled.length % 2 === 1) {
      const byeCandidates = [...shuffled].sort((a, b) => {
        const aRecent = a.lastByeRound === nextRound - 1 ? 1 : 0;
        const bRecent = b.lastByeRound === nextRound - 1 ? 1 : 0;
        if (aRecent !== bRecent) return aRecent - bRecent;
        const aIsHuman = a.isBot ? 0 : 1;
        const bIsHuman = b.isBot ? 0 : 1;
        if (aIsHuman !== bIsHuman) return aIsHuman - bIsHuman;
        return b.energy - a.energy;
      });
      const byePlayer = byeCandidates[0] || null;
      if (byePlayer) {
        byeId = byePlayer.id;
        const idx = shuffled.findIndex((p) => p.id === byePlayer.id);
        if (idx >= 0) shuffled.splice(idx, 1);
      }
    }

    for (let i = 0; i < shuffled.length; i += 2) {
      const left = shuffled[i];
      const right = shuffled[i + 1];
      if (!left || !right) continue;
      createdMatchups.push({
        id: `m-${nextRound}-${i}`,
        leftId: left.id,
        rightId: right.id,
        isBye: false,
        battlePos: 50,
        leftHp: 100,
        rightHp: 100,
        leftPushes: 0,
        rightPushes: 0,
        lastPusher: null,
        lastPushAt: 0,
        ringOutWinnerId: null
      });
    }

    if (byeId) {
      createdMatchups.push({
        id: `m-${nextRound}-bye`,
        leftId: byeId,
        rightId: null,
        isBye: true,
        battlePos: 50,
        leftHp: 100,
        rightHp: 100,
        leftPushes: 0,
        rightPushes: 0,
        winnerId: byeId,
        reason: 'bye'
      });
    }
    return { matchups: createdMatchups, byeId, aliveCount: alive.length };
  } else {
    const aliveTeams = teamsList.filter((t) => !t.eliminated && t.energy > 0);
    if (aliveTeams.length <= 1) {
      return { matchups: [], byeId: null, aliveCount: aliveTeams.length };
    }

    const shuffledTeams =
      nextRound === 1 ? [...aliveTeams] : [...aliveTeams].sort(() => Math.random() - 0.5);
    let byeId: string | null = null;
    if (shuffledTeams.length % 2 === 1) {
      const candidates = [...shuffledTeams].sort((a, b) => {
        const aRecent = a.lastByeRound === nextRound - 1 ? 1 : 0;
        const bRecent = b.lastByeRound === nextRound - 1 ? 1 : 0;
        if (aRecent !== bRecent) return aRecent - bRecent;
        return b.energy - a.energy;
      });
      const byeTeam = candidates[0] || null;
      if (byeTeam) {
        byeId = byeTeam.id;
        const idx = shuffledTeams.findIndex((t) => t.id === byeTeam.id);
        if (idx >= 0) shuffledTeams.splice(idx, 1);
      }
    }

    for (let i = 0; i < shuffledTeams.length; i += 2) {
      const leftT = shuffledTeams[i];
      const rightT = shuffledTeams[i + 1];
      if (!leftT || !rightT) continue;
      createdMatchups.push({
        id: `mt-${nextRound}-${i}`,
        leftId: leftT.id,
        rightId: rightT.id,
        isBye: false,
        battlePos: 50,
        leftHp: 100,
        rightHp: 100,
        leftPushes: 0,
        rightPushes: 0,
        lastPusher: null,
        lastPushAt: 0,
        ringOutWinnerId: null
      });
    }

    if (byeId) {
      createdMatchups.push({
        id: `mt-${nextRound}-bye`,
        leftId: byeId,
        rightId: null,
        isBye: true,
        battlePos: 50,
        leftHp: 100,
        rightHp: 100,
        leftPushes: 0,
        rightPushes: 0,
        winnerId: byeId,
        reason: 'bye'
      });
    }
    return { matchups: createdMatchups, byeId, aliveCount: aliveTeams.length };
  }
}

const DOJO_TEAM_PRESETS: Array<{
  id: string;
  name: string;
  character: SumoCharacterType;
  colorHex: string;
  bgClass: string;
  borderClass: string;
}> = [
  {
    id: 'team-silver-1',
    name: 'Blue Corner Squad',
    character: 'warrior_mouse',
    colorHex: '#2563EB',
    bgClass: 'from-blue-600 to-indigo-700',
    borderClass: 'border-blue-300'
  },
  {
    id: 'team-golden-1',
    name: 'Red Corner Squad',
    character: 'ronaldo',
    colorHex: '#DC2626',
    bgClass: 'from-rose-600 to-red-700',
    borderClass: 'border-rose-300'
  },
  {
    id: 'team-silver-2',
    name: 'Thunder Squad',
    character: 'ronaldo',
    colorHex: '#059669',
    bgClass: 'from-emerald-600 to-teal-700',
    borderClass: 'border-emerald-300'
  },
  {
    id: 'team-golden-2',
    name: 'Golden Champions',
    character: 'messi',
    colorHex: '#D97706',
    bgClass: 'from-amber-500 to-orange-600',
    borderClass: 'border-amber-300'
  },
  {
    id: 'team-silver-3',
    name: 'Iron Fighters',
    character: 'mia',
    colorHex: '#7C3AED',
    bgClass: 'from-violet-600 to-purple-700',
    borderClass: 'border-violet-300'
  },
  {
    id: 'team-golden-3',
    name: 'Sakura Strikers',
    character: 'mike',
    colorHex: '#DB2777',
    bgClass: 'from-pink-600 to-rose-600',
    borderClass: 'border-pink-300'
  },
  {
    id: 'team-silver-4',
    name: 'Ocean Titans',
    character: 'annie',
    colorHex: '#0284C7',
    bgClass: 'from-cyan-600 to-sky-700',
    borderClass: 'border-cyan-300'
  },
  {
    id: 'team-golden-4',
    name: 'Finn Adventurers',
    character: 'finn',
    colorHex: '#0EA5E9',
    bgClass: 'from-sky-500 to-blue-600',
    borderClass: 'border-sky-300'
  },
  {
    id: 'team-silver-5',
    name: 'Shrimpken Brawlers',
    character: 'shrimpken',
    colorHex: '#EA580C',
    bgClass: 'from-orange-500 to-amber-600',
    borderClass: 'border-orange-300'
  },
  {
    id: 'team-golden-5',
    name: 'English Champions',
    character: 'hamster_english',
    colorHex: '#DC2626',
    bgClass: 'from-red-600 to-rose-700',
    borderClass: 'border-red-300'
  },
  {
    id: 'team-silver-6',
    name: 'Golden Fighters',
    character: 'ronaldo',
    colorHex: '#D97706',
    bgClass: 'from-amber-600 to-yellow-700',
    borderClass: 'border-amber-300'
  },
  {
    id: 'team-golden-6',
    name: 'Champion Strikers',
    character: 'ronaldo',
    colorHex: '#059669',
    bgClass: 'from-emerald-600 to-teal-700',
    borderClass: 'border-emerald-300'
  }
];

const MAX_DOJO_TEAMS = 12; // Strictly paired: 2, 4, 6, 8, 10, or 12 teams

function buildTeamPresetAtIndex(index: number) {
  if (index < DOJO_TEAM_PRESETS.length) {
    return DOJO_TEAM_PRESETS[index];
  }
  const base = DOJO_TEAM_PRESETS[index % DOJO_TEAM_PRESETS.length];
  return {
    ...base,
    id: `team-pair-${index + 1}`,
    name: `Squad ${index + 1}`
  };
}

let sharedRoyaleAudioCtx: AudioContext | null = null;
let activeRoyaleIsPushWars = false;

function playRoyaleSFX(
  type: 'horn' | 'taiko' | 'clash' | 'shatter' | 'lock' | 'victory' | 'stun' | 'combo' | 'heavy' | 'shield',
  muted: boolean
) {
  setFightingAudioMuted(muted);
  setPushWarsAudioMuted(muted);
  if (muted) return;

  if (activeRoyaleIsPushWars) {
    if (type === 'horn') {
      playPushWarsSFX('round_start');
      return;
    }
    if (type === 'heavy') {
      playPushWarsSFX('mega_push');
      return;
    }
    if (type === 'taiko' || type === 'clash' || type === 'combo') {
      playPushWarsSFX('push');
      return;
    }
    if (type === 'stun' || type === 'shatter') {
      playPushWarsSFX('slip');
      return;
    }
    if (type === 'victory') {
      playPushWarsSFX('win_celebrate');
      return;
    }
    playPushWarsSFX('select');
    return;
  }

  unlockFightingAudio();

  try {
    if (type === 'taiko' || type === 'clash') {
      playFightingSFX('punch');
      return;
    }
    if (type === 'combo') {
      playFightingSFX('kick');
      return;
    }
    if (type === 'heavy') {
      playFightingSFX('combo3_super');
      return;
    }
    if (type === 'shield') {
      playFightingSFX('parry');
      return;
    }
    if (type === 'stun' || type === 'shatter') {
      playFightingSFX('stun');
      return;
    }
    if (type === 'horn') {
      playFightingSFX('round_start');
      return;
    }
    if (type === 'victory') {
      playFightingSFX('win');
      return;
    }
    if (type === 'lock') {
      playFightingSFX('clack');
      return;
    }
  } catch {}

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedRoyaleAudioCtx) {
      sharedRoyaleAudioCtx = new AudioCtx();
    }
    const ctx = sharedRoyaleAudioCtx;
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    if (type === 'taiko' || type === 'clash') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(155, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } else if (type === 'stun' || type === 'shatter') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.linearRampToValueAtTime(95, now + 0.3);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.005, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.31);
    } else if (type === 'lock') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(880, now + 0.07);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.005, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'horn') {
      const notes = [392.0, 523.25, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.22, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.09 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.29);
      });
    } else if (type === 'victory') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.28, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.12 + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.52);
      });
    } else if (type === 'combo') {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        gain.gain.setValueAtTime(0.22, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.06 + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.2);
      });
    } else if (type === 'heavy') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.005, now + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'shield') {
      const notes = [587.33, 880, 1174.66];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        gain.gain.setValueAtTime(0.24, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.05 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.24);
      });
    }
  } catch {}
}

function formatMatchTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

// Segmented Lightning Energy Bar
function EnergyBar({
  energy,
  maxEnergy,
  side = 'left',
  size = 'md',
  justLostEnergy = false
}: {
  energy: number;
  maxEnergy: number;
  side?: 'left' | 'right';
  size?: 'sm' | 'md' | 'lg';
  justLostEnergy?: boolean;
}) {
  const segments = Array.from({ length: Math.max(1, maxEnergy) }, (_, i) => i < energy);
  const fillClass =
    side === 'left'
      ? 'bg-gradient-to-b from-cyan-300 via-blue-500 to-blue-700 border-cyan-200'
      : 'bg-gradient-to-b from-amber-300 via-orange-500 to-red-600 border-amber-200';
  const heightClass = size === 'lg' ? 'h-6 sm:h-7' : size === 'md' ? 'h-4 sm:h-5' : 'h-3';

  return (
    <div
      className={`inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border-2 border-amber-500 shadow-[0_3px_0_rgba(0,0,0,0.25)] ${
        justLostEnergy ? 'animate-bounce ring-4 ring-rose-500' : ''
      }`}
    >
      {side === 'left' && (
        <Zap
          className={`${
            size === 'lg' ? 'w-5 h-5' : 'w-3.5 h-3.5'
          } text-blue-600 fill-cyan-400 shrink-0 -rotate-12`}
        />
      )}
      <div className="flex items-center gap-1">
        {segments.map((filled, idx) => {
          const isShattering = justLostEnergy && idx === energy;
          return (
            <div
              key={idx}
              className={`${
                maxEnergy >= 10
                  ? 'w-1.5 sm:w-2'
                  : maxEnergy >= 7
                  ? 'w-2 sm:w-3'
                  : 'w-3 sm:w-4'
              } ${heightClass} -skew-x-12 rounded-xs border transition-all duration-300 ${
                filled
                  ? `${fillClass} shadow-xs`
                  : isShattering
                  ? 'bg-rose-500 border-rose-300 scale-125 animate-ping'
                  : 'bg-slate-200 border-slate-300 opacity-50'
              }`}
            />
          );
        })}
      </div>
      <span className="text-xs sm:text-sm font-black text-slate-800 tabular-nums ml-0.5">
        {Math.max(0, energy)}
      </span>
      {side === 'right' && (
        <Zap
          className={`${
            size === 'lg' ? 'w-5 h-5' : 'w-3.5 h-3.5'
          } text-orange-500 fill-amber-400 shrink-0 rotate-12`}
        />
      )}
    </div>
  );
}

// Single-Player Tekken-Style Dual Slanted Health & Rage HUD (Blue 1P Left vs Red 2P Right)
function SinglePlayerTekkenHud({
  leftName,
  rightName,
  leftCharacter,
  rightCharacter,
  battlePos = 50,
  leftHp: leftHpProp,
  rightHp: rightHpProp,
  leftPushes = 0,
  rightPushes = 0,
  leftStreak = 0,
  rightStreak = 0,
  leftShield = false,
  rightShield = false,
  leftEnergy = 5,
  leftMaxEnergy = 5,
  rightEnergy = 5,
  rightMaxEnergy = 5,
  leftWon = false,
  rightWon = false,
  leftLostEnergy = false,
  rightLostEnergy = false,
  roundNumber = 1,
  secondsLeft = 60,
  arenaLabel,
  compact = false,
  matchType = 'solo',
  isPushWars = false
}: {
  leftName: string;
  rightName: string;
  leftCharacter: SumoCharacterType;
  rightCharacter: SumoCharacterType;
  battlePos?: number;
  leftHp?: number;
  rightHp?: number;
  leftPushes?: number;
  rightPushes?: number;
  leftStreak?: number;
  rightStreak?: number;
  leftShield?: boolean;
  rightShield?: boolean;
  leftEnergy?: number;
  leftMaxEnergy?: number;
  rightEnergy?: number;
  rightMaxEnergy?: number;
  leftWon?: boolean;
  rightWon?: boolean;
  leftLostEnergy?: boolean;
  rightLostEnergy?: boolean;
  roundNumber?: number;
  secondsLeft?: number;
  arenaLabel?: string;
  compact?: boolean;
  matchType?: 'solo' | 'teams';
  isPushWars?: boolean;
}) {
  const computedLeftHp =
    typeof leftHpProp === 'number'
      ? Math.max(0, Math.min(100, Math.round(leftHpProp)))
      : computeRemainingHp(rightPushes || 0, matchType);
  const computedRightHp =
    typeof rightHpProp === 'number'
      ? Math.max(0, Math.min(100, Math.round(rightHpProp)))
      : computeRemainingHp(leftPushes || 0, matchType);

  const leftHp = rightWon ? 0 : computedLeftHp;
  const rightHp = leftWon ? 0 : computedRightHp;

  const leftRageVal = Math.max(0, Math.min(100, (leftStreak || 0) * 35));
  const rightRageVal = Math.max(0, Math.min(100, (rightStreak || 0) * 35));
  const leftRageReady = leftRageVal >= 100 || (leftHp > 0 && leftHp <= 25) || (leftStreak || 0) >= 3;
  const rightRageReady = rightRageVal >= 100 || (rightHp > 0 && rightHp <= 25) || (rightStreak || 0) >= 3;
  const isUrgent = secondsLeft <= 15 && !leftWon && !rightWon;

  // Push Wars HUD: clean skewed character-colored header plates with SCORE — NO health bars, NO percent, NO push count!
  if (isPushWars) {
    const pwPair = getContrastingPushWarsPair(leftCharacter, rightCharacter);
    const leftScoreDisplay = Math.round((leftPushes || 0) * 100);
    const rightScoreDisplay = Math.round((rightPushes || 0) * 100);
    return (
      <div
        className={`w-full ${
          compact ? 'max-w-full px-1 sm:px-2 py-1' : 'max-w-[1320px] mx-auto px-1 sm:px-3 pt-0.5'
        } grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-4 z-30`}
      >
        {/* LEFT TEAM SKEWED SCORE PLATE */}
        <div className="flex items-center justify-start gap-1.5 sm:gap-2.5 min-w-0">
          <div
            style={{
              background: `linear-gradient(135deg, ${pwPair.leftMeta.lightColor} 0%, ${pwPair.leftMeta.color} 55%, ${pwPair.leftMeta.accent} 100%)`,
              boxShadow: `0 4px 12px ${pwPair.leftMeta.accent}70`,
            }}
            className={`shrink-0 ${
              compact ? 'w-7 h-7 sm:w-10 sm:h-10' : 'w-9 h-9 sm:w-13 sm:h-13'
            } rounded-xl border-2 ${
              leftWon ? 'border-amber-300 ring-2 ring-amber-300' : 'border-white'
            } flex items-center justify-center overflow-hidden p-0.5`}
          >
            <PushWarsAvatarIcon
              character={leftCharacter}
              fallbackSide="left"
              pose={leftWon ? 'win' : 'push'}
              size={compact ? 36 : 48}
              className="w-full h-full"
            />
          </div>
          <div className="flex flex-col items-start gap-0.5 min-w-0">
            <div className="inline-flex items-stretch -skew-x-12 border-2 border-slate-950 shadow-[3px_3px_0_rgba(15,23,42,0.85)] overflow-hidden rounded-sm">
              <div
                className={`bg-slate-950 text-white ${
                  compact ? 'px-2 sm:px-3 py-0.5 text-[11px] sm:text-sm' : 'px-2.5 sm:px-3.5 py-1 text-xs sm:text-lg'
                } font-black tabular-nums leading-none flex items-center justify-center min-w-[40px] sm:min-w-[58px]`}
              >
                <span className="skew-x-12">{leftScoreDisplay.toLocaleString()}</span>
              </div>
              <div
                style={{
                  background: `linear-gradient(135deg, ${pwPair.leftMeta.color} 0%, ${pwPair.leftMeta.accent} 100%)`,
                }}
                className={`text-white ${
                  compact ? 'px-2 sm:px-3 py-0.5 text-[11px] sm:text-sm max-w-[95px] sm:max-w-[150px]' : 'px-2.5 sm:px-4 py-1 text-xs sm:text-base max-w-[125px] sm:max-w-[210px]'
                } font-black uppercase tracking-wide leading-none flex items-center`}
              >
                <span className="skew-x-12 truncate drop-shadow-[0_1.5px_0_rgba(15,23,42,0.85)]">
                  {leftWon ? '👑 ' : ''}
                  {leftName}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 pl-1 text-[9px] sm:text-xs font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
              <span className="px-1.5 py-0.5 rounded bg-slate-950/65 text-amber-300 leading-none">
                ⚡{leftEnergy}
              </span>
              {leftStreak >= 2 && <span className="text-yellow-200">{leftStreak}x</span>}
            </div>
          </div>
        </div>

        {/* CENTER PUSH WARS ROUND & TIMER PILL */}
        <div
          className={`${
            compact
              ? 'px-2.5 sm:px-3.5 py-0.5 min-w-[66px] sm:min-w-[96px]'
              : 'px-3 sm:px-5 py-1 min-w-[80px] sm:min-w-[120px]'
          } rounded-full border-2 border-white shadow-[0_6px_16px_rgba(15,23,42,0.35)] flex flex-col items-center justify-center ${
            isUrgent ? 'bg-gradient-to-r from-[#f43f5e] to-[#db2777] text-white' : 'bg-slate-950/88 text-white'
          }`}
        >
          <span className="text-[7px] sm:text-[9px] font-black uppercase tracking-widest text-amber-300 leading-none whitespace-nowrap">
            {arenaLabel ? arenaLabel : `ROUND ${roundNumber}`}
          </span>
          <span
            className={`font-black tabular-nums ${
              compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-xl'
            } leading-tight tracking-tight`}
          >
            {leftWon || rightWon ? 'WIN!' : formatMatchTimer(secondsLeft)}
          </span>
        </div>

        {/* RIGHT TEAM SKEWED SCORE PLATE */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0">
          <div className="flex flex-col items-end gap-0.5 min-w-0">
            <div className="inline-flex items-stretch skew-x-12 border-2 border-slate-950 shadow-[-3px_3px_0_rgba(15,23,42,0.85)] overflow-hidden rounded-sm">
              <div
                style={{
                  background: `linear-gradient(135deg, ${pwPair.rightMeta.color} 0%, ${pwPair.rightMeta.accent} 100%)`,
                }}
                className={`text-white ${
                  compact ? 'px-2 sm:px-3 py-0.5 text-[11px] sm:text-sm max-w-[95px] sm:max-w-[150px]' : 'px-2.5 sm:px-4 py-1 text-xs sm:text-base max-w-[125px] sm:max-w-[210px]'
                } font-black uppercase tracking-wide leading-none flex items-center`}
              >
                <span className="-skew-x-12 truncate drop-shadow-[0_1.5px_0_rgba(15,23,42,0.85)]">
                  {rightWon ? '👑 ' : ''}
                  {rightName}
                </span>
              </div>
              <div
                className={`bg-slate-950 text-white ${
                  compact ? 'px-2 sm:px-3 py-0.5 text-[11px] sm:text-sm' : 'px-2.5 sm:px-3.5 py-1 text-xs sm:text-lg'
                } font-black tabular-nums leading-none flex items-center justify-center min-w-[40px] sm:min-w-[58px]`}
              >
                <span className="-skew-x-12">{rightScoreDisplay.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 pr-1 text-[9px] sm:text-xs font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
              {rightStreak >= 2 && <span className="text-yellow-200">{rightStreak}x</span>}
              <span className="px-1.5 py-0.5 rounded bg-slate-950/65 text-amber-300 leading-none">
                ⚡{rightEnergy}
              </span>
            </div>
          </div>
          <div
            style={{
              background: `linear-gradient(135deg, ${pwPair.rightMeta.lightColor} 0%, ${pwPair.rightMeta.color} 55%, ${pwPair.rightMeta.accent} 100%)`,
              boxShadow: `0 4px 12px ${pwPair.rightMeta.accent}70`,
            }}
            className={`shrink-0 ${
              compact ? 'w-7 h-7 sm:w-10 sm:h-10' : 'w-9 h-9 sm:w-13 sm:h-13'
            } rounded-xl border-2 ${
              rightWon ? 'border-amber-300 ring-2 ring-amber-300' : 'border-white'
            } flex items-center justify-center overflow-hidden p-0.5`}
          >
            <PushWarsAvatarIcon
              character={rightCharacter}
              fallbackSide="right"
              pose={rightWon ? 'win' : 'push'}
              size={compact ? 36 : 48}
              className="w-full h-full"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`w-full ${
        compact ? 'max-w-full px-1 sm:px-2 py-1 sm:py-1.5' : 'max-w-[1320px] mx-auto px-0.5 sm:px-2'
      } grid grid-cols-[1fr_auto_1fr] items-center gap-1 sm:gap-3 z-30`}
    >
      {/* LEFT FIGHTER (1P BLUE TEAM) HEALTH BAR */}
      <div className="flex items-center gap-1 sm:gap-2.5 min-w-0">
        <div
          className={`shrink-0 ${
            compact ? 'w-7 h-7 sm:w-11 sm:h-11' : 'w-8 h-8 sm:w-14 sm:h-14'
          } rounded-md sm:rounded-lg bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#0f172a] border-2 ${
            leftWon ? 'border-amber-300 ring-2 ring-amber-300' : 'border-[#38bdf8]'
          } shadow-[0_0_12px_rgba(37,99,235,0.75)] flex items-center justify-center overflow-hidden`}
        >
          <SumoCharacter team="left" character={leftCharacter} size="icon" />
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-0.5 sm:gap-1">
          {/* Blue Fighter Name, HP & Energy */}
          <div className="flex items-center justify-between gap-1 sm:gap-1.5 px-0.5">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <span
                className={`font-black italic ${
                  compact ? 'text-[11px] sm:text-sm' : 'text-xs sm:text-lg md:text-xl'
                } text-sky-100 uppercase tracking-tight sm:tracking-wider truncate drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)]`}
              >
                {leftWon ? '🏆 ' : ''}
                {leftName}
              </span>
              <span className="text-[9px] sm:text-xs font-black tabular-nums px-1 sm:px-1.5 py-0.5 rounded bg-[#0f172a]/90 text-sky-300 border border-[#38bdf8]/60 shrink-0 leading-none">
                {leftHp}<span className="hidden sm:inline"> HP</span>
              </span>
            </div>
            {/* Compact Energy Counter on Phones, Full Segmented EnergyBar on sm+ */}
            <span className="inline-flex sm:hidden items-center text-[9px] font-black tabular-nums px-1 py-0.5 rounded bg-sky-950/90 text-amber-300 border border-sky-400/50 shrink-0 leading-none">
              ⚡{leftEnergy}
            </span>
            <div className="hidden sm:block shrink-0 scale-90 sm:scale-100 origin-right">
              <EnergyBar
                energy={leftEnergy}
                maxEnergy={leftMaxEnergy}
                side="left"
                size="sm"
                justLostEnergy={leftLostEnergy}
              />
            </div>
          </div>

          {/* Blue Fighter Slanted Health Bar Track */}
          <div
            className={`relative ${
              compact ? 'h-3.5 sm:h-5' : 'h-4 sm:h-6 md:h-7'
            } w-full bg-slate-950/90 border-2 border-[#38bdf8] -skew-x-12 overflow-hidden shadow-[0_4px_14px_rgba(37,99,235,0.45)]`}
          >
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

          {/* Sleek Rage / Super Gauge + Guard Parry & Hits Strip */}
          <div className="flex items-center justify-between gap-1 sm:gap-1.5 px-0.5">
            <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0">
              <div className="hidden sm:block relative h-1.5 sm:h-2 flex-1 bg-slate-950/90 border border-sky-300/35 -skew-x-12 overflow-hidden">
                <div
                  className={`absolute inset-y-0 right-0 transition-all duration-300 ${
                    leftRageReady
                      ? 'bg-gradient-to-l from-sky-300 via-blue-400 to-cyan-300 animate-pulse'
                      : 'bg-gradient-to-l from-cyan-400 to-blue-500'
                  }`}
                  style={{ width: `${leftRageReady ? 100 : leftRageVal}%` }}
                />
              </div>
              <span
                className={`text-[8px] sm:text-[10px] font-black uppercase tracking-wider px-1 sm:px-1.5 py-0.2 rounded border shrink-0 ${
                  leftRageReady
                    ? 'bg-[#2563eb] text-white border-sky-200 shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                    : leftShield
                    ? 'bg-emerald-600 text-white border-emerald-200'
                    : 'bg-slate-950/80 text-cyan-300 border-cyan-400/40'
                }`}
              >
                {leftShield
                  ? '🛡️'
                  : leftRageReady
                  ? '⚡ RAGE'
                  : `${leftRageVal}%`}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[9px] sm:text-xs font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] shrink-0">
              <span className="text-sky-300">
                {leftPushes}/10<span className="hidden sm:inline"> Hits</span>
              </span>
              {leftStreak >= 2 && <span className="text-amber-300">·{leftStreak}x</span>}
            </div>
          </div>
        </div>
      </div>

      {/* CENTER BOLD ARCADE TIMER */}
      <div
        className={`${
          compact
            ? 'px-1.5 sm:px-2.5 py-0.5 sm:py-1 min-w-[50px] sm:min-w-[64px]'
            : 'px-2 sm:px-4 py-0.5 sm:py-1.5 min-w-[56px] sm:min-w-[90px]'
        } rounded-lg sm:rounded-xl border-2 shadow-xl flex flex-col items-center justify-center ${
          isUrgent
            ? 'bg-red-600 text-white border-amber-300'
            : 'bg-slate-950/90 text-white border-amber-400'
        }`}
      >
        <span className="text-[7px] sm:text-[9px] font-black uppercase tracking-wider sm:tracking-widest text-amber-300 leading-none">
          {arenaLabel ? arenaLabel : `R${roundNumber}`}
        </span>
        <span
          className={`font-black tabular-nums ${
            compact ? 'text-xs sm:text-base' : 'text-sm sm:text-xl md:text-2xl'
          } leading-tight tracking-tight`}
        >
          {leftWon || rightWon ? 'K.O.!' : formatMatchTimer(secondsLeft)}
        </span>
      </div>

      {/* RIGHT FIGHTER (2P RED TEAM) HEALTH BAR */}
      <div className="flex items-center gap-1 sm:gap-2.5 min-w-0">
        <div className="flex-1 min-w-0 flex flex-col gap-0.5 sm:gap-1">
          {/* Red Fighter Energy, HP & Name */}
          <div className="flex items-center justify-between gap-1 sm:gap-1.5 px-0.5">
            <span className="inline-flex sm:hidden items-center text-[9px] font-black tabular-nums px-1 py-0.5 rounded bg-rose-950/90 text-amber-300 border border-rose-400/50 shrink-0 leading-none">
              ⚡{rightEnergy}
            </span>
            <div className="hidden sm:block shrink-0 scale-90 sm:scale-100 origin-left">
              <EnergyBar
                energy={rightEnergy}
                maxEnergy={rightMaxEnergy}
                side="right"
                size="sm"
                justLostEnergy={rightLostEnergy}
              />
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <span className="text-[9px] sm:text-xs font-black tabular-nums px-1 sm:px-1.5 py-0.5 rounded bg-[#0f172a]/90 text-rose-300 border border-[#ef4444]/60 shrink-0 leading-none">
                {rightHp}<span className="hidden sm:inline"> HP</span>
              </span>
              <span
                className={`font-black italic ${
                  compact ? 'text-[11px] sm:text-sm' : 'text-xs sm:text-lg md:text-xl'
                } text-rose-100 uppercase tracking-tight sm:tracking-wider truncate drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)]`}
              >
                {rightWon ? '🏆 ' : ''}
                {rightName}
              </span>
            </div>
          </div>

          {/* Red Fighter Slanted Health Bar Track */}
          <div
            className={`relative ${
              compact ? 'h-3.5 sm:h-5' : 'h-4 sm:h-6 md:h-7'
            } w-full bg-slate-950/90 border-2 border-[#ef4444] skew-x-12 overflow-hidden shadow-[0_4px_14px_rgba(239,68,68,0.45)]`}
          >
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

          {/* Sleek Rage / Super Gauge + Guard Parry & Hits Strip */}
          <div className="flex items-center justify-between gap-1 sm:gap-1.5 px-0.5">
            <div className="flex items-center gap-1 text-[9px] sm:text-xs font-black text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] shrink-0">
              {rightStreak >= 2 && <span className="text-amber-300">{rightStreak}x·</span>}
              <span className="text-rose-300">
                {rightPushes}/10<span className="hidden sm:inline"> Hits</span>
              </span>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 flex-1 min-w-0 justify-end">
              <span
                className={`text-[8px] sm:text-[10px] font-black uppercase tracking-wider px-1 sm:px-1.5 py-0.2 rounded border shrink-0 ${
                  rightRageReady
                    ? 'bg-[#ef4444] text-white border-rose-200 shadow-[0_0_8px_rgba(239,68,68,0.85)]'
                    : rightShield
                    ? 'bg-emerald-600 text-white border-emerald-200'
                    : 'bg-slate-950/80 text-rose-300 border-rose-400/40'
                }`}
              >
                {rightShield
                  ? '🛡️'
                  : rightRageReady
                  ? '🔥 RAGE'
                  : `${rightRageVal}%`}
              </span>
              <div className="hidden sm:block relative h-1.5 sm:h-2 flex-1 bg-slate-950/90 border border-rose-300/35 skew-x-12 overflow-hidden">
                <div
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    rightRageReady
                      ? 'bg-gradient-to-r from-red-500 via-orange-400 to-yellow-300 animate-pulse'
                      : 'bg-gradient-to-r from-rose-500 to-red-600'
                  }`}
                  style={{ width: `${rightRageReady ? 100 : rightRageVal}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div
          className={`shrink-0 ${
            compact ? 'w-7 h-7 sm:w-11 sm:h-11' : 'w-8 h-8 sm:w-14 sm:h-14'
          } rounded-md sm:rounded-lg bg-gradient-to-br from-[#ef4444] via-[#dc2626] to-[#0f172a] border-2 ${
            rightWon ? 'border-amber-300 ring-2 ring-amber-300' : 'border-[#fb7185]'
          } shadow-[0_0_12px_rgba(239,68,68,0.75)] flex items-center justify-center overflow-hidden`}
        >
          <SumoCharacter team="right" character={rightCharacter} size="icon" />
        </div>
      </div>
    </div>
  );
}

function battlePosToPushPercent(
  battlePos?: number,
  winnerSide?: 'left' | 'right' | null
): number {
  if (winnerSide === 'left') return 100;
  if (winnerSide === 'right') return 0;
  const pos = battlePos ?? 50;
  return Math.max(0, Math.min(100, Math.round(((pos - 15) / 70) * 100)));
}

function RoyaleArenaEnvironment({
  isPushWars,
  battlePos,
  winner,
  winnerSide,
  isRumbling = false,
  leftCharacter,
  rightCharacter,
  containerRef,
  children,
}: {
  isPushWars: boolean;
  battlePos: number;
  winner: string | null;
  winnerSide?: 'left' | 'right' | null;
  isRumbling?: boolean;
  leftCharacter?: SumoCharacterType | string | number | null;
  rightCharacter?: SumoCharacterType | string | number | null;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  if (isPushWars) {
    return (
      <PushWarsEnvironment
        pushPos={battlePosToPushPercent(battlePos, winnerSide)}
        winner={winner}
        winnerSide={winnerSide}
        isRumbling={isRumbling}
        leftCharacter={leftCharacter}
        rightCharacter={rightCharacter}
        containerRef={containerRef}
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

export function SumoRoyaleMultiplayer({
  role: initialRole,
  initialRoomCode,
  gameTitle,
  questions,
  onExit,
  gameVariant = 'hamster-combat'
}: {
  role: 'host' | 'student';
  initialRoomCode?: string;
  gameTitle: string;
  questions: SumoRoyaleQuestion[];
  onExit: () => void;
  gameVariant?: 'hamster-combat' | 'push-wars';
}) {
  const role = initialRole;
  const isPushWars = gameVariant === 'push-wars';
  activeRoyaleIsPushWars = isPushWars;
  const brandName = isPushWars ? 'Push Wars' : 'Hamster Combat';
  const brandBannerSrc = isPushWars
    ? '/images/mb3d/push-wars-banner-cutout.jpg'
    : '/images/mb3d/hamster-combat-banner-cutout.png';
  const gameQueryParam = isPushWars ? 'push-wars' : 'sumo';
  const pushEnvContainerRef = useRef<HTMLDivElement | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const hostBattleMusicRef = useRef<YouTubeBgmHandle | null>(null);

  useEffect(() => {
    activeRoyaleIsPushWars = isPushWars;
    return () => {
      activeRoyaleIsPushWars = false;
    };
  }, [isPushWars]);

  // ============================================================================
  // HOST SETTINGS & ROOM STATE
  // ============================================================================
  const [roomCode, setRoomCode] = useState<string>(() => {
    if (initialRoomCode) return initialRoomCode.toUpperCase();
    return String(Math.floor(100000 + Math.random() * 900000));
  });

  const [matchType, setMatchType] = useState<'solo' | 'teams'>(isPushWars ? 'teams' : 'solo');
  const [startingEnergy, setStartingEnergy] = useState<number>(5);
  const [questionOrder, setQuestionOrder] = useState<'random' | 'ordered'>('random');
  const [phase, setPhase] = useState<SumoRoyalePhase>(
    initialRole === 'host' ? 'SETTINGS' : 'LOBBY'
  );

  const [players, setPlayers] = useState<SumoRoyalePlayer[]>([]);
  const [teams, setTeams] = useState<SumoRoyaleTeam[]>([]);
  const [matchups, setMatchups] = useState<SumoRoyaleMatchup[]>([]);
  const [nextMatchups, setNextMatchups] = useState<SumoRoyaleMatchup[]>([]);
  const [resultEndsAt, setResultEndsAt] = useState<number>(0);
  const [resultSecondsLeft, setResultSecondsLeft] = useState<number>(7);
  const [roundNumber, setRoundNumber] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState<SumoRoyaleQuestion | null>(null);
  const [roundQuestionPool, setRoundQuestionPool] = useState<SumoRoyaleQuestion[]>([]);
  const [roundStartedAt, setRoundStartedAt] = useState<number>(0);
  const [roundDurationMs] = useState<number>(MATCH_DURATION_MS);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);

  const [copiedLink, setCopiedLink] = useState(false);
  const [showLargeQR, setShowLargeQR] = useState(false);
  const [focusedArenaId, setFocusedArenaId] = useState<string>('all');
  const [draggedPlayerId, setDraggedPlayerId] = useState<string | null>(null);
  const [dragOverTeamId, setDragOverTeamId] = useState<string | null>(null);

  useEffect(() => {
    setFightingAudioMuted(soundMuted);
    setPushWarsAudioMuted(soundMuted);
  }, [soundMuted]);

  useEffect(() => {
    setFocusedArenaId('all');
  }, [roundNumber]);

  // ============================================================================
  // STUDENT LOCAL STATE (Continuous 1-Minute Dohyo Tug-of-War Arena)
  // ============================================================================
  const [studentId] = useState<string>(() => {
    try {
      const existing =
        localStorage.getItem('sumo_royale_student_id') ||
        sessionStorage.getItem('sumo_royale_student_id');
      if (existing) {
        try { localStorage.setItem('sumo_royale_student_id', existing); } catch {}
        try { sessionStorage.setItem('sumo_royale_student_id', existing); } catch {}
        return existing;
      }
      const created = 'sr_' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem('sumo_royale_student_id', created); } catch {}
      try { sessionStorage.setItem('sumo_royale_student_id', created); } catch {}
      return created;
    } catch {
      return 'sr_' + Math.random().toString(36).slice(2, 10);
    }
  });

  const [studentName, setStudentName] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('sumo_saved_nickname') ||
        localStorage.getItem('paintball_saved_nickname') ||
        ''
      );
    } catch {
      return '';
    }
  });
  const [studentCharacter, setStudentCharacter] = useState<SumoCharacterType>(
    isPushWars ? 'warrior_mouse' : SUMO_CHARACTER_OPTIONS[0].id
  );
  const studentCharUpdatedAtRef = useRef<number>(0);
  const sumoRealtimeRef = useRef<ClassroomRealtimeClient | null>(null);
  const sumoRealtimeHealthyRef = useRef<boolean>(false);
  const hostPeerIdRef = useRef<string>('host_' + Math.random().toString(36).slice(2, 8));
  const hostMergeRemotePlayersRef = useRef<((remote: SumoRoyalePlayer[]) => void) | null>(null);
  const lastHostSafetyPollAtRef = useRef<number>(0);
  const lastStudentSafetyPollAtRef = useRef<number>(0);

  const isMobileClient = useRef<boolean>(detectIsMobileDevice()).current;

  const handleSafeStudentExit = useCallback(() => {
    try { localStorage.removeItem('sumo_royale_active_session'); } catch {}
    try { sessionStorage.removeItem('sumo_royale_active_session'); } catch {}
    clearActiveSumoStudentSession();
    try {
      const url = new URL(window.location.href);
      const gParam = url.searchParams.get('game');
      if (gParam === 'sumo' || gParam === 'push-wars') {
        url.searchParams.delete('game');
        url.searchParams.delete('room');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch {}
    onExit();
  }, [onExit]);

  const [studentRoomInput, setStudentRoomInput] = useState<string>(
    initialRoomCode ? initialRoomCode.toUpperCase() : ''
  );
  const [hasJoinedRoom, setHasJoinedRoom] = useState<boolean>(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState<boolean>(false);

  // Shield active multiplayer matches against transient mobile auth hiccups / token refreshes
  useEffect(() => {
    const isMatchActive =
      (role === 'student' && hasJoinedRoom) ||
      (role === 'host' &&
        (phase === 'LOBBY' ||
          phase === 'VS_INTRO' ||
          phase === 'QUESTION' ||
          phase === 'CLASH_RESULT'));
    if (!isMatchActive) return;
    setActiveMatchAuthShield(true);
    return () => {
      setActiveMatchAuthShield(false);
    };
  }, [role, hasJoinedRoom, phase]);

  // Preload ONLY active/selected GLB fighters so in-game arenas load immediately without saturating bandwidth
  useEffect(() => {
    if (isPushWars) {
      preloadPushWarsSprites();
      return;
    }
    if (role === 'student') {
      preloadSumoModels([studentCharacter]);
    }
  }, [isPushWars, role, studentCharacter]);

  // Preload active matchup fighters for both Host and Student as soon as pairings are set (VS_INTRO / QUESTION)
  useEffect(() => {
    if (isPushWars || matchups.length === 0) return;
    if (role === 'student' && hasJoinedRoom) {
      const me = players.find((p) => p.id === studentId);
      const myContenderId = matchType === 'solo' ? studentId : me?.teamId || null;
      const mine = matchups.find((m) => m.leftId === myContenderId || m.rightId === myContenderId);
      const activeChars = new Set<string>([studentCharacter]);
      if (mine) {
        const addContenderChar = (cid?: string | null) => {
          if (!cid) return;
          const p = players.find((pl) => pl.id === cid || pl.teamId === cid);
          if (p?.character) activeChars.add(p.character);
        };
        addContenderChar(mine.leftId);
        addContenderChar(mine.rightId);
      }
      preloadSumoModels(Array.from(activeChars));
      return;
    }
    if (role === 'host') {
      const hostChars = new Set<string>();
      matchups.slice(0, 2).forEach((m) => {
        const lp = players.find((pl) => pl.id === m.leftId || pl.teamId === m.leftId);
        const rp = players.find((pl) => pl.id === m.rightId || pl.teamId === m.rightId);
        if (lp?.character) hostChars.add(lp.character);
        if (rp?.character) hostChars.add(rp.character);
      });
      if (hostChars.size > 0) {
        preloadSumoModels(Array.from(hostChars));
      }
    }
  }, [isPushWars, role, hasJoinedRoom, matchups, players, studentId, matchType, studentCharacter]);

  useEffect(() => {
    if (initialRoomCode && !hasJoinedRoom) {
      setStudentRoomInput(initialRoomCode.toUpperCase());
      setRoomCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode, hasJoinedRoom]);

  // Continuous per-student question progression during the 1-minute arena match
  const [studentQuestionIdx, setStudentQuestionIdx] = useState<number>(0);
  const [studentLocalPushes, setStudentLocalPushes] = useState<number>(0);
  const [studentLocalWrong, setStudentLocalWrong] = useState<number>(0);
  const [studentLocalSpam, setStudentLocalSpam] = useState<number>(0);
  const [studentStreak, setStudentStreak] = useState<number>(0);
  const [studentShield, setStudentShield] = useState<boolean>(false);
  const [studentPowerCallout, setStudentPowerCallout] = useState<string | null>(null);
  const [studentStunned, setStudentStunned] = useState<boolean>(false);
  const [studentFrozen, setStudentFrozen] = useState<boolean>(false);
  const [studentPenaltyNotice, setStudentPenaltyNotice] = useState<{
    title: string;
    subtitle: string;
    hpLost: number;
    reason: 'wrong' | 'spam';
    key: number;
  } | null>(null);
  const [studentPushingAnim, setStudentPushingAnim] = useState<boolean>(false);
  const [studentLastFeedback, setStudentLastFeedback] = useState<'correct' | 'wrong' | null>(
    null
  );
  const studentPressTimestampsRef = useRef<number[]>([]);
  const studentLockedAtRef = useRef<number>(0);
  const studentLastSpamPenaltyAtRef = useRef<number>(0);
  const studentMistakesRef = useRef<number>(0);
  const studentStunTimerRef = useRef<number | null>(null);
  const studentPenaltyTimerRef = useRef<number | null>(null);
  const [studentActiveRoundTracker, setStudentActiveRoundTracker] = useState<number>(0);
  const [studentAnswerHistory, setStudentAnswerHistory] = useState<SumoRoyaleAnswerRecord[]>([]);
  const [resultTab, setResultTab] = useState<'leaderboard' | 'questions'>('leaderboard');
  const [expandedResultId, setExpandedResultId] = useState<string | null>(null);

  // Push Wars Multiplayer: 3-correct Push-Hold charge modal (student) & live pushing VFX (host)
  const [studentPushCharge, setStudentPushCharge] = useState<number>(0);
  const [showPushHoldModal, setShowPushHoldModal] = useState<boolean>(false);
  const [pushHoldProgress, setPushHoldProgress] = useState<number>(0);
  const [isHoldingPushBtn, setIsHoldingPushBtn] = useState<boolean>(false);
  const [pushHoldCompleteFlash, setPushHoldCompleteFlash] = useState<boolean>(false);
  const pushHoldProgressRef = useRef<number>(0);
  const pushHoldStageSentRef = useRef<number>(0);
  const isHoldingPushBtnRef = useRef<boolean>(false);

  const [hostPushEvent, setHostPushEvent] = useState<PushWarsEvent | null>(null);
  const [hostPusherBanner, setHostPusherBanner] = useState<{
    name: string;
    side: 'left' | 'right';
    id: number;
  } | null>(null);
  const hostLastPushAtRef = useRef<number>(0);
  const hostPushIdRef = useRef<number>(1);

  // Refs for host loop, race-free sync sequencing, & question deck
  const playersRef = useRef<SumoRoyalePlayer[]>(players);
  playersRef.current = players;
  const teamsRef = useRef<SumoRoyaleTeam[]>(teams);
  teamsRef.current = teams;
  const matchupsRef = useRef<SumoRoyaleMatchup[]>(matchups);
  matchupsRef.current = matchups;
  const nextMatchupsRef = useRef<SumoRoyaleMatchup[]>(nextMatchups);
  nextMatchupsRef.current = nextMatchups;
  const resultEndsAtRef = useRef<number>(resultEndsAt);
  resultEndsAtRef.current = resultEndsAt;
  const phaseRef = useRef<SumoRoyalePhase>(phase);
  phaseRef.current = phase;
  const roundNumberRef = useRef<number>(roundNumber);
  roundNumberRef.current = roundNumber;
  const roundStartedAtRef = useRef<number>(roundStartedAt);
  roundStartedAtRef.current = roundStartedAt;
  const currentQuestionRef = useRef<SumoRoyaleQuestion | null>(currentQuestion);
  currentQuestionRef.current = currentQuestion;
  const roundQuestionPoolRef = useRef<SumoRoyaleQuestion[]>(roundQuestionPool);
  roundQuestionPoolRef.current = roundQuestionPool;
  const studentNameRef = useRef<string>(studentName);
  studentNameRef.current = studentName;
  const studentCharacterRef = useRef<SumoCharacterType>(studentCharacter);
  studentCharacterRef.current = studentCharacter;
  const studentLocalPushesRef = useRef<number>(studentLocalPushes);
  studentLocalPushesRef.current = studentLocalPushes;
  const studentLocalWrongRef = useRef<number>(studentLocalWrong);
  studentLocalWrongRef.current = studentLocalWrong;
  const studentLocalSpamRef = useRef<number>(studentLocalSpam);
  studentLocalSpamRef.current = studentLocalSpam;
  const studentStreakRef = useRef<number>(studentStreak);
  studentStreakRef.current = studentStreak;
  const studentShieldRef = useRef<boolean>(studentShield);
  studentShieldRef.current = studentShield;
  const studentAnswerHistoryRef = useRef<SumoRoyaleAnswerRecord[]>(studentAnswerHistory);
  studentAnswerHistoryRef.current = studentAnswerHistory;
  const hasJoinedRoomRef = useRef<boolean>(hasJoinedRoom);
  hasJoinedRoomRef.current = hasJoinedRoom;
  const roomCodeRef = useRef<string>(roomCode);
  roomCodeRef.current = roomCode;
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const hostSyncSeqRef = useRef<number>(0);
  const resolvingRoundRef = useRef<number>(0);

  // Cross-origin, multi-instance & disconnect-resilience sync refs
  const hostApiOriginRef = useRef<string>('');
  const verifiedFirestoreHostRef = useRef<boolean>(false);
  const verifiedFirestoreRoomRef = useRef<Record<string, any> | null>(null);
  const lastFirestoreHostWriteAtRef = useRef<number>(0);
  const lastFirestoreHostPhaseRef = useRef<string>('');
  const lastFirestoreActionsPollAtRef = useRef<number>(0);
  const lastFirestoreStudentPollAtRef = useRef<number>(0);
  const latestAppliedRoomTsRef = useRef<number>(0);
  const studentJoinedAtRef = useRef<number>(0);
  const lastStudentSelfHealAtRef = useRef<number>(0);
  const lastStudentFirestoreHeartbeatAtRef = useRef<number>(0);
  const hostPollInFlightRef = useRef<boolean>(false);
  const studentPollInFlightRef = useRef<boolean>(false);
  const triggerStudentSelfHealRef = useRef<(() => void) | null>(null);
  const autoRejoinAttemptedRef = useRef<boolean>(false);

  const sanitizeForFirestore = useCallback(<T,>(val: T): T => {
    try {
      return JSON.parse(JSON.stringify(val));
    } catch {
      return val;
    }
  }, []);

  const sanitizeIncomingQuestion = useCallback((rawQ: any, fallbackIdx = 0): SumoRoyaleQuestion | null => {
    if (!rawQ || typeof rawQ !== 'object') return null;
    const rawOpts = Array.isArray(rawQ.options)
      ? rawQ.options
      : rawQ.options && typeof rawQ.options === 'object'
      ? Object.values(rawQ.options)
      : [];
    const cleanOpts = rawOpts
      .map((opt: any) =>
        typeof opt === 'string'
          ? opt
          : opt && typeof opt === 'object' && typeof opt.text === 'string'
          ? opt.text
          : ''
      )
      .filter((s: string) => s.trim() !== '');
    if (cleanOpts.length < 2) return null;
    const rawAnsIdx = typeof rawQ.answerIndex === 'number' ? rawQ.answerIndex : 0;
    const safeAnsIdx = rawAnsIdx >= 0 && rawAnsIdx < cleanOpts.length ? rawAnsIdx : 0;
    const text = typeof rawQ.text === 'string' ? rawQ.text : '';
    const image = typeof rawQ.image === 'string' && rawQ.image.trim() ? rawQ.image : undefined;
    if (!text.trim() && !image) return null;
    return {
      id: rawQ.id ?? `sync-q-${fallbackIdx}`,
      text: text || 'Choose the correct answer:',
      ...(image ? { image } : {}),
      options: cleanOpts,
      answerIndex: safeAnsIdx
    };
  }, []);

  const stripOversizedInlineImages = useCallback((q: SumoRoyaleQuestion): SumoRoyaleQuestion => {
    const cleanImg =
      typeof q.image === 'string' && q.image.startsWith('data:') && q.image.length > 16000
        ? undefined
        : q.image;
    const cleanOpts = (q.options || []).map((opt) => {
      if (typeof opt !== 'string') return '';
      if (opt.includes('data:image/') && opt.length > 16000) {
        const parsed = parseOptionContent(opt);
        return parsed.text || 'Option';
      }
      return opt;
    });
    return {
      ...q,
      ...(cleanImg ? { image: cleanImg } : { image: undefined }),
      options: cleanOpts
    };
  }, []);

  const getCandidateSumoApiBases = useCallback((): string[] => {
    const localOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const hostOrigin = (hostApiOriginRef.current || '').trim().replace(/\/+$/, '');
    const bases: string[] = [];
    if (hostOrigin && /^https?:\/\//i.test(hostOrigin) && hostOrigin !== localOrigin) {
      bases.push(hostOrigin);
    }
    bases.push('');
    return bases;
  }, []);

  const fetchSumoApi = useCallback(
    async (
      path: string,
      init?: RequestInit,
      timeoutMs = 4500,
      requireExistsTrue = false
    ): Promise<{ ok: boolean; status: number; data: any; base: string }> => {
      const bases = getCandidateSumoApiBases();
      let lastResult: { ok: boolean; status: number; data: any; base: string } = {
        ok: false,
        status: 0,
        data: null,
        base: ''
      };
      for (const base of bases) {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(`${base}${path}`, {
            ...init,
            signal: controller.signal
          });
          const data = await res.json().catch(() => null);
          lastResult = { ok: res.ok, status: res.status, data, base };
          if (res.ok) {
            if (!requireExistsTrue || data?.exists === true) {
              return lastResult;
            }
          }
        } catch {
          // Try next candidate origin
        } finally {
          window.clearTimeout(timer);
        }
      }
      return lastResult;
    },
    [getCandidateSumoApiBases]
  );

  const pingLocalSumoHost = useCallback(
    (code: string): Promise<{ found: boolean; room?: any; players?: any[] }> => {
      return new Promise((resolve) => {
        if (typeof BroadcastChannel === 'undefined' || !code) {
          resolve({ found: false });
          return;
        }
        let settled = false;
        let bc: BroadcastChannel | null = null;
        try {
          bc = new BroadcastChannel(`sumo_royale_net_${code}`);
          const timer = window.setTimeout(() => {
            if (!settled) {
              settled = true;
              try {
                bc?.close();
              } catch {}
              resolve({ found: false });
            }
          }, 260);
          bc.onmessage = (ev) => {
            if (ev.data?.type === 'pong_host' && !settled) {
              settled = true;
              window.clearTimeout(timer);
              try {
                bc?.close();
              } catch {}
              resolve({
                found: true,
                room: ev.data.room,
                players: Array.isArray(ev.data.players) ? ev.data.players : undefined
              });
            }
          };
          bc.postMessage({ type: 'ping_host', roomCode: code });
        } catch {
          try {
            bc?.close();
          } catch {}
          resolve({ found: false });
        }
      });
    },
    []
  );

  const applyIncomingRoomSnapshot = useCallback(
    (r?: Partial<SumoRoyaleRoomState> | null, incomingPlayers?: any[]) => {
      if (r) {
        const incomingTs = Number(r.hostUpdatedAt || (r as any).updatedAt || 0);
        const incomingRound = typeof r.roundNumber === 'number' ? r.roundNumber : roundNumberRef.current;
        const isStrictlyStale =
          incomingTs > 0 &&
          latestAppliedRoomTsRef.current > 0 &&
          incomingTs < latestAppliedRoomTsRef.current &&
          !r.hostClosed &&
          incomingRound <= roundNumberRef.current;
        if (isStrictlyStale) {
          return;
        }
        if (incomingTs > latestAppliedRoomTsRef.current) {
          latestAppliedRoomTsRef.current = incomingTs;
        }

        if (typeof r.hostApiOrigin === 'string' && /^https?:\/\//i.test(r.hostApiOrigin)) {
          hostApiOriginRef.current = r.hostApiOrigin;
        }
        if (r.phase) setPhase(r.phase);
        if (r.matchType) setMatchType(r.matchType);
        if (typeof r.startingEnergy === 'number') setStartingEnergy(r.startingEnergy);
        if (typeof r.roundNumber === 'number') setRoundNumber(r.roundNumber);
        if (r.currentQuestion !== undefined) {
          const cleanCurr = sanitizeIncomingQuestion(r.currentQuestion, 0);
          if (cleanCurr) {
            setCurrentQuestion(cleanCurr);
          } else if (r.currentQuestion === null) {
            setCurrentQuestion(null);
          }
        }
        if (Array.isArray(r.questionPool) && r.questionPool.length > 0) {
          const cleanPool = r.questionPool
            .map((item, idx) => sanitizeIncomingQuestion(item, idx))
            .filter((item): item is SumoRoyaleQuestion => item !== null);
          if (cleanPool.length > 0) {
            setRoundQuestionPool(cleanPool);
          }
        }
        if (Array.isArray(r.matchups)) setMatchups(r.matchups);
        if (Array.isArray(r.nextMatchups)) setNextMatchups(r.nextMatchups);
        if (Array.isArray(r.teams)) setTeams(r.teams);
        if (typeof r.resultEndsAt === 'number') setResultEndsAt(r.resultEndsAt);
        if (typeof r.roundStartedAt === 'number' && r.roundStartedAt > 0) {
          setRoundStartedAt(r.roundStartedAt);
        }
      }
      if (Array.isArray(incomingPlayers)) {
        const me = incomingPlayers.find((p: any) => p && p.id === studentId);
        if (me?.kicked) {
          const kickedAt = Number(me.kickedAt || me.updatedAt || 0);
          const isStaleKick =
            kickedAt > 0 &&
            studentJoinedAtRef.current > 0 &&
            kickedAt <= studentJoinedAtRef.current + 250;
          if (!isStaleKick) {
            try { localStorage.removeItem('sumo_royale_active_session'); } catch {}
            try { sessionStorage.removeItem('sumo_royale_active_session'); } catch {}
            clearActiveSumoStudentSession();
            setHasJoinedRoom(false);
            setJoinError('You were removed from the room by the host.');
            return;
          }
        }
        const activeList = incomingPlayers.filter((p: any) => p && !p.kicked);
        // Self-heal: if this student is actively joined but missing from an incoming server/Firestore snapshot
        // (e.g. Cloud Run instance switch or brief sync miss), automatically re-register presence!
        if (
          role === 'student' &&
          hasJoinedRoomRef.current &&
          !me &&
          Date.now() - studentJoinedAtRef.current > 2000 &&
          Date.now() - lastStudentSelfHealAtRef.current > 3500
        ) {
          lastStudentSelfHealAtRef.current = Date.now();
          triggerStudentSelfHealRef.current?.();
        }
        setPlayers(activeList);
      }
    },
    [role, studentId, sanitizeIncomingQuestion]
  );

  const mirrorStudentActionToFirestore = useCallback(
    async (targetRoomCode: string, playerPayload: Record<string, any>) => {
      if (!targetRoomCode || isFirestoreQuotaExhausted()) return false;
      try {
        await setDoc(
          doc(db, 'ttt_rooms', `sumo_room_${targetRoomCode}`, 'actions', studentId),
          sanitizeForFirestore({
            ...playerPayload,
            id: studentId,
            updatedAt: Date.now()
          }),
          { merge: true }
        );
        return true;
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExhausted(err);
        }
        return false;
      }
    },
    [studentId, sanitizeForFirestore]
  );

  // Build normalized question pool (preserves exact correct option even if earlier blank options are filtered out)
  const normalizedQuestions: SumoRoyaleQuestion[] = React.useMemo(() => {
    const valid = (questions || []).filter(
      (q) => q && (q.text?.trim() || q.image) && Array.isArray(q.options)
    );
    if (valid.length > 0) {
      return valid.map((q, idx) => {
        const rawAnsIdx = typeof q.answerIndex === 'number' ? q.answerIndex : 0;
        const indexedValid = q.options
          .map((opt, oIdx) => ({
            text: typeof opt === 'string' ? opt : '',
            isCorrect: oIdx === rawAnsIdx
          }))
          .filter((entry) => entry.text.trim() !== '');

        let finalEntries = indexedValid;
        if (finalEntries.length < 2) {
          finalEntries = [
            { text: finalEntries[0]?.text || 'Option A', isCorrect: true },
            { text: 'Option B', isCorrect: false }
          ];
        } else if (finalEntries.length > 4) {
          const correctEntry = finalEntries.find((e) => e.isCorrect) || finalEntries[0];
          const distractors = finalEntries.filter((e) => e !== correctEntry).slice(0, 3);
          finalEntries = [correctEntry, ...distractors];
        }

        const resolvedAnswerIdx = Math.max(
          0,
          finalEntries.findIndex((e) => e.isCorrect)
        );
        return {
          id: q.id || `sr-q-${idx}`,
          text: q.text || 'Choose the correct answer:',
          image: q.image,
          options: finalEntries.map((e) => e.text),
          answerIndex: resolvedAnswerIdx
        };
      });
    }
    return [
      {
        id: 'default-1',
        text: 'The cat is sleeping ______ the table.',
        options: ['under', 'above', 'between', 'opposite'],
        answerIndex: 0
      },
      {
        id: 'default-2',
        text: 'Two Sumo fighters are standing ______ the circular ring.',
        options: ['inside', 'above', 'through', 'onto'],
        answerIndex: 0
      },
      {
        id: 'default-3',
        text: 'The golden trophy sits ______ the two championship flags.',
        options: ['between', 'under', 'into', 'across'],
        answerIndex: 0
      },
      {
        id: 'default-4',
        text: 'Hang the paper lantern ______ the dojo entrance.',
        options: ['above', 'inside', 'under', 'between'],
        answerIndex: 0
      }
    ];
  }, [questions]);

  const buildRoundQuestionDeck = useCallback((): SumoRoyaleQuestion[] => {
    const base = [...normalizedQuestions];
    if (questionOrder === 'random') {
      base.sort(() => Math.random() - 0.5);
    }
    return base.map((rawQ) => {
      const safeAnsIdx =
        rawQ.answerIndex >= 0 && rawQ.answerIndex < rawQ.options.length ? rawQ.answerIndex : 0;
      const tagged = rawQ.options.map((text, i) => ({
        text,
        isCorrect: i === safeAnsIdx
      }));
      tagged.sort(() => Math.random() - 0.5);
      const newAnswerIndex = Math.max(
        0,
        tagged.findIndex((t) => t.isCorrect)
      );
      return {
        ...rawQ,
        options: tagged.map((t) => t.text),
        answerIndex: newAnswerIndex
      };
    });
  }, [normalizedQuestions, questionOrder]);

  // ============================================================================
  // PAIRED DOJO TEAMS HELPERS (Strictly Even Pairs: 2, 4, 6, 8... + Manual Move Safe!)
  // ============================================================================
  const syncTeamCaptains = useCallback(
    (teamList: SumoRoyaleTeam[], playerList: SumoRoyalePlayer[]): SumoRoyaleTeam[] => {
      if (isPushWars) {
        return teamList.map((team, idx) => ({
          ...team,
          character: idx % 2 === 0 ? 'warrior_mouse' : 'ninja_mouse'
        }));
      }
      return teamList.map((team) => {
        const members = playerList.filter((p) => !p.kicked && p.teamId === team.id);
        const captain = members.find((m) => !m.isBot) || members[0];
        return {
          ...team,
          character: captain?.character
            ? resolveSumoFighterKey(captain.character)
            : resolveSumoFighterKey(team.character)
        };
      });
    },
    [isPushWars]
  );

  const ensurePairedTeams = useCallback(
    (
      existingTeams: SumoRoyaleTeam[],
      energyPerTeam: number,
      targetEvenCount?: number
    ): SumoRoyaleTeam[] => {
      if (isPushWars) {
        const blueExisting = existingTeams[0];
        const pinkExisting = existingTeams[1];
        return [
          {
            id: blueExisting?.id || 'team_blue',
            name: blueExisting?.name || 'Blue Team',
            character: 'warrior_mouse',
            colorHex: '#2f96ff',
            bgClass: 'from-sky-500 to-blue-600',
            borderClass: 'border-sky-400',
            energy:
              typeof blueExisting?.energy === 'number' ? blueExisting.energy : energyPerTeam,
            maxEnergy:
              typeof blueExisting?.maxEnergy === 'number' ? blueExisting.maxEnergy : energyPerTeam,
            eliminated: Boolean(blueExisting?.eliminated),
            wins: blueExisting?.wins || 0
          },
          {
            id: pinkExisting?.id || 'team_pink',
            name: pinkExisting?.name || 'Pink Team',
            character: 'ninja_mouse',
            colorHex: '#ff58a8',
            bgClass: 'from-pink-500 to-rose-500',
            borderClass: 'border-pink-400',
            energy:
              typeof pinkExisting?.energy === 'number' ? pinkExisting.energy : energyPerTeam,
            maxEnergy:
              typeof pinkExisting?.maxEnergy === 'number' ? pinkExisting.maxEnergy : energyPerTeam,
            eliminated: Boolean(pinkExisting?.eliminated),
            wins: pinkExisting?.wins || 0
          }
        ];
      }
      let desired =
        typeof targetEvenCount === 'number'
          ? targetEvenCount
          : existingTeams.length >= 2
          ? existingTeams.length
          : 2;
      if (desired < 2) desired = 2;
      if (desired % 2 !== 0) desired += 1;
      desired = Math.min(MAX_DOJO_TEAMS, desired);

      const next: SumoRoyaleTeam[] = [];
      for (let i = 0; i < desired; i++) {
        if (existingTeams[i]) {
          next.push({
            ...existingTeams[i],
            energy:
              typeof existingTeams[i].energy === 'number'
                ? existingTeams[i].energy
                : energyPerTeam,
            maxEnergy:
              typeof existingTeams[i].maxEnergy === 'number'
                ? existingTeams[i].maxEnergy
                : energyPerTeam
          });
        } else {
          const preset = buildTeamPresetAtIndex(i);
          next.push({
            ...preset,
            energy: energyPerTeam,
            maxEnergy: energyPerTeam,
            eliminated: false,
            wins: 0
          });
        }
      }
      return next;
    },
    [isPushWars]
  );

  const assignUnassignedPlayersToTeams = useCallback(
    (
      currentPlayers: SumoRoyalePlayer[],
      currentTeams: SumoRoyaleTeam[],
      energyPerTeam: number,
      preferAliveOnly = false
    ): { updatedPlayers: SumoRoyalePlayer[]; updatedTeams: SumoRoyaleTeam[] } => {
      const pairedTeams = ensurePairedTeams(currentTeams, energyPerTeam);
      const validIds = new Set(pairedTeams.map((t) => t.id));
      const aliveTeams = pairedTeams.filter((t) => !t.eliminated && t.energy > 0);
      const candidateTeams = preferAliveOnly && aliveTeams.length > 0 ? aliveTeams : pairedTeams;

      const counts = new Map<string, number>();
      candidateTeams.forEach((t) => counts.set(t.id, 0));
      currentPlayers.forEach((p) => {
        if (!p.kicked && p.teamId && counts.has(p.teamId)) {
          counts.set(p.teamId, (counts.get(p.teamId) || 0) + 1);
        }
      });

      const updatedPlayers = currentPlayers.map((p) => {
        if (p.kicked) return p;
        const hasValidTeam = Boolean(p.teamId && validIds.has(p.teamId));
        if (hasValidTeam) return p;
        let smallestTeam = candidateTeams[0];
        let minCount = Infinity;
        candidateTeams.forEach((t) => {
          const c = counts.get(t.id) || 0;
          if (c < minCount) {
            minCount = c;
            smallestTeam = t;
          }
        });
        counts.set(smallestTeam.id, (counts.get(smallestTeam.id) || 0) + 1);
        return { ...p, teamId: smallestTeam.id };
      });

      return {
        updatedPlayers,
        updatedTeams: syncTeamCaptains(pairedTeams, updatedPlayers)
      };
    },
    [ensurePairedTeams, syncTeamCaptains]
  );

  const computeAutoBalancedTeams = useCallback(
    (
      currentPlayers: SumoRoyalePlayer[],
      energyPerTeam: number,
      shuffleOrder = false,
      explicitTeamCount?: number
    ): { updatedPlayers: SumoRoyalePlayer[]; updatedTeams: SumoRoyaleTeam[] } => {
      const existingEven =
        typeof explicitTeamCount === 'number'
          ? explicitTeamCount
          : teamsRef.current.length >= 2
          ? teamsRef.current.length
          : 2;
      const pairedTeams = ensurePairedTeams(teamsRef.current, energyPerTeam, existingEven);

      const activeList = currentPlayers.filter((p) => !p.kicked);
      if (activeList.length === 0) {
        return { updatedPlayers: currentPlayers, updatedTeams: pairedTeams };
      }

      // If not shuffling and teams already exist, only place unassigned players without breaking manual moves
      if (!shuffleOrder && teamsRef.current.length >= 2) {
        return assignUnassignedPlayersToTeams(currentPlayers, pairedTeams, energyPerTeam, false);
      }

      const orderedPlayers = shuffleOrder
        ? [...activeList].sort(() => Math.random() - 0.5)
        : [...activeList];

      const assignmentMap = new Map<string, string>();
      orderedPlayers.forEach((p, idx) => {
        const assignedTeam = pairedTeams[idx % pairedTeams.length];
        assignmentMap.set(p.id, assignedTeam.id);
      });

      const nextPlayers = currentPlayers.map((p) => ({
        ...p,
        teamId: assignmentMap.get(p.id) || pairedTeams[0].id
      }));

      const freshTeams = pairedTeams.map((t) => ({
        ...t,
        energy: energyPerTeam,
        maxEnergy: energyPerTeam,
        eliminated: false,
        wins: 0
      }));

      return {
        updatedPlayers: nextPlayers,
        updatedTeams: syncTeamCaptains(freshTeams, nextPlayers)
      };
    },
    [ensurePairedTeams, assignUnassignedPlayersToTeams, syncTeamCaptains]
  );

  // ============================================================================
  // LIVE DOHYO FIGHT & DIRECT HP RECALCULATION HELPER
  // ============================================================================
  const recomputeLiveMatchups = useCallback(
    (
      currentMatchups: SumoRoyaleMatchup[],
      currentPlayers: SumoRoyalePlayer[],
      currentRound: number
    ): SumoRoyaleMatchup[] => {
      const getContenderStats = (contenderId: string) => {
        if (matchType === 'solo') {
          const p = currentPlayers.find((pl) => pl.id === contenderId);
          if (!p || p.answeredRound !== currentRound) {
            return { pushes: 0, wrong: 0, spam: 0, lastPushAt: 0 };
          }
          return {
            pushes: p.roundPushes || 0,
            wrong: p.roundWrong || 0,
            spam: p.roundSpam || 0,
            lastPushAt: p.lastPushAt || 0
          };
        } else {
          const members = currentPlayers.filter(
            (pl) => pl.teamId === contenderId && !pl.kicked && pl.answeredRound === currentRound
          );
          const pushes = members.reduce((sum, m) => sum + (m.roundPushes || 0), 0);
          const wrong = members.reduce((sum, m) => sum + (m.roundWrong || 0), 0);
          const spam = members.reduce((sum, m) => sum + (m.roundSpam || 0), 0);
          const lastPushAt = members.reduce(
            (latest, m) => Math.max(latest, m.lastPushAt || 0),
            0
          );
          return { pushes, wrong, spam, lastPushAt };
        }
      };

      return currentMatchups.map((m) => {
        if (m.isBye || !m.rightId) {
          return {
            ...m,
            battlePos: 50,
            leftHp: 100,
            rightHp: 100,
            leftPushes: 0,
            rightPushes: 0,
            winnerId: m.leftId,
            reason: 'bye'
          };
        }

        const leftStats = getContenderStats(m.leftId);
        const rightStats = getContenderStats(m.rightId);
        const leftSelfPenalties = leftStats.wrong + leftStats.spam;
        const rightSelfPenalties = rightStats.wrong + rightStats.spam;

        // If a K.O. already occurred in this arena, lock the K.O. HP & winner
        if (m.ringOutWinnerId) {
          const leftKoWon = m.ringOutWinnerId === m.leftId;
          return {
            ...m,
            leftPushes: leftStats.pushes,
            rightPushes: rightStats.pushes,
            leftHp: leftKoWon
              ? Math.max(1, computeRemainingHp(rightStats.pushes + leftSelfPenalties, matchType))
              : 0,
            rightHp: leftKoWon
              ? 0
              : Math.max(1, computeRemainingHp(leftStats.pushes + rightSelfPenalties, matchType)),
            battlePos: leftKoWon ? 85 : 15
          };
        }

        if (isPushWars) {
          // Equal 5 pushes from middle on every round (35 / 5 = 7 exact step per push)
          const pushStep = 35 / PUSH_WARS_PUSHES_TO_WIN;
          const netDiff = leftStats.pushes - rightStats.pushes;
          const rawPos = 50 + netDiff * pushStep;
          const clampedPos =
            rawPos >= 84.9 ? 85 : rawPos <= 15.1 ? 15 : Math.max(15, Math.min(85, rawPos));

          let ringOutWinnerId: string | null = null;
          if (clampedPos >= 85) {
            ringOutWinnerId = m.leftId;
          } else if (clampedPos <= 15) {
            ringOutWinnerId = m.rightId;
          }

          let lastPusher: 'left' | 'right' | null = m.lastPusher || null;
          let lastPushAt = m.lastPushAt || 0;
          if (leftStats.lastPushAt > rightStats.lastPushAt && leftStats.lastPushAt > 0) {
            lastPusher = 'left';
            lastPushAt = leftStats.lastPushAt;
          } else if (rightStats.lastPushAt > leftStats.lastPushAt && rightStats.lastPushAt > 0) {
            lastPusher = 'right';
            lastPushAt = rightStats.lastPushAt;
          }

          const bluePct = Math.round(((clampedPos - 15) / 70) * 100);
          return {
            ...m,
            battlePos: ringOutWinnerId ? (ringOutWinnerId === m.leftId ? 85 : 15) : clampedPos,
            leftHp: ringOutWinnerId === m.rightId ? 0 : Math.max(0, Math.min(100, bluePct)),
            rightHp: ringOutWinnerId === m.leftId ? 0 : Math.max(0, Math.min(100, 100 - bluePct)),
            leftPushes: Math.round(leftStats.pushes * 10) / 10,
            rightPushes: Math.round(rightStats.pushes * 10) / 10,
            lastPusher,
            lastPushAt,
            ringOutWinnerId
          };
        }

        // Tournament-parity HP deduction: -10 HP per opponent hit, -10 HP per own wrong answer, -10 HP per own repeated/spam press!
        const leftHp = computeRemainingHp(rightStats.pushes + leftSelfPenalties, matchType);
        const rightHp = computeRemainingHp(leftStats.pushes + rightSelfPenalties, matchType);

        const netDiff = (leftHp - rightHp) / 10;
        const rawPos = 50 + netDiff * getPushStepPercent(matchType);
        const clampedPos = Math.max(15, Math.min(85, rawPos));

        let ringOutWinnerId: string | null = null;
        if (rightHp <= 0 && leftHp > 0) {
          ringOutWinnerId = m.leftId;
        } else if (leftHp <= 0 && rightHp > 0) {
          ringOutWinnerId = m.rightId;
        } else if (leftHp <= 0 && rightHp <= 0) {
          ringOutWinnerId =
            leftStats.pushes > rightStats.pushes
              ? m.leftId
              : rightStats.pushes > leftStats.pushes
              ? m.rightId
              : (leftStats.lastPushAt || 9999999999999) <= (rightStats.lastPushAt || 9999999999999)
              ? m.leftId
              : m.rightId;
        }

        let lastPusher: 'left' | 'right' | null = m.lastPusher || null;
        let lastPushAt = m.lastPushAt || 0;
        if (leftStats.lastPushAt > rightStats.lastPushAt && leftStats.lastPushAt > 0) {
          lastPusher = 'left';
          lastPushAt = leftStats.lastPushAt;
        } else if (rightStats.lastPushAt > leftStats.lastPushAt && rightStats.lastPushAt > 0) {
          lastPusher = 'right';
          lastPushAt = rightStats.lastPushAt;
        }

        return {
          ...m,
          battlePos: ringOutWinnerId ? (ringOutWinnerId === m.leftId ? 85 : 15) : clampedPos,
          leftHp: ringOutWinnerId === m.rightId ? 0 : leftHp,
          rightHp: ringOutWinnerId === m.leftId ? 0 : rightHp,
          leftPushes: leftStats.pushes,
          rightPushes: rightStats.pushes,
          lastPusher,
          lastPushAt,
          ringOutWinnerId
        };
      });
    },
    [matchType, isPushWars]
  );

  // ============================================================================
  // HOST & STUDENT REAL-TIME SYNC (SERVER + BROADCASTCHANNEL + FIRESTORE)
  // ============================================================================
  const pushHostStateToServer = useCallback(
    async (
      overrideRoom?: Partial<SumoRoyaleRoomState>,
      overridePlayers?: SumoRoyalePlayer[],
      replacePlayers = false,
      forceFirestore = false
    ) => {
      if (role !== 'host') return;
      const localOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const pushNowMs = Date.now();
      const roomPayload: SumoRoyaleRoomState = {
        roomCode,
        title: gameTitle || (isPushWars ? 'Push Wars Royale' : 'Hamster Combat Royale'),
        matchType,
        startingEnergy,
        questionOrder,
        phase: overrideRoom?.phase ?? phaseRef.current,
        roundNumber: overrideRoom?.roundNumber ?? roundNumberRef.current,
        roundDurationMs,
        roundStartedAt: overrideRoom?.roundStartedAt ?? roundStartedAtRef.current,
        currentQuestion:
          overrideRoom?.currentQuestion !== undefined
            ? overrideRoom.currentQuestion
            : currentQuestionRef.current,
        questionPool:
          overrideRoom?.questionPool !== undefined
            ? overrideRoom.questionPool
            : roundQuestionPoolRef.current,
        matchups: overrideRoom?.matchups ?? matchupsRef.current,
        nextMatchups:
          overrideRoom?.nextMatchups !== undefined
            ? overrideRoom.nextMatchups
            : nextMatchupsRef.current,
        resultEndsAt:
          overrideRoom?.resultEndsAt !== undefined
            ? overrideRoom.resultEndsAt
            : resultEndsAtRef.current,
        teams: overrideRoom?.teams ?? teamsRef.current,
        hostUpdatedAt: pushNowMs,
        hostClosed: overrideRoom?.hostClosed ?? false,
        hostApiOrigin: localOrigin
      };

      const playersPayload = overridePlayers ?? playersRef.current;
      const reqSeq = hostSyncSeqRef.current;

      // 1. Broadcast to same-browser tabs immediately
      try {
        broadcastChannelRef.current?.postMessage({
          type: 'host_state_update',
          room: roomPayload,
          players: playersPayload
        });
      } catch {}

      // 1b. Ultra-low-ping Classroom LAN P2P (~2-10ms) + TCP_NODELAY WebSocket (~20-45ms) broadcast
      const sentRealtime = Boolean(
        sumoRealtimeRef.current?.broadcastFromHost({
          type: 'host_state',
          roomCode,
          room: roomPayload,
          players: playersPayload,
          replacePlayers,
          serverNow: pushNowMs
        })
      );

      // 2. Push to authoritative Express HTTP endpoint only when realtime link is offline or on lifecycle/replace syncs
      const needsHttpSync =
        !sentRealtime ||
        replacePlayers ||
        Boolean(roomPayload.hostClosed) ||
        roomPayload.phase !== lastFirestoreHostPhaseRef.current;

      if (needsHttpSync) {
        const pushController = new AbortController();
        const pushTimer = window.setTimeout(() => pushController.abort(), 4500);
        try {
          const res = await fetch(`/api/sumo/room/${encodeURIComponent(roomCode)}/room`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: pushController.signal,
            body: JSON.stringify({
              room: roomPayload,
              players: playersPayload,
              replacePlayers
            })
          });
        if (res.ok && !replacePlayers && reqSeq === hostSyncSeqRef.current) {
          const data = await res.json();
          if (Array.isArray(data?.players)) {
            // Merge only newer human identity/pushes from server; NEVER revert host's authoritative energy, elimination, or bot state!
            const remotePlayers: SumoRoyalePlayer[] = data.players.filter((p: any) => !p.kicked);
            const map = new Map<string, SumoRoyalePlayer>();
            playersRef.current.forEach((p) => map.set(p.id, p));
            let changed = false;

            remotePlayers.forEach((rp) => {
              const local = map.get(rp.id);
              if (!local) {
                if (!rp.isBot) {
                  map.set(rp.id, {
                    ...rp,
                    character: resolveSumoFighterKey(rp.character),
                    energy: startingEnergy,
                    maxEnergy: startingEnergy,
                    eliminated: false,
                    wins: 0,
                    correctCount: 0,
                    totalTimeMs: 0,
                    roundPushes: 0,
                    roundWrong: 0,
                    roundSpam: 0
                  });
                  changed = true;
                }
              } else if (!local.isBot) {
                const remoteChar = rp.character ? resolveSumoFighterKey(rp.character) : local.character;
                const remoteCharTs = Number(rp.characterUpdatedAt || 0);
                const localCharTs = Number(local.characterUpdatedAt || 0);
                const useRemoteIdentity =
                  remoteCharTs > localCharTs ||
                  (remoteChar !== local.character && remoteCharTs >= localCharTs);
                const nextChar = useRemoteIdentity ? remoteChar : local.character;
                const nextName = useRemoteIdentity && rp.name ? rp.name : local.name;

                const canPlay = !local.eliminated && local.energy > 0;
                const isCurrentRound =
                  phaseRef.current === 'QUESTION' &&
                  canPlay &&
                  rp.answeredRound === roundNumberRef.current;
                const nextPushes = isCurrentRound
                  ? Math.max(local.roundPushes || 0, rp.roundPushes || 0)
                  : local.roundPushes || 0;
                const nextWrong = isCurrentRound
                  ? Math.max(local.roundWrong || 0, rp.roundWrong || 0)
                  : local.roundWrong || 0;
                const nextSpam = isCurrentRound
                  ? Math.max(local.roundSpam || 0, rp.roundSpam || 0)
                  : local.roundSpam || 0;
                const nextLastPushAt = isCurrentRound
                  ? Math.max(local.lastPushAt || 0, rp.lastPushAt || 0)
                  : local.lastPushAt || 0;

                if (
                  nextChar !== local.character ||
                  nextName !== local.name ||
                  nextPushes !== (local.roundPushes || 0) ||
                  nextWrong !== (local.roundWrong || 0) ||
                  nextSpam !== (local.roundSpam || 0) ||
                  nextLastPushAt !== (local.lastPushAt || 0)
                ) {
                  map.set(rp.id, {
                    ...local,
                    name: nextName,
                    character: nextChar,
                    characterUpdatedAt: Math.max(localCharTs, remoteCharTs),
                    answeredRound: isCurrentRound ? rp.answeredRound : local.answeredRound,
                    roundPushes: nextPushes,
                    roundWrong: nextWrong,
                    roundSpam: nextSpam,
                    lastPushAt: nextLastPushAt,
                    streak: isCurrentRound ? (rp.streak ?? local.streak ?? 0) : local.streak ?? 0,
                    shield: isCurrentRound ? Boolean(rp.shield ?? local.shield) : Boolean(local.shield)
                  });
                  changed = true;
                }
              }
            });

            if (changed && reqSeq === hostSyncSeqRef.current) {
              const mergedList = Array.from(map.values());
              playersRef.current = mergedList;
              setPlayers(mergedList);
            }
          }
        }
        } catch {} finally {
          window.clearTimeout(pushTimer);
        }
      }

      // 3. Mirror full serializable room snapshot + hostApiOrigin to Firestore for cross-origin/multi-instance discovery & fallback
      const nowMs = Date.now();
      const firestoreCadenceMs = sumoRealtimeHealthyRef.current ? 6500 : 1200;
      const shouldWriteFirestore =
        forceFirestore ||
        Boolean(roomPayload.hostClosed) ||
        replacePlayers ||
        roomPayload.phase !== lastFirestoreHostPhaseRef.current ||
        nowMs - lastFirestoreHostWriteAtRef.current >= firestoreCadenceMs;

      if (shouldWriteFirestore && !isFirestoreQuotaExhausted()) {
        lastFirestoreHostWriteAtRef.current = nowMs;
        lastFirestoreHostPhaseRef.current = roomPayload.phase;
        const rawDocPayload = sanitizeForFirestore({
          ...roomPayload,
          isUninitialized: Boolean(roomPayload.hostClosed),
          hostClosed: Boolean(roomPayload.hostClosed),
          players: playersPayload,
          updatedAt: nowMs
        });
        let docPayloadToWrite = rawDocPayload;
        try {
          if (JSON.stringify(rawDocPayload).length > 720000) {
            docPayloadToWrite = sanitizeForFirestore({
              ...rawDocPayload,
              currentQuestion: rawDocPayload.currentQuestion
                ? stripOversizedInlineImages(rawDocPayload.currentQuestion)
                : null,
              questionPool: Array.isArray(rawDocPayload.questionPool)
                ? rawDocPayload.questionPool.map(stripOversizedInlineImages)
                : []
            });
          }
        } catch {}

        try {
          await setDoc(
            doc(db, 'ttt_rooms', `sumo_room_${roomCode}`),
            docPayloadToWrite,
            { merge: true }
          );
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExhausted(err);
          } else {
            // Retry with compact text-safe question pool in case oversized inline images triggered a 1MiB document error
            try {
              const compactRetry = sanitizeForFirestore({
                ...rawDocPayload,
                currentQuestion: rawDocPayload.currentQuestion
                  ? stripOversizedInlineImages(rawDocPayload.currentQuestion)
                  : null,
                questionPool: Array.isArray(rawDocPayload.questionPool)
                  ? rawDocPayload.questionPool.slice(0, 40).map(stripOversizedInlineImages)
                  : []
              });
              await setDoc(
                doc(db, 'ttt_rooms', `sumo_room_${roomCode}`),
                compactRetry,
                { merge: true }
              );
            } catch (retryErr) {
              if (isFirestoreQuotaError(retryErr)) {
                markFirestoreQuotaExhausted(retryErr);
              }
            }
          }
        }
      }
    },
    [
      role,
      roomCode,
      gameTitle,
      matchType,
      startingEnergy,
      questionOrder,
      roundDurationMs,
      sanitizeForFirestore,
      stripOversizedInlineImages
    ]
  );

  // Setup BroadcastChannel for instant local tab discovery & updates
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined' || !roomCode) return;
    const channelName = `sumo_royale_net_${roomCode}`;
    const bc = new BroadcastChannel(channelName);
    broadcastChannelRef.current = bc;

    bc.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg) return;
      if (role === 'host' && msg.type === 'ping_host') {
        bc.postMessage({
          type: 'pong_host',
          roomCode,
          room: {
            roomCode,
            title: gameTitle || (isPushWars ? 'Push Wars Royale' : 'Hamster Combat Royale'),
            matchType,
            startingEnergy,
            questionOrder,
            phase: phaseRef.current,
            roundNumber: roundNumberRef.current,
            roundDurationMs,
            roundStartedAt: roundStartedAtRef.current,
            currentQuestion: currentQuestionRef.current,
            questionPool: roundQuestionPoolRef.current,
            matchups: matchupsRef.current,
            nextMatchups: nextMatchupsRef.current,
            resultEndsAt: resultEndsAtRef.current,
            teams: teamsRef.current,
            hostUpdatedAt: Date.now(),
            hostApiOrigin: typeof window !== 'undefined' ? window.location.origin : ''
          },
          players: playersRef.current
        });
      } else if (role === 'host' && msg.type === 'student_join' && msg.player?.id) {
        const rp = msg.player as SumoRoyalePlayer;
        const cleanChar = resolveSumoFighterKey(rp.character);
        const charTs = Number(rp.characterUpdatedAt || Date.now());
        const exists = playersRef.current.some((p) => p.id === rp.id);
        let nextList: SumoRoyalePlayer[] = exists
          ? playersRef.current.map((p) =>
              p.id === rp.id
                ? {
                    ...p,
                    name: rp.name || p.name,
                    character: cleanChar,
                    characterUpdatedAt: Math.max(Number(p.characterUpdatedAt || 0), charTs),
                    answerHistory: mergePlayerAnswerHistory(p.answerHistory, rp.answerHistory),
                    ...(phaseRef.current === 'QUESTION' &&
                    rp.answeredRound === roundNumberRef.current
                      ? {
                          answeredRound: rp.answeredRound,
                          roundPushes: Math.max(p.roundPushes || 0, rp.roundPushes || 0),
                          roundWrong: Math.max(p.roundWrong || 0, rp.roundWrong || 0),
                          roundSpam: Math.max(p.roundSpam || 0, rp.roundSpam || 0),
                          lastPushAt: Math.max(p.lastPushAt || 0, rp.lastPushAt || 0),
                          streak: rp.streak ?? p.streak ?? 0,
                          shield: Boolean(rp.shield ?? p.shield)
                        }
                      : {})
                  }
                : p
            )
          : [
              ...playersRef.current,
              {
                ...rp,
                character: cleanChar,
                characterUpdatedAt: charTs,
                answeredRound:
                  phaseRef.current === 'QUESTION' ? roundNumberRef.current : 0,
                energy: startingEnergy,
                maxEnergy: startingEnergy,
                eliminated: false,
                wins: 0,
                correctCount: 0,
                wrongCount: 0,
                answerHistory: mergePlayerAnswerHistory(undefined, rp.answerHistory),
                totalTimeMs: 0,
                roundPushes: 0,
                roundWrong: 0,
                roundSpam: 0
              }
            ];
        if (matchType === 'teams') {
          const inActive = phaseRef.current !== 'LOBBY' && phaseRef.current !== 'SETTINGS';
          const assigned = assignUnassignedPlayersToTeams(
            nextList,
            teamsRef.current,
            startingEnergy,
            inActive
          );
          nextList = assigned.updatedPlayers;
          teamsRef.current = assigned.updatedTeams;
          setTeams(assigned.updatedTeams);
          playersRef.current = nextList;
          setPlayers(nextList);
          pushHostStateToServer({ teams: assigned.updatedTeams }, nextList);
        } else {
          playersRef.current = nextList;
          setPlayers(nextList);
          pushHostStateToServer(undefined, nextList);
        }
      } else if (role === 'student' && msg.type === 'host_state_update') {
        applyIncomingRoomSnapshot(msg.room, msg.players);
      }
    };

    return () => {
      try {
        bc.close();
      } catch {}
      broadcastChannelRef.current = null;
    };
  }, [
    roomCode,
    role,
    gameTitle,
    matchType,
    startingEnergy,
    questionOrder,
    roundDurationMs,
    assignUnassignedPlayersToTeams,
    applyIncomingRoomSnapshot,
    pushHostStateToServer
  ]);

  // Host polling loop: fetch joined students & live answers every 350ms (Express + Firestore actions bridge) with strict sequence guards
  useEffect(() => {
    if (role !== 'host') return;

    // Only auto-push on SETTINGS/LOBBY mount; active match transitions explicitly push their own exact state
    if (phase === 'SETTINGS' || phase === 'LOBBY') {
      pushHostStateToServer(undefined, undefined, false, true);
    }

    const mergeRemoteHumanPlayers = (remotePlayers: SumoRoyalePlayer[]) => {
      if (!remotePlayers || remotePlayers.length === 0) return;
      const map = new Map<string, SumoRoyalePlayer>();
      playersRef.current.forEach((p) => map.set(p.id, p));

      let hasNewLateJoiner = false;
      let hasAnyUpdate = false;

      remotePlayers.forEach((rp) => {
        if (!rp || !rp.id || rp.kicked) return;
        const local = map.get(rp.id);
        if (!local) {
          if (!rp.isBot) {
            hasNewLateJoiner = true;
            hasAnyUpdate = true;
            map.set(rp.id, {
              ...rp,
              character: resolveSumoFighterKey(rp.character),
              characterUpdatedAt: Number(rp.characterUpdatedAt || Date.now()),
              answeredRound:
                phaseRef.current === 'QUESTION' ? roundNumberRef.current : 0,
              energy: startingEnergy,
              maxEnergy: startingEnergy,
              eliminated: false,
              wins: 0,
              correctCount: 0,
              wrongCount: 0,
              answerHistory: mergePlayerAnswerHistory(undefined, rp.answerHistory),
              totalTimeMs: 0,
              roundPushes: 0,
              roundWrong: 0,
              roundSpam: 0
            });
          }
        } else if (!local.isBot) {
          // Never overwrite Host's authoritative energy, elimination, wins, or bot state!
          const canPlay = !local.eliminated && local.energy > 0;
          const isCurrentRound =
            phaseRef.current === 'QUESTION' &&
            canPlay &&
            rp.answeredRound === roundNumberRef.current;
          const nextPushes = isCurrentRound
            ? Math.max(local.roundPushes || 0, rp.roundPushes || 0)
            : local.roundPushes || 0;
          const nextWrong = isCurrentRound
            ? Math.max(local.roundWrong || 0, rp.roundWrong || 0)
            : local.roundWrong || 0;
          const nextSpam = isCurrentRound
            ? Math.max(local.roundSpam || 0, rp.roundSpam || 0)
            : local.roundSpam || 0;
          const nextLastPushAt = isCurrentRound
            ? Math.max(local.lastPushAt || 0, rp.lastPushAt || 0)
            : local.lastPushAt || 0;

          const remoteChar = rp.character ? resolveSumoFighterKey(rp.character) : local.character;
          const remoteCharTs = Number(rp.characterUpdatedAt || 0);
          const localCharTs = Number(local.characterUpdatedAt || 0);
          const useRemoteIdentity =
            remoteCharTs > localCharTs ||
            (remoteChar !== local.character && remoteCharTs >= localCharTs);
          const nextName = useRemoteIdentity && rp.name ? rp.name : local.name;
          const nextChar = useRemoteIdentity ? remoteChar : local.character;
          const mergedHistory = mergePlayerAnswerHistory(local.answerHistory, rp.answerHistory);

          if (
            nextName !== local.name ||
            nextChar !== local.character ||
            nextPushes !== (local.roundPushes || 0) ||
            nextWrong !== (local.roundWrong || 0) ||
            nextSpam !== (local.roundSpam || 0) ||
            nextLastPushAt !== (local.lastPushAt || 0) ||
            mergedHistory.length !== (local.answerHistory?.length || 0)
          ) {
            hasAnyUpdate = true;
          }

          map.set(rp.id, {
            ...local,
            name: nextName,
            character: nextChar,
            characterUpdatedAt: Math.max(localCharTs, remoteCharTs),
            answeredRound: isCurrentRound ? rp.answeredRound : local.answeredRound,
            roundPushes: nextPushes,
            roundWrong: nextWrong,
            roundSpam: nextSpam,
            lastPushAt: nextLastPushAt,
            answerHistory: mergedHistory,
            streak: isCurrentRound ? (rp.streak ?? local.streak ?? 0) : 0,
            shield: isCurrentRound ? Boolean(rp.shield ?? local.shield) : false
          });
        }
      });

      let mergedPlayers = Array.from(map.values());
      // Auto-assign any new/late-joining player in Combat Teams mode to the smallest active squad without reshuffling others
      if (matchType === 'teams') {
        const validTeamIds = new Set(teamsRef.current.map((t) => t.id));
        const needsTeam = mergedPlayers.some((p) => !p.teamId || !validTeamIds.has(p.teamId));
        if (needsTeam && teamsRef.current.length >= 2) {
          const inActive = phaseRef.current !== 'LOBBY' && phaseRef.current !== 'SETTINGS';
          const assigned = assignUnassignedPlayersToTeams(
            mergedPlayers,
            teamsRef.current,
            startingEnergy,
            inActive
          );
          mergedPlayers = assigned.updatedPlayers;
          teamsRef.current = assigned.updatedTeams;
          setTeams(assigned.updatedTeams);
          hasNewLateJoiner = true;
          hasAnyUpdate = true;
        }
      }

      if (hasAnyUpdate) {
        playersRef.current = mergedPlayers;
        setPlayers(mergedPlayers);
      }

      // If in active 1-minute QUESTION arena bout, recompute live HP/battlePos and broadcast when changed
      if (phaseRef.current === 'QUESTION') {
        const prevTotalPushes = matchupsRef.current.reduce(
          (sum, m) => sum + (m.leftPushes || 0) + (m.rightPushes || 0),
          0
        );
        const prevRingOuts = matchupsRef.current.filter((m) => Boolean(m.ringOutWinnerId)).length;
        const updatedMatchups = recomputeLiveMatchups(
          matchupsRef.current,
          mergedPlayers,
          roundNumberRef.current
        );
        const nextTotalPushes = updatedMatchups.reduce(
          (sum, m) => sum + (m.leftPushes || 0) + (m.rightPushes || 0),
          0
        );
        const nextRingOuts = updatedMatchups.filter((m) => Boolean(m.ringOutWinnerId)).length;
        if (nextTotalPushes > prevTotalPushes) {
          playRoyaleSFX('taiko', soundMuted);
        }
        if (nextTotalPushes !== prevTotalPushes || nextRingOuts !== prevRingOuts || hasNewLateJoiner) {
          matchupsRef.current = updatedMatchups;
          setMatchups(updatedMatchups);
          pushHostStateToServer(
            { matchups: updatedMatchups, teams: teamsRef.current },
            mergedPlayers,
            false,
            hasNewLateJoiner
          );
        }
      } else if (hasNewLateJoiner && phaseRef.current === 'CLASH_RESULT') {
        let nextPreview = nextMatchupsRef.current;
        if (matchType === 'solo') {
          const built = buildMatchupsForNextRound(
            roundNumberRef.current + 1,
            mergedPlayers,
            teamsRef.current,
            'solo'
          );
          nextPreview = built.matchups;
          nextMatchupsRef.current = nextPreview;
          setNextMatchups(nextPreview);
        }
        pushHostStateToServer(
          { teams: teamsRef.current, nextMatchups: nextPreview },
          mergedPlayers,
          false,
          true
        );
      } else if (hasNewLateJoiner && phaseRef.current !== 'SETTINGS') {
        pushHostStateToServer({ teams: teamsRef.current }, mergedPlayers, false, true);
      }
    };

    hostMergeRemotePlayersRef.current = mergeRemoteHumanPlayers;

    // Primary Ultra-Low-Ping Transport: Classroom LAN WebRTC P2P (~2-10ms) + /ws/sumo WebSocket
    const hostRealtime = new ClassroomRealtimeClient({
      wsPath: '/ws/sumo',
      roomCode,
      peerId: hostPeerIdRef.current,
      isHost: true,
      onMessage: (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'student_action' && msg.player && msg.player.id && !msg.player.kicked) {
          hostMergeRemotePlayersRef.current?.([msg.player]);
        }
      },
      onConnectionChange: (st) => {
        sumoRealtimeHealthyRef.current = st.wsOpen || st.lanPeers > 0;
        if (st.wsOpen) {
          pushHostStateToServer();
        }
      }
    });
    sumoRealtimeRef.current = hostRealtime;
    hostRealtime.connect();

    // Live Firestore actions subcollection listener for instant cross-instance student joins & answers
    let unsubActionsFirestore: (() => void) | null = null;
    if (!isFirestoreQuotaExhausted()) {
      try {
        unsubActionsFirestore = onSnapshot(
          collection(db, 'ttt_rooms', `sumo_room_${roomCode}`, 'actions'),
          (actionsSnap) => {
            if (actionsSnap.empty) return;
            const fsPlayers: SumoRoyalePlayer[] = [];
            actionsSnap.forEach((docSnap) => {
              const d = docSnap.data() as any;
              if (d && (d.id || docSnap.id) && !d.kicked) {
                fsPlayers.push({ ...d, id: d.id || docSnap.id });
              }
            });
            if (fsPlayers.length > 0) {
              mergeRemoteHumanPlayers(fsPlayers);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExhausted(err);
            }
          }
        );
      } catch {}
    }

    const pollHostExpress = async (forceNow = false) => {
      if (hostPollInFlightRef.current) return;
      // When LAN P2P or WebSocket is healthy, skip 650ms HTTP polling storms (run gentle 6s safety sync only)
      const nowPollMs = Date.now();
      if (
        !forceNow &&
        sumoRealtimeHealthyRef.current &&
        nowPollMs - lastHostSafetyPollAtRef.current < 6000
      ) {
        return;
      }
      lastHostSafetyPollAtRef.current = nowPollMs;
      hostPollInFlightRef.current = true;
      const pollSeq = hostSyncSeqRef.current;
      const pollPhase = phaseRef.current;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch(`/api/sumo/room/${encodeURIComponent(roomCode)}`, {
          signal: controller.signal
        });
        if (res.ok) {
          const data = await res.json();
          // Discard stale poll if an authoritative host transition occurred while GET was in-flight
          if (pollSeq !== hostSyncSeqRef.current || pollPhase !== phaseRef.current) {
            return;
          }
          if (!data?.exists) {
            pushHostStateToServer();
          } else if (Array.isArray(data.players)) {
            mergeRemoteHumanPlayers(data.players.filter((p: any) => !p.kicked));
          }
        }
      } catch {} finally {
        window.clearTimeout(timeoutId);
        hostPollInFlightRef.current = false;
      }

      // Secondary Firestore read fallback only if live actions onSnapshot could not attach
      const nowMs = Date.now();
      if (
        !unsubActionsFirestore &&
        !isFirestoreQuotaExhausted() &&
        nowMs - lastFirestoreActionsPollAtRef.current >= 2800
      ) {
        lastFirestoreActionsPollAtRef.current = nowMs;
        try {
          const actionsSnap = await getDocs(
            collection(db, 'ttt_rooms', `sumo_room_${roomCode}`, 'actions')
          );
          if (pollSeq !== hostSyncSeqRef.current || pollPhase !== phaseRef.current) {
            return;
          }
          if (!actionsSnap.empty) {
            const fsPlayers: SumoRoyalePlayer[] = [];
            actionsSnap.forEach((docSnap) => {
              const d = docSnap.data() as any;
              if (d && (d.id || docSnap.id) && !d.kicked) {
                fsPlayers.push({ ...d, id: d.id || docSnap.id });
              }
            });
            if (fsPlayers.length > 0) {
              mergeRemoteHumanPlayers(fsPlayers);
            }
          }
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExhausted(err);
          }
        }
      }
    };

    const interval = window.setInterval(pollHostExpress, 650);

    const heartbeat = window.setInterval(() => {
      pushHostStateToServer();
    }, 4000);

    const handleHostResume = () => {
      if (document.visibilityState === 'visible') {
        pushHostStateToServer();
        pollHostExpress(true);
      }
    };
    document.addEventListener('visibilitychange', handleHostResume);
    window.addEventListener('online', handleHostResume);
    window.addEventListener('pageshow', handleHostResume);

    return () => {
      window.clearInterval(interval);
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleHostResume);
      window.removeEventListener('online', handleHostResume);
      window.removeEventListener('pageshow', handleHostResume);
      hostMergeRemotePlayersRef.current = null;
      if (sumoRealtimeRef.current === hostRealtime) {
        sumoRealtimeRef.current = null;
      }
      sumoRealtimeHealthyRef.current = false;
      hostRealtime.destroy();
      if (unsubActionsFirestore) {
        try {
          unsubActionsFirestore();
        } catch {}
      }
    };
  }, [
    role,
    phase,
    matchType,
    roomCode,
    startingEnergy,
    soundMuted,
    assignUnassignedPlayersToTeams,
    buildMatchupsForNextRound,
    recomputeLiveMatchups,
    pushHostStateToServer
  ]);

  // Ensure even team pairs exist in LOBBY whenever matchType === 'teams' (and assign unassigned players without touching manual moves)
  useEffect(() => {
    if (role !== 'host' || phase !== 'LOBBY' || matchType !== 'teams') return;
    const currentTeams = teamsRef.current;
    const validIds = new Set(currentTeams.map((t) => t.id));
    const needsPairInit = currentTeams.length < 2 || currentTeams.length % 2 !== 0;
    const hasUnassigned = playersRef.current.some((p) => !p.teamId || !validIds.has(p.teamId));
    if (needsPairInit || hasUnassigned) {
      const { updatedPlayers, updatedTeams } = assignUnassignedPlayersToTeams(
        playersRef.current,
        currentTeams,
        startingEnergy,
        false
      );
      hostSyncSeqRef.current++;
      playersRef.current = updatedPlayers;
      teamsRef.current = updatedTeams;
      setPlayers(updatedPlayers);
      setTeams(updatedTeams);
      pushHostStateToServer({ teams: updatedTeams }, updatedPlayers);
    }
  }, [
    role,
    phase,
    matchType,
    players.length,
    startingEnergy,
    teams.length,
    assignUnassignedPlayersToTeams,
    pushHostStateToServer
  ]);

  // Student live sync once joined: instant Firestore onSnapshot + guarded Express polling + keep-alive heartbeat & wake reconnect
  useEffect(() => {
    if (role !== 'student' || !hasJoinedRoom || !roomCode) return;

    // Primary Ultra-Low-Ping Transport: Classroom LAN WebRTC P2P (~2-10ms) + /ws/sumo WebSocket
    const studentRealtime = new ClassroomRealtimeClient({
      wsPath: '/ws/sumo',
      roomCode,
      peerId: studentId,
      isHost: false,
      apiOrigin: hostApiOriginRef.current || undefined,
      onMessage: (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'snapshot' || msg.type === 'room_state' || msg.type === 'host_state') {
          if (msg.room && !msg.room.hostClosed && msg.room.isUninitialized !== true) {
            applyIncomingRoomSnapshot(msg.room, msg.players);
          }
        }
      },
      onConnectionChange: (st) => {
        sumoRealtimeHealthyRef.current = st.wsOpen || st.lanPeers > 0;
      }
    });
    sumoRealtimeRef.current = studentRealtime;
    studentRealtime.connect();

    let unsubFirestore: (() => void) | null = null;
    if (!isFirestoreQuotaExhausted()) {
      try {
        unsubFirestore = onSnapshot(
          doc(db, 'ttt_rooms', `sumo_room_${roomCode}`),
          (fsSnap) => {
            if (!fsSnap.exists()) return;
            const fsData = fsSnap.data() as any;
            if (fsData && !fsData.hostClosed && fsData.isUninitialized !== true) {
              verifiedFirestoreHostRef.current = true;
              verifiedFirestoreRoomRef.current = fsData;
              applyIncomingRoomSnapshot(fsData, fsData.players);
            }
          },
          (err) => {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExhausted(err);
            }
          }
        );
      } catch {}
    }

    const sendStudentPresence = async (isSelfHealRejoin = false) => {
      const cleanName = studentNameRef.current.trim();
      const targetCode = roomCodeRef.current;
      if (!cleanName || !targetCode) return;
      const now = Date.now();
      const inQuestion = phaseRef.current === 'QUESTION' && roundNumberRef.current > 0;
      const presencePayload: Record<string, any> = {
        id: studentId,
        name: cleanName,
        character: resolveSumoFighterKey(studentCharacterRef.current),
        characterUpdatedAt: studentCharUpdatedAtRef.current || studentJoinedAtRef.current || now,
        joinedAt: studentJoinedAtRef.current || now,
        kicked: false,
        kickedAt: 0,
        ...(studentAnswerHistoryRef.current.length > 0
          ? { answerHistory: studentAnswerHistoryRef.current }
          : {}),
        ...(inQuestion
          ? {
              answeredRound: roundNumberRef.current,
              roundPushes: studentLocalPushesRef.current,
              roundWrong: studentLocalWrongRef.current,
              roundSpam: studentLocalSpamRef.current,
              streak: studentStreakRef.current,
              shield: studentShieldRef.current
            }
          : {})
      };

      if (isSelfHealRejoin) {
        try {
          broadcastChannelRef.current?.postMessage({
            type: 'student_join',
            player: presencePayload
          });
        } catch {}
      }

      touchActiveSumoStudentSession();
      const sentRealtime = Boolean(
        sumoRealtimeRef.current?.sendFromStudent(
          {
            type: 'student_action',
            roomCode: targetCode,
            player: presencePayload,
            isJoin: isSelfHealRejoin,
            isHeartbeat: !isSelfHealRejoin
          },
          { mirrorToServer: true }
        )
      );

      if (
        (!sentRealtime || isSelfHealRejoin) &&
        (isSelfHealRejoin || now - lastStudentFirestoreHeartbeatAtRef.current >= 24000)
      ) {
        lastStudentFirestoreHeartbeatAtRef.current = now;
        mirrorStudentActionToFirestore(targetCode, presencePayload).catch(() => {});
      }

      if (sentRealtime && !isSelfHealRejoin) return;

      try {
        const res = await fetchSumoApi(
          `/api/sumo/room/${encodeURIComponent(targetCode)}/player`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              isHeartbeat: !isSelfHealRejoin,
              isJoin: isSelfHealRejoin,
              verifiedFirestoreHost: verifiedFirestoreHostRef.current,
              roomState: verifiedFirestoreRoomRef.current || undefined,
              player: presencePayload
            })
          },
          4000
        );
        if (res.ok && res.data?.exists && res.data?.room) {
          applyIncomingRoomSnapshot(res.data.room, res.data.players);
        }
      } catch {}
    };

    triggerStudentSelfHealRef.current = () => {
      sendStudentPresence(true);
    };

    const pollRoom = async (forceNow = false) => {
      if (studentPollInFlightRef.current) return;
      // When LAN P2P or WebSocket is healthy, skip 600-850ms HTTP polling storms (gentle 8s safety check only)
      const nowPollMs = Date.now();
      if (
        !forceNow &&
        sumoRealtimeHealthyRef.current &&
        nowPollMs - lastStudentSafetyPollAtRef.current < 8000
      ) {
        return;
      }
      lastStudentSafetyPollAtRef.current = nowPollMs;
      studentPollInFlightRef.current = true;
      let gotLiveExpressState = false;
      try {
        const result = await fetchSumoApi(
          `/api/sumo/room/${encodeURIComponent(roomCode)}`,
          undefined,
          3500,
          true
        );
        if (result.ok && result.data?.exists && result.data?.room) {
          gotLiveExpressState = true;
          applyIncomingRoomSnapshot(result.data.room, result.data.players);
        }
      } catch {} finally {
        studentPollInFlightRef.current = false;
      }

      // Secondary Firestore read fallback only if live onSnapshot listener could not attach
      const nowMs = Date.now();
      if (
        !unsubFirestore &&
        !gotLiveExpressState &&
        !isFirestoreQuotaExhausted() &&
        nowMs - lastFirestoreStudentPollAtRef.current >= 1600
      ) {
        lastFirestoreStudentPollAtRef.current = nowMs;
        try {
          const fsSnap = await getDoc(doc(db, 'ttt_rooms', `sumo_room_${roomCode}`));
          if (fsSnap.exists()) {
            const fsData = fsSnap.data() as any;
            if (fsData && !fsData.hostClosed && fsData.isUninitialized !== true) {
              verifiedFirestoreHostRef.current = true;
              verifiedFirestoreRoomRef.current = fsData;
              applyIncomingRoomSnapshot(fsData, fsData.players);
            }
          }
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaExhausted(err);
          }
        }
      }
    };

    const handleStudentWakeOrOnline = () => {
      if (document.visibilityState === 'visible') {
        pollRoom(true);
        sendStudentPresence(true);
      }
    };

    pollRoom(true);
    const pollIntervalMs = unsubFirestore ? 850 : 600;
    const interval = window.setInterval(() => pollRoom(false), pollIntervalMs);
    const heartbeatInterval = window.setInterval(() => {
      sendStudentPresence(false);
    }, 9000);
    document.addEventListener('visibilitychange', handleStudentWakeOrOnline);
    window.addEventListener('online', handleStudentWakeOrOnline);
    window.addEventListener('pageshow', handleStudentWakeOrOnline);

    return () => {
      triggerStudentSelfHealRef.current = null;
      window.clearInterval(interval);
      window.clearInterval(heartbeatInterval);
      document.removeEventListener('visibilitychange', handleStudentWakeOrOnline);
      window.removeEventListener('online', handleStudentWakeOrOnline);
      window.removeEventListener('pageshow', handleStudentWakeOrOnline);
      if (sumoRealtimeRef.current === studentRealtime) {
        sumoRealtimeRef.current = null;
      }
      sumoRealtimeHealthyRef.current = false;
      studentRealtime.destroy();
      if (unsubFirestore) {
        try {
          unsubFirestore();
        } catch {}
      }
    };
  }, [
    role,
    hasJoinedRoom,
    roomCode,
    studentId,
    fetchSumoApi,
    applyIncomingRoomSnapshot,
    mirrorStudentActionToFirestore
  ]);

  // Reset student's per-round tug-of-war counters when a new QUESTION round starts
  useEffect(() => {
    if (phase === 'LOBBY' || phase === 'SETTINGS') {
      setStudentAnswerHistory([]);
      setStudentActiveRoundTracker(0);
    } else if (phase === 'VS_INTRO' && roundNumber === 1) {
      setStudentAnswerHistory([]);
    }
    if (phase === 'QUESTION' && roundNumber > 0 && studentActiveRoundTracker !== roundNumber) {
      setStudentActiveRoundTracker(roundNumber);
      setStudentQuestionIdx(0);
      setStudentLocalPushes(0);
      setStudentLocalWrong(0);
      setStudentLocalSpam(0);
      setStudentStreak(0);
      setStudentShield(false);
      setStudentPowerCallout(null);
      setStudentStunned(false);
      setStudentFrozen(false);
      setStudentPenaltyNotice(null);
      setStudentPushingAnim(false);
      setStudentLastFeedback(null);
      studentPressTimestampsRef.current = [];
      studentLockedAtRef.current = 0;
      studentLastSpamPenaltyAtRef.current = 0;
      studentMistakesRef.current = 0;
      if (studentStunTimerRef.current) {
        window.clearTimeout(studentStunTimerRef.current);
        studentStunTimerRef.current = null;
      }
      if (studentPenaltyTimerRef.current) {
        window.clearTimeout(studentPenaltyTimerRef.current);
        studentPenaltyTimerRef.current = null;
      }
      setStudentPushCharge(0);
      setShowPushHoldModal(false);
      setPushHoldProgress(0);
      setIsHoldingPushBtn(false);
      setPushHoldCompleteFlash(false);
      pushHoldProgressRef.current = 0;
      pushHoldStageSentRef.current = 0;
      isHoldingPushBtnRef.current = false;
    }
  }, [phase, roundNumber, studentActiveRoundTracker]);

  // Host Push Wars live VFX & SFX listener: whenever any student pushes, fire push animation + pusher banner on Host!
  useEffect(() => {
    if (!isPushWars || role !== 'host' || phase !== 'QUESTION') return;
    const primary = matchups[0];
    if (!primary || !primary.lastPushAt || !primary.lastPusher) return;
    if (primary.lastPushAt <= hostLastPushAtRef.current) return;
    hostLastPushAtRef.current = primary.lastPushAt;

    const pusherSide = primary.lastPusher;
    const pushingTeamId = pusherSide === 'left' ? primary.leftId : primary.rightId;
    const recentPlayer = players
      .filter((p) => !p.kicked && p.teamId === pushingTeamId && (p.lastPushAt || 0) > 0)
      .sort((a, b) => (b.lastPushAt || 0) - (a.lastPushAt || 0))[0];

    const deltaPct = Math.max(6, Math.round((50 / PUSH_WARS_PUSHES_TO_WIN) * 0.45));

    setHostPushEvent({
      id: hostPushIdRef.current++,
      pusher: pusherSide,
      delta: deltaPct,
      isSuper: Boolean(recentPlayer && (recentPlayer.streak || 0) >= 3)
    });

    if (!soundMuted) {
      playPushWarsSFX(
        primary.ringOutWinnerId
          ? 'win_celebrate'
          : recentPlayer && (recentPlayer.streak || 0) >= 3
          ? 'mega_push'
          : 'push'
      );
    }

    const who = recentPlayer?.name || (pusherSide === 'left' ? 'Blue Team' : 'Pink Team');
    const bannerId = hostPushIdRef.current++;
    setHostPusherBanner({
      name: who.toUpperCase(),
      side: pusherSide,
      id: bannerId
    });
    const bannerTimer = window.setTimeout(() => {
      setHostPusherBanner((prev) => (prev?.id === bannerId ? null : prev));
    }, 1450);
    return () => window.clearTimeout(bannerTimer);
  }, [isPushWars, role, phase, matchups, players, roundNumber, soundMuted]);

  // ============================================================================
  // HOST ROUND ENGINE: START ROUND -> VS_INTRO -> 1-MIN LIVE ARENA -> WINNER SHOWCASE
  // ============================================================================
  const beginNextRound = useCallback(
    (
      currentRoundNum: number,
      currentPlayersList: SumoRoyalePlayer[],
      currentTeamsList: SumoRoyaleTeam[],
      precomputedMatchups?: SumoRoyaleMatchup[]
    ) => {
      const nextRound = currentRoundNum + 1;
      const deck = buildRoundQuestionDeck();
      const firstQ = deck[0] || normalizedQuestions[0];

      // Clear previous round tug-of-war stats on players and strictly mark 0-energy players as eliminated
      const clearedPlayers: SumoRoyalePlayer[] = currentPlayersList.map((p) => {
        const isOut = p.eliminated || p.energy <= 0;
        return {
          ...p,
          energy: Math.max(0, p.energy),
          eliminated: isOut,
          answeredRound: isOut ? p.answeredRound : nextRound,
          roundPushes: 0,
          roundWrong: 0,
          roundSpam: 0,
          lastPushAt: 0,
          streak: 0,
          shield: false,
          answerIndex: null,
          answerTimeMs: null,
          isCorrect: null
        };
      });

      let newMatchups: SumoRoyaleMatchup[] = [];
      let finalTeams: SumoRoyaleTeam[] = currentTeamsList;

      if (matchType === 'solo') {
        const alive = clearedPlayers.filter((p) => !p.eliminated && p.energy > 0);
        if (alive.length <= 1) {
          hostSyncSeqRef.current++;
          playersRef.current = clearedPlayers;
          nextMatchupsRef.current = [];
          resultEndsAtRef.current = 0;
          phaseRef.current = 'CHAMPION';
          setPlayers(clearedPlayers);
          setNextMatchups([]);
          setResultEndsAt(0);
          setPhase('CHAMPION');
          playRoyaleSFX('victory', soundMuted);
          pushHostStateToServer(
            { phase: 'CHAMPION', nextMatchups: [], resultEndsAt: 0 },
            clearedPlayers,
            true
          );
          return;
        }

        const aliveIds = new Set(alive.map((p) => p.id));
        const coveredIds = new Set<string>();
        const canReusePrecomputed =
          Array.isArray(precomputedMatchups) &&
          precomputedMatchups.length > 0 &&
          precomputedMatchups.every((m) => {
            if (!aliveIds.has(m.leftId)) return false;
            coveredIds.add(m.leftId);
            if (!m.isBye) {
              if (!m.rightId || !aliveIds.has(m.rightId)) return false;
              coveredIds.add(m.rightId);
            }
            return true;
          }) &&
          coveredIds.size === alive.length;

        if (canReusePrecomputed && precomputedMatchups) {
          newMatchups = precomputedMatchups;
          const byeEntry = newMatchups.find((m) => m.isBye);
          if (byeEntry) {
            const byePlayer = clearedPlayers.find((p) => p.id === byeEntry.leftId);
            if (byePlayer) byePlayer.lastByeRound = nextRound;
          }
        } else {
          const built = buildMatchupsForNextRound(nextRound, clearedPlayers, finalTeams, 'solo');
          newMatchups = built.matchups;
          if (built.byeId) {
            const byePlayer = clearedPlayers.find((p) => p.id === built.byeId);
            if (byePlayer) byePlayer.lastByeRound = nextRound;
          }
        }
      } else {
        const syncedTeams = currentTeamsList.map((t) => {
          const members = clearedPlayers.filter((p) => p.teamId === t.id && !p.kicked);
          const captain = members.find((m) => !m.isBot) || members[0];
          return {
            ...t,
            character: captain?.character
              ? resolveSumoFighterKey(captain.character)
              : resolveSumoFighterKey(t.character),
            energy: Math.max(0, t.energy),
            eliminated: t.eliminated || t.energy <= 0 || members.length === 0
          };
        });
        finalTeams = syncedTeams;
        const aliveTeams = syncedTeams.filter((t) => !t.eliminated && t.energy > 0);
        if (aliveTeams.length <= 1) {
          hostSyncSeqRef.current++;
          playersRef.current = clearedPlayers;
          teamsRef.current = syncedTeams;
          nextMatchupsRef.current = [];
          resultEndsAtRef.current = 0;
          phaseRef.current = 'CHAMPION';
          setPlayers(clearedPlayers);
          setTeams(syncedTeams);
          setNextMatchups([]);
          setResultEndsAt(0);
          setPhase('CHAMPION');
          playRoyaleSFX('victory', soundMuted);
          pushHostStateToServer(
            { phase: 'CHAMPION', teams: syncedTeams, nextMatchups: [], resultEndsAt: 0 },
            clearedPlayers,
            true
          );
          return;
        }

        const aliveTeamIds = new Set(aliveTeams.map((t) => t.id));
        const coveredTeamIds = new Set<string>();
        const canReusePrecomputed =
          Array.isArray(precomputedMatchups) &&
          precomputedMatchups.length > 0 &&
          precomputedMatchups.every((m) => {
            if (!aliveTeamIds.has(m.leftId)) return false;
            coveredTeamIds.add(m.leftId);
            if (!m.isBye) {
              if (!m.rightId || !aliveTeamIds.has(m.rightId)) return false;
              coveredTeamIds.add(m.rightId);
            }
            return true;
          }) &&
          coveredTeamIds.size === aliveTeams.length;

        if (canReusePrecomputed && precomputedMatchups) {
          newMatchups = precomputedMatchups;
          const byeEntry = newMatchups.find((m) => m.isBye);
          if (byeEntry) {
            const byeTeam = syncedTeams.find((t) => t.id === byeEntry.leftId);
            if (byeTeam) byeTeam.lastByeRound = nextRound;
          }
        } else {
          const built = buildMatchupsForNextRound(nextRound, clearedPlayers, syncedTeams, 'teams');
          newMatchups = built.matchups;
          if (built.byeId) {
            const byeTeam = syncedTeams.find((t) => t.id === built.byeId);
            if (byeTeam) byeTeam.lastByeRound = nextRound;
          }
        }
      }

      // Synchronously commit refs BEFORE pushing so no in-flight poll can race against round start
      hostSyncSeqRef.current++;
      resolvingRoundRef.current = 0;
      roundNumberRef.current = nextRound;
      currentQuestionRef.current = firstQ;
      roundQuestionPoolRef.current = deck;
      matchupsRef.current = newMatchups;
      nextMatchupsRef.current = [];
      resultEndsAtRef.current = 0;
      playersRef.current = clearedPlayers;
      teamsRef.current = finalTeams;
      phaseRef.current = 'VS_INTRO';

      setRoundNumber(nextRound);
      setCurrentQuestion(firstQ);
      setRoundQuestionPool(deck);
      setMatchups(newMatchups);
      setNextMatchups([]);
      setResultEndsAt(0);
      setPlayers(clearedPlayers);
      setTeams(finalTeams);
      setPhase('VS_INTRO');
      playRoyaleSFX('horn', soundMuted);
      if (role === 'host' && !soundMuted && !isPushWars) {
        unlockFightingAudio();
        playFightingSFX('round_start');
        announceTekkenVoice(`Round ${nextRound}!`, 'round');
      }

      pushHostStateToServer(
        {
          phase: 'VS_INTRO',
          roundNumber: nextRound,
          currentQuestion: firstQ,
          questionPool: deck,
          matchups: newMatchups,
          nextMatchups: [],
          resultEndsAt: 0,
          teams: finalTeams
        },
        clearedPlayers,
        true
      );
    },
    [buildRoundQuestionDeck, normalizedQuestions, matchType, role, soundMuted, isPushWars, pushHostStateToServer]
  );

  // Transition from VS_INTRO -> 1-Minute Live Dohyo Arena (QUESTION) after 3.4s
  useEffect(() => {
    if (role !== 'host' || phase !== 'VS_INTRO') return;
    const timer = window.setTimeout(() => {
      if (phaseRef.current !== 'VS_INTRO') return;
      const now = Date.now();
      hostSyncSeqRef.current++;
      phaseRef.current = 'QUESTION';
      setRoundStartedAt(now);
      setSecondsLeft(Math.ceil(roundDurationMs / 1000));
      setPhase('QUESTION');
      if (isPushWars) {
        playPushWarsSFX('round_start');
      } else {
        playRoyaleSFX('taiko', soundMuted);
        if (!soundMuted) {
          playFightingSFX('round_start');
          announceTekkenVoice(`Round ${roundNumberRef.current}... Fight!`, 'round');
        }
      }
      pushHostStateToServer(
        {
          phase: 'QUESTION',
          roundStartedAt: now,
          currentQuestion: currentQuestionRef.current,
          questionPool: roundQuestionPoolRef.current
        },
        undefined,
        false,
        true
      );
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [role, phase, roundDurationMs, soundMuted, pushHostStateToServer]);

  // Continuous Dojo Bot pushing during the 1-minute QUESTION arena phase
  useEffect(() => {
    if (role !== 'host' || phase !== 'QUESTION') return;

    const botInterval = window.setInterval(() => {
      if (phaseRef.current !== 'QUESTION') return;

      const currentMatchups = matchupsRef.current;
      const currentPlayers = [...playersRef.current];
      let anyBotPushed = false;

      const updatedPlayers = currentPlayers.map((bot) => {
        if (!bot.isBot || bot.eliminated || bot.energy <= 0) return bot;

        const botContenderId = matchType === 'solo' ? bot.id : bot.teamId;
        const hasActiveBotMatchup = currentMatchups.some(
          (m) =>
            (m.leftId === botContenderId || m.rightId === botContenderId) &&
            !m.isBye &&
            !m.ringOutWinnerId
        );
        if (!hasActiveBotMatchup) {
          return bot;
        }

        // Fair bot pace: every 3.2s, each active bot has a 40% chance to land a hit, and 15% chance to miss
        const roll = Math.random();
        if (roll < 0.4) {
          anyBotPushed = true;
          return {
            ...bot,
            answeredRound: roundNumberRef.current,
            roundPushes: (bot.roundPushes || 0) + 1,
            correctCount: (bot.correctCount || 0) + 1,
            lastPushAt: Date.now()
          };
        } else if (roll < 0.55) {
          return {
            ...bot,
            answeredRound: roundNumberRef.current,
            roundWrong: (bot.roundWrong || 0) + 1,
            wrongCount: (bot.wrongCount || 0) + 1
          };
        }
        return bot;
      });

      if (anyBotPushed && phaseRef.current === 'QUESTION') {
        const nextMatchups = recomputeLiveMatchups(
          currentMatchups,
          updatedPlayers,
          roundNumberRef.current
        );
        playersRef.current = updatedPlayers;
        matchupsRef.current = nextMatchups;
        setPlayers(updatedPlayers);
        setMatchups(nextMatchups);
        playRoyaleSFX('taiko', soundMuted);
        pushHostStateToServer({ matchups: nextMatchups }, updatedPlayers);
      }
    }, 3200);

    return () => window.clearInterval(botInterval);
  }, [role, phase, matchType, soundMuted, recomputeLiveMatchups, pushHostStateToServer]);

  // Resolve 1-Minute Arena Matchups -> Deduct Loser Energy (-1⚡) -> Transition to Winner Showcase (CLASH_RESULT)
  const resolveRoundClashes = useCallback(() => {
    const activeRound = roundNumberRef.current;
    if (
      role !== 'host' ||
      phaseRef.current !== 'QUESTION' ||
      resolvingRoundRef.current === activeRound
    ) {
      return;
    }
    resolvingRoundRef.current = activeRound;
    hostSyncSeqRef.current++;

    const currentPlayers = [...playersRef.current];
    const currentTeams = [...teamsRef.current];
    const latestMatchups = recomputeLiveMatchups(
      matchupsRef.current,
      currentPlayers,
      activeRound
    );

    const playerMap = new Map<string, SumoRoyalePlayer>();
    currentPlayers.forEach((p) => {
      const pushes = p.answeredRound === activeRound ? p.roundPushes || 0 : 0;
      const wrongs = p.answeredRound === activeRound ? p.roundWrong || 0 : 0;
      playerMap.set(p.id, {
        ...p,
        correctCount: (p.correctCount || 0) + (p.isBot ? 0 : pushes),
        wrongCount: (p.wrongCount || 0) + (p.isBot ? 0 : wrongs)
      });
    });

    if (matchType === 'solo') {
      const resolvedMatchups: SumoRoyaleMatchup[] = latestMatchups.map((m) => {
        if (m.isBye || !m.rightId) {
          return {
            ...m,
            winnerId: m.leftId,
            loserId: null,
            isDraw: false,
            reason: 'bye',
            battlePos: 50,
            leftHp: 100,
            rightHp: 100
          };
        }
        const leftP = playerMap.get(m.leftId);
        const rightP = playerMap.get(m.rightId);
        if (!leftP || !rightP) return m;

        const leftPushes = m.leftPushes || 0;
        const rightPushes = m.rightPushes || 0;
        const leftHp = typeof m.leftHp === 'number' ? m.leftHp : computeRemainingHp(rightPushes, 'solo');
        const rightHp = typeof m.rightHp === 'number' ? m.rightHp : computeRemainingHp(leftPushes, 'solo');
        const pos = m.battlePos ?? 50;

        let winnerId: string | null = null;
        let loserId: string | null = null;
        let isDraw = false;
        let reason: SumoRoyaleMatchup['reason'] = 'both_idle';

        if (m.ringOutWinnerId) {
          winnerId = m.ringOutWinnerId;
          loserId = winnerId === leftP.id ? rightP.id : leftP.id;
          reason = 'ring_out';
        } else if (leftHp > rightHp || (leftHp === rightHp && leftPushes > rightPushes)) {
          winnerId = leftP.id;
          loserId = rightP.id;
          reason = 'time_dominance';
        } else if (rightHp > leftHp || (leftHp === rightHp && rightPushes > leftPushes)) {
          winnerId = rightP.id;
          loserId = leftP.id;
          reason = 'time_dominance';
        } else if (leftPushes > 0 && leftPushes === rightPushes) {
          if ((leftP.lastPushAt || 9999999999999) <= (rightP.lastPushAt || 9999999999999)) {
            winnerId = leftP.id;
            loserId = rightP.id;
          } else {
            winnerId = rightP.id;
            loserId = leftP.id;
          }
          reason = 'faster_push';
        } else {
          isDraw = true;
          reason = 'both_idle';
        }

        if (winnerId) {
          const w = playerMap.get(winnerId);
          if (w) w.wins = (w.wins || 0) + 1;
        }
        if (loserId) {
          const l = playerMap.get(loserId);
          if (l) {
            l.energy = Math.max(0, l.energy - 1);
            if (l.energy <= 0) {
              l.eliminated = true;
              l.eliminatedRound = activeRound;
            }
          }
        }

        return {
          ...m,
          winnerId,
          loserId,
          isDraw,
          reason,
          leftHp: winnerId === rightP.id ? 0 : leftHp,
          rightHp: winnerId === leftP.id ? 0 : rightHp,
          battlePos:
            reason === 'ring_out'
              ? winnerId === leftP.id
                ? 85
                : 15
              : pos
        };
      });

      const nextPlayers = Array.from(playerMap.values());
      // Guarantee at least one contender retains energy > 0 if everyone dropped to 0 simultaneously
      const survivors = nextPlayers.filter((p) => !p.eliminated && p.energy > 0);
      if (survivors.length === 0 && nextPlayers.length > 0) {
        const roundWinners = resolvedMatchups
          .map((m) => (m.winnerId ? playerMap.get(m.winnerId) : undefined))
          .filter((p): p is SumoRoyalePlayer => Boolean(p));
        const candidates = roundWinners.length > 0 ? roundWinners : nextPlayers;
        const topSurvivor = [...candidates].sort((a, b) => {
          if ((b.roundPushes || 0) !== (a.roundPushes || 0)) {
            return (b.roundPushes || 0) - (a.roundPushes || 0);
          }
          if ((b.wins || 0) !== (a.wins || 0)) {
            return (b.wins || 0) - (a.wins || 0);
          }
          return (b.correctCount || 0) - (a.correctCount || 0);
        })[0];
        if (topSurvivor) {
          topSurvivor.energy = 1;
          topSurvivor.eliminated = false;
          topSurvivor.eliminatedRound = undefined;
        }
      }

      // Precompute next round pairings immediately so Host + Students see the Next Match Pair together with results
      const { matchups: previewNextMatchups } = buildMatchupsForNextRound(
        activeRound + 1,
        nextPlayers,
        currentTeams,
        'solo'
      );
      const autoContinueAt = Date.now() + RESULT_AUTO_CONTINUE_MS;

      // Synchronously update all refs BEFORE calling setState & pushHostStateToServer
      playersRef.current = nextPlayers;
      matchupsRef.current = resolvedMatchups;
      nextMatchupsRef.current = previewNextMatchups;
      resultEndsAtRef.current = autoContinueAt;
      phaseRef.current = 'CLASH_RESULT';

      setPlayers(nextPlayers);
      setMatchups(resolvedMatchups);
      setNextMatchups(previewNextMatchups);
      setResultEndsAt(autoContinueAt);
      setResultSecondsLeft(Math.ceil(RESULT_AUTO_CONTINUE_MS / 1000));
      setPhase('CLASH_RESULT');
      if (isPushWars) {
        playPushWarsSFX('win_celebrate');
      } else {
        playRoyaleSFX('clash', soundMuted);
        window.setTimeout(() => playRoyaleSFX('shatter', soundMuted), 240);
        if (role === 'host' && !soundMuted) {
          const activeResolved = resolvedMatchups.filter((m) => !m.isBye && m.rightId);
          const anyKo = activeResolved.some((m) => m.reason === 'ring_out');
          const allDraw = activeResolved.length > 0 && activeResolved.every((m) => m.isDraw);
          const singleWinnerName =
            activeResolved.length === 1 && activeResolved[0].winnerId
              ? playerMap.get(activeResolved[0].winnerId)?.name || null
              : null;
          if (anyKo) {
            announceTekkenVoice(
              singleWinnerName
                ? `K. O.! ${singleWinnerName} wins Round ${activeRound}!`
                : `K. O.! Round ${activeRound} complete!`,
              'ko'
            );
          } else if (allDraw) {
            announceTekkenVoice(`Time over! Round ${activeRound} is a draw!`, 'win');
          } else {
            announceTekkenVoice(
              singleWinnerName
                ? `Time over! ${singleWinnerName} wins Round ${activeRound}!`
                : `Time over! Round ${activeRound} complete!`,
              'win'
            );
          }
        }
      }

      pushHostStateToServer(
        {
          phase: 'CLASH_RESULT',
          matchups: resolvedMatchups,
          nextMatchups: previewNextMatchups,
          resultEndsAt: autoContinueAt
        },
        nextPlayers,
        true
      );
    } else {
      const teamMap = new Map<string, SumoRoyaleTeam>();
      currentTeams.forEach((t) => teamMap.set(t.id, { ...t }));

      const resolvedMatchups: SumoRoyaleMatchup[] = latestMatchups.map((m) => {
        if (m.isBye || !m.rightId) {
          return {
            ...m,
            winnerId: m.leftId,
            loserId: null,
            isDraw: false,
            reason: 'bye',
            battlePos: 50,
            leftHp: 100,
            rightHp: 100
          };
        }
        const leftT = teamMap.get(m.leftId);
        const rightT = teamMap.get(m.rightId);
        if (!leftT || !rightT) return m;

        const leftPushes = m.leftPushes || 0;
        const rightPushes = m.rightPushes || 0;
        const leftHp = typeof m.leftHp === 'number' ? m.leftHp : computeRemainingHp(rightPushes, 'teams');
        const rightHp = typeof m.rightHp === 'number' ? m.rightHp : computeRemainingHp(leftPushes, 'teams');
        const pos = m.battlePos ?? 50;

        let winnerId: string | null = null;
        let loserId: string | null = null;
        let isDraw = false;
        let reason: SumoRoyaleMatchup['reason'] = 'both_idle';

        if (m.ringOutWinnerId) {
          winnerId = m.ringOutWinnerId;
          loserId = winnerId === leftT.id ? rightT.id : leftT.id;
          reason = 'ring_out';
        } else if (leftHp > rightHp || (leftHp === rightHp && leftPushes > rightPushes)) {
          winnerId = leftT.id;
          loserId = rightT.id;
          reason = 'time_dominance';
        } else if (rightHp > leftHp || (leftHp === rightHp && rightPushes > leftPushes)) {
          winnerId = rightT.id;
          loserId = leftT.id;
          reason = 'time_dominance';
        } else if (leftPushes > 0 && leftPushes === rightPushes) {
          winnerId = leftT.id;
          loserId = rightT.id;
          reason = 'faster_push';
        } else {
          isDraw = true;
          reason = 'both_idle';
        }

        if (winnerId) {
          const w = teamMap.get(winnerId);
          if (w) w.wins = (w.wins || 0) + 1;
        }
        if (loserId) {
          const l = teamMap.get(loserId);
          if (l) {
            l.energy = Math.max(0, l.energy - 1);
            if (l.energy <= 0) {
              l.eliminated = true;
              l.eliminatedRound = activeRound;
            }
          }
        }

        return {
          ...m,
          winnerId,
          loserId,
          isDraw,
          reason,
          leftHp: winnerId === rightT.id ? 0 : leftHp,
          rightHp: winnerId === leftT.id ? 0 : rightHp,
          battlePos:
            reason === 'ring_out'
              ? winnerId === leftT.id
                ? 85
                : 15
              : pos
        };
      });

      const nextTeams = Array.from(teamMap.values());
      const teamSurvivors = nextTeams.filter((t) => !t.eliminated && t.energy > 0);
      if (teamSurvivors.length === 0 && nextTeams.length > 0) {
        const roundWinners = resolvedMatchups
          .map((m) => (m.winnerId ? teamMap.get(m.winnerId) : undefined))
          .filter((t): t is SumoRoyaleTeam => Boolean(t));
        const candidates = roundWinners.length > 0 ? roundWinners : nextTeams;
        const topTeam = [...candidates].sort((a, b) => (b.wins || 0) - (a.wins || 0))[0];
        if (topTeam) {
          topTeam.energy = 1;
          topTeam.eliminated = false;
          topTeam.eliminatedRound = undefined;
        }
      }

      const nextPlayers = Array.from(playerMap.values()).map((p) => {
        const myTeam = p.teamId ? teamMap.get(p.teamId) : null;
        if (!myTeam) return p;
        return {
          ...p,
          energy: myTeam.energy,
          maxEnergy: myTeam.maxEnergy,
          eliminated: myTeam.eliminated,
          eliminatedRound: myTeam.eliminatedRound
        };
      });

      // Precompute next round pairings immediately so Host + Students see the Next Match Pair together with results
      const { matchups: previewNextMatchups } = buildMatchupsForNextRound(
        activeRound + 1,
        nextPlayers,
        nextTeams,
        'teams'
      );
      const autoContinueAt = Date.now() + RESULT_AUTO_CONTINUE_MS;

      // Synchronously update all refs BEFORE calling setState & pushHostStateToServer
      teamsRef.current = nextTeams;
      playersRef.current = nextPlayers;
      matchupsRef.current = resolvedMatchups;
      nextMatchupsRef.current = previewNextMatchups;
      resultEndsAtRef.current = autoContinueAt;
      phaseRef.current = 'CLASH_RESULT';

      setTeams(nextTeams);
      setPlayers(nextPlayers);
      setMatchups(resolvedMatchups);
      setNextMatchups(previewNextMatchups);
      setResultEndsAt(autoContinueAt);
      setResultSecondsLeft(Math.ceil(RESULT_AUTO_CONTINUE_MS / 1000));
      setPhase('CLASH_RESULT');
      if (isPushWars) {
        playPushWarsSFX('win_celebrate');
      } else {
        playRoyaleSFX('clash', soundMuted);
        window.setTimeout(() => playRoyaleSFX('shatter', soundMuted), 240);
        if (role === 'host' && !soundMuted) {
          const activeResolved = resolvedMatchups.filter((m) => !m.isBye && m.rightId);
          const anyKo = activeResolved.some((m) => m.reason === 'ring_out');
          const allDraw = activeResolved.length > 0 && activeResolved.every((m) => m.isDraw);
          const singleWinnerName =
            activeResolved.length === 1 && activeResolved[0].winnerId
              ? teamMap.get(activeResolved[0].winnerId)?.name || null
              : null;
          if (anyKo) {
            announceTekkenVoice(
              singleWinnerName
                ? `K. O.! ${singleWinnerName} wins Round ${activeRound}!`
                : `K. O.! Round ${activeRound} complete!`,
              'ko'
            );
          } else if (allDraw) {
            announceTekkenVoice(`Time over! Round ${activeRound} is a draw!`, 'win');
          } else {
            announceTekkenVoice(
              singleWinnerName
                ? `Time over! ${singleWinnerName} wins Round ${activeRound}!`
                : `Time over! Round ${activeRound} complete!`,
              'win'
            );
          }
        }
      }

      pushHostStateToServer(
        {
          phase: 'CLASH_RESULT',
          matchups: resolvedMatchups,
          nextMatchups: previewNextMatchups,
          resultEndsAt: autoContinueAt,
          teams: nextTeams
        },
        nextPlayers,
        true
      );
    }
  }, [role, matchType, soundMuted, recomputeLiveMatchups, pushHostStateToServer]);

  // 1-Minute Countdown Timer & All-Arenas-KO check during QUESTION phase
  useEffect(() => {
    if (phase !== 'QUESTION') return;

    const tick = () => {
      const elapsed = Date.now() - (roundStartedAt || Date.now());
      const remSec = Math.max(0, Math.ceil((roundDurationMs - elapsed) / 1000));
      setSecondsLeft(remSec);

      if (role === 'host') {
        const activeBouts = matchupsRef.current.filter((m) => !m.isBye && m.rightId);
        const allArenasFinishedByRingOut =
          activeBouts.length > 0 && activeBouts.every((m) => Boolean(m.ringOutWinnerId));

        if (remSec <= 0 || allArenasFinishedByRingOut) {
          resolveRoundClashes();
        }
      }
    };

    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [phase, roundStartedAt, roundDurationMs, role, resolveRoundClashes]);

  // Continue handler on the Winner Showcase (CLASH_RESULT) screen — automatically triggered when countdown hits 0
  const handleHostContinueAfterWinner = useCallback(() => {
    if (role !== 'host' || phaseRef.current !== 'CLASH_RESULT') return;
    if (matchType === 'solo') {
      const alive = playersRef.current.filter((p) => !p.eliminated && p.energy > 0);
      if (alive.length <= 1) {
        hostSyncSeqRef.current++;
        nextMatchupsRef.current = [];
        resultEndsAtRef.current = 0;
        phaseRef.current = 'CHAMPION';
        setNextMatchups([]);
        setResultEndsAt(0);
        setPhase('CHAMPION');
        playRoyaleSFX('victory', soundMuted);
        if (!soundMuted && !isPushWars) {
          const champName = alive[0]?.name;
          announceTekkenVoice(
            champName ? `${champName} is the Grand Champion!` : 'Tournament complete!',
            'win'
          );
        }
        pushHostStateToServer(
          { phase: 'CHAMPION', nextMatchups: [], resultEndsAt: 0 },
          playersRef.current,
          true
        );
      } else {
        beginNextRound(
          roundNumberRef.current,
          playersRef.current,
          teamsRef.current,
          nextMatchupsRef.current
        );
      }
    } else {
      const aliveTeams = teamsRef.current.filter((t) => !t.eliminated && t.energy > 0);
      if (aliveTeams.length <= 1) {
        hostSyncSeqRef.current++;
        nextMatchupsRef.current = [];
        resultEndsAtRef.current = 0;
        phaseRef.current = 'CHAMPION';
        setNextMatchups([]);
        setResultEndsAt(0);
        setPhase('CHAMPION');
        playRoyaleSFX('victory', soundMuted);
        if (!soundMuted && !isPushWars) {
          const champTeamName = aliveTeams[0]?.name;
          announceTekkenVoice(
            champTeamName ? `${champTeamName} are the Grand Champions!` : 'Tournament complete!',
            'win'
          );
        }
        pushHostStateToServer(
          { phase: 'CHAMPION', nextMatchups: [], resultEndsAt: 0 },
          playersRef.current,
          true
        );
      } else {
        beginNextRound(
          roundNumberRef.current,
          playersRef.current,
          teamsRef.current,
          nextMatchupsRef.current
        );
      }
    }
  }, [role, matchType, soundMuted, beginNextRound, pushHostStateToServer]);

  // Automatic Continue countdown during CLASH_RESULT — shows countdown to both Host & Students, then auto-starts next round
  useEffect(() => {
    if (phase !== 'CLASH_RESULT') return;
    const maxResultSec = Math.ceil(RESULT_AUTO_CONTINUE_MS / 1000);
    const tick = () => {
      const endsAt = resultEndsAtRef.current;
      const remMs = endsAt > 0 ? Math.max(0, endsAt - Date.now()) : 0;
      const sec = endsAt > 0 ? Math.min(maxResultSec, Math.ceil(remMs / 1000)) : 0;
      setResultSecondsLeft(sec);
      if (role === 'host' && endsAt > 0 && Date.now() >= endsAt) {
        handleHostContinueAfterWinner();
      }
    };
    tick();
    const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [phase, resultEndsAt, role, handleHostContinueAfterWinner]);

  // ============================================================================
  // HOST ACTIONS: ADD/REMOVE TEAM PAIRS, MOVE/DELETE PLAYERS, ADD BOT, SHUFFLE, START
  // ============================================================================
  const handleAddTeamPair = () => {
    if (matchType !== 'teams') return;
    const current = ensurePairedTeams(teamsRef.current, startingEnergy);
    if (current.length >= MAX_DOJO_TEAMS) return;
    const nextEvenCount = Math.min(MAX_DOJO_TEAMS, current.length + 2);
    const nextTeams = syncTeamCaptains(
      ensurePairedTeams(current, startingEnergy, nextEvenCount),
      playersRef.current
    );
    hostSyncSeqRef.current++;
    teamsRef.current = nextTeams;
    setTeams(nextTeams);
    pushHostStateToServer({ teams: nextTeams }, playersRef.current, true);
    playRoyaleSFX('lock', soundMuted);
  };

  const handleRemoveTeamPair = (pairStartIndex?: number) => {
    if (matchType !== 'teams') return;
    const current = ensurePairedTeams(teamsRef.current, startingEnergy);
    if (current.length <= 2) return;
    const removeIdx =
      typeof pairStartIndex === 'number' && pairStartIndex >= 0 && pairStartIndex + 1 < current.length
        ? pairStartIndex
        : current.length - 2;
    const removedIds = new Set([current[removeIdx].id, current[removeIdx + 1].id]);
    const remainingTeams = current.filter((t) => !removedIds.has(t.id));

    // Reassign players from the removed pair cleanly across the remaining teams (smallest first)
    const strippedPlayers = playersRef.current.map((p) =>
      p.teamId && removedIds.has(p.teamId) ? { ...p, teamId: undefined } : p
    );
    const { updatedPlayers, updatedTeams } = assignUnassignedPlayersToTeams(
      strippedPlayers,
      remainingTeams,
      startingEnergy,
      false
    );

    hostSyncSeqRef.current++;
    playersRef.current = updatedPlayers;
    teamsRef.current = updatedTeams;
    setPlayers(updatedPlayers);
    setTeams(updatedTeams);
    pushHostStateToServer({ teams: updatedTeams }, updatedPlayers, true);
    playRoyaleSFX('lock', soundMuted);
  };

  const handleMovePlayerToTeam = (playerId: string, targetTeamId: string) => {
    if (matchType !== 'teams') return;
    if (!teamsRef.current.some((t) => t.id === targetTeamId)) return;
    const nextPlayers = playersRef.current.map((p) =>
      p.id === playerId ? { ...p, teamId: targetTeamId } : p
    );
    const nextTeams = syncTeamCaptains(teamsRef.current, nextPlayers);
    hostSyncSeqRef.current++;
    playersRef.current = nextPlayers;
    teamsRef.current = nextTeams;
    setPlayers(nextPlayers);
    setTeams(nextTeams);
    pushHostStateToServer({ teams: nextTeams }, nextPlayers, true);
    playRoyaleSFX('lock', soundMuted);
  };

  const pickNextAiBotOption = (currentPlayers: SumoRoyalePlayer[]) => {
    const existingBots = currentPlayers.filter((p) => p.isBot);
    const usedAiIds = new Set(existingBots.map((p) => p.character));
    return (
      AI_ONLY_CHARACTER_OPTIONS.find((opt) => !usedAiIds.has(opt.id)) ||
      AI_ONLY_CHARACTER_OPTIONS[existingBots.length % AI_ONLY_CHARACTER_OPTIONS.length]
    );
  };

  const handleAddBot = (targetTeamId?: string) => {
    const existingNames = new Set(playersRef.current.map((p) => p.name));
    const aiOpt = pickNextAiBotOption(playersRef.current);
    const baseAiName = `${aiOpt.name} AI`;
    let botName = baseAiName;
    if (existingNames.has(botName)) {
      let suffix = 2;
      while (existingNames.has(`${aiOpt.name} AI ${suffix}`)) {
        suffix++;
      }
      botName = `${aiOpt.name} AI ${suffix}`;
    }

    const newBot: SumoRoyalePlayer = {
      id: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: botName,
      character: aiOpt.id,
      teamId: targetTeamId,
      energy: startingEnergy,
      maxEnergy: startingEnergy,
      eliminated: false,
      wins: 0,
      correctCount: 0,
      totalTimeMs: 0,
      roundPushes: 0,
      roundWrong: 0,
      isBot: true
    };

    hostSyncSeqRef.current++;
    const nextList = [...playersRef.current, newBot];
    if (matchType === 'teams') {
      const { updatedPlayers, updatedTeams } = assignUnassignedPlayersToTeams(
        nextList,
        teamsRef.current,
        startingEnergy,
        false
      );
      playersRef.current = updatedPlayers;
      teamsRef.current = updatedTeams;
      setPlayers(updatedPlayers);
      setTeams(updatedTeams);
      pushHostStateToServer({ teams: updatedTeams }, updatedPlayers, true);
    } else {
      playersRef.current = nextList;
      setPlayers(nextList);
      pushHostStateToServer(undefined, nextList, true);
    }
    playRoyaleSFX('lock', soundMuted);
  };

  const handleKickPlayer = async (targetId: string) => {
    hostSyncSeqRef.current++;
    const nextList = playersRef.current.filter((p) => p.id !== targetId);
    playersRef.current = nextList;
    setPlayers(nextList);
    try {
      await fetch(
        `/api/sumo/room/${encodeURIComponent(roomCode)}/player/${encodeURIComponent(targetId)}`,
        { method: 'DELETE' }
      );
    } catch {}
    if (!isFirestoreQuotaExhausted() && !targetId.startsWith('bot_')) {
      try {
        const kickTs = Date.now();
        await setDoc(
          doc(db, 'ttt_rooms', `sumo_room_${roomCode}`, 'actions', targetId),
          { id: targetId, kicked: true, kickedAt: kickTs, updatedAt: kickTs },
          { merge: true }
        );
      } catch (err) {
        if (isFirestoreQuotaError(err)) {
          markFirestoreQuotaExhausted(err);
        }
      }
    }
    if (matchType === 'teams') {
      // Preserve everyone else's manual team assignments when deleting a player!
      const nextTeams = syncTeamCaptains(
        ensurePairedTeams(teamsRef.current, startingEnergy),
        nextList
      );
      teamsRef.current = nextTeams;
      setTeams(nextTeams);
      pushHostStateToServer({ teams: nextTeams }, nextList, true);
    } else {
      pushHostStateToServer(undefined, nextList, true);
    }
  };

  const handleShuffleTeams = () => {
    hostSyncSeqRef.current++;
    const { updatedPlayers, updatedTeams } = computeAutoBalancedTeams(
      playersRef.current,
      startingEnergy,
      true,
      Math.max(2, teamsRef.current.length)
    );
    playersRef.current = updatedPlayers;
    teamsRef.current = updatedTeams;
    setPlayers(updatedPlayers);
    setTeams(updatedTeams);
    pushHostStateToServer({ teams: updatedTeams }, updatedPlayers, true);
    playRoyaleSFX('lock', soundMuted);
  };

  const handleStartTournament = () => {
    unlockFightingAudio();
    if (role === 'host') {
      hostBattleMusicRef.current?.play();
    }
    let workingPlayers: SumoRoyalePlayer[] = playersRef.current.map((p) => ({
      ...p,
      character: resolveSumoFighterKey(p.character),
      energy: startingEnergy,
      maxEnergy: startingEnergy,
      eliminated: false,
      eliminatedRound: undefined,
      wins: 0,
      correctCount: 0,
      wrongCount: 0,
      answerHistory: [],
      totalTimeMs: 0,
      roundPushes: 0,
      roundWrong: 0,
      roundSpam: 0,
      lastByeRound: undefined
    }));

    let workingTeams: SumoRoyaleTeam[] = [];

    if (matchType === 'solo') {
      while (workingPlayers.length < 2) {
        const existingNames = new Set(workingPlayers.map((p) => p.name));
        const availableOpt = pickNextAiBotOption(workingPlayers);
        let autoBotName = `${availableOpt.name} AI`;
        if (existingNames.has(autoBotName)) {
          let suffix = 2;
          while (existingNames.has(`${availableOpt.name} AI ${suffix}`)) suffix++;
          autoBotName = `${availableOpt.name} AI ${suffix}`;
        }
        workingPlayers.push({
          id: `bot_auto_${Date.now()}_${workingPlayers.length}`,
          name: autoBotName,
          character: availableOpt.id,
          energy: startingEnergy,
          maxEnergy: startingEnergy,
          eliminated: false,
          wins: 0,
          correctCount: 0,
          totalTimeMs: 0,
          roundPushes: 0,
          roundWrong: 0,
          roundSpam: 0,
          isBot: true
        });
      }
    } else {
      // Team Mode is strictly played in Team Pairs (2, 4, 6, 8... teams).
      // Preserve teacher's arranged teams & manual moves, and auto-fill any empty team with 1 AI fighter so every pair fights!
      const paired = ensurePairedTeams(teamsRef.current, startingEnergy).map((t) => ({
        ...t,
        energy: startingEnergy,
        maxEnergy: startingEnergy,
        eliminated: false,
        eliminatedRound: undefined,
        wins: 0
      }));
      const assigned = assignUnassignedPlayersToTeams(
        workingPlayers,
        paired,
        startingEnergy,
        false
      );
      workingPlayers = assigned.updatedPlayers;
      workingTeams = assigned.updatedTeams;

      const existingNames = new Set(workingPlayers.map((p) => p.name));
      let botAutoIdx = 0;
      workingTeams.forEach((team) => {
        const hasMember = workingPlayers.some((p) => p.teamId === team.id && !p.kicked);
        if (!hasMember) {
          const charOpt = pickNextAiBotOption(workingPlayers);
          let name = `${charOpt.name} AI`;
          if (existingNames.has(name)) {
            let suffix = 2;
            while (existingNames.has(`${charOpt.name} AI ${suffix}`)) suffix++;
            name = `${charOpt.name} AI ${suffix}`;
          }
          existingNames.add(name);
          botAutoIdx++;
          workingPlayers.push({
            id: `bot_team_${Date.now()}_${botAutoIdx}`,
            name,
            character: charOpt.id,
            teamId: team.id,
            energy: startingEnergy,
            maxEnergy: startingEnergy,
            eliminated: false,
            wins: 0,
            correctCount: 0,
            totalTimeMs: 0,
            roundPushes: 0,
            roundWrong: 0,
            roundSpam: 0,
            isBot: true
          });
        }
      });
      workingTeams = syncTeamCaptains(workingTeams, workingPlayers);
    }

    // Immediately register room and initial players on Express server so students joining can find it instantly
    hostSyncSeqRef.current++;
    playersRef.current = workingPlayers;
    teamsRef.current = workingTeams;
    setPlayers(workingPlayers);
    setTeams(workingTeams);
    pushHostStateToServer({ phase: 'VS_INTRO', teams: workingTeams }, workingPlayers, true);

    beginNextRound(0, workingPlayers, workingTeams);
  };

  const handlePlayAgainInSameRoom = () => {
    hostBattleMusicRef.current?.stop();
    hostSyncSeqRef.current++;
    resolvingRoundRef.current = 0;
    const baseResetPlayers: SumoRoyalePlayer[] = playersRef.current.map((p) => ({
      ...p,
      energy: startingEnergy,
      maxEnergy: startingEnergy,
      eliminated: false,
      eliminatedRound: undefined,
      wins: 0,
      correctCount: 0,
      wrongCount: 0,
      answerHistory: [],
      totalTimeMs: 0,
      answeredRound: 0,
      roundPushes: 0,
      roundWrong: 0,
      lastPushAt: 0,
      answerIndex: null,
      answerTimeMs: null,
      isCorrect: null
    }));
    let finalResetPlayers: SumoRoyalePlayer[] = baseResetPlayers;
    let resetTeams: SumoRoyaleTeam[] = teamsRef.current.map((t) => ({
      ...t,
      energy: startingEnergy,
      maxEnergy: startingEnergy,
      eliminated: false,
      eliminatedRound: undefined,
      wins: 0
    }));
    if (matchType === 'teams') {
      const assigned = assignUnassignedPlayersToTeams(
        baseResetPlayers,
        resetTeams,
        startingEnergy,
        false
      );
      finalResetPlayers = assigned.updatedPlayers;
      resetTeams = assigned.updatedTeams;
    }

    playersRef.current = finalResetPlayers;
    teamsRef.current = resetTeams;
    matchupsRef.current = [];
    nextMatchupsRef.current = [];
    resultEndsAtRef.current = 0;
    roundNumberRef.current = 0;
    phaseRef.current = 'LOBBY';

    setPlayers(finalResetPlayers);
    setTeams(resetTeams);
    setMatchups([]);
    setNextMatchups([]);
    setResultEndsAt(0);
    setRoundNumber(0);
    setPhase('LOBBY');
    pushHostStateToServer(
      {
        phase: 'LOBBY',
        roundNumber: 0,
        matchups: [],
        nextMatchups: [],
        resultEndsAt: 0,
        teams: resetTeams
      },
      finalResetPlayers,
      true
    );
  };

  // ============================================================================
  // STUDENT ACTIONS: JOIN ROOM, CHANGE CHARACTER, CONTINUOUS ARENA PUSH ANSWER
  // ============================================================================
  const handleStudentJoin = async (
    e?: React.FormEvent,
    overrideOpts?: { name?: string; code?: string; character?: SumoCharacterType; silent?: boolean }
  ) => {
    if (e) e.preventDefault();
    if (!overrideOpts?.silent) {
      unlockFightingAudio();
    }
    const cleanName = (overrideOpts?.name ?? studentName).trim();
    const cleanCode = (overrideOpts?.code ?? studentRoomInput)
      .replace(/[^0-9A-Za-z]/g, '')
      .toUpperCase()
      .slice(0, 6);

    if (!cleanName) {
      if (!overrideOpts?.silent) setJoinError('Please enter your nickname to enter the Dojo!');
      return;
    }
    if (!cleanCode || cleanCode.length < 6) {
      if (!overrideOpts?.silent) {
        setJoinError('Please enter the 6-character Game ID from your teacher.');
      }
      return;
    }

    setIsJoining(true);
    setJoinError(null);
    latestAppliedRoomTsRef.current = 0;
    verifiedFirestoreHostRef.current = false;
    verifiedFirestoreRoomRef.current = null;
    hostApiOriginRef.current = '';

    const cleanChar = resolveSumoFighterKey(overrideOpts?.character ?? studentCharacter);
    const joinTs = Date.now();
    studentCharUpdatedAtRef.current = joinTs;
    studentJoinedAtRef.current = joinTs;
    setStudentName(cleanName);
    setStudentRoomInput(cleanCode);
    setStudentCharacter(cleanChar);

    try {
      localStorage.setItem('sumo_saved_nickname', cleanName);
      localStorage.setItem('paintball_saved_nickname', cleanName);
    } catch {}

    const playerPayload = {
      id: studentId,
      name: cleanName,
      character: cleanChar,
      characterUpdatedAt: joinTs,
      joinedAt: joinTs,
      kicked: false,
      kickedAt: 0
    };

    try {
      // 1. Discover active host via Firestore + same-browser BroadcastChannel in parallel before rejecting
      const [fsRoomData, bcPing] = await Promise.all([
        (async (): Promise<Record<string, any> | null> => {
          if (isFirestoreQuotaExhausted()) return null;
          try {
            const snap = await getDoc(doc(db, 'ttt_rooms', `sumo_room_${cleanCode}`));
            if (!snap.exists()) return null;
            const d = snap.data() as any;
            if (!d || d.hostClosed === true || d.isUninitialized === true) return null;
            if (typeof d.updatedAt === 'number' && Date.now() - d.updatedAt > 60 * 60 * 1000) {
              return null;
            }
            return d;
          } catch (err) {
            if (isFirestoreQuotaError(err)) {
              markFirestoreQuotaExhausted(err);
            }
            return null;
          }
        })(),
        pingLocalSumoHost(cleanCode)
      ]);

      if (fsRoomData) {
        verifiedFirestoreHostRef.current = true;
        verifiedFirestoreRoomRef.current = fsRoomData;
        if (
          typeof fsRoomData.hostApiOrigin === 'string' &&
          /^https?:\/\//i.test(fsRoomData.hostApiOrigin)
        ) {
          hostApiOriginRef.current = fsRoomData.hostApiOrigin;
        }
      } else if (
        bcPing.found &&
        typeof bcPing.room?.hostApiOrigin === 'string' &&
        /^https?:\/\//i.test(bcPing.room.hostApiOrigin)
      ) {
        hostApiOriginRef.current = bcPing.room.hostApiOrigin;
      }

      // 2. Attempt authoritative Express join (trying Host's hostApiOrigin first via CORS, then local origin)
      const apiRes = await fetchSumoApi(
        `/api/sumo/room/${encodeURIComponent(cleanCode)}/player`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            isJoin: true,
            verifiedFirestoreHost: verifiedFirestoreHostRef.current || bcPing.found,
            roomState: verifiedFirestoreRoomRef.current || bcPing.room || undefined,
            player: playerPayload
          })
        },
        5000
      );

      let joinedSuccessfully = false;

      if (apiRes.ok && apiRes.data) {
        joinedSuccessfully = true;
        applyIncomingRoomSnapshot(apiRes.data.room, apiRes.data.players);
      } else if (verifiedFirestoreHostRef.current || bcPing.found) {
        // Cross-origin / offline-API fallback: Firestore or local host tab confirmed this room is live!
        joinedSuccessfully = true;
        const fallbackRoom = verifiedFirestoreRoomRef.current || bcPing.room;
        const fallbackPlayers = Array.isArray(fallbackRoom?.players)
          ? fallbackRoom.players
          : bcPing.players;
        applyIncomingRoomSnapshot(fallbackRoom, fallbackPlayers);
      }

      if (!joinedSuccessfully) {
        if (overrideOpts?.silent) {
          // Only clear stored session when the server explicitly says the room no longer exists (404),
          // NOT on transient iOS wake-up / Wi-Fi reconnect hiccups!
          if (apiRes.status === 404) {
            try { localStorage.removeItem('sumo_royale_active_session'); } catch {}
            try { sessionStorage.removeItem('sumo_royale_active_session'); } catch {}
            clearActiveSumoStudentSession();
          }
        } else {
          setJoinError(
            apiRes.data?.error ||
              `Game ID "${cleanCode}" was not found. Make sure your teacher clicked Host Now!`
          );
        }
        setIsJoining(false);
        return;
      }

      // 3. Mirror student join to Firestore actions subcollection (bridges multi-instance Cloud Run & static hosts)
      lastStudentFirestoreHeartbeatAtRef.current = joinTs;
      mirrorStudentActionToFirestore(cleanCode, playerPayload).catch(() => {});

      // 4. Notify same-browser host tab immediately
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel(`sumo_royale_net_${cleanCode}`);
          bc.postMessage({
            type: 'student_join',
            player: playerPayload
          });
          bc.close();
        }
      } catch {}

      // Persist active session in BOTH localStorage and sessionStorage so iOS/iPadOS Safari tab reloads
      // or screen-lock refreshes seamlessly reclaim the exact student fighter!
      const serializedSession = JSON.stringify({
        roomCode: cleanCode,
        name: cleanName,
        character: cleanChar,
        joinedAt: joinTs
      });
      try { localStorage.setItem('sumo_royale_active_session', serializedSession); } catch {}
      try { sessionStorage.setItem('sumo_royale_active_session', serializedSession); } catch {}
      saveActiveSumoStudentSession({
        roomCode: cleanCode,
        studentId,
        studentName: cleanName,
        studentCharacter: cleanChar,
        joinedAt: joinTs
      });
      // Non-destructively pin ?game=sumo&room=CODE so an OS-forced mobile tab reload drops straight back into the live match
      try {
        const url = new URL(window.location.href);
        if (!url.searchParams.has('launchView') && !url.searchParams.has('hwPin')) {
          if (
            url.searchParams.get('game') !== gameQueryParam ||
            (url.searchParams.get('room') || '').toUpperCase() !== cleanCode
          ) {
            url.searchParams.set('game', gameQueryParam);
            url.searchParams.set('room', cleanCode);
            window.history.replaceState(
              window.history.state,
              '',
              url.pathname + url.search + url.hash
            );
          }
        }
      } catch {}

      setRoomCode(cleanCode);
      setHasJoinedRoom(true);
      if (!overrideOpts?.silent) {
        playRoyaleSFX('lock', soundMuted);
      }
    } catch {
      if (!overrideOpts?.silent) {
        setJoinError('Could not connect to the server. Please check your connection and try again.');
      }
    } finally {
      setIsJoining(false);
    }
  };

  // Auto-reconnect student cleanly after accidental iOS/iPadOS Safari tab reload or screen lock
  useEffect(() => {
    if (role !== 'student' || hasJoinedRoom || autoRejoinAttemptedRef.current) return;
    autoRejoinAttemptedRef.current = true;
    try {
      const raw =
        localStorage.getItem('sumo_royale_active_session') ||
        sessionStorage.getItem('sumo_royale_active_session');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (
        !saved ||
        typeof saved.roomCode !== 'string' ||
        saved.roomCode.length < 6 ||
        typeof saved.name !== 'string' ||
        !saved.name.trim()
      ) {
        return;
      }
      // Keep active session valid for 2 hours to cover full classroom lessons & iPad standby periods
      if (Date.now() - Number(saved.joinedAt || 0) > 2 * 60 * 60 * 1000) {
        try { localStorage.removeItem('sumo_royale_active_session'); } catch {}
        try { sessionStorage.removeItem('sumo_royale_active_session'); } catch {}
        clearActiveSumoStudentSession();
        return;
      }
      const targetUrlCode = (initialRoomCode || '').trim().toUpperCase();
      if (targetUrlCode && targetUrlCode !== saved.roomCode.toUpperCase()) {
        return;
      }
      handleStudentJoin(undefined, {
        name: saved.name,
        code: saved.roomCode,
        character: saved.character,
        silent: true
      }).then(() => {
        // Retry once after 1.6s if iOS Wi-Fi was still waking up when the tab first reloaded
        window.setTimeout(() => {
          if (hasJoinedRoomRef.current) return;
          const stillSaved =
            localStorage.getItem('sumo_royale_active_session') ||
            sessionStorage.getItem('sumo_royale_active_session');
          if (!stillSaved) return;
          handleStudentJoin(undefined, {
            name: saved.name,
            code: saved.roomCode,
            character: saved.character,
            silent: true
          }).catch(() => {});
        }, 1600);
      });
    } catch {}
  }, [role, hasJoinedRoom, initialRoomCode]);

  const handleStudentCharacterChange = async (newChar: SumoCharacterType) => {
    const cleanChar = resolveSumoFighterKey(newChar);
    const now = Date.now();
    studentCharUpdatedAtRef.current = now;
    setStudentCharacter(cleanChar);
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === studentId ? { ...p, character: cleanChar, characterUpdatedAt: now } : p
      )
    );
    if (!hasJoinedRoom) return;
    try {
      const raw =
        localStorage.getItem('sumo_royale_active_session') ||
        sessionStorage.getItem('sumo_royale_active_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        const updated = JSON.stringify({ ...parsed, character: cleanChar });
        try { localStorage.setItem('sumo_royale_active_session', updated); } catch {}
        try { sessionStorage.setItem('sumo_royale_active_session', updated); } catch {}
      }
      saveActiveSumoStudentSession({
        roomCode,
        studentId,
        studentName: studentName.trim(),
        studentCharacter: cleanChar,
        joinedAt: studentJoinedAtRef.current || now
      });
    } catch {}
    const playerPayload = {
      id: studentId,
      name: studentName.trim(),
      character: cleanChar,
      characterUpdatedAt: now
    };
    try {
      broadcastChannelRef.current?.postMessage({
        type: 'student_join',
        player: playerPayload
      });
    } catch {}
    const sentRealtime = Boolean(
      sumoRealtimeRef.current?.sendFromStudent(
        { type: 'student_action', roomCode, player: playerPayload },
        { mirrorToServer: true }
      )
    );
    if (!sentRealtime) {
      mirrorStudentActionToFirestore(roomCode, playerPayload).catch(() => {});
      try {
        await fetchSumoApi(
          `/api/sumo/room/${encodeURIComponent(roomCode)}/player`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              verifiedFirestoreHost: verifiedFirestoreHostRef.current,
              roomState: verifiedFirestoreRoomRef.current || undefined,
              player: playerPayload
            })
          },
          3500
        );
      } catch {}
    }
  };

  // Push Wars Multiplayer: send incremental live push surge (+0.3 / +0.3 / +0.4 = 1.0 full Push) while holding
  const sendStudentPushIncrement = useCallback(
    async (deltaPush: number, isMega = false) => {
      const now = Date.now();
      const nextPushes = Math.round((studentLocalPushesRef.current + deltaPush) * 10) / 10;
      studentLocalPushesRef.current = nextPushes;
      setStudentLocalPushes(nextPushes);
      touchActiveSumoStudentSession();

      const meNow = playersRef.current.find((p) => p.id === studentId);
      const myCid = matchType === 'solo' ? studentId : meNow?.teamId || null;
      const pushStep = 35 / PUSH_WARS_PUSHES_TO_WIN;

      if (myCid) {
        setMatchups((prev) =>
          prev.map((m) => {
            if (m.isBye || m.ringOutWinnerId) return m;
            if (m.leftId !== myCid && m.rightId !== myCid) return m;
            const isLeftInBout = m.leftId === myCid;
            const nextLeft = Math.round(((m.leftPushes || 0) + (isLeftInBout ? deltaPush : 0)) * 10) / 10;
            const nextRight = Math.round(((m.rightPushes || 0) + (!isLeftInBout ? deltaPush : 0)) * 10) / 10;
            const rawPos = 50 + (nextLeft - nextRight) * pushStep;
            const clamped = rawPos >= 84.9 ? 85 : rawPos <= 15.1 ? 15 : Math.max(15, Math.min(85, rawPos));
            const ringOutWinnerId = clamped >= 85 ? m.leftId : clamped <= 15 ? m.rightId : null;
            return {
              ...m,
              leftPushes: nextLeft,
              rightPushes: nextRight,
              battlePos: ringOutWinnerId ? (ringOutWinnerId === m.leftId ? 85 : 15) : clamped,
              lastPusher: isLeftInBout ? 'left' : 'right',
              lastPushAt: now,
              ringOutWinnerId
            };
          })
        );
      }

      const pushPlayerPayload = {
        id: studentId,
        name: studentNameRef.current.trim(),
        character: resolveSumoFighterKey(studentCharacterRef.current),
        characterUpdatedAt: studentCharUpdatedAtRef.current,
        answeredRound: roundNumberRef.current,
        roundPushes: nextPushes,
        roundWrong: studentLocalWrongRef.current,
        lastPushAt: now,
        streak: isMega ? Math.max(3, studentStreakRef.current) : studentStreakRef.current,
        shield: studentShieldRef.current,
        answerHistory: studentAnswerHistoryRef.current
      };

      try {
        broadcastChannelRef.current?.postMessage({
          type: 'student_join',
          player: pushPlayerPayload
        });
      } catch {}

      const sentRealtime = Boolean(
        sumoRealtimeRef.current?.sendFromStudent(
          { type: 'student_action', roomCode: roomCodeRef.current, player: pushPlayerPayload },
          { mirrorToServer: true }
        )
      );
      if (!sentRealtime) {
        mirrorStudentActionToFirestore(roomCodeRef.current, pushPlayerPayload).catch(() => {});
        try {
          await fetchSumoApi(
            `/api/sumo/room/${encodeURIComponent(roomCodeRef.current)}/player`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                verifiedFirestoreHost: verifiedFirestoreHostRef.current,
                roomState: verifiedFirestoreRoomRef.current || undefined,
                player: pushPlayerPayload
              })
            },
            3500
          );
        } catch {}
      }
    },
    [studentId, matchType, mirrorStudentActionToFirestore]
  );

  // Push Wars Student 60fps PUSH & HOLD loop: holding fills 0%->100% and streams live pushes (+0.3, +0.3, +0.4) to Host!
  useEffect(() => {
    if (!isPushWars || role !== 'student' || phase !== 'QUESTION' || !showPushHoldModal) {
      isHoldingPushBtnRef.current = false;
      setIsHoldingPushBtn(false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let lastPulseBucket = -1;
    let finished = false;
    let finishTimer = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (!isHoldingPushBtnRef.current) {
          isHoldingPushBtnRef.current = true;
          setIsHoldingPushBtn(true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        isHoldingPushBtnRef.current = false;
        setIsHoldingPushBtn(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const step = (nowTs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowTs - lastTs) / 1000));
      lastTs = nowTs;

      if (!finished) {
        if (isHoldingPushBtnRef.current) {
          pushHoldProgressRef.current = Math.min(100, pushHoldProgressRef.current + dt * 69);
          const pct = pushHoldProgressRef.current;

          const bucket = Math.floor(pct / 16);
          if (bucket > lastPulseBucket && pct < 100) {
            lastPulseBucket = bucket;
            if (!soundMuted) {
              playPushWarsSFX('hold_pulse', 0.8 + (pct / 100) * 0.75);
            }
          }

          if (pct >= 30 && pushHoldStageSentRef.current < 1) {
            pushHoldStageSentRef.current = 1;
            sendStudentPushIncrement(0.3, false);
          }
          if (pct >= 65 && pushHoldStageSentRef.current < 2) {
            pushHoldStageSentRef.current = 2;
            sendStudentPushIncrement(0.3, false);
          }
          if (pct >= 100 && pushHoldStageSentRef.current < 3) {
            pushHoldStageSentRef.current = 3;
            finished = true;
            isHoldingPushBtnRef.current = false;
            setIsHoldingPushBtn(false);
            setPushHoldProgress(100);
            setPushHoldCompleteFlash(true);
            if (!soundMuted) playPushWarsSFX('mega_push');
            sendStudentPushIncrement(0.4, true);

            finishTimer = window.setTimeout(() => {
              setStudentPushCharge(0);
              setShowPushHoldModal(false);
              setPushHoldProgress(0);
              setPushHoldCompleteFlash(false);
              pushHoldProgressRef.current = 0;
              pushHoldStageSentRef.current = 0;
            }, 460);
            return;
          }
        } else if (pushHoldProgressRef.current > 0) {
          pushHoldProgressRef.current = Math.max(0, pushHoldProgressRef.current - dt * 28);
        }

        setPushHoldProgress(Math.round(pushHoldProgressRef.current));
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (finishTimer) window.clearTimeout(finishTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isPushWars, role, phase, showPushHoldModal, soundMuted, sendStudentPushIncrement]);

  // Continuous 1-minute tug-of-war answer handler on Student Arena screen
  const handleStudentArenaAnswer = async (
    optIndex: number,
    activeQ: SumoRoyaleQuestion,
    myMatchupsList: SumoRoyaleMatchup[],
    myContenderId: string | null,
    canPlay: boolean
  ) => {
    unlockFightingAudio();
    const hasOpenBout = myMatchupsList.some((m) => !m.isBye && !m.ringOutWinnerId);
    if (
      phase !== 'QUESTION' ||
      (isPushWars && (studentStunned || showPushHoldModal)) ||
      !canPlay ||
      !myContenderId ||
      !hasOpenBout
    ) {
      return;
    }

    const now = Date.now();
    touchActiveSumoStudentSession();

    const showStudentPenalty = (
      title: string,
      subtitle: string,
      reason: 'wrong' | 'spam'
    ) => {
      setStudentPenaltyNotice({
        title,
        subtitle,
        hpLost: 10,
        reason,
        key: now + Math.random()
      });
      if (studentPenaltyTimerRef.current) {
        window.clearTimeout(studentPenaltyTimerRef.current);
      }
      studentPenaltyTimerRef.current = window.setTimeout(() => {
        setStudentPenaltyNotice(null);
      }, 1450);
    };

    const applyOptimisticSelfHpDrain = (deltaHp = 10) => {
      const openIds = new Set(
        myMatchupsList.filter((m) => !m.isBye && !m.ringOutWinnerId).map((m) => m.id)
      );
      if (openIds.size === 0) return;
      setMatchups((prev) =>
        prev.map((m) => {
          if (!openIds.has(m.id) || m.ringOutWinnerId || m.isBye) return m;
          const isLeftInBout = m.leftId === myContenderId;
          const curLeftHp = typeof m.leftHp === 'number' ? m.leftHp : 100;
          const curRightHp = typeof m.rightHp === 'number' ? m.rightHp : 100;
          const nextLeftHp = isLeftInBout ? Math.max(0, curLeftHp - deltaHp) : curLeftHp;
          const nextRightHp = !isLeftInBout ? Math.max(0, curRightHp - deltaHp) : curRightHp;
          const ringOutWinnerId =
            nextRightHp <= 0
              ? m.leftId
              : nextLeftHp <= 0
              ? m.rightId
              : null;
          const rawPos = 50 + ((nextLeftHp - nextRightHp) / 10) * getPushStepPercent(matchType);
          const clamped = Math.max(15, Math.min(85, rawPos));
          return {
            ...m,
            leftHp: ringOutWinnerId === m.rightId ? 0 : nextLeftHp,
            rightHp: ringOutWinnerId === m.leftId ? 0 : nextRightHp,
            battlePos: ringOutWinnerId
              ? ringOutWinnerId === m.leftId
                ? 85
                : 15
              : clamped,
            ringOutWinnerId
          };
        })
      );
    };

    const syncStudentActionPayload = async (payload: Record<string, any>) => {
      try {
        broadcastChannelRef.current?.postMessage({
          type: 'student_join',
          player: payload
        });
      } catch {}
      const sentRealtime = Boolean(
        sumoRealtimeRef.current?.sendFromStudent(
          { type: 'student_action', roomCode, player: payload },
          { mirrorToServer: true }
        )
      );
      if (!sentRealtime) {
        mirrorStudentActionToFirestore(roomCode, payload).catch(() => {});
        try {
          await fetchSumoApi(
            `/api/sumo/room/${encodeURIComponent(roomCode)}/player`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                verifiedFirestoreHost: verifiedFirestoreHostRef.current,
                roomState: verifiedFirestoreRoomRef.current || undefined,
                player: payload
              })
            },
            3500
          );
        } catch {}
      }
    };

    // Tournament-parity spam / repeated press detection (-10 HP penalty!) for Hamster Combat
    if (!isPushWars) {
      const history = studentPressTimestampsRef.current.filter((ts) => now - ts <= 1300);
      const prevPressGap = history.length > 0 ? now - history[history.length - 1] : Infinity;
      history.push(now);
      studentPressTimestampsRef.current = history;

      // 1. Repeated pressing while stunned or frozen -> -10 HP!
      if (studentStunned || studentFrozen) {
        const sinceLocked = now - studentLockedAtRef.current;
        if (
          (sinceLocked >= 180 || history.length >= 2) &&
          now - studentLastSpamPenaltyAtRef.current >= 550
        ) {
          studentLastSpamPenaltyAtRef.current = now;
          const nextSpam = studentLocalSpamRef.current + 1;
          studentLocalSpamRef.current = nextSpam;
          setStudentLocalSpam(nextSpam);
          playRoyaleSFX('stun', soundMuted);
          showStudentPenalty('STOP SPAMMING!', 'Repeated pressing drains -10 HP!', 'spam');
          setStudentPowerCallout('⚠️ STOP SPAMMING! -10 HP!');
          applyOptimisticSelfHpDrain(10);
          await syncStudentActionPayload({
            id: studentId,
            name: studentName.trim(),
            character: resolveSumoFighterKey(studentCharacter),
            characterUpdatedAt: studentCharUpdatedAtRef.current,
            answeredRound: roundNumber,
            roundPushes: studentLocalPushesRef.current,
            roundWrong: studentLocalWrongRef.current,
            roundSpam: nextSpam,
            streak: 0,
            shield: false,
            answerHistory: studentAnswerHistoryRef.current
          });
        }
        return;
      }

      // 2. Fast repeated pressing on an active question -> -10 HP!
      if (prevPressGap < 300 || history.length >= 3) {
        if (now - studentLastSpamPenaltyAtRef.current >= 550) {
          studentLastSpamPenaltyAtRef.current = now;
          const nextSpam = studentLocalSpamRef.current + 1;
          studentLocalSpamRef.current = nextSpam;
          setStudentLocalSpam(nextSpam);
          setStudentStreak(0);
          playRoyaleSFX('stun', soundMuted);
          showStudentPenalty('FAST PRESSING DETECTED!', 'Slow down! Repeated pressing drains -10 HP!', 'spam');
          setStudentPowerCallout('⚠️ FAST PRESSING! -10 HP!');
          applyOptimisticSelfHpDrain(10);
          await syncStudentActionPayload({
            id: studentId,
            name: studentName.trim(),
            character: resolveSumoFighterKey(studentCharacter),
            characterUpdatedAt: studentCharUpdatedAtRef.current,
            answeredRound: roundNumber,
            roundPushes: studentLocalPushesRef.current,
            roundWrong: studentLocalWrongRef.current,
            roundSpam: nextSpam,
            streak: 0,
            shield: false,
            answerHistory: studentAnswerHistoryRef.current
          });
        }
        return;
      }
    }

    const isCorrect = optIndex === activeQ.answerIndex;
    const answerRecord: SumoRoyaleAnswerRecord = {
      id: `${studentId}_${roundNumber}_${now}_${Math.random().toString(36).slice(2, 6)}`,
      round: roundNumber,
      questionId: activeQ.id,
      questionText: String(activeQ.text || '').trim() || `Question #${studentQuestionIdx + 1}`,
      selectedAnswer: String(activeQ.options?.[optIndex] ?? ''),
      correctAnswer: String(activeQ.options?.[activeQ.answerIndex] ?? ''),
      isCorrect,
      timestamp: now
    };
    const nextAnswerHistory = mergePlayerAnswerHistory(studentAnswerHistoryRef.current, [answerRecord]);
    studentAnswerHistoryRef.current = nextAnswerHistory;
    setStudentAnswerHistory(nextAnswerHistory);

    // PUSH WARS MULTIPLAYER: Answer 3 correct questions -> open interactive PUSH & HOLD modal to push on Host!
    if (isPushWars) {
      if (isCorrect) {
        const nextStreak = studentStreak + 1;
        const nextCharge = Math.min(3, studentPushCharge + 1);
        setStudentStreak(nextStreak);
        setStudentPushCharge(nextCharge);
        setStudentLastFeedback('correct');
        setStudentQuestionIdx((idx) => idx + 1);

        if (nextCharge >= 3) {
          if (!soundMuted) playPushWarsSFX('charge_ready');
          pushHoldProgressRef.current = 0;
          pushHoldStageSentRef.current = 0;
          isHoldingPushBtnRef.current = false;
          setPushHoldProgress(0);
          setIsHoldingPushBtn(false);
          setPushHoldCompleteFlash(false);
          setShowPushHoldModal(true);
          setStudentPowerCallout('🔥 3/3 CHARGED! PRESS & HOLD TO PUSH!');
        } else {
          if (!soundMuted) playPushWarsSFX('charge_tick');
          setStudentPowerCallout(
            `⚡ PUSH CHARGE ${nextCharge}/3 — ${3 - nextCharge} MORE TO PUSH!`
          );
        }

        window.setTimeout(() => {
          setStudentLastFeedback(null);
        }, 420);

        const chargePlayerPayload = {
          id: studentId,
          name: studentName.trim(),
          character: resolveSumoFighterKey(studentCharacter),
          characterUpdatedAt: studentCharUpdatedAtRef.current,
          answeredRound: roundNumber,
          roundPushes: studentLocalPushesRef.current,
          roundWrong: studentLocalWrong,
          streak: nextStreak,
          shield: studentShield,
          answerHistory: nextAnswerHistory
        };
        try {
          broadcastChannelRef.current?.postMessage({
            type: 'student_join',
            player: chargePlayerPayload
          });
        } catch {}
        const sentRealtime = Boolean(
          sumoRealtimeRef.current?.sendFromStudent(
            { type: 'student_action', roomCode, player: chargePlayerPayload },
            { mirrorToServer: true }
          )
        );
        if (!sentRealtime) {
          mirrorStudentActionToFirestore(roomCode, chargePlayerPayload).catch(() => {});
        }
        return;
      } else {
        const nextWrong = studentLocalWrong + 1;
        setStudentLocalWrong(nextWrong);
        setStudentStreak(0);
        setStudentStunned(true);
        setStudentLastFeedback('wrong');
        setStudentPowerCallout('❌ Wrong! Try the next question!');
        if (!soundMuted) playPushWarsSFX('slip');

        window.setTimeout(() => {
          setStudentStunned(false);
          setStudentLastFeedback(null);
          setStudentQuestionIdx((idx) => idx + 1);
        }, 950);

        const wrongPayload = {
          id: studentId,
          name: studentName.trim(),
          character: resolveSumoFighterKey(studentCharacter),
          characterUpdatedAt: studentCharUpdatedAtRef.current,
          answeredRound: roundNumber,
          roundPushes: studentLocalPushesRef.current,
          roundWrong: nextWrong,
          streak: 0,
          shield: false,
          answerHistory: nextAnswerHistory
        };
        try {
          broadcastChannelRef.current?.postMessage({
            type: 'student_join',
            player: wrongPayload
          });
        } catch {}
        const sentRealtime = Boolean(
          sumoRealtimeRef.current?.sendFromStudent(
            { type: 'student_action', roomCode, player: wrongPayload },
            { mirrorToServer: true }
          )
        );
        if (!sentRealtime) {
          mirrorStudentActionToFirestore(roomCode, wrongPayload).catch(() => {});
        }
        return;
      }
    }

    if (isCorrect) {
      const nextStreak = studentStreak + 1;
      const unlocksShield = nextStreak === 3;
      const nextShield = studentShield || unlocksShield;
      // Every correct answer lands 1 clean hit (-10 HP) — 10 hits knocks out the opponent!
      const pushGain = 1;
      const nextPushes = studentLocalPushes + pushGain;

      setStudentStreak(nextStreak);
      setStudentShield(nextShield);
      setStudentLocalPushes(nextPushes);
      setStudentPushingAnim(true);
      setStudentLastFeedback('correct');
      setStudentQuestionIdx((idx) => idx + 1);

      if (nextStreak >= 4) {
        playRoyaleSFX('heavy', soundMuted);
        playFighterBattleCry(studentCharacter, 'heavy');
        setStudentPowerCallout(`⚡ ${nextStreak}x YOKOZUNA FURY! (-10 HP HIT!)`);
      } else if (nextStreak === 3) {
        playRoyaleSFX('heavy', soundMuted);
        playFighterBattleCry(studentCharacter, 'jump_kick');
        setStudentPowerCallout('🛡️ 3x STREAK! IRON MAWASHI SHIELD UNLOCKED!');
      } else if (nextStreak === 2) {
        playRoyaleSFX('combo', soundMuted);
        playFighterBattleCry(studentCharacter, 'kick');
        setStudentPowerCallout('🔥 2x COMBO HIT! KEEP STRIKING!');
      } else {
        playRoyaleSFX('taiko', soundMuted);
        playFighterBattleCry(studentCharacter, 'punch');
        setStudentPowerCallout(null);
      }

      window.setTimeout(() => {
        setStudentPushingAnim(false);
        setStudentLastFeedback(null);
      }, 450);

      // Optimistic local arena battlePos update across all active arenas this contender is fighting in
      const myMatchupIds = new Set(
        myMatchupsList
          .filter((m) => !m.isBye && !m.ringOutWinnerId)
          .map((m) => m.id)
      );
      if (myMatchupIds.size > 0) {
        setMatchups((prev) =>
          prev.map((m) => {
            if (!myMatchupIds.has(m.id) || m.ringOutWinnerId || m.isBye) return m;
            const isLeftInBout = m.leftId === myContenderId;
            const nextLeft = isLeftInBout ? (m.leftPushes || 0) + pushGain : m.leftPushes || 0;
            const nextRight = !isLeftInBout ? (m.rightPushes || 0) + pushGain : m.rightPushes || 0;
            const curLeftHp = typeof m.leftHp === 'number' ? m.leftHp : 100;
            const curRightHp = typeof m.rightHp === 'number' ? m.rightHp : 100;
            const nextLeftHp = !isLeftInBout ? Math.max(0, curLeftHp - 10) : curLeftHp;
            const nextRightHp = isLeftInBout ? Math.max(0, curRightHp - 10) : curRightHp;
            const rawPos = 50 + ((nextLeftHp - nextRightHp) / 10) * getPushStepPercent(matchType);
            const clamped = Math.max(15, Math.min(85, rawPos));
            const ringOutWinnerId =
              nextRightHp <= 0
                ? m.leftId
                : nextLeftHp <= 0
                ? m.rightId
                : null;
            return {
              ...m,
              leftPushes: nextLeft,
              rightPushes: nextRight,
              leftHp: ringOutWinnerId === m.rightId ? 0 : nextLeftHp,
              rightHp: ringOutWinnerId === m.leftId ? 0 : nextRightHp,
              battlePos: ringOutWinnerId
                ? ringOutWinnerId === m.leftId
                  ? 85
                  : 15
                : clamped,
              lastPusher: isLeftInBout ? 'left' : 'right',
              lastPushAt: now,
              ringOutWinnerId
            };
          })
        );
      }

      const pushPlayerPayload = {
        id: studentId,
        name: studentName.trim(),
        character: resolveSumoFighterKey(studentCharacter),
        characterUpdatedAt: studentCharUpdatedAtRef.current,
        answeredRound: roundNumber,
        roundPushes: nextPushes,
        roundWrong: studentLocalWrongRef.current,
        roundSpam: studentLocalSpamRef.current,
        lastPushAt: now,
        streak: nextStreak,
        shield: nextShield,
        answerHistory: nextAnswerHistory
      };
      await syncStudentActionPayload(pushPlayerPayload);
    } else {
      // Tournament-parity incorrect answer: drains -10 HP immediately, shows warning, stuns 1s (1st mistake) or freezes 3s (2nd consecutive mistake)!
      studentLockedAtRef.current = now;
      const nextWrong = studentLocalWrongRef.current + 1;
      studentLocalWrongRef.current = nextWrong;
      setStudentLocalWrong(nextWrong);
      setStudentStreak(0);
      setStudentShield(false);

      applyOptimisticSelfHpDrain(10);
      showStudentPenalty(
        'WRONG ANSWER!',
        'Read carefully — wrong answers drain -10 HP!',
        'wrong'
      );

      const nextMistakes = studentMistakesRef.current + 1;
      if (studentStunTimerRef.current) {
        window.clearTimeout(studentStunTimerRef.current);
      }

      if (nextMistakes >= 2) {
        studentMistakesRef.current = 0;
        setStudentFrozen(true);
        setStudentStunned(false);
        setStudentLastFeedback('wrong');
        setStudentPowerCallout('❄️ FROZEN! -10 HP!');
        if (!soundMuted) playFightingSFX('freeze');
        studentStunTimerRef.current = window.setTimeout(() => {
          setStudentFrozen(false);
          setStudentLastFeedback(null);
          setStudentPowerCallout(null);
          setStudentQuestionIdx((idx) => idx + 1);
        }, 3000);
      } else {
        studentMistakesRef.current = nextMistakes;
        setStudentStunned(true);
        setStudentFrozen(false);
        setStudentLastFeedback('wrong');
        setStudentPowerCallout('✖ WRONG ANSWER! -10 HP!');
        playRoyaleSFX('stun', soundMuted);
        studentStunTimerRef.current = window.setTimeout(() => {
          setStudentStunned(false);
          setStudentLastFeedback(null);
          setStudentPowerCallout(null);
          setStudentQuestionIdx((idx) => idx + 1);
        }, 1000);
      }

      const wrongPlayerPayload = {
        id: studentId,
        name: studentName.trim(),
        character: resolveSumoFighterKey(studentCharacter),
        characterUpdatedAt: studentCharUpdatedAtRef.current,
        answeredRound: roundNumber,
        roundPushes: studentLocalPushesRef.current,
        roundWrong: nextWrong,
        roundSpam: studentLocalSpamRef.current,
        streak: 0,
        shield: false,
        answerHistory: nextAnswerHistory
      };
      await syncStudentActionPayload(wrongPlayerPayload);
    }
  };

  // Construct join link for QR code and Copy button
  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?game=${gameQueryParam}&room=${roomCode}`
      : `https://play.eslgamestudio.com/?game=${gameQueryParam}&room=${roomCode}`;

  const displayHostDomain =
    typeof window !== 'undefined' ? window.location.host : 'play.eslgamestudio.com';

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(joinUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {}
  };

  // Lookup helper for contenders (either Player in Solo mode or Team in Teams mode)
  const getContenderDisplay = (contenderId?: string | null) => {
    if (!contenderId) return null;
    if (matchType === 'solo') {
      const p = players.find((pl) => pl.id === contenderId);
      if (!p) return null;
      const isMe = role === 'student' && p.id === studentId;
      const resolvedChar =
        isMe && studentCharUpdatedAtRef.current > Number(p.characterUpdatedAt || 0)
          ? resolveSumoFighterKey(studentCharacter)
          : resolveSumoFighterKey(p.character);
      return {
        id: p.id,
        name: p.name,
        character: resolvedChar,
        energy: p.energy,
        maxEnergy: p.maxEnergy,
        eliminated: p.eliminated,
        pushes: p.answeredRound === roundNumber ? p.roundPushes || 0 : 0,
        streak: isMe ? studentStreak : (p.answeredRound === roundNumber ? p.streak || 0 : 0),
        shield: isMe ? studentShield : Boolean(p.answeredRound === roundNumber && p.shield),
        subLabel: p.isBot ? 'Dojo Bot' : 'Fighter',
        members: undefined as ArenaTeamMember[] | undefined
      };
    } else {
      const t = teams.find((tm) => tm.id === contenderId);
      if (!t) return null;
      const members = players.filter((p) => p.teamId === t.id && !p.kicked);
      const pushes = members.reduce(
        (sum, m) => sum + (m.answeredRound === roundNumber ? m.roundPushes || 0 : 0),
        0
      );
      const maxStreak = members.reduce(
        (mx, m) =>
          Math.max(
            mx,
            role === 'student' && m.id === studentId
              ? studentStreak
              : m.answeredRound === roundNumber
              ? m.streak || 0
              : 0
          ),
        0
      );
      const anyShield = members.some((m) =>
        role === 'student' && m.id === studentId
          ? studentShield
          : Boolean(m.answeredRound === roundNumber && m.shield)
      );
      // Honor players' chosen fighter instead of static team presets:
      // Order team members so the student (or captain) leads at front while ALL teammates stand on the team's side!
      const myMember = role === 'student' ? members.find((m) => m.id === studentId) : undefined;
      const captain = members.find((m) => !m.isBot) || members[0];
      const leadId = myMember?.id || captain?.id;

      const arenaMembers: ArenaTeamMember[] = [...members]
        .sort((a, b) => {
          if (a.id === leadId) return -1;
          if (b.id === leadId) return 1;
          if (Boolean(a.isBot) !== Boolean(b.isBot)) return a.isBot ? 1 : -1;
          return a.id.localeCompare(b.id);
        })
        .map((m) => ({
          id: m.id,
          name: m.name,
          isBot: m.isBot,
          character:
            role === 'student' &&
            m.id === studentId &&
            studentCharUpdatedAtRef.current > Number(m.characterUpdatedAt || 0)
              ? resolveSumoFighterKey(studentCharacter)
              : resolveSumoFighterKey(m.character)
        }));

      const teamChar = arenaMembers[0]?.character || resolveSumoFighterKey(t.character);
      return {
        id: t.id,
        name: t.name,
        character: teamChar,
        energy: t.energy,
        maxEnergy: t.maxEnergy,
        eliminated: t.eliminated,
        pushes,
        streak: maxStreak,
        shield: anyShield,
        subLabel: `${members.length} Fighter${members.length === 1 ? '' : 's'}`,
        members: arenaMembers.length > 0 ? arenaMembers : undefined
      };
    }
  };

  // ============================================================================
  // RENDER 1: STUDENT JOIN, LIVE 1-MINUTE DOHYO ARENA & WINNER SHOWCASE
  // ============================================================================
  if (role === 'student') {
    const me = players.find((p) => p.id === studentId);
    const myContenderId = matchType === 'solo' ? studentId : me?.teamId || null;
    const myMatchups = matchups.filter(
      (m) => Boolean(myContenderId) && (m.leftId === myContenderId || m.rightId === myContenderId)
    );
    const isDoubleArena = myMatchups.length > 1;
    const myMatchup = myMatchups[0];
    const amILeft = myMatchup ? myMatchup.leftId === myContenderId : true;
    const myContender = getContenderDisplay(myContenderId);
    const isConfirmedEliminated = Boolean(
      myContender && (myContender.eliminated || myContender.energy <= 0)
    );
    const canStudentPlay = Boolean(
      (!isConfirmedEliminated && myContender && myContender.energy > 0) ||
        (!myContender && myMatchups.length > 0)
    );
    const isSyncingFighter = Boolean(hasJoinedRoom && !myContender && !isConfirmedEliminated && myMatchups.length === 0);
    const opponentId = myMatchup
      ? amILeft
        ? myMatchup.rightId
        : myMatchup.leftId
      : null;
    const opponentContender = getContenderDisplay(opponentId);

    const leftFighter = amILeft ? myContender : opponentContender;
    const rightFighter = amILeft ? opponentContender : myContender;

    // 1A. Student Pre-Join Screen (Blue Single-Player Hamster Combat Design — Compact & Always Visible Enter Button)
    if (!hasJoinedRoom) {
      return (
        <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
          {/* Top Bar */}
          <div className="relative z-30 w-full sm:w-[92%] max-w-[920px] mx-auto px-2 sm:px-0 pt-2 sm:pt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSafeStudentExit}
              className="relative px-3.5 sm:px-4 py-1.5 min-h-[40px] rounded-full bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:from-white hover:to-[#e0f2fe] text-[#0c2d57] font-black text-xs sm:text-sm border-[2.5px] border-white ring-2 ring-[#0284c7]/60 shadow-[0_4px_0_#0369a1,0_6px_12px_rgba(3,105,161,0.28)] flex items-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5 touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4 stroke-[3]" />
              <span>Back</span>
            </button>

            <div className="px-3 sm:px-4 py-1.5 rounded-full bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] text-white font-black text-[11px] sm:text-sm border-[2.5px] border-[#bae6fd] shadow-[0_4px_0_#075985] flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span>{brandName}</span>
            </div>
          </div>

          <div className="relative z-20 w-full flex-1 flex flex-col items-center justify-center py-1.5 sm:py-2 px-2 sm:px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div className="w-full max-w-[260px] sm:max-w-[440px] -mb-2 sm:-mb-3">
              <GameLogo
                src={brandBannerSrc}
                alt={brandName}
                framed={false}
              />
            </div>

            <div
              className="relative z-20 w-full max-w-[680px] mx-auto rounded-2xl sm:rounded-[40px] p-3 sm:p-6 border-4 sm:border-[6px] border-white ring-2 sm:ring-4 ring-[#6bc2ff]/85 shadow-[0_22px_55px_rgba(7,48,94,0.42),0_6px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)]"
              style={{
                background:
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
              }}
            >
              <form onSubmit={handleStudentJoin} className="space-y-2.5 sm:space-y-3.5">
                {joinError && (
                  <div className="p-2 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-700 text-xs sm:text-sm font-black text-center">
                    {joinError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div>
                    <label className="block text-[10px] sm:text-xs font-black uppercase tracking-wider text-[#0c2d57] mb-1">
                      Room ID
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={studentRoomInput}
                      onChange={(e) =>
                        setStudentRoomInput(
                          e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
                        )
                      }
                      placeholder="800803"
                      className="w-full px-2 sm:px-3.5 py-2 sm:py-2.5 text-lg sm:text-2xl font-black tracking-widest text-center uppercase rounded-xl sm:rounded-2xl border-[2.5px] sm:border-[3px] border-[#0284c7] focus:border-[#0c2d57] focus:outline-none bg-white text-[#0c2d57] shadow-inner tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] sm:text-xs font-black uppercase tracking-wider text-[#0c2d57] mb-1">
                      Fighter Name
                    </label>
                    <input
                      type="text"
                      maxLength={18}
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Your name..."
                      className="w-full px-2 sm:px-3.5 py-2 sm:py-2.5 text-base sm:text-xl font-black text-center rounded-xl sm:rounded-2xl border-[2.5px] sm:border-[3px] border-[#0284c7] focus:border-[#0c2d57] focus:outline-none bg-white text-[#0c2d57] shadow-inner"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-black uppercase tracking-wider text-[#0c2d57] mb-1.5 text-center">
                    {isPushWars ? 'Pick Your Push Wars Character (12 Colors)' : 'Pick Your Fighter'}
                  </label>
                  {isPushWars ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[260px] overflow-y-auto px-0.5 py-0.5">
                      {PUSH_WARS_CHARACTER_OPTIONS.map((opt) => {
                        const selected = studentCharacter === opt.id;
                        return (
                          <button
                            key={opt.pwId}
                            type="button"
                            onClick={() => {
                              setStudentCharacter(opt.id);
                              if (!soundMuted) playPushWarsSFX('select');
                            }}
                            style={
                              selected
                                ? {
                                    background: `linear-gradient(180deg, ${opt.color} 0%, ${opt.accent} 100%)`,
                                    borderColor: '#0f172a',
                                    boxShadow: '0 4px 0 #0f172a',
                                  }
                                : undefined
                            }
                            className={`p-1.5 sm:p-2 rounded-xl sm:rounded-2xl border-[2.5px] sm:border-[3px] flex flex-col items-center justify-between transition-all cursor-pointer touch-manipulation ${
                              selected
                                ? 'text-white ring-2 ring-[#fde047] -translate-y-0.5'
                                : 'bg-white/95 hover:bg-sky-50 text-[#0c2d57] border-[#7dd3fc] shadow-[0_3px_0_#38bdf8]'
                            }`}
                          >
                            <div className="h-16 sm:h-20 flex items-center justify-center">
                              <PushWarsAvatarIcon
                                character={opt.id}
                                fallbackSide={opt.pwId === 'girl' ? 'right' : 'left'}
                                pose="ready"
                                fill
                                className="h-full w-auto"
                              />
                            </div>
                            <span
                              className={`text-[11px] sm:text-xs font-black uppercase text-center mt-1 truncate w-full ${
                                selected ? 'text-white drop-shadow-[0_1px_0_rgba(0,0,0,0.5)]' : 'text-[#0c2d57]'
                              }`}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2.5">
                      {SUMO_CHARACTER_OPTIONS.map((opt) => {
                        const selected = studentCharacter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              unlockFightingAudio();
                              setStudentCharacter(opt.id);
                            }}
                            className={`p-1 sm:p-2 rounded-xl sm:rounded-2xl border-[2.5px] sm:border-[3px] flex flex-col items-center justify-between transition-all cursor-pointer touch-manipulation ${
                              selected
                                ? 'bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] text-white border-[#0c2d57] ring-2 ring-[#fde047] shadow-[0_4px_0_#0c2d57] -translate-y-0.5'
                                : 'bg-white/95 hover:bg-sky-50 text-[#0c2d57] border-[#7dd3fc] shadow-[0_3px_0_#38bdf8]'
                            }`}
                          >
                            <div className="h-16 sm:h-24 flex items-center justify-center overflow-visible">
                              <div className="scale-[0.65] sm:scale-75">
                                <SumoCharacter team="left" character={opt.id} size="card" />
                              </div>
                            </div>
                            <span
                              className={`text-[10px] sm:text-xs font-black uppercase truncate w-full text-center mt-0.5 ${
                                selected ? 'text-white drop-shadow-[0_1px_0_#0c2d57]' : 'text-[#0c2d57]'
                              }`}
                            >
                              {opt.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="pt-1 flex justify-center">
                  <button
                    type="submit"
                    disabled={isJoining}
                    className="group relative w-full sm:w-auto min-w-[240px] min-h-[50px] rounded-xl sm:rounded-2xl px-6 sm:px-8 py-3 sm:py-3.5 bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] border-[3px] border-[#0c2d57] shadow-[0_5px_0_#0c2d57,0_10px_18px_rgba(12,45,87,0.28)] hover:brightness-105 hover:-translate-y-0.5 active:translate-y-1 active:shadow-[0_2px_0_#0c2d57] transition-all duration-150 flex items-center justify-center gap-2.5 cursor-pointer text-white font-black tracking-wide touch-manipulation"
                  >
                    <div className="pointer-events-none absolute inset-x-3 top-1 h-2.5 rounded-full bg-gradient-to-b from-white/70 to-transparent" />
                    <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3.2]" />
                    <span className="text-lg sm:text-2xl font-black text-white uppercase drop-shadow-[0_2px_0_#035388]">
                      {isJoining ? 'Entering...' : 'Enter Arena'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </GameBackground>
      );
    }

    // 1B. Student Waiting Lobby (Blue Single-Player Hamster Combat Theme)
    if (phase === 'LOBBY' || phase === 'SETTINGS') {
      const myTeam =
        matchType === 'teams' && me?.teamId
          ? teams.find((t) => t.id === me.teamId)
          : null;

      return (
        <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
          <div className="relative z-30 w-full sm:w-[92%] max-w-[920px] mx-auto px-2 sm:px-0 pt-2 sm:pt-3 flex items-center justify-between gap-2">
            <div className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] text-white font-black text-xs sm:text-sm border-[2.5px] border-white shadow-[0_4px_0_rgba(12,45,87,0.35)] flex items-center gap-2">
              <span>ROOM: {roomCode}</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block">
                <EnergyBar
                  energy={me?.energy ?? startingEnergy}
                  maxEnergy={me?.maxEnergy ?? startingEnergy}
                  side="left"
                  size="sm"
                />
              </div>
              <button
                onClick={handleSafeStudentExit}
                className="px-3.5 sm:px-4 py-1.5 min-h-[40px] rounded-full bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] text-[#0c2d57] font-black text-xs sm:text-sm border-[2.5px] border-white ring-2 ring-[#0284c7]/60 shadow-[0_4px_0_#0369a1] flex items-center gap-1 cursor-pointer touch-manipulation"
              >
                <X className="w-4 h-4 stroke-[3]" />
                <span>Leave</span>
              </button>
            </div>
          </div>

          <div className="relative z-20 w-full flex-1 flex flex-col items-center justify-center py-2 px-2 sm:px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div
              className="w-full max-w-[540px] mx-auto rounded-2xl sm:rounded-[34px] p-3.5 sm:p-6 border-4 sm:border-[6px] border-white ring-2 sm:ring-4 ring-[#6bc2ff]/85 shadow-[0_22px_55px_rgba(7,48,94,0.42),0_6px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)] flex flex-col items-center text-center"
              style={{
                background:
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
              }}
            >
              <div className="px-3 py-0.5 rounded-full bg-[#0284c7]/15 border border-[#0284c7]/30 text-[#0369a1] text-[11px] sm:text-xs font-black uppercase tracking-widest mb-1">
                {matchType === 'teams' ? 'Combat Squad Battle' : 'Solo 1v1 Live Arena'}
              </div>
              <h2 className="text-xl sm:text-3xl font-black text-[#0c2d57] mb-1.5 sm:mb-2">
                {me?.name || studentName}
              </h2>

              {myTeam && (
                <div className="mb-1.5 px-3.5 py-1 rounded-xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-2 border-white text-white font-black text-xs uppercase tracking-wider shadow">
                  Squad: {myTeam.name}
                </div>
              )}

              <div className="my-1 p-2.5 sm:p-3 rounded-2xl sm:rounded-3xl bg-white/90 border-[3px] border-[#7dd3fc] shadow-inner">
                {isPushWars ? (
                  <PushWarsAvatarIcon
                    character={studentCharacter}
                    fallbackSide={myTeam?.id === teams[1]?.id ? 'right' : 'left'}
                    size={120}
                  />
                ) : (
                  <SumoCharacter
                    team="left"
                    character={studentCharacter}
                    compact={!isMobileClient}
                    size={isMobileClient ? 'card' : undefined}
                  />
                )}
              </div>

              <div className="my-1.5 sm:my-2">
                <EnergyBar
                  energy={me?.energy ?? startingEnergy}
                  maxEnergy={me?.maxEnergy ?? startingEnergy}
                  side="left"
                  size="md"
                />
              </div>

              <p className="text-[11px] sm:text-xs font-extrabold text-[#0369a1] mb-1.5 sm:mb-2">
                {isPushWars ? 'Switch Your Push Wars Character:' : 'Switch your Fighter while waiting:'}
              </p>
              {isPushWars ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2 w-full max-h-[180px] overflow-y-auto px-0.5 py-0.5">
                  {PUSH_WARS_CHARACTER_OPTIONS.map((opt) => {
                    const active = studentCharacter === opt.id;
                    return (
                      <button
                        key={opt.pwId}
                        type="button"
                        onClick={() => {
                          handleStudentCharacterChange(opt.id);
                          if (!soundMuted) playPushWarsSFX('select');
                        }}
                        style={
                          active
                            ? {
                                background: `linear-gradient(180deg, ${opt.color} 0%, ${opt.accent} 100%)`,
                                borderColor: '#0f172a',
                                boxShadow: '0 3px 0 #0f172a',
                              }
                            : undefined
                        }
                        className={`px-2 py-1.5 min-h-[44px] rounded-xl border-[2.5px] font-black text-[11px] uppercase cursor-pointer transition-all touch-manipulation flex items-center justify-center gap-1.5 ${
                          active
                            ? 'text-white'
                            : 'bg-white hover:bg-sky-50 text-[#0c2d57] border-[#7dd3fc]'
                        }`}
                      >
                        <PushWarsAvatarIcon character={opt.id} pose="ready" size={28} />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2 w-full">
                  {SUMO_CHARACTER_OPTIONS.map((opt) => {
                    const active = studentCharacter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleStudentCharacterChange(opt.id)}
                        className={`px-2 py-2 min-h-[42px] rounded-xl border-[2.5px] font-black text-[11px] uppercase truncate cursor-pointer transition-all touch-manipulation ${
                          active
                            ? 'bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] text-white border-[#0c2d57] shadow-[0_3px_0_#0c2d57]'
                            : 'bg-white hover:bg-sky-50 text-[#0c2d57] border-[#7dd3fc]'
                        }`}
                      >
                        {opt.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-3 sm:mt-4 px-4 sm:px-5 py-2 rounded-full bg-white/90 border-2 border-[#7dd3fc] text-[#0c2d57] font-black text-xs sm:text-base shadow text-center">
              Waiting for host to start... ({players.length} fighter{players.length === 1 ? '' : 's'} ready)
            </div>
          </div>
        </GameBackground>
      );
    }

    // 1C. Student VS_INTRO Screen (Blue Single-Player Hamster Combat Theme)
    if (phase === 'VS_INTRO') {
      const isMyBye = Boolean(myMatchup?.isBye);
      const isLateSoloSpectator = canStudentPlay && !myMatchup && matchType === 'solo';
      return (
        <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
          <div className="relative z-20 w-full flex-1 flex flex-col justify-between p-2 sm:p-6 select-none">
            <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pt-0.5 sm:pt-1">
              <div className="px-2.5 sm:px-3 py-1 rounded-full bg-slate-950/85 border-2 border-white/80 text-white font-black text-[11px] sm:text-xs tracking-wider shadow-md tabular-nums">
                Room: <span className="text-amber-300">{roomCode}</span>
              </div>
              <div className="inline-block px-3 sm:px-5 py-1 sm:py-1.5 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] text-white font-black text-xs sm:text-sm uppercase tracking-wider sm:tracking-widest border-2 sm:border-[3px] border-white shadow-lg">
                Round {roundNumber} •{' '}
                {isLateSoloSpectator
                  ? 'Entering Next Round'
                  : isMyBye
                  ? 'Bye Round'
                  : isDoubleArena
                  ? 'Double-Arena!'
                  : matchType === 'teams'
                  ? 'Squad Battle'
                  : '1v1 Live Match'}
              </div>
              <div className="hidden sm:block w-24" />
            </div>

            {!canStudentPlay ? (
              <div className="my-auto max-w-md mx-auto bg-white/95 border-[5px] border-white ring-4 ring-[#6bc2ff] rounded-3xl p-5 sm:p-6 text-center shadow-2xl text-[#0c2d57]">
                <Eye className="w-12 h-12 text-[#0284c7] mx-auto mb-2" />
                <h2 className="text-xl sm:text-2xl font-black uppercase mb-1">
                  Out of Energy — Eliminated
                </h2>
                <p className="text-xs sm:text-sm text-[#0369a1] font-bold">
                  Your fighter has 0 energy and cannot play anymore. Spectate the remaining battles!
                </p>
              </div>
            ) : isLateSoloSpectator ? (
              <div className="my-auto max-w-md mx-auto bg-white/95 border-[5px] border-white ring-4 ring-amber-400 rounded-3xl p-5 sm:p-6 text-center shadow-2xl text-[#0c2d57]">
                <Clock className="w-12 h-12 text-amber-500 mx-auto mb-2" />
                <h2 className="text-xl sm:text-2xl font-black uppercase mb-1">
                  Joined Mid-Round!
                </h2>
                <p className="text-xs sm:text-sm text-[#0369a1] font-bold mb-3">
                  Watch this live clash — your fighter will automatically enter the arena in Round{' '}
                  {roundNumber + 1}!
                </p>
                <div className="inline-flex justify-center">
                  <EnergyBar
                    energy={myContender?.energy ?? startingEnergy}
                    maxEnergy={myContender?.maxEnergy ?? startingEnergy}
                    side="left"
                    size="md"
                  />
                </div>
              </div>
            ) : isMyBye ? (
              <div
                className="my-auto max-w-lg mx-auto w-full rounded-3xl sm:rounded-[36px] p-4 sm:p-6 border-4 sm:border-[6px] border-white ring-4 ring-emerald-400 shadow-2xl flex flex-col items-center text-center text-[#0c2d57]"
                style={{
                  background:
                    'linear-gradient(180deg, #d1fae5 0%, #ecfdf5 35%, #ffffff 70%, #a7f3d0 100%)'
                }}
              >
                <div className="px-3.5 py-1 rounded-full bg-emerald-600 text-white font-black text-xs uppercase tracking-widest mb-2.5 border border-white">
                  🛡️ BYE ROUND — AUTO-ADVANCE!
                </div>
                <div className="p-3 sm:p-4 rounded-3xl bg-white/95 border-[3px] border-emerald-400 shadow-md mb-2.5">
                  <SumoCharacter
                    team="left"
                    character={myContender?.character || studentCharacter}
                    compact={!isMobileClient}
                    size={isMobileClient ? 'card' : undefined}
                  />
                </div>
                <h2 className="text-xl sm:text-2xl font-black uppercase text-emerald-900 mb-1">
                  {myContender?.name || studentName}
                </h2>
                <p className="text-xs sm:text-sm font-bold text-emerald-700 mb-3">
                  Odd number of fighters this round! Your energy is protected while you watch the live arena.
                </p>
                <EnergyBar
                  energy={myContender?.energy ?? startingEnergy}
                  maxEnergy={myContender?.maxEnergy ?? startingEnergy}
                  side="left"
                  size="md"
                />
              </div>
            ) : isDoubleArena ? (
              <div className="my-auto grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 max-w-5xl mx-auto w-full">
                {myMatchups.map((m, bIdx) => {
                  const bLeft = getContenderDisplay(m.leftId);
                  const bRight = getContenderDisplay(m.rightId);
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl sm:rounded-3xl p-3 sm:p-4 border-4 sm:border-[5px] border-white ring-2 sm:ring-4 ring-[#6bc2ff] shadow-2xl flex flex-col items-center text-[#0c2d57]"
                      style={{
                        background:
                          'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
                      }}
                    >
                      <div className="px-3 py-0.5 rounded-full bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] text-white font-black text-xs uppercase tracking-widest mb-2 sm:mb-3 border border-white">
                        Arena {bIdx + 1} of {myMatchups.length}
                      </div>
                      <div className="grid grid-cols-11 items-center gap-1.5 sm:gap-2 w-full">
                        <div className="col-span-5 flex flex-col items-center">
                          <div className="bg-[#0055fe] text-white border border-white px-2 py-0.5 rounded-lg font-black text-[11px] sm:text-xs uppercase truncate max-w-full mb-1">
                            {bLeft?.name || 'Blue'} {m.leftId === myContenderId ? '(YOU)' : ''}
                          </div>
                          <SumoCharacter
                            team="left"
                            character={bLeft?.character || studentCharacter}
                            size="card"
                          />
                          <div className="mt-1 scale-90 sm:scale-100">
                            <EnergyBar
                              energy={bLeft?.energy ?? startingEnergy}
                              maxEnergy={bLeft?.maxEnergy ?? startingEnergy}
                              side="left"
                              size="sm"
                            />
                          </div>
                        </div>
                        <div className="col-span-1 flex justify-center">
                          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-b from-[#ffd166] via-[#ff8c42] to-[#e04819] text-white font-black italic text-sm sm:text-base flex items-center justify-center border-2 border-white shadow">
                            VS
                          </div>
                        </div>
                        <div className="col-span-5 flex flex-col items-center">
                          <div className="bg-[#cc0000] text-white border border-white px-2 py-0.5 rounded-lg font-black text-[11px] sm:text-xs uppercase truncate max-w-full mb-1">
                            {bRight?.name || 'Red'} {m.rightId === myContenderId ? '(YOU)' : ''}
                          </div>
                          <SumoCharacter
                            team="right"
                            character={bRight?.character || 'ronaldo'}
                            size="card"
                          />
                          <div className="mt-1 scale-90 sm:scale-100">
                            <EnergyBar
                              energy={bRight?.energy ?? startingEnergy}
                              maxEnergy={bRight?.maxEnergy ?? startingEnergy}
                              side="right"
                              size="sm"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="my-auto grid grid-cols-11 items-center gap-1.5 sm:gap-4 max-w-4xl mx-auto w-full rounded-2xl sm:rounded-[36px] p-3 sm:p-6 border-4 sm:border-[6px] border-white ring-2 sm:ring-4 ring-[#6bc2ff] shadow-2xl"
                style={{
                  background:
                    'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
                }}
              >
                <div className="col-span-5 flex flex-col items-center min-w-0">
                  <div className="bg-[#0055fe] text-white border-2 border-white px-2.5 sm:px-5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl font-black text-xs sm:text-lg uppercase tracking-wide shadow-md mb-2 sm:mb-3 max-w-full truncate">
                    {leftFighter?.name || 'Blue'} {amILeft ? '(YOU)' : ''}
                  </div>
                  <div className="p-2 sm:p-4 rounded-2xl sm:rounded-3xl bg-white/95 border-[2.5px] sm:border-[3px] border-[#38bdf8] shadow-md">
                    <SumoCharacter
                      team="left"
                      character={leftFighter?.character || studentCharacter}
                      compact={!isMobileClient}
                      size={isMobileClient ? 'card' : undefined}
                    />
                  </div>
                  <div className="mt-2 sm:mt-3 scale-[0.82] sm:scale-100">
                    <EnergyBar
                      energy={leftFighter?.energy ?? startingEnergy}
                      maxEnergy={leftFighter?.maxEnergy ?? startingEnergy}
                      side="left"
                      size="md"
                    />
                  </div>
                  {matchType === 'teams' && leftFighter?.members && leftFighter.members.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-1 max-w-full">
                      {leftFighter.members.map((tm) => (
                        <span
                          key={tm.id}
                          className="px-1.5 sm:px-2 py-0.5 rounded-lg bg-[#0055fe]/15 border border-[#0055fe]/35 text-[#0c2d57] font-black text-[10px] sm:text-[11px] truncate max-w-[90px] sm:max-w-[110px]"
                        >
                          {tm.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="col-span-1 flex items-center justify-center">
                  <div className="w-10 h-10 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#ffd166] via-[#ff8c42] to-[#e04819] border-2 sm:border-4 border-white shadow-xl flex items-center justify-center font-black italic text-lg sm:text-3xl text-white">
                    VS
                  </div>
                </div>

                <div className="col-span-5 flex flex-col items-center min-w-0">
                  <div className="bg-[#cc0000] text-white border-2 border-white px-2.5 sm:px-5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl font-black text-xs sm:text-lg uppercase tracking-wide shadow-md mb-2 sm:mb-3 max-w-full truncate">
                    {rightFighter?.name || 'Red'} {!amILeft ? '(YOU)' : ''}
                  </div>
                  <div className="p-2 sm:p-4 rounded-2xl sm:rounded-3xl bg-white/95 border-[2.5px] sm:border-[3px] border-rose-400 shadow-md">
                    <SumoCharacter
                      team="right"
                      character={rightFighter?.character || 'ronaldo'}
                      compact={!isMobileClient}
                      size={isMobileClient ? 'card' : undefined}
                    />
                  </div>
                  <div className="mt-2 sm:mt-3 scale-[0.82] sm:scale-100">
                    <EnergyBar
                      energy={rightFighter?.energy ?? startingEnergy}
                      maxEnergy={rightFighter?.maxEnergy ?? startingEnergy}
                      side="right"
                      size="md"
                    />
                  </div>
                  {matchType === 'teams' && rightFighter?.members && rightFighter.members.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-1 max-w-full">
                      {rightFighter.members.map((tm) => (
                        <span
                          key={tm.id}
                          className="px-1.5 sm:px-2 py-0.5 rounded-lg bg-[#cc0000]/15 border border-[#cc0000]/35 text-[#7f1d1d] font-black text-[10px] sm:text-[11px] truncate max-w-[90px] sm:max-w-[110px]"
                        >
                          {tm.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="text-center font-black text-[#0c2d57] uppercase tracking-wider sm:tracking-widest text-xs sm:text-sm drop-shadow-[0_1px_0_rgba(255,255,255,0.9)] pb-[max(0.25rem,env(safe-area-inset-bottom))]">
              Answer Fast to Strike Your Opponent! 10 Hits = K.O.!
            </div>
          </div>
        </GameBackground>
      );
    }

    // 1D. Student LIVE-ACTION SUMO DOHYO ARENA Screen (1-Minute Match)
    if (phase === 'QUESTION') {
      const validRoundPool = roundQuestionPool.filter(
        (q) => q && Array.isArray(q.options) && q.options.length > 0
      );
      const validCurrQ =
        currentQuestion && Array.isArray(currentQuestion.options) && currentQuestion.options.length > 0
          ? currentQuestion
          : null;
      const activePool =
        validRoundPool.length > 0
          ? validRoundPool
          : validCurrQ
          ? [validCurrQ]
          : normalizedQuestions;
      const activeQ =
        activePool[studentQuestionIdx % activePool.length] ||
        validCurrQ ||
        normalizedQuestions[0];
      const safeOptions =
        Array.isArray(activeQ?.options) && activeQ.options.length > 0
          ? activeQ.options
          : normalizedQuestions[0].options;

      const parsedQ = parseOptionContent(activeQ?.text || '');
      const qImg = activeQ?.image || parsedQ.imageUrl;
      const qText = activeQ?.image
        ? activeQ.text
        : parsedQ.text || activeQ?.text || '';

      const isMyBye = Boolean(myMatchup?.isBye);
      const isLateSoloSpectator = canStudentPlay && !myMatchup && matchType === 'solo';
      // If spectator, late solo joiner, or bye round, show live arena view of the first active matchup
      const displayMatchup =
        canStudentPlay && myMatchup && !isMyBye
          ? myMatchup
          : matchups.find((m) => !m.isBye && m.rightId) || myMatchup;

      const amILeftInDisplay = displayMatchup
        ? displayMatchup.leftId === myContenderId
        : true;
      const isFightingInDisplay =
        canStudentPlay &&
        !isMyBye &&
        !isLateSoloSpectator &&
        Boolean(
          displayMatchup &&
            (displayMatchup.leftId === myContenderId ||
              displayMatchup.rightId === myContenderId)
        );

      const arenaLeft = displayMatchup
        ? getContenderDisplay(displayMatchup.leftId)
        : leftFighter;
      const arenaRight = displayMatchup
        ? getContenderDisplay(displayMatchup.rightId)
        : rightFighter;

      const liveBattlePos = displayMatchup?.battlePos ?? 50;
      const ringOutWinnerName = displayMatchup?.ringOutWinnerId
        ? displayMatchup.ringOutWinnerId === displayMatchup.leftId
          ? arenaLeft?.name || 'Blue Team'
          : arenaRight?.name || 'Red Team'
        : null;

      const allMyArenasFinished =
        myMatchups.length > 0 && myMatchups.every((m) => Boolean(m.ringOutWinnerId));

      const recentPushAge = Date.now() - (displayMatchup?.lastPushAt || 0);
      const isLeftPushingNow =
        (isFightingInDisplay && amILeftInDisplay && studentPushingAnim) ||
        (displayMatchup?.lastPusher === 'left' && recentPushAge < 650);
      const isRightPushingNow =
        (isFightingInDisplay && !amILeftInDisplay && studentPushingAnim) ||
        (displayMatchup?.lastPusher === 'right' && recentPushAge < 650);

      const mySideTheme = amILeftInDisplay
        ? {
            deckBg: 'bg-[#0055fe] border-[#0038b3]',
            btnHover: 'hover:bg-blue-50',
            label: 'BLUE SIDE (YOU)'
          }
        : {
          deckBg: isPushWars ? 'bg-[#e11d74] border-[#9d174d]' : 'bg-[#cc0000] border-[#990000]',
          btnHover: isPushWars ? 'hover:bg-pink-50' : 'hover:bg-red-50',
          label: isPushWars ? 'PINK SIDE (YOU)' : 'RED SIDE (YOU)'
        };

      const displayWinnerSide: 'left' | 'right' | null = displayMatchup?.ringOutWinnerId
        ? displayMatchup.ringOutWinnerId === displayMatchup.leftId
          ? 'left'
          : 'right'
        : null;

      // PUSH WARS MULTIPLAYER STUDENT SCREEN: ONLY Questions + 3-Correct Charge Bar + Interactive PUSH & HOLD Pop-Up!
      // Characters & pushing live strictly on the Host screen.
      if (isPushWars) {
        const myTeamObj = teams.find((t) => t.id === myContenderId) || null;
        const isBlueTeam = amILeftInDisplay;
        const teamCharacterId: SumoCharacterType = isBlueTeam ? 'warrior_mouse' : 'ninja_mouse';
        const teamAccentGrad = isBlueTeam
          ? 'from-[#4daeff] via-[#2f96ff] to-[#1d4ed8]'
          : 'from-[#ff7bc0] via-[#ff58a8] to-[#db2777]';
        const teamRingColor = isBlueTeam ? 'border-sky-300' : 'border-pink-300';
        const teamLabel = myTeamObj?.name || (isBlueTeam ? 'Blue Team' : 'Pink Team');
        const optionLetters = ['A', 'B', 'C', 'D'];

        return (
          <div
            id="sumo-royale-container"
            className={`w-full h-[100dvh] max-h-[100dvh] flex-1 relative overflow-hidden select-none flex flex-col bg-gradient-to-b ${teamAccentGrad}`}
          >
            {/* Compact Top Team & Round Status Strip */}
            <div className="w-full max-w-3xl mx-auto px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-20 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={handleSafeStudentExit}
                  className="p-2 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-white/25 cursor-pointer touch-manipulation shrink-0"
                  title="Leave Game"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-950/75 border border-white/30 text-white min-w-0">
                  <PushWarsAvatarIcon
                    character={teamCharacterId}
                    fallbackSide={isBlueTeam ? 'left' : 'right'}
                    size={28}
                  />
                  <span className="font-black text-xs sm:text-sm uppercase truncate">
                    {teamLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="px-3 py-1 rounded-full bg-slate-950/85 border-2 border-white text-white font-black text-xs sm:text-sm tabular-nums flex items-center gap-1.5 shadow">
                  <span className="text-amber-300">
                    ROUND {roundNumber}
                  </span>
                  <span className="text-white/40">|</span>
                  <span>{formatMatchTimer(secondsLeft)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundMuted((m) => !m)}
                  className="p-2 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-white/25 cursor-pointer touch-manipulation"
                >
                  {soundMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
                </button>
              </div>
            </div>

            {/* 3-Correct Push Power Charge Bar */}
            <div className="w-full max-w-2xl mx-auto px-3 pb-2 z-20 shrink-0">
              <div className="rounded-2xl bg-slate-950/75 border-2 border-white/35 px-3.5 py-2 flex items-center justify-between gap-3 text-white shadow-lg">
                <div className="flex items-center gap-2">
                  <Zap className={`w-5 h-5 ${studentPushCharge >= 3 ? 'text-amber-300 animate-bounce' : 'text-amber-300'}`} />
                  <span className="font-black text-xs sm:text-sm uppercase tracking-wide">
                    Push Power
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-1 max-w-[240px]">
                  {[1, 2, 3].map((slot) => {
                    const filled = studentPushCharge >= slot;
                    return (
                      <div
                        key={slot}
                        className={`h-4 flex-1 rounded-full border-2 transition-all duration-200 ${
                          filled
                            ? isBlueTeam
                              ? 'bg-gradient-to-r from-sky-300 to-amber-300 border-white shadow-[0_0_12px_rgba(253,224,71,0.8)] scale-105'
                              : 'bg-gradient-to-r from-pink-300 to-amber-300 border-white shadow-[0_0_12px_rgba(253,224,71,0.8)] scale-105'
                            : 'bg-white/15 border-white/30'
                        }`}
                      />
                    );
                  })}
                </div>
                <span className="font-black text-xs sm:text-sm tabular-nums text-amber-300 shrink-0">
                  {studentPushCharge}/3
                </span>
              </div>
              {studentPowerCallout && !showPushHoldModal && (
                <div className="mt-1.5 text-center">
                  <span
                    className={`inline-block px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wide border ${
                      studentLastFeedback === 'wrong'
                        ? 'bg-rose-600 text-white border-white'
                        : 'bg-amber-300 text-slate-950 border-slate-950'
                    }`}
                  >
                    {studentPowerCallout}
                  </span>
                </div>
              )}
            </div>

            {/* MAIN QUESTIONS-ONLY BODY */}
            <div className="flex-1 w-full max-w-2xl mx-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col justify-center gap-3 min-h-0 overflow-y-auto z-10">
              {!canStudentPlay || allMyArenasFinished ? (
                <div className="rounded-3xl bg-white/95 border-4 border-white shadow-2xl p-6 text-center text-slate-900">
                  <Trophy className="w-12 h-12 text-amber-500 mx-auto mb-2" />
                  <h2 className="text-2xl font-black uppercase">
                    {allMyArenasFinished ? 'Round Complete!' : 'Watch the Host Screen!'}
                  </h2>
                  <p className="text-sm font-bold text-slate-600 mt-1">
                    {allMyArenasFinished
                      ? 'Look at the big screen for the celebration & next round!'
                      : 'Get ready for the next pushing round!'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Question Card */}
                  <div className={`rounded-3xl bg-white border-4 ${teamRingColor} shadow-[0_10px_28px_rgba(15,23,42,0.28)] p-4 sm:p-6 text-center flex flex-col items-center justify-center gap-2.5`}>
                    <div className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                      Answer 3 Correct to Push on the Big Screen!
                    </div>
                    {qImg && (
                      <img
                        src={qImg}
                        alt="Question"
                        className="max-h-36 sm:max-h-48 w-auto rounded-2xl object-contain border-2 border-slate-100 shadow-sm"
                      />
                    )}
                    {qText && (
                      <div className="text-xl sm:text-3xl font-black text-slate-900 leading-snug break-words">
                        {qText}
                      </div>
                    )}
                  </div>

                  {/* 4 Multiple-Choice Answer Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    {safeOptions.map((optRaw, optIdx) => {
                      const parsedOpt = parseOptionContent(optRaw);
                      return (
                        <button
                          key={`${activeQ?.id || studentQuestionIdx}-${optIdx}`}
                          type="button"
                          disabled={studentStunned || showPushHoldModal}
                          onClick={() =>
                            handleStudentArenaAnswer(
                              optIdx,
                              activeQ,
                              myMatchups,
                              myContenderId,
                              canStudentPlay
                            )
                          }
                          className={`group relative w-full min-h-[64px] sm:min-h-[82px] rounded-2xl border-[3px] border-slate-900 bg-white hover:bg-amber-50 active:translate-y-0.5 shadow-[0_5px_0_rgba(15,23,42,0.85)] active:shadow-[0_2px_0_rgba(15,23,42,0.85)] px-3.5 py-2.5 flex items-center gap-3 text-left transition-all cursor-pointer touch-manipulation ${
                            studentStunned ? 'opacity-60 pointer-events-none' : ''
                          }`}
                        >
                          <span
                            className={`w-9 h-9 rounded-xl font-black text-base flex items-center justify-center shrink-0 text-white shadow-inner ${
                              isBlueTeam ? 'bg-[#2f96ff]' : 'bg-[#ff58a8]'
                            }`}
                          >
                            {optionLetters[optIdx] || optIdx + 1}
                          </span>
                          <div className="flex-1 min-w-0 flex items-center gap-2">
                            {parsedOpt.imageUrl && (
                              <img
                                src={parsedOpt.imageUrl}
                                alt=""
                                className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200"
                              />
                            )}
                            <span className="font-black text-base sm:text-lg text-slate-900 leading-tight break-words">
                              {parsedOpt.text || (parsedOpt.imageUrl ? '' : optRaw)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* INTERACTIVE PUSH & HOLD POP-UP MODAL (Triggers after 3 Correct Answers!) */}
            {showPushHoldModal && (
              <div className="fixed inset-0 z-[120] bg-slate-950/80 flex items-center justify-center p-4 animate-in fade-in zoom-in-95 duration-150">
                <div
                  className={`w-full max-w-md rounded-[32px] border-4 border-white shadow-[0_24px_60px_rgba(0,0,0,0.55)] p-5 sm:p-6 flex flex-col items-center text-center text-white bg-gradient-to-b ${teamAccentGrad}`}
                >
                  <div className="px-4 py-1 rounded-full bg-amber-300 text-slate-950 font-black text-xs uppercase tracking-widest border-2 border-slate-950 shadow mb-2">
                    3/3 READY · POWER PUSH!
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight drop-shadow-[0_3px_0_rgba(15,23,42,0.75)]">
                    {pushHoldCompleteFlash
                      ? '💥 MEGA PUSH SENT!'
                      : isHoldingPushBtn
                      ? 'KEEP HOLDING!!'
                      : 'PRESS & HOLD TO PUSH!'}
                  </h2>
                  <p className="text-xs sm:text-sm font-bold text-white/95 mt-1 mb-4">
                    Hold the button so your {isBlueTeam ? 'Blue Boy' : 'Pink Girl'} pushes on the Host screen!
                  </p>

                  {/* Moving Power Bar with Sliding 2D Character Icon */}
                  <div className="w-full mb-5 px-1">
                    <div className="relative h-10 w-full rounded-full bg-slate-950/75 border-[3px] border-white shadow-inner overflow-visible">
                      <div
                        className="h-full rounded-full transition-[width] duration-75"
                        style={{
                          width: `${pushHoldProgress}%`,
                          background: isBlueTeam
                            ? 'linear-gradient(90deg, #38bdf8 0%, #fde047 100%)'
                            : 'linear-gradient(90deg, #f472b6 0%, #fde047 100%)'
                        }}
                      />
                      {/* Sliding 2D Team Character Icon along the Bar */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-[left] duration-75 pointer-events-none"
                        style={{ left: `${Math.max(8, Math.min(94, pushHoldProgress))}%` }}
                      >
                        <div className="w-14 h-14 rounded-full bg-white border-[3px] border-slate-950 shadow-lg flex items-center justify-center p-1">
                          <PushWarsAvatarIcon
                            character={teamCharacterId}
                            fallbackSide={isBlueTeam ? 'left' : 'right'}
                            pose={pushHoldCompleteFlash ? 'win' : 'push'}
                            size={44}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-black uppercase text-white/90 mt-2 px-1 tabular-nums">
                      <span>0%</span>
                      <span className="text-amber-300 text-sm">{pushHoldProgress}% POWER</span>
                      <span>100% MAX</span>
                    </div>
                  </div>

                  {/* BIG TACTILE HOLD BUTTON */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      isHoldingPushBtnRef.current = true;
                      setIsHoldingPushBtn(true);
                    }}
                    onPointerUp={() => {
                      isHoldingPushBtnRef.current = false;
                      setIsHoldingPushBtn(false);
                    }}
                    onPointerLeave={() => {
                      isHoldingPushBtnRef.current = false;
                      setIsHoldingPushBtn(false);
                    }}
                    onPointerCancel={() => {
                      isHoldingPushBtnRef.current = false;
                      setIsHoldingPushBtn(false);
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`w-44 h-44 sm:w-48 sm:h-48 rounded-full border-[6px] border-white flex flex-col items-center justify-center gap-1 select-none touch-none cursor-pointer transition-transform duration-100 ${
                      pushHoldCompleteFlash
                        ? 'bg-emerald-400 scale-110 shadow-[0_0_45px_rgba(52,211,153,0.95)]'
                        : isHoldingPushBtn
                        ? 'bg-amber-300 scale-95 shadow-[0_0_40px_rgba(253,224,71,0.95)]'
                        : 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 shadow-[0_10px_0_#9a3412,0_18px_30px_rgba(0,0,0,0.45)] active:scale-95'
                    }`}
                  >
                    <PushWarsAvatarIcon
                      character={teamCharacterId}
                      fallbackSide={isBlueTeam ? 'left' : 'right'}
                      pose={pushHoldCompleteFlash ? 'win' : 'push'}
                      size={88}
                      className={isHoldingPushBtn ? 'animate-pulse' : ''}
                    />
                    <span className="font-black text-lg sm:text-xl uppercase tracking-wider text-slate-950 leading-none">
                      {pushHoldCompleteFlash ? 'BOOM!' : isHoldingPushBtn ? 'PUSHING!' : 'HOLD!'}
                    </span>
                  </button>

                  <div className="mt-4 text-[11px] font-bold text-white/85">
                    Tip: Press &amp; hold button (or hold Spacebar) until 100%!
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      }

      return (
        <div
          id="sumo-royale-container"
          className="w-full h-[100dvh] max-h-[100dvh] flex-1 relative overflow-hidden select-none flex flex-col"
        >
          <RoyaleArenaEnvironment
            isPushWars={isPushWars}
            battlePos={liveBattlePos}
            winner={isDoubleArena ? null : ringOutWinnerName}
            winnerSide={isDoubleArena ? null : displayWinnerSide}
            isRumbling={isLeftPushingNow || isRightPushingNow}
            containerRef={pushEnvContainerRef}
          >
            {/* TOP FIGHTING ARENA HUD: Single-Player Tekken Dual Slanted Health Bars, Portraits & Timer */}
            <div className="w-full flex flex-col gap-0.5 sm:gap-1 shrink-0 z-50 relative px-0.5 sm:px-2">
              <div className="w-full flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={handleSafeStudentExit}
                  className="p-1.5 sm:p-2 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-slate-950/80 hover:bg-slate-900 text-white shadow-md border border-white/20 transition-all cursor-pointer touch-manipulation"
                  title="Leave Game"
                >
                  <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                <div className="flex items-center gap-1 sm:gap-1.5 bg-slate-950/85 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg shadow-md border border-white/25 text-white">
                  <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-amber-300">
                    <span className="sm:hidden">R{roundNumber}</span>
                    <span className="hidden sm:inline">Round {roundNumber}</span>
                  </span>
                  <span className="text-white/30">•</span>
                  <span className="text-[10px] sm:text-[11px] font-black text-sky-200 tabular-nums">
                    <span className="hidden sm:inline">Room: </span>
                    <strong className="text-white">{roomCode}</strong>
                  </span>
                  <FullscreenButton
                    targetId="sumo-royale-container"
                    className="!p-1 sm:!p-1.5 !rounded-md !bg-white/15 hover:!bg-white/25 !text-white !border-0 !shadow-none cursor-pointer touch-manipulation"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      unlockFightingAudio();
                      setSoundMuted((m) => !m);
                    }}
                    className="p-1 sm:p-1.5 rounded-md hover:bg-white/15 text-white transition-all cursor-pointer touch-manipulation"
                    title={soundMuted ? 'Unmute Sound' : 'Mute Sound'}
                  >
                    {soundMuted ? (
                      <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                    )}
                  </button>
                </div>
              </div>

              <SinglePlayerTekkenHud
                leftName={arenaLeft?.name || 'Blue Fighter'}
                rightName={arenaRight?.name || 'Red Fighter'}
                leftCharacter={arenaLeft?.character || 'warrior_mouse'}
                rightCharacter={arenaRight?.character || 'ronaldo'}
                battlePos={liveBattlePos}
                leftHp={displayMatchup?.leftHp}
                rightHp={displayMatchup?.rightHp}
                leftPushes={displayMatchup?.leftPushes || 0}
                rightPushes={displayMatchup?.rightPushes || 0}
                leftStreak={arenaLeft?.streak || 0}
                rightStreak={arenaRight?.streak || 0}
                leftShield={Boolean(arenaLeft?.shield)}
                rightShield={Boolean(arenaRight?.shield)}
                leftEnergy={arenaLeft?.energy ?? startingEnergy}
                leftMaxEnergy={arenaLeft?.maxEnergy ?? startingEnergy}
                rightEnergy={arenaRight?.energy ?? startingEnergy}
                rightMaxEnergy={arenaRight?.maxEnergy ?? startingEnergy}
                leftWon={Boolean(
                  displayMatchup?.ringOutWinnerId &&
                    displayMatchup.ringOutWinnerId === displayMatchup.leftId
                )}
                rightWon={Boolean(
                  displayMatchup?.ringOutWinnerId &&
                    displayMatchup.ringOutWinnerId === displayMatchup.rightId
                )}
                roundNumber={roundNumber}
                secondsLeft={secondsLeft}
                matchType={matchType}
                isPushWars={isPushWars}
              />
            </div>

            {/* CENTER: LIVE-ACTION 3D FIGHTING ARENA(S) — flex-1 min-h-0 so Question & Answers below are ALWAYS visible on every device */}
            <div className="flex-1 w-full max-w-[1380px] mx-auto flex flex-col items-center justify-center relative min-h-0 overflow-hidden">
              {isDoubleArena && canStudentPlay ? (
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-2.5 px-2 items-center">
                  {myMatchups.map((m, idx) => {
                    const bLeft = getContenderDisplay(m.leftId);
                    const bRight = getContenderDisplay(m.rightId);
                    const bPos = m.battlePos ?? 50;
                    const bLeftIsMe = m.leftId === myContenderId;
                    const bAge = Date.now() - (m.lastPushAt || 0);
                    const bLeftPushing =
                      (bLeftIsMe && studentPushingAnim) ||
                      (m.lastPusher === 'left' && bAge < 650);
                    const bRightPushing =
                      (!bLeftIsMe && studentPushingAnim) ||
                      (m.lastPusher === 'right' && bAge < 650);
                    const bRingOutName = m.ringOutWinnerId
                      ? m.ringOutWinnerId === m.leftId
                        ? bLeft?.name || 'Blue'
                        : bRight?.name || 'Red'
                      : null;

                    return (
                      <div
                        key={m.id}
                        className="bg-slate-950/80 rounded-2xl border-2 border-amber-400/70 px-2 pt-1.5 pb-1 shadow-lg flex flex-col items-center"
                      >
                        <div className="w-full flex items-center justify-between gap-1 px-1 mb-0.5">
                          <div className="bg-[#0055fe] text-white px-2 py-0.5 rounded-lg font-black text-[10px] sm:text-xs uppercase truncate max-w-[42%]">
                            {bLeft?.name || 'Blue'} ({m.leftPushes || 0})
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] uppercase">
                            Arena {idx + 1}
                          </span>
                          <div className="bg-[#cc0000] text-white px-2 py-0.5 rounded-lg font-black text-[10px] sm:text-xs uppercase truncate max-w-[42%]">
                            {bRight?.name || 'Red'} ({m.rightPushes || 0})
                          </div>
                        </div>
                        {isPushWars ? (
                          <PushWarsArena3D
                            pushPos={battlePosToPushPercent(
                              bPos,
                              m.ringOutWinnerId
                                ? m.ringOutWinnerId === m.leftId
                                  ? 'left'
                                  : 'right'
                                : null
                            )}
                            winner={bRingOutName}
                            winnerSide={
                              m.ringOutWinnerId
                                ? m.ringOutWinnerId === m.leftId
                                  ? 'left'
                                  : 'right'
                                : null
                            }
                            leftPushing={bLeftPushing}
                            rightPushing={bRightPushing}
                            leftStunned={bLeftIsMe && studentStunned}
                            rightStunned={!bLeftIsMe && studentStunned}
                            leftCharacter={bLeft?.character || 'warrior_mouse'}
                            rightCharacter={bRight?.character || 'mia'}
                            leftName={bLeft?.name || 'Blue Team'}
                            rightName={bRight?.name || 'Pink Team'}
                            leftTeamMembers={matchType === 'teams' ? bLeft?.members : undefined}
                            rightTeamMembers={matchType === 'teams' ? bRight?.members : undefined}
                            leftStreak={bLeft?.streak || 0}
                            rightStreak={bRight?.streak || 0}
                            powerCallout={idx === 0 ? studentPowerCallout : null}
                            compact
                            mini
                          />
                        ) : (
                          <CircularSumoArena
                            battlePos={bPos}
                            leftHp={m.leftHp}
                            rightHp={m.rightHp}
                            winner={bRingOutName}
                            roundWinnerSide={
                              m.ringOutWinnerId
                                ? m.ringOutWinnerId === m.leftId
                                  ? 'left'
                                  : 'right'
                                : null
                            }
                            isRumbling={bLeftPushing || bRightPushing}
                            leftPushing={bLeftPushing}
                            rightPushing={bRightPushing}
                            leftStunned={bLeftIsMe && studentStunned}
                            rightStunned={!bLeftIsMe && studentStunned}
                            leftCharacter={bLeft?.character || 'warrior_mouse'}
                            rightCharacter={bRight?.character || 'ronaldo'}
                            leftName={bLeft?.name || 'Blue Team'}
                            rightName={bRight?.name || 'Red Team'}
                            leftTeamMembers={matchType === 'teams' ? bLeft?.members : undefined}
                            rightTeamMembers={matchType === 'teams' ? bRight?.members : undefined}
                            leftStreak={bLeft?.streak || 0}
                            rightStreak={bRight?.streak || 0}
                            leftShield={Boolean(bLeft?.shield)}
                            rightShield={Boolean(bRight?.shield)}
                            powerCallout={idx === 0 ? studentPowerCallout : null}
                            compact
                            mini
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : isPushWars ? (
                <PushWarsArena3D
                  pushPos={battlePosToPushPercent(liveBattlePos, displayWinnerSide)}
                  winner={ringOutWinnerName}
                  winnerSide={displayWinnerSide}
                  leftPushing={isLeftPushingNow}
                  rightPushing={isRightPushingNow}
                  leftStunned={isFightingInDisplay && amILeftInDisplay && studentStunned}
                  rightStunned={isFightingInDisplay && !amILeftInDisplay && studentStunned}
                  leftCharacter={arenaLeft?.character || 'warrior_mouse'}
                  rightCharacter={arenaRight?.character || 'mia'}
                  leftName={arenaLeft?.name || 'Blue Team'}
                  rightName={arenaRight?.name || 'Pink Team'}
                  leftTeamMembers={matchType === 'teams' ? arenaLeft?.members : undefined}
                  rightTeamMembers={matchType === 'teams' ? arenaRight?.members : undefined}
                  leftStreak={arenaLeft?.streak || 0}
                  rightStreak={arenaRight?.streak || 0}
                  powerCallout={studentPowerCallout}
                  envContainerRef={pushEnvContainerRef}
                  compact
                />
              ) : (
                <CircularSumoArena
                  battlePos={liveBattlePos}
                  leftHp={displayMatchup?.leftHp}
                  rightHp={displayMatchup?.rightHp}
                  winner={ringOutWinnerName}
                  roundWinnerSide={
                    displayMatchup?.ringOutWinnerId
                      ? displayMatchup.ringOutWinnerId === displayMatchup.leftId
                        ? 'left'
                        : 'right'
                      : null
                  }
                  isRumbling={isLeftPushingNow || isRightPushingNow}
                  leftPushing={isLeftPushingNow}
                  rightPushing={isRightPushingNow}
                  leftStunned={isFightingInDisplay && amILeftInDisplay && studentStunned}
                  rightStunned={isFightingInDisplay && !amILeftInDisplay && studentStunned}
                  leftFrozen={isFightingInDisplay && amILeftInDisplay && studentFrozen}
                  rightFrozen={isFightingInDisplay && !amILeftInDisplay && studentFrozen}
                  leftCharacter={arenaLeft?.character || 'warrior_mouse'}
                  rightCharacter={arenaRight?.character || 'ronaldo'}
                  leftName={arenaLeft?.name || 'Blue Team'}
                  rightName={arenaRight?.name || 'Red Team'}
                  leftTeamMembers={matchType === 'teams' ? arenaLeft?.members : undefined}
                  rightTeamMembers={matchType === 'teams' ? arenaRight?.members : undefined}
                  leftStreak={arenaLeft?.streak || 0}
                  rightStreak={arenaRight?.streak || 0}
                  leftShield={Boolean(arenaLeft?.shield)}
                  rightShield={Boolean(arenaRight?.shield)}
                  powerCallout={studentPowerCallout}
                  compact
                />
              )}

              {/* Big Floating -10 HP Penalty Popup (Matches Tournament!) */}
              {studentPenaltyNotice && (
                <div
                  key={`royale-penalty-${studentPenaltyNotice.key}`}
                  className="absolute top-2 z-50 flex flex-col items-center gap-0.5 pointer-events-none animate-in fade-in zoom-in-75 duration-150"
                >
                  <div
                    className="font-black italic uppercase tracking-tight leading-none text-3xl sm:text-5xl tabular-nums text-rose-500 drop-shadow-[0_4px_0_rgba(15,23,42,0.95)]"
                    style={{ WebkitTextStroke: '2px #ffffff' }}
                  >
                    -{studentPenaltyNotice.hpLost} HP
                  </div>
                  <div className="px-3.5 py-1 rounded-full bg-rose-600 text-white font-black text-[11px] sm:text-xs uppercase tracking-wider shadow-xl border-2 border-white">
                    {studentPenaltyNotice.title}
                  </div>
                </div>
              )}

              {/* Live Push / Stun Floating Callout */}
              {studentLastFeedback === 'correct' && !studentPowerCallout && !studentPenaltyNotice && (
                <div className="absolute top-2 z-40 px-5 py-1.5 rounded-full bg-emerald-500 text-white font-black text-xs sm:text-sm uppercase tracking-wider shadow-xl border-2 border-white animate-bounce">
                  💥 DIRECT HIT! Keep Answering!
                </div>
              )}
              {studentLastFeedback === 'wrong' && !studentPenaltyNotice && (
                <div className="absolute top-2 z-40 px-5 py-1.5 rounded-full bg-rose-600 text-white font-black text-xs sm:text-sm uppercase tracking-wider shadow-xl border-2 border-white animate-bounce">
                  {studentFrozen ? '❄️ FROZEN! -10 HP (Wait 3s)' : '😵 WRONG! -10 HP (Wait 1s)'}
                </div>
              )}
            </div>

            {/* GUARANTEED VISIBLE QUESTION CARD (Pinned right above Player's 4 Answer Buttons on Player Device Only) */}
            <div className="w-full max-w-4xl mx-auto pt-0.5 pb-1 sm:pt-1 sm:pb-1.5 px-0.5 sm:px-3 text-center z-30 shrink-0">
              <div className="bg-white/95 rounded-xl sm:rounded-3xl py-1.5 sm:py-2.5 px-2.5 sm:px-8 shadow-xl border-2 border-amber-400/80 flex flex-row items-center justify-center gap-2 sm:gap-3">
                {qImg && (
                  <img
                    src={qImg}
                    alt="Question"
                    referrerPolicy="no-referrer"
                    className="shrink-0 max-h-11 sm:max-h-14 w-auto object-contain rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 p-0.5 sm:p-1 shadow-xs"
                  />
                )}
                <div className={`text-[15px] sm:text-xl md:text-2xl font-black text-[#0f172a] leading-snug min-w-0 ${qImg ? 'text-left' : 'text-center'}`}>
                  {qText || 'Choose the correct answer:'}
                </div>
              </div>
            </div>

            {/* BOTTOM: PLAYER'S 4 SUMO ANSWER BUTTONS (Without Letter/Number Badges) + COMBO STREAK HUD */}
            <div className="w-full max-w-5xl mx-auto px-0.5 sm:px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] z-20 shrink-0">
              {isSyncingFighter ? (
                <div className="bg-slate-900/95 text-white rounded-2xl sm:rounded-3xl p-3 sm:p-4 text-center border-2 border-sky-400 shadow-xl">
                  <div className="font-black text-sm sm:text-lg uppercase text-sky-300">
                    🔄 Syncing Your Fighter Into the Arena...
                  </div>
                  <p className="text-xs text-slate-200 mt-0.5">
                    Connected to Room {roomCode} — waiting for the host to lock your matchup!
                  </p>
                </div>
              ) : !canStudentPlay ? (
                <div className="bg-slate-900/95 text-white rounded-2xl sm:rounded-3xl p-3 sm:p-4 text-center border-2 border-rose-500 shadow-xl">
                  <div className="font-black text-sm sm:text-lg uppercase text-rose-400">
                    ⚡ 0 Energy — Eliminated from Tournament
                  </div>
                  <p className="text-xs text-slate-300">
                    Players without energy cannot play anymore. Spectating the remaining contenders!
                  </p>
                </div>
              ) : isMyBye ? (
                <div className="bg-emerald-950/95 text-white rounded-2xl sm:rounded-3xl p-3 sm:p-4 text-center border-2 border-emerald-400 shadow-xl">
                  <div className="font-black text-sm sm:text-lg uppercase text-emerald-300">
                    🛡️ Bye Round — Full Energy Protected!
                  </div>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    You automatically advance to the next round. Enjoy spectating this live arena!
                  </p>
                </div>
              ) : isLateSoloSpectator ? (
                <div className="bg-slate-900/95 text-white rounded-2xl sm:rounded-3xl p-3 sm:p-4 text-center border-2 border-amber-400 shadow-xl">
                  <div className="font-black text-sm sm:text-lg uppercase text-amber-300">
                    🎟️ Joined Mid-Round! Entering in Round {roundNumber + 1}
                  </div>
                  <p className="text-xs text-slate-200 mt-0.5">
                    Enjoy watching this live match — you will jump straight into the arena next round!
                  </p>
                </div>
              ) : allMyArenasFinished ? (
                <div className="bg-slate-900/95 text-white rounded-2xl sm:rounded-3xl p-3 sm:p-4 text-center border-2 border-amber-400 shadow-xl">
                  <div className="font-black text-sm sm:text-xl uppercase text-amber-300">
                    🏆 K.O.! Arena Complete!
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Waiting for remaining arenas or timer to finish...
                  </p>
                </div>
              ) : (
                <div
                  className={`${mySideTheme.deckBg} rounded-2xl sm:rounded-3xl md:rounded-[2.25rem] p-1.5 sm:p-3.5 md:p-4 shadow-2xl border-b-4 md:border-b-8`}
                >
                  {/* Live Combo Streak & Power-Up Status Strip */}
                  <div className="flex items-center justify-between gap-1.5 px-1.5 sm:px-2 pb-1 sm:pb-2 mb-1.5 sm:mb-2 border-b border-white/20 text-white">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-white/90 shrink-0">
                        Streak:
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-black text-[10px] sm:text-xs uppercase truncate ${
                          studentStreak >= 4
                            ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-rose-500 text-slate-950 animate-pulse'
                            : studentStreak >= 2
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-black/25 text-white'
                        }`}
                      >
                        {studentStreak >= 4
                          ? `⚡ ${studentStreak}x FURY`
                          : studentStreak === 3
                          ? '🔥 3x + SHIELD'
                          : studentStreak === 2
                          ? '🔥 2x COMBO'
                          : `${studentStreak}x`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {studentShield ? (
                        <span className="px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 font-black text-[10px] sm:text-xs uppercase shadow-xs border border-white">
                          🛡️ Shield Ready
                        </span>
                      ) : (
                        <span className="text-[10px] sm:text-[11px] font-bold text-white/85">
                          {studentStreak < 3
                            ? `${3 - studentStreak} more for 🛡️`
                            : '10 hits = K.O.!'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-3">
                    {safeOptions.map((opt, idx) => {
                      const parsedOpt = parseOptionContent(typeof opt === 'string' ? opt : '');
                      const cleanOptText = (parsedOpt.text || '').replace(
                        /^[A-Da-d][.)]\s+/,
                        ''
                      );
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            handleStudentArenaAnswer(
                              idx,
                              activeQ,
                              myMatchups,
                              myContenderId,
                              canStudentPlay
                            )
                          }
                          className={`bg-white ${mySideTheme.btnHover} active:translate-y-1 rounded-xl sm:rounded-2xl p-2 sm:p-2.5 flex flex-col items-center justify-center min-h-[54px] sm:min-h-[76px] md:min-h-[90px] shadow-[0_3px_0_#cbd5e1] sm:shadow-[0_6px_0_#94a3b8] transition-all cursor-pointer touch-manipulation ${
                            studentStunned || studentFrozen ? 'opacity-45' : ''
                          }`}
                        >
                          <div className="flex-1 flex flex-col items-center justify-center px-0.5 sm:px-1 gap-1">
                            {parsedOpt.imageUrl && (
                              <img
                                src={parsedOpt.imageUrl}
                                alt={cleanOptText || `Option ${idx + 1}`}
                                className="max-h-11 sm:max-h-14 object-contain rounded-lg"
                              />
                            )}
                            {cleanOptText && (
                              <span className="font-black text-slate-900 text-[15px] sm:text-lg md:text-xl text-center leading-tight line-clamp-2">
                                {cleanOptText}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </RoyaleArenaEnvironment>
        </div>
      );
    }

    // 1E. Student WINNER SHOWCASE Screen (CLASH_RESULT — Waits for Host to Click Continue)
    if (phase === 'CLASH_RESULT') {
      const isMyBye = Boolean(myMatchup?.isBye);
      const showcaseMatchup =
        myMatchup && !isMyBye
          ? myMatchup
          : matchups.find((m) => !m.isBye && m.rightId) || myMatchup || matchups[0];
      const showcaseLeft = showcaseMatchup
        ? getContenderDisplay(showcaseMatchup.leftId)
        : leftFighter;
      const showcaseRight = showcaseMatchup
        ? getContenderDisplay(showcaseMatchup.rightId)
        : rightFighter;
      const didIWin = !isMyBye && myMatchups.some((m) => m.winnerId === myContenderId);
      const didILose = !isMyBye && myMatchups.some((m) => m.loserId === myContenderId);
      const isDraw = Boolean(showcaseMatchup?.isDraw);
      const winnerDisplay = showcaseMatchup?.winnerId
        ? getContenderDisplay(showcaseMatchup.winnerId)
        : null;
      const loserDisplay = showcaseMatchup?.loserId
        ? getContenderDisplay(showcaseMatchup.loserId)
        : null;

      const showcaseWinnerSide: 'left' | 'right' | null = showcaseMatchup?.winnerId
        ? showcaseMatchup.winnerId === showcaseMatchup.leftId
          ? 'left'
          : showcaseMatchup.winnerId === showcaseMatchup.rightId
          ? 'right'
          : null
        : null;

      return (
        <div
          id="sumo-royale-container"
          className="w-full h-[100dvh] max-h-[100dvh] flex-1 relative overflow-hidden select-none flex flex-col"
        >
          <RoyaleArenaEnvironment
            isPushWars={isPushWars}
            battlePos={showcaseMatchup?.battlePos ?? 50}
            winner={isDoubleArena ? null : winnerDisplay?.name || null}
            winnerSide={isDoubleArena ? null : showcaseWinnerSide}
            isRumbling={false}
            containerRef={pushEnvContainerRef}
          >
            {/* Top Status Header + Single-Player Tekken Dual Fighter HUD */}
            <div className="w-full flex flex-col gap-0.5 sm:gap-1 shrink-0 z-30 px-0.5 sm:px-2">
              <div className="w-full flex items-center justify-between gap-1.5">
                <div className="px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl bg-slate-950/90 border border-amber-400 text-amber-300 font-black text-[10px] sm:text-xs uppercase tracking-wider truncate">
                  R{roundNumber} • Winner Showcase
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5 bg-slate-950/85 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg border border-white/25 text-white shrink-0">
                  <span className="text-[10px] sm:text-[11px] font-black text-sky-200 tabular-nums">
                    <strong className="text-white">{roomCode}</strong>
                  </span>
                  <FullscreenButton
                    targetId="sumo-royale-container"
                    className="!p-1 sm:!p-1.5 !rounded-md !bg-white/15 hover:!bg-white/25 !text-white !border-0 !shadow-none cursor-pointer touch-manipulation"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      unlockFightingAudio();
                      setSoundMuted((m) => !m);
                    }}
                    className="p-1 sm:p-1.5 rounded-md hover:bg-white/15 text-white transition-all cursor-pointer touch-manipulation"
                  >
                    {soundMuted ? (
                      <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                    )}
                  </button>
                </div>
              </div>

              <SinglePlayerTekkenHud
                leftName={showcaseLeft?.name || 'Blue Fighter'}
                rightName={showcaseRight?.name || 'Red Fighter'}
                leftCharacter={showcaseLeft?.character || 'warrior_mouse'}
                rightCharacter={showcaseRight?.character || 'ronaldo'}
                battlePos={showcaseMatchup?.battlePos ?? 50}
                leftHp={showcaseMatchup?.leftHp}
                rightHp={showcaseMatchup?.rightHp}
                leftPushes={showcaseMatchup?.leftPushes || 0}
                rightPushes={showcaseMatchup?.rightPushes || 0}
                leftStreak={showcaseLeft?.streak || 0}
                rightStreak={showcaseRight?.streak || 0}
                leftShield={Boolean(showcaseLeft?.shield)}
                rightShield={Boolean(showcaseRight?.shield)}
                leftEnergy={showcaseLeft?.energy ?? startingEnergy}
                leftMaxEnergy={showcaseLeft?.maxEnergy ?? startingEnergy}
                rightEnergy={showcaseRight?.energy ?? startingEnergy}
                rightMaxEnergy={showcaseRight?.maxEnergy ?? startingEnergy}
                leftWon={Boolean(showcaseMatchup?.winnerId && showcaseMatchup.winnerId === showcaseLeft?.id)}
                rightWon={Boolean(showcaseMatchup?.winnerId && showcaseMatchup.winnerId === showcaseRight?.id)}
                leftLostEnergy={Boolean(showcaseMatchup?.loserId && showcaseMatchup.loserId === showcaseLeft?.id)}
                rightLostEnergy={Boolean(showcaseMatchup?.loserId && showcaseMatchup.loserId === showcaseRight?.id)}
                roundNumber={roundNumber}
                secondsLeft={0}
                matchType={matchType}
                isPushWars={isPushWars}
              />
            </div>

            {/* Live Dohyo Arena(s) Showing the Winner & Loser Position */}
            <div className="flex-1 min-h-0 w-full max-w-5xl mx-auto flex flex-col items-center justify-between px-0.5 sm:px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
              {isDoubleArena ? (
                <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-3 mb-2">
                  {myMatchups.map((m, idx) => {
                    const bLeft = getContenderDisplay(m.leftId);
                    const bRight = getContenderDisplay(m.rightId);
                    const bWin = m.winnerId ? getContenderDisplay(m.winnerId) : null;
                    return (
                      <div
                        key={m.id}
                        className="bg-slate-950/85 rounded-2xl border-2 border-amber-400 p-2 flex flex-col items-center"
                      >
                        <div className="text-xs font-black uppercase text-amber-300 mb-1">
                          Arena {idx + 1} •{' '}
                          {bWin ? `Winner: ${bWin.name}` : 'Draw Match'}
                        </div>
                        {isPushWars ? (
                          <PushWarsArena3D
                            pushPos={battlePosToPushPercent(
                              m.battlePos ?? 50,
                              m.winnerId
                                ? m.winnerId === m.leftId
                                  ? 'left'
                                  : m.winnerId === m.rightId
                                  ? 'right'
                                  : null
                                : null
                            )}
                            winner={bWin?.name || null}
                            winnerSide={
                              m.winnerId
                                ? m.winnerId === m.leftId
                                  ? 'left'
                                  : m.winnerId === m.rightId
                                  ? 'right'
                                  : null
                                : null
                            }
                            leftCharacter={bLeft?.character || 'warrior_mouse'}
                            rightCharacter={bRight?.character || 'mia'}
                            leftName={bLeft?.name || 'Blue Fighter'}
                            rightName={bRight?.name || 'Pink Fighter'}
                            leftTeamMembers={matchType === 'teams' ? bLeft?.members : undefined}
                            rightTeamMembers={matchType === 'teams' ? bRight?.members : undefined}
                            compact
                            mini
                          />
                        ) : (
                          <CircularSumoArena
                            battlePos={m.battlePos ?? 50}
                            leftHp={m.leftHp}
                            rightHp={m.rightHp}
                            winner={bWin?.name || null}
                            roundWinnerSide={
                              m.winnerId
                                ? m.winnerId === m.leftId
                                  ? 'left'
                                  : m.winnerId === m.rightId
                                  ? 'right'
                                  : null
                                : null
                            }
                            isRumbling={false}
                            leftPushing={false}
                            rightPushing={false}
                            leftCharacter={bLeft?.character || 'warrior_mouse'}
                            rightCharacter={bRight?.character || 'ronaldo'}
                            leftName={bLeft?.name || 'Blue Fighter'}
                            rightName={bRight?.name || 'Red Fighter'}
                            leftTeamMembers={matchType === 'teams' ? bLeft?.members : undefined}
                            rightTeamMembers={matchType === 'teams' ? bRight?.members : undefined}
                            compact
                            mini
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : isPushWars ? (
                <PushWarsArena3D
                  pushPos={battlePosToPushPercent(
                    showcaseMatchup?.battlePos ?? 50,
                    showcaseWinnerSide
                  )}
                  winner={winnerDisplay?.name || null}
                  winnerSide={showcaseWinnerSide}
                  leftCharacter={showcaseLeft?.character || 'warrior_mouse'}
                  rightCharacter={showcaseRight?.character || 'mia'}
                  leftName={showcaseLeft?.name || 'Blue Fighter'}
                  rightName={showcaseRight?.name || 'Pink Fighter'}
                  leftTeamMembers={matchType === 'teams' ? showcaseLeft?.members : undefined}
                  rightTeamMembers={matchType === 'teams' ? showcaseRight?.members : undefined}
                  envContainerRef={pushEnvContainerRef}
                  compact
                />
              ) : (
                <CircularSumoArena
                  battlePos={showcaseMatchup?.battlePos ?? 50}
                  leftHp={showcaseMatchup?.leftHp}
                  rightHp={showcaseMatchup?.rightHp}
                  winner={winnerDisplay?.name || null}
                  roundWinnerSide={
                    showcaseMatchup?.winnerId
                      ? showcaseMatchup.winnerId === showcaseMatchup.leftId
                        ? 'left'
                        : showcaseMatchup.winnerId === showcaseMatchup.rightId
                        ? 'right'
                        : null
                      : null
                  }
                  isRumbling={false}
                  leftPushing={false}
                  rightPushing={false}
                  leftCharacter={showcaseLeft?.character || 'warrior_mouse'}
                  rightCharacter={showcaseRight?.character || 'ronaldo'}
                  leftName={showcaseLeft?.name || 'Blue Fighter'}
                  rightName={showcaseRight?.name || 'Red Fighter'}
                  leftTeamMembers={matchType === 'teams' ? showcaseLeft?.members : undefined}
                  rightTeamMembers={matchType === 'teams' ? showcaseRight?.members : undefined}
                  compact
                />
              )}

              {/* Winner Announcement + Next Match Pair + Auto-Start Countdown Card */}
              <div className="max-w-2xl w-full shrink-0 max-h-[54vh] overflow-y-auto bg-white/95 text-slate-900 rounded-2xl sm:rounded-[2rem] p-3 sm:p-5 text-center shadow-2xl border-2 sm:border-4 border-amber-400 mt-1 sm:mt-2">
                <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-100 text-amber-900 font-black text-xs uppercase tracking-widest mb-1.5">
                  <Trophy className="w-4 h-4 text-amber-600" />
                  <span>
                    {isMyBye
                      ? 'Bye Round • Auto-Advance'
                      : isDoubleArena
                      ? 'Double-Arena Results'
                      : showcaseMatchup?.reason === 'ring_out'
                      ? 'Oshidashi • Ring-Out Victory!'
                      : isDraw
                      ? 'Center Ring Draw'
                      : '1-Minute Ring Dominance!'}
                  </span>
                </div>

                {isMyBye ? (
                  <>
                    <h2 className="text-xl sm:text-2xl font-black uppercase mb-1 text-emerald-600">
                      🛡️ Full Energy Protected!
                    </h2>
                    <p className="text-xs sm:text-sm font-bold text-slate-600 mb-2">
                      You had a Bye this round and advance safely into Round {roundNumber + 1}.
                    </p>
                  </>
                ) : isDoubleArena ? (
                  <div className="space-y-1.5 mb-2.5">
                    {myMatchups.map((m, idx) => {
                      const bWin = m.winnerId ? getContenderDisplay(m.winnerId) : null;
                      const bLose = m.loserId ? getContenderDisplay(m.loserId) : null;
                      return (
                        <div
                          key={m.id}
                          className="text-xs sm:text-sm font-black text-slate-800 bg-amber-50 rounded-xl px-3 py-1.5 border border-amber-200"
                        >
                          Arena {idx + 1}:{' '}
                          {bWin && bLose
                            ? `🏆 ${bWin.name} defeated ${bLose.name} (-1⚡)`
                            : '🤝 Draw Match'}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    <h2
                      className={`text-xl sm:text-2xl font-black uppercase mb-0.5 ${
                        didIWin
                          ? 'text-emerald-600'
                          : didILose
                          ? 'text-rose-600'
                          : 'text-slate-900'
                      }`}
                    >
                      {winnerDisplay
                        ? `🏆 Winner: ${winnerDisplay.name}!`
                        : '🤝 Draw Match — No Energy Lost!'}
                    </h2>

                    <p className="text-xs sm:text-sm font-bold text-slate-600 mb-2.5">
                      {winnerDisplay && loserDisplay
                        ? `${winnerDisplay.name} (${
                            showcaseMatchup?.winnerId === showcaseMatchup?.leftId
                              ? showcaseMatchup?.leftPushes || 0
                              : showcaseMatchup?.rightPushes || 0
                          } hits) defeated ${loserDisplay.name} (${
                            showcaseMatchup?.loserId === showcaseMatchup?.leftId
                              ? showcaseMatchup?.leftPushes || 0
                              : showcaseMatchup?.rightPushes || 0
                          } hits) • ${loserDisplay.name} loses 1⚡ Energy!`
                        : 'Neither fighter gained ring control during the 1-minute match.'}
                    </p>
                  </>
                )}

                {(myContender?.energy ?? 0) <= 0 && (
                  <div className="mb-2.5 px-3 py-1.5 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 font-black text-xs uppercase">
                    ⚡ 0 Energy Remaining — Spectating Remaining Rounds
                  </div>
                )}

                {/* Next Match Pair Preview */}
                {nextMatchups.length > 0 ? (
                  <div className="mb-3 rounded-2xl bg-slate-900/95 text-white p-3 border-2 border-sky-400/60 shadow-inner">
                    <div className="flex items-center justify-between gap-2 mb-2 px-1">
                      <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                        <Swords className="w-3.5 h-3.5" />
                        <span>Next Match Pair • Round {roundNumber + 1}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black text-[10px] uppercase tabular-nums">
                        Auto-Start in {resultSecondsLeft}s
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {nextMatchups.map((nm, idx) => {
                        const nLeft = getContenderDisplay(nm.leftId);
                        const nRight = getContenderDisplay(nm.rightId);
                        const isMine =
                          Boolean(myContenderId) &&
                          (nm.leftId === myContenderId || nm.rightId === myContenderId);
                        if (nm.isBye || !nRight) {
                          return (
                            <div
                              key={nm.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs font-black ${
                                isMine
                                  ? 'bg-emerald-900/80 border-emerald-400 text-emerald-100 ring-1 ring-emerald-300'
                                  : 'bg-slate-800/80 border-white/15 text-slate-200'
                              }`}
                            >
                              <span className="truncate">
                                {isMine ? '⭐ YOU: ' : ''}🛡️ {nLeft?.name || 'Fighter'}
                              </span>
                              <span className="text-[10px] text-emerald-300 uppercase shrink-0">
                                Bye Advance
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={nm.id}
                            className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-black ${
                              isMine
                                ? 'bg-gradient-to-r from-sky-900/90 via-slate-800 to-rose-900/90 border-amber-400 ring-1 ring-amber-300'
                                : 'bg-slate-800/85 border-white/15'
                            }`}
                          >
                            <span className="text-sky-300 truncate max-w-[42%]">
                              {nm.leftId === myContenderId ? '⭐ ' : ''}
                              {nLeft?.name || `Side A`}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[9px] uppercase shrink-0">
                              {isMine ? 'YOUR MATCH' : `M${idx + 1} VS`}
                            </span>
                            <span className="text-rose-300 truncate max-w-[42%] text-right">
                              {nm.rightId === myContenderId ? '⭐ ' : ''}
                              {nRight?.name || `Side B`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="mb-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-400/25 to-amber-500/20 border-2 border-amber-400 p-2.5 text-amber-950 font-black text-xs sm:text-sm uppercase">
                    🏆 Grand Champion Crowning Next!
                  </div>
                )}

                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-2xl bg-slate-900 text-amber-300 font-black text-xs sm:text-sm uppercase tracking-wider">
                  <Clock className="w-4 h-4 text-amber-400 animate-spin" />
                  <span>
                    {nextMatchups.length > 0
                      ? `Auto-starting Round ${roundNumber + 1} in ${resultSecondsLeft}s...`
                      : `Crowning Grand Champion in ${resultSecondsLeft}s...`}
                  </span>
                </div>
              </div>
            </div>

            <div className="h-2" />
          </RoyaleArenaEnvironment>
        </div>
      );
    }

    // 1F. Student CHAMPION Screen (Blue Single-Player Hamster Combat Theme + Detailed Personal Results)
    if (phase === 'CHAMPION') {
      const isGrandChampion =
        myContender && !myContender.eliminated && myContender.energy > 0;
      const myStats = me
        ? computePlayerAnswerStats(me, studentAnswerHistory)
        : {
            correct: studentAnswerHistory.filter((r) => r.isCorrect).length,
            wrong: studentAnswerHistory.filter((r) => !r.isCorrect).length,
            total: studentAnswerHistory.length,
            accuracy:
              studentAnswerHistory.length > 0
                ? Math.round(
                    (studentAnswerHistory.filter((r) => r.isCorrect).length /
                      studentAnswerHistory.length) *
                      100
                  )
                : 0,
            history: studentAnswerHistory
          };
      const accuracyColor =
        myStats.accuracy >= 80
          ? 'text-emerald-700'
          : myStats.accuracy >= 50
          ? 'text-amber-700'
          : 'text-rose-700';
      const accuracyBarColor =
        myStats.accuracy >= 80
          ? 'bg-emerald-500'
          : myStats.accuracy >= 50
          ? 'bg-amber-500'
          : 'bg-rose-500';

      return (
        <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
          <div className="relative z-20 w-full flex-1 flex flex-col items-center justify-center p-2.5 sm:p-6 select-none">
            <div
              className="max-w-xl w-full rounded-2xl sm:rounded-[36px] p-5 sm:p-7 text-center border-4 sm:border-[6px] border-white ring-2 sm:ring-4 ring-[#6bc2ff] shadow-[0_26px_65px_rgba(7,48,94,0.46),0_10px_0_#4ca6ee]"
              style={{
                background:
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
              }}
            >
              <Crown className="w-10 h-10 sm:w-12 sm:h-12 text-amber-500 fill-amber-400 mx-auto mb-1.5 drop-shadow" />
              <h1 className="text-2xl sm:text-3xl font-black text-[#0c2d57] uppercase mb-1">
                {isGrandChampion ? '🏆 GRAND CHAMPION!' : 'Tournament Complete!'}
              </h1>
              <p className="text-xs sm:text-sm font-extrabold text-[#0369a1] mb-3">
                {isGrandChampion
                  ? `You conquered the ${brandName} Arena!`
                  : `You won ${me?.wins || 0} arena match${(me?.wins || 0) === 1 ? '' : 'es'}!`}
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-4">
                <div className="p-3 rounded-2xl bg-white/95 border-[3px] border-[#7dd3fc] flex flex-col items-center shadow-inner shrink-0">
                  <SumoCharacter
                    team="left"
                    character={myContender?.character || studentCharacter}
                    compact={!isMobileClient}
                    size={isMobileClient ? 'card' : undefined}
                  />
                  <div className="mt-2">
                    <EnergyBar
                      energy={myContender?.energy ?? 0}
                      maxEnergy={myContender?.maxEnergy ?? startingEnergy}
                      side="left"
                      size="sm"
                    />
                  </div>
                </div>

                {/* Personal Accuracy & Question Summary */}
                <div className="flex-1 w-full bg-white/95 rounded-2xl border-[3px] border-[#7dd3fc] p-4 text-left shadow-inner">
                  <div className="flex items-baseline justify-between mb-2">
                    <span className="text-xs font-extrabold text-[#0369a1]">Your Accuracy</span>
                    <span className={`text-2xl sm:text-3xl font-black tabular-nums ${accuracyColor}`}>
                      {myStats.total > 0 ? `${myStats.accuracy}%` : '—'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-sky-100 overflow-hidden mb-3">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${accuracyBarColor}`}
                      style={{ width: `${myStats.total > 0 ? myStats.accuracy : 0}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 divide-x divide-sky-200 text-center pt-1">
                    <div className="px-1">
                      <div className="text-lg sm:text-xl font-black text-[#0c2d57] tabular-nums">
                        {myStats.total}
                      </div>
                      <div className="text-[11px] font-bold text-[#0369a1]">Questions</div>
                    </div>
                    <div className="px-1">
                      <div className="text-lg sm:text-xl font-black text-emerald-700 tabular-nums">
                        {myStats.correct}
                      </div>
                      <div className="text-[11px] font-bold text-emerald-700">Right</div>
                    </div>
                    <div className="px-1">
                      <div className="text-lg sm:text-xl font-black text-rose-700 tabular-nums">
                        {myStats.wrong}
                      </div>
                      <div className="text-[11px] font-bold text-rose-700">Wrong</div>
                    </div>
                  </div>
                </div>
              </div>

              {myStats.history.length > 0 && (
                <div className="bg-white/95 rounded-2xl border-[3px] border-[#7dd3fc] text-left overflow-hidden shadow-inner">
                  <div className="px-4 py-2.5 border-b border-sky-200 flex items-center justify-between bg-sky-50/70">
                    <span className="text-xs font-black text-[#0c2d57]">Your Question Review</span>
                    <span className="text-xs font-bold text-[#0369a1] tabular-nums">
                      {myStats.correct} / {myStats.total} correct
                    </span>
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-sky-100">
                    {myStats.history.map((rec, i) => (
                      <div key={rec.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-extrabold text-[#0c2d57] leading-snug">
                            <span className="text-[#0369a1] tabular-nums mr-1.5">Q{i + 1}.</span>
                            {rec.questionText}
                          </div>
                          <div className="mt-0.5 text-xs font-bold text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className={rec.isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                              You answered: {rec.selectedAnswer || '—'}
                            </span>
                            {!rec.isCorrect && rec.correctAnswer && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">·</span>
                                <span className="text-emerald-700">
                                  Right answer: {rec.correctAnswer}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1 pt-0.5">
                          {rec.isCorrect ? (
                            <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-700">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              Right
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-black text-rose-700">
                              <XCircle className="w-4 h-4 text-rose-600" />
                              Missed
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </GameBackground>
      );
    }
  }

  // ============================================================================
  // RENDER 2: HOST SETTINGS VIEW (Blue Single-Player Hamster Combat Design + "Host Now")
  // ============================================================================
  const isHostBattleMusicActive =
    role === 'host' &&
    (phase === 'VS_INTRO' || phase === 'QUESTION' || phase === 'CLASH_RESULT');

  const renderHostView = () => {
  if (phase === 'SETTINGS') {
    const energyPaceLabel =
      startingEnergy <= 2
        ? 'Sudden Death'
        : startingEnergy <= 4
        ? 'Fast Blitz'
        : startingEnergy <= 6
        ? 'Balanced'
        : startingEnergy <= 8
        ? 'Endurance'
        : 'Marathon';

    return (
      <div id="sumo-royale-container" className="w-full min-h-screen flex-1 flex flex-col select-none">
        <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
          {/* Top Utility Controls (Matches Blue Single-Player Lobby) */}
          <div className="relative z-30 w-[95%] sm:w-[92%] max-w-[1080px] mx-auto pt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onExit}
              className="relative px-4 sm:px-5 py-2 rounded-full bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:from-white hover:to-[#e0f2fe] text-[#0c2d57] font-black text-xs sm:text-sm border-[2.5px] border-white ring-2 ring-[#0284c7]/60 shadow-[0_4px_0_#0369a1,0_6px_12px_rgba(3,105,161,0.28)] flex items-center gap-1.5 transition-all cursor-pointer active:translate-y-0.5"
            >
              <ArrowLeft className="w-4 h-4 stroke-[3]" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2.5">
              <div className="px-4 sm:px-5 py-2 rounded-full bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] text-white font-black text-xs sm:text-sm border-[2.5px] border-[#bae6fd] shadow-[0_4px_0_#075985,0_6px_12px_rgba(3,105,161,0.32)] flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                <span>{normalizedQuestions.length} Questions</span>
              </div>

              <FullscreenButton
                targetId="sumo-royale-container"
                className="!px-3.5 !py-2 !rounded-full !bg-gradient-to-b !from-white !via-[#f0f9ff] !to-[#d8efff] !text-[#0c2d57] !border-[2.5px] !border-white !ring-2 !ring-[#0284c7]/60 !shadow-[0_4px_0_#0369a1] cursor-pointer"
              />
            </div>
          </div>

          {/* Main Centered Tropical Adventure Stage */}
          <div className="relative z-20 w-full flex-1 flex flex-col items-center justify-center pb-4 sm:pb-6 pt-1">
            <GameLogo
              src={brandBannerSrc}
              alt={brandName}
              framed={false}
            />

            <MainGamePanel themeVariant={isPushWars ? 'push-wars' : 'default'}>
              <div className="w-full max-w-3xl mx-auto flex flex-col gap-3.5 sm:gap-4 py-1 sm:py-2">
                {/* ROW 1: MATCH FORMAT (Locked to 2 Groups for Push Wars, Solo/Teams for Hamster Combat) */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                  <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                      <Users className="w-6 h-6 stroke-[2.6]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-2xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase leading-none drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                        FORMAT
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0284c7]/15 text-[#0369a1] border border-[#0284c7]/30 font-extrabold text-xs tracking-wide mt-1 w-fit">
                        {isPushWars
                          ? '2 Groups · Push & Hold'
                          : matchType === 'solo'
                          ? '1v1 Free-For-All'
                          : 'Squads'}
                      </span>
                    </div>
                  </div>

                  {isPushWars ? (
                    <div className="flex-1 px-2 sm:px-5">
                      <div className="py-2.5 px-4 rounded-2xl border-[3px] border-white bg-gradient-to-r from-[#2f96ff] via-[#6366f1] to-[#ff58a8] text-white font-black text-xs sm:text-sm shadow-[0_5px_0_rgba(12,45,87,0.3)] flex items-center justify-center gap-2.5 text-center">
                        <PushWarsAvatarIcon character="warrior_mouse" fallbackSide="left" size={30} />
                        <span>2 GROUPS: BLUE BOY vs PINK GIRL · 3 CORRECT = PUSH &amp; HOLD!</span>
                        <PushWarsAvatarIcon character="ninja_mouse" fallbackSide="right" size={30} />
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 grid grid-cols-2 gap-3 px-2 sm:px-5">
                      {([
                        { id: 'solo', label: 'Solo (1v1)', icon: Swords },
                        { id: 'teams', label: 'Combat Teams', icon: Users }
                      ] as const).map((item) => {
                        const Icon = item.icon;
                        const active = matchType === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              unlockFightingAudio();
                              setMatchType(item.id);
                            }}
                            className={`py-2.5 px-4 rounded-2xl font-black text-sm sm:text-base border-[3px] flex items-center justify-center gap-2 transition-all cursor-pointer ${
                              active
                                ? 'bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] text-white border-white shadow-[0_5px_0_rgba(12,45,87,0.32),0_8px_16px_rgba(12,45,87,0.2)] -translate-y-0.5'
                                : 'bg-white/90 hover:bg-white text-[#0c2d57] border-[#7dd3fc] shadow-[0_4px_0_#38bdf8]'
                            }`}
                          >
                            <Icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ROW 2: QUESTION FLOW (RANDOM vs ORDERED) */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                  <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                      <Shuffle className="w-6 h-6 stroke-[2.6]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-2xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase leading-none drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                        QUESTIONS
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0284c7]/15 text-[#0369a1] border border-[#0284c7]/30 font-extrabold text-xs tracking-wide mt-1 w-fit">
                        {normalizedQuestions.length} total
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 grid grid-cols-2 gap-3 px-2 sm:px-5">
                    {([
                      { id: 'random', label: 'Random Shuffle', icon: Shuffle },
                      { id: 'ordered', label: 'Ordered (1 → End)', icon: Check }
                    ] as const).map((item) => {
                      const Icon = item.icon;
                      const active = questionOrder === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            unlockFightingAudio();
                            setQuestionOrder(item.id);
                          }}
                          className={`py-2.5 px-4 rounded-2xl font-black text-sm sm:text-base border-[3px] flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            active
                              ? 'bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] text-white border-white shadow-[0_5px_0_rgba(12,45,87,0.32),0_8px_16px_rgba(12,45,87,0.2)] -translate-y-0.5'
                              : 'bg-white/90 hover:bg-white text-[#0c2d57] border-[#7dd3fc] shadow-[0_4px_0_#38bdf8]'
                          }`}
                        >
                          <Icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ROW 3: STARTING ENERGY SLIDER (Matches Blue Single-Player BaamboozleSlider) */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                  <div className="w-48 sm:w-56 flex items-center gap-3.5 shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-2 border-white shadow-[0_4px_0_#0369a1,0_6px_10px_rgba(2,132,199,0.22)] flex items-center justify-center text-white shrink-0">
                      <Zap className="w-6 h-6 stroke-[2.6]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-2xl sm:text-[26px] font-black text-[#0c2d57] tracking-tight uppercase leading-none drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                        ENERGY
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#0284c7]/15 text-[#0369a1] border border-[#0284c7]/30 font-extrabold text-xs tracking-wide mt-1 w-fit">
                        {energyPaceLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 flex items-center gap-3">
                    <BaamboozleSlider
                      min={1}
                      max={10}
                      value={startingEnergy}
                      displayValue={`${startingEnergy} ⚡`}
                      onChange={(val) => setStartingEnergy(val)}
                    />
                  </div>
                </div>

                {/* BOTTOM "Host Now" BUTTON (Identical to Blue "Next" Button) */}
                <div className="flex items-center justify-center pt-2">
                  <BaamboozleBlueButton
                    onClick={() => {
                      unlockFightingAudio();
                      hostSyncSeqRef.current++;
                      let seededTeams = teamsRef.current;
                      if (isPushWars) {
                        setMatchType('teams');
                        seededTeams = ensurePairedTeams(teamsRef.current, startingEnergy, 2);
                        teamsRef.current = seededTeams;
                        setTeams(seededTeams);
                      }
                      phaseRef.current = 'LOBBY';
                      setPhase('LOBBY');
                      pushHostStateToServer(
                        {
                          phase: 'LOBBY',
                          matchType: isPushWars ? 'teams' : matchType,
                          teams: isPushWars ? seededTeams : undefined
                        },
                        undefined,
                        false,
                        true
                      );
                      playRoyaleSFX('lock', soundMuted);
                    }}
                    className="min-w-[230px] sm:min-w-[260px]"
                  >
                    <ArrowRight className="w-6 h-6 text-white drop-shadow-[0_2px_0_#035388] stroke-[3.2]" />
                    <span className="text-2xl sm:text-3xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                      Host Now
                    </span>
                  </BaamboozleBlueButton>
                </div>
              </div>
            </MainGamePanel>
          </div>
        </GameBackground>
      </div>
    );
  }

  // ============================================================================
  // RENDER 3: HOST LOBBY VIEW (Blue Single-Player Hamster Combat Theme + QR & Link Join)
  // ============================================================================
  if (phase === 'LOBBY') {
    const activePairedTeams =
      matchType === 'teams'
        ? teams.length >= 2
          ? teams
          : ensurePairedTeams(teams, startingEnergy, 2)
        : [];
    const teamPairGroups: Array<[SumoRoyaleTeam, SumoRoyaleTeam]> = [];
    for (let i = 0; i + 1 < activePairedTeams.length; i += 2) {
      teamPairGroups.push([activePairedTeams[i], activePairedTeams[i + 1]]);
    }
    const neededMore = matchType === 'solo' ? Math.max(0, 2 - players.length) : 0;

    return (
      <div
        id="sumo-royale-container"
        className="w-full min-h-screen flex-1 flex flex-col select-none relative"
      >
        <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
          {/* Top Glossy Blue Join Header Bar */}
          <div className="relative z-30 w-[96%] max-w-[1280px] mx-auto mt-3 rounded-[28px] bg-gradient-to-b from-[#4fd1ff] via-[#0ea5e9] to-[#0284c7] border-[4px] border-white shadow-[0_8px_0_#0c2d57,0_16px_32px_rgba(12,45,87,0.3)] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4 text-white">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setShowLargeQR(true)}
                className="bg-white p-2 rounded-2xl shadow-md hover:scale-105 transition cursor-pointer shrink-0 border-2 border-[#0c2d57]"
                title="Click to enlarge QR Code"
              >
                <QRCodeSVG value={joinUrl} size={76} level="M" />
              </button>

              <div className="text-left">
                <div className="text-xs font-black uppercase tracking-widest text-sky-100 mb-0.5">
                  Scan QR or Join Online
                </div>
                <div className="text-sm sm:text-lg font-extrabold text-white leading-snug">
                  Go to{' '}
                  <span className="underline font-black decoration-amber-300 decoration-2">
                    {displayHostDomain}
                  </span>
                </div>
                <div className="text-sm sm:text-lg font-extrabold text-sky-100 leading-snug">
                  and enter Game ID:
                </div>
              </div>
            </div>

            <div className="px-5 py-1.5 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white text-4xl sm:text-6xl md:text-7xl font-black tracking-wider text-[#fde047] tabular-nums shadow-[0_5px_0_rgba(12,45,87,0.45)]">
              {roomCode}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-4 py-2.5 rounded-2xl bg-gradient-to-b from-white via-[#f0f9ff] to-[#d8efff] hover:brightness-105 text-[#0c2d57] font-black text-xs sm:text-sm border-2 border-white shadow-[0_4px_0_#0369a1] flex items-center gap-1.5 cursor-pointer transition"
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
                targetId="sumo-royale-container"
                className="!p-2.5 !rounded-2xl !bg-[#0c2d57]/60 hover:!bg-[#0c2d57]/80 !text-white !border-2 !border-white/50 !shadow-none cursor-pointer"
              />

              <button
                type="button"
                onClick={() => {
                  unlockFightingAudio();
                  setSoundMuted((m) => !m);
                }}
                className="p-2.5 rounded-2xl bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-2 border-white/50 text-white cursor-pointer"
                title={soundMuted ? 'Unmute Sound' : 'Mute Sound'}
              >
                {soundMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>

              <button
                type="button"
                onClick={() => setPhase('SETTINGS')}
                className="p-2.5 rounded-2xl bg-[#0c2d57]/60 hover:bg-[#0c2d57]/80 border-2 border-white/50 text-white cursor-pointer"
                title={`${brandName} Settings`}
              >
                <Settings className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  pushHostStateToServer({ hostClosed: true });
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
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
              }}
            >
              {/* Action & Title Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] border-[3px] border-white text-white text-2xl sm:text-3xl font-black tabular-nums shadow-[0_4px_0_rgba(12,45,87,0.3)]">
                    <span>{players.length}</span>
                    <Users className="w-6 h-6 sm:w-7 sm:h-7 text-[#38bdf8]" />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddBot()}
                    className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-sky-50 border-[3px] border-[#0284c7] text-[#0c2d57] font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition shadow-[0_4px_0_#0284c7]"
                    title="Add an AI Bot fighter to the tournament"
                  >
                    <Bot className="w-4 h-4 text-[#0284c7]" />
                    <span>+ Add AI Fighter</span>
                  </button>

                  {matchType === 'teams' && (
                    <>
                      {!isPushWars && (
                        <button
                          type="button"
                          onClick={handleAddTeamPair}
                          disabled={activePairedTeams.length >= MAX_DOJO_TEAMS}
                          className={`px-3.5 py-2.5 rounded-2xl border-[3px] font-black text-xs sm:text-sm flex items-center gap-1.5 transition ${
                            activePairedTeams.length >= MAX_DOJO_TEAMS
                              ? 'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed'
                              : 'bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-105 text-white border-[#064e3b] shadow-[0_4px_0_#064e3b] cursor-pointer'
                          }`}
                          title="Add a new paired match (2 teams: Left Side vs Right Side)"
                        >
                          <Plus className="w-4 h-4 stroke-[3]" />
                          <span>Add Team Pair (+2)</span>
                        </button>
                      )}

                      {!isPushWars && activePairedTeams.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTeamPair()}
                          className="px-3.5 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100 border-[3px] border-rose-400 text-rose-700 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition shadow-[0_4px_0_#fb7185]"
                          title="Remove the last pair of teams and rebalance their players"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Remove Pair</span>
                        </button>
                      )}

                      {players.length >= 2 && (
                        <button
                          type="button"
                          onClick={handleShuffleTeams}
                          className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-b from-[#ffd166] via-[#ff8c42] to-[#e04819] text-white border-[3px] border-[#451a03] font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition shadow-[0_4px_0_#451a03]"
                        >
                          <Shuffle className="w-4 h-4" />
                          <span>Shuffle Teams</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="text-center">
                  <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-[#0c2d57] uppercase drop-shadow-[0_2px_0_rgba(255,255,255,0.95)]">
                    {gameTitle || brandName}
                  </h1>
                  <div className="text-xs font-extrabold uppercase tracking-widest text-[#0369a1]">
                    {matchType === 'solo'
                      ? `Solo 1v1 Live Arena • 1:00 Matches • ${startingEnergy}⚡ Energy`
                      : `Paired Teams (${activePairedTeams.length} Teams • ${teamPairGroups.length} Pair${teamPairGroups.length === 1 ? '' : 's'}) • ${startingEnergy}⚡ Energy`}
                  </div>
                </div>

                <BaamboozleBlueButton
                  onClick={handleStartTournament}
                  className="min-w-[200px]"
                >
                  {neededMore > 0 ? (
                    <span className="text-base sm:text-lg font-black text-white drop-shadow-[0_2px_0_#035388]">
                      {neededMore} More (or Click for Bot)
                    </span>
                  ) : (
                    <>
                      <Play className="w-6 h-6 text-white fill-white drop-shadow-[0_2px_0_#035388]" />
                      <span className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                        {matchType === 'teams'
                          ? `Start ${activePairedTeams.length}-Team Battle`
                          : 'Start Battle'}
                      </span>
                    </>
                  )}
                </BaamboozleBlueButton>
              </div>

              {/* Joined Fighters Grid / Paired Teams Organizer */}
              <div className="flex-1 overflow-y-auto py-2">
                {matchType === 'solo' ? (
                  players.length === 0 ? (
                    <div className="h-56 flex flex-col items-center justify-center text-center bg-white/75 rounded-3xl border-[3px] border-dashed border-[#38bdf8] p-6">
                      <QrCode className="w-12 h-12 text-[#0284c7] mb-2" />
                      <div className="text-xl sm:text-2xl font-black text-[#0c2d57]">
                        Waiting for Fighters to Enter the Arena...
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[#0369a1] mt-1">
                        Scan the QR code, share the join link, or click &ldquo;+ Add AI Fighter&rdquo; to practice!
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                      {players.map((p) => (
                        <div
                          key={p.id}
                          className="group relative bg-white text-[#0c2d57] rounded-3xl p-3.5 shadow-[0_6px_0_#38bdf8] border-[3px] border-[#7dd3fc] flex flex-col items-center text-center animate-in zoom-in-95 duration-150"
                        >
                          <button
                            type="button"
                            onClick={() => handleKickPlayer(p.id)}
                            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center opacity-90 hover:opacity-100 transition cursor-pointer shadow-xs"
                            title="Delete player"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <div className="scale-90 -my-1">
                            <SumoCharacter team="left" character={p.character} size="card" />
                          </div>
                          <div className="font-black text-sm sm:text-base text-[#0c2d57] truncate w-full mt-1">
                            {p.name}
                          </div>
                          {p.isBot && (
                            <span className="mt-0.5 px-2 py-0.5 rounded-full bg-sky-100 text-[#0369a1] text-[10px] font-black uppercase">
                              AI Bot
                            </span>
                          )}
                          <div className="mt-1.5">
                            <EnergyBar
                              energy={p.energy}
                              maxEnergy={p.maxEnergy}
                              side="left"
                              size="sm"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white/80 border-2 border-[#7dd3fc] text-xs font-extrabold text-[#0369a1]">
                      <div className="flex items-center gap-2">
                        <ArrowLeftRight className="w-4 h-4 text-[#0284c7] shrink-0" />
                        <span>
                          Teams always battle in even pairs (2, 4, 6, 8...). Drag any player onto another team or use the Move menu! All teammates stand together on their side in 3D.
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0284c7] text-white font-black uppercase tracking-wider shrink-0">
                        {activePairedTeams.length} Teams ({teamPairGroups.length} Pair{teamPairGroups.length === 1 ? '' : 's'})
                      </span>
                    </div>

                    {teamPairGroups.map(([leftTeam, rightTeam], pairIdx) => {
                      const pairTeams = [
                        { team: leftTeam, sideLabel: 'LEFT SIDE', badgeClass: 'bg-[#0055fe]' },
                        { team: rightTeam, sideLabel: 'RIGHT SIDE', badgeClass: 'bg-[#cc0000]' }
                      ];

                      return (
                        <div
                          key={`${leftTeam.id}-${rightTeam.id}`}
                          className="rounded-3xl bg-white/65 border-[3px] border-white shadow-[0_6px_18px_rgba(12,45,87,0.12)] p-3 sm:p-4"
                        >
                          <div className="flex items-center justify-between gap-2 mb-3 px-1">
                            <div className="flex items-center gap-2">
                              <span className="px-3 py-1 rounded-xl bg-gradient-to-b from-[#1e3a8a] to-[#0c2d57] text-white font-black text-xs uppercase tracking-wider shadow-xs">
                                Match Pair {pairIdx + 1}
                              </span>
                              <span className="text-xs font-extrabold text-[#0369a1]">
                                {leftTeam.name} (Left Side) vs {rightTeam.name} (Right Side)
                              </span>
                            </div>

                            {activePairedTeams.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveTeamPair(pairIdx * 2)}
                                className="px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-300 font-black text-[11px] uppercase flex items-center gap-1 cursor-pointer transition"
                                title="Remove this team pair"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove Pair</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-11 gap-3 items-stretch">
                            {pairTeams.map(({ team, sideLabel, badgeClass }, sideIdx) => {
                              const members = players.filter((p) => p.teamId === team.id);
                              const teamDisplayChar = resolveSumoFighterKey(
                                (members.find((m) => !m.isBot) || members[0])?.character ||
                                  team.character
                              );
                              const isDropTarget = dragOverTeamId === team.id;

                              return (
                                <React.Fragment key={team.id}>
                                  {sideIdx === 1 && (
                                    <div className="lg:col-span-1 flex items-center justify-center py-1">
                                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#ffd166] via-[#ff8c42] to-[#e04819] border-[3px] border-white shadow-md flex items-center justify-center font-black italic text-lg text-white">
                                        VS
                                      </div>
                                    </div>
                                  )}

                                  <div
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      if (dragOverTeamId !== team.id) {
                                        setDragOverTeamId(team.id);
                                      }
                                    }}
                                    onDragLeave={() => {
                                      if (dragOverTeamId === team.id) {
                                        setDragOverTeamId(null);
                                      }
                                    }}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      const pid =
                                        e.dataTransfer.getData('text/plain') || draggedPlayerId;
                                      setDragOverTeamId(null);
                                      setDraggedPlayerId(null);
                                      if (pid) {
                                        handleMovePlayerToTeam(pid, team.id);
                                      }
                                    }}
                                    className={`lg:col-span-5 bg-white text-[#0c2d57] rounded-3xl overflow-hidden shadow-[0_6px_0_#38bdf8] border-[3px] flex flex-col transition-all ${
                                      isDropTarget
                                        ? 'border-amber-400 ring-4 ring-amber-300/70 scale-[1.01]'
                                        : 'border-[#7dd3fc]'
                                    }`}
                                  >
                                    <div
                                      className={`bg-gradient-to-r ${team.bgClass} text-white px-3.5 py-2.5 flex items-center justify-between gap-2`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        {isPushWars ? (
                                          <div className="w-12 h-12 rounded-xl bg-white/20 border border-white/50 flex items-center justify-center shrink-0 p-1">
                                            <PushWarsAvatarIcon
                                              character={sideIdx === 0 ? 'warrior_mouse' : 'ninja_mouse'}
                                              fallbackSide={sideIdx === 0 ? 'left' : 'right'}
                                              size={42}
                                            />
                                          </div>
                                        ) : (
                                          <div className="scale-75 -my-4 -ml-2 shrink-0">
                                            <SumoCharacter
                                              team={sideIdx === 0 ? 'left' : 'right'}
                                              character={teamDisplayChar}
                                              size="card"
                                            />
                                          </div>
                                        )}
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span
                                              className={`px-1.5 py-0.5 rounded-md ${badgeClass} border border-white/60 text-[9px] font-black uppercase tracking-wider`}
                                            >
                                              {sideLabel}
                                            </span>
                                            <span className="font-black text-sm sm:text-base uppercase tracking-wide truncate">
                                              {team.name}
                                            </span>
                                          </div>
                                          <div className="text-[11px] font-bold text-white/90">
                                            {members.length} Fighter{members.length === 1 ? '' : 's'} standing together
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleAddBot(team.id)}
                                          className="px-2.5 py-1 rounded-xl bg-white/20 hover:bg-white/35 border border-white/50 text-white font-black text-[11px] uppercase flex items-center gap-1 cursor-pointer transition"
                                          title={`Add AI Fighter directly to ${team.name}`}
                                        >
                                          <Bot className="w-3.5 h-3.5" />
                                          <span>+ Bot</span>
                                        </button>
                                        <EnergyBar
                                          energy={team.energy}
                                          maxEnergy={team.maxEnergy}
                                          side="left"
                                          size="sm"
                                        />
                                      </div>
                                    </div>

                                    <div className="p-3 flex-1 flex flex-col gap-2 min-h-[96px]">
                                      {members.length === 0 ? (
                                        <div className="flex-1 flex flex-col items-center justify-center text-center rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/60 p-3 text-xs font-bold text-[#0369a1]">
                                          <span>No fighters yet — drop a player here or click + Bot.</span>
                                          <span className="text-[11px] text-slate-500 mt-0.5">
                                            Empty teams auto-get 1 AI Fighter when battle starts.
                                          </span>
                                        </div>
                                      ) : (
                                        members.map((m) => (
                                          <div
                                            key={m.id}
                                            draggable
                                            onDragStart={(e) => {
                                              e.dataTransfer.setData('text/plain', m.id);
                                              setDraggedPlayerId(m.id);
                                            }}
                                            onDragEnd={() => {
                                              setDraggedPlayerId(null);
                                              setDragOverTeamId(null);
                                            }}
                                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-sky-50 border-2 border-[#bae6fd] hover:border-[#38bdf8] transition cursor-grab active:cursor-grabbing ${
                                              draggedPlayerId === m.id ? 'opacity-50' : ''
                                            }`}
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <span className="font-black text-xs sm:text-sm text-[#0c2d57] truncate">
                                                {m.name}
                                              </span>
                                              {m.isBot && (
                                                <span className="px-1.5 py-0.5 rounded-md bg-sky-200 text-[#0c2d57] text-[9px] font-black uppercase shrink-0">
                                                  AI
                                                </span>
                                              )}
                                            </div>

                                            <div className="flex items-center gap-1.5 shrink-0">
                                              <select
                                                aria-label={`Move ${m.name} to another team`}
                                                value={team.id}
                                                onChange={(e) =>
                                                  handleMovePlayerToTeam(m.id, e.target.value)
                                                }
                                                className="px-2 py-1 rounded-lg bg-white border border-[#7dd3fc] text-[11px] font-black text-[#0c2d57] cursor-pointer focus:outline-none focus:border-[#0284c7]"
                                                title="Move player to another team"
                                              >
                                                {activePairedTeams.map((targetTeam) => (
                                                  <option key={targetTeam.id} value={targetTeam.id}>
                                                    {targetTeam.id === team.id
                                                      ? `Move: ${targetTeam.name}`
                                                      : `→ ${targetTeam.name}`}
                                                  </option>
                                                ))}
                                              </select>

                                              <button
                                                type="button"
                                                onClick={() => handleKickPlayer(m.id)}
                                                className="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white border border-rose-200 flex items-center justify-center cursor-pointer transition"
                                                title={`Delete ${m.name}`}
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {showLargeQR && (
            <div
              className="fixed inset-0 z-50 bg-[#072647]/85 flex items-center justify-center p-4"
              onClick={() => setShowLargeQR(false)}
            >
              <div
                className="rounded-[2.5rem] p-8 max-w-md w-full text-center shadow-2xl border-[6px] border-white ring-4 ring-[#6bc2ff]"
                style={{
                  background:
                    'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="text-xs font-black uppercase tracking-widest text-[#0284c7] mb-1">
                  Scan to Enter {brandName}
                </div>
                <div className="text-4xl font-black text-[#0c2d57] mb-4 tabular-nums">
                  ID: {roomCode}
                </div>
                <div className="bg-white p-4 rounded-3xl border-[4px] border-[#38bdf8] inline-block shadow-inner">
                  <QRCodeSVG value={joinUrl} size={260} level="M" />
                </div>
                <div className="mt-6 flex justify-center">
                  <BaamboozleBlueButton
                    onClick={() => setShowLargeQR(false)}
                    className="w-full"
                  >
                    <span className="text-lg font-black text-white">Close</span>
                  </BaamboozleBlueButton>
                </div>
              </div>
            </div>
          )}
        </GameBackground>
      </div>
    );
  }

  // ============================================================================
  // RENDER 4: HOST ACTIVE TOURNAMENT (SINGLE-PLAYER BEACH STADIUM DESIGN + ADAPTIVE MULTI-ARENA)
  // ============================================================================
  if (phase === 'VS_INTRO' || phase === 'QUESTION' || phase === 'CLASH_RESULT') {
    const aliveCount =
      matchType === 'solo'
        ? players.filter((p) => !p.eliminated && p.energy > 0).length
        : teams.filter((t) => !t.eliminated && t.energy > 0).length;

    const activeBouts = matchups.filter((m) => !m.isBye && Boolean(m.rightId));
    const byeMatchups = matchups.filter((m) => m.isBye || !m.rightId);

    const displayedBouts =
      focusedArenaId !== 'all' && activeBouts.some((m) => m.id === focusedArenaId)
        ? activeBouts.filter((m) => m.id === focusedArenaId)
        : activeBouts;

    // Single-Player Full-Screen Arena Mode when there are only 2 players (1 matchup) OR teacher focused on 1 arena
    const isSingleFullArena = displayedBouts.length === 1;
    const primaryBout = displayedBouts[0] || activeBouts[0] || matchups[0];
    const primaryLeft = primaryBout ? getContenderDisplay(primaryBout.leftId) : null;
    const primaryRight = primaryBout ? getContenderDisplay(primaryBout.rightId) : null;

    const primaryLeftWon = Boolean(
      primaryBout &&
        primaryLeft &&
        ((phase === 'CLASH_RESULT' && primaryBout.winnerId === primaryLeft.id) ||
          primaryBout.ringOutWinnerId === primaryLeft.id)
    );
    const primaryRightWon = Boolean(
      primaryBout &&
        primaryRight &&
        ((phase === 'CLASH_RESULT' && primaryBout.winnerId === primaryRight.id) ||
          primaryBout.ringOutWinnerId === primaryRight.id)
    );
    const primaryWinnerName = primaryLeftWon
      ? primaryLeft?.name || null
      : primaryRightWon
      ? primaryRight?.name || null
      : phase === 'CLASH_RESULT' && primaryBout?.isDraw
      ? 'Draw'
      : null;

    const primaryPushAge = Date.now() - (primaryBout?.lastPushAt || 0);
    const primaryLeftPushing =
      phase === 'QUESTION' && primaryBout?.lastPusher === 'left' && primaryPushAge < 650;
    const primaryRightPushing =
      phase === 'QUESTION' && primaryBout?.lastPusher === 'right' && primaryPushAge < 650;

    return (
      <div
        id="sumo-royale-container"
        className="w-full h-screen max-h-screen select-none overflow-hidden font-sans relative flex flex-col"
      >
        <RoyaleArenaEnvironment
          isPushWars={isPushWars}
          battlePos={primaryBout?.battlePos ?? 50}
          winner={isSingleFullArena ? primaryWinnerName : null}
          winnerSide={
            isSingleFullArena
              ? primaryLeftWon
                ? 'left'
                : primaryRightWon
                ? 'right'
                : null
              : null
          }
          isRumbling={primaryLeftPushing || primaryRightPushing}
          leftCharacter={primaryLeft?.character}
          rightCharacter={primaryRight?.character}
          containerRef={pushEnvContainerRef}
        >
          {/* TOP FIGHTING ARENA HUD: Single-Player Corner Controls Strip + Tekken Slanted Dual Health Bars */}
          <div className="w-full flex flex-col gap-1.5 shrink-0 z-50 relative px-1 sm:px-2">
            {/* Compact Corner Controls Strip (Matches Single Player Sumo.tsx) */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    pushHostStateToServer({ hostClosed: true });
                    onExit();
                  }}
                  className="p-1.5 sm:p-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 text-white shadow-md border border-white/20 transition-all cursor-pointer"
                  title="Exit to Combat Menu"
                >
                  <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                <div className="flex items-center gap-1.5 bg-slate-950/90 px-2.5 py-1 rounded-lg shadow-md border border-white/25 text-white">
                  <span className="font-black text-[11px] sm:text-xs uppercase tracking-wider text-amber-300">
                    Round {roundNumber}
                  </span>
                  <span className="text-white/30">•</span>
                  <span className="font-black text-[11px] sm:text-xs text-sky-200">
                    {aliveCount} Alive
                  </span>
                  <span className="text-white/30">•</span>
                  <button
                    type="button"
                    onClick={() => setShowLargeQR(true)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/60 text-amber-200 font-black text-[11px] tracking-wider tabular-nums cursor-pointer transition"
                    title="Late-join Room ID — click to show QR code"
                  >
                    <QrCode className="w-3.5 h-3.5 text-amber-300" />
                    <span>Room: {roomCode}</span>
                  </button>
                </div>

                {/* Dojo Bye Badge if an odd player auto-advanced */}
                {byeMatchups.map((bm) => {
                  const byeContender = getContenderDisplay(bm.leftId);
                  if (!byeContender) return null;
                  return (
                    <div
                      key={bm.id}
                      className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-900/90 border border-emerald-400 text-emerald-100 text-[11px] font-black shadow"
                    >
                      <span>🛡️ Bye: {byeContender.name}</span>
                    </div>
                  );
                })}
              </div>

              {/* Multi-Arena Screen Switcher (Shown when there are > 2 players / multiple arenas) */}
              {activeBouts.length > 1 && (
                <div className="flex items-center gap-1 bg-slate-950/85 p-1 rounded-lg border border-amber-400/50 shadow-md overflow-x-auto max-w-full">
                  <button
                    type="button"
                    onClick={() => setFocusedArenaId('all')}
                    className={`px-2.5 py-1 rounded-md font-black text-[11px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                      focusedArenaId === 'all'
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'text-white/80 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    All Arenas ({activeBouts.length})
                  </button>
                  {activeBouts.map((m, idx) => {
                    const bL = getContenderDisplay(m.leftId);
                    const bR = getContenderDisplay(m.rightId);
                    const isActive = focusedArenaId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setFocusedArenaId(m.id)}
                        className={`px-2.5 py-1 rounded-md font-black text-[11px] uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'bg-gradient-to-r from-sky-500 to-rose-500 text-white shadow ring-1 ring-white'
                            : 'text-white/80 hover:bg-white/15 hover:text-white'
                        }`}
                        title={`${bL?.name || 'Blue'} vs ${bR?.name || 'Red'}`}
                      >
                        Arena {idx + 1}: {(bL?.name || '1P').slice(0, 8)} vs {(bR?.name || '2P').slice(0, 8)}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Right Utility Controls Strip (Matches Single Player Sumo.tsx) */}
              <div className="flex items-center gap-1.5 bg-slate-950/85 px-2 py-1 rounded-lg shadow-md border border-white/20 text-white">
                {phase === 'QUESTION' && (
                  <button
                    type="button"
                    onClick={() => {
                      unlockFightingAudio();
                      resolveRoundClashes();
                    }}
                    className="px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] uppercase tracking-wider cursor-pointer transition-all whitespace-nowrap"
                    title="End 1-minute match early and show winners"
                  >
                    Show Winners Now →
                  </button>
                )}

                {phase === 'CLASH_RESULT' && (
                  <button
                    type="button"
                    onClick={() => {
                      unlockFightingAudio();
                      handleHostContinueAfterWinner();
                    }}
                    className="px-3 py-1 rounded-md bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 hover:from-emerald-300 hover:to-amber-300 text-slate-950 font-black text-[11px] sm:text-xs uppercase tracking-wider shadow flex items-center gap-1 cursor-pointer animate-pulse whitespace-nowrap"
                  >
                    <span>
                      {aliveCount <= 1
                        ? `🏆 Champion (${resultSecondsLeft}s)`
                        : `Round ${roundNumber + 1} in ${resultSecondsLeft}s`}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <FullscreenButton
                  targetId="sumo-royale-container"
                  className="!p-1.5 !rounded-md !bg-white/15 hover:!bg-white/25 !text-white !border-0 !shadow-none cursor-pointer"
                />

                <button
                  type="button"
                  onClick={() => {
                    unlockFightingAudio();
                    setSoundMuted((m) => !m);
                  }}
                  className="p-1.5 rounded-md hover:bg-white/15 text-white transition-all cursor-pointer"
                  title={soundMuted ? 'Unmute Sound' : 'Mute Sound'}
                >
                  {soundMuted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    unlockFightingAudio();
                    hostSyncSeqRef.current += 1;
                    // Fold any in-progress round answers into cumulative stats so Ending mid-round keeps exact totals
                    let finalizedPlayers = playersRef.current;
                    if (phaseRef.current === 'QUESTION') {
                      const activeRound = roundNumberRef.current;
                      finalizedPlayers = playersRef.current.map((p) => {
                        if (p.isBot) return p;
                        const pushes = p.answeredRound === activeRound ? p.roundPushes || 0 : 0;
                        const wrongs = p.answeredRound === activeRound ? p.roundWrong || 0 : 0;
                        return {
                          ...p,
                          correctCount: (p.correctCount || 0) + pushes,
                          wrongCount: (p.wrongCount || 0) + wrongs,
                          roundPushes: 0,
                          roundWrong: 0
                        };
                      });
                      playersRef.current = finalizedPlayers;
                      setPlayers(finalizedPlayers);
                    }
                    nextMatchupsRef.current = [];
                    resultEndsAtRef.current = 0;
                    phaseRef.current = 'CHAMPION';
                    setNextMatchups([]);
                    setResultEndsAt(0);
                    setPhase('CHAMPION');
                    hostBattleMusicRef.current?.stop();
                    playRoyaleSFX('victory', soundMuted);
                    pushHostStateToServer(
                      { phase: 'CHAMPION', nextMatchups: [], resultEndsAt: 0 },
                      finalizedPlayers,
                      true
                    );
                  }}
                  className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] flex items-center gap-1 shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>End Match</span>
                </button>
              </div>
            </div>

            {/* When 2 players (1 active bout) or 1 focused arena: Render Full-Width Single-Player Tekken Dual Health Bar HUD */}
            {isSingleFullArena && primaryBout && primaryLeft && primaryRight && (
              <SinglePlayerTekkenHud
                leftName={primaryLeft.name}
                rightName={primaryRight.name}
                leftCharacter={primaryLeft.character}
                rightCharacter={primaryRight.character}
                battlePos={primaryBout.battlePos ?? 50}
                leftHp={primaryBout.leftHp}
                rightHp={primaryBout.rightHp}
                leftPushes={primaryBout.leftPushes || 0}
                rightPushes={primaryBout.rightPushes || 0}
                leftStreak={primaryLeft.streak || 0}
                rightStreak={primaryRight.streak || 0}
                leftShield={Boolean(primaryLeft.shield)}
                rightShield={Boolean(primaryRight.shield)}
                leftEnergy={primaryLeft.energy}
                leftMaxEnergy={primaryLeft.maxEnergy}
                rightEnergy={primaryRight.energy}
                rightMaxEnergy={primaryRight.maxEnergy}
                leftWon={primaryLeftWon}
                rightWon={primaryRightWon}
                leftLostEnergy={phase === 'CLASH_RESULT' && primaryBout.loserId === primaryLeft.id}
                rightLostEnergy={phase === 'CLASH_RESULT' && primaryBout.loserId === primaryRight.id}
                roundNumber={roundNumber}
                secondsLeft={secondsLeft}
                matchType={matchType}
                isPushWars={isPushWars}
              />
            )}
          </div>

          {/* CENTER ARENA STAGE: Full-Screen Single Player Arena (for 2 Players) OR Adaptive Multi-Arena Grid (for >2 Players) */}
          {isSingleFullArena && primaryBout && primaryLeft && primaryRight ? (
            <>
              {/* 3D TROPICAL BEACH FIGHTING ARENA: EXACT SINGLE-PLAYER FULL-SCREEN STAGE */}
              <div className={`flex-1 w-full ${isPushWars ? '' : 'max-w-[1440px] mx-auto'} flex items-center justify-center -mt-2 -mb-1 relative min-h-0 overflow-visible`}>
                {isPushWars ? (
                  <PushWarsArena3D
                    pushPos={battlePosToPushPercent(
                      primaryBout.battlePos ?? 50,
                      primaryLeftWon ? 'left' : primaryRightWon ? 'right' : null
                    )}
                    winner={primaryWinnerName}
                    winnerSide={primaryLeftWon ? 'left' : primaryRightWon ? 'right' : null}
                    leftPushing={primaryLeftPushing}
                    rightPushing={primaryRightPushing}
                    leftCharacter={primaryLeft.character}
                    rightCharacter={primaryRight.character}
                    leftName={primaryLeft.name}
                    rightName={primaryRight.name}
                    leftTeamMembers={matchType === 'teams' ? primaryLeft.members : undefined}
                    rightTeamMembers={matchType === 'teams' ? primaryRight.members : undefined}
                    leftStreak={primaryLeft.streak || 0}
                    rightStreak={primaryRight.streak || 0}
                    pushEvent={hostPushEvent}
                    lastPusherBanner={hostPusherBanner}
                    envContainerRef={pushEnvContainerRef}
                  />
                ) : (
                  <CircularSumoArena
                    battlePos={primaryBout.battlePos ?? 50}
                    leftHp={primaryBout.leftHp}
                    rightHp={primaryBout.rightHp}
                    winner={primaryWinnerName}
                    roundWinnerSide={primaryLeftWon ? 'left' : primaryRightWon ? 'right' : null}
                    isRumbling={primaryLeftPushing || primaryRightPushing}
                    leftPushing={primaryLeftPushing}
                    rightPushing={primaryRightPushing}
                    leftCharacter={primaryLeft.character}
                    rightCharacter={primaryRight.character}
                    leftName={primaryLeft.name}
                    rightName={primaryRight.name}
                    leftTeamMembers={matchType === 'teams' ? primaryLeft.members : undefined}
                    rightTeamMembers={matchType === 'teams' ? primaryRight.members : undefined}
                    leftStreak={primaryLeft.streak || 0}
                    rightStreak={primaryRight.streak || 0}
                    leftShield={Boolean(primaryLeft.shield)}
                    rightShield={Boolean(primaryRight.shield)}
                    leftRage={Math.min(100, (primaryLeft.streak || 0) * 35)}
                    rightRage={Math.min(100, (primaryRight.streak || 0) * 35)}
                    leftRageActive={(primaryLeft.streak || 0) >= 3}
                    rightRageActive={(primaryRight.streak || 0) >= 3}
                    currentRound={roundNumber}
                  />
                )}

                {phase === 'VS_INTRO' && (
                  <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in-75 duration-150">
                    <div
                      className="font-black italic uppercase tracking-tight leading-none text-center px-4 text-4xl sm:text-6xl md:text-7xl text-amber-300 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]"
                      style={{ WebkitTextStroke: '3.5px #991b1b' }}
                    >
                      {isPushWars
                        ? `ROUND ${roundNumber} · PUSH!`
                        : `ROUND ${roundNumber} · FIGHT!`}
                    </div>
                  </div>
                )}
              </div>

              {/* BOTTOM SINGLE-PLAYER-STYLED LIVE ARENA STATUS / CONTINUE BAR (Hidden during Push Wars QUESTION so Host shows ONLY characters pushing!) */}
              <div className="w-full max-w-5xl mx-auto pb-1.5 px-2 sm:px-4 z-30 shrink-0">
                {phase === 'CLASH_RESULT' ? (
                  <div className="bg-slate-950/95 border-2 border-amber-400 rounded-2xl sm:rounded-3xl px-4 py-2.5 shadow-2xl flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {primaryBout.isDraw ? (
                          <span className="px-3.5 py-1 rounded-xl bg-sky-400 text-slate-950 font-black text-xs sm:text-sm uppercase">
                            🤝 Center Ring Draw — 0 Energy Lost
                          </span>
                        ) : (
                          <>
                            <span className="px-3.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs sm:text-sm uppercase">
                              🏆 WINNER: {primaryLeftWon ? primaryLeft.name : primaryRight.name}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-amber-100">
                              {primaryBout.reason === 'ring_out'
                                ? isPushWars
                                  ? `Full-Screen Push Victory! (${
                                      primaryBout.loserId === primaryLeft.id
                                        ? primaryLeft.name
                                        : primaryRight.name
                                    } -1⚡)`
                                  : `Oshidashi Knockout! (${
                                      primaryBout.loserId === primaryLeft.id
                                        ? primaryLeft.name
                                        : primaryRight.name
                                    } -1⚡)`
                                : `1-Minute Arena Dominance (${
                                    primaryBout.loserId === primaryLeft.id
                                      ? primaryLeft.name
                                      : primaryRight.name
                                  } -1⚡)`}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          unlockFightingAudio();
                          handleHostContinueAfterWinner();
                        }}
                        className="px-5 py-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 hover:from-emerald-300 hover:to-amber-300 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider border-2 border-white border-b-4 border-b-amber-800 shadow-xl flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 transition-all"
                      >
                        <Clock className="w-4 h-4 animate-spin" />
                        <span>
                          {aliveCount <= 1
                            ? `🏆 Crowning Champion in ${resultSecondsLeft}s`
                            : isPushWars
                            ? `Round ${roundNumber + 1} in ${resultSecondsLeft}s`
                            : `Auto-Starting Round ${roundNumber + 1} in ${resultSecondsLeft}s`}
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Next Match Pair Preview Together with Result */}
                    {nextMatchups.length > 0 && (
                      <div className="pt-2 border-t border-white/15 flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/50 text-sky-200 font-black text-[11px] uppercase tracking-wider flex items-center gap-1 shrink-0">
                          <Swords className="w-3.5 h-3.5 text-amber-300" />
                          <span>Next Match Pair (Round {roundNumber + 1}):</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2 flex-1">
                          {nextMatchups.map((nm, idx) => {
                            const nLeft = getContenderDisplay(nm.leftId);
                            const nRight = getContenderDisplay(nm.rightId);
                            if (nm.isBye || !nRight) {
                              return (
                                <div
                                  key={nm.id}
                                  className="px-2.5 py-1 rounded-xl bg-emerald-900/70 border border-emerald-400/60 text-emerald-100 font-black text-xs flex items-center gap-1.5"
                                >
                                  <span>🛡️ {nLeft?.name || 'Fighter'}</span>
                                  <span className="text-[10px] text-emerald-300 uppercase">
                                    (Bye)
                                  </span>
                                </div>
                              );
                            }
                            return (
                              <div
                                key={nm.id}
                                className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-white/20 text-xs font-black flex items-center gap-1.5"
                              >
                                <span className="text-[10px] text-slate-400 uppercase">
                                  M{idx + 1}:
                                </span>
                                <span className="text-sky-300">{nLeft?.name || 'Blue'}</span>
                                <span className="px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                                  VS
                                </span>
                                <span className="text-rose-300">{nRight?.name || 'Red'}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : isPushWars ? null : (
                  <div className="w-full grid grid-cols-2 gap-2 sm:gap-4">
                    <div className="bg-[#0055fe]/95 border-b-4 border-[#0038b3] rounded-2xl px-4 py-2 text-white shadow-xl flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-white text-[#0055fe] font-black text-[10px] sm:text-xs uppercase shrink-0">
                          1P BLUE
                        </span>
                        <span className="font-black text-xs sm:text-sm uppercase truncate">
                          {primaryLeft.name}
                        </span>
                      </div>
                      <span className="font-black text-xs sm:text-sm text-amber-300 tabular-nums shrink-0">
                        {primaryBout.leftPushes || 0}/10 Hits
                      </span>
                    </div>

                    <div className="bg-[#cc0000]/95 border-b-4 border-[#990000] rounded-2xl px-4 py-2 text-white shadow-xl flex items-center justify-between">
                      <span className="font-black text-xs sm:text-sm text-amber-300 tabular-nums shrink-0">
                        {primaryBout.rightPushes || 0}/10 Hits
                      </span>
                      <div className="flex items-center gap-2 min-w-0 justify-end">
                        <span className="font-black text-xs sm:text-sm uppercase truncate">
                          {primaryRight.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white text-[#cc0000] font-black text-[10px] sm:text-xs uppercase shrink-0">
                          2P RED
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* MULTI-PLAYER / MULTI-ARENA SCREEN (3+ Players / 2+ Simultaneous Arenas) */
            <div className="relative flex-1 w-full max-w-[1600px] mx-auto px-2 py-1.5 min-h-0 flex flex-col justify-between overflow-y-auto z-20">
              {phase === 'VS_INTRO' && (
                <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in-75 duration-150">
                  <div
                    className="font-black italic uppercase tracking-tight leading-none text-5xl sm:text-7xl md:text-8xl text-amber-300 drop-shadow-[0_6px_0_rgba(15,23,42,0.95)]"
                    style={{ WebkitTextStroke: '3.5px #991b1b' }}
                  >
                    ROUND {roundNumber} · FIGHT!
                  </div>
                </div>
              )}
              <div
                className={`grid gap-3 flex-1 min-h-0 items-stretch ${
                  displayedBouts.length === 2
                    ? 'grid-cols-1 lg:grid-cols-2'
                    : displayedBouts.length <= 4
                    ? 'grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {displayedBouts.map((m, idx) => {
                  const left = getContenderDisplay(m.leftId);
                  const right = getContenderDisplay(m.rightId);
                  if (!left || !right) return null;

                  const leftWon =
                    (phase === 'CLASH_RESULT' && m.winnerId === left.id) ||
                    m.ringOutWinnerId === left.id;
                  const rightWon =
                    (phase === 'CLASH_RESULT' && m.winnerId === right.id) ||
                    m.ringOutWinnerId === right.id;
                  const leftLost = phase === 'CLASH_RESULT' && m.loserId === left.id;
                  const rightLost = phase === 'CLASH_RESULT' && m.loserId === right.id;

                  const winnerName = leftWon
                    ? left.name
                    : rightWon
                    ? right.name
                    : phase === 'CLASH_RESULT' && m.isDraw
                    ? 'Draw'
                    : null;

                  const recentPushAge = Date.now() - (m.lastPushAt || 0);
                  const leftPushingNow =
                    phase === 'QUESTION' && m.lastPusher === 'left' && recentPushAge < 650;
                  const rightPushingNow =
                    phase === 'QUESTION' && m.lastPusher === 'right' && recentPushAge < 650;

                  return (
                    <div
                      key={m.id}
                      onClick={() => setFocusedArenaId(m.id)}
                      className="group relative rounded-3xl overflow-hidden border-2 border-white/40 hover:border-amber-300 bg-slate-950/60 shadow-2xl flex flex-col justify-between transition-all cursor-pointer"
                      title="Click to expand this arena to full screen"
                    >
                      {/* Single-Player Tekken Dual Slanted Health Bar HUD for This Arena */}
                      <div className="bg-slate-950/85 border-b border-white/15 pt-1">
                        <SinglePlayerTekkenHud
                          leftName={left.name}
                          rightName={right.name}
                          leftCharacter={left.character}
                          rightCharacter={right.character}
                          battlePos={m.battlePos ?? 50}
                          leftHp={m.leftHp}
                          rightHp={m.rightHp}
                          leftPushes={m.leftPushes || 0}
                          rightPushes={m.rightPushes || 0}
                          leftStreak={left.streak || 0}
                          rightStreak={right.streak || 0}
                          leftShield={Boolean(left.shield)}
                          rightShield={Boolean(right.shield)}
                          leftEnergy={left.energy}
                          leftMaxEnergy={left.maxEnergy}
                          rightEnergy={right.energy}
                          rightMaxEnergy={right.maxEnergy}
                          leftWon={leftWon}
                          rightWon={rightWon}
                          leftLostEnergy={leftLost}
                          rightLostEnergy={rightLost}
                          roundNumber={roundNumber}
                          secondsLeft={secondsLeft}
                          arenaLabel={`ARENA ${idx + 1}`}
                          compact
                          matchType={matchType}
                          isPushWars={isPushWars}
                        />
                      </div>

                      {/* 3D Fighting Stage */}
                      <div className="flex-1 flex items-center justify-center py-1 px-1 relative min-h-0">
                        {isPushWars ? (
                          <PushWarsArena3D
                            pushPos={battlePosToPushPercent(
                              m.battlePos ?? 50,
                              leftWon ? 'left' : rightWon ? 'right' : null
                            )}
                            winner={winnerName}
                            winnerSide={leftWon ? 'left' : rightWon ? 'right' : null}
                            leftPushing={leftPushingNow}
                            rightPushing={rightPushingNow}
                            leftCharacter={left.character}
                            rightCharacter={right.character}
                            leftName={left.name}
                            rightName={right.name}
                            leftTeamMembers={matchType === 'teams' ? left.members : undefined}
                            rightTeamMembers={matchType === 'teams' ? right.members : undefined}
                            leftStreak={left.streak || 0}
                            rightStreak={right.streak || 0}
                            compact
                            mini={displayedBouts.length > 4}
                          />
                        ) : (
                          <CircularSumoArena
                            battlePos={m.battlePos ?? 50}
                            leftHp={m.leftHp}
                            rightHp={m.rightHp}
                            winner={winnerName}
                            roundWinnerSide={leftWon ? 'left' : rightWon ? 'right' : null}
                            isRumbling={leftPushingNow || rightPushingNow}
                            leftPushing={leftPushingNow}
                            rightPushing={rightPushingNow}
                            leftCharacter={left.character}
                            rightCharacter={right.character}
                            leftName={left.name}
                            rightName={right.name}
                            leftTeamMembers={matchType === 'teams' ? left.members : undefined}
                            rightTeamMembers={matchType === 'teams' ? right.members : undefined}
                            leftStreak={left.streak || 0}
                            rightStreak={right.streak || 0}
                            leftShield={Boolean(left.shield)}
                            rightShield={Boolean(right.shield)}
                            leftRage={Math.min(100, (left.streak || 0) * 35)}
                            rightRage={Math.min(100, (right.streak || 0) * 35)}
                            leftRageActive={(left.streak || 0) >= 3}
                            rightRageActive={(right.streak || 0) >= 3}
                            compact
                            mini={displayedBouts.length > 4}
                          />
                        )}
                      </div>

                      {/* Bottom Arena Status Strip */}
                      <div className="bg-slate-950/80 px-3 py-1.5 text-center border-t border-white/15 flex items-center justify-between text-[11px] font-black uppercase text-white">
                        {phase === 'CLASH_RESULT' ? (
                          m.isDraw ? (
                            <span className="w-full text-amber-300">
                              🤝 Center Ring Draw — 0 Energy Lost
                            </span>
                          ) : (
                            <span className="w-full text-amber-300">
                              🏆 Winner: {leftWon ? left.name : right.name} (
                              {leftLost ? left.name : right.name} -1⚡)
                            </span>
                          )
                        ) : (
                          <>
                            <span className="text-sky-300 truncate max-w-[40%]">
                              {left.name} ({m.leftPushes || 0})
                            </span>
                            <span className="text-amber-300 text-[10px]">
                              Click to Full-Focus Arena
                            </span>
                            <span className="text-rose-300 truncate max-w-[40%]">
                              ({m.rightPushes || 0}) {right.name}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {phase === 'CLASH_RESULT' && (
                <div className="mt-2 bg-slate-950/95 border-2 border-amber-400 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-2xl flex flex-col gap-2.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider">
                        Round {roundNumber} Results Complete
                      </span>
                      {nextMatchups.length > 0 && (
                        <span className="text-xs sm:text-sm font-black text-sky-200 flex items-center gap-1.5">
                          <Swords className="w-4 h-4 text-amber-300" />
                          <span>Next Match Pairs for Round {roundNumber + 1}:</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        unlockFightingAudio();
                        handleHostContinueAfterWinner();
                      }}
                      className="px-6 py-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 hover:from-emerald-300 hover:to-amber-300 text-slate-950 font-black text-sm sm:text-base uppercase tracking-wider border-2 border-white border-b-4 border-b-amber-800 shadow-xl flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 transition-all"
                    >
                      <Clock className="w-4 h-4 animate-spin" />
                      <span>
                        {aliveCount <= 1
                          ? `🏆 Crowning Champion in ${resultSecondsLeft}s`
                          : `Auto-Starting Round ${roundNumber + 1} in ${resultSecondsLeft}s`}
                      </span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>

                  {nextMatchups.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {nextMatchups.map((nm, idx) => {
                        const nLeft = getContenderDisplay(nm.leftId);
                        const nRight = getContenderDisplay(nm.rightId);
                        if (nm.isBye || !nRight) {
                          return (
                            <div
                              key={nm.id}
                              className="px-3 py-1.5 rounded-xl bg-emerald-900/75 border border-emerald-400/60 text-emerald-100 font-black text-xs flex items-center justify-between gap-2"
                            >
                              <span className="truncate">🛡️ {nLeft?.name || 'Fighter'}</span>
                              <span className="text-[10px] text-emerald-300 uppercase shrink-0">
                                Bye Advance
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={nm.id}
                            className="px-3 py-1.5 rounded-xl bg-slate-900/90 border border-white/20 text-xs font-black flex items-center justify-between gap-1.5"
                          >
                            <span className="text-[10px] text-slate-400 uppercase shrink-0">
                              Match {idx + 1}
                            </span>
                            <span className="text-sky-300 truncate max-w-[38%]">
                              {nLeft?.name || 'Blue'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black shrink-0">
                              VS
                            </span>
                            <span className="text-rose-300 truncate max-w-[38%] text-right">
                              {nRight?.name || 'Red'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </RoyaleArenaEnvironment>

        {showLargeQR && (
          <div
            className="fixed inset-0 z-[100] bg-[#072647]/75 flex items-center justify-center p-4"
            onClick={() => setShowLargeQR(false)}
          >
            <div
              className="rounded-[2.5rem] p-7 max-w-md w-full text-center shadow-2xl border-[6px] border-white ring-4 ring-[#6bc2ff]"
              style={{
                background:
                  'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-xs font-black uppercase tracking-widest text-[#0284c7] mb-1">
                Late-Game Join • Scan QR or Enter Room ID
              </div>
              <div className="text-4xl font-black text-[#0c2d57] mb-3 tabular-nums">
                Room: {roomCode}
              </div>
              <div className="bg-white p-4 rounded-3xl border-[4px] border-[#38bdf8] inline-block shadow-inner">
                <QRCodeSVG value={joinUrl} size={240} level="M" />
              </div>
              <p className="text-xs font-extrabold text-[#0369a1] mt-3">
                {matchType === 'teams'
                  ? 'Late joiners are placed onto an active team immediately!'
                  : 'Late joiners automatically enter the arena on the next round!'}
              </p>
              <div className="mt-4 flex justify-center">
                <BaamboozleBlueButton
                  onClick={() => setShowLargeQR(false)}
                  className="w-full"
                >
                  <span className="text-lg font-black text-white">Back to Match</span>
                </BaamboozleBlueButton>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER 5: GRAND YOKOZUNA CHAMPION PODIUM & DETAILED RESULTS (CHAMPION PHASE)
  // ============================================================================
  const rankedContenders =
    matchType === 'solo'
      ? [...players].sort((a, b) => {
          if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
          if (b.energy !== a.energy) return b.energy - a.energy;
          if ((b.eliminatedRound || 999) !== (a.eliminatedRound || 999)) {
            return (b.eliminatedRound || 999) - (a.eliminatedRound || 999);
          }
          if (b.wins !== a.wins) return b.wins - a.wins;
          return computePlayerAnswerStats(b).correct - computePlayerAnswerStats(a).correct;
        })
      : [...teams].sort((a, b) => {
          if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
          if (b.energy !== a.energy) return b.energy - a.energy;
          if ((b.eliminatedRound || 999) !== (a.eliminatedRound || 999)) {
            return (b.eliminatedRound || 999) - (a.eliminatedRound || 999);
          }
          return b.wins - a.wins;
        });

  const getContenderStats = (contender: SumoRoyalePlayer | SumoRoyaleTeam) => {
    if (matchType === 'solo') {
      const p = contender as SumoRoyalePlayer;
      return {
        ...computePlayerAnswerStats(p),
        members: [p],
        isBot: Boolean(p.isBot)
      };
    }
    const members = players.filter((p) => p.teamId === contender.id && !p.kicked);
    let correct = 0;
    let wrong = 0;
    let history: SumoRoyaleAnswerRecord[] = [];
    members.forEach((m) => {
      const s = computePlayerAnswerStats(m);
      correct += s.correct;
      wrong += s.wrong;
      history = mergePlayerAnswerHistory(history, s.history);
    });
    const total = correct + wrong;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
    const isBot = members.length > 0 && members.every((m) => m.isBot);
    return { correct, wrong, total, accuracy, history, members, isBot };
  };

  // Aggregate class totals (prefer human students if any exist, otherwise include AI contenders)
  const humanPlayersInMatch = players.filter((p) => !p.isBot && !p.kicked);
  const statsPopulation = humanPlayersInMatch.length > 0 ? humanPlayersInMatch : players.filter((p) => !p.kicked);
  const classSummary = statsPopulation.reduce(
    (acc, p) => {
      const s = computePlayerAnswerStats(p);
      acc.correct += s.correct;
      acc.wrong += s.wrong;
      acc.total += s.total;
      return acc;
    },
    { correct: 0, wrong: 0, total: 0 }
  );
  const classAccuracyPct =
    classSummary.total > 0 ? Math.round((classSummary.correct / classSummary.total) * 100) : 0;

  // Aggregate per-question class breakdown (sorted from lowest % accuracy to highest so teachers review hardest questions first)
  const questionBreakdownList = (() => {
    const map = new Map<
      string,
      {
        key: string;
        questionText: string;
        correctAnswer: string;
        rightCount: number;
        wrongCount: number;
        totalAttempts: number;
        accuracyPct: number;
        wrongStudents: Array<{ name: string; selected: string }>;
      }
    >();

    players.forEach((p) => {
      if (p.kicked || !Array.isArray(p.answerHistory)) return;
      p.answerHistory.forEach((rec) => {
        const key = `${rec.questionText}__${rec.correctAnswer}`;
        const existing = map.get(key) || {
          key,
          questionText: rec.questionText,
          correctAnswer: rec.correctAnswer,
          rightCount: 0,
          wrongCount: 0,
          totalAttempts: 0,
          accuracyPct: 0,
          wrongStudents: []
        };
        existing.totalAttempts += 1;
        if (rec.isCorrect) {
          existing.rightCount += 1;
        } else {
          existing.wrongCount += 1;
          if (existing.wrongStudents.length < 6) {
            existing.wrongStudents.push({ name: p.name, selected: rec.selectedAnswer });
          }
        }
        existing.accuracyPct =
          existing.totalAttempts > 0
            ? Math.round((existing.rightCount / existing.totalAttempts) * 100)
            : 0;
        map.set(key, existing);
      });
    });

    return Array.from(map.values()).sort((a, b) => {
      if (a.accuracyPct !== b.accuracyPct) return a.accuracyPct - b.accuracyPct;
      return b.totalAttempts - a.totalAttempts;
    });
  })();

  const grandChampion = rankedContenders[0];
  const grandChampionStats = grandChampion ? getContenderStats(grandChampion) : null;

  const getAccuracyTone = (pct: number, total: number) => {
    if (total === 0) return { text: 'text-slate-500', bar: 'bg-slate-300' };
    if (pct >= 80) return { text: 'text-emerald-700', bar: 'bg-emerald-500' };
    if (pct >= 50) return { text: 'text-amber-700', bar: 'bg-amber-500' };
    return { text: 'text-rose-700', bar: 'bg-rose-500' };
  };

  return (
    <div id="sumo-royale-container" className="w-full min-h-screen flex-1 flex flex-col select-none">
      <GameBackground themeVariant={isPushWars ? 'push-wars' : 'default'}>
        <div className="relative z-20 w-full flex-1 flex flex-col items-center justify-center p-3 sm:p-6">
          <div
            className="max-w-5xl w-full rounded-[32px] sm:rounded-[38px] p-5 sm:p-8 border-[6px] border-white ring-4 ring-[#6bc2ff]/85 shadow-[0_26px_65px_rgba(7,48,94,0.46),0_10px_0_#4ca6ee,inset_0_4px_14px_rgba(255,255,255,0.98)] text-center"
            style={{
              background:
                'linear-gradient(180deg, #b8e1ff 0%, #dff2ff 24%, #f2faff 54%, #b5deff 100%)'
            }}
          >
            {/* Header + Champion Hero Row */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-5 mb-5 text-center md:text-left">
              <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
                {grandChampion && (
                  <div className="p-3 rounded-3xl bg-white/95 border-[4px] border-[#38bdf8] shadow-md shrink-0">
                    <SumoCharacter
                      team="left"
                      character={grandChampion.character}
                      compact
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0284c7] mb-1">
                    {brandName} · Final Match Results
                  </div>
                  <h1 className="text-2xl sm:text-4xl font-black text-[#0c2d57] tracking-tight drop-shadow-[0_2px_0_rgba(255,255,255,0.95)] truncate">
                    {grandChampion ? `🏆 ${grandChampion.name}` : 'Tournament Complete'}
                  </h1>
                  <p className="text-sm font-extrabold text-[#0369a1] mt-0.5">
                    Grand Champion of the Arena!
                  </p>
                  {grandChampion && grandChampionStats && (
                    <div className="mt-2 flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-1 text-xs sm:text-sm font-extrabold text-[#0c2d57] tabular-nums">
                      <span>{grandChampion.wins} Arena Win{grandChampion.wins === 1 ? '' : 's'}</span>
                      <span aria-hidden="true" className="text-sky-400">·</span>
                      <span className="text-emerald-700">
                        {grandChampionStats.correct} / {grandChampionStats.total} Right
                      </span>
                      <span aria-hidden="true" className="text-sky-400">·</span>
                      <span className={getAccuracyTone(grandChampionStats.accuracy, grandChampionStats.total).text}>
                        {grandChampionStats.total > 0 ? `${grandChampionStats.accuracy}% Accuracy` : '0% Accuracy'}
                      </span>
                    </div>
                  )}
                  {grandChampion && (
                    <div className="mt-2.5 flex justify-center md:justify-start">
                      <EnergyBar
                        energy={grandChampion.energy}
                        maxEnergy={grandChampion.maxEnergy}
                        side="left"
                        size="md"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Class Overall Performance Summary */}
              <div className="w-full md:w-auto md:min-w-[330px] bg-white/95 rounded-2xl border-[3px] border-[#7dd3fc] p-4 shadow-inner">
                <div className="flex items-baseline justify-between gap-3 mb-2">
                  <span className="text-xs font-extrabold text-[#0369a1]">
                    {humanPlayersInMatch.length > 0 ? 'Class Accuracy' : 'Match Accuracy'}
                  </span>
                  <span
                    className={`text-2xl font-black tabular-nums ${
                      getAccuracyTone(classAccuracyPct, classSummary.total).text
                    }`}
                  >
                    {classSummary.total > 0 ? `${classAccuracyPct}%` : '—'}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-sky-100 overflow-hidden mb-3">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      getAccuracyTone(classAccuracyPct, classSummary.total).bar
                    }`}
                    style={{ width: `${classSummary.total > 0 ? classAccuracyPct : 0}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 divide-x divide-sky-200 text-center">
                  <div className="px-2">
                    <div className="text-lg font-black text-[#0c2d57] tabular-nums">
                      {classSummary.total}
                    </div>
                    <div className="text-[11px] font-bold text-[#0369a1]">Answered</div>
                  </div>
                  <div className="px-2">
                    <div className="text-lg font-black text-emerald-700 tabular-nums">
                      {classSummary.correct}
                    </div>
                    <div className="text-[11px] font-bold text-emerald-700">Right</div>
                  </div>
                  <div className="px-2">
                    <div className="text-lg font-black text-rose-700 tabular-nums">
                      {classSummary.wrong}
                    </div>
                    <div className="text-[11px] font-bold text-rose-700">Wrong</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive View Switcher: Player Leaderboard vs. Questions Breakdown */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="inline-flex items-center p-1 rounded-xl bg-white/85 border-2 border-[#7dd3fc]">
                <button
                  type="button"
                  onClick={() => setResultTab('leaderboard')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    resultTab === 'leaderboard'
                      ? 'bg-[#0284c7] text-white shadow-sm'
                      : 'text-[#0c2d57] hover:bg-sky-50'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Players &amp; Accuracy ({rankedContenders.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setResultTab('questions')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    resultTab === 'questions'
                      ? 'bg-[#0284c7] text-white shadow-sm'
                      : 'text-[#0c2d57] hover:bg-sky-50'
                  }`}
                >
                  <ListChecks className="w-4 h-4" />
                  <span>Questions Breakdown ({questionBreakdownList.length})</span>
                </button>
              </div>
              {resultTab === 'leaderboard' && (
                <span className="text-xs font-bold text-[#0369a1]">
                  Click any player to inspect their question-by-question answers
                </span>
              )}
            </div>

            {resultTab === 'leaderboard' ? (
              <div className="text-left rounded-2xl border-[3px] border-[#7dd3fc] mb-6 bg-white/95 shadow-inner overflow-hidden">
                {/* Clean Table Column Headers */}
                <div className="hidden sm:grid grid-cols-[minmax(0,1.7fr)_90px_120px_135px_125px_32px] items-center gap-2 px-4 py-2.5 bg-sky-50/90 border-b border-sky-200 text-[11px] font-black uppercase tracking-wider text-[#0369a1]">
                  <div>Player</div>
                  <div className="text-right">Questions</div>
                  <div className="text-right">Right / Wrong</div>
                  <div className="text-right">Accuracy</div>
                  <div className="text-right">Energy</div>
                  <div />
                </div>

                <div className="max-h-[340px] overflow-y-auto divide-y divide-[#bae6fd]">
                  {rankedContenders.map((c, idx) => {
                    const stats = getContenderStats(c);
                    const tone = getAccuracyTone(stats.accuracy, stats.total);
                    const isExpanded = expandedResultId === c.id;
                    const canExpand = stats.history.length > 0 || (matchType === 'teams' && stats.members.length > 0);

                    return (
                      <div key={c.id} className={idx === 0 ? 'bg-sky-50/60' : 'bg-white'}>
                        <button
                          type="button"
                          onClick={() => {
                            if (!canExpand) return;
                            setExpandedResultId(isExpanded ? null : c.id);
                          }}
                          className={`w-full px-4 py-3 text-left transition-colors ${
                            canExpand ? 'hover:bg-sky-50 cursor-pointer' : 'cursor-default'
                          }`}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.7fr)_90px_120px_135px_125px_32px] items-center gap-2">
                            {/* Rank + Name + Arena Wins */}
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-lg font-black text-xs flex items-center justify-center shrink-0 tabular-nums ${
                                  idx === 0
                                    ? 'bg-gradient-to-b from-[#ffd166] to-[#f59e0b] text-[#2d1203] border border-[#451a03]'
                                    : idx === 1
                                    ? 'bg-[#0284c7] text-white'
                                    : idx === 2
                                    ? 'bg-[#0369a1] text-white'
                                    : 'bg-sky-100 text-[#0c2d57]'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-black text-sm sm:text-base text-[#0c2d57] truncate">
                                    {c.name}
                                  </span>
                                  {stats.isBot && (
                                    <span className="text-[10px] font-extrabold text-slate-500 uppercase shrink-0">
                                      AI
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs font-bold text-[#0369a1] tabular-nums">
                                  {c.wins} Arena Win{c.wins === 1 ? '' : 's'}
                                </div>
                              </div>
                            </div>

                            {/* Questions Answered */}
                            <div className="flex sm:block items-center justify-between text-right">
                              <span className="sm:hidden text-xs font-bold text-[#0369a1]">Questions</span>
                              <span className="text-sm font-black text-[#0c2d57] tabular-nums">
                                {stats.total} Q{stats.total === 1 ? '' : 's'}
                              </span>
                            </div>

                            {/* Right / Wrong */}
                            <div className="flex sm:block items-center justify-between text-right">
                              <span className="sm:hidden text-xs font-bold text-[#0369a1]">Right / Wrong</span>
                              <div className="text-xs sm:text-sm font-black tabular-nums">
                                <span className="text-emerald-700">{stats.correct} ✓</span>
                                <span aria-hidden="true" className="text-slate-300 mx-1">/</span>
                                <span className="text-rose-700">{stats.wrong} ✗</span>
                              </div>
                            </div>

                            {/* Accuracy % + Visual Bar */}
                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1">
                              <span className="sm:hidden text-xs font-bold text-[#0369a1]">Accuracy</span>
                              <div className="flex items-center gap-2 sm:w-full sm:justify-end">
                                <div className="w-16 h-2 rounded-full bg-sky-100 overflow-hidden shrink-0">
                                  <div
                                    className={`h-full rounded-full ${tone.bar}`}
                                    style={{ width: `${stats.total > 0 ? stats.accuracy : 0}%` }}
                                  />
                                </div>
                                <span className={`text-sm font-black tabular-nums w-10 text-right ${tone.text}`}>
                                  {stats.total > 0 ? `${stats.accuracy}%` : '—'}
                                </span>
                              </div>
                            </div>

                            {/* Energy Bar */}
                            <div className="flex justify-end">
                              <EnergyBar
                                energy={c.energy}
                                maxEnergy={c.maxEnergy}
                                side="left"
                                size="sm"
                              />
                            </div>

                            {/* Expand Indicator */}
                            <div className="hidden sm:flex items-center justify-end text-[#0284c7]">
                              {canExpand ? (
                                isExpanded ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )
                              ) : null}
                            </div>
                          </div>
                        </button>

                        {/* Expanded Question-by-Question Review for this Player or Team */}
                        {isExpanded && canExpand && (
                          <div className="px-4 pb-4 pt-2 bg-sky-50/70 border-t border-sky-200/80">
                            {matchType === 'teams' && stats.members.length > 0 && (
                              <div className="mb-3">
                                <div className="text-[11px] font-black uppercase tracking-wider text-[#0369a1] mb-1.5">
                                  Squad Member Stats
                                </div>
                                <div className="divide-y divide-sky-200/70 bg-white rounded-xl border border-sky-200">
                                  {stats.members.map((member) => {
                                    const ms = computePlayerAnswerStats(member);
                                    const mTone = getAccuracyTone(ms.accuracy, ms.total);
                                    return (
                                      <div
                                        key={member.id}
                                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold tabular-nums"
                                      >
                                        <span className="text-[#0c2d57]">
                                          {member.name} {member.isBot ? '(AI)' : ''}
                                        </span>
                                        <div className="flex items-center gap-3">
                                          <span className="text-[#0c2d57]">{ms.total} Qs</span>
                                          <span className="text-emerald-700">{ms.correct} Right</span>
                                          <span className="text-rose-700">{ms.wrong} Wrong</span>
                                          <span className={mTone.text}>
                                            {ms.total > 0 ? `${ms.accuracy}%` : '—'}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {stats.history.length > 0 ? (
                              <div>
                                <div className="flex items-center justify-between mb-1.5">
                                  <span className="text-[11px] font-black uppercase tracking-wider text-[#0369a1]">
                                    Answered Questions ({stats.history.length})
                                  </span>
                                  <span className="text-[11px] font-bold text-[#0369a1] tabular-nums">
                                    {stats.correct} right · {stats.wrong} missed · {stats.accuracy}%
                                  </span>
                                </div>
                                <div className="max-h-48 overflow-y-auto divide-y divide-sky-100 bg-white rounded-xl border border-sky-200">
                                  {stats.history.map((rec, qIdx) => (
                                    <div
                                      key={rec.id}
                                      className="px-3 py-2 flex items-start justify-between gap-3 text-xs"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="font-extrabold text-[#0c2d57] leading-snug">
                                          <span className="text-[#0369a1] tabular-nums mr-1.5">
                                            R{rec.round} · Q{qIdx + 1}:
                                          </span>
                                          {rec.questionText}
                                        </div>
                                        <div className="mt-0.5 font-bold text-slate-600 flex flex-wrap items-center gap-x-2">
                                          <span className={rec.isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                                            Answered: {rec.selectedAnswer || '—'}
                                          </span>
                                          {!rec.isCorrect && rec.correctAnswer && (
                                            <>
                                              <span aria-hidden="true" className="text-slate-300">·</span>
                                              <span className="text-emerald-700">
                                                Correct: {rec.correctAnswer}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                      <span
                                        className={`shrink-0 inline-flex items-center gap-1 font-black ${
                                          rec.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                                        }`}
                                      >
                                        {rec.isCorrect ? (
                                          <>
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                            Right
                                          </>
                                        ) : (
                                          <>
                                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                            Missed
                                          </>
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="text-xs font-bold text-slate-500">
                                Detailed per-question log is recorded for student players.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Questions Breakdown Tab (Sorted Hardest -> Easiest for Instant Classroom Review) */
              <div className="text-left rounded-2xl border-[3px] border-[#7dd3fc] mb-6 bg-white/95 shadow-inner overflow-hidden">
                {questionBreakdownList.length === 0 ? (
                  <div className="p-8 text-center text-sm font-bold text-[#0369a1]">
                    No individual student question responses were recorded in this match yet.
                  </div>
                ) : (
                  <>
                    <div className="hidden sm:grid grid-cols-[minmax(0,2fr)_90px_120px_140px] items-center gap-2 px-4 py-2.5 bg-sky-50/90 border-b border-sky-200 text-[11px] font-black uppercase tracking-wider text-[#0369a1]">
                      <div>Question &amp; Correct Answer</div>
                      <div className="text-right">Attempts</div>
                      <div className="text-right">Right / Wrong</div>
                      <div className="text-right">Accuracy</div>
                    </div>
                    <div className="max-h-[340px] overflow-y-auto divide-y divide-[#bae6fd]">
                      {questionBreakdownList.map((q, qIdx) => {
                        const qTone = getAccuracyTone(q.accuracyPct, q.totalAttempts);
                        return (
                          <div
                            key={q.key}
                            className="px-4 py-3 grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_90px_120px_140px] items-center gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-black text-[#0c2d57] leading-snug">
                                <span className="text-[#0369a1] tabular-nums mr-1.5">{qIdx + 1}.</span>
                                {q.questionText}
                              </div>
                              <div className="text-xs font-bold text-emerald-700 mt-0.5">
                                Correct Answer: {q.correctAnswer || '—'}
                              </div>
                              {q.wrongStudents.length > 0 && (
                                <div className="text-[11px] font-bold text-rose-700 mt-0.5 truncate">
                                  Missed by:{' '}
                                  {q.wrongStudents
                                    .map((ws) => `${ws.name} (${ws.selected || '—'})`)
                                    .join(', ')}
                                </div>
                              )}
                            </div>

                            <div className="flex sm:block items-center justify-between text-right">
                              <span className="sm:hidden text-xs font-bold text-[#0369a1]">Attempts</span>
                              <span className="text-sm font-black text-[#0c2d57] tabular-nums">
                                {q.totalAttempts}
                              </span>
                            </div>

                            <div className="flex sm:block items-center justify-between text-right">
                              <span className="sm:hidden text-xs font-bold text-[#0369a1]">Right / Wrong</span>
                              <div className="text-xs sm:text-sm font-black tabular-nums">
                                <span className="text-emerald-700">{q.rightCount} ✓</span>
                                <span aria-hidden="true" className="text-slate-300 mx-1">/</span>
                                <span className="text-rose-700">{q.wrongCount} ✗</span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-2">
                              <span className="sm:hidden text-xs font-bold text-[#0369a1]">Accuracy</span>
                              <div className="flex items-center gap-2">
                                <div className="w-16 h-2 rounded-full bg-sky-100 overflow-hidden shrink-0">
                                  <div
                                    className={`h-full rounded-full ${qTone.bar}`}
                                    style={{ width: `${q.accuracyPct}%` }}
                                  />
                                </div>
                                <span className={`text-sm font-black tabular-nums w-10 text-right ${qTone.text}`}>
                                  {q.accuracyPct}%
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-4">
              <BaamboozleBlueButton
                onClick={() => {
                  setResultTab('leaderboard');
                  setExpandedResultId(null);
                  handlePlayAgainInSameRoom();
                }}
                className="min-w-[230px]"
              >
                <RotateCcw className="w-5 h-5 text-white drop-shadow-[0_2px_0_#035388] stroke-[2.8]" />
                <span className="text-lg sm:text-xl font-black text-white drop-shadow-[0_2px_0_#035388]">
                  Play Again
                </span>
              </BaamboozleBlueButton>

              <button
                type="button"
                onClick={() => {
                  pushHostStateToServer({ hostClosed: true });
                  onExit();
                }}
                className="px-6 py-3.5 rounded-2xl bg-white hover:bg-sky-50 text-[#0c2d57] font-black text-base uppercase tracking-wider border-[3px] border-[#0284c7] shadow-[0_5px_0_#0284c7] cursor-pointer transition"
              >
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      </GameBackground>
    </div>
  );
  };

  return (
    <>
      {renderHostView()}
      {role === 'host' && (
        <YouTubeBgmPlayer
          ref={hostBattleMusicRef}
          videoId={ROYALE_HOST_BATTLE_MUSIC_ID}
          shouldPlay={isHostBattleMusicActive}
          soundEnabled={!soundMuted}
          soundVolume={65}
        />
      )}
    </>
  );
}
