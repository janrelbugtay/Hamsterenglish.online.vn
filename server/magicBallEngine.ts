import {
  DEFAULT_MAGIC_BALL_SETTINGS,
  MAGIC_BALL_AVATARS,
  MAGIC_BALL_TEAMS,
  MagicBallCard,
  MagicBallListeningResult,
  MagicBallOption,
  MagicBallPhase,
  MagicBallPlayerPublic,
  MagicBallRoomPublicState,
  MagicBallSettings,
  MagicBallTeamStanding,
  STARTER_MAGIC_BALL_CARDS,
  isMagicBallListeningDeck,
  scoreDictationWords,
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
  lastRoundPoints: number;
  isFastestLastRound: boolean;
  lastAnswerCorrect: boolean;
  lastAnswerMs: number | null;
  listeningResult: MagicBallListeningResult | null;
}

interface InternalTeam {
  id: string;
  name: string;
  color: string;
  emoji: string;
  score: number;
  wonLastRound: boolean;
  lastRoundPoints: number;
  isFastestLastRound: boolean;
  chosenOptionId: string | null;
}

interface InternalAnswer {
  playerId: string;
  optionId: string;
  typedText?: string;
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
  fastestWinnerId: string | null;
  fastestWinnerName: string | null;
  fastestAnswerMs: number | null;
  audioPlaySeq: number;
  audioSpeed: number;
  listeningTimerDurationSec: number; // 5..60 seconds (max 1 minute)
  listeningTimerRunning: boolean;
  listeningTimerRemainingMs: number;
  listeningTimeUp: boolean;
  answers: Map<string, InternalAnswer>;
  players: Map<string, InternalPlayer>;
  teams: InternalTeam[];
  roundWinnerIds: string[];
  roundTeamWinnerIds: string[];
  botAnswerTimers: Array<{ playerId: string; fireAt: number; optionId: string; typedText?: string }>;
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
  const gameMode =
    merged.gameMode === 'listening'
      ? 'listening'
      : merged.gameMode === 'quiz'
      ? 'quiz'
      : 'guess';
  return {
    matchFormat: merged.matchFormat === 'solo' ? 'solo' : 'teams',
    teamCount: Math.max(2, Math.min(6, Number(merged.teamCount) || 4)),
    optionCount: merged.optionCount === 6 ? 6 : 4,
    questionOrder: merged.questionOrder === 'ordered' ? 'ordered' : 'random',
    maxRounds: Math.max(0, Math.min(500, Number(merged.maxRounds) || 0)),
    roundTimerSec: Math.max(0, Math.min(120, Number(merged.roundTimerSec) || 0)),
    autoAdvanceScoreboard: merged.autoAdvanceScoreboard !== false,
    scoreboardPauseSec: Math.max(2, Math.min(20, Number(merged.scoreboardPauseSec) || 5)),
    autoRevealWhenAllAnswered: Boolean(merged.autoRevealWhenAllAnswered),
    gameMode,
  };
}

