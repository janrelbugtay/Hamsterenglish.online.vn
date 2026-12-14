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

export interface TournamentBracketState {
  id: string;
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

  // Try to avoid repeating the exact same pair when rerolling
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

export function getRoundLabel(roundIndex: number, totalRounds: number): string {
  const roundsFromFinal = totalRounds - 1 - roundIndex;
  if (roundsFromFinal === 0) return 'Grand Final';
  if (roundsFromFinal === 1) return 'Semifinals';
  if (roundsFromFinal === 2) return 'Quarterfinals';
  const playersInRound = Math.pow(2, roundsFromFinal + 1);
  return `Round of ${playersInRound}`;
}

function getBalancedByeIndices(matchCount: number, byeCount: number): Set<number> {
  const byeIndices = new Set<number>();
  if (byeCount <= 0 || matchCount <= 0) return byeIndices;

  // Alternate between left conference and right conference, spreading outward-to-inward
  const half = Math.ceil(matchCount / 2);
  const order: number[] = [];
  for (let offset = 0; offset < half; offset++) {
    if (offset < half) order.push(offset);
    const rightIdx = half + offset;
    if (rightIdx < matchCount) order.push(rightIdx);
  }

  for (let i = 0; i < Math.min(byeCount, order.length); i++) {
    byeIndices.add(order[i]);
  }
  return byeIndices;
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

export function buildTournamentBracket(
  rawNames: string[],
  className: string
): TournamentBracketState {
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
  let bracketSize = 2;
  while (bracketSize < count) {
    bracketSize *= 2;
  }

  const totalRounds = Math.log2(bracketSize);
  const rounds: TournamentMatch[][] = [];

  // 1. Construct empty match tree
  for (let r = 0; r < totalRounds; r++) {
    const matchesInRound = bracketSize / Math.pow(2, r + 1);
    const roundLabel = getRoundLabel(r, totalRounds);
    const roundMatches: TournamentMatch[] = [];

    for (let m = 0; m < matchesInRound; m++) {
      const isFinal = r === totalRounds - 1;
      const side: 'left' | 'right' | 'final' = isFinal
        ? 'final'
        : m < matchesInRound / 2
        ? 'left'
        : 'right';

      const nextMatchId = isFinal ? null : `r${r + 1}-m${Math.floor(m / 2)}`;
      const nextSlot: 'A' | 'B' | null = isFinal ? null : m % 2 === 0 ? 'A' : 'B';

      roundMatches.push({
        id: `r${r}-m${m}`,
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
        nextMatchId,
        nextSlot,
      });
    }
    rounds.push(roundMatches);
  }

  // 2. Populate Round 0 with balanced BYEs
  const firstRoundCount = rounds[0].length;
  const byeCount = bracketSize - participants.length;
  const byeIndices = getBalancedByeIndices(firstRoundCount, byeCount);

  let pCursor = 0;
  for (let m = 0; m < firstRoundCount; m++) {
    const match = rounds[0][m];
    const pA = participants[pCursor++] || null;
    const pB = byeIndices.has(m) ? null : participants[pCursor++] || null;

    match.playerA = pA;
    match.playerB = pB;

    if (pA && !pB) {
      // Automatic BYE advancement
      match.isBye = true;
      match.status = 'completed';
      match.winnerId = pA.id;
      match.winnerSide = 'left';

      if (match.nextMatchId && match.nextSlot && rounds[1]) {
        const nextMatch = rounds[1].find((nm) => nm.id === match.nextMatchId);
        if (nextMatch) {
          if (match.nextSlot === 'A') nextMatch.playerA = pA;
          else nextMatch.playerB = pA;
        }
      }
    } else if (pA && pB) {
      const [fA, fB] = pickDistinctRandomFighters();
      match.fighterA = fA;
      match.fighterB = fB;
      match.status = 'ready';
    }
  }

  // 3. Check if any Round 1 matches already have both players from Round 0 BYEs
  for (let r = 1; r < rounds.length; r++) {
    for (const match of rounds[r]) {
      if (match.playerA && match.playerB && match.status === 'pending') {
        const [fA, fB] = pickDistinctRandomFighters();
        match.fighterA = fA;
        match.fighterB = fB;
        match.status = 'ready';
      }
    }
  }

  // 4. Number all playable (non-BYE) matches cleanly
  let playableNumber = 0;
  for (let r = 0; r < rounds.length; r++) {
    for (const match of rounds[r]) {
      if (!match.isBye) {
        playableNumber += 1;
        match.matchNumber = playableNumber;
      }
    }
  }

  const activeMatchId = findNextPlayableMatchId(rounds);

  return {
    id: `tourney-${Date.now()}`,
    className: className.trim() || 'Class Tournament',
    participants,
    bracketSize,
    totalRounds,
    rounds,
    activeMatchId,
    champion: null,
    championFighter: null,
    completedPlayableCount: 0,
    totalPlayableCount: playableNumber,
    createdAt: Date.now(),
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
} {
  const clonedRounds: TournamentMatch[][] = state.rounds.map((round) =>
    round.map((m) => ({ ...m }))
  );

  let target: TournamentMatch | null = null;
  for (const round of clonedRounds) {
    const found = round.find((m) => m.id === matchId);
    if (found) {
      target = found;
      break;
    }
  }

  if (!target) {
    return {
      nextState: state,
      winnerParticipant: null,
      winnerFighter: null,
      nextMatch: findMatchById(state, state.activeMatchId),
      isTournamentComplete: Boolean(state.champion),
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
    };
  }

  const wasAlreadyCompleted = target.status === 'completed';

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

  if (target.nextMatchId && target.nextSlot) {
    for (const round of clonedRounds) {
      const parent = round.find((m) => m.id === target!.nextMatchId);
      if (parent) {
        if (target.nextSlot === 'A') {
          parent.playerA = winningParticipant;
        } else {
          parent.playerB = winningParticipant;
        }

        if (parent.playerA && parent.playerB && parent.status === 'pending') {
          const [fA, fB] = pickDistinctRandomFighters();
          parent.fighterA = fA;
          parent.fighterB = fB;
          parent.status = 'ready';
        }
        break;
      }
    }
  } else {
    // Grand Final finished!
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
    completedPlayableCount: wasAlreadyCompleted
      ? state.completedPlayableCount
      : completedPlayableCount,
  };

  return {
    nextState,
    winnerParticipant: winningParticipant,
    winnerFighter: winningFighter,
    nextMatch: findMatchById(nextState, nextActiveId),
    isTournamentComplete: Boolean(champion),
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
  };
}

export function reshuffleTournamentBracket(
  state: TournamentBracketState
): TournamentBracketState {
  return buildTournamentBracket(
    state.participants.map((p) => p.name),
    state.className
  );
}
