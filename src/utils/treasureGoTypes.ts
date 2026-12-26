export type TreasureGameMode = 'classroom-hunt' | 'team-race' | 'boss-challenge';

export type TreasureChestRarity = 'wooden' | 'silver' | 'golden' | 'diamond' | 'legendary';

export type TreasureQuestionDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Expert';

export type TreasureQuestionCategory =
  | 'Vocabulary'
  | 'Grammar'
  | 'Reading'
  | 'Listening'
  | 'Speaking'
  | 'Science'
  | 'Mathematics'
  | 'General Knowledge';

export type TreasureQuestionType =
  | 'multiple-choice'
  | 'true-false'
  | 'fill-blank'
  | 'vocab-match'
  | 'sentence-order'
  | 'image-id'
  | 'listening'
  | 'grammar-fix'
  | 'short-answer';

export type WrongAnswerPolicy = 'retry' | 'reduce' | 'consume';

export type TreasureSpecialEventType =
  | 'GOLD_RUSH'
  | 'MYSTERY_CHEST'
  | 'TEAM_BONUS'
  | 'TREASURE_STORM';

export type GraphicsQualityPreset = 'auto' | 'low' | 'medium' | 'high';

export type MovementSafetyMode = 'indoor-walk' | 'stationary-desk';

export interface TreasureVocabPair {
  term: string;
  definition: string;
}

export interface TreasureQuestion {
  id: string;
  category: TreasureQuestionCategory;
  difficulty: TreasureQuestionDifficulty;
  type: TreasureQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  pairs?: TreasureVocabPair[];
  words?: string[];
  audioText?: string;
  imageKey?: 'compass' | 'telescope' | 'emerald' | 'hourglass' | 'scroll' | string;
  imageUrl?: string;
  incorrectSentence?: string;
  explanation: string;
  rewardGold: number;
  setId?: string;
}

export interface RarityConfig {
  id: TreasureChestRarity;
  label: string;
  tierLabel: string;
  minGold: number;
  maxGold: number;
  xpReward: number;
  gemReward: number;
  bossDamage: number;
  defaultDifficulty: TreasureQuestionDifficulty;
  primaryHex: string;
  accentHex: string;
  glowHex: string;
  badgeBg: string;
  badgeText: string;
}

export const CHEST_RARITY_CONFIG: Record<TreasureChestRarity, RarityConfig> = {
  wooden: {
    id: 'wooden',
    label: 'Wooden Chest',
    tierLabel: 'Common',
    minGold: 20,
    maxGold: 40,
    xpReward: 15,
    gemReward: 1,
    bossDamage: 35,
    defaultDifficulty: 'Easy',
    primaryHex: '#8B5A2B',
    accentHex: '#D97706',
    glowHex: '#FBBF24',
    badgeBg: 'bg-amber-900/20 border-amber-700/40',
    badgeText: 'text-amber-300',
  },
  silver: {
    id: 'silver',
    label: 'Silver Chest',
    tierLabel: 'Uncommon',
    minGold: 40,
    maxGold: 70,
    xpReward: 28,
    gemReward: 2,
    bossDamage: 55,
    defaultDifficulty: 'Medium',
    primaryHex: '#64748B',
    accentHex: '#E2E8F0',
    glowHex: '#38BDF8',
    badgeBg: 'bg-slate-400/20 border-slate-300/40',
    badgeText: 'text-slate-200',
  },
  golden: {
    id: 'golden',
    label: 'Golden Chest',
    tierLabel: 'Rare',
    minGold: 70,
    maxGold: 120,
    xpReward: 45,
    gemReward: 4,
    bossDamage: 85,
    defaultDifficulty: 'Hard',
    primaryHex: '#B45309',
    accentHex: '#FACC15',
    glowHex: '#FDE047',
    badgeBg: 'bg-yellow-500/20 border-yellow-400/50',
    badgeText: 'text-yellow-300',
  },
  diamond: {
    id: 'diamond',
    label: 'Diamond Chest',
    tierLabel: 'Epic',
    minGold: 120,
    maxGold: 200,
    xpReward: 75,
    gemReward: 7,
    bossDamage: 130,
    defaultDifficulty: 'Hard',
    primaryHex: '#0369A1',
    accentHex: '#38BDF8',
    glowHex: '#67E8F9',
    badgeBg: 'bg-sky-500/20 border-sky-300/50',
    badgeText: 'text-sky-200',
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary Chest',
    tierLabel: 'Special',
    minGold: 200,
    maxGold: 300,
    xpReward: 120,
    gemReward: 12,
    bossDamage: 200,
    defaultDifficulty: 'Expert',
    primaryHex: '#065F46',
    accentHex: '#10B981',
    glowHex: '#34D399',
    badgeBg: 'bg-emerald-500/25 border-emerald-400/60',
    badgeText: 'text-emerald-200',
  },
};

export interface TreasureTeamDefinition {
  id: string;
  name: string;
  colorHex: string;
  emblem: string;
  bannerClass: string;
  textClass: string;
}

export const DEFAULT_TREASURE_TEAMS: TreasureTeamDefinition[] = [
  {
    id: 'golden-phoenix',
    name: 'GOLDEN PHOENIX',
    colorHex: '#F59E0B',
    emblem: '🦅',
    bannerClass: 'from-amber-500 to-yellow-600',
    textClass: 'text-amber-400',
  },
  {
    id: 'red-dragons',
    name: 'RED DRAGONS',
    colorHex: '#EF4444',
    emblem: '🐉',
    bannerClass: 'from-rose-500 to-red-600',
    textClass: 'text-rose-400',
  },
  {
    id: 'blue-wolves',
    name: 'BLUE WOLVES',
    colorHex: '#0EA5E9',
    emblem: '🐺',
    bannerClass: 'from-sky-500 to-blue-600',
    textClass: 'text-sky-400',
  },
  {
    id: 'green-ninjas',
    name: 'GREEN NINJAS',
    colorHex: '#10B981',
    emblem: '🥷',
    bannerClass: 'from-emerald-500 to-teal-600',
    textClass: 'text-emerald-400',
  },
];

export interface ExplorerAvatarOption {
  id: string;
  name: string;
  emoji: string;
  title: string;
  accentHex: string;
}

export const EXPLORER_AVATARS: ExplorerAvatarOption[] = [
  { id: 'captain-leo', name: 'Captain Leo', emoji: '🧭', title: 'Pathfinder', accentHex: '#F59E0B' },
  { id: 'maya-gem', name: 'Maya Scout', emoji: '💎', title: 'Gem Seeker', accentHex: '#10B981' },
  { id: 'professor-owl', name: 'Hoot Scholar', emoji: '🦉', title: 'Lore Keeper', accentHex: '#38BDF8' },
  { id: 'kai-keymaster', name: 'Kai Keymaster', emoji: '🗝️', title: 'Vault Opener', accentHex: '#FBBF24' },
  { id: 'aria-compass', name: 'Aria Star', emoji: '🌟', title: 'Star Navigator', accentHex: '#FB7185' },
  { id: 'finn-lantern', name: 'Finn Lantern', emoji: '🏮', title: 'Cave Diver', accentHex: '#F97316' },
  { id: 'zoe-shield', name: 'Zoe Guardian', emoji: '🛡️', title: 'Boss Breaker', accentHex: '#22C55E' },
  { id: 'max-crown', name: 'Max Royal', emoji: '👑', title: 'Gold Baron', accentHex: '#EAB308' },
];

