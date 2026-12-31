import { parseOptionContent, formatOptionContent } from './mediaAndPresets';
import { createBalancedSlotBag, shuffleMcqEntriesBalanced } from './hamscanEngine';

export type UniversalQuestionType =
  | 'multiple-choice'
  | 'true-false'
  | 'fill-blank'
  | 'anagram'
  | 'arrange-words'
  | 'flashcard'
  | 'single-answer';

export interface UniversalGameItem {
  id: string;
  type: UniversalQuestionType;
  /** Primary prompt, question, clue, or sentence (with ____ for fill-blank) */
  prompt: string;
  /** Prompt / front media URL */
  image?: string | null;
  /** Target word (anagram / fill-blank), full ordered sentence (arrange-words), back text (flashcard), or single answer */
  correctAnswer?: string;
  /** Back media for flashcard or answer media */
  backMedia?: string;
  /** Choices for multiple-choice, true-false, or custom distractors for fill-blank / anagram / arrange-words */
  options: string[];
  /** Per-option media URLs */
  optionImages?: string[];
  /** Correct option index in options[] */
  answerIndex: number;
  /** Optional hint or full unblanked sentence */
  hint?: string;
  /** Format-specific convenience properties used by UniversalGameCreator */
  isTrue?: boolean;
  fullSentence?: string;
  blankWord?: string;
  distractors?: string[];
  anagramWord?: string;
  targetSentence?: string;
  frontText?: string;
  frontMedia?: string;
  backText?: string;
  singleAnswer?: string;
}

export interface QuestionFormatMeta {
  id: UniversalQuestionType;
  type: UniversalQuestionType;
  label: string;
  shortLabel: string;
  description: string;
  badgeBg: string;
  badgeText: string;
  borderAccent: string;
  buttonGrad: string;
}

export const UNIVERSAL_FORMAT_LIST: QuestionFormatMeta[] = [
  {
    id: 'multiple-choice',
    type: 'multiple-choice',
    label: 'Multiple Choice',
    shortLabel: 'Multiple Choice',
    description: 'Question with 2 to 4 answer choices',
    badgeBg: 'bg-indigo-500/15 border-indigo-500/30',
    badgeText: 'text-indigo-700 dark:text-indigo-300',
    borderAccent: 'border-indigo-400 dark:border-indigo-500',
    buttonGrad: 'from-indigo-500 to-blue-600',
  },
  {
    id: 'true-false',
    type: 'true-false',
    label: 'True or False',
    shortLabel: 'True / False',
    description: 'Statement where students choose True or False',
    badgeBg: 'bg-emerald-500/15 border-emerald-500/30',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    borderAccent: 'border-emerald-400 dark:border-emerald-500',
    buttonGrad: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'fill-blank',
    type: 'fill-blank',
    label: 'Fill in the Blanks',
    shortLabel: 'Fill in Blank',
    description: 'Sentence with a missing word (____) to complete',
    badgeBg: 'bg-amber-500/15 border-amber-500/30',
    badgeText: 'text-amber-700 dark:text-amber-300',
    borderAccent: 'border-amber-400 dark:border-amber-500',
    buttonGrad: 'from-amber-500 to-orange-600',
  },
  {
    id: 'anagram',
    type: 'anagram',
    label: 'Anagram',
    shortLabel: 'Anagram',
    description: 'Unscramble mixed letters to spell the target word',
    badgeBg: 'bg-violet-500/15 border-violet-500/30',
    badgeText: 'text-violet-700 dark:text-violet-300',
    borderAccent: 'border-violet-400 dark:border-violet-500',
    buttonGrad: 'from-violet-500 to-purple-600',
  },
  {
    id: 'arrange-words',
    type: 'arrange-words',
    label: 'Arrange the Words',
    shortLabel: 'Arrange Words',
    description: 'Put scrambled words in the right order to build a sentence',
    badgeBg: 'bg-sky-500/15 border-sky-500/30',
    badgeText: 'text-sky-700 dark:text-sky-300',
    borderAccent: 'border-sky-400 dark:border-sky-500',
    buttonGrad: 'from-sky-500 to-cyan-600',
  },
  {
    id: 'flashcard',
    type: 'flashcard',
    label: 'Flashcard',
    shortLabel: 'Flashcard',
    description: '2-sided Front & Back card for Flip, Memory & Quiz games',
    badgeBg: 'bg-rose-500/15 border-rose-500/30',
    badgeText: 'text-rose-700 dark:text-rose-300',
    borderAccent: 'border-rose-400 dark:border-rose-500',
    buttonGrad: 'from-rose-500 to-pink-600',
  },
  {
    id: 'single-answer',
    type: 'single-answer',
    label: 'Single Answer',
    shortLabel: 'Single Answer',
    description: 'Direct prompt & reveal answer for Mystery Box & Game Shows',
    badgeBg: 'bg-orange-500/15 border-orange-500/30',
    badgeText: 'text-orange-700 dark:text-orange-300',
    borderAccent: 'border-orange-400 dark:border-orange-500',
    buttonGrad: 'from-orange-500 to-red-600',
  },
];

