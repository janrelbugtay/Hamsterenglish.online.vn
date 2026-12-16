import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  ListChecks,
  ToggleLeft,
  TextCursorInput,
  Shuffle,
  AlignLeft,
  Layers,
  MessageSquare,
  ArrowLeftRight,
  FileText,
  Globe,
  Lock,
  X,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  PanelLeft,
} from 'lucide-react';
import { ViewState } from '../types';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { persistUserGameToCloudAndCache } from '../utils/platformCache';
import {
  SetupCurriculumHeader,
  SmartQuestionInput,
  SmartOptionInput,
} from '../components/SetupSmartControls';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { FullscreenButton } from '../components/FullscreenButton';
import {
  AnswerContentMode,
  getInstantCartoonPng,
  fetchRecommendedCartoonPng,
  parseOptionContent,
  formatOptionContent,
  normalizeKeyword,
} from '../utils/mediaAndPresets';
import {
  UniversalQuestionType,
  UniversalGameItem,
  UNIVERSAL_FORMAT_LIST,
  getFormatMeta,
  scrambleWordLetters,
  scrambleSentenceTokens,
  createBlankUniversalItem,
  convertUniversalItemFormat,
  hydrateUniversalItemsFromGame,
  compileUniversalGamePayload,
} from '../utils/universalGameAdapter';

interface UniversalGameCreatorProps {
  onViewChange: (view: ViewState, data?: any) => void;
  initialGame?: any;
}

interface MediaTarget {
  itemId: string;
  field: 'image' | 'frontMedia' | 'backMedia' | 'option';
  optionIndex?: number;
  initialQuery: string;
}

const FORMAT_ICONS: Record<UniversalQuestionType, React.ReactNode> = {
  'multiple-choice': <ListChecks size={15} />,
  'true-false': <ToggleLeft size={15} />,
  'fill-blank': <TextCursorInput size={15} />,
  anagram: <Shuffle size={15} />,
  'arrange-words': <AlignLeft size={15} />,
  flashcard: <Layers size={15} />,
  'single-answer': <MessageSquare size={15} />,
};

const FORMAT_ICON_STYLES: Record<UniversalQuestionType, string> = {
  'multiple-choice': 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
  'true-false': 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
  'fill-blank': 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
  anagram: 'bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400',
  'arrange-words': 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400',
  flashcard: 'bg-pink-50 dark:bg-pink-950/60 text-pink-600 dark:text-pink-400',
  'single-answer': 'bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400',
};

function getItemPreviewText(item: UniversalGameItem): string {
  if (item.type === 'anagram') {
    const word = (item.anagramWord || '').trim();
    const clue = parseOptionContent(item.prompt || '').text.trim();
    if (word && clue) return `${word} — ${clue}`;
    return word || clue || '';
  }
  if (item.type === 'arrange-words') {
    return (item.targetSentence || '').trim() || parseOptionContent(item.prompt || '').text.trim();
  }
  if (item.type === 'fill-blank') {
    return (
      (item.fullSentence || '').trim() ||
      parseOptionContent(item.prompt || '').text.trim() ||
      (item.blankWord || '').trim()
    );
  }
  if (item.type === 'flashcard') {
    const front = parseOptionContent(item.frontText ?? item.prompt ?? '').text.trim();
    const back = parseOptionContent(item.backText ?? '').text.trim();
    if (front && back) return `${front} / ${back}`;
    return front || back || '';
  }
  if (item.type === 'single-answer') {
    return (
      parseOptionContent(item.prompt || '').text.trim() ||
      (item.singleAnswer || '').trim()
    );
  }
  return parseOptionContent(item.prompt || '').text.trim();
}

function getItemThumbnail(item: UniversalGameItem): string | null {
  if (item.type === 'flashcard') {
    return item.frontMedia || item.image || item.backMedia || null;
  }
  if (item.image) return item.image;
  const parsedPrompt = parseOptionContent(item.prompt || '');
  return parsedPrompt.imageUrl || null;
}

