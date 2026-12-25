import {
  DEFAULT_MAGIC_BALL_SETTINGS,
  MAGIC_BALL_AVATARS,
  MAGIC_BALL_TEAMS,
  MagicBallCard,
  MagicBallOption,
  MagicBallPhase,
  MagicBallPlayerPublic,
  MagicBallRoomPublicState,
  MagicBallSettings,
  MagicBallTeamStanding,
  STARTER_MAGIC_BALL_CARDS,
} from '../src/utils/magicBallTypes';

interface InternalPlayer {
  id: string;
  name: string;
  avatar: string;
  teamId: string | null;
  score: number;
  correctCount: number;
  answeredCount: number;
  connected: boolean;
  isBot: boolean;
  joinedAt: number;
  wonLastRound: boolean;
}

interface InternalTeam {
  id: string;
  name: string;
  color: string;
  emoji: string;
  score: number;
  wonLastRound: boolean;
  chosenOptionId: string | null;
}

interface InternalAnswer {
  playerId: string;
  optionId: string;
  answeredAt: number;
}

interface InternalMagicBallRoom {
  roomCode: string;
  title: string;
  phase: MagicBallPhase;
  settings: MagicBallSettings;
  allCards: MagicBallCard[];
  deck: MagicBallCard[];
  roundIndex: number;
  roundStartedAt: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  autoPaused: boolean;
  roundOptions: MagicBallOption[];
  correctOptionId: string | null;
  answers: Map<string, InternalAnswer>;
  players: Map<string, InternalPlayer>;
  teams: InternalTeam[];
  roundWinnerIds: string[];
  roundTeamWinnerIds: string[];
  botAnswerTimers: Array<{ playerId: string; fireAt: number; optionId: string }>;
  closed: boolean;
  createdAt: number;
  updatedAt: number;
}

const rooms = new Map<string, InternalMagicBallRoom>();

const COUNTDOWN_DURATION_MS = 2600;
const REVEAL_DURATION_MS = 3400;
const ROOM_TTL_MS = 3 * 60 * 60 * 1000;

const BOT_NAMES = [
  'Hammy',
  'Mochi',
  'Nugget',
  'Peanut',
  'Biscuit',
  'Pippin',
  'Sunny',
  'Truffle',
  'Waffles',
  'Gizmo',
];

export function normalizeMagicBallCode(raw: unknown): string {
  return String(raw || '')
    .replace(/[^0-9A-Za-z]/g, '')
    .toUpperCase()
    .slice(0, 6);
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sanitizeSettings(raw?: Partial<MagicBallSettings>): MagicBallSettings {
  const merged = { ...DEFAULT_MAGIC_BALL_SETTINGS, ...(raw || {}) };
  return {
    matchFormat: merged.matchFormat === 'solo' ? 'solo' : 'teams',
    teamCount: Math.max(2, Math.min(6, Number(merged.teamCount) || 4)),
    optionCount: merged.optionCount === 6 ? 6 : 4,
    questionOrder: merged.questionOrder === 'ordered' ? 'ordered' : 'random',
    maxRounds: Math.max(0, Math.min(50, Number(merged.maxRounds) || 0)),
    roundTimerSec: Math.max(0, Math.min(120, Number(merged.roundTimerSec) || 0)),
    autoAdvanceScoreboard: merged.autoAdvanceScoreboard !== false,
    scoreboardPauseSec: Math.max(2, Math.min(20, Number(merged.scoreboardPauseSec) || 5)),
    autoRevealWhenAllAnswered: Boolean(merged.autoRevealWhenAllAnswered),
  };
}

function sanitizeCards(raw?: unknown): MagicBallCard[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    return STARTER_MAGIC_BALL_CARDS;
  }
  const clean: MagicBallCard[] = [];
  raw.forEach((item: any, idx: number) => {
    if (!item || typeof item !== 'object') return;
    const word = String(item.word || '').trim();
    if (!word) return;
    clean.push({
      id: String(item.id || `card_${idx + 1}`),
      word,
      media: String(item.media || '').trim(),
      clueText: item.clueText ? String(item.clueText).trim() : '',
      speakText: String(item.speakText || word).trim(),
      customOptions: Array.isArray(item.customOptions)
        ? item.customOptions.map((o: any) => String(o || '').trim()).filter(Boolean)
        : undefined,
    });
  });
  return clean.length >= 2 ? clean : STARTER_MAGIC_BALL_CARDS;
}

