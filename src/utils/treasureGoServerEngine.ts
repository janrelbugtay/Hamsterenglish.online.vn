import fs from 'fs';
import path from 'path';
import {
  ActiveSpecialEvent,
  CHEST_RARITY_CONFIG,
  CLASSROOM_LOCATION_PRESETS,
  DEFAULT_TREASURE_SETTINGS,
  DEFAULT_TREASURE_TEAMS,
  EXPLORER_AVATARS,
  GIFT_TOY_CATALOG,
  GIFT_WRAP_DEFS,
  GiftCatchServerResult,
  GiftQuestionServerResult,
  GiftThrowServerResult,
  GiftToyRarity,
  GiftWrapId,
  STARTER_TREASURE_QUESTIONS,
  SharedGiftPresent,
  SharedGiftThrowEvent,
  SubmitAnswerServerResult,
  TREASURE_BOX_EVERY_N_PRESENTS,
  TREASURE_BOX_TOY_ID,
  TreasureActivityItem,
  TreasureBoxSurprise,
  TreasureBoxSurpriseType,
  TreasureChestRarity,
  TreasureNode,
  TreasurePlayerState,
  TreasureQuestion,
  TreasureRoomPublicState,
  TreasureSessionReport,
  TreasureSessionSettings,
  TreasureSpecialEventType,
  TreasureTeamSummary,
  resolveGiftToyDef,
} from './treasureGoTypes';

interface AuthoritativeTreasureRoom {
  roomCode: string;
  hostId: string;
  status: 'LOBBY' | 'ACTIVE' | 'PAUSED' | 'ENDED';
  createdAt: number;
  updatedAt: number;
  hostHeartbeatAt: number;
  startedAt: number | null;
  pausedAt: number | null;
  accumulatedPauseMs: number;
  endedAt: number | null;
  settings: TreasureSessionSettings;
  questions: TreasureQuestion[];
  treasures: Map<string, TreasureNode>;
  players: Map<string, TreasurePlayerState>;
  teamBonusGold: Map<string, number>;
  activities: TreasureActivityItem[];
  processedAttemptKeys: Set<string>;
  playerGrammarCorrect: Map<string, number>;
  playerVocabCorrect: Map<string, number>;
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  activeEvent: ActiveSpecialEvent | null;
  nextAutoEventAt: number;
  reportArchived: boolean;
  hostClosed: boolean;
  sharedGiftPresent: SharedGiftPresent | null;
  recentGiftThrows: SharedGiftThrowEvent[];
  nextGiftSpawnAt: number;
  lastGiftCompassYaw: number;
  lastGiftCompassPitch: number;
  giftPresentsCollectedCount: number;
  nextGiftIsTreasureBox: boolean;
}

const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const GIFT_AUTO_SPAWN_DELAY_MS = 18_000;
const GIFT_FIRST_SPAWN_DELAY_MS = 3_500;
const GIFT_MAX_CATCH_WINDOW_MS = 60_000;
const GIFT_WRAPPING_STEAL_WINDOW_MS = 2_300;
const GIFT_SOLO_WRAPPING_WINDOW_MS = 1_050;
const GIFT_STEAL_EXTEND_MS = 1_550;
const GIFT_POST_CATCH_DISPLAY_MS = 1_800;
const HISTORY_FILE = path.resolve('./.treasure-go-history.json');
const ACTIVE_ROOMS_FILE = path.resolve('./.treasure-go-active-rooms.json');

const rooms = new Map<string, AuthoritativeTreasureRoom>();
let cachedHistory: TreasureSessionReport[] | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistActiveRoomsSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const now = Date.now();
      const serialized: Array<Record<string, unknown>> = [];
      rooms.forEach((room) => {
        if (room.hostClosed || now - room.updatedAt > ROOM_TTL_MS) return;
        serialized.push({
          ...room,
          treasures: Array.from(room.treasures.entries()),
          players: Array.from(room.players.entries()),
          teamBonusGold: Array.from(room.teamBonusGold.entries()),
          processedAttemptKeys: Array.from(room.processedAttemptKeys.values()).slice(-200),
          playerGrammarCorrect: Array.from(room.playerGrammarCorrect.entries()),
          playerVocabCorrect: Array.from(room.playerVocabCorrect.entries()),
        });
      });
      fs.writeFileSync(ACTIVE_ROOMS_FILE, JSON.stringify(serialized), 'utf8');
    } catch {}
  }, 180);
  persistTimer.unref?.();
}

function hydrateActiveRoomsFromDisk() {
  try {
    if (!fs.existsSync(ACTIVE_ROOMS_FILE)) return;
    const raw = fs.readFileSync(ACTIVE_ROOMS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    parsed.forEach((item: any) => {
      if (!item || !item.roomCode || item.hostClosed) return;
      if (now - Number(item.updatedAt || 0) > ROOM_TTL_MS) return;
      const hydrated: AuthoritativeTreasureRoom = {
        ...item,
        treasures: new Map(Array.isArray(item.treasures) ? item.treasures : []),
        players: new Map(Array.isArray(item.players) ? item.players : []),
        teamBonusGold: new Map(Array.isArray(item.teamBonusGold) ? item.teamBonusGold : []),
        processedAttemptKeys: new Set(
          Array.isArray(item.processedAttemptKeys) ? item.processedAttemptKeys : []
        ),
        playerGrammarCorrect: new Map(
          Array.isArray(item.playerGrammarCorrect) ? item.playerGrammarCorrect : []
        ),
        playerVocabCorrect: new Map(
          Array.isArray(item.playerVocabCorrect) ? item.playerVocabCorrect : []
        ),
        sharedGiftPresent: item.sharedGiftPresent || null,
        recentGiftThrows: Array.isArray(item.recentGiftThrows) ? item.recentGiftThrows : [],
        nextGiftSpawnAt: Number(item.nextGiftSpawnAt || 0),
        lastGiftCompassYaw: Number(item.lastGiftCompassYaw ?? 180),
        lastGiftCompassPitch: Number(item.lastGiftCompassPitch ?? 78),
        giftPresentsCollectedCount: Number(item.giftPresentsCollectedCount || 0),
        nextGiftIsTreasureBox: Boolean(item.nextGiftIsTreasureBox),
      };
      rooms.set(hydrated.roomCode, hydrated);
    });
  } catch {}
}

hydrateActiveRoomsFromDisk();

function loadHistorySync(): TreasureSessionReport[] {
  if (cachedHistory) return cachedHistory;
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cachedHistory = parsed;
        return cachedHistory;
      }
    }
  } catch {}
  cachedHistory = [];
  return cachedHistory;
}

function saveHistoryReport(report: TreasureSessionReport) {
  const list = loadHistorySync();
  const filtered = list.filter((r) => r.sessionId !== report.sessionId);
  filtered.unshift(report);
  cachedHistory = filtered.slice(0, 60);
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(cachedHistory, null, 2), 'utf8');
  } catch {}
}

export function getTreasureGoHistory(): TreasureSessionReport[] {
  return loadHistorySync();
}

export function normalizeTreasureCode(raw: unknown): string {
  return String(raw || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .trim()
    .slice(0, 6);
}

function stripAnswerFromQuestion(
  q: TreasureQuestion
): Omit<TreasureQuestion, 'correctAnswer' | 'acceptedAnswers'> {
  const { correctAnswer: _c, acceptedAnswers: _a, ...publicFields } = q;
  return publicFields;
}

function pickRarityForIndex(idx: number, total: number): TreasureChestRarity {
  if (idx === total - 1 && total >= 5) return 'legendary';
  const mod = idx % 10;
  if (mod === 9) return 'legendary';
  if (mod === 7 || mod === 8) return 'diamond';
  if (mod === 4 || mod === 5 || mod === 6) return 'golden';
  if (mod === 2 || mod === 3) return 'silver';
  return 'wooden';
}

function pickQuestionForRarity(
  rarity: TreasureChestRarity,
  questions: TreasureQuestion[],
  settings: TreasureSessionSettings,
  seedIndex: number
): TreasureQuestion {
  const pool = questions.length > 0 ? questions : STARTER_TREASURE_QUESTIONS;
  const rule = settings.rarityMapping?.[rarity] || {
    difficulty: CHEST_RARITY_CONFIG[rarity].defaultDifficulty,
    category: 'All',
  };

  let candidates = pool.filter((q) => {
    const diffMatch = rule.difficulty === 'Any' || q.difficulty === rule.difficulty;
    const catMatch = rule.category === 'All' || q.category === rule.category;
    return diffMatch && catMatch;
  });

  if (candidates.length === 0 && rule.difficulty !== 'Any') {
    candidates = pool.filter((q) => q.difficulty === rule.difficulty);
  }
  if (candidates.length === 0 && rule.category !== 'All') {
    candidates = pool.filter((q) => q.category === rule.category);
  }
  if (candidates.length === 0) {
    candidates = pool;
  }
  return candidates[seedIndex % candidates.length];
}

export function generateTreasuresForRoom(
  count: number,
  questions: TreasureQuestion[],
  settings: TreasureSessionSettings
): Map<string, TreasureNode> {
  const safeCount = Math.max(3, Math.min(35, Math.floor(count || 15)));
  const map = new Map<string, TreasureNode>();

  for (let i = 0; i < safeCount; i++) {
    const preset = CLASSROOM_LOCATION_PRESETS[i % CLASSROOM_LOCATION_PRESETS.length];
    const ringCycle = Math.floor(i / CLASSROOM_LOCATION_PRESETS.length);
    const jitterAngle = (i * 37 + ringCycle * 53) % 360;
    const jitterDist = ringCycle === 0 ? 0 : 7 + (ringCycle % 3) * 4;
    const x = Math.max(
      10,
      Math.min(90, Math.round(preset.x + Math.cos((jitterAngle * Math.PI) / 180) * jitterDist))
    );
    const y = Math.max(
      10,
      Math.min(90, Math.round(preset.y + Math.sin((jitterAngle * Math.PI) / 180) * jitterDist))
    );
    const azimuthDeg = (preset.azimuthDeg + ringCycle * 26 + settings.roomCalibrationOffsetDeg + 360) % 360;
    const rarity = pickRarityForIndex(i, safeCount);
    const rConf = CHEST_RARITY_CONFIG[rarity];
    const q = pickQuestionForRarity(rarity, questions, settings, i);
    const baseGold = Math.round((rConf.minGold + rConf.maxGold) / 2);

    const id = `chest-${i + 1}`;
    map.set(id, {
      id,
      label: ringCycle === 0 ? preset.label : `${preset.label} #${ringCycle + 1}`,
      rarity,
      difficulty: q.difficulty,
      rewardGold: baseGold,
      xpReward: rConf.xpReward,
      gemReward: rConf.gemReward,
      x,
      y,
      azimuthDeg,
      elevationDeg: preset.elevationDeg,
      distanceMeters: Number((preset.distanceMeters + (i % 3) * 0.3).toFixed(1)),
      visible: true,
      maxAttempts: Math.max(1, settings.maxAttemptsDefault || 2),
      multiTeamCollectible: Boolean(settings.multiTeamDefault),
      questionId: q.id,
      publicQuestion: stripAnswerFromQuestion(q),
      collectedByPlayerIds: [],
      collectedByTeamIds: [],
      status: 'available',
    });
  }

  return map;
}

function addActivity(
  room: AuthoritativeTreasureRoom,
  item: Omit<TreasureActivityItem, 'id' | 'timestamp'>
) {
  const act: TreasureActivityItem = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    ...item,
  };
  room.activities.unshift(act);
  if (room.activities.length > 45) {
    room.activities.length = 45;
  }
}

