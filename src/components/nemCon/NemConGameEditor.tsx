import React, { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  NEM_CON_SAMPLE_QUESTIONS,
  NemConDifficulty,
  NemConGameData,
  NemConQuestion,
} from "./nemConData";

interface NemConGameEditorProps {
  game: NemConGameData;
  onSave: (updated: NemConGameData) => void;
  onCancel: () => void;
}

/** Parses pasted quiz text (Question + A/B/C/D + Answer lines or tab-separated lines) */
function parseBulkQuestions(raw: string): NemConQuestion[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: NemConQuestion[] = [];
  let current: { q: string; opts: string[]; ans: string } | null = null;

  const flush = () => {
    if (!current || !current.q) return;
    const opts = current.opts.slice(0, 4);
    while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
    const resolvedAns =
      opts.find((o) => o.toLowerCase() === current!.ans.toLowerCase()) ||
      (["A", "B", "C", "D"].includes(current.ans.toUpperCase())
        ? opts[["A", "B", "C", "D"].indexOf(current.ans.toUpperCase())]
        : opts[0]);
    parsed.push({
      id: `imp-${Date.now()}-${parsed.length}`,
      question: current.q,
      options: opts,
      correctAnswer: resolvedAns || opts[0],
      difficulty: "Medium",
    });
    current = null;
  };

  for (const line of lines) {
    // Tab-separated shortcut: Question \t A \t B \t C \t D \t Correct
    if (line.includes("\t")) {
      flush();
      const parts = line.split("\t").map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 3) {
        const q = parts[0];
        const opts = parts.slice(1, 5);
        while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
        const ans = parts[5] || opts[0];
        parsed.push({
          id: `imp-${Date.now()}-${parsed.length}`,
          question: q,
          options: opts,
          correctAnswer: opts.includes(ans) ? ans : opts[0],
          difficulty: "Medium",
        });
      }
      continue;
    }

    const optMatch = line.match(/^([A-Da-d])[).:\-]\s*(.+)$/);
    const ansMatch = line.match(/^(?:answer|ans|correct)[:\-\s]+(.+)$/i);
    if (ansMatch && current) {
      current.ans = ansMatch[1].trim();
    } else if (optMatch && current) {
      const text = optMatch[2].replace(/^\*+|\*+$/g, "").trim();
      const markedCorrect = line.includes("*") || line.toLowerCase().includes("(correct)");
      const cleanText = text.replace(/\(correct\)/gi, "").trim();
      current.opts.push(cleanText);
      if (markedCorrect) current.ans = cleanText;
    } else {
      flush();
      current = {
        q: line.replace(/^\d+[).:\-]\s*/, ""),
        opts: [],
        ans: "",
      };
    }
  }
  flush();
  return parsed;
}