function buildTeams(teamCount: number): InternalTeam[] {
  return MAGIC_BALL_TEAMS.slice(0, Math.max(2, Math.min(6, teamCount))).map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    color: cfg.color,
    emoji: cfg.emoji,
    score: 0,
    wonLastRound: false,
    chosenOptionId: null,
  }));
}

function buildDeck(cards: MagicBallCard[], settings: MagicBallSettings): MagicBallCard[] {
  const ordered = settings.questionOrder === 'ordered' ? [...cards] : shuffle(cards);
  if (settings.maxRounds > 0 && ordered.length > settings.maxRounds) {
    return ordered.slice(0, settings.maxRounds);
  }
  return ordered;
}

function buildRoundOptions(
  target: MagicBallCard,
  pool: MagicBallCard[],
  optionCount: 4 | 6
): { options: MagicBallOption[]; correctOptionId: string } {
  if (Array.isArray(target.customOptions) && target.customOptions.length >= 2) {
    const uniqueLabels: string[] = [];
    const seen = new Set<string>();
    for (const label of target.customOptions) {
      const k = label.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        uniqueLabels.push(label);
      }
    }
    if (!seen.has(target.word.toLowerCase())) {
      uniqueLabels.unshift(target.word);
    }
    const isFixedSet = uniqueLabels.length <= 3;
    const orderedLabels = isFixedSet ? uniqueLabels : shuffle(uniqueLabels.slice(0, optionCount));
    let correctId = 'opt_0';
    const options: MagicBallOption[] = orderedLabels.map((label, idx) => {
      const id = `opt_${idx}`;
      if (label.toLowerCase() === target.word.toLowerCase()) {
        correctId = id;
      }
      return { id, label };
    });
    return { options, correctOptionId: correctId };
  }

  const seenWords = new Set<string>([target.word.toLowerCase()]);
  const distractors: string[] = [];
  for (const card of shuffle(pool)) {
    const key = card.word.toLowerCase();
    if (seenWords.has(key)) continue;
    seenWords.add(key);
    distractors.push(card.word);
    if (distractors.length >= optionCount - 1) break;
  }

  const labels = shuffle([target.word, ...distractors]);
  let correctId = 'opt_0';
  const options: MagicBallOption[] = labels.map((label, idx) => {
    const id = `opt_${idx}`;
    if (label.toLowerCase() === target.word.toLowerCase()) {
      correctId = id;
    }
    return { id, label };
  });

  return { options, correctOptionId: correctId };
}

function getActiveUnitsInfo(room: InternalMagicBallRoom): {
  answeredUnitsCount: number;
  totalActiveUnitsCount: number;
  allUnitsAnswered: boolean;
} {
  const players = Array.from(room.players.values());
  if (room.settings.matchFormat === 'teams') {
    const activeTeams = room.teams.filter((t) => players.some((p) => p.teamId === t.id));
    if (activeTeams.length === 0) {
      return { answeredUnitsCount: 0, totalActiveUnitsCount: 0, allUnitsAnswered: false };
    }
    let readyCount = 0;
    for (const team of activeTeams) {
      const members = players.filter((p) => p.teamId === team.id);
      const answeredCount = members.filter((m) => room.answers.has(m.id)).length;
      if (members.length > 0 && answeredCount === members.length) {
        readyCount++;
      }
    }
    return {
      answeredUnitsCount: readyCount,
      totalActiveUnitsCount: activeTeams.length,
      allUnitsAnswered: readyCount === activeTeams.length,
    };
  }

  if (players.length === 0) {
    return { answeredUnitsCount: 0, totalActiveUnitsCount: 0, allUnitsAnswered: false };
  }
  const answered = players.filter((p) => room.answers.has(p.id)).length;
  return {
    answeredUnitsCount: answered,
    totalActiveUnitsCount: players.length,
    allUnitsAnswered: answered === players.length,
  };
}