function computeRemainingSec(room: AuthoritativeTreasureRoom, now = Date.now()): number {
  if (room.status === 'LOBBY') return room.settings.durationSec;
  if (room.status === 'ENDED') return 0;
  if (!room.startedAt) return room.settings.durationSec;
  const effectiveNow = room.status === 'PAUSED' && room.pausedAt ? room.pausedAt : now;
  const elapsedMs = Math.max(0, effectiveNow - room.startedAt - room.accumulatedPauseMs);
  return Math.max(0, Math.ceil(room.settings.durationSec - elapsedMs / 1000));
}

function computeTeamsSummary(room: AuthoritativeTreasureRoom): TreasureTeamSummary[] {
  const activeDefs = DEFAULT_TREASURE_TEAMS.slice(0, Math.max(2, Math.min(4, room.settings.teamCount || 4)));
  const summaries: TreasureTeamSummary[] = activeDefs.map((def) => ({
    id: def.id,
    name: def.name,
    colorHex: def.colorHex,
    emblem: def.emblem,
    totalGold: room.teamBonusGold.get(def.id) || 0,
    totalGems: 0,
    totalTreasures: 0,
    correctAnswers: 0,
    incorrectAnswers: 0,
    memberCount: 0,
    inventoryRarities: [],
  }));

  const byId = new Map(summaries.map((t) => [t.id, t]));
  room.players.forEach((p) => {
    const team = byId.get(p.teamId) || summaries[0];
    if (!team) return;
    team.totalGold += p.gold;
    team.totalGems += p.gems;
    team.totalTreasures += p.treasuresCollected;
    team.correctAnswers += p.correctAnswers;
    team.incorrectAnswers += p.incorrectAnswers;
    team.memberCount += 1;
    p.discoveredRarities.forEach((r) => {
      if (!team.inventoryRarities.includes(r)) {
        team.inventoryRarities.push(r);
      }
    });
  });

  return summaries.sort((a, b) => b.totalGold - a.totalGold);
}

function buildAndArchiveReport(room: AuthoritativeTreasureRoom): TreasureSessionReport {
  const teams = computeTeamsSummary(room);
  const winningTeam = teams[0] || {
    name: 'GOLDEN PHOENIX',
    colorHex: '#F59E0B',
  };

  const playersList = Array.from(room.players.values()).sort((a, b) => b.gold - a.gold);
  const bestExplorer = playersList[0];

  const mostAccurateTeam =
    [...teams].sort((a, b) => {
      const aTot = a.correctAnswers + a.incorrectAnswers;
      const bTot = b.correctAnswers + b.incorrectAnswers;
      const aPct = aTot > 0 ? a.correctAnswers / aTot : 0;
      const bPct = bTot > 0 ? b.correctAnswers / bTot : 0;
      return bPct - aPct || b.correctAnswers - a.correctAnswers;
    })[0] || winningTeam;

  const mostTreasuresTeam =
    [...teams].sort((a, b) => b.totalTreasures - a.totalTreasures)[0] || winningTeam;

  const totalGoldCollected = teams.reduce((acc, t) => acc + t.totalGold, 0);
  const totalTreasuresDiscovered = teams.reduce((acc, t) => acc + t.totalTreasures, 0);
  const totalCorrectAnswers = teams.reduce((acc, t) => acc + t.correctAnswers, 0);
  const totalIncorrectAnswers = teams.reduce((acc, t) => acc + t.incorrectAnswers, 0);

  const endedAt = room.endedAt || Date.now();
  const durationPlayedSec = room.startedAt
    ? Math.max(1, Math.round((endedAt - room.startedAt - room.accumulatedPauseMs) / 1000))
    : 0;

  const teamNameById = new Map(DEFAULT_TREASURE_TEAMS.map((t) => [t.id, t.name]));

  const report: TreasureSessionReport = {
    sessionId: `tg-${room.roomCode}-${room.createdAt}`,
    roomCode: room.roomCode,
    sessionName: room.settings.sessionName,
    mode: room.settings.mode,
    completedAt: endedAt,
    durationPlayedSec,
    winningTeamName: winningTeam.name,
    winningTeamColor: winningTeam.colorHex,
    totalGoldCollected,
    totalTreasuresDiscovered,
    totalCorrectAnswers,
    totalIncorrectAnswers,
    bossDefeated: room.bossDefeated,
    bestExplorerName: bestExplorer ? bestExplorer.displayName : 'No Explorers',
    bestExplorerGold: bestExplorer ? bestExplorer.gold : 0,
    mostAccurateTeamName: mostAccurateTeam.name,
    mostTreasuresTeamName: mostTreasuresTeam.name,
    teams,
    players: playersList.map((p) => {
      const total = p.correctAnswers + p.incorrectAnswers;
      return {
        id: p.id,
        displayName: p.displayName,
        teamName: teamNameById.get(p.teamId) || p.teamId,
        gold: p.gold,
        gems: p.gems,
        xp: p.xp,
        treasuresCollected: p.treasuresCollected,
        correctAnswers: p.correctAnswers,
        incorrectAnswers: p.incorrectAnswers,
        accuracyPct: total > 0 ? Math.round((p.correctAnswers / total) * 100) : 100,
        badges: p.badges,
      };
    }),
    settingsSnapshot: room.settings,
  };

  if (!room.reportArchived) {
    room.reportArchived = true;
    saveHistoryReport(report);
  }

  return report;
}

const BOT_EXPLORER_NAMES = [
  'Captain Hammy',
  'Scout Nibbles',
  'Pip Radar',
  'Gold Whiskers',
  'Biscuit Bolt',
  'Peanut Compass',
  'Clover Gem',
  'Mochi Finder',
];

function rollAndApplyTreasureBoxSurprise(
  room: AuthoritativeTreasureRoom,
  holder: TreasurePlayerState,
  now: number
): TreasureBoxSurprise {
  const pool: TreasureBoxSurpriseType[] = ['plus_1000', 'plus_500', 'x2', 'x3', 'swap'];
  const picked = pool[Math.floor(Math.random() * pool.length)];
  const oldGold = holder.gold;

  if (picked === 'plus_1000') {
    holder.gold += 1000;
    return {
      type: 'plus_1000',
      label: '+1,000 Coins',
      coinsDelta: 1000,
      newTotalGold: holder.gold,
    };
  }
  if (picked === 'plus_500') {
    holder.gold += 500;
    return {
      type: 'plus_500',
      label: '+500 Coins',
      coinsDelta: 500,
      newTotalGold: holder.gold,
    };
  }
  if (picked === 'x2') {
    const delta = oldGold > 0 ? oldGold : 200;
    holder.gold = oldGold > 0 ? oldGold * 2 : 200;
    return {
      type: 'x2',
      label: '×2 Coins',
      coinsDelta: delta,
      newTotalGold: holder.gold,
    };
  }
  if (picked === 'x3') {
    const delta = oldGold > 0 ? oldGold * 2 : 300;
    holder.gold = oldGold > 0 ? oldGold * 3 : 300;
    return {
      type: 'x3',
      label: '×3 Coins',
      coinsDelta: delta,
      newTotalGold: holder.gold,
    };
  }

  // SWAP: swap coins with the highest-gold rival; if already #1 or solo, grant +750 Coins bonus
  const rivals = Array.from(room.players.values())
    .filter((p) => p.id !== holder.id && p.gold > oldGold)
    .sort((a, b) => b.gold - a.gold);

  if (rivals.length > 0) {
    const target = rivals[0];
    const targetGold = target.gold;
    holder.gold = targetGold;
    target.gold = oldGold;
    target.lastSeenAt = now;
    return {
      type: 'swap',
      label: `Swapped with ${target.displayName}!`,
      coinsDelta: targetGold - oldGold,
      newTotalGold: holder.gold,
      swappedWithPlayerName: target.displayName,
      swappedWithPlayerId: target.id,
    };
  }

  holder.gold += 750;
  return {
    type: 'swap',
    label: 'Swap Bonus · +750',
    coinsDelta: 750,
    newTotalGold: holder.gold,
  };
}