export interface CollectibleBadgeDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  accentHex: string;
}

export const COLLECTIBLE_BADGES: CollectibleBadgeDef[] = [
  {
    id: 'first-discovery',
    name: 'First Discovery',
    description: 'Open and solve your very first classroom treasure chest.',
    icon: '🗝️',
    accentHex: '#F59E0B',
  },
  {
    id: 'treasure-hunter',
    name: 'Treasure Hunter',
    description: 'Collect 4 or more treasure chests in a session.',
    icon: '🧰',
    accentHex: '#10B981',
  },
  {
    id: 'grammar-master',
    name: 'Grammar Master',
    description: 'Solve 2 Grammar challenges accurately.',
    icon: '📜',
    accentHex: '#38BDF8',
  },
  {
    id: 'vocabulary-champion',
    name: 'Vocabulary Champion',
    description: 'Master 2 Vocabulary or Matching challenges.',
    icon: '📖',
    accentHex: '#A78BFA',
  },
  {
    id: 'speed-solver',
    name: 'Speed Solver',
    description: 'Solve a treasure challenge accurately in under 8 seconds.',
    icon: '⚡',
    accentHex: '#FACC15',
  },
  {
    id: 'legendary-explorer',
    name: 'Legendary Explorer',
    description: 'Unlock a Diamond or Legendary treasure chest.',
    icon: '💎',
    accentHex: '#34D399',
  },
  {
    id: 'team-player',
    name: 'Team Player',
    description: 'Contribute 150+ Gold toward your team vault.',
    icon: '🛡️',
    accentHex: '#FB7185',
  },
];

export interface ClassroomLocationPreset {
  label: string;
  x: number;
  y: number;
  azimuthDeg: number;
  elevationDeg: number;
  distanceMeters: number;
}

export const CLASSROOM_LOCATION_PRESETS: ClassroomLocationPreset[] = [
  { label: 'Beside Whiteboard', x: 50, y: 14, azimuthDeg: 0, elevationDeg: 4, distanceMeters: 2.0 },
  { label: 'Near Classroom Door', x: 14, y: 26, azimuthDeg: 310, elevationDeg: -2, distanceMeters: 2.4 },
  { label: "Beside Teacher's Desk", x: 78, y: 20, azimuthDeg: 42, elevationDeg: -4, distanceMeters: 1.8 },
  { label: 'Reading Bookshelf', x: 86, y: 52, azimuthDeg: 88, elevationDeg: 2, distanceMeters: 2.6 },
  { label: 'Sunlight Window Sill', x: 14, y: 56, azimuthDeg: 268, elevationDeg: 5, distanceMeters: 2.3 },
  { label: 'Science Corner Table', x: 80, y: 80, azimuthDeg: 135, elevationDeg: -3, distanceMeters: 2.9 },
  { label: 'Art Supply Cabinet', x: 22, y: 82, azimuthDeg: 220, elevationDeg: 0, distanceMeters: 2.7 },
  { label: 'Center Explorer Rug', x: 50, y: 50, azimuthDeg: 180, elevationDeg: -8, distanceMeters: 1.4 },
  { label: 'Globe & Map Stand', x: 35, y: 28, azimuthDeg: 336, elevationDeg: 3, distanceMeters: 2.1 },
  { label: 'Back Bulletin Board', x: 52, y: 86, azimuthDeg: 175, elevationDeg: 6, distanceMeters: 3.1 },
];

export interface TreasureNode {
  id: string;
  label: string;
  rarity: TreasureChestRarity;
  difficulty: TreasureQuestionDifficulty;
  rewardGold: number;
  xpReward: number;
  gemReward: number;
  x: number;
  y: number;
  azimuthDeg: number;
  elevationDeg: number;
  distanceMeters: number;
  visible: boolean;
  maxAttempts: number;
  multiTeamCollectible: boolean;
  isMysteryChest?: boolean;
  questionId: string;
  publicQuestion?: Omit<TreasureQuestion, 'correctAnswer' | 'acceptedAnswers'>;
  collectedByPlayerIds: string[];
  collectedByTeamIds: string[];
  status: 'available' | 'collected';
  lastCollectedByName?: string;
  lastCollectedAt?: number;
}

export interface TreasurePlayerState {
  id: string;
  displayName: string;
  avatarId: string;
  teamId: string;
  gold: number;
  gems: number;
  xp: number;
  treasuresCollected: number;
  correctAnswers: number;
  incorrectAnswers: number;
  streak: number;
  badges: string[];
  discoveredRarities: TreasureChestRarity[];
  attemptsByTreasure: Record<string, number>;
  connected: boolean;
  isBot?: boolean;
  lockProgress?: number;
  joinedAt: number;
  lastSeenAt: number;
}

export interface TreasureTeamSummary {
  id: string;
  name: string;
  colorHex: string;
  emblem: string;
  totalGold: number;
  totalGems: number;
  totalTreasures: number;
  correctAnswers: number;
  incorrectAnswers: number;
  memberCount: number;
  inventoryRarities: TreasureChestRarity[];
}

export interface TreasureActivityItem {
  id: string;
  timestamp: number;
  kind: 'discovery' | 'correct' | 'event' | 'boss' | 'join' | 'milestone';
  message: string;
  teamId?: string;
  playerName?: string;
  goldDelta?: number;
  rarity?: TreasureChestRarity;
}

export interface ActiveSpecialEvent {
  type: TreasureSpecialEventType;
  title: string;
  subtitle: string;
  startedAt: number;
  expiresAt: number;
  bonusClaimedByTeamId?: string;
  targetAnswersAtStart?: Record<string, number>;
}

export type RarityDifficultyMapping = Record<
  TreasureChestRarity,
  {
    difficulty: TreasureQuestionDifficulty | 'Any';
    category: TreasureQuestionCategory | 'All';
  }
>;

export type TreasureHuntMode = 'treasure-hunt' | 'gift-hunt';

export type GiftWrapId = 'tree' | 'ice' | 'classic' | 'golden' | 'magic';
export type GiftWrapTier = 'basic' | 'expensive';
export type GiftToyRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface GiftWrapDefinition {
  id: GiftWrapId;
  name: string;
  tier: GiftWrapTier;
  tierLabel: 'Basic Wrap' | 'Expensive Wrap';
  accentHex: string;
  glowHex: string;
  description: string;
}

