import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, safeFirestoreWrite } from '../lib/firebase';

export type ActivityAction =
  | 'login'
  | 'create_game'
  | 'edit_game'
  | 'delete_game'
  | 'play_game'
  | 'host_multiplayer'
  | 'join_multiplayer'
  | 'open_tool'
  | 'create_class'
  | 'update_profile';

export interface UserActivityEvent {
  id?: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  userPhoto?: string | null;
  action?: ActivityAction;
  actionType?: string;
  isAnonymous?: boolean;
  title?: string;
  gameId?: string;
  gameTitle?: string;
  gameType?: string;
  playMode?: string;
  source?: string;
  gameCreator?: string;
  classLevel?: string;
  roomCode?: string;
  viewId?: string;
  questionCount?: number;
  score?: number;
  details?: string;
  timestamp: any;
  createdAtMs?: number;
  createdAtIso?: string;
}

const recentActivityDedupeMap = new Map<string, number>();

/**
 * Safely extracts epoch milliseconds from a Firestore Timestamp, number, ISO string, or Date.
 */
export function getActivityTimeMs(val: any, fallbackVal?: any): number {
  const tryParse = (v: any): number => {
    if (v === null || v === undefined || v === '') return 0;
    try {
      if (typeof v === 'number') {
        return Number.isFinite(v) && v > 0 ? v : 0;
      }
      if (typeof v?.toMillis === 'function') {
        const ms = v.toMillis();
        return Number.isFinite(ms) && ms > 0 ? ms : 0;
      }
      if (typeof v?.seconds === 'number') {
        return v.seconds * 1000;
      }
      if (v instanceof Date) {
        const ms = v.getTime();
        return Number.isFinite(ms) && ms > 0 ? ms : 0;
      }
      if (typeof v === 'string') {
        const parsed = new Date(v).getTime();
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      }
    } catch {}
    return 0;
  };
  return tryParse(val) || tryParse(fallbackVal) || 0;
}

/**
 * Formats an activity timestamp cleanly for detailed timelines (date + time).
 */
export function formatExactDateTime(val: any, fallbackVal?: any): string {
  const ms = getActivityTimeMs(val, fallbackVal);
  if (!ms) return 'Recent session';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recent session';
  }
}

/**
 * Log a user activity to local cache, server `/api/platform-cache`, and Firestore collection `userActivities`.
 * Safe execution: errors are caught so application flows are never interrupted.
 */
