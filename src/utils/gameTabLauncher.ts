import { logGamePlayActivity } from './activityTracker';
import { recordGamePlayCount } from './platformCache';

const LAUNCH_KEY_PREFIX = 'hamster_tab_launch_';
const LATEST_LAUNCH_KEY = 'hamster_tab_launch_latest';
const LAUNCH_TTL_MS = 60 * 60 * 1000; // 1 hour

export type TabLaunchSource = 'community' | 'my-games' | 'admin' | 'home' | 'shared-link';

export interface OpenGameTabOptions {
  source?: TabLaunchSource;
  launchedBy?: any;
}

export function isVideoQuizGame(game: any): boolean {
  if (!game) return false;
  if (typeof game === 'string') {
    const clean = game.toLowerCase().trim().replace(/[-_ ]+/g, '');
    return clean === 'hamsterpopquiz' || clean === 'hamsterpop' || clean === 'videoquiz';
  }
  if (typeof game === 'object') {
    const candidates = [game.gameType, game.originalGameType].filter(Boolean);
    for (const raw of candidates) {
      const clean = String(raw).toLowerCase().trim().replace(/[-_ ]+/g, '');
      if (clean === 'hamsterpopquiz' || clean === 'hamsterpop' || clean === 'videoquiz') {
        return true;
      }
    }
    if (typeof game.videoUrl === 'string' && game.videoUrl.trim() !== '') {
      return true;
    }
    const questions = game.customQuestions || game.questions;
    if (
      Array.isArray(questions) &&
      questions.length > 0 &&
      questions.some((q: any) => q && typeof q.timeTrigger === 'number' && q.timeTrigger > 0)
    ) {
      return true;
    }
  }
  return false;
}

export function isUniversalGameData(game: any): boolean {
  if (!game || typeof game !== 'object') return false;
  if (game.isUniversalGame === true) return true;
  if (Array.isArray(game.universalItems) && game.universalItems.length > 0) return true;
  const candidates = [game.originalGameType, game.gameType].filter(Boolean);
  for (const raw of candidates) {
    const clean = String(raw).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (clean === 'universalcreator' || clean === 'universalgame' || clean === 'universal') {
      return true;
    }
  }
  return false;
}

export function isFlashcardsGame(game: any): boolean {
  if (!game) return false;
  if (isUniversalGameData(game)) return false;
  if (typeof game === 'string') {
    const clean = game.toLowerCase().trim().replace(/[-_ ]+/g, '');
    return clean === 'flashcardsmatch' || clean === 'flashmatch' || clean === 'flashcards';
  }
  if (typeof game === 'object') {
    const candidates = [game.originalGameType, game.gameType].filter(Boolean);
    for (const raw of candidates) {
      const clean = String(raw).toLowerCase().trim().replace(/[-_ ]+/g, '');
      if (clean === 'flashcardsmatch' || clean === 'flashmatch' || clean === 'flashcards') {
        return true;
      }
    }
    if (Array.isArray(game.cards) && game.cards.length > 0 && !game.customQuestions?.length && !game.questions?.length) {
      return true;
    }
  }
  return false;
}