export const GIFT_WRAP_DEFS: GiftWrapDefinition[] = [
  {
    id: 'tree',
    name: 'Tree Wrap',
    tier: 'basic',
    tierLabel: 'Basic Wrap',
    accentHex: '#22C55E',
    glowHex: 'rgba(34,197,94,0.45)',
    description: 'Festive pine-tree paper. Catches Common & Rare toys.',
  },
  {
    id: 'ice',
    name: 'Ice Wrap',
    tier: 'basic',
    tierLabel: 'Basic Wrap',
    accentHex: '#38BDF8',
    glowHex: 'rgba(56,189,248,0.45)',
    description: 'Frosty snowflake paper. Catches Common & Rare toys.',
  },
  {
    id: 'classic',
    name: 'Classic Wrap',
    tier: 'basic',
    tierLabel: 'Basic Wrap',
    accentHex: '#EF4444',
    glowHex: 'rgba(239,68,68,0.45)',
    description: 'Classic red snowflake & gold ribbon. Most frequent basic wrap.',
  },
  {
    id: 'golden',
    name: 'Golden Wrap',
    tier: 'expensive',
    tierLabel: 'Expensive Wrap',
    accentHex: '#FACC15',
    glowHex: 'rgba(250,204,21,0.65)',
    description: 'Rare 24K golden wrap! Catches ALL toys including Epic & Legendary.',
  },
  {
    id: 'magic',
    name: 'Magic Wrap',
    tier: 'expensive',
    tierLabel: 'Expensive Wrap',
    accentHex: '#E879F9',
    glowHex: 'rgba(232,121,249,0.65)',
    description: 'Rare rainbow magic wrap! Catches ALL toys including Epic & Legendary.',
  },
];

export interface GiftToyDefinition {
  id: string;
  name: string;
  rarity: GiftToyRarity;
  rarityLabel: string;
  minCoins: number;
  maxCoins: number;
  requiresExpensiveWrap: boolean;
  accentHex: string;
  ringHex: string;
  spawnWeight: number;
}

export const GIFT_TOY_CATALOG: GiftToyDefinition[] = [
  // Common Toys (10-30 coins)
  {
    id: 'teddy-bear',
    name: 'Teddy Bear',
    rarity: 'common',
    rarityLabel: 'Common',
    minCoins: 10,
    maxCoins: 30,
    requiresExpensiveWrap: false,
    accentHex: '#38BDF8',
    ringHex: '#38BDF8',
    spawnWeight: 18,
  },
  {
    id: 'toy-ball',
    name: 'Toy Ball',
    rarity: 'common',
    rarityLabel: 'Common',
    minCoins: 10,
    maxCoins: 30,
    requiresExpensiveWrap: false,
    accentHex: '#38BDF8',
    ringHex: '#38BDF8',
    spawnWeight: 16,
  },
  {
    id: 'toy-car',
    name: 'Toy Car',
    rarity: 'common',
    rarityLabel: 'Common',
    minCoins: 10,
    maxCoins: 30,
    requiresExpensiveWrap: false,
    accentHex: '#38BDF8',
    ringHex: '#38BDF8',
    spawnWeight: 16,
  },
  {
    id: 'dolls',
    name: 'Dolls',
    rarity: 'common',
    rarityLabel: 'Common',
    minCoins: 10,
    maxCoins: 30,
    requiresExpensiveWrap: false,
    accentHex: '#38BDF8',
    ringHex: '#38BDF8',
    spawnWeight: 15,
  },
  // Rare Toys (50-100 coins)
  {
    id: 'robot',
    name: 'Robot',
    rarity: 'rare',
    rarityLabel: 'Rare',
    minCoins: 50,
    maxCoins: 100,
    requiresExpensiveWrap: false,
    accentHex: '#10B981',
    ringHex: '#34D399',
    spawnWeight: 12,
  },
  {
    id: 'rc-car',
    name: 'RC Car',
    rarity: 'rare',
    rarityLabel: 'Rare',
    minCoins: 50,
    maxCoins: 100,
    requiresExpensiveWrap: false,
    accentHex: '#10B981',
    ringHex: '#34D399',
    spawnWeight: 11,
  },
  {
    id: 'train-set',
    name: 'Train Set',
    rarity: 'rare',
    rarityLabel: 'Rare',
    minCoins: 50,
    maxCoins: 100,
    requiresExpensiveWrap: false,
    accentHex: '#10B981',
    ringHex: '#34D399',
    spawnWeight: 10,
  },
  {
    id: 'dollhouse',
    name: 'Dollhouse',
    rarity: 'rare',
    rarityLabel: 'Rare',
    minCoins: 50,
    maxCoins: 100,
    requiresExpensiveWrap: false,
    accentHex: '#10B981',
    ringHex: '#34D399',
    spawnWeight: 10,
  },
  // Epic Toys (150-300 coins - Expensive Wrap ONLY)
  {
    id: 'bicycle',
    name: 'Bicycle',
    rarity: 'epic',
    rarityLabel: 'Epic',
    minCoins: 150,
    maxCoins: 300,
    requiresExpensiveWrap: true,
    accentHex: '#A855F7',
    ringHex: '#C084FC',
    spawnWeight: 6,
  },
  {
    id: 'gaming-console',
    name: 'Gaming Console',
    rarity: 'epic',
    rarityLabel: 'Epic',
    minCoins: 150,
    maxCoins: 300,
    requiresExpensiveWrap: true,
    accentHex: '#A855F7',
    ringHex: '#C084FC',
    spawnWeight: 7,
  },
  {
    id: 'electric-scooter',
    name: 'Electric Scooter',
    rarity: 'epic',
    rarityLabel: 'Epic',
    minCoins: 150,
    maxCoins: 300,
    requiresExpensiveWrap: true,
    accentHex: '#A855F7',
    ringHex: '#C084FC',
    spawnWeight: 6,
  },
  {
    id: 'premium-lego',
    name: 'Premium LEGO Set',
    rarity: 'epic',
    rarityLabel: 'Epic',
    minCoins: 150,
    maxCoins: 300,
    requiresExpensiveWrap: true,
    accentHex: '#A855F7',
    ringHex: '#C084FC',
    spawnWeight: 6,
  },
  // Legendary Toys (500-1,000 coins - Expensive Wrap ONLY)
  {
    id: 'luxury-gaming-pc',
    name: 'Luxury Gaming PC',
    rarity: 'legendary',
    rarityLabel: 'Legendary',
    minCoins: 500,
    maxCoins: 1000,
    requiresExpensiveWrap: true,
    accentHex: '#F59E0B',
    ringHex: '#FACC15',
    spawnWeight: 3,
  },
  {
    id: 'golden-teddy',
    name: 'Golden Teddy Bear',
    rarity: 'legendary',
    rarityLabel: 'Legendary',
    minCoins: 500,
    maxCoins: 1000,
    requiresExpensiveWrap: true,
    accentHex: '#F59E0B',
    ringHex: '#FACC15',
    spawnWeight: 4,
  },
  {
    id: 'giant-mystery-box',
    name: 'Giant Mystery Box',
    rarity: 'legendary',
    rarityLabel: 'Legendary',
    minCoins: 500,
    maxCoins: 1000,
    requiresExpensiveWrap: true,
    accentHex: '#F59E0B',
    ringHex: '#FACC15',
    spawnWeight: 3,
  },
  {
    id: 'magical-christmas-treasure',
    name: 'Magical Christmas Treasure',
    rarity: 'legendary',
    rarityLabel: 'Legendary',
    minCoins: 500,
    maxCoins: 1000,
    requiresExpensiveWrap: true,
    accentHex: '#F59E0B',
    ringHex: '#FACC15',
    spawnWeight: 4,
  },
];

