import React, { useState, useEffect, useMemo } from 'react';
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
  'multiple-choice': <ListChecks size={16} />,
  'true-false': <ToggleLeft size={16} />,
  'fill-blank': <TextCursorInput size={16} />,
  anagram: <Shuffle size={16} />,
  'arrange-words': <AlignLeft size={16} />,
  flashcard: <Layers size={16} />,
  'single-answer': <MessageSquare size={16} />,
};

const FORMAT_BUTTON_STYLES: Record<UniversalQuestionType, string> = {
  'multiple-choice':
    'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700 hover:bg-blue-100 dark:hover:bg-blue-900/50',
  'true-false':
    'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/50',
  'fill-blank':
    'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50',
  anagram:
    'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700 hover:bg-purple-100 dark:hover:bg-purple-900/50',
  'arrange-words':
    'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border-cyan-300 dark:border-cyan-700 hover:bg-cyan-100 dark:hover:bg-cyan-900/50',
  flashcard:
    'bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 border-pink-300 dark:border-pink-700 hover:bg-pink-100 dark:hover:bg-pink-900/50',
  'single-answer':
    'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-700 hover:bg-orange-100 dark:hover:bg-orange-900/50',
};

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
  };

  const handleChangeItemFormat = (itemId: string, targetType: UniversalQuestionType) => {
    updateItem(itemId, (prev) => convertUniversalItemFormat(prev, targetType));
  };

  const handleDuplicateItem = (itemId: string) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === itemId);
      if (idx === -1) return prev;
      const source = prev[idx];
      const clone: UniversalGameItem = {
        ...JSON.parse(JSON.stringify(source)),
        id: `uitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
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
    setBulkText('');
    setShowBulkModal(false);
    showToast(`Imported ${imported.length} items!`);
  };

  return (
    <div
      id="universal-game-creator-container"
      className="w-full h-full flex-1 bg-slate-200/70 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col font-['Plus_Jakarta_Sans','DM_Sans',sans-serif] overflow-y-auto custom-scrollbar relative"
    >
      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-[110] px-4 py-3 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-in fade-in slide-in-from-top-3 duration-200">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="w-full max-w-4xl mx-auto py-6 px-4 flex flex-col gap-5 pb-12">
        {/* ========================================================= */}
        {/* TOP HEADER & SETUP CARD                                   */}
        {/* ========================================================= */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-300/90 dark:border-slate-800 shadow-xl overflow-hidden">
          {/* Header Row */}
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onViewChange('games')}
                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white font-extrabold text-sm transition-colors cursor-pointer border border-slate-300 dark:border-slate-700 shrink-0"
              >
                <ArrowLeft size={18} />
                <span>Back</span>
              </button>

              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                CREATE GAME
              </h1>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/50 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-700 font-extrabold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                <FileText size={16} />
                <span>Bulk Paste</span>
              </button>

              <button
                type="button"
                onClick={handleSaveButtonClick}
                disabled={isSaving}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-sm transition-all shadow-md shadow-indigo-600/25 cursor-pointer disabled:opacity-60"
              >
                <Save size={17} />
                <span>{isSaving ? 'Saving...' : 'Save Game'}</span>
              </button>

              <FullscreenButton
                targetId="universal-game-creator-container"
                className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700"
              />
            </div>
          </div>

          {/* Topic, Class Level, Folder & Generate Images */}
          <div className="p-5 sm:p-6 flex flex-col gap-5">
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

            {/* Clean Quick-Add Format Buttons (No extra words) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
              {UNIVERSAL_FORMAT_LIST.map((fmt) => (
                <button
                  key={fmt.type}
                  type="button"
                  onClick={() => handleAddItem(fmt.type)}
                  className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl border font-extrabold text-xs transition-all cursor-pointer active:scale-95 ${FORMAT_BUTTON_STYLES[fmt.type]}`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="shrink-0">{FORMAT_ICONS[fmt.type]}</span>
                    <span className="truncate">{fmt.shortLabel}</span>
                  </span>
                  <Plus size={14} className="shrink-0 opacity-75" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* QUESTION & ACTIVITY ITEM CARDS                            */}
        {/* ========================================================= */}
        <div className="flex flex-col gap-4">
          {items.map((item, globalIndex) => {
            const seed = reshuffleSeeds[item.id] || 1;

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-slate-300/90 dark:border-slate-800 shadow-md overflow-hidden"
              >
                {/* Item Header Bar */}
                <div className="px-4 sm:px-5 py-3 bg-slate-100/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                      #{globalIndex + 1}
                    </span>

                    {/* Direct Format Selector — just the words, no "Switch to:" */}
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute left-3 text-slate-600 dark:text-slate-300">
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
                        className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 cursor-pointer shadow-2xs"
                      >
                        {UNIVERSAL_FORMAT_LIST.map((f) => (
                          <option key={f.type} value={f.type}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Item Actions */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveItem(item.id, -1)}
                      disabled={globalIndex === 0}
                      className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(item.id, 1)}
                      disabled={globalIndex === items.length - 1}
                      className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateItem(item.id)}
                      className="p-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 cursor-pointer"
                      title="Duplicate"
                    >
                      <Copy size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-500 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-300 dark:border-rose-800 transition-colors cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* ========================================================= */}
                {/* FORMAT 1: MULTIPLE CHOICE                                 */}
                {/* ========================================================= */}
                {item.type === 'multiple-choice' && (
                  <div className="p-5 flex flex-col gap-4">
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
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
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          Answers
                        </label>
                        {(item.options || []).length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                options: [
                                  ...(prev.options || []),
                                  `Option ${(prev.options || []).length + 1}`,
                                ],
                              }))
                            }
                            className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={13} />
                            <span>Add Option</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(item.options || ['', '', '', '']).map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-1.5">
                            <SmartOptionInput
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
                              placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                              radioName={`mc_correct_${item.id}`}
                              contentMode={contentMode}
                            />
                            {(item.options || []).length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(item.id, (prev) => {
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
                {item.type === 'true-false' && (
                  <div className="p-5 flex flex-col gap-4">
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Statement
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
                        placeholder="Type statement..."
                      />
                    </div>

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
                        className={`py-2.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 border-2 transition-all cursor-pointer ${
                          item.isTrue !== false
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-emerald-400'
                        }`}
                      >
                        <CheckCircle2 size={17} />
                        <span>TRUE</span>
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
                        className={`py-2.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 border-2 transition-all cursor-pointer ${
                          item.isTrue === false
                            ? 'bg-rose-600 text-white border-rose-600 shadow-md'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-rose-400'
                        }`}
                      >
                        <X size={17} />
                        <span>FALSE</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 3: FILL IN THE BLANKS                              */}
                {/* ========================================================= */}
                {item.type === 'fill-blank' && (
                  <div className="p-5 flex flex-col gap-4">
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                        Sentence
                      </label>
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
                    </div>

                    {Boolean((item.fullSentence || item.prompt || '').trim()) && (
                      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-3 flex flex-col gap-2">
                        <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                          Click word to make blank:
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
                                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer border ${
                                    isSelectedBlank
                                      ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-amber-500'
                                  }`}
                                >
                                  {isSelectedBlank ? `[ ${cleanToken} ]` : rawToken}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-extrabold text-emerald-600 dark:text-emerald-400 mb-1">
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
                          className="w-full bg-emerald-50 dark:bg-emerald-950/30 border-2 border-emerald-500 rounded-xl px-3.5 py-2.5 text-sm font-extrabold text-emerald-900 dark:text-emerald-200 outline-none"
                        />
                      </div>

                      {[0, 1, 2].map((dIdx) => (
                        <div key={dIdx}>
                          <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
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
                            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none focus:border-indigo-500"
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
                  <div className="p-5 flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-purple-600 dark:text-purple-400 mb-1.5">
                          Word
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
                          className="w-full bg-purple-50 dark:bg-purple-950/30 border-2 border-purple-500/60 rounded-xl px-4 py-3 text-base font-black tracking-widest uppercase text-purple-900 dark:text-purple-200 outline-none focus:border-purple-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                          Clue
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
                      <div className="bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-1.5">
                          {scrambleWordLetters(item.anagramWord || '', globalIndex + seed).map(
                            (letter, lIdx) => (
                              <span
                                key={`${letter}_${lIdx}`}
                                className="w-9 h-10 rounded-xl bg-white dark:bg-slate-800 border-2 border-b-4 border-purple-500/60 text-purple-900 dark:text-purple-200 font-black text-base flex items-center justify-center"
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
                          className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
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
                  <div className="p-5 flex flex-col gap-4">
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400 mb-1.5">
                        Sentence
                      </label>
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
                    </div>

                    {Boolean((item.targetSentence || '').trim()) && (
                      <div className="bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-2">
                          {scrambleSentenceTokens(
                            item.targetSentence || '',
                            globalIndex + seed
                          ).map((word, wIdx) => (
                            <span
                              key={`${word}_${wIdx}`}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-b-4 border-cyan-500/60 text-cyan-950 dark:text-cyan-100 font-extrabold text-sm"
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
                              [item.id]: (prev[item.id] || 1) + 1,
                            }))
                          }
                          className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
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
                  <div className="p-5 flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3">
                      {/* Front */}
                      <div className="bg-pink-50/70 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-800/60 rounded-2xl p-4 flex flex-col gap-2">
                        <label className="text-xs font-extrabold uppercase tracking-wider text-pink-600 dark:text-pink-400">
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

                      {/* Swap */}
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
                          className="p-3 rounded-2xl bg-slate-100 hover:bg-pink-500 hover:text-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                          title="Swap Front & Back"
                        >
                          <ArrowLeftRight size={18} />
                        </button>
                      </div>

                      {/* Back */}
                      <div className="bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-4 flex flex-col gap-2">
                        <label className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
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
                  </div>
                )}

                {/* ========================================================= */}
                {/* FORMAT 7: SINGLE ANSWER                                   */}
                {/* ========================================================= */}
                {item.type === 'single-answer' && (
                  <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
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
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400 mb-1.5">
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
                        className="w-full bg-orange-50 dark:bg-orange-950/30 border-2 border-orange-500/60 rounded-xl px-4 py-3 text-sm font-extrabold text-orange-950 dark:text-orange-200 outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ========================================================= */}
        {/* BOTTOM ADD BAR & SAVE BUTTON                              */}
        {/* ========================================================= */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-slate-300/90 dark:border-slate-800 p-4 sm:p-5 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            {UNIVERSAL_FORMAT_LIST.map((fmt) => (
              <button
                key={fmt.type}
                type="button"
                onClick={() => handleAddItem(fmt.type)}
                className={`px-3 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${FORMAT_BUTTON_STYLES[fmt.type]}`}
              >
                <Plus size={14} />
                <span>{fmt.shortLabel}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSaveButtonClick}
            disabled={isSaving}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm shadow-lg shadow-indigo-600/25 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <Save size={18} />
            <span>{isSaving ? 'Saving...' : 'Save Game'}</span>
          </button>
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