export function isInterchangeableGame(game: any): boolean {
  if (!game) return false;
  if (isVideoQuizGame(game)) return false;
  if (isUniversalGameData(game)) return true;

  const gameType = typeof game === 'string' ? game : (game.gameType || '');
  const normalized = gameType.toLowerCase().trim().replace(/[-_ ]+/g, '');

  if (['bubbleisland', 'bubblesentencepro'].includes(normalized)) {
    if (typeof game === 'object') {
      const mode = game.mode || '';
      if (mode === 'word' || mode === 'anagram') {
        return false;
      }
      if (mode === 'multiple-choice') {
        return true;
      }
      const hasSentences = Array.isArray(game.customSentences) && game.customSentences.length > 0;
      const questions = game.customQuestions || game.questions;
      const hasMcqQuestions =
        Array.isArray(questions) &&
        questions.some((q: any) => q && Array.isArray(q.options) && q.options.length >= 2);
      return !hasSentences && Boolean(hasMcqQuestions);
    }
    return false;
  }

  if (
    [
      'universalcreator',
      'bubblepop',
      'rollercoasterquiz',
      'hamsterpaintball',
      'slapandchop',
      'sharkattack',
      'sumo',
      'sumotags',
      'hamstercombat',
      'pushwars',
      'yoga',
      'yogaquiz',
      'mysterybox',
      'tictactoe',
      'flashcardsmatch',
      'familyfeud',
      'treasurego',
      'treasureverse',
      'magicball',
      'magic-ball',
      'listenup',
      'listen-up',
    ].includes(normalized)
  ) {
    return true;
  }

  if (typeof game === 'object') {
    const title = (game.name || game.title || game.topic || '').toLowerCase();
    if (
      title.includes('paintball') ||
      title.includes('bubble pop') ||
      title.includes('slap and chop') ||
      title.includes('slap & chop') ||
      title.includes('shark') ||
      title.includes('sumo') ||
      title.includes('hamster combat') ||
      title.includes('push wars') ||
      title.includes('yoga') ||
      title.includes('mystery box') ||
      title.includes('family feud') ||
      title.includes('treasurego') ||
      title.includes('treasure go') ||
      title.includes('treasureverse') ||
      title.includes('magic ball') ||
      title.includes('magicball')
    ) {
      return true;
    }
    const questions = game.customQuestions || game.questions;
    if (Array.isArray(questions) && questions.length > 0) {
      const hasOptions = questions.some(
        (q: any) =>
          q &&
          ((Array.isArray(q.options) && q.options.length >= 2) ||
            (Array.isArray(q.answers) && q.answers.length >= 1))
      );
      const distinctOtherTypes = [
        'squidgamepicker',
        'neonchain',
        'bubbleisland',
        'bubblesentencepro',
        'letterlock',
        'phonemicmaster',
        'studentrace',
        'hamsterpopquiz',
        'hamsterpop',
        'videoquiz',
      ];
      if (hasOptions && !distinctOtherTypes.includes(normalized)) {
        return true;
      }
    }
  }

  return false;
}

function cleanupOldLaunchKeys() {
  if (typeof window === 'undefined') return;
  try {
    const now = Date.now();
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(LAUNCH_KEY_PREFIX) && k !== LATEST_LAUNCH_KEY) {
        try {
          const raw = localStorage.getItem(k);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (!parsed?.savedAt || now - parsed.savedAt > LAUNCH_TTL_MS) {
              keysToRemove.push(k);
            }
          }
        } catch {
          keysToRemove.push(k);
        }
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export function hasTabLaunchUrlParams(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('playGame') || params.get('launchKey'));
  } catch {
    return false;
  }
}

const EXPLICIT_NON_MYSTERY_BOX_MODES = new Set([
  'bubblepop',
  'rollercoasterquiz',
  'coasterquiz',
  'hamsterpaintball',
  'paintball',
  'slapandchop',
  'slapchop',
  'mosquitoslap',
  'sharkattack',
  'sharkstairs',
  'sumo',
  'sumotags',
  'sumoshowdown',
  'hamstercombat',
  'pushwars',
  'yoga',
  'yogaquiz',
  'bubbleisland',
  'bubblesentencepro',
  'tictactoe',
  'tictactoebattle',
  'familyfeud',
  'treasurego',
  'treasureverse',
  'magicball',
]);

function isExplicitNonMysteryBoxGame(gameData: any): boolean {
  if (!gameData || typeof gameData !== 'object') return false;
  const candidates = [gameData.originalGameType, gameData.gameType].filter(Boolean);
  for (const raw of candidates) {
    const clean = String(raw).toLowerCase().trim().replace(/[-_ ]+/g, '');
    if (EXPLICIT_NON_MYSTERY_BOX_MODES.has(clean)) {
      return true;
    }
  }
  return false;
}

function gameHasSingleAnswerQuestions(gameData: any): boolean {
  if (!gameData || typeof gameData !== 'object') return false;
  if (isVideoQuizGame(gameData)) return false;
  if (isUniversalGameData(gameData)) return false;
  if (isExplicitNonMysteryBoxGame(gameData)) return false;
  const rawQuestions =
    Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0
      ? gameData.customQuestions
      : Array.isArray(gameData.questions) && gameData.questions.length > 0
      ? gameData.questions
      : null;

  if (!rawQuestions || rawQuestions.length === 0) return false;

  return rawQuestions.some((q: any) => {
    if (!q || typeof q !== 'object') return false;
    const opts = Array.isArray(q.options)
      ? q.options
          .map((o: any) =>
            typeof o === 'string' ? o : o?.text || o?.image || o?.imageUrl || o?.media || ''
          )
          .filter((s: string) => s.trim() !== '')
      : Array.isArray(q.answers)
      ? q.answers
          .map((a: any) =>
            typeof a === 'string' ? a : a?.text || a?.image || a?.imageUrl || a?.media || ''
          )
          .filter((s: string) => s.trim() !== '')
      : [];
    return opts.length <= 1;
  });
}

