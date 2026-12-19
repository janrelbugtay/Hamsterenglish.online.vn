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
  ClipboardList,
  Play,
  Globe,
  Lock,
  X,
  RefreshCw,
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
import { BulkPasteVideoModal } from '../components/BulkPasteVideoModal';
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

function parseStructuredMultipleChoiceBlocks(
  rawText: string,
  startIndex: number
): UniversalGameItem[] | null {
  const blocks = rawText
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const parsed: UniversalGameItem[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 3) continue;

    const optionLines: { letter: string; text: string }[] = [];
    let answerLine = '';
    const promptLines: string[] = [];

    for (const line of lines) {
      const optMatch = line.match(/^([A-F])[.)]\s+(.+)$/i);
      const ansMatch = line.match(/^(?:Answer|Correct(?:\s+Answer)?)\s*:\s*(.+)$/i);
      if (ansMatch) {
        answerLine = ansMatch[1].trim();
      } else if (optMatch) {
        optionLines.push({
          letter: optMatch[1].toUpperCase(),
          text: optMatch[2].trim(),
        });
      } else if (optionLines.length === 0) {
        promptLines.push(line.replace(/^\d+[.)]\s*/, '').trim());
      }
    }

    if (promptLines.length > 0 && optionLines.length >= 2) {
      const opts = optionLines.map((o) => o.text);
      let answerIndex = 0;

      if (answerLine) {
        const letterMatch = answerLine.match(/^([A-F])(?:[.)]|\b)/i);
        if (letterMatch) {
          const foundIdx = optionLines.findIndex(
            (o) => o.letter === letterMatch[1].toUpperCase()
          );
          if (foundIdx >= 0) answerIndex = foundIdx;
        } else {
          const cleanAns = answerLine.toLowerCase();
          const foundByText = opts.findIndex((o) => o.toLowerCase() === cleanAns);
          if (foundByText >= 0) answerIndex = foundByText;
        }
      }

      const base = createBlankUniversalItem('multiple-choice', startIndex + parsed.length);
      parsed.push({
        ...base,
        prompt: promptLines.join(' '),
        options: opts,
        answerIndex,
      });
    }
  }

  return parsed.length > 0 ? parsed : null;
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
    return [createBlankUniversalItem(preferredInitialType, 0)];
  });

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
  const [showVideoGuide, setShowVideoGuide] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkFormat, setBulkFormat] = useState<UniversalQuestionType>('multiple-choice');
  const [reshuffleSeeds, setReshuffleSeeds] = useState<Record<string, number>>({});

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const scrollToCard = (itemId: string) => {
    requestAnimationFrame(() => {
      const el = cardRefs.current[itemId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const updateItem = (itemId: string, updater: (prev: UniversalGameItem) => UniversalGameItem) => {
    setItems((prev) => prev.map((item) => (item.id === itemId ? updater(item) : item)));
  };

  const handleAddItem = (type: UniversalQuestionType) => {
    const newItem = createBlankUniversalItem(type, items.length);
    setItems((prev) => [...prev, newItem]);
    scrollToCard(newItem.id);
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
    scrollToCard(clone.id);
  };

  const handleDeleteItem = (itemId: string) => {
    if (items.length <= 1) {
      showToast('Keep at least 1 question.');
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== itemId));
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
      if (item.type === 'arrange-words')
        return Boolean(item.targetSentence?.trim() || item.prompt?.trim());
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
      return Boolean(
        item.prompt?.trim() || item.image || (item.options || []).some((o) => o.trim())
      );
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
    const trimmed = bulkText.trim();
    if (!trimmed) {
      showToast('Paste at least one line.');
      return;
    }

    // Support AI-generated A/B/C/D + Answer blocks automatically when importing multiple choice
    if (bulkFormat === 'multiple-choice') {
      const structured = parseStructuredMultipleChoiceBlocks(trimmed, items.length);
      if (structured && structured.length > 0) {
        setItems((prev) => {
          const isSingleEmpty =
            prev.length === 1 &&
            !prev[0].prompt?.trim() &&
            !prev[0].image &&
            !(prev[0].options || []).some((o) => o.trim());
          return isSingleEmpty ? structured : [...prev, ...structured];
        });
        setBulkText('');
        setShowBulkModal(false);
        showToast(`Imported ${structured.length} questions!`);
        scrollToCard(structured[0].id);
        return;
      }
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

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

    setItems((prev) => {
      const isSingleEmpty =
        prev.length === 1 &&
        !prev[0].prompt?.trim() &&
        !prev[0].image &&
        !prev[0].anagramWord?.trim() &&
        !prev[0].targetSentence?.trim() &&
        !prev[0].fullSentence?.trim() &&
        !prev[0].frontText?.trim() &&
        !(prev[0].options || []).some((o) => o.trim());
      return isSingleEmpty ? imported : [...prev, ...imported];
    });
    setBulkText('');
    setShowBulkModal(false);
    showToast(`Imported ${imported.length} items!`);
    if (imported[0]?.id) {
      scrollToCard(imported[0].id);
    }
  };

  const lastItemType: UniversalQuestionType =
    items[items.length - 1]?.type || preferredInitialType;

  return (
    <div
      id="universal-game-creator-container"
      className="w-full h-full flex-1 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 overflow-y-auto custom-scrollbar font-['Plus_Jakarta_Sans','DM_Sans',sans-serif] relative"
    >
      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-[110] px-4 py-3 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in slide-in-from-top-3 duration-200">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ========================================================= */}
      {/* CENTERED HOME-STYLE GAME SETUP CARD                       */}
      {/* ========================================================= */}
      <div className="w-full min-h-full flex flex-col items-center py-6 px-4">
        <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 mb-8">
          {/* Header: Back, Title, Save + Topic / Class Level / Folder */}
          <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col gap-6 border-b-2 border-blue-500/50">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onViewChange('games')}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-black text-sm transition-colors cursor-pointer border border-slate-300 dark:border-slate-700 whitespace-nowrap shrink-0"
                >
                  <ArrowLeft size={18} />
                  <span>Back</span>
                </button>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-white tracking-wide">
                  GAME SETUP
                </h2>
              </div>

              <div className="flex flex-wrap gap-2.5 items-center">
                <button
                  type="button"
                  onClick={handleSaveButtonClick}
                  disabled={isSaving}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors shadow-lg shadow-blue-500/30 cursor-pointer disabled:opacity-60 text-sm sm:text-base whitespace-nowrap shrink-0"
                >
                  <Save size={18} />
                  <span>{isSaving ? 'Saving...' : 'Save Game'}</span>
                </button>
                <FullscreenButton
                  targetId="universal-game-creator-container"
                  className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 shrink-0"
                />
              </div>
            </div>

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
            />
          </div>

          {/* ========================================================= */}
          {/* CENTERED QUESTIONS STACK                                  */}
          {/* ========================================================= */}
          <div className="p-6 flex flex-col gap-6 bg-sky-50/50 dark:bg-slate-950/60">
            {/* Questions Banner + Bulk Paste Controls */}
            <div className="bg-sky-100/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/70 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <span className="font-bold text-sm text-sky-900 dark:text-sky-200 uppercase tracking-wider tabular-nums">
                QUESTIONS ({items.length})
              </span>

              <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(true)}
                  className="px-5 py-2.5 bg-sky-500 hover:bg-sky-600 active:scale-95 text-white rounded-xl text-sm sm:text-base font-bold transition-all shadow-md shadow-sky-500/25 flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ClipboardList size={20} className="stroke-[2.5]" />
                  <span>Bulk Paste</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowVideoGuide(true)}
                  className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white rounded-xl text-sm sm:text-base font-bold transition-all shadow-md shadow-purple-500/25 flex items-center gap-2 cursor-pointer border border-purple-400/30 whitespace-nowrap shrink-0"
                  title="Watch Video Tutorial: How to Bulk Paste with AI"
                >
                  <div className="w-5 h-5 rounded-full bg-white text-purple-700 flex items-center justify-center shrink-0">
                    <Play size={11} className="ml-0.5 fill-current" />
                  </div>
                  <span>How to Bulk Paste</span>
                </button>
              </div>
            </div>

            {/* All Questions Directly in the Middle */}
            <div className="flex flex-col gap-5">
              {items.map((item, idx) => {
                const seed = reshuffleSeeds[item.id] || 1;
                const mcOptions = item.options && item.options.length > 0 ? item.options : ['', '', '', ''];

                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      cardRefs.current[item.id] = el;
                    }}
                    className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm relative group"
                  >
                    {/* Card Top Row: Number, Question Type Selector & Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="w-8 h-8 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-300 font-bold flex items-center justify-center shrink-0 border border-sky-200 dark:border-sky-800 tabular-nums">
                          {idx + 1}
                        </div>

                        <div className="relative flex items-center">
                          <span className="pointer-events-none absolute left-2.5 text-slate-500 dark:text-slate-400">
                            {FORMAT_ICONS[item.type]}
                          </span>
                          <select
                            value={item.type}
                            onChange={(e) =>
                              handleChangeItemFormat(
                                item.id,
                                e.target.value as UniversalQuestionType
                              )
                            }
                            aria-label={`Question ${idx + 1} type`}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500 cursor-pointer"
                          >
                            {UNIVERSAL_FORMAT_LIST.map((f) => (
                              <option key={f.type} value={f.type}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleMoveItem(item.id, -1)}
                          disabled={idx === 0}
                          title="Move up"
                          aria-label="Move question up"
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-sky-500 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveItem(item.id, 1)}
                          disabled={idx === items.length - 1}
                          title="Move down"
                          aria-label="Move question down"
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-sky-500 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateItem(item.id)}
                          title="Duplicate Question"
                          aria-label="Duplicate question"
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-sky-500 hover:text-white transition-colors cursor-pointer"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          disabled={items.length <= 1}
                          title="Delete Question"
                          aria-label="Delete question"
                          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-red-500 hover:text-white disabled:opacity-30 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* ========================================================= */}
                    {/* FORMAT 1: MULTIPLE CHOICE                                 */}
                    {/* ========================================================= */}
                    {item.type === 'multiple-choice' && (
                      <div className="flex flex-col gap-4">
                        <SmartQuestionInput
                          value={item.prompt}
                          imageUrl={item.image}
                          onChange={(val) =>
                            updateItem(item.id, (prev) => ({ ...prev, prompt: val }))
                          }
                          onChangeImage={(img) =>
                            updateItem(item.id, (prev) => ({ ...prev, image: img }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: item.id,
                              field: 'image',
                              initialQuery: q || item.prompt || topic,
                            })
                          }
                          placeholder="Type your question here..."
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {mcOptions.map((opt, optIdx) => (
                            <SmartOptionInput
                              key={optIdx}
                              value={opt}
                              isCorrect={(item.answerIndex ?? 0) === optIdx}
                              onSelectCorrect={() =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  answerIndex: optIdx,
                                }))
                              }
                              onChange={(newVal) =>
                                updateItem(item.id, (prev) => {
                                  const nextOpts = [...(prev.options || [])];
                                  nextOpts[optIdx] = newVal;
                                  return { ...prev, options: nextOpts };
                                })
                              }
                              onOpenMediaPicker={(q) =>
                                setMediaTarget({
                                  itemId: item.id,
                                  field: 'option',
                                  optionIndex: optIdx,
                                  initialQuery: q || parseOptionContent(opt).text || topic,
                                })
                              }
                              placeholder={`Option ${optIdx + 1}`}
                              radioName={`mc_correct_${item.id}`}
                              contentMode={contentMode}
                            />
                          ))}
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (prev) => {
                                const current = prev.options || [];
                                if (current.length >= 6) return prev;
                                return {
                                  ...prev,
                                  options: [...current, ''],
                                };
                              })
                            }
                            disabled={mcOptions.length >= 6}
                            className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer font-bold"
                          >
                            + Option
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (prev) => {
                                const current = prev.options || [];
                                if (current.length <= 2) return prev;
                                const nextOpts = current.slice(0, -1);
                                const nextAns =
                                  prev.answerIndex >= nextOpts.length ? 0 : prev.answerIndex;
                                return {
                                  ...prev,
                                  options: nextOpts,
                                  answerIndex: nextAns,
                                };
                              })
                            }
                            disabled={mcOptions.length <= 2}
                            className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer font-bold"
                          >
                            - Option
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* FORMAT 2: TRUE OR FALSE                                   */}
                    {/* ========================================================= */}
                    {item.type === 'true-false' && (
                      <div className="flex flex-col gap-4">
                        <SmartQuestionInput
                          value={item.prompt}
                          imageUrl={item.image}
                          onChange={(val) =>
                            updateItem(item.id, (prev) => ({ ...prev, prompt: val }))
                          }
                          onChangeImage={(img) =>
                            updateItem(item.id, (prev) => ({ ...prev, image: img }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: item.id,
                              field: 'image',
                              initialQuery: q || item.prompt || topic,
                            })
                          }
                          placeholder="Type statement..."
                        />

                        <div className="grid grid-cols-2 gap-3 max-w-md">
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                isTrue: true,
                                options: ['True', 'False'],
                                answerIndex: 0,
                              }))
                            }
                            className={`py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                              item.isTrue !== false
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
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                isTrue: false,
                                options: ['True', 'False'],
                                answerIndex: 1,
                              }))
                            }
                            className={`py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
                              item.isTrue === false
                                ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                            }`}
                          >
                            <X size={16} />
                            <span>False</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* FORMAT 3: FILL IN THE BLANKS                              */}
                    {/* ========================================================= */}
                    {item.type === 'fill-blank' && (
                      <div className="flex flex-col gap-4">
                        <SmartQuestionInput
                          value={item.fullSentence ?? item.prompt}
                          imageUrl={item.image}
                          onChange={(val) =>
                            updateItem(item.id, (prev) => {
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
                            updateItem(item.id, (prev) => ({ ...prev, image: img }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: item.id,
                              field: 'image',
                              initialQuery: q || item.blankWord || item.fullSentence || topic,
                            })
                          }
                          placeholder="Type full sentence..."
                        />

                        {Boolean((item.fullSentence || item.prompt || '').trim()) && (
                          <div className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/80 rounded-xl p-3.5 flex flex-col gap-2">
                            <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                              Click a word to make it the blank
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {(item.fullSentence || item.prompt || '')
                                .split(/\s+/)
                                .filter(Boolean)
                                .map((rawToken, wIdx) => {
                                  const cleanToken = rawToken.replace(
                                    /^[.,!?"'()]+|[.,!?"'()]+$/g,
                                    ''
                                  );
                                  const isSelectedBlank =
                                    cleanToken &&
                                    (item.blankWord || '').toLowerCase() ===
                                      cleanToken.toLowerCase();
                                  return (
                                    <button
                                      key={`${rawToken}_${wIdx}`}
                                      type="button"
                                      onClick={() => {
                                        if (!cleanToken) return;
                                        updateItem(item.id, (prev) => {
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
                              value={item.blankWord || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateItem(item.id, (prev) => ({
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
                                value={(item.distractors || [])[dIdx] || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateItem(item.id, (prev) => {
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
                                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none focus:border-blue-500"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* FORMAT 4: ANAGRAM                                         */}
                    {/* ========================================================= */}
                    {item.type === 'anagram' && (
                      <div className="flex flex-col gap-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-purple-700 dark:text-purple-400 mb-1.5">
                              Target Word
                            </label>
                            <input
                              type="text"
                              value={item.anagramWord || ''}
                              onChange={(e) => {
                                const val = e.target.value.toUpperCase();
                                updateItem(item.id, (prev) => ({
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
                              value={item.prompt}
                              imageUrl={item.image}
                              onChange={(val) =>
                                updateItem(item.id, (prev) => ({ ...prev, prompt: val }))
                              }
                              onChangeImage={(img) =>
                                updateItem(item.id, (prev) => ({ ...prev, image: img }))
                              }
                              onOpenMediaPicker={(q) =>
                                setMediaTarget({
                                  itemId: item.id,
                                  field: 'image',
                                  initialQuery: q || item.anagramWord || item.prompt || topic,
                                })
                              }
                              placeholder="Clue or image..."
                            />
                          </div>
                        </div>

                        {Boolean((item.anagramWord || '').trim()) && (
                          <div className="bg-purple-50/60 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap gap-1.5">
                              {scrambleWordLetters(item.anagramWord || '', idx + seed).map(
                                (letter, lIdx) => (
                                  <span
                                    key={`${letter}_${lIdx}`}
                                    className="w-9 h-10 rounded-xl bg-white dark:bg-slate-800 border border-b-2 border-purple-400/70 text-purple-900 dark:text-purple-200 font-bold text-base flex items-center justify-center"
                                  >
                                    {letter}
                                  </span>
                                )
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setReshuffleSeeds((prev) => ({
                                  ...prev,
                                  [item.id]: (prev[item.id] || 1) + 1,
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
                    {item.type === 'arrange-words' && (
                      <div className="flex flex-col gap-4">
                        <SmartQuestionInput
                          value={item.targetSentence || ''}
                          imageUrl={item.image}
                          onChange={(val) =>
                            updateItem(item.id, (prev) => ({
                              ...prev,
                              targetSentence: val,
                              options: val.split(/\s+/).filter(Boolean),
                            }))
                          }
                          onChangeImage={(img) =>
                            updateItem(item.id, (prev) => ({ ...prev, image: img }))
                          }
                          onOpenMediaPicker={(q) =>
                            setMediaTarget({
                              itemId: item.id,
                              field: 'image',
                              initialQuery: q || item.targetSentence || topic,
                            })
                          }
                          placeholder="Type sentence to scramble..."
                        />

                        {Boolean((item.targetSentence || '').trim()) && (
                          <div className="bg-cyan-50/60 dark:bg-cyan-950/25 border border-cyan-200 dark:border-cyan-800/80 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap gap-2">
                              {scrambleSentenceTokens(item.targetSentence || '', idx + seed).map(
                                (word, wIdx) => (
                                  <span
                                    key={`${word}_${wIdx}`}
                                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-b-2 border-cyan-400/70 text-cyan-950 dark:text-cyan-100 font-semibold text-sm"
                                  >
                                    {word}
                                  </span>
                                )
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setReshuffleSeeds((prev) => ({
                                  ...prev,
                                  [item.id]: (prev[item.id] || 1) + 1,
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
                    {item.type === 'flashcard' && (
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
                        <div className="bg-pink-50/50 dark:bg-pink-950/20 border border-pink-200/80 dark:border-pink-800/60 rounded-xl p-4 flex flex-col gap-2">
                          <label className="text-xs font-semibold text-pink-700 dark:text-pink-400">
                            Front
                          </label>
                          <SmartQuestionInput
                            value={item.frontText ?? item.prompt}
                            imageUrl={item.frontMedia || item.image}
                            onChange={(val) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                frontText: val,
                                prompt: val,
                              }))
                            }
                            onChangeImage={(img) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                frontMedia: img || '',
                                image: img,
                              }))
                            }
                            onOpenMediaPicker={(q) =>
                              setMediaTarget({
                                itemId: item.id,
                                field: 'frontMedia',
                                initialQuery: q || item.frontText || topic,
                              })
                            }
                            placeholder="Front word or prompt..."
                          />
                        </div>

                        <div className="flex justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (prev) => ({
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

                        <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-800/60 rounded-xl p-4 flex flex-col gap-2">
                          <label className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                            Back
                          </label>
                          <SmartQuestionInput
                            value={item.backText || ''}
                            imageUrl={item.backMedia || null}
                            onChange={(val) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                backText: val,
                                options: [val],
                                answerIndex: 0,
                              }))
                            }
                            onChangeImage={(img) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                backMedia: img || '',
                              }))
                            }
                            onOpenMediaPicker={(q) =>
                              setMediaTarget({
                                itemId: item.id,
                                field: 'backMedia',
                                initialQuery: q || item.backText || item.frontText || topic,
                              })
                            }
                            placeholder="Back answer or match..."
                          />
                        </div>
                      </div>
                    )}

                    {/* ========================================================= */}
                    {/* FORMAT 7: SINGLE ANSWER                                   */}
                    {/* ========================================================= */}
                    {item.type === 'single-answer' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                            Question
                          </label>
                          <SmartQuestionInput
                            value={item.prompt}
                            imageUrl={item.image}
                            onChange={(val) =>
                              updateItem(item.id, (prev) => ({ ...prev, prompt: val }))
                            }
                            onChangeImage={(img) =>
                              updateItem(item.id, (prev) => ({ ...prev, image: img }))
                            }
                            onOpenMediaPicker={(q) =>
                              setMediaTarget({
                                itemId: item.id,
                                field: 'image',
                                initialQuery: q || item.prompt || topic,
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
                            value={item.singleAnswer ?? item.options?.[0] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateItem(item.id, (prev) => ({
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
                  </div>
                );
              })}
            </div>

            {/* Primary Dashed Add Another Question Button (matching Home Setup style) */}
            <button
              type="button"
              onClick={() => handleAddItem(lastItemType)}
              className="w-full py-4 border-2 border-dashed border-sky-300 dark:border-sky-700 rounded-2xl text-sky-700 dark:text-sky-300 font-bold hover:bg-sky-50 dark:hover:bg-sky-950/40 hover:border-sky-400 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus size={20} />
              <span>Add Another Question ({getFormatMeta(lastItemType).shortLabel})</span>
            </button>

            {/* Compact Quick-Add Question Type Bar */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Or add a different question type
              </span>
              <div className="flex flex-wrap gap-2">
                {UNIVERSAL_FORMAT_LIST.map((fmt) => (
                  <button
                    key={fmt.type}
                    type="button"
                    onClick={() => handleAddItem(fmt.type)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-slate-800 hover:border-sky-300 dark:hover:border-sky-700 transition-colors cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${FORMAT_ICON_STYLES[fmt.type]}`}
                    >
                      {FORMAT_ICONS[fmt.type]}
                    </span>
                    <span>{fmt.shortLabel}</span>
                    <Plus size={13} className="text-slate-400" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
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
              <h3 className="text-xl font-black text-slate-900 dark:text-white">Save Game</h3>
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
                className="flex items-center gap-3.5 p-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-left transition-all shadow-lg shadow-blue-600/25 cursor-pointer"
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
              <h3 className="text-xl font-black text-slate-900 dark:text-white">Bulk Paste</h3>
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
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl p-4 text-sm font-medium text-slate-800 dark:text-white outline-none focus:border-blue-500"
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
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs cursor-pointer shadow-md"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: HOW TO BULK PASTE VIDEO GUIDE                    */}
      {/* ========================================================= */}
      <BulkPasteVideoModal
        isOpen={showVideoGuide}
        onClose={() => setShowVideoGuide(false)}
        onOpenBulkPasteWithSample={(sampleText) => {
          setShowVideoGuide(false);
          setBulkFormat('multiple-choice');
          setBulkText(sampleText);
          setShowBulkModal(true);
        }}
      />
    </div>
  );
}