function spawnSharedGiftPresentInternal(
  room: AuthoritativeTreasureRoom,
  now = Date.now(),
  preferredYawDeg?: number,
  preferredPitchDeg?: number
): SharedGiftPresent {
  const spawnAsTreasureBox = Boolean(room.nextGiftIsTreasureBox);
  let toyId = TREASURE_BOX_TOY_ID;
  let coinValue = 0;
  let requiredWraps = 1;

  if (spawnAsTreasureBox) {
    room.nextGiftIsTreasureBox = false;
  } else {
    const totalWeight = GIFT_TOY_CATALOG.reduce((sum, t) => sum + t.spawnWeight, 0);
    let r = Math.random() * totalWeight;
    let picked = GIFT_TOY_CATALOG[0];
    for (const item of GIFT_TOY_CATALOG) {
      r -= item.spawnWeight;
      if (r <= 0) {
        picked = item;
        break;
      }
    }
    toyId = picked.id;
    coinValue =
      picked.minCoins + Math.floor(Math.random() * (picked.maxCoins - picked.minCoins + 1));
    requiredWraps = picked.requiresExpensiveWrap ? 2 : 1;
  }

  const baseYaw =
    typeof preferredYawDeg === 'number' && Number.isFinite(preferredYawDeg)
      ? preferredYawDeg
      : room.lastGiftCompassYaw;
  const basePitch =
    typeof preferredPitchDeg === 'number' && Number.isFinite(preferredPitchDeg)
      ? preferredPitchDeg
      : room.lastGiftCompassPitch;

  const yawJitter = (Math.random() - 0.5) * 16;
  const pitchJitter = (Math.random() - 0.5) * 6;
  const anchorYawDeg = (baseYaw + yawJitter + 360) % 360;
  const anchorPitchDeg = Math.max(35, Math.min(125, basePitch + pitchJitter));

  const fresh: SharedGiftPresent = {
    id: `gift-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    toyId,
    coinValue,
    ...(spawnAsTreasureBox ? { isTreasureBox: true } : {}),
    anchorYawDeg,
    anchorPitchDeg,
    spawnedAt: now,
    expiresAt: now + GIFT_MAX_CATCH_WINDOW_MS,
    status: 'active',
    wrapHits: 0,
    requiredWraps,
  };
  room.sharedGiftPresent = fresh;
  room.nextGiftSpawnAt = 0;
  room.updatedAt = now;
  persistActiveRoomsSoon();
  return fresh;
}

function finalizeWrappedGiftPresent(room: AuthoritativeTreasureRoom, now: number): boolean {
  const present = room.sharedGiftPresent;
  if (!present || present.status !== 'wrapping') return false;
  if (now < (present.wrappingUntil || 0)) return false;

  const holderId = present.wrappingByPlayerId || '';
  const holder = room.players.get(holderId);
  const toyDef = resolveGiftToyDef(present.toyId, present.isTreasureBox);
  const wrapDef =
    GIFT_WRAP_DEFS.find((w) => w.id === present.wrappingWithWrapId) || GIFT_WRAP_DEFS[2];

  present.status = 'caught';
  present.caughtByPlayerId = holder?.id || holderId;
  present.caughtByPlayerName = holder?.displayName || present.wrappingByPlayerName || 'Explorer';
  present.caughtWithWrapId = wrapDef.id;
  present.caughtAt = now;

  if (present.isTreasureBox) {
    if (holder) {
      const surprise = rollAndApplyTreasureBoxSurprise(room, holder, now);
      present.treasureBoxSurprise = surprise;
      holder.xp += 120;
      holder.gems += 12;
      holder.lastSeenAt = now;

      if (!holder.discoveredRarities.includes('legendary')) {
        holder.discoveredRarities.push('legendary');
      }
      if (!holder.badges.includes('legendary-explorer')) {
        holder.badges.push('legendary-explorer');
      }

      addActivity(room, {
        kind: 'correct',
        message: `${holder.displayName} opened a Treasure Box: ${surprise.label}!`,
        teamId: holder.teamId,
        playerName: holder.displayName,
        goldDelta: surprise.coinsDelta,
        rarity: 'legendary',
      });
    }

    room.updatedAt = now;
    persistActiveRoomsSoon();
    return true;
  }

  const goldRushMult =
    room.activeEvent && room.activeEvent.type === 'GOLD_RUSH' ? 2 : 1;
  const totalCoinsEarned = Math.round(
    present.coinValue * (room.settings.goldMultiplier || 1) * goldRushMult
  );

  if (holder) {
    holder.gold += totalCoinsEarned;
    holder.treasuresCollected += 1;
    holder.xp += Math.max(20, Math.round(totalCoinsEarned * 0.35));
    holder.gems += toyDef.rarity === 'legendary' ? 10 : toyDef.rarity === 'epic' ? 5 : 2;
    holder.lastSeenAt = now;

    const mappedRarity: TreasureChestRarity =
      toyDef.rarity === 'legendary'
        ? 'legendary'
        : toyDef.rarity === 'epic'
        ? 'diamond'
        : toyDef.rarity === 'rare'
        ? 'golden'
        : 'wooden';
    if (!holder.discoveredRarities.includes(mappedRarity)) {
      holder.discoveredRarities.push(mappedRarity);
    }
    if (holder.treasuresCollected >= 1 && !holder.badges.includes('first-discovery')) {
      holder.badges.push('first-discovery');
    }
    if (holder.treasuresCollected >= 4 && !holder.badges.includes('treasure-hunter')) {
      holder.badges.push('treasure-hunter');
    }
    if (
      (toyDef.rarity === 'epic' || toyDef.rarity === 'legendary') &&
      !holder.badges.includes('legendary-explorer')
    ) {
      holder.badges.push('legendary-explorer');
    }

    const stealPrefix = present.stolenFromPlayerName
      ? `${holder.displayName} STOLE a ${toyDef.rarityLabel} ${toyDef.name} from ${present.stolenFromPlayerName} (+${totalCoinsEarned} Coins)!`
      : `${holder.displayName} wrapped a ${toyDef.rarityLabel} ${toyDef.name} with ${wrapDef.name} (+${totalCoinsEarned} Coins)!`;

    addActivity(room, {
      kind: 'correct',
      message: stealPrefix,
      teamId: holder.teamId,
      playerName: holder.displayName,
      goldDelta: totalCoinsEarned,
      rarity: mappedRarity,
    });
  }

  // Count regular presents collected -> spawn a Treasure Box automatically every 10 presents
  room.giftPresentsCollectedCount = (room.giftPresentsCollectedCount || 0) + 1;
  if (room.giftPresentsCollectedCount % TREASURE_BOX_EVERY_N_PRESENTS === 0) {
    room.nextGiftIsTreasureBox = true;
  }

  room.updatedAt = now;
  persistActiveRoomsSoon();
  return true;
}

function tickRoomLifecycle(room: AuthoritativeTreasureRoom, now = Date.now()): boolean {
  let changed = false;

  if (room.activeEvent && now >= room.activeEvent.expiresAt) {
    room.activeEvent = null;
    changed = true;
  }

  // Prune old synced throw animations (> 6s old)
  if (room.recentGiftThrows && room.recentGiftThrows.length > 0) {
    const before = room.recentGiftThrows.length;
    room.recentGiftThrows = room.recentGiftThrows.filter((ev) => now - ev.createdAt <= 6000);
    if (room.recentGiftThrows.length !== before) {
      changed = true;
    }
  }

  if (room.status === 'ACTIVE') {
    const rem = computeRemainingSec(room, now);
    if (rem <= 0) {
      room.status = 'ENDED';
      room.endedAt = now;
      room.sharedGiftPresent = null;
      addActivity(room, {
        kind: 'event',
        message: 'Time is up! Final treasure vaults are being tallied!',
      });
      buildAndArchiveReport(room);
      persistActiveRoomsSoon();
      return true;
    }

    // Shared Gift Hunt Present Lifecycle (strictly ONE shared present at a time, with contested steal window)
    if (room.settings.huntMode === 'gift-hunt') {
      if (room.sharedGiftPresent) {
        if (room.sharedGiftPresent.status === 'wrapping') {
          if (finalizeWrappedGiftPresent(room, now)) {
            changed = true;
          }
        } else if (
          room.sharedGiftPresent.status === 'active' &&
          now >= room.sharedGiftPresent.expiresAt
        ) {
          room.sharedGiftPresent = null;
          room.nextGiftSpawnAt = now + GIFT_AUTO_SPAWN_DELAY_MS;
          changed = true;
        } else if (
          room.sharedGiftPresent.status === 'caught' &&
          now >= (room.sharedGiftPresent.caughtAt || now) + GIFT_POST_CATCH_DISPLAY_MS
        ) {
          room.sharedGiftPresent = null;
          room.nextGiftSpawnAt = now + GIFT_AUTO_SPAWN_DELAY_MS;
          changed = true;
        }
      } else {
        if (!room.nextGiftSpawnAt) {
          room.nextGiftSpawnAt = now + GIFT_FIRST_SPAWN_DELAY_MS;
        } else if (now >= room.nextGiftSpawnAt) {
          spawnSharedGiftPresentInternal(room, now);
          changed = true;
        }
      }
    }

    // Gentle authoritative progress for AI Explorer bots
    room.players.forEach((p) => {
      if (!p.isBot) return;
      const elapsedSinceAction = now - (p.lastSeenAt || room.startedAt || now);
      if (elapsedSinceAction >= 7800) {
        p.lastSeenAt = now;
        const solvedQuestion = Math.random() < 0.78;
        if (solvedQuestion) {
          p.correctAnswers += 1;
          p.streak += 1;
          const nextLock = (p.lockProgress || 0) + 1;
          if (nextLock >= 3) {
            p.lockProgress = 0;
            p.treasuresCollected += 1;
            const goldGain = 120 + Math.floor(Math.random() * 140);
            p.gold += goldGain;
            p.gems += 4;
            p.xp += 45;
            addActivity(room, {
              kind: 'correct',
              message: `${p.displayName} solved 3/3 questions and opened a Treasure Box (+${goldGain} Gold)!`,
              teamId: p.teamId,
              playerName: p.displayName,
              goldDelta: goldGain,
              rarity: 'golden',
            });
          } else {
            p.lockProgress = nextLock;
          }
        } else {
          p.incorrectAnswers += 1;
          p.streak = 0;
        }
        changed = true;
      }
    });

    if (
      room.settings.autoRandomEvents &&
      !room.activeEvent &&
      room.nextAutoEventAt > 0 &&
      now >= room.nextAutoEventAt &&
      rem > 35
    ) {
      const cycle: TreasureSpecialEventType[] = ['GOLD_RUSH', 'MYSTERY_CHEST', 'TEAM_BONUS'];
      const chosen = cycle[Math.floor(Math.random() * cycle.length)];
      triggerSpecialEventInternal(room, chosen);
      room.nextAutoEventAt = now + 75 * 1000;
      changed = true;
    }
  }

  return changed;
}

export function tickAllActiveTreasureRooms(): string[] {
  const changedCodes: string[] = [];
  const now = Date.now();
  rooms.forEach((room, code) => {
    if (room.hostClosed || room.status !== 'ACTIVE') return;
    if (tickRoomLifecycle(room, now)) {
      changedCodes.push(code);
    }
  });
  return changedCodes;
}

export function isTreasureRoomActive(rawCode: string): boolean {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) return false;
  if (Date.now() - room.updatedAt > ROOM_TTL_MS) {
    rooms.delete(code);
    return false;
  }
  return true;
}

export function serializeTreasureRoom(
  rawCode: string,
  includeHostQuestions = false
): {
  exists: boolean;
  state?: TreasureRoomPublicState;
  questions?: TreasureQuestion[];
  report?: TreasureSessionReport;
} {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) return { exists: false };

  const now = Date.now();
  tickRoomLifecycle(room, now);

  const activeQuestionPool =
    room.questions.length > 0 ? room.questions : STARTER_TREASURE_QUESTIONS;

  const state: TreasureRoomPublicState = {
    roomCode: room.roomCode,
    hostId: room.hostId,
    status: room.status,
    createdAt: room.createdAt,
    startedAt: room.startedAt,
    pausedAt: room.pausedAt,
    accumulatedPauseMs: room.accumulatedPauseMs,
    endedAt: room.endedAt,
    remainingSec: computeRemainingSec(room, now),
    settings: room.settings,
    teams: computeTeamsSummary(room),
    players: Array.from(room.players.values()).sort((a, b) => b.gold - a.gold),
    treasures: Array.from(room.treasures.values()),
    publicQuestions: activeQuestionPool.map(stripAnswerFromQuestion),
    activities: room.activities,
    bossHp: room.bossHp,
    bossMaxHp: room.bossMaxHp,
    bossDefeated: room.bossDefeated,
    activeEvent: room.activeEvent,
    sharedGiftPresent: room.sharedGiftPresent || null,
    recentGiftThrows: room.recentGiftThrows || [],
  };

  return {
    exists: true,
    state,
    ...(includeHostQuestions ? { questions: room.questions } : {}),
    ...(room.status === 'ENDED' ? { report: buildAndArchiveReport(room) } : {}),
  };
}

export function createOrUpdateTreasureRoom(
  rawCode: string,
  payload: {
    hostId?: string;
    settings?: Partial<TreasureSessionSettings>;
    questions?: TreasureQuestion[];
    treasures?: TreasureNode[];
    regenerateTreasures?: boolean;
    closeRoom?: boolean;
  }
) {
  const code = normalizeTreasureCode(rawCode);
  if (!code) return { exists: false };

  if (payload.closeRoom) {
    const existing = rooms.get(code);
    if (existing) existing.hostClosed = true;
    rooms.delete(code);
    persistActiveRoomsSoon();
    return { exists: false };
  }

  let room = rooms.get(code);
  const now = Date.now();

  if (!room) {
    const mergedSettings: TreasureSessionSettings = {
      ...DEFAULT_TREASURE_SETTINGS,
      ...(payload.settings || {}),
      rarityMapping: {
        ...DEFAULT_TREASURE_SETTINGS.rarityMapping,
        ...(payload.settings?.rarityMapping || {}),
      },
    };
    const questions =
      Array.isArray(payload.questions) && payload.questions.length > 0
        ? payload.questions
        : [...STARTER_TREASURE_QUESTIONS];
    const treasures = generateTreasuresForRoom(
      mergedSettings.totalTreasures,
      questions,
      mergedSettings
    );

    room = {
      roomCode: code,
      hostId: String(payload.hostId || 'teacher-host'),
      status: 'LOBBY',
      createdAt: now,
      updatedAt: now,
      hostHeartbeatAt: now,
      startedAt: null,
      pausedAt: null,
      accumulatedPauseMs: 0,
      endedAt: null,
      settings: mergedSettings,
      questions,
      treasures,
      players: new Map(),
      teamBonusGold: new Map(),
      activities: [
        {
          id: `act-init-${now}`,
          timestamp: now,
          kind: 'event',
          message: `Session "${mergedSettings.sessionName}" created. Waiting for explorers to join with PIN ${code}.`,
        },
      ],
      processedAttemptKeys: new Set(),
      playerGrammarCorrect: new Map(),
      playerVocabCorrect: new Map(),
      bossHp: mergedSettings.bossMaxHp,
      bossMaxHp: mergedSettings.bossMaxHp,
      bossDefeated: false,
      activeEvent: null,
      nextAutoEventAt: 0,
      reportArchived: false,
      hostClosed: false,
      sharedGiftPresent: null,
      recentGiftThrows: [],
      nextGiftSpawnAt: 0,
      lastGiftCompassYaw: 180,
      lastGiftCompassPitch: 78,
      giftPresentsCollectedCount: 0,
      nextGiftIsTreasureBox: false,
    };
    rooms.set(code, room);
    persistActiveRoomsSoon();
  } else {
    room.updatedAt = now;
    room.hostHeartbeatAt = now;
    if (payload.hostId) room.hostId = payload.hostId;

    const prevCount = room.settings.totalTreasures;
    const prevOffset = room.settings.roomCalibrationOffsetDeg;

    if (payload.settings) {
      room.settings = {
        ...room.settings,
        ...payload.settings,
        rarityMapping: {
          ...room.settings.rarityMapping,
          ...(payload.settings.rarityMapping || {}),
        },
      };
      if (payload.settings.bossMaxHp && room.status === 'LOBBY') {
        room.bossMaxHp = payload.settings.bossMaxHp;
        room.bossHp = payload.settings.bossMaxHp;
      } else if (payload.settings.bossMaxHp && payload.settings.bossMaxHp !== room.bossMaxHp) {
        const ratio = room.bossMaxHp > 0 ? room.bossHp / room.bossMaxHp : 1;
        room.bossMaxHp = payload.settings.bossMaxHp;
        room.bossHp = Math.max(0, Math.round(payload.settings.bossMaxHp * ratio));
      }
    }

    let questionsReplaced = false;
    if (Array.isArray(payload.questions) && payload.questions.length > 0) {
      room.questions = payload.questions;
      questionsReplaced = true;
    }

    if (Array.isArray(payload.treasures)) {
      const nextMap = new Map<string, TreasureNode>();
      payload.treasures.forEach((t, idx) => {
        const q =
          room!.questions.find((item) => item.id === t.questionId) ||
          pickQuestionForRarity(t.rarity, room!.questions, room!.settings, idx);
        const existingNode = room!.treasures.get(t.id);
        nextMap.set(t.id, {
          ...t,
          questionId: q.id,
          publicQuestion: stripAnswerFromQuestion(q),
          collectedByPlayerIds: existingNode?.collectedByPlayerIds || t.collectedByPlayerIds || [],
          collectedByTeamIds: existingNode?.collectedByTeamIds || t.collectedByTeamIds || [],
          status: existingNode?.status || t.status || 'available',
        });
      });
      room.treasures = nextMap;
      room.settings.totalTreasures = nextMap.size;
    } else if (
      payload.regenerateTreasures ||
      (room.status === 'LOBBY' &&
        (questionsReplaced ||
          room.settings.totalTreasures !== prevCount ||
          room.settings.roomCalibrationOffsetDeg !== prevOffset))
    ) {
      room.treasures = generateTreasuresForRoom(
        room.settings.totalTreasures,
        room.questions,
        room.settings
      );
    }
  }

  persistActiveRoomsSoon();
  return serializeTreasureRoom(code, true);
}

function triggerSpecialEventInternal(
  room: AuthoritativeTreasureRoom,
  eventType: TreasureSpecialEventType
) {
  const now = Date.now();
  if (eventType === 'GOLD_RUSH') {
    room.activeEvent = {
      type: 'GOLD_RUSH',
      title: '2X GOLD RUSH!',
      subtitle: 'All treasure gold rewards are doubled for the next 45 seconds!',
      startedAt: now,
      expiresAt: now + 45 * 1000,
    };
    addActivity(room, {
      kind: 'event',
      message: 'GOLD RUSH activated! Double gold on every chest for 45s!',
    });
  } else if (eventType === 'MYSTERY_CHEST') {
    const idx = room.treasures.size;
    const preset = CLASSROOM_LOCATION_PRESETS[(idx + 3) % CLASSROOM_LOCATION_PRESETS.length];
    const q = pickQuestionForRarity('diamond', room.questions, room.settings, idx + 7);
    const chestId = `mystery-${now.toString(36).slice(-4)}`;
    const surpriseGold = 180 + Math.floor(Math.random() * 90);
    room.treasures.set(chestId, {
      id: chestId,
      label: `Mystery Spot · ${preset.label}`,
      rarity: 'diamond',
      difficulty: q.difficulty,
      rewardGold: surpriseGold,
      xpReward: 95,
      gemReward: 9,
      x: Math.max(14, Math.min(86, preset.x + 6)),
      y: Math.max(14, Math.min(86, preset.y - 5)),
      azimuthDeg: (preset.azimuthDeg + 22) % 360,
      elevationDeg: 2,
      distanceMeters: 1.6,
      visible: true,
      maxAttempts: 2,
      multiTeamCollectible: true,
      isMysteryChest: true,
      questionId: q.id,
      publicQuestion: stripAnswerFromQuestion(q),
      collectedByPlayerIds: [],
      collectedByTeamIds: [],
      status: 'available',
    });
    room.activeEvent = {
      type: 'MYSTERY_CHEST',
      title: 'MYSTERY CHEST APPEARED!',
      subtitle: `A glowing Mystery Chest (${surpriseGold} Gold) materialized ${preset.label}!`,
      startedAt: now,
      expiresAt: now + 40 * 1000,
    };
    addActivity(room, {
      kind: 'event',
      message: `A glowing Mystery Chest appeared ${preset.label}!`,
      rarity: 'diamond',
    });
  } else if (eventType === 'TEAM_BONUS') {
    const baseline: Record<string, number> = {};
    computeTeamsSummary(room).forEach((t) => {
      baseline[t.id] = t.correctAnswers;
    });
    room.activeEvent = {
      type: 'TEAM_BONUS',
      title: 'TEAM SPRINT BONUS!',
      subtitle: 'First team to answer 5 questions accurately wins +150 Team Gold!',
      startedAt: now,
      expiresAt: now + 90 * 1000,
      targetAnswersAtStart: baseline,
    };
    addActivity(room, {
      kind: 'event',
      message: 'TEAM BONUS RACE! First team to solve 5 challenges earns +150 Bonus Gold!',
    });
  } else if (eventType === 'TREASURE_STORM') {
    const rarities: TreasureChestRarity[] = ['silver', 'golden', 'diamond', 'legendary'];
    for (let i = 0; i < 4; i++) {
      const idx = room.treasures.size + i;
      const preset = CLASSROOM_LOCATION_PRESETS[(idx * 3 + 1) % CLASSROOM_LOCATION_PRESETS.length];
      const rarity = rarities[i % rarities.length];
      const rConf = CHEST_RARITY_CONFIG[rarity];
      const q = pickQuestionForRarity(rarity, room.questions, room.settings, idx);
      const id = `storm-${now.toString(36).slice(-3)}-${i + 1}`;
      room.treasures.set(id, {
        id,
        label: `Storm Drop · ${preset.label}`,
        rarity,
        difficulty: q.difficulty,
        rewardGold: rConf.maxGold,
        xpReward: rConf.xpReward,
        gemReward: rConf.gemReward,
        x: Math.max(12, Math.min(88, preset.x + (i % 2 === 0 ? 7 : -7))),
        y: Math.max(12, Math.min(88, preset.y + (i < 2 ? 6 : -6))),
        azimuthDeg: (preset.azimuthDeg + i * 78) % 360,
        elevationDeg: (i % 3) * 3 - 3,
        distanceMeters: Number((1.5 + i * 0.4).toFixed(1)),
        visible: true,
        maxAttempts: room.settings.maxAttemptsDefault || 2,
        multiTeamCollectible: room.settings.multiTeamDefault,
        questionId: q.id,
        publicQuestion: stripAnswerFromQuestion(q),
        collectedByPlayerIds: [],
        collectedByTeamIds: [],
        status: 'available',
      });
    }
    room.activeEvent = {
      type: 'TREASURE_STORM',
      title: 'TREASURE STORM!',
      subtitle: '4 extra high-rarity chests just dropped across the classroom!',
      startedAt: now,
      expiresAt: now + 35 * 1000,
    };
    addActivity(room, {
      kind: 'event',
      message: 'TREASURE STORM! 4 bonus treasure chests dropped in the classroom!',
      rarity: 'legendary',
    });
  }
}

export function performHostControl(
  rawCode: string,
  action:
    | 'start'
    | 'pause'
    | 'resume'
    | 'end'
    | 'reset'
    | 'auto-balance-teams'
    | 'shuffle-teams'
    | 'add-bot'
    | 'remove-player'
    | 'trigger-event'
    | 'assign-team',
  extra?: {
    eventType?: TreasureSpecialEventType;
    playerId?: string;
    teamId?: string;
  }
) {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room) return { exists: false };

  const now = Date.now();
  room.updatedAt = now;

  if (action === 'start') {
    room.status = 'ACTIVE';
    room.startedAt = now;
    room.pausedAt = null;
    room.accumulatedPauseMs = 0;
    room.endedAt = null;
    room.reportArchived = false;
    room.nextAutoEventAt = now + 55 * 1000;
    room.sharedGiftPresent = null;
    room.recentGiftThrows = [];
    room.nextGiftSpawnAt =
      room.settings.huntMode === 'gift-hunt' ? now + GIFT_FIRST_SPAWN_DELAY_MS : 0;
    room.giftPresentsCollectedCount = 0;
    room.nextGiftIsTreasureBox = false;
    let botIdx = 0;
    room.players.forEach((p) => {
      if (p.isBot) {
        p.lastSeenAt = now + botIdx * 1800;
        botIdx += 1;
      }
    });
    addActivity(room, {
      kind: 'event',
      message:
        room.settings.huntMode === 'gift-hunt'
          ? 'Gift Hunt started! Scan your surroundings to spot shared presents!'
          : 'Treasure Hunt started! Move and scan your surroundings to find hidden Treasure Boxes!',
    });
  } else if (action === 'pause' && room.status === 'ACTIVE') {
    room.status = 'PAUSED';
    room.pausedAt = now;
    addActivity(room, {
      kind: 'event',
      message: 'Teacher paused the game.',
    });
  } else if (action === 'resume' && room.status === 'PAUSED') {
    if (room.pausedAt) {
      room.accumulatedPauseMs += Math.max(0, now - room.pausedAt);
    }
    room.pausedAt = null;
    room.status = 'ACTIVE';
    addActivity(room, {
      kind: 'event',
      message: 'Treasure Hunt resumed!',
    });
  } else if (action === 'end') {
    if (room.status === 'PAUSED' && room.pausedAt) {
      room.accumulatedPauseMs += Math.max(0, now - room.pausedAt);
      room.pausedAt = null;
    }
    room.status = 'ENDED';
    room.endedAt = now;
    addActivity(room, {
      kind: 'event',
      message: 'Match ended! Final Gold Leaderboard locked!',
    });
    buildAndArchiveReport(room);
  } else if (action === 'reset') {
    room.status = 'LOBBY';
    room.startedAt = null;
    room.pausedAt = null;
    room.accumulatedPauseMs = 0;
    room.endedAt = null;
    room.activeEvent = null;
    room.reportArchived = false;
    room.bossHp = room.settings.bossMaxHp;
    room.bossMaxHp = room.settings.bossMaxHp;
    room.bossDefeated = false;
    room.sharedGiftPresent = null;
    room.recentGiftThrows = [];
    room.nextGiftSpawnAt = 0;
    room.giftPresentsCollectedCount = 0;
    room.nextGiftIsTreasureBox = false;
    room.teamBonusGold.clear();
    room.processedAttemptKeys.clear();
    room.playerGrammarCorrect.clear();
    room.playerVocabCorrect.clear();
    room.players.forEach((p) => {
      p.gold = 0;
      p.gems = 0;
      p.xp = 0;
      p.treasuresCollected = 0;
      p.correctAnswers = 0;
      p.incorrectAnswers = 0;
      p.streak = 0;
      p.lockProgress = 0;
      p.badges = [];
      p.discoveredRarities = [];
      p.attemptsByTreasure = {};
    });
    room.treasures = generateTreasuresForRoom(
      room.settings.totalTreasures,
      room.questions,
      room.settings
    );
  } else if (action === 'add-bot') {
    const activeTeams = DEFAULT_TREASURE_TEAMS.slice(
      0,
      Math.max(2, Math.min(4, room.settings.teamCount || 2))
    );
    const existingNames = new Set(Array.from(room.players.values()).map((p) => p.displayName));
    const baseName =
      BOT_EXPLORER_NAMES.find((n) => !existingNames.has(n)) ||
      `Hammy Bot ${room.players.size + 1}`;
    const counts = new Map<string, number>();
    activeTeams.forEach((t) => counts.set(t.id, 0));
    room.players.forEach((existing) => {
      counts.set(existing.teamId, (counts.get(existing.teamId) || 0) + 1);
    });
    const assignedTeamId = [...activeTeams].sort(
      (a, b) => (counts.get(a.id) || 0) - (counts.get(b.id) || 0)
    )[0].id;
    const botId = `bot-${now.toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    room.players.set(botId, {
      id: botId,
      displayName: baseName,
      avatarId: 'hamster-scanner',
      teamId: assignedTeamId,
      gold: 0,
      gems: 0,
      xp: 0,
      treasuresCollected: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      streak: 0,
      lockProgress: 0,
      badges: [],
      discoveredRarities: [],
      attemptsByTreasure: {},
      connected: true,
      isBot: true,
      joinedAt: now,
      lastSeenAt: now,
    });
    addActivity(room, {
      kind: 'join',
      message: `${baseName} (AI Explorer) entered the arena!`,
      teamId: assignedTeamId,
      playerName: baseName,
    });
  } else if (action === 'remove-player' && extra?.playerId) {
    room.players.delete(extra.playerId);
  } else if (action === 'auto-balance-teams' || action === 'shuffle-teams') {
    const activeTeams = DEFAULT_TREASURE_TEAMS.slice(
      0,
      Math.max(2, Math.min(4, room.settings.teamCount || 2))
    );
    const list = Array.from(room.players.values());
    if (action === 'shuffle-teams') {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    list.forEach((p, idx) => {
      p.teamId = activeTeams[idx % activeTeams.length].id;
    });
    addActivity(room, {
      kind: 'event',
      message: 'Teams shuffled evenly across explorers.',
    });
  } else if (action === 'assign-team' && extra?.playerId && extra?.teamId) {
    const p = room.players.get(extra.playerId);
    if (p) {
      p.teamId = extra.teamId;
      const tDef = DEFAULT_TREASURE_TEAMS.find((t) => t.id === extra.teamId);
      addActivity(room, {
        kind: 'join',
        message: `${p.displayName} joined ${tDef?.name || extra.teamId}.`,
        teamId: extra.teamId,
        playerName: p.displayName,
      });
    }
  } else if (action === 'trigger-event' && extra?.eventType) {
    triggerSpecialEventInternal(room, extra.eventType);
  }

  persistActiveRoomsSoon();
  return serializeTreasureRoom(code, true);
}

export function joinOrUpdateTreasurePlayer(
  rawCode: string,
  payload: {
    playerId?: string;
    displayName?: string;
    avatarId?: string;
    preferredTeamId?: string;
    connected?: boolean;
  }
) {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) {
    return { exists: false, error: 'Room PIN not found. Check the 6-character code on your teacher’s screen.' };
  }

  const playerId = String(payload.playerId || '').trim();
  if (!playerId) {
    return { exists: false, error: 'Missing explorer identifier.' };
  }

  const now = Date.now();
  room.updatedAt = now;

  const activeTeams = DEFAULT_TREASURE_TEAMS.slice(
    0,
    Math.max(2, Math.min(4, room.settings.teamCount || 4))
  );

  let player = room.players.get(playerId);
  if (!player) {
    let assignedTeamId = activeTeams[0].id;
    if (
      payload.preferredTeamId &&
      activeTeams.some((t) => t.id === payload.preferredTeamId)
    ) {
      assignedTeamId = payload.preferredTeamId;
    } else {
      const counts = new Map<string, number>();
      activeTeams.forEach((t) => counts.set(t.id, 0));
      room.players.forEach((existing) => {
        counts.set(existing.teamId, (counts.get(existing.teamId) || 0) + 1);
      });
      assignedTeamId = [...activeTeams].sort(
        (a, b) => (counts.get(a.id) || 0) - (counts.get(b.id) || 0)
      )[0].id;
    }

    const cleanName = String(payload.displayName || 'Explorer')
      .trim()
      .slice(0, 22) || 'Explorer';

    player = {
      id: playerId,
      displayName: cleanName,
      avatarId: String(payload.avatarId || 'captain-leo'),
      teamId: assignedTeamId,
      gold: 0,
      gems: 0,
      xp: 0,
      treasuresCollected: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      streak: 0,
      badges: [],
      discoveredRarities: [],
      attemptsByTreasure: {},
      connected: payload.connected !== false,
      joinedAt: now,
      lastSeenAt: now,
    };
    room.players.set(playerId, player);

    const tDef = activeTeams.find((t) => t.id === assignedTeamId);
    addActivity(room, {
      kind: 'join',
      message: `${cleanName} joined ${tDef?.name || 'the expedition'}!`,
      teamId: assignedTeamId,
      playerName: cleanName,
    });
  } else {
    player.lastSeenAt = now;
    player.connected = payload.connected !== false;
    if (payload.displayName && payload.displayName.trim()) {
      player.displayName = payload.displayName.trim().slice(0, 22);
    }
    if (payload.avatarId) {
      player.avatarId = payload.avatarId;
    }
    if (
      room.status === 'LOBBY' &&
      payload.preferredTeamId &&
      activeTeams.some((t) => t.id === payload.preferredTeamId)
    ) {
      player.teamId = payload.preferredTeamId;
    }
  }

  persistActiveRoomsSoon();
  persistActiveRoomsSoon();
  return {
    exists: true,
    player,
    ...serializeTreasureRoom(code, false),
  };
}

function normalizeAnswerText(val: string): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:'"`]+$/g, '')
    .replace(/\s+/g, ' ');
}

