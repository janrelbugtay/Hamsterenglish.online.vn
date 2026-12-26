import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInWithPopup, 
  signInWithRedirect,
  getRedirectResult,
  browserPopupRedirectResolver,
  signOut, 
  linkWithPopup, 
  GoogleAuthProvider, 
  signInAnonymously, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  updateProfile, 
  signInWithCredential 
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider, facebookProvider, safeFirestoreWrite, ensurePersistentAuth } from '../lib/firebase';
import { logUserActivity } from '../utils/activityTracker';
import { syncLocalComputerGamesForUser } from '../utils/platformCache';
import { isActiveMatchAuthShieldActive } from '../utils/mobileGraphicsPerf';

interface AuthContextType {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  isAuthenticating: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signInWithFacebook: () => Promise<void>;
  linkWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<any>;
  signUpWithEmail: (email: string, pass: string, name: string) => Promise<any>;
  signInAsGuest: (guestName?: string) => Promise<any>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const ADMIN_EMAIL = 'janrelbugtay03@gmail.com';
const GOOGLE_REDIRECT_PENDING_KEY = 'hamster_google_redirect_pending_v1';

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const GUEST_SESSION_STORAGE_KEY = 'hamster_guest_session_v1';

function getProviderLabel(u: User | null): string {
  if (!u) return 'unknown';
  if (u.isAnonymous) return 'guest';
  const pid = u.providerData?.[0]?.providerId || '';
  if (pid.includes('google')) return 'google';
  if (pid.includes('facebook')) return 'facebook';
  if (pid.includes('password')) return 'email';
  return 'google';
}

function getSignInMillis(u: User | null): number {
  try {
    const t = u?.metadata?.lastSignInTime;
    if (t) {
      const ms = new Date(t).getTime();
      if (!isNaN(ms) && ms > 0) return ms;
    }
  } catch {}
  return Date.now();
}

function isIOSWebKit(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1)
  );
}

function writeStoredLocalGuest(guest: User): void {
  const serialized = JSON.stringify(guest);
  try {
    localStorage.setItem(GUEST_SESSION_STORAGE_KEY, serialized);
  } catch {}
  try {
    sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, serialized);
  } catch {}
}

function clearStoredLocalGuest(): void {
  try {
    localStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
  } catch {}
  try {
    sessionStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
  } catch {}
}

function readStoredLocalGuest(): User | null {
  try {
    const raw =
      localStorage.getItem(GUEST_SESSION_STORAGE_KEY) ||
      sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.uid && parsed.isAnonymous) {
      // Migrate older sessionStorage-only guest sessions into localStorage so iOS Safari reloads keep them
      try {
        if (!localStorage.getItem(GUEST_SESSION_STORAGE_KEY)) {
          localStorage.setItem(GUEST_SESSION_STORAGE_KEY, raw);
        }
      } catch {}
      return parsed as User;
    }
  } catch {}
  return null;
}