export function prepareGameForPlay(
  loadedGame: any,
  requestedMode?: string
): {
  game: any;
  mode: string;
  isMultiMode: boolean;
} {
  const isVideoGame = isVideoQuizGame(loadedGame);
  const isFlashcards = isFlashcardsGame(loadedGame);
  const rawCandidateMode = requestedMode || loadedGame?.gameType || 'mystery-box';
  const safeCandidateMode =
    rawCandidateMode === 'universal-creator' ? 'mystery-box' : rawCandidateMode;
  const finalMode = isVideoGame
    ? 'hamster-pop-quiz'
    : isFlashcards
    ? 'flashcards-match'
    : !requestedMode && gameHasSingleAnswerQuestions(loadedGame)
    ? 'mystery-box'
    : safeCandidateMode;
  const normalizedGame = {
    ...loadedGame,
    originalGameType: loadedGame?.originalGameType || loadedGame?.gameType || finalMode,
    gameType: finalMode,
    editMode: false,
  };

  const isMultiMode = !isVideoGame && !requestedMode && isInterchangeableGame(normalizedGame);

  return {
    game: normalizedGame,
    mode: finalMode,
    isMultiMode,
  };
}

function compactLauncherUser(u: any) {
  if (!u || typeof u !== 'object') return undefined;
  const uid = String(u.uid || u.id || '').trim();
  if (!uid) return undefined;
  return {
    uid,
    email: u.email || undefined,
    displayName: u.displayName || u.name || undefined,
    photoURL: u.photoURL || null,
    isAnonymous: Boolean(u.isAnonymous),
  };
}

