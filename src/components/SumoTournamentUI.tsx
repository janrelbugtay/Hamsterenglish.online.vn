import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Crown,
  Dices,
  FastForward,
  History,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DojoClass, getSavedClasses } from '../views/ClassRecord';
import {
  TournamentAdvancementEvent,
  TournamentBracketState,
  TournamentMatch,
  findMatchById,
  getFighterDisplayName,
  getTournamentMatchHistory,
} from '../utils/sumoTournament';
import {
  SavedTournamentEntry,
  deleteClassTournament,
  findSavedTournamentForClass,
  loadSavedTournaments,
  readLocalSavedTournaments,
} from '../lib/sumoTournamentPersistence';
import { SumoCharacter, SumoCharacterType } from './SumoStadiumEnvironment';
import { FullscreenButton } from './FullscreenButton';
import { announceTekkenVoice, playFightingSFX } from '../utils/fightingAudio';

/* ==========================================================================
 * 1. TOURNAMENT CLASS PICKER MODAL (Matches Name Picker's Class Integration)
 * ========================================================================== */

interface TournamentClassPickerModalProps {
  isOpen: boolean;
  userId?: string | null;
  savedTournaments?: Record<string, SavedTournamentEntry>;
  onClose: () => void;
  onConfirmRoster: (studentNames: string[], className: string, classId?: string) => void;
  onResumeSavedTournament?: (bracket: TournamentBracketState) => void;
  onDeleteSavedTournament?: (classKey: string) => void;
  onGoToClassRecord?: () => void;
}