function stripEmbeddedMediaForCompare(val: string): string {
  const s = String(val || '').trim();
  if (!s.includes('|||')) return s;
  const [textPart, mediaPart] = s.split('|||');
  return textPart && textPart.trim() ? textPart.trim() : (mediaPart || '').trim();
}

function evaluateTreasureQuestionAnswer(q: TreasureQuestion, rawSubmitted: string): boolean {
  if (q.type === 'vocab-match' && Array.isArray(q.pairs) && q.pairs.length > 0) {
    const expectedSet = new Set(
      q.pairs.map((p) => `${normalizeAnswerText(p.term)}:${normalizeAnswerText(p.definition)}`)
    );
    const givenParts = String(rawSubmitted || '')
      .split('|')
      .map((part) => {
        const idx = part.indexOf(':');
        if (idx < 0) return '';
        return `${normalizeAnswerText(part.slice(0, idx))}:${normalizeAnswerText(part.slice(idx + 1))}`;
      })
      .filter(Boolean);
    if (givenParts.length !== expectedSet.size) return false;
    return givenParts.every((pair) => expectedSet.has(pair));
  }

  const normalizedSubmitted = normalizeAnswerText(rawSubmitted);
  const plainSubmitted = normalizeAnswerText(stripEmbeddedMediaForCompare(rawSubmitted));
  if (!normalizedSubmitted && !plainSubmitted) return false;

  const candidates = [q.correctAnswer, ...(q.acceptedAnswers || [])];
  return candidates.some((cand) => {
    const normCand = normalizeAnswerText(cand);
    const plainCand = normalizeAnswerText(stripEmbeddedMediaForCompare(cand));
    return (
      (normCand && normCand === normalizedSubmitted) ||
      (plainCand && plainCand === plainSubmitted)
    );
  });
}

