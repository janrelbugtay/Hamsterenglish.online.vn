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
 * Equal-First Single-Elimination Bracket Builder
 *
 * Every round pairs ALL active contenders into floor(K / 2) equal matches.
 * Only when a round has an odd number of contenders does a SINGLE player receive
 * a "Lucky Bye". Across multiple odd rounds, Lucky Bye placement alternates
 * between opposite ends of the bracket so no student ever gets two byes in a row.
 */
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

  // Compute exact contenders per round: K_0 = count, K_{r+1} = ceil(K_r / 2), ending at K = 2
  const roundContenders: number[] = [];
  let k = count;
  while (k >= 2) {
    roundContenders.push(k);
    if (k === 2) break;
    k = Math.ceil(k / 2);
  }

  const totalRounds = roundContenders.length;
  const rounds: TournamentMatch[][] = [];
  let oddRoundsSeen = 0;

  // Track which match index in each round holds the single Lucky Bye (-1 if none)
  const byeSlotPerRound: number[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const contenders = roundContenders[r];
    const slotCount = Math.ceil(contenders / 2);
    const isOdd = contenders % 2 === 1;
    const isFinal = r === totalRounds - 1;
    const roundLabel = getRoundLabel(r, totalRounds, contenders);

    let byeIdx = -1;
    if (isOdd) {
      // Alternate opposite ends across odd rounds so no player gets back-to-back byes
      byeIdx = oddRoundsSeen % 2 === 0 ? 0 : slotCount - 1;
      oddRoundsSeen += 1;
    }
    byeSlotPerRound.push(byeIdx);

    const leftCount = isFinal ? 0 : Math.ceil(slotCount / 2);
    const roundMatches: TournamentMatch[] = [];

    for (let m = 0; m < slotCount; m++) {
      const side: 'left' | 'right' | 'final' = isFinal
        ? 'final'
        : m < leftCount
        ? 'left'
        : 'right';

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
        isBye: m === byeIdx,
        status: 'pending',
        nextMatchId: null,
        nextSlot: null,
      });
    }
    rounds.push(roundMatches);
  }

  // Wire exact parent links from round r -> round r + 1
  for (let r = 0; r < totalRounds - 1; r++) {
    const curRound = rounds[r];
    const nextRound = rounds[r + 1];
    const nextByeIdx = byeSlotPerRound[r + 1];

    let childCursor = 0;
    for (let nmIdx = 0; nmIdx < nextRound.length; nmIdx++) {
      const parent = nextRound[nmIdx];
      if (nmIdx === nextByeIdx) {
        // Single-feeder pass-through Lucky Bye slot
        const child = curRound[childCursor++];
        if (child) {
          child.nextMatchId = parent.id;
          child.nextSlot = 'A';
        }
      } else {
        const childA = curRound[childCursor++];
        const childB = curRound[childCursor++];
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
  }

  // Populate Round 0 with shuffled students (everyone paired equally; at most 1 Lucky Bye)
  let pCursor = 0;
  for (let m = 0; m < rounds[0].length; m++) {
    const match = rounds[0][m];
    if (match.isBye) {
      const luckyPlayer = participants[pCursor++] || null;
      match.playerA = luckyPlayer;
      match.playerB = null;
      if (luckyPlayer) {
        match.status = 'completed';
        match.winnerId = luckyPlayer.id;
        match.winnerSide = 'left';

        // Advance Lucky Bye player straight into Round 1 slot
        if (match.nextMatchId && match.nextSlot && rounds[1]) {
          const parent = rounds[1].find((nm) => nm.id === match.nextMatchId);
          if (parent) {
            if (match.nextSlot === 'A') parent.playerA = luckyPlayer;
            else parent.playerB = luckyPlayer;
          }
        }
      }
    } else {
      const pA = participants[pCursor++] || null;
      const pB = participants[pCursor++] || null;
      match.playerA = pA;
      match.playerB = pB;
      if (pA && pB) {
        const [fA, fB] = pickDistinctRandomFighters();
        match.fighterA = fA;
        match.fighterB = fB;
        match.status = 'ready';
      }
    }
  }

  // Number all playable (non-BYE) matches cleanly in round order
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
    bracketSize: count,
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