export function openGameInNewTab(game: any, targetMode?: string, options?: OpenGameTabOptions): void {
  if (typeof window === 'undefined' || !game) return;

  cleanupOldLaunchKeys();

  const resolvedMode = isVideoQuizGame(game)
    ? 'hamster-pop-quiz'
    : isFlashcardsGame(game)
    ? 'flashcards-match'
    : !targetMode && gameHasSingleAnswerQuestions(game)
    ? 'mystery-box'
    : targetMode || (game.gameType === 'universal-creator' ? 'mystery-box' : game.gameType) || 'mystery-box';
  const originalGameType =
    game.originalGameType ||
    (game.gameType && game.gameType !== 'universal-creator' ? game.gameType : resolvedMode);
  const gameToLaunch = {
    ...game,
    originalGameType,
    gameType: resolvedMode,
    editMode: false,
  };

  const source: TabLaunchSource = options?.source || 'community';
  const launchedBy = compactLauncherUser(options?.launchedBy);
  const gameId = String(gameToLaunch.id || Date.now());
  const launchKey = `${LAUNCH_KEY_PREFIX}${gameId}_${Date.now()}`;
  const payload = JSON.stringify({
    game: gameToLaunch,
    mode: resolvedMode,
    source,
    launchedBy,
    savedAt: Date.now(),
  });

  try {
    localStorage.setItem(launchKey, payload);
    localStorage.setItem(LATEST_LAUNCH_KEY, payload);
  } catch {
    try {
      localStorage.setItem(LATEST_LAUNCH_KEY, payload);
    } catch {}
  }

  // Increment community play counter immediately & deduplicate by launchKey
  void recordGamePlayCount(gameToLaunch, { launchKey, keepalive: true });

  // Log detailed game play event for known/selected mode (multi-mode picker logs on final selection)
  const willPromptModePicker = !isVideoQuizGame(game) && !targetMode && isInterchangeableGame(gameToLaunch);
  if (!willPromptModePicker && launchedBy) {
    logGamePlayActivity({
      user: launchedBy,
      viewId: resolvedMode,
      game: gameToLaunch,
      source: source === 'shared-link' ? 'shared-link' : source,
      launchKey,
      keepalive: true,
    });
  }

  // Also sync to backend endpoint so that a new top-level browser tab opened from
  // a cross-site iframe (where browser storage partitioning isolates localStorage)
  // immediately receives the full game payload.
  try {
    const serverBody = JSON.stringify({ launchKey, game: gameToLaunch, source, launchedBy });
    let beaconSent = false;
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([serverBody], { type: 'application/json' });
      beaconSent = navigator.sendBeacon('/api/platform-cache/tab-launch', blob);
    }
    if (!beaconSent) {
      fetch('/api/platform-cache/tab-launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serverBody,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}

  const url = new URL(window.location.href);
  url.searchParams.set('playGame', gameId);
  if (targetMode) {
    url.searchParams.set('playMode', targetMode);
  } else {
    url.searchParams.delete('playMode');
  }
  url.searchParams.set('launchKey', launchKey);

  const link = document.createElement('a');
  link.href = url.toString();
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export interface LaunchedGameResolution {
  game: any;
  mode: string;
  isMultiMode: boolean;
  launchKey?: string;
  source?: TabLaunchSource;
  launchedBy?: any;
}

let cachedLaunchResolutionPromise: Promise<LaunchedGameResolution | null> | null = null;

function findGameInLocalStorage(
  playGameId: string | null,
  launchKey: string | null,
  options?: { exactOnly?: boolean }
): {
  game: any;
  mode: string | null;
  source?: TabLaunchSource;
  launchedBy?: any;
  isExactLaunchKey?: boolean;
} {
  let loadedGame: any = null;
  let loadedMode: string | null = null;
  let loadedSource: TabLaunchSource | undefined = undefined;
  let loadedLaunchedBy: any = undefined;
  let isExactLaunchKey = false;

  try {
    if (launchKey) {
      const raw = localStorage.getItem(launchKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const candidate = parsed?.game || parsed;
        if (candidate && (!playGameId || String(candidate.id) === String(playGameId))) {
          loadedGame = candidate;
          isExactLaunchKey = true;
          if (parsed?.mode) loadedMode = parsed.mode;
          if (parsed?.source) loadedSource = parsed.source;
          if (parsed?.launchedBy) loadedLaunchedBy = parsed.launchedBy;
        }
      }
    }

    if (options?.exactOnly) {
      return {
        game: loadedGame,
        mode: loadedMode,
        source: loadedSource,
        launchedBy: loadedLaunchedBy,
        isExactLaunchKey,
      };
    }

    if (!loadedGame) {
      const rawLatest = localStorage.getItem(LATEST_LAUNCH_KEY);
      if (rawLatest) {
        const parsed = JSON.parse(rawLatest);
        const candidate = parsed?.game || parsed;
        if (candidate && (!playGameId || String(candidate.id) === String(playGameId))) {
          loadedGame = candidate;
          if (parsed?.mode) loadedMode = parsed.mode;
          if (parsed?.source) loadedSource = parsed.source;
          if (parsed?.launchedBy) loadedLaunchedBy = parsed.launchedBy;
        }
      }
    }

    if (!loadedGame && playGameId) {
      const rawCachedGames = localStorage.getItem('hamster_cached_user_games');
      if (rawCachedGames) {
        const parsedList = JSON.parse(rawCachedGames);
        if (Array.isArray(parsedList)) {
          const found = parsedList.find((g: any) => String(g?.id) === String(playGameId));
          if (found) loadedGame = found;
        }
      }
    }

    if (!loadedGame && playGameId) {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('user_games_cache_')) {
          try {
            const rawCache = localStorage.getItem(k);
            if (rawCache) {
              const parsedCache = JSON.parse(rawCache);
              const list = Array.isArray(parsedCache?.games)
                ? parsedCache.games
                : Array.isArray(parsedCache)
                ? parsedCache
                : [];
              const found = list.find((g: any) => String(g?.id) === String(playGameId));
              if (found) {
                loadedGame = found;
                break;
              }
            }
          } catch {}
        }
      }
    }
  } catch {}

  return {
    game: loadedGame,
    mode: loadedMode,
    source: loadedSource,
    launchedBy: loadedLaunchedBy,
    isExactLaunchKey,
  };
}

export function resolveLaunchedGameFromUrl(): Promise<LaunchedGameResolution | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (cachedLaunchResolutionPromise) return cachedLaunchResolutionPromise;

  const params = new URLSearchParams(window.location.search);
  const playGameId = params.get('playGame');
  const playModeParam = params.get('playMode');
  const launchKey = params.get('launchKey');

  if (!playGameId && !launchKey) {
    return Promise.resolve(null);
  }

  cachedLaunchResolutionPromise = (async () => {
    try {
      // 1. Exact launchKey hit in localStorage (freshest possible payload from same storage partition)
      const exactLocal = launchKey
        ? findGameInLocalStorage(playGameId, launchKey, { exactOnly: true })
        : { game: null, mode: null, source: undefined, launchedBy: undefined, isExactLaunchKey: false };
      let loadedGame = exactLocal.game;
      let loadedMode = playModeParam || exactLocal.mode;
      let loadedSource: TabLaunchSource = exactLocal.source || 'shared-link';
      let loadedLaunchedBy: any = exactLocal.launchedBy;

      // 2. Server tab-launch endpoint BEFORE generic local caches (essential when opening a fresh game
      // from a cross-site iframe so an older cached copy never overrides the freshly launched game!)
      if (!loadedGame || (launchKey && !loadedLaunchedBy)) {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const q = new URLSearchParams();
            if (playGameId) q.set('playGame', playGameId);
            if (launchKey) q.set('launchKey', launchKey);
            const resp = await fetch(`/api/platform-cache/tab-launch?${q.toString()}`);
            if (resp.ok) {
              const data = await resp.json();
              if (
                data?.game &&
                !loadedGame &&
                (!playGameId || String(data.game.id) === String(playGameId))
              ) {
                loadedGame = data.game;
              }
              if (data?.source && !exactLocal.source) {
                loadedSource = data.source;
              }
              if (data?.launchedBy && !loadedLaunchedBy) {
                loadedLaunchedBy = data.launchedBy;
              }
              if (loadedGame) break;
            }
          } catch {}
          if (attempt === 0 && !loadedGame) {
            await new Promise((r) => setTimeout(r, 150));
          }
        }
      }

      // 3. Fallback to generic localStorage caches if server didn't have the launch payload
      if (!loadedGame) {
        const localFallback = findGameInLocalStorage(playGameId, launchKey);
        if (localFallback.game) {
          loadedGame = localFallback.game;
          loadedMode = loadedMode || localFallback.mode;
          if (!exactLocal.source && localFallback.source) {
            loadedSource = localFallback.source;
          }
          if (!loadedLaunchedBy && localFallback.launchedBy) {
            loadedLaunchedBy = localFallback.launchedBy;
          }
        }
      }

      // Fallback to Firestore if game is opened or refreshed directly via ?playGame=<id>
      if (!loadedGame && playGameId) {
        try {
          const [{ doc, getDoc }, { db }] = await Promise.all([
            import('firebase/firestore'),
            import('../lib/firebase'),
          ]);
          for (const coll of ['mysteryBoxGames', 'games', 'public_games']) {
            const snap = await getDoc(doc(db, coll, playGameId));
            if (snap.exists()) {
              loadedGame = { id: snap.id, ...snap.data() };
              break;
            }
          }
        } catch {}
      }

      if (loadedGame) {
        try {
          localStorage.setItem(
            LATEST_LAUNCH_KEY,
            JSON.stringify({
              game: loadedGame,
              mode: loadedMode || loadedGame.gameType || 'mystery-box',
              source: loadedSource,
              launchedBy: loadedLaunchedBy,
              savedAt: Date.now(),
            })
          );
        } catch {}
      }

      // Clean transient launchKey param while keeping playGame in URL so refreshing or sharing works
      try {
        const currentParams = new URLSearchParams(window.location.search);
        currentParams.delete('playMode');
        currentParams.delete('launchKey');
        const cleanQuery = currentParams.toString();
        const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${
          window.location.hash || ''
        }`;
        window.history.replaceState({}, document.title, cleanUrl);
      } catch {}

      if (!loadedGame) return null;

      const prepared = prepareGameForPlay(loadedGame, playModeParam || undefined);
      return {
        ...prepared,
        launchKey: launchKey || undefined,
        source: loadedSource,
        launchedBy: loadedLaunchedBy,
      };
    } catch {
      return null;
    }
  })();

  return cachedLaunchResolutionPromise;
}
