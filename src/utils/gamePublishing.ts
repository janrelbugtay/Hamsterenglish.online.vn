import { STUDIO_GAMES } from "../data/studioGames";

/**
 * Legacy Studio apps that were already live prior to default-unpublished policy.
 * Any game NOT in this set (including `phao-dat`, `nem-con`, and ALL future new games)
 * defaults to UNPUBLISHED (`false`) until explicitly published by an admin.
 */
export const LEGACY_DEFAULT_PUBLISHED_GAME_IDS = new Set<string>([
  "squid-game-picker",
  "flashcards-match",
  "hamster-pop-quiz",
  "phonemic-master",
  "sleeping-hamster",
  "hamscan",
  "treasure-go",
  "slap-and-chop",
  "bubble-pop",
  "roller-coaster-quiz",
  "yoga-quiz",
  "sumo",
  "push-wars",
  "mystery-box",
  "neon-chain",
  "bubble-sentence-pro",
  "shark-attack",
  "family-feud",
  "listen-up",
  "magic-ball",
  "hamster-paintball",
  "tic-tac-toe",
]);

/** Alias keys stored alongside canonical game IDs in settings/general.publishedGamesV2 */
export const STUDIO_GAME_PUBLISH_ALIASES: Record<string, string[]> = {
  "hamster-paintball": ["hamsterpaintball", "paintball"],
  sumo: ["sumo-tags", "sumotags", "sumo-showdown"],
  "push-wars": ["pushwars"],
  "phao-dat": ["phaodat"],
  "nem-con": ["nemcon"],
  "family-house": ["familyhouse", "where-is-everyone"],
  "listen-up": ["listenup"],
  "magic-ball": ["magicball"],
  "treasure-go": ["treasurego", "treasureverse"],
  "bubble-sentence-pro": ["bubble-island", "bubblesentencepro"],
  "roller-coaster-quiz": ["rollercoasterquiz", "coasterquiz"],
  "slap-and-chop": ["slapandchop", "slap-chop"],
  "tic-tac-toe": ["tic-tac-toe-battle", "tictactoe"],
  "yoga-quiz": ["yoga", "yogaquiz"],
  "flashcards-match": ["flashmatch", "flashcardsmatch"],
  "hamster-pop-quiz": ["hamsterpop", "hamsterpopquiz"],
};

const STUDIO_GAME_ID_SET = new Set<string>(STUDIO_GAMES.map((g) => g.id));

/**
 * Authoritative visibility check for any Studio game.
 * - Explicit `true` / `false` in `publishedMap` always wins.
 * - Missing (`undefined`) entries default to `true` ONLY for legacy pre-existing games;
 *   `phao-dat`, `nem-con`, and ALL newly created games default to `false` (unpublished).
 */
export function isStudioGamePublished(
  gameId: string,
  publishedMap?: Record<string, boolean> | null
): boolean {
  const map = publishedMap || {};

  if (typeof map[gameId] === "boolean") {
    return map[gameId];
  }

  const aliases = STUDIO_GAME_PUBLISH_ALIASES[gameId];
  if (aliases) {
    for (const alias of aliases) {
      if (typeof map[alias] === "boolean") {
        return map[alias];
      }
    }
  }

  return LEGACY_DEFAULT_PUBLISHED_GAME_IDS.has(gameId);
}

/**
 * Checks whether navigating to a ViewState should be blocked for non-admin users.
 * Non-game platform views (home, homework, class-record, etc.) are never blocked.
 */
export function isStudioViewHiddenForNonAdmin(
  viewId: string,
  publishedMap?: Record<string, boolean> | null
): boolean {
  const map = publishedMap || {};
  if (map[viewId] === false) return true;
  if (!STUDIO_GAME_ID_SET.has(viewId)) return false;
  return !isStudioGamePublished(viewId, map);
}

/**
 * Returns a new publishedGames map with `gameId` and all of its legacy aliases updated.
 */
export function applyStudioGamePublishState(
  currentMap: Record<string, boolean> | null | undefined,
  gameId: string,
  published: boolean
): Record<string, boolean> {
  const updated: Record<string, boolean> = {
    ...(currentMap || {}),
    [gameId]: published,
  };
  const aliases = STUDIO_GAME_PUBLISH_ALIASES[gameId];
  if (aliases) {
    for (const alias of aliases) {
      updated[alias] = published;
    }
  }
  return updated;
}