export function getFormatMeta(type?: string): QuestionFormatMeta {
  return (
    UNIVERSAL_FORMAT_LIST.find((f) => f.id === type) ||
    UNIVERSAL_FORMAT_LIST[0]
  );
}

/** Deterministic scramble of letters in a word so it never equals the original word when length > 1 */
export function scrambleWordLetters(word: string, seedOffset: number = 0): string[] {
  const clean = (word || '').trim();
  if (!clean) return [];
  const chars = Array.from(clean);
  if (chars.length <= 1) return chars;

  const copy = [...chars];
  let seed = seedOffset + 17;
  for (let i = 0; i < clean.length; i++) {
    seed = (seed * 31 + clean.charCodeAt(i)) % 9973;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 73 + i * 19) % 9973;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.join('') === chars.join('') && copy.length >= 2) {
    [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  }
  return copy;
}

/** Deterministic scramble of words in a sentence so it differs from the original order */
export function scrambleSentenceTokens(sentence: string, seedOffset: number = 0): string[] {
  const tokens = (sentence || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length <= 1) return tokens;

  const copy = [...tokens];
  let seed = seedOffset + 29;
  for (let i = 0; i < sentence.length; i++) {
    seed = (seed * 37 + sentence.charCodeAt(i)) % 9973;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 89 + i * 23) % 9973;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.join(' ') === tokens.join(' ') && copy.length >= 2) {
    [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  }
  return copy;
}

/** Generate plausible spelling/word distractors for an anagram word */
function makeAnagramDistractors(word: string, siblingWords: string[]): string[] {
  const clean = word.trim();
  const distractors: string[] = [];
  const lowerSet = new Set<string>([clean.toLowerCase()]);

  for (const sib of siblingWords) {
    const s = sib.trim();
    if (s && !lowerSet.has(s.toLowerCase())) {
      lowerSet.add(s.toLowerCase());
      distractors.push(s);
      if (distractors.length >= 3) return distractors;
    }
  }

  // Also create scrambled/misspelled variants if needed
  for (let s = 1; s <= 5 && distractors.length < 3; s++) {
    const scrambled = scrambleWordLetters(clean, s * 13).join('');
    if (scrambled && !lowerSet.has(scrambled.toLowerCase())) {
      lowerSet.add(scrambled.toLowerCase());
      distractors.push(scrambled);
    }
  }

  const fallbacks = ['apple', 'happy', 'school', 'friend'];
  for (const fb of fallbacks) {
    if (distractors.length >= 3) break;
    if (!lowerSet.has(fb)) {
      lowerSet.add(fb);
      distractors.push(fb);
    }
  }
  return distractors.slice(0, 3);
}

/** Generate plausible sentence-order distractors */
function makeSentenceOrderDistractors(sentence: string, siblingAnswers: string[]): string[] {
  const clean = sentence.trim();
  const distractors: string[] = [];
  const lowerSet = new Set<string>([clean.toLowerCase()]);

  for (let s = 1; s <= 5 && distractors.length < 3; s++) {
    const alt = scrambleSentenceTokens(clean, s * 17).join(' ');
    if (alt && !lowerSet.has(alt.toLowerCase())) {
      lowerSet.add(alt.toLowerCase());
      distractors.push(alt);
    }
  }

  for (const sib of siblingAnswers) {
    if (distractors.length >= 3) break;
    const s = sib.trim();
    if (s && !lowerSet.has(s.toLowerCase())) {
      lowerSet.add(s.toLowerCase());
      distractors.push(s);
    }
  }

  return distractors.slice(0, 3);
}