export const TREASURE_BOX_TOY_ID = 'treasure-box';
export const TREASURE_BOX_EVERY_N_PRESENTS = 10;

export type TreasureBoxSurpriseType = 'plus_1000' | 'plus_500' | 'x2' | 'x3' | 'swap';

export interface TreasureBoxSurprise {
  type: TreasureBoxSurpriseType;
  label: string;
  coinsDelta: number;
  newTotalGold?: number;
  swappedWithPlayerName?: string;
  swappedWithPlayerId?: string;
}

export const TREASURE_BOX_TOY_DEF: GiftToyDefinition = {
  id: TREASURE_BOX_TOY_ID,
  name: 'Treasure Box',
  rarity: 'legendary',
  rarityLabel: 'Treasure',
  minCoins: 500,
  maxCoins: 1000,
  requiresExpensiveWrap: false,
  accentHex: '#F59E0B',
  ringHex: '#FACC15',
  spawnWeight: 0,
};

export function resolveGiftToyDef(
  toyId?: string,
  isTreasureBox?: boolean
): GiftToyDefinition {
  if (isTreasureBox || toyId === TREASURE_BOX_TOY_ID) {
    return TREASURE_BOX_TOY_DEF;
  }
  return GIFT_TOY_CATALOG.find((t) => t.id === toyId) || GIFT_TOY_CATALOG[0];
}

export interface SharedGiftPresent {
  id: string;
  toyId: string;
  coinValue: number;
  isTreasureBox?: boolean;
  treasureBoxSurprise?: TreasureBoxSurprise;
  anchorYawDeg: number;
  anchorPitchDeg: number;
  spawnedAt: number;
  expiresAt: number;
  status: 'active' | 'wrapping' | 'caught';
  wrapHits?: number;
  requiredWraps?: number;
  spawnedByPlayerId?: string;
  wrappingByPlayerId?: string;
  wrappingByPlayerName?: string;
  wrappingWithWrapId?: GiftWrapId;
  wrappingUntil?: number;
  stolenFromPlayerName?: string;
  stealCount?: number;
  caughtByPlayerId?: string;
  caughtByPlayerName?: string;
  caughtWithWrapId?: GiftWrapId;
  caughtAt?: number;
}

export interface SharedGiftThrowEvent {
  throwId: string;
  presentId: string;
  playerId: string;
  playerName: string;
  playerAvatarEmoji: string;
  wrapId: GiftWrapId;
  outcome: 'wrapping' | 'stolen' | 'hit' | 'bounced';
  wrapHits?: number;
  requiredWraps?: number;
  stolenFromPlayerName?: string;
  coinsEarned?: number;
  isTreasureBox?: boolean;
  treasureBoxSurprise?: TreasureBoxSurprise;
  createdAt: number;
}

export interface GiftThrowServerResult {
  ok: boolean;
  outcome?: 'wrapping' | 'stolen' | 'hit' | 'bounced';
  wrapHits?: number;
  requiredWraps?: number;
  alreadyCaughtBy?: string;
  stolenFromPlayerName?: string;
  wrappingUntil?: number;
  coinsEarned?: number;
  toyName?: string;
  wrapId?: GiftWrapId;
  isTreasureBox?: boolean;
  treasureBoxSurprise?: TreasureBoxSurprise;
  throwEvent?: SharedGiftThrowEvent;
  error?: string;
  state?: TreasureRoomPublicState;
}

export interface GiftQuestionServerResult {
  ok: boolean;
  correct?: boolean;
  correctAnswer?: string;
  explanation?: string;
  error?: string;
  state?: TreasureRoomPublicState;
}

export interface GiftCatchServerResult {
  ok: boolean;
  coinsEarned?: number;
  toyName?: string;
  wrapId?: GiftWrapId;
  error?: string;
  state?: TreasureRoomPublicState;
}

export interface TreasureSessionSettings {
  sessionName: string;
  mode: TreasureGameMode;
  huntMode?: TreasureHuntMode;
  teamCount: number;
  durationSec: number;
  totalTreasures: number;
  wrongAnswerPolicy: WrongAnswerPolicy;
  multiTeamDefault: boolean;
  maxAttemptsDefault: number;
  movementSafetyMode: MovementSafetyMode;
  graphicsQuality?: GraphicsQualityPreset;
  roomCalibrationOffsetDeg: number;
  goldMultiplier: number;
  autoRandomEvents: boolean;
  bossMaxHp: number;
  questionOrder?: 'random' | 'ordered';
  matchFormat?: 'solo' | 'teams';
  rarityMapping: RarityDifficultyMapping;
}

export interface TreasureRoomPublicState {
  roomCode: string;
  hostId: string;
  status: 'LOBBY' | 'ACTIVE' | 'PAUSED' | 'ENDED';
  createdAt: number;
  startedAt: number | null;
  pausedAt: number | null;
  accumulatedPauseMs: number;
  endedAt: number | null;
  remainingSec: number;
  settings: TreasureSessionSettings;
  teams: TreasureTeamSummary[];
  players: TreasurePlayerState[];
  treasures: TreasureNode[];
  publicQuestions: Array<Omit<TreasureQuestion, 'correctAnswer' | 'acceptedAnswers'>>;
  activities: TreasureActivityItem[];
  bossHp: number;
  bossMaxHp: number;
  bossDefeated: boolean;
  activeEvent: ActiveSpecialEvent | null;
  sharedGiftPresent?: SharedGiftPresent | null;
  recentGiftThrows?: SharedGiftThrowEvent[];
}

export interface SubmitAnswerServerResult {
  ok: boolean;
  correct?: boolean;
  chestUnlocked?: boolean;
  lockProgress?: number;
  error?: string;
  goldEarned?: number;
  gemsEarned?: number;
  xpEarned?: number;
  bossDamageDealt?: number;
  firstAttemptBonus?: number;
  newBadges?: string[];
  correctAnswer?: string;
  explanation?: string;
  attemptsRemaining?: number;
  chestLockedForPlayer?: boolean;
  state?: TreasureRoomPublicState;
}

