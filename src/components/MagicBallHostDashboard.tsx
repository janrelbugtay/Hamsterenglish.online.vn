import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Confetti from 'react-confetti';
import { doc, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Crown,
  Edit3,
  Eye,
  Monitor,
  Pause,
  Play,
  Plus,
  QrCode,
  RotateCcw,
  Shuffle,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { db, safeFirestoreWrite } from '../lib/firebase';
import {
  DEFAULT_MAGIC_BALL_SETTINGS,
  MAGIC_BALL_TEAMS,
  MAGIC_BALL_TOPIC_PRESETS,
  MagicBallCard,
  MagicBallFormat,
  MagicBallOrder,
  MagicBallRoomPublicState,
  MagicBallSettings,
  adaptStudioGameToMagicBallCards,
  hasCustomLoadedDeck,
} from '../utils/magicBallTypes';
import {
  BaamboozleBlueButton,
  GameBackground,
  MainGamePanel,
} from './MysteryBox3DLobby';
import { FullscreenButton } from './FullscreenButton';
import { MagicBallGame } from './flashcardGames/MagicBallGame';
import {
  ClassroomPodiumModal,
  ClassroomTeam,
  ClassroomTeamBar,
  FlashcardMediaThumb,
  NormalizedFlashcard,
  createInitialClassroomTeams,
} from './flashcardGames/flashcardGameUtils';
import magicBallCardArt from '../assets/images/flashcard_magic_ball_1798021015446.jpg';

export interface MagicBallHostDashboardProps {
  initialGame?: any;
  onSwitchToStudentJoin?: (pin?: string) => void;
  onExit: () => void;
}

type HostStage = 'SETUP' | 'SINGLE_DEVICE' | 'LOBBY' | 'LIVE';
type PlayMode = 'single' | 'multiplayer';

function generateRoomPin(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function magicCardsToNormalizedFlashcards(cards: MagicBallCard[]): NormalizedFlashcard[] {
  return cards.map((card, idx) => ({
    id: card.id || `mb_sd_${idx + 1}`,
    frontText: card.word,
    frontMedia: card.media || '',
    backText: card.clueText || '',
    backMedia: '',
    displayWord: card.word,
    clueText: card.clueText || '',
    displayMedia: card.media || '',
    speakText: card.speakText || card.word,
  }));
}

export const MagicBallHostDashboard: React.FC<MagicBallHostDashboardProps> = ({
  initialGame,
  onSwitchToStudentJoin,
  onExit,
}) => {
  const hasLoadedCustom = useMemo(() => hasCustomLoadedDeck(initialGame), [initialGame]);
  const loadedDeckCards = useMemo(
    () => (hasLoadedCustom ? adaptStudioGameToMagicBallCards(initialGame) : []),
    [hasLoadedCustom, initialGame]
  );

  const [hostStage, setHostStage] = useState<HostStage>('SETUP');
  const [playMode, setPlayMode] = useState<PlayMode>('multiplayer');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(() =>
    hasLoadedCustom ? 'loaded-deck' : MAGIC_BALL_TOPIC_PRESETS[0].id
  );
  const [cards, setCards] = useState<MagicBallCard[]>(() =>
    hasLoadedCustom ? loadedDeckCards : MAGIC_BALL_TOPIC_PRESETS[0].cards
  );
  const [deckTitle, setDeckTitle] = useState<string>(() =>
    hasLoadedCustom
      ? String(initialGame?.title || 'Custom Magic Ball')
      : MAGIC_BALL_TOPIC_PRESETS[0].title
  );

  const [singleTeamCount, setSingleTeamCount] = useState<number>(2);
  const [classroomTeams, setClassroomTeams] = useState<ClassroomTeam[]>(() =>
    createInitialClassroomTeams(2)
  );
  const [activeTeamIndex, setActiveTeamIndex] = useState<number>(0);
  const [autoRotateTurn, setAutoRotateTurn] = useState<boolean>(true);
  const [showPodiumModal, setShowPodiumModal] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [confettiPieces, setConfettiPieces] = useState<number>(0);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const [showCardEditor, setShowCardEditor] = useState<boolean>(false);
  const [newWord, setNewWord] = useState('');
  const [newMedia, setNewMedia] = useState('✨');
  const [newClue, setNewClue] = useState('');

  const [settings, setSettings] = useState<MagicBallSettings>({ ...DEFAULT_MAGIC_BALL_SETTINGS });
  const [roomCode, setRoomCode] = useState<string>('');
  const [roomState, setRoomState] = useState<MagicBallRoomPublicState | null>(null);
  const [isHosting, setIsHosting] = useState<boolean>(false);
  const [hostError, setHostError] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedPin, setCopiedPin] = useState<boolean>(false);
  const [showQrModal, setShowQrModal] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevCountdownRef = useRef<number>(0);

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

  const playSfx = useCallback(
    (type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick') => {
      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const now = ctx.currentTime;

        const playTone = (
          freq: number,
          duration: number,
          delay = 0,
          wave: OscillatorType = 'triangle',
          gainVal = 0.16
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, now + delay);
          gain.gain.setValueAtTime(0.001, now + delay);
          gain.gain.linearRampToValueAtTime(gainVal, now + delay + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + delay);
          osc.stop(now + delay + duration + 0.02);
        };

        if (type === 'tick') {
          playTone(620, 0.09, 0, 'sine', 0.14);
        } else if (type === 'deal' || type === 'flip') {
          playTone(460, 0.08, 0, 'triangle', 0.12);
          playTone(680, 0.1, 0.05, 'triangle', 0.12);
        } else if (type === 'shuffle') {
          playTone(420, 0.07, 0, 'sine', 0.1);
          playTone(540, 0.07, 0.06, 'sine', 0.1);
          playTone(660, 0.08, 0.12, 'sine', 0.1);
        } else if (type === 'match') {
          playTone(523.25, 0.14, 0, 'triangle', 0.16);
          playTone(659.25, 0.14, 0.09, 'triangle', 0.16);
          playTone(783.99, 0.24, 0.18, 'triangle', 0.18);
          playTone(1046.5, 0.34, 0.28, 'sine', 0.16);
        } else if (type === 'mismatch') {
          playTone(230, 0.16, 0, 'sawtooth', 0.1);
          playTone(175, 0.24, 0.12, 'sawtooth', 0.1);
        } else if (type === 'victory') {
          [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
            playTone(f, 0.28, idx * 0.09, 'triangle', 0.15);
          });
        }
      } catch {}
    },
    [soundEnabled]
  );

  const speakText = useCallback(
    (text: string, rate = 0.94) => {
      if (!soundEnabled || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = rate;
        window.speechSynthesis.speak(utter);
      } catch {}
    },
    [soundEnabled]
  );

  const triggerConfetti = useCallback((mode: 'match' | 'win') => {
    setConfettiPieces(mode === 'win' ? 280 : 120);
    window.setTimeout(() => setConfettiPieces(0), mode === 'win' ? 4200 : 2200);
  }, []);

  const handleSelectTopic = (topicId: string) => {
    if (topicId === 'loaded-deck' && hasLoadedCustom) {
      setSelectedTopicId('loaded-deck');
      setCards(loadedDeckCards);
      setDeckTitle(String(initialGame?.title || 'Custom Magic Ball'));
      return;
    }
    const preset = MAGIC_BALL_TOPIC_PRESETS.find((t) => t.id === topicId);
    if (!preset) return;
    setSelectedTopicId(preset.id);
    setCards(preset.cards);
    setDeckTitle(preset.title);
  };

  const handleChangeClassroomTeamCount = (count: number) => {
    const safe = Math.max(2, Math.min(6, count));
    setSingleTeamCount(safe);
    setClassroomTeams((prev) => {
      if (prev.length === safe) return prev;
      if (prev.length > safe) return prev.slice(0, safe);
      const next = [...prev];
      while (next.length < safe) {
        const idx = next.length;
        next.push({
          id: `team_${idx + 1}`,
          name: `Team ${idx + 1}`,
          score: 0,
          streak: 0,
          colorIdx: idx % 6,
        });
      }
      return next;
    });
    setActiveTeamIndex((idx) => Math.min(idx, safe - 1));
  };

  const handleStartSingleDevice = () => {
    setClassroomTeams(createInitialClassroomTeams(singleTeamCount));
    setActiveTeamIndex(0);
    setShowPodiumModal(false);
    setHostStage('SINGLE_DEVICE');
    playSfx('deal');
  };

  const syncFirestoreMarker = useCallback((code: string, active: boolean, title: string) => {
    if (!code) return;
    void safeFirestoreWrite(() =>
      setDoc(
        doc(db, 'ttt_rooms', `magic_ball_${code}`),
        {
          roomCode: code,
          gameType: 'magic-ball',
          title,
          active,
          updatedAt: Date.now(),
        },
        { merge: true }
      )
    );
  }, []);

  const sendControlAction = useCallback(
    async (action: string, payload?: Record<string, any>) => {
      if (!roomCode) return;
      try {
        const res = await fetch(`/api/magic-ball/room/${roomCode}/control`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.state) {
            setRoomState(data.state);
          }
        }
      } catch {}
    },
    [roomCode]
  );

  const handleHostMultiplayer = async () => {
    if (cards.length < 2) {
      setHostError('Add at least 2 cards before hosting Magic Ball!');
      return;
    }
    setHostError('');
    setIsHosting(true);
    const code = generateRoomPin();
    try {
      const res = await fetch(`/api/magic-ball/room/${code}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: deckTitle || 'Magic Ball',
          cards,
          settings,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || 'Could not start Magic Ball room');
      }
      const data = await res.json();
      setRoomCode(code);
      setRoomState(data.state);
      setHostStage('LOBBY');
      syncFirestoreMarker(code, true, deckTitle || 'Magic Ball');
      playSfx('deal');
    } catch (e: any) {
      setHostError(e?.message || 'Failed to create multiplayer room');
    } finally {
      setIsHosting(false);
    }
  };

  useEffect(() => {
    if (!roomCode || (hostStage !== 'LOBBY' && hostStage !== 'LIVE')) return;

    let cancelled = false;

    try {
      const bc = new BroadcastChannel(`magic_ball_net_${roomCode}`);
      bcRef.current = bc;
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'ping_host') {
          bc.postMessage({ type: 'pong_host', roomCode });
        }
      };
    } catch {}

    const connectWs = () => {
      if (cancelled || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/magic-ball?room=${encodeURIComponent(
        roomCode
      )}&role=host`;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg?.type === 'state' && msg.state) {
              setRoomState(msg.state);
            }
          } catch {}
        };
        ws.onclose = () => {
          if (!cancelled) {
            window.setTimeout(connectWs, 1800);
          }
        };
      } catch {}
    };
    connectWs();

    const pollInterval = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`/api/magic-ball/room/${roomCode}?role=host`);
        if (res.ok) {
          const data = await res.json();
          if (data?.state && !cancelled) {
            setRoomState(data.state);
          }
        }
      } catch {}
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(pollInterval);
      try {
        wsRef.current?.close();
      } catch {}
      wsRef.current = null;
      try {
        bcRef.current?.close();
      } catch {}
      bcRef.current = null;
    };
  }, [hostStage, roomCode]);

  useEffect(() => {
    if (!roomState) return;
    if (roomState.phase === 'LOBBY' && hostStage === 'LIVE') {
      setHostStage('LOBBY');
    } else if (roomState.phase !== 'LOBBY' && hostStage === 'LOBBY') {
      setHostStage('LIVE');
    }

    const prevPhase = prevPhaseRef.current;
    if (prevPhase !== roomState.phase) {
      if (roomState.phase === 'QUESTION') {
        playSfx('deal');
      } else if (roomState.phase === 'COUNTDOWN') {
        playSfx('tick');
      } else if (roomState.phase === 'REVEAL') {
        const hasWinner =
          roomState.roundTeamWinnerIds.length > 0 || roomState.roundWinnerIds.length > 0;
        playSfx(hasWinner ? 'match' : 'mismatch');
        if (hasWinner) {
          triggerConfetti('match');
        }
        if (roomState.revealedCard?.speakText || roomState.revealedCard?.word) {
          speakText(roomState.revealedCard.speakText || roomState.revealedCard.word);
        }
      } else if (roomState.phase === 'SCOREBOARD') {
        playSfx('flip');
      } else if (roomState.phase === 'CHAMPION') {
        playSfx('victory');
        triggerConfetti('win');
      }
      prevPhaseRef.current = roomState.phase;
    }

    if (
      roomState.phase === 'COUNTDOWN' &&
      roomState.countdownSecondsLeft !== prevCountdownRef.current
    ) {
      if (roomState.countdownSecondsLeft > 0) {
        playSfx('tick');
      }
      prevCountdownRef.current = roomState.countdownSecondsLeft;
    }
  }, [hostStage, playSfx, roomState, speakText, triggerConfetti]);

  useEffect(() => {
    if (hostStage !== 'LIVE' || !roomState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ' || e.key === 'Enter') {
        if (roomState.phase === 'QUESTION') {
          e.preventDefault();
          sendControlAction('show_ball');
        } else if (roomState.phase === 'SCOREBOARD') {
          e.preventDefault();
          sendControlAction('next_round');
        } else if (roomState.phase === 'REVEAL') {
          e.preventDefault();
          sendControlAction('show_scoreboard');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hostStage, roomState, sendControlAction]);

  const handleCloseMultiplayerAndBack = async () => {
    if (roomCode) {
      syncFirestoreMarker(roomCode, false, deckTitle || 'Magic Ball');
      await sendControlAction('close_room');
    }
    setRoomCode('');
    setRoomState(null);
    setHostStage('SETUP');
  };

  const joinUrl = useMemo(() => {
    if (typeof window === 'undefined' || !roomCode) return '';
    return `${window.location.origin}/?game=magic-ball&room=${roomCode}`;
  }, [roomCode]);

  const handleCopyJoinLink = () => {
    if (!joinUrl) return;
    navigator.clipboard?.writeText(joinUrl).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCopyPin = () => {
    if (!roomCode) return;
    navigator.clipboard?.writeText(roomCode).catch(() => {});
    setCopiedPin(true);
    window.setTimeout(() => setCopiedPin(false), 1800);
  };

  const normalizedSingleCards = useMemo(() => magicCardsToNormalizedFlashcards(cards), [cards]);

  // STAGE 1: SINGLE DEVICE MODE (EXACT FLASHCARD MAGIC BALL!)
  if (hostStage === 'SINGLE_DEVICE') {
    return (
      <div className="min-h-screen w-full flex flex-col bg-gradient-to-br from-[#070d20] via-[#0d193d] to-[#11153a] text-white overflow-x-hidden">
        {confettiPieces > 0 && (
          <Confetti
            width={viewport.width}
            height={viewport.height}
            numberOfPieces={confettiPieces}
            recycle={false}
            style={{ position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none' }}
          />
        )}

        <header className="w-full max-w-[1720px] mx-auto px-3 sm:px-6 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setHostStage('SETUP')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft size={15} />
              <span>Topics & Mode</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={magicBallCardArt}
                alt="Magic Ball"
                className="w-9 h-9 rounded-xl object-cover border-2 border-amber-300 shadow shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-lg font-black tracking-tight truncate">
                  Magic Ball · {deckTitle}
                </h1>
                <p className="text-[11px] font-bold text-sky-300 truncate">
                  Single Device Classroom Mode · {cards.length} Cards
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPlayMode('multiplayer');
                setHostStage('SETUP');
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:brightness-110 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer transition whitespace-nowrap"
            >
              <Smartphone size={14} />
              <span>Switch to Multiplayer</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer transition"
              title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            <FullscreenButton className="!px-2.5 !py-2 !rounded-xl !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white" />
          </div>
        </header>

        <ClassroomTeamBar
          teams={classroomTeams}
          activeTeamIndex={activeTeamIndex}
          autoRotateTurn={autoRotateTurn}
          onSelectTeam={(idx) => setActiveTeamIndex(idx)}
          onChangeTeamCount={handleChangeClassroomTeamCount}
          onRenameTeam={(idx, name) =>
            setClassroomTeams((prev) => prev.map((t, i) => (i === idx ? { ...t, name } : t)))
          }
          onAdjustScore={(idx, delta) =>
            setClassroomTeams((prev) =>
              prev.map((t, i) => (i === idx ? { ...t, score: Math.max(0, t.score + delta) } : t))
            )
          }
          onToggleAutoRotate={() => setAutoRotateTurn((prev) => !prev)}
          onResetScores={() =>
            setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
          }
          onShowPodium={() => setShowPodiumModal(true)}
        />

        <div className="flex-1 flex flex-col min-h-0">
          <MagicBallGame
            cards={normalizedSingleCards}
            cardSides={1}
            teams={classroomTeams}
            activeTeamIndex={activeTeamIndex}
            onSelectTeam={(idx) => setActiveTeamIndex(idx)}
            onAwardTeam={(teamIdx, points, _label, advanceTurn) => {
              setClassroomTeams((prev) =>
                prev.map((t, i) =>
                  i === teamIdx ? { ...t, score: t.score + points, streak: t.streak + 1 } : t
                )
              );
              if (advanceTurn && autoRotateTurn) {
                setActiveTeamIndex((prev) => (prev + 1) % Math.max(1, classroomTeams.length));
              }
            }}
            onNextTurn={() => {
              if (autoRotateTurn) {
                setActiveTeamIndex((prev) => (prev + 1) % Math.max(1, classroomTeams.length));
              }
            }}
            onResetTeamScores={() =>
              setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
            }
            onSpeakText={speakText}
            onPlaySfx={playSfx}
            onTriggerConfetti={triggerConfetti}
            onShowPodium={() => setShowPodiumModal(true)}
            onSwitchMode={() => {}}
            soundEnabled={soundEnabled}
            soundVolume={soundEnabled ? 75 : 0}
          />
        </div>

        {showPodiumModal && (
          <ClassroomPodiumModal
            teams={classroomTeams}
            topic={deckTitle}
            onClose={() => setShowPodiumModal(false)}
            onResetScores={() =>
              setClassroomTeams((prev) => prev.map((t) => ({ ...t, score: 0, streak: 0 })))
            }
          />
        )}
      </div>
    );
  }

  // STAGE 2: MULTIPLAYER LOBBY (QR + PIN + LIVE ROSTER)
  if (hostStage === 'LOBBY' && roomState) {
    const activeTeams = roomState.teams;
    const players = roomState.players;

    return (
      <div className="min-h-screen w-full flex flex-col bg-gradient-to-br from-[#070d20] via-[#0f1d45] to-[#17123c] text-white overflow-x-hidden">
        <header className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCloseMultiplayerAndBack}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft size={15} />
              <span>Setup</span>
            </button>
            <img
              src={magicBallCardArt}
              alt="Magic Ball"
              className="w-10 h-10 rounded-xl object-cover border-2 border-amber-300 shadow"
            />
            <div>
              <h1 className="text-base sm:text-xl font-black tracking-tight">
                Magic Ball · {roomState.title}
              </h1>
              <p className="text-xs font-bold text-sky-300">
                {roomState.settings.matchFormat === 'teams'
                  ? `${roomState.settings.teamCount} Teams · ${roomState.totalRounds} Rounds`
                  : `Solo Mode · ${roomState.totalRounds} Rounds`}{' '}
                · Host Clicks Show
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => sendControlAction('add_bot')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
            >
              <UserPlus size={14} />
              <span>+ Add Bot</span>
            </button>

            {onSwitchToStudentJoin && (
              <button
                type="button"
                onClick={() => onSwitchToStudentJoin(roomCode)}
                className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
              >
                <Smartphone size={14} />
                <span>Test Student View</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer transition"
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>

            <FullscreenButton className="!px-2.5 !py-2 !rounded-xl !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white" />
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1520px] mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-3xl bg-slate-900/85 border-2 border-sky-400/30 p-6 shadow-2xl flex flex-col items-center text-center gap-5">
            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-widest text-amber-300">
                Join on Student Devices
              </p>
              <p className="text-sm text-slate-300 font-semibold">
                Scan the QR code or enter the Game PIN
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyPin}
              title="Click to copy PIN"
              className="w-full py-4 px-6 rounded-2xl bg-slate-950/90 border-2 border-amber-400/60 hover:border-amber-300 transition cursor-pointer flex items-center justify-center gap-3 shadow-inner"
            >
              <span className="font-mono text-4xl sm:text-5xl font-black tracking-[0.22em] text-amber-300">
                {roomCode}
              </span>
              {copiedPin ? (
                <Check size={22} className="text-emerald-400 shrink-0" />
              ) : (
                <Copy size={20} className="text-slate-400 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="p-4 rounded-3xl bg-white shadow-xl border-4 border-sky-300 hover:scale-[1.02] transition cursor-pointer"
              title="Click to enlarge QR code"
            >
              <QRCodeSVG value={joinUrl || roomCode} size={210} level="M" />
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
              <button
                type="button"
                onClick={handleCopyJoinLink}
                className="flex-1 min-w-[150px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {copiedLink ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                <span>{copiedLink ? 'Join Link Copied!' : 'Copy Join Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <QrCode size={14} />
                <span>Big QR</span>
              </button>
            </div>

            <button
              type="button"
              disabled={players.length === 0}
              onClick={() => sendControlAction('start_game')}
              className={`w-full py-4 px-6 rounded-2xl font-black text-xl border-b-[6px] flex items-center justify-center gap-2.5 transition shadow-xl ${
                players.length > 0
                  ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-110 text-slate-950 border-emerald-800 cursor-pointer'
                  : 'bg-slate-800 text-slate-400 border-slate-950 cursor-not-allowed'
              }`}
            >
              <Play size={22} className="fill-current" />
              <span>
                {players.length > 0
                  ? `Start Magic Ball (${players.length} Ready)`
                  : 'Waiting for Players to Join...'}
              </span>
            </button>
          </section>

          <section className="lg:col-span-7 rounded-3xl bg-slate-900/80 border border-white/15 p-6 shadow-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2">
                  <Users size={22} className="text-amber-300" />
                  <span>
                    {roomState.settings.matchFormat === 'teams'
                      ? 'Teams Lobby'
                      : 'Players Joined'}{' '}
                    ({players.length})
                  </span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 font-semibold mt-0.5">
                  Host displays the Magic Ball · Student devices see the options · Host clicks Show!
                </p>
              </div>
              {players.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    sendControlAction('add_bot');
                    window.setTimeout(() => sendControlAction('add_bot'), 180);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer transition"
                >
                  Add 2 Demo Bots
                </button>
              )}
            </div>

            {roomState.settings.matchFormat === 'teams' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {activeTeams.map((team) => {
                  const members = players.filter((p) => p.teamId === team.id);
                  const teamCfg = MAGIC_BALL_TEAMS.find((t) => t.id === team.id);
                  return (
                    <div
                      key={team.id}
                      className="rounded-2xl bg-slate-950/75 border-2 p-4 space-y-3"
                      style={{ borderColor: `${team.color}70` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-9 h-9 rounded-xl bg-gradient-to-br ${
                              teamCfg?.bgClass || 'from-sky-500 to-blue-600'
                            } flex items-center justify-center text-lg shadow`}
                          >
                            {team.emoji}
                          </span>
                          <div>
                            <p className="font-black text-base leading-tight">{team.name}</p>
                            <p className="text-xs font-bold text-slate-400">
                              {members.length} {members.length === 1 ? 'player' : 'players'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {members.length === 0 ? (
                        <p className="text-xs font-semibold text-slate-500 italic py-2">
                          Waiting for teammates...
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {members.map((player) => (
                            <div
                              key={player.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-extrabold"
                            >
                              <span>{player.avatar}</span>
                              <span className="max-w-[110px] truncate">{player.name}</span>
                              {player.isBot && (
                                <span className="text-[10px] text-amber-300 font-black">BOT</span>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  sendControlAction('remove_player', { playerId: player.id })
                                }
                                title="Remove player"
                                className="ml-0.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5 min-h-[160px] content-start">
                {players.length === 0 ? (
                  <div className="w-full py-12 text-center text-slate-400 font-bold">
                    Players who scan the QR code or enter PIN{' '}
                    <span className="font-mono text-amber-300">{roomCode}</span> will appear here!
                  </div>
                ) : (
                  players.map((player) => (
                    <div
                      key={player.id}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-950/80 border border-white/15 font-extrabold text-sm shadow"
                    >
                      <span className="text-xl">{player.avatar}</span>
                      <span>{player.name}</span>
                      {player.isBot && (
                        <span className="text-[10px] text-amber-300 font-black">BOT</span>
                      )}
                      <button
                        type="button"
                        onClick={() => sendControlAction('remove_player', { playerId: player.id })}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </main>

        {showQrModal && (
          <div
            className="fixed inset-0 z-[150] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowQrModal(false)}
          >
            <div
              className="bg-white text-slate-950 rounded-3xl p-8 max-w-md w-full flex flex-col items-center gap-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-2xl font-black">Scan to Join Magic Ball</h3>
              <QRCodeSVG value={joinUrl || roomCode} size={300} level="M" />
              <div className="font-mono text-4xl font-black tracking-[0.22em] text-rose-600">
                {roomCode}
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white font-black cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // STAGE 3: MULTIPLAYER LIVE ARENA (HOST SHOWS MAGIC BALL + LIVE SCOREBOARD)
  if (hostStage === 'LIVE' && roomState) {
    const isTeams = roomState.settings.matchFormat === 'teams';
    const isOpened = roomState.phase === 'REVEAL';
    const isCountdown = roomState.phase === 'COUNTDOWN';
    const isQuestion = roomState.phase === 'QUESTION';
    const isScoreboard = roomState.phase === 'SCOREBOARD';
    const isChampion = roomState.phase === 'CHAMPION';

    const rankedUnits = isTeams
      ? [...roomState.teams].sort((a, b) => b.score - a.score)
      : [...roomState.players].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount);
    const maxScore = Math.max(1, rankedUnits[0]?.score || 1);

    return (
      <div className="min-h-screen w-full flex flex-col bg-gradient-to-br from-[#060b1c] via-[#0f1d45] to-[#1a113b] text-white overflow-x-hidden select-none">
        {confettiPieces > 0 && (
          <Confetti
            width={viewport.width}
            height={viewport.height}
            numberOfPieces={confettiPieces}
            recycle={isChampion}
            style={{ position: 'fixed', inset: 0, zIndex: 200, pointerEvents: 'none' }}
          />
        )}

        <style>{`
          @keyframes mbHostFloat {
            0%, 100% { transform: translate3d(0, 0px, 0); }
            50% { transform: translate3d(0, -12px, 0); }
          }
          @keyframes mbHostRock {
            0% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
            18% { transform: translate3d(-15px, -6px, 0) rotate(-18deg) scale(1.06); }
            46% { transform: translate3d(15px, -6px, 0) rotate(18deg) scale(1.07); }
            72% { transform: translate3d(-7px, -2px, 0) rotate(-8deg) scale(1.03); }
            100% { transform: translate3d(0, 0, 0) rotate(0deg) scale(1); }
          }
          @keyframes mbHostCardPop {
            0% { transform: translate3d(0, 74px, 0) scale(0.18) rotate(-10deg); opacity: 0; }
            56% { transform: translate3d(0, -16px, 0) scale(1.12) rotate(3deg); opacity: 1; }
            100% { transform: translate3d(0, 0, 0) scale(1) rotate(0deg); opacity: 1; }
          }
          @keyframes mbHostBurst {
            0% { transform: rotate(0deg) scale(0.84); opacity: 0.78; }
            50% { transform: rotate(180deg) scale(1.06); opacity: 1; }
            100% { transform: rotate(360deg) scale(0.84); opacity: 0.78; }
          }
        `}</style>

        <header className="w-full max-w-[1620px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm sm:text-base font-black tracking-widest px-3 py-1 rounded-xl bg-amber-400 text-slate-950 shadow">
              PIN {roomCode}
            </span>
            <span className="font-mono tabular-nums font-black text-amber-300 text-base sm:text-lg">
              Ball {Math.min(roomState.roundIndex + 1, roomState.totalRounds)} /{' '}
              {roomState.totalRounds}
            </span>
            <span className="text-white/30 hidden sm:inline">·</span>
            <span className="text-sm font-extrabold text-slate-200 hidden sm:inline truncate max-w-[220px]">
              {roomState.title}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isQuestion && roomState.hostSpeakText && (
              <button
                type="button"
                onClick={() => speakText(roomState.hostSpeakText!)}
                className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-sky-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition"
              >
                <Volume2 size={14} className="text-amber-300" />
                <span>Word Hint</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 cursor-pointer transition"
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button
              type="button"
              onClick={() => sendControlAction('back_to_lobby')}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-bold text-xs cursor-pointer transition"
            >
              Lobby
            </button>
            <button
              type="button"
              onClick={handleCloseMultiplayerAndBack}
              className="px-3 py-1.5 rounded-xl bg-rose-600/80 hover:bg-rose-500 font-bold text-xs cursor-pointer transition"
            >
              End
            </button>
            <FullscreenButton className="!px-2.5 !py-1.5 !rounded-xl !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white" />
          </div>
        </header>

        {(isQuestion || isCountdown || isOpened) && (
          <main className="flex-1 w-full max-w-[1520px] mx-auto px-4 sm:px-6 py-4 flex flex-col items-center justify-between gap-4">
            <div className="text-center space-y-1">
              <p className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300">
                {isOpened
                  ? 'Magic Ball Opened!'
                  : isCountdown
                  ? `Opening Magic Ball... ${Math.max(1, roomState.countdownSecondsLeft)}!`
                  : 'Options Sent to All Student Devices'}
              </p>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
                {isOpened
                  ? roomState.revealedCard?.word || 'Revealed!'
                  : 'What is inside the Magic Ball?'}
              </h2>
              {isQuestion && roomState.roundClueText && (
                <p className="text-sm sm:text-base font-bold text-sky-200/90 max-w-2xl mx-auto">
                  Hint: {roomState.roundClueText}
                </p>
              )}
            </div>

            <div className="relative flex flex-col items-center justify-center my-auto py-2">
              {isOpened && (
                <div
                  className="pointer-events-none absolute w-[360px] h-[360px] sm:w-[460px] sm:h-[460px] rounded-full"
                  style={{
                    background:
                      'conic-gradient(from 0deg, transparent 0deg 22deg, rgba(250,204,21,0.38) 22deg 45deg, transparent 45deg 68deg, rgba(56,189,248,0.3) 68deg 90deg, transparent 90deg 112deg, rgba(250,204,21,0.38) 112deg 135deg, transparent 135deg 158deg, rgba(56,189,248,0.3) 158deg 180deg, transparent 180deg 202deg, rgba(250,204,21,0.38) 202deg 225deg, transparent 225deg 248deg, rgba(56,189,248,0.3) 248deg 270deg, transparent 270deg 292deg, rgba(250,204,21,0.38) 292deg 315deg, transparent 315deg 338deg, rgba(56,189,248,0.3) 338deg 360deg)',
                    filter: 'blur(3px)',
                    animation: 'mbHostBurst 9s linear infinite',
                  }}
                />
              )}

              {isCountdown && (
                <div className="pointer-events-none absolute -top-12 z-40">
                  <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 border-4 border-white shadow-[0_0_40px_rgba(250,204,21,0.95)] flex items-center justify-center font-mono tabular-nums text-5xl sm:text-6xl font-black text-slate-950 animate-bounce">
                    {Math.max(1, roomState.countdownSecondsLeft)}
                  </div>
                </div>
              )}

              <div
                onClick={() => {
                  if (isQuestion) sendControlAction('show_ball');
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && isQuestion) {
                    e.preventDefault();
                    sendControlAction('show_ball');
                  }
                }}
                className="relative w-64 h-64 sm:w-80 sm:h-80 lg:w-[340px] lg:h-[340px] flex items-center justify-center cursor-pointer"
                style={{
                  animation: isCountdown
                    ? 'mbHostRock 0.85s ease-in-out infinite'
                    : isQuestion
                    ? 'mbHostFloat 3.1s ease-in-out infinite'
                    : undefined,
                }}
              >
                <div
                  className="absolute inset-0 rounded-full transition-all duration-500 ease-out"
                  style={{
                    clipPath: 'inset(50% 0 0 0)',
                    transform: isOpened
                      ? 'translate3d(0, 26%, 0) scale(0.94)'
                      : 'translate3d(0, 0, 0)',
                    background:
                      'radial-gradient(circle at 38% 66%, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)',
                    boxShadow:
                      'inset 0 -18px 28px rgba(15, 23, 42, 0.28), 0 18px 36px rgba(0, 0, 0, 0.5)',
                    border: '8px solid #0f172a',
                  }}
                >
                  <div className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-slate-900" />
                </div>

                <div
                  className="absolute inset-0 rounded-full transition-all duration-500 ease-out pointer-events-none"
                  style={{
                    clipPath: 'inset(0 0 49.5% 0)',
                    transformOrigin: '50% 50%',
                    transform: isOpened
                      ? 'translate3d(-12%, -54%, 0) rotate(-26deg) scale(0.9)'
                      : 'translate3d(0, 0, 0) rotate(0deg)',
                    background:
                      'radial-gradient(circle at 32% 24%, #ff6b6b 0%, #ef4444 42%, #b91c1c 86%, #7f1d1d 100%)',
                    border: '8px solid #0f172a',
                    boxShadow:
                      'inset 0 16px 26px rgba(255,255,255,0.34), inset 0 -10px 18px rgba(127,29,29,0.45)',
                  }}
                >
                  <div
                    className="absolute top-[11%] left-[15%] w-[34%] h-[18%] rounded-full"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.08) 100%)',
                      transform: 'rotate(-26deg)',
                    }}
                  />
                  <div className="absolute top-[25%] left-[11%] w-[9%] h-[8%] rounded-full bg-white/75" />
                </div>

                <div
                  className={`absolute inset-x-1 top-1/2 -translate-y-1/2 flex items-center justify-center transition-all duration-400 pointer-events-none ${
                    isOpened ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
                  }`}
                >
                  <div className="w-full h-6 sm:h-7 bg-slate-950 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.55)]" />
                  <div className="absolute w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-slate-950 flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
                    <div
                      className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full border-[3px] flex items-center justify-center transition-all duration-200 ${
                        isCountdown
                          ? 'bg-amber-300 border-white shadow-[0_0_32px_rgba(250,204,21,1)] scale-110'
                          : roomState.allUnitsAnswered
                          ? 'bg-emerald-300 border-white shadow-[0_0_28px_rgba(16,185,129,0.95)] animate-pulse'
                          : 'bg-gradient-to-b from-white via-slate-100 to-slate-200 border-slate-400 shadow-[0_0_18px_rgba(56,189,248,0.55)]'
                      }`}
                    >
                      <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 bg-white border-slate-300" />
                    </div>
                  </div>
                </div>

                {isOpened && roomState.revealedCard && (
                  <div
                    className="relative z-30 flex flex-col items-center justify-center"
                    style={{
                      animation: 'mbHostCardPop 0.54s cubic-bezier(0.22, 1, 0.36, 1) forwards',
                    }}
                  >
                    <div className="w-56 h-56 sm:w-72 sm:h-72 rounded-[2rem] bg-white border-[5px] border-amber-300 shadow-[0_0_52px_rgba(250,204,21,0.8),0_20px_42px_rgba(0,0,0,0.58)] p-4 flex flex-col items-center justify-center gap-2">
                      {roomState.revealedCard.media ? (
                        <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                          <FlashcardMediaThumb
                            media={roomState.revealedCard.media}
                            alt={roomState.revealedCard.word}
                            className="w-full h-full object-contain"
                            emojiStyle={{ fontSize: '6.5rem' }}
                          />
                        </div>
                      ) : (
                        <Sparkles size={48} className="text-amber-500" />
                      )}
                      <div className="w-full text-center pt-1.5 border-t border-slate-100">
                        <p className="text-xl sm:text-2xl font-black text-slate-900 leading-tight truncate">
                          {roomState.revealedCard.word}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div
                className={`mt-4 w-52 sm:w-64 h-6 rounded-full transition-all duration-300 ${
                  isOpened
                    ? 'bg-amber-400/35 shadow-[0_0_38px_rgba(250,204,21,0.75)] scale-110'
                    : roomState.allUnitsAnswered
                    ? 'bg-emerald-400/35 shadow-[0_0_34px_rgba(16,185,129,0.75)]'
                    : 'bg-sky-400/25 shadow-[0_0_28px_rgba(56,189,248,0.45)]'
                }`}
              />

              <div className="mt-5 flex flex-col items-center gap-2">
                {isQuestion && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendControlAction('show_ball')}
                      className={`px-9 sm:px-12 py-4 rounded-2xl font-black text-xl sm:text-2xl border-2 border-b-[6px] flex items-center gap-3 shadow-2xl cursor-pointer transition active:translate-y-0.5 ${
                        roomState.allUnitsAnswered
                          ? 'bg-gradient-to-b from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 border-white border-b-emerald-800 shadow-[0_0_40px_rgba(16,185,129,0.65)] animate-pulse'
                          : 'bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 border-yellow-100 border-b-orange-800 shadow-[0_12px_32px_rgba(251,191,36,0.45)]'
                      }`}
                    >
                      <Eye size={26} strokeWidth={2.8} />
                      <span>
                        {roomState.allUnitsAnswered
                          ? 'All Answered! Show Magic Ball'
                          : 'Show Magic Ball'}
                      </span>
                    </button>
                    <p className="text-xs sm:text-sm font-bold text-slate-300">
                      <span className="font-mono text-amber-300 font-black">
                        {roomState.answeredUnitsCount} / {roomState.totalActiveUnitsCount}
                      </span>{' '}
                      {isTeams ? 'teams' : 'players'} locked in · Click{' '}
                      <span className="text-white font-black">Show</span> anytime to open the ball
                    </p>
                  </>
                )}

                {isCountdown && (
                  <div className="px-6 py-3 rounded-2xl bg-amber-400/15 border border-amber-300/40 text-amber-200 font-black text-lg flex items-center gap-2">
                    <Sparkles size={18} className="animate-spin text-amber-300" />
                    <span>Opening Magic Ball...</span>
                  </div>
                )}

                {isOpened && (
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <div className="px-5 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-black text-base flex items-center gap-2">
                      <Star size={18} className="fill-amber-300 text-amber-300" />
                      <span>
                        {isTeams
                          ? roomState.roundTeamWinnerIds.length > 0
                            ? `${roomState.roundTeamWinnerIds.length} Winning ${
                                roomState.roundTeamWinnerIds.length === 1 ? 'Team' : 'Teams'
                              } Earned +1 PT!`
                            : 'No team caught it this round!'
                          : roomState.roundWinnerIds.length > 0
                          ? `${roomState.roundWinnerIds.length} ${
                              roomState.roundWinnerIds.length === 1 ? 'Player' : 'Players'
                            } Earned +1 PT!`
                          : 'No one caught it this round!'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => sendControlAction('show_scoreboard')}
                      className="px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm flex items-center gap-1.5 cursor-pointer transition shadow"
                    >
                      <span>Live Scoreboard</span>
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="w-full flex flex-wrap items-center justify-center gap-2.5 pb-1">
              {isTeams
                ? roomState.teams.map((team) => {
                    const won = isOpened && team.wonLastRound;
                    return (
                      <div
                        key={team.id}
                        className={`px-4 py-2.5 rounded-2xl border-2 flex items-center gap-3 transition-all ${
                          won
                            ? 'bg-emerald-500/25 border-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.5)] scale-105'
                            : team.isTeamReady && isQuestion
                            ? 'bg-sky-500/20 border-sky-300/80'
                            : 'bg-slate-900/80 border-white/15'
                        }`}
                      >
                        <span className="text-xl">{team.emoji}</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm">{team.name}</span>
                            <span className="font-mono font-black text-amber-300 text-sm">
                              {team.score} pt{team.score === 1 ? '' : 's'}
                            </span>
                          </div>
                          <p className="text-[11px] font-bold text-slate-300">
                            {won
                              ? 'WINNER! +1 PT'
                              : team.memberCount === 0
                              ? 'No players'
                              : team.isTeamReady
                              ? `Locked In (${team.answeredMemberCount}/${team.memberCount})`
                              : `Answering (${team.answeredMemberCount}/${team.memberCount})`}
                          </p>
                        </div>
                      </div>
                    );
                  })
                : roomState.players.slice(0, 12).map((player) => {
                    const won = isOpened && player.wonLastRound;
                    return (
                      <div
                        key={player.id}
                        className={`px-3.5 py-2 rounded-2xl border-2 flex items-center gap-2 transition-all ${
                          won
                            ? 'bg-emerald-500/25 border-emerald-300 scale-105'
                            : player.hasAnsweredCurrentRound && isQuestion
                            ? 'bg-sky-500/20 border-sky-300/80'
                            : 'bg-slate-900/80 border-white/15'
                        }`}
                      >
                        <span>{player.avatar}</span>
                        <span className="font-extrabold text-xs max-w-[90px] truncate">
                          {player.name}
                        </span>
                        <span className="font-mono font-black text-xs text-amber-300">
                          {player.score}
                        </span>
                        {won ? (
                          <span className="text-[10px] font-black text-emerald-300">+1</span>
                        ) : player.hasAnsweredCurrentRound && isQuestion ? (
                          <Check size={13} className="text-emerald-400" />
                        ) : null}
                      </div>
                    );
                  })}
            </div>
          </main>
        )}

        {isScoreboard && (
          <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 flex flex-col justify-center gap-6">
            <div className="text-center space-y-1.5">
              <p className="text-xs sm:text-sm font-black uppercase tracking-[0.2em] text-amber-300">
                Live Scoring · After Ball {roomState.roundIndex + 1} of {roomState.totalRounds}
              </p>
              <h2 className="text-3xl sm:text-5xl font-black tracking-tight flex items-center justify-center gap-3">
                <Trophy size={36} className="text-amber-300" />
                <span>Live Standings</span>
              </h2>
            </div>

            <div className="space-y-3">
              {rankedUnits.map((unit: any, idx: number) => {
                const pct = Math.max(8, Math.round((unit.score / maxScore) * 100));
                const wonRound = Boolean(unit.wonLastRound);
                return (
                  <div
                    key={unit.id}
                    className={`rounded-2xl p-4 border-2 transition-all ${
                      wonRound
                        ? 'bg-emerald-500/15 border-emerald-400/70 shadow-[0_0_24px_rgba(16,185,129,0.25)]'
                        : idx === 0 && unit.score > 0
                        ? 'bg-amber-400/10 border-amber-300/60'
                        : 'bg-slate-900/80 border-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-xl font-mono font-black text-base flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-950'
                              : idx === 2
                              ? 'bg-amber-700 text-white'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="text-2xl shrink-0">{unit.emoji || unit.avatar}</span>
                        <span className="font-black text-lg sm:text-xl truncate">{unit.name}</span>
                        {idx === 0 && unit.score > 0 && (
                          <Crown size={18} className="text-amber-300 shrink-0" />
                        )}
                        {wonRound && (
                          <span className="px-2.5 py-0.5 rounded-lg bg-emerald-400 text-slate-950 font-black text-xs shrink-0">
                            +1 PT
                          </span>
                        )}
                      </div>
                      <div className="font-mono tabular-nums font-black text-2xl sm:text-3xl text-amber-300 shrink-0">
                        {unit.score}{' '}
                        <span className="text-xs font-bold text-slate-400">
                          pt{unit.score === 1 ? '' : 's'}
                        </span>
                      </div>
                    </div>

                    <div className="h-3 w-full rounded-full bg-slate-950/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${pct}%`,
                          background:
                            unit.color ||
                            (idx === 0 ? '#fbbf24' : idx === 1 ? '#38bdf8' : '#a855f7'),
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {roomState.settings.autoAdvanceScoreboard && (
                <button
                  type="button"
                  onClick={() => sendControlAction('toggle_pause_auto')}
                  className="px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 font-black text-sm flex items-center gap-2 cursor-pointer transition"
                >
                  {roomState.autoPaused ? <Play size={16} /> : <Pause size={16} />}
                  <span>
                    {roomState.autoPaused
                      ? 'Resume Auto-Next'
                      : `Next Ball in ${roomState.scoreboardSecondsLeft}s`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => sendControlAction('next_round')}
                className="px-8 py-4 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 hover:brightness-105 text-slate-950 font-black text-lg border-2 border-yellow-100 border-b-[6px] border-b-orange-700 flex items-center gap-2.5 shadow-xl cursor-pointer transition"
              >
                <span>
                  {roomState.roundIndex + 1 >= roomState.totalRounds
                    ? 'Show Final Champions'
                    : 'Next Magic Ball'}
                </span>
                <ArrowRight size={20} strokeWidth={3} />
              </button>
            </div>
          </main>
        )}

        {isChampion && (
          <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 flex flex-col items-center justify-center gap-6 text-center">
            <div className="w-24 h-24 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-4 border-white shadow-[0_0_45px_rgba(250,204,21,0.85)] flex items-center justify-center">
              <Trophy size={48} className="text-slate-950" />
            </div>

            <div className="space-y-1">
              <p className="text-sm font-black uppercase tracking-[0.22em] text-amber-300">
                Magic Ball Champions!
              </p>
              <h2 className="text-4xl sm:text-5xl font-black tracking-tight">
                {rankedUnits[0]
                  ? `${'emoji' in rankedUnits[0] ? rankedUnits[0].emoji : rankedUnits[0].avatar || ''} ${
                      rankedUnits[0].name
                    } Wins!`
                  : 'Game Complete!'}
              </h2>
            </div>

            <div className="w-full max-w-2xl space-y-2.5 text-left">
              {rankedUnits.map((unit: any, idx: number) => (
                <div
                  key={unit.id}
                  className={`flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl border-2 ${
                    idx === 0
                      ? 'bg-amber-400/20 border-amber-300 shadow-lg'
                      : 'bg-slate-900/80 border-white/15'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-black text-lg text-amber-300 w-8">
                      #{idx + 1}
                    </span>
                    <span className="text-2xl">{unit.emoji || unit.avatar}</span>
                    <span className="font-black text-lg truncate">{unit.name}</span>
                  </div>
                  <span className="font-mono tabular-nums font-black text-2xl text-amber-300">
                    {unit.score} pts
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => sendControlAction('play_again')}
                className="px-7 py-4 rounded-2xl bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-110 text-slate-950 font-black text-lg border-b-[6px] border-emerald-800 flex items-center gap-2 shadow-xl cursor-pointer transition"
              >
                <RotateCcw size={20} />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => sendControlAction('back_to_lobby')}
                className="px-6 py-4 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 font-black text-base cursor-pointer transition"
              >
                Back to Lobby
              </button>
              <button
                type="button"
                onClick={handleCloseMultiplayerAndBack}
                className="px-6 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-white/15 font-bold text-base cursor-pointer transition"
              >
                Change Topic
              </button>
            </div>
          </main>
        )}
      </div>
    );
  }

  // STAGE 0: SETUP SCREEN (SINGLE DEVICE + MULTIPLAYER + 12+ TOPICS)
  return (
    <GameBackground>
      <div className="min-h-screen w-full flex flex-col items-center justify-start py-5 px-3 sm:px-6">
        <div className="w-full max-w-5xl flex items-center justify-between gap-3 mb-4">
          <button
            type="button"
            onClick={onExit}
            className="px-4 py-2 rounded-2xl bg-white/90 hover:bg-white text-[#1e3a8a] font-black text-sm shadow-md border-2 border-sky-200 flex items-center gap-1.5 cursor-pointer transition"
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            {onSwitchToStudentJoin && (
              <button
                type="button"
                onClick={() => onSwitchToStudentJoin('')}
                className="px-4 py-2 rounded-2xl bg-[#1e3a8a] hover:bg-[#172e6e] text-white font-black text-xs sm:text-sm shadow-md border-2 border-sky-300 flex items-center gap-1.5 cursor-pointer transition"
              >
                <Smartphone size={15} />
                <span>Join with PIN</span>
              </button>
            )}
            <FullscreenButton className="!px-3 !py-2 !rounded-2xl !bg-white/90 !text-[#1e3a8a] !border-2 !border-sky-200 !shadow-md" />
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 mb-5">
          <img
            src={magicBallCardArt}
            alt="Magic Ball"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-[3px] border-white shadow-xl -rotate-3"
          />
          <div className="text-center">
            <h1
              className="text-3xl sm:text-5xl font-black tracking-tight text-amber-300 uppercase"
              style={{
                WebkitTextStroke: '2px #172554',
                textShadow: '0 4px 0 #172554',
              }}
            >
              MAGIC BALL
            </h1>
            <p className="text-xs sm:text-sm font-black text-[#172554] bg-white/85 px-3 py-0.5 rounded-full inline-block mt-1 shadow-sm">
              Single Device Smart Board & Live Multiplayer Classroom Game
            </p>
          </div>
        </div>

        <div className="w-full max-w-5xl">
          <MainGamePanel>
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPlayMode('single')}
              className={`p-4 rounded-2xl border-2 text-left flex items-center gap-3.5 transition cursor-pointer ${
                playMode === 'single'
                  ? 'bg-[#172554] text-white border-[#172554] shadow-lg scale-[1.01]'
                  : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-sky-500'
              }`}
            >
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  playMode === 'single' ? 'bg-amber-400 text-slate-950' : 'bg-sky-100 text-sky-700'
                }`}
              >
                <Monitor size={24} />
              </div>
              <div className="min-w-0">
                <p className="font-black text-base sm:text-lg leading-tight">Single Device</p>
                <p
                  className={`text-xs font-bold mt-0.5 ${
                    playMode === 'single' ? 'text-sky-200' : 'text-slate-500'
                  }`}
                >
                  Classic Smart Board Magic Ball · Poké Ball + options + team scoreboard
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPlayMode('multiplayer')}
              className={`p-4 rounded-2xl border-2 text-left flex items-center gap-3.5 transition cursor-pointer ${
                playMode === 'multiplayer'
                  ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white border-rose-700 shadow-lg scale-[1.01]'
                  : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-rose-400'
              }`}
            >
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                  playMode === 'multiplayer'
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-rose-100 text-rose-600'
                }`}
              >
                <Smartphone size={24} />
              </div>
              <div className="min-w-0">
                <p className="font-black text-base sm:text-lg leading-tight">
                  Multiplayer (QR & PIN)
                </p>
                <p
                  className={`text-xs font-bold mt-0.5 ${
                    playMode === 'multiplayer' ? 'text-rose-100' : 'text-slate-500'
                  }`}
                >
                  Host shows Magic Ball · Devices see options · Host clicks Show for +1 pt!
                </p>
              </div>
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={18} className="text-rose-600" />
                <h2 className="text-sm sm:text-base font-black uppercase tracking-wide text-[#172554]">
                  Choose Topic ({MAGIC_BALL_TOPIC_PRESETS.length} Built-In Topics)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCardEditor(true)}
                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border-2 border-sky-300 text-[#1e3a8a] font-black text-xs flex items-center gap-1.5 cursor-pointer transition"
              >
                <Edit3 size={13} />
                <span>Edit Cards ({cards.length})</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {hasLoadedCustom && (
                <button
                  type="button"
                  onClick={() => handleSelectTopic('loaded-deck')}
                  className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-2.5 ${
                    selectedTopicId === 'loaded-deck'
                      ? 'bg-[#172554] text-white border-amber-400 shadow-md ring-2 ring-amber-300'
                      : 'bg-white/95 text-[#172554] border-sky-200 hover:border-sky-400'
                  }`}
                >
                  <span className="text-2xl shrink-0">📚</span>
                  <div className="min-w-0">
                    <p className="font-black text-xs sm:text-sm truncate">
                      {initialGame?.title || 'Loaded Deck'}
                    </p>
                    <p
                      className={`text-[11px] font-bold ${
                        selectedTopicId === 'loaded-deck' ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {loadedDeckCards.length} cards
                    </p>
                  </div>
                </button>
              )}

              {MAGIC_BALL_TOPIC_PRESETS.map((topic) => {
                const active = selectedTopicId === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSelectTopic(topic.id)}
                    className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer flex items-center gap-2.5 ${
                      active
                        ? 'bg-[#172554] text-white border-amber-400 shadow-md ring-2 ring-amber-300'
                        : 'bg-white/95 text-[#172554] border-sky-200 hover:border-sky-400'
                    }`}
                  >
                    <span className="text-2xl shrink-0">{topic.emoji}</span>
                    <div className="min-w-0">
                      <p className="font-black text-xs sm:text-sm truncate">{topic.title}</p>
                      <p
                        className={`text-[11px] font-bold ${
                          active ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        {topic.cards.length} cards
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {playMode === 'single' ? (
            <div className="rounded-2xl bg-white/80 border-2 border-sky-200 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-black text-sm text-[#172554] uppercase">Classroom Teams</p>
                <p className="text-xs font-bold text-slate-600">
                  Take turns picking words to open the Poké Ball on the Smart Board
                </p>
              </div>
              <div className="flex items-center gap-2">
                {[2, 3, 4, 5, 6].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setSingleTeamCount(cnt)}
                    className={`w-11 h-11 rounded-xl font-black text-base border-2 transition cursor-pointer ${
                      singleTeamCount === cnt
                        ? 'bg-[#172554] text-amber-300 border-[#172554] shadow'
                        : 'bg-white text-[#1e3a8a] border-sky-300 hover:border-sky-500'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 rounded-2xl bg-white/80 border-2 border-sky-200 p-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase text-[#172554]">
                  Match Format
                </label>
                <div className="flex items-center gap-2">
                  {(['teams', 'solo'] as MagicBallFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, matchFormat: fmt }))}
                      className={`flex-1 py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm border-2 cursor-pointer transition ${
                        settings.matchFormat === fmt
                          ? 'bg-[#172554] text-white border-[#172554]'
                          : 'bg-white text-[#1e3a8a] border-sky-300'
                      }`}
                    >
                      {fmt === 'teams' ? 'Teams (+1 pt/team)' : 'Solo (+1 pt/player)'}
                    </button>
                  ))}
                </div>
                {settings.matchFormat === 'teams' && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-xs font-bold text-slate-600 mr-1">Teams:</span>
                    {[2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setSettings((s) => ({ ...s, teamCount: n }))}
                        className={`w-8 h-8 rounded-lg font-black text-xs border-2 cursor-pointer ${
                          settings.teamCount === n
                            ? 'bg-rose-600 text-white border-rose-700'
                            : 'bg-white text-[#1e3a8a] border-sky-200'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase text-[#172554]">
                  Rounds & Card Order
                </label>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15, 0].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, maxRounds: r }))}
                      className={`flex-1 py-2 rounded-xl font-black text-xs border-2 cursor-pointer ${
                        settings.maxRounds === r
                          ? 'bg-[#172554] text-amber-300 border-[#172554]'
                          : 'bg-white text-[#1e3a8a] border-sky-300'
                      }`}
                    >
                      {r === 0 ? `All (${cards.length})` : `${r} Balls`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {(['random', 'ordered'] as MagicBallOrder[]).map((ord) => (
                    <button
                      key={ord}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, questionOrder: ord }))}
                      className={`flex-1 py-1.5 rounded-lg font-bold text-xs border cursor-pointer flex items-center justify-center gap-1 ${
                        settings.questionOrder === ord
                          ? 'bg-sky-600 text-white border-sky-700'
                          : 'bg-white text-slate-600 border-sky-200'
                      }`}
                    >
                      <Shuffle size={12} />
                      <span>{ord === 'random' ? 'Shuffle' : 'Ordered'}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase text-[#172554]">
                  Ball Reveal Trigger
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, autoRevealWhenAllAnswered: false }))}
                    className={`flex-1 py-2 px-2.5 rounded-xl font-black text-xs border-2 cursor-pointer ${
                      !settings.autoRevealWhenAllAnswered
                        ? 'bg-[#172554] text-amber-300 border-[#172554]'
                        : 'bg-white text-[#1e3a8a] border-sky-300'
                    }`}
                  >
                    Host Clicks Show
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettings((s) => ({ ...s, autoRevealWhenAllAnswered: true }))}
                    className={`flex-1 py-2 px-2.5 rounded-xl font-black text-xs border-2 cursor-pointer ${
                      settings.autoRevealWhenAllAnswered
                        ? 'bg-[#172554] text-amber-300 border-[#172554]'
                        : 'bg-white text-[#1e3a8a] border-sky-300'
                    }`}
                  >
                    Auto When All Answer
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black uppercase text-[#172554]">
                  Device Options & Live Scoreboard
                </label>
                <div className="flex items-center gap-2">
                  {([4, 6] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setSettings((s) => ({ ...s, optionCount: cnt }))}
                      className={`px-3 py-2 rounded-xl font-black text-xs border-2 cursor-pointer ${
                        settings.optionCount === cnt
                          ? 'bg-[#172554] text-white border-[#172554]'
                          : 'bg-white text-[#1e3a8a] border-sky-300'
                      }`}
                    >
                      {cnt} Choices
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        autoAdvanceScoreboard: !s.autoAdvanceScoreboard,
                      }))
                    }
                    className={`flex-1 py-2 px-2.5 rounded-xl font-black text-xs border-2 cursor-pointer ${
                      settings.autoAdvanceScoreboard
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-white text-[#1e3a8a] border-sky-300'
                    }`}
                  >
                    {settings.autoAdvanceScoreboard ? 'Auto Next (5s)' : 'Manual Next'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {hostError && (
            <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-800 text-sm font-bold text-center">
              {hostError}
            </div>
          )}

          <div className="flex justify-center pt-1">
            {playMode === 'single' ? (
              <BaamboozleBlueButton
                onClick={handleStartSingleDevice}
                className="!px-10 !py-4 !text-xl"
              >
                <Play size={22} className="fill-current" />
                <span>Play Single Device · {deckTitle}</span>
              </BaamboozleBlueButton>
            ) : (
              <BaamboozleBlueButton
                onClick={() => {
                  if (!isHosting) void handleHostMultiplayer();
                }}
                className={`!px-10 !py-4 !text-xl ${isHosting ? 'opacity-60 pointer-events-none' : ''}`}
              >
                <ArrowRight size={22} />
                <span>{isHosting ? 'Creating Room...' : `Host Now · ${deckTitle}`}</span>
              </BaamboozleBlueButton>
            )}
          </div>
            </div>
          </MainGamePanel>
        </div>
      </div>

      {showCardEditor && (
        <div
          className="fixed inset-0 z-[150] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowCardEditor(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] bg-white text-slate-900 rounded-3xl shadow-2xl border-2 border-sky-300 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#172554] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-black">
                  Edit Magic Ball Deck ({cards.length} Cards)
                </h3>
                <p className="text-xs font-bold text-sky-300">{deckTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCardEditor(false)}
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-sky-50 border-b border-sky-200 flex flex-wrap gap-2 items-center">
              <input
                type="text"
                placeholder="Word (e.g. Snowman)"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                className="flex-1 min-w-[140px] px-3 py-2 rounded-xl border-2 border-sky-200 font-bold text-sm"
              />
              <input
                type="text"
                placeholder="Emoji or Image URL"
                value={newMedia}
                onChange={(e) => setNewMedia(e.target.value)}
                className="w-36 px-3 py-2 rounded-xl border-2 border-sky-200 font-bold text-sm"
              />
              <input
                type="text"
                placeholder="Optional clue"
                value={newClue}
                onChange={(e) => setNewClue(e.target.value)}
                className="flex-1 min-w-[150px] px-3 py-2 rounded-xl border-2 border-sky-200 font-bold text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const word = newWord.trim();
                  if (!word) return;
                  setCards((prev) => [
                    ...prev,
                    {
                      id: `custom_${Date.now()}`,
                      word,
                      media: newMedia.trim() || '✨',
                      clueText: newClue.trim(),
                      speakText: word,
                    },
                  ]);
                  setNewWord('');
                  setNewClue('');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center gap-1 cursor-pointer"
              >
                <Plus size={16} />
                <span>Add</span>
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cards.map((card, idx) => (
                <div
                  key={`${card.id}_${idx}`}
                  className="p-3 rounded-2xl border border-slate-200 bg-slate-50 flex items-center gap-3"
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                    <FlashcardMediaThumb
                      media={card.media}
                      alt={card.word}
                      className="w-full h-full object-contain p-1"
                      emojiStyle={{ fontSize: '1.75rem' }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-sm truncate">{card.word}</p>
                    {card.clueText && (
                      <p className="text-xs font-semibold text-slate-500 truncate">
                        {card.clueText}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={cards.length <= 2}
                    onClick={() => setCards((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowCardEditor(false)}
                className="px-6 py-2.5 rounded-xl bg-[#172554] text-white font-black text-sm cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </GameBackground>
  );
};

export default MagicBallHostDashboard;