function beginQuestionRound(room: InternalMagicBallRoom, roundIdx: number, now: number) {
  room.roundIndex = roundIdx;
  room.phase = 'QUESTION';
  room.roundStartedAt = now;
  room.phaseStartedAt = now;
  room.phaseEndsAt =
    room.settings.roundTimerSec > 0 ? now + room.settings.roundTimerSec * 1000 : 0;
  room.autoPaused = false;
  room.answers.clear();
  room.roundWinnerIds = [];
  room.roundTeamWinnerIds = [];
  room.teams.forEach((t) => {
    t.wonLastRound = false;
    t.chosenOptionId = null;
  });
  room.players.forEach((p) => {
    p.wonLastRound = false;
  });

  const target = room.deck[roundIdx];
  if (!target) {
    room.phase = 'CHAMPION';
    room.updatedAt = now;
    return;
  }

  const built = buildRoundOptions(target, room.allCards, room.settings.optionCount);
  room.roundOptions = built.options;
  room.correctOptionId = built.correctOptionId;

  // Schedule realistic bot picks
  room.botAnswerTimers = [];
  room.players.forEach((player) => {
    if (!player.isBot) return;
    const willBeRight = Math.random() < 0.62;
    const wrongOpts = room.roundOptions.filter((o) => o.id !== room.correctOptionId);
    const chosen =
      willBeRight || wrongOpts.length === 0
        ? room.correctOptionId!
        : wrongOpts[Math.floor(Math.random() * wrongOpts.length)].id;
    const delayMs = 1500 + Math.floor(Math.random() * 2800);
    room.botAnswerTimers.push({
      playerId: player.id,
      fireAt: now + delayMs,
      optionId: chosen,
    });
  });

  room.updatedAt = now;
}

function startCountdownPhase(room: InternalMagicBallRoom, now: number) {
  if (room.phase !== 'QUESTION') return;
  room.phase = 'COUNTDOWN';
  room.phaseStartedAt = now;
  room.phaseEndsAt = now + COUNTDOWN_DURATION_MS;
  room.botAnswerTimers = [];
  room.updatedAt = now;
}

function resolveRevealPhase(room: InternalMagicBallRoom, now: number) {
  room.phase = 'REVEAL';
  room.phaseStartedAt = now;
  room.phaseEndsAt = now + REVEAL_DURATION_MS;
  room.roundWinnerIds = [];
  room.roundTeamWinnerIds = [];

  const correctId = room.correctOptionId;

  if (room.settings.matchFormat === 'teams') {
    for (const team of room.teams) {
      team.wonLastRound = false;
      team.chosenOptionId = null;
      const members = Array.from(room.players.values()).filter((p) => p.teamId === team.id);
      const teamAnswers = members
        .map((m) => room.answers.get(m.id))
        .filter((a): a is InternalAnswer => Boolean(a));

      if (teamAnswers.length === 0) continue;

      // Majority vote across team members, tie-broken by earliest submission
      const voteCounts = new Map<string, { count: number; earliestAt: number }>();
      for (const ans of teamAnswers) {
        const entry = voteCounts.get(ans.optionId);
        if (!entry) {
          voteCounts.set(ans.optionId, { count: 1, earliestAt: ans.answeredAt });
        } else {
          entry.count += 1;
          entry.earliestAt = Math.min(entry.earliestAt, ans.answeredAt);
        }
      }

      let winningOptionId: string | null = null;
      let bestCount = -1;
      let bestTime = Infinity;
      voteCounts.forEach((stats, optId) => {
        if (
          stats.count > bestCount ||
          (stats.count === bestCount && stats.earliestAt < bestTime)
        ) {
          bestCount = stats.count;
          bestTime = stats.earliestAt;
          winningOptionId = optId;
        }
      });

      team.chosenOptionId = winningOptionId;

      if (winningOptionId && winningOptionId === correctId) {
        team.score += 1;
        team.wonLastRound = true;
        room.roundTeamWinnerIds.push(team.id);
      }

      members.forEach((m) => {
        const ans = room.answers.get(m.id);
        if (ans) {
          m.answeredCount += 1;
          if (ans.optionId === correctId) {
            m.correctCount += 1;
            m.score += 1;
            m.wonLastRound = true;
            room.roundWinnerIds.push(m.id);
          } else {
            m.wonLastRound = false;
          }
        }
      });
    }
  } else {
    room.players.forEach((player) => {
      const ans = room.answers.get(player.id);
      player.wonLastRound = false;
      if (ans) {
        player.answeredCount += 1;
        if (ans.optionId === correctId) {
          player.score += 1;
          player.correctCount += 1;
          player.wonLastRound = true;
          room.roundWinnerIds.push(player.id);
        }
      }
    });
  }

  room.updatedAt = now;
}

