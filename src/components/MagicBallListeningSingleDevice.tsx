import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Headphones,
  Play,
  SkipForward,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  MagicBallCard,
  MagicBallListeningResult,
  scoreDictationWords,
} from '../utils/magicBallTypes';
import {
  ClassroomTeam,
  ClassroomTeamBar,
} from './flashcardGames/flashcardGameUtils';
import { FullscreenButton } from './FullscreenButton';
import listenUpCardImg from '../assets/images/cards/listen-up-card.jpg';

export interface MagicBallListeningSingleDeviceProps {
  brandName?: string;
  cards: MagicBallCard[];
  deckTitle: string;
  teams: ClassroomTeam[];
  activeTeamIndex: number;
  autoRotateTurn: boolean;
  onSelectActiveTeam: (idx: number) => void;
  onAdjustTeamScore: (idx: number, delta: number) => void;
  onRenameTeam: (idx: number, name: string) => void;
  onChangeTeamCount: (count: number) => void;
  onToggleAutoRotate: () => void;
  onResetScores: () => void;
  onOpenPodium: () => void;
  onAdvanceTurn: () => void;
  onBackToSetup: () => void;
  onPlaySfx: (
    type: 'flip' | 'deal' | 'shuffle' | 'match' | 'mismatch' | 'victory' | 'tick'
  ) => void;
}

