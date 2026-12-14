import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  Check,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Trash2,
  X,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { ViewState } from '../types';
import {
  WHATS_NEW_BANNER_PRESETS,
  WHATS_NEW_CATEGORY_LABELS,
  WHATS_NEW_DESTINATION_OPTIONS,
  WhatsNewCategory,
  WhatsNewDraftInput,
  WhatsNewItem,
  isValidCustomImageUrl,
  resolveBannerImageSrc,
} from '../lib/whatsNewStore';

interface WhatsNewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  updates: WhatsNewItem[];
  isLoading: boolean;
  sessionNewIds: Set<string>;
  isAdmin: boolean;
  onNavigate?: (view: ViewState) => void;
  onSaveUpdate: (
    draft: WhatsNewDraftInput
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteUpdate: (id: string) => Promise<{ ok: boolean; error?: string }>;
}

type CategoryFilter = 'all' | WhatsNewCategory;

const FILTER_TABS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'new-game', label: 'New Games' },
  { id: 'improvement', label: 'Improvements' },
  { id: 'announcement', label: 'Announcements' },
];

function formatReleaseDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function UpdateBannerPreview({
  src,
  alt,
  categoryLabel,
}: {
  src: string;
  alt: string;
  categoryLabel: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="relative aspect-video w-full bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 flex flex-col items-center justify-center p-4 text-center">
        <ImageIcon className="w-8 h-8 text-indigo-300/70 mb-2" strokeWidth={1.75} />
        <span className="text-xs font-semibold text-indigo-200/80">{categoryLabel}</span>
      </div>
    );
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/55 via-slate-950/15 to-transparent" />
    </div>
  );
}

const EMPTY_DRAFT: WhatsNewDraftInput = {
  title: '',
  summary: '',
  category: 'new-game',
  highlights: ['', ''],
  imagePresetId: 'whats-missing',
  imageUrl: '',
  targetView: 'flashcards-match',
  ctaLabel: 'Try It',
  isPinned: false,
};

