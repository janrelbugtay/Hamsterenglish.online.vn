import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Confetti from 'react-confetti';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  Gift,
  Music,
  PauseCircle,
  Play,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  CHEST_RARITY_CONFIG,
  DEFAULT_TREASURE_TEAMS,
  EXPLORER_AVATARS,
  GraphicsQualityPreset,
  MovementSafetyMode,
  SharedGiftThrowEvent,
  splitStudioEmbeddedMedia,
  SubmitAnswerServerResult,
  TreasureNode,
  TreasureRoomPublicState,
} from '../utils/treasureGoTypes';
import { speakTreasurePrompt, treasureAudio } from '../utils/treasureGoAudio';
import {
  computeLiveRemainingSec,
  dispatchTreasureStudentAction,
  fetchTreasureGoApi,
  fetchTreasureRoomFromFirestore,
  getTreasureHostApiOrigin,
  subscribeTreasureRoomFromFirestore,
} from '../utils/treasureGoTransport';
import {
  LanActionKind,
  TreasureGoLanStudentClient,
  registerActiveLanStudentClient,
  registerActiveWsActionSender,
} from '../utils/treasureGoLanBoost';
import { TimerMusicHandle, TimerMusicPlayer } from './whatsMissing/TimerMusicPlayer';
import { TreasureGoChest3DScanner } from './TreasureGoChest3D';
import { TreasureGoGiftHuntAR } from './TreasureGoGiftHuntAR';
import { TreasureGoDinoGame } from './TreasureGoDinoGame';
import { GameBackground } from './MysteryBox3DLobby';
import realChestClosedImg from '../assets/images/real_treasure_chest_closed_1798002475658.jpg';
import realChestOpenImg from '../assets/images/real_treasure_chest_open_1798002477786.jpg';
import realRoyalChestImg from '../assets/images/real_treasure_royal_chest_1798002477914.jpg';
import giftBoxArtworkImg from '../assets/images/gift_toy_christmas_treasure_1798005570522.jpg';

export interface TreasureGoStudentViewProps {
  initialRoomCode?: string;
  defaultPlayerName?: string;
  isEmbeddedPreview?: boolean;
  onExit: () => void;
}

