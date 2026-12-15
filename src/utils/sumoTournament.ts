import {
  SUMO_CHARACTER_OPTIONS,
  SumoCharacterType,
} from '../components/SumoStadiumEnvironment';

export interface TournamentParticipant {
  id: string;
  name: string;
  seed: number;
}

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  matchIndex: number;
  side: 'left' | 'right' | 'final';
  roundLabel: string;
  matchNumber: number;
  playerA: TournamentParticipant | null;
  playerB: TournamentParticipant | null;
  fighterA: SumoCharacterType | null;
  fighterB: SumoCharacterType | null;
  winnerId: string | null;
  winnerSide: 'left' | 'right' | null;
  isBye: boolean;
  status: 'pending' | 'ready' | 'completed';
  pointsA?: number;
  pointsB?: number;
  hpA?: number;
  hpB?: number;
  nextMatchId: string | null;
  nextSlot: 'A' | 'B' | null;
}

export interface TournamentAdvancementEvent {
  id: string;
  fromMatchId: string;
  viaByeMatchId: string | null;
  toMatchId: string | null;
  toSlot: 'A' | 'B' | null;
  winner: TournamentParticipant;
  winnerFighter: SumoCharacterType | null;
  fromRoundLabel: string;
  toRoundLabel: string | null;
  nextMatchId: string | null;
  isChampion: boolean;
  timestamp: number;
}

export interface TournamentBracketState {
  id: string;
  classId?: string;
  classKey?: string;
  className: string;
  participants: TournamentParticipant[];
  bracketSize: number;
  totalRounds: number;
  rounds: TournamentMatch[][];
  activeMatchId: string | null;
  champion: TournamentParticipant | null;
  championFighter: SumoCharacterType | null;
  completedPlayableCount: number;
  totalPlayableCount: number;
  createdAt: number;
  updatedAt?: number;
}

function shortStableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Generates a Firestore-safe document ID (^[a-zA-Z0-9_-]+$, <= 100 chars)
 * uniquely identifying either a saved class (by classId) or a custom tournament title.
 */
export function makeTournamentClassKey(
  classId?: string | null,
  className?: string | null
): string {
  const rawId = (classId || '').trim();
  if (rawId) {
    const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 80);
    if (clean === rawId && clean.length > 0) {
      return `cls_${clean}`;
    }
    const prefix = clean.slice(0, 64) || 'class';
    return `cls_${prefix}_${shortStableHash(rawId)}`;
  }

  const normalizedName = (className || 'Class Tournament').trim().toLowerCase();
  const slug = normalizedName
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  const hash = shortStableHash(normalizedName || 'default');
  return `custom_${slug || 'roster'}_${hash}`;
}

export function getFighterDisplayName(fighterId: SumoCharacterType | null): string {
  if (!fighterId) return 'Random';
  const found = SUMO_CHARACTER_OPTIONS.find((c) => c.id === fighterId);
  return found ? found.name : fighterId;
}

