import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  Dices,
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
  TournamentBracketState,
  TournamentMatch,
  findMatchById,
  getFighterDisplayName,
} from '../utils/sumoTournament';
import { SumoCharacter } from './SumoStadiumEnvironment';
import { FullscreenButton } from './FullscreenButton';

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
                Select students to generate an automatic elimination bracket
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
                  Supports 2 to 64 students. Odd counts receive automatic first-round BYEs.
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
                Random 3D fighters will be assigned to each pair automatically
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
 * 2. SYMMETRIC TOURNAMENT BRACKET STAGE + VS SPOTLIGHT + CHAMPION CEREMONY
 * ========================================================================== */

interface SumoTournamentBracketStageProps {
  bracket: TournamentBracketState;
  isPeekMode?: boolean;
  onSelectMatch: (matchId: string) => void;
  onRerollFighters: (matchId: string) => void;
  onShuffleBracket: () => void;
  onStartMatch: (match: TournamentMatch) => void;
  onChangeClass: () => void;
  onExitTournament: () => void;
  onClosePeek?: () => void;
}

const BracketMatchCard: React.FC<{
  match: TournamentMatch;
  isActive: boolean;
  align: 'left' | 'right' | 'center';
  onClick?: () => void;
}> = ({ match, isActive, align, onClick }) => {
  const isReady = match.status === 'ready';
  const isCompleted = match.status === 'completed';
  const isBye = match.isBye;

  const clickable = isReady && Boolean(onClick);

  const renderSlot = (
    slot: 'A' | 'B',
    player: TournamentMatch['playerA'],
    isByeSlot: boolean
  ) => {
    const isWinner =
      isCompleted &&
      ((slot === 'A' && match.winnerSide === 'left') ||
        (slot === 'B' && match.winnerSide === 'right'));
    const isLoser = isCompleted && !isBye && Boolean(player) && !isWinner;

    return (
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs font-extrabold transition-colors ${
          slot === 'A' ? 'border-b border-white/10' : ''
        } ${
          isWinner
            ? 'bg-emerald-500/20 text-emerald-200'
            : isLoser
            ? 'text-slate-500 line-through'
            : player
            ? 'text-white'
            : 'text-slate-500 italic'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isWinner
                ? 'bg-emerald-400'
                : slot === 'A'
                ? player
                  ? 'bg-sky-400'
                  : 'bg-slate-600'
                : player
                ? 'bg-rose-400'
                : 'bg-slate-600'
            }`}
          />
          <span className="truncate">
            {player ? player.name : isByeSlot ? 'BYE' : 'TBD'}
          </span>
        </div>

        {isWinner && !isBye && (
          <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
        )}
        {isWinner && isBye && (
          <span className="text-[10px] font-black uppercase tracking-wider text-sky-300 shrink-0">
            ADV
          </span>
        )}
      </div>
    );
  };

  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={clickable ? onClick : undefined}
      className={`w-[168px] sm:w-[184px] text-left rounded-xl overflow-hidden border-2 transition-all relative ${
        isActive
          ? 'border-amber-400 bg-slate-900 shadow-[0_0_24px_rgba(251,191,36,0.45)] scale-[1.03] z-10'
          : isReady
          ? 'border-sky-400/60 bg-slate-900/90 hover:border-amber-300 hover:bg-slate-800/95 cursor-pointer'
          : isCompleted && !isBye
          ? 'border-emerald-500/35 bg-slate-900/80'
          : 'border-white/12 bg-slate-900/55'
      } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
    >
      {/* Tiny Match Tag Bar */}
      <div
        className={`px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider flex items-center justify-between ${
          isActive
            ? 'bg-amber-400 text-slate-950'
            : isBye
            ? 'bg-slate-800/90 text-slate-400'
            : isCompleted
            ? 'bg-emerald-950/90 text-emerald-300'
            : isReady
            ? 'bg-sky-950/90 text-sky-300'
            : 'bg-slate-950/80 text-slate-500'
        }`}
      >
        <span>
          {isBye
            ? 'Auto Advance'
            : match.side === 'final'
            ? 'Grand Final'
            : `Match ${match.matchNumber}`}
        </span>
        {isActive && <span>Up Next</span>}
        {!isActive && isReady && <span>Ready</span>}
        {isCompleted && !isBye && <span>Done</span>}
      </div>

      {renderSlot('A', match.playerA, false)}
      {renderSlot('B', match.playerB, isBye)}

      {/* Side accent stripe */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 bottom-0 w-0.5 ${
          align === 'right' ? 'right-0' : 'left-0'
        } ${isActive ? 'bg-amber-300' : 'bg-transparent'}`}
      />
    </button>
  );
};

export const SumoTournamentBracketStage: React.FC<SumoTournamentBracketStageProps> = ({
  bracket,
  isPeekMode = false,
  onSelectMatch,
  onRerollFighters,
  onShuffleBracket,
  onStartMatch,
  onChangeClass,
  onExitTournament,
  onClosePeek,
}) => {
  const [showFullBracketInChampion, setShowFullBracketInChampion] = useState(false);

  const activeMatch = useMemo(
    () => findMatchById(bracket, bracket.activeMatchId),
    [bracket]
  );

  // Split rounds into Left Conference (0..R-2 left half), Center Final (R-1), Right Conference (R-2..0 right half)
  const leftConferenceRounds = useMemo(() => {
    if (bracket.totalRounds <= 1) return [];
    return bracket.rounds
      .slice(0, bracket.totalRounds - 1)
      .map((round) => round.filter((m) => m.side === 'left'));
  }, [bracket]);

  const rightConferenceRounds = useMemo(() => {
    if (bracket.totalRounds <= 1) return [];
    // Reverse order so outer round is on far right and Semifinal is closest to center Final
    return bracket.rounds
      .slice(0, bracket.totalRounds - 1)
      .map((round) => round.filter((m) => m.side === 'right'))
      .reverse();
  }, [bracket]);

  const finalMatch = bracket.rounds[bracket.totalRounds - 1]?.[0] || null;
  const hasAnyCompletedMatch = bracket.completedPlayableCount > 0;

  return (
    <div
      id="game-container"
      className="w-full min-h-[100dvh] flex-1 bg-slate-950 text-white flex flex-col font-sans relative overflow-hidden"
    >
      {/* Warm Stadium Spotlight Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.2),_rgba(15,23,42,0.96)_52%,_#020617_100%)]"
      />

      {/* TOP NAVIGATION HEADER */}
      <header className="relative z-20 w-full px-3 sm:px-6 py-3 border-b border-white/10 bg-slate-950/75 backdrop-blur-md flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {isPeekMode && onClosePeek ? (
            <button
              onClick={onClosePeek}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
              <span>Resume Match</span>
            </button>
          ) : (
            <button
              onClick={onExitTournament}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Lobby</span>
            </button>
          )}

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 flex items-center justify-center shadow-md shrink-0">
              <Trophy className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-black uppercase tracking-wide leading-tight truncate">
                {bracket.className} Tournament
              </h1>
              <div className="text-[11px] sm:text-xs font-bold text-slate-400 tabular-nums">
                {bracket.participants.length} Students · {bracket.completedPlayableCount} /{' '}
                {bracket.totalPlayableCount} Matches Completed
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isPeekMode && (
            <>
              <button
                onClick={onShuffleBracket}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
                title={
                  hasAnyCompletedMatch
                    ? 'Restart with freshly shuffled pairings'
                    : 'Shuffle bracket pairings'
                }
              >
                <Shuffle className="w-4 h-4 text-amber-300" />
                <span className="hidden sm:inline">
                  {hasAnyCompletedMatch ? 'Reshuffle' : 'Shuffle Pairs'}
                </span>
              </button>
              <button
                onClick={onChangeClass}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Users className="w-4 h-4 text-sky-300" />
                <span className="hidden sm:inline">Change Class</span>
              </button>
            </>
          )}
          <FullscreenButton
            targetId="game-container"
            className="!bg-white/10 hover:!bg-white/15 !text-white !border !border-white/15"
          />
        </div>
      </header>

      {/* MAIN CONTENT */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-5 flex flex-col gap-5">
        {/* ============================================================
         * GRAND CHAMPION CEREMONY (when only 1 winner remains!)
         * ============================================================ */}
        {bracket.champion ? (
          <section className="w-full max-w-4xl mx-auto rounded-3xl bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-slate-950/95 border-2 border-amber-400/70 shadow-[0_24px_80px_rgba(245,158,11,0.22)] p-6 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-300">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 font-black text-xs sm:text-sm uppercase tracking-[0.18em] mb-3">
              <Crown className="w-4 h-4" />
              <span>Tournament Champion</span>
            </div>

            <h2 className="text-4xl sm:text-6xl font-black italic uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 drop-shadow-[0_4px_18px_rgba(245,158,11,0.35)]">
              {bracket.champion.name}
            </h2>
            <p className="text-sm sm:text-base font-bold text-slate-300 mt-1.5">
              Undefeated Winner of {bracket.className} ({bracket.participants.length} Fighters)
            </p>

            {bracket.championFighter && (
              <div className="my-5 flex flex-col items-center">
                <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-3xl bg-gradient-to-b from-amber-500/20 via-indigo-950/70 to-slate-950 border-2 border-amber-400/50 shadow-[0_0_40px_rgba(251,191,36,0.28)] flex items-center justify-center overflow-hidden">
                  <SumoCharacter
                    team="left"
                    character={bracket.championFighter}
                    size="hero"
                    isWinner
                  />
                </div>
                <span className="mt-2 text-xs font-black uppercase tracking-wider text-amber-300/90">
                  Winning Fighter: {getFighterDisplayName(bracket.championFighter)}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
              <button
                onClick={onShuffleBracket}
                className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-[0_4px_0_#b45309] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2"
              >
                <RefreshCw className="w-4 h-4 stroke-[2.5]" />
                <span>Play Again (New Pairs)</span>
              </button>
              <button
                onClick={() => setShowFullBracketInChampion((v) => !v)}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer flex items-center gap-2"
              >
                <Trophy className="w-4 h-4 text-amber-300" />
                <span>{showFullBracketInChampion ? 'Hide Bracket' : 'View Final Bracket'}</span>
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
                Back to Lobby
              </button>
            </div>
          </section>
        ) : activeMatch && activeMatch.playerA && activeMatch.playerB ? (
          /* ============================================================
           * ACTIVE PAIR VS SPOTLIGHT BANNER
           * ============================================================ */
          <section className="w-full max-w-5xl mx-auto rounded-3xl bg-gradient-to-r from-[#0c1f4a]/95 via-slate-900/95 to-[#4a0e22]/95 border-2 border-amber-400/55 shadow-[0_20px_60px_rgba(0,0,0,0.55)] p-4 sm:p-5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
              <div className="inline-flex items-center gap-2 text-amber-300 font-black text-xs sm:text-sm uppercase tracking-[0.16em]">
                <Swords className="w-4 h-4" />
                <span>
                  {activeMatch.roundLabel} · Match {activeMatch.matchNumber} of{' '}
                  {bracket.totalPlayableCount}
                </span>
              </div>

              {!isPeekMode && (
                <button
                  onClick={() => onRerollFighters(activeMatch.id)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold text-slate-100 flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Assign two new random 3D fighters"
                >
                  <Dices className="w-3.5 h-3.5 text-amber-300" />
                  <span>Randomize Fighters</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
              {/* LEFT STUDENT (BLUE CORNER) */}
              <div className="flex items-center gap-3.5 bg-sky-500/12 border border-sky-400/40 rounded-2xl p-3">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-sky-500/40 to-slate-950 border-2 border-sky-400 flex items-center justify-center overflow-hidden shrink-0">
                  {activeMatch.fighterA && (
                    <SumoCharacter
                      team="left"
                      character={activeMatch.fighterA}
                      size="icon"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                    Blue Corner · 1P
                  </div>
                  <div className="text-xl sm:text-2xl font-black italic uppercase tracking-tight text-white truncate">
                    {activeMatch.playerA.name}
                  </div>
                  <div className="text-xs font-bold text-slate-300 truncate flex items-center gap-1 mt-0.5">
                    <Sparkles className="w-3 h-3 text-sky-300 shrink-0" />
                    <span>{getFighterDisplayName(activeMatch.fighterA)}</span>
                  </div>
                </div>
              </div>

              {/* CENTER VS + START MATCH BUTTON */}
              <div className="flex flex-col items-center justify-center gap-2.5 px-2">
                <div className="w-12 h-12 rounded-full bg-gradient-to-b from-amber-300 to-orange-500 border-2 border-white shadow-[0_0_20px_rgba(251,191,36,0.5)] flex items-center justify-center text-slate-950 font-black italic text-lg">
                  VS
                </div>
                {!isPeekMode ? (
                  <button
                    onClick={() => onStartMatch(activeMatch)}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-slate-950 font-black text-sm sm:text-base uppercase tracking-wide shadow-[0_4px_0_#b45309,0_10px_24px_rgba(245,158,11,0.35)] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    <span>Start Match</span>
                  </button>
                ) : (
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                    In Progress
                  </span>
                )}
              </div>

              {/* RIGHT STUDENT (RED CORNER) */}
              <div className="flex items-center md:flex-row-reverse gap-3.5 bg-rose-500/12 border border-rose-400/40 rounded-2xl p-3">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-rose-500/40 to-slate-950 border-2 border-rose-400 flex items-center justify-center overflow-hidden shrink-0">
                  {activeMatch.fighterB && (
                    <SumoCharacter
                      team="right"
                      character={activeMatch.fighterB}
                      size="icon"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1 md:text-right">
                  <div className="text-[11px] font-black uppercase tracking-wider text-rose-300">
                    Red Corner · 2P
                  </div>
                  <div className="text-xl sm:text-2xl font-black italic uppercase tracking-tight text-white truncate">
                    {activeMatch.playerB.name}
                  </div>
                  <div className="text-xs font-bold text-slate-300 truncate flex items-center md:justify-end gap-1 mt-0.5">
                    <Sparkles className="w-3 h-3 text-rose-300 shrink-0" />
                    <span>{getFighterDisplayName(activeMatch.fighterB)}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* ============================================================
         * SYMMETRIC TOURNAMENT BRACKET TREE (LEFT -> FINAL <- RIGHT)
         * ============================================================ */}
        {(!bracket.champion || showFullBracketInChampion) && (
          <section className="w-full flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2 max-w-[1520px] w-full mx-auto mb-2.5 px-1">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                Tournament Bracket Chart
              </div>
              {!isPeekMode && !bracket.champion && (
                <div className="text-xs font-semibold text-slate-400">
                  Click any ready matchup card to spotlight it
                </div>
              )}
            </div>

            <div className="w-full overflow-x-auto pb-4">
              <div className="min-w-max mx-auto flex items-stretch justify-center gap-0 px-3 py-2">
                {/* LEFT CONFERENCE (Outer -> Center) */}
                {leftConferenceRounds.map((roundMatches, rIdx) => {
                  const roundLabel = roundMatches[0]?.roundLabel || `Round ${rIdx + 1}`;
                  return (
                    <div key={`left-r-${rIdx}`} className="flex items-stretch">
                      <div className="flex flex-col">
                        <div className="text-[10px] font-black uppercase tracking-widest text-sky-300/80 text-center mb-2.5">
                          {roundLabel}
                        </div>
                        <div className="flex-1 flex flex-col justify-around gap-3.5">
                          {roundMatches.map((match) => (
                            <div key={match.id} className="flex items-center">
                              <BracketMatchCard
                                match={match}
                                isActive={match.id === bracket.activeMatchId}
                                align="left"
                                onClick={
                                  !isPeekMode ? () => onSelectMatch(match.id) : undefined
                                }
                              />
                              {/* Connector stub going right */}
                              <div className="w-5 sm:w-7 h-0.5 bg-white/25 shrink-0" />
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Vertical pairing elbow bars between left columns */}
                      {rIdx < leftConferenceRounds.length - 1 && (
                        <div className="flex flex-col pt-6">
                          <div className="flex-1 flex flex-col justify-around">
                            {Array.from({ length: Math.max(1, roundMatches.length / 2) }).map(
                              (_, pairIdx) => (
                                <div
                                  key={`l-elbow-${rIdx}-${pairIdx}`}
                                  className="flex-1 flex items-center"
                                >
                                  <div className="w-4 sm:w-5 h-1/2 border-y-2 border-r-2 border-white/25 rounded-r-md" />
                                  <div className="w-4 sm:w-5 h-0.5 bg-white/25" />
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* CENTER CHAMPIONSHIP FINAL */}
                {finalMatch && (
                  <div className="flex flex-col justify-center items-center px-3 sm:px-5">
                    <div className="flex flex-col items-center mb-3">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-white shadow-[0_0_24px_rgba(251,191,36,0.45)] flex items-center justify-center text-slate-950 mb-1.5">
                        <Trophy className="w-6 h-6 stroke-[2.5]" />
                      </div>
                      <span className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-300">
                        Championship
                      </span>
                    </div>

                    <BracketMatchCard
                      match={finalMatch}
                      isActive={finalMatch.id === bracket.activeMatchId}
                      align="center"
                      onClick={
                        !isPeekMode ? () => onSelectMatch(finalMatch.id) : undefined
                      }
                    />

                    {/* Champion Podium Box */}
                    <div
                      className={`mt-3 w-[168px] sm:w-[184px] rounded-xl border-2 px-3 py-2 text-center transition-all ${
                        bracket.champion
                          ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
                          : 'border-dashed border-amber-400/30 bg-slate-900/50'
                      }`}
                    >
                      <div className="text-[10px] font-black uppercase tracking-widest text-amber-300 flex items-center justify-center gap-1">
                        <Crown className="w-3 h-3" />
                        <span>Champion</span>
                      </div>
                      <div
                        className={`text-sm font-black truncate mt-0.5 ${
                          bracket.champion ? 'text-white' : 'text-slate-500 italic'
                        }`}
                      >
                        {bracket.champion ? bracket.champion.name : 'Awaiting Winner'}
                      </div>
                    </div>
                  </div>
                )}

                {/* RIGHT CONFERENCE (Center -> Outer) */}
                {rightConferenceRounds.map((roundMatches, rIdx) => {
                  const roundLabel = roundMatches[0]?.roundLabel || `Round`;
                  return (
                    <div key={`right-r-${rIdx}`} className="flex items-stretch">
                      {/* Vertical pairing elbow bars between right columns */}
                      {rIdx > 0 && (
                        <div className="flex flex-col pt-6">
                          <div className="flex-1 flex flex-col justify-around">
                            {Array.from({ length: Math.max(1, roundMatches.length / 2) }).map(
                              (_, pairIdx) => (
                                <div
                                  key={`r-elbow-${rIdx}-${pairIdx}`}
                                  className="flex-1 flex items-center"
                                >
                                  <div className="w-4 sm:w-5 h-0.5 bg-white/25" />
                                  <div className="w-4 sm:w-5 h-1/2 border-y-2 border-l-2 border-white/25 rounded-l-md" />
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col">
                        <div className="text-[10px] font-black uppercase tracking-widest text-rose-300/80 text-center mb-2.5">
                          {roundLabel}
                        </div>
                        <div className="flex-1 flex flex-col justify-around gap-3.5">
                          {roundMatches.map((match) => (
                            <div key={match.id} className="flex items-center">
                              {/* Connector stub going left */}
                              <div className="w-5 sm:w-7 h-0.5 bg-white/25 shrink-0" />
                              <BracketMatchCard
                                match={match}
                                isActive={match.id === bracket.activeMatchId}
                                align="right"
                                onClick={
                                  !isPeekMode ? () => onSelectMatch(match.id) : undefined
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