export const TournamentClassPickerModal: React.FC<TournamentClassPickerModalProps> = ({
  isOpen,
  userId,
  savedTournaments: externalSavedTournaments,
  onClose,
  onConfirmRoster,
  onResumeSavedTournament,
  onDeleteSavedTournament,
  onGoToClassRecord,
}) => {
  const [savedClasses, setSavedClasses] = useState<DojoClass[]>([]);
  const [savedMap, setSavedMap] = useState<Record<string, SavedTournamentEntry>>({});
  const [tab, setTab] = useState<'classes' | 'manual'>('classes');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [studentSearch, setStudentSearch] = useState('');
  const [manualClassName, setManualClassName] = useState('Class Tournament');
  const [manualText, setManualText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const list = getSavedClasses(userId);
    setSavedClasses(list);
    setStudentSearch('');

    const immediateSaved = {
      ...readLocalSavedTournaments(userId),
      ...(externalSavedTournaments || {}),
    };
    setSavedMap(immediateSaved);

    loadSavedTournaments(userId)
      .then((merged) => {
        if (!cancelled) {
          setSavedMap((prev) => ({ ...prev, ...merged }));
        }
      })
      .catch(() => {});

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

    return () => {
      cancelled = true;
    };
  }, [isOpen, userId, externalSavedTournaments]);

  const activeClass = useMemo(
    () => savedClasses.find((c) => c.id === selectedClassId) || null,
    [savedClasses, selectedClassId]
  );

  const activeSavedTournament = useMemo(() => {
    if (tab === 'classes' && activeClass) {
      return findSavedTournamentForClass(savedMap, activeClass.id, activeClass.name);
    }
    return null;
  }, [tab, activeClass, savedMap]);

  const savedCustomTournaments = useMemo(
    () =>
      Object.values(savedMap)
        .filter((entry) => !entry.classId)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 8),
    [savedMap]
  );

  const handleClearSaved = async (classKey: string) => {
    setSavedMap((prev) => {
      const next = { ...prev };
      delete next[classKey];
      return next;
    });
    if (onDeleteSavedTournament) {
      onDeleteSavedTournament(classKey);
    } else {
      await deleteClassTournament(classKey, userId).catch(() => {});
    }
  };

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
                      const clsSaved = findSavedTournamentForClass(savedMap, cls.id, cls.name);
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
                            {clsSaved && (
                              <div
                                className={`text-[11px] font-extrabold truncate mt-0.5 ${
                                  clsSaved.championName
                                    ? 'text-amber-600'
                                    : clsSaved.completedPlayableCount > 0
                                    ? 'text-emerald-600'
                                    : 'text-indigo-600'
                                }`}
                              >
                                {clsSaved.championName
                                  ? `Champion: ${clsSaved.championName}`
                                  : clsSaved.completedPlayableCount > 0
                                  ? `Saved · ${clsSaved.completedPlayableCount}/${clsSaved.totalPlayableCount} matches`
                                  : 'Saved pairing ready'}
                              </div>
                            )}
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
                      {activeSavedTournament && onResumeSavedTournament && (
                        <div className="mb-3 p-3 rounded-xl bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 text-white border border-indigo-400/40 flex flex-wrap items-center justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
                              <Trophy className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {activeSavedTournament.championName
                                  ? 'Saved Tournament Complete'
                                  : 'Saved Match Pairing'}
                              </span>
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-white truncate mt-0.5">
                              {activeSavedTournament.championName
                                ? `Champion: ${activeSavedTournament.championName}`
                                : activeSavedTournament.nextMatchSummary
                                ? `Up Next: ${activeSavedTournament.nextMatchSummary}`
                                : `${activeSavedTournament.participantCount} students paired`}
                            </div>
                            <div className="text-[11px] font-semibold text-sky-200/85 tabular-nums">
                              {activeSavedTournament.completedPlayableCount} /{' '}
                              {activeSavedTournament.totalPlayableCount} matches completed
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                onResumeSavedTournament(activeSavedTournament.bracket)
                              }
                              className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-slate-950" />
                              <span>Resume</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleClearSaved(activeSavedTournament.classKey)}
                              className="p-2 rounded-lg bg-white/10 hover:bg-rose-500/80 text-slate-200 hover:text-white transition-colors cursor-pointer"
                              title="Clear saved pairing for this class"
                              aria-label="Clear saved pairing for this class"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <div className="font-black text-slate-900 text-base flex items-center gap-2">
                            <span>{activeClass.icon || '🏫'}</span>
                            <span>{activeClass.name}</span>
                          </div>
                          <div className="text-xs font-semibold text-slate-500">
                            Uncheck any absent students before building a new bracket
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
              {savedCustomTournaments.length > 0 && onResumeSavedTournament && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">
                    Saved Custom Tournaments
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {savedCustomTournaments.map((entry) => (
                      <div
                        key={entry.classKey}
                        className="inline-flex items-center gap-1 rounded-xl bg-white border border-indigo-200 pl-3 pr-1.5 py-1.5 shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => onResumeSavedTournament(entry.bracket)}
                          className="text-left flex items-center gap-2 cursor-pointer group"
                        >
                          <Play className="w-3.5 h-3.5 text-indigo-600 fill-indigo-600 shrink-0" />
                          <span className="text-xs font-black text-slate-900 group-hover:text-indigo-700">
                            {entry.className}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                            ({entry.completedPlayableCount}/{entry.totalPlayableCount})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleClearSaved(entry.classKey)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete saved custom tournament"
                          aria-label="Delete saved custom tournament"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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
                  Supports 2 to 64 students. Match pairings are saved automatically as you play.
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
                {Math.floor(selectedNames.length / 2)} Round 1{' '}
                {Math.floor(selectedNames.length / 2) === 1 ? 'match' : 'matches'} · Pairings
                auto-save per class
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
            {tab === 'classes' && activeSavedTournament && onResumeSavedTournament ? (
              <>
                <button
                  disabled={!canStart}
                  onClick={() => {
                    if (!canStart) return;
                    const title = activeClass
                      ? activeClass.name
                      : manualClassName.trim() || 'Class Tournament';
                    onConfirmRoster(selectedNames, title, activeClass?.id);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 disabled:opacity-45 disabled:cursor-not-allowed text-indigo-900 font-black text-sm transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>New Bracket ({selectedNames.length})</span>
                </button>
                <button
                  onClick={() => onResumeSavedTournament(activeSavedTournament.bracket)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm sm:text-base shadow-[0_4px_0_#b45309] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Resume Saved Pairing</span>
                </button>
              </>
            ) : (
              <button
                disabled={!canStart}
                onClick={() => {
                  if (!canStart) return;
                  const title =
                    tab === 'classes' && activeClass
                      ? activeClass.name
                      : manualClassName.trim() || 'Class Tournament';
                  onConfirmRoster(
                    selectedNames,
                    title,
                    tab === 'classes' ? activeClass?.id : undefined
                  );
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-black text-sm sm:text-base shadow-[0_4px_0_#b45309] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2"
              >
                <Trophy className="w-4 h-4 stroke-[2.5]" />
                <span>Create Tournament ({selectedNames.length})</span>
              </button>
            )}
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
 * 3. FIT-TO-SCREEN SYMMETRIC TOURNAMENT BRACKET + ARENA PAIRING STAGE
 * ========================================================================== */

interface SumoTournamentBracketStageProps {
  bracket: TournamentBracketState;
  advancementEvent?: TournamentAdvancementEvent | null;
  soundMuted?: boolean;
  onToggleSoundMute?: () => void;
  isPeekMode?: boolean;
  onClearAdvancement?: () => void;
  onSelectMatch: (matchId: string) => void;
  onRerollFighters: (matchId: string) => void;
  onSaveTournament?: () => Promise<void> | void;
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
  rowIndex: number;
}

interface BracketEdge {
  id: string;
  fromId: string;
  toId: string;
  side: 'left' | 'right' | 'final';
  d: string;
  isCompleted: boolean;
  isFromActive: boolean;
  isAdvancingNow: boolean;
}

function computeFitBracketLayout(
  bracket: TournamentBracketState,
  viewportW: number,
  viewportH: number
) {
  const R = bracket.totalRounds;
  const maxSideRows = Math.max(
    1,
    ...bracket.rounds.slice(0, Math.max(1, R - 1)).map((round) => {
      const l = round.filter((m) => m.side === 'left').length;
      const r = round.filter((m) => m.side === 'right').length;
      return Math.max(l, r);
    })
  );

  const isLarge = R >= 5 || maxSideRows >= 6;
  const isMedium = !isLarge && (R === 4 || maxSideRows >= 4);

  const CARD_W = isLarge ? 196 : isMedium ? 216 : R === 3 ? 242 : 272;
  const COL_GAP = isLarge ? 20 : isMedium ? 30 : R === 3 ? 44 : 60;
  const HEADER_H = 34;
  const PAD_X = isLarge ? 14 : 22;
  const PAD_Y = 20;

  const totalCols = R <= 1 ? 1 : 2 * R - 1;
  const centerCol = R <= 1 ? 0 : R - 1;
  const canvasW = PAD_X * 2 + totalCols * CARD_W + (totalCols - 1) * COL_GAP;

  // Match virtual canvas height to real viewport aspect ratio so the bracket fills
  // the screen cleanly with big, legible cards and zero wasted empty space.
  const safeW = Math.max(640, viewportW);
  const safeH = Math.max(320, viewportH);
  const targetCanvasH = (safeH / safeW) * canvasW;
  const targetContentH = Math.max(260, targetCanvasH - PAD_Y * 2 - HEADER_H);

  const ROW_GAP = isLarge ? 10 : isMedium ? 14 : 20;
  const idealCardH = Math.floor(
    (targetContentH - Math.max(0, maxSideRows - 1) * ROW_GAP) / maxSideRows
  );
  const minCardH = isLarge ? 64 : isMedium ? 72 : 82;
  const maxCardH = isLarge ? 82 : isMedium ? 96 : 110;
  const CARD_H = Math.max(minCardH, Math.min(maxCardH, idealCardH));

  const naturalContentH =
    maxSideRows * CARD_H + Math.max(0, maxSideRows - 1) * ROW_GAP;
  const minContentH = Math.max(
    naturalContentH,
    Math.min(targetContentH, naturalContentH * 1.15)
  );
  const canvasH = PAD_Y * 2 + HEADER_H + minContentH;

  const getColX = (colIndex: number) => PAD_X + colIndex * (CARD_W + COL_GAP);

  const nodeMap = new Map<string, PositionedNode>();
  const colHeaders: Array<{
    colIndex: number;
    x: number;
    label: string;
    tone: 'left' | 'right' | 'center';
  }> = [];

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
        rowIndex: 0,
      });
      colHeaders.push({ colIndex: 0, x, label: 'Championship', tone: 'center' });
    }
  } else {
    const usableTop = PAD_Y + HEADER_H;

    // Position Left and Right conferences as strictly independent symmetric trees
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
            const step = minContentH / matches.length;
            return usableTop + step * (idx + 0.5);
          }

          // Align exactly to direct children on the SAME side from previous round
          const children = bracket.rounds[r - 1]
            .filter((c) => c.side === side && c.nextMatchId === match.id)
            .map((c) => nodeMap.get(c.id))
            .filter((n): n is PositionedNode => Boolean(n));

          if (children.length > 0) {
            return children.reduce((acc, c) => acc + c.centerY, 0) / children.length;
          }

          const step = minContentH / matches.length;
          return usableTop + step * (idx + 0.5);
        });

        // Guarantee zero vertical overlap while preserving centered symmetry
        const minPitch = CARD_H + 8;
        for (let i = 1; i < desiredCenters.length; i++) {
          if (desiredCenters[i] - desiredCenters[i - 1] < minPitch) {
            desiredCenters[i] = desiredCenters[i - 1] + minPitch;
          }
        }
        const maxBottom = canvasH - PAD_Y - CARD_H / 2;
        if (
          desiredCenters.length > 0 &&
          desiredCenters[desiredCenters.length - 1] > maxBottom
        ) {
          const overflow = desiredCenters[desiredCenters.length - 1] - maxBottom;
          for (let i = 0; i < desiredCenters.length; i++) {
            desiredCenters[i] = Math.max(
              usableTop + CARD_H / 2,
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
            rowIndex: idx,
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
      const centerY = usableTop + minContentH / 2;
      nodeMap.set(finalMatch.id, {
        match: finalMatch,
        x,
        y: centerY - CARD_H / 2,
        centerY,
        colIndex: centerCol,
        rowIndex: 0,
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
    COL_GAP,
    canvasW,
    canvasH,
    nodeMap,
    nodes: Array.from(nodeMap.values()),
    colHeaders,
    isCompactCard: isLarge,
    isMediumCard: isMedium,
  };
}

export const SumoTournamentBracketStage: React.FC<SumoTournamentBracketStageProps> = ({
  bracket,
  advancementEvent = null,
  soundMuted = false,
  onToggleSoundMute,
  isPeekMode = false,
  onClearAdvancement,
  onSelectMatch,
  onRerollFighters,
  onSaveTournament,
  onShuffleBracket,
  onStartMatch,
  onChangeClass,
  onExitTournament,
  onClosePeek,
}) => {
  const [showFullBracketInChampion, setShowFullBracketInChampion] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [isSavingNow, setIsSavingNow] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const savedFeedbackTimerRef = useRef<number | null>(null);
  const [cutscenePhase, setCutscenePhase] = useState<'idle' | 'advancing' | 'spotlight'>('idle');
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 1360, height: 580 });

  const activeMatch = useMemo(
    () => findMatchById(bracket, bracket.activeMatchId),
    [bracket]
  );

  const matchHistory = useMemo(() => getTournamentMatchHistory(bracket), [bracket]);

  useEffect(() => {
    return () => {
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
    };
  }, []);

  const handleManualSave = async () => {
    if (isSavingNow) return;
    setIsSavingNow(true);
    try {
      await onSaveTournament?.();
      setJustSaved(true);
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
      savedFeedbackTimerRef.current = window.setTimeout(() => {
        setJustSaved(false);
      }, 1800);
    } finally {
      setIsSavingNow(false);
    }
  };

  // Measure available bracket viewport so the entire symmetric tree scales cleanly with ZERO scrollbars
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
    }, 1350);

    const t2 = window.setTimeout(() => {
      setCutscenePhase('idle');
      onClearAdvancement?.();
    }, 3100);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [advancementEvent?.id, isPeekMode, soundMuted]);

  const layout = useMemo(
    () => computeFitBracketLayout(bracket, viewportSize.width, viewportSize.height),
    [bracket, viewportSize.width, viewportSize.height]
  );

  // Compute exact orthogonal SVG connectors between every match and its parent match
  const edges = useMemo<BracketEdge[]>(() => {
    const result: BracketEdge[] = [];
    const { CARD_W, CARD_H, COL_GAP, nodeMap } = layout;

    for (const node of layout.nodes) {
      const m = node.match;
      if (!m.nextMatchId) continue;
      const parent = nodeMap.get(m.nextMatchId);
      if (!parent) continue;

      const isLeftToRight = node.x < parent.x;
      const x1 = isLeftToRight ? node.x + CARD_W : node.x;
      const y1 = node.centerY;

      const x2 = isLeftToRight ? parent.x : parent.x + CARD_W;
      // Exact slot center alignment: top half = 25% of card height, bottom half = 75%
      let y2 = parent.centerY;
      if (parent.match.side === 'final') {
        y2 = isLeftToRight
          ? parent.y + CARD_H * 0.25
          : parent.y + CARD_H * 0.75;
      } else if (parent.match.isBye) {
        y2 = parent.y + CARD_H * 0.25;
      } else {
        y2 =
          m.nextSlot === 'A'
            ? parent.y + CARD_H * 0.25
            : parent.y + CARD_H * 0.75;
      }

      // Hug neatly to the gap adjacent to the parent when spanning an empty skipped column
      const horizontalSpan = Math.abs(x2 - x1);
      const midX =
        horizontalSpan > COL_GAP * 1.5
          ? x2 + (isLeftToRight ? -COL_GAP * 0.5 : COL_GAP * 0.5)
          : (x1 + x2) / 2;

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
        side: m.side,
        d,
        isCompleted: m.status === 'completed',
        isFromActive: m.id === bracket.activeMatchId,
        isAdvancingNow,
      });
    }

    return result;
  }, [layout, advancementEvent, cutscenePhase, bracket.activeMatchId]);

  // Uniform fit-to-screen scale (zero scrollbars, maximum legibility)
  const fitScale = useMemo(() => {
    const padW = Math.max(200, viewportSize.width - 14);
    const padH = Math.max(180, viewportSize.height - 14);
    const raw = Math.min(padW / layout.canvasW, padH / layout.canvasH);
    return Math.min(1.22, Math.max(0.35, raw));
  }, [viewportSize, layout.canvasW, layout.canvasH]);

  const totalCols = bracket.totalRounds <= 1 ? 1 : 2 * bracket.totalRounds - 1;
  const nameFontClass = layout.isCompactCard
    ? 'text-[13px] leading-tight'
    : layout.isMediumCard
    ? 'text-[14.5px] leading-tight'
    : 'text-[16px] leading-tight';

  return (
    <div
      id="game-container"
      className="w-full h-[100dvh] max-h-[100dvh] bg-[#0a1636] text-white flex flex-col font-sans relative overflow-hidden select-none"
    >
      {/* Compositor-only Arena & Bracket Animations */}
      <style>{`
        @keyframes bracketBeamFlow {
          0% { stroke-dashoffset: 320; opacity: 0.45; }
          30% { opacity: 1; }
          100% { stroke-dashoffset: 0; opacity: 1; }
        }
        .bracket-beam-animate {
          stroke-dasharray: 320;
          stroke-dashoffset: 0;
          animation: bracketBeamFlow 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes bracketActiveDash {
          from { stroke-dashoffset: 28; }
          to { stroke-dashoffset: 0; }
        }
        .bracket-active-dash {
          stroke-dasharray: 8 6;
          animation: bracketActiveDash 0.85s linear infinite;
        }
        @keyframes bracketCardDealIn {
          0% { opacity: 0; transform: translateY(10px) scale(0.94); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        .bracket-card-deal {
          animation: bracketCardDealIn 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @keyframes bracketActiveHalo {
          0%, 100% { box-shadow: 0 0 0 2px rgba(251,191,36,0.95), 0 0 24px rgba(251,191,36,0.55); }
          50% { box-shadow: 0 0 0 3px rgba(254,240,138,1), 0 0 36px rgba(251,191,36,0.85); }
        }
        .bracket-active-halo {
          animation: bracketActiveHalo 1.9s ease-in-out infinite;
        }
        @keyframes bracketSlotImpact {
          0% { transform: scale(1.06); background-color: rgba(251,191,36,0.65); }
          100% { transform: scale(1); background-color: rgba(251,191,36,0.28); }
        }
        .bracket-slot-impact {
          animation: bracketSlotImpact 0.65s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes matchupSlideFromLeft {
          0% { opacity: 0; transform: translateX(-22px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes matchupSlideFromRight {
          0% { opacity: 0; transform: translateX(22px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        .matchup-enter-left {
          animation: matchupSlideFromLeft 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .matchup-enter-right {
          animation: matchupSlideFromRight 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        @keyframes startBtnSheen {
          0% { transform: translateX(-140%) skewX(-20deg); }
          45%, 100% { transform: translateX(260%) skewX(-20deg); }
        }
        .start-btn-sheen {
          animation: startBtnSheen 2.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .bracket-beam-animate,
          .bracket-active-dash,
          .bracket-card-deal,
          .bracket-active-halo,
          .bracket-slot-impact,
          .matchup-enter-left,
          .matchup-enter-right,
          .start-btn-sheen {
            animation: none !important;
          }
        }
      `}</style>

      {/* Vibrant Royal Championship Stadium Backdrop (Blue Left / Gold Center / Crimson Right) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(251,191,36,0.13) 0%, rgba(15,34,82,0.5) 48%, rgba(8,18,46,0.96) 100%), linear-gradient(90deg, rgba(14,74,158,0.42) 0%, rgba(12,26,64,0.2) 44%, rgba(12,26,64,0.2) 56%, rgba(159,18,57,0.38) 100%)',
        }}
      />

      {/* ============================================================
       * 1. SLIM TOP CONTROL BAR
       * ============================================================ */}
      <header className="relative z-30 w-full px-3 sm:px-5 py-2 border-b border-sky-300/20 bg-[#07112b]/85 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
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
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Lobby</span>
            </button>
          )}

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-b from-amber-300 to-amber-500 text-slate-950 flex items-center justify-center shadow-[0_0_16px_rgba(251,191,36,0.45)] shrink-0">
              <Trophy className="w-4 h-4 stroke-[2.6]" />
            </div>
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-base font-black tracking-wide truncate text-white">
                {bracket.className} Tournament
              </h1>
              <span className="hidden md:inline text-xs font-bold text-sky-200/80 tabular-nums whitespace-nowrap">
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
                type="button"
                onClick={handleManualSave}
                disabled={isSavingNow}
                className={`px-3 py-1.5 rounded-lg border font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  justSaved
                    ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-200'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/40 text-white'
                }`}
                title="Save tournament pairing and match history (also auto-saves automatically)"
              >
                {justSaved ? (
                  <Check className="w-3.5 h-3.5 text-emerald-300 stroke-[3]" />
                ) : (
                  <Save className="w-3.5 h-3.5 text-emerald-300" />
                )}
                <span className="hidden sm:inline">
                  {isSavingNow ? 'Saving...' : justSaved ? 'Saved!' : 'Save'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                title="View saved match history for this class"
              >
                <History className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">
                  History{matchHistory.length > 0 ? ` (${matchHistory.length})` : ''}
                </span>
              </button>
              <button
                onClick={onChangeClass}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden sm:inline">Change Class</span>
              </button>
            </>
          )}
          {onToggleSoundMute && (
            <button
              type="button"
              onClick={onToggleSoundMute}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-colors cursor-pointer"
              title={soundMuted ? 'Unmute Tournament Music' : 'Mute Tournament Music'}
              aria-label={soundMuted ? 'Unmute Tournament Music' : 'Mute Tournament Music'}
            >
              {soundMuted ? (
                <VolumeX className="w-4 h-4 text-rose-300" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-300" />
              )}
            </button>
          )}
          <FullscreenButton
            targetId="game-container"
            className="!p-1.5 !rounded-lg !bg-white/10 hover:!bg-white/20 !text-white !border !border-white/20"
          />
        </div>
      </header>

      {/* ============================================================
       * 2. GRAND CHAMPION CEREMONY OR HIGH-VISIBILITY PAIRING STAGE + BRACKET
       * ============================================================ */}
      {bracket.champion && !showFullBracketInChampion ? (
        <div className="relative z-20 flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6">
          <section className="w-full max-w-3xl rounded-3xl bg-gradient-to-b from-[#132557]/95 via-[#0e1c42]/95 to-[#08112b]/95 border-2 border-amber-400/80 shadow-[0_24px_80px_rgba(245,158,11,0.3)] p-6 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-300">
            <div className="inline-flex items-center gap-2 text-amber-300 font-black text-xs sm:text-sm uppercase tracking-[0.22em] mb-2">
              <Crown className="w-5 h-5" />
              <span>Tournament Champion</span>
            </div>

            <h2 className="text-4xl sm:text-6xl font-black italic uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-300 to-orange-400 drop-shadow-[0_4px_18px_rgba(245,158,11,0.45)]">
              {bracket.champion.name}
            </h2>
            <p className="text-sm sm:text-base font-bold text-sky-100/90 mt-1">
              {bracket.className} Champion · {bracket.participants.length} Students
            </p>

            {bracket.championFighter && (
              <div className="my-5 flex flex-col items-center">
                <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-3xl bg-gradient-to-b from-amber-400/25 via-indigo-900/70 to-slate-950 border-2 border-amber-400/70 shadow-[0_0_44px_rgba(251,191,36,0.35)] flex items-center justify-center overflow-hidden">
                  <SumoCharacter
                    team="left"
                    character={bracket.championFighter}
                    size="hero"
                    isWinner
                    className="!w-full !h-full"
                  />
                </div>
                <span className="mt-2 text-xs font-bold text-amber-200">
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
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer flex items-center gap-2"
              >
                <Trophy className="w-4 h-4 text-amber-300" />
                <span>View Final Bracket</span>
              </button>
              <button
                onClick={onChangeClass}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-sm sm:text-base transition-colors cursor-pointer"
              >
                Choose Another Class
              </button>
              <button
                onClick={onExitTournament}
                className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-slate-100 font-bold text-sm sm:text-base transition-colors cursor-pointer"
              >
                Lobby
              </button>
            </div>
          </section>
        </div>
      ) : (
        <>
          {/* HIGH-VISIBILITY ACTIVE PAIRING SPOTLIGHT BANNER */}
          {bracket.champion && showFullBracketInChampion ? (
            <div className="relative z-20 w-full px-4 py-2.5 bg-amber-400/15 border-b border-amber-400/40 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-amber-200 font-black text-base">
                <Crown className="w-5 h-5 text-amber-300" />
                <span>Champion: {bracket.champion.name}</span>
              </div>
              <button
                onClick={() => setShowFullBracketInChampion(false)}
                className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm cursor-pointer"
              >
                Back to Champion Ceremony
              </button>
            </div>
          ) : activeMatch && activeMatch.playerA && activeMatch.playerB ? (
            <div
              className={`relative z-20 w-full px-3 sm:px-6 py-2.5 sm:py-3 border-b-2 transition-colors shrink-0 overflow-hidden ${
                cutscenePhase === 'spotlight'
                  ? 'border-amber-300 shadow-[0_8px_36px_rgba(251,191,36,0.3)]'
                  : 'border-sky-300/25 shadow-[0_8px_28px_rgba(2,6,23,0.45)]'
              }`}
              style={{
                background:
                  cutscenePhase === 'spotlight'
                    ? 'linear-gradient(90deg, #0b3b8c 0%, #1d4ed8 32%, #78350f 50%, #be123c 68%, #7f1030 100%)'
                    : 'linear-gradient(90deg, #0b2f73 0%, #154296 34%, #101b3d 50%, #991339 66%, #6b0d28 100%)',
              }}
            >
              <div className="max-w-[1640px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
                {/* BLUE CORNER — HUGE VISIBLE NAME */}
                <div
                  key={`left-${activeMatch.id}`}
                  className="matchup-enter-left flex items-center justify-end gap-3 sm:gap-4 min-w-0"
                >
                  <div className="min-w-0 text-right">
                    <div className="text-[11px] sm:text-xs font-extrabold tracking-wider text-sky-200/95 truncate">
                      Blue Corner · {getFighterDisplayName(activeMatch.fighterA)}
                    </div>
                    <div
                      className="text-xl sm:text-3xl lg:text-[2.15rem] font-black italic tracking-tight text-white drop-shadow-[0_3px_10px_rgba(2,6,23,0.85)] leading-[1.08] truncate"
                      title={activeMatch.playerA.name}
                    >
                      {activeMatch.playerA.name}
                    </div>
                  </div>
                  <div className="w-13 h-13 sm:w-[66px] sm:h-[66px] rounded-2xl bg-gradient-to-br from-sky-400/50 via-blue-900/80 to-slate-950 border-2 border-sky-300 shadow-[0_0_20px_rgba(56,189,248,0.45)] flex items-center justify-center overflow-hidden shrink-0">
                    {activeMatch.fighterA && (
                      <SumoCharacter
                        team="left"
                        character={activeMatch.fighterA}
                        size="icon"
                      />
                    )}
                  </div>
                </div>

                {/* CENTER VS + START MATCH ACTION */}
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div className="text-[11px] font-black tracking-[0.16em] text-amber-200 uppercase tabular-nums whitespace-nowrap">
                    {activeMatch.roundLabel} · Match {activeMatch.matchNumber} /{' '}
                    {bracket.totalPlayableCount}
                  </div>
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    {!isPeekMode && (
                      <button
                        onClick={() => onRerollFighters(activeMatch.id)}
                        className="w-10 h-10 rounded-xl bg-white/12 hover:bg-white/25 border border-white/25 text-amber-300 transition-all active:scale-95 cursor-pointer flex items-center justify-center"
                        title="Randomize Fighters"
                        aria-label="Randomize Fighters"
                      >
                        <Dices className="w-5 h-5" />
                      </button>
                    )}

                    {!isPeekMode ? (
                      <button
                        onClick={() => {
                          onClearAdvancement?.();
                          onStartMatch(activeMatch);
                        }}
                        className={`relative overflow-hidden px-5 sm:px-7 py-2.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 text-slate-950 font-black text-sm sm:text-base uppercase tracking-wider shadow-[0_4px_0_#b45309,0_0_28px_rgba(251,191,36,0.55)] active:translate-y-0.5 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                          cutscenePhase === 'spotlight'
                            ? 'scale-105 ring-2 ring-white'
                            : ''
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="start-btn-sheen pointer-events-none absolute inset-y-0 w-10 bg-white/45 blur-[2px]"
                        />
                        <Play className="w-4 h-4 fill-slate-950 relative z-10" />
                        <span className="relative z-10">Start Match</span>
                      </button>
                    ) : (
                      <div className="px-4 py-2 rounded-xl bg-amber-400/20 border border-amber-300/60 text-amber-200 font-black text-xs sm:text-sm uppercase tracking-wider">
                        VS · Match {activeMatch.matchNumber}
                      </div>
                    )}
                  </div>
                </div>

                {/* RED CORNER — HUGE VISIBLE NAME */}
                <div
                  key={`right-${activeMatch.id}`}
                  className="matchup-enter-right flex items-center justify-start gap-3 sm:gap-4 min-w-0"
                >
                  <div className="w-13 h-13 sm:w-[66px] sm:h-[66px] rounded-2xl bg-gradient-to-br from-rose-400/50 via-rose-900/80 to-slate-950 border-2 border-rose-300 shadow-[0_0_20px_rgba(251,113,133,0.45)] flex items-center justify-center overflow-hidden shrink-0">
                    {activeMatch.fighterB && (
                      <SumoCharacter
                        team="right"
                        character={activeMatch.fighterB}
                        size="icon"
                      />
                    )}
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-[11px] sm:text-xs font-extrabold tracking-wider text-rose-200/95 truncate">
                      Red Corner · {getFighterDisplayName(activeMatch.fighterB)}
                    </div>
                    <div
                      className="text-xl sm:text-3xl lg:text-[2.15rem] font-black italic tracking-tight text-white drop-shadow-[0_3px_10px_rgba(2,6,23,0.85)] leading-[1.08] truncate"
                      title={activeMatch.playerB.name}
                    >
                      {activeMatch.playerB.name}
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
                <div className="px-6 py-2.5 rounded-2xl bg-[#07112b]/95 border-2 border-amber-300 shadow-[0_14px_44px_rgba(251,191,36,0.5)] backdrop-blur-md flex items-center gap-3 whitespace-nowrap">
                  {cutscenePhase === 'advancing' ? (
                    <>
                      <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
                      <span className="text-sm sm:text-base font-black uppercase tracking-wider text-amber-200">
                        {advancementEvent.winner.name} advances
                        {advancementEvent.toRoundLabel
                          ? ` to ${advancementEvent.toRoundLabel}`
                          : ''}
                        !
                      </span>
                    </>
                  ) : activeMatch?.playerA && activeMatch?.playerB ? (
                    <>
                      <Swords className="w-5 h-5 text-amber-300 shrink-0" />
                      <span className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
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
                      top: '12px',
                      width: `${layout.CARD_W}px`,
                    }}
                    className={`absolute text-center text-[13px] font-black uppercase tracking-[0.16em] truncate ${
                      hdr.tone === 'center'
                        ? 'text-amber-300 drop-shadow-[0_2px_8px_rgba(251,191,36,0.45)]'
                        : hdr.tone === 'left'
                        ? 'text-sky-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {hdr.label}
                  </div>
                ))}

                {/* Exact Orthogonal SVG Connectors + Active Energy Flow + Winner Gold Beams */}
                <svg
                  width={layout.canvasW}
                  height={layout.canvasH}
                  className="pointer-events-none absolute inset-0 overflow-visible"
                >
                  <defs>
                    <filter id="goldGlow" x="-40%" y="-40%" width="180%" height="180%">
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {edges.map((edge) => {
                    const baseStroke = edge.isCompleted
                      ? '#fbbf24'
                      : edge.side === 'left'
                      ? 'rgba(56, 189, 248, 0.52)'
                      : edge.side === 'right'
                      ? 'rgba(251, 113, 133, 0.52)'
                      : 'rgba(251, 191, 36, 0.55)';

                    return (
                      <g key={edge.id}>
                        <path
                          d={edge.d}
                          fill="none"
                          stroke={baseStroke}
                          strokeWidth={edge.isCompleted ? 3 : 2}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />

                        {/* Animated pulse showing where the currently UP NEXT match winner will advance */}
                        {edge.isFromActive && !edge.isAdvancingNow && (
                          <path
                            d={edge.d}
                            fill="none"
                            stroke="#fde047"
                            strokeWidth={3}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="bracket-active-dash"
                          />
                        )}

                        {/* Winner Advancement Cutscene Beam + Traveling Golden Comet Orb */}
                        {edge.isAdvancingNow && (
                          <>
                            <path
                              d={edge.d}
                              fill="none"
                              stroke="#fef08a"
                              strokeWidth={5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              filter="url(#goldGlow)"
                              className="bracket-beam-animate"
                            />
                            <circle r="6" fill="#ffffff" filter="url(#goldGlow)">
                              <animateMotion
                                dur="0.95s"
                                repeatCount="1"
                                fill="freeze"
                                path={edge.d}
                              />
                            </circle>
                          </>
                        )}
                      </g>
                    );
                  })}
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
                          top: `${finalNode.y - 68}px`,
                          width: `${layout.CARD_W}px`,
                        }}
                        className="absolute flex flex-col items-center pointer-events-none"
                      >
                        <div className="w-13 h-13 rounded-2xl bg-gradient-to-b from-amber-200 via-amber-400 to-amber-500 border-2 border-white shadow-[0_0_28px_rgba(251,191,36,0.65)] flex items-center justify-center text-slate-950">
                          <Trophy className="w-6 h-6 stroke-[2.6]" />
                        </div>
                      </div>

                      <div
                        style={{
                          left: `${finalNode.x}px`,
                          top: `${finalNode.y + layout.CARD_H + 14}px`,
                          width: `${layout.CARD_W}px`,
                        }}
                        className={`absolute rounded-xl border-2 px-3 py-2 text-center transition-all ${
                          bracket.champion
                            ? 'border-amber-300 bg-gradient-to-b from-amber-400/30 to-amber-600/20 shadow-[0_0_28px_rgba(251,191,36,0.5)]'
                            : 'border-amber-300/45 bg-[#12224d]/90'
                        }`}
                      >
                        <div className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-300 flex items-center justify-center gap-1.5">
                          <Crown className="w-3.5 h-3.5" />
                          <span>Champion</span>
                        </div>
                        <div
                          className={`text-[15px] font-black truncate mt-0.5 ${
                            bracket.champion ? 'text-white' : 'text-sky-200/50 italic'
                          }`}
                        >
                          {bracket.champion ? bracket.champion.name : 'Awaiting Winner'}
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Uniform Positioned Match Rectangles */}
                {layout.nodes.map((node) => {
                  const m = node.match;
                  const isActive = m.id === bracket.activeMatchId;
                  const isReady = m.status === 'ready';
                  const isCompleted = m.status === 'completed';
                  const isBye = m.isBye;
                  const isLeftSide = m.side === 'left';
                  const isRightSide = m.side === 'right';
                  const isFinalNode = m.side === 'final';
                  const clickable = isReady && !isPeekMode;

                  const isReceivingWinner =
                    cutscenePhase === 'advancing' &&
                    advancementEvent?.toMatchId === m.id;
                  const isSpotlightedNow =
                    cutscenePhase === 'spotlight' && isActive;

                  // Staggered deal-in delay from outer columns toward Grand Final
                  const distFromOuter = isLeftSide
                    ? node.colIndex
                    : isRightSide
                    ? Math.max(0, totalCols - 1 - node.colIndex)
                    : bracket.totalRounds - 1;
                  const dealDelayMs = distFromOuter * 65 + node.rowIndex * 22;

                  const renderSlot = (slot: 'A' | 'B') => {
                    const player = slot === 'A' ? m.playerA : m.playerB;
                    const isWinner =
                      isCompleted &&
                      ((slot === 'A' && m.winnerSide === 'left') ||
                        (slot === 'B' && m.winnerSide === 'right'));
                    const isLoser = isCompleted && !isBye && Boolean(player) && !isWinner;
                    const isFlashingSlot =
                      isReceivingWinner && advancementEvent?.toSlot === slot;

                    if (isBye && slot === 'B') {
                      return (
                        <div className="flex items-center justify-between gap-1.5 px-2.5 flex-1 min-h-0 bg-sky-400/12 text-sky-200">
                          <span className="text-[11px] font-black uppercase tracking-[0.14em] truncate">
                            Lucky Bye
                          </span>
                          <span className="text-[10px] font-extrabold text-amber-300 shrink-0">
                            Auto →
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div
                        className={`flex items-center justify-between gap-1.5 px-2.5 flex-1 min-h-0 transition-all ${
                          slot === 'A'
                            ? isActive
                              ? 'border-b border-amber-300/45'
                              : isLeftSide
                              ? 'border-b border-sky-300/25'
                              : isRightSide
                              ? 'border-b border-rose-300/25'
                              : 'border-b border-amber-300/30'
                            : ''
                        } ${
                          isFlashingSlot
                            ? 'bracket-slot-impact text-amber-50'
                            : isWinner
                            ? 'bg-emerald-500/28 text-emerald-100'
                            : isLoser
                            ? 'bg-slate-950/35 text-slate-400/80 line-through'
                            : isActive
                            ? slot === 'A'
                              ? 'bg-sky-500/22 text-white'
                              : 'bg-rose-500/22 text-white'
                            : player
                            ? 'text-white'
                            : 'text-slate-300/50 italic'
                        }`}
                      >
                        <span
                          className={`truncate font-black tracking-tight ${nameFontClass}`}
                          title={player?.name || (isBye ? 'Waiting for winner' : 'Waiting')}
                        >
                          {player
                            ? player.name
                            : isBye
                            ? `R${Math.max(1, m.roundIndex)} Winner`
                            : '—'}
                        </span>

                        {isWinner && !isBye && (
                          <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        )}
                      </div>
                    );
                  };

                  // Distinct, vibrant conference color system (60-30-10 discipline)
                  const cardSurfaceClass = isSpotlightedNow
                    ? 'border-amber-200 bg-[#1a2c5b] bracket-active-halo scale-[1.06] z-30'
                    : isReceivingWinner
                    ? 'border-amber-300 ring-2 ring-amber-300 bg-[#192b59] shadow-[0_0_28px_rgba(251,191,36,0.75)] scale-[1.04] z-20'
                    : isActive
                    ? 'border-amber-300 bg-[#172854] bracket-active-halo z-20'
                    : isFinalNode
                    ? 'border-amber-300/75 bg-gradient-to-b from-[#1e2d5a] to-[#141f42] shadow-[0_6px_22px_rgba(251,191,36,0.22)] z-10'
                    : isBye
                    ? isLeftSide
                      ? 'border-sky-300/60 border-dashed bg-[#10295a]/90 z-10'
                      : 'border-rose-300/60 border-dashed bg-[#3a1637]/90 z-10'
                    : isReady
                    ? isLeftSide
                      ? 'border-sky-400/85 bg-gradient-to-b from-[#163675] to-[#112859] hover:border-amber-300 hover:scale-[1.03] shadow-[0_4px_14px_rgba(14,165,233,0.22)] z-10'
                      : 'border-rose-400/85 bg-gradient-to-b from-[#4d1839] to-[#36112b] hover:border-amber-300 hover:scale-[1.03] shadow-[0_4px_14px_rgba(244,63,94,0.22)] z-10'
                    : isCompleted
                    ? 'border-emerald-400/65 bg-[#102a46] z-10'
                    : isLeftSide
                    ? 'border-sky-300/30 bg-[#102047]/92 z-10'
                    : 'border-rose-300/30 bg-[#2a1432]/92 z-10';

                  return (
                    <div
                      key={`${bracket.id}-${m.id}`}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${layout.CARD_W}px`,
                        height: `${layout.CARD_H}px`,
                        animationDelay: `${dealDelayMs}ms`,
                      }}
                      className={`bracket-card-deal absolute ${
                        isActive || isSpotlightedNow ? 'z-30' : 'z-10'
                      }`}
                    >
                      {/* Clean floating UP NEXT eyebrow ABOVE the card (never overlaps student names!) */}
                      {isActive && (
                        <div className="pointer-events-none absolute -top-[18px] left-1/2 -translate-x-1/2 px-2.5 py-[1px] rounded-t-md bg-amber-300 text-slate-950 text-[10px] font-black uppercase tracking-[0.16em] whitespace-nowrap shadow-[0_-2px_12px_rgba(251,191,36,0.55)]">
                          Up Next
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={!clickable}
                        onClick={clickable ? () => onSelectMatch(m.id) : undefined}
                        className={`w-full h-full rounded-xl overflow-hidden border-2 text-left flex flex-col transition-transform duration-150 ${cardSurfaceClass} ${
                          clickable ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {renderSlot('A')}
                        {renderSlot('B')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Saved Match History Modal */}
      {showHistoryModal && (
        <div
          className="fixed inset-0 z-[140] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[82dvh] rounded-3xl bg-[#0d1c44] border-2 border-sky-300/35 shadow-[0_28px_80px_rgba(2,6,23,0.7)] flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#07112b] border-b border-sky-300/20 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/50 text-amber-300 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-black uppercase tracking-wide truncate">
                    {bracket.className} — Match History
                  </h2>
                  <p className="text-xs font-semibold text-sky-200/80 tabular-nums">
                    {matchHistory.length} / {bracket.totalPlayableCount} matches saved automatically
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
                aria-label="Close match history"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
              {matchHistory.length === 0 ? (
                <div className="py-12 text-center">
                  <Trophy className="w-10 h-10 text-amber-300/40 mx-auto mb-3" />
                  <p className="text-sm font-bold text-sky-100">No matches completed yet</p>
                  <p className="text-xs font-semibold text-sky-200/65 mt-1">
                    Every finished match and winner is saved automatically here for this class.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {[...matchHistory].reverse().map((item) => {
                    const leftWon = item.winnerSide === 'left';
                    const timeStr = new Date(item.completedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-[#12265a]/90 border border-sky-300/20 p-3 sm:p-3.5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-wider text-sky-200/80">
                          <span>
                            {item.roundLabel} · Match {item.matchNumber}
                          </span>
                          <span className="tabular-nums text-sky-300/75">{timeStr}</span>
                        </div>

                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
                          <div
                            className={`rounded-xl px-2.5 py-2 border ${
                              leftWon
                                ? 'bg-emerald-500/20 border-emerald-400/60'
                                : 'bg-slate-950/35 border-white/10 opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`text-sm font-black truncate ${
                                  leftWon ? 'text-emerald-100' : 'text-slate-300 line-through'
                                }`}
                              >
                                {item.playerAName}
                              </span>
                              {leftWon && (
                                <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] font-bold text-sky-200/80 tabular-nums mt-0.5 truncate">
                              {getFighterDisplayName(item.fighterA)} · {item.hpA} HP ·{' '}
                              {item.pointsA} pts
                            </div>
                          </div>

                          <span className="text-xs font-black text-amber-300 uppercase">vs</span>

                          <div
                            className={`rounded-xl px-2.5 py-2 border ${
                              !leftWon
                                ? 'bg-emerald-500/20 border-emerald-400/60'
                                : 'bg-slate-950/35 border-white/10 opacity-75'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`text-sm font-black truncate ${
                                  !leftWon ? 'text-emerald-100' : 'text-slate-300 line-through'
                                }`}
                              >
                                {item.playerBName}
                              </span>
                              {!leftWon && (
                                <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] font-bold text-rose-200/80 tabular-nums mt-0.5 truncate">
                              {getFighterDisplayName(item.fighterB)} · {item.hpB} HP ·{' '}
                              {item.pointsB} pts
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
