import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Copy,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { MediaPickerModal } from "../MediaPickerModal";
import { BulkPasteVideoModal } from "../BulkPasteVideoModal";
import {
  SetupCurriculumHeader,
  SmartOptionInput,
  SmartQuestionInput,
  convertQuestionsContentMode,
} from "../SetupSmartControls";
import {
  OptionContentMode,
  parseOptionContent,
  formatOptionContent,
} from "../../utils/mediaAndPresets";
import {
  PhaoDatGameData,
  PhaoDatQuestion,
  PHAO_DAT_SAMPLE_QUESTIONS,
} from "./phaoDatData";

export function parsePastedPhaoDatQuiz(rawText: string): Partial<PhaoDatQuestion>[] {
  if (!rawText || !rawText.trim()) return [];
  const items: Partial<PhaoDatQuestion>[] = [];

  if (rawText.includes("\t")) {
    const lines = rawText.split(/\r?\n/).filter((line) => line.trim());
    lines.forEach((line) => {
      const parts = line.split("\t").map((p) => p.trim());
      if (parts.length > 0) {
        items.push({
          text: parts[0],
          options: [parts[1] || "", parts[2] || "", parts[3] || "", parts[4] || ""],
          answerIndex: 0,
        });
      }
    });
    if (items.length > 0) {
      items.forEach((q) => {
        if (q.options) {
          while (q.options.length > 2 && q.options[q.options.length - 1] === "") {
            q.options.pop();
          }
        }
      });
      return items;
    }
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let currentQ: Partial<PhaoDatQuestion> | null = null;
  const optionRegex = /^([a-eA-E1-4])[\.\)\:\-]\s+(.*)/;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    const ansMatch = line.match(/^answer\s*[:=]?\s*([a-eA-E1-4])/i);
    if (ansMatch) {
      if (currentQ) {
        const val = ansMatch[1].toUpperCase();
        if (/[A-E]/.test(val)) currentQ.answerIndex = val.charCodeAt(0) - 65;
        else if (/[1-4]/.test(val)) currentQ.answerIndex = parseInt(val, 10) - 1;
      }
      continue;
    }

    const inlineAnswerMatch = line.match(/\banswer\s*[:=]?\s*([a-eA-E1-4])\b/i);
    let inlineAnswerIndex = -1;
    if (inlineAnswerMatch) {
      const val = inlineAnswerMatch[1].toUpperCase();
      if (/[A-E]/.test(val)) inlineAnswerIndex = val.charCodeAt(0) - 65;
      else if (/[1-4]/.test(val)) inlineAnswerIndex = parseInt(val, 10) - 1;
      line = line.replace(inlineAnswerMatch[0], "").trim();
    }

    if (line === "") continue;

    const optMatch = line.match(optionRegex);
    if (optMatch) {
      if (!currentQ) {
        currentQ = { text: "Question", options: ["", "", "", ""], answerIndex: 0 };
        items.push(currentQ);
      }
      const optText = optMatch[2].trim();
      const prefix = optMatch[1].toUpperCase();
      let expectedIndex = -1;
      if (/[A-E]/.test(prefix)) expectedIndex = prefix.charCodeAt(0) - 65;
      else if (/[1-4]/.test(prefix)) expectedIndex = parseInt(prefix, 10) - 1;

      if (expectedIndex >= 0 && expectedIndex < 4) {
        currentQ.options![expectedIndex] = optText;
      } else {
        const emptyIdx = currentQ.options!.findIndex((o) => o === "");
        if (emptyIdx !== -1) currentQ.options![emptyIdx] = optText;
      }

      if (inlineAnswerIndex !== -1) {
        currentQ.answerIndex = inlineAnswerIndex;
      }
    } else {
      const hasOptions = currentQ && currentQ.options!.some((o) => o !== "");
      const qText = line.replace(/^(?:\d+[\.\)\:\-]|\[\d+\])\s+/, "");

      if (!currentQ || hasOptions) {
        currentQ = { text: qText, options: ["", "", "", ""], answerIndex: 0 };
        items.push(currentQ);
        if (inlineAnswerIndex !== -1) {
          currentQ.answerIndex = inlineAnswerIndex;
        }
      } else {
        currentQ.text += " " + qText;
        if (inlineAnswerIndex !== -1) {
          currentQ.answerIndex = inlineAnswerIndex;
        }
      }
    }
  }

  items.forEach((q) => {
    if (q.options) {
      while (q.options.length < 4) {
        q.options.push("");
      }
    }
  });

  return items;
}