export function UniversalGameCreator({
  onViewChange,
  initialGame,
}: UniversalGameCreatorProps) {
  const { user } = useAuth();

  const preferredInitialType: UniversalQuestionType = useMemo(() => {
    const requested = initialGame?.preferredFormat as UniversalQuestionType | undefined;
    if (requested && UNIVERSAL_FORMAT_LIST.some((f) => f.type === requested)) {
      return requested;
    }
    return 'multiple-choice';
  }, [initialGame?.preferredFormat]);

  const [topic, setTopic] = useState<string>(() => {
    const raw = initialGame?.topic || initialGame?.title || initialGame?.name || '';
    return raw === 'New Game' ? '' : raw;
  });
  const [classLevel, setClassLevel] = useState<string>(
    () => initialGame?.classLevel || initialGame?.className || ''
  );
  const [folderId, setFolderId] = useState<string>(() => initialGame?.folderId || '');
  const [contentMode, setContentMode] = useState<AnswerContentMode>(() => {
    if (initialGame?.contentMode === 'photo' || initialGame?.contentMode === 'photos_gifs') {
      return 'photos_gifs';
    }
    if (initialGame?.contentMode === 'both') return 'both';
    return 'words';
  });

  const [items, setItems] = useState<UniversalGameItem[]>(() => {
    if (
      initialGame &&
      (initialGame.universalItems ||
        initialGame.questions ||
        initialGame.customQuestions ||
        initialGame.cards ||
        initialGame.sentences)
    ) {
      return hydrateUniversalItemsFromGame(initialGame);
    }
    return [
      createBlankUniversalItem(preferredInitialType, 0),
      createBlankUniversalItem(preferredInitialType, 1),
      createBlankUniversalItem(preferredInitialType, 2),
    ];
  });

  // Focused Studio UI State
  const [activeItemId, setActiveItemId] = useState<string>(() => items[0]?.id || '');
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedGameId, setSavedGameId] = useState<string | null>(() =>
    initialGame?.id && !String(initialGame.id).startsWith('sample-')
      ? String(initialGame.id)
      : null
  );

  // Modals
  const [mediaTarget, setMediaTarget] = useState<MediaTarget | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkFormat, setBulkFormat] = useState<UniversalQuestionType>('multiple-choice');
  const [reshuffleSeeds, setReshuffleSeeds] = useState<Record<string, number>>({});

  const sidebarRowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Keep activeItemId valid whenever items change
  useEffect(() => {
    if (items.length === 0) return;
    if (!items.some((it) => it.id === activeItemId)) {
      setActiveItemId(items[0].id);
    }
  }, [items, activeItemId]);

  const activeIndex = useMemo(() => {
    const idx = items.findIndex((it) => it.id === activeItemId);
    return idx >= 0 ? idx : 0;
  }, [items, activeItemId]);

  const activeItem = items[activeIndex] || items[0];
  const activeFormatMeta = getFormatMeta(activeItem?.type);

  // Keyboard navigation between questions (Alt + ArrowUp / ArrowDown)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      if (e.key === 'ArrowUp' && activeIndex > 0) {
        e.preventDefault();
        setActiveItemId(items[activeIndex - 1].id);
      } else if (e.key === 'ArrowDown' && activeIndex < items.length - 1) {
        e.preventDefault();
        setActiveItemId(items[activeIndex + 1].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, items]);

  // Keep newly focused item visible in sidebar list
  useEffect(() => {
    if (!activeItemId) return;
    const node = sidebarRowRefs.current[activeItemId];
    if (node) {
      node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeItemId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const updateItem = (itemId: string, updater: (prev: UniversalGameItem) => UniversalGameItem) => {
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? updater(item) : item))
    );
  };

  const handleAddItem = (type: UniversalQuestionType) => {
    const newItem = createBlankUniversalItem(type, items.length);
    setItems((prev) => [...prev, newItem]);
    setActiveItemId(newItem.id);
    setIsMobileSidebarOpen(false);
  };

  const handleChangeItemFormat = (itemId: string, targetType: UniversalQuestionType) => {
    updateItem(itemId, (prev) => convertUniversalItemFormat(prev, targetType));
  };

  const handleDuplicateItem = (itemId: string) => {
    const idx = items.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const source = items[idx];
    const clone: UniversalGameItem = {
      ...JSON.parse(JSON.stringify(source)),
      id: `uitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setItems((prev) => {
      const copy = [...prev];
      const currentIdx = copy.findIndex((i) => i.id === itemId);
      if (currentIdx === -1) return [...copy, clone];
      copy.splice(currentIdx + 1, 0, clone);
      return copy;
    });
    setActiveItemId(clone.id);
  };

  const handleDeleteItem = (itemId: string) => {
    if (items.length <= 1) {
      showToast('Keep at least 1 question.');
      return;
    }
    const idx = items.findIndex((i) => i.id === itemId);
    const remaining = items.filter((i) => i.id !== itemId);
    setItems(remaining);
    if (activeItemId === itemId && remaining.length > 0) {
      const nextIndex = Math.min(Math.max(0, idx), remaining.length - 1);
      setActiveItemId(remaining[nextIndex].id);
    }
  };

  const handleMoveItem = (itemId: string, direction: -1 | 1) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === itemId);
      if (idx === -1) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleApplyModeToAll = async (mode: AnswerContentMode) => {
    setContentMode(mode);

    if (mode === 'words') {
      setItems((prev) =>
        prev.map((item) => ({
          ...item,
          image: null,
          frontMedia: '',
          backMedia: '',
          options: (item.options || []).map((opt) => parseOptionContent(opt).text || opt),
        }))
      );
      showToast('Switched to Words Only');
      return;
    }

    showToast('Generating images...');

    const updated = await Promise.all(
      items.map(async (item) => {
        const next = { ...item };

        const primaryKeyword = normalizeKeyword(
          item.anagramWord ||
            item.blankWord ||
            item.frontText ||
            item.singleAnswer ||
            item.prompt ||
            ''
        );

        if (primaryKeyword && !next.image) {
          const found =
            getInstantCartoonPng(primaryKeyword) ||
            (await fetchRecommendedCartoonPng(primaryKeyword));
          if (found) {
            next.image = found;
          }
        }

        if (item.type === 'flashcard') {
          if (item.frontText?.trim() && !next.frontMedia) {
            const foundF =
              getInstantCartoonPng(item.frontText) ||
              (await fetchRecommendedCartoonPng(item.frontText));
            if (foundF) next.frontMedia = foundF;
          }
          if (item.backText?.trim() && !next.backMedia) {
            const foundB =
              getInstantCartoonPng(item.backText) ||
              (await fetchRecommendedCartoonPng(item.backText));
            if (foundB) next.backMedia = foundB;
          }
        }

        if (item.type === 'multiple-choice') {
          const newOpts = await Promise.all(
            (item.options || []).map(async (rawOpt) => {
              const parsed = parseOptionContent(rawOpt);
              let imgUrl = parsed.imageUrl;
              if (!imgUrl && parsed.text.trim()) {
                imgUrl =
                  getInstantCartoonPng(parsed.text) ||
                  (await fetchRecommendedCartoonPng(parsed.text));
              }
              if (!imgUrl) return rawOpt;
              return mode === 'photos_gifs'
                ? imgUrl
                : formatOptionContent(parsed.text, imgUrl, 'both');
            })
          );
          next.options = newOpts;
        }

        return next;
      })
    );

    setItems(updated);
    showToast('Images updated!');
  };

  const buildCurrentGamePayload = (isPublic: boolean) => {
    const now = new Date().toISOString();
    const compiled = compileUniversalGamePayload(items);
    const gameTitle = topic.trim() || 'Classroom Game';

    const rawPayload: any = {
      name: gameTitle,
      title: gameTitle,
      topic: topic.trim() || gameTitle,
      className: classLevel.trim(),
      classLevel: classLevel.trim(),
      folderId: folderId || '',
      gameType: 'universal-creator',
      originalGameType: 'universal-creator',
      isUniversalGame: true,
      contentMode,
      universalItems: compiled.universalItems,
      questions: compiled.questions,
      customQuestions: compiled.customQuestions,
      sentences: compiled.sentences,
      customSentences: compiled.customSentences,
      cards: compiled.cards,
      isPublic: Boolean(isPublic),
      publishedAt: isPublic ? initialGame?.publishedAt || now : null,
      userId: user ? user.uid : 'guest-user',
      creatorName: user?.displayName || user?.email?.split('@')[0] || 'Teacher',
      creatorEmail: user?.email || '',
      updatedAt: now,
    };

    return JSON.parse(JSON.stringify(rawPayload));
  };

  const hasValidItems = useMemo(() => {
    return items.some((item) => {
      if (item.type === 'anagram') return Boolean(item.anagramWord?.trim() || item.prompt?.trim());
      if (item.type === 'arrange-words') return Boolean(item.targetSentence?.trim() || item.prompt?.trim());
      if (item.type === 'fill-blank')
        return Boolean(
          item.fullSentence?.trim() || item.prompt?.trim() || item.blankWord?.trim()
        );
      if (item.type === 'flashcard') {
        return Boolean(
          item.frontText?.trim() ||
            item.backText?.trim() ||
            item.frontMedia?.trim() ||
            item.backMedia?.trim()
        );
      }
      return Boolean(item.prompt?.trim() || item.image || (item.options || []).some((o) => o.trim()));
    });
  }, [items]);

  const handleSaveButtonClick = () => {
    if (!hasValidItems) {
      showToast('Please add at least one question first.');
      return;
    }
    setShowPublishModal(true);
  };

  const confirmSaveGame = async (isPublic: boolean) => {
    setShowPublishModal(false);
    setIsSaving(true);
    try {
      const cleanPayload = buildCurrentGamePayload(isPublic);
      const result = await persistUserGameToCloudAndCache(db, user, cleanPayload, {
        existingGame: initialGame,
        candidateId: savedGameId,
      });

      setSavedGameId(result.id);
      showToast(isPublic ? 'Game saved & published!' : 'Game saved!');
    } catch (err) {
      console.error('Error saving game:', err);
      showToast('Saved locally!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkImport = () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      showToast('Paste at least one line.');
      return;
    }

    const imported: UniversalGameItem[] = lines.map((line, idx) => {
      const parts = line
        .split(/\||;|\t/)
        .map((p) => p.trim())
        .filter(Boolean);

      const base = createBlankUniversalItem(bulkFormat, items.length + idx);

      if (bulkFormat === 'anagram') {
        const word = (parts[0] || 'EXAMPLE').toUpperCase();
        const clue = parts[1] || '';
        return {
          ...base,
          anagramWord: word,
          prompt: clue,
          image: getInstantCartoonPng(word),
          options: [word],
          answerIndex: 0,
        };
      }

      if (bulkFormat === 'arrange-words') {
        const sentence = parts[0] || line;
        return {
          ...base,
          targetSentence: sentence,
          prompt: sentence,
          options: sentence.split(/\s+/).filter(Boolean),
          answerIndex: 0,
        };
      }

      if (bulkFormat === 'fill-blank') {
        const sentence = parts[0] || line;
        const words = sentence.split(/\s+/).filter(Boolean);
        const blankWord =
          parts[1] ||
          (words.length > 0 ? words[words.length - 1].replace(/[.,!?]+$/, '') : 'word');
        const distractors = parts.slice(2, 5);
        while (distractors.length < 3) {
          distractors.push(`Option ${distractors.length + 2}`);
        }
        return {
          ...base,
          fullSentence: sentence,
          prompt: sentence.replace(new RegExp(`\\b${blankWord}\\b`, 'i'), '____'),
          blankWord,
          distractors,
          options: [blankWord, ...distractors],
          answerIndex: 0,
        };
      }

      if (bulkFormat === 'flashcard') {
        const front = parts[0] || '';
        const back = parts[1] || parts[0] || '';
        return {
          ...base,
          prompt: front,
          frontText: front,
          frontMedia: getInstantCartoonPng(front) || '',
          backText: back,
          backMedia: '',
          options: [back],
          answerIndex: 0,
        };
      }

      if (bulkFormat === 'true-false') {
        const statement = parts[0] || line;
        const isTrueVal = parts[1] ? !/^(false|no|f|0)$/i.test(parts[1]) : true;
        return {
          ...base,
          prompt: statement,
          isTrue: isTrueVal,
          options: ['True', 'False'],
          answerIndex: isTrueVal ? 0 : 1,
        };
      }

      if (bulkFormat === 'single-answer') {
        const q = parts[0] || line;
        const a = parts[1] || parts[0] || '';
        return {
          ...base,
          prompt: q,
          singleAnswer: a,
          options: [a],
          answerIndex: 0,
        };
      }

      const prompt = parts[0] || line;
      const opts = parts.slice(1, 5);
      while (opts.length < 4) {
        opts.push(opts.length === 0 ? 'Correct Answer' : `Option ${opts.length + 1}`);
      }
      return {
        ...base,
        prompt,
        options: opts,
        answerIndex: 0,
      };
    });

    setItems((prev) => [...prev, ...imported]);
    if (imported[0]?.id) {
      setActiveItemId(imported[0].id);
    }
    setBulkText('');
    setShowBulkModal(false);
    showToast(`Imported ${imported.length} items!`);
  };

  const hasConfiguredSettings = Boolean(
    classLevel.trim() || folderId || contentMode !== 'words'
  );

  const activeSeed = activeItem ? reshuffleSeeds[activeItem.id] || 1 : 1;

  const sidebarContent = (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-slate-900">
      {/* Mobile Drawer Header */}
      <div className="lg:hidden px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <span className="text-sm font-bold text-slate-900 dark:text-white">
          Question Types &amp; List
        </span>
        <button
          type="button"
          onClick={() => setIsMobileSidebarOpen(false)}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close sidebar"
        >
          <X size={18} />
        </button>
      </div>

      {/* Section 1: Add Question Type */}
      <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center justify-between px-1 mb-2">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Add Question Type
          </h2>
        </div>

        <div className="space-y-1">
          {UNIVERSAL_FORMAT_LIST.map((fmt) => (
            <button
              key={fmt.type}
              type="button"
              onClick={() => handleAddItem(fmt.type)}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl border border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer group text-left"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${FORMAT_ICON_STYLES[fmt.type]}`}
                >
                  {FORMAT_ICONS[fmt.type]}
                </span>
                <span className="text-[13px] font-semibold text-slate-700 dark:text-slate-200 group-hover:text-slate-950 dark:group-hover:text-white truncate">
                  {fmt.shortLabel}
                </span>
              </span>
              <Plus
                size={14}
                className="text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 shrink-0 transition-colors"
              />
            </button>
          ))}
        </div>
      </div>

      {/* Section 2: Questions List Navigator */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-4 pt-3 pb-2 flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Questions
          </h2>
          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
            {items.length}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-4 space-y-1.5 custom-scrollbar">
          {items.map((item, idx) => {
            const isSelected = item.id === activeItem?.id;
            const preview = getItemPreviewText(item);
            const thumb = getItemThumbnail(item);
            const meta = getFormatMeta(item.type);

            return (
              <div
                key={item.id}
                ref={(el) => {
                  sidebarRowRefs.current[item.id] = el;
                }}
                onClick={() => {
                  setActiveItemId(item.id);
                  setIsMobileSidebarOpen(false);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveItemId(item.id);
                    setIsMobileSidebarOpen(false);
                  }
                }}
                className={`group rounded-xl border p-2.5 transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isSelected
                    ? 'bg-indigo-50/90 dark:bg-indigo-950/45 border-indigo-300 dark:border-indigo-700'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start gap-2">
                  <span
                    className={`text-[11px] font-bold tabular-nums pt-0.5 shrink-0 ${
                      isSelected
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-[13px] leading-snug truncate ${
                        preview
                          ? isSelected
                            ? 'font-semibold text-slate-900 dark:text-white'
                            : 'font-medium text-slate-800 dark:text-slate-200'
                          : 'italic text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {preview || 'Untitled question'}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        <span className="opacity-80 shrink-0">{FORMAT_ICONS[item.type]}</span>
                        <span className="truncate">{meta.shortLabel}</span>
                      </span>

                      <div
                        className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                          isSelected
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveItem(item.id, -1);
                          }}
                          disabled={idx === 0}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                          aria-label="Move question up"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveItem(item.id, 1);
                          }}
                          disabled={idx === items.length - 1}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                          aria-label="Move question down"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateItem(item.id);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer"
                          title="Duplicate"
                          aria-label="Duplicate question"
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteItem(item.id);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                          title="Delete"
                          aria-label="Delete question"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {thumb && (
                    <img
                      src={thumb}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div
      id="universal-game-creator-container"
      className="w-full h-full flex-1 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-['Plus_Jakarta_Sans','DM_Sans',sans-serif] overflow-hidden relative"
    >
      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-[110] px-4 py-3 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in slide-in-from-top-3 duration-200">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* COMPACT TOP STUDIO BAR                                    */}
      {/* ========================================================= */}
      <header className="h-15 sm:h-16 px-3 sm:px-5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5 sm:gap-4 shrink-0 z-30">
        {/* Left: Back, Mobile Sidebar Toggle, Inline Topic Input & Quiet Metadata */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onViewChange('games')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 font-semibold text-xs sm:text-sm transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">Back</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            className="lg:hidden flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
            aria-label="Open question types and list"
          >
            <PanelLeft size={16} />
            <span className="tabular-nums">{items.length}</span>
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block shrink-0" />

          <input
            type="text"
            data-no-translate="true"
            data-game-topic="true"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Untitled Game — enter topic..."
            aria-label="Game topic"
            className="flex-1 min-w-[120px] max-w-md bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 focus:bg-slate-50 dark:focus:bg-slate-800/80 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 rounded-xl px-3 py-1.5 text-sm sm:text-base font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition-colors truncate"
          />

          <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap tabular-nums">
            <span>
              {items.length} {items.length === 1 ? 'question' : 'questions'}
            </span>
            {classLevel.trim() && (
              <>
                <span aria-hidden="true">·</span>
                <span className="max-w-[120px] truncate">{classLevel.trim()}</span>
              </>
            )}
            {contentMode !== 'words' && (
              <>
                <span aria-hidden="true">·</span>
                <span>{contentMode === 'photos_gifs' ? 'Images only' : 'Words + Images'}</span>
              </>
            )}
          </div>
        </div>

        {/* Right: Settings Toggle, Bulk Paste, Save Game & Fullscreen */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            aria-expanded={isSettingsOpen}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSettingsOpen
                ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal size={15} />
            <span className="hidden md:inline">
              Game Settings{hasConfiguredSettings ? ' · On' : ''}
            </span>
            {isSettingsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText size={15} />
            <span className="hidden sm:inline">Bulk Paste</span>
          </button>

          <button
            type="button"
            onClick={handleSaveButtonClick}
            disabled={isSaving}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm transition-colors shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save size={15} />
            <span>{isSaving ? 'Saving...' : 'Save Game'}</span>
          </button>

          <FullscreenButton
            targetId="universal-game-creator-container"
            className="bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shrink-0"
          />
        </div>
      </header>

      {/* ========================================================= */}
      {/* COLLAPSIBLE GAME SETTINGS PANEL                           */}
      {/* ========================================================= */}
      {isSettingsOpen && (
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-4 shrink-0 z-20 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="max-w-5xl mx-auto">
            <SetupCurriculumHeader
              topic={topic}
              setTopic={setTopic}
              classLevel={classLevel}
              setClassLevel={setClassLevel}
              folderId={folderId}
              setFolderId={setFolderId}
              folders={[]}
              contentMode={contentMode}
              setContentMode={setContentMode}
              autoPhotosEnabled={contentMode !== 'words'}
              onApplyModeToAll={handleApplyModeToAll}
              hideTopic
            />
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* SPLIT-PANE STUDIO BODY                                    */}
      {/* ========================================================= */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:flex w-[284px] shrink-0 border-r border-slate-200 dark:border-slate-800 flex-col min-h-0">
          {sidebarContent}
        </aside>

        {/* Mobile / Tablet Slide-Over Sidebar Drawer */}
        {isMobileSidebarOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <aside className="relative z-10 w-[292px] max-w-[85vw] h-full shadow-2xl border-r border-slate-200 dark:border-slate-800 flex flex-col min-h-0">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* ========================================================= */}
        {/* MAIN FOCUSED QUESTION EDITOR STAGE                        */}
        {/* ========================================================= */}
        <main className="flex-1 min-w-0 overflow-y-auto custom-scrollbar">
          {activeItem && (
            <div className="w-full max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-col gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                {/* Active Question Header Bar */}
                <div className="px-5 sm:px-6 py-3.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                      Question {activeIndex + 1} of {items.length}
                    </span>

                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>

                    {/* Direct Format Switcher */}
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute left-2.5 text-slate-500 dark:text-slate-400">
                        {FORMAT_ICONS[activeItem.type]}
                      </span>
                      <select
                        value={activeItem.type}
                        onChange={(e) =>
                          handleChangeItemFormat(
                            activeItem.id,
                            e.target.value as UniversalQuestionType
                          )
                        }
                        aria-label="Question format"
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        {UNIVERSAL_FORMAT_LIST.map((f) => (
                          <option key={f.type} value={f.type}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Active Question Actions */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDuplicateItem(activeItem.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Copy size={14} />
                      <span className="hidden sm:inline">Duplicate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(activeItem.id)}
                      disabled={items.length <= 1}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-800 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      <Trash2 size={14} />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>
                </div>

                {/* ========================================================= */}
                {/* FORMAT 1: MULTIPLE CHOICE                                 */}
                {/* ========================================================= */}
                {activeItem.type === 'multiple-choice' && (
                  <div className="p-5 sm:p-6 flex flex-col gap-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Question
                      </label>
                      <SmartQuestionInput
                        value={activeItem.prompt}
                        imageUrl={activeItem.image}
                        onChange={(val) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, prompt: val }))
                        }
                        onChangeImage={(img) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, image: img }))
                        }
                        onOpenMediaPicker={(q) =>
                          setMediaTarget({
                            itemId: activeItem.id,
                            field: 'image',
                            initialQuery: q || activeItem.prompt || topic,
                          })
                        }
                        placeholder="Type question..."
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Answers (select the correct option)
                        </label>
                        {(activeItem.options || []).length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(activeItem.id, (prev) => ({
                                ...prev,
                                options: [
                                  ...(prev.options || []),
                                  `Option ${(prev.options || []).length + 1}`,
                                ],
                              }))
                            }
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={13} />
                            <span>Add Option</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(activeItem.options || ['', '', '', '']).map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-1.5">
                            <SmartOptionInput
                              value={opt}
                              isCorrect={(activeItem.answerIndex ?? 0) === optIdx}
                              onSelectCorrect={() =>
                                updateItem(activeItem.id, (prev) => ({
                                  ...prev,
                                  answerIndex: optIdx,
                                }))
                              }
                              onChange={(newVal) =>
                                updateItem(activeItem.id, (prev) => {
                                  const nextOpts = [...(prev.options || [])];
                                  nextOpts[optIdx] = newVal;
                                  return { ...prev, options: nextOpts };
                                })
                              }
                              onOpenMediaPicker={(q) =>
                                setMediaTarget({
                                  itemId: activeItem.id,
                                  field: 'option',
                                  optionIndex: optIdx,
                                  initialQuery: q || parseOptionContent(opt).text || topic,
                                })
                              }
                              placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                              radioName={`mc_correct_${activeItem.id}`}
                              contentMode={contentMode}
                            />
                            {(activeItem.options || []).length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(activeItem.id, (prev) => {
                                    const nextOpts = (prev.options || []).filter(
                                      (_, idx) => idx !== optIdx
                                    );
                                    const nextAns =
                                      prev.answerIndex >= nextOpts.length
                                        ? 0
                                        : prev.answerIndex;
                                    return {
                                      ...prev,
                                      options: nextOpts,
                                      answerIndex: nextAns,
                                    };
                                  })
                                }
                                className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                                title="Remove option"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 2: TRUE OR FALSE                                   */}
                {/* ========================================================= */}
                {activeItem.type === 'true-false' && (
                  <div className="p-5 sm:p-6 flex flex-col gap-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Statement
                      </label>
                      <SmartQuestionInput
                        value={activeItem.prompt}
                        imageUrl={activeItem.image}
                        onChange={(val) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, prompt: val }))
                        }
                        onChangeImage={(img) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, image: img }))
                        }
                        onOpenMediaPicker={(q) =>
                          setMediaTarget({
                            itemId: activeItem.id,
                            field: 'image',
                            initialQuery: q || activeItem.prompt || topic,
                          })
                        }
                        placeholder="Type statement..."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                        Correct Answer
                      </label>
                      <div className="grid grid-cols-2 gap-3 max-w-md">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              isTrue: true,
                              options: ['True', 'False'],
                              answerIndex: 0,
                            }))
                          }
                          className={`py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                            activeItem.isTrue !== false
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                          }`}
                        >
                          <CheckCircle2 size={16} />
                          <span>True</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              isTrue: false,
                              options: ['True', 'False'],
                              answerIndex: 1,
                            }))
                          }
                          className={`py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                            activeItem.isTrue === false
                              ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                          }`}
                        >
                          <X size={16} />
                          <span>False</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 3: FILL IN THE BLANKS                              */}
                {/* ========================================================= */}
                {activeItem.type === 'fill-blank' && (
                  <div className="p-5 sm:p-6 flex flex-col gap-5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Sentence
                      </label>
                      <SmartQuestionInput
                        value={activeItem.fullSentence ?? activeItem.prompt}
                        imageUrl={activeItem.image}
                        onChange={(val) =>
                          updateItem(activeItem.id, (prev) => {
                            const blank = prev.blankWord || '';
                            const promptWithBlank =
                              blank && val.toLowerCase().includes(blank.toLowerCase())
                                ? val.replace(new RegExp(`\\b${blank}\\b`, 'i'), '____')
                                : val;
                            return {
                              ...prev,
                              fullSentence: val,
                              prompt: promptWithBlank,
                            };
                          })
                        }
                        onChangeImage={(img) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, image: img }))
                        }
                        onOpenMediaPicker={(q) =>
                          setMediaTarget({
                            itemId: activeItem.id,
                            field: 'image',
                            initialQuery:
                              q || activeItem.blankWord || activeItem.fullSentence || topic,
                          })
                        }
                        placeholder="Type full sentence..."
                      />
                    </div>

                    {Boolean((activeItem.fullSentence || activeItem.prompt || '').trim()) && (
                      <div className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/80 rounded-xl p-3.5 flex flex-col gap-2">
                        <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          Click a word to make it the blank
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {(activeItem.fullSentence || activeItem.prompt || '')
                            .split(/\s+/)
                            .filter(Boolean)
                            .map((rawToken, wIdx) => {
                              const cleanToken = rawToken.replace(
                                /^[.,!?"'()]+|[.,!?"'()]+$/g,
                                ''
                              );
                              const isSelectedBlank =
                                cleanToken &&
                                (activeItem.blankWord || '').toLowerCase() ===
                                  cleanToken.toLowerCase();
                              return (
                                <button
                                  key={`${rawToken}_${wIdx}`}
                                  type="button"
                                  onClick={() => {
                                    if (!cleanToken) return;
                                    updateItem(activeItem.id, (prev) => {
                                      const baseSent = prev.fullSentence || prev.prompt || '';
                                      const promptBlanked = baseSent.replace(
                                        new RegExp(`\\b${cleanToken}\\b`, 'i'),
                                        '____'
                                      );
                                      return {
                                        ...prev,
                                        blankWord: cleanToken,
                                        prompt: promptBlanked,
                                        options: [
                                          cleanToken,
                                          ...(
                                            prev.distractors || [
                                              'Option 2',
                                              'Option 3',
                                              'Option 4',
                                            ]
                                          ).slice(0, 3),
                                        ],
                                        answerIndex: 0,
                                      };
                                    });
                                  }}
                                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                                    isSelectedBlank
                                      ? 'bg-amber-500 text-white border-amber-600'
                                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-500'
                                  }`}
                                >
                                  {isSelectedBlank ? `[ ${cleanToken} ]` : rawToken}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                          Missing Word
                        </label>
                        <input
                          type="text"
                          value={activeItem.blankWord || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              blankWord: val,
                              options: [
                                val,
                                ...(prev.distractors || ['Option 2', 'Option 3', 'Option 4']).slice(
                                  0,
                                  3
                                ),
                              ],
                              answerIndex: 0,
                            }));
                          }}
                          placeholder="Answer..."
                          className="w-full bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-bold text-emerald-900 dark:text-emerald-200 outline-none"
                        />
                      </div>

                      {[0, 1, 2].map((dIdx) => (
                        <div key={dIdx}>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Choice {dIdx + 2}
                          </label>
                          <input
                            type="text"
                            value={(activeItem.distractors || [])[dIdx] || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateItem(activeItem.id, (prev) => {
                                const nextDist = [...(prev.distractors || ['', '', ''])];
                                nextDist[dIdx] = val;
                                return {
                                  ...prev,
                                  distractors: nextDist,
                                  options: [
                                    prev.blankWord || 'Answer',
                                    ...nextDist.filter(Boolean),
                                  ],
                                };
                              });
                            }}
                            placeholder={`Choice ${dIdx + 2}...`}
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 4: ANAGRAM                                         */}
                {/* ========================================================= */}
                {activeItem.type === 'anagram' && (
                  <div className="p-5 sm:p-6 flex flex-col gap-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-purple-700 dark:text-purple-400 mb-1.5">
                          Target Word
                        </label>
                        <input
                          type="text"
                          value={activeItem.anagramWord || ''}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              anagramWord: val,
                              image: prev.image || getInstantCartoonPng(val),
                              options: [val],
                              answerIndex: 0,
                            }));
                          }}
                          placeholder="WORD"
                          className="w-full bg-purple-50/60 dark:bg-purple-950/30 border border-purple-400/70 rounded-xl px-4 py-3 text-base font-bold tracking-widest uppercase text-purple-900 dark:text-purple-200 outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                          Clue or Image
                        </label>
                        <SmartQuestionInput
                          value={activeItem.prompt}
                          imageUrl={activeItem.image}
                          onChange={(val) =>
                            updateItem(activeItem.id, (prev) => ({ ...prev, prompt: val }))
                          }
                          onChangeImage={(img) =>
                            updateItem(activeItem.id, (prev) => ({ ...prev, image: img }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: activeItem.id,
                              field: 'image',
                              initialQuery:
                                q || activeItem.anagramWord || activeItem.prompt || topic,
                            })
                          }
                          placeholder="Clue or image..."
                        />
                      </div>
                    </div>

                    {Boolean((activeItem.anagramWord || '').trim()) && (
                      <div className="bg-purple-50/60 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-1.5">
                          {scrambleWordLetters(
                            activeItem.anagramWord || '',
                            activeIndex + activeSeed
                          ).map((letter, lIdx) => (
                            <span
                              key={`${letter}_${lIdx}`}
                              className="w-9 h-10 rounded-xl bg-white dark:bg-slate-800 border border-b-2 border-purple-400/70 text-purple-900 dark:text-purple-200 font-bold text-base flex items-center justify-center"
                            >
                              {letter}
                            </span>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setReshuffleSeeds((prev) => ({
                              ...prev,
                              [activeItem.id]: (prev[activeItem.id] || 1) + 1,
                            }))
                          }
                          className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw size={13} />
                          <span>Reshuffle</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 5: ARRANGE THE WORDS                               */}
                {/* ========================================================= */}
                {activeItem.type === 'arrange-words' && (
                  <div className="p-5 sm:p-6 flex flex-col gap-5">
                    <div>
                      <label className="block text-xs font-semibold text-cyan-700 dark:text-cyan-400 mb-1.5">
                        Sentence to Scramble
                      </label>
                      <SmartQuestionInput
                        value={activeItem.targetSentence || ''}
                        imageUrl={activeItem.image}
                        onChange={(val) =>
                          updateItem(activeItem.id, (prev) => ({
                            ...prev,
                            targetSentence: val,
                            options: val.split(/\s+/).filter(Boolean),
                          }))
                        }
                        onChangeImage={(img) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, image: img }))
                        }
                        onOpenMediaPicker={(q) =>
                          setMediaTarget({
                            itemId: activeItem.id,
                            field: 'image',
                            initialQuery: q || activeItem.targetSentence || topic,
                          })
                        }
                        placeholder="Type sentence to scramble..."
                      />
                    </div>

                    {Boolean((activeItem.targetSentence || '').trim()) && (
                      <div className="bg-cyan-50/60 dark:bg-cyan-950/25 border border-cyan-200 dark:border-cyan-800/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-2">
                          {scrambleSentenceTokens(
                            activeItem.targetSentence || '',
                            activeIndex + activeSeed
                          ).map((word, wIdx) => (
                            <span
                              key={`${word}_${wIdx}`}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-b-2 border-cyan-400/70 text-cyan-950 dark:text-cyan-100 font-semibold text-sm"
                            >
                              {word}
                            </span>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setReshuffleSeeds((prev) => ({
                              ...prev,
                              [activeItem.id]: (prev[activeItem.id] || 1) + 1,
                            }))
                          }
                          className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw size={13} />
                          <span>Reshuffle</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 6: FLASHCARD                                       */}
                {/* ========================================================= */}
                {activeItem.type === 'flashcard' && (
                  <div className="p-5 sm:p-6 flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
                      {/* Front */}
                      <div className="bg-pink-50/50 dark:bg-pink-950/20 border border-pink-200/80 dark:border-pink-800/60 rounded-xl p-4 flex flex-col gap-2">
                        <label className="text-xs font-semibold text-pink-700 dark:text-pink-400">
                          Front
                        </label>
                        <SmartQuestionInput
                          value={activeItem.frontText ?? activeItem.prompt}
                          imageUrl={activeItem.frontMedia || activeItem.image}
                          onChange={(val) =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              frontText: val,
                              prompt: val,
                            }))
                          }
                          onChangeImage={(img) =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              frontMedia: img || '',
                              image: img,
                            }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: activeItem.id,
                              field: 'frontMedia',
                              initialQuery: q || activeItem.frontText || topic,
                            })
                          }
                          placeholder="Front word or prompt..."
                        />
                      </div>

                      {/* Swap */}
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              frontText: prev.backText || '',
                              backText: prev.frontText || '',
                              frontMedia: prev.backMedia || '',
                              backMedia: prev.frontMedia || '',
                              prompt: prev.backText || prev.prompt,
                            }))
                          }
                          className="p-2.5 rounded-xl bg-slate-100 hover:bg-pink-500 hover:text-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                          title="Swap Front & Back"
                          aria-label="Swap Front and Back"
                        >
                          <ArrowLeftRight size={16} />
                        </button>
                      </div>

                      {/* Back */}
                      <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-800/60 rounded-xl p-4 flex flex-col gap-2">
                        <label className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                          Back
                        </label>
                        <SmartQuestionInput
                          value={activeItem.backText || ''}
                          imageUrl={activeItem.backMedia || null}
                          onChange={(val) =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              backText: val,
                              options: [val],
                              answerIndex: 0,
                            }))
                          }
                          onChangeImage={(img) =>
                            updateItem(activeItem.id, (prev) => ({
                              ...prev,
                              backMedia: img || '',
                            }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: activeItem.id,
                              field: 'backMedia',
                              initialQuery:
                                q || activeItem.backText || activeItem.frontText || topic,
                            })
                          }
                          placeholder="Back answer or match..."
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 7: SINGLE ANSWER                                   */}
                {/* ========================================================= */}
                {activeItem.type === 'single-answer' && (
                  <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Question
                      </label>
                      <SmartQuestionInput
                        value={activeItem.prompt}
                        imageUrl={activeItem.image}
                        onChange={(val) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, prompt: val }))
                        }
                        onChangeImage={(img) =>
                          updateItem(activeItem.id, (prev) => ({ ...prev, image: img }))
                        }
                        onOpenMediaPicker={(q) =>
                          setMediaTarget({
                            itemId: activeItem.id,
                            field: 'image',
                            initialQuery: q || activeItem.prompt || topic,
                          })
                        }
                        placeholder="Type question..."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-orange-700 dark:text-orange-400 mb-1.5">
                        Answer
                      </label>
                      <input
                        type="text"
                        value={activeItem.singleAnswer ?? activeItem.options?.[0] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateItem(activeItem.id, (prev) => ({
                            ...prev,
                            singleAnswer: val,
                            options: [val],
                            answerIndex: 0,
                          }));
                        }}
                        placeholder="Type answer..."
                        className="w-full bg-orange-50/60 dark:bg-orange-950/30 border border-orange-400/70 rounded-xl px-4 py-3 text-sm font-bold text-orange-950 dark:text-orange-200 outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                )}

                {/* Active Question Stage Footer Navigation */}
                <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/35 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeIndex > 0) setActiveItemId(items[activeIndex - 1].id);
                    }}
                    disabled={activeIndex === 0}
                    className="flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    <ChevronLeft size={15} />
                    <span>Previous</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAddItem(activeItem.type)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus size={14} />
                    <span>Add {activeFormatMeta.shortLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (activeIndex < items.length - 1) {
                        setActiveItemId(items[activeIndex + 1].id);
                      }
                    }}
                    disabled={activeIndex >= items.length - 1}
                    className="flex items-center gap-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    <span>Next</span>
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: MEDIA PICKER                                     */}
      {/* ========================================================= */}
      <MediaPickerModal
        isOpen={Boolean(mediaTarget)}
        onClose={() => setMediaTarget(null)}
        initialQuery={mediaTarget?.initialQuery || ''}
        onSelect={(url) => {
          if (!mediaTarget) return;
          const { itemId, field, optionIndex } = mediaTarget;
          updateItem(itemId, (prev) => {
            if (field === 'image') {
              return { ...prev, image: url };
            }
            if (field === 'frontMedia') {
              return { ...prev, frontMedia: url, image: url };
            }
            if (field === 'backMedia') {
              return { ...prev, backMedia: url };
            }
            if (field === 'option' && typeof optionIndex === 'number') {
              const nextOpts = [...(prev.options || [])];
              const currentRaw = nextOpts[optionIndex] || '';
              const parsed = parseOptionContent(currentRaw);
              nextOpts[optionIndex] =
                contentMode === 'photos_gifs'
                  ? url
                  : parsed.text
                  ? `${parsed.text}|||${url}`
                  : url;
              return { ...prev, options: nextOpts };
            }
            return prev;
          });
          setMediaTarget(null);
        }}
      />

      {/* ========================================================= */}
      {/* MODAL 2: SAVE VISIBILITY PROMPT                           */}
      {/* ========================================================= */}
      {showPublishModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowPublishModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                Save Game
              </h3>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => confirmSaveGame(true)}
                className="flex items-center gap-3.5 p-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-left transition-all shadow-lg shadow-indigo-600/25 cursor-pointer"
              >
                <div className="p-2.5 rounded-xl bg-white/15">
                  <Globe size={22} />
                </div>
                <div className="font-black text-base">Public (All Teachers)</div>
              </button>

              <button
                type="button"
                onClick={() => confirmSaveGame(false)}
                className="flex items-center gap-3.5 p-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-left transition-all border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <div className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-700">
                  <Lock size={22} />
                </div>
                <div className="font-black text-base">Private (My Games Only)</div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: BULK PASTE IMPORTER                              */}
      {/* ========================================================= */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowBulkModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl flex flex-col gap-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                Bulk Paste
              </h3>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <select
              value={bulkFormat}
              onChange={(e) => setBulkFormat(e.target.value as UniversalQuestionType)}
              className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-extrabold text-slate-800 dark:text-white outline-none"
            >
              {UNIVERSAL_FORMAT_LIST.map((f) => (
                <option key={f.type} value={f.type}>
                  {f.label}
                </option>
              ))}
            </select>

            <textarea
              rows={6}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={
                bulkFormat === 'anagram'
                  ? 'WORD | Clue\nELEPHANT | A huge grey animal'
                  : bulkFormat === 'arrange-words'
                  ? 'The cat is sleeping on the sofa\nI love playing classroom games'
                  : bulkFormat === 'flashcard'
                  ? 'Front | Back\nApple | Red fruit'
                  : 'Question | Correct Answer | Option 2 | Option 3 | Option 4'
              }
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl p-4 text-sm font-medium text-slate-800 dark:text-white outline-none focus:border-indigo-500"
            />

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkImport}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs cursor-pointer shadow-md"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
