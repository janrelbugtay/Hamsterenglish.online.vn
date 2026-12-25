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

export interface TournamentMatchHistoryEntry {
  id: string;
  matchId: string;
  matchNumber: number;
  roundLabel: string;
  playerAName: string;
  playerBName: string;
  fighterA: SumoCharacterType | null;
  fighterB: SumoCharacterType | null;
  winnerSide: 'left' | 'right';
  winnerName: string;
  loserName: string;
  pointsA: number;
  pointsB: number;
  hpA: number;
  hpB: number;
  completedAt: number;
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
  matchHistory?: TournamentMatchHistoryEntry[];
  createdAt: number;
  updatedAt?: number;
}

export function getTournamentMatchHistory(
  state: TournamentBracketState | null | undefined
): TournamentMatchHistoryEntry[] {
  if (!state) return [];
  if (Array.isArray(state.matchHistory) && state.matchHistory.length > 0) {
    return state.matchHistory;
  }
  const reconstructed: TournamentMatchHistoryEntry[] = [];
  for (const round of state.rounds || []) {
    for (const m of round) {
      if (m.isBye || m.status !== 'completed' || !m.playerA || !m.playerB || !m.winnerSide) {
        continue;
      }
      const winnerName = m.winnerSide === 'left' ? m.playerA.name : m.playerB.name;
      const loserName = m.winnerSide === 'left' ? m.playerB.name : m.playerA.name;
      reconstructed.push({
        id: `hist-${m.id}`,
        matchId: m.id,
        matchNumber: m.matchNumber,
        roundLabel: m.roundLabel,
        playerAName: m.playerA.name,
        playerBName: m.playerB.name,
        fighterA: m.fighterA,
        fighterB: m.fighterB,
        winnerSide: m.winnerSide,
        winnerName,
        loserName,
        pointsA: m.pointsA ?? 0,
        pointsB: m.pointsB ?? 0,
        hpA: m.hpA ?? 0,
        hpB: m.hpB ?? 0,
        completedAt: state.updatedAt || state.createdAt || Date.now(),
      });
    }
  }
  return reconstructed.sort((a, b) => a.matchNumber - b.matchNumber);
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
    return ['warrior_mouse', 'ronaldo'];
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
 * Validates that a bracket has zero orphaned Round-1 open slots, exact N-1 playable matches,
 * and can cleanly advance to a single champion without deadlocking.
 */
export function isBracketPairingHealthy(
  state: TournamentBracketState | null | undefined
): boolean {
  if (!state || !Array.isArray(state.participants) || state.participants.length < 2) {
    return false;
  }
  if (!Array.isArray(state.rounds) || state.rounds.length === 0) {
    return false;
  }

  const expectedPlayable = state.participants.length - 1;
  const allMatches = state.rounds.flat();
  const realMatches = allMatches.filter((m) => !m.isBye);
  if (realMatches.length !== expectedPlayable || state.totalPlayableCount !== expectedPlayable) {
    return false;
  }

  // Every non-bye Round-1 match MUST have both playerA and playerB paired
  const r0 = state.rounds[0] || [];
  for (const m of r0) {
    if (!m.isBye && (!m.playerA || !m.playerB)) {
      return false;
    }
  }

  // If no champion yet, there MUST be at least one ready playable match
  if (!state.champion) {
    const hasReady = realMatches.some(
      (m) => m.status === 'ready' && Boolean(m.playerA) && Boolean(m.playerB)
    );
    if (!hasReady) return false;
  }

  return true;
}

/**
 * Computes conference-aware round labels based on how many conference rounds remain
 * before the Grand Final.
 */
function getConferenceRoundLabel(
  roundIndex: number,
  confRoundsCount: number,
  matchesInThisConfRound: number
): string {
  const stepsToFinal = confRoundsCount - roundIndex; // 1 => feeds Grand Final directly
  if (stepsToFinal === 1 && matchesInThisConfRound === 1) return 'Semifinals';
  if (stepsToFinal === 2 && matchesInThisConfRound <= 2) return 'Quarterfinals';
  return `Round ${roundIndex + 1}`;
}

/**
 * Complete Single-Elimination Symmetric Tournament Bracket Builder (2 to 64 Students)
 *
 * Mathematical guarantees for EVERY class size N (2 <= N <= 64):
 * 1. ALL N students appear in Round 1.
 *    - If N is even: N/2 real Round-1 matches (100% paired, 0 byes).
 *    - If N is odd: (N-1)/2 real Round-1 matches + exactly 1 Lucky Bye.
 * 2. Conferences are split Even+Even (when N is even) or Even+Odd (when N is odd)
 *    so Round 1 NEVER has 2 byes.
 * 3. Every subsequent round pairs ALL advancing contenders 1-vs-1; if a conference
 *    round has an odd number of contenders, at most 1 alternating pass-through Lucky Bye
 *    advances automatically so NO student ever receives two consecutive byes.
 * 4. Total playable matches ALWAYS equals N - 1, guaranteed to finish cleanly with 1 Champion.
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

  const count = participants.length;
  let bracketSize = 2;
  while (bracketSize < Math.max(2, count) && bracketSize < 64) {
    bracketSize *= 2;
  }

  // Special case: 2 players -> single Grand Final match
  if (count <= 2) {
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
      bracketSize: 2,
      totalRounds: 1,
      rounds: [[finalMatch]],
      activeMatchId: finalMatch.status === 'ready' ? finalMatch.id : null,
      champion: null,
      championFighter: null,
      completedPlayableCount: 0,
      totalPlayableCount: 1,
      matchHistory: [],
      createdAt: now,
      updatedAt: now,
    };
  }

  // Split N players into Left & Right conferences:
  // - Even N: ALWAYS Even + Even (0 Round-1 byes across the whole class!)
  // - Odd N:  ALWAYS Even + Odd  (EXACTLY 1 Round-1 Lucky Bye across the whole class!)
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

  const leftPlayers = participants.slice(0, leftCount);
  const rightPlayers = participants.slice(leftCount, leftCount + rightCount);

  // Build one pure single-elimination conference tree for any M >= 1 players
  const buildConferenceTree = (
    confPlayers: TournamentParticipant[],
    side: 'left' | 'right'
  ): TournamentMatch[][] => {
    const confRounds: TournamentMatch[][] = [];

    // Round 0: Pair ALL conference players 1-vs-1; at most 1 bottom Lucky Bye if odd
    const r0: TournamentMatch[] = [];
    const pairCount = Math.floor(confPlayers.length / 2);
    for (let i = 0; i < pairCount; i++) {
      const [fA, fB] = pickDistinctRandomFighters();
      r0.push({
        id: `${side}-r0-m${i}`,
        roundIndex: 0,
        matchIndex: i,
        side,
        roundLabel: 'Round 1',
        matchNumber: 0,
        playerA: confPlayers[i * 2],
        playerB: confPlayers[i * 2 + 1],
        fighterA: fA,
        fighterB: fB,
        winnerId: null,
        winnerSide: null,
        isBye: false,
        status: 'ready',
        nextMatchId: null,
        nextSlot: null,
      });
    }

    if (confPlayers.length % 2 === 1) {
      const byePlayer = confPlayers[confPlayers.length - 1];
      r0.push({
        id: `${side}-r0-m${r0.length}`,
        roundIndex: 0,
        matchIndex: r0.length,
        side,
        roundLabel: 'Round 1',
        matchNumber: 0,
        playerA: byePlayer,
        playerB: null,
        fighterA: null,
        fighterB: null,
        winnerId: byePlayer.id,
        winnerSide: 'left',
        isBye: true,
        status: 'completed',
        nextMatchId: null,
        nextSlot: null,
      });
    }

    confRounds.push(r0);

    // Subsequent conference rounds until exactly 1 conference finalist remains
    let r = 1;
    while (confRounds[r - 1].length > 1) {
      const prevRound = confRounds[r - 1];
      const K = prevRound.length;
      const nextRound: TournamentMatch[] = [];

      // Alternate bye placement (top on odd rounds, bottom on even rounds)
      // so a student with a Round-1 bottom bye is ALWAYS paired in Round 2!
      const hasOddBye = K % 2 === 1;
      const byeAtTop = hasOddBye && r % 2 === 1;
      const byeAtBottom = hasOddBye && r % 2 === 0;

      const makePassThroughBye = (feeder: TournamentMatch, idx: number): TournamentMatch => {
        const preResolvedPlayer =
          feeder.isBye && feeder.status === 'completed' ? feeder.playerA : null;
        const byeNode: TournamentMatch = {
          id: `${side}-r${r}-m${idx}`,
          roundIndex: r,
          matchIndex: idx,
          side,
          roundLabel: `Round ${r + 1}`,
          matchNumber: 0,
          playerA: preResolvedPlayer,
          playerB: null,
          fighterA: null,
          fighterB: null,
          winnerId: preResolvedPlayer ? preResolvedPlayer.id : null,
          winnerSide: preResolvedPlayer ? 'left' : null,
          isBye: true,
          status: preResolvedPlayer ? 'completed' : 'pending',
          nextMatchId: null,
          nextSlot: null,
        };
        feeder.nextMatchId = byeNode.id;
        feeder.nextSlot = 'A';
        return byeNode;
      };

      const makeRealParent = (
        childA: TournamentMatch,
        childB: TournamentMatch,
        idx: number
      ): TournamentMatch => {
        const preA = childA.isBye && childA.status === 'completed' ? childA.playerA : null;
        const preB = childB.isBye && childB.status === 'completed' ? childB.playerA : null;
        const bothPreReady = Boolean(preA && preB);
        const [fA, fB] = bothPreReady ? pickDistinctRandomFighters() : [null, null];
        const parent: TournamentMatch = {
          id: `${side}-r${r}-m${idx}`,
          roundIndex: r,
          matchIndex: idx,
          side,
          roundLabel: `Round ${r + 1}`,
          matchNumber: 0,
          playerA: preA,
          playerB: preB,
          fighterA: fA,
          fighterB: fB,
          winnerId: null,
          winnerSide: null,
          isBye: false,
          status: bothPreReady ? 'ready' : 'pending',
          nextMatchId: null,
          nextSlot: null,
        };
        childA.nextMatchId = parent.id;
        childA.nextSlot = 'A';
        childB.nextMatchId = parent.id;
        childB.nextSlot = 'B';
        return parent;
      };

      if (byeAtTop) {
        nextRound.push(makePassThroughBye(prevRound[0], 0));
        for (let i = 1; i < K; i += 2) {
          nextRound.push(makeRealParent(prevRound[i], prevRound[i + 1], nextRound.length));
        }
      } else {
        const limit = byeAtBottom ? K - 1 : K;
        for (let i = 0; i < limit; i += 2) {
          nextRound.push(makeRealParent(prevRound[i], prevRound[i + 1], nextRound.length));
        }
        if (byeAtBottom) {
          nextRound.push(makePassThroughBye(prevRound[K - 1], nextRound.length));
        }
      }

      confRounds.push(nextRound);
      r += 1;
    }

    // Apply clean conference round labels (Round 1, Quarterfinals, Semifinals)
    const confRoundsCount = confRounds.length;
    for (let ri = 0; ri < confRoundsCount; ri++) {
      const label = getConferenceRoundLabel(ri, confRoundsCount, confRounds[ri].length);
      for (const m of confRounds[ri]) {
        m.roundLabel = label;
      }
    }

    return confRounds;
  };

  const leftConfRounds = buildConferenceTree(leftPlayers, 'left');
  const rightConfRounds = buildConferenceTree(rightPlayers, 'right');

  const conferenceRoundsCount = Math.max(leftConfRounds.length, rightConfRounds.length);
  const totalRounds = conferenceRoundsCount + 1;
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

  // Wire Left Conference Champion -> Grand Final Slot A
  const leftChampMatch = leftConfRounds[leftConfRounds.length - 1]?.[0];
  if (leftChampMatch) {
    leftChampMatch.nextMatchId = grandFinal.id;
    leftChampMatch.nextSlot = 'A';
    if (leftChampMatch.isBye && leftChampMatch.status === 'completed' && leftChampMatch.playerA) {
      grandFinal.playerA = leftChampMatch.playerA;
    }
  }

  // Wire Right Conference Champion -> Grand Final Slot B
  const rightChampMatch = rightConfRounds[rightConfRounds.length - 1]?.[0];
  if (rightChampMatch) {
    rightChampMatch.nextMatchId = grandFinal.id;
    rightChampMatch.nextSlot = 'B';
    if (
      rightChampMatch.isBye &&
      rightChampMatch.status === 'completed' &&
      rightChampMatch.playerA
    ) {
      grandFinal.playerB = rightChampMatch.playerA;
    }
  }

  if (grandFinal.playerA && grandFinal.playerB) {
    const [fA, fB] = pickDistinctRandomFighters();
    grandFinal.fighterA = fA;
    grandFinal.fighterB = fB;
    grandFinal.status = 'ready';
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

  // Number ONLY real playable matches (exact count is ALWAYS N - 1)
  let playableNumber = 0;
  for (let r = 0; r < rounds.length; r++) {
    for (const match of rounds[r]) {
      if (!match.isBye) {
        playableNumber += 1;
        match.matchNumber = playableNumber;
      } else {
        match.matchNumber = 0;
      }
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
    matchHistory: [],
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

  const completedAt = Date.now();
  const losingParticipant = winnerSide === 'left' ? target.playerB : target.playerA;
  const existingHistory = Array.isArray(state.matchHistory) ? state.matchHistory : [];
  const nextHistoryEntry: TournamentMatchHistoryEntry = {
    id: `hist-${target.id}-${completedAt}`,
    matchId: target.id,
    matchNumber: target.matchNumber,
    roundLabel: target.roundLabel,
    playerAName: target.playerA?.name || 'Blue',
    playerBName: target.playerB?.name || 'Red',
    fighterA: target.fighterA,
    fighterB: target.fighterB,
    winnerSide,
    winnerName: winningParticipant.name,
    loserName: losingParticipant?.name || 'Opponent',
    pointsA: stats?.pointsA ?? target.pointsA ?? 0,
    pointsB: stats?.pointsB ?? target.pointsB ?? 0,
    hpA: stats?.hpA ?? target.hpA ?? 0,
    hpB: stats?.hpB ?? target.hpB ?? 0,
    completedAt,
  };
  const updatedHistory = [
    ...existingHistory.filter((h) => h.matchId !== target.id),
    nextHistoryEntry,
  ];

  const nextState: TournamentBracketState = {
    ...state,
    rounds: clonedRounds,
    activeMatchId: nextActiveId,
    champion,
    championFighter,
    completedPlayableCount,
    matchHistory: updatedHistory,
    updatedAt: completedAt,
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