export function submitTreasureAnswerAuthoritative(
  rawCode: string,
  payload: {
    playerId?: string;
    treasureId?: string;
    questionId?: string;
    answer?: string;
    elapsedMs?: number;
    attemptKey?: string;
  }
): SubmitAnswerServerResult {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) {
    return { ok: false, error: 'Session is no longer active.' };
  }

  const now = Date.now();
  tickRoomLifecycle(room, now);

  if (room.status === 'PAUSED') {
    return { ok: false, error: 'Game is currently paused by your teacher.' };
  }
  if (room.status === 'ENDED') {
    return { ok: false, error: 'This treasure hunt has already finished.' };
  }
  if (room.status === 'LOBBY') {
    return { ok: false, error: 'Waiting for your teacher to press Start.' };
  }

  const playerId = String(payload.playerId || '').trim();
  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, error: 'Explorer profile not found in this session.' };
  }

  if (payload.attemptKey && room.processedAttemptKeys.has(payload.attemptKey)) {
    const snap = serializeTreasureRoom(code, false);
    return {
      ok: true,
      correct: true,
      lockProgress: player.lockProgress || 0,
      chestUnlocked: false,
      goldEarned: 0,
      gemsEarned: 0,
      xpEarned: 0,
      state: snap.state,
    };
  }
  if (payload.attemptKey) {
    room.processedAttemptKeys.add(payload.attemptKey);
  }

  // =========================================================================
  // NEW 3-CORRECT-QUESTIONS RANDOM AR TREASURE BOX UNLOCK FLOW
  // =========================================================================
  const requestedQuestionId = String(payload.questionId || '').trim();
  if (requestedQuestionId) {
    const activePool =
      room.questions.length > 0 ? room.questions : STARTER_TREASURE_QUESTIONS;
    const question =
      activePool.find((q) => q.id === requestedQuestionId) || activePool[0];

    player.lastSeenAt = now;
    room.updatedAt = now;

    const isCorrect = evaluateTreasureQuestionAnswer(question, String(payload.answer || ''));
    if (!isCorrect) {
      player.incorrectAnswers += 1;
      player.streak = 0;
      const snap = serializeTreasureRoom(code, false);
      return {
        ok: true,
        correct: false,
        chestUnlocked: false,
        lockProgress: player.lockProgress || 0,
        correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
        explanation: question.explanation,
        state: snap.state,
      };
    }

    // Correct answer -> advance 3-keyhole chest lock (1/3 -> 2/3 -> 3/3)!
    player.correctAnswers += 1;
    player.streak += 1;
    const nextLock = (player.lockProgress || 0) + 1;

    if (nextLock < 3) {
      player.lockProgress = nextLock;
      const snap = serializeTreasureRoom(code, false);
      return {
        ok: true,
        correct: true,
        chestUnlocked: false,
        lockProgress: nextLock,
        goldEarned: 0,
        gemsEarned: 0,
        xpEarned: 15,
        state: snap.state,
      };
    }

    // 3rd Correct Question! Unlock the Treasure Box & award overflowing Gold!
    player.lockProgress = 0;
    player.treasuresCollected += 1;

    const randomChestGold = 120 + Math.floor(Math.random() * 161); // 120 - 280 Gold
    const streakBonus = Math.min(60, Math.max(0, (player.streak - 3) * 10));
    const goldRushMult =
      room.activeEvent && room.activeEvent.type === 'GOLD_RUSH' ? 2 : 1;
    const totalGoldEarned = Math.round(
      (randomChestGold + streakBonus) * (room.settings.goldMultiplier || 1) * goldRushMult
    );
    const gemsEarned = 5 + Math.floor(Math.random() * 6);
    const xpEarned = 60;

    player.gold += totalGoldEarned;
    player.gems += gemsEarned;
    player.xp += xpEarned;

    const rarities: TreasureChestRarity[] = ['golden', 'diamond', 'legendary'];
    const unlockedRarity =
      totalGoldEarned >= 240 ? rarities[2] : totalGoldEarned >= 185 ? rarities[1] : rarities[0];
    if (!player.discoveredRarities.includes(unlockedRarity)) {
      player.discoveredRarities.push(unlockedRarity);
    }

    const newBadges: string[] = [];
    const grantBadge = (badgeId: string) => {
      if (!player.badges.includes(badgeId)) {
        player.badges.push(badgeId);
        newBadges.push(badgeId);
      }
    };
    if (player.treasuresCollected >= 1) grantBadge('first-discovery');
    if (player.treasuresCollected >= 4) grantBadge('treasure-hunter');
    if (unlockedRarity === 'diamond' || unlockedRarity === 'legendary') {
      grantBadge('legendary-explorer');
    }
    if (player.gold >= 150) grantBadge('team-player');

    addActivity(room, {
      kind: 'correct',
      message: `${player.displayName} answered 3/3 right and opened a Treasure Box (+${totalGoldEarned} Gold)!`,
      teamId: player.teamId,
      playerName: player.displayName,
      goldDelta: totalGoldEarned,
      rarity: unlockedRarity,
    });

    const snap = serializeTreasureRoom(code, false);
    return {
      ok: true,
      correct: true,
      chestUnlocked: true,
      lockProgress: 3,
      goldEarned: totalGoldEarned,
      gemsEarned,
      xpEarned,
      newBadges,
      correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
      explanation: question.explanation,
      state: snap.state,
    };
  }

  // Legacy single-node fallback if treasureId is used
  const treasureId = String(payload.treasureId || '').trim();
  const treasure = room.treasures.get(treasureId);
  if (!treasure || !treasure.visible) {
    return { ok: false, error: 'Treasure chest not available.' };
  }

  // Anti-duplicate chest collection check
  if (treasure.collectedByPlayerIds.includes(player.id)) {
    return { ok: false, error: 'You have already collected this treasure chest!' };
  }
  if (!treasure.multiTeamCollectible && treasure.status === 'collected') {
    return {
      ok: false,
      error: `Claimed moments ago by ${treasure.lastCollectedByName || 'another explorer'}!`,
    };
  }
  if (treasure.multiTeamCollectible && treasure.collectedByTeamIds.includes(player.teamId)) {
    return { ok: false, error: 'Your team has already unlocked this treasure chest!' };
  }

  const prevAttempts = player.attemptsByTreasure[treasure.id] || 0;
  if (prevAttempts >= treasure.maxAttempts) {
    return { ok: false, error: 'Maximum attempts reached on this chest.' };
  }

  const question =
    room.questions.find((q) => q.id === treasure.questionId) || STARTER_TREASURE_QUESTIONS[0];

  player.attemptsByTreasure[treasure.id] = prevAttempts + 1;
  player.lastSeenAt = now;
  room.updatedAt = now;

  const isCorrect = evaluateTreasureQuestionAnswer(question, String(payload.answer || ''));

  if (!isCorrect) {
    player.incorrectAnswers += 1;
    player.streak = 0;

    let locked = false;
    if (room.settings.wrongAnswerPolicy === 'consume') {
      player.attemptsByTreasure[treasure.id] = treasure.maxAttempts;
      locked = true;
    } else if (player.attemptsByTreasure[treasure.id] >= treasure.maxAttempts) {
      locked = true;
    }

    const attemptsRemaining = Math.max(
      0,
      treasure.maxAttempts - player.attemptsByTreasure[treasure.id]
    );

    const snap = serializeTreasureRoom(code, false);
    return {
      ok: true,
      correct: false,
      attemptsRemaining,
      chestLockedForPlayer: locked,
      ...(locked
        ? {
            correctAnswer: question.correctAnswer,
            explanation: question.explanation,
          }
        : {}),
      state: snap.state,
    };
  }

  // Correct answer! Calculate authoritative rewards
  player.correctAnswers += 1;
  player.treasuresCollected += 1;
  player.streak += 1;

  let baseGold = Math.max(15, treasure.rewardGold || question.rewardGold || 40);
  if (room.settings.wrongAnswerPolicy === 'reduce' && prevAttempts > 0) {
    baseGold = Math.max(10, Math.round(baseGold * 0.65));
  }

  const firstAttemptBonus = prevAttempts === 0 ? 10 : 0;
  const goldRushMult =
    room.activeEvent && room.activeEvent.type === 'GOLD_RUSH' ? 2 : 1;
  const totalGoldEarned = Math.round(
    (baseGold + firstAttemptBonus) * (room.settings.goldMultiplier || 1) * goldRushMult
  );
  const gemsEarned = treasure.gemReward;
  const xpEarned = treasure.xpReward + (prevAttempts === 0 ? 8 : 0);

  player.gold += totalGoldEarned;
  player.gems += gemsEarned;
  player.xp += xpEarned;

  if (!player.discoveredRarities.includes(treasure.rarity)) {
    player.discoveredRarities.push(treasure.rarity);
  }

  treasure.collectedByPlayerIds.push(player.id);
  if (!treasure.collectedByTeamIds.includes(player.teamId)) {
    treasure.collectedByTeamIds.push(player.teamId);
  }
  treasure.lastCollectedByName = player.displayName;
  treasure.lastCollectedAt = now;

  const activeTeamCount = Math.max(2, Math.min(4, room.settings.teamCount || 4));
  if (!treasure.multiTeamCollectible || treasure.collectedByTeamIds.length >= activeTeamCount) {
    treasure.status = 'collected';
  }

  // Track category counters & unlock badges
  const newBadges: string[] = [];
  const grantBadge = (badgeId: string) => {
    if (!player.badges.includes(badgeId)) {
      player.badges.push(badgeId);
      newBadges.push(badgeId);
    }
  };

  if (player.treasuresCollected >= 1) grantBadge('first-discovery');
  if (player.treasuresCollected >= 4) grantBadge('treasure-hunter');
  if (treasure.rarity === 'diamond' || treasure.rarity === 'legendary') {
    grantBadge('legendary-explorer');
  }
  if (typeof payload.elapsedMs === 'number' && payload.elapsedMs > 300 && payload.elapsedMs <= 8000) {
    grantBadge('speed-solver');
  }
  if (player.gold >= 150) {
    grantBadge('team-player');
  }

  if (question.category === 'Grammar' || question.type === 'grammar-fix') {
    const c = (room.playerGrammarCorrect.get(player.id) || 0) + 1;
    room.playerGrammarCorrect.set(player.id, c);
    if (c >= 2) grantBadge('grammar-master');
  }
  if (question.category === 'Vocabulary' || question.type === 'vocab-match') {
    const c = (room.playerVocabCorrect.get(player.id) || 0) + 1;
    room.playerVocabCorrect.set(player.id, c);
    if (c >= 2) grantBadge('vocabulary-champion');
  }

  const rConf = CHEST_RARITY_CONFIG[treasure.rarity];
  addActivity(room, {
    kind: 'correct',
    message: `${player.displayName} unlocked a ${rConf.label} (${treasure.label}) for +${totalGoldEarned} Gold!`,
    teamId: player.teamId,
    playerName: player.displayName,
    goldDelta: totalGoldEarned,
    rarity: treasure.rarity,
  });

  // Mode C: Boss Challenge damage & Boss Defeat bonus
  let bossDamageDealt = 0;
  if (room.settings.mode === 'boss-challenge' && !room.bossDefeated) {
    bossDamageDealt = rConf.bossDamage + (prevAttempts === 0 ? 15 : 0);
    room.bossHp = Math.max(0, room.bossHp - bossDamageDealt);

    addActivity(room, {
      kind: 'boss',
      message: `${player.displayName} struck the Treasure Guardian for ${bossDamageDealt} DMG!`,
      teamId: player.teamId,
      playerName: player.displayName,
    });

    if (room.bossHp <= 0) {
      room.bossDefeated = true;
      room.players.forEach((member) => {
        if (member.correctAnswers > 0) {
          member.gold += 120;
          member.gems += 5;
        }
      });
      addActivity(room, {
        kind: 'milestone',
        message: 'THE TREASURE GUARDIAN IS DEFEATED! Every contributing explorer earned +120 Boss Slayer Gold!',
        goldDelta: 120,
      });
    }
  }

  // Team Sprint Bonus check
  if (
    room.activeEvent &&
    room.activeEvent.type === 'TEAM_BONUS' &&
    !room.activeEvent.bonusClaimedByTeamId
  ) {
    const startCount = room.activeEvent.targetAnswersAtStart?.[player.teamId] || 0;
    const currentTeam = computeTeamsSummary(room).find((t) => t.id === player.teamId);
    if (currentTeam && currentTeam.correctAnswers - startCount >= 5) {
      room.activeEvent.bonusClaimedByTeamId = player.teamId;
      room.teamBonusGold.set(
        player.teamId,
        (room.teamBonusGold.get(player.teamId) || 0) + 150
      );
      addActivity(room, {
        kind: 'milestone',
        message: `${currentTeam.name} won the TEAM SPRINT BONUS (+150 Team Gold)!`,
        teamId: player.teamId,
        goldDelta: 150,
      });
      room.activeEvent = null;
    }
  }

  const snap = serializeTreasureRoom(code, false);
  return {
    ok: true,
    correct: true,
    goldEarned: totalGoldEarned,
    gemsEarned,
    xpEarned,
    bossDamageDealt,
    firstAttemptBonus,
    newBadges,
    correctAnswer: question.correctAnswer,
    explanation: question.explanation,
    state: snap.state,
  };
}