export interface TreasureSessionReport {
  sessionId: string;
  roomCode: string;
  sessionName: string;
  mode: TreasureGameMode;
  completedAt: number;
  durationPlayedSec: number;
  winningTeamName: string;
  winningTeamColor: string;
  totalGoldCollected: number;
  totalTreasuresDiscovered: number;
  totalCorrectAnswers: number;
  totalIncorrectAnswers: number;
  bossDefeated: boolean;
  bestExplorerName: string;
  bestExplorerGold: number;
  mostAccurateTeamName: string;
  mostTreasuresTeamName: string;
  teams: TreasureTeamSummary[];
  players: Array<{
    id: string;
    displayName: string;
    teamName: string;
    gold: number;
    gems: number;
    xp: number;
    treasuresCollected: number;
    correctAnswers: number;
    incorrectAnswers: number;
    accuracyPct: number;
    badges: string[];
  }>;
  settingsSnapshot: TreasureSessionSettings;
}

export const DEFAULT_RARITY_MAPPING: RarityDifficultyMapping = {
  wooden: { difficulty: 'Easy', category: 'All' },
  silver: { difficulty: 'Medium', category: 'All' },
  golden: { difficulty: 'Hard', category: 'All' },
  diamond: { difficulty: 'Hard', category: 'All' },
  legendary: { difficulty: 'Expert', category: 'All' },
};

export const DEFAULT_TREASURE_SETTINGS: TreasureSessionSettings = {
  sessionName: 'Classroom Game',
  mode: 'classroom-hunt',
  huntMode: 'gift-hunt',
  matchFormat: 'solo',
  questionOrder: 'random',
  teamCount: 2,
  durationSec: 300,
  totalTreasures: 15,
  wrongAnswerPolicy: 'retry',
  multiTeamDefault: true,
  maxAttemptsDefault: 3,
  movementSafetyMode: 'indoor-walk',
  graphicsQuality: 'auto',
  roomCalibrationOffsetDeg: 0,
  goldMultiplier: 1,
  autoRandomEvents: false,
  bossMaxHp: 1200,
  rarityMapping: DEFAULT_RARITY_MAPPING,
};