export async function logUserActivity(
  event: Omit<UserActivityEvent, 'timestamp'> & { timestamp?: any; keepalive?: boolean }
) {
  try {
    if (!event.userId) return;

    const nowMs =
      getActivityTimeMs(event.timestamp, event.createdAtMs) || Date.now();
    const resolvedAction = event.action || (event.actionType as ActivityAction) || 'play_game';
    const cleanId =
      event.id || `act-${nowMs}-${Math.random().toString(36).substring(2, 7)}`;

    const { keepalive, ...restEvent } = event;
    const newEntry: UserActivityEvent = {
      ...restEvent,
      id: cleanId,
      action: resolvedAction,
      actionType: event.actionType || resolvedAction,
      timestamp: nowMs,
      createdAtMs: nowMs,
      createdAtIso: new Date(nowMs).toISOString(),
    };

    // Strip undefined fields before persisting
    const sanitizedEntry = JSON.parse(JSON.stringify(newEntry));

    // 1. Persist to local activity cache (deduplicated by id)
    try {
      const CACHE_KEY_ACTIVITIES = 'hamster_cached_activities_v2';
      const raw = localStorage.getItem(CACHE_KEY_ACTIVITIES);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        const nextList = [
          sanitizedEntry,
          ...list.filter((item: any) => item && String(item.id) !== cleanId),
        ].slice(0, 200);
        localStorage.setItem(CACHE_KEY_ACTIVITIES, JSON.stringify(nextList));
      }
    } catch {}

    // 2. Also update the user's lastActiveAt / lastActionTitle in local admin users cache
    try {
      const CACHE_KEY_ADMIN_USERS = 'hamster_cached_admin_users_v2';
      const rawUsers = localStorage.getItem(CACHE_KEY_ADMIN_USERS);
      const userList = rawUsers ? JSON.parse(rawUsers) : [];
      if (Array.isArray(userList)) {
        let matched = false;
        const emailLower = (event.userEmail || '').toLowerCase().trim();
        const updatedUsers = userList.map((u: any) => {
          if (!u) return u;
          const uidMatch = String(u.uid || u.id || '') === String(event.userId);
          const emailMatch =
            emailLower &&
            emailLower !== 'guest' &&
            String(u.email || '').toLowerCase().trim() === emailLower;
          if (uidMatch || emailMatch) {
            matched = true;
            const prevLogin = typeof u.lastLoginAt === 'number' ? u.lastLoginAt : 0;
            const prevActive = typeof u.lastActiveAt === 'number' ? u.lastActiveAt : 0;
            return {
              ...u,
              displayName: u.displayName || event.userName || u.email || 'Teacher',
              photoURL: event.userPhoto || u.photoURL || null,
              lastActiveAt: Math.max(prevActive, nowMs),
              lastLoginAt: resolvedAction === 'login' ? Math.max(prevLogin, nowMs) : (prevLogin || nowMs),
              lastActionTitle: event.title || event.gameTitle || u.lastActionTitle,
              lastActionType: resolvedAction,
              lastActionAt: nowMs,
            };
          }
          return u;
        });
        if (!matched && event.userId !== 'local-user' && event.userId !== 'teacher-studio-user') {
          updatedUsers.unshift({
            id: event.userId,
            uid: event.userId,
            email: event.userEmail || (event.isAnonymous ? 'Guest' : ''),
            displayName: event.userName || (event.isAnonymous ? 'Guest Player' : 'Teacher'),
            photoURL: event.userPhoto || null,
            isAnonymous: Boolean(event.isAnonymous),
            lastLoginAt: nowMs,
            lastActiveAt: nowMs,
            lastActionTitle: event.title || event.gameTitle || 'Recent activity',
            lastActionType: resolvedAction,
            lastActionAt: nowMs,
          });
        }
        localStorage.setItem(CACHE_KEY_ADMIN_USERS, JSON.stringify(updatedUsers));
      }
    } catch {}

    // 3. Push activity & user presence to server `/api/platform-cache`
    const bodyPayload = JSON.stringify({
      activities: [sanitizedEntry],
      users:
        event.userId !== 'local-user' && event.userId !== 'teacher-studio-user'
          ? [
              {
                id: event.userId,
                uid: event.userId,
                email: event.userEmail || (event.isAnonymous ? 'Guest' : ''),
                displayName: event.userName || (event.isAnonymous ? 'Guest Player' : 'Teacher'),
                photoURL: event.userPhoto || null,
                isAnonymous: Boolean(event.isAnonymous),
                lastActiveAt: nowMs,
                ...(resolvedAction === 'login' ? { lastLoginAt: nowMs } : {}),
                lastActionTitle: event.title || event.gameTitle || undefined,
                lastActionType: resolvedAction,
                lastActionAt: nowMs,
              },
            ]
          : [],
    });

    try {
      if (keepalive && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([bodyPayload], { type: 'application/json' });
        const sent = navigator.sendBeacon('/api/platform-cache', blob);
        if (!sent) {
          fetch('/api/platform-cache', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyPayload,
            keepalive: true,
          }).catch(() => {});
        }
      } else {
        fetch('/api/platform-cache', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyPayload,
          ...(keepalive ? { keepalive: true } : {}),
        }).catch(() => {});
      }
    } catch {}

    // 4. Write to Firestore `userActivities`
    const col = collection(db, 'userActivities');
    await safeFirestoreWrite(() =>
      addDoc(col, {
        ...sanitizedEntry,
        timestamp: typeof event.timestamp === 'number' ? event.timestamp : serverTimestamp(),
        createdAtMs: nowMs,
        createdAtIso: new Date(nowMs).toISOString(),
      })
    );
  } catch (err) {
    // Non-blocking warning
    console.warn('Activity logging notice:', err);
  }
}

