import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bug,
  CheckCircle2,
  Gamepad2,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageCircle,
  Search,
  Send,
} from "lucide-react";
import {
  FeedbackCategory,
  FeedbackMessage,
  FeedbackThread,
  markFeedbackThreadState,
  sendAdminReplyMessage,
  sendUserSuggestionMessage,
  subscribeThreadMessages,
} from "./developerFeedbackStore";

const TEACHER_JAN_AVATAR =
  "https://drive.google.com/thumbnail?id=1IrQAzr2JXZjfhDxPhP-MZkFlbF8GfW9n&sz=w200";

const CATEGORY_OPTIONS: Array<{
  id: FeedbackCategory;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: "feature", label: "Feature Idea", icon: <Lightbulb size={12} /> },
  { id: "new-game", label: "New Game", icon: <Gamepad2 size={12} /> },
  { id: "bug", label: "Bug Report", icon: <Bug size={12} /> },
  { id: "question", label: "Question", icon: <HelpCircle size={12} /> },
];

const USER_QUICK_PROMPTS = [
  "I have a new classroom game idea!",
  "Can you add a new topic or feature?",
  "I found a small bug I want to report.",
];

interface UserFeedbackChatProps {
  user: any;
  thread: FeedbackThread | null;
  openAuthModal: () => void;
}