export const STARTER_TREASURE_QUESTIONS: TreasureQuestion[] = [
  {
    id: 'tg-q1',
    category: 'Grammar',
    difficulty: 'Easy',
    type: 'multiple-choice',
    prompt: 'Complete the sentence: She _____ to school every morning.',
    options: ['go', 'goes', 'going', 'gone'],
    correctAnswer: 'goes',
    explanation: 'With singular third-person subjects (she/he/it) in the present simple, add -es to "go" -> "goes".',
    rewardGold: 30,
  },
  {
    id: 'tg-q2',
    category: 'Science',
    difficulty: 'Easy',
    type: 'true-false',
    prompt: 'True or False: Plants release oxygen during photosynthesis.',
    options: ['True', 'False'],
    correctAnswer: 'True',
    explanation: 'Plants use sunlight, water, and carbon dioxide to produce glucose and release oxygen.',
    rewardGold: 30,
  },
  {
    id: 'tg-q3',
    category: 'Vocabulary',
    difficulty: 'Easy',
    type: 'fill-blank',
    prompt: 'Fill in the missing word: Explorers use a magnetic _____ to find North.',
    correctAnswer: 'compass',
    acceptedAnswers: ['compass', 'a compass'],
    explanation: 'A magnetic compass needle aligns with Earth’s magnetic field to point North.',
    rewardGold: 35,
  },
  {
    id: 'tg-q4',
    category: 'Mathematics',
    difficulty: 'Easy',
    type: 'multiple-choice',
    prompt: 'An explorer finds 4 bags with 8 gold coins in each bag. How many coins is that in total?',
    options: ['24', '32', '36', '40'],
    correctAnswer: '32',
    explanation: '4 multiplied by 8 equals 32 gold coins.',
    rewardGold: 30,
  },
  {
    id: 'tg-q5',
    category: 'Vocabulary',
    difficulty: 'Medium',
    type: 'vocab-match',
    prompt: 'Match each adventure word to its meaning:',
    pairs: [
      { term: 'Expedition', definition: 'A journey organized for exploration' },
      { term: 'Artifact', definition: 'An ancient object made by humans' },
      { term: 'Navigate', definition: 'To plan and direct a route accurately' },
    ],
    correctAnswer:
      'Expedition:A journey organized for exploration|Artifact:An ancient object made by humans|Navigate:To plan and direct a route accurately',
    explanation: 'Expedition, artifact, and navigate are essential exploration terms.',
    rewardGold: 60,
  },
  {
    id: 'tg-q6',
    category: 'Grammar',
    difficulty: 'Medium',
    type: 'sentence-order',
    prompt: 'Arrange the words to build a grammatically accurate sentence:',
    words: ['hidden', 'discovered', 'chest', 'The', 'explorers', 'a'],
    correctAnswer: 'The explorers discovered a hidden chest',
    acceptedAnswers: ['The explorers discovered a hidden chest', 'The explorers discovered a hidden chest.'],
    explanation: 'Subject ("The explorers") + Verb ("discovered") + Object ("a hidden chest").',
    rewardGold: 55,
  },
  {
    id: 'tg-q7',
    category: 'General Knowledge',
    difficulty: 'Easy',
    type: 'image-id',
    imageKey: 'compass',
    prompt: 'Identify this brass navigation instrument used by explorers:',
    options: ['Compass', 'Barometer', 'Microscope', 'Metronome'],
    correctAnswer: 'Compass',
    explanation: 'A brass pocket compass indicates cardinal directions (N, E, S, W).',
    rewardGold: 40,
  },
  {
    id: 'tg-q8',
    category: 'Listening',
    difficulty: 'Medium',
    type: 'listening',
    audioText: 'Listen carefully: Meet the expedition team beside the eastern lighthouse at quarter past seven.',
    prompt: 'Tap Listen and answer: Where should the expedition team meet?',
    options: [
      'Beside the eastern lighthouse',
      'Inside the western museum',
      'Under the harbor bridge',
      'Near the mountain cabin',
    ],
    correctAnswer: 'Beside the eastern lighthouse',
    explanation: 'The spoken message states: "beside the eastern lighthouse at quarter past seven."',
    rewardGold: 65,
  },
  {
    id: 'tg-q9',
    category: 'Grammar',
    difficulty: 'Medium',
    type: 'grammar-fix',
    incorrectSentence: 'Yesterday our team finded three silver keys.',
    prompt: 'Rewrite or type the corrected irregular past-tense verb for "finded":',
    correctAnswer: 'found',
    acceptedAnswers: ['found', 'Yesterday our team found three silver keys', 'Yesterday our team found three silver keys.'],
    explanation: '"Find" is an irregular verb; its past tense is "found", never "finded".',
    rewardGold: 60,
  },
  {
    id: 'tg-q10',
    category: 'Science',
    difficulty: 'Medium',
    type: 'short-answer',
    prompt: 'What force pulls objects toward the center of the Earth?',
    correctAnswer: 'gravity',
    acceptedAnswers: ['gravity', 'gravitational force'],
    explanation: 'Gravity is the attractive force between masses that pulls objects toward Earth’s center.',
    rewardGold: 55,
  },
  {
    id: 'tg-q11',
    category: 'Reading',
    difficulty: 'Medium',
    type: 'multiple-choice',
    prompt:
      'Read: "Although the cavern was pitch dark, Maya lit her lantern and noticed carved arrows on the stone wall." What helped Maya see the arrows?',
    options: ['Her lit lantern', 'Sunlight from a window', 'A glowing smartphone', 'Lightning outside'],
    correctAnswer: 'Her lit lantern',
    explanation: 'The passage states Maya lit her lantern inside the pitch-dark cavern.',
    rewardGold: 55,
  },
  {
    id: 'tg-q12',
    category: 'Speaking',
    difficulty: 'Easy',
    type: 'multiple-choice',
    prompt: 'Which polite phrase is best when asking a teammate for help solving a clue?',
    options: [
      'Could we look at this clue together?',
      'Give me the answer right now.',
      'You are doing it wrong.',
      'Do not touch my screen.',
    ],
    correctAnswer: 'Could we look at this clue together?',
    explanation: '"Could we..." invites collaborative teamwork politely.',
    rewardGold: 35,
  },
  {
    id: 'tg-q13',
    category: 'Mathematics',
    difficulty: 'Hard',
    type: 'multiple-choice',
    prompt: 'A Golden Chest holds 120 coins. Your 4-member team shares them equally, then each member earns 15 bonus coins. How many coins does each member have?',
    options: ['35', '45', '50', '60'],
    correctAnswer: '45',
    explanation: '120 ÷ 4 = 30 coins each, plus 15 bonus coins = 45 coins.',
    rewardGold: 95,
  },
  {
    id: 'tg-q14',
    category: 'Grammar',
    difficulty: 'Hard',
    type: 'multiple-choice',
    prompt: 'Choose the correct conditional form: "If we _____ the map earlier, we would have reached the vault before noon."',
    options: ['had studied', 'study', 'will study', 'are studying'],
    correctAnswer: 'had studied',
    explanation: 'Third conditional sentences use "If + past perfect (had studied), ... would have + past participle."',
    rewardGold: 100,
  },
  {
    id: 'tg-q15',
    category: 'Vocabulary',
    difficulty: 'Hard',
    type: 'multiple-choice',
    prompt: 'What does the adjective "resilient" mean when describing an explorer?',
    options: [
      'Able to recover quickly from difficulties',
      'Afraid of travelling outdoors',
      'Easily distracted by shiny objects',
      'Unwilling to work in a group',
    ],
    correctAnswer: 'Able to recover quickly from difficulties',
    explanation: 'Resilient people adapt and bounce back quickly from challenges.',
    rewardGold: 95,
  },
  {
    id: 'tg-q16',
    category: 'General Knowledge',
    difficulty: 'Hard',
    type: 'image-id',
    imageKey: 'emerald',
    prompt: 'Identify this deep-green precious gemstone prized by ancient civilizations:',
    options: ['Emerald', 'Sapphire', 'Ruby', 'Topaz'],
    correctAnswer: 'Emerald',
    explanation: 'Emeralds are vibrant green gemstones from the mineral family beryl.',
    rewardGold: 110,
  },
  {
    id: 'tg-q17',
    category: 'Science',
    difficulty: 'Hard',
    type: 'true-false',
    prompt: 'True or False: Sound waves travel faster through water than through air.',
    options: ['True', 'False'],
    correctAnswer: 'True',
    explanation: 'Because water molecules are packed much closer together than air molecules, sound travels over 4 times faster in water.',
    rewardGold: 90,
  },
  {
    id: 'tg-q18',
    category: 'Listening',
    difficulty: 'Hard',
    type: 'listening',
    audioText: 'Captain’s log: Turn forty degrees west after passing the twin coral reefs, then anchor in three meters of water.',
    prompt: 'Listen to the Captain’s log: Which direction should the ship turn after the twin coral reefs?',
    options: ['Forty degrees west', 'Forty degrees east', 'Ninety degrees north', 'Straight south'],
    correctAnswer: 'Forty degrees west',
    explanation: 'The Captain’s log instructs turning forty degrees west after passing the twin coral reefs.',
    rewardGold: 115,
  },
  {
    id: 'tg-q19',
    category: 'General Knowledge',
    difficulty: 'Medium',
    type: 'multiple-choice',
    prompt: 'Which ocean is the largest and deepest on Earth?',
    options: ['Pacific Ocean', 'Atlantic Ocean', 'Indian Ocean', 'Arctic Ocean'],
    correctAnswer: 'Pacific Ocean',
    explanation: 'The Pacific Ocean covers more than 30% of Earth’s surface and contains the Mariana Trench.',
    rewardGold: 60,
  },
  {
    id: 'tg-q20',
    category: 'Mathematics',
    difficulty: 'Expert',
    type: 'short-answer',
    prompt: 'Solve for x: 3x + 14 = 50',
    correctAnswer: '12',
    acceptedAnswers: ['12', 'x=12', 'x = 12'],
    explanation: 'Subtract 14 from both sides (3x = 36), then divide by 3 to get x = 12.',
    rewardGold: 240,
  },
  {
    id: 'tg-q21',
    category: 'Reading',
    difficulty: 'Expert',
    type: 'multiple-choice',
    prompt:
      'Read: "While rival crews raced past the weathered stone obelisk, Elena paused to translate its carvings—revealing that the real vault lay beneath their feet." What theme does this illustrate?',
    options: [
      'Careful observation and patience lead to greater rewards',
      'Speed is always more important than accuracy',
      'Ancient carvings never contain useful information',
      'Solo explorers never need maps',
    ],
    correctAnswer: 'Careful observation and patience lead to greater rewards',
    explanation: 'Elena succeeded by carefully studying the inscriptions rather than rushing.',
    rewardGold: 260,
  },
  {
    id: 'tg-q22',
    category: 'Science',
    difficulty: 'Expert',
    type: 'multiple-choice',
    prompt: 'Why does a magnetic compass needle point toward Earth’s geographic North Pole?',
    options: [
      'Earth’s liquid outer core generates a planetary magnetic field',
      'Ocean tides pull metal needles northward',
      'Sunlight heats the northern hemisphere more than the equator',
      'Gravity is only present at the North Pole',
    ],
    correctAnswer: 'Earth’s liquid outer core generates a planetary magnetic field',
    explanation: 'Convection of molten iron and nickel in Earth’s outer core creates the geomagnetic field.',
    rewardGold: 250,
  },
];