function sanitizeCards(raw?: unknown): MagicBallCard[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return STARTER_MAGIC_BALL_CARDS;
  }
  const clean: MagicBallCard[] = [];
  raw.forEach((item: any, idx: number) => {
    if (!item || typeof item !== 'object') return;
    const isListeningCard = Boolean(item.isListeningCard);
    const audioTranscript = item.audioTranscript
      ? String(item.audioTranscript).trim()
      : '';
    const customOptions = Array.isArray(item.customOptions)
      ? item.customOptions.map((o: any) => String(o || '').trim()).filter(Boolean).slice(0, 6)
      : undefined;
    const optionImages = Array.isArray(item.optionImages)
      ? item.optionImages.map((o: any) => String(o || '').trim()).slice(0, 6)
      : undefined;
    let correctOptionIndex =
      typeof item.correctOptionIndex === 'number' &&
      customOptions &&
      item.correctOptionIndex >= 0 &&
      item.correctOptionIndex < customOptions.length
        ? item.correctOptionIndex
        : undefined;
    const rawWord = String(item.word || '').trim();
    const word =
      rawWord ||
      audioTranscript ||
      (customOptions && typeof correctOptionIndex === 'number'
        ? customOptions[correctOptionIndex]
        : customOptions?.[0] || '');
    if (!word) return;
    if (customOptions && typeof correctOptionIndex !== 'number') {
      const idxMatch = customOptions.findIndex(
        (opt) => opt.toLowerCase() === word.toLowerCase()
      );
      if (idxMatch >= 0) correctOptionIndex = idxMatch;
    }
    const questionText = item.questionText ? String(item.questionText).trim() : '';
    const questionImage = item.questionImage ? String(item.questionImage).trim() : '';
    const isQuestionCard = Boolean(
      !isListeningCard && item.isQuestionCard && customOptions && customOptions.length >= 2
    );
    const rawDur = Number(item.audioDurationSec);
    const audioDurationSec =
      Number.isFinite(rawDur) && rawDur > 0 ? Math.min(60, Math.max(2, rawDur)) : undefined;
    clean.push({
      id: String(item.id || `card_${idx + 1}`),
      word,
      media: String(item.media || '').trim(),
      clueText: item.clueText ? String(item.clueText).trim() : questionText,
      questionText: questionText || undefined,
      questionImage: questionImage || undefined,
      speakText: String(item.speakText || audioTranscript || questionText || word).trim(),
      customOptions: customOptions && customOptions.length >= 2 ? customOptions : undefined,
      optionImages: optionImages && optionImages.some(Boolean) ? optionImages : undefined,
      correctOptionIndex,
      isQuestionCard,
      ...(isListeningCard
        ? {
            isListeningCard: true,
            audioTranscript: audioTranscript || word,
            audioDurationSec: audioDurationSec ?? 4,
            ieltsSection: item.ieltsSection ? String(item.ieltsSection).trim() : undefined,
            ieltsTopic: item.ieltsTopic ? String(item.ieltsTopic).trim() : undefined,
          }
        : {}),
    });
  });
  if (clean.length >= 1 && (clean.some((c) => c.isQuestionCard) || clean.some((c) => c.isListeningCard))) {
    return clean;
  }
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
    lastRoundPoints: 0,
    isFastestLastRound: false,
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
  optionCount: 4 | 6,
  gameMode: 'guess' | 'quiz' | 'listening'
): { options: MagicBallOption[]; correctOptionId: string } {
  // Strict Question Mode: preserve the teacher's exact choices and exact correct answer
  if (
    (gameMode === 'quiz' || target.isQuestionCard) &&
    Array.isArray(target.customOptions) &&
    target.customOptions.length >= 2
  ) {
    const rawOpts = target.customOptions.slice(0, 6);
    const optImgs = Array.isArray(target.optionImages) ? target.optionImages : [];

    let safeCorrectIdx =
      typeof target.correctOptionIndex === 'number' &&
      target.correctOptionIndex >= 0 &&
      target.correctOptionIndex < rawOpts.length
        ? target.correctOptionIndex
        : rawOpts.findIndex((label) => label.toLowerCase() === target.word.toLowerCase());

    if (safeCorrectIdx < 0) {
      safeCorrectIdx = 0;
    }

    const options: MagicBallOption[] = rawOpts.map((label, idx) => ({
      id: `opt_${idx}`,
      label,
      ...(optImgs[idx] ? { image: optImgs[idx] } : {}),
    }));

    return {
      options,
      correctOptionId: `opt_${safeCorrectIdx}`,
    };
  }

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
  room.fastestWinnerId = null;
  room.fastestWinnerName = null;
  room.fastestAnswerMs = null;
  room.teams.forEach((t) => {
    t.wonLastRound = false;
    t.lastRoundPoints = 0;
    t.isFastestLastRound = false;
    t.chosenOptionId = null;
  });
  room.players.forEach((p) => {
    p.wonLastRound = false;
    p.lastRoundPoints = 0;
    p.isFastestLastRound = false;
    p.lastAnswerCorrect = false;
    p.lastAnswerMs = null;
    p.listeningResult = null;
  });

  const target = room.deck[roundIdx];
  if (!target) {
    room.phase = 'CHAMPION';
    room.updatedAt = now;
    return;
  }

  if (room.settings.gameMode === 'listening') {
    room.roundOptions = [];
    room.correctOptionId = null;
    room.audioPlaySeq = 0;
    room.phaseEndsAt = 0;
    room.listeningTimerRunning = false;
    room.listeningTimerRemainingMs = room.listeningTimerDurationSec * 1000;
    room.listeningTimeUp = false;
    room.botAnswerTimers = [];
    const expectedSentence = String(target.audioTranscript || target.word || '').trim();
    const expectedWords = expectedSentence.split(/\s+/).filter(Boolean);
    room.players.forEach((player) => {
      if (!player.isBot) return;
      // Bots drop 0–2 words occasionally for realistic classroom leaderboard demo
      const missCount = Math.random() < 0.35 ? 0 : Math.min(2, Math.floor(Math.random() * 2) + 1);
      const botWords = [...expectedWords];
      for (let k = 0; k < missCount && botWords.length > 2; k++) {
        const dropIdx = Math.floor(Math.random() * botWords.length);
        botWords.splice(dropIdx, 1);
      }
      const delayMs = 2000 + Math.floor(Math.random() * 2600);
      room.botAnswerTimers.push({
        playerId: player.id,
        fireAt: now + delayMs,
        optionId: 'listening',
        typedText: botWords.join(' '),
      });
    });
    room.updatedAt = now;
    return;
  }

  const built = buildRoundOptions(
    target,
    room.allCards,
    room.settings.optionCount,
    room.settings.gameMode
  );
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
  // In listening mode keep REVEAL open until Host clicks Next / Leaderboard so students can study every word
  room.phaseEndsAt = room.settings.gameMode === 'listening' ? 0 : now + REVEAL_DURATION_MS;
  room.listeningTimerRunning = false;
  room.roundWinnerIds = [];
  room.roundTeamWinnerIds = [];
  room.fastestWinnerId = null;
  room.fastestWinnerName = null;
  room.fastestAnswerMs = null;

  const correctId = room.correctOptionId;

  // Reset per-round flags
  room.teams.forEach((team) => {
    team.wonLastRound = false;
    team.lastRoundPoints = 0;
    team.isFastestLastRound = false;
    team.chosenOptionId = null;
  });
  room.players.forEach((player) => {
    player.wonLastRound = false;
    player.lastRoundPoints = 0;
    player.isFastestLastRound = false;
    player.lastAnswerCorrect = false;
    player.lastAnswerMs = null;
    player.listeningResult = null;
  });

  // LISTENING DICTATION MODE (Cambridge IELTS Listening):
  // Award +1 point per correctly matched word using LCS alignment.
  if (room.settings.gameMode === 'listening') {
    const target = room.deck[room.roundIndex];
    const expected = String(target?.audioTranscript || target?.word || '').trim();
    room.players.forEach((player) => {
      const ans = room.answers.get(player.id);
      const typed = ans?.typedText || '';
      const result = scoreDictationWords(typed, expected);
      player.listeningResult = result;
      if (ans) {
        player.answeredCount += 1;
        player.lastAnswerMs = Math.max(0, ans.answeredAt - room.roundStartedAt);
      }
      if (result.correctWordsCount > 0) {
        player.score += result.correctWordsCount;
        player.correctCount += result.correctWordsCount;
        player.lastRoundPoints = result.correctWordsCount;
        player.wonLastRound = true;
        room.roundWinnerIds.push(player.id);
      }
      player.lastAnswerCorrect = result.allCorrect;
      if (room.settings.matchFormat === 'teams' && player.teamId && result.correctWordsCount > 0) {
        const team = room.teams.find((t) => t.id === player.teamId);
        if (team) {
          team.score += result.correctWordsCount;
          team.lastRoundPoints += result.correctWordsCount;
          team.wonLastRound = true;
          if (!room.roundTeamWinnerIds.includes(team.id)) {
            room.roundTeamWinnerIds.push(team.id);
          }
        }
      }
    });
    room.updatedAt = now;
    return;
  }

  // QUIZ MODE (Questions Made With Answer):
  // Strict correct answer grading; FASTEST correct player gets +100, incorrect gets 0 (nothing).
  if (room.settings.gameMode === 'quiz') {
    const correctEntries: Array<{
      player: InternalPlayer;
      answeredAt: number;
      elapsedMs: number;
    }> = [];

    room.players.forEach((player) => {
      const ans = room.answers.get(player.id);
      if (!ans) return;
      player.answeredCount += 1;
      const elapsedMs = Math.max(0, ans.answeredAt - room.roundStartedAt);
      player.lastAnswerMs = elapsedMs;
      if (correctId && ans.optionId === correctId) {
        player.correctCount += 1;
        player.lastAnswerCorrect = true;
        correctEntries.push({ player, answeredAt: ans.answeredAt, elapsedMs });
      } else {
        player.lastAnswerCorrect = false;
        player.lastRoundPoints = 0;
      }
    });

    correctEntries.sort((a, b) => a.answeredAt - b.answeredAt);

    const fastest = correctEntries[0];
    if (fastest) {
      fastest.player.score += 100;
      fastest.player.wonLastRound = true;
      fastest.player.isFastestLastRound = true;
      fastest.player.lastRoundPoints = 100;
      room.roundWinnerIds = [fastest.player.id];
      room.fastestWinnerId = fastest.player.id;
      room.fastestWinnerName = fastest.player.name;
      room.fastestAnswerMs = fastest.elapsedMs;

      if (room.settings.matchFormat === 'teams' && fastest.player.teamId) {
        const winningTeam = room.teams.find((t) => t.id === fastest.player.teamId);
        if (winningTeam) {
          winningTeam.score += 100;
          winningTeam.wonLastRound = true;
          winningTeam.isFastestLastRound = true;
          winningTeam.lastRoundPoints = 100;
          winningTeam.chosenOptionId = correctId;
          room.roundTeamWinnerIds = [winningTeam.id];
        }
      }
    }

    // Record each team's most-common or earliest choice for display clarity in teams mode
    if (room.settings.matchFormat === 'teams') {
      for (const team of room.teams) {
        if (team.chosenOptionId) continue;
        const members = Array.from(room.players.values()).filter((p) => p.teamId === team.id);
        const firstAns = members
          .map((m) => room.answers.get(m.id))
          .filter((a): a is InternalAnswer => Boolean(a))
          .sort((a, b) => a.answeredAt - b.answeredAt)[0];
        if (firstAns) {
          team.chosenOptionId = firstAns.optionId;
        }
      }
    }

    room.updatedAt = now;
    return;
  }

  // GUESS MODE (Preloaded Topics): keep original guessing mechanic (+1 pt per correct guess)
  if (room.settings.matchFormat === 'teams') {
    for (const team of room.teams) {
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
        team.lastRoundPoints = 1;
        room.roundTeamWinnerIds.push(team.id);
      }

      members.forEach((m) => {
        const ans = room.answers.get(m.id);
        if (ans) {
          m.answeredCount += 1;
          m.lastAnswerMs = Math.max(0, ans.answeredAt - room.roundStartedAt);
          if (ans.optionId === correctId) {
            m.correctCount += 1;
            m.score += 1;
            m.wonLastRound = true;
            m.lastAnswerCorrect = true;
            m.lastRoundPoints = 1;
            room.roundWinnerIds.push(m.id);
          } else {
            m.wonLastRound = false;
            m.lastAnswerCorrect = false;
            m.lastRoundPoints = 0;
          }
        }
      });
    }
  } else {
    room.players.forEach((player) => {
      const ans = room.answers.get(player.id);
      if (ans) {
        player.answeredCount += 1;
        player.lastAnswerMs = Math.max(0, ans.answeredAt - room.roundStartedAt);
        if (ans.optionId === correctId) {
          player.score += 1;
          player.correctCount += 1;
          player.wonLastRound = true;
          player.lastAnswerCorrect = true;
          player.lastRoundPoints = 1;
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
    // In listening mode with continuous play (maxRounds === 0), keep cycling clips until the Host ends the game
    if (room.settings.gameMode === 'listening' && room.settings.maxRounds === 0 && room.allCards.length > 0) {
      room.deck = buildDeck(room.allCards, room.settings);
      beginQuestionRound(room, 0, now);
      return;
    }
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
  const cards = sanitizeCards(payload?.cards);
  const settings = sanitizeSettings(payload?.settings);
  if (isMagicBallListeningDeck(cards) || payload?.settings?.gameMode === 'listening') {
    settings.gameMode = 'listening';
    settings.matchFormat = 'solo';
  } else if (cards.some((c) => c.isQuestionCard) && payload?.settings?.gameMode !== 'guess') {
    settings.gameMode = 'quiz';
  }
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
    fastestWinnerId: null,
    fastestWinnerName: null,
    fastestAnswerMs: null,
    audioPlaySeq: 0,
    audioSpeed: 1,
    listeningTimerDurationSec: 30,
    listeningTimerRunning: false,
    listeningTimerRemainingMs: 30 * 1000,
    listeningTimeUp: false,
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
  const isValidClientId = /^mbp_[a-zA-Z0-9_]{6,48}$/.test(existingId);
  const playerId =
    existingId && (room.players.has(existingId) || isValidClientId)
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
    lastRoundPoints: existing?.lastRoundPoints ?? 0,
    isFastestLastRound: existing?.isFastestLastRound ?? false,
    lastAnswerCorrect: existing?.lastAnswerCorrect ?? false,
    lastAnswerMs: existing?.lastAnswerMs ?? null,
    listeningResult: existing?.listeningResult ?? null,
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
  optionId: string,
  typedText?: string
): MagicBallRoomPublicState | null {
  const code = normalizeMagicBallCode(rawCode);
  const room = rooms.get(code);
  if (!room || room.closed || room.phase !== 'QUESTION') return null;
  if (!room.players.has(playerId)) return null;

  const now = Date.now();

  if (room.settings.gameMode === 'listening') {
    const cleanText = String(typedText ?? '').trim().slice(0, 240);
    if (!cleanText) return null;
    // Allow students to edit & re-submit their draft until Host clicks Check
    room.answers.set(playerId, {
      playerId,
      optionId: 'listening',
      typedText: cleanText,
      answeredAt: now,
    });
    room.updatedAt = now;
    return serializeMagicBallRoom(code, false, playerId);
  }

  if (!room.roundOptions.some((o) => o.id === optionId)) return null;
  if (room.answers.has(playerId)) {
    return serializeMagicBallRoom(code, false, playerId);
  }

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
        t.lastRoundPoints = 0;
        t.isFastestLastRound = false;
        t.chosenOptionId = null;
      });
      room.players.forEach((p) => {
        p.score = 0;
        p.correctCount = 0;
        p.answeredCount = 0;
        p.wonLastRound = false;
        p.lastRoundPoints = 0;
        p.isFastestLastRound = false;
        p.lastAnswerCorrect = false;
        p.lastAnswerMs = null;
        p.listeningResult = null;
      });
      room.deck = buildDeck(room.allCards, room.settings);
      beginQuestionRound(room, 0, now);
      break;
    }

    case 'play_audio': {
      const requestedSpeed = Number(payload?.speed);
      if (requestedSpeed === 0.75 || requestedSpeed === 1 || requestedSpeed === 1.25) {
        room.audioSpeed = requestedSpeed;
      }
      room.audioPlaySeq += 1;
      room.updatedAt = now;
      break;
    }

    case 'set_listening_timer': {
      if (room.settings.gameMode === 'listening') {
        const rawSec = Math.round(Number(payload?.seconds));
        const clampedSec = Math.max(5, Math.min(60, Number.isFinite(rawSec) ? rawSec : 30));
        room.listeningTimerDurationSec = clampedSec;
        if (room.phase === 'QUESTION') {
          if (room.listeningTimerRunning) {
            room.listeningTimerRemainingMs = clampedSec * 1000;
            room.phaseEndsAt = now + clampedSec * 1000;
            room.listeningTimeUp = false;
          } else {
            room.listeningTimerRemainingMs = clampedSec * 1000;
            room.phaseEndsAt = 0;
            room.listeningTimeUp = false;
          }
        } else {
          room.listeningTimerRemainingMs = clampedSec * 1000;
        }
        room.updatedAt = now;
      }
      break;
    }

    case 'start_listening_timer': {
      if (room.settings.gameMode === 'listening' && room.phase === 'QUESTION') {
        const requestedSec = Number(payload?.seconds);
        if (Number.isFinite(requestedSec) && requestedSec >= 5) {
          room.listeningTimerDurationSec = Math.max(5, Math.min(60, Math.round(requestedSec)));
        }
        const remainingMs =
          room.listeningTimeUp || room.listeningTimerRemainingMs <= 500
            ? room.listeningTimerDurationSec * 1000
            : Math.min(60 * 1000, room.listeningTimerRemainingMs);
        room.listeningTimerRemainingMs = remainingMs;
        room.listeningTimerRunning = true;
        room.listeningTimeUp = false;
        room.phaseEndsAt = now + remainingMs;
        room.updatedAt = now;
      }
      break;
    }

    case 'pause_listening_timer': {
      if (room.settings.gameMode === 'listening' && room.phase === 'QUESTION') {
        if (room.listeningTimerRunning && room.phaseEndsAt > now) {
          room.listeningTimerRemainingMs = Math.max(0, room.phaseEndsAt - now);
        }
        room.listeningTimerRunning = false;
        room.phaseEndsAt = 0;
        room.updatedAt = now;
      }
      break;
    }

    case 'reset_listening_timer': {
      if (room.settings.gameMode === 'listening' && room.phase === 'QUESTION') {
        room.listeningTimerRunning = false;
        room.listeningTimeUp = false;
        room.listeningTimerRemainingMs = room.listeningTimerDurationSec * 1000;
        room.phaseEndsAt = 0;
        room.updatedAt = now;
      }
      break;
    }

    case 'check_listening': {
      if (room.settings.gameMode === 'listening' && room.phase === 'QUESTION') {
        room.botAnswerTimers = [];
        room.listeningTimerRunning = false;
        room.phaseEndsAt = 0;
        resolveRevealPhase(room, now);
      }
      break;
    }

    case 'skip_round': {
      if (room.phase === 'QUESTION' || room.phase === 'REVEAL' || room.phase === 'SCOREBOARD') {
        room.botAnswerTimers = [];
        advanceAfterScoreboard(room, now);
      }
      break;
    }

    case 'prev_round': {
      if (room.roundIndex > 0 && (room.phase === 'QUESTION' || room.phase === 'REVEAL')) {
        beginQuestionRound(room, room.roundIndex - 1, now);
      }
      break;
    }

    case 'show_ball':
    case 'reveal_now': {
      if (room.phase === 'QUESTION') {
        if (room.settings.gameMode === 'listening') {
          room.botAnswerTimers = [];
          resolveRevealPhase(room, now);
        } else {
          startCountdownPhase(room, now);
        }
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
        t.lastRoundPoints = 0;
        t.isFastestLastRound = false;
        t.chosenOptionId = null;
      });
      room.players.forEach((p) => {
        p.score = 0;
        p.correctCount = 0;
        p.answeredCount = 0;
        p.wonLastRound = false;
        p.lastRoundPoints = 0;
        p.isFastestLastRound = false;
        p.lastAnswerCorrect = false;
        p.lastAnswerMs = null;
        p.listeningResult = null;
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
                typedText: bt.typedText,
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

      if (room.settings.autoRevealWhenAllAnswered && room.settings.gameMode !== 'listening') {
        const units = getActiveUnitsInfo(room);
        if (units.allUnitsAnswered && units.totalActiveUnitsCount > 0) {
          startCountdownPhase(room, now);
          dirty = true;
        }
      }

      if (room.phase === 'QUESTION' && room.phaseEndsAt > 0 && now >= room.phaseEndsAt) {
        if (room.settings.gameMode === 'listening') {
          // Time is up: lock students' inputs & trigger automatic submission of their current typed text,
          // keeping the round in QUESTION so the teacher can inspect hidden/shown submissions and click Check & Show Answer.
          room.listeningTimerRunning = false;
          room.listeningTimerRemainingMs = 0;
          room.phaseEndsAt = 0;
          room.listeningTimeUp = true;
          room.updatedAt = now;
        } else {
          startCountdownPhase(room, now);
        }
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
      if (room.phaseEndsAt > 0 && now >= room.phaseEndsAt) {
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
    const canSeeTyped = isHost || isRevealed || (viewerPlayerId && viewerPlayerId === p.id);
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
      lastRoundPoints: isRevealed ? p.lastRoundPoints : 0,
      isFastestLastRound: isRevealed ? p.isFastestLastRound : false,
      lastAnswerCorrect: isRevealed ? p.lastAnswerCorrect : false,
      lastAnswerMs: isRevealed ? p.lastAnswerMs : null,
      typedAnswer: canSeeTyped ? ans?.typedText || undefined : undefined,
      listeningResult: isRevealed ? p.listeningResult : null,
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
      lastRoundPoints: isRevealed ? t.lastRoundPoints : 0,
      isFastestLastRound: isRevealed ? t.isFastestLastRound : false,
      chosenOptionId: isRevealed ? t.chosenOptionId : null,
    };
  });

  const isListening = room.settings.gameMode === 'listening';
  const roundQuestionText =
    room.settings.gameMode === 'quiz'
      ? currentCard?.questionText || currentCard?.clueText || 'Choose the correct answer!'
      : '';
  const roundQuestionImage =
    room.settings.gameMode === 'quiz' ? currentCard?.questionImage || '' : '';

  return {
    roomCode: room.roomCode,
    title: room.title,
    phase: room.phase,
    gameMode: room.settings.gameMode,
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
    roundClueText: isListening ? '' : currentCard?.clueText || '',
    roundQuestionText,
    roundQuestionImage,
    revealedCard: isRevealed ? currentCard : null,
    correctOptionId: isRevealed ? room.correctOptionId : null,
    fastestWinnerId: isRevealed ? room.fastestWinnerId : null,
    fastestWinnerName: isRevealed ? room.fastestWinnerName : null,
    fastestAnswerMs: isRevealed ? room.fastestAnswerMs : null,
    hostSpeakText: isHost
      ? isListening
        ? currentCard?.audioTranscript || currentCard?.word || ''
        : room.settings.gameMode === 'quiz'
        ? roundQuestionText
        : currentCard?.speakText || currentCard?.word || ''
      : undefined,
    listeningTranscript:
      isListening && (isHost || isRevealed)
        ? currentCard?.audioTranscript || currentCard?.word || ''
        : undefined,
    audioDurationSec: isListening ? Math.max(2, Number(currentCard?.audioDurationSec) || 4.5) : undefined,
    audioPlaySeq: isListening ? room.audioPlaySeq : undefined,
    audioSpeed: isListening ? room.audioSpeed : undefined,
    listeningTimerDurationSec: isListening ? room.listeningTimerDurationSec : undefined,
    listeningTimerRunning: isListening ? room.listeningTimerRunning : undefined,
    listeningTimerRemainingSec: isListening
      ? room.listeningTimerRunning && room.phaseEndsAt > now
        ? Math.ceil((room.phaseEndsAt - now) / 1000)
        : Math.ceil(Math.max(0, room.listeningTimerRemainingMs) / 1000)
      : undefined,
    listeningTimeUp: isListening ? room.listeningTimeUp : undefined,
    ieltsSection: isListening ? currentCard?.ieltsSection || '' : undefined,
    ieltsTopic: isListening ? currentCard?.ieltsTopic || '' : undefined,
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