export const UserDeveloperFeedbackView: React.FC<UserFeedbackChatProps> = ({
  user,
  thread,
  openAuthModal,
}) => {
  const [messages, setMessages] = useState<FeedbackMessage[]>([]);
  const [category, setCategory] = useState<FeedbackCategory>("feature");
  const [text, setText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const isSignedIn = Boolean(user?.uid && !user?.isAnonymous);

  useEffect(() => {
    if (!isSignedIn || !user?.uid) {
      setMessages([]);
      return;
    }
    return subscribeThreadMessages(user.uid, (list) => {
      setMessages(list);
    });
  }, [isSignedIn, user?.uid]);

  useEffect(() => {
    if (thread && thread.unreadForUser > 0 && isSignedIn) {
      void markFeedbackThreadState({ thread, isAdmin: false });
    }
  }, [thread, isSignedIn]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (overrideText?: string) => {
    const content = (overrideText ?? text).trim();
    if (!content || isSending || !isSignedIn) return;
    setErrorMsg(null);
    setIsSending(true);
    const res = await sendUserSuggestionMessage({
      user,
      text: content,
      category,
      existingThread: thread,
    });
    setIsSending(false);
    if (res.ok) {
      setText("");
    } else {
      setErrorMsg(res.error || "Could not send your message.");
    }
  };

  if (!isSignedIn) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4">
        <img
          src={TEACHER_JAN_AVATAR}
          alt="Teacher Jan"
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = "/images/bubble-pop-card.jpg?v=3";
          }}
          className="w-16 h-16 rounded-2xl object-cover border-2 border-amber-300 shadow-md"
        />
        <div className="space-y-1.5 max-w-xs">
          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
            Talk to Teacher Jan
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Have a feature suggestion, new game idea, or feedback? Sign in so Teacher Jan can read
            your message and reply directly to you here.
          </p>
        </div>
        <button
          type="button"
          onClick={openAuthModal}
          className="px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-extrabold shadow-md transition cursor-pointer"
        >
          Sign In to Message Teacher Jan
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Intro Strip */}
      <div className="shrink-0 px-4 py-2.5 bg-amber-50/70 dark:bg-amber-500/10 border-b border-amber-200/70 dark:border-amber-500/20 flex items-center gap-3">
        <img
          src={TEACHER_JAN_AVATAR}
          alt="Teacher Jan"
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = "/images/bubble-pop-card.jpg?v=3";
          }}
          className="w-9 h-9 rounded-xl object-cover border border-amber-300 dark:border-amber-500/50 shrink-0"
        />
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-slate-900 dark:text-white">
            Direct Line to Teacher Jan
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
            Send suggestions, game requests, or feedback — replies show right here.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="shrink-0 px-4 py-2 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-medium">
          {errorMsg}
        </div>
      )}

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 custom-scrollbar">
        {messages.length === 0 ? (
          <div className="space-y-3 py-2">
            <div className="p-3.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              Hi <strong className="font-bold">{user?.displayName?.split(" ")[0] || "Teacher"}</strong>!
              Share any feature idea, game request, or bug report below. Teacher Jan receives it
              directly and can respond right inside this chat.
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                Quick starters
              </p>
              {USER_QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setText(q)}
                  className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-amber-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isAdminMsg = m.senderRole === "admin";
            return (
              <div
                key={m.id}
                className={`flex flex-col gap-1 ${isAdminMsg ? "items-start" : "items-end"}`}
              >
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-1">
                  {isAdminMsg ? "Teacher Jan (Developer)" : "You"} ·{" "}
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    isAdminMsg
                      ? "bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700/60 text-slate-800 dark:text-indigo-100 rounded-bl-md"
                      : "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-medium rounded-br-md"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Category Chips + Composer */}
      <footer className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 p-3 bg-white/95 dark:bg-slate-900/95 space-y-2">
        <div className="flex flex-wrap gap-1">
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCategory(opt.id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                category === opt.id
                  ? "bg-amber-500/15 border-amber-400 text-amber-800 dark:text-amber-300"
                  : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {opt.icon}
              {opt.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex items-end gap-1.5"
        >
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Write your suggestion or message to Teacher Jan..."
            className="flex-1 min-w-0 resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={isSending || !text.trim()}
            className="p-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 disabled:opacity-40 transition cursor-pointer shrink-0"
            title="Send to Teacher Jan"
          >
            {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </form>
      </footer>
    </div>
  );
};

// ============================================================================
// ADMIN TEACHER JAN INBOX VIEW
// ============================================================================

interface AdminSuggestionsInboxProps {
  adminUser: any;
  threads: FeedbackThread[];
}

export const AdminSuggestionsInboxView: React.FC<AdminSuggestionsInboxProps> = ({
  adminUser,
  threads,
}) => {
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [messages, setMessages] = useState<FeedbackMessage[]>([]);
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const selectedThread = useMemo(
    () => threads.find((t) => t.userId === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) =>
      `${t.userName} ${t.userEmail} ${t.lastMessagePreview} ${t.category}`
        .toLowerCase()
        .includes(q)
    );
  }, [threads, search]);

  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      return;
    }
    return subscribeThreadMessages(selectedThreadId, (list) => {
      setMessages(list);
    });
  }, [selectedThreadId]);

  useEffect(() => {
    if (selectedThread && selectedThread.unreadForAdmin > 0) {
      void markFeedbackThreadState({ thread: selectedThread, isAdmin: true });
    }
  }, [selectedThread]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleReply = async () => {
    if (!selectedThread || !replyText.trim() || isSending) return;
    setErrorMsg(null);
    setIsSending(true);
    const res = await sendAdminReplyMessage({
      adminUser,
      thread: selectedThread,
      text: replyText,
    });
    setIsSending(false);
    if (res.ok) {
      setReplyText("");
    } else {
      setErrorMsg(res.error || "Could not send reply.");
    }
  };

  if (selectedThread) {
    return (
      <div className="flex-1 flex flex-col min-h-0">
        {/* Selected Thread Header */}
        <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectedThreadId(null);
                setErrorMsg(null);
              }}
              className="p-1.5 rounded-xl hover:bg-slate-200/80 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Back to inbox"
            >
              <ArrowLeft size={15} />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                {selectedThread.userName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {selectedThread.userEmail || selectedThread.userId}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void markFeedbackThreadState({
                thread: selectedThread,
                isAdmin: true,
                status: selectedThread.status === "resolved" ? "open" : "resolved",
              })
            }
            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
              selectedThread.status === "resolved"
                ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-700 dark:text-emerald-300"
                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400"
            }`}
          >
            <CheckCircle2 size={12} />
            {selectedThread.status === "resolved" ? "Resolved" : "Mark Resolved"}
          </button>
        </div>

        {errorMsg && (
          <div className="shrink-0 px-4 py-2 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
          {messages.map((m) => {
            const isAdminMsg = m.senderRole === "admin";
            return (
              <div
                key={m.id}
                className={`flex flex-col gap-1 ${isAdminMsg ? "items-end" : "items-start"}`}
              >
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-1">
                  {isAdminMsg ? "You (Teacher Jan)" : m.senderName} ·{" "}
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    isAdminMsg
                      ? "bg-indigo-600 text-white font-medium rounded-br-md"
                      : "bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-md"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {/* Admin Reply Composer */}
        <footer className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 p-3 bg-white/95 dark:bg-slate-900/95">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleReply();
            }}
            className="flex items-end gap-1.5"
          >
            <textarea
              rows={2}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleReply();
                }
              }}
              placeholder={`Reply to ${selectedThread.userName}...`}
              className="flex-1 min-w-0 resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400"
            />
            <button
              type="submit"
              disabled={isSending || !replyText.trim()}
              className="p-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 transition cursor-pointer shrink-0"
              title="Send reply"
            >
              {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </form>
        </footer>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="shrink-0 p-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
          <Search size={14} className="text-slate-400 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user suggestions..."
            className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar">
        {filteredThreads.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-12 px-4 space-y-2">
            <MessageCircle size={28} className="text-slate-300 dark:text-slate-600" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              No user suggestions yet
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs">
              Whenever teachers click Hammy and send a suggestion or question, it will appear here
              live for you to reply.
            </p>
          </div>
        ) : (
          filteredThreads.map((t) => (
            <button
              key={t.userId}
              type="button"
              onClick={() => setSelectedThreadId(t.userId)}
              className={`w-full text-left p-3 rounded-2xl border transition flex items-start justify-between gap-2.5 cursor-pointer ${
                t.unreadForAdmin > 0
                  ? "bg-amber-50/70 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/40"
                  : "bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/80 hover:border-indigo-400"
              }`}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {t.userName}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {t.category}
                  </span>
                  {t.status === "resolved" && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Resolved
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {t.lastSenderRole === "admin" ? "You: " : ""}
                  {t.lastMessagePreview}
                </p>
                <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                  {t.userEmail || "User"} ·{" "}
                  {new Date(t.updatedAt).toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                  })}{" "}
                  {new Date(t.updatedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>

              {t.unreadForAdmin > 0 && (
                <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {t.unreadForAdmin}
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
};