export function splitStudioEmbeddedMedia(raw: unknown): { text: string; media: string } {
  const s = String(raw ?? '').trim();
  if (!s) return { text: '', media: '' };
  if (s.includes('|||')) {
    const parts = s.split('|||');
    const text = (parts[0] || '').trim();
    const media = parts.slice(1).join('|||').trim();
    return { text, media };
  }
  if (/^(https?:\/\/|data:image\/|\/assets\/)/i.test(s)) {
    return { text: '', media: s };
  }
  return { text: s, media: '' };
}

function extractPlainOptionLabel(rawOpt: string): string {
  const parsed = splitStudioEmbeddedMedia(rawOpt);
  return parsed.text || parsed.media || String(rawOpt || '').trim();
}

function serializeStudioOption(opt: any, fallbackImage?: string): string {
  if (typeof opt === 'string') {
    const trimmed = opt.trim();
    if (!trimmed) return '';
    if (fallbackImage && !trimmed.includes('|||') && !/^(https?:\/\/|data:image\/)/i.test(trimmed)) {
      return `${trimmed}|||${fallbackImage}`;
    }
    return trimmed;
  }
  if (opt && typeof opt === 'object') {
    const text = String(opt.text ?? opt.label ?? opt.word ?? opt.answer ?? '').trim();
    const img = String(opt.image ?? opt.imageUrl ?? opt.media ?? fallbackImage ?? '').trim();
    if (text && img && !text.includes('|||')) return `${text}|||${img}`;
    return text || img;
  }
  return '';
}

function resolveLetterOrNumberIndex(raw: unknown, length: number): number {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < length) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      if (n >= 0 && n < length) return n;
    }
    if (/^[A-Fa-f]$/.test(trimmed)) {
      const idx = trimmed.toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < length) return idx;
    }
  }
  return -1;
}