// ============================================================================
// GIFT HUNT AUTHORITATIVE QUESTION CHECK & TOY CATCH REWARDS
// ============================================================================
export function submitGiftHuntQuestionAuthoritative(
  rawCode: string,
  payload: {
    playerId?: string;
    questionId?: string;
    answer?: string;
  }
): GiftQuestionServerResult {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) {
    return { ok: false, error: 'Session is no longer active.' };
  }

  const now = Date.now();
  tickRoomLifecycle(room, now);

  if (room.status === 'PAUSED') {
    return { ok: false, error: 'Game is currently paused by your teacher.' };
  }
  if (room.status === 'ENDED') {
    return { ok: false, error: 'This Gift Hunt has already finished.' };
  }
  if (room.status === 'LOBBY') {
    return { ok: false, error: 'Waiting for your teacher to press Start Hunting.' };
  }

  const playerId = String(payload.playerId || '').trim();
  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, error: 'Player profile not found in this session.' };
  }

  const activePool =
    room.questions.length > 0 ? room.questions : STARTER_TREASURE_QUESTIONS;
  const requestedQuestionId = String(payload.questionId || '').trim();
  const question =
    activePool.find((q) => q.id === requestedQuestionId) || activePool[0];

  player.lastSeenAt = now;
  room.updatedAt = now;

  const isCorrect = evaluateTreasureQuestionAnswer(question, String(payload.answer || ''));
  if (!isCorrect) {
    player.incorrectAnswers += 1;
    player.streak = 0;
    const snap = serializeTreasureRoom(code, false);
    return {
      ok: true,
      correct: false,
      correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
      explanation: question.explanation,
      state: snap.state,
    };
  }

  player.correctAnswers += 1;
  player.streak += 1;
  player.xp += 15;

  const snap = serializeTreasureRoom(code, false);
  return {
    ok: true,
    correct: true,
    correctAnswer: stripEmbeddedMediaForCompare(question.correctAnswer),
    explanation: question.explanation,
    state: snap.state,
  };
}