function startScoreboardPhase(room: InternalMagicBallRoom, now: number) {
  room.phase = 'SCOREBOARD';
  room.phaseStartedAt = now;
  room.autoPaused = false;
  room.phaseEndsAt = room.settings.autoAdvanceScoreboard
    ? now + room.settings.scoreboardPauseSec * 1000
    : 0;
  room.updatedAt = now;
}

function advanceAfterScoreboard(room: InternalMagicBallRoom, now: number) {
  if (room.roundIndex + 1 >= room.deck.length) {
    room.phase = 'CHAMPION';
    room.phaseStartedAt = now;
    room.phaseEndsAt = 0;
    room.updatedAt = now;
    return;
  }
  beginQuestionRound(room, room.roundIndex + 1, now);
}

export function createOrResetMagicBallRoom(
  rawCode: string,
  payload?: {
    title?: string;
    cards?: MagicBallCard[];
    settings?: Partial<MagicBallSettings>;
  }
): MagicBallRoomPublicState {
  const code = normalizeMagicBallCode(rawCode);
  const now = Date.now();
  const settings = sanitizeSettings(payload?.settings);
  const cards = sanitizeCards(payload?.cards);
  const deck = buildDeck(cards, settings);

  const room: InternalMagicBallRoom = {
    roomCode: code,
    title: String(payload?.title || 'Magic Ball').trim() || 'Magic Ball',
    phase: 'LOBBY',
    settings,
    allCards: cards,
    deck,
    roundIndex: 0,
    roundStartedAt: 0,
    phaseStartedAt: now,
    phaseEndsAt: 0,
    autoPaused: false,
    roundOptions: [],
    correctOptionId: null,
    answers: new Map(),
    players: new Map(),
    teams: buildTeams(settings.teamCount),
    roundWinnerIds: [],
    roundTeamWinnerIds: [],
    botAnswerTimers: [],
    closed: false,
    createdAt: now,
    updatedAt: now,
  };

  rooms.set(code, room);
  return serializeMagicBallRoom(code, true)!;
}

export function isMagicBallRoomActive(rawCode: string): boolean {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  return Boolean(room && !room.closed);
}