function hasCachedFirebaseAuthToken(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('firebase:authUser:')) {
        const v = window.localStorage.getItem(k);
        if (v && v.length > 20 && v !== 'null') return true;
      }
    }
  } catch {}
  return false;
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(() => auth.currentUser || readStoredLocalGuest());
  const [loading, setLoading] = useState<boolean>(() => !auth.currentUser && !readStoredLocalGuest());
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const isAuthenticatingRef = useRef(false);
  const explicitLogoutRef = useRef(false);
  const lastSignedInUserRef = useRef<User | null>(user);
  if (user) {
    lastSignedInUserRef.current = user;
  }

  const syncUserSessionRecord = async (currentUser: User, explicitMethod?: string, forceHeartbeat = false) => {
    const isGuest = Boolean(currentUser.isAnonymous);
    const nowMs = Date.now();
    const signInMs = Math.max(nowMs, getSignInMillis(currentUser));
    const authProvider = explicitMethod || getProviderLabel(currentUser);
    const resolvedEmail = isGuest ? 'Guest' : (currentUser.email || 'User');
    const resolvedName =
      currentUser.displayName ||
      (isGuest ? 'Guest Player' : currentUser.email ? currentUser.email.split('@')[0] : 'Teacher');

    // Always push accurate live session timestamp to server platform cache so Admin Recent Users reflects active visits immediately
    fetch('/api/platform-cache', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        users: [
          {
            id: currentUser.uid,
            uid: currentUser.uid,
            email: resolvedEmail,
            displayName: resolvedName,
            photoURL: currentUser.photoURL || null,
            isAnonymous: isGuest,
            authProvider,
            lastLoginAt: signInMs,
            lastActiveAt: nowMs,
          },
        ],
      }),
    }).catch(() => {});

    // Deduplicate login activity logs cleanly: once per tab session AND at most once every 6 hours unless forced
    const tabSessionKey = `hamster_session_auth_logged_v2_${currentUser.uid}`;
    const cooldownKey = `hamster_last_login_logged_ms_${currentUser.uid}`;
    let alreadyLoggedLogin = false;
    try {
      if (!forceHeartbeat) {
        if (sessionStorage.getItem(tabSessionKey) === '1') {
          alreadyLoggedLogin = true;
        } else {
          const lastMs = Number(localStorage.getItem(cooldownKey) || 0);
          if (Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < 6 * 60 * 60 * 1000) {
            alreadyLoggedLogin = true;
            sessionStorage.setItem(tabSessionKey, '1');
          }
        }
      }
    } catch {}

    if (alreadyLoggedLogin) return;

    // Mark logged immediately so concurrent focus/visibility events or offline Firestore never emit 20+ login entries
    try {
      sessionStorage.setItem(tabSessionKey, '1');
      localStorage.setItem(cooldownKey, String(nowMs));
    } catch {}

    // Log login activity event (works for both registered users and guests)
    logUserActivity({
      userId: currentUser.uid,
      userEmail: resolvedEmail,
      userName: resolvedName,
      userPhoto: currentUser.photoURL || null,
      isAnonymous: isGuest,
      action: 'login',
      title: isGuest ? 'Signed in as Guest' : 'Signed in to account',
      details: `Auth provider: ${authProvider}`,
      timestamp: nowMs,
    });

    // Sync to Firestore `users/{uid}` when backed by a real Firebase Auth session
    if (!(currentUser as any).isLocalGuestSession) {
      const userRef = doc(db, 'users', currentUser.uid);
      await safeFirestoreWrite(() =>
        setDoc(
          userRef,
          {
            uid: currentUser.uid,
            email: resolvedEmail,
            displayName: resolvedName,
            photoURL: currentUser.photoURL || null,
            isAnonymous: isGuest,
            authProvider,
            lastDomain: typeof window !== 'undefined' ? window.location.hostname : 'www.teacherjanenglish.com',
            lastLoginAt: serverTimestamp(),
            lastActiveAt: nowMs,
          },
          { merge: true }
        )
      );
    }
  };

  useEffect(() => {
    let active = true;
    let nullDebounceTimer: number | null = null;

    // Complete any pending redirect sign-in ONLY when we explicitly initiated one
    // (avoids calling getRedirectResult unconditionally on mount, which can stall signInWithPopup in Firebase v12 iframes)
    let hasPendingRedirect = false;
    try {
      hasPendingRedirect = sessionStorage.getItem(GOOGLE_REDIRECT_PENDING_KEY) === '1';
      if (hasPendingRedirect) {
        sessionStorage.removeItem(GOOGLE_REDIRECT_PENDING_KEY);
      }
    } catch {}
    if (hasPendingRedirect) {
      getRedirectResult(auth, browserPopupRedirectResolver)
        .then((res) => {
          if (active && res?.user) {
            clearStoredLocalGuest();
            lastSignedInUserRef.current = res.user;
            setUser(res.user);
            setLoading(false);
            setAuthError(null);
          }
        })
        .catch(() => {});
    }

    // Listen for auth state changes immediately from local cache / network
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      if (nullDebounceTimer !== null) {
        window.clearTimeout(nullDebounceTimer);
        nullDebounceTimer = null;
      }

      if (currentUser) {
        explicitLogoutRef.current = false;
        if (!currentUser.isAnonymous) {
          clearStoredLocalGuest();
        }
        lastSignedInUserRef.current = currentUser;
        setUser(currentUser);
        setLoading(false);
        setAuthError(null);
        // Defer non-critical background sync so login UI transition paints immediately
        window.setTimeout(() => {
          syncLocalComputerGamesForUser(currentUser, db).catch(() => {});
          syncUserSessionRecord(currentUser).catch(() => {});
        }, 120);
      } else {
        if (explicitLogoutRef.current) {
          lastSignedInUserRef.current = null;
          setUser(null);
          setLoading(false);
          return;
        }

        const localGuest = readStoredLocalGuest();
        if (localGuest) {
          lastSignedInUserRef.current = localGuest;
          setUser(localGuest);
          setLoading(false);
          window.setTimeout(() => {
            syncUserSessionRecord(localGuest, 'guest').catch(() => {});
          }, 120);
          return;
        }

        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const isBackgrounded =
          typeof document !== 'undefined' && document.visibilityState === 'hidden';
        const isMatchProtected = isActiveMatchAuthShieldActive();
        const hadSignedInUser = Boolean(lastSignedInUserRef.current);

        // On mobile browsers (iOS/iPadOS Safari & Android Chrome), network switches, screen wake,
        // or backgrounding can briefly emit null while Firebase rehydrates/refreshes tokens.
        // Wait for authStateReady + grace window and preserve the session during active matches or offline blips.
        if (hasCachedFirebaseAuthToken() || isMatchProtected || isOffline || isBackgrounded || hadSignedInUser) {
          const settle = async () => {
            try {
              if (typeof (auth as any).authStateReady === 'function') {
                await (auth as any).authStateReady();
              }
            } catch {}
            if (!active || explicitLogoutRef.current) return;
            if (auth.currentUser) {
              if (!auth.currentUser.isAnonymous) {
                clearStoredLocalGuest();
              }
              lastSignedInUserRef.current = auth.currentUser;
              setUser(auth.currentUser);
              setLoading(false);
              return;
            }
            nullDebounceTimer = window.setTimeout(() => {
              if (!active || explicitLogoutRef.current) return;
              const settledUser = auth.currentUser || readStoredLocalGuest();
              if (settledUser) {
                lastSignedInUserRef.current = settledUser;
                setUser(settledUser);
                setLoading(false);
                return;
              }
              const stillProtected =
                isActiveMatchAuthShieldActive() ||
                (typeof navigator !== 'undefined' && navigator.onLine === false) ||
                (typeof document !== 'undefined' && document.visibilityState === 'hidden');
              if (stillProtected && lastSignedInUserRef.current) {
                setUser(lastSignedInUserRef.current);
                setLoading(false);
                return;
              }
              lastSignedInUserRef.current = null;
              setUser(null);
              setLoading(false);
            }, 2000);
          };
          settle();
          return;
        }

        lastSignedInUserRef.current = null;
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      if (nullDebounceTimer !== null) {
        window.clearTimeout(nullDebounceTimer);
      }
      unsubscribe();
    };
  }, []);

  // Keep active user presence & Firebase ID token fresh when returning to tab, BFCache restore (iOS pageshow), or after idle
  useEffect(() => {
    if (!user) return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        if (auth.currentUser) {
          lastSignedInUserRef.current = auth.currentUser;
          auth.currentUser.getIdToken(false).catch(() => {});
        } else if (typeof (auth as any).authStateReady === 'function') {
          (auth as any)
            .authStateReady()
            .then(() => {
              if (auth.currentUser && !explicitLogoutRef.current) {
                lastSignedInUserRef.current = auth.currentUser;
                setUser(auth.currentUser);
              }
            })
            .catch(() => {});
        }
        syncUserSessionRecord(user).catch(() => {});
      }
    };
    const handlePageShow = () => {
      if (auth.currentUser) {
        lastSignedInUserRef.current = auth.currentUser;
        setUser(auth.currentUser);
        auth.currentUser.getIdToken(false).catch(() => {});
      }
      syncUserSessionRecord(user).catch(() => {});
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('online', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncUserSessionRecord(user).catch(() => {});
      }
    }, 5 * 60 * 1000);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('online', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(interval);
    };
  }, [user]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const linkWithGoogle = async () => {
    if (!user || !user.isAnonymous) return;
    if (isAuthenticatingRef.current) return;

    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    setAuthError(null);

    const safetyTimeout = setTimeout(() => {
      if (isAuthenticatingRef.current) {
        isAuthenticatingRef.current = false;
        setIsAuthenticating(false);
      }
    }, 30000);

    try {
      const res = await linkWithPopup(user, googleProvider);
      if (res?.user) {
        clearStoredLocalGuest();
        lastSignedInUserRef.current = res.user;
        setUser(res.user);
        syncUserSessionRecord(res.user, 'google', true).catch(() => {});
      }
    } catch (error: any) {
      if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') {
        return;
      }

      if (error?.code === 'auth/credential-already-in-use' || error?.code === 'auth/account-exists-with-different-credential') {
        const credential = GoogleAuthProvider.credentialFromError(error);
        if (credential) {
          try {
            const credRes = await signInWithCredential(auth, credential);
            if (credRes?.user) setUser(credRes.user);
            return;
          } catch(e: any) {
             if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request') {
               console.error("sign in with credential error", e);
             }
             return;
          }
        }
      }
      
      console.error('Error linking with Google', error);
      let errorMessage = `Link failed: ${error.message}`;
      setAuthError(errorMessage);
    } finally {
      clearTimeout(safetyTimeout);
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  };

  const signInWithFacebook = async () => {
    if (isAuthenticatingRef.current) return;
    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    setAuthError(null);

    const safetyTimeout = setTimeout(() => {
      if (isAuthenticatingRef.current) {
        isAuthenticatingRef.current = false;
        setIsAuthenticating(false);
      }
    }, 30000);

    try {
      const res = await signInWithPopup(auth, facebookProvider);
      if (res?.user) {
        explicitLogoutRef.current = false;
        clearStoredLocalGuest();
        lastSignedInUserRef.current = res.user;
        setUser(res.user);
        setLoading(false);
      }
    } catch (error: any) {
      if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') {
        return;
      }
      
      console.error('Error signing in with Facebook', error);
      let errorMessage = `Sign in failed: ${error.message}`;
      
      if (error?.code === 'auth/operation-not-supported-in-this-environment' || error?.message?.includes('auth/configuration-not-found') || error?.code === 'auth/invalid-credential') {
        errorMessage = "Facebook login is not configured in Firebase yet.\n\nPlease enable it in Firebase Console -> Authentication -> Sign-in method, and add your Facebook App ID & App Secret.";
      } else if (error?.code === 'auth/unauthorized-domain') {
        errorMessage = "Unauthorized domain for Facebook login. Please add this domain to Firebase Authentication Authorized Domains.";
      } else if (error?.code === 'auth/popup-blocked') {
        errorMessage = "Popup was blocked by your browser. Please allow popups for this site.";
      }
      
      setAuthError(errorMessage);
    } finally {
      clearTimeout(safetyTimeout);
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  };

  const signInWithGoogle = async (): Promise<User | null> => {
    if (isAuthenticatingRef.current) {
      return null;
    }

    isAuthenticatingRef.current = true;
    setIsAuthenticating(true);
    setAuthError(null);

    const safetyTimeout = setTimeout(() => {
      if (isAuthenticatingRef.current) {
        isAuthenticatingRef.current = false;
        setIsAuthenticating(false);
        setAuthError('Sign in timed out. If the popup was blocked by your browser, please enable popups and try again.');
      }
    }, 60000);

    try {
      // CRITICAL: Call signInWithPopup synchronously (no await before it!) so the browser
      // preserves the user-click activation gesture and does not block the Google popup.
      // Persistence is already configured at initializeAuth time in src/lib/firebase.ts.
      const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      if (result?.user) {
        explicitLogoutRef.current = false;
        clearStoredLocalGuest();
        lastSignedInUserRef.current = result.user;
        setUser(result.user);
        setLoading(false);
        setAuthError(null);
        return result.user;
      }
      return null;
    } catch (error: any) {
      if (
        error?.code === 'auth/credential-already-in-use' ||
        error?.code === 'auth/account-exists-with-different-credential'
      ) {
        const cred = GoogleAuthProvider.credentialFromError(error);
        if (cred) {
          const credResult = await signInWithCredential(auth, cred);
          if (credResult?.user) {
            explicitLogoutRef.current = false;
            clearStoredLocalGuest();
            lastSignedInUserRef.current = credResult.user;
            setUser(credResult.user);
            setLoading(false);
            setAuthError(null);
            return credResult.user;
          }
          return null;
        }
      }

      const isInIframe = (() => {
        try {
          return typeof window !== 'undefined' && window.self !== window.top;
        } catch {
          return true;
        }
      })();

      if (
        !isInIframe &&
        isIOSWebKit() &&
        (error?.code === 'auth/popup-blocked' ||
          error?.code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          try {
            sessionStorage.setItem(GOOGLE_REDIRECT_PENDING_KEY, '1');
          } catch {}
          await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
          return null;
        } catch {}
      }

      if (error?.code === 'auth/popup-closed-by-user') {
        return null;
      }

      if (error?.code === 'auth/cancelled-popup-request') {
        setAuthError('A previous sign-in window was still open. Please click "Sign in with Google" again.');
        return null;
      }

      console.error('Error signing in with Google', error);
      let errorMessage = `Sign in failed: ${error?.message || 'Unknown error'}`;

      if (error?.code === 'auth/popup-blocked') {
        errorMessage = 'Sign in popup was blocked by your browser. Please allow popups for this site and click Sign in with Google again.';
      } else if (error?.code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'www.teacherjanenglish.com';
        errorMessage = `Sign in failed: "${host}" is not authorized yet in Firebase.\nIn Firebase Console (plucky-aegis-408915) -> Authentication -> Settings -> Authorized domains, add teacherjanenglish.com and www.teacherjanenglish.com.`;
      } else if (error?.code === 'auth/network-request-failed') {
        errorMessage = 'Network error while connecting to Google Sign-In. Please check your internet connection and try again.';
      }

      setAuthError(errorMessage);
      return null;
    } finally {
      clearTimeout(safetyTimeout);
      isAuthenticatingRef.current = false;
      setIsAuthenticating(false);
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      await ensurePersistentAuth();
      const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
      explicitLogoutRef.current = false;
      clearStoredLocalGuest();
      lastSignedInUserRef.current = cred.user;
      setUser(cred.user);
      return cred.user;
    } catch (error: any) {
      let msg = error.message;
      if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
        msg = 'Invalid email or password. Please check your credentials or create a new account.';
      } else if (error.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      }
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const signUpWithEmail = async (email: string, pass: string, name: string) => {
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      await ensurePersistentAuth();
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), pass);
      if (userCredential.user) {
        const displayName = name.trim() || email.split('@')[0];
        try {
          await updateProfile(userCredential.user, { displayName });
        } catch (pErr) {
          console.warn('Update profile notice:', pErr);
        }
        const userRef = doc(db, 'users', userCredential.user.uid);
        await safeFirestoreWrite(() =>
          setDoc(userRef, {
            uid: userCredential.user.uid,
            email: userCredential.user.email || email.trim(),
            displayName,
            photoURL: null,
            isAnonymous: false,
            lastLoginAt: serverTimestamp(),
          }, { merge: true })
        );
        setUser(userCredential.user);
      }
      return userCredential.user;
    } catch (error: any) {
      let msg = error.message;
      if (error.code === 'auth/email-already-in-use') {
        msg = 'This email is already in use. Please sign in instead.';
      } else if (error.code === 'auth/weak-password') {
        msg = 'Password is too weak. Please use at least 6 characters.';
      } else if (error.code === 'auth/invalid-email') {
        msg = 'Please enter a valid email address.';
      }
      setAuthError(msg);
      throw new Error(msg);
    } finally {
      setIsAuthenticating(false);
    }
  };

  const signInAsGuest = async (guestName?: string) => {
    setIsAuthenticating(true);
    setAuthError(null);
    const displayName = guestName?.trim() || 'Guest Player';
    const nowMs = Date.now();
    try {
      await ensurePersistentAuth();
      let currentUser = auth.currentUser;
      if (!currentUser || !currentUser.isAnonymous) {
        const cred = await signInAnonymously(auth);
        currentUser = cred.user;
      }
      if (currentUser) {
        try {
          await updateProfile(currentUser, { displayName });
        } catch (pErr) {
          console.warn('Guest displayName update notice:', pErr);
        }
        try {
          // Clear previous session cache key so fresh guest sign-in always records updated name/timestamp
          sessionStorage.removeItem(
            `hamster_session_auth_synced_${currentUser.uid}_${getSignInMillis(currentUser)}`
          );
        } catch {}
        explicitLogoutRef.current = false;
        const guestBackup = {
          uid: currentUser.uid,
          displayName,
          email: 'Guest',
          photoURL: null,
          isAnonymous: true,
          isLocalGuestSession: true,
          providerData: [],
          metadata: {
            creationTime: currentUser.metadata?.creationTime || new Date(nowMs).toUTCString(),
            lastSignInTime: new Date(nowMs).toUTCString(),
          },
        } as unknown as User;
        writeStoredLocalGuest(guestBackup);
        const activeGuestUser = { ...currentUser, displayName, isAnonymous: true } as User;
        lastSignedInUserRef.current = activeGuestUser;
        await syncUserSessionRecord(activeGuestUser, 'guest');
        setUser(activeGuestUser);
      }
      return currentUser;
    } catch (error: any) {
      console.warn('Firebase anonymous auth unavailable, activating guest session:', error?.code || error?.message);
      // Graceful fallback guest session persisted in localStorage so iOS Safari tab reloads keep the player signed in
      const existingGuest = readStoredLocalGuest();
      const guestUid =
        existingGuest?.uid || `guest-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const fallbackGuest = {
        uid: guestUid,
        displayName,
        email: 'Guest',
        photoURL: null,
        isAnonymous: true,
        isLocalGuestSession: true,
        providerData: [],
        metadata: {
          creationTime: existingGuest?.metadata?.creationTime || new Date(nowMs).toUTCString(),
          lastSignInTime: new Date(nowMs).toUTCString(),
        },
      } as unknown as User;
      writeStoredLocalGuest(fallbackGuest);
      setUser(fallbackGuest);
      await syncUserSessionRecord(fallbackGuest, 'guest');
      setAuthError(null);
      return fallbackGuest;
    } finally {
      setIsAuthenticating(false);
    }
  };

  const logout = async () => {
    explicitLogoutRef.current = true;
    lastSignedInUserRef.current = null;
    try {
      clearStoredLocalGuest();
      if (auth.currentUser) {
        await signOut(auth);
      }
      setUser(null);
    } catch (error) {
      console.error('Error signing out', error);
      setUser(null);
    }
  };

  const isAdmin = Boolean(
    user &&
      !user.isAnonymous &&
      user.email?.toLowerCase().trim() === ADMIN_EMAIL
  );

  return (
    <AuthContext.Provider value={{ 
      user, 
      isAdmin,
      loading, 
      isAuthenticating, 
      authError, 
      signInWithGoogle, 
      signInWithFacebook, 
      linkWithGoogle, 
      signInWithEmail, 
      signUpWithEmail, 
      signInAsGuest,
      logout,
      clearAuthError
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

