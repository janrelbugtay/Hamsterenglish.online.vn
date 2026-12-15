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
 * Conference-Split Equal-First Single-Elimination Bracket Builder
 *
 * Splits the class into Left and Right conferences BEFORE wiring rounds so:
 * 1. Left cards NEVER wire across the bracket to Right cards (100% symmetric, zero crossings).
 * 2. Equal-First Round 1 pairing:
 *    - When total students N is EVEN (N >= 4), BOTH conferences get an EVEN count -> 0 Round-1 byes!
 *    - When total students N is ODD (N >= 3), one conference is even & one is odd -> 1 Round-1 Lucky Bye!
 * 3. Within each conference, every odd round has at most 1 Lucky Bye alternating opposite ends
 *    so no student ever gets back-to-back byes.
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

  // Special case: 2 students -> single Grand Final match
  if (count === 2) {
    const [fA, fB] = pickDistinctRandomFighters();
    const finalMatch: TournamentMatch = {
      id: 'r0-final',
      roundIndex: 0,
      matchIndex: 0,
      side: 'final',
      roundLabel: 'Grand Final',
      matchNumber: 1,
      playerA: participants[0] || null,
      playerB: participants[1] || null,
      fighterA: fA,
      fighterB: fB,
      winnerId: null,
      winnerSide: null,
      isBye: false,
      status: participants[0] && participants[1] ? 'ready' : 'pending',
      nextMatchId: null,
      nextSlot: null,
    };

    return {
      id: `tourney-${Date.now()}`,
      className: className.trim() || 'Class Tournament',
      participants,
      bracketSize: count,
      totalRounds: 1,
      rounds: [[finalMatch]],
      activeMatchId: finalMatch.status === 'ready' ? finalMatch.id : null,
      champion: null,
      championFighter: null,
      completedPlayableCount: 0,
      totalPlayableCount: 1,
      createdAt: Date.now(),
    };
  }

  // Split into Left and Right conferences so Round 1 has 0 byes when even, 1 bye when odd
  let leftCount: number;
  let rightCount: number;
  if (count % 2 === 0) {
    const half = count / 2;
    if (half % 2 === 0) {
      leftCount = half;
      rightCount = half;
    } else {
      leftCount = half + 1;
      rightCount = half - 1;
    }
  } else {
    leftCount = Math.ceil(count / 2);
    rightCount = Math.floor(count / 2);
  }

  const leftParticipants = participants.slice(0, leftCount);
  const rightParticipants = participants.slice(leftCount, leftCount + rightCount);

  // Compute exact contenders per round for one independent conference
  const computeConferenceContenders = (n: number): number[] => {
    if (n <= 1) return [1];
    const seq: number[] = [];
    let k = n;
    while (k >= 2) {
      seq.push(k);
      if (k === 2) break;
      k = Math.ceil(k / 2);
    }
    return seq;
  };

  const leftSeq = computeConferenceContenders(leftCount);
  const rightSeq = computeConferenceContenders(rightCount);
  const conferenceRoundsCount = Math.max(leftSeq.length, rightSeq.length);
  const totalRounds = conferenceRoundsCount + 1; // +1 for center Grand Final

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

  // Build one conference's completely self-contained bracket tree
  const buildConferenceTree = (
    side: 'left' | 'right',
    confParticipants: TournamentParticipant[],
    contenderSeq: number[],
    finalSlot: 'A' | 'B'
  ): TournamentMatch[][] => {
    const confRounds: TournamentMatch[][] = [];
    const byeSlotPerRound: number[] = [];
    let oddRoundsSeen = 0;

    for (let r = 0; r < contenderSeq.length; r++) {
      const contenders = contenderSeq[r];
      const slotCount = Math.ceil(contenders / 2);
      const isOdd = contenders % 2 === 1;
      const roundLabel = getRoundLabel(
        r,
        totalRounds,
        (leftSeq[r] || 0) + (rightSeq[r] || 0)
      );

      let byeIdx = -1;
      if (isOdd) {
        // Alternate top / bottom ends across odd rounds so no player gets back-to-back byes
        byeIdx = oddRoundsSeen % 2 === 0 ? 0 : slotCount - 1;
        oddRoundsSeen += 1;
      }
      byeSlotPerRound.push(byeIdx);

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
          isBye: m === byeIdx,
          status: 'pending',
          nextMatchId: null,
          nextSlot: null,
        });
      }
      confRounds.push(roundMatches);
    }

    // Wire strict parent links within this conference (guaranteed 0 cross-side edges)
    for (let r = 0; r < confRounds.length - 1; r++) {
      const curRound = confRounds[r];
      const nextRound = confRounds[r + 1];
      const nextByeIdx = byeSlotPerRound[r + 1];

      let childCursor = 0;
      for (let nmIdx = 0; nmIdx < nextRound.length; nmIdx++) {
        const parent = nextRound[nmIdx];
        if (nmIdx === nextByeIdx) {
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

    // Wire conference final -> Grand Final slot A (left) or B (right)
    const confChampionMatch = confRounds[confRounds.length - 1]?.[0];
    if (confChampionMatch) {
      confChampionMatch.nextMatchId = grandFinal.id;
      confChampionMatch.nextSlot = finalSlot;
    }

    // Populate Round 0 with this conference's participants
    let pCursor = 0;
    const round0 = confRounds[0] || [];
    for (let m = 0; m < round0.length; m++) {
      const match = round0[m];
      if (match.isBye) {
        const luckyPlayer = confParticipants[pCursor++] || null;
        match.playerA = luckyPlayer;
        match.playerB = null;
        if (luckyPlayer) {
          match.status = 'completed';
          match.winnerId = luckyPlayer.id;
          match.winnerSide = 'left';
        }
      } else {
        const pA = confParticipants[pCursor++] || null;
        const pB = confParticipants[pCursor++] || null;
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

    return confRounds;
  };

  const leftConfRounds = buildConferenceTree('left', leftParticipants, leftSeq, 'A');
  const rightConfRounds = buildConferenceTree('right', rightParticipants, rightSeq, 'B');

  // Assemble combined rounds array (roundIndex 0..conferenceRoundsCount-1, plus Grand Final)
  const rounds: TournamentMatch[][] = [];
  for (let r = 0; r < conferenceRoundsCount; r++) {
    const combined: TournamentMatch[] = [
      ...(leftConfRounds[r] || []),
      ...(rightConfRounds[r] || []),
    ];
    // Re-index matchIndex sequentially within each combined round
    combined.forEach((m, idx) => {
      m.matchIndex = idx;
    });
    rounds.push(combined);
  }
  rounds.push([grandFinal]);

  // Propagate any Round-0 Lucky Bye players cleanly into their exact parent match (even if Grand Final)
  const allMatchById = new Map<string, TournamentMatch>();
  rounds.flat().forEach((m) => allMatchById.set(m.id, m));

  for (const match of rounds[0] || []) {
    if (match.isBye && match.playerA && match.nextMatchId && match.nextSlot) {
      let dest = allMatchById.get(match.nextMatchId) || null;
      let destSlot: 'A' | 'B' = match.nextSlot;
      const luckyPlayer = match.playerA;

      while (dest && dest.isBye) {
        dest.playerA = luckyPlayer;
        dest.status = 'completed';
        dest.winnerId = luckyPlayer.id;
        dest.winnerSide = 'left';
        if (dest.nextMatchId && dest.nextSlot) {
          destSlot = dest.nextSlot;
          dest = allMatchById.get(dest.nextMatchId) || null;
        } else {
          dest = null;
        }
      }

      if (dest) {
        if (destSlot === 'A') dest.playerA = luckyPlayer;
        else dest.playerB = luckyPlayer;
        if (dest.playerA && dest.playerB && dest.status === 'pending') {
          const [fA, fB] = pickDistinctRandomFighters();
          dest.fighterA = fA;
          dest.fighterB = fB;
          dest.status = 'ready';
        }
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