function formatSec(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const MagicBallListeningSingleDevice: React.FC<
  MagicBallListeningSingleDeviceProps
> = ({
  brandName = 'ListenUp!',
  cards,
  deckTitle,
  teams,
  activeTeamIndex,
  autoRotateTurn,
  onSelectActiveTeam,
  onAdjustTeamScore,
  onRenameTeam,
  onChangeTeamCount,
  onToggleAutoRotate,
  onResetScores,
  onOpenPodium,
  onAdvanceTurn,
  onBackToSetup,
  onPlaySfx,
}) => {
  const [index, setIndex] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [result, setResult] = useState<MagicBallListeningResult | null>(null);
  const [speed, setSpeed] = useState<0.75 | 1 | 1.25>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  const stopTimerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const currentCard = cards[index] || cards[0];
  const transcript = String(currentCard?.audioTranscript || currentCard?.word || '').trim();
  const maxDurationSec = Math.max(2.5, Number(currentCard?.audioDurationSec) || 4.5);

  const stopAudio = useCallback(() => {
    if (stopTimerRef.current) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  const playClip = useCallback(
    (overrideSpeed?: 0.75 | 1 | 1.25) => {
      if (!transcript || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      const activeSpeed = overrideSpeed ?? speed;
      stopAudio();

      try {
        const utter = new SpeechSynthesisUtterance(transcript);
        const voices = window.speechSynthesis.getVoices() || [];
        const ukVoice =
          voices.find((v) => /^en[-_]GB/i.test(v.lang)) ||
          voices.find((v) => /British|UK|Daniel|Kate|Serena|Oliver|Google UK/i.test(v.name)) ||
          voices.find((v) => /^en/i.test(v.lang));
        if (ukVoice) utter.voice = ukVoice;
        utter.lang = ukVoice?.lang || 'en-GB';
        utter.rate = Math.max(0.75, Math.min(1.25, activeSpeed * 0.96));

        const startedAt = Date.now();
        const fallbackMs = Math.max(12000, Math.round((maxDurationSec / activeSpeed) * 2500));
        setIsPlaying(true);
        setElapsedSec(0);

        tickRef.current = window.setInterval(() => {
          const secs = (Date.now() - startedAt) / 1000;
          setElapsedSec(Math.min(maxDurationSec, secs));
        }, 80);

        utter.onend = () => {
          setElapsedSec(maxDurationSec);
          stopAudio();
        };
        utter.onerror = () => {
          stopAudio();
        };

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {}
        window.speechSynthesis.speak(utter);

        // Generous fallback cleanup only in case the browser never fires onend
        stopTimerRef.current = window.setTimeout(() => {
          setElapsedSec(maxDurationSec);
          stopAudio();
        }, fallbackMs);
      } catch {
        stopAudio();
      }
    },
    [maxDurationSec, speed, stopAudio, transcript]
  );

  const goToIndex = (nextIdx: number) => {
    stopAudio();
    const clamped = ((nextIdx % cards.length) + cards.length) % cards.length;
    setIndex(clamped);
    setTypedText('');
    setResult(null);
    setElapsedSec(0);
    window.setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleCheck = () => {
    if (result) {
      goToIndex(index + 1);
      if (autoRotateTurn) onAdvanceTurn();
      return;
    }
    const graded = scoreDictationWords(typedText, transcript);
    setResult(graded);
    if (graded.correctWordsCount > 0) {
      onAdjustTeamScore(activeTeamIndex, graded.correctWordsCount);
      onPlaySfx('match');
    } else {
      onPlaySfx('mismatch');
    }
  };

  const handleSkip = () => {
    onPlaySfx('flip');
    goToIndex(index + 1);
    if (autoRotateTurn) onAdvanceTurn();
  };

  const progressPct = Math.min(100, Math.max(0, (elapsedSec / maxDurationSec) * 100));
  const activeTeam = teams[activeTeamIndex];

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-br from-[#070d20] via-[#0e1938] to-[#17123b] text-white overflow-x-hidden">
      <header className="w-full max-w-[1620px] mx-auto px-3 sm:px-6 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onBackToSetup();
            }}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition"
          >
            <ArrowLeft size={15} />
            <span>Topics &amp; Mode</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={listenUpCardImg}
              alt={brandName}
              className="w-9 h-9 rounded-xl object-cover border-2 border-amber-300 shadow shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-black tracking-tight truncate">
                {brandName} · {deckTitle}
              </h1>
              <p className="text-[11px] font-bold text-sky-300 truncate">
                Cambridge IELTS Listening · +1 pt per correct word · Continuous
              </p>
            </div>
          </div>
        </div>
        <FullscreenButton className="!px-2.5 !py-2 !rounded-xl !bg-white/10 hover:!bg-white/20 !border !border-white/15 !text-white" />
      </header>

      <ClassroomTeamBar
        teams={teams}
        activeTeamIndex={activeTeamIndex}
        autoRotateTurn={autoRotateTurn}
        onSelectTeam={onSelectActiveTeam}
        onChangeTeamCount={onChangeTeamCount}
        onRenameTeam={onRenameTeam}
        onAdjustScore={onAdjustTeamScore}
        onToggleAutoRotate={onToggleAutoRotate}
        onResetScores={onResetScores}
        onShowPodium={onOpenPodium}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-6 flex flex-col justify-center">
        <div className="rounded-3xl bg-[#1f242d] border-2 border-slate-700/80 shadow-2xl p-5 sm:p-7 space-y-5">
          {/* Top navigation row matching dictation style */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => goToIndex(index - 1)}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer transition"
                title="Previous clip"
              >
                <ArrowLeft size={18} />
              </button>
              <span className="font-mono font-bold text-base text-slate-200">
                {index + 1} / {cards.length}
              </span>
              <button
                type="button"
                onClick={() => goToIndex(index + 1)}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer transition"
                title="Next clip"
              >
                <ArrowRight size={18} />
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs font-black">
              {currentCard?.ieltsSection && (
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200">
                  {currentCard.ieltsSection}
                </span>
              )}
              {currentCard?.ieltsTopic && (
                <span className="px-2.5 py-1 rounded-lg bg-white/10 text-slate-300">
                  {currentCard.ieltsTopic}
                </span>
              )}
              {activeTeam && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 border border-amber-300/40 text-amber-200">
                  {activeTeam.name}&apos;s Turn
                </span>
              )}
            </div>
          </div>

          {/* Audio Play + Progress Bar + Speed Selector */}
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => (isPlaying ? stopAudio() : playClip())}
              className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center shrink-0 cursor-pointer transition ${
                isPlaying
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-[#171b22] border-sky-500 text-sky-400 hover:bg-sky-500/15'
              }`}
              title={isPlaying ? 'Stop audio' : 'Play audio clip'}
            >
              {isPlaying ? (
                <Square size={18} className="fill-current" />
              ) : (
                <Play size={20} className="fill-current ml-0.5" />
              )}
            </button>

            <div className="flex-1 flex items-center gap-3">
              <span className="font-mono text-xs sm:text-sm font-semibold text-slate-300 shrink-0 tabular-nums">
                {formatSec(elapsedSec)} / {formatSec(maxDurationSec)}
              </span>
              <div className="relative flex-1 h-1.5 rounded-full bg-slate-600/80 overflow-visible">
                <div
                  className="h-full rounded-full bg-slate-200 transition-all duration-75"
                  style={{ width: `${progressPct}%` }}
                />
                <div
                  className="w-3.5 h-3.5 rounded-full bg-slate-100 shadow absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
                  style={{ left: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowSpeedMenu((prev) => !prev)}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 font-mono font-bold text-xs sm:text-sm text-slate-200 cursor-pointer"
              >
                {speed}x ▾
              </button>
              {showSpeedMenu && (
                <div className="absolute right-0 mt-1 rounded-xl bg-slate-900 border border-slate-600 shadow-xl py-1 z-20 min-w-[78px]">
                  {([0.75, 1, 1.25] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSpeed(s);
                        setShowSpeedMenu(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left font-mono text-xs font-bold hover:bg-sky-500/20 cursor-pointer ${
                        speed === s ? 'text-sky-300' : 'text-slate-200'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Dictation Textarea */}
          <div className="space-y-2">
            <textarea
              ref={textareaRef}
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleCheck();
                }
              }}
              disabled={Boolean(result)}
              placeholder="Type what you hear..."
              rows={3}
              className="w-full rounded-xl bg-[#181c24] border-2 border-sky-500/80 focus:border-sky-400 px-4 py-3 text-lg sm:text-xl font-semibold text-white placeholder-slate-400 outline-none resize-none transition disabled:opacity-80"
            />
            <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
              <span>
                {typedText.trim()
                  ? `${typedText.trim().split(/\s+/).length} words typed`
                  : 'Click Play to listen, then type every word you hear'}
              </span>
              <button
                type="button"
                onClick={() => playClip()}
                className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                <Volume2 size={13} />
                <span>Replay Clip</span>
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCheck}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm sm:text-base shadow-lg cursor-pointer transition flex items-center gap-2"
            >
              {result ? <ArrowRight size={17} /> : <Check size={17} strokeWidth={3} />}
              <span>{result ? 'Next Sentence' : 'Check'}</span>
            </button>
            {!result && (
              <button
                type="button"
                onClick={handleSkip}
                className="px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 border border-slate-500/60 text-slate-200 font-bold text-sm sm:text-base cursor-pointer transition flex items-center gap-1.5"
              >
                <SkipForward size={15} />
                <span>Skip</span>
              </button>
            )}
          </div>

          {/* Word-by-word Check Result */}
          {result && (
            <div
              className={`rounded-2xl border-2 p-4 space-y-3 ${
                result.allCorrect
                  ? 'bg-emerald-950/60 border-emerald-400/70'
                  : result.correctWordsCount > 0
                  ? 'bg-sky-950/60 border-sky-400/60'
                  : 'bg-rose-950/60 border-rose-400/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-base">
                  {result.allCorrect ? (
                    <Check size={20} className="text-emerald-400" />
                  ) : (
                    <X size={20} className="text-rose-400" />
                  )}
                  <span
                    className={
                      result.allCorrect
                        ? 'text-emerald-300'
                        : result.correctWordsCount > 0
                        ? 'text-sky-200'
                        : 'text-rose-300'
                    }
                  >
                    {result.allCorrect
                      ? 'Perfect! Every word is correct!'
                      : `${result.correctWordsCount} / ${result.totalWordsCount} words correct`}
                  </span>
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs">
                  +{result.correctWordsCount} {result.correctWordsCount === 1 ? 'pt' : 'pts'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {result.words.map((w, wIdx) => (
                  <span
                    key={`${w.expected}_${wIdx}`}
                    className={`px-2.5 py-1 rounded-lg font-bold text-sm border ${
                      w.correct
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400/60 text-rose-200 line-through decoration-rose-400/80'
                    }`}
                  >
                    {w.expected}
                  </span>
                ))}
              </div>

              <p className="text-xs font-bold text-slate-300 pt-1 border-t border-white/10">
                Full Sentence: <span className="text-white">{transcript}</span>
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default MagicBallListeningSingleDevice;
