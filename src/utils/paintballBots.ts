export type BotTeamId = 'solo' | 'red' | 'blue' | 'green' | 'gold';
export type AiDifficulty = 'easy' | 'medium' | 'hard';

export const MAX_AI_BOTS = 8;
export const BOT_ARENA_HALF_W = 58;
export const BOT_ARENA_HALF_D = 48;
export const BOT_TEAM_SPAWN_X = 48.0;
export const BOT_TEAM_SPAWN_Z = 39.0;

const ALL_TEAM_ORDER: BotTeamId[] = ['red', 'blue', 'green', 'gold'];

export const TEAM_PAINT_HEX: Record<BotTeamId, number> = {
  solo: 0x00b982,
  red: 0xf20d45,
  blue: 0x2583f5,
  green: 0x00b982,
  gold: 0xffad18
};

export interface AiDifficultyProfile {
  id: AiDifficulty;
  label: string;
  shortDesc: string;
  moveSpeed: number;
  shotCooldownMinMs: number;
  shotCooldownMaxMs: number;
  aimSpreadRad: number;
  damage: number;
  fireRange: number;
  projSpeed: number;
  strafeChance: number;
  crouchChance: number;
  idealRangeMin: number;
  idealRangeMax: number;
}

export const AI_DIFFICULTY_PROFILES: Record<AiDifficulty, AiDifficultyProfile> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortDesc: 'Relaxed pace & gentle aim',
    moveSpeed: 7.0,
    shotCooldownMinMs: 1500,
    shotCooldownMaxMs: 2350,
    aimSpreadRad: 0.24,
    damage: 12,
    fireRange: 38,
    projSpeed: 64,
    strafeChance: 0.28,
    crouchChance: 0.08,
    idealRangeMin: 18,
    idealRangeMax: 30
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortDesc: 'Active strafing & steady aim',
    moveSpeed: 9.4,
    shotCooldownMinMs: 880,
    shotCooldownMaxMs: 1420,
    aimSpreadRad: 0.115,
    damage: 19,
    fireRange: 48,
    projSpeed: 72,
    strafeChance: 0.56,
    crouchChance: 0.22,
    idealRangeMin: 14,
    idealRangeMax: 26
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortDesc: 'Fast movement & sharp aim',
    moveSpeed: 11.2,
    shotCooldownMinMs: 480,
    shotCooldownMaxMs: 840,
    aimSpreadRad: 0.048,
    damage: 25,
    fireRange: 56,
    projSpeed: 78,
    strafeChance: 0.78,
    crouchChance: 0.34,
    idealRangeMin: 12,
    idealRangeMax: 24
  }
};

export const BOT_NAME_POOL = [
  'Pip',
  'Mochi',
  'Biscuit',
  'Nugget',
  'Clover',
  'Waffle',
  'Pebble',
  'Sunny',
  'Peanut',
  'Coco',
  'Ginger',
  'Milo'
];

export interface SimpleObstacle2D {
  x: number;
  z: number;
  r: number;
}

// Lightweight default central cover circles used on server when simulating bots
export const DEFAULT_SERVER_BOT_OBSTACLES: SimpleObstacle2D[] = [
  { x: 0, z: 0, r: 3.8 },
  { x: -16, z: -12, r: 3.1 },
  { x: 16, z: -12, r: 3.1 },
  { x: -16, z: 12, r: 3.1 },
  { x: 16, z: 12, r: 3.1 },
  { x: -30, z: 0, r: 3.2 },
  { x: 30, z: 0, r: 3.2 },
  { x: 0, z: -22, r: 2.9 },
  { x: 0, z: 22, r: 2.9 },
  { x: -36, z: -18, r: 2.8 },
  { x: 36, z: -18, r: 2.8 },
  { x: -36, z: 18, r: 2.8 },
  { x: 36, z: 18, r: 2.8 }
];

