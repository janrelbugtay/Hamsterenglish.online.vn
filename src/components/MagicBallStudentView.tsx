import React, { useState, useEffect, useRef, useMemo } from 'react';
import Confetti from 'react-confetti';
import {
  ArrowLeft,
  Check,
  Clock,
  Crown,
  Headphones,
  Loader2,
  Send,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ListenUpWordDiff } from './ListenUpWordDiff';
import {
  MAGIC_BALL_AVATARS,
  MAGIC_BALL_TEAMS,
  MagicBallRoomPublicState,
} from '../utils/magicBallTypes';
import { FlashcardMediaThumb } from './flashcardGames/flashcardGameUtils';
import magicBallCardArt from '../assets/images/flashcard_magic_ball_1798021015446.jpg';
import listenUpCardArt from '../assets/images/cards/listen-up-card.jpg';
import {
  ListenUpLogo3D,
  listenUpBoyBig,
  listenUpGirlBig,
  listenUpStageBg,
} from './ListenUpArtwork';
import {
  MagicBallTransportMode,
  fetchStudentFirestoreRoomPreview,
  joinStudentFirestoreRoom,
  submitStudentFirestoreAnswer,
  subscribeStudentFirestoreRoom,
} from '../utils/magicBallFirestoreRelay';

export interface MagicBallStudentViewProps {
  gameVariant?: 'magic-ball' | 'listen-up';
  initialRoomCode?: string;
  defaultPlayerName?: string;
  onExit: () => void;
}

const OPTION_STYLES = [
  { letter: 'A', bg: 'from-rose-500 to-red-600 border-rose-300 border-b-red-900' },
  { letter: 'B', bg: 'from-sky-500 to-blue-600 border-sky-300 border-b-blue-900' },
  { letter: 'C', bg: 'from-amber-400 to-orange-500 border-yellow-200 border-b-orange-800 text-slate-950' },
  { letter: 'D', bg: 'from-emerald-500 to-teal-600 border-emerald-300 border-b-teal-900' },
  { letter: 'E', bg: 'from-violet-500 to-purple-600 border-violet-300 border-b-purple-900' },
  { letter: 'F', bg: 'from-pink-500 to-fuchsia-600 border-pink-300 border-b-fuchsia-900' },
];