export function WhatsNewDrawer({
  isOpen,
  onClose,
  updates,
  isLoading,
  sessionNewIds,
  isAdmin,
  onNavigate,
  onSaveUpdate,
  onDeleteUpdate,
}: WhatsNewDrawerProps) {
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>('all');
  const [mode, setMode] = useState<'feed' | 'composer'>('feed');
  const [draft, setDraft] = useState<WhatsNewDraftInput>(EMPTY_DRAFT);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Reset transient UI state when drawer closes
  useEffect(() => {
    if (!isOpen) {
      setConfirmDeleteId(null);
      setFormError(null);
      setMode('feed');
    }
  }, [isOpen]);

  // Escape key closes drawer (or returns from composer to feed first)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode === 'composer') {
          setMode('feed');
          setFormError(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, mode, onClose]);

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  const filteredUpdates = useMemo(() => {
    if (activeFilter === 'all') return updates;
    return updates.filter((u) => u.category === activeFilter);
  }, [updates, activeFilter]);

  const openCreateComposer = () => {
    setDraft({ ...EMPTY_DRAFT, highlights: ['', ''] });
    setFormError(null);
    setMode('composer');
  };

  const openEditComposer = (item: WhatsNewItem) => {
    setDraft({
      id: item.id,
      title: item.title,
      summary: item.summary,
      category: item.category,
      highlights: item.highlights.length > 0 ? [...item.highlights] : [''],
      imagePresetId: item.imagePresetId || 'whats-missing',
      imageUrl: item.imageUrl || '',
      targetView: item.targetView || '',
      ctaLabel: item.ctaLabel || 'Try It',
      isPinned: Boolean(item.isPinned),
      publishedAt: item.publishedAt,
    });
    setFormError(null);
    setMode('composer');
  };

  const handleHighlightChange = (idx: number, val: string) => {
    setDraft((prev) => {
      const next = [...prev.highlights];
      next[idx] = val.slice(0, 160);
      return { ...prev, highlights: next };
    });
  };

  const handleAddHighlightRow = () => {
    setDraft((prev) => {
      if (prev.highlights.length >= 6) return prev;
      return { ...prev, highlights: [...prev.highlights, ''] };
    });
  };

  const handleRemoveHighlightRow = (idx: number) => {
    setDraft((prev) => {
      const next = prev.highlights.filter((_, i) => i !== idx);
      return { ...prev, highlights: next.length > 0 ? next : [''] };
    });
  };

  const handleSubmitComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!draft.title.trim()) {
      setFormError('Please enter a title for the update.');
      return;
    }
    if (!draft.summary.trim()) {
      setFormError('Please enter a short summary.');
      return;
    }
    if (draft.imageUrl && !isValidCustomImageUrl(draft.imageUrl)) {
      setFormError('Custom image URL must start with https:// (or leave blank to use the selected banner).');
      return;
    }

    setIsSaving(true);
    const res = await onSaveUpdate(draft);
    setIsSaving(false);

    if (!res.ok) {
      setFormError(res.error || 'Could not publish update.');
      return;
    }

    setMode('feed');
    setActiveFilter('all');
    setToastMessage(draft.id ? 'Update saved.' : 'New update published.');
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    const res = await onDeleteUpdate(id);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (!res.ok) {
      setFormError(res.error || 'Could not delete update.');
      return;
    }
    setToastMessage('Update deleted.');
  };

  const handleTryIt = (targetView?: ViewState) => {
    if (!targetView || !onNavigate) return;
    onNavigate(targetView);
    onClose();
  };

  const previewBannerSrc = resolveBannerImageSrc({
    imagePresetId: draft.imagePresetId,
    imageUrl: draft.imageUrl,
  });

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="What's New updates"
        >
          {/* Backdrop Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
          />

          {/* Right Slide-Over Panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[448px] h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
          >
            {/* Top Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {mode === 'composer' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('feed');
                      setFormError(null);
                    }}
                    aria-label="Back to updates list"
                    className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ArrowLeft size={18} />
                  </button>
                ) : (
                  <div className="w-8 h-8 rounded-xl bg-brand-purple/10 dark:bg-brand-purple/20 text-brand-purple dark:text-purple-300 flex items-center justify-center shrink-0">
                    <Bell size={17} />
                  </div>
                )}

                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                    {mode === 'composer'
                      ? draft.id
                        ? 'Edit Update'
                        : 'Post New Update'
                      : "What's New"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug tabular-nums">
                    {mode === 'composer'
                      ? 'Visible to all teachers and students'
                      : `${updates.length} release${updates.length === 1 ? '' : 's'} & highlights`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAdmin && mode === 'feed' && (
                  <button
                    type="button"
                    onClick={openCreateComposer}
                    className="px-3 py-1.5 rounded-lg bg-brand-purple hover:bg-brand-purple/90 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <Plus size={14} strokeWidth={2.5} />
                    <span>Post Update</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close What's New panel"
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Category Filter Bar (Feed Mode Only) */}
            {mode === 'feed' && (
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 overflow-x-auto no-scrollbar">
                  {FILTER_TABS.map((tab) => {
                    const isActive = activeFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveFilter(tab.id)}
                        className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                          isActive
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Inline Status Toast / Error Banner */}
            <AnimatePresence>
              {toastMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mx-5 mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2 shrink-0"
                >
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>{toastMessage}</span>
                </motion.div>
              )}
              {formError && mode === 'feed' && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mx-5 mt-3 px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2 shrink-0"
                >
                  <span className="flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{formError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormError(null)}
                    className="p-0.5 hover:opacity-75 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body Content: Feed vs. Admin Composer */}
            {mode === 'feed' ? (
              <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-5">
                {isLoading && updates.length === 0 ? (
                  <div className="space-y-4">
                    {[1, 2].map((skeleton) => (
                      <div
                        key={skeleton}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-pulse"
                      >
                        <div className="aspect-video bg-slate-200 dark:bg-slate-800" />
                        <div className="p-4 space-y-2.5">
                          <div className="h-3 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
                          <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                          <div className="h-3.5 w-full bg-slate-200 dark:bg-slate-800 rounded" />
                          <div className="h-3.5 w-5/6 bg-slate-200 dark:bg-slate-800 rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredUpdates.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
                      <Bell size={22} />
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-sm font-bold text-slate-800 dark:text-slate-100">
                        No updates in this category yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Switch back to All to view recent releases and classroom highlights.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveFilter('all')}
                      className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer transition hover:opacity-90"
                    >
                      Show All Updates
                    </button>
                  </div>
                ) : (
                  filteredUpdates.map((item) => {
                    const isNewlySeen = sessionNewIds.has(item.id);
                    const bannerSrc = resolveBannerImageSrc(item);
                    const categoryLabel =
                      WHATS_NEW_CATEGORY_LABELS[item.category] || 'Update';
                    const isDeletingThis = deletingId === item.id;
                    const isConfirmingDelete = confirmDeleteId === item.id;

                    return (
                      <article
                        key={item.id}
                        className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                      >
                        {/* 16:9 Rich Visual Preview */}
                        <UpdateBannerPreview
                          src={bannerSrc}
                          alt={item.title}
                          categoryLabel={categoryLabel}
                        />

                        {/* Card Details */}
                        <div className="p-4 space-y-3">
                          {/* Quiet Unboxed Metadata Line */}
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-slate-500 dark:text-slate-400">
                              <span
                                className={`font-semibold ${
                                  item.category === 'new-game'
                                    ? 'text-brand-purple dark:text-purple-300'
                                    : item.category === 'improvement'
                                    ? 'text-blue-600 dark:text-blue-300'
                                    : 'text-amber-600 dark:text-amber-300'
                                }`}
                              >
                                {categoryLabel}
                              </span>
                              <span aria-hidden="true">·</span>
                              <time className="tabular-nums">
                                {formatReleaseDate(item.publishedAt)}
                              </time>
                              {item.isPinned && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                                    <Pin size={11} />
                                    Pinned
                                  </span>
                                </>
                              )}
                              {isNewlySeen && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-bold text-brand-purple dark:text-purple-300">
                                    New
                                  </span>
                                </>
                              )}
                            </div>

                            {/* Admin Edit/Delete Controls for Live Published Updates */}
                            {isAdmin && !item.isBuiltIn && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditComposer(item)}
                                  title="Edit update"
                                  aria-label={`Edit ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-brand-purple hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteId(isConfirmingDelete ? null : item.id)
                                  }
                                  title="Delete update"
                                  aria-label={`Delete ${item.title}`}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Inline Delete Confirmation */}
                          {isConfirmingDelete && (
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/80 flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                                Delete this update?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  disabled={isDeletingThis}
                                  className="px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelete(item.id)}
                                  disabled={isDeletingThis}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                >
                                  {isDeletingThis && <Loader2 size={12} className="animate-spin" />}
                                  <span>Delete</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Title & Summary */}
                          <div className="space-y-1">
                            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              {item.title}
                            </h3>
                            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                              {item.summary}
                            </p>
                          </div>

                          {/* Bullet Highlights */}
                          {item.highlights.length > 0 && (
                            <ul className="space-y-1.5 pt-0.5">
                              {item.highlights.map((bullet, bIdx) => (
                                <li
                                  key={`${item.id}-b-${bIdx}`}
                                  className="flex items-start gap-2 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-snug"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-purple/75 dark:bg-purple-400 shrink-0"
                                  />
                                  <span>{bullet}</span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {/* Try It Action Button */}
                          {item.targetView && onNavigate && (
                            <div className="pt-1.5">
                              <button
                                type="button"
                                onClick={() => handleTryIt(item.targetView)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-purple hover:bg-brand-purple/90 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                              >
                                <span>{item.ctaLabel || 'Try It'}</span>
                                <ArrowRight size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            ) : (
              /* Admin Composer Mode */
              <form
                onSubmit={handleSubmitComposer}
                className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-4"
              >
                {formError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Title */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Update Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={draft.title}
                    onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g. New Phonics Race Mode"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-purple"
                  />
                </div>

                {/* Category + Pin Toggle */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Category
                    </label>
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          category: e.target.value as WhatsNewCategory,
                        }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-purple"
                    >
                      <option value="new-game">New Game</option>
                      <option value="improvement">Improvement</option>
                      <option value="announcement">Announcement</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Placement
                    </span>
                    <label className="h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.isPinned)}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, isPinned: e.target.checked }))
                        }
                        className="w-4 h-4 accent-brand-purple rounded cursor-pointer"
                      />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Pin to top
                      </span>
                    </label>
                  </div>
                </div>

                {/* Summary */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Summary
                    </label>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {draft.summary.length}/320
                    </span>
                  </div>
                  <textarea
                    required
                    rows={3}
                    maxLength={320}
                    value={draft.summary}
                    onChange={(e) => setDraft((p) => ({ ...p, summary: e.target.value }))}
                    placeholder="Briefly describe what's new for teachers and students..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-purple resize-none"
                  />
                </div>

                {/* Bullet Highlights */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Bullet Highlights (up to 6)
                    </label>
                    {draft.highlights.length < 6 && (
                      <button
                        type="button"
                        onClick={handleAddHighlightRow}
                        className="text-xs font-semibold text-brand-purple dark:text-purple-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>Add bullet</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {draft.highlights.map((h, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={160}
                          value={h}
                          onChange={(e) => handleHighlightChange(idx, e.target.value)}
                          placeholder={`Highlight ${idx + 1}`}
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-purple"
                        />
                        {draft.highlights.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveHighlightRow(idx)}
                            aria-label={`Remove highlight ${idx + 1}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Image Selection: Built-in Studio Banners + Optional Custom HTTPS URL */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Preview Image
                  </label>

                  {/* Live 16:9 Preview */}
                  <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <UpdateBannerPreview
                      src={previewBannerSrc}
                      alt={draft.title || 'Update preview'}
                      categoryLabel={WHATS_NEW_CATEGORY_LABELS[draft.category]}
                    />
                  </div>

                  {/* Preset Gallery */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    {WHATS_NEW_BANNER_PRESETS.map((preset) => {
                      const selected =
                        !draft.imageUrl?.trim() && draft.imagePresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              imagePresetId: preset.id,
                              imageUrl: '',
                            }))
                          }
                          title={preset.label}
                          className={`relative aspect-video rounded-lg overflow-hidden border-2 transition cursor-pointer ${
                            selected
                              ? 'border-brand-purple ring-2 ring-brand-purple/30'
                              : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={preset.src}
                            alt={preset.label}
                            className="w-full h-full object-cover"
                          />
                          {selected && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-brand-purple text-white flex items-center justify-center shadow">
                              <Check size={10} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="url"
                    maxLength={500}
                    value={draft.imageUrl || ''}
                    onChange={(e) => setDraft((p) => ({ ...p, imageUrl: e.target.value }))}
                    placeholder="Or paste custom https:// image URL (optional)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-purple"
                  />
                </div>

                {/* Try It Button Target + Custom Label */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Try It Destination
                    </label>
                    <select
                      value={draft.targetView || ''}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          targetView: e.target.value as ViewState | '',
                        }))
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-purple"
                    >
                      {WHATS_NEW_DESTINATION_OPTIONS.map((opt) => (
                        <option key={opt.value || 'none'} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Button Label
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      disabled={!draft.targetView}
                      value={draft.ctaLabel || ''}
                      onChange={(e) => setDraft((p) => ({ ...p, ctaLabel: e.target.value }))}
                      placeholder="Try It"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-purple disabled:opacity-50"
                    />
                  </div>
                </div>

                {/* Submit / Cancel Footer */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('feed');
                      setFormError(null);
                    }}
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-brand-purple hover:bg-brand-purple/90 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 shadow-sm"
                  >
                    {isSaving && <Loader2 size={14} className="animate-spin" />}
                    <span>{draft.id ? 'Save Changes' : 'Publish Update'}</span>
                  </button>
                </div>
              </form>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