export interface BotPlayerLike {
  id: string;
  name: string;
  role: 'host' | 'player';
  isBot?: boolean;
  team: BotTeamId;
  skinIdx: number;
  x: number;
  y?: number;
  z: number;
  vx?: number;
  vz?: number;
  rotY: number;
  stance?: 'stand' | 'crouch' | 'crawl';
  hp: number;
  shield: number;
  score: number;
  kos: number;
  questionsAnswered: number;
  seq?: number;
  matchEpoch?: number;
  lastStartedAt?: number;
  immuneUntil?: number;
  serverImmuneUntil?: number;
  immuneRemainingMs?: number;
  kicked?: boolean;
  updatedAt: number;
}

export interface BotRuntimeBrain {
  waypointX: number;
  waypointZ: number;
  retargetAt: number;
  nextShotAt: number;
  strafeDir: number;
  strafeFlipAt: number;
  stanceUntil: number;
  respawnAt: number;
  lastTargetId: string | null;
}

export interface BotEmittedShotEvent {
  id: string;
  type: 'shot';
  ownerId: string;
  ownerName: string;
  ownerTeam: BotTeamId;
  x: number;
  z: number;
  angle: number;
  vy: number;
  hSpeed: number;
  paintColor: number;
  damage: number;
  targetId?: string;
  ts: number;
}

export function normalizeAiDifficulty(raw: unknown): AiDifficulty {
  if (raw === 'medium' || raw === 'hard' || raw === 'easy') return raw;
  return 'easy';
}

export function getActiveBotTeams(mode: 'solo' | 'teams', teamCount: number): BotTeamId[] {
  if (mode === 'solo') return [];
  const clamped = Math.max(2, Math.min(4, Math.round(teamCount || 2)));
  return ALL_TEAM_ORDER.slice(0, clamped);
}

export function normalizeBotTeam(
  team: string | undefined,
  mode: 'solo' | 'teams',
  teamCount: number
): BotTeamId {
  if (mode === 'solo') return 'solo';
  const active = getActiveBotTeams('teams', teamCount);
  if (team && active.includes(team as BotTeamId)) {
    return team as BotTeamId;
  }
  return active[0] || 'red';
}

export function getBotSpawnPosition(
  team: BotTeamId,
  mode: 'solo' | 'teams',
  slotIndex = 0
): { x: number; z: number; rotY: number } {
  if (mode === 'solo' || team === 'solo') {
    const angle = ((slotIndex * 2.399963) % (Math.PI * 2));
    const radiusX = 34 + (slotIndex % 3) * 5;
    const radiusZ = 26 + ((slotIndex + 1) % 3) * 4;
    const x = Math.cos(angle) * radiusX;
    const z = Math.sin(angle) * radiusZ;
    return {
      x: Number(Math.max(-52, Math.min(52, x)).toFixed(2)),
      z: Number(Math.max(-42, Math.min(42, z)).toFixed(2)),
      rotY: Number(Math.atan2(-x, -z).toFixed(3))
    };
  }

  const jitterA = ((slotIndex % 5) - 2) * 2.8;
  const jitterB = (Math.floor(slotIndex / 5) % 3 - 1) * 2.4;
  switch (team) {
    case 'blue':
      return {
        x: Number((BOT_TEAM_SPAWN_X + jitterB).toFixed(2)),
        z: Number(jitterA.toFixed(2)),
        rotY: -Math.PI / 2
      };
    case 'green':
      return {
        x: Number(jitterA.toFixed(2)),
        z: Number((BOT_TEAM_SPAWN_Z + jitterB).toFixed(2)),
        rotY: Math.PI
      };
    case 'gold':
      return {
        x: Number(jitterA.toFixed(2)),
        z: Number((-BOT_TEAM_SPAWN_Z + jitterB).toFixed(2)),
        rotY: 0
      };
    case 'red':
    default:
      return {
        x: Number((-BOT_TEAM_SPAWN_X + jitterB).toFixed(2)),
        z: Number(jitterA.toFixed(2)),
        rotY: Math.PI / 2
      };
  }
}