export const MagicBallStudentView: React.FC<MagicBallStudentViewProps> = ({
  gameVariant = 'magic-ball',
  initialRoomCode = '',
  defaultPlayerName = '',
  onExit,
}) => {
  const [roomCode, setRoomCode] = useState(
    initialRoomCode.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6)
  );
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [avatar, setAvatar] = useState(
    () => MAGIC_BALL_AVATARS[Math.floor(Math.random() * MAGIC_BALL_AVATARS.length)]
  );
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [previewRoom, setPreviewRoom] = useState<MagicBallRoomPublicState | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [roomState, setRoomState] = useState<MagicBallRoomPublicState | null>(null);
  const [joining, setJoining] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [localChoiceId, setLocalChoiceId] = useState<string | null>(null);
  const [typedText, setTypedText] = useState<string>('');
  const [savedTypedDraft, setSavedTypedDraft] = useState<string>('');
  const [hostPlayingPulse, setHostPlayingPulse] = useState<boolean>(false);
  const [lastAudioSeq, setLastAudioSeq] = useState<number>(0);
  const [lastRoundIdx, setLastRoundIdx] = useState<number>(-1);
  const [studentTimerSec, setStudentTimerSec] = useState<number | null>(null);
  const [autoSubmittedNotice, setAutoSubmittedNotice] = useState<boolean>(false);
  const [studentTransport, setStudentTransport] = useState<MagicBallTransportMode>('express');
  const [viewport, setViewport] = useState({ width: 420, height: 800 });

  const wsRef = useRef<WebSocket | null>(null);
  const typedTextRef = useRef<string>('');
  const savedTypedDraftRef = useRef<string>('');
  const studentClockOffsetRef = useRef<number>(0);
  const autoSubmitTriggeredKeyRef = useRef<string>('');

  useEffect(() => {
    const update = () => {
      if (typeof window !== 'undefined') {
        setViewport({ width: window.innerWidth, height: window.innerHeight });
      }
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (playerId) return;
    const clean = roomCode.trim().toUpperCase();
    if (clean.length < 4) {
      setPreviewRoom(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/magic-ball/room/${clean}`);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (!cancelled && data?.state) {
            setPreviewRoom(data.state);
            setErrorMsg('');
            return;
          }
        }
      } catch {}

      // Fallback to Firestore room preview (static hosting or Firestore-mode rooms)
      const fsPreview = await fetchStudentFirestoreRoomPreview(clean);
      if (!cancelled) {
        if (fsPreview.exists && fsPreview.state) {
          setPreviewRoom(fsPreview.state);
          setErrorMsg('');
        } else {
          setPreviewRoom(null);
        }
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [playerId, roomCode]);

  useEffect(() => {
    typedTextRef.current = typedText;
  }, [typedText]);

  useEffect(() => {
    savedTypedDraftRef.current = savedTypedDraft;
  }, [savedTypedDraft]);

  useEffect(() => {
    if (!roomState) return;
    if (roomState.roundIndex !== lastRoundIdx || roomState.phase === 'LOBBY') {
      setLocalChoiceId(null);
      setTypedText('');
      typedTextRef.current = '';
      setSavedTypedDraft('');
      savedTypedDraftRef.current = '';
      setAutoSubmittedNotice(false);
      setStudentTimerSec(null);
      autoSubmitTriggeredKeyRef.current = '';
      setLastAudioSeq(roomState.audioPlaySeq || 0);
      setHostPlayingPulse(false);
      setLastRoundIdx(roomState.roundIndex);
    }
  }, [lastRoundIdx, roomState]);

  useEffect(() => {
    if (!roomState || roomState.gameMode !== 'listening') return;
    const seq = roomState.audioPlaySeq || 0;
    if (seq > lastAudioSeq) {
      setLastAudioSeq(seq);
      setHostPlayingPulse(true);
      const ms = Math.max(2500, Math.round((roomState.audioDurationSec || 4.5) * 1000));
      const t = window.setTimeout(() => setHostPlayingPulse(false), ms);
      return () => window.clearTimeout(t);
    }
  }, [lastAudioSeq, roomState]);

  useEffect(() => {
    if (!playerId || !roomCode) return;
    let cancelled = false;
    const cleanCode = roomCode.trim().toUpperCase();

    if (studentTransport === 'firestore') {
      const unsub = subscribeStudentFirestoreRoom(cleanCode, (nextState) => {
        if (!cancelled) {
          setRoomState(nextState);
        }
      });
      return () => {
        cancelled = true;
        unsub();
      };
    }

    const connectWs = () => {
      if (cancelled || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/magic-ball?room=${encodeURIComponent(
        cleanCode
      )}&role=player&playerId=${encodeURIComponent(playerId)}`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg?.type === 'state' && msg.state) {
              setRoomState(msg.state);
            }
          } catch {}
        };
        ws.onclose = () => {
          if (!cancelled) window.setTimeout(connectWs, 1800);
        };
      } catch {}
    };
    connectWs();

    const poll = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetch(
          `/api/magic-ball/room/${cleanCode}?role=player&playerId=${encodeURIComponent(playerId)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data?.state) {
            setRoomState(data.state);
          }
        }
      } catch {}
    }, 1600);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
      try {
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
    };
  }, [playerId, roomCode, studentTransport]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = roomCode.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6);
    const cleanName = playerName.trim();
    if (!cleanCode || cleanCode.length < 4) {
      setErrorMsg('Please enter the 6-character Game PIN.');
      return;
    }
    if (!cleanName) {
      setErrorMsg('Please enter your name.');
      return;
    }

    setJoining(true);
    setErrorMsg('');
    try {
      let expressJoined = false;
      try {
        const res = await fetch(`/api/magic-ball/room/${cleanCode}/player`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanName,
            avatar,
            teamId: selectedTeamId || undefined,
          }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data?.playerId && data?.state) {
            setStudentTransport('express');
            setRoomCode(cleanCode);
            setPlayerId(data.playerId);
            setRoomState(data.state);
            expressJoined = true;
          }
        }
      } catch {}

      if (!expressJoined) {
        const fsJoined = await joinStudentFirestoreRoom({
          code: cleanCode,
          name: cleanName,
          avatar,
          teamId: selectedTeamId || undefined,
        });
        setStudentTransport('firestore');
        setRoomCode(cleanCode);
        setPlayerId(fsJoined.playerId);
        setRoomState(fsJoined.state);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Room not found. Check the PIN and try again.');
    } finally {
      setJoining(false);
    }
  };

  const handleSelectOption = async (optionId: string) => {
    if (!roomState || roomState.phase !== 'QUESTION' || submitting || !playerId) return;
    if (me?.hasAnsweredCurrentRound || localChoiceId) return;
    setLocalChoiceId(optionId);
    setSubmitting(true);
    try {
      if (studentTransport === 'firestore') {
        await submitStudentFirestoreAnswer({
          code: roomCode,
          playerId,
          optionId,
          roundIndex: roomState.roundIndex,
        });
        return;
      }
      const res = await fetch(`/api/magic-ball/room/${roomCode}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, optionId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.state) setRoomState(data.state);
      }
    } catch {
      setLocalChoiceId(null);
    } finally {
      setSubmitting(false);
    }
  };

  const submitListeningText = async (rawText: string, isAutoSubmit = false) => {
    if (!roomState || roomState.phase !== 'QUESTION' || !playerId) return;
    const clean = rawText.trim();
    if (!clean) return;
    const prevSaved = savedTypedDraftRef.current;
    savedTypedDraftRef.current = clean;
    setSubmitting(true);
    try {
      if (studentTransport === 'firestore') {
        await submitStudentFirestoreAnswer({
          code: roomCode,
          playerId,
          optionId: 'listening',
          typedText: clean,
          roundIndex: roomState.roundIndex,
        });
        setSavedTypedDraft(clean);
        if (isAutoSubmit) setAutoSubmittedNotice(true);
        return;
      }
      const res = await fetch(`/api/magic-ball/room/${roomCode}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId, optionId: 'listening', typedText: clean }),
      });
      if (res.ok) {
        const data = await res.json();
        setSavedTypedDraft(clean);
        if (isAutoSubmit) setAutoSubmittedNotice(true);
        if (data?.state) setRoomState(data.state);
      } else {
        savedTypedDraftRef.current = prevSaved;
      }
    } catch {
      savedTypedDraftRef.current = prevSaved;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitListening = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting || roomState?.listeningTimeUp) return;
    await submitListeningText(typedText, false);
  };

  // Synced countdown + automatic submission when time runs out in ListenUp!
  useEffect(() => {
    if (!roomState || roomState.gameMode !== 'listening' || !playerId) return;
    if (typeof roomState.serverNow === 'number' && roomState.serverNow > 0) {
      studentClockOffsetRef.current = roomState.serverNow - Date.now();
    }

    if (roomState.phase !== 'QUESTION') {
      setStudentTimerSec(null);
      return;
    }

    // If Host resets or restarts the timer after time up, unlock auto-submit for the new run
    if (!roomState.listeningTimeUp && roomState.listeningTimerRunning) {
      setAutoSubmittedNotice(false);
    }

    const triggerAutoSubmit = (expiryKey: string) => {
      if (autoSubmitTriggeredKeyRef.current === expiryKey) return;
      autoSubmitTriggeredKeyRef.current = expiryKey;
      const latest = typedTextRef.current.trim();
      if (!latest) return;
      if (latest !== savedTypedDraftRef.current) {
        void submitListeningText(latest, true);
      } else {
        setAutoSubmittedNotice(true);
      }
    };

    if (roomState.listeningTimeUp) {
      setStudentTimerSec(0);
      triggerAutoSubmit(`timeup_${roomState.roundIndex}_${roomState.phaseStartedAt}`);
      return;
    }

    if (roomState.listeningTimerRunning && roomState.phaseEndsAt > 0) {
      const tick = () => {
        const syncedNow = Date.now() + studentClockOffsetRef.current;
        const remainingMs = roomState.phaseEndsAt - syncedNow;
        const secsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
        setStudentTimerSec(secsLeft);
        if (remainingMs <= 150) {
          triggerAutoSubmit(`end_${roomState.roundIndex}_${roomState.phaseEndsAt}`);
        }
      };
      tick();
      const interval = window.setInterval(tick, 200);
      return () => window.clearInterval(interval);
    }

    setStudentTimerSec(null);
  }, [
    playerId,
    roomCode,
    studentTransport,
    roomState?.gameMode,
    roomState?.phase,
    roomState?.roundIndex,
    roomState?.phaseStartedAt,
    roomState?.phaseEndsAt,
    roomState?.listeningTimerRunning,
    roomState?.listeningTimeUp,
    roomState?.serverNow,
  ]);

  const me = useMemo(
    () => roomState?.players.find((p) => p.id === playerId) || null,
    [playerId, roomState]
  );

  const myTeam = useMemo(() => {
    if (!roomState || !me?.teamId) return null;
    return roomState.teams.find((t) => t.id === me.teamId) || null;
  }, [me?.teamId, roomState]);

  if (!playerId || !roomState) {
    const isListenUpBrand =
      gameVariant === 'listen-up' || previewRoom?.gameMode === 'listening';
    const brandName = isListenUpBrand ? 'ListenUp!' : 'Magic Ball';
    const brandArt = isListenUpBrand ? listenUpCardArt : magicBallCardArt;
    const showTeamPicker =
      previewRoom?.settings.matchFormat === 'teams' &&
      previewRoom?.gameMode !== 'listening' &&
      !isListenUpBrand;
    return (
      <div
        className={`min-h-screen w-full text-white flex flex-col items-center justify-center p-4 relative ${
          isListenUpBrand
            ? 'bg-cover bg-center bg-no-repeat'
            : 'bg-gradient-to-br from-[#070d20] via-[#10204d] to-[#1d1245]'
        }`}
        style={isListenUpBrand ? { backgroundImage: `url(${listenUpStageBg})` } : undefined}
      >
        {isListenUpBrand && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-950/45 via-sky-950/35 to-slate-950/60" />
        )}
        <div className="relative z-10 w-full max-w-md rounded-3xl bg-slate-900/92 border-2 border-sky-400/45 p-6 shadow-2xl space-y-5 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-2">
              {isListenUpBrand ? (
                <ListenUpLogo3D compact />
              ) : (
                <>
                  <img
                    src={brandArt}
                    alt={brandName}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-xl object-cover border-2 border-amber-300"
                  />
                  <span className="font-black text-lg tracking-tight">{brandName}</span>
                </>
              )}
            </div>
            <div className="w-9" />
          </div>

          {isListenUpBrand && (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border-2 border-sky-300/80 shadow-md">
                <img
                  src={listenUpBoyBig}
                  alt="ListenUp! boy listener"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border-2 border-pink-300/80 shadow-md">
                <img
                  src={listenUpGirlBig}
                  alt="ListenUp! girl listener"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          )}

          <form onSubmit={handleJoin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-amber-300">
                Game PIN
              </label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) =>
                  setRoomCode(e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 6))
                }
                placeholder="ABC123"
                className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border-2 border-white/15 focus:border-amber-400 font-mono text-2xl font-black tracking-[0.22em] text-center text-amber-300 outline-none uppercase"
              />
              {previewRoom && (
                <p className="text-xs font-bold text-emerald-300 text-center">
                  Found room: {previewRoom.title}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-sky-300">
                Your Name
              </label>
              <input
                type="text"
                value={playerName}
                maxLength={18}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-4 py-3 rounded-2xl bg-slate-950 border-2 border-white/15 focus:border-sky-400 font-bold text-base text-white outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black uppercase tracking-wider text-sky-300">
                Pick Avatar
              </label>
              <div className="grid grid-cols-6 gap-2">
                {MAGIC_BALL_AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setAvatar(av)}
                    className={`h-11 rounded-xl text-2xl flex items-center justify-center border-2 cursor-pointer transition ${
                      avatar === av
                        ? 'bg-amber-400/25 border-amber-300 scale-105'
                        : 'bg-slate-950/70 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            {showTeamPicker && previewRoom && (
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <Users size={13} />
                  <span>Choose Team (or Auto-Assign)</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {previewRoom.teams.map((team) => {
                    const active = selectedTeamId === team.id;
                    return (
                      <button
                        key={team.id}
                        type="button"
                        onClick={() => setSelectedTeamId(active ? '' : team.id)}
                        className={`p-2.5 rounded-xl border-2 text-left flex items-center gap-2 cursor-pointer transition ${
                          active
                            ? 'bg-white/15 border-amber-300 shadow'
                            : 'bg-slate-950/70 border-white/15 hover:border-white/35'
                        }`}
                      >
                        <span className="text-xl">{team.emoji}</span>
                        <div className="min-w-0">
                          <p className="font-black text-xs truncate">{team.name}</p>
                          <p className="text-[10px] font-bold text-slate-400">
                            {team.memberCount} joined
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs font-bold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={joining}
              className="w-full py-4 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 font-black text-lg border-b-[5px] border-orange-800 shadow-xl cursor-pointer transition flex items-center justify-center gap-2"
            >
              {joining ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} />}
              <span>
                {joining ? 'Joining...' : `Join ${brandName}`}
              </span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isQuizMode = roomState.gameMode === 'quiz';
  const isListeningMode = roomState.gameMode === 'listening';
  const isTeams = roomState.settings.matchFormat === 'teams' && !isListeningMode;
  const myTeamCfg = myTeam && isTeams ? MAGIC_BALL_TEAMS.find((t) => t.id === myTeam.id) : null;
  const chosenId = localChoiceId || me?.currentChoiceId || null;
  const hasLockedIn = Boolean(me?.hasAnsweredCurrentRound || chosenId);
  const chosenOption = roomState.roundOptions.find((o) => o.id === chosenId) || null;
  const myListeningResult = me?.listeningResult || null;

  const rankedUnits = isTeams
    ? [...roomState.teams].sort((a, b) => b.score - a.score)
    : [...roomState.players].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount);
  const myUnitId = isTeams ? myTeam?.id : me?.id;
  const myRank = Math.max(1, rankedUnits.findIndex((u) => u.id === myUnitId) + 1);
  const wonRound = isTeams ? Boolean(myTeam?.wonLastRound) : Boolean(me?.wonLastRound);
  const myEarnedPts = isTeams ? myTeam?.lastRoundPoints ?? 0 : me?.lastRoundPoints ?? 0;
  const myAnswerWasCorrect = Boolean(me?.lastAnswerCorrect);
  const myFastestWin = isQuizMode && (Boolean(me?.isFastestLastRound) || (isTeams && Boolean(myTeam?.isFastestLastRound)));

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-[#070d20] via-[#10204d] to-[#1a113b] text-white flex flex-col select-none">
      {roomState.phase === 'CHAMPION' && myRank === 1 && (
        <Confetti
          width={viewport.width}
          height={viewport.height}
          numberOfPieces={160}
          recycle={false}
          style={{ position: 'fixed', inset: 0, zIndex: 100, pointerEvents: 'none' }}
        />
      )}

      <header className="px-4 py-3 bg-slate-950/75 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-2xl">{me?.avatar || avatar}</span>
          <div className="min-w-0">
            <p className="font-black text-sm truncate">{me?.name || playerName}</p>
            {myTeam && isTeams ? (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-black px-2 py-0.5 rounded-md bg-gradient-to-r ${
                  myTeamCfg?.bgClass || 'from-sky-500 to-blue-600'
                }`}
              >
                {myTeam.emoji} {myTeam.name}
              </span>
            ) : (
              <p className="text-[11px] font-bold text-sky-300">PIN {roomCode}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1 rounded-xl bg-amber-400/15 border border-amber-300/40 font-mono font-black text-amber-300 text-sm">
            {isTeams ? myTeam?.score ?? 0 : me?.score ?? 0} pts
          </div>
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 cursor-pointer"
            title="Leave game"
          >
            <X size={15} />
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 max-w-xl w-full mx-auto">
        {roomState.closed ? (
          <div className="text-center space-y-4">
            <p className="text-2xl font-black">Host Ended the Room</p>
            <button
              type="button"
              onClick={onExit}
              className="px-6 py-3 rounded-2xl bg-amber-400 text-slate-950 font-black cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        ) : roomState.phase === 'LOBBY' ? (
          <div className="w-full rounded-3xl bg-slate-900/90 border-2 border-sky-400/40 p-6 sm:p-7 text-center space-y-4 shadow-2xl backdrop-blur-md">
            {isListeningMode || gameVariant === 'listen-up' ? (
              <div className="flex items-center justify-center gap-3">
                <div className="w-28 sm:w-32 aspect-[3/4] rounded-2xl overflow-hidden border-[3px] border-white shadow-lg ring-2 ring-sky-300">
                  <img
                    src={listenUpBoyBig}
                    alt="ListenUp! boy listener"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="w-28 sm:w-32 aspect-[3/4] rounded-2xl overflow-hidden border-[3px] border-white shadow-lg ring-2 ring-pink-300">
                  <img
                    src={listenUpGirlBig}
                    alt="ListenUp! girl listener"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            ) : (
              <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-b from-red-500 via-red-600 to-white border-4 border-slate-950 flex items-center justify-center relative overflow-hidden shadow-lg animate-bounce">
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 bg-slate-950" />
                <div className="relative z-10 w-7 h-7 rounded-full bg-white border-4 border-slate-950" />
              </div>
            )}
            <h2 className="text-2xl font-black">You&apos;re In!</h2>
            <p className="text-sm font-bold text-slate-300">
              {isListeningMode || gameVariant === 'listen-up'
                ? 'Get ready to listen! When the host starts ListenUp!, type the exact words you hear and submit.'
                : 'Watch the Host screen for the Magic Ball. Your answer choices will appear here as soon as the game starts!'}
            </p>
            {myTeam && isTeams && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/10 border border-white/15 font-black text-sm">
                <span>{myTeam.emoji}</span>
                <span>{myTeam.name}</span>
              </div>
            )}
          </div>
        ) : roomState.phase === 'QUESTION' ? (
          <div className="w-full space-y-3.5">
            {/* Live Scores Strip shown every time a question appears */}
            {rankedUnits.length > 0 && (
              <div className="w-full rounded-2xl bg-slate-950/75 border border-white/15 px-3 py-2 flex items-center gap-2 overflow-x-auto">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 shrink-0 flex items-center gap-1">
                  <Trophy size={12} />
                  <span>Scores</span>
                </span>
                <div className="flex items-center gap-1.5 flex-nowrap">
                  {rankedUnits.slice(0, 6).map((unit: any, idx: number) => {
                    const isMine = unit.id === myUnitId;
                    return (
                      <div
                        key={unit.id}
                        className={`px-2 py-1 rounded-xl border text-[11px] font-black flex items-center gap-1 shrink-0 ${
                          isMine
                            ? 'bg-amber-400/25 border-amber-300 text-amber-100'
                            : 'bg-white/5 border-white/10 text-slate-200'
                        }`}
                      >
                        <span className="text-amber-300 font-mono">#{idx + 1}</span>
                        <span>{unit.emoji || unit.avatar}</span>
                        <span className="max-w-[70px] truncate">{unit.name}</span>
                        <span className="font-mono text-amber-300">{unit.score}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {isListeningMode ? (() => {
              const isTimeUpLocked =
                Boolean(roomState.listeningTimeUp) ||
                (Boolean(roomState.listeningTimerRunning) && studentTimerSec === 0);
              const showTimerPill = isTimeUpLocked || studentTimerSec !== null;
              const secsDisplay = isTimeUpLocked ? 0 : studentTimerSec ?? 0;
              const timerLabel = `${Math.floor(secsDisplay / 60)}:${
                secsDisplay % 60 < 10 ? '0' : ''
              }${secsDisplay % 60}`;
              const isUrgent = !isTimeUpLocked && secsDisplay > 0 && secsDisplay <= 5;

              return (
                <form
                  onSubmit={handleSubmitListening}
                  className="w-full rounded-3xl bg-[#1f242d]/95 border-2 border-sky-400/50 p-5 sm:p-6 space-y-4 shadow-2xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                      Clip {roomState.roundIndex + 1} of {roomState.totalRounds}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {showTimerPill && (
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono font-black text-xs tabular-nums ${
                            isTimeUpLocked
                              ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                              : isUrgent
                              ? 'bg-rose-500/30 border-rose-400 text-rose-100 animate-pulse'
                              : 'bg-amber-400/20 border-amber-300 text-amber-200'
                          }`}
                        >
                          <Clock size={13} />
                          <span>{isTimeUpLocked ? "Time's Up!" : timerLabel}</span>
                        </span>
                      )}
                      {roomState.ieltsSection && (
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-black">
                          {roomState.ieltsSection}
                          {roomState.ieltsTopic ? ` · ${roomState.ieltsTopic}` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl border px-4 py-3 flex items-center gap-3 transition ${
                      isTimeUpLocked
                        ? 'bg-rose-500/15 border-rose-400/60 text-rose-100'
                        : hostPlayingPulse
                        ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                        : 'bg-slate-950/60 border-white/10 text-slate-300'
                    }`}
                  >
                    <Headphones
                      size={22}
                      className={
                        isTimeUpLocked
                          ? 'text-rose-300'
                          : hostPlayingPulse
                          ? 'text-amber-300 animate-pulse'
                          : 'text-sky-400'
                      }
                    />
                    <div className="min-w-0">
                      <p className="font-black text-sm">
                        {isTimeUpLocked
                          ? autoSubmittedNotice || savedTypedDraft
                            ? "Time's up! Your answer was automatically submitted."
                            : "Time's up! Waiting for Host to show answers..."
                          : hostPlayingPulse
                          ? 'Host is playing the audio...'
                          : 'Listen to the Host screen & type what you hear'}
                      </p>
                      <p className="text-[11px] font-bold text-slate-400">
                        {isTimeUpLocked
                          ? 'Input locked · Host will reveal and check answers next'
                          : '+1 point for every correct word · Auto-submits if timer runs out'}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <textarea
                      value={typedText}
                      onChange={(e) => setTypedText(e.target.value)}
                      disabled={isTimeUpLocked}
                      placeholder={
                        isTimeUpLocked ? "Time's up!" : 'Type what you hear...'
                      }
                      rows={3}
                      autoFocus
                      className="w-full rounded-xl bg-[#161a22] border-2 border-sky-500/80 focus:border-sky-300 disabled:opacity-65 disabled:border-slate-600 px-4 py-3 text-lg font-semibold text-white placeholder-slate-400 outline-none resize-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold text-slate-400 px-1">
                      <span>
                        {typedText.trim()
                          ? `${typedText.trim().split(/\s+/).length} words`
                          : '0 words'}
                      </span>
                      {isTimeUpLocked ? (
                        <span className="text-emerald-300 font-black flex items-center gap-1">
                          <Check size={12} />
                          <span>
                            {savedTypedDraft
                              ? 'Auto-submitted!'
                              : 'Locked — waiting for Host'}
                          </span>
                        </span>
                      ) : savedTypedDraft ? (
                        <span className="text-emerald-300 font-black flex items-center gap-1">
                          <Check size={12} />
                          <span>Sent! You can edit until time is up or Host checks</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !typedText.trim() || isTimeUpLocked}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-b from-sky-400 to-blue-600 hover:brightness-110 disabled:opacity-50 text-white font-black text-base border-b-[5px] border-blue-900 shadow-xl cursor-pointer transition flex items-center justify-center gap-2"
                  >
                    {submitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={17} />}
                    <span>
                      {isTimeUpLocked
                        ? savedTypedDraft
                          ? 'Answer Submitted'
                          : "Time's Up"
                        : savedTypedDraft
                        ? 'Update Answer'
                        : 'Submit Answer'}
                    </span>
                  </button>
                </form>
              );
            })() : hasLockedIn ? (
              <div className="w-full rounded-3xl bg-slate-900/90 border-2 border-emerald-400/60 p-6 text-center space-y-3.5 shadow-2xl">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow-lg">
                  <Check size={34} strokeWidth={3.5} />
                </div>
                <h2 className="text-2xl font-black text-emerald-300">Answer Locked!</h2>
                {isQuizMode && roomState.roundQuestionText && (
                  <p className="text-sm font-bold text-sky-200">{roomState.roundQuestionText}</p>
                )}
                {chosenOption && (
                  <div className="px-5 py-3 rounded-2xl bg-white/10 border border-white/20 text-xl font-black">
                    {chosenOption.label}
                  </div>
                )}
                <p className="text-sm font-bold text-slate-300">
                  Look up at the Host&apos;s Magic Ball! Waiting for the Host to click{' '}
                  <span className="text-amber-300 font-black">Show</span>...
                </p>
              </div>
            ) : (
              <div className="w-full space-y-3.5">
                <div className="text-center space-y-1.5">
                  <div className="flex items-center justify-center gap-2">
                    <p className="text-xs font-black uppercase tracking-widest text-amber-300">
                      {isQuizMode ? 'Question' : 'Ball'} {roomState.roundIndex + 1} of{' '}
                      {roomState.totalRounds}
                    </p>
                    {isQuizMode && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-black uppercase">
                        ⚡ Fastest Correct +100
                      </span>
                    )}
                  </div>

                  {isQuizMode && roomState.roundQuestionImage && (
                    <div className="w-28 h-28 mx-auto rounded-2xl bg-white border-2 border-sky-200 p-1.5 flex items-center justify-center overflow-hidden shadow">
                      <FlashcardMediaThumb
                        media={roomState.roundQuestionImage}
                        alt={roomState.roundQuestionText || 'Question'}
                        className="w-full h-full object-contain"
                        emojiStyle={{ fontSize: '3.6rem' }}
                      />
                    </div>
                  )}

                  <h2 className="text-xl sm:text-2xl font-black leading-snug">
                    {isQuizMode
                      ? roomState.roundQuestionText || 'Choose the correct answer!'
                      : "Tap what's inside the Magic Ball!"}
                  </h2>

                  {!isQuizMode && roomState.roundClueText && (
                    <p className="text-xs sm:text-sm font-bold text-sky-200">
                      Hint: {roomState.roundClueText}
                    </p>
                  )}
                </div>

                <div
                  className={`grid gap-3 ${
                    roomState.roundOptions.length <= 3 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {roomState.roundOptions.map((opt, idx) => {
                    const style = OPTION_STYLES[idx % OPTION_STYLES.length];
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSelectOption(opt.id)}
                        className={`min-h-[78px] px-4 py-3.5 rounded-2xl bg-gradient-to-b ${style.bg} border-2 border-b-[6px] font-black text-lg sm:text-xl shadow-xl active:translate-y-0.5 transition cursor-pointer flex items-center gap-3 text-left`}
                      >
                        <span className="w-9 h-9 rounded-xl bg-black/25 text-white font-mono text-base font-black flex items-center justify-center shrink-0">
                          {style.letter}
                        </span>
                        {opt.image && (
                          <div className="w-10 h-10 rounded-lg bg-white p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                            <FlashcardMediaThumb
                              media={opt.image}
                              alt={opt.label}
                              className="w-full h-full object-contain"
                              emojiStyle={{ fontSize: '1.4rem' }}
                            />
                          </div>
                        )}
                        <span className="flex-1 leading-snug break-words">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : roomState.phase === 'COUNTDOWN' ? (
          <div className="w-full rounded-3xl bg-slate-900/90 border-2 border-amber-400/70 p-8 text-center space-y-4 shadow-2xl">
            <p className="text-sm font-black uppercase tracking-widest text-amber-300">
              Look at the Host Screen!
            </p>
            <div className="w-28 h-28 mx-auto rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-4 border-white text-slate-950 font-mono text-6xl font-black flex items-center justify-center shadow-2xl animate-bounce">
              {Math.max(1, roomState.countdownSecondsLeft)}
            </div>
            <p className="text-lg font-black">Opening the Magic Ball...</p>
          </div>
        ) : roomState.phase === 'REVEAL' && isListeningMode ? (
          <div
            className={`w-full rounded-3xl border-2 p-6 space-y-4 shadow-2xl ${
              myListeningResult?.allCorrect
                ? 'bg-emerald-950/90 border-emerald-400'
                : (myListeningResult?.correctWordsCount || 0) > 0
                ? 'bg-sky-950/90 border-sky-400'
                : 'bg-rose-950/85 border-rose-400/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full font-black text-sm ${
                  myListeningResult?.allCorrect
                    ? 'bg-emerald-400 text-slate-950'
                    : (myListeningResult?.correctWordsCount || 0) > 0
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-rose-500/30 text-rose-100'
                }`}
              >
                {myListeningResult?.allCorrect ? (
                  <Sparkles size={16} />
                ) : (myListeningResult?.correctWordsCount || 0) > 0 ? (
                  <Check size={16} />
                ) : (
                  <X size={16} />
                )}
                <span>
                  {myListeningResult?.allCorrect
                    ? 'PERFECT! All Words Correct!'
                    : myListeningResult
                    ? `${myListeningResult.correctWordsCount} / ${myListeningResult.totalWordsCount} Words Correct`
                    : 'No Answer Submitted'}
                </span>
              </div>

              <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs">
                +{myListeningResult?.correctWordsCount || 0} PTS
              </span>
            </div>

            {myListeningResult && myListeningResult.words.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                  Your Answer vs Correct Words
                </p>
                <ListenUpWordDiff result={myListeningResult} theme="dark" />
              </div>
            )}

            <div className="rounded-2xl bg-slate-950/75 border border-white/15 p-3.5 space-y-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                Correct Sentence
              </p>
              <p className="text-base sm:text-lg font-black text-white leading-snug">
                {roomState.listeningTranscript || roomState.revealedCard?.audioTranscript || roomState.revealedCard?.word}
              </p>
            </div>

            {myListeningResult?.typedText && (
              <p className="text-xs font-bold text-slate-300">
                You typed: <span className="text-white">{myListeningResult.typedText}</span>
              </p>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs font-black">
              <span className="text-amber-300">Rank #{myRank}</span>
              <span className="text-slate-200">Total Score: {me?.score ?? 0} pts</span>
            </div>
            <p className="text-[11px] text-center font-bold text-slate-400">
              Host will show the Leaderboard next...
            </p>
          </div>
        ) : roomState.phase === 'REVEAL' ? (
          <div
            className={`w-full rounded-3xl border-2 p-6 text-center space-y-4 shadow-2xl ${
              wonRound
                ? 'bg-emerald-950/85 border-emerald-400'
                : isQuizMode && myAnswerWasCorrect
                ? 'bg-sky-950/85 border-sky-400'
                : 'bg-slate-900/90 border-white/20'
            }`}
          >
            <div
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-black text-sm ${
                wonRound
                  ? 'bg-emerald-400 text-slate-950'
                  : isQuizMode && myAnswerWasCorrect
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-rose-500/25 text-rose-200'
              }`}
            >
              {wonRound ? <Sparkles size={16} /> : myAnswerWasCorrect ? <Check size={16} /> : <X size={16} />}
              <span>
                {isQuizMode
                  ? myFastestWin
                    ? `⚡ FASTEST CORRECT! +${myEarnedPts || 100} PTS!`
                    : myAnswerWasCorrect
                    ? 'Correct! (Slower than fastest · 0 pts)'
                    : 'Incorrect · 0 pts'
                  : wonRound
                  ? 'YOU GOT IT! +1 POINT!'
                  : 'Not This Time!'}
              </span>
            </div>

            {isQuizMode && roomState.fastestWinnerName && !myFastestWin && (
              <p className="text-xs font-black text-amber-300">
                ⚡ Fastest Winner: {roomState.fastestWinnerName} (+100 pts)
              </p>
            )}

            {roomState.revealedCard && (
              <div className="w-52 min-h-[12rem] mx-auto rounded-3xl bg-white text-slate-950 border-4 border-amber-300 p-3 flex flex-col items-center justify-center gap-2 shadow-xl">
                {roomState.revealedCard.media ? (
                  <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                    <FlashcardMediaThumb
                      media={roomState.revealedCard.media}
                      alt={roomState.revealedCard.word}
                      className="w-full h-full object-contain max-h-28"
                      emojiStyle={{ fontSize: '4.2rem' }}
                    />
                  </div>
                ) : (
                  <Sparkles size={38} className="text-amber-500" />
                )}
                {isQuizMode && (
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                    Correct Answer
                  </span>
                )}
                <p className="font-black text-lg leading-tight break-words w-full">
                  {roomState.revealedCard.word}
                </p>
              </div>
            )}

            <p className="text-xs font-bold text-slate-300">Live scoreboard coming right up...</p>
          </div>
        ) : roomState.phase === 'SCOREBOARD' ? (
          <div className="w-full rounded-3xl bg-slate-900/90 border-2 border-amber-400/50 p-6 space-y-4 shadow-2xl">
            <div className="text-center space-y-1">
              <p className="text-xs font-black uppercase tracking-widest text-amber-300">
                {isListeningMode ? 'Leaderboard & Scores' : 'Live Scoring'}
              </p>
              <h2 className="text-2xl font-black">
                You&apos;re #{myRank} · {isTeams ? myTeam?.score ?? 0 : me?.score ?? 0} pts
              </h2>
            </div>

            <div className="space-y-2">
              {rankedUnits.slice(0, 6).map((unit: any, idx: number) => {
                const isMine = unit.id === myUnitId;
                const earned = unit.lastRoundPoints || (unit.wonLastRound ? (isQuizMode ? 100 : 1) : 0);
                return (
                  <div
                    key={unit.id}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border ${
                      isMine
                        ? 'bg-amber-400/20 border-amber-300 font-black'
                        : 'bg-slate-950/70 border-white/10 font-bold'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-sm text-amber-300 w-6">#{idx + 1}</span>
                      <span>{unit.emoji || unit.avatar}</span>
                      <span className="truncate text-sm">{unit.name}</span>
                      {earned > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950 text-[10px] font-black">
                          {isListeningMode
                            ? `+${earned} ${earned === 1 ? 'word' : 'words'}`
                            : isQuizMode
                            ? `⚡ +${earned}`
                            : `+${earned}`}
                        </span>
                      )}
                    </div>
                    <span className="font-mono font-black text-amber-300">{unit.score} pts</span>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-center font-bold text-slate-400">
              {isListeningMode
                ? 'Waiting for the Host to start the next sentence...'
                : 'Get ready for the next Magic Ball...'}
            </p>
          </div>
        ) : (
          <div className="w-full rounded-3xl bg-slate-900/90 border-2 border-amber-400 p-7 text-center space-y-4 shadow-2xl">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-b from-amber-300 to-orange-500 flex items-center justify-center shadow-xl">
              {myRank === 1 ? (
                <Crown size={40} className="text-slate-950" />
              ) : (
                <Trophy size={38} className="text-slate-950" />
              )}
            </div>
            <h2 className="text-3xl font-black">
              {myRank === 1 ? 'Champions!' : `Finished #${myRank}!`}
            </h2>
            <p className="text-lg font-black text-amber-300">
              Final Score: {isTeams ? myTeam?.score ?? 0 : me?.score ?? 0} points
            </p>
            <p className="text-xs font-bold text-slate-300">
              Waiting for the Host to start a new game or return to lobby...
            </p>
          </div>
        )}
      </main>
    </div>
  );
};

export default MagicBallStudentView;