export const NemConGameEditor: React.FC<NemConGameEditorProps> = ({
  game,
  onSave,
  onCancel,
}) => {
  const [title, setTitle] = useState(game.title || "Ném Còn Classroom Quiz");
  const [topic, setTopic] = useState(game.topic || "English Vocabulary & Grammar");
  const [classLevel, setClassLevel] = useState(game.classLevel || "All Levels");
  const [questions, setQuestions] = useState<NemConQuestion[]>(() =>
    game.questions && game.questions.length > 0
      ? game.questions.map((q) => ({
          ...q,
          options:
            q.options && q.options.length >= 4
              ? q.options.slice(0, 4)
              : [...(q.options || []), "", "", "", ""].slice(0, 4),
        }))
      : NEM_CON_SAMPLE_QUESTIONS.slice(0, 10)
  );
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}-${prev.length}`,
        question: "",
        options: ["", "", "", ""],
        correctAnswer: "",
        difficulty: "Medium",
      },
    ]);
  };

  const handleUpdateQuestion = (
    idx: number,
    patch: Partial<NemConQuestion>
  ) => {
    setQuestions((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleUpdateOption = (qIdx: number, optIdx: number, val: string) => {
    setQuestions((prev) =>
      prev.map((item, i) => {
        if (i !== qIdx) return item;
        const oldVal = item.options[optIdx];
        const nextOpts = [...item.options];
        nextOpts[optIdx] = val;
        const nextCorrect =
          item.correctAnswer === oldVal ? val : item.correctAnswer;
        return { ...item, options: nextOpts, correctAnswer: nextCorrect };
      })
    );
  };

  const handleDeleteQuestion = (idx: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImportBulk = () => {
    const imported = parseBulkQuestions(bulkText);
    if (imported.length === 0) {
      setErrorMsg("Could not find any questions. Paste numbered questions with A–D choices.");
      return;
    }
    setQuestions((prev) => [...prev, ...imported]);
    setBulkText("");
    setShowBulkModal(false);
    setErrorMsg(null);
  };

  const handleSubmit = () => {
    const cleaned = questions
      .map((q, i) => {
        const opts = q.options.map((o) => o.trim()).filter(Boolean);
        while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
        const ans = opts.includes(q.correctAnswer.trim())
          ? q.correctAnswer.trim()
          : opts[0];
        return {
          ...q,
          id: q.id || i + 1,
          question: q.question.trim(),
          options: opts.slice(0, 4),
          correctAnswer: ans,
        };
      })
      .filter((q) => q.question.length > 0);

    if (cleaned.length === 0) {
      setErrorMsg("Please add at least one valid question before saving.");
      return;
    }

    onSave({
      ...game,
      title: title.trim() || "Ném Còn Classroom Quiz",
      topic: topic.trim() || "General English",
      classLevel: classLevel.trim() || "All Levels",
      questions: cleaned,
    });
  };

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div>
              <h1 className="text-xl md:text-2xl font-black tracking-tight">
                Ném Còn Question Editor
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure English multiple-choice questions for your classroom teams
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <ClipboardPaste className="w-4 h-4 text-amber-600" />
              Import / Paste
            </button>
            <button
              type="button"
              onClick={() => setQuestions(NEM_CON_SAMPLE_QUESTIONS)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Load 20 Starters
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              Save & Return ({questions.length})
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-sm font-bold">
            {errorMsg}
          </div>
        )}

        {/* Quiz Metadata Fields */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              Quiz Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              placeholder="e.g., Unit 5 Festival Vocabulary"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              Topic
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              placeholder="Vocabulary / Grammar"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
              Class Level
            </label>
            <input
              type="text"
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              placeholder="Grade 5 / A2"
            />
          </div>
        </div>

        {/* Question List */}
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-black text-amber-700 dark:text-amber-400">
                  Question {idx + 1}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={q.difficulty || "Medium"}
                    onChange={(e) =>
                      handleUpdateQuestion(idx, {
                        difficulty: e.target.value as NemConDifficulty,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuestion(idx)}
                    aria-label={`Delete question ${idx + 1}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={q.question}
                onChange={(e) =>
                  handleUpdateQuestion(idx, { question: e.target.value })
                }
                placeholder="Type your English question here..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {q.options.slice(0, 4).map((opt, optIdx) => {
                  const isCorrect =
                    opt.trim().length > 0 &&
                    q.correctAnswer.trim() === opt.trim();
                  return (
                    <div
                      key={optIdx}
                      className={`flex items-center gap-2 p-2 rounded-xl border ${
                        isCorrect
                          ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateQuestion(idx, { correctAnswer: opt })
                        }
                        title="Mark as correct answer"
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                          isCorrect
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          handleUpdateOption(idx, optIdx, e.target.value)
                        }
                        placeholder={`Option ${["A", "B", "C", "D"][optIdx]}`}
                        className="flex-1 bg-transparent text-sm font-semibold focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleAddQuestion}
          className="w-full py-3.5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-500 hover:text-amber-700 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          Add New Question
        </button>
      </div>

      {/* Bulk Paste / Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-black">Import Questions (Paste Text)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Paste questions with A, B, C, D choices and an &ldquo;Answer: C&rdquo; line, or mark the correct option with an asterisk (*).
            </p>
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`1. Which word describes a person who is brave?\nA. kind\nB. lazy\nC. brave*\nD. noisy`}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportBulk}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-black cursor-pointer"
              >
                Import Questions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