function getOrCreateExplorerId(isPreview?: boolean): string {
  if (typeof window === 'undefined') return `exp-${Date.now()}`;
  const key = isPreview ? 'treasure_go_preview_player_id' : 'treasure_go_student_player_id';
  try {
    const existing = sessionStorage.getItem(key) || (!isPreview ? localStorage.getItem(key) : null);
    if (existing) return existing;
    const fresh = `exp-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;
    sessionStorage.setItem(key, fresh);
    if (!isPreview) localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    return `exp-${Math.random().toString(36).slice(2, 9)}`;
  }
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderArtifactIllustration(imageKey?: string, imageUrl?: string) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt="Challenge visual clue"
        referrerPolicy="no-referrer"
        className="w-full h-36 object-cover rounded-xl border-2 border-sky-200"
      />
    );
  }
  const key = (imageKey || 'compass').toLowerCase();
  if (key === 'emerald') {
    return (
      <div className="w-full h-32 rounded-xl bg-emerald-50 border-2 border-emerald-300 flex flex-col items-center justify-center gap-1.5">
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <polygon points="40,6 68,26 58,72 22,72 12,26" fill="#10B981" stroke="#047857" strokeWidth="3" />
          <polygon points="40,16 56,30 49,62 31,62 24,30" fill="#34D399" />
        </svg>
        <span className="text-[11px] text-emerald-800 font-bold">Faceted Green Crystal</span>
      </div>
    );
  }
  if (key === 'telescope') {
    return (
      <div className="w-full h-32 rounded-xl bg-sky-50 border-2 border-sky-300 flex flex-col items-center justify-center gap-1.5">
        <svg viewBox="0 0 100 60" className="w-20 h-14">
          <rect x="12" y="22" width="32" height="16" rx="3" fill="#D97706" stroke="#B45309" strokeWidth="2" />
          <rect x="44" y="25" width="26" height="10" rx="2" fill="#B45309" stroke="#78350F" strokeWidth="2" />
          <circle cx="12" cy="30" r="8" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
        </svg>
        <span className="text-[11px] text-sky-900 font-bold">Brass Optical Tube</span>
      </div>
    );
  }
  if (key === 'hourglass') {
    return (
      <div className="w-full h-32 rounded-xl bg-amber-50 border-2 border-amber-300 flex flex-col items-center justify-center gap-1.5">
        <svg viewBox="0 0 80 80" className="w-16 h-16">
          <rect x="18" y="10" width="44" height="6" rx="2" fill="#D97706" />
          <rect x="18" y="64" width="44" height="6" rx="2" fill="#D97706" />
          <polygon points="24,16 56,16 40,40" fill="#FDE047" opacity="0.85" />
          <polygon points="40,40 56,64 24,64" fill="#F59E0B" />
        </svg>
        <span className="text-[11px] text-amber-900 font-bold">Sand Timekeeper</span>
      </div>
    );
  }
  return (
    <div className="w-full h-32 rounded-xl bg-sky-50 border-2 border-sky-300 flex flex-col items-center justify-center gap-1.5">
      <svg viewBox="0 0 80 80" className="w-16 h-16">
        <circle cx="40" cy="40" r="30" fill="#0C2D57" stroke="#F59E0B" strokeWidth="4" />
        <polygon points="40,16 46,40 40,36 34,40" fill="#EF4444" />
        <polygon points="40,64 46,40 40,44 34,40" fill="#E2E8F0" />
        <circle cx="40" cy="40" r="4" fill="#FACC15" />
      </svg>
      <span className="text-[11px] text-[#0c2d57] font-bold">Cardinal Magnetic Dial (N · E · S · W)</span>
    </div>
  );
}

export const TreasureGoStudentView: React.FC<TreasureGoStudentViewProps> = ({
  initialRoomCode = '',
  defaultPlayerName = '',
  isEmbeddedPreview = false,
  onExit,
}) => {
  const [playerId] = useState<string>(() => getOrCreateExplorerId(isEmbeddedPreview));
  const [pinInput, setPinInput] = useState<string>(() =>
    initialRoomCode.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6)
  );
  const [explorerName, setExplorerName] = useState<string>(() => {
    if (defaultPlayerName) return defaultPlayerName.slice(0, 22);
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('treasure_go_explorer_name') || '';
      } catch {}
    }
    return '';
  });
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(EXPLORER_AVATARS[0].id);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [joinedRoomCode, setJoinedRoomCode] = useState<string>('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState<boolean>(false);

  // Room metadata preview BEFORE joining so Team selector only shows in Team mode!
  const [roomPreview, setRoomPreview] = useState<TreasureRoomPublicState | null>(null);
  const [roomState, setRoomState] = useState<TreasureRoomPublicState | null>(null);
  const [liveGiftThrow, setLiveGiftThrow] = useState<SharedGiftThrowEvent | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => treasureAudio.getMuted());
  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      return localStorage.getItem('treasure_go_music_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const timerMusicRef = useRef<TimerMusicHandle | null>(null);
  const wsOpenRef = useRef<boolean>(false);
  const lanConnectedRef = useRef<boolean>(false);

  // Sync pinInput whenever initialRoomCode changes (e.g. from Home/Sign-in code entry)
  useEffect(() => {
    const clean = initialRoomCode.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
    if (clean && !joinedRoomCode) {
      setPinInput(clean);
    }
  }, [initialRoomCode, joinedRoomCode]);

  // Active Treasure Hunt Chest Challenge Sheet state
  const [activeChest, setActiveChest] = useState<TreasureNode | null>(null);
  const [challengeOpenedAt, setChallengeOpenedAt] = useState<number>(0);
  const [textAnswer, setTextAnswer] = useState<string>('');
  const [selectedWords, setSelectedWords] = useState<string[]>([]);
  const [vocabMatches, setVocabMatches] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submissionResult, setSubmissionResult] = useState<SubmitAnswerServerResult | null>(null);
  const [huntBanner, setHuntBanner] = useState<string | null>(null);

  const prevStatusRef = useRef<string>('LOBBY');
  const prevRemSecRef = useRef<number>(999);
  const wsRef = useRef<WebSocket | null>(null);
  const transportModeRef = useRef<'express' | 'firestore'>('express');
  const seenThrowIdsRef = useRef<Set<string>>(new Set());

  // Fetch room metadata automatically whenever a 6-character PIN is scanned or typed (Express + Firestore)
  useEffect(() => {
    const clean = pinInput.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
    if (clean.length < 6 || joinedRoomCode) {
      setRoomPreview(null);
      return;
    }
    let cancelled = false;

    const loadPreview = async () => {
      const fsLookup = await fetchTreasureRoomFromFirestore(clean);
      if (!cancelled && fsLookup.exists && fsLookup.state) {
        setRoomPreview(fsLookup.state);
      }
      const apiRes = await fetchTreasureGoApi(clean, `/api/treasure-go/room/${clean}`, undefined, 3200);
      if (!cancelled && apiRes.ok && apiRes.isJson && apiRes.data?.exists && apiRes.data.state) {
        setRoomPreview(apiRes.data.state);
      } else if (!cancelled && !fsLookup.exists) {
        setRoomPreview(null);
      }
    };
    void loadPreview();

    return () => {
      cancelled = true;
    };
  }, [pinInput, joinedRoomCode]);

  const me = useMemo(
    () => roomState?.players.find((p) => p.id === playerId) || null,
    [roomState?.players, playerId]
  );

  const myTeam = useMemo(() => {
    if (!roomState || !me) return null;
    return roomState.teams.find((t) => t.id === me.teamId) || roomState.teams[0] || null;
  }, [roomState, me]);

  const myAvatar = useMemo(
    () => EXPLORER_AVATARS.find((a) => a.id === (me?.avatarId || selectedAvatarId)) || EXPLORER_AVATARS[0],
    [me?.avatarId, selectedAvatarId]
  );

  // Join room handler (Express first, seamless Firestore live fallback for hamsterenglish.online & multi-instance Cloud Run)
  const handleJoinExpedition = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanPin = pinInput.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
    const cleanName = explorerName.trim().slice(0, 22);
    if (cleanPin.length < 6) {
      setJoinError('Enter the 6-character PIN shown on your teacher’s board.');
      return;
    }
    if (!cleanName) {
      setJoinError('Enter your Explorer Name to join.');
      return;
    }

    setIsJoining(true);
    setJoinError(null);

    try {
      const previewIsTeamModeInitial = roomPreview?.settings?.matchFormat === 'teams';
      const baseJoinPayload = {
        playerId,
        displayName: cleanName,
        avatarId: selectedAvatarId,
        preferredTeamId: previewIsTeamModeInitial && selectedTeamId ? selectedTeamId : undefined,
        connected: true,
      };

      // Run Firestore discovery + local Express API join CONCURRENTLY for instant same-WiFi join!
      const [fsLookup, fastApiRes] = await Promise.all([
        fetchTreasureRoomFromFirestore(cleanPin),
        fetchTreasureGoApi(
          cleanPin,
          `/api/treasure-go/room/${cleanPin}/player`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(baseJoinPayload),
          },
          1800
        ),
      ]);

      const effectivePreview = roomPreview || fsLookup.state;
      const previewIsTeamMode = effectivePreview?.settings?.matchFormat === 'teams';
      const joinPayload = {
        ...baseJoinPayload,
        preferredTeamId: previewIsTeamMode && selectedTeamId ? selectedTeamId : undefined,
      };

      // If fast local Express join failed but Firestore revealed a different hostApiOrigin, try that origin quickly
      let apiRes = fastApiRes;
      if (
        !(apiRes.ok && apiRes.isJson && apiRes.data?.exists && apiRes.data?.state) &&
        fsLookup.hostApiOrigin &&
        typeof window !== 'undefined' &&
        fsLookup.hostApiOrigin !== window.location.origin.replace(/\/+$/, '')
      ) {
        apiRes = await fetchTreasureGoApi(
          cleanPin,
          `/api/treasure-go/room/${cleanPin}/player`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(joinPayload),
          },
          1800
        );
      }

      if (apiRes.ok && apiRes.isJson && apiRes.data?.exists && apiRes.data?.state) {
        transportModeRef.current = 'express';
        if (!isEmbeddedPreview) {
          try {
            localStorage.setItem('treasure_go_explorer_name', cleanName);
          } catch {}
        }
        treasureAudio.unlockAudio();
        treasureAudio.playTreasureDetected();
        setRoomState(apiRes.data.state);
        setJoinedRoomCode(cleanPin);
        if (!isMuted && musicEnabled && apiRes.data.state.status === 'ACTIVE') {
          window.setTimeout(() => timerMusicRef.current?.play(), 80);
        }
        return;
      }

      // 3. Seamless Firestore + Same-WiFi WebRTC LAN Boost fallback when Express API is unreachable
      if (fsLookup.exists && fsLookup.state) {
        transportModeRef.current = 'firestore';
        const dispatched = await dispatchTreasureStudentAction(
          cleanPin,
          'join',
          playerId,
          joinPayload,
          0
        );
        if (!dispatched.sent) {
          setJoinError('Unable to reach game server. Check your connection and try again.');
          return;
        }

        const baseState = fsLookup.state;
        const alreadyInList = baseState.players.some((p) => p.id === playerId);
        const fallbackTeamId =
          (previewIsTeamMode && selectedTeamId) ||
          baseState.teams?.[0]?.id ||
          DEFAULT_TREASURE_TEAMS[0].id;
        const now = Date.now();
        const optimisticState: TreasureRoomPublicState = alreadyInList
          ? baseState
          : {
              ...baseState,
              players: [
                ...baseState.players,
                {
                  id: playerId,
                  displayName: cleanName,
                  avatarId: selectedAvatarId,
                  teamId: fallbackTeamId,
                  gold: 0,
                  gems: 0,
                  xp: 0,
                  treasuresCollected: 0,
                  correctAnswers: 0,
                  incorrectAnswers: 0,
                  streak: 0,
                  badges: [],
                  discoveredRarities: [],
                  attemptsByTreasure: {},
                  connected: true,
                  joinedAt: now,
                  lastSeenAt: now,
                },
              ],
            };

        if (!isEmbeddedPreview) {
          try {
            localStorage.setItem('treasure_go_explorer_name', cleanName);
          } catch {}
        }
        treasureAudio.playTreasureDetected();
        setRoomState(optimisticState);
        setJoinedRoomCode(cleanPin);
        return;
      }

      // 4. Clear, accurate error messaging
      if (fsLookup.networkError && !apiRes.isJson) {
        setJoinError('Unable to reach game server. Check your connection and try again.');
      } else {
        setJoinError(
          (apiRes.isJson && apiRes.data?.error) ||
            `No active session found for PIN ${cleanPin}. Make sure your teacher clicked Host Now!`
        );
      }
    } catch {
      setJoinError('Unable to reach game server. Check your connection and try again.');
    } finally {
      setIsJoining(false);
    }
  };

  // Auto-join embedded teacher preview
  useEffect(() => {
    if (isEmbeddedPreview && initialRoomCode && !joinedRoomCode && !isJoining) {
      handleJoinExpedition();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEmbeddedPreview, initialRoomCode]);

  // Live Firestore + WebSocket/HTTP sync once joined
  useEffect(() => {
    if (!joinedRoomCode) return;
    let disposed = false;
    let reconnectTimer: number | null = null;

    const applyIncomingState = (nextState: TreasureRoomPublicState) => {
      if (disposed) return;
      // Forward any unseen live gift throws so throw animations & bounces play in both Express & Firestore modes
      if (Array.isArray(nextState.recentGiftThrows) && nextState.recentGiftThrows.length > 0) {
        const latest = nextState.recentGiftThrows[nextState.recentGiftThrows.length - 1];
        if (latest?.throwId && !seenThrowIdsRef.current.has(latest.throwId)) {
          seenThrowIdsRef.current.add(latest.throwId);
          if (Date.now() - Number(latest.createdAt || 0) < 8000) {
            setLiveGiftThrow(latest);
          }
        }
      }
      setRoomState((prev) => {
        // Preserve optimistic local player entry briefly until host publishes our join
        const hasMeInNext = nextState.players.some((p) => p.id === playerId);
        if (!hasMeInNext && prev) {
          const prevMe = prev.players.find((p) => p.id === playerId);
          if (prevMe) {
            return {
              ...nextState,
              players: [...nextState.players, prevMe],
            };
          }
        }
        return nextState;
      });
    };

    // Always subscribe to Firestore realtime updates so static hosts & cross-instance sessions stay synced live
    const unsubFirestore = subscribeTreasureRoomFromFirestore(joinedRoomCode, (nextState) => {
      applyIncomingState(nextState);
    });

    // Same-WiFi Direct WebRTC LAN Boost: establish <15ms direct DataChannel to Host on shared classroom WiFi!
    const lanClient = new TreasureGoLanStudentClient({
      roomCode: joinedRoomCode,
      playerId,
      onRoomState: (nextState) => applyIncomingState(nextState),
      onGiftThrow: (ev) => {
        if (ev.throwId) seenThrowIdsRef.current.add(ev.throwId);
        setLiveGiftThrow(ev);
      },
      onStatusChange: (connected) => {
        lanConnectedRef.current = connected;
      },
    });
    registerActiveLanStudentClient(joinedRoomCode, lanClient);
    void lanClient.connectViaSignal(async (offerSdp) => {
      const res = await dispatchTreasureStudentAction<{ ok?: boolean; answerSdp?: string }>(
        joinedRoomCode,
        'rtc-offer',
        playerId,
        { offerSdp },
        4000
      );
      return res.result;
    });

    // Smooth 1-second local countdown timer while ACTIVE (avoids per-second Firestore writes)
    const countdownId = window.setInterval(() => {
      if (disposed) return;
      setRoomState((prev) => {
        if (!prev || prev.status !== 'ACTIVE') return prev;
        const liveRem = computeLiveRemainingSec(prev);
        if (liveRem === prev.remainingSec) return prev;
        return { ...prev, remainingSec: liveRem };
      });
    }, 1000);

    // Direct WebSocket RPC map for instant same-WiFi gift-spawn / gift-throw / gift-question!
    const pendingWsRpcs = new Map<
      string,
      { resolve: (val: unknown) => void; timer: number }
    >();

    const wsActionSender = <T = unknown>(
      action: LanActionKind,
      payload: Record<string, unknown>,
      timeoutMs = 1500
    ): Promise<T | null> => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return Promise.resolve(null);
      const reqId = `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      return new Promise<T | null>((resolve) => {
        const timer = window.setTimeout(() => {
          pendingWsRpcs.delete(reqId);
          resolve(null);
        }, timeoutMs);
        pendingWsRpcs.set(reqId, {
          resolve: (val) => resolve((val as T) ?? null),
          timer,
        });
        try {
          ws.send(JSON.stringify({ type: 'action', reqId, action, payload }));
        } catch {
          window.clearTimeout(timer);
          pendingWsRpcs.delete(reqId);
          resolve(null);
        }
      });
    };
    registerActiveWsActionSender(joinedRoomCode, wsActionSender);

    const connectWs = () => {
      if (disposed || transportModeRef.current !== 'express') return;
      try {
        const discoveredOrigin = getTreasureHostApiOrigin(joinedRoomCode);
        let wsBase = '';
        if (discoveredOrigin && /^https?:\/\//i.test(discoveredOrigin)) {
          wsBase = discoveredOrigin.replace(/^http/i, 'ws');
        } else {
          const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          wsBase = `${proto}//${window.location.host}`;
        }
        const url = `${wsBase}/ws/treasure-go?room=${encodeURIComponent(
          joinedRoomCode
        )}&playerId=${encodeURIComponent(playerId)}&isHost=0`;
        const ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          wsOpenRef.current = true;
        };

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'room_state' && msg.state) {
              applyIncomingState(msg.state);
            } else if (msg.type === 'gift_throw' && msg.throwEvent) {
              if (msg.throwEvent.throwId) {
                seenThrowIdsRef.current.add(msg.throwEvent.throwId);
              }
              setLiveGiftThrow(msg.throwEvent as SharedGiftThrowEvent);
            } else if (msg.type === 'action_result' && msg.reqId) {
              const pending = pendingWsRpcs.get(String(msg.reqId));
              if (pending) {
                window.clearTimeout(pending.timer);
                pendingWsRpcs.delete(String(msg.reqId));
                pending.resolve(msg.result);
              }
            }
          } catch {}
        };

        ws.onclose = () => {
          wsOpenRef.current = false;
          if (!disposed && transportModeRef.current === 'express') {
            reconnectTimer = window.setTimeout(connectWs, 750);
          }
        };
      } catch {}
    };

    if (transportModeRef.current === 'express') {
      connectWs();
    }

    // Fallback HTTP poll ONLY when neither WebSocket nor direct LAN DataChannel is open!
    const pollId = window.setInterval(async () => {
      if (
        disposed ||
        transportModeRef.current !== 'express' ||
        wsOpenRef.current ||
        lanConnectedRef.current
      ) {
        return;
      }
      const apiRes = await fetchTreasureGoApi(
        joinedRoomCode,
        `/api/treasure-go/room/${joinedRoomCode}`,
        undefined,
        2000
      );
      if (apiRes.ok && apiRes.isJson && apiRes.data?.state) {
        applyIncomingState(apiRes.data.state);
      }
    }, 2500);

    return () => {
      disposed = true;
      wsOpenRef.current = false;
      lanConnectedRef.current = false;
      unsubFirestore();
      lanClient.dispose();
      registerActiveLanStudentClient(joinedRoomCode, null);
      registerActiveWsActionSender(joinedRoomCode, null);
      pendingWsRpcs.forEach((p) => {
        window.clearTimeout(p.timer);
        p.resolve(null);
      });
      pendingWsRpcs.clear();
      window.clearInterval(countdownId);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      window.clearInterval(pollId);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
    };
  }, [joinedRoomCode, playerId]);

  // Audio feedback on game start / end / final 10s countdown
  useEffect(() => {
    if (!roomState) return;
    const prev = prevStatusRef.current;
    if (prev !== 'ACTIVE' && roomState.status === 'ACTIVE') {
      const label =
        roomState.settings.huntMode === 'gift-hunt'
          ? 'GIFT HUNT STARTED!'
          : 'THE TREASURE HUNT BEGINS!';
      setHuntBanner(label);
      treasureAudio.playChestOpen('golden');
      window.setTimeout(() => setHuntBanner(null), 2600);
    } else if (prev !== 'ENDED' && roomState.status === 'ENDED') {
      setActiveChest(null);
      treasureAudio.playVictoryFanfare();
    }
    prevStatusRef.current = roomState.status;

    if (
      roomState.status === 'ACTIVE' &&
      roomState.remainingSec <= 10 &&
      roomState.remainingSec > 0 &&
      roomState.remainingSec !== prevRemSecRef.current
    ) {
      treasureAudio.playCountdownTick(roomState.remainingSec <= 5);
    }
    prevRemSecRef.current = roomState.remainingSec;
  }, [roomState]);

  const openChallengeForChest = useCallback((chest: TreasureNode) => {
    setActiveChest(chest);
    setChallengeOpenedAt(Date.now());
    setTextAnswer('');
    setSelectedWords([]);
    setVocabMatches({});
    setSubmissionResult(null);
  }, []);

  const submitChallengeAnswer = async (rawAnswer: string) => {
    if (!activeChest || !joinedRoomCode || isSubmitting) return;
    const trimmed = rawAnswer.trim();
    if (!trimmed) return;

    setIsSubmitting(true);
    const elapsedMs = Math.max(300, Date.now() - challengeOpenedAt);
    const attemptCount = (me?.attemptsByTreasure?.[activeChest.id] || 0) + 1;
    const attemptKey = `${playerId}:${activeChest.id}:${attemptCount}`;
    const answerPayload = {
      playerId,
      treasureId: activeChest.id,
      answer: trimmed,
      elapsedMs,
      attemptKey,
    };

    try {
      let data: SubmitAnswerServerResult | null = null;
      if (transportModeRef.current === 'express') {
        const apiRes = await fetchTreasureGoApi<SubmitAnswerServerResult>(
          joinedRoomCode,
          `/api/treasure-go/room/${joinedRoomCode}/answer`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(answerPayload),
          },
          4200
        );
        if (apiRes.ok && apiRes.isJson && apiRes.data) {
          data = apiRes.data;
        }
      }

      if (!data) {
        const relayed = await dispatchTreasureStudentAction<SubmitAnswerServerResult>(
          joinedRoomCode,
          'answer',
          playerId,
          answerPayload,
          4500
        );
        data = relayed.result;
      }

      if (!data) {
        setSubmissionResult({
          ok: false,
          error: 'Waiting for teacher connection. Tap Try Again.',
        });
        return;
      }

      if (data.state) {
        setRoomState(data.state);
      }
      setSubmissionResult(data);

      if (data.ok && data.correct) {
        treasureAudio.playCorrectAnswer();
        treasureAudio.playCoinCollect();
        if (data.bossDamageDealt && data.bossDamageDealt > 0) {
          treasureAudio.playBossHit();
        }
        if (data.newBadges && data.newBadges.length > 0) {
          window.setTimeout(() => treasureAudio.playBadgeUnlocked(), 320);
        }
      } else {
        treasureAudio.playIncorrectAnswer();
      }
    } catch {
      setSubmissionResult({
        ok: false,
        error: 'Network hiccup while checking your answer. Tap Try Again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    treasureAudio.setMuted(next);
    setIsMuted(next);
    if (next) {
      timerMusicRef.current?.pause();
    } else if (musicEnabled && roomState?.status === 'ACTIVE') {
      timerMusicRef.current?.play();
    }
  };

  const handleToggleMusic = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    try {
      localStorage.setItem('treasure_go_music_enabled', next ? '1' : '0');
    } catch {}
    if (!next) {
      timerMusicRef.current?.pause();
    } else if (!isMuted && roomState?.status === 'ACTIVE') {
      timerMusicRef.current?.play();
    }
  };

  // Unlock background music seamlessly on first player tap while Gift Hunt is active
  useEffect(() => {
    if (!joinedRoomCode || roomState?.status !== 'ACTIVE' || isMuted || !musicEnabled) return;
    const onFirstGesture = () => {
      treasureAudio.unlockAudio();
      timerMusicRef.current?.play();
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
    };
  }, [joinedRoomCode, roomState?.status, isMuted, musicEnabled]);

  // ============================================================================
  // 1. BRIGHT SKY-BLUE STUDENT JOIN SCREEN (EDIT NAME, ICON & TEAM IF TEAM MODE)
  // ============================================================================
  if (!joinedRoomCode || !roomState) {
    const previewIsTeamMode = roomPreview?.settings.matchFormat === 'teams';
    const previewIsGiftHunt = roomPreview?.settings.huntMode === 'gift-hunt';
    const previewTeamCount = Math.max(2, Math.min(4, roomPreview?.settings.teamCount || 2));
    const availableTeams = DEFAULT_TREASURE_TEAMS.slice(0, previewTeamCount);

    return (
      <div className="min-h-screen w-full flex flex-col relative overflow-x-hidden">
        <GameBackground>
          {/* Top Bar */}
          <header className="relative z-20 flex items-center justify-between px-4 py-3 max-w-md w-full mx-auto">
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-2 rounded-full bg-white/95 text-[#0c2d57] font-black text-xs border-2 border-white shadow-[0_4px_0_#0369a1] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
              <span>Back</span>
            </button>

            <span
              className="text-xl font-black tracking-tight uppercase text-[#fde047]"
              style={{
                WebkitTextStroke: '1.5px #0c2d57',
                textShadow: '0 3px 0 #0c2d57',
              }}
            >
              TREASUREGO!
            </span>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-2.5 rounded-full bg-white/95 text-[#0c2d57] border-2 border-white shadow-[0_4px_0_#0369a1] cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </header>

          {/* Frosted Sky-Blue Join Card */}
          <main className="relative z-20 flex-1 flex items-center justify-center px-4 py-3">
            <form
              onSubmit={handleJoinExpedition}
              className="w-full max-w-md rounded-[34px] p-5 sm:p-6 border-[5px] border-white ring-4 ring-[#6bc2ff]/80 shadow-[0_20px_50px_rgba(7,48,94,0.34),0_8px_0_#4ca6ee] space-y-4"
              style={{
                background:
                  'linear-gradient(180deg, #dff2ff 0%, #f2faff 48%, #c7e8ff 100%)',
              }}
            >
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0284c7] text-white text-[11px] font-black uppercase tracking-wider shadow-xs">
                  {previewIsGiftHunt ? <Gift className="w-3.5 h-3.5" /> : <Compass className="w-3.5 h-3.5" />}
                  <span>
                    {roomPreview
                      ? `${previewIsGiftHunt ? 'Gift Hunt' : 'Treasure Hunt'} · ${
                          previewIsTeamMode ? 'Team Mode' : 'Solo Mode'
                        }`
                      : 'Explore · Discover · Learn · Earn'}
                  </span>
                </div>
                <h1 className="text-2xl font-black text-[#0c2d57] tracking-tight">
                  {roomPreview?.settings.sessionName || 'Join Classroom Hunt'}
                </h1>
              </div>

              <div className="space-y-3.5">
                {/* 6-Character Session PIN */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#0369a1] mb-1">
                    Game ID
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) =>
                      setPinInput(
                        e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6)
                      )
                    }
                    placeholder="ABCD12"
                    className="w-full px-4 py-3 rounded-2xl bg-[#0c2d57] border-[3px] border-white focus:border-[#fde047] focus:outline-none text-center text-2xl font-black tracking-widest font-mono tabular-nums text-[#fde047] shadow-inner"
                  />
                </div>

                {/* Editable Explorer Name */}
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-[#0369a1] mb-1">
                    Your Explorer Name
                  </label>
                  <input
                    type="text"
                    maxLength={22}
                    value={explorerName}
                    onChange={(e) => setExplorerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-4 py-3 rounded-2xl bg-white border-[3px] border-[#7dd3fc] focus:border-[#0284c7] focus:outline-none text-base font-black text-[#0c2d57] shadow-xs"
                  />
                </div>

                {/* Choose Explorer Icon */}
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-[#0369a1] mb-1.5">
                    Choose Icon
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {EXPLORER_AVATARS.map((av) => {
                      const selected = selectedAvatarId === av.id;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => setSelectedAvatarId(av.id)}
                          className={`p-2 rounded-2xl border-[3px] text-center transition-all cursor-pointer ${
                            selected
                              ? 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] border-white text-white shadow-[0_4px_0_#0c2d57] -translate-y-0.5'
                              : 'bg-white/95 border-[#7dd3fc] text-[#0c2d57] hover:bg-white'
                          }`}
                        >
                          <div className="text-2xl">{av.emoji}</div>
                          <div className="text-[10px] font-black truncate mt-0.5">
                            {av.name.split(' ')[0]}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Team Picker — ONLY shown when the host chose Team Mode! */}
                {previewIsTeamMode && (
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-[#0369a1] mb-1.5">
                      Choose Your Team
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {availableTeams.map((t) => {
                        const selected = selectedTeamId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTeamId(t.id)}
                            className={`px-3 py-2.5 rounded-2xl border-[3px] font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              selected
                                ? 'text-white border-white shadow-md -translate-y-0.5'
                                : 'bg-white text-[#0c2d57] border-[#7dd3fc] hover:bg-sky-50'
                            }`}
                            style={selected ? { backgroundColor: t.colorHex } : undefined}
                          >
                            <span className="text-base">{t.emblem}</span>
                            <span className="truncate">{t.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {joinError && (
                <div className="p-3 rounded-2xl bg-rose-100 border-2 border-rose-400 text-xs font-black text-rose-800 text-center">
                  {joinError}
                </div>
              )}

              <button
                type="submit"
                disabled={isJoining}
                className="w-full py-4 rounded-2xl bg-gradient-to-b from-[#38bdf8] via-[#0ea5e9] to-[#0284c7] hover:brightness-105 disabled:opacity-50 text-white border-[3px] border-white text-lg font-black shadow-[0_6px_0_#0369a1,0_10px_20px_rgba(3,105,161,0.3)] active:translate-y-0.5 transition cursor-pointer"
              >
                {isJoining ? 'Joining Room...' : 'Enter TreasureGo!'}
              </button>
            </form>
          </main>
        </GameBackground>
      </div>
    );
  }

  const isGiftHuntMode = roomState.settings.huntMode === 'gift-hunt';
  const isTeamMode = roomState.settings.matchFormat === 'teams';

  // ============================================================================
  // 2. BRIGHT SKY-BLUE WAITING AREA + PLAYABLE DINOSAUR RUNNER GAME (LOBBY)
  // ============================================================================
  if (roomState.status === 'LOBBY') {
    return (
      <div className="min-h-screen w-full flex flex-col relative overflow-x-hidden">
        <GameBackground>
          {/* Compact Top Bar */}
          <header className="relative z-20 flex items-center justify-between px-4 py-3 max-w-md w-full mx-auto">
            <button
              type="button"
              onClick={onExit}
              className="px-3.5 py-2 rounded-full bg-white/95 text-[#0c2d57] font-black text-xs border-2 border-white shadow-[0_4px_0_#0369a1] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
              <span>Leave</span>
            </button>

            <div className="px-3.5 py-1.5 rounded-full bg-[#0c2d57] border-2 border-white text-[#fde047] text-xs font-black tracking-widest font-mono shadow">
              PIN {roomState.roomCode}
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="p-2.5 rounded-full bg-white/95 text-[#0c2d57] border-2 border-white shadow-[0_4px_0_#0369a1] cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </header>

          {/* Main Waiting Card + Playable Chrome Dino Mini-Game */}
          <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-4 py-3 gap-4 max-w-md w-full mx-auto">
            <div
              className="w-full rounded-[34px] p-5 border-[5px] border-white ring-4 ring-[#6bc2ff]/80 shadow-[0_20px_50px_rgba(7,48,94,0.34),0_8px_0_#4ca6ee] space-y-4 text-center"
              style={{
                background:
                  'linear-gradient(180deg, #dff2ff 0%, #f2faff 50%, #c7e8ff 100%)',
              }}
            >
              {/* Player Avatar & Name Badge */}
              <div className="flex items-center justify-between gap-3 bg-white/85 rounded-2xl p-3 border-2 border-[#7dd3fc]">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-12 h-12 rounded-2xl border-[3px] border-white shadow-md flex items-center justify-center text-2xl shrink-0"
                    style={{ backgroundColor: `${myAvatar.accentHex}30` }}
                  >
                    {myAvatar.emoji}
                  </div>
                  <div className="text-left min-w-0">
                    <div className="text-lg font-black text-[#0c2d57] truncate">
                      {me?.displayName || explorerName}
                    </div>
                    <div className="text-xs font-extrabold text-[#0369a1] truncate">
                      {isTeamMode && myTeam
                        ? `${myTeam.emblem} ${myTeam.name}`
                        : isGiftHuntMode
                        ? 'Gift Hunt · Ready!'
                        : 'Treasure Hunt · Ready!'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinedRoomCode('')}
                  className="px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 border border-[#7dd3fc] text-[#0c2d57] text-xs font-black shrink-0 cursor-pointer"
                >
                  Edit
                </button>
              </div>

              {/* Pulsing Waiting Pill */}
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0284c7] text-white text-xs font-black shadow-md">
                <span className="w-2.5 h-2.5 rounded-full bg-[#fde047] animate-ping" />
                <span>Waiting for Host to Start Hunting...</span>
              </div>

              {/* Playable Dinosaur Mini-Game While Waiting */}
              <div className="space-y-1.5 text-left">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#0369a1]">
                    Mini-Game While You Wait
                  </span>
                  <span className="text-[11px] font-extrabold text-[#0284c7]">
                    Tap to Jump!
                  </span>
                </div>
                <TreasureGoDinoGame />
              </div>

              <p className="text-xs font-bold text-[#0369a1]">
                Keep this screen open — your AR scanner opens automatically when the game starts!
              </p>
            </div>
          </main>
        </GameBackground>
      </div>
    );
  }

  // ============================================================================
  // 3. BRIGHT SKY-BLUE END-OF-GAME WINNER & PERSONAL RECAP
  // ============================================================================
  if (roomState.status === 'ENDED') {
    const winningTeam = roomState.teams[0];
    const sortedPlayers = [...roomState.players]
      .filter((p) => !p.isBot)
      .sort((a, b) => b.gold - a.gold || b.treasuresCollected - a.treasuresCollected);
    const topPlayer = sortedPlayers[0];
    const myRank = sortedPlayers.findIndex((p) => p.id === playerId) + 1;
    const myTotalAns = (me?.correctAnswers || 0) + (me?.incorrectAnswers || 0);
    const myAccuracy =
      myTotalAns > 0 ? Math.round(((me?.correctAnswers || 0) / myTotalAns) * 100) : 100;

    return (
      <div className="min-h-screen w-full flex flex-col relative overflow-x-hidden">
        <Confetti recycle={false} numberOfPieces={240} />
        <GameBackground>
          <div className="relative z-20 max-w-md w-full mx-auto my-auto px-4 py-6 space-y-4">
            <div
              className="rounded-[34px] p-6 border-[5px] border-white ring-4 ring-[#6bc2ff]/85 shadow-[0_20px_50px_rgba(7,48,94,0.34),0_8px_0_#4ca6ee] text-center space-y-4"
              style={{
                background:
                  'linear-gradient(180deg, #dff2ff 0%, #f2faff 50%, #c7e8ff 100%)',
              }}
            >
              <div className="w-20 h-20 rounded-3xl overflow-hidden border-[3px] border-amber-400 bg-white shadow-lg mx-auto">
                <img
                  src={isGiftHuntMode ? giftBoxArtworkImg : realChestOpenImg}
                  alt="Winner Trophy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-[#0c2d57] text-xs font-black uppercase tracking-wider">
                  <Crown className="w-3.5 h-3.5" />
                  <span>Hunt Complete!</span>
                </div>
                <h1 className="text-2xl font-black text-[#0c2d57] mt-1.5">
                  {isTeamMode && winningTeam
                    ? `${winningTeam.emblem} ${winningTeam.name} Wins!`
                    : topPlayer
                    ? `${topPlayer.displayName} Wins!`
                    : 'Great Hunting!'}
                </h1>
              </div>

              {/* Personal Summary Card */}
              <div className="rounded-3xl bg-white border-[3px] border-[#7dd3fc] p-4 space-y-3 tabular-nums shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 text-left">
                    <span className="text-3xl">{myAvatar.emoji}</span>
                    <div>
                      <div className="font-black text-[#0c2d57]">{me?.displayName || explorerName}</div>
                      <div className="text-xs font-bold text-[#0369a1]">
                        Rank #{myRank > 0 ? myRank : '-'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-black text-amber-500 font-mono">
                      {me?.gold || 0}
                    </div>
                    <div className="text-[11px] font-extrabold text-[#0369a1]">
                      {isGiftHuntMode ? 'Coins' : 'Gold'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-2xl bg-sky-50 border border-sky-200">
                    <div className="text-lg font-black text-[#0c2d57] font-mono">
                      {me?.treasuresCollected || 0}
                    </div>
                    <div className="text-[10px] font-extrabold text-[#0369a1]">
                      {isGiftHuntMode ? 'Gifts' : 'Chests'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <div className="text-lg font-black text-emerald-600 font-mono">
                      {me?.correctAnswers || 0}
                    </div>
                    <div className="text-[10px] font-extrabold text-emerald-700">Solved</div>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-amber-50 border border-amber-200">
                    <div className="text-lg font-black text-amber-600 font-mono">{myAccuracy}%</div>
                    <div className="text-[10px] font-extrabold text-amber-800">Accuracy</div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onExit}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-b from-[#38bdf8] to-[#0284c7] border-[3px] border-white text-white font-black text-base shadow-[0_5px_0_#0369a1] cursor-pointer"
              >
                Back to Home
              </button>
            </div>
          </div>
        </GameBackground>
      </div>
    );
  }

  // ============================================================================
  // 4. FULL-SCREEN LIVE AR HUNT (NO BOTTOM TABS · NO SCANNER PREFERENCES)
  // ============================================================================
  const hostSafetyMode: MovementSafetyMode =
    roomState.settings.movementSafetyMode || 'indoor-walk';
  const hostGraphicsQuality: GraphicsQualityPreset =
    roomState.settings.graphicsQuality || 'auto';
  const activeQuestion = activeChest?.publicQuestion;

  return (
    <div className="h-[100dvh] w-full max-w-lg mx-auto flex flex-col bg-sky-400 relative overflow-hidden">
      {/* Compact Bright Sky-Blue Top HUD Strip */}
      <header className="px-3.5 py-2.5 bg-gradient-to-r from-[#0284c7] via-[#0ea5e9] to-[#0284c7] border-b-[3px] border-white/80 text-white flex items-center justify-between gap-2 shrink-0 shadow-md tabular-nums z-30">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white shrink-0 cursor-pointer"
            aria-label="Exit"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
          </button>
          <span className="text-lg shrink-0">{myAvatar.emoji}</span>
          <div className="min-w-0">
            <div className="text-xs font-black text-white truncate">
              {me?.displayName || explorerName}
            </div>
            <div className="text-[10px] font-bold text-sky-100 truncate">
              {isTeamMode && myTeam
                ? `${myTeam.emblem} ${myTeam.name}`
                : isGiftHuntMode
                ? 'Gift Hunt'
                : 'Treasure Hunt'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-2.5 py-1 rounded-xl bg-[#0c2d57]/75 border border-white/40 text-right leading-tight">
            <div className="text-xs font-black text-[#fde047] font-mono">
              {me?.gold || 0} {isGiftHuntMode ? 'Coins' : 'Gold'}
            </div>
            <div className="text-[10px] font-bold text-sky-200 font-mono">
              {formatClock(roomState.remainingSec)}
            </div>
          </div>

          {isGiftHuntMode && (
            <button
              type="button"
              onClick={handleToggleMusic}
              aria-label={musicEnabled ? 'Mute Music' : 'Play Music'}
              title={musicEnabled ? 'Mute Music' : 'Play Music'}
              className={`p-2 rounded-xl text-white cursor-pointer transition ${
                musicEnabled && !isMuted
                  ? 'bg-emerald-500/80 hover:bg-emerald-500 border border-white/50'
                  : 'bg-white/20 hover:bg-white/30 opacity-75'
              }`}
            >
              <Music className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {isGiftHuntMode && (
        <TimerMusicPlayer
          ref={timerMusicRef}
          shouldPlay={roomState.status === 'ACTIVE' && !isMuted && musicEnabled}
          soundEnabled={!isMuted && musicEnabled}
          soundVolume={0.45}
        />
      )}

      {/* Active Event or Start Banner */}
      {(huntBanner || roomState.activeEvent) && (
        <div className="px-4 py-1.5 bg-amber-400 text-[#0c2d57] text-center text-xs font-black shrink-0 border-b border-white z-20">
          {huntBanner || `${roomState.activeEvent?.title} — ${roomState.activeEvent?.subtitle}`}
        </div>
      )}

      {/* Boss Guardian Compact Bar (if boss mode) */}
      {roomState.settings.mode === 'boss-challenge' && (
        <div className="px-4 py-1.5 bg-[#0369a1] border-b border-white/40 flex items-center gap-3 shrink-0 tabular-nums z-20">
          <Shield className="w-4 h-4 text-[#fde047] shrink-0" />
          <div className="flex-1">
            <div className="flex items-center justify-between text-[11px] font-black text-white">
              <span>Treasure Guardian {roomState.bossDefeated ? '(Defeated!)' : ''}</span>
              <span className="font-mono">
                {roomState.bossHp} / {roomState.bossMaxHp} HP
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#0c2d57] overflow-hidden mt-0.5">
              <div
                className="h-full bg-gradient-to-r from-rose-400 to-amber-300 transition-transform duration-300 origin-left"
                style={{
                  transform: `scaleX(${Math.max(
                    0,
                    Math.min(1, roomState.bossHp / Math.max(1, roomState.bossMaxHp))
                  )})`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* FULL-BLEED AR VIEWPORT */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {isGiftHuntMode ? (
          <TreasureGoGiftHuntAR
            roomCode={joinedRoomCode}
            playerId={playerId}
            gold={me?.gold || 0}
            publicQuestions={roomState.publicQuestions || []}
            movementSafetyMode={hostSafetyMode}
            sharedGiftPresent={roomState.sharedGiftPresent || null}
            recentGiftThrows={roomState.recentGiftThrows || []}
            liveGiftThrow={liveGiftThrow}
            onRoomStateUpdate={setRoomState}
          />
        ) : (
          <div className="flex-1 flex flex-col p-2.5 bg-gradient-to-b from-sky-300 to-sky-500">
            <TreasureGoChest3DScanner
              treasures={roomState.treasures}
              playerId={playerId}
              playerTeamId={me?.teamId || ''}
              qualityPreset={hostGraphicsQuality}
              movementSafetyMode={hostSafetyMode}
              openingTreasureId={activeChest?.id || null}
              onSelectTreasure={openChallengeForChest}
            />
          </div>
        )}
      </main>

      {/* PAUSED OVERLAY */}
      {roomState.status === 'PAUSED' && (
        <div className="fixed inset-0 z-50 bg-[#0c2d57]/75 backdrop-blur-xs flex items-center justify-center p-5">
          <div className="w-full max-w-xs rounded-[30px] bg-white border-[4px] border-[#38bdf8] p-6 text-center space-y-3 shadow-2xl">
            <PauseCircle className="w-14 h-14 text-amber-500 mx-auto" />
            <h2 className="text-xl font-black text-[#0c2d57]">Game Paused</h2>
            <p className="text-xs font-bold text-[#0369a1]">
              Your teacher paused the hunt. Stay ready to continue!
            </p>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TREASURE HUNT EDUCATIONAL CHALLENGE SHEET (TREASURE HUNT MODE)       */}
      {/* ==================================================================== */}
      {activeChest && activeQuestion && (
        <div className="fixed inset-0 z-40 bg-[#0c2d57]/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-[30px] bg-gradient-to-b from-[#e0f2fe] via-white to-[#f0f9ff] text-[#0c2d57] border-[4px] border-white ring-2 ring-[#38bdf8] p-5 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl">
            {/* Chest Header */}
            <div className="flex items-center justify-between gap-2 border-b border-sky-200 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={
                    submissionResult?.ok && submissionResult.correct
                      ? realChestOpenImg
                      : activeChest.rarity === 'diamond' || activeChest.rarity === 'legendary'
                      ? realRoyalChestImg
                      : realChestClosedImg
                  }
                  alt={CHEST_RARITY_CONFIG[activeChest.rarity].label}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-contain bg-white border-2 border-sky-200 p-0.5 shrink-0 shadow-xs"
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-[#0284c7] truncate">
                    {CHEST_RARITY_CONFIG[activeChest.rarity].label} · {activeQuestion.category} ·{' '}
                    {activeQuestion.difficulty}
                  </div>
                  <div className="text-sm font-black text-[#0c2d57] tabular-nums">
                    Reward: +{activeChest.rewardGold} Gold & +{activeChest.gemReward} Gems
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveChest(null)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-xs font-black text-[#0c2d57] shrink-0"
              >
                Close
              </button>
            </div>

            {submissionResult ? (
              <div className="space-y-4 py-2">
                {submissionResult.ok && submissionResult.correct ? (
                  <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 space-y-2.5 text-center">
                    <img
                      src={realChestOpenImg}
                      alt="Treasure chest bursting open with gold coins and jewels"
                      referrerPolicy="no-referrer"
                      className="w-28 h-28 mx-auto rounded-2xl object-contain bg-white p-1 border-2 border-amber-400 shadow-md"
                    />
                    <div className="inline-flex items-center justify-center gap-1.5 text-emerald-700 font-bold text-xs">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Correct Answer!</span>
                    </div>
                    <h3 className="text-lg font-black text-emerald-950">
                      Treasure Unlocked! +{submissionResult.goldEarned} Gold!
                    </h3>
                    {submissionResult.firstAttemptBonus ? (
                      <p className="text-xs font-bold text-emerald-800">
                        Includes +{submissionResult.firstAttemptBonus} First-Attempt Accuracy Bonus!
                      </p>
                    ) : null}
                    {submissionResult.bossDamageDealt ? (
                      <p className="text-xs font-bold text-rose-700 inline-flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5" />
                        <span>Dealt {submissionResult.bossDamageDealt} Damage to the Guardian!</span>
                      </p>
                    ) : null}
                    {submissionResult.explanation && (
                      <p className="text-xs text-slate-700 pt-1">{submissionResult.explanation}</p>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 space-y-2 text-center">
                    <XCircle className="w-10 h-10 text-rose-600 mx-auto" />
                    <h3 className="text-base font-black text-rose-950">
                      {submissionResult.error || 'Not quite right!'}
                    </h3>
                    {submissionResult.attemptsRemaining && submissionResult.attemptsRemaining > 0 ? (
                      <p className="text-xs font-semibold text-rose-800">
                        You have {submissionResult.attemptsRemaining}{' '}
                        {submissionResult.attemptsRemaining === 1 ? 'try' : 'tries'} remaining on this chest.
                      </p>
                    ) : (
                      submissionResult.explanation && (
                        <p className="text-xs text-slate-700">{submissionResult.explanation}</p>
                      )
                    )}
                  </div>
                )}

                <div className="flex gap-2.5">
                  {submissionResult.ok &&
                  !submissionResult.correct &&
                  !submissionResult.chestLockedForPlayer &&
                  (submissionResult.attemptsRemaining || 0) > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSubmissionResult(null)}
                      className="flex-1 py-3.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#0c2d57] font-black text-sm"
                    >
                      Try Again
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveChest(null)}
                      className="flex-1 py-3.5 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-black text-sm"
                    >
                      Continue Hunting
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {(activeQuestion.type === 'image-id' || Boolean(activeQuestion.imageUrl)) &&
                  renderArtifactIllustration(activeQuestion.imageKey, activeQuestion.imageUrl)}

                {activeQuestion.type === 'listening' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        speakTreasurePrompt(activeQuestion.audioText || activeQuestion.prompt, false)
                      }
                      className="flex-1 py-3 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Listen to Audio Clue</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        speakTreasurePrompt(activeQuestion.audioText || activeQuestion.prompt, true)
                      }
                      className="px-3.5 py-3 rounded-2xl bg-sky-100 hover:bg-sky-200 text-[#0c2d57] text-xs font-bold"
                    >
                      Slow
                    </button>
                  </div>
                )}

                {activeQuestion.type === 'grammar-fix' && activeQuestion.incorrectSentence && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900">
                    Sentence to fix: "{activeQuestion.incorrectSentence}"
                  </div>
                )}

                <h3 className="text-base font-black text-[#0c2d57] leading-snug">
                  {activeQuestion.prompt}
                </h3>

                {(activeQuestion.type === 'multiple-choice' ||
                  activeQuestion.type === 'true-false' ||
                  activeQuestion.type === 'image-id' ||
                  activeQuestion.type === 'listening') &&
                  Array.isArray(activeQuestion.options) && (
                    <div className="grid grid-cols-1 gap-2.5">
                      {activeQuestion.options.map((opt, idx) => {
                        const parsedOpt = splitStudioEmbeddedMedia(opt);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => submitChallengeAnswer(opt)}
                            className="w-full text-left px-4 py-3.5 rounded-2xl bg-white hover:bg-sky-50 border-2 border-[#7dd3fc] hover:border-[#0284c7] text-sm font-extrabold text-[#0c2d57] transition-colors flex items-center gap-3"
                          >
                            {parsedOpt.media && (
                              <img
                                src={parsedOpt.media}
                                alt={parsedOpt.text || `Option ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-sky-200 bg-sky-50"
                              />
                            )}
                            <span className="flex-1 break-words">
                              {parsedOpt.text || (parsedOpt.media ? `Option ${idx + 1}` : opt)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                {(activeQuestion.type === 'fill-blank' ||
                  activeQuestion.type === 'short-answer' ||
                  activeQuestion.type === 'grammar-fix') && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitChallengeAnswer(textAnswer);
                    }}
                    className="space-y-3"
                  >
                    <input
                      type="text"
                      value={textAnswer}
                      onChange={(e) => setTextAnswer(e.target.value)}
                      placeholder="Type your answer..."
                      className="w-full px-4 py-3.5 rounded-2xl bg-white border-2 border-[#7dd3fc] focus:border-[#0284c7] focus:outline-none text-sm font-bold text-[#0c2d57]"
                    />
                    <button
                      type="submit"
                      disabled={isSubmitting || !textAnswer.trim()}
                      className="w-full py-3.5 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-black text-sm"
                    >
                      {isSubmitting ? 'Checking...' : 'Submit Answer'}
                    </button>
                  </form>
                )}

                {activeQuestion.type === 'sentence-order' && Array.isArray(activeQuestion.words) && (
                  <div className="space-y-3">
                    <div className="min-h-[52px] p-3 rounded-2xl bg-white border-2 border-[#7dd3fc] flex flex-wrap gap-1.5">
                      {selectedWords.length === 0 ? (
                        <span className="text-xs text-slate-400">Tap words in order...</span>
                      ) : (
                        selectedWords.map((w, idx) => (
                          <button
                            key={`${w}-${idx}`}
                            type="button"
                            onClick={() =>
                              setSelectedWords((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="px-2.5 py-1 rounded-xl bg-[#0284c7] text-white text-xs font-bold"
                          >
                            {w}
                          </button>
                        ))
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeQuestion.words.map((w, idx) => (
                        <button
                          key={`${w}-${idx}`}
                          type="button"
                          onClick={() => setSelectedWords((prev) => [...prev, w])}
                          className="px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-[#0c2d57] text-xs font-bold"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      disabled={isSubmitting || selectedWords.length === 0}
                      onClick={() => submitChallengeAnswer(selectedWords.join(' '))}
                      className="w-full py-3.5 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-black text-sm"
                    >
                      Submit Sentence
                    </button>
                  </div>
                )}

                {activeQuestion.type === 'vocab-match' && Array.isArray(activeQuestion.pairs) && (
                  <div className="space-y-2.5">
                    {activeQuestion.pairs.map((pair) => (
                      <div
                        key={pair.term}
                        className="p-2.5 rounded-2xl bg-white border border-sky-200 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-extrabold text-[#0c2d57]">{pair.term}</span>
                        <select
                          value={vocabMatches[pair.term] || ''}
                          onChange={(e) =>
                            setVocabMatches((prev) => ({ ...prev, [pair.term]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-sky-50 border border-sky-300 text-xs font-semibold text-[#0c2d57] max-w-[60%]"
                        >
                          <option value="">Choose match...</option>
                          {activeQuestion.pairs!.map((opt) => (
                            <option key={opt.definition} value={opt.definition}>
                              {opt.definition}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        const encoded = activeQuestion.pairs!
                          .map((p) => `${p.term}:${vocabMatches[p.term] || ''}`)
                          .join('|');
                        submitChallengeAnswer(encoded);
                      }}
                      className="w-full py-3.5 rounded-2xl bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-black text-sm"
                    >
                      Submit Matches
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
