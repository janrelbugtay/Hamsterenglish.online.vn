import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  Dices,
  FastForward,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { DojoClass, getSavedClasses } from '../views/ClassRecord';
import {
  TournamentAdvancementEvent,
  TournamentBracketState,
  TournamentMatch,
  findMatchById,
  getFighterDisplayName,
} from '../utils/sumoTournament';
import { SumoCharacter, SumoCharacterType } from './SumoStadiumEnvironment';
import { FullscreenButton } from './FullscreenButton';
import { announceTekkenVoice, playFightingSFX } from '../utils/fightingAudio';

/* ==========================================================================
 * 1. TOURNAMENT CLASS PICKER MODAL (Matches Name Picker's Class Integration)
 * ========================================================================== */

interface TournamentClassPickerModalProps {
  isOpen: boolean;
  userId?: string | null;
  onClose: () => void;
  onConfirmRoster: (studentNames: string[], className: string) => void;
  onGoToClassRecord?: () => void;
}

export const TournamentClassPickerModal: React.FC<TournamentClassPickerModalProps> = ({
  isOpen,
  userId,
  onClose,
  onConfirmRoster,
  onGoToClassRecord,
}) => {
  const [savedClasses, setSavedClasses] = useState<DojoClass[]>([]);
  const [tab, setTab] = useState<'classes' | 'manual'>('classes');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [studentSearch, setStudentSearch] = useState('');
  const [manualClassName, setManualClassName] = useState('Class Tournament');
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const list = getSavedClasses(userId);
    setSavedClasses(list);
    setStudentSearch('');

    if (list.length > 0) {
      setTab('classes');
      const firstValid = list.find((c) => (c.students || []).length >= 2) || list[0];
      setSelectedClassId(firstValid.id);
      setSelectedStudentIds(new Set((firstValid.students || []).map((s) => s.id)));
    } else {
      setTab('manual');
      setSelectedClassId('');
      setSelectedStudentIds(new Set());
    }
  }, [isOpen, userId]);

  const activeClass = useMemo(
    () => savedClasses.find((c) => c.id === selectedClassId) || null,
    [savedClasses, selectedClassId]
  );

  const handleSelectClass = (cls: DojoClass) => {
    setSelectedClassId(cls.id);
    setSelectedStudentIds(new Set((cls.students || []).map((s) => s.id)));
    setStudentSearch('');
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredStudents = useMemo(() => {
    const list = activeClass?.students || [];
    const q = studentSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) => s.name.toLowerCase().includes(q));
  }, [activeClass, studentSearch]);

  const manualNames = useMemo(() => {
    return manualText
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 64);
  }, [manualText]);

  const selectedNames = useMemo(() => {
    if (tab === 'manual') return manualNames;
    if (!activeClass) return [];
    return (activeClass.students || [])
      .filter((s) => selectedStudentIds.has(s.id))
      .map((s) => s.name.trim())
      .filter(Boolean)
      .slice(0, 64);
  }, [tab, manualNames, activeClass, selectedStudentIds]);

  const canStart = selectedNames.length >= 2;

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] bg-white rounded-3xl shadow-[0_28px_80px_rgba(15,23,42,0.55)] border-4 border-sky-200 flex flex-col overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0c2d57] via-[#1e3a8a] to-[#1d4ed8] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-white shadow-md flex items-center justify-center text-slate-950 shrink-0">
              <Trophy className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-wide leading-tight truncate">
                Tournament Mode — Choose Class
              </h2>
              <p className="text-xs sm:text-sm text-sky-200 font-semibold truncate">
                Everyone pairs equally in Round 1 (at most 1 lucky bye if odd)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close class picker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Source Tabs */}
        <div className="px-5 sm:px-6 pt-3.5 pb-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-200/80 p-1 gap-1">
            <button
              onClick={() => setTab('classes')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                tab === 'classes'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Choose from Classes ({savedClasses.length})</span>
            </button>
            <button
              onClick={() => setTab('manual')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                tab === 'manual'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Custom List</span>
            </button>
          </div>

          <div className="text-xs sm:text-sm font-black text-indigo-700 tabular-nums whitespace-nowrap">
            {selectedNames.length} {selectedNames.length === 1 ? 'player' : 'players'} ready
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6">
          {tab === 'classes' ? (
            savedClasses.length === 0 ? (
              <div className="text-center py-10 px-4">
                <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                  <Users className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-1">No Saved Classes Yet</h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto mb-5">
                  Create classes in Class Rewards to load student rosters in one click, or switch to
                  Custom List to type player names right now.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={() => setTab('manual')}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm transition-colors cursor-pointer"
                  >
                    Enter Names Manually
                  </button>
                  {onGoToClassRecord && (
                    <button
                      onClick={() => {
                        onClose();
                        onGoToClassRecord();
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm transition-colors cursor-pointer"
                    >
                      Open Class Rewards
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4 sm:gap-5">
                {/* Left Column: Saved Classes List */}
                <div className="flex flex-col gap-2">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 px-1">
                    Your Classes
                  </div>
                  <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1">
                    {savedClasses.map((cls) => {
                      const isSelected = cls.id === selectedClassId;
                      const count = (cls.students || []).length;
                      return (
                        <button
                          key={cls.id}
                          onClick={() => handleSelectClass(cls)}
                          className={`w-full text-left p-3 rounded-2xl border-2 transition-all cursor-pointer flex items-center gap-3 ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50/90 shadow-sm'
                              : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40'
                          }`}
                        >
                          <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-xl shrink-0">
                            {cls.icon || '🏫'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-black text-slate-900 text-sm truncate">
                              {cls.name}
                            </div>
                            <div className="text-xs font-bold text-slate-500 truncate">
                              {cls.grade ? `${cls.grade} · ` : ''}
                              {count} {count === 1 ? 'student' : 'students'}
                            </div>
                          </div>
                          {isSelected && (
                            <div className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Student Selection Checklist */}
                <div className="flex flex-col min-w-0 bg-slate-50 rounded-2xl border border-slate-200 p-3.5">
                  {activeClass ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <div className="font-black text-slate-900 text-base flex items-center gap-2">
                            <span>{activeClass.icon || '🏫'}</span>
                            <span>{activeClass.name}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-500">
                            Uncheck any absent students before building the bracket
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              setSelectedStudentIds(
                                new Set((activeClass.students || []).map((s) => s.id))
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                          >
                            All
                          </button>
                          <button
                            onClick={() => setSelectedStudentIds(new Set())}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                          >
                            None
                          </button>
                        </div>
                      </div>

                      {(activeClass.students || []).length > 8 && (
                        <div className="relative mb-3">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={studentSearch}
                            onChange={(e) => setStudentSearch(e.target.value)}
                            placeholder="Filter students..."
                            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                          />
                        </div>
                      )}

                      {(activeClass.students || []).length === 0 ? (
                        <div className="py-10 text-center text-sm font-semibold text-slate-500">
                          This class has no students yet. Choose another class or use Custom List.
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[260px] overflow-y-auto pr-1">
                          {filteredStudents.map((student) => {
                            const checked = selectedStudentIds.has(student.id);
                            return (
                              <button
                                key={student.id}
                                type="button"
                                onClick={() => toggleStudent(student.id)}
                                className={`px-2.5 py-2 rounded-xl border text-left text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer ${
                                  checked
                                    ? 'bg-white border-indigo-400 text-slate-900 shadow-2xs'
                                    : 'bg-slate-100/70 border-slate-200 text-slate-400 line-through'
                                }`}
                              >
                                <span
                                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                    checked
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'bg-white border-slate-300'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3 stroke-[3]" />}
                                </span>
                                <span className="truncate">{student.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : null}
                </div>
              </div>
            )
          ) : (
            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Tournament Title
                </label>
                <input
                  type="text"
                  value={manualClassName}
                  onChange={(e) => setManualClassName(e.target.value)}
                  placeholder="e.g., Grade 6A Championship"
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Player Names (one per line or separated by commas)
                </label>
                <textarea
                  rows={7}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder={'Alex\nMia\nLucas\nSophia\nNoah\nChloe\nLiam\nEmma'}
                  className="w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 font-semibold text-sm text-slate-900 focus:outline-none focus:border-indigo-500 resize-y"
                />
                <p className="text-xs font-semibold text-slate-500 mt-1.5">
                  Supports 2 to 64 students. Every round pairs students equally with at most 1 lucky
                  bye when odd.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs sm:text-sm font-bold text-slate-600">
            {!canStart ? (
              <span className="text-rose-600">Select at least 2 players to start a tournament</span>
            ) : (
              <span>
                {Math.floor(selectedNames.length / 2)} equal Round 1{' '}
                {Math.floor(selectedNames.length / 2) === 1 ? 'match' : 'matches'}
                {selectedNames.length % 2 === 1 ? ' · 1 Lucky Bye' : ' · 0 Byes'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-sm transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              disabled={!canStart}
              onClick={() => {
                if (!canStart) return;
                const title =
                  tab === 'classes' && activeClass
                    ? activeClass.name
                    : manualClassName.trim() || 'Class Tournament';
                onConfirmRoster(selectedNames, title);
              }}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-black text-sm sm:text-base shadow-[0_4px_0_#b45309] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2"
            >
              <Trophy className="w-4 h-4 stroke-[2.5]" />
              <span>Create Tournament ({selectedNames.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
 * 2. WINNER-ONLY VICTORY CUTSCENE (Auto-advances directly to Bracket!)
 * ========================================================================== */

interface SumoTournamentVictoryCutsceneProps {
  winnerName: string;
  winnerSide: 'left' | 'right';
  winnerFighter: SumoCharacterType | null;
  roundLabel: string;
  isChampion: boolean;
  onComplete: () => void;
}

export const SumoTournamentVictoryCutscene: React.FC<SumoTournamentVictoryCutsceneProps> = ({
  winnerName,
  winnerSide,
  winnerFighter,
  roundLabel,
  isChampion,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const durationMs = isChampion ? 3400 : 2650;

  useEffect(() => {
    completedRef.current = false;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (elapsed >= durationMs) {
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [durationMs]);

  const handleSkip = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  const accentGradient = isChampion
    ? 'from-amber-200 via-amber-400 to-orange-500'
    : winnerSide === 'left'
    ? 'from-white via-sky-200 to-sky-400'
    : 'from-white via-rose-200 to-rose-400';

  const radialGlow = isChampion
    ? 'radial-gradient(ellipse at center, rgba(251,191,36,0.34) 0%, rgba(15,23,42,0.92) 55%, #020617 100%)'
    : winnerSide === 'left'
    ? 'radial-gradient(ellipse at center, rgba(56,189,248,0.3) 0%, rgba(15,23,42,0.92) 55%, #020617 100%)'
    : 'radial-gradient(ellipse at center, rgba(244,63,94,0.3) 0%, rgba(15,23,42,0.92) 55%, #020617 100%)';

  return (
    <div
      id="game-container"
      onClick={handleSkip}
      className="w-full h-[100dvh] max-h-[100dvh] bg-slate-950 text-white flex flex-col items-center justify-center relative overflow-hidden select-none cursor-pointer"
    >
      {/* Dramatic Radial Stadium Light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: radialGlow }}
      />

      {/* Sweeping Diagonal Spotlight Rays */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-28deg, rgba(251,191,36,0.16) 0px, rgba(251,191,36,0.16) 24px, transparent 24px, transparent 84px)',
        }}
      />

      {/* Expanding Shockwave Halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[520px] h-[520px] sm:w-[700px] sm:h-[700px] rounded-full border-2 border-amber-400/30 animate-ping"
        style={{ animationDuration: '2.2s' }}
      />

      {/* Center Stage: ONLY Winner's 3D Fighter & Winner's Name */}
      <div className="relative z-20 flex flex-col items-center justify-center text-center px-6 max-w-5xl animate-in fade-in zoom-in-95 duration-300">
        <div className="flex items-center gap-2 text-amber-300 font-black text-sm sm:text-base uppercase tracking-[0.26em] mb-3">
          {isChampion ? <Crown className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
          <span>{isChampion ? 'Tournament Champion' : `${roundLabel} Winner`}</span>
        </div>

        {/* Celebrating 3D Fighter Showcase */}
        {winnerFighter && (
          <div className="w-48 h-48 sm:w-64 sm:h-64 mb-4 flex items-center justify-center relative">
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-full bg-amber-400/20 blur-2xl"
            />
            <SumoCharacter
              team={winnerSide}
              character={winnerFighter}
              size="hero"
              isWinner
              className="!w-full !h-full"
            />
          </div>
        )}

        {/* Massive Winner Name ONLY */}
        <h1
          className={`text-5xl sm:text-7xl md:text-8xl font-black italic uppercase tracking-tight leading-none text-balance bg-gradient-to-b ${accentGradient} bg-clip-text text-transparent drop-shadow-[0_8px_28px_rgba(0,0,0,0.85)] px-4`}
        >
          {winnerName}
        </h1>

        <div className="mt-4 text-2xl sm:text-4xl font-black italic uppercase tracking-[0.2em] text-amber-300 drop-shadow-[0_4px_14px_rgba(245,158,11,0.55)]">
          {isChampion ? 'GRAND CHAMPION!' : 'WINS!'}
        </div>
      </div>

      {/* Bottom Auto-Advance Cutscene Progress Bar + Skip Affordance */}
      <div className="absolute bottom-6 inset-x-0 px-6 sm:px-12 z-30 flex flex-col items-center gap-3">
        <div className="w-full max-w-md h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 transition-[width] duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleSkip();
          }}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <span>{isChampion ? 'Revealing Champion Ceremony' : 'Advancing to Bracket'}</span>
          <FastForward className="w-4 h-4 text-amber-300" />
        </button>
      </div>
    </div>
  );
};

/* ==========================================================================
 * 3. FIT-TO-SCREEN SYMMETRIC TOURNAMENT BRACKET + ADVANCEMENT CUTSCENE
 * ========================================================================== */

interface SumoTournamentBracketStageProps {
  bracket: TournamentBracketState;
  advancementEvent?: TournamentAdvancementEvent | null;
  soundMuted?: boolean;
  isPeekMode?: boolean;
  onClearAdvancement?: () => void;
  onSelectMatch: (matchId: string) => void;
  onRerollFighters: (matchId: string) => void;
  onShuffleBracket: () => void;
  onStartMatch: (match: TournamentMatch) => void;
  onChangeClass: () => void;
  onExitTournament: () => void;
  onClosePeek?: () => void;
}

interface PositionedNode {
  match: TournamentMatch;
  x: number;
  y: number;
  centerY: number;
  colIndex: number;
}

interface BracketEdge {
  id: string;
  fromId: string;
  toId: string;
  d: string;
  isCompleted: boolean;
  isAdvancingNow: boolean;
}

function computeFitBracketLayout(bracket: TournamentBracketState) {
  const R = bracket.totalRounds;
  const maxSideRows = Math.max(
    1,
    ...bracket.rounds.slice(0, Math.max(1, R - 1)).map((round) => {
      const l = round.filter((m) => m.side === 'left').length;
      const r = round.filter((m) => m.side === 'right').length;
      return Math.max(l, r);
    })
  );

  // Adaptive virtual card dimensions so small brackets feel roomy & 32-player brackets stay crystal clear
  const isLarge = R >= 5 || maxSideRows >= 6;
  const isMedium = !isLarge && (R === 4 || maxSideRows >= 4);

  const CARD_W = isLarge ? 168 : isMedium ? 178 : 196;
  const CARD_H = isLarge ? 50 : isMedium ? 56 : 64;
  const COL_GAP = isLarge ? 28 : isMedium ? 38 : 52;
  const ROW_GAP = isLarge ? 10 : isMedium ? 16 : 24;
  const HEADER_H = 26;
  const PAD_X = 24;
  const PAD_Y = 18;

  const totalCols = R <= 1 ? 1 : 2 * R - 1;
  const centerCol = R <= 1 ? 0 : R - 1;
  const canvasW = PAD_X * 2 + totalCols * CARD_W + (totalCols - 1) * COL_GAP;

  // Give center column extra room if R === 1, otherwise height comes from outermost column rows
  const minContentH = Math.max(
    220,
    maxSideRows * CARD_H + Math.max(0, maxSideRows - 1) * ROW_GAP
  );
  const canvasH = PAD_Y * 2 + HEADER_H + minContentH;

  const getColX = (colIndex: number) => PAD_X + colIndex * (CARD_W + COL_GAP);

  const nodeMap = new Map<string, PositionedNode>();
  const colHeaders: Array<{ colIndex: number; x: number; label: string; tone: 'left' | 'right' | 'center' }> = [];

  if (R === 1) {
    const finalMatch = bracket.rounds[0]?.[0];
    if (finalMatch) {
      const x = getColX(0);
      const y = PAD_Y + HEADER_H + (minContentH - CARD_H) / 2;
      nodeMap.set(finalMatch.id, {
        match: finalMatch,
        x,
        y,
        centerY: y + CARD_H / 2,
        colIndex: 0,
      });
      colHeaders.push({ colIndex: 0, x, label: 'Championship', tone: 'center' });
    }
  } else {
    // Helper to position one conference side (round 0 -> R - 2)
    const positionConference = (side: 'left' | 'right') => {
      for (let r = 0; r < R - 1; r++) {
        const colIndex = side === 'left' ? r : totalCols - 1 - r;
        const x = getColX(colIndex);
        const matches = bracket.rounds[r].filter((m) => m.side === side);
        if (matches.length === 0) continue;

        colHeaders.push({
          colIndex,
          x,
          label: matches[0].roundLabel,
          tone: side,
        });

        const desiredCenters: number[] = matches.map((match, idx) => {
          if (r === 0) {
            // Evenly distribute outermost column across full vertical span
            const usableTop = PAD_Y + HEADER_H;
            const step = minContentH / matches.length;
            return usableTop + step * (idx + 0.5);
          }

          // Align with direct children in the previous round
          const children = bracket.rounds[r - 1]
            .filter((c) => c.nextMatchId === match.id)
            .map((c) => nodeMap.get(c.id))
            .filter((n): n is PositionedNode => Boolean(n));

          if (children.length > 0) {
            return children.reduce((acc, c) => acc + c.centerY, 0) / children.length;
          }

          const usableTop = PAD_Y + HEADER_H;
          const step = minContentH / matches.length;
          return usableTop + step * (idx + 0.5);
        });

        // Prevent any vertical overlap when odd-count rounds shift parent alignment
        const minPitch = CARD_H + 8;
        for (let i = 1; i < desiredCenters.length; i++) {
          if (desiredCenters[i] - desiredCenters[i - 1] < minPitch) {
            desiredCenters[i] = desiredCenters[i - 1] + minPitch;
          }
        }
        // Keep within bottom bound if pushed down
        const maxBottom = canvasH - PAD_Y - CARD_H / 2;
        if (
          desiredCenters.length > 0 &&
          desiredCenters[desiredCenters.length - 1] > maxBottom
        ) {
          const overflow = desiredCenters[desiredCenters.length - 1] - maxBottom;
          for (let i = 0; i < desiredCenters.length; i++) {
            desiredCenters[i] = Math.max(
              PAD_Y + HEADER_H + CARD_H / 2,
              desiredCenters[i] - overflow
            );
          }
        }

        matches.forEach((match, idx) => {
          const centerY = desiredCenters[idx];
          nodeMap.set(match.id, {
            match,
            x,
            y: centerY - CARD_H / 2,
            centerY,
            colIndex,
          });
        });
      }
    };

    positionConference('left');
    positionConference('right');

    // Center Championship Grand Final
    const finalMatch = bracket.rounds[R - 1]?.[0];
    if (finalMatch) {
      const x = getColX(centerCol);
      const centerY = PAD_Y + HEADER_H + minContentH / 2;
      nodeMap.set(finalMatch.id, {
        match: finalMatch,
        x,
        y: centerY - CARD_H / 2,
        centerY,
        colIndex: centerCol,
      });
      colHeaders.push({
        colIndex: centerCol,
        x,
        label: 'Grand Final',
        tone: 'center',
      });
    }
  }

  return {
    CARD_W,
    CARD_H,
    canvasW,
    canvasH,
    nodeMap,
    nodes: Array.from(nodeMap.values()),
    colHeaders,
    isCompactCard: isLarge,
  };
}

export const SumoTournamentBracketStage: React.FC<SumoTournamentBracketStageProps> = ({
  bracket,
  advancementEvent = null,
  soundMuted = false,
  isPeekMode = false,
  onClearAdvancement,
  onSelectMatch,
  onRerollFighters,
  onShuffleBracket,
  onStartMatch,
  onChangeClass,
  onExitTournament,
  onClosePeek,
}) => {
  const [showFullBracketInChampion, setShowFullBracketInChampion] = useState(false);
  const [cutscenePhase, setCutscenePhase] = useState<'idle' | 'advancing' | 'spotlight'>('idle');
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 1280, height: 560 });

  const activeMatch = useMemo(
    () => findMatchById(bracket, bracket.activeMatchId),
    [bracket]
  );

  // Measure available bracket viewport so the entire symmetric tree scales with ZERO scrollbars
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bracket.champion, showFullBracketInChampion]);

  // Orchestrate the 2-phase on-bracket Advancement Cutscene -> Spotlight Next Pair -> Pause for Start Match
  useEffect(() => {
    if (!advancementEvent || isPeekMode) {
      setCutscenePhase('idle');
      return;
    }

    setCutscenePhase('advancing');
    if (!soundMuted) {
      playFightingSFX('combo2_finisher');
    }

    const t1 = window.setTimeout(() => {
      setCutscenePhase('spotlight');
      const nextM = findMatchById(bracket, advancementEvent.nextMatchId);
      if (nextM?.playerA && nextM?.playerB && !soundMuted) {
        announceTekkenVoice(
          `Next match! ${nextM.playerA.name} versus ${nextM.playerB.name}`,
          'round'
        );
      }
    }, 1250);

    const t2 = window.setTimeout(() => {
      setCutscenePhase('idle');
      onClearAdvancement?.();
    }, 2900);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [advancementEvent?.id, isPeekMode, soundMuted]);

  const layout = useMemo(() => computeFitBracketLayout(bracket), [bracket]);

  // Compute exact SVG orthogonal connectors between every match and its parent match
  const edges = useMemo<BracketEdge[]>(() => {
    const result: BracketEdge[] = [];
    const { CARD_W, CARD_H, nodeMap } = layout;

    for (const node of layout.nodes) {
      const m = node.match;
      if (!m.nextMatchId) continue;
      const parent = nodeMap.get(m.nextMatchId);
      if (!parent) continue;

      const isLeftToRight = node.x < parent.x;
      const x1 = isLeftToRight ? node.x + CARD_W : node.x;
      const y1 = node.centerY;

      const x2 = isLeftToRight ? parent.x : parent.x + CARD_W;
      // Connect cleanly to Slot A (upper half) or Slot B (lower half) unless parent is a single-slot Lucky Bye
      const slotOffset = parent.match.isBye
        ? 0
        : m.nextSlot === 'A'
        ? -CARD_H * 0.22
        : CARD_H * 0.22;
      const y2 = parent.centerY + slotOffset;

      const midX = (x1 + x2) / 2;
      const d = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;

      const isAdvancingNow =
        cutscenePhase === 'advancing' &&
        Boolean(advancementEvent) &&
        ((advancementEvent!.fromMatchId === m.id &&
          (advancementEvent!.toMatchId === parent.match.id ||
            advancementEvent!.viaByeMatchId === parent.match.id)) ||
          (advancementEvent!.viaByeMatchId === m.id &&
            advancementEvent!.toMatchId === parent.match.id));

      result.push({
        id: `${m.id}->${parent.match.id}`,
        fromId: m.id,
        toId: parent.match.id,
        d,
        isCompleted: m.status === 'completed' && !m.isBye,
        isAdvancingNow,
      });
    }

    return result;
  }, [layout, advancementEvent, cutscenePhase]);

  // Calculate exact uniform fit-to-screen scale (zero scrollbars!)
  const fitScale = useMemo(() => {
    const padW = Math.max(200, viewportSize.width - 16);
    const padH = Math.max(180, viewportSize.height - 16);
    const raw = Math.min(padW / layout.canvasW, padH / layout.canvasH);
    return Math.min(1.18, Math.max(0.32, raw));
  }, [viewportSize, layout.canvasW, layout.canvasH]);

  const hasAnyCompletedMatch = bracket.completedPlayableCount > 0;

  return (
    <div
      id="game-container"
      className="w-full h-[100dvh] max-h-[100dvh] bg-[#060d1f] text-white flex flex-col font-sans relative overflow-hidden select-none"
    >
      {/* Inline SVG animation keyframes for advancing gold energy beam */}
      <style>{`
        @keyframes bracketBeamFlow {
          0% { stroke-dashoffset: 240; opacity: 0.4; }
          40% { opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 1; }
        }
        .bracket-beam-animate {
          stroke-dasharray: 240;
          stroke-dashoffset: 0;
          animation: bracketBeamFlow 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
      `}</style>

      {/* Stadium Radial Lighting Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(245,158,11,0.12)_0%,_rgba(12,24,52,0.88)_48%,_#040814_100%)]"
      />

      {/* ============================================================
       * 1. SLIM TOP CONTROL BAR (~48px)
       * ============================================================ */}
      <header className="relative z-30 w-full px-3 sm:px-5 py-2 border-b border-white/10 bg-slate-950/80 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {isPeekMode && onClosePeek ? (
            <button
              onClick={onClosePeek}
              className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
              <span>Resume Match</span>
            </button>
          ) : (
            <button
              onClick={onExitTournament}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Lobby</span>
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 flex items-center justify-center shadow-sm shrink-0">
              <Trophy className="w-4 h-4 stroke-[2.6]" />
            </div>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-base font-black uppercase tracking-wide truncate">
                {bracket.className} Tournament
              </h1>
              <span className="hidden md:inline text-xs font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                {bracket.participants.length} Students · {bracket.completedPlayableCount} /{' '}
                {bracket.totalPlayableCount} Matches
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isPeekMode && (
            <>
              <button
                onClick={onShuffleBracket}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                title={
                  hasAnyCompletedMatch
                    ? 'Restart with freshly shuffled pairings'
                    : 'Shuffle bracket pairings'
                }
              >
                <Shuffle className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">
                  {hasAnyCompletedMatch ? 'Reshuffle' : 'Shuffle Pairs'}
                </span>
              </button>
              <button
                onClick={onChangeClass}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden sm:inline">Change Class</span>
              </button>
            </>
          )}
          <FullscreenButton
            targetId="game-container"
            className="!p-1.5 !rounded-lg !bg-white/10 hover:!bg-white/15 !text-white !border !border-white/15"
          />
        </div>
      </header>

      {/* ============================================================
       * 2. GRAND CHAMPION CEREMONY OR COMPACT ACTIVE PAIR BAR + FIT-TO-SCREEN BRACKET
       * ============================================================ */}
      {bracket.champion && !showFullBracketInChampion ? (
        <div className="relative z-20 flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6">
          <section className="w-full max-w-3xl rounded-3xl bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-slate-950/95 border-2 border-amber-400/70 shadow-[0_24px_80px_rgba(245,158,11,0.22)] p-6 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-300">
            <div className="inline-flex items-center gap-2 text-amber-300 font-black text-xs sm:text-sm uppercase tracking-[0.22em] mb-2">
              <Crown className="w-5 h-5" />
              <span>Tournament Champion</span>
            </div>

            <h2 className="text-4xl sm:text-6xl font-black italic uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 drop-shadow-[0_4px_18px_rgba(245,158,11,0.35)]">
              {bracket.champion.name}
            </h2>
            <p className="text-sm sm:text-base font-bold text-slate-300 mt-1">
              {bracket.className} Champion · {bracket.participants.length} Students
            </p>

            {bracket.championFighter && (
              <div className="my-5 flex flex-col items-center">
                <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-3xl bg-gradient-to-b from-amber-500/20 via-indigo-950/70 to-slate-950 border-2 border-amber-400/50 shadow-[0_0_40px_rgba(251,191,36,0.28)] flex items-center justify-center overflow-hidden">
                  <SumoCharacter
                    team="left"
                    character={bracket.championFighter}
                    size="hero"
                    isWinner
                    className="!w-full !h-full"
                  />
                </div>
                <span className="mt-2 text-xs font-bold text-amber-300/90">
                  Winning Fighter · {getFighterDisplayName(bracket.championFighter)}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
              <button
                onClick={onShuffleBracket}
                className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-[0_4px_0_#b45309] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4 stroke-[2.5]" />
                <span>Play Again</span>
              </button>
              <button
                onClick={() => setShowFullBracketInChampion(true)}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer flex items-center gap-2"
              >
                <Trophy className="w-4 h-4 text-amber-300" />
                <span>View Final Bracket</span>
              </button>
              <button
                onClick={onChangeClass}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer"
              >
                Choose Another Class
              </button>
              <button
                onClick={onExitTournament}
                className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-bold text-sm sm:text-base transition-colors cursor-pointer"
              >
                Lobby
              </button>
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* COMPACT ACTIVE PAIR SPOTLIGHT BAR (~66px) */}
          {bracket.champion && showFullBracketInChampion ? (
            <div className="relative z-20 w-full px-4 py-2 bg-amber-400/10 border-b border-amber-400/30 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-amber-300 font-black text-sm">
                <Crown className="w-4 h-4" />
                <span>Champion: {bracket.champion.name}</span>
              </div>
              <button
                onClick={() => setShowFullBracketInChampion(false)}
                className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
              >
                Back to Champion Ceremony
              </button>
            </div>
          ) : activeMatch && activeMatch.playerA && activeMatch.playerB ? (
            <div
              className={`relative z-20 w-full px-3 sm:px-5 py-2 border-b transition-colors shrink-0 ${
                cutscenePhase === 'spotlight'
                  ? 'bg-gradient-to-r from-sky-950/95 via-amber-950/45 to-rose-950/95 border-amber-400/70'
                  : 'bg-gradient-to-r from-[#091838]/95 via-slate-900/95 to-[#380b19]/95 border-white/10'
              }`}
            >
              <div className="max-w-[1560px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
                {/* Blue Corner Student */}
                <div className="flex items-center justify-end gap-2.5 min-w-0">
                  <div className="min-w-0 text-right">
                    <div className="text-sm sm:text-lg font-black italic uppercase tracking-tight text-white truncate">
                      {activeMatch.playerA.name}
                    </div>
                    <div className="text-[11px] font-bold text-sky-300/90 truncate">
                      {getFighterDisplayName(activeMatch.fighterA)}
                    </div>
                  </div>
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-sky-500/40 to-slate-950 border-2 border-sky-400 flex items-center justify-center overflow-hidden shrink-0">
                    {activeMatch.fighterA && (
                      <SumoCharacter
                        team="left"
                        character={activeMatch.fighterA}
                        size="icon"
                      />
                    )}
                  </div>
                </div>

                {/* Center Controls: Match Label + Start Match + Reroll */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  {!isPeekMode && (
                    <button
                      onClick={() => onRerollFighters(activeMatch.id)}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-300 transition-colors cursor-pointer"
                      title="Randomize Fighters"
                    >
                      <Dices className="w-4 h-4" />
                    </button>
                  )}

                  {!isPeekMode ? (
                    <button
                      onClick={() => {
                        onClearAdvancement?.();
                        onStartMatch(activeMatch);
                      }}
                      className={`px-4 sm:px-6 py-2 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_3px_0_#b45309,0_0_22px_rgba(251,191,36,0.45)] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                        cutscenePhase === 'spotlight' ? 'scale-105 ring-2 ring-white' : ''
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-slate-950" />
                      <span>Start Match</span>
                      <span className="hidden md:inline text-[11px] font-extrabold opacity-80 tabular-nums">
                        ({activeMatch.matchNumber}/{bracket.totalPlayableCount})
                      </span>
                    </button>
                  ) : (
                    <div className="px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 font-black text-xs uppercase tracking-wider">
                      VS · Match {activeMatch.matchNumber}
                    </div>
                  )}
                </div>

                {/* Red Corner Student */}
                <div className="flex items-center justify-start gap-2.5 min-w-0">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-rose-500/40 to-slate-950 border-2 border-rose-400 flex items-center justify-center overflow-hidden shrink-0">
                    {activeMatch.fighterB && (
                      <SumoCharacter
                        team="right"
                        character={activeMatch.fighterB}
                        size="icon"
                      />
                    )}
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-sm sm:text-lg font-black italic uppercase tracking-tight text-white truncate">
                      {activeMatch.playerB.name}
                    </div>
                    <div className="text-[11px] font-bold text-rose-300/90 truncate">
                      {getFighterDisplayName(activeMatch.fighterB)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* ============================================================
           * 3. FULL-VIEWPORT AUTO-SCALED SYMMETRIC BRACKET (ZERO SCROLL!)
           * ============================================================ */}
          <div
            ref={viewportRef}
            className="relative z-10 flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center"
          >
            {/* Floating Broadcast Cutscene Ribbon during Bracket Advancement / Next Pair Spotlight */}
            {cutscenePhase !== 'idle' && advancementEvent && (
              <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-40 animate-in fade-in slide-in-from-top-3 duration-300">
                <div className="px-5 py-2 rounded-2xl bg-slate-950/90 border-2 border-amber-400 shadow-[0_12px_40px_rgba(245,158,11,0.45)] backdrop-blur-md flex items-center gap-2.5 whitespace-nowrap">
                  {cutscenePhase === 'advancing' ? (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-200">
                        {advancementEvent.winner.name} advances
                        {advancementEvent.toRoundLabel
                          ? ` to ${advancementEvent.toRoundLabel}`
                          : ''}
                        !
                      </span>
                    </>
                  ) : activeMatch?.playerA && activeMatch?.playerB ? (
                    <>
                      <Swords className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
                        Up Next:{' '}
                        <span className="text-sky-300">{activeMatch.playerA.name}</span>{' '}
                        <span className="text-amber-300">vs</span>{' '}
                        <span className="text-rose-300">{activeMatch.playerB.name}</span>
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            )}

            {/* Uniformly Scaled Virtual Bracket Canvas */}
            <div
              style={{
                width: `${layout.canvasW * fitScale}px`,
                height: `${layout.canvasH * fitScale}px`,
              }}
              className="relative shrink-0"
            >
              <div
                style={{
                  width: `${layout.canvasW}px`,
                  height: `${layout.canvasH}px`,
                  transform: `scale(${fitScale})`,
                  transformOrigin: 'top left',
                }}
                className="relative"
              >
                {/* Round Column Headers */}
                {layout.colHeaders.map((hdr) => (
                  <div
                    key={`hdr-${hdr.colIndex}`}
                    style={{
                      left: `${hdr.x}px`,
                      top: '14px',
                      width: `${layout.CARD_W}px`,
                    }}
                    className={`absolute text-center text-[11px] font-black uppercase tracking-[0.18em] truncate ${
                      hdr.tone === 'center'
                        ? 'text-amber-300'
                        : hdr.tone === 'left'
                        ? 'text-sky-300/85'
                        : 'text-rose-300/85'
                    }`}
                  >
                    {hdr.label}
                  </div>
                ))}

                {/* Exact Orthogonal SVG Connectors + Animated Gold Advancement Trails */}
                <svg
                  width={layout.canvasW}
                  height={layout.canvasH}
                  className="pointer-events-none absolute inset-0 overflow-visible"
                >
                  <defs>
                    <filter id="goldGlow" x="-30%" y="-30%" width="160%" height="160%">
                      <feGaussianBlur stdDeviation="3.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {edges.map((edge) => (
                    <g key={edge.id}>
                      <path
                        d={edge.d}
                        fill="none"
                        stroke={
                          edge.isCompleted
                            ? 'rgba(251, 191, 36, 0.55)'
                            : 'rgba(148, 163, 184, 0.25)'
                        }
                        strokeWidth={edge.isCompleted ? 2.2 : 1.5}
                        strokeLinejoin="round"
                      />
                      {edge.isAdvancingNow && (
                        <path
                          d={edge.d}
                          fill="none"
                          stroke="#fde047"
                          strokeWidth={4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter="url(#goldGlow)"
                          className="bracket-beam-animate"
                        />
                      )}
                    </g>
                  ))}
                </svg>

                {/* Center Championship Trophy Emblem & Champion Podium around Grand Final */}
                {(() => {
                  const finalNode = layout.nodes.find((n) => n.match.side === 'final');
                  if (!finalNode) return null;
                  return (
                    <>
                      <div
                        style={{
                          left: `${finalNode.x}px`,
                          top: `${finalNode.y - 58}px`,
                          width: `${layout.CARD_W}px`,
                        }}
                        className="absolute flex flex-col items-center pointer-events-none"
                      >
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-white shadow-[0_0_24px_rgba(251,191,36,0.5)] flex items-center justify-center text-slate-950">
                          <Trophy className="w-5 h-5 stroke-[2.6]" />
                        </div>
                      </div>

                      <div
                        style={{
                          left: `${finalNode.x}px`,
                          top: `${finalNode.y + layout.CARD_H + 12}px`,
                          width: `${layout.CARD_W}px`,
                        }}
                        className={`absolute rounded-xl border-2 px-2.5 py-1.5 text-center transition-all ${
                          bracket.champion
                            ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                            : 'border-dashed border-amber-400/35 bg-slate-900/60'
                        }`}
                      >
                        <div className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-300 flex items-center justify-center gap-1">
                          <Crown className="w-3 h-3" />
                          <span>Champion</span>
                        </div>
                        <div
                          className={`text-xs font-black truncate mt-0.5 ${
                            bracket.champion ? 'text-white' : 'text-slate-500 italic'
                          }`}
                        >
                          {bracket.champion ? bracket.champion.name : 'TBD'}
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Positioned Match Nodes */}
                {layout.nodes.map((node) => {
                  const m = node.match;
                  const isActive = m.id === bracket.activeMatchId;
                  const isReady = m.status === 'ready';
                  const isCompleted = m.status === 'completed';
                  const isBye = m.isBye;
                  const clickable = isReady && !isPeekMode;

                  const isReceivingWinner =
                    cutscenePhase === 'advancing' &&
                    advancementEvent?.toMatchId === m.id;
                  const isSpotlightedNow =
                    cutscenePhase === 'spotlight' && isActive;

                  const renderSlot = (slot: 'A' | 'B') => {
                    const player = slot === 'A' ? m.playerA : m.playerB;
                    const isWinner =
                      isCompleted &&
                      ((slot === 'A' && m.winnerSide === 'left') ||
                        (slot === 'B' && m.winnerSide === 'right'));
                    const isLoser = isCompleted && !isBye && Boolean(player) && !isWinner;
                    const isFlashingSlot =
                      isReceivingWinner && advancementEvent?.toSlot === slot;

                    return (
                      <div
                        className={`flex items-center justify-between gap-1.5 px-2 flex-1 min-h-0 transition-all ${
                          slot === 'A' && !isBye ? 'border-b border-white/10' : ''
                        } ${
                          isFlashingSlot
                            ? 'bg-amber-400/35 text-amber-100'
                            : isWinner
                            ? 'bg-emerald-500/18 text-emerald-200'
                            : isLoser
                            ? 'text-slate-500 line-through'
                            : player
                            ? 'text-white'
                            : 'text-slate-500 italic'
                        }`}
                      >
                        <span
                          className={`truncate font-extrabold ${
                            layout.isCompactCard ? 'text-[10.5px]' : 'text-[11.5px]'
                          }`}
                          title={player?.name || (isBye ? 'Lucky Bye' : 'TBD')}
                        >
                          {player ? player.name : 'TBD'}
                        </span>

                        {isWinner && !isBye && (
                          <Trophy className="w-3 h-3 text-amber-300 shrink-0" />
                        )}
                        {isBye && (
                          <span className="text-[9px] font-black uppercase tracking-wider text-sky-300 shrink-0">
                            LUCKY BYE
                          </span>
                        )}
                      </div>
                    );
                  };

                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!clickable}
                      onClick={clickable ? () => onSelectMatch(m.id) : undefined}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${layout.CARD_W}px`,
                        height: `${layout.CARD_H}px`,
                      }}
                      className={`absolute rounded-lg overflow-hidden border text-left flex flex-col transition-all duration-200 ${
                        isSpotlightedNow
                          ? 'border-amber-300 ring-2 ring-amber-400 bg-slate-900 shadow-[0_0_28px_rgba(251,191,36,0.75)] scale-105 z-30'
                          : isReceivingWinner
                          ? 'border-amber-400 ring-2 ring-amber-300/80 bg-slate-900 shadow-[0_0_24px_rgba(251,191,36,0.65)] scale-[1.03] z-20'
                          : isActive
                          ? 'border-amber-400 ring-1 ring-amber-400/70 bg-[#131e3a] shadow-[0_0_20px_rgba(251,191,36,0.45)] z-20'
                          : isBye
                          ? 'border-sky-400/35 border-dashed bg-sky-950/35 z-10'
                          : isReady
                          ? 'border-sky-400/50 bg-[#0f1a33] hover:border-amber-300 hover:bg-[#172547] z-10'
                          : isCompleted
                          ? 'border-emerald-500/35 bg-[#0c162b] z-10'
                          : 'border-white/12 bg-[#0b1326]/90 z-10'
                      } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      {/* Match micro-indicator corner for Active Match */}
                      {isActive && (
                        <span className="pointer-events-none absolute -top-0.5 right-1 px-1.5 py-[1px] rounded-b bg-amber-400 text-slate-950 text-[8px] font-black uppercase tracking-wider">
                          Next
                        </span>
                      )}

                      {isBye ? (
                        renderSlot('A')
                      ) : (
                        <>
                          {renderSlot('A')}
                          {renderSlot('B')}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