export function joinMagicBallPlayer(
  rawCode: string,
  payload: {
    playerId?: string;
    name?: string;
    avatar?: string;
    teamId?: string;
    isBot?: boolean;
  }
): { playerId: string; state: MagicBallRoomPublicState } | null {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.closed) return null;

  const now = Date.now();
  const existingId = payload.playerId ? String(payload.playerId).trim() : '';
  const playerId =
    existingId && room.players.has(existingId)
      ? existingId
      : `mbp_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const existing = room.players.get(playerId);
  const cleanName =
    String(payload.name || existing?.name || 'Player').trim().slice(0, 20) || 'Player';
  const cleanAvatar = String(
    payload.avatar ||
      existing?.avatar ||
      MAGIC_BALL_AVATARS[room.players.size % MAGIC_BALL_AVATARS.length]
  );

  let assignedTeamId: string | null = existing?.teamId ?? null;
  if (room.settings.matchFormat === 'teams') {
    const requested = payload.teamId ? String(payload.teamId).trim() : '';
    const validRequested = room.teams.find((t) => t.id === requested);
    if (validRequested) {
      assignedTeamId = validRequested.id;
    } else if (!assignedTeamId || !room.teams.some((t) => t.id === assignedTeamId)) {
      // Auto-balance to team with fewest players
      const counts = new Map<string, number>();
      room.teams.forEach((t) => counts.set(t.id, 0));
      room.players.forEach((p) => {
        if (p.teamId && counts.has(p.teamId)) {
          counts.set(p.teamId, (counts.get(p.teamId) || 0) + 1);
        }
      });
      let bestTeam = room.teams[0]?.id || null;
      let minCount = Infinity;
      room.teams.forEach((t) => {
        const c = counts.get(t.id) || 0;
        if (c < minCount) {
          minCount = c;
          bestTeam = t.id;
        }
      });
      assignedTeamId = bestTeam;
    }
  } else {
    assignedTeamId = null;
  }

  room.players.set(playerId, {
    id: playerId,
    name: cleanName,
    avatar: cleanAvatar,
    teamId: assignedTeamId,
    score: existing?.score ?? 0,
    correctCount: existing?.correctCount ?? 0,
    answeredCount: existing?.answeredCount ?? 0,
    connected: true,
    isBot: Boolean(payload.isBot ?? existing?.isBot),
    joinedAt: existing?.joinedAt ?? now,
    wonLastRound: existing?.wonLastRound ?? false,
  });

  room.updatedAt = now;
  return {
    playerId,
    state: serializeMagicBallRoom(code, false, playerId)!,
  };
}

export function setMagicBallPlayerConnected(
  rawCode: string,
  playerId: string,
  connected: boolean
): boolean {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room || !playerId) return false;
  const player = room.players.get(playerId);
  if (!player) return false;
  player.connected = connected;
  room.updatedAt = Date.now();
  return true;
}

export function removeMagicBallPlayer(rawCode: string, playerId: string): boolean {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room) return false;
  const deleted = room.players.delete(playerId);
  room.answers.delete(playerId);
  if (deleted) {
    room.updatedAt = Date.now();
  }
  return deleted;
}

export function submitMagicBallAnswer(
  rawCode: string,
  playerId: string,
  optionId: string
): MagicBallRoomPublicState | null {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.closed || room.phase !== 'QUESTION') return null;
  if (!room.players.has(playerId)) return null;
  if (!room.roundOptions.some((o) => o.id === optionId)) return null;
  if (room.answers.has(playerId)) {
    return serializeMagicBallRoom(code, false, playerId);
  }

  const now = Date.now();
  room.answers.set(playerId, {
    playerId,
    optionId,
    answeredAt: now,
  });

  if (room.settings.autoRevealWhenAllAnswered) {
    const units = getActiveUnitsInfo(room);
    if (units.allUnitsAnswered && units.totalActiveUnitsCount > 0) {
      startCountdownPhase(room, now);
    }
  }

  room.updatedAt = now;
  return serializeMagicBallRoom(code, false, playerId);
}

export function controlMagicBallRoom(
  rawCode: string,
  action: string,
  payload?: Record<string, any>
): MagicBallRoomPublicState | null {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room) return null;
  const now = Date.now();

  switch (action) {
    case 'start_game': {
      room.teams.forEach((t) => {
        t.score = 0;
        t.wonLastRound = false;
        t.chosenOptionId = null;
      });
      room.players.forEach((p) => {
        p.score = 0;
        p.correctCount = 0;
        p.answeredCount = 0;
        p.wonLastRound = false;
      });
      room.deck = buildDeck(room.allCards, room.settings);
      beginQuestionRound(room, 0, now);
      break;
    }

    case 'show_ball':
    case 'reveal_now': {
      if (room.phase === 'QUESTION') {
        startCountdownPhase(room, now);
      }
      break;
    }

    case 'show_scoreboard': {
      if (room.phase === 'REVEAL' || room.phase === 'COUNTDOWN') {
        if (room.phase === 'COUNTDOWN') {
          resolveRevealPhase(room, now);
        }
        startScoreboardPhase(room, now);
      }
      break;
    }

    case 'next_round': {
      if (room.phase === 'SCOREBOARD' || room.phase === 'REVEAL') {
        advanceAfterScoreboard(room, now);
      }
      break;
    }

    case 'toggle_pause_auto': {
      if (room.phase === 'SCOREBOARD') {
        room.autoPaused = !room.autoPaused;
        if (!room.autoPaused && room.settings.autoAdvanceScoreboard) {
          room.phaseEndsAt = now + room.settings.scoreboardPauseSec * 1000;
        }
        room.updatedAt = now;
      }
      break;
    }

    case 'add_bot': {
      const existingNames = new Set(Array.from(room.players.values()).map((p) => p.name));
      const baseName =
        BOT_NAMES.find((n) => !existingNames.has(n)) || `Bot ${room.players.size + 1}`;
      const avatar = MAGIC_BALL_AVATARS[room.players.size % MAGIC_BALL_AVATARS.length];
      joinMagicBallPlayer(code, {
        name: baseName,
        avatar,
        teamId: payload?.teamId,
        isBot: true,
      });
      break;
    }

    case 'assign_team': {
      const pid = String(payload?.playerId || '');
      const tid = String(payload?.teamId || '');
      const player = room.players.get(pid);
      if (player && room.teams.some((t) => t.id === tid)) {
        player.teamId = tid;
        room.updatedAt = now;
      }
      break;
    }

    case 'remove_player': {
      const pid = String(payload?.playerId || '');
      if (pid) removeMagicBallPlayer(code, pid);
      break;
    }

    case 'play_again': {
      room.teams.forEach((t) => {
        t.score = 0;
        t.wonLastRound = false;
        t.chosenOptionId = null;
      });
      room.players.forEach((p) => {
        p.score = 0;
        p.correctCount = 0;
        p.answeredCount = 0;
        p.wonLastRound = false;
      });
      room.deck = buildDeck(room.allCards, room.settings);
      beginQuestionRound(room, 0, now);
      break;
    }

    case 'back_to_lobby': {
      room.phase = 'LOBBY';
      room.answers.clear();
      room.botAnswerTimers = [];
      room.phaseStartedAt = now;
      room.phaseEndsAt = 0;
      room.updatedAt = now;
      break;
    }

    case 'end_game': {
      room.phase = 'CHAMPION';
      room.phaseStartedAt = now;
      room.phaseEndsAt = 0;
      room.updatedAt = now;
      break;
    }

    case 'close_room': {
      room.closed = true;
      room.updatedAt = now;
      break;
    }

    default:
      break;
  }

  return serializeMagicBallRoom(code, true);
}

export function tickAllMagicBallRooms(): string[] {
  const now = Date.now();
  const changed: string[] = [];

  rooms.forEach((room, code) => {
    if (now - room.updatedAt > ROOM_TTL_MS) {
      rooms.delete(code);
      return;
    }
    if (room.closed) return;

    let dirty = false;

    if (room.phase === 'QUESTION') {
      // Fire due bot answers
      if (room.botAnswerTimers.length > 0) {
        const remaining: typeof room.botAnswerTimers = [];
        for (const bt of room.botAnswerTimers) {
          if (now >= bt.fireAt) {
            if (room.players.has(bt.playerId) && !room.answers.has(bt.playerId)) {
              room.answers.set(bt.playerId, {
                playerId: bt.playerId,
                optionId: bt.optionId,
                answeredAt: now,
              });
              dirty = true;
            }
          } else {
            remaining.push(bt);
          }
        }
        room.botAnswerTimers = remaining;
      }

      if (room.settings.autoRevealWhenAllAnswered) {
        const units = getActiveUnitsInfo(room);
        if (units.allUnitsAnswered && units.totalActiveUnitsCount > 0) {
          startCountdownPhase(room, now);
          dirty = true;
        }
      }

      if (room.phase === 'QUESTION' && room.phaseEndsAt > 0 && now >= room.phaseEndsAt) {
        startCountdownPhase(room, now);
        dirty = true;
      }
    } else if (room.phase === 'COUNTDOWN') {
      if (now >= room.phaseEndsAt) {
        resolveRevealPhase(room, now);
        dirty = true;
      } else {
        dirty = true; // Keep countdown seconds crisp across clients
      }
    } else if (room.phase === 'REVEAL') {
      if (now >= room.phaseEndsAt) {
        startScoreboardPhase(room, now);
        dirty = true;
      }
    } else if (room.phase === 'SCOREBOARD') {
      if (room.settings.autoAdvanceScoreboard && !room.autoPaused && room.phaseEndsAt > 0) {
        if (now >= room.phaseEndsAt) {
          advanceAfterScoreboard(room, now);
          dirty = true;
        } else {
          dirty = true;
        }
      }
    }

    if (dirty) {
      changed.push(code);
    }
  });

  return changed;
}

export function serializeMagicBallRoom(
  rawCode: string,
  isHost: boolean,
  viewerPlayerId?: string
): MagicBallRoomPublicState | null {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room) return null;

  const now = Date.now();
  const currentCard = room.deck[room.roundIndex] || null;
  const isRevealed =
    room.phase === 'REVEAL' || room.phase === 'SCOREBOARD' || room.phase === 'CHAMPION';
  const units = getActiveUnitsInfo(room);

  const players: MagicBallPlayerPublic[] = Array.from(room.players.values()).map((p) => {
    const ans = room.answers.get(p.id);
    const canSeeChoice = isRevealed || (viewerPlayerId && viewerPlayerId === p.id);
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      teamId: p.teamId,
      score: p.score,
      correctCount: p.correctCount,
      answeredCount: p.answeredCount,
      connected: p.connected,
      isBot: p.isBot,
      hasAnsweredCurrentRound: Boolean(ans),
      currentChoiceId: canSeeChoice ? ans?.optionId || null : null,
      wonLastRound: isRevealed ? p.wonLastRound : false,
      joinedAt: p.joinedAt,
    };
  });

  const teams: MagicBallTeamStanding[] = room.teams.map((t) => {
    const members = Array.from(room.players.values()).filter((p) => p.teamId === t.id);
    const answeredMembers = members.filter((m) => room.answers.has(m.id)).length;
    return {
      id: t.id,
      name: t.name,
      color: t.color,
      emoji: t.emoji,
      score: t.score,
      memberCount: members.length,
      answeredMemberCount: answeredMembers,
      isTeamReady: members.length > 0 && answeredMembers === members.length,
      wonLastRound: isRevealed ? t.wonLastRound : false,
      chosenOptionId: isRevealed ? t.chosenOptionId : null,
    };
  });

  return {
    roomCode: room.roomCode,
    title: room.title,
    phase: room.phase,
    settings: room.settings,
    roundIndex: room.roundIndex,
    totalRounds: room.deck.length,
    roundStartedAt: room.roundStartedAt,
    phaseStartedAt: room.phaseStartedAt,
    phaseEndsAt: room.phaseEndsAt,
    countdownSecondsLeft:
      room.phase === 'COUNTDOWN' && room.phaseEndsAt > now
        ? Math.ceil((room.phaseEndsAt - now) / 1000)
        : 0,
    roundTimerSecondsLeft:
      room.phase === 'QUESTION' && room.phaseEndsAt > now
        ? Math.ceil((room.phaseEndsAt - now) / 1000)
        : 0,
    scoreboardSecondsLeft:
      room.phase === 'SCOREBOARD' && !room.autoPaused && room.phaseEndsAt > now
        ? Math.ceil((room.phaseEndsAt - now) / 1000)
        : 0,
    autoPaused: room.autoPaused,
    allUnitsAnswered: units.allUnitsAnswered,
    roundOptions: room.roundOptions,
    roundClueText: currentCard?.clueText || '',
    revealedCard: isRevealed ? currentCard : null,
    correctOptionId: isRevealed ? room.correctOptionId : null,
    hostSpeakText: isHost ? currentCard?.speakText || currentCard?.word || '' : undefined,
    players,
    teams,
    answeredUnitsCount: units.answeredUnitsCount,
    totalActiveUnitsCount: units.totalActiveUnitsCount,
    roundWinnerIds: isRevealed ? room.roundWinnerIds : [],
    roundTeamWinnerIds: isRevealed ? room.roundTeamWinnerIds : [],
    closed: room.closed,
    updatedAt: room.updatedAt,
    serverNow: now,
  };
}