export function recordGiftHuntCatchAuthoritative(
  rawCode: string,
  payload: {
    playerId?: string;
    toyId?: string;
    toyName?: string;
    toyRarity?: GiftToyRarity;
    wrapId?: GiftWrapId;
    coins?: number;
  }
): GiftCatchServerResult {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) {
    return { ok: false, error: 'Session is no longer active.' };
  }

  const now = Date.now();
  tickRoomLifecycle(room, now);

  if (room.status !== 'ACTIVE') {
    return { ok: false, error: 'Session is not currently active.' };
  }

  const playerId = String(payload.playerId || '').trim();
  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, error: 'Player profile not found in this session.' };
  }

  const toyDef =
    GIFT_TOY_CATALOG.find((t) => t.id === payload.toyId) || GIFT_TOY_CATALOG[0];
  const wrapDef =
    GIFT_WRAP_DEFS.find((w) => w.id === payload.wrapId) || GIFT_WRAP_DEFS[2];

  const requestedCoins = Number(payload.coins);
  const baseCoins = Number.isFinite(requestedCoins)
    ? Math.max(toyDef.minCoins, Math.min(toyDef.maxCoins, Math.round(requestedCoins)))
    : Math.round(
        toyDef.minCoins + Math.random() * (toyDef.maxCoins - toyDef.minCoins)
      );
  const goldRushMult =
    room.activeEvent && room.activeEvent.type === 'GOLD_RUSH' ? 2 : 1;
  const totalCoinsEarned = Math.round(
    baseCoins * (room.settings.goldMultiplier || 1) * goldRushMult
  );

  player.gold += totalCoinsEarned;
  player.treasuresCollected += 1;
  player.xp += Math.max(20, Math.round(totalCoinsEarned * 0.35));
  player.gems += toyDef.rarity === 'legendary' ? 10 : toyDef.rarity === 'epic' ? 5 : 2;
  player.lastSeenAt = now;
  room.updatedAt = now;

  const mappedRarity: TreasureChestRarity =
    toyDef.rarity === 'legendary'
      ? 'legendary'
      : toyDef.rarity === 'epic'
      ? 'diamond'
      : toyDef.rarity === 'rare'
      ? 'golden'
      : 'wooden';
  if (!player.discoveredRarities.includes(mappedRarity)) {
    player.discoveredRarities.push(mappedRarity);
  }

  if (player.treasuresCollected >= 1 && !player.badges.includes('first-discovery')) {
    player.badges.push('first-discovery');
  }
  if (player.treasuresCollected >= 4 && !player.badges.includes('treasure-hunter')) {
    player.badges.push('treasure-hunter');
  }
  if (
    (toyDef.rarity === 'epic' || toyDef.rarity === 'legendary') &&
    !player.badges.includes('legendary-explorer')
  ) {
    player.badges.push('legendary-explorer');
  }

  addActivity(room, {
    kind: 'correct',
    message: `${player.displayName} wrapped a ${toyDef.rarityLabel} ${toyDef.name} with ${wrapDef.name} (+${totalCoinsEarned} Coins)!`,
    teamId: player.teamId,
    playerName: player.displayName,
    goldDelta: totalCoinsEarned,
    rarity: mappedRarity,
  });

  room.giftPresentsCollectedCount = (room.giftPresentsCollectedCount || 0) + 1;
  if (room.giftPresentsCollectedCount % TREASURE_BOX_EVERY_N_PRESENTS === 0) {
    room.nextGiftIsTreasureBox = true;
  }

  persistActiveRoomsSoon();
  const snap = serializeTreasureRoom(code, false);
  return {
    ok: true,
    coinsEarned: totalCoinsEarned,
    toyName: toyDef.name,
    wrapId: wrapDef.id,
    state: snap.state,
  };
}