export function adaptStudioQuestionsToTreasureGo(initialGame: any): TreasureQuestion[] {
  if (!initialGame || typeof initialGame !== 'object') return [];

  // Prefer the freshest active question list (customQuestions / questions from My Games & GameModeModal)
  // before falling back to treasureQuestions, universalItems, cards, or sentences.
  const nestedData =
    initialGame.data && typeof initialGame.data === 'object' ? initialGame.data : null;

  let rawList: any[] = [];
  if (Array.isArray(initialGame.customQuestions) && initialGame.customQuestions.length > 0) {
    rawList = initialGame.customQuestions;
  } else if (Array.isArray(initialGame.questions) && initialGame.questions.length > 0) {
    rawList = initialGame.questions;
  } else if (Array.isArray(initialGame.treasureQuestions) && initialGame.treasureQuestions.length > 0) {
    rawList = initialGame.treasureQuestions;
  } else if (Array.isArray(initialGame.universalItems) && initialGame.universalItems.length > 0) {
    rawList = initialGame.universalItems;
  } else if (Array.isArray(initialGame.customSentences) && initialGame.customSentences.length > 0) {
    rawList = initialGame.customSentences;
  } else if (Array.isArray(initialGame.sentences) && initialGame.sentences.length > 0) {
    rawList = initialGame.sentences;
  } else if (Array.isArray(initialGame.cards) && initialGame.cards.length > 0) {
    const cardDeck = initialGame.cards.filter((c: any) => c && typeof c === 'object');
    const backPool = Array.from(
      new Set(
        cardDeck
          .map((c: any) =>
            serializeStudioOption(
              c.backText || c.back || c.answer || c.definition || c.meaning || '',
              c.backMedia || c.backImage || ''
            )
          )
          .filter(Boolean)
      )
    );
    rawList = cardDeck.map((c: any, idx: number) => {
      const frontText = String(c.frontText || c.front || c.term || c.word || '').trim();
      const frontMedia = String(c.frontMedia || c.frontImage || c.image || c.imageUrl || '').trim();
      const backOpt = serializeStudioOption(
        c.backText || c.back || c.answer || c.definition || c.meaning || '',
        c.backMedia || c.backImage || ''
      );
      const distractors = backPool.filter((b) => b !== backOpt).slice(0, 3);
      const options = backOpt && distractors.length >= 1 ? [backOpt, ...distractors] : backOpt ? [backOpt] : [];
      return {
        id: c.id || `card-tg-${idx + 1}`,
        question: frontText || (frontMedia ? 'Look at the picture and choose the correct answer:' : ''),
        image: frontMedia,
        options,
        answerIndex: 0,
        correctAnswer: backOpt,
      };
    });
  } else if (nestedData && Array.isArray(nestedData.questions) && nestedData.questions.length > 0) {
    rawList = nestedData.questions;
  } else if (Array.isArray(initialGame.items) && initialGame.items.length > 0) {
    rawList = initialGame.items;
  }

  if (!Array.isArray(rawList) || rawList.length === 0) return [];

  const diffCycle: TreasureQuestionDifficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];
  const rewardByDiff: Record<TreasureQuestionDifficulty, number> = {
    Easy: 50,
    Medium: 70,
    Hard: 100,
    Expert: 150,
  };

  const adapted: TreasureQuestion[] = [];
  rawList.forEach((q: any, idx: number) => {
    if (!q || typeof q !== 'object') return;

    // Native TreasureQuestion passthrough (sanitize empty options & preserve exact id)
    if (
      typeof q.prompt === 'string' &&
      q.prompt.trim() &&
      typeof q.correctAnswer === 'string' &&
      q.correctAnswer.trim() &&
      q.type &&
      q.category &&
      !('answerIndex' in q) &&
      !('rawOptions' in q)
    ) {
      const cleanOpts = Array.isArray(q.options)
        ? q.options.map((o: any) => serializeStudioOption(o)).filter(Boolean)
        : undefined;
      adapted.push({
        ...q,
        id: String(q.id || `custom-tg-${idx + 1}`),
        options: cleanOpts && cleanOpts.length >= 2 ? cleanOpts : undefined,
      });
      return;
    }

    const rawPromptCandidate = String(
      q.question || q.text || q.prompt || q.frontText || q.front || q.sentence || q.clue || q.word || ''
    ).trim();
    const parsedPrompt = splitStudioEmbeddedMedia(rawPromptCandidate);

    const qImage =
      (typeof q.image === 'string' && q.image.trim()) ||
      (typeof q.imageUrl === 'string' && q.imageUrl.trim()) ||
      (typeof q.mediaUrl === 'string' && q.mediaUrl.trim()) ||
      (typeof q.gifUrl === 'string' && q.gifUrl.trim()) ||
      (typeof q.frontMedia === 'string' && q.frontMedia.trim()) ||
      parsedPrompt.media ||
      undefined;

    let promptText = parsedPrompt.text;
    if (!promptText && q.fullSentence && q.blankWord) {
      promptText = String(q.fullSentence).replace(
        new RegExp(String(q.blankWord).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
        '____'
      );
    } else if (!promptText && q.anagramWord) {
      promptText = `Unscramble the letters: ${
        Array.isArray(q.scrambledLetters) && q.scrambledLetters.length > 0
          ? q.scrambledLetters.join(' ')
          : String(q.anagramWord).split('').join(' ')
      }`;
    } else if (!promptText && q.targetSentence) {
      promptText = 'Arrange the words to form the correct sentence:';
    } else if (!promptText && qImage) {
      promptText = 'Look at the picture and choose the correct answer:';
    }
    if (!promptText) return;

    const optionImages: string[] = Array.isArray(q.optionImages)
      ? q.optionImages.map((img: any) => (typeof img === 'string' ? img.trim() : ''))
      : [];

    const sourceOptions: any[] =
      Array.isArray(q.rawOptions) && q.rawOptions.length > 0
        ? q.rawOptions
        : Array.isArray(q.options) && q.options.length > 0
        ? q.options
        : Array.isArray(q.choices) && q.choices.length > 0
        ? q.choices
        : Array.isArray(q.answers) && q.answers.length > 0
        ? q.answers
        : [];

    // Preserve original option indices BEFORE filtering blanks so answerIndex never shifts!
    const indexedOpts = sourceOptions
      .map((o: any, origIdx: number) => ({
        origIdx,
        value: serializeStudioOption(o, optionImages[origIdx]),
        isCorrect: Boolean(o && typeof o === 'object' && o.isCorrect),
      }))
      .filter((entry) => entry.value.length > 0);

    const rawOpts: string[] = indexedOpts.map((entry) => entry.value);

    const findByOrigIndex = (rawIdx: unknown): string => {
      const resolved = resolveLetterOrNumberIndex(rawIdx, sourceOptions.length);
      if (resolved < 0) return '';
      const byOrig = indexedOpts.find((entry) => entry.origIdx === resolved);
      if (byOrig) return byOrig.value;
      return rawOpts[resolved] || '';
    };

    let correct =
      findByOrigIndex(q.answerIndex) ||
      findByOrigIndex(q.correctIndex) ||
      findByOrigIndex(q.correct) ||
      findByOrigIndex(q.correctOptionIndex) ||
      (indexedOpts.find((entry) => entry.isCorrect)?.value ?? '');

    if (!correct) {
      const explicitStr = String(
        q.correctAnswer ??
          q.correctAnswerText ??
          q.answer ??
          q.blankWord ??
          q.anagramWord ??
          q.targetSentence ??
          q.backText ??
          q.back ??
          ''
      ).trim();
      if (explicitStr) {
        const matchedOpt = rawOpts.find(
          (o) =>
            o === explicitStr ||
            extractPlainOptionLabel(o).toLowerCase() === extractPlainOptionLabel(explicitStr).toLowerCase()
        );
        correct = matchedOpt || explicitStr;
      } else if (rawOpts.length > 0) {
        correct = rawOpts[0];
      }
    }

    if (!correct) return;

    const plainCorrect = extractPlainOptionLabel(correct);
    const accepted = Array.from(new Set([correct, plainCorrect].filter(Boolean)));

    const difficulty: TreasureQuestionDifficulty =
      q.difficulty && ['Easy', 'Medium', 'Hard', 'Expert'].includes(q.difficulty)
        ? q.difficulty
        : diffCycle[idx % diffCycle.length];

    const isTrueFalse =
      rawOpts.length === 2 &&
      rawOpts.every((o) => {
        const l = extractPlainOptionLabel(o).toLowerCase();
        return l === 'true' || l === 'false';
      });

    const isSentenceOrder =
      rawOpts.length < 2 &&
      Boolean(q.targetSentence) &&
      Array.isArray(q.scrambledWords) &&
      q.scrambledWords.length >= 2;

    const category: TreasureQuestionCategory =
      q.category &&
      ['Vocabulary', 'Grammar', 'Reading', 'Listening', 'Speaking', 'Science', 'Mathematics', 'General Knowledge'].includes(
        q.category
      )
        ? q.category
        : 'General Knowledge';

    adapted.push({
      id: String(q.id || `adapted-tg-${idx + 1}`),
      category,
      difficulty,
      type:
        rawOpts.length >= 2
          ? isTrueFalse
            ? 'true-false'
            : 'multiple-choice'
          : isSentenceOrder
          ? 'sentence-order'
          : 'short-answer',
      prompt: promptText,
      options: rawOpts.length >= 2 ? rawOpts : undefined,
      words: isSentenceOrder ? q.scrambledWords.map((w: any) => String(w)) : undefined,
      correctAnswer: correct,
      acceptedAnswers: accepted,
      imageUrl: qImage,
      explanation: String(q.explanation || `Correct answer: "${plainCorrect || correct}".`),
      rewardGold: Number(q.rewardGold || q.points) > 0 ? Number(q.rewardGold || q.points) : rewardByDiff[difficulty],
    });
  });

  return adapted;
}

/**
 * Converts TreasureGo questions into standard Studio multiple-choice / quiz questions
 * so saved TreasureGo games work seamlessly in My Games, Community, and ALL other connected games.
 */
export function treasureQuestionsToStudioQuestions(questions: TreasureQuestion[]): any[] {
  return (questions || []).map((q, idx) => {
    const opts =
      Array.isArray(q.options) && q.options.length > 0
        ? q.options.map((o) => String(o || '').trim()).filter(Boolean)
        : [q.correctAnswer].filter(Boolean);
    const plainCorrect = extractPlainOptionLabel(q.correctAnswer).toLowerCase();
    let answerIndex = opts.findIndex(
      (o) => o === q.correctAnswer || extractPlainOptionLabel(o).toLowerCase() === plainCorrect
    );
    if (answerIndex < 0) answerIndex = 0;

    return {
      id: q.id || `tg_studio_${idx + 1}`,
      text: q.prompt,
      question: q.prompt,
      options: opts,
      rawOptions: opts,
      answerIndex,
      correct: answerIndex,
      correctAnswer: q.correctAnswer,
      correctAnswerText: extractPlainOptionLabel(opts[answerIndex] || q.correctAnswer),
      image: q.imageUrl || '',
      imageUrl: q.imageUrl || '',
      difficulty: q.difficulty || 'Easy',
      category: q.category || 'General Knowledge',
      explanation: q.explanation || '',
      points: q.rewardGold || 50,
    };
  });
}

export function getExplorerLevel(xp: number): { level: number; currentLevelXp: number; nextLevelXp: number } {
  const safeXp = Math.max(0, Math.floor(xp));
  const step = 120;
  const level = Math.floor(safeXp / step) + 1;
  return {
    level,
    currentLevelXp: safeXp % step,
    nextLevelXp: step,
  };
}