export function pickBalancedTeamForNewBot(
  existingPlayers: Iterable<BotPlayerLike>,
  mode: 'solo' | 'teams',
  teamCount: number,
  preferredTeam?: BotTeamId
): BotTeamId {
  if (mode === 'solo') return 'solo';
  const activeTeams = getActiveBotTeams('teams', teamCount);
  if (preferredTeam && activeTeams.includes(preferredTeam)) {
    return preferredTeam;
  }

  const counts: Record<string, number> = {};
  for (const t of activeTeams) counts[t] = 0;

  for (const p of existingPlayers) {
    if (!p || p.kicked || p.role === 'host') continue;
    const norm = normalizeBotTeam(p.team, 'teams', teamCount);
    if (counts[norm] !== undefined) {
      counts[norm]++;
    }
  }

  let bestTeam = activeTeams[0] || 'red';
  let minCount = Infinity;
  for (const t of activeTeams) {
    if (counts[t] < minCount) {
      minCount = counts[t];
      bestTeam = t;
    }
  }
  return bestTeam;
}

export function createPaintballBotPlayer(
  existingPlayers: Iterable<BotPlayerLike>,
  mode: 'solo' | 'teams',
  teamCount: number,
  preferredTeam: BotTeamId | undefined,
  now: number,
  matchEpoch = 0
): BotPlayerLike {
  const existingArr = Array.from(existingPlayers);
  const usedNames = new Set(existingArr.map(p => (p.name || '').toLowerCase()));
  let chosenName = '';
  for (const candidate of BOT_NAME_POOL) {
    const label = `${candidate} (AI)`;
    if (!usedNames.has(label.toLowerCase())) {
      chosenName = label;
      break;
    }
  }
  if (!chosenName) {
    chosenName = `Hamster ${existingArr.length + 1} (AI)`;
  }

  const botCount = existingArr.filter(p => p.isBot && !p.kicked).length;
  const team = pickBalancedTeamForNewBot(existingArr, mode, teamCount, preferredTeam);
  const spawn = getBotSpawnPosition(team, mode, botCount + Math.floor(Math.random() * 3));
  const skinIdx = botCount % 6;
  const id = `bot-${Date.now().toString(36).slice(-4)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id,
    name: chosenName,
    role: 'player',
    isBot: true,
    team,
    skinIdx,
    x: spawn.x,
    y: 0,
    z: spawn.z,
    vx: 0,
    vz: 0,
    rotY: spawn.rotY,
    stance: 'stand',
    hp: 100,
    shield: 100,
    score: 0,
    kos: 0,
    questionsAnswered: 0,
    seq: 1,
    matchEpoch,
    lastStartedAt: matchEpoch,
    immuneUntil: 0,
    serverImmuneUntil: 0,
    immuneRemainingMs: 0,
    kicked: false,
    updatedAt: now
  };
}

export function hasClearLineOfSight2D(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  obstacles: SimpleObstacle2D[]
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.01) return true;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const t = Math.max(0, Math.min(1, ((obs.x - x1) * dx + (obs.z - z1) * dz) / lenSq));
    const cx = x1 + dx * t;
    const cz = z1 + dz * t;
    const ox = cx - obs.x;
    const oz = cz - obs.z;
    const hitR = obs.r * 0.92;
    if (ox * ox + oz * oz < hitR * hitR) {
      return false;
    }
  }
  return true;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function applyDamageToBotPlayer(
  bot: BotPlayerLike,
  brainMap: Map<string, BotRuntimeBrain>,
  damage: number,
  mode: 'solo' | 'teams',
  teamCount: number,
  now: number
): { hitApplied: boolean; koTriggered: boolean; nextHp: number; nextShield: number } {
  if (!bot.isBot || bot.kicked) {
    return { hitApplied: false, koTriggered: false, nextHp: bot.hp, nextShield: bot.shield };
  }
  const immuneUntil = Math.max(bot.serverImmuneUntil || 0, bot.immuneUntil || 0);
  if (now < immuneUntil) {
    return { hitApplied: false, koTriggered: false, nextHp: bot.hp, nextShield: bot.shield };
  }
  let brain = brainMap.get(bot.id);
  if (brain && now < brain.respawnAt) {
    return { hitApplied: false, koTriggered: false, nextHp: bot.hp, nextShield: bot.shield };
  }

  let remDmg = Math.max(1, Math.round(damage));
  let shield = typeof bot.shield === 'number' ? bot.shield : 0;
  let hp = typeof bot.hp === 'number' ? bot.hp : 100;

  if (shield > 0) {
    const absorbed = Math.min(shield, remDmg);
    shield -= absorbed;
    remDmg -= absorbed;
  }
  if (remDmg > 0) {
    hp = Math.max(0, hp - remDmg);
  }

  bot.shield = shield;
  bot.hp = hp;
  bot.updatedAt = now;
  bot.seq = (bot.seq || 0) + 1;

  if (hp <= 0) {
    const team = normalizeBotTeam(bot.team, mode, teamCount);
    const sp = getBotSpawnPosition(team, mode, Math.floor(Math.random() * 8));
    bot.x = sp.x;
    bot.z = sp.z;
    bot.vx = 0;
    bot.vz = 0;
    bot.rotY = sp.rotY;
    bot.hp = 100;
    bot.shield = 100;
    bot.stance = 'stand';
    bot.serverImmuneUntil = now + 2800;
    bot.immuneUntil = now + 2800;
    bot.immuneRemainingMs = 2800;
    if (!brain) {
      brain = {
        waypointX: 0,
        waypointZ: 0,
        retargetAt: now + 900,
        nextShotAt: now + 2600,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        strafeFlipAt: now + 1800,
        stanceUntil: 0,
        respawnAt: now + 1400,
        lastTargetId: null
      };
      brainMap.set(bot.id, brain);
    } else {
      brain.respawnAt = now + 1400;
      brain.nextShotAt = now + 2600;
      brain.retargetAt = now + 1600;
    }
    return { hitApplied: true, koTriggered: true, nextHp: bot.hp, nextShield: bot.shield };
  }

  return { hitApplied: true, koTriggered: false, nextHp: hp, nextShield: shield };
}

/**
 * Lightweight 10Hz AI tick shared identically by the Node.js multiplayer server
 * and client-side Solo Practice mode. Zero 3D/Raycaster overhead.
 */
export function stepPaintballBots(params: {
  players: BotPlayerLike[];
  brainMap: Map<string, BotRuntimeBrain>;
  matchStatus: 'lobby' | 'playing' | 'results';
  matchMode: 'solo' | 'teams';
  teamCount: number;
  difficulty: AiDifficulty;
  obstacles?: SimpleObstacle2D[];
  dtSec: number;
  now: number;
}): {
  movedBots: BotPlayerLike[];
  emittedShots: BotEmittedShotEvent[];
} {
  const {
    players,
    brainMap,
    matchStatus,
    matchMode,
    teamCount,
    difficulty,
    obstacles = DEFAULT_SERVER_BOT_OBSTACLES,
    dtSec,
    now
  } = params;

  const movedBots: BotPlayerLike[] = [];
  const emittedShots: BotEmittedShotEvent[] = [];
  if (matchStatus === 'results') {
    return { movedBots, emittedShots };
  }

  const profile = AI_DIFFICULTY_PROFILES[difficulty] || AI_DIFFICULTY_PROFILES.easy;
  const activeBots: BotPlayerLike[] = [];
  const activeParticipants: BotPlayerLike[] = [];

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p || p.kicked || p.role === 'host') continue;
    activeParticipants.push(p);
    if (p.isBot) activeBots.push(p);
  }

  if (activeBots.length === 0) {
    return { movedBots, emittedShots };
  }

  const dt = Math.min(0.22, Math.max(0.02, dtSec));
  const halfW = BOT_ARENA_HALF_W - 2.6;
  const halfD = BOT_ARENA_HALF_D - 2.6;

  for (let bi = 0; bi < activeBots.length; bi++) {
    const bot = activeBots[bi];
    let brain = brainMap.get(bot.id);
    if (!brain) {
      const sp = getBotSpawnPosition(bot.team, matchMode, bi);
      brain = {
        waypointX: sp.x * 0.45 + (Math.random() - 0.5) * 14,
        waypointZ: sp.z * 0.45 + (Math.random() - 0.5) * 14,
        retargetAt: now + 600 + bi * 180,
        nextShotAt: now + 1200 + bi * 260,
        strafeDir: bi % 2 === 0 ? 1 : -1,
        strafeFlipAt: now + 1600 + bi * 320,
        stanceUntil: 0,
        respawnAt: 0,
        lastTargetId: null
      };
      brainMap.set(bot.id, brain);
    }

    // Update immunity countdown
    const immuneUntil = Math.max(bot.serverImmuneUntil || 0, bot.immuneUntil || 0);
    bot.immuneRemainingMs = immuneUntil > now ? immuneUntil - now : 0;

    // Brief respawn pause after KO
    if (matchStatus === 'playing' && now < brain.respawnAt) {
      bot.vx = 0;
      bot.vz = 0;
      bot.updatedAt = now;
      continue;
    }

    const botNormTeam = normalizeBotTeam(bot.team, matchMode, teamCount);

    // Lobby behavior: gentle idle patrol near spawn without shooting
    if (matchStatus === 'lobby') {
      const dxW = brain.waypointX - bot.x;
      const dzW = brain.waypointZ - bot.z;
      const distW = Math.hypot(dxW, dzW);
      if (distW < 2.2 || now >= brain.retargetAt) {
        const sp = getBotSpawnPosition(botNormTeam, matchMode, bi);
        brain.waypointX = Math.max(-halfW, Math.min(halfW, sp.x + (Math.random() - 0.5) * 16));
        brain.waypointZ = Math.max(-halfD, Math.min(halfD, sp.z + (Math.random() - 0.5) * 16));
        brain.retargetAt = now + 2600 + Math.random() * 2400;
      }
      const lobbySpeed = profile.moveSpeed * 0.42;
      if (distW > 1.2) {
        const dirX = dxW / distW;
        const dirZ = dzW / distW;
        bot.vx = Number((dirX * lobbySpeed).toFixed(2));
        bot.vz = Number((dirZ * lobbySpeed).toFixed(2));
        bot.x = Math.max(-halfW, Math.min(halfW, bot.x + bot.vx * dt));
        bot.z = Math.max(-halfD, Math.min(halfD, bot.z + bot.vz * dt));
        const targetYaw = Math.atan2(dirX, dirZ);
        bot.rotY = Number((bot.rotY + shortestAngleDiff(bot.rotY, targetYaw) * Math.min(1, dt * 6)).toFixed(3));
      } else {
        bot.vx = 0;
        bot.vz = 0;
      }
      bot.stance = 'stand';
      bot.updatedAt = now;
      bot.seq = (bot.seq || 0) + 1;
      movedBots.push(bot);
      continue;
    }

    // Playing behavior: locate nearest valid opponent
    let bestTarget: BotPlayerLike | null = null;
    let bestScore = Infinity;

    for (let pi = 0; pi < activeParticipants.length; pi++) {
      const cand = activeParticipants[pi];
      if (cand.id === bot.id) continue;
      const candTeam = normalizeBotTeam(cand.team, matchMode, teamCount);
      if (matchMode === 'teams' && candTeam === botNormTeam) continue;
      if ((cand.hp ?? 100) <= 0) continue;

      const candImmune =
        (typeof cand.immuneRemainingMs === 'number' && cand.immuneRemainingMs > 400) ||
        (typeof cand.serverImmuneUntil === 'number' && cand.serverImmuneUntil > now + 400) ||
        (typeof cand.immuneUntil === 'number' && cand.immuneUntil > now + 400);

      const dx = cand.x - bot.x;
      const dz = cand.z - bot.z;
      const dist = Math.hypot(dx, dz);
      // Deprioritize shielded targets slightly so bots don't camp fresh spawns
      const scoreVal = dist + (candImmune ? 35 : 0) + (cand.id === brain.lastTargetId ? -4 : 0);
      if (scoreVal < bestScore) {
        bestScore = scoreVal;
        bestTarget = cand;
      }
    }

    brain.lastTargetId = bestTarget ? bestTarget.id : null;

    let moveDirX = 0;
    let moveDirZ = 0;
    let aimYaw = bot.rotY;

    if (bestTarget) {
      const toX = bestTarget.x - bot.x;
      const toZ = bestTarget.z - bot.z;
      const dist = Math.max(0.01, Math.hypot(toX, toZ));
      const nx = toX / dist;
      const nz = toZ / dist;
      aimYaw = Math.atan2(nx, nz);

      if (now >= brain.strafeFlipAt) {
        brain.strafeDir = -brain.strafeDir;
        brain.strafeFlipAt = now + 1300 + Math.random() * 1900;
      }

      if (dist > profile.idealRangeMax) {
        // Advance toward target with slight strafe angle
        moveDirX = nx + -nz * brain.strafeDir * 0.25;
        moveDirZ = nz + nx * brain.strafeDir * 0.25;
      } else if (dist < profile.idealRangeMin) {
        // Backpedal & strafe to keep clean paintball spacing
        moveDirX = -nx * 0.65 + -nz * brain.strafeDir * 0.75;
        moveDirZ = -nz * 0.65 + nx * brain.strafeDir * 0.75;
      } else if (Math.random() < profile.strafeChance || difficulty !== 'easy') {
        // Tactical strafe
        moveDirX = -nz * brain.strafeDir;
        moveDirZ = nx * brain.strafeDir;
      }

      // Stance variety (crouching behind cover on Medium/Hard)
      if (now >= brain.stanceUntil) {
        bot.stance =
          dist < profile.fireRange && Math.random() < profile.crouchChance ? 'crouch' : 'stand';
        brain.stanceUntil = now + 1800 + Math.random() * 1600;
      }

      // Shoot if in range, cooldown ready, and clear line of sight
      const targetImmune =
        (typeof bestTarget.immuneRemainingMs === 'number' && bestTarget.immuneRemainingMs > 200) ||
        (typeof bestTarget.serverImmuneUntil === 'number' && bestTarget.serverImmuneUntil > now + 200) ||
        (typeof bestTarget.immuneUntil === 'number' && bestTarget.immuneUntil > now + 200);

      if (
        !targetImmune &&
        dist <= profile.fireRange &&
        now >= brain.nextShotAt &&
        hasClearLineOfSight2D(bot.x, bot.z, bestTarget.x, bestTarget.z, obstacles)
      ) {
        const cooldownRange = profile.shotCooldownMaxMs - profile.shotCooldownMinMs;
        brain.nextShotAt = now + profile.shotCooldownMinMs + Math.random() * cooldownRange;

        const spread = (Math.random() - 0.5) * 2 * profile.aimSpreadRad;
        const shotAngle = aimYaw + spread;
        const paintColor = TEAM_PAINT_HEX[botNormTeam] || TEAM_PAINT_HEX.solo;
        const shotId = `bshot-${bot.id.slice(-4)}-${now.toString(36)}-${bi}`;
        const hSpeed = profile.projSpeed;
        const flightTime = Math.max(0.05, dist / hSpeed);
        const vy = Number(Math.max(-2.0, Math.min(2.5, 0.04 * flightTime)).toFixed(2));

        emittedShots.push({
          id: shotId,
          type: 'shot',
          ownerId: bot.id,
          ownerName: bot.name,
          ownerTeam: botNormTeam,
          x: Number(bot.x.toFixed(2)),
          z: Number(bot.z.toFixed(2)),
          angle: Number(shotAngle.toFixed(3)),
          vy,
          hSpeed,
          paintColor,
          damage: profile.damage,
          targetId: bestTarget.id,
          ts: now
        });
      }
    } else {
      // No opponents yet: patrol smoothly across mid-field
      const dxW = brain.waypointX - bot.x;
      const dzW = brain.waypointZ - bot.z;
      const distW = Math.hypot(dxW, dzW);
      if (distW < 2.5 || now >= brain.retargetAt) {
        brain.waypointX = (Math.random() - 0.5) * (halfW * 1.4);
        brain.waypointZ = (Math.random() - 0.5) * (halfD * 1.4);
        brain.retargetAt = now + 2500 + Math.random() * 2000;
      }
      if (distW > 0.5) {
        moveDirX = dxW / distW;
        moveDirZ = dzW / distW;
        aimYaw = Math.atan2(moveDirX, moveDirZ);
      }
    }

    // Soft separation from other players/bots so bots never stack inside each other
    for (let pi = 0; pi < activeParticipants.length; pi++) {
      const other = activeParticipants[pi];
      if (other.id === bot.id) continue;
      const sx = bot.x - other.x;
      const sz = bot.z - other.z;
      const dSq = sx * sx + sz * sz;
      if (dSq > 0.001 && dSq < 10.24) {
        const d = Math.sqrt(dSq);
        const push = (3.2 - d) / 3.2;
        moveDirX += (sx / d) * push * 1.2;
        moveDirZ += (sz / d) * push * 1.2;
      }
    }

    // Obstacle steering repulsion
    for (let oi = 0; oi < obstacles.length; oi++) {
      const obs = obstacles[oi];
      const ox = bot.x - obs.x;
      const oz = bot.z - obs.z;
      const avoidR = obs.r + 2.4;
      const dSq = ox * ox + oz * oz;
      if (dSq > 0.0001 && dSq < avoidR * avoidR) {
        const d = Math.sqrt(dSq);
        const push = (avoidR - d) / avoidR;
        moveDirX += (ox / d) * push * 2.1;
        moveDirZ += (oz / d) * push * 2.1;
      }
    }

    // Normalize velocity and integrate position
    const moveMag = Math.hypot(moveDirX, moveDirZ);
    const speedScale = bot.stance === 'crouch' ? 0.62 : 1.0;
    const speed = profile.moveSpeed * speedScale;
    if (moveMag > 0.05) {
      bot.vx = Number(((moveDirX / moveMag) * speed).toFixed(2));
      bot.vz = Number(((moveDirZ / moveMag) * speed).toFixed(2));
    } else {
      bot.vx = 0;
      bot.vz = 0;
    }

    let nextX = Math.max(-halfW, Math.min(halfW, bot.x + bot.vx * dt));
    let nextZ = Math.max(-halfD, Math.min(halfD, bot.z + bot.vz * dt));

    // Hard circle pushout against obstacles
    for (let oi = 0; oi < obstacles.length; oi++) {
      const obs = obstacles[oi];
      const ox = nextX - obs.x;
      const oz = nextZ - obs.z;
      const minR = obs.r + 1.05;
      const dSq = ox * ox + oz * oz;
      if (dSq < minR * minR) {
        const d = Math.sqrt(dSq) || 0.01;
        nextX = obs.x + (ox / d) * minR;
        nextZ = obs.z + (oz / d) * minR;
      }
    }

    bot.x = Number(Math.max(-halfW, Math.min(halfW, nextX)).toFixed(2));
    bot.z = Number(Math.max(-halfD, Math.min(halfD, nextZ)).toFixed(2));
    bot.rotY = Number(
      (bot.rotY + shortestAngleDiff(bot.rotY, aimYaw) * Math.min(1, dt * 8.5)).toFixed(3)
    );
    bot.updatedAt = now;
    bot.seq = (bot.seq || 0) + 1;
    movedBots.push(bot);
  }

  return { movedBots, emittedShots };
}