export interface LogGamePlayActivityParams {
  user?: any;
  viewId: string;
  game?: any;
  source?: 'home' | 'community' | 'my-games' | 'shared-link' | 'admin' | 'class-tool' | 'multiplayer';
  launchKey?: string;
  roomCode?: string;
  isStudentJoin?: boolean;
  isTool?: boolean;
  keepalive?: boolean;
}

const STUDIO_TOOL_TITLES: Record<string, { name: string; detail: string }> = {
  'class-record': { name: 'Class Record', detail: 'Opened Class Record & Student Points manager' },
  'class-rewards': { name: 'Class Rewards', detail: 'Opened Classroom Rewards & Roster manager' },
  'homework': { name: 'Homework Hub', detail: 'Opened Homework assignments & PIN practice' },
  'my-slides': { name: 'My Slides', detail: 'Opened Interactive Classroom Slide Decks' },
  'generator': { name: 'AI Game Generator', detail: 'Opened AI Custom Game & Quiz Generator' },
  'universal-creator': { name: 'Custom Game Studio', detail: 'Opened Universal Game Creator Studio' },
  'media-studio': { name: 'Media Studio', detail: 'Opened Image & Audio Media Studio' },
  'tutorials': { name: 'Video Tutorials', detail: 'Watched Teacher Tutorials & Guides' },
};

/**
 * Logs rich gameplay or tool-usage activity with smart short-window deduplication so timelines show
 * exact games, modes, and decks played without repetitive noise.
 */