export function createBlankUniversalItem(
  type: UniversalQuestionType = 'multiple-choice',
  index: number = 0
): UniversalGameItem {
  const id = `u_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'true-false') {
    return {
      id,
      type: 'true-false',
      prompt: '',
      image: '',
      correctAnswer: 'True',
      isTrue: true,
      backMedia: '',
      options: ['True', 'False'],
      optionImages: ['', ''],
      answerIndex: 0,
    };
  }
  if (type === 'fill-blank') {
    return {
      id,
      type: 'fill-blank',
      prompt: 'She ____ to school every day.',
      fullSentence: 'She goes to school every day.',
      blankWord: 'goes',
      distractors: ['go', 'going', 'went'],
      image: '',
      correctAnswer: 'goes',
      backMedia: '',
      options: ['goes', 'go', 'going', 'went'],
      optionImages: ['', '', '', ''],
      answerIndex: 0,
      hint: 'She goes to school every day.',
    };
  }
  if (type === 'anagram') {
    return {
      id,
      type: 'anagram',
      prompt: '',
      anagramWord: '',
      image: '',
      correctAnswer: '',
      backMedia: '',
      options: [],
      optionImages: [],
      answerIndex: 0,
    };
  }
  if (type === 'arrange-words') {
    return {
      id,
      type: 'arrange-words',
      prompt: '',
      targetSentence: '',
      image: '',
      correctAnswer: '',
      backMedia: '',
      options: [],
      optionImages: [],
      answerIndex: 0,
    };
  }
  if (type === 'flashcard') {
    return {
      id,
      type: 'flashcard',
      prompt: '',
      frontText: '',
      frontMedia: '',
      backText: '',
      image: '',
      correctAnswer: '',
      backMedia: '',
      options: [],
      optionImages: [],
      answerIndex: 0,
    };
  }
  if (type === 'single-answer') {
    return {
      id,
      type: 'single-answer',
      prompt: '',
      singleAnswer: '',
      image: '',
      correctAnswer: '',
      backMedia: '',
      options: [''],
      optionImages: [''],
      answerIndex: 0,
    };
  }
  return {
    id,
    type: 'multiple-choice',
    prompt: '',
    image: '',
    correctAnswer: '',
    backMedia: '',
    options: ['', '', '', ''],
    optionImages: ['', '', '', ''],
    answerIndex: 0,
  };
}

/** Convert an item from one format to another without losing existing text or media */
export function convertUniversalItemFormat(
  item: UniversalGameItem,
  nextType: UniversalQuestionType
): UniversalGameItem {
  if (item.type === nextType) return item;

  const currentPrimaryAnswer =
    item.correctAnswer?.trim() ||
    item.anagramWord?.trim() ||
    item.targetSentence?.trim() ||
    item.blankWord?.trim() ||
    item.backText?.trim() ||
    item.singleAnswer?.trim() ||
    item.options?.[item.answerIndex]?.trim() ||
    item.options?.[0]?.trim() ||
    '';

  if (nextType === 'true-false') {
    const isFalse = currentPrimaryAnswer.toLowerCase() === 'false' || item.isTrue === false;
    return {
      ...item,
      type: 'true-false',
      isTrue: !isFalse,
      correctAnswer: isFalse ? 'False' : 'True',
      options: ['True', 'False'],
      optionImages: ['', ''],
      answerIndex: isFalse ? 1 : 0,
    };
  }

  if (nextType === 'multiple-choice') {
    const existingOpts = (item.options || []).filter((o) => o && o.trim() !== '');
    let nextOpts = [...existingOpts];
    if (nextOpts.length === 0 && currentPrimaryAnswer) {
      nextOpts = [currentPrimaryAnswer, '', '', ''];
    }
    while (nextOpts.length < 4) nextOpts.push('');
    const nextImgs = [...(item.optionImages || [])];
    while (nextImgs.length < nextOpts.length) nextImgs.push('');
    if (item.backMedia && !nextImgs[0]) {
      nextImgs[0] = item.backMedia;
    }
    return {
      ...item,
      type: 'multiple-choice',
      correctAnswer: currentPrimaryAnswer,
      options: nextOpts.slice(0, 4),
      optionImages: nextImgs.slice(0, 4),
      answerIndex: Math.min(Math.max(0, item.answerIndex), 3),
    };
  }

  if (nextType === 'fill-blank') {
    let promptText = item.fullSentence || item.prompt || '';
    let targetWord = item.blankWord || currentPrimaryAnswer;
    const baseSentence = promptText;
    if (!promptText.includes('___') && promptText.trim().split(/\s+/).length >= 3) {
      const words = promptText.trim().split(/\s+/);
      const pickIdx = Math.min(1, words.length - 1);
      if (!targetWord) targetWord = words[pickIdx].replace(/[.,!?]/g, '');
      words[pickIdx] = '____';
      promptText = words.join(' ');
    }
    const distractors = (item.options || [])
      .filter((_, idx) => idx !== item.answerIndex)
      .filter((o) => o && o.trim() !== '');
    return {
      ...item,
      type: 'fill-blank',
      prompt: promptText,
      fullSentence: baseSentence,
      blankWord: targetWord,
      distractors: distractors.slice(0, 3),
      correctAnswer: targetWord,
      options: [targetWord, ...distractors].slice(0, 4),
      answerIndex: 0,
    };
  }

  if (nextType === 'anagram') {
    const wordVal = item.anagramWord || currentPrimaryAnswer || item.prompt.trim();
    return {
      ...item,
      type: 'anagram',
      anagramWord: wordVal,
      correctAnswer: wordVal,
    };
  }

  if (nextType === 'arrange-words') {
    const sentenceCandidate =
      item.targetSentence ||
      (currentPrimaryAnswer.split(/\s+/).length >= 2
        ? currentPrimaryAnswer
        : item.prompt.trim());
    return {
      ...item,
      type: 'arrange-words',
      targetSentence: sentenceCandidate,
      correctAnswer: sentenceCandidate,
    };
  }

  if (nextType === 'flashcard') {
    const backImg =
      item.backMedia ||
      (item.optionImages && item.optionImages[item.answerIndex]) ||
      '';
    return {
      ...item,
      type: 'flashcard',
      frontText: item.frontText || item.prompt || '',
      frontMedia: item.frontMedia || item.image || '',
      backText: item.backText || currentPrimaryAnswer,
      correctAnswer: currentPrimaryAnswer,
      backMedia: backImg,
    };
  }

  // single-answer
  return {
    ...item,
    type: 'single-answer',
    singleAnswer: currentPrimaryAnswer,
    correctAnswer: currentPrimaryAnswer,
    options: [currentPrimaryAnswer],
    answerIndex: 0,
  };
}

/** Hydrate any existing saved game object into UniversalGameItem[] */
export function hydrateUniversalItemsFromGame(gameData: any): UniversalGameItem[] {
  if (!gameData || typeof gameData !== 'object') {
    return [
      createBlankUniversalItem('multiple-choice', 0),
      createBlankUniversalItem('fill-blank', 1),
      createBlankUniversalItem('anagram', 2),
    ];
  }

  if (Array.isArray(gameData.universalItems) && gameData.universalItems.length > 0) {
    return gameData.universalItems.map((u: any, idx: number) => ({
      id: u.id || `u_${Date.now()}_${idx}`,
      type: (u.type as UniversalQuestionType) || 'multiple-choice',
      prompt: u.prompt ?? '',
      image: u.image ?? '',
      correctAnswer:
        u.correctAnswer ??
        u.anagramWord ??
        u.targetSentence ??
        u.blankWord ??
        u.backText ??
        u.singleAnswer ??
        '',
      backMedia: u.backMedia ?? '',
      options: Array.isArray(u.options) ? u.options : ['', '', '', ''],
      optionImages: Array.isArray(u.optionImages) ? u.optionImages : ['', '', '', ''],
      answerIndex: typeof u.answerIndex === 'number' ? u.answerIndex : 0,
      hint: u.hint || '',
      isTrue: typeof u.isTrue === 'boolean' ? u.isTrue : u.answerIndex !== 1,
      fullSentence: u.fullSentence ?? u.hint ?? u.prompt ?? '',
      blankWord: u.blankWord ?? u.correctAnswer ?? '',
      distractors: Array.isArray(u.distractors) ? u.distractors : (u.options || []).slice(1, 4),
      anagramWord: u.anagramWord ?? u.correctAnswer ?? '',
      targetSentence: u.targetSentence ?? u.correctAnswer ?? '',
      frontText: u.frontText ?? u.prompt ?? '',
      frontMedia: u.frontMedia ?? u.image ?? '',
      backText: u.backText ?? u.correctAnswer ?? '',
      singleAnswer: u.singleAnswer ?? u.correctAnswer ?? '',
    }));
  }

  const rawQuestions =
    Array.isArray(gameData.customQuestions) && gameData.customQuestions.length > 0
      ? gameData.customQuestions
      : Array.isArray(gameData.questions) && gameData.questions.length > 0
      ? gameData.questions
      : [];

  if (
    rawQuestions.length === 0 &&
    Array.isArray(gameData.cards) &&
    gameData.cards.length > 0
  ) {
    return gameData.cards.map((c: any, idx: number) => {
      const parsedF = parseOptionContent(c.frontText ?? c.front ?? '');
      const parsedB = parseOptionContent(c.backText ?? c.back ?? '');
      return {
        id: String(c.id || `u_card_${idx}`),
        type: 'flashcard' as UniversalQuestionType,
        prompt: parsedF.text,
        image: c.frontMedia || c.image || parsedF.imageUrl || '',
        correctAnswer: parsedB.text,
        backMedia: c.backMedia || parsedB.imageUrl || '',
        options: [parsedB.text || 'Answer'],
        optionImages: [c.backMedia || parsedB.imageUrl || ''],
        answerIndex: 0,
      };
    });
  }

  if (rawQuestions.length > 0) {
    return rawQuestions.map((q: any, idx: number) => {
      const parsedQ = parseOptionContent(q.text || q.question || '');
      const rawOpts: string[] = Array.isArray(q.options)
        ? q.options.map((o: any) => (typeof o === 'string' ? o : o?.text || ''))
        : Array.isArray(q.answers)
        ? q.answers.map((a: any) => (typeof a === 'string' ? a : a?.text || ''))
        : [];

      const parsedOpts = rawOpts.map((o) => parseOptionContent(o));
      const cleanOpts = parsedOpts.map((p) => p.text);
      const optImages = parsedOpts.map(
        (p, i) =>
          (Array.isArray(q.optionImages) && q.optionImages[i]) || p.imageUrl || ''
      );

      const ansIdx =
        typeof q.answerIndex === 'number'
          ? q.answerIndex
          : typeof q.correct === 'number'
          ? q.correct
          : 0;
      const primaryAns =
        q.targetWord ||
        q.correctAnswerText ||
        cleanOpts[ansIdx] ||
        cleanOpts[0] ||
        '';

      let detectedType: UniversalQuestionType = (q.questionFormat || q.type) as UniversalQuestionType;
      if (
        !detectedType ||
        ![
          'multiple-choice',
          'true-false',
          'fill-blank',
          'anagram',
          'arrange-words',
          'flashcard',
          'single-answer',
        ].includes(detectedType)
      ) {
        const nonEmptyOpts = cleanOpts.filter((s) => s.trim() !== '');
        if (
          nonEmptyOpts.length === 2 &&
          nonEmptyOpts.some((s) => s.toLowerCase() === 'true') &&
          nonEmptyOpts.some((s) => s.toLowerCase() === 'false')
        ) {
          detectedType = 'true-false';
        } else if (parsedQ.text.includes('___')) {
          detectedType = 'fill-blank';
        } else if (nonEmptyOpts.length <= 1) {
          detectedType = 'single-answer';
        } else {
          detectedType = 'multiple-choice';
        }
      }

      const paddedOpts = [...cleanOpts];
      const paddedImgs = [...optImages];
      if (detectedType === 'multiple-choice') {
        while (paddedOpts.length < 4) paddedOpts.push('');
        while (paddedImgs.length < 4) paddedImgs.push('');
      }

      return {
        id: String(q.id || `u_q_${idx}`),
        type: detectedType,
        prompt: q.rawPrompt ?? parsedQ.text,
        image: q.image || q.imageUrl || parsedQ.imageUrl || '',
        correctAnswer: primaryAns,
        backMedia: q.backMedia || optImages[ansIdx] || '',
        options: paddedOpts,
        optionImages: paddedImgs,
        answerIndex: Math.max(0, Math.min(ansIdx, Math.max(0, paddedOpts.length - 1))),
        hint: q.hint || '',
        isTrue: ansIdx === 0,
        fullSentence: q.fullSentence || q.hint || parsedQ.text,
        blankWord: q.blankWord || q.targetWord || primaryAns,
        distractors: cleanOpts.filter((_, i) => i !== ansIdx).slice(0, 3),
        anagramWord: q.anagramWord || q.targetWord || primaryAns,
        targetSentence: q.targetSentence || primaryAns,
        frontText: q.frontText || parsedQ.text,
        frontMedia: q.frontMedia || q.image || parsedQ.imageUrl || '',
        backText: q.backText || primaryAns,
        singleAnswer: primaryAns,
      };
    });
  }

  return [createBlankUniversalItem('multiple-choice', 0)];
}

/**
 * Compile UniversalGameItem[] into a unified game payload that every game mode
 * (Flashcards, Memory Grid, Mystery Box, Bubble Pop, Bubble Island, HamScan,
 * Mosquito Slap, Roller Coaster, Yoga Quiz, Shark Attack, Family Feud, Sumo,
 * Hamster Paintball, Tic-Tac-Toe, and Study Mode) can play seamlessly.
 */
export function compileUniversalGamePayload(
  items: UniversalGameItem[],
  meta: {
    id?: string | number | null;
    topic?: string;
    classLevel?: string;
    folderId?: string | null;
    isPublic?: boolean;
    contentMode?: 'words' | 'photos_gifs' | 'both';
    userId?: string;
    creatorName?: string;
    creatorEmail?: string;
  } = {}
) {
  const validItems = items.filter(
    (it) =>
      (it.prompt || '').trim() !== '' ||
      (it.correctAnswer || '').trim() !== '' ||
      (it.anagramWord || '').trim() !== '' ||
      (it.targetSentence || '').trim() !== '' ||
      (it.fullSentence || '').trim() !== '' ||
      (it.blankWord || '').trim() !== '' ||
      (it.frontText || '').trim() !== '' ||
      (it.backText || '').trim() !== '' ||
      (it.singleAnswer || '').trim() !== '' ||
      (it.image || '').trim() !== '' ||
      (it.frontMedia || '').trim() !== '' ||
      (it.backMedia || '').trim() !== '' ||
      (it.options || []).some((o) => o && o.trim() !== '')
  );

  // Collect all primary answers across the deck to use as smart distractors when needed
  const deckAnswerPool = validItems
    .map(
      (it) =>
        (it.correctAnswer || '').trim() ||
        (it.anagramWord || '').trim() ||
        (it.targetSentence || '').trim() ||
        (it.blankWord || '').trim() ||
        (it.backText || '').trim() ||
        (it.singleAnswer || '').trim() ||
        it.options?.[it.answerIndex]?.trim() ||
        it.options?.[0]?.trim() ||
        (it.prompt || '').trim()
    )
    .filter((s) => s.length > 0);

  const pickDeckDistractors = (correctAns: string, count: number = 3, customPool?: string[]): string[] => {
    const result: string[] = [];
    const seen = new Set<string>([correctAns.trim().toLowerCase()]);
    const candidates = [...(customPool || []), ...deckAnswerPool, 'Option B', 'Option C', 'Option D'];
    for (const cand of candidates) {
      const c = (cand || '').trim();
      if (c && !seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        result.push(c);
        if (result.length >= count) break;
      }
    }
    return result;
  };

  // Precompute flashcard back pairs (label + media) so distractor cards keep their images paired
  const flashcardBackPool = validItems
    .filter((it) => it.type === 'flashcard')
    .map((it) => {
      const backText = (it.backText ?? it.correctAnswer ?? '').trim();
      const backMedia = it.backMedia || '';
      const frontText = (it.frontText ?? it.prompt ?? '').trim();
      const label = backText || (backMedia ? 'Picture Match' : frontText || 'Answer');
      return { label, media: backMedia };
    });

  const slotBag = createBalancedSlotBag();

  const shuffleCompiledOptions = (
    entries: { opt: string; img: string }[],
    correctIdx: number = 0
  ) => {
    const { items, correctIndex } = shuffleMcqEntriesBalanced(
      entries,
      correctIdx,
      (e) => parseOptionContent(e.opt).text || e.opt,
      slotBag
    );
    return {
      options: items.map((e) => e.opt),
      optionImages: items.map((e) => e.img || ''),
      answerIndex: correctIndex,
    };
  };

  const compiledQuestions = validItems.map((it, idx) => {
    const qId = it.id || `q_${idx + 1}`;
    const type = it.type;

    if (type === 'true-false') {
      const isFalse =
        it.isTrue === false ||
        (it.correctAnswer || '').trim().toLowerCase() === 'false' ||
        it.answerIndex === 1;
      const statement = (it.prompt || '').trim() || 'True or False?';
      return {
        id: qId,
        type: 'true-false',
        questionFormat: 'true-false',
        rawPrompt: it.prompt,
        text: statement,
        question: statement,
        options: ['True', 'False'],
        optionImages: ['', ''],
        answerIndex: isFalse ? 1 : 0,
        correct: isFalse ? 1 : 0,
        correctAnswerText: isFalse ? 'False' : 'True',
        image: it.image || '',
        imageUrl: it.image || '',
        points: 15,
      };
    }

    if (type === 'fill-blank') {
      const targetWord =
        (it.blankWord || '').trim() ||
        (it.correctAnswer || '').trim() ||
        it.options?.[0]?.trim() ||
        'answer';
      let blankSentence = (it.prompt || it.fullSentence || '').trim();
      if (!blankSentence.includes('___') && blankSentence && targetWord) {
        const escaped = targetWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`\\b${escaped}\\b`, 'i');
        if (regex.test(blankSentence)) {
          blankSentence = blankSentence.replace(regex, '____');
        } else {
          blankSentence = `${blankSentence} (____)`;
        }
      }
      if (!blankSentence) {
        blankSentence = 'Fill in the blank: ____';
      }

      const rawCustomDistractors = Array.isArray(it.distractors)
        ? it.distractors
        : (it.options || []).slice(1);
      const customDistractors = rawCustomDistractors
        .map((o) => (o || '').trim())
        .filter((o) => o && o.toLowerCase() !== targetWord.toLowerCase());
      const distractors = pickDeckDistractors(targetWord, 3, customDistractors);
      const shuffled = shuffleCompiledOptions(
        [targetWord, ...distractors].slice(0, 4).map((opt) => ({ opt, img: '' })),
        0
      );

      return {
        id: qId,
        type: 'fill-blank',
        questionFormat: 'fill-blank',
        rawPrompt: it.prompt,
        fullSentence: it.fullSentence || it.hint || it.prompt,
        blankSentence,
        blankWord: targetWord,
        targetWord,
        text: blankSentence,
        question: blankSentence,
        options: shuffled.options,
        optionImages: shuffled.optionImages,
        answerIndex: shuffled.answerIndex,
        correct: shuffled.answerIndex,
        correctAnswerText: targetWord,
        image: it.image || '',
        imageUrl: it.image || '',
        hint: it.hint || '',
        points: 15,
      };
    }

    if (type === 'anagram') {
      const targetWord =
        (it.anagramWord || '').trim() ||
        (it.correctAnswer || '').trim() ||
        (it.prompt || '').trim() ||
        'WORD';
      const scrambledLetters = scrambleWordLetters(targetWord, idx);
      const scrambledDisplay = scrambledLetters.join(' · ').toUpperCase();
      const cluePrefix =
        (it.prompt || '').trim() && (it.prompt || '').trim().toLowerCase() !== targetWord.toLowerCase()
          ? `${(it.prompt || '').trim()} — `
          : '';
      const displayPrompt = `${cluePrefix}Unscramble: ${scrambledDisplay}`;
      const distractors = makeAnagramDistractors(targetWord, deckAnswerPool);
      const shuffled = shuffleCompiledOptions(
        [targetWord, ...distractors].slice(0, 4).map((opt) => ({ opt, img: '' })),
        0
      );

      return {
        id: qId,
        type: 'anagram',
        questionFormat: 'anagram',
        rawPrompt: it.prompt,
        anagramWord: targetWord,
        targetWord,
        scrambledLetters,
        text: displayPrompt,
        question: displayPrompt,
        options: shuffled.options,
        optionImages: shuffled.optionImages,
        answerIndex: shuffled.answerIndex,
        correct: shuffled.answerIndex,
        correctAnswerText: targetWord,
        image: it.image || '',
        imageUrl: it.image || '',
        points: 15,
      };
    }

    if (type === 'arrange-words') {
      const targetSentence =
        (it.targetSentence || '').trim() ||
        (it.correctAnswer || '').trim() ||
        (it.prompt || '').trim() ||
        'I love learning English';
      const scrambledWords = scrambleSentenceTokens(targetSentence, idx);
      const cluePrefix =
        (it.prompt || '').trim() && (it.prompt || '').trim().toLowerCase() !== targetSentence.toLowerCase()
          ? `${(it.prompt || '').trim()} — `
          : '';
      const displayPrompt = `${cluePrefix}Arrange: ${scrambledWords.map((w) => `[${w}]`).join(' ')}`;
      const distractors = makeSentenceOrderDistractors(targetSentence, deckAnswerPool);
      const shuffled = shuffleCompiledOptions(
        [targetSentence, ...distractors].slice(0, 4).map((opt) => ({ opt, img: '' })),
        0
      );

      return {
        id: qId,
        type: 'arrange-words',
        questionFormat: 'arrange-words',
        rawPrompt: it.prompt,
        targetSentence,
        scrambledWords,
        text: displayPrompt,
        question: displayPrompt,
        options: shuffled.options,
        optionImages: shuffled.optionImages,
        answerIndex: shuffled.answerIndex,
        correct: shuffled.answerIndex,
        correctAnswerText: targetSentence,
        image: it.image || '',
        imageUrl: it.image || '',
        points: 20,
      };
    }

    if (type === 'flashcard') {
      const frontText = (it.frontText ?? it.prompt ?? '').trim();
      const backText = (it.backText ?? it.correctAnswer ?? '').trim();
      const frontMedia = it.frontMedia || it.image || '';
      const backMedia = it.backMedia || '';

      const ansLabel = backText || (backMedia ? 'Picture Match' : frontText || 'Answer');
      const seenKeys = new Set<string>([`${ansLabel.trim().toLowerCase()}|${backMedia.trim()}`]);
      const cardDistractors: { opt: string; img: string }[] = [];
      for (const cand of flashcardBackPool) {
        const key = `${cand.label.trim().toLowerCase()}|${cand.media.trim()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        cardDistractors.push({
          opt: formatOptionContent(cand.label, cand.media),
          img: cand.media,
        });
        if (cardDistractors.length >= 3) break;
      }
      if (cardDistractors.length < 3) {
        const fallbackDistractors = pickDeckDistractors(
          ansLabel,
          3 - cardDistractors.length,
          cardDistractors.map((d) => parseOptionContent(d.opt).text || d.opt)
        );
        for (const d of fallbackDistractors) {
          const key = `${d.trim().toLowerCase()}|`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          cardDistractors.push({ opt: d, img: '' });
          if (cardDistractors.length >= 3) break;
        }
      }

      const shuffled = shuffleCompiledOptions(
        [
          { opt: formatOptionContent(ansLabel, backMedia), img: backMedia },
          ...cardDistractors,
        ].slice(0, 4),
        0
      );

      return {
        id: qId,
        type: 'flashcard',
        questionFormat: 'flashcard',
        rawPrompt: frontText,
        frontText,
        backText,
        frontMedia,
        backMedia,
        text: frontText || 'Match this card',
        question: frontText || 'Match this card',
        options: shuffled.options,
        optionImages: shuffled.optionImages,
        answerIndex: shuffled.answerIndex,
        correct: shuffled.answerIndex,
        correctAnswerText: ansLabel,
        image: frontMedia,
        imageUrl: frontMedia,
        points: 15,
      };
    }

    if (type === 'single-answer') {
      const promptText = (it.prompt || '').trim() || `Question ${idx + 1}`;
      const ansText =
        (it.singleAnswer || '').trim() ||
        (it.correctAnswer || '').trim() ||
        it.options?.[0]?.trim() ||
        'Answer';
      const ansImg = it.backMedia || '';
      const distractors = pickDeckDistractors(ansText, 3);
      const shuffled = shuffleCompiledOptions(
        [
          { opt: ansText, img: ansImg },
          ...distractors.map((opt) => ({ opt, img: '' })),
        ].slice(0, 4),
        0
      );
      return {
        id: qId,
        type: 'single-answer',
        questionFormat: 'single-answer',
        rawPrompt: promptText,
        text: promptText,
        question: promptText,
        options: shuffled.options,
        optionImages: shuffled.optionImages,
        answerIndex: shuffled.answerIndex,
        correct: shuffled.answerIndex,
        correctAnswerText: ansText,
        singleAnswerOnly: true,
        image: it.image || '',
        imageUrl: it.image || '',
        points: 15,
      };
    }

    // Default: multiple-choice
    const rawOpts = (it.options || []).map((o, i) => {
      const optImg = it.optionImages?.[i] || '';
      return formatOptionContent(o?.trim() || '', optImg);
    });
    const nonEmptyOpts = rawOpts.filter((o) => o.trim() !== '');
    const fallbackAns = (it.correctAnswer || '').trim() || rawOpts[0] || 'Option A';
    const safeOpts =
      nonEmptyOpts.length >= 2
        ? rawOpts.filter((o) => o.trim() !== '')
        : [fallbackAns, ...pickDeckDistractors(fallbackAns, 3)];
    const safeAnsIdx = Math.max(0, Math.min(it.answerIndex, safeOpts.length - 1));
    const parsedCorrect = parseOptionContent(safeOpts[safeAnsIdx] || safeOpts[0] || '');

    return {
      id: qId,
      type: 'multiple-choice',
      questionFormat: 'multiple-choice',
      rawPrompt: it.prompt,
      text: (it.prompt || '').trim() || `Question ${idx + 1}`,
      question: (it.prompt || '').trim() || `Question ${idx + 1}`,
      options: safeOpts,
      optionImages: (it.optionImages || []).slice(0, safeOpts.length),
      answerIndex: safeAnsIdx,
      correct: safeAnsIdx,
      correctAnswerText: parsedCorrect.text || 'Answer',
      image: it.image || '',
      imageUrl: it.image || '',
      points: 15,
    };
  });

  // Also compile normalized Flashcard pairs so every item in a Universal Game works in Classic Flip & Memory Grid
  const compiledCards = validItems.map((it, idx) => {
    const q = compiledQuestions[idx];
    if (it.type === 'flashcard') {
      return {
        id: it.id || `c_${idx + 1}`,
        frontText: (it.frontText ?? it.prompt ?? '').trim(),
        backText: (it.backText ?? it.correctAnswer ?? '').trim(),
        frontMedia: it.frontMedia || it.image || '',
        backMedia: it.backMedia || '',
      };
    }
    if (it.type === 'anagram') {
      const targetWord =
        (it.anagramWord || '').trim() ||
        (it.correctAnswer || '').trim() ||
        (it.prompt || '').trim();
      const scrambled = scrambleWordLetters(targetWord, idx).join(' · ').toUpperCase();
      return {
        id: it.id || `c_${idx + 1}`,
        frontText: (it.prompt || '').trim()
          ? `${(it.prompt || '').trim()}\n(${scrambled})`
          : scrambled,
        backText: targetWord,
        frontMedia: it.image || '',
        backMedia: it.backMedia || '',
      };
    }
    if (it.type === 'arrange-words') {
      const targetSentence =
        (it.targetSentence || '').trim() ||
        (it.correctAnswer || '').trim() ||
        (it.prompt || '').trim();
      const scrambled = scrambleSentenceTokens(targetSentence, idx)
        .map((w) => `[${w}]`)
        .join(' ');
      return {
        id: it.id || `c_${idx + 1}`,
        frontText: scrambled,
        backText: targetSentence,
        frontMedia: it.image || '',
        backMedia: it.backMedia || '',
      };
    }
    const backImg =
      it.backMedia ||
      (it.optionImages && it.optionImages[it.answerIndex]) ||
      '';
    return {
      id: it.id || `c_${idx + 1}`,
      frontText: q.text,
      backText: q.correctAnswerText,
      frontMedia: it.image || '',
      backMedia: backImg,
    };
  });

  // Determine best default display mode label while keeping the game universally playable
  const uniqueTypes = Array.from(new Set(validItems.map((i) => i.type)));
  const isPureFlashcard = uniqueTypes.length === 1 && uniqueTypes[0] === 'flashcard';

  return {
    ...(meta.id ? { id: meta.id } : {}),
    topic: (meta.topic || '').trim() || 'Universal Game',
    name: (meta.topic || '').trim() || 'Universal Game',
    title: (meta.topic || '').trim() || 'Universal Game',
    className: (meta.classLevel || '').trim() || 'General',
    classLevel: (meta.classLevel || '').trim() || 'General',
    folderId: meta.folderId || null,
    isPublic: Boolean(meta.isPublic),
    isUniversalGame: true,
    gameType: isPureFlashcard ? 'flashcards-match' : 'mystery-box',
    originalGameType: 'universal-creator',
    questionTypes: uniqueTypes,
    contentMode: meta.contentMode || 'both',
    universalItems: validItems,
    customQuestions: compiledQuestions,
    questions: compiledQuestions,
    customSentences: compiledQuestions,
    sentences: compiledQuestions,
    cards: compiledCards,
    cardSides: 2,
    ...(meta.userId ? { userId: meta.userId } : {}),
    ...(meta.creatorName ? { creatorName: meta.creatorName } : {}),
    ...(meta.creatorEmail ? { creatorEmail: meta.creatorEmail } : {}),
    updatedAt: new Date().toISOString(),
  };
}