// ============================================================================
// SHARED MULTIPLAYER AR GIFT SPAWN + REAL-TIME SYNCED THROW ENGINE
// ============================================================================
export function triggerSharedGiftSpawnAuthoritative(
  rawCode: string,
  payload: {
    playerId?: string;
    anchorYawDeg?: number;
    anchorPitchDeg?: number;
  }
): { ok: boolean; present?: SharedGiftPresent | null; state?: TreasureRoomPublicState } {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed || room.status !== 'ACTIVE') {
    return { ok: false };
  }

  const now = Date.now();
  tickRoomLifecycle(room, now);

  if (typeof payload.anchorYawDeg === 'number' && Number.isFinite(payload.anchorYawDeg)) {
    room.lastGiftCompassYaw = (payload.anchorYawDeg + 360) % 360;
  }
  if (typeof payload.anchorPitchDeg === 'number' && Number.isFinite(payload.anchorPitchDeg)) {
    room.lastGiftCompassPitch = Math.max(35, Math.min(125, payload.anchorPitchDeg));
  }

  if (!room.sharedGiftPresent) {
    const spawned = spawnSharedGiftPresentInternal(
      room,
      now,
      payload.anchorYawDeg,
      payload.anchorPitchDeg
    );
    if (payload.playerId) {
      spawned.spawnedByPlayerId = String(payload.playerId).trim();
    }
  }

  const snap = serializeTreasureRoom(code, false);
  return {
    ok: true,
    present: room.sharedGiftPresent,
    state: snap.state,
  };
}

export function recordSharedGiftThrowAuthoritative(
  rawCode: string,
  payload: {
    playerId?: string;
    presentId?: string;
    wrapId?: GiftWrapId;
  }
): GiftThrowServerResult {
  const code = normalizeTreasureCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.hostClosed) {
    return { ok: false, error: 'Session is no longer active.' };
  }

  const now = Date.now();
  tickRoomLifecycle(room, now);

  if (room.status !== 'ACTIVE') {
    return { ok: false, error: 'Session is not currently active.' };
  }

  const playerId = String(payload.playerId || '').trim();
  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, error: 'Player profile not found in this session.' };
  }

  const present = room.sharedGiftPresent;
  if (!present || (payload.presentId && present.id !== payload.presentId)) {
    const snap = serializeTreasureRoom(code, false);
    return {
      ok: false,
      error: 'This present has already disappeared!',
      state: snap.state,
    };
  }

  if (present.status === 'caught') {
    const snap = serializeTreasureRoom(code, false);
    return {
      ok: false,
      alreadyCaughtBy: present.caughtByPlayerName || 'another player',
      error: `${present.caughtByPlayerName || 'Another player'} already wrapped this present!`,
      state: snap.state,
    };
  }

  const toyDef = resolveGiftToyDef(present.toyId, present.isTreasureBox);
  const wrapDef =
    GIFT_WRAP_DEFS.find((w) => w.id === payload.wrapId) || GIFT_WRAP_DEFS[2];
  const avatarEmoji =
    EXPLORER_AVATARS.find((a) => a.id === player.avatarId)?.emoji || '🧭';

  const goldRushMult =
    room.activeEvent && room.activeEvent.type === 'GOLD_RUSH' ? 2 : 1;
  const totalCoinsEarned = present.isTreasureBox
    ? 0
    : Math.round(
        present.coinValue * (room.settings.goldMultiplier || 1) * goldRushMult
      );

  // CONTESTED STEAL PATH: Another player throws a wrap while someone is wrapping -> STEAL IT!
  if (present.status === 'wrapping') {
    if (present.wrappingByPlayerId === player.id) {
      const snap = serializeTreasureRoom(code, false);
      return {
        ok: true,
        outcome: 'wrapping',
        wrappingUntil: present.wrappingUntil,
        coinsEarned: totalCoinsEarned,
        toyName: toyDef.name,
        wrapId: wrapDef.id,
        state: snap.state,
      };
    }

    const stolenFromName = present.wrappingByPlayerName || 'another player';
    present.wrappingByPlayerId = player.id;
    present.wrappingByPlayerName = player.displayName;
    present.wrappingWithWrapId = wrapDef.id;
    present.stolenFromPlayerName = stolenFromName;
    present.stealCount = (present.stealCount || 0) + 1;
    present.wrappingUntil = now + GIFT_STEAL_EXTEND_MS;
    player.lastSeenAt = now;
    room.updatedAt = now;

    const stealEvent: SharedGiftThrowEvent = {
      throwId: `throw-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      presentId: present.id,
      playerId: player.id,
      playerName: player.displayName,
      playerAvatarEmoji: avatarEmoji,
      wrapId: wrapDef.id,
      outcome: 'stolen',
      stolenFromPlayerName: stolenFromName,
      coinsEarned: totalCoinsEarned,
      ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
      createdAt: now,
    };
    room.recentGiftThrows = [...(room.recentGiftThrows || []).slice(-12), stealEvent];
    persistActiveRoomsSoon();

    const snap = serializeTreasureRoom(code, false);
    return {
      ok: true,
      outcome: 'stolen',
      stolenFromPlayerName: stolenFromName,
      wrappingUntil: present.wrappingUntil,
      coinsEarned: totalCoinsEarned,
      toyName: toyDef.name,
      wrapId: wrapDef.id,
      ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
      throwEvent: stealEvent,
      state: snap.state,
    };
  }

  // Automatic wrap power: 1 Golden/Magic Wrap = 2 Basic Wraps; Epic/Legendary require 2 wrap hits; Treasure Box opens in 1 wrap!
  const requiredWraps = present.isTreasureBox
    ? 1
    : present.requiredWraps ?? (toyDef.requiresExpensiveWrap ? 2 : 1);
  const wrapPower = wrapDef.tier === 'expensive' ? 2 : 1;
  const nextHits = (present.wrapHits || 0) + wrapPower;
  present.wrapHits = nextHits;
  present.requiredWraps = requiredWraps;

  if (nextHits < requiredWraps) {
    const hitEvent: SharedGiftThrowEvent = {
      throwId: `throw-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      presentId: present.id,
      playerId: player.id,
      playerName: player.displayName,
      playerAvatarEmoji: avatarEmoji,
      wrapId: wrapDef.id,
      outcome: 'hit',
      wrapHits: nextHits,
      requiredWraps,
      createdAt: now,
    };
    room.recentGiftThrows = [...(room.recentGiftThrows || []).slice(-12), hitEvent];
    room.updatedAt = now;
    player.lastSeenAt = now;
    persistActiveRoomsSoon();

    const snap = serializeTreasureRoom(code, false);
    return {
      ok: true,
      outcome: 'hit',
      wrapHits: nextHits,
      requiredWraps,
      toyName: toyDef.name,
      wrapId: wrapDef.id,
      throwEvent: hitEvent,
      state: snap.state,
    };
  }

  // Enter live contested WRAPPING window so other connected players can throw wraps to STEAL it!
  const activeHumans = Array.from(room.players.values()).filter((p) => !p.isBot).length;
  const wrapWindowMs = present.isTreasureBox
    ? 950
    : activeHumans > 1
    ? GIFT_WRAPPING_STEAL_WINDOW_MS
    : GIFT_SOLO_WRAPPING_WINDOW_MS;

  present.status = 'wrapping';
  present.wrappingByPlayerId = player.id;
  present.wrappingByPlayerName = player.displayName;
  present.wrappingWithWrapId = wrapDef.id;
  present.wrappingUntil = now + wrapWindowMs;
  present.stolenFromPlayerName = undefined;
  present.stealCount = 0;
  player.lastSeenAt = now;
  room.updatedAt = now;

  const wrapEvent: SharedGiftThrowEvent = {
    throwId: `throw-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    presentId: present.id,
    playerId: player.id,
    playerName: player.displayName,
    playerAvatarEmoji: avatarEmoji,
    wrapId: wrapDef.id,
    outcome: 'wrapping',
    coinsEarned: totalCoinsEarned,
    ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
    createdAt: now,
  };
  room.recentGiftThrows = [...(room.recentGiftThrows || []).slice(-12), wrapEvent];

  persistActiveRoomsSoon();
  const snap = serializeTreasureRoom(code, false);
  return {
    ok: true,
    outcome: 'wrapping',
    wrappingUntil: present.wrappingUntil,
    coinsEarned: totalCoinsEarned,
    toyName: toyDef.name,
    wrapId: wrapDef.id,
    ...(present.isTreasureBox ? { isTreasureBox: true } : {}),
    throwEvent: wrapEvent,
    state: snap.state,
  };
}