export function logGamePlayActivity({
  user,
  viewId,
  game,
  source = 'home',
  launchKey,
  roomCode,
  isStudentJoin,
  isTool,
  keepalive,
}: LogGamePlayActivityParams): void {
  try {
    const uid = String(user?.uid || user?.id || '').trim();
    if (!uid) return;

    const cleanView = String(viewId || game?.gameType || '').trim();
    if (!cleanView || cleanView === 'home' || cleanView === 'public-dashboard' || cleanView === 'games' || cleanView === 'admin-dashboard') {
      return;
    }

    const modeMeta = getGameTypeMeta(cleanView);
    const toolInfo = STUDIO_TOOL_TITLES[cleanView];
    const resolvedGameId = game?.id ? String(game.id) : undefined;
    const rawGameTitle = String(game?.topic || game?.name || game?.title || '').trim();

    // Short cooldown deduplication (30s) or exact launchKey deduplication
    const dedupeToken = launchKey
      ? `lk:${uid}:${launchKey}:${cleanView}`
      : `vw:${uid}:${cleanView}:${resolvedGameId || 'builtin'}:${roomCode || ''}`;
    const now = Date.now();
    const lastLogged = recentActivityDedupeMap.get(dedupeToken) || 0;
    if (now - lastLogged < (launchKey ? 600000 : 30000)) {
      return;
    }
    recentActivityDedupeMap.set(dedupeToken, now);
    if (recentActivityDedupeMap.size > 120) {
      for (const [k, ts] of recentActivityDedupeMap.entries()) {
        if (now - ts > 600000) recentActivityDedupeMap.delete(k);
      }
    }

    const isAnonymous = Boolean(user?.isAnonymous);
    const resolvedEmail = isAnonymous ? 'Guest' : (user?.email || 'User');
    const resolvedName =
      user?.displayName ||
      (isAnonymous ? 'Guest Player' : resolvedEmail.includes('@') ? resolvedEmail.split('@')[0] : 'Teacher');

    const questionCount = game
      ? game.universalItems?.length ||
        game.customQuestions?.length ||
        game.questions?.length ||
        game.customSentences?.length ||
        game.sentences?.length ||
        game.cards?.length ||
        undefined
      : undefined;

    const classLevel = String(game?.classLevel || game?.className || '').trim() || undefined;
    const gameCreator = String(game?.creatorName || '').trim() || undefined;

    const sourceLabel =
      source === 'community'
        ? 'Community Hub'
        : source === 'my-games'
        ? 'My Games'
        : source === 'shared-link'
        ? 'Shared Link'
        : source === 'admin'
        ? 'Admin Preview'
        : source === 'multiplayer'
        ? 'Multiplayer Lobby'
        : 'Home Studio';

    let action: ActivityAction = 'play_game';
    let title = '';
    let details = '';

    if (isTool || toolInfo) {
      action = cleanView === 'homework' && (roomCode || game?.pinCode) ? 'join_multiplayer' : 'open_tool';
      if (cleanView === 'homework' && (roomCode || game?.pinCode)) {
        const pin = roomCode || game?.pinCode;
        title = `Opened Homework Assignment (PIN #${pin})`;
        details = `Student/teacher accessed homework link PIN #${pin}.`;
      } else {
        title = `Opened ${toolInfo?.name || modeMeta.name}`;
        details = toolInfo?.detail || `Used ${modeMeta.name} classroom tool.`;
      }
    } else if (roomCode) {
      action = isStudentJoin ? 'join_multiplayer' : 'host_multiplayer';
      title = `${isStudentJoin ? 'Joined' : 'Played'} ${modeMeta.name} (Room ${roomCode})`;
      details = [
        `Mode: ${modeMeta.name}`,
        rawGameTitle ? `Deck: "${rawGameTitle}"` : null,
        `Room: ${roomCode}`,
      ]
        .filter(Boolean)
        .join(' · ');
    } else if (rawGameTitle) {
      action = 'play_game';
      title = `Played "${rawGameTitle}"`;
      const parts = [
        `Mode: ${modeMeta.name}`,
        `From: ${sourceLabel}`,
        questionCount ? `${questionCount} items` : null,
        classLevel || null,
        gameCreator && source === 'community' ? `By ${gameCreator}` : null,
      ].filter(Boolean);
      details = parts.join(' · ');
    } else {
      action = 'play_game';
      title = `Played ${modeMeta.name}`;
      details = `Launched built-in ${modeMeta.name} from ${sourceLabel}.`;
    }

    const deterministicId = launchKey
      ? `act-play-${launchKey.replace(/[^a-zA-Z0-9_-]/g, '')}-${cleanView}`
      : undefined;

    logUserActivity({
      ...(deterministicId ? { id: deterministicId } : {}),
      userId: uid,
      userEmail: resolvedEmail,
      userName: resolvedName,
      userPhoto: user?.photoURL || null,
      isAnonymous,
      action,
      title,
      details,
      gameId: resolvedGameId,
      gameTitle: rawGameTitle || modeMeta.name,
      gameType: cleanView,
      playMode: cleanView,
      source: sourceLabel,
      ...(gameCreator ? { gameCreator } : {}),
      ...(classLevel ? { classLevel } : {}),
      ...(roomCode ? { roomCode } : {}),
      ...(questionCount ? { questionCount } : {}),
      viewId: cleanView,
      timestamp: now,
      keepalive,
    });
  } catch {}
}

/**
 * Helper to get a human-readable relative timestamp string
 */
export function formatRelativeTime(val: any, fallbackVal?: any): string {
  const ms = getActivityTimeMs(val, fallbackVal);
  if (!ms) return 'Recently';

  try {
    const date = new Date(ms);
    const now = Date.now();
    const diffMs = now - ms;
    if (diffMs < 0) return 'Just now';

    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHours = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSec < 45) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Recently';
  }
}

/**
 * Map gameType or viewId to friendly name and icon
 */