export function pickDistinctRandomFighters(
  excludeA?: SumoCharacterType | null,
  excludeB?: SumoCharacterType | null
): [SumoCharacterType, SumoCharacterType] {
  const pool = SUMO_CHARACTER_OPTIONS.map((c) => c.id);
  if (pool.length < 2) {
    return ['warrior_mouse', 'fighter'];
  }

  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  let first = shuffled[0];
  let second = shuffled[1];

  if (
    pool.length >= 4 &&
    ((first === excludeA && second === excludeB) ||
      (first === excludeB && second === excludeA))
  ) {
    first = shuffled[2];
    second = shuffled[3];
  }

  return [first, second];
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRoundLabel(
  roundIndex: number,
  totalRounds: number,
  contendersInRound: number
): string {
  const roundsFromFinal = totalRounds - 1 - roundIndex;
  if (roundsFromFinal === 0) return 'Grand Final';
  if (roundsFromFinal === 1 && contendersInRound <= 4) return 'Semifinals';
  if (roundsFromFinal === 2 && contendersInRound <= 8) return 'Quarterfinals';
  return `Round ${roundIndex + 1}`;
}

function findNextPlayableMatchId(rounds: TournamentMatch[][]): string | null {
  for (let r = 0; r < rounds.length; r++) {
    for (let m = 0; m < rounds[r].length; m++) {
      const match = rounds[r][m];
      if (!match.isBye && match.status === 'ready') {
        return match.id;
      }
    }
  }
  return null;
}

export function findMatchById(
  state: TournamentBracketState | null,
  matchId: string | null
): TournamentMatch | null {
  if (!state || !matchId) return null;
  for (const round of state.rounds) {
    for (const match of round) {
      if (match.id === matchId) return match;
    }
  }
  return null;
}

/**
 * Pure Power-of-2 Symmetric Tournament Bracket Builder (Zero Lucky Byes)
 *
 * Pads any class size up to the next power of 2 (2, 4, 8, 16, 32, 64) split into
 * two 100% symmetric Left & Right conferences. Any extra slots needed to make the
 * bracket even are left as interactive "+ Add Fighter" slots in Round 1 (at most 1
 * open slot per Round-1 match, never on Match 1) so there are ZERO Lucky Byes anywhere.
 */
export function buildTournamentBracket(
  rawNames: string[],
  className: string,
  classId?: string
): TournamentBracketState {
  const cleanClassName = className.trim() || 'Class Tournament';
  const cleanClassId = classId?.trim() || undefined;
  const classKey = makeTournamentClassKey(cleanClassId, cleanClassName);
  const now = Date.now();
  const cleanedNames = rawNames
    .map((n) => n.trim())
    .filter((n) => n.length > 0)
    .slice(0, 64);

  const shuffledNames = shuffleArray(cleanedNames);
  const participants: TournamentParticipant[] = shuffledNames.map((name, idx) => ({
    id: `p-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    seed: idx + 1,
  }));

  const count = Math.max(2, participants.length);

  // Next power of 2 >= count (2, 4, 8, 16, 32, 64) -> zero Lucky Byes in every round!
  let bracketSize = 2;
  while (bracketSize < count && bracketSize < 64) {
    bracketSize *= 2;
  }

  // Special case: 2 slots -> single Grand Final match
  if (bracketSize === 2) {
    const [fA, fB] = pickDistinctRandomFighters();
    const hasBoth = Boolean(participants[0] && participants[1]);
    const finalMatch: TournamentMatch = {
      id: 'r0-final',
      roundIndex: 0,
      matchIndex: 0,
      side: 'final',
      roundLabel: 'Grand Final',
      matchNumber: 1,
      playerA: participants[0] || null,
      playerB: participants[1] || null,
      fighterA: hasBoth ? fA : null,
      fighterB: hasBoth ? fB : null,
      winnerId: null,
      winnerSide: null,
      isBye: false,
      status: hasBoth ? 'ready' : 'pending',
      nextMatchId: null,
      nextSlot: null,
    };

    return {
      id: `tourney-${now}`,
      classId: cleanClassId,
      classKey,
      className: cleanClassName,
      participants,
      bracketSize,
      totalRounds: 1,
      rounds: [[finalMatch]],
      activeMatchId: finalMatch.status === 'ready' ? finalMatch.id : null,
      champion: null,
      championFighter: null,
      completedPlayableCount: 0,
      totalPlayableCount: 1,
      createdAt: now,
      updatedAt: now,
    };
  }

  const totalRounds = Math.round(Math.log2(bracketSize));
  const conferenceRoundsCount = totalRounds - 1;
  const confR1Matches = bracketSize / 4; // Exact power of 2 matches per side in Round 1

  const finalRoundIndex = totalRounds - 1;
  const grandFinal: TournamentMatch = {
    id: `r${finalRoundIndex}-final`,
    roundIndex: finalRoundIndex,
    matchIndex: 0,
    side: 'final',
    roundLabel: 'Grand Final',
    matchNumber: 0,
    playerA: null,
    playerB: null,
    fighterA: null,
    fighterB: null,
    winnerId: null,
    winnerSide: null,
    isBye: false,
    status: 'pending',
    nextMatchId: null,
    nextSlot: null,
  };

  // Build one pure binary-tree conference (Left or Right)
  const buildSymmetricConference = (
    side: 'left' | 'right',
    finalSlot: 'A' | 'B'
  ): TournamentMatch[][] => {
    const confRounds: TournamentMatch[][] = [];

    for (let r = 0; r < conferenceRoundsCount; r++) {
      const slotCount = confR1Matches / Math.pow(2, r);
      const totalContendersInRound = bracketSize / Math.pow(2, r);
      const roundLabel = getRoundLabel(r, totalRounds, totalContendersInRound);
      const roundMatches: TournamentMatch[] = [];

      for (let m = 0; m < slotCount; m++) {
        roundMatches.push({
          id: `${side}-r${r}-m${m}`,
          roundIndex: r,
          matchIndex: m,
          side,
          roundLabel,
          matchNumber: 0,
          playerA: null,
          playerB: null,
          fighterA: null,
          fighterB: null,
          winnerId: null,
          winnerSide: null,
          isBye: false,
          status: 'pending',
          nextMatchId: null,
          nextSlot: null,
        });
      }
      confRounds.push(roundMatches);
    }

    // Strict 2-to-1 binary wiring within this conference
    for (let r = 0; r < confRounds.length - 1; r++) {
      const curRound = confRounds[r];
      const nextRound = confRounds[r + 1];
      for (let nmIdx = 0; nmIdx < nextRound.length; nmIdx++) {
        const parent = nextRound[nmIdx];
        const childA = curRound[nmIdx * 2];
        const childB = curRound[nmIdx * 2 + 1];
        if (childA) {
          childA.nextMatchId = parent.id;
          childA.nextSlot = 'A';
        }
        if (childB) {
          childB.nextMatchId = parent.id;
          childB.nextSlot = 'B';
        }
      }
    }

    const confChampionMatch = confRounds[confRounds.length - 1]?.[0];
    if (confChampionMatch) {
      confChampionMatch.nextMatchId = grandFinal.id;
      confChampionMatch.nextSlot = finalSlot;
    }

    return confRounds;
  };

  const leftConfRounds = buildSymmetricConference('left', 'A');
  const rightConfRounds = buildSymmetricConference('right', 'B');

  // Distribute open "+ Add Fighter" slots evenly across Round 1 (at most 1 per match,
  // never on Match 1 so the first pair is always ready to start immediately!)
  const totalR1Matches = confR1Matches * 2;
  const openSlotCount = Math.max(0, bracketSize - participants.length);

  // Order candidate matches from bottom of Right/Left alternating upward so Match 0 stays full
  const candidateOrder: TournamentMatch[] = [];
  for (let offset = confR1Matches - 1; offset >= 0; offset--) {
    if (rightConfRounds[0]?.[offset]) candidateOrder.push(rightConfRounds[0][offset]);
    if (offset > 0 && leftConfRounds[0]?.[offset]) {
      candidateOrder.push(leftConfRounds[0][offset]);
    }
  }
  if (leftConfRounds[0]?.[0]) {
    candidateOrder.push(leftConfRounds[0][0]);
  }

  const openMatchIds = new Set<string>(
    candidateOrder.slice(0, Math.min(openSlotCount, totalR1Matches)).map((m) => m.id)
  );

  // Populate all Round-1 matches (every match gets playerA; non-open matches also get playerB)
  const allR1Matches = [...(leftConfRounds[0] || []), ...(rightConfRounds[0] || [])];
  let pCursor = 0;
  for (const match of allR1Matches) {
    match.playerA = participants[pCursor++] || null;
    if (!openMatchIds.has(match.id)) {
      match.playerB = participants[pCursor++] || null;
    } else {
      match.playerB = null;
    }

    if (match.playerA && match.playerB) {
      const [fA, fB] = pickDistinctRandomFighters();
      match.fighterA = fA;
      match.fighterB = fB;
      match.status = 'ready';
    } else {
      match.status = 'pending';
    }
  }

  // Assemble combined rounds array
  const rounds: TournamentMatch[][] = [];
  for (let r = 0; r < conferenceRoundsCount; r++) {
    const combined: TournamentMatch[] = [
      ...(leftConfRounds[r] || []),
      ...(rightConfRounds[r] || []),
    ];
    combined.forEach((m, idx) => {
      m.matchIndex = idx;
    });
    rounds.push(combined);
  }
  rounds.push([grandFinal]);

  // Number all matches cleanly in round order
  let playableNumber = 0;
  for (let r = 0; r < rounds.length; r++) {
    for (const match of rounds[r]) {
      playableNumber += 1;
      match.matchNumber = playableNumber;
    }
  }

  const activeMatchId = findNextPlayableMatchId(rounds);

  return {
    id: `tourney-${now}`,
    classId: cleanClassId,
    classKey,
    className: cleanClassName,
    participants,
    bracketSize,
    totalRounds,
    rounds,
    activeMatchId,
    champion: null,
    championFighter: null,
    completedPlayableCount: 0,
    totalPlayableCount: playableNumber,
    createdAt: now,
    updatedAt: now,
  };
}

export function recordTournamentMatchWinner(
  state: TournamentBracketState,
  matchId: string,
  winnerSide: 'left' | 'right',
  stats?: { pointsA?: number; pointsB?: number; hpA?: number; hpB?: number }
): {
  nextState: TournamentBracketState;
  winnerParticipant: TournamentParticipant | null;
  winnerFighter: SumoCharacterType | null;
  nextMatch: TournamentMatch | null;
  isTournamentComplete: boolean;
  advancementEvent: TournamentAdvancementEvent | null;
} {
  const clonedRounds: TournamentMatch[][] = state.rounds.map((round) =>
    round.map((m) => ({ ...m }))
  );

  const findInCloned = (id: string | null): TournamentMatch | null => {
    if (!id) return null;
    for (const round of clonedRounds) {
      const found = round.find((m) => m.id === id);
      if (found) return found;
    }
    return null;
  };

  const target = findInCloned(matchId);
  if (!target) {
    return {
      nextState: state,
      winnerParticipant: null,
      winnerFighter: null,
      nextMatch: findMatchById(state, state.activeMatchId),
      isTournamentComplete: Boolean(state.champion),
      advancementEvent: null,
    };
  }

  const winningParticipant = winnerSide === 'left' ? target.playerA : target.playerB;
  const winningFighter = winnerSide === 'left' ? target.fighterA : target.fighterB;

  if (!winningParticipant) {
    return {
      nextState: state,
      winnerParticipant: null,
      winnerFighter: null,
      nextMatch: findMatchById(state, state.activeMatchId),
      isTournamentComplete: Boolean(state.champion),
      advancementEvent: null,
    };
  }

  target.status = 'completed';
  target.winnerSide = winnerSide;
  target.winnerId = winningParticipant.id;
  if (stats) {
    target.pointsA = stats.pointsA;
    target.pointsB = stats.pointsB;
    target.hpA = stats.hpA;
    target.hpB = stats.hpB;
  }

  let champion = state.champion;
  let championFighter = state.championFighter;
  let viaByeMatchId: string | null = null;
  let finalDestinationMatchId: string | null = null;
  let finalDestinationSlot: 'A' | 'B' | null = null;
  let finalDestinationRoundLabel: string | null = null;

  if (target.nextMatchId && target.nextSlot) {
    let dest = findInCloned(target.nextMatchId);
    let destSlot: 'A' | 'B' = target.nextSlot;

    // If the next slot is a later-round Lucky Bye pass-through, auto-advance smoothly through it
    while (dest && dest.isBye) {
      viaByeMatchId = dest.id;
      dest.playerA = winningParticipant;
      dest.status = 'completed';
      dest.winnerId = winningParticipant.id;
      dest.winnerSide = 'left';

      if (dest.nextMatchId && dest.nextSlot) {
        destSlot = dest.nextSlot;
        dest = findInCloned(dest.nextMatchId);
      } else {
        dest = null;
      }
    }

    if (dest) {
      if (destSlot === 'A') {
        dest.playerA = winningParticipant;
      } else {
        dest.playerB = winningParticipant;
      }

      finalDestinationMatchId = dest.id;
      finalDestinationSlot = destSlot;
      finalDestinationRoundLabel = dest.roundLabel;

      if (dest.playerA && dest.playerB && dest.status === 'pending') {
        const [fA, fB] = pickDistinctRandomFighters();
        dest.fighterA = fA;
        dest.fighterB = fB;
        dest.status = 'ready';
      }
    }
  } else {
    // Grand Final completed!
    champion = winningParticipant;
    championFighter = winningFighter;
  }

  const nextActiveId = champion ? null : findNextPlayableMatchId(clonedRounds);
  const completedPlayableCount = clonedRounds
    .flat()
    .filter((m) => !m.isBye && m.status === 'completed').length;

  const nextState: TournamentBracketState = {
    ...state,
    rounds: clonedRounds,
    activeMatchId: nextActiveId,
    champion,
    championFighter,
    completedPlayableCount,
    updatedAt: Date.now(),
  };

  const advancementEvent: TournamentAdvancementEvent = {
    id: `adv-${matchId}-${Date.now()}`,
    fromMatchId: target.id,
    viaByeMatchId,
    toMatchId: finalDestinationMatchId,
    toSlot: finalDestinationSlot,
    winner: winningParticipant,
    winnerFighter: winningFighter,
    fromRoundLabel: target.roundLabel,
    toRoundLabel: finalDestinationRoundLabel,
    nextMatchId: nextActiveId,
    isChampion: Boolean(champion),
    timestamp: Date.now(),
  };

  return {
    nextState,
    winnerParticipant: winningParticipant,
    winnerFighter: winningFighter,
    nextMatch: findMatchById(nextState, nextActiveId),
    isTournamentComplete: Boolean(champion),
    advancementEvent,
  };
}

export function selectTournamentMatch(
  state: TournamentBracketState,
  matchId: string
): TournamentBracketState {
  const target = findMatchById(state, matchId);
  if (!target || target.status !== 'ready') return state;
  return {
    ...state,
    activeMatchId: matchId,
    updatedAt: Date.now(),
  };
}

export function rerollTournamentMatchFighters(
  state: TournamentBracketState,
  matchId: string
): TournamentBracketState {
  const clonedRounds = state.rounds.map((round) =>
    round.map((m) => {
      if (m.id !== matchId || m.status !== 'ready') return m;
      const [fA, fB] = pickDistinctRandomFighters(m.fighterA, m.fighterB);
      return {
        ...m,
        fighterA: fA,
        fighterB: fB,
      };
    })
  );

  return {
    ...state,
    rounds: clonedRounds,
    updatedAt: Date.now(),
  };
}

export function reshuffleTournamentBracket(
  state: TournamentBracketState
): TournamentBracketState {
  return buildTournamentBracket(
    state.participants.map((p) => p.name),
    state.className,
    state.classId
  );
}

/**
 * Returns all Round-1 matches that currently have an open "+ Add Fighter" slot.
 */
export function getOpenTournamentSlotMatches(
  state: TournamentBracketState | null
): TournamentMatch[] {
  if (!state || !state.rounds[0]) return [];
  return state.rounds[0].filter((m) => !m.playerA || !m.playerB);
}

/**
 * Adds a new fighter into an open Round-1 slot (or the first open slot if matchId is omitted),
 * assigning random 3D fighters and making that match immediately ready to play!
 */
export function addFighterToTournamentMatch(
  state: TournamentBracketState,
  matchId: string | null,
  rawFighterName: string
): TournamentBracketState {
  const cleanName = rawFighterName.trim();
  if (!cleanName) return state;

  const clonedRounds: TournamentMatch[][] = state.rounds.map((round) =>
    round.map((m) => ({ ...m }))
  );

  const round0 = clonedRounds[0] || [];
  const target =
    (matchId ? round0.find((m) => m.id === matchId && (!m.playerA || !m.playerB)) : null) ||
    round0.find((m) => !m.playerA || !m.playerB) ||
    null;

  if (!target) return state;

  const newParticipant: TournamentParticipant = {
    id: `p-added-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    seed: state.participants.length + 1,
  };

  if (!target.playerA) {
    target.playerA = newParticipant;
  } else if (!target.playerB) {
    target.playerB = newParticipant;
  } else {
    return state;
  }

  if (target.playerA && target.playerB && target.status === 'pending') {
    const [fA, fB] = pickDistinctRandomFighters();
    target.fighterA = fA;
    target.fighterB = fB;
    target.status = 'ready';
  }

  const nextActiveId = state.activeMatchId || findNextPlayableMatchId(clonedRounds);

  return {
    ...state,
    participants: [...state.participants, newParticipant],
    rounds: clonedRounds,
    activeMatchId: nextActiveId,
    updatedAt: Date.now(),
  };
}

/**
 * Auto-fills all remaining open "+ Add Fighter" slots with custom challenger names
 * (e.g. Teacher, Wildcard 1, Wildcard 2...) so every Round-1 match is immediately ready.
 */
export function autoFillOpenTournamentSlots(
  state: TournamentBracketState
): TournamentBracketState {
  const openMatches = getOpenTournamentSlotMatches(state);
  if (openMatches.length === 0) return state;

  const existingLower = new Set(state.participants.map((p) => p.name.trim().toLowerCase()));
  const presetPool = ['Teacher', 'Wildcard', 'Mystery Fighter', 'Guest Star', 'Bonus Challenger'];
  let nextState = state;
  let wildcardNum = 1;

  for (const m of openMatches) {
    let chosenName = '';
    for (const preset of presetPool) {
      if (!existingLower.has(preset.toLowerCase())) {
        chosenName = preset;
        break;
      }
    }
    while (!chosenName || existingLower.has(chosenName.toLowerCase())) {
      chosenName = `Challenger ${wildcardNum}`;
      wildcardNum += 1;
    }
    existingLower.add(chosenName.toLowerCase());
    nextState = addFighterToTournamentMatch(nextState, m.id, chosenName);
  }

  return nextState;
}