export function PhaoDatGameEditor({
  game,
  onSave,
  onCancel,
  folders,
}: {
  game: PhaoDatGameData;
  onSave: (q: PhaoDatGameData) => void;
  onCancel: () => void;
  folders: { id: string; name: string }[];
}) {
  const [folderId, setFolderId] = useState(game.folderId || "");
  const [topic, setTopic] = useState(game.topic || "");
  const [classLevel, setClassLevel] = useState(game.classLevel || "");
  const [localFolders, setLocalFolders] = useState<{ id: string; name: string }[]>(
    folders || []
  );
  const [contentMode, setContentMode] = useState<OptionContentMode>("words");
  const [autoRecommendPhoto, setAutoRecommendPhoto] = useState<boolean>(false);
  const [questions, setQuestions] = useState<PhaoDatQuestion[]>(() => {
    if (!game.questions || game.questions.length === 0) {
      return [
        {
          id: Date.now(),
          text: "",
          options: ["", "", "", ""],
          answerIndex: 0,
        },
      ];
    }
    return game.questions.map((q) => {
      if (!q.options || q.options.length < 2) {
        return { ...q, options: ["", "", "", ""], answerIndex: 0 };
      }
      return { ...q, options: [...q.options] };
    });
  });

  const [errorMsg, setErrorMsg] = useState("");
  const [toastMsg, setToastMsg] = useState("");
  const [activeGiphyInput, setActiveGiphyInput] = useState<{
    qId: number | string;
    optIndex: number | "question";
    initialQuery?: string;
  } | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showBulkPasteModal, setShowBulkPasteModal] = useState(false);
  const [showVideoGuide, setShowVideoGuide] = useState(false);
  const [copiedPromptInModal, setCopiedPromptInModal] = useState(false);
  const [bulkText, setBulkText] = useState("");

  useEffect(() => {
    setLocalFolders(folders || []);
  }, [folders]);

  const handleContentModeChange = (nextMode: OptionContentMode) => {
    setContentMode(nextMode);
    convertQuestionsContentMode(questions, nextMode, (updated) => {
      setQuestions(updated as PhaoDatQuestion[]);
      setToastMsg(
        nextMode === "words"
          ? "Converted options to Words Only."
          : nextMode === "photos_gifs"
          ? "Converted options to Cartoon PNGs & GIFs."
          : "Converted options to Both (Words + Cartoon PNGs)."
      );
      setTimeout(() => setToastMsg(""), 3000);
    });
  };

  const addQuestion = () => {
    setQuestions([
      ...questions,
      { id: Date.now() + Math.random(), text: "", options: ["", "", "", ""], answerIndex: 0 },
    ]);
  };

  const updateQuestion = (id: number | string, field: keyof PhaoDatQuestion, value: any) => {
    setQuestions(questions.map((q) => (q.id === id ? { ...q, [field]: value } : q)));
  };

  const updateOption = (qId: number | string, optIndex: number, value: string) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId) {
          const newOptions = [...q.options];
          newOptions[optIndex] = value;
          return { ...q, options: newOptions };
        }
        return q;
      })
    );
  };

  const addOption = (qId: number | string) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId && q.options.length < 6) {
          return { ...q, options: [...q.options, ""] };
        }
        return q;
      })
    );
  };

  const removeOption = (qId: number | string) => {
    setQuestions(
      questions.map((q) => {
        if (q.id === qId && q.options.length > 2) {
          const newOptions = [...q.options];
          newOptions.pop();
          const newAnswerIndex =
            q.answerIndex >= newOptions.length ? newOptions.length - 1 : q.answerIndex;
          return { ...q, options: newOptions, answerIndex: newAnswerIndex };
        }
        return q;
      })
    );
  };

  const removeQuestion = (id: number | string) => {
    setQuestions((prev) => (prev.length > 1 ? prev.filter((q) => q.id !== id) : prev));
  };

  const duplicateQuestion = (index: number) => {
    setQuestions((prev) => {
      const next = [...prev];
      const qToCopy = prev[index];
      next.splice(index + 1, 0, {
        ...qToCopy,
        id: Date.now() + Math.random(),
        options: [...qToCopy.options],
      });
      return next;
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (index === questions.length - 1) {
        addQuestion();
        setTimeout(() => {
          document.getElementById(`question-input-${index + 1}`)?.focus();
        }, 50);
      } else {
        document.getElementById(`question-input-${index + 1}`)?.focus();
      }
    }
  };

  const handleCopyAiPrompt = () => {
    const promptText =
      "Create 30 engaging ESL multiple-choice questions on the topic of Daily Routines & Grammar. Each question should have 4 options (A, B, C, and D) and include the correct answer.";
    navigator.clipboard.writeText(promptText);
    setCopiedPromptInModal(true);
    setTimeout(() => setCopiedPromptInModal(false), 2500);
  };

  const handleApplyBulkPaste = (action: "replace" | "append") => {
    const parsed = parsePastedPhaoDatQuiz(bulkText);
    if (parsed.length === 0) {
      setErrorMsg("Please enter or paste at least one question.");
      setTimeout(() => setErrorMsg(""), 3000);
      return;
    }

    const newItems: PhaoDatQuestion[] = parsed.map((item, i) => ({
      id: Date.now() + i + Math.random(),
      text: item.text || "",
      options: item.options || ["", "", "", ""],
      answerIndex: item.answerIndex || 0,
    }));

    if (action === "replace") {
      setQuestions(newItems);
    } else {
      setQuestions((prev) => {
        if (prev.length === 1 && !prev[0].text.trim()) return newItems;
        return [...prev, ...newItems];
      });
    }

    setShowBulkPasteModal(false);
    setBulkText("");
    setToastMsg(`Successfully added ${newItems.length} questions!`);
    setTimeout(() => setToastMsg(""), 3000);
  };

  const handleBulkPaste = (e: React.ClipboardEvent) => {
    const pastedText = e.clipboardData.getData("text");
    if (!pastedText) return;
    const parsedItems = parsePastedPhaoDatQuiz(pastedText);
    if (
      parsedItems.length === 1 &&
      parsedItems[0].text === pastedText &&
      parsedItems[0].options?.every((o) => !o)
    ) {
      return;
    }
    if (parsedItems.length > 0) {
      e.preventDefault();
      const newItems: PhaoDatQuestion[] = parsedItems.map((item, i) => ({
        id: Date.now() + i + Math.random(),
        text: item.text || "",
        options: item.options || ["", "", "", ""],
        answerIndex: item.answerIndex || 0,
      }));
      setQuestions((prev) => {
        if (prev.length === 1 && !prev[0].text.trim()) return newItems;
        return [...prev, ...newItems];
      });
      setToastMsg(`Smart Paste: Added ${newItems.length} questions`);
      setTimeout(() => setToastMsg(""), 3000);
    }
  };

  const handleLoadSampleQuestions = () => {
    setQuestions(
      PHAO_DAT_SAMPLE_QUESTIONS.map((q, idx) => ({
        ...q,
        id: `sample_${Date.now()}_${idx}`,
        options: [...q.options],
      }))
    );
    if (!topic.trim()) setTopic("Pháo Đất ESL Challenge");
    setToastMsg("Loaded 30 curated Pháo Đất ESL sample questions!");
    setTimeout(() => setToastMsg(""), 3000);
  };

  const initiateSave = () => {
    const validQuestions = questions.filter((q) => q.text.trim() || q.image);
    if (validQuestions.length === 0) {
      setErrorMsg("Please add at least one complete question (or load the sample set).");
      setTimeout(() => setErrorMsg(""), 3000);
      return;
    }
    setShowPublishModal(true);
  };

  const handleSave = (isPublic: boolean) => {
    setShowPublishModal(false);
    const generatedTitle = topic.trim() ? topic.trim() : "Pháo Đất Challenge";
    const validQuestions = questions.filter((q) => q.text.trim() || q.image);
    onSave({
      ...game,
      title: generatedTitle,
      folderId,
      topic: generatedTitle,
      classLevel,
      questions: validQuestions,
      isPublic,
    });
  };

  return (
    <div className="absolute inset-0 z-40 bg-slate-50 dark:bg-slate-900 overflow-y-auto custom-scrollbar">
      <div className="w-full min-h-full flex flex-col items-center py-8 px-4">
        <div className="w-full max-w-4xl glass-panel rounded-3xl overflow-hidden flex flex-col shadow-2xl mb-8">
          {toastMsg && (
            <div className="fixed bottom-6 right-6 bg-slate-800 text-white px-6 py-4 rounded-2xl shadow-2xl font-bold flex items-center gap-3 animate-in slide-in-from-bottom-5 fade-in duration-300 z-50">
              <Sparkles size={18} /> {toastMsg}
            </div>
          )}

          {/* Bulk Paste Modal */}
          {showBulkPasteModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
              <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl flex flex-col gap-5 border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 text-cyan-500 flex items-center justify-center font-bold">
                      <ClipboardList size={20} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-white">
                        Bulk Add Q&amp;As
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
                        Paste text to automatically generate Pháo Đất questions
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowVideoGuide(true)}
                      className="px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-600 dark:text-purple-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play size={13} className="fill-current text-purple-500" />
                      <span>Video Guide</span>
                    </button>
                    <button
                      onClick={() => setShowBulkPasteModal(false)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-blue-500/10 border border-purple-500/20 rounded-2xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                      <Sparkles size={14} /> 3 Simple Steps to Generate 30+ Questions
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyAiPrompt}
                      className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      {copiedPromptInModal ? (
                        <>
                          <Check size={12} className="text-green-300" />
                          <span>Copied Prompt!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy AI Prompt</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={
                    "Example:\n1. What is the past tense of BUY?\nA. Buyed\nB. Bought\nC. Buying\nD. Buys\nAnswer: B\n\nOr paste tabular data directly from Excel!"
                  }
                  className="w-full h-60 bg-slate-50 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-white p-4 rounded-xl focus:border-cyan-500 resize-none font-medium text-sm leading-relaxed"
                />

                {bulkText.trim() && (
                  <div className="flex items-center gap-2 bg-green-500/10 text-green-600 dark:text-green-400 px-4 py-2 rounded-lg text-sm font-bold">
                    <Sparkles size={16} />
                    <p>
                      Found{" "}
                      <span className="font-bold text-slate-800 dark:text-white">
                        {parsePastedPhaoDatQuiz(bulkText).length}
                      </span>{" "}
                      items.
                    </p>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    onClick={() => handleApplyBulkPaste("replace")}
                    className="flex-1 py-3 rounded-xl font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors cursor-pointer"
                  >
                    Replace All
                  </button>
                  <button
                    onClick={() => handleApplyBulkPaste("append")}
                    className="flex-1 py-3 rounded-xl font-bold text-white bg-blue-500 hover:bg-blue-600 transition-colors shadow-lg shadow-blue-500/30 cursor-pointer"
                  >
                    Append to End
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Publish Modal */}
          {showPublishModal &&
            typeof document !== "undefined" &&
            createPortal(
              <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                <div
                  className="bg-white dark:bg-slate-800 rounded-3xl p-8 max-w-md w-full shadow-2xl flex flex-col gap-6 border border-slate-100 dark:border-slate-700"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 className="text-2xl font-black text-slate-800 dark:text-white text-center">
                    Publish Pháo Đất Game?
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 text-center font-medium">
                    Would you like to publish this game to the Community so other teachers can play it?
                  </p>
                  <div className="flex flex-col gap-3 mt-2">
                    <button
                      onClick={() => handleSave(true)}
                      className="w-full py-4 rounded-xl font-bold text-white bg-gradient-to-r from-red-500 to-amber-500 hover:from-red-600 hover:to-amber-600 text-lg shadow-lg transition-all hover:-translate-y-0.5 cursor-pointer"
                    >
                      Yes, Publish (Public)
                    </button>
                    <button
                      onClick={() => handleSave(false)}
                      className="w-full py-4 rounded-xl font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-lg transition-colors cursor-pointer"
                    >
                      No, Keep Private
                    </button>
                  </div>
                  <button
                    onClick={() => setShowPublishModal(false)}
                    className="text-sm font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                </div>
              </div>,
              document.body
            )}

          {/* Setup Header (Matches Push Wars / Sumo / Mystery Box Setup) */}
          <div className="bg-white dark:bg-slate-800/80 p-8 flex flex-col gap-6 border-b-2 border-amber-500/50">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onCancel}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white font-black text-sm transition-colors cursor-pointer border border-slate-300 dark:border-slate-600"
                >
                  <ArrowLeft size={18} />
                  <span>Back</span>
                </button>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-white tracking-wide">
                    PHÁO ĐẤT SETUP
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 items-center">
                <button
                  type="button"
                  onClick={handleLoadSampleQuestions}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-900/40 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-bold text-sm transition-colors cursor-pointer border border-amber-300 dark:border-amber-700"
                >
                  <Sparkles size={16} />
                  <span>Load 30 Sample Qs</span>
                </button>
                <button
                  type="button"
                  onClick={initiateSave}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-500 text-white font-bold hover:bg-blue-600 transition-colors shadow-lg shadow-blue-500/30 cursor-pointer"
                >
                  <Save size={18} /> Save GameData
                </button>
              </div>
            </div>

            <SetupCurriculumHeader
              topic={topic}
              setTopic={setTopic}
              classLevel={classLevel}
              setClassLevel={setClassLevel}
              folderId={folderId}
              setFolderId={setFolderId}
              folders={localFolders}
              onCreateFolder={(name) => {
                const newF = { id: `folder_${Date.now()}`, name };
                setLocalFolders((prev) => [...prev, newF]);
                setFolderId(newF.id);
              }}
              contentMode={contentMode}
              setContentMode={handleContentModeChange}
              autoRecommendPhoto={autoRecommendPhoto}
              setAutoRecommendPhoto={setAutoRecommendPhoto}
              onApplyStarterTopic={(starterQs) => {
                const formatted: PhaoDatQuestion[] = starterQs.map((sq, i) => ({
                  id: Date.now() + i + Math.random(),
                  text: sq.text,
                  options: sq.options,
                  answerIndex: sq.answerIndex,
                }));
                setQuestions(formatted);
                convertQuestionsContentMode(formatted, contentMode, (updated) => {
                  setQuestions(updated as PhaoDatQuestion[]);
                });
                setToastMsg(`Loaded ${formatted.length} "${topic}" questions!`);
                setTimeout(() => setToastMsg(""), 3500);
              }}
            />
          </div>

          {errorMsg && (
            <div className="bg-red-500/20 text-red-500 dark:text-red-400 p-3 mx-6 mt-6 rounded-lg font-medium text-center border border-red-500/30">
              {errorMsg}
            </div>
          )}

          {/* Question List Editor */}
          <div
            className="p-6 flex flex-col gap-6 bg-slate-100 dark:bg-slate-900/50"
            onPaste={handleBulkPaste}
          >
            <div className="flex items-center justify-end gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowVideoGuide(true)}
                className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-purple-500/25 flex items-center gap-1.5 cursor-pointer border border-purple-400/30"
              >
                <div className="w-4 h-4 rounded-full bg-white text-purple-700 flex items-center justify-center shrink-0">
                  <Play size={10} className="ml-0.5 fill-current" />
                </div>
                <span>How to Bulk Paste</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBulkPasteModal(true)}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
              >
                <ClipboardList size={14} /> Bulk Paste Modal
              </button>
            </div>

            {questions.map((q, index) => (
              <div
                key={q.id}
                className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-300 dark:border-slate-700 shadow-sm relative group"
              >
                <button
                  type="button"
                  onClick={() => duplicateQuestion(index)}
                  title="Duplicate Question"
                  className="absolute right-6 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-blue-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer z-10"
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => removeQuestion(q.id)}
                  title="Delete Question"
                  className="absolute -right-3 -top-3 w-8 h-8 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500 hover:text-white border-2 border-white dark:border-slate-800 cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>

                <div className="flex gap-4 mb-4 items-start">
                  <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold flex items-center justify-center shrink-0 border border-amber-500/30 mt-2">
                    {index + 1}
                  </div>
                  <SmartQuestionInput
                    id={`question-input-${index}`}
                    value={q.text}
                    imageUrl={q.image}
                    onChange={(val) => updateQuestion(q.id, "text", val)}
                    onChangeImage={(url) => updateQuestion(q.id, "image", url)}
                    onOpenMediaPicker={(initialQuery) =>
                      setActiveGiphyInput({ qId: q.id, optIndex: "question", initialQuery })
                    }
                    onKeyDown={(e) => handleKeyDown(e, index)}
                    placeholder="Type your question here..."
                    autoPhotosEnabled={autoRecommendPhoto}
                  />
                </div>

                <div className="ml-12 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, optIndex) => (
                    <SmartOptionInput
                      key={optIndex}
                      value={opt}
                      optionIndex={optIndex}
                      isCorrect={q.answerIndex === optIndex}
                      onSelectCorrect={() => updateQuestion(q.id, "answerIndex", optIndex)}
                      onChangeValue={(val) => updateOption(q.id, optIndex, val)}
                      onOpenMediaPicker={(initialQuery) =>
                        setActiveGiphyInput({ qId: q.id, optIndex, initialQuery })
                      }
                      contentMode={contentMode}
                      autoRecommendPhoto={autoRecommendPhoto}
                      placeholder={`Option ${optIndex + 1}`}
                      radioName={`answer-${q.id}`}
                    />
                  ))}
                </div>
                <div className="ml-12 mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => addOption(q.id)}
                    disabled={q.options.length >= 6}
                    className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1 rounded hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 cursor-pointer"
                  >
                    + Option
                  </button>
                  <button
                    type="button"
                    onClick={() => removeOption(q.id)}
                    disabled={q.options.length <= 2}
                    className="text-xs bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-1 rounded hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 cursor-pointer"
                  >
                    - Option
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={addQuestion}
              className="w-full py-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-slate-500 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-400 dark:hover:border-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus size={20} /> Add Another Question
            </button>
          </div>
        </div>
      </div>

      <MediaPickerModal
        isOpen={activeGiphyInput !== null}
        onClose={() => setActiveGiphyInput(null)}
        initialQuery={activeGiphyInput?.initialQuery || ""}
        onSelect={(url) => {
          if (activeGiphyInput) {
            if (activeGiphyInput.optIndex === "question") {
              updateQuestion(activeGiphyInput.qId, "image", url);
            } else {
              const targetQ = questions.find((q) => q.id === activeGiphyInput.qId);
              const currentRaw = targetQ?.options[activeGiphyInput.optIndex] || "";
              const parsed = parseOptionContent(currentRaw);
              const nextVal = formatOptionContent(
                parsed.text,
                url,
                contentMode === "words" ? "both" : contentMode
              );
              updateOption(activeGiphyInput.qId, activeGiphyInput.optIndex, nextVal);
            }
            setActiveGiphyInput(null);
          }
        }}
      />

      <BulkPasteVideoModal
        isOpen={showVideoGuide}
        onClose={() => setShowVideoGuide(false)}
        onOpenBulkPasteWithSample={(sample) => {
          setBulkText(sample);
          setShowBulkPasteModal(true);
        }}
      />
    </div>
  );
}