export function getGameTypeMeta(gameType: string = ''): { name: string; icon: string; color: string; badgeBg: string } {
  const norm = (gameType || '').toLowerCase().replace(/[-_ ]+/g, '');

  if (norm.includes('slap') || norm.includes('chop') || norm.includes('mosquito')) {
    return { name: 'Mosquito Slap', icon: '🦟', color: 'text-purple-600', badgeBg: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' };
  }
  if (norm.includes('mystery') || norm.includes('box')) {
    return { name: 'Mystery Box', icon: '🎁', color: 'text-orange-600', badgeBg: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' };
  }
  if (norm.includes('paintball')) {
    return { name: 'Hamster Paintball', icon: '🎯', color: 'text-lime-600', badgeBg: 'bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300' };
  }
  if (norm.includes('roller') || norm.includes('coaster')) {
    return { name: 'Roller Coaster Quiz', icon: '🎢', color: 'text-amber-600', badgeBg: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
  }
  if (norm.includes('hamscan')) {
    return { name: 'HamScan', icon: '📱', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
  }
  if (norm.includes('bubble') && (norm.includes('island') || norm.includes('sentence'))) {
    return { name: 'Bubble Island', icon: '🏝️', color: 'text-sky-600', badgeBg: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' };
  }
  if (norm.includes('bubble')) {
    return { name: 'Bubble Pop', icon: '🫧', color: 'text-blue-600', badgeBg: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' };
  }
  if (norm.includes('shark')) {
    return { name: 'Shark Attack', icon: '🦈', color: 'text-cyan-600', badgeBg: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300' };
  }
  if (norm.includes('yoga')) {
    return { name: 'Yoga Quiz', icon: '🧘', color: 'text-emerald-600', badgeBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' };
  }
  if (norm.includes('feud') || norm.includes('family')) {
    return { name: 'Family Feud', icon: '👨‍👩‍👧‍👦', color: 'text-yellow-600', badgeBg: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300' };
  }
  if (norm.includes('sumo') || norm.includes('hamstercombat')) {
    return { name: 'Hamster Combat', icon: '⚔️', color: 'text-red-600', badgeBg: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' };
  }
  if (norm.includes('pushwar')) {
    return { name: 'Push Wars', icon: '💥', color: 'text-pink-600', badgeBg: 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300' };
  }
  if (norm.includes('hamsterpop') || norm.includes('videoquiz')) {
    return { name: 'Video Quiz', icon: '🎬', color: 'text-pink-600', badgeBg: 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300' };
  }
  if (norm.includes('sleeping') || norm.includes('noise')) {
    return { name: 'Noise Control', icon: '🐹', color: 'text-purple-600', badgeBg: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' };
  }
  if (norm.includes('neon') || norm.includes('chain')) {
    return { name: 'Neon Chain', icon: '⚡', color: 'text-cyan-600', badgeBg: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300' };
  }
  if (norm.includes('flashcard')) {
    return { name: 'Flashcard', icon: '🃏', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
  }
  if (norm.includes('letter') || norm.includes('lock')) {
    return { name: 'Letter Lock', icon: '🎯', color: 'text-sky-600', badgeBg: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' };
  }
  if (norm.includes('tic') || norm.includes('toe')) {
    return { name: 'Tic Tac Toe Battle', icon: '❌', color: 'text-slate-600', badgeBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
  }
  if (norm.includes('squid') || norm.includes('picker')) {
    return { name: 'Name Picker', icon: '🎯', color: 'text-rose-600', badgeBg: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
  }
  if (norm.includes('studentrace') || norm === 'race') {
    return { name: 'Student Race', icon: '🏎️', color: 'text-rose-600', badgeBg: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
  }
  if (norm.includes('phonemic')) {
    return { name: 'Phonemic Master', icon: '🗣️', color: 'text-teal-600', badgeBg: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' };
  }
  if (norm.includes('classrecord') || norm.includes('classreward')) {
    return { name: 'Class Record', icon: '🏫', color: 'text-emerald-600', badgeBg: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' };
  }
  if (norm.includes('homework')) {
    return { name: 'Homework', icon: '📚', color: 'text-blue-600', badgeBg: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' };
  }
  if (norm.includes('slide')) {
    return { name: 'My Slides', icon: '🖥️', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
  }
  if (norm.includes('generator')) {
    return { name: 'AI Generator', icon: '✨', color: 'text-amber-600', badgeBg: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
  }
  if (norm.includes('universal')) {
    return { name: 'All Connected Games', icon: '🎮', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
  }

  return { name: gameType || 'Custom Quiz', icon: '🎮', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
}
