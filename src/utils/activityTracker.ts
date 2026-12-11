import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, safeFirestoreWrite } from '../lib/firebase';

export type ActivityAction = 
  | 'login'
  | 'create_game'
  | 'edit_game'
  | 'delete_game'
  | 'play_game'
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
  questionCount?: number;
  score?: number;
  details?: string;
  timestamp: any;
  createdAtMs?: number;
}

/**
 * Log a user activity to Firestore collection 'userActivities'.
 * Safe execution: errors are caught so application flows are never interrupted.
 */
export async function logUserActivity(event: Omit<UserActivityEvent, 'timestamp'> & { timestamp?: any }) {
  try {
    if (!event.userId) return;

    const nowMs =
      typeof event.timestamp === 'number' && event.timestamp > 0
        ? event.timestamp
        : Date.now();
    const resolvedAction = event.action || (event.actionType as ActivityAction) || 'play_game';
    const newEntry: UserActivityEvent = {
      ...event,
      id: event.id || `act-${nowMs}-${Math.random().toString(36).substring(2, 7)}`,
      action: resolvedAction,
      actionType: event.actionType || resolvedAction,
      timestamp: nowMs,
      createdAtMs: nowMs,
    };

    // 1. Persist to local activity cache so admin dashboard shows immediate feedback
    try {
      const CACHE_KEY_ACTIVITIES = 'hamster_cached_activities_v2';
      const raw = localStorage.getItem(CACHE_KEY_ACTIVITIES);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        localStorage.setItem(CACHE_KEY_ACTIVITIES, JSON.stringify([newEntry, ...list].slice(0, 150)));
      }
    } catch {}

    // 2. Also update the user's lastActiveAt / lastLoginAt in local admin users cache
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
    fetch('/api/platform-cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        activities: [newEntry],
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
      }),
    }).catch(() => {});

    // 4. Write to Firestore `userActivities`
    const col = collection(db, 'userActivities');
    await safeFirestoreWrite(() =>
      addDoc(col, {
        ...event,
        timestamp: event.timestamp || serverTimestamp(),
        createdAtMs: nowMs,
        createdAtIso: new Date(nowMs).toISOString()
      })
    );
  } catch (err) {
    // Non-blocking warning
    console.warn('Activity logging notice:', err);
  }
}

/**
 * Helper to get a human-readable relative timestamp string
 */
export function formatRelativeTime(val: any): string {
  if (!val) return 'Recently';
  let date: Date;

  try {
    if (val.toMillis) {
      date = new Date(val.toMillis());
    } else if (val.seconds) {
      date = new Date(val.seconds * 1000);
    } else if (typeof val === 'number') {
      date = new Date(val);
    } else if (typeof val === 'string') {
      date = new Date(val);
    } else if (val instanceof Date) {
      date = val;
    } else {
      return 'Recently';
    }

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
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
 * Map gameType to friendly name and icon
 */
export function getGameTypeMeta(gameType: string = ''): { name: string; icon: string; color: string; badgeBg: string } {
  const norm = (gameType || '').toLowerCase().replace(/[-_ ]+/g, '');
  
  if (norm.includes('slap') || norm.includes('chop')) {
    return { name: 'Slap & Chop', icon: '🥊', color: 'text-purple-600', badgeBg: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' };
  }
  if (norm.includes('mystery') || norm.includes('box')) {
    return { name: 'Mystery Box', icon: '🎁', color: 'text-orange-600', badgeBg: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' };
  }
  if (norm.includes('bubble') && norm.includes('island')) {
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
  if (norm.includes('hamster') || norm.includes('popquiz')) {
    return { name: 'Hamster Pop Quiz', icon: '🐹', color: 'text-amber-600', badgeBg: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' };
  }
  if (norm.includes('flashcard')) {
    return { name: 'Flashcards Match', icon: '🃏', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
  }
  if (norm.includes('letter') || norm.includes('lock')) {
    return { name: 'Letter Lock', icon: '🎯', color: 'text-sky-600', badgeBg: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300' };
  }
  if (norm.includes('tic') || norm.includes('toe')) {
    return { name: 'Tic Tac Toe', icon: '❌', color: 'text-slate-600', badgeBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
  }
  if (norm.includes('race') || norm.includes('picker')) {
    return { name: 'Name Picker', icon: '🏎️', color: 'text-rose-600', badgeBg: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' };
  }
  if (norm.includes('phonemic')) {
    return { name: 'Phonemic Master', icon: '🗣️', color: 'text-teal-600', badgeBg: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' };
  }
  if (norm.includes('universal')) {
    return { name: 'All Connected Games', icon: '🎮', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
  }

  return { name: gameType || 'Custom Quiz', icon: '🎮', color: 'text-indigo-600', badgeBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' };
}
